import {FacilityClient, FacilitySearchType, GeoPoint, LatLonInterface, NearestBoundarySearchSession, UnitType} from "@microsoft/msfs-sdk";
import {CalcTickable, TICK_TIME_CALC} from "@klncore/TickController";
import {
    AirspaceArea, AirspaceAreas, AreaWithBoundaries, distanceToAreaNm, groupAreasWithBoundaries, isInsideArea, nearestEdgePointOfArea,
} from "@klncore/data/navdata/AirspaceAreas";
import {AreaCompletion, AreaUser} from "@klncore/data/navdata/AreaCompletion";
import {bearingBetween} from "@klncore/data/navdata/Bearing";
import {buildBoundaries} from "@klncore/data/navdata/BoundaryBuilder";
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
    /** Replaced when a sector comes in (#699); the key, the name and the type stay until the next search of the list */
    area: AirspaceArea;
    /** 0 inside laterally */
    distanceNm: number;
    /** true, to the nearest edge point; null laterally inside */
    bearingTrue: number | null;
}

/** An area within the searched radius, with its boundaries in the circle and its distance from the circle's center in NM */
interface Candidate {
    readonly found: AreaWithBoundaries;
    readonly distance: number;
}

/**
 * The five nearest special use airspaces (3-30, spec 6.3): a calculation tickable with a boundary session of its own, so
 * that the airport pages' searches never wait behind it.
 *
 * A search every 16 s, and as soon as the gate is open on a request, around the receiver's position. It runs through the
 * gate of the AreaCompletion (#699), so that never two answers of the sim come at once: a due search waits while another
 * one, the airspace alert's or a step of the completion, waits for its answer. The unit ticks the alert before the list and
 * the completion after it. The answer is filtered by the types of SuaRules, grouped into areas, and the five areas nearest
 * by their edge (0 inside) within the searched radius are the list, nearest first; the order changes only with a search,
 * while distance and bearing are refreshed every tick.
 *
 * The radius adapts, because the sim hands each answer over in one piece and stalls the frame in proportion to its size
 * (spec 10): 25 NM at every power-on; doubled at the next tick while fewer than five areas lie within it, up to 200 NM;
 * halved at the next periodic search when the fifth lies within half of it, never below 25 NM; and back to 25 NM at the
 * next tick after a jump of the position by more than 10 NM since the last search, so that a jump into a dense region
 * never hands over a 200 NM answer.
 *
 * #699: a Class B, C, TMA or CTA is one area of many sectors, drawn by the outer boundary of them all (3-44), while the
 * circle holds only those near the aircraft. The list is a user of the AreaCompletion, which searches the rest of the five.
 * An area is in the list at once, and its sectors grow until it is whole (the maintainer, 2027-01-01); its rank follows from
 * the sectors of the circle alone, since a sector the circle misses lies farther away than its radius.
 */
export class NearestSuaList implements CalcTickable, AreaUser {
    /** After the airspace alert, which warns of an area only once it is whole (#699) */
    public readonly priority = 2;

    private session: NearestBoundarySearchSession | undefined;
    private readonly held = new AirspaceAreas();
    private nearest: NearestSua[] = [];
    /** The areas of the list as the last search found them, in its order: what the completion is asked for (#699) */
    private wanted: readonly AreaWithBoundaries[] = [];

    private radius = SUA_MIN_RADIUS_NM;
    private tickTimer = 0;
    private searchRequested = false;
    /** Counts the resets of the radius, so that an answer that comes after one does not adapt the radius it reset */
    private resets = 0;
    private hasSearched = false;
    private complete = false;

    //Reused by every tick: the refresh allocates nothing
    private readonly searchCenter = new GeoPoint(0, 0);
    private readonly positionPoint = new GeoPoint(0, 0);
    private readonly edgePoint = new GeoPoint(0, 0);

    constructor(private readonly loader: FacilityClient, private readonly position: () => LatLonInterface, private readonly completion: AreaCompletion) {
    }

    public async init(): Promise<void> {
        //#699: the facility session itself, whose answers buildBoundaries builds into boundaries. The promise of the SDK's
        //NearestLodBoundarySearchSession never settles when a boundary cannot be built in a later frame, and the gate of the
        //completion would stay closed for the alert too
        this.session = await this.loader.startNearestSearchSessionWithIcaoStructs(FacilitySearchType.Boundary) as NearestBoundarySearchSession;
        this.session.setBoundaryFilter(SUA_SEARCH_FILTER);
    }

    /** The radius 25 NM, and a search at the next calculation tick with the gate open (KLN 89 3-29, as the waypoint lists) */
    public onPowerOn(): void {
        this.resetRadius();
    }

    /**
     * Refreshes distance and bearing of the five, and searches when the period is up or a search is due; while the gate of
     * the completion is closed a due search stays due. Returns the search's promise, so that the TickController shows a
     * rejection on the error page (#95)
     */
    public async tick(): Promise<void> {
        this.tickTimer += TICK_TIME_CALC;
        const current = this.position();
        this.refresh(current.lat, current.lon);
        if (this.session === undefined || this.completion.isSearching()) {
            return;
        }
        if (this.hasSearched && UnitType.GA_RADIAN.convertTo(this.searchCenter.distance(current.lat, current.lon), UnitType.NMILE) > SUA_JUMP_NM) {
            this.resetRadius();
        }
        if (!this.searchRequested && this.tickTimer < NEAREST_PERIOD_MS) {
            return;
        }

        this.tickTimer = 0;
        this.searchRequested = false;
        //#95: a failed search keeps the list and stops no later search, since the completion opens its gate either way
        await this.search(current.lat, current.lon);
    }

    /** #699: the areas of the list are on SUA 1 and NAV 4 whenever a page asks, so they are always completed */
    public isActive(): boolean {
        return true;
    }

    /** #699: an answer for an area of the list came: the same areas in the same order, with the sectors known now */
    public onAreaProgress(): void {
        const completed = this.completion.request(this, this.wanted);
        for (let i = 0; i < completed.length; i++) {
            this.nearest[i].area = completed[i].area;
        }
        const current = this.position();
        this.refresh(current.lat, current.lon);
    }

    /** At most five, nearest first; the same objects until the next search, each with the sectors known so far */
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

    /** The area of the list with the key, with the sectors known so far (#699), or null when the area is not in it */
    public areaOf(areaKey: string): AirspaceArea | null {
        const rank = this.rankOf(areaKey);
        return rank === null ? null : this.nearest[rank - 1].area;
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
        //When the building of a boundary fails, the whole answer is lost, and the session does not report its other boundaries
        //again while they stay in the circle (#742, as in the alert): their areas are missing from the list until then
        const answer = await this.completion.search(async () => {
            const {added, removed} = await this.session!.searchNearest(lat, lon, UnitType.NMILE.convertTo(radius, UnitType.METER), SUA_SEARCH_CAP);
            //SuaRules: only the types of spec 6.1 reach the grouping; the others are not built, and their removal is a no-op
            return {removed, added: await buildBoundaries(added, facility => suaTypeOf(facility) !== null)};
        });
        for (const boundary of answer.added) {
            this.held.add(boundary);
        }
        for (const id of answer.removed) {
            this.held.remove(id);
        }

        //An area counts only within the searched radius: one beyond it may be nearer than one the search missed
        const candidates: Candidate[] = [];
        for (const found of groupAreasWithBoundaries(this.held.copies(), SUA_SECTOR_KEY)) {
            const distance = distanceToAreaNm(found.area, lat, lon);
            if (distance <= radius) {
                candidates.push({found, distance});
            }
        }
        candidates.sort((a, b) => a.distance - b.distance);
        const five = this.takeNearest(candidates);
        this.complete = five.length === SUA_COUNT || radius >= SUA_MAX_RADIUS_NM;
        this.wanted = five.map(c => c.found);
        const completed = this.completion.request(this, this.wanted);
        this.nearest = five.map((c, i) => ({area: completed[i].area, distanceNm: c.distance, bearingTrue: null}));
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

    /**
     * The five nearest of the candidates, which are sorted by distance. #699: the circle may hold two parts of one area whose
     * joining sector lies outside it. Once the completion knows them as one area, only the nearer part counts, and the next
     * candidate takes the place of the other
     */
    private takeNearest(candidates: readonly Candidate[]): Candidate[] {
        const five: Candidate[] = [];
        const taken = new Set<number>();
        for (let i = 0; i < candidates.length && five.length < SUA_COUNT; i++) {
            const number = this.completion.heldArea(candidates[i].found.boundaries);
            if (number !== null) {
                if (taken.has(number)) {
                    continue;
                }
                taken.add(number);
            }
            five.push(candidates[i]);
        }
        return five;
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
