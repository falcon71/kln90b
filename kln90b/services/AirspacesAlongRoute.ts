import {GeoCircle, GeoPoint, LatLonInterface, LodBoundary, UnitType} from "@microsoft/msfs-sdk";
import {NearestUtils} from "../data/navdata/NearestUtils";
import {SPECIAL_USE_AIRSPACE_FILTER} from "../data/navdata/AirspaceAlert";
import {BoundaryUtils} from "../data/navdata/BoundaryUtils";
import {AirspaceArea, groupAirspaceAreas, intersectsArea, isInsideArea} from "../data/navdata/AirspaceAreas";
import {NauticalMiles} from "../data/Units";


interface SplittedLeg {
    fromIdx: number,
    searchRadius: NauticalMiles,
    coord: LatLonInterface,
}

const MAX_SEARCH_RADIUS = 100;

// A leg shorter than this (about 2 mm) is searched at its point, see splitLeg (#391)
const MIN_LEG_LENGTH: NauticalMiles = 1e-6;

const CACHED_POINT = new GeoPoint(0, 0);


/**
 * This splits a long leg into several smaller chunks, so that we get all airspaces along the leg.
 * The circles are choosen between the legs, so that the fewest amount of waypoints are generated.
 * @param idx The index of the from waypoint. This allows to match the result with the original legs.
 * @param from
 * @param to
 * @param maxDist The distance is quite a tradeoff. A smaller distance means less airspaces to filter in JS, that are
 *                far off from the route anyway, but it also means more coherent calls which take a very long time.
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
        const found = await utils.getAirspaceCopies(leg.coord.lat, leg.coord.lon, UnitType.METER.convertFrom(leg.searchRadius, UnitType.NMILE), 200, SPECIAL_USE_AIRSPACE_FILTER);
        for (const copy of found) {
            copiesPerLeg[leg.fromIdx].push(copy);
            if (!copies.has(copy.facility.id)) {
                copies.set(copy.facility.id, copy);
            }
        }
    }

    const areaOf: AirspaceArea[] = [];
    const copyList = [...copies.values()];
    groupAirspaceAreas(copyList, areaOf);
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
    airspaceTo: LodBoundary,
    intersection: GeoPoint,
    distFromIntersection: number,
}


export interface AirspaceIntersection {
    legIdx: number,
    airspaceFrom: LodBoundary,
    airspaceTo: LodBoundary,
    intersection: GeoPoint,
}

/**
 * Returns detailed information on each airspace crossing on the route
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
        airspaces[leg.fromIdx].push(...await utils.getAirspaces(leg.coord.lat, leg.coord.lon, UnitType.METER.convertFrom(leg.searchRadius, UnitType.NMILE), 200, filter));
    }

    console.log(route, airspaces);
    const foundIntersections: HalfAirspaceIntersection[] = [];


    for (let i = 1; i < route.length; i++) {
        foundIntersections.push(...getAirspacesForLeg(i, route, airspaces));
    }

    console.log("all intersections", foundIntersections);

    return cleanup(foundIntersections, route, airspaces);
}

function getAirspacesForLeg(i: number, route: LatLonInterface[], airspaces: LodBoundary[][]): HalfAirspaceIntersection[] {
    const from = route[i - 1];
    const to = route[i];

    const airspacesForLeg = airspaces[i - 1];
    const foundIntersections: HalfAirspaceIntersection[] = [];
    for (const airspace of airspacesForLeg) {
        const intersections = BoundaryUtils.getIntersections(airspace, from.lat, from.lon, to.lat, to.lon);
        for (const intersection of intersections) {
            foundIntersections.push({
                legIdx: i,
                airspaceTo: airspace,
                intersection: intersection,
                distFromIntersection: UnitType.GA_RADIAN.convertTo(intersection.distance(from), UnitType.NMILE),
            });
        }
    }

    return foundIntersections.sort((a, b) => a.distFromIntersection - b.distFromIntersection);
}

function cleanup(intersections: HalfAirspaceIntersection[], route: LatLonInterface[], airspaces: LodBoundary[][]): AirspaceIntersection[] {
    //We now have all intersection. We clea nup duplicate intersecntiond and set from/to correctly
    const result: AirspaceIntersection[] = [];


    let fromAirspace: LodBoundary | null = null;
    for (const airspace of airspaces[0]) {
        if (BoundaryUtils.isInside(airspace, route[0].lat, route[0].lon)) {
            fromAirspace = airspace;
            break;
        }
    }

    console.assert(fromAirspace !== null, "starting airspace not found", route, airspaces);

    for (let i = 0; i < intersections.length; i++) {
        const intersection = intersections[i];
        if (fromAirspace !== null && !areAirspacesEqual(fromAirspace, intersection.airspaceTo)) {
            result.push({
                legIdx: intersection.legIdx,
                airspaceFrom: fromAirspace,
                airspaceTo: intersection.airspaceTo,
                intersection: intersection.intersection,
            });
            //For each crossing, we have at least two, sometimes more intersections: from and to. If the following intersections have about the same distance (1nm), then we must skip them
            while (i + 1 < intersections.length &&
            areIntersectionsEqual(intersection, intersections[i + 1])) {
                i++;
            }

        }

        fromAirspace = intersection.airspaceTo;
    }

    console.log("cleaned intersections", result);

    return result;
}

function areIntersectionsEqual(a: HalfAirspaceIntersection, b: HalfAirspaceIntersection) {
    return a.intersection.equals(b.intersection, UnitType.NMILE.convertTo(1, UnitType.GA_RADIAN));
}

/**
 * Two airspaces are equal, if the identifier is equal
 * @param a
 * @param b
 */
function areAirspacesEqual(a: LodBoundary, b: LodBoundary): boolean {
    return a.facility.name.substring(0, 4) === b.facility.name.substring(0, 4)
}
