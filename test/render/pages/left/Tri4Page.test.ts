import {describe, expect, it, vi} from 'vitest';
import {bootUnit, HeadlessUnit, settle} from '../../../harness/boot';
import {BoundaryType} from '@microsoft/msfs-sdk';
import {airspace} from '../../../harness/navdata/airspaces';
import {airport} from '../../../harness/navdata/builders';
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
