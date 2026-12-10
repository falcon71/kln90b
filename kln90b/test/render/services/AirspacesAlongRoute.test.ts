import {describe, expect, it, vi} from 'vitest';
import {BoundaryFacility, BoundaryType} from '@microsoft/msfs-sdk';
import {bootUnit, HeadlessUnit, settle} from '../../harness/boot';
import {pointFrom} from '@klncore/testing/flight/geo';
import {airspace} from '@klncore/testing/navdata/airspaces';
import {airport} from '@klncore/testing/navdata/builders';
import {Screen} from '../../harness/render/screen';
import {savedFlightplan} from '../../harness/storage';

// The route runs 40 NM due north from the aircraft's position at 47.0N 8.0E. The unit searches the airspaces along
// a leg from two centers of radius 20 NM, the start and the middle of the leg. (Before #102 was fixed, an area was
// listed only if it held the start of the route.)
const POS = {lat: 47.0, lon: 8.0};
const KAAA = airport('KAAA', POS.lat, POS.lon);
const KBBB_POS = pointFrom(POS, 0, 40);
const KBBB = airport('KBBB', KBBB_POS.lat, KBBB_POS.lon);
// 1e-9 degrees north of KAAA: a leg between them has no length to split (#391)
const KNEAR = airport('KNEAR', POS.lat + 1e-9, POS.lon);

/** A restricted area of 5 NM by 5 NM (or twice halfNm), centered alongNm NM along the route (corners from pointFrom) */
function squareAt(name: string, alongNm: number, halfNm = 2.5): BoundaryFacility {
    const c = pointFrom(POS, 0, alongNm);
    const n = pointFrom(c, 0, halfNm).lat;
    const s = pointFrom(c, 180, halfNm).lat;
    const e = pointFrom(c, 90, halfNm).lon;
    const w = pointFrom(c, 270, halfNm).lon;
    return airspace(name, BoundaryType.Restricted, [[n, w], [n, e], [s, e], [s, w]]);
}

/** A Class B sector of 5 NM by 5 NM (or twice halfNm), centered alongNm NM along the route, with the given ceiling (#523) */
function classBAt(name: string, alongNm: number, maxFt: number, halfNm = 2.5): BoundaryFacility {
    const square = squareAt(name, alongNm, halfNm);
    return airspace(name, BoundaryType.ClassB, square.vectors.slice(0, 4).map(v => [v.lat, v.lon] as [number, number]), {maxFt});
}

/** The two rows of the first listed airspace: its name, then its type */
const FIRST_AREA = (name: string) => [name.padEnd(11), ' REST      '];

const bootWith = (areas: BoundaryFacility[], storage?: Record<string, unknown>) => bootUnit({
    facilities: [KAAA, KBBB], position: POS, altitudeFt: 0, airspaces: areas, storage,
});

// Row 0 is the route and row 1 the ESA line (not under test); the airspace follows with its name and type
const areaRows = () => Screen.read().rows('L').slice(2, 4);

/** TRI 2: from the present position to a waypoint, entered with the keyboard */
async function showTri2(unit: HeadlessUnit): Promise<void> {
    await settle(unit);
    await unit.panel.selectPage('L', 'TRI 2');
    await unit.panel.cursor('L');
    await unit.panel.type('L', 'KBBB');
    await unit.panel.ent();
    await unit.panel.ent();
    await vi.advanceTimersByTimeAsync(2000);
    expect(Screen.read().rows('L')[0]).toBe('P.POS-KBBB ');
}

/** TRI 4: from one waypoint to another, entered on TRI 3 */
async function showTri4(unit: HeadlessUnit): Promise<void> {
    await settle(unit);
    await unit.panel.selectPage('L', 'TRI 3');
    await unit.panel.cursor('L');
    await unit.panel.type('L', 'KAAA');
    await unit.panel.ent();
    await unit.panel.ent();
    await unit.panel.type('L', 'KBBB');
    await unit.panel.ent();
    await unit.panel.ent();
    await unit.panel.cursor('L');
    await unit.panel.selectPage('L', 'TRI 4');
    await vi.advanceTimersByTimeAsync(2000);
    expect(Screen.read().rows('L')[0]).toBe('KAAA -KBBB ');
}

/** TRI 6: the route of a flight plan, here FPL 0 */
async function showTri6(unit: HeadlessUnit): Promise<void> {
    await settle(unit);
    await unit.panel.selectPage('L', 'TRI 6');
    await vi.advanceTimersByTimeAsync(2000);
    expect(Screen.read().rows('L')[0]).toBe('FP 0       ');
}

// 5-4 (TRI 2), 5-5 (TRI 4) and 5-6 (TRI 6): the pages list the areas of special use airspace along the route
describe('special use airspaces along the route, TRI 2 (5-4)', () => {
    // The area holds the present position, which is the first search center
    it('lists an area that holds the start of the route', async () => {
        const unit = await bootWith([squareAt('R-ST', 0)]);

        await showTri2(unit);

        expect(areaRows()).toEqual(FIRST_AREA('R-ST'));
    });

    it('lists an area in the far part of the route (#102)', async () => {
        const unit = await bootWith([squareAt('R-FAR', 32)]);

        await showTri2(unit);

        expect(areaRows()).toEqual(FIRST_AREA('R-FAR'));
    });

    // The area holds the second search center. The first search, from the present position, sees it by its bounding box
    // and (before #102 was fixed) the shared session then did not offer it again to the search from the middle of the
    // route.
    it('lists an area that holds the middle of the route (#102)', async () => {
        const unit = await bootWith([squareAt('R-MID', 20)]);

        await showTri2(unit);

        expect(areaRows()).toEqual(FIRST_AREA('R-MID'));
    });
});

describe('special use airspaces along the route, TRI 4 (5-5)', () => {
    it('lists an area that holds the start of the route', async () => {
        const unit = await bootWith([squareAt('R-ST', 0)]);

        await showTri4(unit);

        expect(areaRows()).toEqual(FIRST_AREA('R-ST'));
    });

    it('lists an area in the far part of the route (#102)', async () => {
        const unit = await bootWith([squareAt('R-FAR', 32)]);

        await showTri4(unit);

        expect(areaRows()).toEqual(FIRST_AREA('R-FAR'));
    });
});

// #582: the sim files a TMA or CTA as a Class A to E with the word in its name; the lists show it under the words before
// TMA or CTA, with its type (3-39). The areas are invented
describe('TMAs and CTAs along the route (5-1, 5-4, #582)', () => {
    /** A sector of 5 NM by 5 NM of the given class, centered alongNm NM along the route */
    function sectorAt(name: string, type: BoundaryType, alongNm: number, maxFt: number): BoundaryFacility {
        const square = squareAt(name, alongNm);
        return airspace(name, type, square.vectors.slice(0, 4).map(v => [v.lat, v.lon] as [number, number]), {minFt: 2500, maxFt});
    }

    it('lists a TMA on TRI 2 (KLN 90B 5-1, #582)', async () => {
        const unit = await bootWith([sectorAt('LONDON TMA 1', BoundaryType.ClassA, 10, 6000), sectorAt('LONDON TMA 2', BoundaryType.ClassD, 15, 11500)]);

        await showTri2(unit);

        expect(Screen.read().rows('L').slice(2, 6)).toEqual(['LONDON     ', ' TMA       ', '           ', '           ']);
    });

    it('lists a CTA on TRI 4 (KLN 90B 5-1, #582)', async () => {
        const unit = await bootWith([sectorAt('ALPHA CTA', BoundaryType.ClassE, 20, 5500)]);

        await showTri4(unit);

        expect(Screen.read().rows('L').slice(2, 6)).toEqual(['ALPHA      ', ' CTA       ', '           ', '           ']);
    });

    it('does not list a Class E without TMA or CTA in its name (#582)', async () => {
        const unit = await bootWith([sectorAt('ALPHA', BoundaryType.ClassE, 20, 5500), squareAt('R-FAR', 32)]);

        await showTri2(unit);

        expect(Screen.read().rows('L').slice(2, 6)).toEqual([...FIRST_AREA('R-FAR'), '           ', '           ']);
    });

    it('still leaves out a Class C above FL195 (#571)', async () => {
        const unit = await bootWith([sectorAt('AIRSPACE CLASS C', BoundaryType.ClassC, 20, 66000), squareAt('R-FAR', 32)]);

        await showTri2(unit);

        expect(Screen.read().rows('L').slice(2, 6)).toEqual([...FIRST_AREA('R-FAR'), '           ', '           ']);
    });
});

// The guide does not show a route without length (its examples are two different waypoints), so these pins are
// characterization. The code searches the point of such a route, and an area holding that point is listed by the same
// rule as any route start (the test above and "lists an area that holds the start of the route").
describe('special use airspaces along a route without length, TRI 4 (characterization)', () => {
    it('lists the area around a route from a waypoint to itself (characterization, #391)', async () => {
        const unit = await bootWith([squareAt('R-HERE', 0)]);
        await settle(unit);
        await unit.panel.selectPage('L', 'TRI 3');
        await unit.panel.cursor('L');
        await unit.panel.type('L', 'KAAA');
        await unit.panel.ent();
        await unit.panel.ent();
        await unit.panel.type('L', 'KAAA');
        await unit.panel.ent();
        await unit.panel.ent();
        await unit.panel.cursor('L');
        await unit.panel.selectPage('L', 'TRI 4');
        await vi.advanceTimersByTimeAsync(2000);

        expect(Screen.read().rows('L')[0]).toBe('KAAA -KAAA ');
        expect(areaRows()).toEqual(FIRST_AREA('R-HERE'));
    });

    // A leg of 1e-9 degrees (about 6e-8 NM) is below the threshold of splitLeg: its great circle degenerates and the
    // search threw "the specified point does not lie on this circle" in a promise nobody catches (characterization, #391)
    it('lists the area around a leg of 1e-9 degrees without throwing (characterization, #391)', async () => {
        const unit = await bootUnit({
            facilities: [KAAA, KNEAR], position: POS, altitudeFt: 0, airspaces: [squareAt('R-HERE', 0)],
        });
        await settle(unit);
        await unit.panel.selectPage('L', 'TRI 3');
        await unit.panel.cursor('L');
        await unit.panel.type('L', 'KAAA');
        await unit.panel.ent();
        await unit.panel.ent();
        await unit.panel.type('L', 'KNEAR');
        await unit.panel.ent();
        await unit.panel.ent();
        await unit.panel.cursor('L');
        await unit.panel.selectPage('L', 'TRI 4');
        await vi.advanceTimersByTimeAsync(2000);

        expect(areaRows()).toEqual(FIRST_AREA('R-HERE'));
    });
});

describe('special use airspaces along the route, TRI 6 (5-6)', () => {
    it('lists an area that holds the start of the route', async () => {
        const unit = await bootWith([squareAt('R-ST', 0)], savedFlightplan(0, [KAAA, KBBB]));

        await showTri6(unit);

        expect(areaRows()).toEqual(FIRST_AREA('R-ST'));
    });

    it('lists an area in the far part of the route (#102)', async () => {
        const unit = await bootWith([squareAt('R-FAR', 32)], savedFlightplan(0, [KAAA, KBBB]));

        await showTri6(unit);

        expect(areaRows()).toEqual(FIRST_AREA('R-FAR'));
    });
});

// #523: the sim holds a Class B or C area as several sectors with the same name and type. The pages list the area once
// (the issue; the KLN 89 trainer and the AVsoftech trainer list an area once). The sectors are invented.
describe('a Class B along the route (#523)', () => {
    // Rows 2 to 5: the area's name and type, then nothing
    const ONCE = ['SEATTLE    ', ' CL B      ', '           ', '           '];

    // The sectors are 5 NM apart, within the join distance of 10 NM
    it('lists a Class B once when the route crosses two of its sectors (#523)', async () => {
        const unit = await bootWith([classBAt('SEATTLE', 10, 10000), classBAt('SEATTLE', 20, 7000)]);

        await showTri4(unit);

        expect(Screen.read().rows('L').slice(2, 6)).toEqual(ONCE);
    });

    // FPL 0 runs 4 NM north to KMID and 4 NM on to KFAR; each leg is searched from its start and its middle, radius
    // 2 NM. The sector of 1 NM by 1 NM 1 NM along is seen by the first leg's circles only, the one 7 NM along by the last
    // circle only, so no single search holds both. The sectors are 5 NM apart, within the join distance of 10 NM
    it('lists a Class B once when its sectors are found by different search circles (#523)', async () => {
        const mid = pointFrom(POS, 0, 4);
        const far = pointFrom(POS, 0, 8);
        const KMID = airport('KMID', mid.lat, mid.lon);
        const KFAR = airport('KFAR', far.lat, far.lon);
        const unit = await bootUnit({
            facilities: [KAAA, KMID, KFAR], position: POS, altitudeFt: 0,
            airspaces: [classBAt('SEATTLE', 1, 10000, 0.5), classBAt('SEATTLE', 7, 7000, 0.5)],
            storage: savedFlightplan(0, [KAAA, KMID, KFAR]),
        });

        await showTri6(unit);

        expect(Screen.read().rows('L').slice(2, 6)).toEqual(ONCE);
    });

    // The second sector is held twice, as SEATTLE CLASS B and as its copy SEA (#410); the first sector only as
    // SEATTLE CLASS B. The copy that is not the representative joins the two sectors, and the area takes the shortest
    // name, which is not the name of its first sector
    it('lists a Class B under the shortest name of all copies of its sectors (#410, #523)', async () => {
        const unit = await bootWith([
            classBAt('SEATTLE CLASS B', 10, 10000), classBAt('SEATTLE CLASS B', 20, 7000), classBAt('SEA', 20, 7000),
        ]);

        await showTri4(unit);

        expect(Screen.read().rows('L').slice(2, 6)).toEqual(['SEA        ', ' CL B      ', '           ', '           ']);
    });

    // The first sector is a triangle west of the route: its bounding box holds the start, so the search hands it out
    // first, but its edge stays 4 NM or more west of the leg and it does not hold the start. The second sector lies on
    // the leg 30 NM along
    it('lists a Class B whose first sector found misses the leg (#523)', async () => {
        const nmLat = 1 / 60;
        const nmLon = 1 / (60 * Math.cos(POS.lat * Math.PI / 180));
        const triangle = airspace('SEATTLE', BoundaryType.ClassB, [
            [POS.lat - 20 * nmLat, POS.lon - 20 * nmLon], [POS.lat + 20 * nmLat, POS.lon - 20 * nmLon], [POS.lat - 20 * nmLat, POS.lon + 10 * nmLon],
        ]);
        const unit = await bootWith([triangle, classBAt('SEATTLE', 30, 7000)]);

        await showTri4(unit);

        expect(Screen.read().rows('L').slice(2, 6)).toEqual(ONCE);
    });
});
