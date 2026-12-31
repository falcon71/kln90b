import {
    DefaultLodBoundaryCache, FacilityClient, FacilitySearchType, GeoPoint, LatLonInterface, NearestBoundarySearchSession,
    NearestLodBoundarySearchSession, UnitType,
} from "@microsoft/msfs-sdk";
import {CalcTickable, TICK_TIME_CALC} from "@klncore/TickController";
import {
    AirspaceArea, AirspaceAreas, distanceToAreaNm, isInsideArea, nearestEdgePointOfArea,
} from "@klncore/data/navdata/AirspaceAreas";
import {bearingBetween} from "@klncore/data/navdata/Bearing";
import {SUA_SEARCH_FILTER, SUA_SECTOR_KEY, suaTypeOf} from "@klncore/data/navdata/SuaRules";
import {NEAREST_PERIOD_MS} from "./NearestLists";

/** The radius of the first search after a power-on and after a jump, and the smallest one (spec 6.3) */
export const SUA_MIN_RADIUS_NM = 25;
/** The largest radius: the list is empty when no area lies within it (spec 6.3) */
export const SUA_MAX_RADIUS_NM = 200;
/** A move of more than this between two searches is a jump, which resets the radius (spec 6.3) */
export const SUA_JUMP_NM = 10;
/**
 * The cap of a search, far above what the radius holds: the sim cuts a capped answer in no order of distance (spec 6.3;
 * the densest search measured, London at 100 NM, held 3463 boundaries)
 */
export const SUA_SEARCH_CAP = 5000;
/** The areas of the list (3-30) */
export const SUA_COUNT = 5;

/** One area of the list */
export interface NearestSua {
    readonly area: AirspaceArea;
    /** 0 inside laterally */
    distanceNm: number;
    /** true, to the nearest edge point; null laterally inside */
    bearingTrue: number | null;
}

/**
 * The five nearest special use airspaces (3-30, spec 6.3): a calculation tickable with a boundary session of its own, so
 * that the airport pages' searches never wait behind it.
 *
 * A search every 16 s, and at the next calculation tick on a request, one at a time, around the receiver's position. The
 * answer is filtered by the types of SuaRules, grouped into areas, and the five areas nearest by their edge (0 inside)
 * within the searched radius are the list, nearest first; the order changes only with a search, while distance and
 * bearing are refreshed every tick.
 *
 * The radius adapts, because the sim hands each answer over in one piece and stalls the frame in proportion to its size
 * (spec 10): 25 NM at every power-on; doubled at the next tick while fewer than five areas lie within it, up to 200 NM;
 * halved at the next periodic search when the fifth lies within half of it, never below 25 NM; and back to 25 NM at the
 * next tick after a jump of the position by more than 10 NM since the last search, so that a jump into a dense region
 * never hands over a 200 NM answer.
 */
export class NearestSuaList implements CalcTickable {
    private session: NearestLodBoundarySearchSession | undefined;
    private readonly held = new AirspaceAreas();
    private nearest: NearestSua[] = [];

    private radius = SUA_MIN_RADIUS_NM;
    private tickTimer = 0;
    private searchRequested = false;
    private isSearching = false;
    /** Counts the resets of the radius, so that an answer that comes after one does not adapt the radius it reset */
    private resets = 0;
    private hasSearched = false;
    private complete = false;

    //Reused by every tick: the refresh allocates nothing
    private readonly searchCenter = new GeoPoint(0, 0);
    private readonly positionPoint = new GeoPoint(0, 0);
    private readonly edgePoint = new GeoPoint(0, 0);

    constructor(private readonly loader: FacilityClient, private readonly position: () => LatLonInterface) {
    }

    public async init(): Promise<void> {
        const session = await this.loader.startNearestSearchSessionWithIcaoStructs(FacilitySearchType.Boundary) as NearestBoundarySearchSession;
        this.session = new NearestLodBoundarySearchSession(DefaultLodBoundaryCache.getCache(), session, 0.5);
        this.session.setFilter(SUA_SEARCH_FILTER);
    }

    /** The radius 25 NM, and a search at the next calculation tick (KLN 89 3-29, as the waypoint lists) */
    public onPowerOn(): void {
        this.resetRadius();
    }

    /**
     * Refreshes distance and bearing of the five, and searches when the period is up or a search is due. Returns the
     * search's promise, so that the TickController shows a rejection on the error page (#95)
     */
    public async tick(): Promise<void> {
        this.tickTimer += TICK_TIME_CALC;
        const current = this.position();
        this.refresh(current.lat, current.lon);
        if (this.session === undefined || this.isSearching) {
            return;
        }
        if (this.hasSearched && UnitType.GA_RADIAN.convertTo(this.searchCenter.distance(current.lat, current.lon), UnitType.NMILE) > SUA_JUMP_NM) {
            this.resetRadius();
        }
        if (!this.searchRequested && this.tickTimer < NEAREST_PERIOD_MS) {
            return;
        }

        this.isSearching = true;
        this.tickTimer = 0;
        this.searchRequested = false;
        try {
            await this.search(current.lat, current.lon);
        } finally {
            //#95: a failed search keeps the list and stops no later search
            this.isSearching = false;
        }
    }

    /** At most five, nearest first; the same objects until the next search */
    public list(): readonly NearestSua[] {
        return this.nearest;
    }

    /** The rank of the area in the list, 1 to 5, or null when the area is not in it */
    public rankOf(areaKey: string): number | null {
        for (let i = 0; i < this.nearest.length; i++) {
            if (this.nearest[i].area.key === areaKey) {
                return i + 1;
            }
        }
        return null;
    }

    /**
     * Whether the list holds the five nearest, or all within 200 NM. False while the radius still grows after an answer
     * with fewer than five: an area beyond the radius searched is then missing, though it may be one of the five
     */
    public isComplete(): boolean {
        return this.complete;
    }

    /** The radius of the next search in NM, for tests */
    public radiusNm(): number {
        return this.radius;
    }

    private resetRadius(): void {
        this.radius = SUA_MIN_RADIUS_NM;
        this.searchRequested = true;
        this.resets++;
    }

    private async search(lat: number, lon: number): Promise<void> {
        const radius = this.radius;
        const resets = this.resets;
        //The center moves when the search starts, so that a rejected search counts as a search for the jump rule: the next
        //one waits for the period, as the core's NearestList waits after a rejection, instead of retrying at every tick and
        //posting an error every second
        this.searchCenter.set(lat, lon);
        this.hasSearched = true;
        const answer = await this.session!.searchNearest(lat, lon, UnitType.NMILE.convertTo(radius, UnitType.METER), SUA_SEARCH_CAP);
        for (const boundary of answer.added) {
            //SuaRules: only the types of spec 6.1 reach the grouping
            if (suaTypeOf(boundary.facility) !== null) {
                this.held.add(boundary);
            }
        }
        for (const id of answer.removed) {
            this.held.remove(id);
        }

        //An area counts only within the searched radius: one beyond it may be nearer than one the search missed
        const candidates: { area: AirspaceArea, distance: number }[] = [];
        for (const area of this.held.groupedAreas(SUA_SECTOR_KEY)) {
            const distance = distanceToAreaNm(area, lat, lon);
            if (distance <= radius) {
                candidates.push({area, distance});
            }
        }
        candidates.sort((a, b) => a.distance - b.distance);
        const five = candidates.slice(0, SUA_COUNT);
        this.complete = five.length === SUA_COUNT || radius >= SUA_MAX_RADIUS_NM;
        this.nearest = five.map(c => ({area: c.area, distanceNm: c.distance, bearingTrue: null}));
        const current = this.position();
        this.refresh(current.lat, current.lon);

        if (resets !== this.resets) {
            //A power-on came during the search: this answer installs its list, which the power-on's own search at 25 NM,
            //at the first tick after this answer, replaces. Only the radius is kept from this answer
            return;
        }
        if (five.length < SUA_COUNT) {
            if (radius < SUA_MAX_RADIUS_NM) {
                this.radius = Math.min(SUA_MAX_RADIUS_NM, radius * 2);
                this.searchRequested = true;
            }
        } else if (five[SUA_COUNT - 1].distance <= radius / 2) {
            this.radius = Math.max(SUA_MIN_RADIUS_NM, radius / 2);
        }
    }

    /** Distance and bearing of the five at the position, without allocation */
    private refresh(lat: number, lon: number): void {
        this.positionPoint.set(lat, lon);
        for (let i = 0; i < this.nearest.length; i++) {
            const sua = this.nearest[i];
            if (isInsideArea(sua.area, lat, lon)) {
                sua.distanceNm = 0;
                sua.bearingTrue = null;
            } else {
                sua.distanceNm = nearestEdgePointOfArea(sua.area, lat, lon, this.edgePoint);
                sua.bearingTrue = bearingBetween(this.positionPoint, this.edgePoint);
            }
        }
    }
}
