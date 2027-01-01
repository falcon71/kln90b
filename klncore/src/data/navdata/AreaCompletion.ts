import {
    BitFlags, BoundaryFacility, BoundaryType, FacilityClient, FacilitySearchType, GeoPoint, LodBoundary,
    NearestBoundarySearchSession, UnitType,
} from "@microsoft/msfs-sdk";
import {CalcTickable} from "../../TickController";
import {AirspaceArea, AreaWithBoundaries, groupAreasWithBoundaries, SECTOR_JOIN_DISTANCE_NM} from "./AirspaceAreas";
import {buildBoundaries} from "./BoundaryBuilder";
import {isCylinderType, SUA_SECTOR_KEY, SuaType, suaTypeOf, suaTypeOfArea} from "./SuaRules";

/**
 * #583: a search's radius grows by at most this much over the previous search's, in NM. The sim hands a search's answer
 * to the instrument in one piece and the frame stalls in proportion to its size; only the first answer after a fresh
 * start is large, since later ones return what changed.
 */
export const STEP_RADIUS_NM = 5;

/** The cap of a step. The sim fills a capped search in no order of distance, so it is far above what a circle of one class or few holds (#570) */
export const AREA_SEARCH_CAP = 5000;

/**
 * #699: no circle is larger than this, in NM, and an area whose search has reached it counts as whole. The sim holds
 * MADRID CTA as one sector over all of Spain, for which the search would run to 420 NM and find nothing; every area of
 * several sectors that was looked at needs 173 NM or less (read in the sim, 2027-01-01).
 */
export const MAX_AREA_RADIUS_NM = 200;

/**
 * #573: the search for the rest of an area covers this much more than SECTOR_JOIN_DISTANCE_NM around the boxes of its
 * sectors, in NM, for the flat approximation by which the grouping measures the distance between two boxes
 */
const AREA_SEARCH_MARGIN_NM = 1;

/** #573: the classes the sectors of a TMA or CTA may be filed under */
const CLASS_A_TO_E = BitFlags.union(
    BitFlags.createFlag(BoundaryType.ClassA),
    BitFlags.createFlag(BoundaryType.ClassB),
    BitFlags.createFlag(BoundaryType.ClassC),
    BitFlags.createFlag(BoundaryType.ClassD),
    BitFlags.createFlag(BoundaryType.ClassE),
);

/** #573: the classes the search for the rest of a cylinder area asks for: those its sectors may be filed under */
function areaSearchMask(type: SuaType): number {
    switch (type) {
        case 'CL B':
            return BitFlags.createFlag(BoundaryType.ClassB);
        case 'CL C':
            return BitFlags.createFlag(BoundaryType.ClassC);
        default:
            //A TMA's or CTA's sectors join by their stem, whatever class each is filed under (#582)
            return CLASS_A_TO_E;
    }
}

/** #573: whether the boundary is a cylinder one, which may be a sector of a cylinder area */
function isCylinderFacility(facility: BoundaryFacility): boolean {
    const type = suaTypeOf(facility);
    return type !== null && isCylinderType(type);
}

/** #573: the center of the box of a boundary, a box across the date line included; the center of an area search */
export function boxCenter(facility: BoundaryFacility, out: GeoPoint): GeoPoint {
    const west = facility.topLeft.long;
    let east = facility.bottomRight.long;
    if (east - west > 180) {
        //As in BoundaryUtils.isInside: a box wider than 180 degrees is one that crosses the date line
        east -= 360;
    }
    return out.set((facility.topLeft.lat + facility.bottomRight.lat) / 2, (west + east) / 2);
}

/** The distance from the point to the farthest corner of any sector's box, in NM; NaN when any of them has no position */
function farthestCornerNm(area: AirspaceArea, center: GeoPoint): number {
    let farthest = 0;
    for (let i = 0; i < area.sectors.length; i++) {
        const facility = area.sectors[i].facility;
        const top = facility.topLeft.lat;
        const bottom = facility.bottomRight.lat;
        const left = facility.topLeft.long;
        const right = facility.bottomRight.long;
        farthest = Math.max(farthest, center.distance(top, left), center.distance(top, right), center.distance(bottom, left), center.distance(bottom, right));
    }
    return UnitType.GA_RADIAN.convertTo(farthest, UnitType.NMILE);
}

/** Who wants whole areas. The user registers by its first request */
export interface AreaUser {
    /** The lowest number is served first */
    readonly priority: number;
    /** false: what it wants is kept but not searched for it */
    isActive(): boolean;
    /** An answer came for an area it wants. It asks again with request() for the area's present sectors */
    onAreaProgress(): void | Promise<void>;
}

export interface CompletedArea {
    /** Key, name and type of the request, with every sector known so far, those of the request always among them */
    readonly area: AirspaceArea;
    /** Always true for an area that is no cylinder (isCylinderType) */
    readonly isWhole: boolean;
}

/**
 * One cylinder area held, as long as a user wants it. Its circle stays centered on the box of the first sector it was
 * asked for with, and grows until it holds every box within SECTOR_JOIN_DISTANCE_NM of any sector known so far, which is
 * every sector that can join them.
 */
interface AreaEntry {
    /** Counts up, so the lower one is the older one */
    readonly number: number;
    readonly mask: number;
    readonly center: GeoPoint;
    /** The largest radius searched so far, in NM */
    searchedNm: number;
    /** The radius the search must reach, in NM */
    targetNm: number;
    /** The cylinder boundaries its search found, by id: the area's own and those of its neighbors, which the grouping tells apart */
    readonly found: Map<number, LodBoundary>;
    /** The boundaries of the latest request of each user that wants the area */
    readonly wantedBy: Map<AreaUser, LodBoundary[]>;
    /** The ids of all boundaries of wantedBy and found that area was computed from */
    known: Set<number>;
    /** The area with every sector known so far */
    area: AirspaceArea;
    /** The ids of every boundary of the area, every copy included */
    areaIds: Set<number>;
}

/** A user and the entries of its latest request, each once, in its order */
interface Registration {
    readonly user: AreaUser;
    readonly entries: AreaEntry[];
}

/**
 * #573, #699: the search for the rest of the special use airspace areas that its users hold a part of. A Class B, C, TMA
 * or CTA is one area of many sectors: one cylinder below the highest ceiling of them all (KLN 90B 3-40), drawn by the outer
 * boundary of them all (KLN 89 3-44). A user's own circle (#570) holds only the sectors near the aircraft, so the area's
 * ceiling and outline would depend on where in the area the aircraft is. Keeping the sectors once seen was not taken: an
 * aircraft that starts in a low sector never sees the high one. So each area is searched around its first known
 * sector, on a session of its own, once for all its users and for as long as one of them wants it.
 *
 * The circle grows by STEP_RADIUS_NM per step from that much (#583), one step per calculation tick, and asks only for the
 * classes the area's sectors may be filed under, so that every answer of the sim is a narrow ring of one class or few. It
 * ends once it holds SECTOR_JOIN_DISTANCE_NM around every sector known, or at MAX_AREA_RADIUS_NM, and goes on when a
 * sector joins. A step for another area starts that area's circle again at STEP_RADIUS_NM, for the same reason.
 *
 * One search at a time: the users' own searches run through search(), so that never two answers of the sim come at once. A
 * user that ticks before this class goes before its steps.
 *
 * The cost, read in the sim on 2027-01-01 from a circle of 25 NM: the Seattle Class B is whole after 9 steps and 0.45 MB,
 * the London TMA after 23 steps and 12 MB with a longest gap between two frames of 116 ms, and the largest gap was 235 ms in one
 * step for the Milan CTA, where a normal frame took 40 to 57 ms.
 */
export class AreaCompletion implements CalcTickable {
    private session: NearestBoundarySearchSession | undefined;
    private searching = false;

    /** By priority, those of one priority in the order they came */
    private readonly registrations: Registration[] = [];
    /** Every entry a user wants, the oldest first */
    private entries: AreaEntry[] = [];
    private nextNumber = 1;

    //The entry the session's last circle was for, and that circle's radius: a search for another one starts again at
    //STEP_RADIUS_NM, so that its first answer is small too (#583)
    private sessionEntry: AreaEntry | null = null;
    private sessionRadiusNm = 0;
    //The cylinder boundaries the session's last answer holds, by id; it drops the others before they are built (#583). The
    //session reports only what changed since its previous answer, so a boundary that an earlier search, for another area
    //or for this one before it was given up, has found and that is still in the circle is not reported again
    private readonly sessionHeld = new Map<number, LodBoundary>();

    constructor(private readonly facilityLoader: FacilityClient) {
    }

    public async init(): Promise<void> {
        //#583: the facility session itself, whose answers buildBoundaries builds into boundaries
        this.session = await this.facilityLoader.startNearestSearchSessionWithIcaoStructs(FacilitySearchType.Boundary) as NearestBoundarySearchSession;
    }

    /** Replaces everything the user wanted before, in its order. The results are in the order of the requests */
    public request(user: AreaUser, wanted: readonly AreaWithBoundaries[]): CompletedArea[] {
        //All are matched before anything changes: an area may be known only by the boundaries the user gave before
        const entryOf = wanted.map(({area, boundaries}) =>
            isCylinderType(suaTypeOfArea(area)) ? this.findEntry(boundaries) ?? this.createEntry(area) : null);

        for (const entry of this.entries) {
            entry.wantedBy.delete(user);
        }
        const entries: AreaEntry[] = [];
        for (let i = 0; i < wanted.length; i++) {
            const entry = entryOf[i];
            if (entry === null) {
                continue;
            }
            const before = entry.wantedBy.get(user);
            if (before === undefined) {
                entry.wantedBy.set(user, wanted[i].boundaries.slice());
                entries.push(entry);
            } else {
                //Two parts of one area, which its search has joined meanwhile
                before.push(...wanted[i].boundaries);
            }
        }
        this.register(user, entries);
        this.entries = this.entries.filter(entry => entry.wantedBy.size > 0);
        for (const entry of this.entries) {
            this.updateArea(entry);
        }

        return wanted.map(({area, boundaries}, i) => {
            const entry = entryOf[i];
            if (entry === null) {
                return {area, isWhole: true};
            }
            if (!boundaries.every(b => entry.areaIds.has(b.facility.id))) {
                //The sector that joined this part to the entry's area is in no request any more, and the search has not found it
                //yet. Until it has, the entry's area is another part, which must not pass for this one
                return {area, isWhole: false};
            }
            return {area: {key: area.key, name: area.name, type: area.type, sectors: entry.area.sectors}, isWhole: entry.searchedNm >= entry.targetNm};
        });
    }

    /** A number for the area held that has any of the boundaries, or null. Equal numbers are one area */
    public heldArea(boundaries: readonly LodBoundary[]): number | null {
        const entry = this.findEntry(boundaries);
        return entry === undefined ? null : entry.number;
    }

    /** Whether a search of a user or a step waits for its answer */
    public isSearching(): boolean {
        return this.searching;
    }

    /** Runs a search of a user with the gate closed until its promise settles; rejects if the gate is closed already */
    public async search<T>(run: () => Promise<T>): Promise<T> {
        if (this.searching) {
            throw new Error("Another airspace search waits for its answer");
        }
        this.searching = true;
        try {
            return await run();
        } finally {
            this.searching = false;
        }
    }

    /** Returns the promise of the step it starts, so that the tick controller reports its failure (#584) */
    public tick(): Promise<void> | undefined {
        if (this.searching || this.session === undefined) {
            return undefined;
        }
        const next = this.nextEntry();
        return next === null ? undefined : this.step(this.session, next);
    }

    /**
     * The entry to search next: the one the session searched last, unless an active user of a lower priority number wants
     * another one; else the first one by priority, then by the order of that user's request
     */
    private nextEntry(): AreaEntry | null {
        let first: AreaEntry | null = null;
        let firstPriority = Infinity;
        for (const {user, entries} of this.registrations) {
            if (user.priority > firstPriority) {
                break;
            }
            if (!user.isActive()) {
                continue;
            }
            for (const entry of entries) {
                if (entry.searchedNm >= entry.targetNm) {
                    continue;
                }
                if (entry === this.sessionEntry) {
                    return entry;
                }
                if (first === null) {
                    first = entry;
                    firstPriority = user.priority;
                }
            }
        }
        return first;
    }

    /**
     * One step of the search of an entry. After a failed one the next tick searches the same circle again. That repeats
     * everything when the sim refused the search. When the building of the boundaries failed, the sim has answered: its
     * session counts the answer as reported, so the repeat does not bring the boundaries that were new in it. They are
     * missing until a circle of the session has not held them, one for another area or one that started again at
     * STEP_RADIUS_NM and does not reach them, and a later one holds them again; the area may count as whole without them
     * meanwhile. They are not kept for the repeat: a boundary that cannot be built would fail every step from then on, and
     * no area would get whole.
     */
    private async step(session: NearestBoundarySearchSession, entry: AreaEntry): Promise<void> {
        if (this.sessionEntry !== entry) {
            this.sessionEntry = entry;
            this.sessionRadiusNm = 0;
            session.setBoundaryFilter(entry.mask);
        }
        const radiusNm = Math.min(this.sessionRadiusNm + STEP_RADIUS_NM, entry.targetNm);
        const {removed, added} = await this.search(async () => {
            const answer = await session.searchNearest(entry.center.lat, entry.center.lon, UnitType.NMILE.convertTo(radiusNm, UnitType.METER), AREA_SEARCH_CAP);
            //Only a cylinder boundary can be a sector of the area; the others are not built (#583), and their removal is a no-op
            return {removed: answer.removed, added: await buildBoundaries(answer.added, isCylinderFacility)};
        });
        this.sessionRadiusNm = radiusNm;
        for (const id of removed) {
            this.sessionHeld.delete(id);
        }
        for (const boundary of added) {
            this.sessionHeld.set(boundary.facility.id, boundary);
        }
        if (!this.entries.includes(entry)) {
            return; //Nobody wants the area any more
        }
        //Every cylinder boundary this circle holds. A boundary that left an earlier circle of the entry is still a sector
        //of the area and stays in found
        for (const [id, boundary] of this.sessionHeld) {
            entry.found.set(id, boundary);
        }
        entry.searchedNm = Math.max(entry.searchedNm, radiusNm);
        this.updateArea(entry);

        //An error of one user keeps the answer from no other one; the tick reports the first
        const errors: unknown[] = [];
        for (const {user} of this.registrations.slice()) {
            if (entry.wantedBy.has(user)) {
                try {
                    await user.onAreaProgress();
                } catch (error) {
                    errors.push(error);
                }
            }
        }
        if (errors.length > 0) {
            throw errors[0];
        }
    }

    /** Stores what the user wants now; a user that wants nothing is forgotten */
    private register(user: AreaUser, entries: AreaEntry[]): void {
        const at = this.registrations.findIndex(r => r.user === user);
        if (at >= 0) {
            this.registrations.splice(at, 1);
        }
        if (entries.length > 0) {
            const behind = this.registrations.findIndex(r => r.user.priority > user.priority);
            this.registrations.splice(behind < 0 ? this.registrations.length : behind, 0, {user, entries});
        }
    }

    /**
     * The entry whose area has any of the boundaries: a whole one before one that is not, then the oldest. The key of an
     * area takes no part: a boundary is in exactly one area, while unrelated airports have areas of one name (AIRSPACE
     * CLASS C), and the key gets a suffix when two of them are in view
     */
    private findEntry(boundaries: readonly LodBoundary[]): AreaEntry | undefined {
        const matching = this.entries.filter(entry => boundaries.some(b => entry.areaIds.has(b.facility.id)));
        return matching.find(entry => entry.searchedNm >= entry.targetNm) ?? matching[0];
    }

    /** An entry that nobody wants yet and whose area updateArea computes */
    private createEntry(area: AirspaceArea): AreaEntry {
        const entry: AreaEntry = {
            number: this.nextNumber++, mask: areaSearchMask(suaTypeOfArea(area)), center: boxCenter(area.sectors[0].facility, new GeoPoint(0, 0)),
            searchedNm: 0, targetNm: 0, found: new Map(), wantedBy: new Map(), known: new Set(), area, areaIds: new Set(),
        };
        this.entries.push(entry);
        return entry;
    }

    /**
     * The area of the entry from everything known of it, and the radius its search must reach; nothing when the same
     * boundaries are known as before, since a grouping of an area with many neighbors takes time
     */
    private updateArea(entry: AreaEntry): void {
        const known = new Map<number, LodBoundary>();
        for (const boundaries of [...entry.wantedBy.values(), entry.found.values()]) {
            for (const boundary of boundaries) {
                if (!known.has(boundary.facility.id)) {
                    known.set(boundary.facility.id, boundary);
                }
            }
        }
        if (known.size === entry.known.size && [...known.keys()].every(id => entry.known.has(id))) {
            return;
        }
        entry.known = new Set(known.keys());
        //The groups come in the order of their first boundary, so the first one holds a boundary of a user, not a neighbor
        const [whole] = groupAreasWithBoundaries([...known.values()], SUA_SECTOR_KEY);
        entry.area = whole.area;
        entry.areaIds = new Set(whole.boundaries.map(b => b.facility.id));
        const targetNm = farthestCornerNm(whole.area, entry.center) + SECTOR_JOIN_DISTANCE_NM + AREA_SEARCH_MARGIN_NM;
        //#708: a search at NaN hangs the sim for good, so an area without a position is not searched
        entry.targetNm = Number.isNaN(targetNm) ? 0 : Math.min(MAX_AREA_RADIUS_NM, targetNm);
    }
}
