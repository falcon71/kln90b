import {describe, expect, it, vi} from 'vitest';
import {BoundaryType} from '@microsoft/msfs-sdk';
import {bootUnit, settle} from '../../../harness/boot';
import {pointFrom} from '../../../harness/flight/geo';
import {airspace} from '../../../harness/navdata/airspaces';
import {airport} from '../../../harness/navdata/builders';
import {Screen} from '../../../harness/render/screen';
import {savedFlightplan} from '../../../harness/storage';
import {bootOnStandardRoute} from '../../../harness/worldBoot';
import {insertLeg} from '../../../harness/flightplan';
import {standardRoute} from '../../../harness/fixtures';

describe('TRI 6 page (characterization)', () => {
    it('shows the ESA of FPL 0 (characterization)', async () => {
        const unit = await bootOnStandardRoute();
        await unit.panel.selectPage('L', 'TRI 6');
        await vi.advanceTimersByTimeAsync(2000); // The airspace search is asynchronous
        expect(unit.errors).toEqual([]);
        // The leg from ABC (47.5N 8.9E) to KBBB (48.2N 9.2E) crosses 9E at 47.73N into the sector from 47N 9E
        // (11600), which the 40 NM steps of the service used to miss (#181)
        expect(Screen.read().half('L')).toMatchInlineSnapshot(`
          "FP 0       
          ESA 11600ft
                     
                     
                     
                     "
        `);
    });

    it('shows only the plan number for a plan of one waypoint (characterization)', async () => {
        const kaaa = airport('KAAA', 47.0, 8.0);
        const unit = await bootUnit({facilities: [kaaa], storage: savedFlightplan(0, [kaaa])});
        await settle(unit);
        await unit.panel.selectPage('L', 'TRI 6');
        await vi.advanceTimersByTimeAsync(2000);
        expect(Screen.read().rows('L')).toEqual(['FP 0       ', '           ', '           ', '           ', '           ', '           ']);
    });
});

describe('TRI 6 page (5-6)', () => {
    // 5-6, step 4 and figures 5-19 and 5-20: after a plan is selected on TRI 5, TRI 6 shows the same plan. FPL 3 lies
    // far from FPL 0 and starts inside a restricted area, so the area tells the plans apart
    it('shows the flight plan selected on TRI 5 (5-6)', async () => {
        const kccc = airport('KCCC', 52.0, 4.0);
        const kddd = airport('KDDD', 52.5, 4.0);
        const n = pointFrom(kccc, 0, 2.5).lat;
        const s = pointFrom(kccc, 180, 2.5).lat;
        const e = pointFrom(kccc, 90, 2.5).lon;
        const w = pointFrom(kccc, 270, 2.5).lon;
        const unit = await bootOnStandardRoute({
            facilities: [kccc, kddd], altitudeFt: 0,
            airspaces: [airspace('R-CCC', BoundaryType.Restricted, [[n, w], [n, e], [s, e], [s, w]])],
            storage: savedFlightplan(3, [kccc, kddd]),
        });
        await unit.panel.selectPage('L', 'TRI 5');
        await unit.panel.cursor('L');
        await unit.panel.inner('L', 3);
        await unit.panel.cursor('L');
        expect(Screen.read().rows('L')[1]).toBe('KCCC -KDDD '); // The precondition: TRI 5 shows FPL 3

        await unit.panel.selectPage('L', 'TRI 6');
        await vi.advanceTimersByTimeAsync(2000);
        const rows = Screen.read().rows('L');
        expect(rows[0]).toBe('FP 3       ');
        expect(rows[1]).toMatch(/^ESA [ 0-9]{4}[0-9]ft$/);
        expect(rows.slice(2, 4)).toEqual(['R-CCC      ', ' REST      ']);
    });
});

// #547: the delay is several seconds, because panel actions advance the clock by whole seconds
describe('TRI 6 page (#547)', () => {
    it('shows COMPUTING and a dashed ESA while the search runs (#547)', async () => {
        const unit = await bootOnStandardRoute({airspaceSearchDelayMs: 8000});
        await unit.panel.selectPage('L', 'TRI 6');
        expect(Screen.read().rows('L').slice(0, 6)).toEqual(['FP 0       ', 'ESA -----ft', ' COMPUTING ', '           ', '           ', '           ']);

        await vi.advanceTimersByTimeAsync(60000);
        const rows = Screen.read().rows('L');
        expect(rows[1]).toMatch(/^ESA [ 0-9]{4}[0-9]ft$/);
        expect(rows.filter(r => r.includes('COMPUTING'))).toEqual([]);
    });

    // FP 1 lies far from FP 0 and starts inside a restricted area. Scrolled to FP 1 and back to FP 0 before FP 1's search
    // ends, the page shows the kept list of FP 0, and the search of FP 1 that ends later must neither show nor keep its
    // list
    it('ignores the search of a plan scrolled past when back on the kept plan (#547)', async () => {
        const kccc = airport('KCCC', 52.0, 4.0);
        const kddd = airport('KDDD', 52.5, 4.0);
        const n = pointFrom(kccc, 0, 2.5).lat;
        const s = pointFrom(kccc, 180, 2.5).lat;
        const e = pointFrom(kccc, 90, 2.5).lon;
        const w = pointFrom(kccc, 270, 2.5).lon;
        const unit = await bootOnStandardRoute({
            airspaceSearchDelayMs: 8000, facilities: [kccc, kddd], altitudeFt: 0,
            airspaces: [airspace('R-CCC', BoundaryType.Restricted, [[n, w], [n, e], [s, e], [s, w]])],
            storage: savedFlightplan(1, [kccc, kddd]),
        });
        await unit.panel.selectPage('L', 'TRI 6');
        await vi.advanceTimersByTimeAsync(60000);
        const list = Screen.read().rows('L');
        expect(list[1]).toMatch(/^ESA [ 0-9]{4}[0-9]ft$/); // The precondition: FP 0 is kept

        await unit.panel.cursor('L');
        await unit.panel.inner('L', 1);
        expect(Screen.read().rows('L').slice(0, 3)).toEqual(['FP 1       ', 'ESA -----ft', ' COMPUTING ']); // FP 1 searches
        await unit.panel.inner('L', -1);
        await vi.advanceTimersByTimeAsync(60000);

        const rows = Screen.read().rows('L');
        expect(rows[0]).toBe('FP 0       ');
        expect(rows.filter(r => r.includes('R-CCC'))).toEqual([]);
        expect(rows.slice(1)).toEqual(list.slice(1));
        expect(unit.props.memory.triAirspaces.tri6!.routeKey.startsWith('0|')).toBe(true);
    });

    it('searches again on TRI 6 after the flight plan was edited (#547)', async () => {
        const kccc = airport('KCCC', 47.8, 9.0);
        const unit = await bootOnStandardRoute({airspaceSearchDelayMs: 8000, facilities: [kccc]});
        await unit.panel.selectPage('L', 'TRI 6');
        await vi.advanceTimersByTimeAsync(60000);
        expect(Screen.read().rows('L')[1]).toMatch(/^ESA [ 0-9]{4}[0-9]ft$/); // The precondition: a list is kept

        await unit.panel.selectPage('L', 'TRI 5');
        insertLeg(unit, 2, kccc);
        await unit.panel.selectPage('L', 'TRI 6');
        expect(Screen.read().rows('L').slice(1, 3)).toEqual(['ESA -----ft', ' COMPUTING ']);
    });

    it('searches again for another plan number with the same legs (#547)', async () => {
        const {kaaa, abc, kbbb} = standardRoute();
        const unit = await bootOnStandardRoute({airspaceSearchDelayMs: 8000, storage: savedFlightplan(1, [kaaa, abc, kbbb])});
        await unit.panel.selectPage('L', 'TRI 6');
        await vi.advanceTimersByTimeAsync(60000);
        expect(Screen.read().rows('L')[1]).toMatch(/^ESA [ 0-9]{4}[0-9]ft$/); // The precondition: FPL 0 is kept

        await unit.panel.selectPage('L', 'TRI 5');
        unit.props.userSettings.getSetting('tri5Fpl').set(1);
        await unit.panel.selectPage('L', 'TRI 6');
        expect(Screen.read().rows('L').slice(0, 3)).toEqual(['FP 1       ', 'ESA -----ft', ' COMPUTING ']);
    });

    it('keeps the result of each page in its own slot (#547)', async () => {
        const unit = await bootOnStandardRoute({airspaceSearchDelayMs: 8000});
        await unit.panel.selectPage('L', 'TRI 6');
        await vi.advanceTimersByTimeAsync(60000);

        const kept = unit.props.memory.triAirspaces;
        expect(kept.tri6).not.toBeNull();
        expect(kept.tri2).toBeNull();
        expect(kept.tri4).toBeNull();
    });

    it('shows the kept list at once when turned away and back with the same plan (#547)', async () => {
        const unit = await bootOnStandardRoute({airspaceSearchDelayMs: 8000});
        await unit.panel.selectPage('L', 'TRI 6');
        await vi.advanceTimersByTimeAsync(60000);
        const list = Screen.read().rows('L');

        await unit.panel.selectPage('L', 'TRI 5');
        await unit.panel.selectPage('L', 'TRI 6');
        expect(Screen.read().rows('L')).toEqual(list);
    });
});

describe('TRI 6 page (#525)', () => {
    it('lands on the last page when turned back from TRI 0 (#525)', async () => {
        // The plan KAAA-KBBB-KCCC crosses an area on each leg; the first page holds two areas, the last the third
        const kaaa = airport('KAAA', 47.0, 8.0);
        const kbbb = airport('KBBB', 46.0, 8.0);
        const kccc = airport('KCCC', 45.0, 8.0);
        const half = (name: string, lat: number, d: number) =>
            airspace(name, BoundaryType.Restricted, [[lat + d, 8 - d], [lat + d, 8 + d], [lat - d, 8 + d], [lat - d, 8 - d]]);
        const unit = await bootUnit({
            facilities: [kaaa, kbbb, kccc], storage: savedFlightplan(0, [kaaa, kbbb, kccc]),
            airspaces: [half('R-ONE', 46.7, 0.05), half('R-TWO', 46.4, 0.06), half('R-THREE', 45.5, 0.07)],
        });
        await settle(unit);
        await unit.panel.selectPage('L', 'TRI 6');
        await vi.advanceTimersByTimeAsync(5000);
        expect(unit.props.memory.triAirspaces.tri6!.areas.length).toBe(3); // The precondition: three areas, two pages

        await unit.panel.selectPage('L', 'TRI 0');
        await unit.panel.inner('L', -1);
        const rows = Screen.read().rows('L');
        expect(Screen.read().status().left).toBe('TRI+6');
        expect(rows[0]).toMatch(/^R-/);
        expect(rows[1]).toBe(' REST      ');
        expect(rows.slice(2, 6)).toEqual(['           ', '           ', '           ', '           ']);
        expect(unit.errors).toEqual([]);
    });
});
