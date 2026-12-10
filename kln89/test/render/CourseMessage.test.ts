import {afterEach, describe, expect, it, vi} from 'vitest';
import {flashLooks, loseFix, poweredUnit, poweredUnitWithoutFix, powerCycleToFrame, START_UP_MS, startedUnit} from '../harness/pages';
import {BootOptions, HeadlessUnit} from '../harness/boot';
import {testDatabase} from '../harness/navdata';
import {SET5_KEY, typeIdent} from '../harness/identEntry';
import {clearMessages, directTo, waypointAt} from '../harness/navigation';
import {setFlightplan} from '../harness/flightplan';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {destination, fromTo, Position} from '../harness/geo';
import {showPage} from '../harness/waypointPages';
import {CALC_TICK, moveAircraft} from '../harness/nearest';
import {PageProps} from '../../src/pages/Page';

/*
 * The course message after a Direct To at the unit (KLN 89 B-3; design of session 8b, section 7.5). The trainer of
 * 2026-12-06 (the design's section 3): after a Direct To the prompt flashes and MSG shows the course in row 0; a
 * recentering raised nothing at 0 and 4 degrees of change and the message at 10; two Direct Tos before MSG gave one
 * entry with the newer course.
 */

const MESSAGE_PROMPT = '\uE014\uE015';
const BLANK_ROW = ' '.repeat(23);
/** The Direct To page's field: row 2 of the screen, from cell 11 */
const FIELD_ROW = 2;
const FIELD = 11;

afterEach(() => {
    vi.restoreAllMocks();
});

async function dtoUnit(options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    return poweredUnit({facilities: testDatabase(), storage: {[SET5_KEY]: 'A'}, ...options});
}

/** D->, the ident typed, ENT and the ENT of the approval: the Direct To flown, NAV 1 shown */
async function typedDirectTo(unit: HeadlessUnit, ident: string): Promise<void> {
    unit.panel.directTo();
    await unit.ticks();
    await typeIdent(unit, ident, FIELD_ROW, FIELD);
    unit.panel.ent();
    await unit.ticks();
    unit.panel.ent();
    await unit.ticks();
}

/** D-> and ENT on the default, the active waypoint: the recentering (3-34) */
async function recenter(unit: HeadlessUnit): Promise<void> {
    unit.panel.directTo();
    await unit.ticks();
    unit.panel.ent();
    await unit.ticks();
}

/** The DTK NAV 1 shows in its line 3, without the blanks that pad it to three cells there */
function nav1Dtk(unit: HeadlessUnit): string {
    const line3 = unit.screen.text()[2].substring(7);
    expect(line3).toMatch(/^DTK [ 0-9-]{3}\u00B0 TK /);
    return line3.substring(4, 7).trimStart();
}

function texts(props: PageProps): string[] {
    return props.messageHandler.getMessages().map(m => m.message.join('/'));
}

function activeIdent(props: PageProps): string | null {
    return props.memory.nav.activeWaypoint.getActiveWpt()?.icaoStruct.ident ?? null;
}

/** MSG twice: the message page, then back; the messages shown are read */
async function readMessages(unit: HeadlessUnit): Promise<void> {
    unit.panel.msg();
    await unit.ticks();
    unit.panel.msg();
    await unit.ticks(CALC_TICK);
}

function here(props: PageProps): Position {
    return {lat: props.gps.coords.lat, lon: props.gps.coords.lon};
}

describe('the course message after a Direct To (B-3; the trainer, 2026-12-06)', () => {
    it('a typed Direct To with nothing active posts the DTK NAV 1 shows within one calculation tick, and the prompt flashes', async () => {
        const {unit, props} = await dtoUnit();
        await typedDirectTo(unit, 'ADAME');
        expect(activeIdent(props)).toBe('ADAME');
        await unit.ticks(CALC_TICK);
        const dtk = nav1Dtk(unit);
        expect(dtk).toMatch(/[0-9]/);
        expect(texts(props)).toEqual([`GPS Course is ${dtk}\u00B0`]);
        const looks = await flashLooks(unit);
        expect(looks.text[2].substring(0, 6)).toBe(`${MESSAGE_PROMPT} Leg`);
        expect([looks.lit[2].substring(0, 2), looks.dark[2].substring(0, 2)]).toEqual(['II', 'BB']);
        unit.panel.msg();
        await unit.ticks();
        expect(unit.screen.text()).toEqual([`*GPS Course is ${dtk}\u00B0`.padEnd(23, ' '), BLANK_ROW, BLANK_ROW, BLANK_ROW]);
        expect(unit.errors).toEqual([]);
    });

    it('a recentering at once posts nothing (0 degrees of change)', async () => {
        const {unit, props} = await dtoUnit();
        await typedDirectTo(unit, 'ADAME');
        await unit.ticks(CALC_TICK);
        await readMessages(unit);
        expect(texts(props)).toEqual([]);
        await recenter(unit);
        await unit.ticks(2 * CALC_TICK);
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('a recentering 4 degrees off posts nothing, one 10 degrees off posts the new DTK', async () => {
        const {unit, props} = await dtoUnit();
        //A Direct To due north 30 NM, then the aircraft moved sideways east so that the recentered course turns left
        const start = here(props);
        const target = waypointAt('NTH', destination(start, 0, 30));
        directTo(props, start, target);
        await unit.ticks(2 * CALC_TICK);
        expect(texts(props)).toHaveLength(1);
        await readMessages(unit);
        const before = Number(nav1Dtk(unit));

        //30 NM north with about 2.1 NM east: the course turns by about 4 degrees
        const four = destination(start, 90, 30 * Math.tan(4 * Math.PI / 180));
        moveAircraft(four.lat, four.lon);
        await unit.ticks(2 * CALC_TICK);
        await recenter(unit);
        await unit.ticks(2 * CALC_TICK);
        const afterFour = Number(nav1Dtk(unit));
        expect((before - afterFour + 360) % 360).toBe(4);
        expect(texts(props)).toEqual([]);

        //From there 10 degrees more
        const ten = destination(start, 90, 30 * Math.tan(14 * Math.PI / 180));
        moveAircraft(ten.lat, ten.lon);
        await unit.ticks(2 * CALC_TICK);
        await recenter(unit);
        await unit.ticks(2 * CALC_TICK);
        const afterTen = nav1Dtk(unit);
        expect((afterFour - Number(afterTen) + 360) % 360).toBe(10);
        expect(texts(props)).toEqual([`GPS Course is ${afterTen}\u00B0`]);
        expect(unit.errors).toEqual([]);
    });

    it('two Direct Tos before MSG list one message, with the newer course', async () => {
        const {unit, props} = await dtoUnit();
        await typedDirectTo(unit, 'ADAME');
        await unit.ticks(CALC_TICK);
        const first = nav1Dtk(unit);
        await typedDirectTo(unit, 'BADAN');
        await unit.ticks(CALC_TICK);
        const second = nav1Dtk(unit);
        expect(second).not.toBe(first);
        expect(texts(props)).toEqual([`GPS Course is ${second}\u00B0`]);
        unit.panel.msg();
        await unit.ticks();
        expect(unit.screen.text()).toEqual([`*GPS Course is ${second}\u00B0`.padEnd(23, ' '), BLANK_ROW, BLANK_ROW, BLANK_ROW]);
        expect(unit.errors).toEqual([]);
    });
});

describe('the course message, the rules of the design (design of session 8b, section 7.5)', () => {
    it('a cancel posts nothing', async () => {
        const {unit, props} = await dtoUnit();
        await typedDirectTo(unit, 'ADAME');
        await unit.ticks(CALC_TICK);
        await readMessages(unit);
        unit.panel.directTo();
        await unit.ticks();
        unit.panel.clr();
        unit.panel.ent();
        await unit.ticks(2 * CALC_TICK);
        expect(activeIdent(props)).toBeNull();
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('a Direct To without a fix posts nothing until the fix returns, then the message', async () => {
        const {unit, props} = await poweredUnitWithoutFix({facilities: testDatabase(), storage: {[SET5_KEY]: 'A'}});
        await typedDirectTo(unit, 'ADAME');
        expect(activeIdent(props)).toBe('ADAME');
        await unit.ticks(3 * CALC_TICK);
        expect(props.gps.isValid()).toBe(false);
        expect(texts(props)).toEqual([]);
        props.gps.gpsSatComputer.acquireAndUseSatellites();
        await unit.ticks(2 * CALC_TICK);
        expect(props.gps.isValid()).toBe(true);
        const dtk = nav1Dtk(unit);
        expect(dtk).toMatch(/[0-9]/);
        expect(texts(props)).toEqual([`GPS Course is ${dtk}\u00B0`]);
        expect(unit.errors).toEqual([]);
    });
});

describe('the course message over a power cycle (a call of the design, section 7.5; the trainer models no time off)', () => {
    it('a Direct To kept over a short power-off posts no second message', async () => {
        const {unit, props} = await dtoUnit();
        await typedDirectTo(unit, 'ADAME');
        await unit.ticks(CALC_TICK);
        await readMessages(unit);
        await powerCycleToFrame(unit, 60_000);
        props.gps.gpsSatComputer.acquireAndUseSatellites();
        await unit.ticks(3 * CALC_TICK);
        expect(activeIdent(props)).toBe('ADAME');
        expect(props.gps.isValid()).toBe(true);
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('a Direct To waiting for its fix at a short power-off posts nothing after it (a call of the design: the power-on disarms)', async () => {
        const {unit, props} = await poweredUnitWithoutFix({facilities: testDatabase(), storage: {[SET5_KEY]: 'A'}});
        await typedDirectTo(unit, 'ADAME');
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([]);
        await powerCycleToFrame(unit, 60_000);
        props.gps.gpsSatComputer.acquireAndUseSatellites();
        await unit.ticks(3 * CALC_TICK);
        expect(activeIdent(props)).toBe('ADAME');
        expect(props.gps.isValid()).toBe(true);
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('a recentering right after a short power-off posts nothing, before any tick with a track has followed it', async () => {
        const {unit, props} = await dtoUnit();
        await typedDirectTo(unit, 'ADAME');
        await unit.ticks(CALC_TICK);
        await readMessages(unit);
        //powerCycleToFrame with 60 s off, but the receiver loses its memory at the power-on, before any calculation tick,
        //so that no tick after the power-on has a track
        unit.panel.power();
        await unit.advance(60_000);
        unit.panel.power();
        loseFix(props);
        await unit.advance(START_UP_MS);
        for (let page = 0; page < 3; page++) {
            unit.panel.ent();
            await unit.ticks();
        }
        expect(props.gps.isValid()).toBe(false);
        expect(nav1Dtk(unit)).toBe('---');
        expect(activeIdent(props)).toBe('ADAME');
        await recenter(unit);
        props.gps.gpsSatComputer.acquireAndUseSatellites();
        await unit.ticks(3 * CALC_TICK);
        expect(props.gps.isValid()).toBe(true);
        expect(nav1Dtk(unit)).toMatch(/[0-9]/);
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('a Direct To dropped by a long power-off leaves no track: a Direct To to the same waypoint posts', async () => {
        const {unit, props} = await dtoUnit();
        await typedDirectTo(unit, 'ADAME');
        await unit.ticks(CALC_TICK);
        await readMessages(unit);
        await powerCycleToFrame(unit, 6 * 60_000);
        expect(activeIdent(props)).toBeNull();
        props.gps.gpsSatComputer.acquireAndUseSatellites();
        await unit.ticks(CALC_TICK);
        await typedDirectTo(unit, 'ADAME');
        await unit.ticks(CALC_TICK);
        const dtk = nav1Dtk(unit);
        expect(dtk).toMatch(/[0-9]/);
        expect(texts(props)).toEqual([`GPS Course is ${dtk}\u00B0`]);
        expect(unit.errors).toEqual([]);
    });

    it('the self test leaves no track behind: the first Direct To after it compares against no track', async () => {
        //The engine's desired track is a fixed 315 degrees during the self test (3-3). A Direct To along it, set right at
        //the approval of Ok? before any calculation tick has navigated again, posts the message as the first Direct To
        //after a power-on does: there is nothing to compare against. A later Direct To would not show it, because the
        //first tick that navigates with nothing active raises the flag's event, which forgets the track
        const {unit, props} = await startedUnit({facilities: testDatabase(), storage: {[SET5_KEY]: 'A'}});
        //The receiver of a start by the knob is still searching: the fix at once, so that the self test's track is
        //magnetic and could be kept
        props.gps.gpsSatComputer.acquireAndUseSatellites();
        await unit.ticks(2 * CALC_TICK);
        expect(props.memory.nav.isSelfTestActive).toBe(true);
        expect(props.modeController.getDtkOrObsMagnetic()).toBeCloseTo(315, 6);
        unit.panel.ent();
        expect(props.memory.nav.isSelfTestActive).toBe(false);
        const start = here(props);
        directTo(props, start, waypointAt('NW', destination(start, 315, 30)));
        for (let page = 0; page < 2; page++) {
            await unit.ticks();
            unit.panel.ent();
        }
        await unit.ticks(2 * CALC_TICK);
        expect(nav1Dtk(unit)).toBe('315');
        expect(texts(props)).toEqual(['GPS Course is 315\u00B0']);
        expect(unit.errors).toEqual([]);
    });
});

/**
 * FPL 0 along a line due north of the aircraft, KBGR 10 NM south of it and KAUG 3 NM north, then a waypoint 30 NM from
 * each one before at each of the true courses, KBGR - KAUG active by the activation of FPL 0 at 120 kt, and two
 * calculation ticks. The variation of the tests is 0, so the magnetic DTK is the true one
 */
async function planNorth(unit: HeadlessUnit, props: PageProps, ...courses: number[]): Promise<void> {
    coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
    const start = here(props);
    const legs = [waypointAt('KBGR', destination(start, 180, 10))];
    let last = destination(start, 0, 3);
    legs.push(waypointAt('KAUG', last));
    courses.forEach((course, i) => {
        last = destination(last, course, 30);
        legs.push(waypointAt(`WPT${i + 1}`, last));
    });
    setFlightplan(props, 0, legs);
    props.memory.nav.activeWaypoint.activateFpl0();
    await unit.ticks(2 * CALC_TICK);
    expect(activeIdent(props)).toBe('KAUG');
}

/**
 * Moves the aircraft 0.1 NM a calculation tick along the true course until the waypoint is active, at most `maxNm`,
 * and one calculation tick more
 */
async function flyUntilActive(unit: HeadlessUnit, props: PageProps, course: number, ident: string, maxNm = 10): Promise<void> {
    for (let nm = 0; nm < maxNm && activeIdent(props) !== ident; nm += 0.1) {
        const next = destination(here(props), course, 0.1);
        moveAircraft(next.lat, next.lon);
        await unit.ticks(CALC_TICK);
    }
    expect(activeIdent(props)).toBe(ident);
    await unit.ticks(CALC_TICK);
}

describe('the course message at a turn of the flight plan (B-3; the trainer, 2026-10-26: `GPS Course is 242\u00B0` at the DTK switch)', () => {
    it('posts GPS Course is at a sequencing that turns the DTK by more than 5 degrees', async () => {
        const {unit, props} = await dtoUnit();
        await planNorth(unit, props, 90);
        expect(texts(props)).toEqual([]);
        await flyUntilActive(unit, props, 0, 'WPT1');
        expect(nav1Dtk(unit)).toBe('90');
        expect(texts(props)).toEqual([`GPS Course is 90\u00B0`]);
        unit.panel.msg();
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe(`*GPS Course is 90\u00B0`.padEnd(23, ' '));
        expect(unit.errors).toEqual([]);
    });

    it('posts it at a turn of 10 degrees, also with turn anticipation disabled', async () => {
        const {unit, props} = await dtoUnit();
        props.userSettings.getSetting('turnAnticipation').set(false);
        await planNorth(unit, props, 10);
        await flyUntilActive(unit, props, 0, 'WPT1');
        expect(nav1Dtk(unit)).toBe('10');
        expect(texts(props)).toEqual([`GPS Course is 10\u00B0`]);
        expect(unit.errors).toEqual([]);
    });

    it('posts nothing for a turn of 4 degrees', async () => {
        const {unit, props} = await dtoUnit();
        await planNorth(unit, props, 4);
        await flyUntilActive(unit, props, 0, 'WPT1');
        expect(nav1Dtk(unit)).toBe('4');
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('posts nothing in OBS mode', async () => {
        const {unit, props} = await dtoUnit();
        await planNorth(unit, props, 90);
        props.modeController.switchToEnrObsMode();
        await unit.ticks(CALC_TICK);
        expect(props.modeController.isObsModeActive()).toBe(true);
        //OBS mode does not sequence: the aircraft flies past KAUG and KAUG stays active
        for (let nm = 0; nm < 6; nm += 0.1) {
            const next = destination(here(props), 0, 0.1);
            moveAircraft(next.lat, next.lon);
            await unit.ticks(CALC_TICK);
        }
        expect(activeIdent(props)).toBe('KAUG');
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('a second turn before the first message is read replaces it', async () => {
        const {unit, props} = await dtoUnit();
        await planNorth(unit, props, 90, 180);
        await flyUntilActive(unit, props, 0, 'WPT1');
        expect(texts(props)).toEqual([`GPS Course is 90\u00B0`]);
        await flyUntilActive(unit, props, 90, 'WPT2', 40);
        expect(nav1Dtk(unit)).toBe('180');
        expect(texts(props)).toEqual([`GPS Course is 180\u00B0`]);
        expect(unit.errors).toEqual([]);
    });
});

/*
 * `GPS Course is` in the modes (B-3; design of session 13, sections 11, 10.1 and 3b; the KLN 89 trainer, 2026-12-08,
 * report-session-13-obs.md, section Follow-up): only while the course is not read from the indicator, and in Leg mode
 * only. An unread one keeps the true track and shows it by the variation of the moment.
 */
describe('GPS Course is in the modes (B-3; section 3b)', () => {
    afterEach(() => {
        coreSimEnv().magvar = () => 0;
        coreSimEnv().sim.set('GPS DRIVES NAV1', 'bool', false);
    });

    /** OBS pressed, a display tick, the messages cleared, the mode checked */
    async function obs(unit: HeadlessUnit, props: PageProps, obsMode: boolean): Promise<void> {
        unit.panel.obs();
        await unit.ticks();
        clearMessages(props);
        expect(props.modeController.isObsModeActive()).toBe(obsMode);
    }

    /** The messages but `OBS Waypoint > 200nm` */
    function courseTexts(props: PageProps): string[] {
        return texts(props).filter(t => !t.startsWith('OBS Waypoint'));
    }

    it('not after a Direct To while the course is read from the indicator', async () => {
        const {unit, props} = await dtoUnit();
        coreSimEnv().sim.set('GPS DRIVES NAV1', 'bool', true);
        coreSimEnv().sim.set('Nav OBS:1', 'degrees', 100);
        await unit.ticks(CALC_TICK);
        expect(props.modeController.isObsReadFromIndicator()).toBe(true);
        await typedDirectTo(unit, 'ADAME');
        await unit.ticks(2 * CALC_TICK);
        expect(activeIdent(props)).toBe('ADAME');
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('none after a Direct To in OBS mode, nor at OBS back to Leg on the TO side; a Direct To in Leg mode right after posts', async () => {
        const {unit, props} = await dtoUnit();
        await typedDirectTo(unit, 'ADAME');
        await unit.ticks(CALC_TICK);
        await readMessages(unit);
        await obs(unit, props, true);
        await typedDirectTo(unit, 'BADAN');
        await unit.ticks(2 * CALC_TICK);
        expect(activeIdent(props)).toBe('BADAN');
        expect(texts(props)).toEqual([]);
        await obs(unit, props, false);
        await unit.ticks(2 * CALC_TICK);
        expect(texts(props)).toEqual([]);
        await typedDirectTo(unit, 'ADAME');
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([`GPS Course is ${nav1Dtk(unit)}\u00B0`]);
        expect(unit.errors).toEqual([]);
    });

    it('none at OBS back to Leg on the TO side where the Leg DTK differs from the OBS course by more than 5 degrees', async () => {
        const {unit, props} = await dtoUnit();
        //400 NM east: the great circle's course at the waypoint is about 7 degrees right of the one at the aircraft
        const start = here(props);
        const target = destination(start, 90, 400);
        const atAircraft = fromTo(start, target).bearing;
        const atTarget = (fromTo(target, start).bearing + 180) % 360;
        expect(atTarget - atAircraft).toBeGreaterThan(6);
        directTo(props, start, waypointAt('EAST', target));
        await unit.ticks(2 * CALC_TICK);
        clearMessages(props);
        await obs(unit, props, true);
        await unit.ticks(2 * CALC_TICK);
        expect(Math.abs(props.modeController.getObsTrue() - atTarget)).toBeLessThan(0.5);
        expect(courseTexts(props)).toEqual([]);
        await obs(unit, props, false);
        await unit.ticks(2 * CALC_TICK);
        expect(activeIdent(props)).toBe('EAST');
        expect(Math.abs(props.memory.nav.desiredTrack! - atAircraft)).toBeLessThan(1);
        expect(courseTexts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('none when OBS is pressed after a Direct To in Leg mode, before the next calculation', async () => {
        const {unit, props} = await dtoUnit();
        const start = here(props);
        directTo(props, start, waypointAt('NTH', destination(start, 0, 30)));
        await unit.ticks(2 * CALC_TICK);
        await readMessages(unit);
        expect(texts(props)).toEqual([]);
        //A Direct To 40 degrees off the last track, then OBS before any calculation tick has followed it
        directTo(props, start, waypointAt('NE', destination(start, 40, 30)));
        unit.panel.obs();
        await unit.ticks(2 * CALC_TICK);
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(activeIdent(props)).toBe('NE');
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('none after ACTIVATE', async () => {
        const {unit, props} = await dtoUnit();
        await typedDirectTo(unit, 'ADAME');
        await unit.ticks(CALC_TICK);
        await readMessages(unit);
        await obs(unit, props, true);
        unit.panel.directTo();
        await unit.ticks();
        unit.panel.directTo();
        await unit.ticks();
        expect(unit.screen.text()[0].substring(7)).toBe('  ACTIVATE:     ');
        unit.panel.clr();
        await unit.ticks();
        await typeIdent(unit, 'BADAN', FIELD_ROW, FIELD);
        unit.panel.ent();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks(2 * CALC_TICK);
        expect(activeIdent(props)).toBe('BADAN');
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('none at a turn of the course by 20 degrees in OBS mode', async () => {
        const {unit, props} = await dtoUnit();
        await typedDirectTo(unit, 'ADAME');
        await unit.ticks(CALC_TICK);
        await readMessages(unit);
        await obs(unit, props, true);
        await unit.ticks(CALC_TICK);
        const before = props.modeController.getObsMag();
        //The cursor is on the course after OBS
        unit.panel.inner(20);
        await unit.ticks(2 * CALC_TICK);
        expect(Math.round(props.modeController.getObsMag() - before + 360) % 360).toBe(20);
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('none at OBS back to Leg on the FROM side, where the unit re-orients onto a leg of FPL 0', async () => {
        const {unit, props} = await dtoUnit();
        await planNorth(unit, props, 90);
        await obs(unit, props, true);
        //OBS mode does not sequence: past KAUG it stays active, on the FROM side
        for (let nm = 0; nm < 5; nm += 0.5) {
            const next = destination(here(props), 0, 0.5);
            moveAircraft(next.lat, next.lon);
            await unit.ticks(CALC_TICK);
        }
        clearMessages(props);
        expect(activeIdent(props)).toBe('KAUG');
        await obs(unit, props, false);
        await unit.ticks(2 * CALC_TICK);
        expect(activeIdent(props)).toBe('WPT1');
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('an unread one shows its course by the variation of the moment: CLR on SET 2\'s Mag Var changes its number', async () => {
        //The model 5 W everywhere; the expected numbers from the true course computed here
        coreSimEnv().magvar = () => -5;
        const {unit, props} = await dtoUnit();
        const adame = {lat: 47.72, lon: 8.40};
        const trueDtk = fromTo(here(props), adame).bearing;
        const shown = (east: number) => String(Math.round((((trueDtk - east) % 360) + 360) % 360) % 360);
        expect(shown(-5)).not.toBe(shown(0));
        await typedDirectTo(unit, 'ADAME');
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([`GPS Course is ${shown(-5)}\u00B0`]);
        await showPage(unit, 'SET', 2);
        unit.panel.crsr();
        unit.panel.outer(3);
        await unit.ticks();
        unit.panel.clr();
        await unit.ticks();
        expect(props.magvar.isManual()).toBe(true);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toContain(`GPS Course is ${shown(0)}\u00B0`);
        expect(texts(props).filter(t => t.startsWith('GPS Course'))).toHaveLength(1);
        unit.panel.clr();
        await unit.ticks(CALC_TICK);
        expect(props.magvar.isManual()).toBe(false);
        expect(texts(props)).toEqual([`GPS Course is ${shown(-5)}\u00B0`]);
        expect(unit.errors).toEqual([]);
    });
});
