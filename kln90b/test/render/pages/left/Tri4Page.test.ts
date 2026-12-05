import {describe, expect, it, vi} from 'vitest';
import {bootUnit, HeadlessUnit, settle} from '../../../harness/boot';
import {BoundaryFacility, BoundaryType} from '@microsoft/msfs-sdk';
import {airspace} from '@klncore/testing/navdata/airspaces';
import {airport} from '@klncore/testing/navdata/builders';
import {seattleClassB} from '@klncore/testing/navdata/airspaceCopies';
import {Screen} from '../../../harness/render/screen';

/** Boots with KAAA and KBBB (60 NM due south), enters them on TRI 3 with the keyboard and selects TRI 4 */
async function tri4(o: { coldGps?: boolean } = {}): Promise<HeadlessUnit> {
    const unit = await bootUnit({facilities: [airport('KAAA', 47.0, 8.0), airport('KBBB', 46.0, 8.0)], coldGps: o.coldGps});
    if (!o.coldGps) {
        await settle(unit);
    }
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
    await vi.advanceTimersByTimeAsync(2000); // The airspace search is asynchronous
    return unit;
}

describe('TRI 4 page (characterization)', () => {
    // The leg is sampled at its start (47.0N, sector 11400 ft) and 40 NM on (46.33N, the sector from 46N 8E, 15900 ft),
    // which the msa.json grid holds; the ESA is the higher of the two.
    it('shows the ESA between the two waypoints of TRI 3 (characterization)', async () => {
        const unit = await tri4();
        expect(unit.errors).toEqual([]);
        expect(Screen.read().half('L')).toMatchInlineSnapshot(`
          "KAAA -KBBB 
          ESA 15900ft
                     
                     
                     
                     "
        `);
    });
});

describe('TRI 4 page (5-5)', () => {
    // 5-5: TRI 3 and TRI 4 need no GPS; step 9 and figure 5-17: TRI 4 shows the route of TRI 3 and its ESA
    it('shows the route of TRI 3 and an ESA line without a GPS fix (5-5)', async () => {
        const unit = await tri4({coldGps: true});
        expect(unit.props.sensors.in.gps.isValid()).toBe(false); // The precondition: no fix
        const rows = Screen.read().rows('L');
        expect(rows[0]).toBe('KAAA -KBBB ');
        expect(rows[1]).toMatch(/^ESA [ 0-9]{4}[0-9]ft$/);
    });
});

describe('TRI 4 page (#524)', () => {
    it('does not show the list of the previous route after the to waypoint changed during the search (#524)', async () => {
        // R-ONE lies on the way from KAAA (47 N, 8 E) to KBBB, not on the way to KCCC 60 NM north. Each boundary call takes 1 s
        const unit = await bootUnit({
            facilities: [airport('KAAA', 47.0, 8.0), airport('KBBB', 46.0, 8.0), airport('KCCC', 48.0, 8.0)],
            airspaces: [airspace('R-ONE', BoundaryType.Restricted, [[46.05, 7.95], [46.05, 8.05], [45.95, 8.05], [45.95, 7.95]])],
            airspaceSearchDelayMs: 1000,
        });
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
        await unit.panel.selectPage('L', 'TRI 4'); // The search of KAAA-KBBB starts
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 1); // To the to waypoint
        await unit.panel.type('L', 'KCCC');
        await unit.panel.ent();
        await unit.panel.ent(); // The to waypoint changes during the search
        // The searches run one after the other: the one of the old route lands first, the one of KCCC about as long
        // after it. The list of the old route must not show in between, so the screen is read while the clock runs
        const seen: string[] = [];
        for (let t = 0; t < 40000; t += 250) {
            seen.push(...Screen.read().rows('L').slice(1, 6));
            await vi.advanceTimersByTimeAsync(250);
        }
        expect(unit.errors).toEqual([]);
        expect(seen.filter(row => row.includes('R-ONE'))).toEqual([]);
        // The search of KCCC did land: its ESA is there and no area
        expect(Screen.read().rows('L').slice(0, 6)).toEqual(['KAAA -KCCC ', 'ESA 11400ft', '           ', '           ', '           ', '           ']);
    });
});

describe('TRI 4 page (#526)', () => {
    it('does not turn the cursor on with CRSR on page 2 (trainer 2026-11-28)', async () => {
        const half = (name: string, d: number): BoundaryFacility =>
            airspace(name, BoundaryType.Restricted, [[46.5 + d, 8 - d], [46.5 + d, 8 + d], [46.5 - d, 8 + d], [46.5 - d, 8 - d]]);
        const unit = await bootUnit({
            facilities: [airport('KAAA', 47.0, 8.0), airport('KBBB', 46.0, 8.0)],
            // The boxes are 0.02 degrees apart, more than the 0.01 degrees within which boundaries are copies (#548)
            airspaces: [half('R-ONE', 0.05), half('R-TWO', 0.07), half('R-THREE', 0.09)],
        });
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
        await unit.panel.inner('L', 1);
        expect(Screen.read().status().left).toBe('TRI+4');
        expect(Screen.read().rows('L')[0]).toMatch(/^R-/); // The precondition: page 2

        await unit.panel.cursor('L');
        expect(Screen.read().status().left).toBe('TRI+4');
        expect(Screen.read().rows('L')[0]).toMatch(/^R-/);
        expect(unit.errors).toEqual([]);
    });
});

// #547: the delayed search keeps the list empty for a while. Panel actions advance the clock by whole seconds, so the
// delay is several seconds
const SLOW_MS = 8000;
const COMPUTING_ROWS = ['ESA -----ft', ' COMPUTING ', '           ', '           ', '           '];

/** Boots with KAAA, KBBB and KCCC, enters KAAA-KBBB on TRI 3 and returns before TRI 4 is selected */
async function slowTri3(): Promise<HeadlessUnit> {
    const unit = await bootUnit({
        facilities: [airport('KAAA', 47.0, 8.0), airport('KBBB', 46.0, 8.0), airport('KCCC', 48.0, 8.0)],
        airspaceSearchDelayMs: SLOW_MS,
    });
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
    return unit;
}

describe('TRI 4 page (#547)', () => {
    it('shows COMPUTING and a dashed ESA while the search runs (#547)', async () => {
        const unit = await slowTri3();
        await unit.panel.selectPage('L', 'TRI 4');
        expect(Screen.read().rows('L').slice(1, 6)).toEqual(COMPUTING_ROWS);

        await vi.advanceTimersByTimeAsync(60000);
        const rows = Screen.read().rows('L');
        expect(rows[1]).toMatch(/^ESA [ 0-9]{4}[0-9]ft$/);
        expect(rows.filter(r => r.includes('COMPUTING'))).toEqual([]);
    });

    // The route is both waypoints: a new from waypoint with the same to waypoint is another route
    it('searches again when only the from waypoint changed (#547)', async () => {
        const unit = await slowTri3();
        await unit.panel.selectPage('L', 'TRI 4');
        await vi.advanceTimersByTimeAsync(60000);
        expect(Screen.read().rows('L')[1]).toMatch(/^ESA [ 0-9]{4}[0-9]ft$/); // The precondition: a list is kept

        await unit.panel.cursor('L');
        await unit.panel.type('L', 'KCCC');
        await unit.panel.ent();
        await unit.panel.ent();
        expect(Screen.read().rows('L').slice(0, 3)).toEqual(['KCCC -KBBB ', 'ESA -----ft', ' COMPUTING ']);
    });

    it('shows the kept list at once when turned away and back with the same route (#547)', async () => {
        const unit = await slowTri3();
        await unit.panel.selectPage('L', 'TRI 4');
        await vi.advanceTimersByTimeAsync(60000);
        const list = Screen.read().rows('L');
        expect(list[1]).toMatch(/^ESA [ 0-9]{4}[0-9]ft$/); // The precondition: the search is done

        await unit.panel.selectPage('L', 'TRI 5');
        await unit.panel.selectPage('L', 'TRI 4');
        const seen: string[][] = [Screen.read().rows('L')];
        for (let t = 0; t < 20000; t += 500) {
            await vi.advanceTimersByTimeAsync(500);
            seen.push(Screen.read().rows('L'));
        }
        expect(seen.filter(rows => rows.some(r => r.includes('COMPUTING')))).toEqual([]);
        expect(seen[0]).toEqual(list);
    });

    // A user waypoint can be edited under the same identifier, so the coordinates are part of the route
    it('searches again when a waypoint of the route moved under the same identifier (#547)', async () => {
        const unit = await slowTri3();
        await unit.panel.selectPage('L', 'TRI 4');
        await vi.advanceTimersByTimeAsync(60000);
        expect(Screen.read().rows('L')[1]).toMatch(/^ESA [ 0-9]{4}[0-9]ft$/); // The precondition: a list is kept

        await unit.panel.selectPage('L', 'TRI 5');
        const to = unit.props.memory.triPage.tri3To!;
        unit.props.memory.triPage.tri3To = {...to, lat: to.lat + 0.5};
        await unit.panel.selectPage('L', 'TRI 4');
        expect(Screen.read().rows('L').slice(1, 3)).toEqual(['ESA -----ft', ' COMPUTING ']);
    });

    // The fake finishes searches in the order they started, so the stale search always lands first and this test holds
    // only the end state. The token guard on the kept result is held by the TRI 2 test that clears the waypoint
    it('keeps the route of the latest search after two searches (#547)', async () => {
        const unit = await slowTri3();
        await unit.panel.selectPage('L', 'TRI 4'); // The search of KAAA-KBBB starts
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 1);
        await unit.panel.type('L', 'KCCC');
        await unit.panel.ent();
        await unit.panel.ent(); // KAAA-KCCC while the first search runs
        await vi.advanceTimersByTimeAsync(120000);

        const kept = unit.props.memory.triAirspaces.tri4;
        expect(kept).not.toBeNull();
        expect(kept!.routeKey).toContain('KCCC');
        expect(kept!.routeKey).not.toContain('KBBB');
    });
});

// #525: turned back onto the page from the page after it, the unit shows the last page of the list. Four areas give a
// first page of two and a short last page of two
describe('TRI 4 page (#525)', () => {
    const half = (name: string, d: number): BoundaryFacility =>
        airspace(name, BoundaryType.Restricted, [[46.5 + d, 8 - d], [46.5 + d, 8 + d], [46.5 - d, 8 + d], [46.5 - d, 8 - d]]);
    // The boxes are 0.02 degrees apart, more than the 0.01 degrees within which boundaries are copies (#548)
    const AREAS = [half('R-ONE', 0.05), half('R-TWO', 0.07), half('R-THREE', 0.09), half('R-FOUR', 0.11)];

    async function bootRoute(delayMs: number): Promise<HeadlessUnit> {
        const unit = await bootUnit({
            facilities: [airport('KAAA', 47.0, 8.0), airport('KBBB', 46.0, 8.0), airport('KCCC', 48.0, 8.0)],
            airspaces: AREAS, airspaceSearchDelayMs: delayMs,
        });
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
        return unit;
    }

    function expectLastPage(): void {
        expect(Screen.read().status().left).toBe('TRI+4');
        const rows = Screen.read().rows('L');
        expect(rows[0]).toMatch(/^R-/);
        expect(rows[1]).toBe(' REST      ');
        expect(rows[2]).toMatch(/^R-/);
        expect(rows[3]).toBe(' REST      ');
        expect(rows.slice(4, 6)).toEqual(['           ', '           ']);
        expect(rows.some(r => r.includes('ESA'))).toBe(false);
    }

    it('lands on the last page when turned back from TRI 5 after the search (#525)', async () => {
        const unit = await bootRoute(0);
        await unit.panel.selectPage('L', 'TRI 4');
        await vi.advanceTimersByTimeAsync(5000);
        expect(Screen.read().rows('L')[0]).toBe('KAAA -KBBB '); // The precondition: page 1 of the kept list

        await unit.panel.selectPage('L', 'TRI 5');
        await unit.panel.inner('L', -1);
        expectLastPage();
        expect(unit.errors).toEqual([]);
    });

    it('lands on the last page when turned back while the search still runs (#525)', async () => {
        const unit = await bootRoute(SLOW_MS);
        await unit.panel.selectPage('L', 'TRI 5'); // No result is kept for this route
        await unit.panel.inner('L', -1);
        expect(Screen.read().rows('L').slice(1, 3)).toEqual(['ESA -----ft', ' COMPUTING ']);

        await vi.advanceTimersByTimeAsync(120000);
        expectLastPage();
        expect(unit.errors).toEqual([]);
    });

    it('starts on page 1 when a kept route is entered after a turn back asked for the last page (#525)', async () => {
        const unit = await bootRoute(SLOW_MS);
        await unit.panel.selectPage('L', 'TRI 4');
        await vi.advanceTimersByTimeAsync(120000); // The list of KAAA-KBBB is kept
        await unit.panel.inner('L', -1); // The page shows its last page, CRSR works on page 1 only
        expect(Screen.read().rows('L')[0]).toBe('KAAA -KBBB '); // The precondition: page 1
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 1);
        await unit.panel.type('L', 'KCCC');
        await unit.panel.ent();
        await unit.panel.ent(); // KAAA-KCCC, the search runs
        await unit.panel.cursor('L');
        await unit.panel.selectPage('L', 'TRI 5');
        await unit.panel.inner('L', -1); // Turned back during the search: the last page is requested
        expect(Screen.read().rows('L').slice(1, 3)).toEqual(['ESA -----ft', ' COMPUTING ']); // The precondition

        await unit.panel.cursor('L');
        await unit.panel.outer('L', 1);
        await unit.panel.type('L', 'KBBB');
        await unit.panel.ent();
        await unit.panel.ent(); // The kept list of KAAA-KBBB
        await unit.panel.cursor('L');
        expect(Screen.read().rows('L')[0]).toBe('KAAA -KBBB ');
        expect(Screen.read().rows('L')[1]).toMatch(/^ESA/);
        expect(unit.errors).toEqual([]);
    });
});

// #523: a Class B or C area is listed once, however many of its sectors the route crosses. The route runs 60 NM south
// from KAAA to KBBB through two sectors of SEATTLE with a restricted area between them; the sectors are invented
describe('TRI 4 page (#523)', () => {
    it('lists SEATTLE CL B once for a route through two of its sectors (#523)', async () => {
        const square = (name: string, type: BoundaryType, lat: number, maxFt: number): BoundaryFacility =>
            airspace(name, type, [[lat + 0.05, 7.95], [lat + 0.05, 8.05], [lat - 0.05, 8.05], [lat - 0.05, 7.95]], {maxFt});
        const unit = await bootUnit({
            facilities: [airport('KAAA', 47.0, 8.0), airport('KBBB', 46.0, 8.0)],
            airspaces: [
                square('SEATTLE', BoundaryType.ClassB, 46.8, 10000),
                square('R-ONE', BoundaryType.Restricted, 46.7, 10000),
                square('SEATTLE', BoundaryType.ClassB, 46.6, 7000), // 6 NM from the first sector, within the join distance
            ],
        });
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

        expect(Screen.read().rows('L').slice(2, 6)).toEqual(['SEATTLE    ', ' CL B      ', 'R-ONE      ', ' REST      ']);
        expect(Screen.read().status().left).toBe('TRI 4'); // One page: nothing more to list
    });
});

// #548: in the MSFS 2024 navdata (sim check 2026-11-28) the copies of one sector differ slightly in their vectors, boxes
// and limits. The route runs from KAAA south to KBBB through both sectors of the Seattle-like Class B of the fixture,
// each held three times under other names
describe('TRI 4 page (#548)', () => {
    it('lists the Seattle Class B once as SEATTLE CL B for a route through its copies (#548)', async () => {
        const unit = await bootUnit({
            facilities: [airport('KAAA', 47.3, -122.3), airport('KBBB', 46.9, -122.3)],
            airspaces: seattleClassB(),
        });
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

        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('L').slice(2, 6)).toEqual(['SEATTLE    ', ' CL B      ', '           ', '           ']);
        expect(Screen.read().status().left).toBe('TRI 4'); // One page: nothing more to list
    });
});
