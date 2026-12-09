import {afterEach, describe, expect, it} from 'vitest';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {HeadlessUnit} from '../harness/boot';
import {enterDigits, mainPage, powerCycleToFrame, poweredUnit} from '../harness/pages';
import {PageProps} from '../../src/pages/Page';
import {testDatabase} from '../harness/navdata';
import {pageRows, showPage, testFacility} from '../harness/waypointPages';
import {icaoV2} from '../harness/GatedFacilityClient';
import {SET5_KEY, typeIdent} from '../harness/identEntry';
import {addUserWaypoint} from '../harness/userWaypoints';
import {destination, expectedRows, fromTo, Position, SIM_EARTH_NM} from '../harness/geo';
import {directTo, waypointAt} from '../harness/navigation';
import {blankEndRow, fplRow, setFlightplan} from '../harness/flightplan';
import {CALC_TICK} from '../harness/nearest';
import {WaypointConfirmPage} from '../../src/pages/WaypointConfirmPage';
import {Int2Page} from '../../src/pages/IntPage';

// The reach of a manual variation (KLN 89 4-47, ORS 02; the KLN 89 trainer, 2026-12-08, design of session 13, sections
// 3b and 10.2): every magnetic number moves by the difference to the variation it replaces, but what belongs to a VOR and
// the runway numbers. The model is 5 W everywhere; the manual value 20 E. Every expected number is computed here
// (harness/geo.ts), with the variation given, never by the unit's code.

const D = '\u00B0';
const LEG_FROM = '\u250C';
const LEG_TO = '\u2514';
const KEY = 'KLN89.TEST.profile_1.';
/** The model's variation, east positive */
const MODEL = -5;
/** The pilot's variation, east positive */
const MANUAL = 20;
const MINUTE = 60 * 1000;

/** KLO as navdata.ts gives it, with its published variation 3 E */
const KLO = {lat: 47 + 27.42 / 60, lon: 8 + 32.73 / 60, eastVariation: 3};
const BADAN = {lat: 47.50, lon: 8.45};
const ZZAA = {lat: 47.10, lon: 8.0};
/** The NDB BZ of the region LS */
const BZ = {lat: 46.9, lon: 7.6};

afterEach(() => {
    coreSimEnv().magvar = () => 0;
});

/** A unit on the test database with the model of 5 W everywhere and the storage given */
async function unitOf(storage: Record<string, string> = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    coreSimEnv().magvar = () => MODEL;
    return poweredUnit({facilities: testDatabase(), storage});
}

/** The pilot's 20 E, as SET 2's entry sets it, and a calculation tick */
async function toManual(unit: HeadlessUnit, props: PageProps): Promise<void> {
    props.magvar.setManualMagvar(MANUAL);
    await unit.ticks(CALC_TICK);
}

/** A bearing as the unit shows it, three cells blank padded; computed here, not by the unit */
function bearing3(trueDeg: number, eastVariation: number): string {
    return String(Math.round((((trueDeg - eastVariation) % 360) + 360) % 360) % 360).padStart(3, ' ');
}

function here(props: PageProps): Position {
    return {lat: props.gps.coords.lat, lon: props.gps.coords.lon};
}

/** The Ref field of INT 2 and USR 2: row 1, cells 16 to 20 of the screen */
const REF_ROW = 1;
const REF_COLUMN = 16;

/** Enters the ident into Ref, which has the cursor, and approves it */
async function enterRef(unit: HeadlessUnit, ident: string): Promise<void> {
    await typeIdent(unit, ident, REF_ROW, REF_COLUMN);
    unit.panel.ent();
    await unit.ticks();
    expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
    unit.panel.ent();
    await unit.ticks();
}

describe('INT 2 with a manual variation', () => {
    it('moves the radial from an airport by the difference to the variation at it, and keeps the one from a VOR', async () => {
        const {unit, props} = await unitOf({[KEY + 'lastInt']: icaoV2(testFacility('BADAN', 'W'))});
        await showPage(unit, 'INT', 2);
        await unit.ticks(2);
        const fromKlo = [' BADAN          ', ...expectedRows(KLO, 'KLO', BADAN)];
        expect(pageRows(unit)).toEqual(fromKlo);

        unit.panel.crsr();
        unit.panel.outer(5);
        await unit.ticks();
        await enterRef(unit, 'ZZAA');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Int2Page);
        const autoRows = [' BADAN          ', ...expectedRows({...ZZAA, eastVariation: MODEL}, 'ZZAA', BADAN, 'nm', SIM_EARTH_NM)];
        expect(pageRows(unit)).toEqual(autoRows);

        await toManual(unit, props);
        await enterRef(unit, 'ZZAA');
        const manualRows = [' BADAN          ', ...expectedRows({...ZZAA, eastVariation: MANUAL}, 'ZZAA', BADAN, 'nm', SIM_EARTH_NM)];
        expect(manualRows[2]).not.toBe(autoRows[2]);
        expect(pageRows(unit)).toEqual(manualRows);

        //INT 1 and back: the automatic reference KLO again, by its own variation
        unit.panel.crsr();
        unit.panel.inner(-1);
        await unit.ticks();
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual(fromKlo);
        expect(unit.errors).toEqual([]);
    });
});

describe('USR 2 with a manual variation', () => {
    /** The user waypoint ZQA at N 47 10.00 E 8 20.00 */
    const ZQA = {lat: 47 + 10 / 60, lon: 8 + 20 / 60};

    it('takes the radial from an airport by the manual value and places the waypoint by it', async () => {
        const {unit, props} = await unitOf({[SET5_KEY]: 'A'});
        const zqa = addUserWaypoint(props, 'ZQA', ZQA.lat, ZQA.lon);
        await toManual(unit, props);
        await showPage(unit, 'USR', 2);
        await unit.ticks(2);
        unit.panel.pullScan();
        for (let i = 0; i < 5 && pageRows(unit)[0].trim() !== 'ZQA'; i++) {
            unit.panel.inner(1);
            await unit.ticks(2);
        }
        unit.panel.pushScan();
        await unit.ticks(2);
        expect(pageRows(unit)[0].trim()).toBe('ZQA');

        //Ref ZZAA through its approval; the cursor goes to Rad
        unit.panel.crsr();
        unit.panel.outer(5);
        await unit.ticks();
        await enterRef(unit, 'ZZAA');
        expect(pageRows(unit).slice(1)).toEqual(expectedRows({...ZZAA, eastVariation: MANUAL}, 'ZZAA', ZQA, 'nm', SIM_EARTH_NM));

        //090.0 magnetic by 20 E is 110 true, at the distance ZZAA had from ZQA
        const distance = fromTo(ZZAA, ZQA, SIM_EARTH_NM).nm;
        await enterDigits(unit, '0900');
        unit.panel.ent();
        await unit.ticks();
        const expected = destination(ZZAA, 90 + MANUAL, distance);
        const moved = props.facilityRepository.get(zqa.icaoStruct)!;
        expect(moved.lat).toBeCloseTo(expected.lat, 7);
        expect(moved.lon).toBeCloseTo(expected.lon, 7);
        expect(unit.errors).toEqual([]);
    });
});

describe('the bearing lines with a manual variation', () => {
    it('NDB 2: To and Fr move', async () => {
        const {unit, props} = await unitOf({[KEY + 'lastNdb']: icaoV2(testFacility('BZ', 'N'))});
        await showPage(unit, 'NDB', 2);
        await unit.ticks();
        const to = fromTo(here(props), BZ).bearing;
        const fr = fromTo(BZ, here(props)).bearing;
        const line = () => pageRows(unit)[3].substring(0, 7);

        expect(line()).toBe(`>${bearing3(to, MODEL)}${D}To`);
        props.memory.bearingTo.ndb = false;
        await unit.ticks();
        expect(line()).toBe(`>${bearing3(fr, MODEL)}${D}Fr`);

        await toManual(unit, props);
        expect(line()).toBe(`>${bearing3(fr, MANUAL)}${D}Fr`);
        props.memory.bearingTo.ndb = true;
        await unit.ticks();
        expect(line()).toBe(`>${bearing3(to, MANUAL)}${D}To`);
    });

    it('VOR 2: To moves, Fr and the Mag Var line stay', async () => {
        const {unit, props} = await unitOf({[KEY + 'lastVor']: icaoV2(testFacility('KLO', 'V'))});
        await showPage(unit, 'VOR', 2);
        await unit.ticks();
        const to = fromTo(here(props), KLO).bearing;
        const fr = fromTo(KLO, here(props)).bearing;
        const line = () => pageRows(unit)[3].substring(0, 7);
        const magVarLine = `Mag Var  E  3${D}  `;

        expect(pageRows(unit)[1]).toBe(magVarLine);
        expect(line()).toBe(`>${bearing3(to, MODEL)}${D}To`);
        props.memory.bearingTo.vor = false;
        await unit.ticks();
        expect(line()).toBe(`>${bearing3(fr, KLO.eastVariation)}${D}Fr`);

        await toManual(unit, props);
        expect(line()).toBe(`>${bearing3(fr, KLO.eastVariation)}${D}Fr`);
        expect(pageRows(unit)[1]).toBe(magVarLine);
        props.memory.bearingTo.vor = true;
        await unit.ticks();
        expect(line()).toBe(`>${bearing3(to, MANUAL)}${D}To`);
    });
});

describe('NAV 1 with a manual variation', () => {
    /** A Direct To from the aircraft to a user waypoint 14.7 NM away at 352.3 true, and two calculation ticks */
    async function directToUser(unit: HeadlessUnit, props: PageProps): Promise<{ start: Position, wpt: Position }> {
        const start = here(props);
        const wpt = destination(start, 352.3, 14.7);
        directTo(props, start, waypointAt('KHXF', wpt));
        await unit.ticks(2 * CALC_TICK);
        return {start, wpt};
    }

    const dtkLine = (unit: HeadlessUnit) => pageRows(unit)[2].substring(0, 8);
    const line4 = (unit: HeadlessUnit) => pageRows(unit)[3].substring(0, 7);

    it('DTK, To and Fr of a user waypoint move', async () => {
        const {unit, props} = await unitOf();
        const {start, wpt} = await directToUser(unit, props);
        const dtk = fromTo(start, wpt).bearing;
        const fr = fromTo(wpt, start).bearing;

        expect(dtkLine(unit)).toBe(`DTK ${bearing3(dtk, MODEL)}${D}`);
        expect(line4(unit)).toBe(`>${bearing3(dtk, MODEL)}${D}To`);
        await toManual(unit, props);
        expect(dtkLine(unit)).toBe(`DTK ${bearing3(dtk, MANUAL)}${D}`);
        expect(line4(unit)).toBe(`>${bearing3(dtk, MANUAL)}${D}To`);

        //CLR on line 4: Fr
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.clr();
        await unit.ticks();
        expect(line4(unit)).toBe(`>${bearing3(fr, MANUAL)}${D}Fr`);
        props.magvar.setManual(false);
        await unit.ticks(CALC_TICK);
        expect(line4(unit)).toBe(`>${bearing3(fr, MODEL)}${D}Fr`);
    });

    it('keeps the manual variation over a power-off of 4 minutes and drops it after one of 6 (4-47)', async () => {
        const {unit, props} = await unitOf();
        const {start, wpt} = await directToUser(unit, props);
        const dtk = fromTo(start, wpt).bearing;
        await toManual(unit, props);
        expect(dtkLine(unit)).toBe(`DTK ${bearing3(dtk, MANUAL)}${D}`);

        await powerCycleToFrame(unit, 4 * MINUTE);
        await unit.ticks(2 * CALC_TICK);
        expect(dtkLine(unit)).toBe(`DTK ${bearing3(dtk, MANUAL)}${D}`);

        //The Direct To is dropped with the variation: a new one from the same place shows the model's number
        await powerCycleToFrame(unit, 6 * MINUTE);
        await unit.ticks(2 * CALC_TICK);
        directTo(props, start, waypointAt('KHXF', wpt));
        await unit.ticks(2 * CALC_TICK);
        expect(dtkLine(unit)).toBe(`DTK ${bearing3(dtk, MODEL)}${D}`);
    });
});

describe('FPL 0 with a manual variation', () => {
    it('the Dtk column moves on every row', async () => {
        const {unit, props} = await unitOf();
        const idents = ['ZCD12', 'ZNAMD', 'KLO'];
        setFlightplan(props, 0, idents.map(ident => testFacility(ident)));
        props.memory.fplColumn.fpl0 = 'dtk';
        await unit.ticks(CALC_TICK);
        await showPage(unit, 'FPL', 0);
        await unit.ticks(CALC_TICK);
        const position = (ident: string): Position => ({lat: testFacility(ident).lat, lon: testFacility(ident).lon});
        //ZCD12 to ZNAMD runs along the meridian, due north
        const leg2 = fromTo(position('ZCD12'), position('ZNAMD')).bearing;
        const leg3 = fromTo(position('ZNAMD'), position('KLO')).bearing;
        const rows = (variation: number) => [
            fplRow(LEG_FROM, 1, 'ZCD12', '').substring(0, 12) + '>Dtk',
            fplRow(LEG_TO, 2, 'ZNAMD', `${bearing3(leg2, variation)}${D}`),
            fplRow(' ', 3, 'KLO', `${bearing3(leg3, variation)}${D}`),
            blankEndRow(4),
        ];

        expect(pageRows(unit)).toEqual(rows(MODEL));
        await toManual(unit, props);
        expect(pageRows(unit)).toEqual(rows(MANUAL));
    });
});

describe('APT 4 with a manual variation', () => {
    it('keeps the runway numbers: the small t follows the model, never the manual value', async () => {
        //ZSSS 14-32 at 144 true: 149 magnetic with the model, which the number 140 fits; with 20 E it would be 124
        const {unit, props} = await unitOf({[KEY + 'lastApt']: icaoV2(testFacility('ZSSS', 'A'))});
        await showPage(unit, 'APT', 4);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' ZSSS    14 /32 ');

        await toManual(unit, props);
        await showPage(unit, 'APT', 3);
        await showPage(unit, 'APT', 4);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' ZSSS    14 /32 ');
    });
});
