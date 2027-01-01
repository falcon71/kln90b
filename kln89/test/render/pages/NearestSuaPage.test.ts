import {describe, expect, it} from 'vitest';
import {BoundaryFacility, BoundaryType} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {airspace} from '@klncore/testing/navdata/airspaces';
import {flashLooks, HOME, poweredUnit, poweredUnitWithoutFix} from '../../harness/pages';
import {BootOptions, HeadlessUnit} from '../../harness/boot';
import {pageRows, showPage} from '../../harness/waypointPages';
import {CALC_TICK, moveAircraft, NM} from '../../harness/nearest';
import {PageProps} from '../../../src/pages/Page';

// SUA 1 and SUA 2 of the NRST menu (KLN 89 3-30, 3-31, figures 3-93 to 3-95; spec of session 7b, sections 7.1 to 7.3 and
// 7.6). The trainer cannot show these pages; the keys are those of the FSS and CTR pages (spec 7.3)

const BLANK = ' '.repeat(16);
const DEGREE = '\u00B0';
const UP = '\u2191';
const RIGHT = '\u2192';
const DOWN = '\u2193';
const LEFT = '\u2190';
/** The rank's cell in the page area: screen cell 14 */
const RANK = 7;
/** The SUA list searches every 16 s: 64 display ticks of 250 ms, and a calculation tick for the answer */
const SEARCH_PERIOD = 64;
const KEY = 'KLN89.TEST.profile_1.';
const NO_ALTITUDE_INPUT = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><AltimeterInterfaced>false</AltimeterInterfaced></Input></Instrument></PlaneHTMLConfig>';

/**
 * A square 1 NM deep and about 1.6 NM wide whose near edge lies d NM north of HOME (south for a negative d, the far edge
 * then at d - 1): the nearest edge point from HOME lies due north (south) at |d| NM
 */
function square(name: string, d: number, type: BoundaryType = BoundaryType.Restricted, o: { minFt?: number, maxFt?: number } = {}): BoundaryFacility {
    const near = HOME.lat + NM(d);
    const far = HOME.lat + NM(d >= 0 ? d + 1 : d - 1);
    return airspace(name, type, [[near, HOME.lon - 0.02], [near, HOME.lon + 0.02], [far, HOME.lon + 0.02], [far, HOME.lon - 0.02]], o);
}

/** A square of 0.2 degrees around HOME */
function around(name: string, type: BoundaryType, o: { minFt?: number, maxFt?: number }): BoundaryFacility {
    return airspace(name, type, [
        [HOME.lat - 0.1, HOME.lon - 0.1], [HOME.lat - 0.1, HOME.lon + 0.1], [HOME.lat + 0.1, HOME.lon + 0.1], [HOME.lat + 0.1, HOME.lon - 0.1],
    ], o);
}

const KANSAS_CITY = () => square('KANSAS CITY', 9.3, BoundaryType.ClassB, {minFt: 0, maxFt: 8000});
/** Five restricted areas north of HOME, R2 at rank 1 to R10 at rank 5 */
const FIVE = () => [2, 4, 6, 8, 10].map(d => square(`R${d}`, d));

/**
 * A powered unit after the first search of its SUA list. That comes in the second calculation tick: in the first one the
 * airspace alert searches, and only one search at a time waits for its answer (#699)
 */
async function unitWith(airspaces: BoundaryFacility[], options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await poweredUnit({airspaces, ...options});
    await booted.unit.ticks(2 * CALC_TICK);
    return booted;
}

/** NRST, the choice SUA? (the sixth), ENT, and a display tick */
async function openSua(unit: HeadlessUnit): Promise<void> {
    unit.panel.nrst();
    await unit.ticks();
    unit.panel.outer(5);
    unit.panel.ent();
    await unit.ticks();
}

function statusRow4(unit: HeadlessUnit): string {
    return unit.screen.text()[3].substring(0, 6);
}

/**
 * Flies the aircraft a step of about 0.006 NM on the track at the groundspeed and lets a calculation tick take it: the
 * receiver's track is the bearing of the move (ExactMeasurement)
 */
async function fly(unit: HeadlessUnit, trackDeg: number, kt: number): Promise<void> {
    const sim = coreSimEnv().sim;
    sim.set('GROUND VELOCITY', 'knots', kt);
    const lat = sim.get('PLANE LATITUDE', 'degrees') as number;
    const lon = sim.get('PLANE LONGITUDE', 'degrees') as number;
    const rad = trackDeg * Math.PI / 180;
    moveAircraft(lat + 0.0001 * Math.cos(rad), lon + 0.0001 * Math.sin(rad) / Math.cos(lat * Math.PI / 180));
    await unit.ticks(CALC_TICK);
}

async function setAltitude(unit: HeadlessUnit, ft: number): Promise<void> {
    coreSimEnv().sim.set('PRESSURE ALTITUDE', 'feet', ft);
    await unit.ticks(CALC_TICK);
}

/** Turns the pulled inner knob by the clicks and pushes it again */
async function scan(unit: HeadlessUnit, clicks: number): Promise<void> {
    unit.panel.pullScan();
    unit.panel.inner(clicks);
    unit.panel.pushScan();
    await unit.ticks();
}

describe('SUA 1', () => {
    it('shows SUA 1 of the nearest area', async () => {
        const {unit} = await unitWith([KANSAS_CITY()]);
        //A variation of 5 degrees east, which the unit takes at its next calculation tick: the edge due north reads 355
        coreSimEnv().magvar = () => 5;
        await fly(unit, 0, 100);
        await openSua(unit);
        expect(pageRows(unit)).toEqual(['KANSAS CITY     ', 'CL B   1        ', ' Below 8000ft   ', ` 355${DEGREE}  ${UP}   9.3nm`]);
        const looks = await flashLooks(unit);
        expect(looks.lit[1].charAt(7 + RANK)).toBe('.');
        expect(looks.dark[1].charAt(7 + RANK)).toBe('B');
        expect(statusRow4(unit)).toBe('SUA 1 ');
        expect(unit.screen.pageBarColumn()).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it('points the arrow left, right and behind', async () => {
        const {unit} = await unitWith([KANSAS_CITY()]);
        await openSua(unit);
        for (const [track, arrow] of [[90, LEFT], [270, RIGHT], [180, DOWN], [0, UP], [44, UP], [46, LEFT], [134, LEFT], [136, DOWN], [314, RIGHT]] as [number, string][]) {
            await fly(unit, track, 100);
            expect(pageRows(unit)[3].charAt(RANK), `track ${track}`).toBe(arrow);
        }
    });

    it('leaves the arrow blank below 2 kt', async () => {
        const {unit} = await unitWith([KANSAS_CITY()]);
        await fly(unit, 0, 100);
        await openSua(unit);
        expect(pageRows(unit)[3].charAt(RANK)).toBe(UP);
        await fly(unit, 0, 1.9);
        expect(pageRows(unit)[3].charAt(RANK)).toBe(' ');
        expect(pageRows(unit)[3].substring(10)).toBe(' 9.3nm');
    });

    it('shows *A/C INSIDE SUA*, *A/C ABOVE SUA* and *A/C BELOW SUA*', async () => {
        const {unit} = await unitWith([around('TRUMAN A MOA', BoundaryType.MOA, {minFt: 8000, maxFt: 17999})]);
        await setAltitude(unit, 10000);
        await openSua(unit);
        expect(pageRows(unit)).toEqual(['TRUMAN A        ', 'MOA    1        ', ' 8000ft-18000ft ', '*A/C INSIDE SUA*']);
        await setAltitude(unit, 19000);
        expect(pageRows(unit)[3]).toBe('*A/C ABOVE SUA* ');
        await setAltitude(unit, 5000);
        expect(pageRows(unit)[3]).toBe('*A/C BELOW SUA* ');
    });

    // The limits show in hundreds of feet, and the aircraft is still judged by the exact ones. A pressure altitude of 18000 ft
    // is an indicated one of 17999 ft at 29.92": above 17960 ft, but not above the 18000 ft shown
    it('judges the exact ceiling, not the one shown', async () => {
        const {unit} = await unitWith([around('TRUMAN A MOA', BoundaryType.MOA, {minFt: 8000, maxFt: 17960})]);
        await setAltitude(unit, 18000);
        await openSua(unit);
        expect(pageRows(unit).slice(2)).toEqual([' 8000ft-18000ft ', '*A/C ABOVE SUA* ']);
        await setAltitude(unit, 17900);
        expect(pageRows(unit)[3]).toBe('*A/C INSIDE SUA*');
    });

    it('counts every altitude as inside without an altitude input', async () => {
        const {unit} = await unitWith([around('TRUMAN A MOA', BoundaryType.MOA, {minFt: 8000, maxFt: 17999})], {panelXml: NO_ALTITUDE_INPUT});
        for (const ft of [19000, 5000]) {
            await setAltitude(unit, ft);
            await openSua(unit);
            expect(pageRows(unit)[3], `${ft} ft`).toBe('*A/C INSIDE SUA*');
            unit.panel.outer(1);
            await unit.ticks();
        }
    });

    it('dashes the bearing line without a fix', async () => {
        const {unit} = await poweredUnitWithoutFix({airspaces: [KANSAS_CITY()]});
        await unit.ticks(CALC_TICK);
        await openSua(unit);
        expect(pageRows(unit)).toEqual(['KANSAS CITY     ', 'CL B   1        ', ' Below 8000ft   ', ` ---${DEGREE}     ----nm`]);
        expect(unit.errors).toEqual([]);
    });

    // The controller's ruling: without a fix the unit cannot tell where it is, so the line is dashed inside an area too
    it('dashes the bearing line without a fix inside the area', async () => {
        const {unit} = await poweredUnitWithoutFix({airspaces: [around('TRUMAN A MOA', BoundaryType.MOA, {minFt: 8000, maxFt: 17999})]});
        await setAltitude(unit, 10000);
        await openSua(unit);
        expect(pageRows(unit)).toEqual(['TRUMAN A        ', 'MOA    1        ', ' 8000ft-18000ft ', ` ---${DEGREE}     ----nm`]);
        expect(unit.errors).toEqual([]);
    });

    it('refreshes the distance on a move east at the same latitude', async () => {
        const {unit} = await unitWith([KANSAS_CITY()]);
        await openSua(unit);
        expect(pageRows(unit)[3].substring(10)).toBe(' 9.3nm');
        //0.1 degree east: the nearest edge point is the area's south-east corner, 9.86 NM away (great circle)
        moveAircraft(HOME.lat, HOME.lon + 0.1);
        await unit.ticks(CALC_TICK + 1);
        expect(pageRows(unit)[3].substring(10)).toBe(' 9.9nm');
    });

    it('shows the limits in meters with SET 8 in meters', async () => {
        const {unit} = await unitWith([KANSAS_CITY(), around('TRUMAN A MOA', BoundaryType.MOA, {minFt: 8000, maxFt: 17999})],
            {storage: {[KEY + 'altitudeUnit']: 'm'}});
        await openSua(unit);
        expect(pageRows(unit)[2]).toBe(' 2440m-5490m    ');
        await scan(unit, 1);
        expect(pageRows(unit)[2]).toBe(' Below 2440m    ');
    });

    // KLN 89 3-44: one area of many sectors. The fourth lies beyond the circle of 25 NM the list searches
    it('keeps up with a sector that comes in while the page shows (#699)', async () => {
        const bravo = (d: number, maxFt: number) => square('BRAVO', d, BoundaryType.ClassB, {minFt: 0, maxFt});
        const {unit} = await unitWith([
            bravo(2, 5000), bravo(11, 5000), bravo(20, 5000), bravo(29, 9000), ...[4, 6, 8, 10].map(d => square(`R${d}`, -d)),
        ]);
        await openSua(unit);
        expect(pageRows(unit).slice(0, 3)).toEqual(['BRAVO           ', 'CL B   1        ', ' Below 5000ft   ']);

        await unit.ticks(30 * CALC_TICK);
        expect(pageRows(unit).slice(0, 3)).toEqual(['BRAVO           ', 'CL B   1        ', ' Below 9000ft   ']);
        expect(unit.errors).toEqual([]);
    });

    it('shows the distance in kilometers with SET 8 in kilometers', async () => {
        const {unit} = await unitWith([KANSAS_CITY()], {storage: {[KEY + 'distanceUnit']: 'km'}});
        await openSua(unit);
        expect(pageRows(unit)[3].substring(10)).toBe('17.2km');
    });
});

describe('SUA 2', () => {
    it('shows SUA 2 with rows 2 and 3 blank, for a Class B and for a MOA', async () => {
        for (const [area, rows] of [
            [KANSAS_CITY(), ['KANSAS CITY     ', 'CL B   1        ']],
            [around('TRUMAN A MOA', BoundaryType.MOA, {minFt: 8000, maxFt: 17999}), ['TRUMAN A        ', 'MOA    1        ']],
        ] as [BoundaryFacility, string[]][]) {
            const {unit} = await unitWith([area]);
            await openSua(unit);
            unit.panel.inner(1);
            await unit.ticks();
            expect(pageRows(unit)).toEqual([...rows, BLANK, BLANK]);
            expect(statusRow4(unit)).toBe('SUA 2 ');
            const looks = await flashLooks(unit);
            expect(looks.dark[1].charAt(7 + RANK)).toBe('B');
        }
    });

    it('CLR does nothing on SUA 2', async () => {
        const {unit} = await unitWith([KANSAS_CITY()]);
        await openSua(unit);
        unit.panel.inner(1);
        await unit.ticks();
        const shown = unit.screen.text();
        unit.panel.clr();
        await unit.ticks(2);
        expect(unit.screen.text()).toEqual(shown);
        expect(statusRow4(unit)).toBe('SUA 2 ');
    });
});

describe('the keys of SUA 1 and SUA 2', () => {
    it('toggles SUA 1 and SUA 2 with the inner knob, wrapping', async () => {
        const {unit} = await unitWith([KANSAS_CITY()]);
        await openSua(unit);
        for (const [turn, page] of [[1, 'SUA 2 '], [1, 'SUA 1 '], [-1, 'SUA 2 '], [-1, 'SUA 1 ']] as [number, string][]) {
            unit.panel.inner(turn);
            await unit.ticks();
            expect(statusRow4(unit)).toBe(page);
            expect(pageRows(unit)[0]).toBe('KANSAS CITY     ');
        }
    });

    it('scans ranks 2 to 5 with the pulled knob and stops at 5 and at 1', async () => {
        const {unit} = await unitWith(FIVE());
        await openSua(unit);
        expect(pageRows(unit).slice(0, 2)).toEqual(['R2              ', 'REST   1        ']);
        for (const rank of [2, 3, 4, 5, 5]) {
            await scan(unit, 1);
            expect(pageRows(unit).slice(0, 2), `rank ${rank}`).toEqual([`R${2 * rank}`.padEnd(16, ' '), `REST   ${rank}        `]);
            //The distance is the scanned area's, not the one shown before: R4 4.0 NM, R10 10.0 NM
            expect(pageRows(unit)[3].substring(10), `rank ${rank}`).toBe(`${(2 * rank).toFixed(1).padStart(4, ' ')}nm`);
        }
        for (const rank of [4, 3, 2, 1, 1]) {
            await scan(unit, -1);
            expect(pageRows(unit).slice(0, 2), `rank ${rank}`).toEqual([`R${2 * rank}`.padEnd(16, ' '), `REST   ${rank}        `]);
            expect(pageRows(unit)[3].substring(10), `rank ${rank}`).toBe(`${(2 * rank).toFixed(1).padStart(4, ' ')}nm`);
        }
        //On SUA 2 too, which it stays on
        unit.panel.inner(1);
        await unit.ticks();
        await scan(unit, 1);
        expect(pageRows(unit)).toEqual(['R4              ', 'REST   2        ', BLANK, BLANK]);
        expect(statusRow4(unit)).toBe('SUA 2 ');
        expect(unit.errors).toEqual([]);
    });

    /** At HOME: T 2, S4 4, S6 6, S8 8, S10 10, S12 out. 2.5 NM south: S4 1.5, S6 3.5, T 4.5. 8.3 NM south: S8 inside, S6 1.3, S10 1.7, S4 3.3, S12 3.7, T 10.3 out */
    const T_AND_SOUTH = () => [square('T', 2), ...[4, 6, 8, 10, 12].map(d => square(`S${d}`, -d))];

    // The KLN 89 trainer, 2026-12-31, #654: the area keeps its page with a new rank, and closes it when it is no longer one of the five
    it.each([0, 1])('keeps its area with the new rank, and closes to the page before NRST when the area leaves the five (page index %i)', async index => {
        const {unit, props} = await unitWith(T_AND_SOUTH());
        await showPage(unit, 'SET', 8);
        const set8 = unit.screen.text();
        await openSua(unit);
        unit.panel.inner(index);
        await unit.ticks();
        expect(pageRows(unit).slice(0, 2)).toEqual(['T               ', 'REST   1        ']);
        moveAircraft(HOME.lat - NM(2.5), HOME.lon);
        await unit.ticks(SEARCH_PERIOD + CALC_TICK + 2);
        expect(pageRows(unit).slice(0, 2)).toEqual(['T               ', 'REST   3        ']);

        moveAircraft(HOME.lat - NM(8.3), HOME.lon);
        await unit.ticks(CALC_TICK);
        expect(pageRows(unit).slice(0, 2)).toEqual(['T               ', 'REST   3        ']);
        if (index === 0) {
            //Before the next search the distance follows already
            expect(pageRows(unit)[3].substring(10)).toBe('10.3nm');
        }
        await unit.ticks(SEARCH_PERIOD + CALC_TICK + 2);
        expect(props.nearestSua.list()).toHaveLength(5);
        expect(unit.screen.text()).toEqual(set8);
        expect(unit.errors).toEqual([]);
    });

    it('closes when no area is left within 200 NM', async () => {
        const {unit, props} = await unitWith([KANSAS_CITY()]);
        await showPage(unit, 'SET', 8);
        const set8 = unit.screen.text();
        await openSua(unit);
        //About 300 NM away: the jump resets the radius, which grows to 200 NM, and the list is empty
        moveAircraft(HOME.lat + 5, HOME.lon);
        await unit.ticks(SEARCH_PERIOD + 5 * CALC_TICK);
        expect(props.nearestSua.list()).toEqual([]);
        expect(unit.screen.text()).toEqual(set8);
        expect(unit.errors).toEqual([]);
    });

    // The radius of the search grows in steps, and an area beyond the one searched is missing from the list until it has
    // grown: that is no reason to close, whatever the trainer's list does (#654)
    it('stays while its area is out of the list only because the search has not grown to it yet', async () => {
        const {unit, props} = await unitWith([square('T', 24), ...[2, 4, 6, 8].map(d => square(`S${d}`, -d))]);
        await openSua(unit);
        await scan(unit, 4);
        expect(pageRows(unit).slice(0, 2)).toEqual(['T               ', 'REST   5        ']);
        expect(props.nearestSua.radiusNm()).toBe(25);
        //T is 27 NM away then, beyond the 25 NM of the next search
        moveAircraft(HOME.lat - NM(3), HOME.lon);
        let missing = 0;
        for (let i = 0; i < SEARCH_PERIOD + 4 * CALC_TICK; i++) {
            await unit.ticks();
            missing += props.nearestSua.list().length === 4 ? 1 : 0;
            expect(pageRows(unit)[0], `tick ${i}`).toBe('T               ');
        }
        expect(missing).toBeGreaterThan(0);
        expect(pageRows(unit)[1]).toBe('REST   5        ');
        expect(unit.errors).toEqual([]);
    });

    it('goes to rank 1 on the pulled knob while its area is out of the list that way', async () => {
        for (const turn of [1, -1]) {
            const {unit, props} = await unitWith([square('T', 24), ...[2, 4, 6, 8].map(d => square(`S${d}`, -d))]);
            await openSua(unit);
            await scan(unit, 4);
            moveAircraft(HOME.lat - NM(3), HOME.lon);
            for (let i = 0; i < SEARCH_PERIOD + CALC_TICK && props.nearestSua.list().length === 5; i++) {
                await unit.ticks();
            }
            expect(props.nearestSua.list(), `turn ${turn}`).toHaveLength(4);
            await scan(unit, turn);
            expect(pageRows(unit)[1], `turn ${turn}`).toBe('REST   1        ');
        }
    });

    it('gives No Nrst on SUA? with no area within 200 NM, and the menu stays', async () => {
        const {unit} = await unitWith([square('FAR', 201)]);
        await unit.ticks(4 * CALC_TICK);
        await openSua(unit);
        expect(pageRows(unit)).toEqual(['   NEAREST      ', 'APT? VOR? NDB?  ', 'INT? USR? SUA?  ', 'FSS? CTR?       ']);
        expect(unit.screen.text().map(row => row.substring(0, 6)).slice(2)).toEqual(['  No  ', ' Nrst ']);
        expect(unit.errors).toEqual([]);
    });

    it('opens at rank 1 every time', async () => {
        const {unit} = await unitWith(FIVE());
        await openSua(unit);
        await scan(unit, 2);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe('REST   3        ');
        unit.panel.outer(1);
        await unit.ticks();
        await openSua(unit);
        expect(pageRows(unit).slice(0, 2)).toEqual(['R2              ', 'REST   1        ']);
        expect(statusRow4(unit)).toBe('SUA 1 ');
    });

    it('returns to the page before NRST on the outer knob either way, with its page number', async () => {
        for (const turn of [1, -1]) {
            const {unit} = await unitWith([KANSAS_CITY()]);
            await showPage(unit, 'SET', 8);
            const set8 = unit.screen.text();
            await openSua(unit);
            unit.panel.outer(turn);
            await unit.ticks();
            expect(unit.screen.text(), `turn ${turn}`).toEqual(set8);
            expect(unit.errors).toEqual([]);
        }
    });

    it('does nothing on CLR and ENT', async () => {
        const {unit} = await unitWith([KANSAS_CITY()]);
        await openSua(unit);
        const shown = unit.screen.text();
        unit.panel.clr();
        unit.panel.ent();
        await unit.ticks(2);
        expect(unit.screen.text()).toEqual(shown);
        expect(statusRow4(unit)).toBe('SUA 1 ');
        expect(unit.errors).toEqual([]);
    });

    it('CRSR puts the cursor on Leg, its one stop, with *CRSR*, as on FSS and CTR; CRSR again turns it off (design of session 13, section 8.3)', async () => {
        const {unit} = await unitWith([KANSAS_CITY()]);
        await openSua(unit);
        const rows = pageRows(unit);
        unit.panel.crsr();
        let looks = await flashLooks(unit);
        expect(looks.text[3].substring(0, 6)).toBe('*CRSR*');
        expect(looks.text[2].substring(3, 6)).toBe('Leg');
        expect(looks.lit[2].substring(3, 6)).toBe('UUU');
        for (const clicks of [1, -1]) {
            unit.panel.outer(clicks);
            looks = await flashLooks(unit);
            expect(looks.lit[2].substring(3, 6)).toBe('UUU');
            expect(looks.text[3].substring(0, 6)).toBe('*CRSR*');
            expect(pageRows(unit)).toEqual(rows);
        }
        unit.panel.crsr();
        looks = await flashLooks(unit);
        expect(looks.lit[2].substring(3, 6)).toBe('...');
        expect(statusRow4(unit)).toBe('SUA 1 ');
        expect(unit.errors).toEqual([]);
    });

    it('opens the menu in its place on NRST, and CLR there returns to the page before the first NRST', async () => {
        const {unit} = await unitWith([KANSAS_CITY()]);
        await showPage(unit, 'SET', 8);
        const set8 = unit.screen.text();
        await openSua(unit);
        unit.panel.nrst();
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe('   NEAREST      ');
        unit.panel.clr();
        await unit.ticks();
        expect(unit.screen.text()).toEqual(set8);
    });
});
