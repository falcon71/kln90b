import {describe, expect, it} from 'vitest';
import {ICAO} from '@microsoft/msfs-sdk';
import {HOME, loseFix, mainPage, poweredUnit} from '../../harness/pages';
import {testDatabase} from '../../harness/navdata';
import {showPage, testFacility} from '../../harness/waypointPages';
import {CALC_TICK, moveAircraft} from '../../harness/nearest';
import {setFlightplan} from '../../harness/flightplan';
import {cursorCells, enterIdent, esa5, GRB_AT, KEY, OBK_AT, page, tripUnit, whole4} from '../../harness/trip';
import {simNm} from '../../harness/geo';
import {Cal1Page} from '../../../src/pages/CalTripPage';
import {moveUserWaypoint} from '../../../src/data/UserWaypointCreation';
import {UserFacility} from '@microsoft/msfs-sdk';
import {approachWorld, setApproach} from '../../harness/approaches';
import {setMsaSectors} from '@klncore/testing/nav/msaGrid';

/*
 * CAL 1, the trip (4-21 to 4-23; the KLN 89 trainer, 2026-12-09, report-session-15-cal.md, sections 1 and 10; design of
 * session 15, sections 3a, 8 and 13). Cells are the screen's, 0 to 22; the page area is 7 to 22.
 */

const DEG = '\u00B0';
const KPH = '\uE072\uE073';
const DOTS = '.'.repeat(16);
/** The dot column of the page bar over CAL */
const CAL_BAR = 121;

const EMPTY = [
    `>Wpt  Fr>_____  `,
    ` ---${DEG} To>_____  `,
    `----nm ESA-----'`,
    ` 000kt ETE -:-- `,
];

describe('CAL 1, the layout', () => {
    it('shows the empty trip, the page id CAL 1 and the page bar under CAL', async () => {
        const {unit} = await tripUnit(1);
        expect(page(unit)).toEqual(EMPTY);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('CAL 1 ');
        // The page area: no cursor, nothing inverted (the status column flashes the M of the manual variation)
        expect(unit.screen.mask().map(row => row.substring(7))).toEqual([DOTS, DOTS, DOTS, DOTS]);
        expect(unit.screen.pageBarColumn()).toBe(CAL_BAR);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Cal1Page);
        expect(unit.errors).toEqual([]);
    });

    it('shows a trip between two waypoints: the magnetic bearing, the whole NM, the ESA and the ETE at the GS', async () => {
        const {unit, props, obk, grb} = await tripUnit(1, {[KEY + 'calTripGs']: 21});
        props.trip.setWaypoint('from', obk);
        props.trip.setWaypoint('to', grb);
        await unit.ticks();
        const esa = props.msa.getMSAFromTo(OBK_AT, GRB_AT)!;
        // 355.7 true at 5 W: 0.7 magnetic
        expect(page(unit)).toEqual([
            `>Wpt  Fr>OBK    `,
            `   1${DEG} To>GRB    `,
            ` 140nm ESA${esa5(esa)}'`,
            ` 021kt ETE 6:41 `,
        ]);
        props.userSettings.getSetting('calTripGs').set(22);
        await unit.ticks();
        expect(page(unit)[3]).toBe(' 022kt ETE 6:23 ');
        props.userSettings.getSetting('calTripGs').set(1);
        await unit.ticks();
        expect(page(unit)[3]).toBe(' 001kt ETE -:-- ');
        props.userSettings.getSetting('calTripGs').set(0);
        await unit.ticks();
        expect(page(unit)[3]).toBe(' 000kt ETE -:-- ');
    });

    it('shows a plan other than FPL 0 in Fpl mode: its first and last waypoint, the sum of its legs and its ESA', async () => {
        const {unit, props, obk, grb} = await tripUnit(1, {[KEY + 'calTripGs']: 120});
        const bae = testFacility('BAE', 'V');
        setFlightplan(props, 3, [obk, bae, grb]);
        props.trip.toggleMode();
        props.userSettings.getSetting('calTripPlan').set(3);
        props.trip.compute();
        await unit.ticks();
        const nm = simNm(OBK_AT, bae) + simNm(bae, GRB_AT);
        const minutes = Math.round(nm / 120 * 60);
        const esa = props.msa.getMSAForRoute([OBK_AT, bae, GRB_AT])!;
        expect(page(unit)).toEqual([
            `>Fpl:  3 OBK    `,
            `      To GRB    `,
            `${whole4(nm)}nm ESA${esa5(esa)}'`,
            ` 120kt ETE ${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')} `,
        ]);
    });

    it('dashes an empty plan', async () => {
        const {unit, props} = await tripUnit(1, {[KEY + 'calTripFpl']: true, [KEY + 'calTripPlan']: 7});
        expect(props.memory.flightplans[7].getLegs()).toEqual([]);
        expect(page(unit)).toEqual([
            `>Fpl:  7 -----  `,
            `      To -----  `,
            `----nm ESA-----'`,
            ` 000kt ETE -:-- `,
        ]);
    });
});

describe('CAL 1, the cursor', () => {
    it('lands on Wpt and walks Leg, Wpt, Fr, To, GS, stopping at both ends', async () => {
        const {unit} = await tripUnit(1);
        unit.panel.crsr();
        const cells: string[][] = [await cursorCells(unit)];
        for (const direction of [-1, -1, 1, 1, 1, 1, 1]) {
            unit.panel.outer(direction);
            cells.push(await cursorCells(unit));
        }
        expect(cells).toEqual([
            ['r0 8-10'], ['r2 3-5'], ['r2 3-5'], ['r0 8-10'], ['r0 16-20'], ['r1 16-20'], ['r3 8-10'], ['r3 8-10'],
        ]);
    });

    it('walks Leg, Fpl, the plan number, GS in Fpl mode', async () => {
        const {unit} = await tripUnit(1, {[KEY + 'calTripFpl']: true, [KEY + 'calTripPlan']: 12});
        unit.panel.crsr();
        const cells: string[][] = [await cursorCells(unit)];
        for (const direction of [1, 1, 1, -1, -1, -1, -1]) {
            unit.panel.outer(direction);
            cells.push(await cursorCells(unit));
        }
        expect(cells).toEqual([
            ['r0 8-10'], ['r0 13-14'], ['r3 8-10'], ['r3 8-10'], ['r0 13-14'], ['r0 8-10'], ['r2 3-5'], ['r2 3-5'],
        ]);
    });

    it('toggles Wpt and Fpl by CLR at once; the inner knob and ENT do nothing there and the cursor stays', async () => {
        const {unit, props} = await tripUnit(1);
        unit.panel.crsr();
        // One click each way, each read on its own (the trainer, 2026-12-09, section 1.2)
        for (const direction of [1, -1]) {
            unit.panel.inner(direction);
            await unit.ticks();
            expect(page(unit)[0]).toBe('>Wpt  Fr>_____  ');
            expect(props.userSettings.getSetting('calTripFpl').get()).toBe(false);
        }
        unit.panel.ent();
        await unit.ticks();
        expect(page(unit)[0]).toBe('>Wpt  Fr>_____  ');
        expect(await cursorCells(unit)).toEqual(['r0 8-10']);
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[0]).toBe('>Fpl:  0 -----  ');
        expect(props.userSettings.getSetting('calTripFpl').get()).toBe(true);
        expect(await cursorCells(unit)).toEqual(['r0 8-10']);
        for (const direction of [1, -1]) {
            unit.panel.inner(direction);
            await unit.ticks();
            expect(page(unit)[0]).toBe('>Fpl:  0 -----  ');
            expect(props.userSettings.getSetting('calTripFpl').get()).toBe(true);
        }
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[0]).toBe('>Wpt  Fr>_____  ');
        expect(props.userSettings.getSetting('calTripFpl').get()).toBe(false);
    });

    it('wraps the plan number 25 to 0 and 0 to 25 at once, and ENT does nothing on it', async () => {
        const {unit, props} = await tripUnit(1, {[KEY + 'calTripFpl']: true, [KEY + 'calTripPlan']: 1});
        unit.panel.crsr();
        unit.panel.outer(1);
        const shown: string[] = [];
        for (const direction of [-1, -1, 1, 1]) {
            unit.panel.inner(direction);
            await unit.ticks();
            shown.push(page(unit)[0].substring(6, 8));
        }
        expect(shown).toEqual([' 0', '25', ' 0', ' 1']);
        unit.panel.ent();
        await unit.ticks();
        expect(await cursorCells(unit)).toEqual(['r0 13-14']);
        expect(props.userSettings.getSetting('calTripPlan').get()).toBe(1);
    });

    it('wraps the GS 999 to 000 and back at once, and ENT does nothing on it', async () => {
        const {unit, props} = await tripUnit(1, {[KEY + 'calTripGs']: 998});
        unit.panel.crsr();
        unit.panel.outer(3);
        const shown: string[] = [];
        for (const direction of [1, 1, -1, -1]) {
            unit.panel.inner(direction);
            await unit.ticks();
            shown.push(page(unit)[3].substring(1, 4));
        }
        expect(shown).toEqual(['999', '000', '999', '998']);
        unit.panel.ent();
        await unit.ticks();
        expect(await cursorCells(unit)).toEqual(['r3 8-10']);
        expect(props.userSettings.getSetting('calTripGs').get()).toBe(998);
    });
});

describe('CAL 1, Fr and To', () => {
    it('takes a typed ident with the approval and moves the cursor Fr to To and To to GS', async () => {
        const {unit, props} = await tripUnit(1);
        unit.panel.crsr();
        unit.panel.outer(1);
        await enterIdent(unit, 'OBK', 0);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Cal1Page);
        expect(page(unit)[0]).toBe('>Wpt  Fr>OBK    ');
        expect(await cursorCells(unit)).toEqual(['r1 16-20']);
        await enterIdent(unit, 'GRB', 1);
        expect(page(unit)[1]).toBe(`   1${DEG} To>GRB    `);
        expect(page(unit)[2].substring(0, 6)).toBe(' 140nm');
        expect(await cursorCells(unit)).toEqual(['r3 8-10']);
        expect(props.userSettings.getSetting('calTripFrom').get()).toBe(ICAO.valueToStringV2(props.trip.waypoint('from')!.icaoStruct));
        expect(unit.errors).toEqual([]);
    });

    it('puts P.Pos in at CLR on a closed Fr, and gives the ident back at a second CLR', async () => {
        const {unit, props, obk, grb} = await tripUnit(1);
        props.trip.setWaypoint('from', obk);
        props.trip.setWaypoint('to', grb);
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[0]).toBe('>Wpt  Fr>P.Pos  ');
        expect(await cursorCells(unit)).toEqual(['r0 16-20']);
        expect(props.userSettings.getSetting('calTripFromPPos').get()).toBe(true);
        // From HOME in Europe to GRB
        expect(page(unit)[2].substring(0, 6)).toBe(`${whole4(simNm(HOME, GRB_AT))}nm`);
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[0]).toBe('>Wpt  Fr>OBK    ');
        expect(page(unit)[2].substring(0, 6)).toBe(' 140nm');
        // To the same
        unit.panel.outer(1);
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[1].substring(5)).toBe(' To>P.Pos  ');
        expect(page(unit)[2].substring(0, 6)).toBe(`${whole4(simNm(OBK_AT, HOME))}nm`);
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[1].substring(5)).toBe(' To>GRB    ');
    });

    it('gives the empty field back at CLR on a P.Pos with nothing behind it', async () => {
        const {unit} = await tripUnit(1);
        unit.panel.crsr();
        unit.panel.outer(2);
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[1]).toBe(` ---${DEG} To>P.Pos  `);
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[1]).toBe(` ---${DEG} To>_____  `);
    });

    it('follows the aircraft with P.Pos at the next second', async () => {
        const {unit, props} = await tripUnit(1);
        const klo = testFacility('KLO', 'V');
        props.trip.togglePresentPosition('from');
        props.trip.setWaypoint('to', klo);
        await unit.ticks();
        expect(page(unit)[2].substring(0, 4)).toBe(whole4(simNm(HOME, klo)));
        const moved = {lat: 47.9, lon: 8.1};
        moveAircraft(moved.lat, moved.lon);
        await unit.ticks(CALC_TICK + 1);
        expect(page(unit)[2].substring(0, 4)).toBe(whole4(simNm(moved, klo)));
        expect(whole4(simNm(moved, klo))).not.toBe(whole4(simNm(HOME, klo)));
    });

    it('comes back after a power cycle with the waypoints saved and P.Pos over From; a saved waypoint that does not resolve leaves the field empty', async () => {
        const bae = testFacility('BAE', 'V');
        const klo = testFacility('KLO', 'V');
        const storage = {
            [KEY + 'calTripFrom']: ICAO.valueToStringV2(bae.icaoStruct),
            [KEY + 'calTripFromPPos']: true,
            [KEY + 'calTripTo']: ICAO.valueToStringV2(klo.icaoStruct),
        };
        const {unit, props} = await poweredUnit({facilities: testDatabase(), storage});
        await showPage(unit, 'CAL', 1);
        await unit.ticks();
        expect(page(unit).slice(0, 2).map(row => row.substring(6))).toEqual(['Fr>P.Pos  ', 'To>KLO    ']);
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[0]).toBe('>Wpt  Fr>BAE    ');
        expect(props.messageHandler.getMessages()).toEqual([]);

        const missing = {...storage, [KEY + 'calTripTo']: ICAO.valueToStringV2(ICAO.value('V', 'K', '', 'NONE'))};
        const second = await poweredUnit({facilities: testDatabase(), storage: missing});
        await showPage(second.unit, 'CAL', 1);
        await second.unit.ticks();
        expect(page(second.unit)[1].substring(6)).toBe('To>_____  ');
        expect(second.props.messageHandler.getMessages()).toEqual([]);
    });
});

describe('CAL 1, Review Focus 1: a waypoint that goes away or moves', () => {
    it('turns To empty when its user waypoint is deleted on OTH 4', async () => {
        const {unit, props, obk, grb} = await tripUnit(1);
        props.trip.setWaypoint('from', obk);
        props.trip.setWaypoint('to', grb);
        await showPage(unit, 'OTH', 4);
        unit.panel.crsr();
        await unit.ticks();
        // GRB is the top row of the list
        unit.panel.clr();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(props.facilityRepository.get(grb.icaoStruct)).toBeUndefined();
        unit.panel.crsr();
        await showPage(unit, 'CAL', 1);
        await unit.ticks();
        expect(page(unit)).toEqual([
            `>Wpt  Fr>OBK    `,
            ` ---${DEG} To>_____  `,
            `----nm ESA-----'`,
            ` 000kt ETE -:-- `,
        ]);
        expect(props.userSettings.getSetting('calTripTo').get()).toBe('');
        expect(unit.errors).toEqual([]);
    });

    it('turns the field empty at once when the waypoint goes while CAL 1 shows', async () => {
        const {unit, props, obk, grb} = await tripUnit(1);
        props.trip.setWaypoint('from', obk);
        props.trip.setWaypoint('to', grb);
        await unit.ticks();
        props.facilityRepository.remove(obk.icaoStruct);
        await unit.ticks();
        expect(page(unit)[0]).toBe('>Wpt  Fr>_____  ');
        expect(page(unit)[2]).toBe(`----nm ESA-----'`);
        expect(unit.errors).toEqual([]);
    });

    it('follows a user waypoint moved as USR 1 moves it', async () => {
        const {unit, props, obk, grb} = await tripUnit(1);
        props.trip.setWaypoint('from', obk);
        props.trip.setWaypoint('to', grb);
        await unit.ticks();
        expect(page(unit)[2].substring(0, 4)).toBe(' 140');
        const to = {lat: 43.5, lon: -88};
        moveUserWaypoint(props, grb as UserFacility, to.lat, to.lon);
        await unit.ticks(CALC_TICK + 1);
        expect(page(unit)[2].substring(0, 4)).toBe(whole4(simNm(OBK_AT, to)));
        expect(unit.errors).toEqual([]);
    });
});

describe('CAL 1, Review Focus 2: the fix lost and gained', () => {
    it('dashes only a trip with P.Pos, which comes back with the fix', async () => {
        const {unit, props, obk, grb} = await tripUnit(1, {[KEY + 'calTripGs']: 21});
        props.trip.setWaypoint('from', obk);
        props.trip.setWaypoint('to', grb);
        loseFix(props);
        await unit.ticks(CALC_TICK + 1);
        expect(page(unit)[2].substring(0, 6)).toBe(' 140nm');
        expect(page(unit)[3]).toBe(' 021kt ETE 6:41 ');
        props.trip.togglePresentPosition('from');
        await unit.ticks(CALC_TICK + 1);
        expect(page(unit)).toEqual([
            `>Wpt  Fr>P.Pos  `,
            ` ---${DEG} To>GRB    `,
            `----nm ESA-----'`,
            ` 021kt ETE -:-- `,
        ]);
        props.gps.gpsSatComputer.acquireAndUseSatellites();
        await unit.ticks(2 * CALC_TICK);
        expect(props.gps.isValid()).toBe(true);
        expect(page(unit)[2].substring(0, 6)).toBe(`${whole4(simNm(HOME, GRB_AT))}nm`);
        expect(unit.errors).toEqual([]);
    });
});

describe('CAL 1, Review Focus 3: SET 8 in km and kph', () => {
    const METRIC = {[KEY + 'distanceUnit']: 'km', [KEY + 'altitudeUnit']: 'm', [KEY + 'calTripGs']: 21};

    it('shows km, the ESA in meters by ALT 1\'s rule, the GS 21 kt as 039 kph and the ETE from 39 kph', async () => {
        const {unit, props, obk, grb} = await tripUnit(1, METRIC);
        props.trip.setWaypoint('from', obk);
        props.trip.setWaypoint('to', grb);
        await unit.ticks();
        const esa = props.msa.getMSAFromTo(OBK_AT, GRB_AT)!;
        expect(page(unit)).toEqual([
            `>Wpt  Fr>OBK    `,
            `   1${DEG} To>GRB    `,
            ` 260km ESA${esa5(esa, true)}m`,
            ` 039${KPH} ETE 6:40 `,
        ]);
    });

    it('shows the ESA of 2800 ft as 850 m, rounded to the nearest 10 m and not up (the KLN 89 trainer, 2026-12-29)', async () => {
        const {unit, props, obk, grb} = await tripUnit(1, METRIC);
        setMsaSectors(props.msa, {}, 2800);
        props.trip.setWaypoint('from', obk);
        props.trip.setWaypoint('to', grb);
        await unit.ticks();
        // 2800 ft are 853.4 m
        expect(page(unit)[2]).toBe(' 260km ESA  850m');
    });

    it('steps the shown kph: 039 to 040 and back to 039, storing knots', async () => {
        const {unit, props} = await tripUnit(1, METRIC);
        unit.panel.crsr();
        unit.panel.outer(3);
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)[3].substring(1, 4)).toBe('040');
        expect(props.userSettings.getSetting('calTripGs').get()).toBeCloseTo(40 / 1.852, 6);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(page(unit)[3].substring(1, 4)).toBe('039');
        expect(props.userSettings.getSetting('calTripGs').get()).toBeCloseTo(39 / 1.852, 6);
        // Back in knots the knots of 39 kph show as 021
        props.userSettings.getSetting('distanceUnit').set('nm');
        await unit.ticks();
        expect(page(unit)[3].substring(1, 6)).toBe('021kt');
    });
});

// The trip of CAL 1 in Fpl mode runs over the whole plan, an approach included with its missed approach (the trainer,
// 2026-12-10; design of session 18, sections 3 and 10): unlike ALT 1's ESA it does not stop at the MAP
describe('CAL 1 in Fpl mode on FPL 0 with an approach (design of session 18, section 10)', () => {
    it('sums every leg of FPL 0: the en route legs, the approach and its missed approach leg, and the legs after it', async () => {
        const world = approachWorld();
        const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities], storage: {[KEY + 'calTripGs']: 120}});
        setMsaSectors(props.msa, {'43/-89': 2300, '42/-88': 1800});
        setFlightplan(props, 0, [world.bae, world.kugn, world.ug]);
        await setApproach(props, world.kugn, 'NDB 23', 'UG', 1);
        expect(props.memory.flightplans[0].getLegs().map(leg => leg.wpt.icaoStruct.ident))
            .toEqual(['BAE', 'UG', 'UG', 'RW23', 'UG', 'KUGN', 'UG']);
        await showPage(unit, 'CAL', 1);
        props.trip.toggleMode();
        props.userSettings.getSetting('calTripPlan').set(0);
        props.trip.compute();
        await unit.ticks();
        // BAE to UG, UG to RW23 (the final), RW23 to UG (the missed approach), UG to KUGN and KUGN to UG
        const nm = simNm(world.bae, world.ug) + simNm(world.ug, world.rw23) + simNm(world.rw23, world.ug)
            + simNm(world.ug, world.kugn) + simNm(world.kugn, world.ug);
        // The route crosses from BAE's sector N 43 W 89 of the test grid (2300 ft) to the 1800 ft of N 42 W 88
        expect(page(unit).slice(0, 3)).toEqual([
            `>Fpl:  0 BAE    `,
            `      To UG     `,
            `${whole4(nm)}nm ESA 2300'`,
        ]);
        expect(unit.errors).toEqual([]);
    });
});
