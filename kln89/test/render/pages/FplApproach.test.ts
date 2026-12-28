import {afterEach, describe, expect, it} from 'vitest';
import {AirportFacility, Facility, FixTypeFlags, LegTurnDirection} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {pointBefore} from '@klncore/testing/navdata/geometry';
import {approach, Leg, withProcedures} from '@klncore/testing/navdata/procedures';
import {KLNFixType, KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {HeadlessUnit} from '../../harness/boot';
import {flashLooks, HOME, mainPage, poweredUnit} from '../../harness/pages';
import {testDatabase} from '../../harness/navdata';
import {pageMask, pageRows, showPage, testFacility} from '../../harness/waypointPages';
import {blankEndRow, fplRow, setFlightplan} from '../../harness/flightplan';
import {directTo, temporary} from '../../harness/navigation';
import {destination, fromTo, Position, SIM_EARTH_NM} from '../../harness/geo';
import {moveAircraft} from '../../harness/nearest';
import {approachLegs, approachWorld, setApproach} from '../../harness/approaches';
import {PageProps} from '../../../src/pages/Page';
import {FplPage} from '../../../src/pages/FplPage';
import {Apt8Page} from '../../../src/pages/Apt8Page';
import {WaypointConfirmPage} from '../../../src/pages/WaypointConfirmPage';
import {DirectToPage} from '../../../src/pages/DirectToPage';

afterEach(() => {
    coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 0);
});

// FPL 0's rows of an approach (design of session 18, section 8; the KLN 89 trainer, 2026-12-10, report sections 2 and 5;
// the views of q5-fpl0-or1 to or7 are the trainer's screenshots of that check, cursor stop by cursor stop)

const LEG_FROM = '\u250C';
const LEG_BAR = '\u2502';
const LEG_TO = '\u2514';
const ARROW = '\u25B6';
const BLANK = ' '.repeat(16);
/** One calculation tick of 1 s, in display ticks */
const CALCULATION = 4;

/** The header of KUGN NDB 23 with the cursor off: the type in cell 8, the runway in 14, the airport in 19 (report section 5) */
const NDB_23_HEADER = ' NDB   23   KUGN';
/** The header of KENW RNAV 25 */
const RNAV_25_HEADER = ' RNAV  25   KENW';
/** The fence from cell 7, nothing in the value's cells (report section 5) */
const FENCE = '*NO WPT SEQ     ';
/** The fence on the top row, beside the label (report section 5: `>Dis` in cell 19) */
const FENCE_LABEL = '*NO WPT SEQ >Dis';
/** The header under the cursor, the prompt from cell 8 (report section 5) */
const CHANGE = ' CHANGE APPR?   ';
const DELETE = ' DELETE APPR?   ';
/** The header's prompt under the cursor: underlined over cells 8 to 22, and dark as a whole on the dark tick */
const PROMPT_LIT = '.' + 'U'.repeat(15);
const PROMPT_DARK = '.' + 'B'.repeat(15);

/**
 * A row of an approach waypoint (cells 7 to 22): cell 7, the number right-aligned in 8 and 9, the blank separator in 10,
 * the ident with its suffix from cell 11, the value right-aligned in 18 to 22 (report section 2)
 */
function appRow(cell7: string, number: number, identAndSuffix: string, value: string): string {
    return `${cell7}${String(number).padStart(2)} ${identAndSuffix.padEnd(6)} ${value.padStart(5)}`;
}

/** An approach row with the column's label over its value */
function appLabelRow(cell7: string, number: number, identAndSuffix: string): string {
    return appRow(cell7, number, identAndSuffix, '').substring(0, 12) + '>Dis';
}

/** An en route row with the column's label over its value */
function labelRow(cell7: string, number: number, ident: string): string {
    return fplRow(cell7, number, ident, '').substring(0, 12) + '>Dis';
}

/** The great circle distance in NM on the sim's earth, independent of the unit's code */
function nm(from: Position, to: Position): number {
    return fromTo(from, to, SIM_EARTH_NM).nm;
}

const at = (facility: Facility): Position => ({lat: facility.lat, lon: facility.lon});
const whole = (value: number): string => String(Math.round(value));

/** The idents with the suffixes of the plan's waypoints, computed from the legs here, not by the unit */
function shapes(props: PageProps): string[] {
    const suffix: Record<number, string> = {[KLNFixType.IAF]: 'i', [KLNFixType.FAF]: 'f', [KLNFixType.MAP]: 'm', [KLNFixType.MAHP]: 'h'};
    return props.memory.flightplans[0].getLegs().map(leg =>
        leg.wpt.icaoStruct.ident + (leg.type === KLNLegType.APP && leg.fixType !== undefined ? suffix[leg.fixType] : ''));
}

/**
 * A unit at the position (HOME by default) on the test database and the approach world, whose FPL 0 holds the en route
 * waypoints and the approach in front of the last occurrence of its airport, else at the end, after a calculation tick,
 * so that the engine has activated the nearest leg (#551)
 */
async function approachUnit(enRoute: Facility[], airport: (w: ReturnType<typeof approachWorld>) => AirportFacility,
                            name: string, transition: string | null, position?: Position) {
    const world = approachWorld();
    const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities], ...(position ? {position} : {})});
    setFlightplan(props, 0, enRoute);
    const apt = airport(world);
    const index = enRoute.map(f => f.icaoStruct.ident).lastIndexOf(apt.icaoStruct.ident);
    await setApproach(props, apt, name, transition, index === -1 ? undefined : index);
    await unit.ticks(CALCULATION);
    return {unit, props, world};
}

/** A Direct To off the plan, so that no leg of FPL 0 is active and every value is dashed (4-8) */
async function directToOffPlan(unit: HeadlessUnit, props: PageProps): Promise<void> {
    directTo(props, HOME, testFacility('KLO', 'V'));
    await unit.ticks(CALCULATION);
}

async function showFpl0(unit: HeadlessUnit): Promise<void> {
    await showPage(unit, 'FPL', 0);
    await unit.ticks(CALCULATION);
}

/**
 * Where the cursor is: 'label', 'header', the number of a waypoint row or the blank end, 'mode' on the frame's mode
 * field, null with the cursor off
 */
function cursorAt(unit: HeadlessUnit): string | null {
    const rows = pageRows(unit);
    const mask = pageMask(unit);
    for (let r = 0; r < 4; r++) {
        if (mask[r] === '.............UUU') {
            return 'label';
        }
        if (mask[r] === '....UUUUU.......') {
            return rows[r].substring(1, 3).trim();
        }
        if (/^\.[UB]{15}$/.test(mask[r])) {
            return 'header';
        }
    }
    expect(mask.join('')).not.toMatch(/[UuB]/);
    return /^[UuB]{3}$/.test(unit.screen.mask()[2].substring(3, 6)) ? 'mode' : null;
}

/** Turns the outer knob, a click at a time, and reads where the cursor is after each click */
async function walk(unit: HeadlessUnit, clicks: number): Promise<(string | null)[]> {
    const where: (string | null)[] = [];
    for (let i = 0; i < Math.abs(clicks); i++) {
        unit.panel.outer(Math.sign(clicks));
        await unit.ticks();
        where.push(cursorAt(unit));
    }
    return where;
}

/** Turns the outer knob until the cursor is where wanted */
async function walkTo(unit: HeadlessUnit, wanted: string): Promise<void> {
    for (let i = 0; i < 40 && cursorAt(unit) !== wanted; i++) {
        unit.panel.outer(1);
        await unit.ticks();
    }
    expect(cursorAt(unit)).toBe(wanted);
}

async function press(unit: HeadlessUnit, key: 'clr' | 'ent' | 'crsr'): Promise<void> {
    unit.panel[key]();
    await unit.ticks();
}

/** Status rows 2 and 3, cells 0 to 5: the scratchpad */
function scratchpad(unit: HeadlessUnit): string[] {
    return unit.screen.text().slice(2).map(row => row.substring(0, 6));
}

describe('the approach world (test/harness/approaches.ts)', () => {
    it.each([
        ['kugn', 'NDB 23', 'UG', 'NDB   23   KUGN', ['UGi', 'UGf', 'RW23m', 'UGh']],
        ['kugn', 'RNAV 05', 'LEESR', 'RNAV  05   KUGN', ['LEESRi', 'FF05f', 'RW05m', 'WAUKEh']],
        ['kmke', 'NDB 01L', 'MK', 'NDB   01L  KMKE', ['MKi', 'MKf', 'RW01Lm', 'BAEh']],
        ['kmke', 'NDB 07R', 'GM', 'NDB   07R  KMKE', ['GMi', 'GMf', 'RW07Rm', 'BAEh']],
        ['kauw', 'VOR/D 12', 'HENNI', 'VOR/D 12   KAUW', ['HENNIi', 'CF12', 'HENNIf', 'MA12m', 'AUWh']],
        ['kauw', 'B CIRCLING', null, 'NDB-  B    KAUW', ['CF12i', 'HENNIf', 'MA12m', 'AUWh']],
        ['kauw', 'A CIRCLING', null, 'VOR-  A    KAUW', ['CF12i', 'HENNIf', 'MA12m', 'AUWh']],
        ['kenw', 'RNAV 25', 'ENWIA', 'RNAV  25   KENW', ['ENWIAi', 'ENWFFf', 'RW25m']],
    ] as const)('%s %s converts to the trainer\'s shape', async (key, name, transition, header, expected) => {
        const world = approachWorld();
        const {props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities]});
        await setApproach(props, world[key], name, transition);
        expect(shapes(props)).toEqual(expected);
        expect(props.memory.flightplans[0].getLegs()[0].procedure!.displayName).toBe(header);
    });

    it('the DME arc transitions of KAUW VOR/D 12 begin with an arc entry that carries the IAF', async () => {
        const world = approachWorld();
        const {props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities]});
        for (const transition of ['D104U', 'D271U']) {
            const legs = await approachLegs(props, world.kauw, 'VOR/D 12', transition);
            expect(legs[0].arcData).toBeDefined();
            expect(legs[0].fixType).toBe(KLNFixType.IAF);
            expect(legs.slice(1).map(leg => leg.wpt.icaoStruct.ident)).toEqual(['CF12', 'HENNI', 'MA12', 'AUW']);
        }
    });
});

describe('FPL 0 with KUGN NDB 23 on an empty plan (the trainer, 2026-12-10, report section 5)', () => {
    /** The trainer's state: NDB 23 alone in FPL 0, a Direct To to UGf, the aircraft far away */
    async function trainerUnit() {
        const u = await approachUnit([], w => w.kugn, 'NDB 23', 'UG');
        u.props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(HOME), 1);
        await u.unit.ticks(CALCULATION);
        await showFpl0(u.unit);
        const ug = nm(HOME, at(u.world.ug));
        const map = ug + nm(at(u.world.ug), at(u.world.rw23));
        const mahp = map + nm(at(u.world.rw23), at(u.world.ug));
        return {...u, values: {ug: whole(ug), map: whole(map), mahp: whole(mahp)}};
    }

    it('cursor off: the from waypoint UGi on top, the arrow on UGf, the suffixes, blank separators, UGh pinned (q1-ent-add)', async () => {
        const {unit, values} = await trainerUnit();
        expect(pageRows(unit)).toEqual([
            appLabelRow(' ', 1, 'UGi'),
            appRow(ARROW, 2, 'UGf', values.ug),
            appRow(' ', 3, 'RW23m', values.map),
            appRow(' ', 4, 'UGh', values.mahp),
        ]);
        expect(unit.errors).toEqual([]);
    });

    it('the stops: Leg, >Dis, the header, each approach row, the blank end; the views of q5-fpl0-or1 to or7', async () => {
        const {unit, values} = await trainerUnit();
        await press(unit, 'crsr');
        expect(cursorAt(unit)).toBe('label');
        //Counter-clockwise: the top row, the header above it, the label over the empty row, Leg
        expect(await walk(unit, -4)).toEqual(['1', 'header', 'label', 'mode']);

        expect(await walk(unit, 1)).toEqual(['label']);
        //or1: `>Dis` on the empty row above the header, UGh pinned
        expect(pageRows(unit)).toEqual(['            >Dis', NDB_23_HEADER, appRow(' ', 1, 'UGi', ''), appRow(' ', 4, 'UGh', values.mahp)]);
        expect(await walk(unit, 1)).toEqual(['header']);
        expect(pageRows(unit)[1]).toBe(CHANGE);
        expect(await walk(unit, 1)).toEqual(['1']);
        //or4: the header on the top row, which holds no label
        expect(await walk(unit, 1)).toEqual(['2']);
        expect(pageRows(unit)).toEqual([NDB_23_HEADER, appRow(' ', 1, 'UGi', ''), appRow(ARROW, 2, 'UGf', values.ug), appRow(' ', 4, 'UGh', values.mahp)]);
        expect(await walk(unit, 1)).toEqual(['3']);
        //or6: past the fence, which is no stop, onto UGh in the bottom row
        expect(await walk(unit, 1)).toEqual(['4']);
        expect(pageRows(unit)).toEqual([appLabelRow(ARROW, 2, 'UGf'), appRow(' ', 3, 'RW23m', values.map), FENCE, appRow(' ', 4, 'UGh', values.mahp)]);
        expect(pageMask(unit)[3]).toBe('....UUUUU.......');
        //or7: the blank end, and no wrap
        expect(await walk(unit, 2)).toEqual(['5', '5']);
        expect(pageRows(unit)).toEqual([appLabelRow(' ', 3, 'RW23m'), FENCE, appRow(' ', 4, 'UGh', values.mahp), blankEndRow(5)]);
        expect(unit.errors).toEqual([]);
    });

    it('CHANGE APPR? on the header, a prompt; CLR DELETE APPR? and back; ENT on DELETE APPR? removes the approach, the cursor on the blank row 1', async () => {
        const {unit, props} = await trainerUnit();
        await press(unit, 'crsr');
        expect(await walk(unit, -2)).toEqual(['1', 'header']);
        let looks = await flashLooks(unit);
        expect(looks.text[0].substring(7)).toBe(CHANGE);
        expect(looks.lit[0].substring(7)).toBe(PROMPT_LIT);
        expect(looks.dark[0].substring(7)).toBe(PROMPT_DARK);
        await press(unit, 'clr');
        looks = await flashLooks(unit);
        expect(looks.text[0].substring(7)).toBe(DELETE);
        expect(looks.lit[0].substring(7)).toBe(PROMPT_LIT);
        expect(looks.dark[0].substring(7)).toBe(PROMPT_DARK);
        await press(unit, 'clr');
        expect(pageRows(unit)[0]).toBe(CHANGE);
        //ENT on CHANGE APPR? leaves the approach and shows APT 8 (Apt8Page.test.ts); back on FPL 0 to delete it
        await press(unit, 'ent');
        expect(shapes(props)).toEqual(['UGi', 'UGf', 'RW23m', 'UGh']);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt8Page);
        await press(unit, 'crsr');
        await showFpl0(unit);
        await press(unit, 'crsr');
        expect(await walk(unit, -2)).toEqual(['1', 'header']);

        await press(unit, 'clr');
        await press(unit, 'ent');
        expect(shapes(props)).toEqual([]);
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect(pageRows(unit)).toEqual(['  1:_____   >Dis', BLANK, BLANK, BLANK]);
        expect(cursorAt(unit)).toBe('1');
        expect(unit.errors).toEqual([]);
    });

    it('the outer knob drops DELETE APPR?: back on the header it reads CHANGE APPR?', async () => {
        const {unit} = await trainerUnit();
        await press(unit, 'crsr');
        expect(await walk(unit, -2)).toEqual(['1', 'header']);
        await press(unit, 'clr');
        expect(pageRows(unit)[0]).toBe(DELETE);
        expect(await walk(unit, 1)).toEqual(['1']);
        expect(await walk(unit, -1)).toEqual(['header']);
        expect(pageRows(unit)[0]).toBe(CHANGE);
    });
});

describe('FPL 0 with en route waypoints around the approach (report sections 2 and 3)', () => {
    /** The trainer's `BAE C29 [NDB 23] KUGN`, a Direct To off the plan, so that every value is dashed */
    async function enRouteUnit() {
        const world = approachWorld();
        const u = await approachUnit([world.bae, world.c29, world.kugn], w => w.kugn, 'NDB 23', 'UG');
        await directToOffPlan(u.unit, u.props);
        await showFpl0(u.unit);
        return u;
    }

    it('the numbers run on across the approach, `:` beside the en route waypoints and a blank beside the approach\'s', async () => {
        const {unit, props} = await enRouteUnit();
        expect(shapes(props)).toEqual(['BAE', 'C29', 'UGi', 'UGf', 'RW23m', 'UGh', 'KUGN']);
        expect(pageRows(unit)).toEqual([labelRow(' ', 1, 'BAE'), fplRow(' ', 2, 'C29', '----'), NDB_23_HEADER, fplRow(' ', 7, 'KUGN', '----')]);
        await press(unit, 'crsr');
        expect(await walk(unit, -2)).toEqual(['1', 'mode']);
        expect(await walk(unit, 7)).toEqual(['1', 'label', '2', 'header', '3', '4', '5']);
        expect(pageRows(unit)).toEqual([
            appLabelRow(' ', 3, 'UGi'),
            appRow(' ', 4, 'UGf', '----'),
            appRow(' ', 5, 'RW23m', '----'),
            fplRow(' ', 7, 'KUGN', '----'),
        ]);
        //The fence between the MAP and the MAHP, no stop; the MAHP and the airport after it
        expect(await walk(unit, 1)).toEqual(['6']);
        expect(pageRows(unit)).toEqual([appLabelRow(' ', 5, 'RW23m'), FENCE, appRow(' ', 6, 'UGh', '----'), fplRow(' ', 7, 'KUGN', '----')]);
        expect(await walk(unit, 3)).toEqual(['7', '8', '8']);
        //The fence on the top row shares it with the label
        expect(pageRows(unit)).toEqual([FENCE_LABEL, appRow(' ', 6, 'UGh', '----'), fplRow(' ', 7, 'KUGN', '----'), blankEndRow(8)]);
        expect(unit.errors).toEqual([]);
    });

    it('the inner knob on the header opens an en route entry in front of it, and the waypoint goes in before the approach', async () => {
        const {unit, props} = await enRouteUnit();
        await press(unit, 'crsr');
        await walkTo(unit, 'header');
        unit.panel.inner(1);
        await unit.ticks();
        //SET 5 is A: ADAME, the first ident of the test database that starts with it, as an en route waypoint
        expect(pageRows(unit)).toEqual([labelRow(' ', 1, 'BAE'), fplRow(' ', 2, 'C29', '----'), fplRow(' ', 3, 'ADAME', '----'), fplRow(' ', 8, 'KUGN', '----')]);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        await press(unit, 'ent');
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect(shapes(props)).toEqual(['BAE', 'C29', 'ADAME', 'UGi', 'UGf', 'RW23m', 'UGh', 'KUGN']);
        expect(props.memory.flightplans[0].getLegs()[2].type).toBe(KLNLegType.USER);
        //The cursor on the row after the new waypoint: the header
        expect(cursorAt(unit)).toBe('header');
        expect(unit.errors).toEqual([]);
    });

    it('ENT on DELETE APPR? puts the cursor on the waypoint that followed the approach, renumbered', async () => {
        const {unit, props} = await enRouteUnit();
        await press(unit, 'crsr');
        await walkTo(unit, 'header');
        await press(unit, 'clr');
        await press(unit, 'ent');
        expect(shapes(props)).toEqual(['BAE', 'C29', 'KUGN']);
        expect(cursorAt(unit)).toBe('3');
        expect(pageRows(unit)).toContain(fplRow(' ', 3, 'KUGN', '----'));
        expect(unit.errors).toEqual([]);
    });

    it('deleting the en route waypoint in front of the header puts the cursor on the header (#242)', async () => {
        const {unit, props} = await enRouteUnit();
        await press(unit, 'crsr');
        await walkTo(unit, '2');
        await press(unit, 'clr');
        await press(unit, 'ent');
        expect(shapes(props)).toEqual(['BAE', 'UGi', 'UGf', 'RW23m', 'UGh', 'KUGN']);
        expect(cursorAt(unit)).toBe('header');
        expect(unit.errors).toEqual([]);
    });

    it('on an approach row the inner knob refuses with Invald / Add and CLR with Invald / Del, and nothing changes', async () => {
        const {unit, props} = await enRouteUnit();
        await press(unit, 'crsr');
        await walkTo(unit, '3');
        const rows = pageRows(unit);
        unit.panel.inner(1);
        await unit.ticks();
        expect(scratchpad(unit)).toEqual(['Invald', ' Add  ']);
        expect(pageRows(unit)).toEqual(rows);
        expect(cursorAt(unit)).toBe('3');
        await press(unit, 'clr');
        expect(scratchpad(unit)).toEqual(['Invald', ' Del  ']);
        expect(pageRows(unit)).toEqual(rows);
        //No question stands: ENT deletes nothing
        await press(unit, 'ent');
        expect(shapes(props)).toEqual(['BAE', 'C29', 'UGi', 'UGf', 'RW23m', 'UGh', 'KUGN']);
        expect(unit.errors).toEqual([]);
    });

    it('a key of the PC keyboard on an approach row refuses as the inner knob does', async () => {
        const {unit, props} = await enRouteUnit();
        unit.panel.keyboard();
        await unit.ticks();
        await walkTo(unit, '4');
        const rows = pageRows(unit);
        unit.panel.type('T');
        await unit.ticks();
        expect(scratchpad(unit)).toEqual(['Invald', ' Add  ']);
        expect(pageRows(unit)).toEqual(rows);
        expect(shapes(props)).toEqual(['BAE', 'C29', 'UGi', 'UGf', 'RW23m', 'UGh', 'KUGN']);
        expect(unit.errors).toEqual([]);
    });

    it('D-> from the FAF row flies that copy of UG, not the IAF\'s (spec 8.2; #493)', async () => {
        const {unit, props} = await enRouteUnit();
        await press(unit, 'crsr');
        await walkTo(unit, '4');
        expect(pageRows(unit).some(row => row.startsWith('  4 UGf'))).toBe(true);
        unit.panel.directTo();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        //The default names the FAF's copy, with its suffix (the KLN 89 trainer, 2026-12-10, report-session-19a-approaches.md,
        //section 1: `UGf` prefilled from FPL 0's row; ruling R6 of session 19a)
        expect(pageRows(unit)[2]).toBe('    UGf         ');
        await press(unit, 'ent');
        const active = props.memory.nav.activeWaypoint;
        //BAE C29 UGi UGf RW23m UGh KUGN: the FAF is index 3, the IAF of the same fix index 2
        expect(active.getActiveFplIdx()).toBe(3);
        expect(active.isDctNavigation()).toBe(true);
        expect(unit.errors).toEqual([]);
    });

    it('an en route row after the approach takes an entry and a deletion as any en route row', async () => {
        const {unit, props} = await enRouteUnit();
        await press(unit, 'crsr');
        await walkTo(unit, '7');
        expect(pageRows(unit).slice(2)).toEqual([appRow(' ', 6, 'UGh', '----'), fplRow(' ', 7, 'KUGN', '----')]);
        unit.panel.inner(1);
        await unit.ticks();
        //KUGN in the bottom row goes out of view (the trainer, 2026-12-28, report-fpl-window.md, C.3; #646)
        expect(pageRows(unit).slice(2)).toEqual([appRow(' ', 6, 'UGh', '----'), fplRow(' ', 7, 'ADAME', '----')]);
        //CLR drops the entry, the cursor back on KUGN
        await press(unit, 'clr');
        expect(cursorAt(unit)).toBe('7');
        await press(unit, 'clr');
        expect(pageRows(unit)).toContain(`Del KUGN  ? ----`);
        await press(unit, 'ent');
        expect(shapes(props)).toEqual(['BAE', 'C29', 'UGi', 'UGf', 'RW23m', 'UGh']);
        expect(cursorAt(unit)).toBe('7');
        //The top row stays (the trainer, 2026-12-28, report-fpl-window.md, A.3; #647)
        expect(pageRows(unit).slice(2)).toEqual([appRow(' ', 6, 'UGh', '----'), blankEndRow(7)]);
        expect(unit.errors).toEqual([]);
    });
});

describe('the arc entry of KAUW VOR/D 12', () => {
    it('CLR on the arc\'s entry without a track answers No / Intcpt at once (MOVE? needs a track; its tests are below)', async () => {
        const {unit, props} = await approachUnit([], w => w.kauw, 'VOR/D 12', 'D104U');
        await directToOffPlan(unit, props);
        await showFpl0(unit);
        const before = shapes(props);
        expect(props.memory.flightplans[0].getLegs()[0].arcData).toBeDefined();
        await press(unit, 'crsr');
        await walkTo(unit, '1');
        await press(unit, 'clr');
        expect(scratchpad(unit)).toEqual(['  No  ', 'Intcpt']);
        await press(unit, 'ent');
        expect(shapes(props)).toEqual(before);
    });
});

/** The Ent prompt in cells 0 and 1 of status row 2 */
const ENT_PROMPT = '\uE010\uE011';

describe('MOVE? on the arc entry of KAUW VOR/D 12 (KLN 89 5-24, 5-25; the trainer, 2026-11-26 and the follow-up of 2026-12-11)', () => {
    /**
     * The place of the aircraft: 30 NM out on the 20 radial of AUW, north-northeast of it. The arc of D104U turns left
     * from the 104 radial through 000 to the 300 radial, so the 20 radial is on it
     */
    const radial20 = () => destination(at(approachWorld().auw), 20, 45);
    /** Where it moves from after the load: 30 NM out on the 340 radial, which is on the arc too */
    const radial340 = () => destination(at(approachWorld().auw), 340, 45);
    /** The entry the load makes: the track of the aircraft at the load, 20 radial inbound, meets the arc on the 20 radial */
    const LOADED = 'D020Ui';

    /**
     * FPL 0 with the arc D104U, the aircraft 30 NM out on the 340 radial of AUW and then 0.5 NM on at 120 knots toward
     * the VOR (or away from it), so that the receiver's track is the bearing of that move. FPL 0 shown, no cursor
     */
    async function movingUnit(toward: boolean = true, speed = 120) {
        const start = radial340();
        const u = await approachUnit([], w => w.kauw, 'VOR/D 12', 'D104U', radial20());
        expect(shapes(u.props)[0]).toBe(LOADED);
        await directToOffPlan(u.unit, u.props);
        moveAircraft(start.lat, start.lon);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', speed);
        await u.unit.ticks(CALCULATION);
        const bearing = fromTo(start, at(u.world.auw), SIM_EARTH_NM).bearing;
        const next = destination(start, toward ? bearing : bearing + 180, 0.5);
        moveAircraft(next.lat, next.lon);
        await u.unit.ticks(CALCULATION);
        await showFpl0(u.unit);
        //The course message of the teleport would take the message prompt of status row 2 from the Ent prompt (StatusColumn)
        u.props.messageHandler.clear();
        await u.unit.ticks();
        return u;
    }

    /** The row of the waypoint of the number, cells 7 to 22 */
    function rowOf(unit: HeadlessUnit, number: number): string {
        const row = pageRows(unit).find(r => r.substring(1, 3).trim() === String(number));
        expect(row, `row ${number} in ${JSON.stringify(pageRows(unit))}`).toBeDefined();
        return row!;
    }

    async function cursorOnRow(unit: HeadlessUnit, number: number): Promise<void> {
        await press(unit, 'crsr');
        await walkTo(unit, String(number));
    }

    /** What the flashing question looks like in cells 7 to 22: `MOVE? ` in 11 to 16, all of it underlined and dark as a whole */
    const MOVE_LIT = '....UUUUUU.' + '.....';
    const MOVE_DARK = '....BBBBBB.' + '.....';

    it('asks MOVE? on CLR on the arc entry while the aircraft moves: cells 11 to 16, the Ent prompt, the whole field flashing', async () => {
        const {unit, props} = await movingUnit();
        await cursorOnRow(unit, 1);
        expect(rowOf(unit, 1).substring(0, 10)).toBe(`  1 ${LOADED}`);
        const before = shapes(props);
        const quiet = scratchpad(unit);
        await press(unit, 'clr');
        const looks = await flashLooks(unit);
        const r = looks.text.findIndex(row => row.substring(8, 10) === ' 1');
        expect(looks.text[r].substring(7, 18)).toBe('  1 MOVE?  ');
        expect(looks.lit[r].substring(7)).toBe(MOVE_LIT);
        expect(looks.dark[r].substring(7)).toBe(MOVE_DARK);
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        //The Ent prompt takes the first cells of status row 2; no message was posted below it
        expect(scratchpad(unit)[1]).toBe(quiet[1]);
        expect(shapes(props)).toEqual(before);
        expect(unit.errors).toEqual([]);
    });

    it('moves the entry on ENT and shows its new ident; the cursor stays on it', async () => {
        const {unit, props, world} = await movingUnit();
        await cursorOnRow(unit, 1);
        const quiet = scratchpad(unit);
        await press(unit, 'clr');
        await press(unit, 'ent');
        // Flying toward the VOR along the 340 radial, the track meets the 21 NM arc on that radial (magnetic = true: the VOR's variation is 0)
        const radial = fromTo(at(world.auw), radial340(), SIM_EARTH_NM).bearing;
        const expected = `D${String(Math.round(radial)).padStart(3, '0')}Ui`;
        expect(expected).toBe('D340Ui');
        expect(shapes(props)[0]).toBe(expected);
        expect(rowOf(unit, 1).substring(0, 10)).toBe(`  1 ${expected}`);
        const entry = props.memory.flightplans[0].getLegs()[0];
        expect(nm(at(world.auw), at(entry.wpt))).toBeCloseTo(21, 1);
        expect(fromTo(at(world.auw), at(entry.wpt), SIM_EARTH_NM).bearing).toBeCloseTo(radial, 0);
        expect(cursorAt(unit)).toBe('1');
        expect(unit.screen.text()[2].substring(0, 2)).not.toBe(ENT_PROMPT);
        expect(scratchpad(unit)).toEqual(quiet);
        expect(unit.errors).toEqual([]);
    });

    it('answers No / Intcpt on ENT for a track that misses the arc; the entry is kept and the question ends', async () => {
        const {unit, props} = await movingUnit(false);
        await cursorOnRow(unit, 1);
        const before = shapes(props);
        const entry = props.memory.flightplans[0].getLegs()[0];
        await press(unit, 'clr');
        expect(rowOf(unit, 1).substring(4, 10)).toBe('MOVE? ');
        await press(unit, 'ent');
        expect(scratchpad(unit)).toEqual(['  No  ', 'Intcpt']);
        expect(shapes(props)).toEqual(before);
        expect(props.memory.flightplans[0].getLegs()[0]).toBe(entry);
        expect(rowOf(unit, 1).substring(0, 10)).toBe(`  1 ${LOADED}`);
        expect(cursorAt(unit)).toBe('1');
        expect(unit.screen.text()[2].substring(0, 2)).not.toBe(ENT_PROMPT);
    });

    it('answers No / Intcpt at once on CLR without a track, and asks nothing', async () => {
        const {unit, props} = await movingUnit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 0);
        await unit.ticks(CALCULATION);
        await cursorOnRow(unit, 1);
        await press(unit, 'clr');
        expect(scratchpad(unit)).toEqual(['  No  ', 'Intcpt']);
        expect(rowOf(unit, 1).substring(0, 10)).toBe(`  1 ${LOADED}`);
        expect(unit.screen.text()[2].substring(0, 2)).not.toBe(ENT_PROMPT);
        await press(unit, 'ent');
        expect(shapes(props)[0]).toBe(LOADED);
    });

    it.each([[31, 'MOVE? '], [30, LOADED]])('at %i kt CLR shows `%s` in the row (the trainer, 2026-12-15, #603: in motion above 30 kt)', async (speed, cells) => {
        const {unit, props} = await movingUnit(true, speed);
        await cursorOnRow(unit, 1);
        await press(unit, 'clr');
        expect(rowOf(unit, 1).substring(4, 10)).toBe(cells);
        expect(scratchpad(unit)[1] === 'Intcpt').toBe(speed === 30);
        expect(shapes(props)[0]).toBe(LOADED);
        expect(unit.errors).toEqual([]);
    });

    it('refuses CLR with Invald / Del on the start of an arc that does not begin the approach (the trainer, 2026-12-15, #603)', async () => {
        // HENNI in front of D104U: loaded inside the arc's radials the published start stays, and it cannot be moved
        const withLead = (w: ReturnType<typeof approachWorld>) => withProcedures(w.kauw, {approaches: [approach({
            type: ApproachType.APPROACH_TYPE_VORDME, runway: '12', name: 'VOR/D 12',
            transitions: [{
                name: 'HENNI', legs: [
                    Leg.IF(w.henni, FixTypeFlags.IAF), Leg.TF(w.d104u),
                    Leg.AF(w.cf12, w.auw, {radiusNm: 21, fromRadial: 104, toRadial: 300, turn: LegTurnDirection.Left}),
                ],
            }],
            final: [Leg.IF(w.cf12), Leg.TF(w.henni, FixTypeFlags.FAF), Leg.TF(w.ma12, FixTypeFlags.MAP)],
        })]});
        const {unit, props} = await approachUnit([], withLead, 'VOR/D 12', 'HENNI', radial20());
        await directToOffPlan(unit, props);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
        await unit.ticks(CALCULATION);
        const next = destination(radial20(), 200, 0.5);
        moveAircraft(next.lat, next.lon);
        await unit.ticks(CALCULATION);
        await showFpl0(unit);
        props.messageHandler.clear();
        expect(shapes(props)).toEqual(['HENNIi', 'D104U', 'CF12', 'HENNIf', 'MA12m']);
        await cursorOnRow(unit, 2);
        expect(rowOf(unit, 2).substring(0, 10)).toBe('  2 D104U ');
        await press(unit, 'clr');
        expect(scratchpad(unit)).toEqual(['Invald', ' Del  ']);
        expect(unit.screen.text().some(row => row.includes('MOVE?'))).toBe(false);
        await press(unit, 'ent');
        expect(shapes(props)).toEqual(['HENNIi', 'D104U', 'CF12', 'HENNIf', 'MA12m']);
        expect(unit.errors).toEqual([]);
    });

    it('withdraws MOVE? on a second CLR (the cursor kept) and on the inner knob (silently, no entry opens)', async () => {
        const {unit, props} = await movingUnit();
        await cursorOnRow(unit, 1);
        const rows = pageRows(unit);
        const quiet = scratchpad(unit);
        await press(unit, 'clr');
        await press(unit, 'clr');
        expect(pageRows(unit)).toEqual(rows);
        expect(cursorAt(unit)).toBe('1');
        expect(scratchpad(unit)).toEqual(quiet);

        await press(unit, 'clr');
        expect(rowOf(unit, 1).substring(4, 10)).toBe('MOVE? ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(rows);
        expect(cursorAt(unit)).toBe('1');
        expect(scratchpad(unit)).toEqual(quiet);
        expect(unit.screen.text()[2].substring(0, 2)).not.toBe(ENT_PROMPT);
        await press(unit, 'ent');
        expect(shapes(props)[0]).toBe(LOADED);
    });

    it('withdraws MOVE? on the outer knob and moves the cursor on', async () => {
        const {unit, props} = await movingUnit();
        await cursorOnRow(unit, 1);
        await press(unit, 'clr');
        unit.panel.outer(1);
        await unit.ticks();
        expect(rowOf(unit, 1).substring(0, 10)).toBe(`  1 ${LOADED}`);
        expect(cursorAt(unit)).toBe('2');
        await press(unit, 'ent');
        expect(shapes(props)[0]).toBe(LOADED);
    });

    it('ends MOVE? when the approach is deleted while it is open: ENT afterwards moves nothing', async () => {
        const {unit, props, world} = await movingUnit();
        await cursorOnRow(unit, 1);
        await press(unit, 'clr');
        props.memory.flightplans[0].removeProcedure(KLNLegType.APP);
        await unit.ticks(CALCULATION);
        expect(shapes(props)).toEqual([]);
        // The question is gone with the leg: its Ent prompt too
        expect(unit.screen.text()[2].substring(0, 2)).not.toBe(ENT_PROMPT);
        // A new load of the same approach puts an arc entry at index 0 again
        await setApproach(props, world.kauw, 'VOR/D 12', 'D104U');
        await unit.ticks(CALCULATION);
        const loaded = props.memory.flightplans[0].getLegs()[0];
        const loadedIdent = shapes(props)[0];
        expect(loaded.arcData).toBeDefined();
        expect(unit.screen.text().some(row => row.includes('MOVE?'))).toBe(false);
        expect(unit.screen.text()[2].substring(0, 2)).not.toBe(ENT_PROMPT);
        await press(unit, 'ent');
        expect(props.memory.flightplans[0].getLegs()[0]).toBe(loaded);
        expect(shapes(props)[0]).toBe(loadedIdent);
        expect(unit.errors).toEqual([]);
    });

    it('ends MOVE? when the cursor goes off (CRSR): the row shows the ident again and nothing asks', async () => {
        const {unit, props} = await movingUnit();
        await cursorOnRow(unit, 1);
        await press(unit, 'clr');
        expect(rowOf(unit, 1).substring(4, 10)).toBe('MOVE? ');
        await press(unit, 'crsr');
        expect(rowOf(unit, 1).substring(0, 10)).toBe(`  1 ${LOADED}`);
        expect(unit.screen.text().some(row => row.includes('MOVE?'))).toBe(false);
        expect(unit.screen.text()[2].substring(0, 2)).not.toBe(ENT_PROMPT);
        expect(shapes(props)[0]).toBe(LOADED);
        expect(unit.errors).toEqual([]);
    });

    it('keeps Invald / Del on the other approach rows, also while the aircraft moves', async () => {
        const {unit, props} = await movingUnit();
        await cursorOnRow(unit, 2);
        const before = shapes(props);
        await press(unit, 'clr');
        expect(scratchpad(unit)).toEqual(['Invald', ' Del  ']);
        expect(unit.screen.text().some(row => row.includes('MOVE?'))).toBe(false);
        await press(unit, 'ent');
        expect(shapes(props)).toEqual(before);
    });
});

describe('an approach whose last waypoint is its MAP (Review Focus 1 of the plan of session 18)', () => {
    it('the fence is the last row, the MAP pinned and never twice, and the outer knob goes from the MAP to the blank end', async () => {
        const world = approachWorld();
        const {unit, props} = await approachUnit([world.bae, world.c29, world.knoa], w => w.kenw, 'RNAV 25', 'ENWIA');
        await directToOffPlan(unit, props);
        await showFpl0(unit);
        expect(shapes(props)).toEqual(['BAE', 'C29', 'KNOA', 'ENWIAi', 'ENWFFf', 'RW25m']);
        await press(unit, 'crsr');
        expect(await walk(unit, 5)).toEqual(['2', '3', 'header', '4', '5']);
        expect(pageRows(unit)).toEqual([RNAV_25_HEADER, appRow(' ', 4, 'ENWIAi', '----'), appRow(' ', 5, 'ENWFFf', '----'), appRow(' ', 6, 'RW25m', '----')]);
        expect(await walk(unit, 1)).toEqual(['6']);
        //The MAP is the last waypoint: it takes the bottom row without a scroll (the trainer, 2026-12-28, the report's C.1 and
        //rule 3, read on plans without an approach; #645)
        expect(pageRows(unit)).toEqual([RNAV_25_HEADER, appRow(' ', 4, 'ENWIAi', '----'), appRow(' ', 5, 'ENWFFf', '----'), appRow(' ', 6, 'RW25m', '----')]);
        expect(await walk(unit, 2)).toEqual(['7', '7']);
        expect(pageRows(unit)).toEqual([appLabelRow(' ', 5, 'ENWFFf'), appRow(' ', 6, 'RW25m', '----'), FENCE, blankEndRow(7)]);
        expect(unit.errors).toEqual([]);
    });
});

//The trainer, 2026-12-28, E.5
describe('CRSR with the fence on the top row (#644)', () => {
    it('lands on the label beside the fence and scrolls nothing; clockwise the MAHP, counter-clockwise the MAP on the top row', async () => {
        const world = approachWorld();
        const {unit, props} = await approachUnit([world.bae, world.c29, world.kugn], w => w.kugn, 'NDB 23', 'UG');
        await directToOffPlan(unit, props);
        await showFpl0(unit);
        await press(unit, 'crsr');
        await walkTo(unit, '8');
        const rows = [FENCE_LABEL, appRow(' ', 6, 'UGh', '----'), fplRow(' ', 7, 'KUGN', '----'), blankEndRow(8)];
        expect(pageRows(unit)).toEqual(rows);
        await press(unit, 'crsr');
        await press(unit, 'crsr');
        expect(cursorAt(unit)).toBe('label');
        expect(pageRows(unit)).toEqual(rows);
        expect(await walk(unit, 1)).toEqual(['6']);
        expect(pageRows(unit)).toEqual(rows);
        expect(await walk(unit, -2)).toEqual(['label', '5']);
        expect(pageRows(unit)).toEqual([appLabelRow(' ', 5, 'RW23m'), FENCE, appRow(' ', 6, 'UGh', '----'), fplRow(' ', 7, 'KUGN', '----')]);
        expect(unit.errors).toEqual([]);
    });
});

//The report of 2026-12-28 (docs/kln89-trainer-data/2026-12-28/report-fpl-window.md), "Cell 7 of a header", point 6
describe('the waypoint behind the fence active with the cursor off (#656)', () => {
    it('a Direct To to the MAHP puts the fence with the label on the top row, also where the page could scroll further', async () => {
        const world = approachWorld();
        const {unit, props} = await approachUnit([world.bae, world.c29, world.kugn, testFacility('KLO', 'V'), testFacility('TRA', 'V')],
            w => w.kugn, 'NDB 23', 'UG');
        expect(shapes(props)).toEqual(['BAE', 'C29', 'UGi', 'UGf', 'RW23m', 'UGh', 'KUGN', 'KLO', 'TRA']);
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(HOME), 5);
        await unit.ticks(CALCULATION);
        await showFpl0(unit);
        const mahp = nm(HOME, at(world.ug));
        const kugn = mahp + nm(at(world.ug), at(world.kugn));
        const rows = pageRows(unit);
        expect(rows.slice(0, 3)).toEqual([FENCE_LABEL, appRow(ARROW, 6, 'UGh', whole(mahp)), fplRow(' ', 7, 'KUGN', whole(kugn))]);
        expect(rows[3].substring(0, 9)).toBe('  9:TRA  ');
        expect(unit.errors).toEqual([]);
    });
});

describe('the approach\'s first waypoint active with the cursor off (the trainer, 2026-10-15, #239)', () => {
    //The rows after CRSR: the trainer, 2026-12-28 (docs/kln89-trainer-data/2026-12-28/report-fpl-window.md, E.2; the
    //header's cell 7: "Cell 7 of a header", point 5; #655)
    it('the header takes the top row with the middle piece of the leg symbol, the from waypoint scrolled away; CRSR puts the cursor on it and scrolls nothing, and counter-clockwise C29 scrolls in (#644)', async () => {
        const world = approachWorld();
        //10 NM before UG on the leg from C29: the engine activates the leg to the approach's first waypoint (#551)
        const position = pointBefore(at(world.c29), at(world.ug), 10);
        const {unit, props} = await approachUnit([world.bae, world.c29, world.kugn], w => w.kugn, 'NDB 23', 'UG', position);
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(2);
        expect(props.memory.nav.activeWaypoint.isDctNavigation()).toBe(false);
        await showFpl0(unit);
        const ug = nm(position, at(world.ug));
        const kugn = ug + nm(at(world.ug), at(world.rw23)) + nm(at(world.rw23), at(world.ug)) + nm(at(world.ug), at(world.kugn));
        expect(pageRows(unit)).toEqual([
            LEG_BAR + NDB_23_HEADER.substring(1),
            appRow(LEG_TO, 3, 'UGi', whole(ug)),
            appRow(' ', 4, 'UGf', whole(ug)),
            fplRow(' ', 7, 'KUGN', whole(kugn)),
        ]);

        const rows = pageRows(unit);
        await press(unit, 'crsr');
        expect(cursorAt(unit)).toBe('header');
        expect(pageRows(unit)).toEqual([LEG_BAR + CHANGE.substring(1), ...rows.slice(1)]);
        expect(await walk(unit, 1)).toEqual(['3']);
        expect(pageRows(unit)).toEqual(rows);
        expect(await walk(unit, -2)).toEqual(['header', '2']);
        //The from waypoint with its mark on the top row beside the label, the header with the middle piece
        expect(pageRows(unit)).toEqual([
            labelRow(LEG_FROM, 2, 'C29'),
            LEG_BAR + NDB_23_HEADER.substring(1),
            appRow(LEG_TO, 3, 'UGi', whole(ug)),
            fplRow(' ', 7, 'KUGN', whole(kugn)),
        ]);
        expect(unit.errors).toEqual([]);
    });
});
