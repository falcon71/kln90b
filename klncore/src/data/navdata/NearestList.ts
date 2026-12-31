import {
    AirportClassMask,
    AirportFacility,
    BitFlags,
    Facility,
    FacilityClient,
    FacilitySearchType,
    FacilityType,
    GeoPoint,
    ICAO,
    IcaoValue,
    LatLonInterface,
    NdbFacility,
    NearestAirportSearchSession,
    NearestIcaoSearchSessionDataType,
    NearestSearchSessionTypeMap,
    RunwaySurfaceType,
    UnitType,
    UserSettingManager,
    VorClass,
    VorFacility,
    VorType,
} from "@microsoft/msfs-sdk";
import {CoreUserSettingsTypes} from "../../settings/CoreUserSettings";
import {SURFACE_HRD, SURFACE_HRD_SFT} from "./NearestSurfaces";
import {CalcTickable, TICK_TIME_CALC} from "../../TickController";
import {bearingBetween} from "./Bearing";
import {sameWaypoint} from "./WaypointIdentity";

const MAX_ITEMS = 9;
//#207: the 90B guide gives no radius; the KLN 89's is 200 NM, and the maintainer ruled the same
const NEAREST_SEARCH_RADIUS_NM = 200;

/** The runway surfaces of a hard-surface search */
export const HARD_SURFACE_MASK = BitFlags.union(
    BitFlags.createFlag(RunwaySurfaceType.Concrete),
    BitFlags.createFlag(RunwaySurfaceType.Asphalt),
    BitFlags.createFlag(RunwaySurfaceType.Tarmac),
    BitFlags.createFlag(RunwaySurfaceType.Brick),
    BitFlags.createFlag(RunwaySurfaceType.Bituminous),
    BitFlags.createFlag(RunwaySurfaceType.Macadam), //#270: the maintainer ruled macadam a hard surface, as the SDK classes it
);

/** The searches a list can run over; the intersection and user searches serve the KLN 89 */
export type NearestSearchType = FacilitySearchType.Airport | FacilitySearchType.Vor | FacilitySearchType.Ndb | FacilitySearchType.Intersection | FacilitySearchType.User;

/** How a unit's nearest list schedules its searches */
export interface NearestListOptions {
    /** The time between two searches in ms */
    periodMs: number,
    /**
     * Whether the refresh of every tick also re-sorts the list by distance. When false it updates bearing and distance
     * and keeps the order and the indices, which only a search sets (KLN 89 3-29, the KLN 89 trainer 2026-12-06: the ranking
     * changes about every 16 s)
     */
    resortEachTick: boolean,
}

/**
 * The first search after one period of 10 s, then every 10 s (KLN 90B 3-22). Named after the behavior, so that the
 * core names no unit.
 */
export const DEFAULT_NEAREST_OPTIONS: NearestListOptions = {periodMs: 10000, resortEachTick: true};

export interface NearestWpt<T extends Facility> {
    facility: T,
    bearingToTrue: number | null, //null with the aircraft on the waypoint (#432)
    distance: number,
    index: number,
}


export abstract class NearestList<SearchType extends NearestSearchType, FacType extends Facility> implements CalcTickable {
    protected session: NearestSearchSessionTypeMap<NearestIcaoSearchSessionDataType.Struct>[SearchType] | undefined;

    private nearestList: NearestWpt<FacType>[] = [];

    private tickTimer: number = 0;
    private isCalculating: boolean = false;
    private searchRequested: boolean = false;

    //Reused by every tick, see updateBearingDistance
    private readonly positionPoint = new GeoPoint(0, 0);
    private readonly wptPoint = new GeoPoint(0, 0);

    public constructor(private readonly facilityLoader: FacilityClient, private readonly position: () => LatLonInterface, private readonly searchType: SearchType, private readonly facilityType: FacilityType, protected userSettings: UserSettingManager<CoreUserSettingsTypes>, private readonly options: NearestListOptions = DEFAULT_NEAREST_OPTIONS) {
    }

    /** The next tick searches, whatever the timer says. It does so once the session exists, so a request made earlier is kept. */
    public requestSearch(): void {
        this.searchRequested = true;
    }

    /** The number of results that one search asks the session for */
    protected searchSize(): number {
        return MAX_ITEMS;
    }

    /** Whether a facility the session found may be listed; one that is refused is not even loaded */
    protected keeps(icao: IcaoValue): boolean {
        return true;
    }

    public async init() {
        this.session = await this.facilityLoader.startNearestSearchSessionWithIcaoStructs(this.searchType);
        this.initFilters(this.session);
    }

    public async tick() {
        this.tickTimer += TICK_TIME_CALC;
        if (this.isCalculating) {
            return;
        } else if (this.session === undefined || (!this.searchRequested && this.tickTimer < this.options.periodMs)) {
            //#424: the session exists only once init() has resolved; the first search runs at the first tick after it
            this.updateBearingDistance();
            return;
        }

        //This stuff is very expensive, and is only run every 10 seconds
        this.isCalculating = true;
        this.tickTimer = 0;
        this.searchRequested = false;
        try {
            await this.search();
        } finally {
            //#95: a failed search must not stop every later search
            this.isCalculating = false;
        }
    }

    /**
     * Internally, we concate the coherent result and the results from our local repository. This means, our nearestlist
     * will often be longer than 9 entries. Since it is always sorted by distance, we can simply return the first 9 entries
     */
    public getNearestList(): NearestWpt<FacType>[] {
        return this.nearestList.slice(0, 9);
    }

    private async search(): Promise<void> {
        const position = this.position();
        const distanceMeters = UnitType.NMILE.convertTo(NEAREST_SEARCH_RADIUS_NM, UnitType.METER);
        const diff = await this.session!.searchNearest(position.lat, position.lon, distanceMeters, this.searchSize());

        //#95: a facility that cannot be loaded is left out; the others of the same search are listed
        const addedFacilities = await Promise.all(diff.added.filter(addedIcao => this.keeps(addedIcao)).map(addedIcao => this.facilityLoader.tryGetFacility(this.facilityType, addedIcao)));
        //Only now, so that the list goes from one result to the next at once: while the new ones load, a list without the
        //old ones would look empty to a page that closes on an empty list (#654)
        for (const removedIcao of diff.removed) {
            for (let i = this.nearestList.length - 1; i >= 0; i--) {
                if (sameWaypoint(this.nearestList[i].facility.icaoStruct, removedIcao)) {
                    this.nearestList[i].index = -1;
                    this.nearestList.splice(i, 1);
                }
            }
        }
        for (const addedFacility of addedFacilities) {
            if (addedFacility === null) {
                continue;
            }
            this.nearestList.push({
                facility: addedFacility as any,
                //Those values will be calculated in updateBearingDistance
                bearingToTrue: 0,
                distance: 0,
                index: 0,
            });
        }
        //A search always sets the order
        this.updateBearingDistance(true);
    }

    protected abstract initFilters(session: NearestSearchSessionTypeMap<NearestIcaoSearchSessionDataType.Struct>[SearchType]): void;

    private updateBearingDistance(resort: boolean = this.options.resortEachTick) {
        //Tick cost: one position read, and no allocation per waypoint
        const current = this.position();
        const position = this.positionPoint.set(current.lat, current.lon);
        for (const wpt of this.nearestList) {
            const wptCoords = this.wptPoint.set(wpt.facility.lat, wpt.facility.lon);
            wpt.distance = UnitType.GA_RADIAN.convertTo(position.distance(wptCoords), UnitType.NMILE);
            wpt.bearingToTrue = bearingBetween(position, wptCoords);
        }
        if (resort) {
            this.nearestList.sort(this.sortByDistanceFunction.bind(this));
            for (let i = 0; i < this.nearestList.length; i++) {
                this.nearestList[i].index = i;
            }
        }
    }

    private sortByDistanceFunction(a: NearestWpt<FacType>, b: NearestWpt<FacType>): number {
        return a.distance - b.distance;
    }

}

export class AirportNearestList extends NearestList<FacilitySearchType.Airport, AirportFacility> {

    public updateFilters(): void {
        const surfaceTypeSetting = this.userSettings.getSetting("nearestAptSurface").get();
        this.session?.setAirportFilter(false, this.getAirportClassMask(surfaceTypeSetting)); //This filters out helipads
        this.session!.setExtendedAirportFilters(
            this.getSurfaceMask(surfaceTypeSetting),
            NearestAirportSearchSession.Defaults.ApproachTypeMask,
            NearestAirportSearchSession.Defaults.ToweredMask,
            UnitType.FOOT.convertTo(this.minRunwayLengthFt(), UnitType.METER),
        );
    }

    /** The shortest runway in feet that a nearest airport must have, by default the user setting */
    protected minRunwayLengthFt(): number {
        return this.userSettings.getSetting("nearestAptMinRunwayLength").get();
    }

    protected initFilters(session: NearestSearchSessionTypeMap<NearestIcaoSearchSessionDataType.Struct>[FacilitySearchType.Airport]): void {
        this.updateFilters();
    }

    private getAirportClassMask(surfaceType: boolean): number {
        switch (surfaceType) {
            case SURFACE_HRD_SFT:
                return AirportClassMask.HardSurface | AirportClassMask.SoftSurface;
            case SURFACE_HRD:
                return AirportClassMask.HardSurface;
        }
    }


    private getSurfaceMask(surfaceType: boolean): number {
        switch (surfaceType) {
            case SURFACE_HRD_SFT:
                return BitFlags.union(
                    //hard
                    BitFlags.createFlag(RunwaySurfaceType.Concrete),
                    BitFlags.createFlag(RunwaySurfaceType.Asphalt),
                    BitFlags.createFlag(RunwaySurfaceType.Tarmac),
                    BitFlags.createFlag(RunwaySurfaceType.Brick),
                    BitFlags.createFlag(RunwaySurfaceType.Bituminous),
                    BitFlags.createFlag(RunwaySurfaceType.Macadam), //#270: the maintainer ruled macadam a hard surface, as the SDK classes it
                    //soft
                    BitFlags.createFlag(RunwaySurfaceType.HardTurf),
                    BitFlags.createFlag(RunwaySurfaceType.Gravel),
                    BitFlags.createFlag(RunwaySurfaceType.Sand),
                    BitFlags.createFlag(RunwaySurfaceType.Dirt),
                    BitFlags.createFlag(RunwaySurfaceType.Ice),
                    BitFlags.createFlag(RunwaySurfaceType.SteelMats),
                    BitFlags.createFlag(RunwaySurfaceType.Shale),
                    BitFlags.createFlag(RunwaySurfaceType.Snow),

                    BitFlags.createFlag(RunwaySurfaceType.Grass),
                    BitFlags.createFlag(RunwaySurfaceType.GrassBumpy),
                    BitFlags.createFlag(RunwaySurfaceType.ShortGrass),
                    BitFlags.createFlag(RunwaySurfaceType.LongGrass),
                );
            case SURFACE_HRD:
                return HARD_SURFACE_MASK;
        }
    }

}

export class VorNearestList extends NearestList<FacilitySearchType.Vor, VorFacility> {
    protected initFilters(session: NearestSearchSessionTypeMap<NearestIcaoSearchSessionDataType.Struct>[FacilitySearchType.Vor]): void {
        //#204: the list holds VORs of every class (KLN 90B 3-22, 3-49; Super NAV 5 TLH, 3-37). NAV 2 searches its own
        //(NearestUtils.getNearestLowHighVor)
        session.setVorFilter(
            BitFlags.union(BitFlags.createFlag(VorClass.HighAlt), BitFlags.createFlag(VorClass.LowAlt), BitFlags.createFlag(VorClass.Terminal), BitFlags.createFlag(VorClass.Unknown)),
            BitFlags.union(BitFlags.createFlag(VorType.VOR), BitFlags.createFlag(VorType.VORDME), BitFlags.createFlag(VorType.VORTAC)),
        );
    }
}


export class NdbNearestList extends NearestList<FacilitySearchType.Ndb, NdbFacility> {
    protected initFilters(session: NearestSearchSessionTypeMap<NearestIcaoSearchSessionDataType.Struct>[FacilitySearchType.Ndb]): void {
    }
}

/**
 * If facility is a NearestFacility, then this return the internal facility
 * @protected
 */
export function unpackFacility<T extends Facility>(facility: T | NearestWpt<T>): T;
export function unpackFacility<T extends Facility>(facility: T | NearestWpt<T> | null): T | null;
export function unpackFacility<T extends Facility>(facility: T | NearestWpt<T> | null): T | null {
    if (isNearestWpt(facility)) {
        return facility.facility;
    } else {
        return facility;
    }
}

export function isNearestWpt<T extends Facility>(wpt: NearestWpt<T> | T | null): wpt is NearestWpt<T> {
    return wpt !== null && "facility" in wpt;
}