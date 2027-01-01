import {BoundaryFacility, BoundaryType, GeoPoint, LodBoundary, UnitType} from "@microsoft/msfs-sdk";
import {BoundaryUtils} from "./BoundaryUtils";

/**
 * A text that identifies a boundary by its type, its limits with their types, and every vector's type, position
 * (5 decimals, about a meter) and radius (whole meters). #410 took the copies of one airspace to share it; in the MSFS
 * 2024 navdata they do not (#548, see areCopies), so it now only keys an area that is not a Class B or C (see
 * AirspaceArea.key).
 */
export function airspaceAreaKey(facility: BoundaryFacility): string {
    let key = `${facility.type}|${facility.minAlt}|${facility.minAltType}|${facility.maxAlt}|${facility.maxAltType}`;
    for (const vector of facility.vectors) {
        key += `|${vector.type},${vector.lat.toFixed(5)},${vector.lon.toFixed(5)},${Math.round(vector.radius)}`;
    }
    return key;
}

/**
 * airspaceAreaKey once per facility: building it takes most of the time of a grouping (a few ms for 300 boundaries of
 * up to 80 vectors), while the search sessions hand out the same facility objects again and again (#548)
 */
const areaKeys = new WeakMap<BoundaryFacility, string>();

/**
 * The airspaceAreaKey of the facility, built on its first use and kept as long as the facility lives. The airspace
 * alert asks for it as soon as a boundary arrives, a boundary per task of its frame budget, so that its check after
 * the answer finds every key built (#583)
 */
export function cachedAreaKey(facility: BoundaryFacility): string {
    let key = areaKeys.get(facility);
    if (key === undefined) {
        key = airspaceAreaKey(facility);
        areaKeys.set(facility, key);
    }
    return key;
}

/** #548: the floors, and the ceilings, of two copies of one sector are at most this far apart, in meters (50 ft) */
const COPY_LIMIT_TOLERANCE_M = UnitType.FOOT.convertTo(50, UnitType.METER);
/** #548: each edge of the bounding boxes of two copies of one sector is at most this far apart, in degrees */
const COPY_BOX_TOLERANCE_DEG = 0.01;

/**
 * Whether two boundaries are copies of one sector (#410). The sim holds most airspaces two or three times, under other
 * names and ids. In the MSFS 2024 navdata the copies also differ slightly (#548, sim check 2026-11-28): the copies of a
 * Seattle Class B sector have 35, 37 and 15 vectors and boxes 0.001 degrees apart, and a MOA has copies with ceilings of
 * 3999 and 4000 ft and one with another floor altitude type. So two boundaries are copies when they have the same type,
 * floors within 50 ft and ceilings within 50 ft (the altitude types ignored), and bounding boxes within 0.01 degrees on
 * each edge.
 */
export function areCopies(a: BoundaryFacility, b: BoundaryFacility): boolean {
    return a.type === b.type
        && Math.abs(a.minAlt - b.minAlt) <= COPY_LIMIT_TOLERANCE_M
        && Math.abs(a.maxAlt - b.maxAlt) <= COPY_LIMIT_TOLERANCE_M
        && Math.abs(a.topLeft.lat - b.topLeft.lat) <= COPY_BOX_TOLERANCE_DEG
        && Math.abs(a.topLeft.long - b.topLeft.long) <= COPY_BOX_TOLERANCE_DEG
        && Math.abs(a.bottomRight.lat - b.bottomRight.lat) <= COPY_BOX_TOLERANCE_DEG
        && Math.abs(a.bottomRight.long - b.bottomRight.long) <= COPY_BOX_TOLERANCE_DEG;
}

/**
 * A union-find over the indices 0 to n-1, with path halving: near-linear for the few hundred boundaries of a search.
 * The earlier root stays, so a root is always the first member of its set.
 */
class UnionFind {
    private readonly parent: number[] = [];

    constructor(n: number) {
        for (let i = 0; i < n; i++) {
            this.parent.push(i);
        }
    }

    public find(i: number): number {
        const parent = this.parent;
        while (parent[i] !== i) {
            parent[i] = parent[parent[i]];
            i = parent[i];
        }
        return i;
    }

    public union(a: number, b: number): void {
        const rootA = this.find(a);
        const rootB = this.find(b);
        if (rootA < rootB) {
            this.parent[rootB] = rootA;
        } else if (rootB < rootA) {
            this.parent[rootA] = rootB;
        }
    }
}

/**
 * Joins the copies of each sector in the union-find (#410, #548). Only boundaries of the same type whose top edges lie
 * in the same or a neighboring bucket of COPY_BOX_TOLERANCE_DEG are compared, so the cost stays near-linear. The
 * union-find chains the relation: distinct areas of one type with limits within 50 ft whose box edges step by 0.01
 * degrees or less from one to the next would merge; the real sectors of one area have clearly different boxes.
 */
function joinCopies(facilities: BoundaryFacility[], sets: UnionFind): void {
    const buckets = new Map<number, number[]>();
    for (let i = 0; i < facilities.length; i++) {
        const facility = facilities[i];
        const cell = Math.floor(facility.topLeft.lat / COPY_BOX_TOLERANCE_DEG);
        for (let d = -1; d <= 1; d++) {
            const members = buckets.get(bucketKey(facility.type, cell + d));
            if (members !== undefined) {
                for (let m = 0; m < members.length; m++) {
                    if (areCopies(facility, facilities[members[m]])) {
                        sets.union(i, members[m]);
                    }
                }
            }
        }
        const key = bucketKey(facility.type, cell);
        const members = buckets.get(key);
        if (members === undefined) {
            buckets.set(key, [i]);
        } else {
            members.push(i);
        }
    }
}

/** A number for a type and a latitude bucket: the buckets of one type lie within ±9001 */
function bucketKey(type: BoundaryType, cell: number): number {
    return type * 100000 + cell;
}

/**
 * The boundaries a search session holds, as one area per group of copies (#410, #548). The session reports additions and
 * removals by id, so add and remove keep that per-id bookkeeping; areas() hands out one representative per group of
 * copies: the copy with the shortest name, ties by the lowest id (the plain names, like SEATTLE, tend to be the short
 * ones). When the representative is removed and other copies stay, the next one takes over. groupedAreas() also joins
 * the sectors of a Class B or C area (#523).
 */
export class AirspaceAreas {
    private readonly boundaries = new Map<number, LodBoundary>();

    /** Adds a boundary; one with the same id replaces the old one */
    public add(boundary: LodBoundary): void {
        const id = boundary.facility.id;
        this.boundaries.set(id, boundary);
    }

    public remove(id: number): void {
        this.boundaries.delete(id);
    }

    /** One boundary per group of copies, in the order of the first copy of each group that was added */
    public areas(): LodBoundary[] {
        const boundaries = [...this.boundaries.values()];
        const sets = new UnionFind(boundaries.length);
        joinCopies(boundaries.map(b => b.facility), sets);
        const best = new Map<number, LodBoundary>();
        for (let i = 0; i < boundaries.length; i++) {
            const root = sets.find(i);
            const current = best.get(root);
            if (current === undefined || isBetterRepresentative(boundaries[i].facility, current.facility)) {
                best.set(root, boundaries[i]);
            }
        }
        return [...best.values()];
    }

    /** The held boundaries as areas, see groupAirspaceAreas (#523) */
    public groupedAreas(sectorKey: SectorKey = DEFAULT_SECTOR_KEY): AirspaceArea[] {
        return groupBoundaries([...this.boundaries.values()], undefined, sectorKey);
    }

    /** Every held boundary, every copy included, in the order they were added */
    public copies(): LodBoundary[] {
        return [...this.boundaries.values()];
    }
}

/**
 * One airspace area as the unit knows it: a group of copies (#410, #548), and for Class B and C every sector of the
 * area (#523).
 */
export interface AirspaceArea {
    /**
     * A Class B or C area: its type and the shortest name over its copies (ties by the smallest name), so that a sector
     * entering or leaving the search keeps the key; two unrelated areas of that type and name in one grouping also take
     * the smallest airspaceAreaKey of their copies. Any other area, and a Class B or C without a name, is a single group
     * of copies and keyed by the smallest airspaceAreaKey of its copies (#548)
     */
    readonly key: string;
    /** The shortest name over all copies of all sectors, ties by the lowest id */
    readonly name: string;
    readonly type: BoundaryType;
    /**
     * One boundary per sector, its geometry for the lateral checks (isInsideArea, intersectsArea, distanceToAreaNm):
     * the copy with the most vectors, ties by the lowest id. The copy with the shortest name is often the coarsest
     * outline (the Seattle Class B sector F copies: SEATTLE 15 vectors, the others 35 and 37), so it gives the name only
     * (#548)
     */
    readonly sectors: LodBoundary[];
}

/**
 * Groups boundaries into areas: two boundaries belong to one area when they are copies of each other (areCopies, #410,
 * #548), or when both are Class B, or both Class C, with the same name and bounding boxes within 10 NM of each other
 * (the sectors of one area, #523). Every copy takes part, not only the representative, because the representative of
 * one sector may have another name than the other sectors: the Seattle sectors are joined through their copies named
 * SEATTLE. The areas come in the order of their first boundary in the input.
 * @param boundaries
 * @param areaOf If given, filled with the area of each boundary, at the boundary's index in the input
 */
export function groupAirspaceAreas(boundaries: Iterable<LodBoundary>, areaOf?: AirspaceArea[],
                                   sectorKey: SectorKey = DEFAULT_SECTOR_KEY): AirspaceArea[] {
    return groupBoundaries([...boundaries], areaOf, sectorKey);
}

/** An area with the boundaries it is made of */
export interface AreaWithBoundaries {
    readonly area: AirspaceArea;
    /** Every boundary of the input that belongs to the area, every copy included, in the input's order */
    readonly boundaries: readonly LodBoundary[];
}

/** groupAirspaceAreas with the boundaries of each area, which the area itself does not name: its sectors hold one copy each (#699) */
export function groupAreasWithBoundaries(boundaries: LodBoundary[], sectorKey: SectorKey): AreaWithBoundaries[] {
    const areaOf: AirspaceArea[] = [];
    const boundariesOf = new Map<AirspaceArea, LodBoundary[]>();
    for (const area of groupAirspaceAreas(boundaries, areaOf, sectorKey)) {
        boundariesOf.set(area, []);
    }
    for (let i = 0; i < boundaries.length; i++) {
        boundariesOf.get(areaOf[i])!.push(boundaries[i]);
    }
    return Array.from(boundariesOf, ([area, members]) => ({area, boundaries: members}));
}

/**
 * The key by which a unit joins the sectors of one area: two boundaries join when their keys are equal and not null and
 * their bounding boxes lie within 10 NM of each other. Null joins nothing by key. The key of an area is the shortest
 * non-null key over its members, ties by the smallest.
 */
export type SectorKey = (facility: BoundaryFacility) => string | null;

/** A Class B or C with a name: its type and name (#523). The key of a caller that passes none of its own */
export const DEFAULT_SECTOR_KEY: SectorKey = facility =>
    isSectorType(facility.type) && facility.name !== "" ? `${facility.type}|${facility.name}` : null;

function groupBoundaries(boundaries: LodBoundary[], areaOf: AirspaceArea[] | undefined, sectorKey: SectorKey): AirspaceArea[] {
    const facilities = boundaries.map(b => b.facility);
    //The sectors: each a group of copies (#410, #548)
    const copySets = new UnionFind(boundaries.length);
    joinCopies(facilities, copySets);
    //The areas: the groups of copies, and the sectors of a Class B or C joined by name (#523)
    const areaSets = new UnionFind(boundaries.length);
    //#523: the boundaries of each Class B or C type and name; a new one joins those whose boxes are near its own. Only a
    //bucket is compared, so the cost stays near-linear
    const membersOfSectorName = new Map<string, number[]>();
    //Each boundary's sector key, asked once per grouping (#583)
    const sectorNames: (string | null)[] = [];
    for (let i = 0; i < boundaries.length; i++) {
        areaSets.union(i, copySets.find(i));
        const facility = facilities[i];
        //A boundary without a key joins nothing by key, or every nameless sector around would be one area
        const sectorName = sectorKey(facility);
        sectorNames.push(sectorName);
        if (sectorName !== null) {
            const members = membersOfSectorName.get(sectorName);
            if (members === undefined) {
                membersOfSectorName.set(sectorName, [i]);
            } else {
                for (let m = 0; m < members.length; m++) {
                    //A member already in the boundary's area joins nothing new: the box distance, the most of a grouping's
                    //time with many sectors of one name, is skipped (#583)
                    if (areaSets.find(i) !== areaSets.find(members[m])
                        && boxDistanceNm(facility, facilities[members[m]]) <= SECTOR_JOIN_DISTANCE_NM) {
                        areaSets.union(i, members[m]);
                    }
                }
                members.push(i);
            }
        }
    }

    interface Group {
        //The smallest airspaceAreaKey over the copies
        key: string,
        //The shortest non-null sector key over the copies, ties by the smallest, null if there is none
        sectorName: string | null,
        best: LodBoundary,
        //The most detailed copy of each group of copies, in the order of the first copy of each group (#548)
        sectors: Map<number, LodBoundary>,
    }

    const groups = new Map<number, Group>();
    for (let i = 0; i < boundaries.length; i++) {
        const root = areaSets.find(i);
        const copyRoot = copySets.find(i);
        const boundary = boundaries[i];
        const key = cachedAreaKey(boundary.facility);
        const group = groups.get(root);
        const sectorName = sectorNames[i];
        if (group === undefined) {
            groups.set(root, {key, sectorName, best: boundary, sectors: new Map([[copyRoot, boundary]])});
            continue;
        }
        if (key < group.key) {
            group.key = key;
        }
        if (sectorName !== null && (group.sectorName === null || isBetterSectorKey(sectorName, group.sectorName))) {
            group.sectorName = sectorName;
        }
        if (isBetterRepresentative(boundary.facility, group.best.facility)) {
            group.best = boundary;
        }
        const sector = group.sectors.get(copyRoot);
        if (sector === undefined || isMoreDetailed(boundary.facility, sector.facility)) {
            group.sectors.set(copyRoot, boundary);
        }
    }

    //#523: a Class B or C area is keyed by its type and name, so a sector entering or leaving the search keeps the key (and
    //the alert's messages). The name is the shortest one, ties by the smallest: in the MSFS 2024 navdata every sector of
    //the Seattle Class B has a copy named SEATTLE, while the longer names (ANM WA B SEATTLE (N)) differ per sector (#548).
    //Any other area is a single group of copies, keyed by the smallest airspaceAreaKey of its copies (#548). That key
    //stays while the same copies are held, whichever is shown and in whatever order they come, so a change of the shown
    //copy posts no second message (#410, #412). It changes when the copy with the smallest key leaves the search while
    //another stays, or a copy with a smaller key enters: the alert then takes the area for a new one and posts its message
    //again. The copies of one area have nearly the same box, so the search finds and drops them together
    const nameKeyCount = new Map<string, number>();
    for (const group of groups.values()) {
        if (group.sectorName !== null) {
            nameKeyCount.set(group.sectorName, (nameKeyCount.get(group.sectorName) ?? 0) + 1);
        }
    }

    const areas: AirspaceArea[] = [];
    const areaOfRoot = new Map<number, AirspaceArea>();
    for (const [root, group] of groups) {
        const type = group.best.facility.type;
        let key = group.key;
        if (group.sectorName !== null) {
            key = group.sectorName;
            if (nameKeyCount.get(key)! > 1) {
                //Two unrelated areas of the same generic name are in the search: each also takes the smallest copy key
                //of its copies. Rare, and the only case where a sector entering the search may re-key an area
                key += `|${group.key}`;
            }
        }
        const area = {key, name: group.best.facility.name, type, sectors: [...group.sectors.values()]};
        areas.push(area);
        areaOfRoot.set(root, area);
    }
    if (areaOf !== undefined) {
        for (let i = 0; i < boundaries.length; i++) {
            areaOf[i] = areaOfRoot.get(areaSets.find(i))!;
        }
    }
    return areas;
}

/** Whether the point is laterally inside any sector of the area */
export function isInsideArea(area: AirspaceArea, lat: number, lon: number): boolean {
    for (let i = 0; i < area.sectors.length; i++) {
        if (BoundaryUtils.isInside(area.sectors[i], lat, lon)) {
            return true;
        }
    }
    return false;
}

/** Whether the line between the two points meets any sector of the area */
export function intersectsArea(area: AirspaceArea, lat1: number, lon1: number, lat2: number, lon2: number): boolean {
    for (let i = 0; i < area.sectors.length; i++) {
        if (BoundaryUtils.intersects(area.sectors[i], lat1, lon1, lat2, lon2)) {
            return true;
        }
    }
    return false;
}

/** The distance from the point to the nearest sector of the area, in NM */
export function distanceToAreaNm(area: AirspaceArea, lat: number, lon: number): number {
    let nearest = Infinity;
    for (let i = 0; i < area.sectors.length; i++) {
        nearest = Math.min(nearest, BoundaryUtils.distanceToBoundaryNm(area.sectors[i], lat, lon));
    }
    return nearest;
}

/**
 * The distance in NM from the point to the nearest edge of any sector of the area, inside or outside, and that edge
 * point written into out; Infinity and out untouched for an area without shapes
 */
export function nearestEdgePointOfArea(area: AirspaceArea, lat: number, lon: number, out: GeoPoint): number {
    let nearest = Infinity;
    for (let i = 0; i < area.sectors.length; i++) {
        const distance = BoundaryUtils.nearestEdgePoint(area.sectors[i], lat, lon, sectorEdge);
        if (distance < nearest) {
            nearest = distance;
            out.set(sectorEdge.lat, sectorEdge.lon);
        }
    }
    return nearest;
}

/** The edge point of one sector, before the nearest sector is known */
const sectorEdge = new GeoPoint(0, 0);

/**
 * #523: sectors of the same Class B or C type and name join only within this distance between their bounding boxes. The
 * sectors of one area touch, while generic names such as AIRSPACE CLASS C occur at unrelated airports
 */
export const SECTOR_JOIN_DISTANCE_NM = 10;

/**
 * The distance between the bounding boxes of two boundaries in NM, 0 when they overlap. A flat approximation, good
 * enough to tell touching sectors from another airport: the longitude gap is scaled at the latitude nearer the pole.
 */
function boxDistanceNm(a: BoundaryFacility, b: BoundaryFacility): number {
    const latGap = Math.max(0, b.bottomRight.lat - a.topLeft.lat, a.bottomRight.lat - b.topLeft.lat);
    //No arrays: the groupings compare many pairs of one name in a frame (#583)
    const aWest = westOf(a);
    const aEast = eastOf(a);
    const bWest = westOf(b);
    const bEast = eastOf(b);
    let lonGap = Infinity;
    for (let shift = -360; shift <= 360; shift += 360) {
        lonGap = Math.min(lonGap, Math.max(0, bWest + shift - aEast, aWest - (bEast + shift)));
    }
    const lat = Math.max(Math.abs(a.topLeft.lat), Math.abs(a.bottomRight.lat), Math.abs(b.topLeft.lat), Math.abs(b.bottomRight.lat));
    const lonGapNm = lonGap * 60 * Math.cos(Math.min(lat, 90) * Math.PI / 180);
    return Math.hypot(latGap * 60, lonGapNm);
}

/**
 * The west longitude of the box. As in BoundaryUtils.isInside, a box wider than 180 degrees is one that crosses the date
 * line: its west and east swap, and its east lies beyond 180 (eastOf)
 */
function westOf(facility: BoundaryFacility): number {
    const west = facility.topLeft.long;
    const east = facility.bottomRight.long;
    return east - west > 180 ? east : west;
}

/** The east longitude of the box, beyond 180 when the box crosses the date line (westOf) */
function eastOf(facility: BoundaryFacility): number {
    const west = facility.topLeft.long;
    const east = facility.bottomRight.long;
    return east - west > 180 ? west + 360 : east;
}

/** Class B and C areas are held as several sectors that the grouping joins by name (#523) */
function isSectorType(type: BoundaryType): boolean {
    return type === BoundaryType.ClassB || type === BoundaryType.ClassC;
}

/** #548: the shortest key, ties by the smallest, so that the key of an area does not follow the ids of its copies */
function isBetterSectorKey(candidate: string, current: string): boolean {
    if (candidate.length !== current.length) {
        return candidate.length < current.length;
    }
    return candidate < current;
}

/** #548: the copy with the most vectors, ties by the lowest id, is the geometry of a sector */
function isMoreDetailed(candidate: BoundaryFacility, current: BoundaryFacility): boolean {
    if (candidate.vectors.length !== current.vectors.length) {
        return candidate.vectors.length > current.vectors.length;
    }
    return candidate.id < current.id;
}

function isBetterRepresentative(candidate: BoundaryFacility, current: BoundaryFacility): boolean {
    if (candidate.name.length !== current.name.length) {
        return candidate.name.length < current.name.length;
    }
    return candidate.id < current.id;
}
