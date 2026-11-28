import {BoundaryFacility, BoundaryType, LodBoundary} from "@microsoft/msfs-sdk";
import {BoundaryUtils} from "./BoundaryUtils";

/**
 * The sim holds most airspaces two or three times, as separate boundaries with the same type, limits and vectors but
 * different names and ids (#410). The key identifies such a group of copies: the type, the limits with their types, and
 * every vector's type, position (5 decimals, about a meter) and radius (whole meters).
 */
export function airspaceAreaKey(facility: BoundaryFacility): string {
    let key = `${facility.type}|${facility.minAlt}|${facility.minAltType}|${facility.maxAlt}|${facility.maxAltType}`;
    for (const vector of facility.vectors) {
        key += `|${vector.type},${vector.lat.toFixed(5)},${vector.lon.toFixed(5)},${Math.round(vector.radius)}`;
    }
    return key;
}

/**
 * The boundaries a search session holds, as one area per group of identical copies (#410). The session reports
 * additions and removals by id, so add and remove keep that per-id bookkeeping; areas() hands out one representative per
 * key: the copy with the shortest name, ties by the lowest id (the plain names, like SEATTLE, tend to be the short ones).
 * When the representative is removed and other copies stay, the next one takes over. groupedAreas() also joins the
 * sectors of a Class B or C area (#523).
 */
export class AirspaceAreas {
    private readonly boundaries = new Map<number, LodBoundary>();
    private readonly keys = new Map<number, string>();

    /** Adds a boundary; one with the same id replaces the old one */
    public add(boundary: LodBoundary): void {
        const id = boundary.facility.id;
        this.boundaries.set(id, boundary);
        this.keys.set(id, airspaceAreaKey(boundary.facility));
    }

    public remove(id: number): void {
        this.boundaries.delete(id);
        this.keys.delete(id);
    }

    /** One boundary per area, in the order of the first copy of each area that was added */
    public areas(): LodBoundary[] {
        const best = new Map<string, LodBoundary>();
        for (const [id, boundary] of this.boundaries) {
            const key = this.keys.get(id)!;
            const current = best.get(key);
            if (current === undefined || isBetterRepresentative(boundary.facility, current.facility)) {
                best.set(key, boundary);
            }
        }
        return [...best.values()];
    }

    /** The held boundaries as areas, see groupAirspaceAreas (#523) */
    public groupedAreas(): AirspaceArea[] {
        const boundaries: LodBoundary[] = [];
        const keys: string[] = [];
        for (const [id, boundary] of this.boundaries) {
            boundaries.push(boundary);
            keys.push(this.keys.get(id)!);
        }
        return groupWithKeys(boundaries, keys);
    }

    /** Every held boundary, every copy included, in the order they were added */
    public copies(): LodBoundary[] {
        return [...this.boundaries.values()];
    }
}

/**
 * One airspace area as the unit knows it: a group of copies (#410), and for Class B and C every sector of the area
 * (#523).
 */
export interface AirspaceArea {
    /**
     * A Class B or C area: its type and the smallest name over its copies, so that a sector entering or leaving the
     * search keeps the key; two unrelated areas of that type and name in one grouping also take the smallest copy key
     * of their sectors. Any other area, and a Class B or C without a name, is a single group of copies and keyed
     * by its airspaceAreaKey (#410)
     */
    readonly key: string;
    /** The shortest name over all copies of all sectors, ties by the lowest id */
    readonly name: string;
    readonly type: BoundaryType;
    /** One boundary per sector: the copy with the shortest name, ties by the lowest id (#410) */
    readonly sectors: LodBoundary[];
}

/**
 * Groups boundaries into areas: two boundaries belong to one area when they are copies of each other (the same
 * airspaceAreaKey, #410), or when both are Class B, or both Class C, with the same name and bounding boxes within 10 NM
 * of each other (the sectors of one area, #523). Every copy takes part, not only the representative, because the representative of one sector may have another name
 * than the other sectors. The areas come in the order of their first boundary in the input.
 * @param boundaries
 * @param areaOf If given, filled with the area of each boundary, at the boundary's index in the input
 */
export function groupAirspaceAreas(boundaries: Iterable<LodBoundary>, areaOf?: AirspaceArea[]): AirspaceArea[] {
    const list = [...boundaries];
    return groupWithKeys(list, list.map(b => airspaceAreaKey(b.facility)), areaOf);
}

function groupWithKeys(boundaries: LodBoundary[], keys: string[], areaOf?: AirspaceArea[]): AirspaceArea[] {
    //A union-find over the indices, with path halving: near-linear for the hundred or so boundaries of a search
    const parent: number[] = [];
    const find = (i: number): number => {
        while (parent[i] !== i) {
            parent[i] = parent[parent[i]];
            i = parent[i];
        }
        return i;
    };
    const union = (a: number, b: number): void => {
        const rootA = find(a);
        const rootB = find(b);
        if (rootA !== rootB) {
            //The earlier root stays, so a root is always the first member of its area in the input
            if (rootA < rootB) {
                parent[rootB] = rootA;
            } else {
                parent[rootA] = rootB;
            }
        }
    };

    const firstOfKey = new Map<string, number>();
    //#523: the boundaries of each Class B or C type and name; a new one joins those whose boxes are near its own. Only a
    //bucket is compared, so the cost stays near-linear
    const membersOfSectorName = new Map<string, number[]>();
    for (let i = 0; i < boundaries.length; i++) {
        parent.push(i);
        const keyFirst = firstOfKey.get(keys[i]);
        if (keyFirst === undefined) {
            firstOfKey.set(keys[i], i);
        } else {
            union(i, keyFirst);
        }
        const facility = boundaries[i].facility;
        //A boundary without a name joins nothing by name, or every nameless sector around would be one area
        if (isSectorType(facility.type) && facility.name !== "") {
            const sectorName = `${facility.type}|${facility.name}`;
            const members = membersOfSectorName.get(sectorName);
            if (members === undefined) {
                membersOfSectorName.set(sectorName, [i]);
            } else {
                for (let m = 0; m < members.length; m++) {
                    if (boxDistanceNm(facility, boundaries[members[m]].facility) <= SECTOR_JOIN_DISTANCE_NM) {
                        union(i, members[m]);
                    }
                }
                members.push(i);
            }
        }
    }

    interface Group {
        //The copy key of the first member; the only one of a group that is not joined by name
        key: string,
        //Class B and C: the smallest non-empty name over the copies, null if there is none
        sectorName: string | null,
        best: LodBoundary,
        //One representative per copy key, in the order of the first copy of each key
        sectors: Map<string, LodBoundary>,
    }

    const groups = new Map<number, Group>();
    for (let i = 0; i < boundaries.length; i++) {
        const root = find(i);
        const boundary = boundaries[i];
        const key = keys[i];
        const group = groups.get(root);
        const name = boundary.facility.name;
        const sectorName = isSectorType(boundary.facility.type) && name !== "" ? name : null;
        if (group === undefined) {
            groups.set(root, {key, sectorName, best: boundary, sectors: new Map([[key, boundary]])});
            continue;
        }
        if (sectorName !== null && (group.sectorName === null || sectorName < group.sectorName)) {
            group.sectorName = sectorName;
        }
        if (isBetterRepresentative(boundary.facility, group.best.facility)) {
            group.best = boundary;
        }
        const sector = group.sectors.get(key);
        if (sector === undefined) {
            group.sectors.set(key, boundary);
        } else if (isBetterRepresentative(boundary.facility, sector.facility)) {
            group.sectors.set(key, boundary);
        }
    }

    //#523: a Class B or C area is keyed by its type and name, so a sector entering or leaving the search keeps the key (and
    //the alert's messages). Any other area is a single group of copies, keyed by its airspaceAreaKey (#410)
    const nameKeyCount = new Map<string, number>();
    for (const group of groups.values()) {
        if (group.sectorName !== null) {
            const nameKey = `${group.best.facility.type}|${group.sectorName}`;
            nameKeyCount.set(nameKey, (nameKeyCount.get(nameKey) ?? 0) + 1);
        }
    }

    const areas: AirspaceArea[] = [];
    const areaOfRoot = new Map<number, AirspaceArea>();
    for (const [root, group] of groups) {
        const type = group.best.facility.type;
        let key = group.key;
        if (group.sectorName !== null) {
            key = `${type}|${group.sectorName}`;
            if (nameKeyCount.get(key)! > 1) {
                //Two unrelated areas of the same generic name are in the search: each also takes the smallest copy key
                //of its sectors. Rare, and the only case where a sector entering the search may re-key an area
                let smallest: string | null = null;
                for (const sectorKey of group.sectors.keys()) {
                    if (smallest === null || sectorKey < smallest) {
                        smallest = sectorKey;
                    }
                }
                key += `|${smallest}`;
            }
        }
        const area = {key, name: group.best.facility.name, type: group.best.facility.type, sectors: [...group.sectors.values()]};
        areas.push(area);
        areaOfRoot.set(root, area);
    }
    if (areaOf !== undefined) {
        for (let i = 0; i < boundaries.length; i++) {
            areaOf[i] = areaOfRoot.get(find(i))!;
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
 * #523: sectors of the same Class B or C type and name join only within this distance between their bounding boxes. The
 * sectors of one area touch, while generic names such as AIRSPACE CLASS C occur at unrelated airports
 */
const SECTOR_JOIN_DISTANCE_NM = 10;

/**
 * The distance between the bounding boxes of two boundaries in NM, 0 when they overlap. A flat approximation, good
 * enough to tell touching sectors from another airport: the longitude gap is scaled at the latitude nearer the pole.
 */
function boxDistanceNm(a: BoundaryFacility, b: BoundaryFacility): number {
    const latGap = Math.max(0, b.bottomRight.lat - a.topLeft.lat, a.bottomRight.lat - b.topLeft.lat);
    const [aWest, aEast] = lonInterval(a);
    const [bWest, bEast] = lonInterval(b);
    let lonGap = Infinity;
    for (const shift of [-360, 0, 360]) {
        lonGap = Math.min(lonGap, Math.max(0, bWest + shift - aEast, aWest - (bEast + shift)));
    }
    const lat = Math.max(Math.abs(a.topLeft.lat), Math.abs(a.bottomRight.lat), Math.abs(b.topLeft.lat), Math.abs(b.bottomRight.lat));
    const lonGapNm = lonGap * 60 * Math.cos(Math.min(lat, 90) * Math.PI / 180);
    return Math.hypot(latGap * 60, lonGapNm);
}

/** The west and east longitude of the box, the east one beyond 180 when the box crosses the date line */
function lonInterval(facility: BoundaryFacility): [number, number] {
    const west = facility.topLeft.long;
    const east = facility.bottomRight.long;
    //As in BoundaryUtils.isInside: a box wider than 180 degrees is one that crosses the date line
    return east - west > 180 ? [east, west + 360] : [west, east];
}

/** Class B and C areas are held as several sectors that the grouping joins by name (#523) */
function isSectorType(type: BoundaryType): boolean {
    return type === BoundaryType.ClassB || type === BoundaryType.ClassC;
}

function isBetterRepresentative(candidate: BoundaryFacility, current: BoundaryFacility): boolean {
    if (candidate.name.length !== current.name.length) {
        return candidate.name.length < current.name.length;
    }
    return candidate.id < current.id;
}
