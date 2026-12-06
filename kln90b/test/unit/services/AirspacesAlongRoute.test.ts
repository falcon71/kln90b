import {describe, expect, it} from 'vitest';
import {BitFlags, BoundaryType, LodBoundary} from '@microsoft/msfs-sdk';

const CENTER = BitFlags.createFlag(BoundaryType.Center);
import {airspace} from '@klncore/testing/navdata/airspaces';
import {AirspaceIntersection, airspaceIntersectionsAlongRoute, airspacesAlongRoute} from '../../../src/services/AirspacesAlongRoute';
import {NearestUtils} from '@klncore/data/navdata/NearestUtils';

// #410: the sim holds most areas as several boundaries with the same type, limits and vectors but other names and ids,
// and the airspace lists show such an area once. These are the project's own rules; no manual page covers them. The
// area is invented.
describe('airspaces along the route, copies of one area (#410)', () => {
    // The route runs north over 47.0, 47.2 and 47.4 N at 8 E; both legs cross the area from 47.1 to 47.3 N
    const route = [{lat: 47.0, lon: 8.0}, {lat: 47.2, lon: 8.0}, {lat: 47.4, lon: 8.0}];
    const corners: [number, number][] = [[47.3, 7.9], [47.3, 8.1], [47.1, 8.1], [47.1, 7.9]];

    // The searches of the first leg (centers at 47.0 and 47.1 N) hand out one copy of the area as its representative,
    // those of the second leg (47.2 and 47.3 N) the other, as when the copy with the shortest name left the search in
    // between. Since #523 the route groups every copy of all its searches, so the area takes the shortest name of both
    it('lists an area once when the searches of two legs hand out different copies of it (#410)', async () => {
        const first = new LodBoundary(airspace('R-COPY LONG', BoundaryType.Restricted, corners));
        const second = new LodBoundary(airspace('R-COPY', BoundaryType.Restricted, corners));
        const utils = {
            getAirspaceCopies: async (lat: number) => lat < 47.15 ? [first] : [second],
        } as unknown as NearestUtils;

        const found = await airspacesAlongRoute(route, utils);

        expect(found.map(a => a.name)).toEqual(['R-COPY']);
    });
});

// #508: Center crossings for CTR 1 (5-25 to 5-27). A Center waypoint inserted by CTR 1 lies on the boundary at a leg end,
// where the flat line intersection hits it on both legs, one or neither, depending on rounding. The Centers of a crossing
// come from position, and crossings within 1 NM are one. The boundaries are invented: a slanted line between KZFW (south)
// and KZAB (north), and one between KZAB and KZDV (north)
describe('Center crossings along the route (#508)', () => {
    const centers = (a1: number, a2: number, b1: number, b2: number) => [
        new LodBoundary(airspace('KZFW TEST', BoundaryType.Center, [[a1, -102], [a2, -98], [38, -98], [38, -102]])),
        new LodBoundary(airspace('KZAB TEST', BoundaryType.Center, [[b1, -102], [b2, -98], [a2, -98], [a1, -102]])),
        new LodBoundary(airspace('KZDV TEST', BoundaryType.Center, [[52, -102], [52, -98], [b2, -98], [b1, -102]])),
    ];
    const utilsOf = (boundaries: LodBoundary[]) => ({getAirspaces: async () => boundaries} as unknown as NearestUtils);
    const kaaa = {lat: 40.123, lon: -101.37};
    const kbbb = {lat: 45.071, lon: -99.213};
    const kccc = {lat: 50.317, lon: -100.851};
    const summary = (found: AirspaceIntersection[]) => found.map(f => ({
        legIdx: f.legIdx, from: f.airspaceFrom.facility.name, to: f.airspaceTo.facility.name,
        lat: Math.round(f.intersection.lat * 1e6) / 1e6, lon: Math.round(f.intersection.lon * 1e6) / 1e6,
    }));

    // Two geometries in which the render stage saw the recomputation go wrong: the first gave a second waypoint at the
    // place of the inserted GCK00, the second dropped GCK00 from the list
    it.each([
        [42.233, 41.662, 47.773, 47.239],
        [43.057, 43.318, 47.64, 47.072],
    ])('finds the same crossings on a route that holds them as waypoints (%s %s %s %s)', async (a1, a2, b1, b2) => {
        const utils = utilsOf(centers(a1, a2, b1, b2));
        const first = await airspaceIntersectionsAlongRoute([kaaa, kbbb, kccc], utils, CENTER);
        expect(summary(first).map(f => [f.legIdx, f.from, f.to])).toEqual([[1, 'KZFW TEST', 'KZAB TEST'], [2, 'KZAB TEST', 'KZDV TEST']]); // Precondition
        const p = first[0].intersection, q = first[1].intersection;

        const second = await airspaceIntersectionsAlongRoute([kaaa, {lat: p.lat, lon: p.lon}, kbbb, {lat: q.lat, lon: q.lon}, kccc], utils, CENTER);

        const expected = summary(first);
        const got = summary(second);
        expect(got.map(f => [f.from, f.to, f.lat, f.lon])).toEqual(expected.map(f => [f.from, f.to, f.lat, f.lon]));
    });

    // A route that starts on the boundary has no Center before its start: nothing is crossed at the start
    it('gives no crossing at the start of a route that starts on a boundary', async () => {
        const utils = utilsOf(centers(42.0, 43.0, 47.773, 47.239));
        // On the line from 42 N 102 W to 43 N 98 W
        const start = {lat: 42.4, lon: -100.4};

        const found = await airspaceIntersectionsAlongRoute([start, {lat: 44.0, lon: -100.4}], utils, CENTER);

        expect(found).toEqual([]);
    });

    // A tooth of KZAB reaches 0.005 degrees (0.3 NM) into KZFW at 100 W; the leg along 42.997 N runs through it, in and
    // out about 0.8 NM apart, wider than the 0.5 NM probe. One group, with KZFW before its first hit and after its last,
    // so no crossing
    it('gives no crossing for two crossings closer than 1 NM with the same Center before and after', async () => {
        const utils = utilsOf([
            new LodBoundary(airspace('KZFW TEST', BoundaryType.Center, [[43, -102], [43, -100.015], [42.995, -100], [43, -99.985], [43, -98], [40, -98], [40, -102]])),
            new LodBoundary(airspace('KZAB TEST', BoundaryType.Center, [[45, -102], [45, -98], [43, -98], [43, -99.985], [42.995, -100], [43, -100.015], [43, -102]])),
        ]);
        const found = await airspaceIntersectionsAlongRoute([{lat: 42.997, lon: -100.5}, {lat: 42.997, lon: -99.5}], utils, CENTER);

        expect(summary(found)).toEqual([]);
    });

    // KZAB is a band of 0.013 degrees (0.8 NM) between KZFW and KZDV; the leg north along 100 W crosses both of its
    // boundaries within 1 NM. One crossing, from the Center before the first hit to the one after the last
    it('gives one crossing from the Center before the first to the one after the last of two crossings closer than 1 NM', async () => {
        const utils = utilsOf([
            new LodBoundary(airspace('KZFW TEST', BoundaryType.Center, [[43, -102], [43, -98], [40, -98], [40, -102]])),
            new LodBoundary(airspace('KZAB TEST', BoundaryType.Center, [[43.013, -102], [43.013, -98], [43, -98], [43, -102]])),
            new LodBoundary(airspace('KZDV TEST', BoundaryType.Center, [[45, -102], [45, -98], [43.013, -98], [43.013, -102]])),
        ]);

        const found = await airspaceIntersectionsAlongRoute([{lat: 42, lon: -100}, {lat: 44, lon: -100}], utils, CENTER);

        expect(summary(found)).toEqual([{legIdx: 1, from: 'KZFW TEST', to: 'KZDV TEST', lat: 43, lon: -100}]);
    });
});

// #571: Europe's en-route Class C blocks are not special use airspace (KLN 90B 3-39, KLN 89 3-29). The area is invented.
describe('airspaces along the route, en-route Class C blocks (#571)', () => {
    const route = [{lat: 47.0, lon: 8.0}, {lat: 47.4, lon: 8.0}];
    const corners: [number, number][] = [[47.3, 7.9], [47.3, 8.1], [47.1, 8.1], [47.1, 7.9]];

    // The fake gives the boundaries whatever the filter, as the sim's session would for a filter that lets Class C through
    const utilsOf = (boundary: LodBoundary) => ({
        getAirspaceCopies: async () => [boundary],
        getAirspaces: async () => [boundary],
    } as unknown as NearestUtils);

    it('lists no crossing of a Class C of FL100 to FL660 (#571)', async () => {
        const block = new LodBoundary(airspace('AIRSPACE CLASS C', BoundaryType.ClassC, corners, {minFt: 10000, maxFt: 66000}));

        expect(await airspacesAlongRoute(route, utilsOf(block))).toEqual([]);
    });

    it('lists the crossing of a Class C of 0 to 4000 ft (#571)', async () => {
        const terminal = new LodBoundary(airspace('AIRSPACE CLASS C', BoundaryType.ClassC, corners, {minFt: 0, maxFt: 4000}));

        expect((await airspacesAlongRoute(route, utilsOf(terminal))).map(a => a.name)).toEqual(['AIRSPACE CLASS C']);
    });

    // A crossing needs an area on both sides of the point. Two boxes side by side, the route crossing from the south one
    // into the north one at 47.2 N; the fake gives both whatever the filter
    const south: [number, number][] = [[47.2, 7.9], [47.2, 8.1], [47.0, 8.1], [47.0, 7.9]];
    const north: [number, number][] = [[47.4, 7.9], [47.4, 8.1], [47.2, 8.1], [47.2, 7.9]];
    const pair = (southMaxFt: number, northMaxFt: number) => ({
        getAirspaces: async () => [
            new LodBoundary(airspace('SOUTH', BoundaryType.ClassC, south, {minFt: 0, maxFt: southMaxFt})),
            new LodBoundary(airspace('NORTH', BoundaryType.ClassC, north, {minFt: 0, maxFt: northMaxFt})),
        ],
    } as unknown as NearestUtils);

    it('lists one crossing between two terminal Class C areas (#571)', async () => {
        expect(await airspaceIntersectionsAlongRoute(route, pair(4000, 4000), CENTER)).toHaveLength(1);
    });

    it('lists no crossing into an en-route Class C block (#571)', async () => {
        expect(await airspaceIntersectionsAlongRoute(route, pair(4000, 66000), CENTER)).toEqual([]);
    });
});

// #572: the sim fills a capped answer in no order of distance, and each answer stalls the frame in proportion to its size
describe('airspaces along the route, the search circles (#572)', () => {
    const route = [{lat: 47.0, lon: 8.0}, {lat: 48.6667, lon: 8.0}]; // about 100 NM

    const recorder = () => {
        const calls = {copies: [] as [number, number][], areas: [] as [number, number][]};
        const utils = {
            getAirspaceCopies: async (_lat: number, _lon: number, radius: number, maxItems: number) => {
                calls.copies.push([radius, maxItems]);
                return [];
            },
            getAirspaces: async (_lat: number, _lon: number, radius: number, maxItems: number) => {
                calls.areas.push([radius, maxItems]);
                return [];
            },
        } as unknown as NearestUtils;
        return {calls, utils};
    };

    const MAX_RADIUS_M = 25 * 1852;

    it('searches a leg of 100 NM in circles of at most 25 NM with a cap of 5000 (#572)', async () => {
        const {calls, utils} = recorder();

        await airspacesAlongRoute(route, utils);

        expect(calls.copies.length).toBeGreaterThanOrEqual(2);
        for (const [radius, maxItems] of calls.copies) {
            expect(radius).toBeLessThanOrEqual(MAX_RADIUS_M + 1);
            expect(maxItems).toBe(5000);
        }
    });

    it('searches the crossings of a leg of 100 NM in circles of at most 25 NM with a cap of 5000 (#572)', async () => {
        const {calls, utils} = recorder();

        await airspaceIntersectionsAlongRoute(route, utils, 0);

        expect(calls.areas.length).toBeGreaterThanOrEqual(2);
        for (const [radius, maxItems] of calls.areas) {
            expect(radius).toBeLessThanOrEqual(MAX_RADIUS_M + 1);
            expect(maxItems).toBe(5000);
        }
    });
});
