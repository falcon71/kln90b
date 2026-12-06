import {describe, expect, it, vi} from 'vitest';
import {BoundaryFacility, BoundaryType} from '@microsoft/msfs-sdk';
import {bootUnit, HeadlessUnit, moveAircraft, settle} from '../../../harness/boot';
import {pointFrom} from '@klncore/testing/flight/geo';
import {airspace} from '@klncore/testing/navdata/airspaces';
import {airport} from '@klncore/testing/navdata/builders';
import {Screen} from '../../../harness/render/screen';

// The aircraft is at KAAA; KBBB lies 40 NM due north. The areas below all hold the present position, the first search
// center of the route search (they were written while #102 hid the areas that do not).
const POS = {lat: 47.0, lon: 8.0};

/**
 * A restricted area of 5 NM by 5 NM around the present position. Areas of the same type whose limits are within 50 ft and
 * whose boxes are within 0.01 degrees (0.6 NM) on each edge are copies of one area to the unit (#410, #548), so a test of
 * several areas gives each its own half size, 1 NM apart.
 */
function areaAtPosition(name: string, halfSizeNm = 2.5): BoundaryFacility {
    const n = pointFrom(POS, 0, halfSizeNm).lat;
    const s = pointFrom(POS, 180, halfSizeNm).lat;
    const e = pointFrom(POS, 90, halfSizeNm).lon;
    const w = pointFrom(POS, 270, halfSizeNm).lon;
    return airspace(name, BoundaryType.Restricted, [[n, w], [n, e], [s, e], [s, w]]);
}

/** Boots, enters KBBB on TRI 1 (cursor, ident, ENT, ENT, cursor off) and selects TRI 2 */
async function tri2After1(areas: BoundaryFacility[], airspaceSearchDelayMs = 0, advanceMs = 2000): Promise<HeadlessUnit> {
    const kbbbPos = pointFrom(POS, 0, 40);
    const unit = await bootUnit({
        facilities: [airport('KAAA', POS.lat, POS.lon), airport('KBBB', kbbbPos.lat, kbbbPos.lon)],
        position: POS, altitudeFt: 0, airspaces: areas, airspaceSearchDelayMs,
    });
    await settle(unit);
    await unit.panel.selectPage('L', 'TRI 1');
    await unit.panel.cursor('L');
    await unit.panel.type('L', 'KBBB');
    await unit.panel.ent();
    await unit.panel.ent();
    await unit.panel.cursor('L');
    await unit.panel.selectPage('L', 'TRI 2');
    await vi.advanceTimersByTimeAsync(advanceMs); // The airspace search is asynchronous
    return unit;
}

describe('TRI 2 page (characterization)', () => {
    it('shows the ESA and one restricted area from the present position to KBBB (characterization)', async () => {
        const unit = await tri2After1([areaAtPosition('R-ONE')]);
        expect(unit.errors).toEqual([]);
        expect(Screen.read().half('L')).toMatchInlineSnapshot(`
          "P.POS-KBBB 
          ESA 11400ft
          R-ONE      
           REST      
                     
                     "
        `);
    });
});

describe('TRI 2 page (5-4)', () => {
    // 5-4, step 11 and figure 5-11: TRI 2 is the second half of the TRI 1 trip; it shows the waypoint entered on TRI 1
    // and the minimum enroute safe altitude in the form ESA nnnnnft
    it('shows the waypoint entered on TRI 1 and an ESA line (5-4)', async () => {
        await tri2After1([]);
        const rows = Screen.read().rows('L');
        expect(rows[0]).toBe('P.POS-KBBB ');
        expect(rows[1]).toMatch(/^ESA [ 0-9]{4}[0-9]ft$/);
        expect(rows.slice(2)).toEqual(['           ', '           ', '           ', '           ']);
    });

    // 5-4, step 11: when the areas do not fit on one page there are several TRI 2 pages, shown as TRI+2. The first page
    // holds the header, the ESA and two areas; the later pages hold whole areas over all six rows (#526)
    it('shows the ESA and two areas on page 1 and three areas over all six rows on page 2 (5-4, trainer 2026-11-28, #526)', async () => {
        const unit = await tri2After1([
            areaAtPosition('R-ONE'), areaAtPosition('R-TWO', 3.5), areaAtPosition('R-THREE', 4.5),
            areaAtPosition('R-FOUR', 5.5), areaAtPosition('R-FIVE', 6.5),
        ]);
        const first = Screen.read();
        expect(first.status().left).toBe('TRI+2');
        const firstRows = first.rows('L');

        await unit.panel.inner('L', 1);
        const second = Screen.read();
        expect(second.status().left).toBe('TRI+2');
        const secondRows = second.rows('L');

        expect(firstRows[0]).toBe('P.POS-KBBB ');
        expect(firstRows[1]).toMatch(/^ESA [ 0-9]{4}[0-9]ft$/);
        expect(firstRows[3]).toBe(' REST      ');
        expect(firstRows[5]).toBe(' REST      ');
        expect([1, 3, 5].map(i => secondRows[i])).toEqual([' REST      ', ' REST      ', ' REST      ']);
        expect(secondRows.some(r => r.includes('ESA') || r.includes('P.POS'))).toBe(false);
        // Name rows; the order of areas at the same distance is not the subject
        const names = [firstRows[2], firstRows[4], secondRows[0], secondRows[2], secondRows[4]].map(r => r.trim()).sort();
        expect(names).toEqual(['R-FIVE', 'R-FOUR', 'R-ONE', 'R-THREE', 'R-TWO']);
    });

    it('shows page 1 again with its header and ESA after page 2 and back (#526)', async () => {
        const unit = await tri2After1([
            areaAtPosition('R-ONE'), areaAtPosition('R-TWO', 3.5), areaAtPosition('R-THREE', 4.5),
            areaAtPosition('R-FOUR', 5.5), areaAtPosition('R-FIVE', 6.5),
        ]);
        const first = Screen.read().rows('L');
        await unit.panel.inner('L', 1);
        await unit.panel.inner('L', -1);
        const back = Screen.read();
        expect(back.rows('L')).toEqual(first);
        expect(back.rows('L')[0]).toBe('P.POS-KBBB ');
        // The reader shows six rows at most, so a shown sixth line would not move a row: hold the class itself
        const spans = document.querySelectorAll('.left-page pre > span');
        expect(spans[0].classList.contains('d-none')).toBe(false);
        expect(spans[spans.length - 1].classList.contains('d-none')).toBe(true);
    });

    it('leaves the rows after the last area blank on a short last page (trainer 2026-11-28, #526)', async () => {
        const unit = await tri2After1([areaAtPosition('R-ONE'), areaAtPosition('R-TWO', 3.5), areaAtPosition('R-THREE', 4.5)]);
        const firstRows = Screen.read().rows('L');
        await unit.panel.inner('L', 1);
        const secondRows = Screen.read().rows('L');

        expect(secondRows[1]).toBe(' REST      ');
        expect(secondRows.slice(2, 6)).toEqual(['           ', '           ', '           ', '           ']);
        const names = [firstRows[2], firstRows[4], secondRows[0]].map(r => r.trim()).sort();
        expect(names).toEqual(['R-ONE', 'R-THREE', 'R-TWO']);
    });

    it("keeps every area's name and type on one page (#526)", async () => {
        const unit = await tri2After1([
            areaAtPosition('R-ONE'), areaAtPosition('R-TWO', 3.5), areaAtPosition('R-THREE', 4.5),
            areaAtPosition('R-FOUR', 5.5), areaAtPosition('R-FIVE', 6.5), areaAtPosition('R-SIX', 7.5),
        ]);
        const pages: string[][] = [Screen.read().rows('L').slice(2, 6)];
        await unit.panel.inner('L', 1);
        pages.push(Screen.read().rows('L').slice(0, 6));
        await unit.panel.inner('L', 1);
        pages.push(Screen.read().rows('L').slice(0, 6));
        for (const rows of pages) {
            for (let i = 0; i < rows.length; i += 2) {
                if (rows[i].trim() === '') {
                    expect(rows[i + 1].trim()).toBe(''); // Past the last area
                    continue;
                }
                expect(rows[i].trim()).toMatch(/^R-/);
                expect(rows[i + 1]).toBe(' REST      ');
            }
        }
    });
});

describe('TRI 2 page (#524)', () => {
    it('does not show the list of a search started before the waypoint was cleared (#524)', async () => {
        // Each boundary search takes 3 s; TRI 2 has started its search for KBBB and the waypoint is cleared meanwhile
        const unit = await tri2After1([areaAtPosition('R-ONE')], 3000, 0);
        await unit.panel.cursor('L');
        await unit.panel.clr();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(20000);
        expect(Screen.read().rows('L').slice(1, 6).join('|')).not.toContain('R-ONE');
    });
});

// #547: the delay is several seconds, because panel actions advance the clock by whole seconds
describe('TRI 2 page (#547)', () => {
    it('shows COMPUTING and a dashed ESA while the search runs (#547)', async () => {
        const unit = await tri2After1([areaAtPosition('R-ONE')], 8000, 0);
        expect(Screen.read().rows('L').slice(0, 6)).toEqual(['P.POS-KBBB ', 'ESA -----ft', ' COMPUTING ', '           ', '           ', '           ']);

        await vi.advanceTimersByTimeAsync(60000);
        const rows = Screen.read().rows('L');
        expect(rows[1]).toMatch(/^ESA [ 0-9]{4}[0-9]ft$/);
        expect(rows.filter(r => r.includes('COMPUTING'))).toEqual([]);
        expect(rows[2]).toBe('R-ONE      ');
    });

    // The kept list belongs to KBBB; another waypoint is another route
    it('searches again when another waypoint is entered (#547)', async () => {
        const unit = await tri2After1([areaAtPosition('R-ONE')], 8000, 60000);
        expect(Screen.read().rows('L')[2]).toBe('R-ONE      '); // The precondition: the list of KBBB is kept

        await unit.panel.cursor('L');
        await unit.panel.clr();
        await unit.panel.type('L', 'KAAA');
        await unit.panel.ent();
        await unit.panel.ent();
        expect(Screen.read().rows('L').slice(0, 3)).toEqual(['P.POS-KAAA ', 'ESA -----ft', ' COMPUTING ']);
    });

    it('keeps no result of a search that the cleared waypoint outdated (#547)', async () => {
        const unit = await tri2After1([areaAtPosition('R-ONE')], 8000, 0);
        await unit.panel.cursor('L');
        await unit.panel.clr();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(60000);
        expect(unit.props.memory.triAirspaces.tri2).toBeNull();
    });

    it('shows the kept list at once when turned away and back (#547)', async () => {
        const unit = await tri2After1([areaAtPosition('R-ONE')], 8000, 60000);
        const list = Screen.read().rows('L');
        expect(list[2]).toBe('R-ONE      '); // The precondition: the search is done

        await unit.panel.selectPage('L', 'TRI 3');
        await unit.panel.selectPage('L', 'TRI 2');
        const seen: string[][] = [Screen.read().rows('L')];
        for (let t = 0; t < 20000; t += 500) {
            await vi.advanceTimersByTimeAsync(500);
            seen.push(Screen.read().rows('L'));
        }
        expect(seen.filter(rows => rows.some(r => r.includes('COMPUTING')))).toEqual([]);
        expect(seen[0]).toEqual(list);
    });
});

describe('TRI 2 page (#525)', () => {
    const FOUR = [areaAtPosition('R-ONE'), areaAtPosition('R-TWO', 3.5), areaAtPosition('R-THREE', 4.5), areaAtPosition('R-FOUR', 5.5)];

    it('lands on the last page when turned back from TRI 3 (#525)', async () => {
        const unit = await tri2After1(FOUR);
        await unit.panel.selectPage('L', 'TRI 3');
        await unit.panel.inner('L', -1);
        const rows = Screen.read().rows('L');
        expect(Screen.read().status().left).toBe('TRI+2');
        expect(rows[0]).toMatch(/^R-/);
        expect(rows[1]).toBe(' REST      ');
        expect(rows[2]).toMatch(/^R-/);
        expect(rows.slice(4, 6)).toEqual(['           ', '           ']);
        expect(unit.errors).toEqual([]);
    });

    it('starts on page 1 after a new waypoint is entered (#525)', async () => {
        // The search of KBBB still runs when the turn back asks for the last page; a new waypoint is a new search
        const unit = await tri2After1(FOUR, 8000, 0);
        await unit.panel.selectPage('L', 'TRI 3');
        await unit.panel.inner('L', -1);
        await unit.panel.cursor('L');
        await unit.panel.clr();
        await unit.panel.type('L', 'KAAA');
        await unit.panel.ent();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(120000);
        const rows = Screen.read().rows('L');
        expect(rows[0]).toBe('P.POS-KAAA ');
        expect(rows[1]).toMatch(/^ESA/);
        expect(unit.errors).toEqual([]);
    });
});

describe('TRI 2 page after the fix (#528)', () => {
    it('searches once the fix arrives when selected before it (#528)', async () => {
        const kbbbPos = pointFrom(POS, 0, 40);
        const unit = await bootUnit({
            facilities: [airport('KAAA', POS.lat, POS.lon), airport('KBBB', kbbbPos.lat, kbbbPos.lon)],
            position: POS, altitudeFt: 0, airspaces: [areaAtPosition('R-ONE')], airspaceSearchDelayMs: 0, coldGps: true,
        });
        expect(unit.props.sensors.in.gps.isValid()).toBe(false);
        await unit.panel.selectPage('L', 'TRI 1');
        await unit.panel.cursor('L');
        await unit.panel.type('L', 'KBBB');
        await unit.panel.ent();
        await unit.panel.ent();
        await unit.panel.cursor('L');
        await unit.panel.selectPage('L', 'TRI 2');
        expect(Screen.read().rows('L').slice(0, 2)).toEqual(['P.POS-KBBB ', '           ']);
        for (let i = 0; i < 120 && !unit.props.sensors.in.gps.isValid(); i++) {
            await vi.advanceTimersByTimeAsync(1000);
        }
        await vi.advanceTimersByTimeAsync(2000);
        const rows = Screen.read().rows('L');
        expect(rows[1]).toMatch(/^ESA/);
        expect(rows[2]).toBe('R-ONE      ');
        expect(unit.errors).toEqual([]);
    });

    // #525: turned back onto the page, the unit shows the last page of the list once it is computed, also when the
    // search has to wait for the fix first. Four areas give a first page of two and a last page of two
    it('lands on the last page when turned back before the fix, once the search is done (#525, #528)', async () => {
        const kbbbPos = pointFrom(POS, 0, 40);
        const unit = await bootUnit({
            facilities: [airport('KAAA', POS.lat, POS.lon), airport('KBBB', kbbbPos.lat, kbbbPos.lon)],
            position: POS, altitudeFt: 0, airspaceSearchDelayMs: 0, coldGps: true,
            airspaces: [areaAtPosition('R-ONE'), areaAtPosition('R-TWO', 3.5), areaAtPosition('R-THREE', 4.5), areaAtPosition('R-FOUR', 5.5)],
        });
        await unit.panel.selectPage('L', 'TRI 1');
        await unit.panel.cursor('L');
        await unit.panel.type('L', 'KBBB');
        await unit.panel.ent();
        await unit.panel.ent();
        await unit.panel.cursor('L');
        await unit.panel.selectPage('L', 'TRI 3');
        await unit.panel.inner('L', -1);
        expect(unit.props.sensors.in.gps.isValid()).toBe(false); // The precondition: turned back before the fix
        expect(Screen.read().rows('L').slice(0, 2)).toEqual(['P.POS-KBBB ', '           ']);

        for (let i = 0; i < 120 && !unit.props.sensors.in.gps.isValid(); i++) {
            await vi.advanceTimersByTimeAsync(1000);
        }
        await vi.advanceTimersByTimeAsync(2000);
        const rows = Screen.read().rows('L');
        expect(Screen.read().status().left).toBe('TRI+2');
        expect(rows[0]).toMatch(/^R-/);
        expect(rows[1]).toBe(' REST      ');
        expect(rows[2]).toMatch(/^R-/);
        expect(rows.slice(4, 6)).toEqual(['           ', '           ']);
        expect(unit.errors).toEqual([]);
    });

    // Trainer 2026-11-28: TRI 2 did not refresh while the aircraft flew on
    it('keeps its list while the aircraft flies on (trainer 2026-11-28)', async () => {
        const unit = await tri2After1([areaAtPosition('R-ONE')]);
        expect(Screen.read().rows('L')[2]).toBe('R-ONE      ');
        await moveAircraft(unit, pointFrom(POS, 0, 10), {groundspeedKt: 100});
        await vi.advanceTimersByTimeAsync(15000);
        expect(Screen.read().rows('L')[2]).toBe('R-ONE      ');
        expect(unit.errors).toEqual([]);
    });

    // A search that repeats (every tick, or after a fix loss) would show page 1 again and turn the page back. Selected
    // before the fix, so that the page has waited for it
    it('does not search again while shown, nor after the fix is lost and regained (#528)', async () => {
        const kbbbPos = pointFrom(POS, 0, 40);
        const unit = await bootUnit({
            facilities: [airport('KAAA', POS.lat, POS.lon), airport('KBBB', kbbbPos.lat, kbbbPos.lon)],
            position: POS, altitudeFt: 0, airspaceSearchDelayMs: 0, coldGps: true,
            airspaces: [
                areaAtPosition('R-ONE'), areaAtPosition('R-TWO', 3.5), areaAtPosition('R-THREE', 4.5),
                areaAtPosition('R-FOUR', 5.5), areaAtPosition('R-FIVE', 6.5),
            ],
        });
        await unit.panel.selectPage('L', 'TRI 1');
        await unit.panel.cursor('L');
        await unit.panel.type('L', 'KBBB');
        await unit.panel.ent();
        await unit.panel.ent();
        await unit.panel.cursor('L');
        await unit.panel.selectPage('L', 'TRI 2');
        for (let i = 0; i < 120 && !unit.props.sensors.in.gps.isValid(); i++) {
            await vi.advanceTimersByTimeAsync(1000);
        }
        await vi.advanceTimersByTimeAsync(2000);
        await unit.panel.inner('L', 1);
        const page2 = Screen.read().rows('L');
        expect(page2[0]).toMatch(/^R-/);
        expect(Screen.read().status().left).toBe('TRI+2');

        await moveAircraft(unit, pointFrom(POS, 0, 5), {groundspeedKt: 100});
        await vi.advanceTimersByTimeAsync(5000);
        expect(Screen.read().rows('L')).toEqual(page2);

        const valid = vi.spyOn(unit.props.sensors.in.gps, 'isValid').mockReturnValue(false);
        await vi.advanceTimersByTimeAsync(3000);
        expect(unit.props.sensors.in.gps.isValid()).toBe(false); // The precondition: the fix is lost
        valid.mockRestore();
        expect(unit.props.sensors.in.gps.isValid()).toBe(true); // And regained
        await vi.advanceTimersByTimeAsync(5000);
        expect(Screen.read().rows('L')).toEqual(page2);
        expect(unit.errors).toEqual([]);
    });
});
