import {
    EventBus, Facility, FacilitySearchType, FacilityType, IcaoValue, IntersectionFacility, LatLonInterface,
    UserFacility, UserSettingManager,
} from "@microsoft/msfs-sdk";
import {CalcTickable} from "@klncore/TickController";
import {KLNFacilityLoader} from "@klncore/data/navdata/KLNFacilityLoader";
import {
    FacilityRepositorySyncData, FacilityRepositorySyncType, KLNFacilityRepository,
} from "@klncore/data/navdata/KLNFacilityRepository";
import {
    AirportNearestList, NdbNearestList, NearestList, NearestListOptions, NearestWpt, VorNearestList,
} from "@klncore/data/navdata/NearestList";
import {isCodedTerminalIntersection, USER_WAYPOINT} from "@klncore/data/navdata/IcaoBuilder";
import {KLN89BUserSettingsTypes} from "../../settings/KLN89BUserSettings";
import {AltitudeUnit, UnitFormat} from "../UnitFormat";
import {filterLengthFt} from "../NearestCriteria";

export type NearestType = 'APT' | 'VOR' | 'NDB' | 'INT' | 'USR';

/**
 * A new search every 16 s (the trainer, 2026-12-06, medium confidence: a new waypoint appeared 16 s after the last
 * search, not 10 s as on the KLN 90B)
 */
export const NEAREST_PERIOD_MS = 16000;

/**
 * The INT search asks for more than nine, because the coded terminal points are dropped after the search and nine must
 * remain near a large airport. The trainer keeps named terminal fixes and drops the coded ones (2026-11-28)
 */
export const INT_SEARCH_SIZE = 30;

/** The first search of a power-on is a request (KLN89BCore.onPowerOn), so the lists need only their period */
const OPTIONS: NearestListOptions = {periodMs: NEAREST_PERIOD_MS, resortEachTick: false};

/** The airport list with the SET 6 length: the length the page shows (3-28), not the stored one */
class AptList extends AirportNearestList {
    constructor(loader: KLNFacilityLoader, position: () => LatLonInterface, private readonly settings: UserSettingManager<KLN89BUserSettingsTypes>, private readonly unitFormat: UnitFormat) {
        super(loader, position, FacilitySearchType.Airport, FacilityType.Airport, settings, OPTIONS);
    }

    protected override minRunwayLengthFt(): number {
        const unit: AltitudeUnit = this.unitFormat.altitudeUnit() === 'm' ? 'm' : 'ft';
        return filterLengthFt(this.settings.getSetting("nearestAptMinRunwayLength").get(), unit);
    }

    /** SET 6 can change before the session exists; the filters are set at init then */
    public override updateFilters(): void {
        if (this.session !== undefined) {
            super.updateFilters();
        }
    }
}

class IntList extends NearestList<FacilitySearchType.Intersection, IntersectionFacility> {
    protected override searchSize(): number {
        return INT_SEARCH_SIZE;
    }

    protected override keeps(icao: IcaoValue): boolean {
        return !isCodedTerminalIntersection(icao);
    }

    protected initFilters(): void {
    }
}

/** The user waypoints, which live in the repository alone; the trainer finds them up to 200 NM (2026-12-06) */
class UsrList extends NearestList<FacilitySearchType.User, UserFacility> {
    protected override keeps(icao: IcaoValue): boolean {
        return icao.region === USER_WAYPOINT;
    }

    protected initFilters(): void {
    }
}

/**
 * The five nearest lists of the KLN 89 (3-26, 3-27): airports, VORs, NDBs, intersections and user waypoints.
 *
 * The user waypoint list follows the repository: every addition, move or removal (OTH 4, the USR pages, the
 * persistor's restore) asks it for a search at the next calculation tick, and until then `list('USR')` leaves out a
 * waypoint the repository no longer holds, so that a deletion shows at once (final review of session 7a). The airport
 * list filters again when SET 6 (updateAirportFilters) or the altitude unit of SET 8 changes.
 */
export class NearestLists {
    private readonly apt: AptList;
    private readonly lists: Record<NearestType, NearestList<any, any>>;

    constructor(bus: EventBus, loader: KLNFacilityLoader, private readonly repository: KLNFacilityRepository, position: () => LatLonInterface, settings: UserSettingManager<KLN89BUserSettingsTypes>, unitFormat: UnitFormat) {
        this.apt = new AptList(loader, position, settings, unitFormat);
        this.lists = {
            APT: this.apt,
            VOR: new VorNearestList(loader, position, FacilitySearchType.Vor, FacilityType.VOR, settings, OPTIONS),
            NDB: new NdbNearestList(loader, position, FacilitySearchType.Ndb, FacilityType.NDB, settings, OPTIONS),
            INT: new IntList(loader, position, FacilitySearchType.Intersection, FacilityType.Intersection, settings, OPTIONS),
            USR: new UsrList(loader, position, FacilitySearchType.User, FacilityType.USR, settings, OPTIONS),
        };
        bus.getSubscriber<any>().on(KLNFacilityRepository.SYNC_TOPIC).handle(this.onRepositorySync.bind(this));
        //The airport filter uses the length SET 6 shows, in the altitude unit of SET 8: a change of the unit filters
        //again, so that no page has to remember it (final review of session 7a)
        settings.getSetting('altitudeUnit').sub(() => this.updateAirportFilters());
    }

    /** A change of the repository: the user waypoint list searches at the next calculation tick */
    private onRepositorySync(data: FacilityRepositorySyncData): void {
        switch (data.type) {
            case FacilityRepositorySyncType.Add:
            case FacilityRepositorySyncType.Remove:
            case FacilityRepositorySyncType.Update:
                this.lists.USR.requestSearch();
                break;
        }
    }

    public init(): Promise<unknown> {
        return Promise.all(Object.values(this.lists).map(list => list.init()));
    }

    public tickables(): CalcTickable[] {
        return Object.values(this.lists);
    }

    /**
     * The nearest of the type in rank order, at most nine. A user waypoint that the repository no longer holds as this
     * object (removed, or removed and created again) is left out until the next search
     */
    public list(type: NearestType): NearestWpt<Facility>[] {
        const list = this.lists[type].getNearestList();
        return type === 'USR' ? list.filter(wpt => this.repository.get(wpt.facility.icaoStruct) === wpt.facility) : list;
    }

    public requestSearch(): void {
        for (const list of Object.values(this.lists)) {
            list.requestSearch();
        }
    }

    /** SET 6 changed: the filters, then a search at the next calculation tick (3-28) */
    public updateAirportFilters(): void {
        this.apt.updateFilters();
        this.apt.requestSearch();
    }
}
