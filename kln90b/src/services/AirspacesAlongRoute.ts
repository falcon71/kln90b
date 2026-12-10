import {GeoCircle, GeoPoint, LatLonInterface, LodBoundary, UnitType} from "@microsoft/msfs-sdk";
import {NearestUtils} from "@klncore/data/navdata/NearestUtils";
import {BoundaryUtils} from "@klncore/data/navdata/BoundaryUtils";
import {AirspaceArea, groupAirspaceAreas, intersectsArea, isInsideArea} from "@klncore/data/navdata/AirspaceAreas";
import {isEnRouteBlock} from "@klncore/data/navdata/TerminalAirspace";
import {SUA_SEARCH_FILTER, SUA_SECTOR_KEY, suaTypeOf} from "@klncore/data/navdata/SuaRules";
import {NauticalMiles} from "@klncore/data/Units";


interface SplittedLeg {
    fromIdx: number,
    searchRadius: NauticalMiles,
    coord: LatLonInterface,
}

const MAX_SEARCH_RADIUS = 25;

/** #572: the most areas one search circle asks for. The sim fills a capped answer in no order of distance, so the cap must never bite */
const ROUTE_SEARCH_CAP = 5000;

// A leg shorter than this (about 2 mm) is searched at its point, see splitLeg (#391)
const MIN_LEG_LENGTH: NauticalMiles = 1e-6;

const CACHED_POINT = new GeoPoint(0, 0);


/**
 * This splits a long leg into several smaller chunks, so that we get all airspaces along the leg.
 * The circles are choosen between the legs, so that the fewest amount of waypoints are generated.
 * @param idx The index of the from waypoint. This allows to match the result with the original legs.
 * @param from
 * @param to
 * @param maxDist The radius of the circles is a tradeoff. Each answer stalls the frame in proportion to its size, and TRI
 *                shows COMPUTING while it waits (#547), so one big circle with all its far-off areas is worse than
 *                more, smaller circles, although each call to Coherent takes its own time. 25 NM (#572) keeps an
 *                answer small enough that the cap of ROUTE_SEARCH_CAP never has to cut it.
 */
function splitLeg(idx: number, from: LatLonInterface, to: LatLonInterface, maxDist: NauticalMiles = MAX_SEARCH_RADIUS): SplittedLeg[] {
    const circle = new GeoCircle(new Float64Array(3), 0);
    CACHED_POINT.set(from);
    const dist = UnitType.GA_RADIAN.convertTo(CACHED_POINT.distance(to), UnitType.NMILE);

    if (dist < MIN_LEG_LENGTH) {
        //#391: a leg without length is searched at its point; the split below would divide 0 by 0, and
        //setAsGreatCircle has no circle through one point. Below the threshold the circle degenerates as well.
        return [{fromIdx: idx, coord: from, searchRadius: 0}];
    }

    const numResults = Math.ceil(dist / (maxDist * 2));

    const diameter = dist / numResults;
    const radius = diameter / 2;
    const diameterGA = UnitType.NMILE.convertTo(diameter, UnitType.GA_RADIAN);
    const radiusGA = UnitType.NMILE.convertTo(radius, UnitType.GA_RADIAN);

    const splittedLegs: SplittedLeg[] = [{fromIdx: idx, coord: from, searchRadius: radius}];

    circle.setAsGreatCircle(from, to);

    for (let i = 0; i < numResults; i++) {
        const wpt = new GeoPoint(0, 0);
        circle.offsetDistanceAlong(from, radiusGA + diameterGA * i, wpt);
        splittedLegs.push({fromIdx: idx, coord: wpt, searchRadius: radius});
    }


    console.log(`Route with ${dist}nm distance splitted into legs every ${radius}nm`, splittedLegs);

    return splittedLegs;
}

/**
 * Returns the airspace areas along the route, in the order the route first meets them (TRI 2, 4 and 6). An area is on the
 * route when any of its sectors meets a leg, or on the first leg holds the start (#523).
 * @param route
 * @param utils
 */
export async function airspacesAlongRoute(route: LatLonInterface[], utils: NearestUtils): Promise<AirspaceArea[]> {
    if (route.length < 2) {
        throw new Error("airspacesAlongRoute requires at least two waypoints");
    }


    const legs: SplittedLeg[] = [];
    for (let i = 1; i < route.length; i++) {
        legs.push(...splitLeg(i - 1, route[i - 1], route[i]));
    }
    //#523: NearestUtils holds only what its latest search circle found, so one search may see only some sectors of an
    //area. Every copy of every search is collected, and all of them are grouped once at the end
    const copiesPerLeg: LodBoundary[][] = Array.from({length: route.length - 1}, (): LodBoundary[] => []);
    const copies = new Map<number, LodBoundary>();
    for (const leg of legs) {
        //#582: the core's SUA rules, as the alert's: Class A to E and the restrictive types, kept only with an SUA type, so
        //that TMAs and CTAs are listed (3-39, 5-1) and a plain Class A, D or E and Europe's en-route blocks (#571) are not
        const found = await utils.getAirspaceCopies(leg.coord.lat, leg.coord.lon, UnitType.METER.convertFrom(leg.searchRadius, UnitType.NMILE), ROUTE_SEARCH_CAP, SUA_SEARCH_FILTER);
        for (const copy of found) {
            if (suaTypeOf(copy.facility) === null) {
                continue;
            }
            copiesPerLeg[leg.fromIdx].push(copy);
            if (!copies.has(copy.facility.id)) {
                copies.set(copy.facility.id, copy);
            }
        }
    }

    const areaOf: AirspaceArea[] = [];
    const copyList = [...copies.values()];
    groupAirspaceAreas(copyList, areaOf, SUA_SECTOR_KEY); //#582: a TMA's or CTA's sectors join by their stem
    const areaOfCopy = new Map<number, AirspaceArea>();
    for (let i = 0; i < copyList.length; i++) {
        areaOfCopy.set(copyList[i].facility.id, areaOf[i]);
    }

    console.log(route, copiesPerLeg);
    const foundAreas: AirspaceArea[] = [];
    const found = new Set<AirspaceArea>();

    for (let i = 1; i < route.length; i++) {
        const from = route[i - 1];
        const to = route[i];
        const checked = new Set<AirspaceArea>();
        for (const copy of copiesPerLeg[i - 1]) {
            const area = areaOfCopy.get(copy.facility.id)!;
            if (found.has(area) || checked.has(area)) {
                continue;
            }
            checked.add(area);
            if (intersectsArea(area, from.lat, from.lon, to.lat, to.lon) || (i == 1 && isInsideArea(area, from.lat, from.lon))) {
                foundAreas.push(area);
                found.add(area);
            }
        }
    }


    return foundAreas;
}

interface HalfAirspaceIntersection {
    legIdx: number,
    intersection: GeoPoint,
    /** The distance from the leg's start */
    distFromIntersection: NauticalMiles,
    /** #508: the distance from the route's start, along the legs */
    alongRoute: NauticalMiles,
}


export interface AirspaceIntersection {
    legIdx: number,
    airspaceFrom: LodBoundary,
    airspaceTo: LodBoundary,
    intersection: GeoPoint,
}

/** #508: crossings closer than this along the route are one crossing */
const SAME_CROSSING_DISTANCE: NauticalMiles = 1;
/** #508: the Centers of a crossing are those that hold the points this far before and after it along the route */
const PROBE_DISTANCE: NauticalMiles = 0.5;
/** #508: a hit this close to the route's start or end lies on the start or end waypoint */
const ROUTE_END_DISTANCE: NauticalMiles = 0.01;

/**
 * Returns detailed information on each airspace crossing on the route (CTR 1, 5-25 to 5-27)
 * @param route
 * @param utils
 * @param filter
 */
export async function airspaceIntersectionsAlongRoute(route: LatLonInterface[], utils: NearestUtils, filter: number): Promise<AirspaceIntersection[]> {
    if (route.length < 2) {
        throw new Error("airspacesAlongRoute requires at least two waypoints");
    }

    const legs: SplittedLeg[] = [];
    for (let i = 1; i < route.length; i++) {
        legs.push(...splitLeg(i - 1, route[i - 1], route[i]));
    }
    const airspaces: LodBoundary[][] = Array.from({length: route.length - 1}, (): LodBoundary[] => []);
    for (const leg of legs) {
        const found = await utils.getAirspaces(leg.coord.lat, leg.coord.lon, UnitType.METER.convertFrom(leg.searchRadius, UnitType.NMILE), ROUTE_SEARCH_CAP, filter);
        airspaces[leg.fromIdx].push(...found.filter(b => !isEnRouteBlock(b.facility))); //#571
    }

    console.log(route, airspaces);
    const foundIntersections: HalfAirspaceIntersection[] = [];

    const legStarts = alongRouteOfWaypoints(route);
    for (let i = 1; i < route.length; i++) {
        foundIntersections.push(...getAirspacesForLeg(i, route, airspaces, legStarts[i - 1]));
    }

    console.log("all intersections", foundIntersections);

    return cleanup(foundIntersections, route, airspaces, legStarts);
}

/** #508: the distance of each route waypoint from the route's start, along the legs */
function alongRouteOfWaypoints(route: LatLonInterface[]): NauticalMiles[] {
    const result: NauticalMiles[] = [0];
    for (let i = 1; i < route.length; i++) {
        CACHED_POINT.set(route[i - 1]);
        result.push(result[i - 1] + UnitType.GA_RADIAN.convertTo(CACHED_POINT.distance(route[i]), UnitType.NMILE));
    }
    return result;
}

function getAirspacesForLeg(i: number, route: LatLonInterface[], airspaces: LodBoundary[][], legStart: NauticalMiles): HalfAirspaceIntersection[] {
    const from = route[i - 1];
    const to = route[i];

    const airspacesForLeg = airspaces[i - 1];
    const foundIntersections: HalfAirspaceIntersection[] = [];
    for (const airspace of airspacesForLeg) {
        const intersections = BoundaryUtils.getIntersections(airspace, from.lat, from.lon, to.lat, to.lon);
        for (const intersection of intersections) {
            const distFromIntersection = UnitType.GA_RADIAN.convertTo(intersection.distance(from), UnitType.NMILE);
            foundIntersections.push({
                legIdx: i,
                intersection: intersection,
                distFromIntersection: distFromIntersection,
                alongRoute: legStart + distFromIntersection,
            });
        }
    }

    return foundIntersections.sort((a, b) => a.distFromIntersection - b.distFromIntersection);
}

/**
 * #508: groups the boundary hits into crossings and takes each crossing's Centers from position. A Center waypoint lies
 * on the boundary at a leg end, where the hit is found on both legs, on one or on neither, depending on rounding. So the
 * hits within 1 NM are one crossing, and a route waypoint where the Center changes is a crossing even when no leg hit
 * it. The Centers are those that hold a point just before and just after the crossing, not the order of the hits.
 */
function cleanup(intersections: HalfAirspaceIntersection[], route: LatLonInterface[], airspaces: LodBoundary[][], legStarts: NauticalMiles[]): AirspaceIntersection[] {
    const boundaries = uniqueBoundaries(airspaces);
    //A route that starts or ends on a boundary crosses nothing there: it has no Center before its start or after its end
    const end = legStarts[legStarts.length - 1];
    const candidates = intersections.filter(i => i.alongRoute > ROUTE_END_DISTANCE && i.alongRoute < end - ROUTE_END_DISTANCE);

    for (let k = 1; k < route.length - 1; k++) {
        const alongRoute = legStarts[k];
        if (intersections.some(i => Math.abs(i.alongRoute - alongRoute) < SAME_CROSSING_DISTANCE)) {
            continue;
        }
        const before = centerAt(boundaries, probe(route, k, route[k], -PROBE_DISTANCE));
        const after = centerAt(boundaries, probe(route, k, route[k], PROBE_DISTANCE));
        if (before !== null && after !== null && !areAirspacesEqual(before, after)) {
            candidates.push({legIdx: k, intersection: new GeoPoint(route[k].lat, route[k].lon), distFromIntersection: 0, alongRoute});
        }
    }
    candidates.sort((a, b) => a.alongRoute - b.alongRoute);

    const result: AirspaceIntersection[] = [];
    for (let i = 0; i < candidates.length; i++) {
        const first = candidates[i];
        while (i + 1 < candidates.length && areIntersectionsEqual(first, candidates[i + 1])) {
            i++;
        }
        const last = candidates[i];
        const from = centerAt(boundaries, probe(route, first.legIdx, first.intersection, -PROBE_DISTANCE));
        const to = centerAt(boundaries, probe(route, last.legIdx, last.intersection, PROBE_DISTANCE));
        if (from !== null && to !== null && !areAirspacesEqual(from, to)) {
            result.push({legIdx: first.legIdx, airspaceFrom: from, airspaceTo: to, intersection: first.intersection});
        }
    }

    console.log("cleaned intersections", result);

    return result;
}

function uniqueBoundaries(airspaces: LodBoundary[][]): LodBoundary[] {
    const byId = new Map<number, LodBoundary>();
    for (const list of airspaces) {
        for (const airspace of list) {
            if (!byId.has(airspace.facility.id)) {
                byId.set(airspace.facility.id, airspace);
            }
        }
    }
    return [...byId.values()];
}

/** #508: the first boundary that holds the point, or null */
function centerAt(boundaries: LodBoundary[], point: LatLonInterface): LodBoundary | null {
    for (const boundary of boundaries) {
        if (BoundaryUtils.isInside(boundary, point.lat, point.lon)) {
            return boundary;
        }
    }
    return null;
}

/**
 * #508: the point `nm` along the route from `point`, which lies on the leg from route[legIdx - 1] to route[legIdx]
 * (negative: back towards the route's start), in the flat lat/lon geometry of BoundaryUtils.getIntersections. A step
 * past a leg end continues on the neighboring leg; it stops at the route's start and end.
 */
function probe(route: LatLonInterface[], legIdx: number, point: LatLonInterface, nm: NauticalMiles): LatLonInterface {
    const forward = nm > 0;
    let target = forward ? legIdx : legIdx - 1;
    let lat = point.lat;
    let lon = point.lon;
    let remaining = Math.abs(nm);
    while (true) {
        const to = route[target];
        const dLon = (((to.lon - lon) % 360) + 540) % 360 - 180;
        const dx = dLon * 60 * Math.cos(lat * Math.PI / 180);
        const dy = (to.lat - lat) * 60;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > remaining) {
            return {lat: lat + (to.lat - lat) * remaining / dist, lon: lon + dLon * remaining / dist};
        }
        remaining -= dist;
        lat = to.lat;
        lon = to.lon;
        target += forward ? 1 : -1;
        if (target < 0 || target >= route.length) {
            return {lat, lon};
        }
    }
}

function areIntersectionsEqual(a: HalfAirspaceIntersection, b: HalfAirspaceIntersection) {
    return b.alongRoute - a.alongRoute < SAME_CROSSING_DISTANCE;
}

/**
 * Two airspaces are equal, if the identifier is equal
 * @param a
 * @param b
 */
function areAirspacesEqual(a: LodBoundary, b: LodBoundary): boolean {
    return a.facility.name.substring(0, 4) === b.facility.name.substring(0, 4)
}
