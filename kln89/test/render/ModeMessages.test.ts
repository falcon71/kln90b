import {afterEach, describe, expect, it} from 'vitest';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {HeadlessUnit} from '../harness/boot';
import {poweredUnit, powerCycleToFrame, startedUnit} from '../harness/pages';
import {clearMessages, directTo, waypointAt} from '../harness/navigation';
import {destination, fromTo, Position} from '../harness/geo';
import {CALC_TICK, moveAircraft} from '../harness/nearest';
import {testDatabase} from '../harness/navdata';
import {testFacility} from '../harness/waypointPages';
import {setFlightplan} from '../harness/flightplan';
import {PageProps} from '../../src/pages/Page';

/*
 * The lasting messages of the modes and the magnetic variation (KLN 89 4-10, 4-46, 4-47, B-1 to B-4; design of session
 * 13, sections 10.4, 11 and 3a; the KLN 89 trainer, 2026-12-08, report-session-13-obs.md): the `M` flashes while one is
 * unread, stands steady once it is read while its condition holds, and the message goes when the condition goes.
 */

const MESSAGE_PROMPT = '\uE014\uE015';
const D = '\u00B0';
const BLANK_ROW = ' '.repeat(23);

const INVALID = ['Magnetic Var Invalid', 'Nav Data Referenced', 'To True North'];
const TRUE_NORTH = ['Nav Data Referenced', 'To True North'];
const USER_DEFINED = ['Nav Data Referenced To', 'User-Defined Mag Var'];
const PUBLISHED_VOR = ['Mag Var for Published', 'VOR Being Used'];
const OBS_200_NM = 'OBS Waypoint > 200nm';
const OBS_370_KM = 'OBS Waypoint > 370km';

afterEach(() => {
    coreSimEnv().magvar = () => 0;
    coreSimEnv().sim.set('GPS DRIVES NAV1', 'bool', false);
});

function texts(props: PageProps): string[] {
    return props.messageHandler.getMessages().map(m => m.message.join('/'));
}

function here(props: PageProps): Position {
    return {lat: props.gps.coords.lat, lon: props.gps.coords.lon};
}

/**
 * The message prompt over one flash cycle of four display ticks: `none` while the prompt cells are blank, `flashing` when
 * it goes dark on one tick in four, `steady` when it stays lit
 */
async function prompt(unit: HeadlessUnit): Promise<'none' | 'flashing' | 'steady'> {
    const reads: { text: string, mask: string }[] = [];
    for (let i = 0; i < 4; i++) {
        await unit.ticks();
        reads.push({text: unit.screen.text()[2].substring(0, 2), mask: unit.screen.mask()[2].substring(0, 2)});
    }
    if (reads.every(read => read.text === '  ')) {
        return 'none';
    }
    for (const read of reads) {
        expect(read.text).toBe(MESSAGE_PROMPT);
    }
    const masks = reads.map(read => read.mask).sort();
    if (masks.join('|') === 'BB|II|II|II') {
        return 'flashing';
    }
    expect(masks).toEqual(['II', 'II', 'II', 'II']);
    return 'steady';
}

/** MSG twice: the message page, then back; the messages shown are read. Returns the screen of the message page */
async function readMessages(unit: HeadlessUnit): Promise<string[]> {
    unit.panel.msg();
    await unit.ticks();
    const shown = unit.screen.text();
    unit.panel.msg();
    await unit.ticks(CALC_TICK);
    return shown;
}

/** A message as the message page lists it: `*` before the first line, a blank before the others, 23 cells */
function pageLines(lines: string[]): string[] {
    return lines.map((line, i) => ((i === 0 ? '*' : ' ') + line).padEnd(23, ' '));
}

describe('Magnetic Var Invalid (4-46, B-3; section 10.4)', () => {
    it('lists in Auto at N 75, flashing, steady once read, and goes back at N 47', async () => {
        const {unit, props} = await poweredUnit();
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([]);
        expect(await prompt(unit)).toBe('none');

        moveAircraft(75, 8);
        await unit.ticks(2 * CALC_TICK);
        expect(texts(props)).toEqual([INVALID.join('/')]);
        expect(await prompt(unit)).toBe('flashing');
        expect(await readMessages(unit)).toEqual([...pageLines(INVALID), BLANK_ROW]);
        expect(texts(props)).toEqual([INVALID.join('/')]);
        expect(await prompt(unit)).toBe('steady');

        moveAircraft(47, 8);
        await unit.ticks(2 * CALC_TICK);
        expect(texts(props)).toEqual([]);
        expect(await prompt(unit)).toBe('none');
        expect(unit.errors).toEqual([]);
    });

    it('does not list with a manual value at N 75, which lists its own', async () => {
        const {unit, props} = await poweredUnit();
        props.magvar.setManualMagvar(-12);
        moveAircraft(75, 8);
        await unit.ticks(2 * CALC_TICK);
        expect(texts(props)).toEqual([USER_DEFINED.join('/')]);
        expect(unit.errors).toEqual([]);
    });
});

describe('the messages of a manual variation (4-47; the trainer, 2026-12-08, section 3a)', () => {
    it('12 W lists Nav Data Referenced To / User-Defined Mag Var, 0 the true north one in its place, Auto none', async () => {
        const {unit, props} = await poweredUnit();
        props.magvar.setManualMagvar(-12);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([USER_DEFINED.join('/')]);
        expect(await prompt(unit)).toBe('flashing');
        expect(await readMessages(unit)).toEqual([...pageLines(USER_DEFINED), BLANK_ROW, BLANK_ROW]);
        expect(texts(props)).toEqual([USER_DEFINED.join('/')]);
        expect(await prompt(unit)).toBe('steady');

        props.magvar.setManualMagvar(0);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([TRUE_NORTH.join('/')]);
        expect(await prompt(unit)).toBe('flashing');
        expect(await readMessages(unit)).toEqual([...pageLines(TRUE_NORTH), BLANK_ROW, BLANK_ROW]);
        expect(await prompt(unit)).toBe('steady');

        props.magvar.setManual(false);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([]);
        expect(await prompt(unit)).toBe('none');
        expect(unit.errors).toEqual([]);
    });

    it('in OBS mode with a VOR active only Mag Var for Published / VOR Being Used lists; with a waypoint that is no VOR the manual one', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        directTo(props, here(props), testFacility('KLO', 'V'));
        await unit.ticks(2 * CALC_TICK);
        unit.panel.obs();
        await unit.ticks(CALC_TICK);
        clearMessages(props);
        expect(props.modeController.isObsModeActive()).toBe(true);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([]);

        props.magvar.setManualMagvar(-12);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([PUBLISHED_VOR.join('/')]);
        expect(await prompt(unit)).toBe('flashing');
        expect(await readMessages(unit)).toEqual([...pageLines(PUBLISHED_VOR), BLANK_ROW, BLANK_ROW]);
        expect(await prompt(unit)).toBe('steady');

        //Manual 0 with the VOR: still only the VOR's
        props.magvar.setManualMagvar(0);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([PUBLISHED_VOR.join('/')]);

        //Back to Leg: the VOR's variation is no longer used, the manual value's message comes
        props.magvar.setManualMagvar(-12);
        unit.panel.obs();
        await unit.ticks(CALC_TICK);
        expect(props.modeController.isObsModeActive()).toBe(false);
        expect(texts(props)).toEqual([USER_DEFINED.join('/')]);

        //OBS mode with a waypoint that is no VOR: the manual value's message
        unit.panel.obs();
        await unit.ticks();
        const target = destination(here(props), 9, 30);
        directTo(props, here(props), waypointAt('OBSWP', target));
        props.modeController.layObsCourseOnActiveLeg();
        await unit.ticks(CALC_TICK);
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(texts(props).filter(t => !t.startsWith('GPS Course'))).toEqual([USER_DEFINED.join('/')]);
        expect(unit.errors).toEqual([]);
    });
});

describe('the messages of a manual variation after a power-on (the KLN 89 trainer, 2026-12-09; design of session 15, section 16a)', () => {
    /** From the frame at NAV 1 to SET 2 with the cursor on the variation field, as a pilot turns the knobs */
    async function toVariationField(unit: HeadlessUnit): Promise<void> {
        unit.panel.outer(3);
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.crsr();
        await unit.ticks();
        for (let i = 0; i < 2; i++) {
            unit.panel.outer(1);
            await unit.ticks();
        }
    }

    for (const read of [true, false]) {
        it(`raises no variation message after a short power cycle with a manual value kept, the message ${read ? 'read' : 'unread'} at the power-off`, async () => {
            const {unit, props} = await poweredUnit();
            await toVariationField(unit);
            unit.panel.clr();
            await unit.ticks(CALC_TICK);
            props.magvar.setManualMagvar(7);
            await unit.ticks(CALC_TICK);
            expect(texts(props)).toEqual([USER_DEFINED.join('/')]);
            if (read) {
                await readMessages(unit);
            }

            await powerCycleToFrame(unit, 1000);
            await unit.ticks(2 * CALC_TICK);
            expect(props.magvar.isManual()).toBe(true);
            expect(props.magvar.getCurrentMagvar()).toBe(7);
            expect(texts(props)).toEqual([]);
            expect(await prompt(unit)).toBe('none');
            unit.panel.msg();
            await unit.ticks();
            expect(unit.screen.text().join('').includes('User-Defined')).toBe(false);
            expect(unit.errors).toEqual([]);
        });
    }

    it('raises the message again once a manual value is set after the power-on', async () => {
        const {unit, props} = await poweredUnit();
        props.magvar.setManualMagvar(7);
        await unit.ticks(CALC_TICK);
        await powerCycleToFrame(unit, 1000);
        await unit.ticks(2 * CALC_TICK);
        expect(texts(props)).toEqual([]);

        await toVariationField(unit);
        unit.panel.clr();
        await unit.ticks(CALC_TICK);
        expect(props.magvar.isManual()).toBe(false);
        expect(texts(props)).toEqual([]);
        unit.panel.clr();
        await unit.ticks(CALC_TICK);
        expect(props.magvar.isManual()).toBe(true);
        expect(texts(props)).toEqual([USER_DEFINED.join('/')]);
        expect(await prompt(unit)).toBe('flashing');
        expect(unit.errors).toEqual([]);
    });

    it('raises the true north message for a manual 0 set after the power-on', async () => {
        const {unit, props} = await poweredUnit();
        props.magvar.setManualMagvar(0);
        await unit.ticks(CALC_TICK);
        await powerCycleToFrame(unit, 1000);
        await unit.ticks(2 * CALC_TICK);
        expect(props.magvar.isManual()).toBe(true);
        expect(texts(props)).toEqual([]);

        props.magvar.setManualMagvar(0);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([TRUE_NORTH.join('/')]);
        expect(await prompt(unit)).toBe('flashing');
        expect(unit.errors).toEqual([]);
    });

    it('lists the message after a power cycle of more than 5 minutes only once a value is set', async () => {
        const {unit, props} = await poweredUnit();
        props.magvar.setManualMagvar(7);
        await unit.ticks(CALC_TICK);
        await powerCycleToFrame(unit, 6 * 60_000);
        await unit.ticks(2 * CALC_TICK);
        expect(props.magvar.isManual()).toBe(false);
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });
});

describe('OBS Waypoint > 200nm (B-4; section 3a)', () => {
    /** A Direct To to a waypoint `nm` NM away in bearing 9 true, two calculation ticks, OBS, no message listed */
    async function obsAt(nm: number): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const {unit, props} = await poweredUnit();
        directTo(props, here(props), waypointAt('OBSWP', destination(here(props), 9, nm)));
        await unit.ticks(2 * CALC_TICK);
        clearMessages(props);
        unit.panel.obs();
        await unit.ticks();
        clearMessages(props);
        expect(props.modeController.isObsModeActive()).toBe(true);
        return {unit, props};
    }

    it('lists at once in OBS mode with the waypoint 201 NM away, flashing, steady once read, gone in Leg mode', async () => {
        const {unit, props} = await obsAt(201);
        expect(props.memory.nav.distToActive!).toBeGreaterThan(200);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([OBS_200_NM]);
        expect(await prompt(unit)).toBe('flashing');
        expect(await readMessages(unit)).toEqual([...pageLines([OBS_200_NM]), BLANK_ROW, BLANK_ROW, BLANK_ROW]);
        expect(texts(props)).toEqual([OBS_200_NM]);
        expect(await prompt(unit)).toBe('steady');

        unit.panel.obs();
        await unit.ticks(CALC_TICK);
        expect(props.modeController.isObsModeActive()).toBe(false);
        expect(texts(props)).toEqual([]);
        expect(await prompt(unit)).toBe('none');
        expect(unit.errors).toEqual([]);
    });

    it('does not list at 199 NM, nor in Leg mode at 201 NM', async () => {
        const {unit, props} = await obsAt(199);
        expect(props.memory.nav.distToActive!).toBeLessThan(200);
        await unit.ticks(2 * CALC_TICK);
        expect(texts(props)).toEqual([]);

        const far = await poweredUnit();
        directTo(far.props, here(far.props), waypointAt('FAR', destination(here(far.props), 9, 201)));
        await far.unit.ticks(2 * CALC_TICK);
        clearMessages(far.props);
        await far.unit.ticks(2 * CALC_TICK);
        expect(far.props.memory.nav.distToActive!).toBeGreaterThan(200);
        expect(texts(far.props)).toEqual([]);
    });

    it('reads OBS Waypoint > 370km with SET 8 in km', async () => {
        const {unit, props} = await obsAt(201);
        props.userSettings.getSetting('distanceUnit').set('km');
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([OBS_370_KM]);
        props.userSettings.getSetting('distanceUnit').set('nm');
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([OBS_200_NM]);
        expect(unit.errors).toEqual([]);
    });
});

describe('Adj Nav Crs to (4-10, B-1; section 11; the KLN 90B\'s rule, #434)', () => {
    /** Sets the course of the indicator driven by the GPS, which the unit reads */
    function setIndicator(course: number): void {
        const sim = coreSimEnv().sim;
        sim.set('GPS DRIVES NAV1', 'bool', true);
        sim.set('Nav OBS:1', 'degrees', course);
    }

    /** A Direct To due north 30 NM, the indicator read at the course given, no message listed. The DTK is 0 */
    async function northUnit(course: number): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const {unit, props} = await poweredUnit();
        setIndicator(0);
        directTo(props, here(props), waypointAt('NTH', destination(here(props), 0, 30)));
        await unit.ticks(2 * CALC_TICK);
        clearMessages(props);
        expect(props.modeController.getDtkOrObsMagnetic()).toBeCloseTo(0, 6);
        expect(props.modeController.isObsReadFromIndicator()).toBe(true);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([]);
        setIndicator(course);
        return {unit, props};
    }

    it('the read course 6 degrees off the DTK posts it after more than 12 s of GPS time, flashing', async () => {
        const {unit, props} = await northUnit(6);
        //The first calculation that sees the course off starts the count
        await unit.ticks(CALC_TICK);
        const start = props.gps.timeZulu.getTimestamp();
        await unit.ticks(11 * CALC_TICK);
        expect(props.gps.timeZulu.getTimestamp() - start).toBe(11_000);
        expect(texts(props)).toEqual([]);
        await unit.ticks(CALC_TICK);
        expect(props.gps.timeZulu.getTimestamp() - start).toBe(12_000);
        expect(texts(props)).toEqual([]);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([`Adj Nav Crs to 0${D}`]);
        expect(await prompt(unit)).toBe('flashing');
        unit.panel.msg();
        await unit.ticks();
        expect(unit.screen.text()).toEqual([`*Adj Nav Crs to 0${D}`.padEnd(23, ' '), BLANK_ROW, BLANK_ROW, BLANK_ROW]);
        expect(unit.errors).toEqual([]);
    });

    it('5 degrees off never posts', async () => {
        const {unit, props} = await northUnit(5);
        await unit.ticks(20 * CALC_TICK);
        expect(texts(props)).toEqual([]);
    });

    it('goes in the calculation after the course is within 5 degrees', async () => {
        const {unit, props} = await northUnit(354);
        await unit.ticks(14 * CALC_TICK);
        expect(texts(props)).toEqual([`Adj Nav Crs to 0${D}`]);
        setIndicator(357);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('once read it goes, and comes back unread more than 12 s later while the course stays off', async () => {
        const {unit, props} = await northUnit(6);
        await unit.ticks(14 * CALC_TICK);
        expect(texts(props)).toEqual([`Adj Nav Crs to 0${D}`]);
        await readMessages(unit);
        expect(texts(props)).toEqual([]);
        await unit.ticks(11 * CALC_TICK);
        expect(texts(props)).toEqual([]);
        await unit.ticks(2 * CALC_TICK);
        expect(texts(props)).toEqual([`Adj Nav Crs to 0${D}`]);
        expect(await prompt(unit)).toBe('flashing');
        expect(unit.errors).toEqual([]);
    });

    it('the number follows the DTK: a manual 10 E makes it 350', async () => {
        const {unit, props} = await northUnit(20);
        await unit.ticks(14 * CALC_TICK);
        expect(texts(props)).toEqual([`Adj Nav Crs to 0${D}`]);
        props.magvar.setManualMagvar(10);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toContain(`Adj Nav Crs to 350${D}`);
        expect(unit.errors).toEqual([]);
    });

    it('not in OBS mode', async () => {
        const {unit, props} = await northUnit(40);
        unit.panel.obs();
        await unit.ticks();
        clearMessages(props);
        expect(props.modeController.isObsModeActive()).toBe(true);
        await unit.ticks(15 * CALC_TICK);
        expect(texts(props)).toEqual([]);
    });

    it('not while the course is not read', async () => {
        const {unit, props} = await northUnit(40);
        coreSimEnv().sim.set('GPS DRIVES NAV1', 'bool', false);
        await unit.ticks(15 * CALC_TICK);
        expect(props.modeController.isObsReadFromIndicator()).toBe(false);
        expect(texts(props)).toEqual([]);
    });

    /**
     * FPL 0 north to KAUG, then 90 degrees right to WPT1, the indicator read at 0, flown north 0.1 NM a calculation until
     * the calculation in which the engine moves on to the next leg (the start of the anticipated turn). Before each of
     * those calculations `beforeCalc` runs. Nothing is listed before that calculation
     */
    async function flyToLegChange(beforeCalc: (props: PageProps) => void = () => undefined): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const {unit, props} = await poweredUnit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
        setIndicator(0);
        const start = here(props);
        const kaug = destination(start, 0, 3);
        setFlightplan(props, 0, [
            waypointAt('KBGR', destination(start, 180, 10)),
            waypointAt('KAUG', kaug),
            waypointAt('WPT1', destination(kaug, 90, 30)),
        ]);
        props.memory.nav.activeWaypoint.activateFpl0();
        await unit.ticks(2 * CALC_TICK);
        clearMessages(props);
        const activeIdent = () => props.memory.nav.activeWaypoint.getActiveWpt()?.icaoStruct.ident ?? null;
        expect(activeIdent()).toBe('KAUG');
        //Until the calculation in which the engine moves on to the next leg (the start of the anticipated turn)
        for (let nm = 0; nm < 10 && props.memory.nav.legChangeDtkDelta === null; nm += 0.1) {
            expect(texts(props)).toEqual([]);
            const next = destination(here(props), 0, 0.1);
            moveAircraft(next.lat, next.lon);
            beforeCalc(props);
            await unit.ticks(CALC_TICK);
        }
        expect(props.memory.nav.legChangeDtkDelta).not.toBeNull();
        return {unit, props};
    }

    it('posts at once at a leg change of the plan, with the new DTK, and no GPS Course is', async () => {
        const {unit, props} = await flyToLegChange();
        expect(texts(props)).toEqual([`Adj Nav Crs to 90${D}`]);
        await unit.ticks(2 * CALC_TICK);
        expect(texts(props)).toEqual([`Adj Nav Crs to 90${D}`]);
        expect(unit.errors).toEqual([]);
    });

    it('a leg change posts it unread, also when the one before was read in the second before (#436 of the KLN 90B)', async () => {
        //The message marked read before every calculation of the approach, as if the pilot had read it just then
        const {unit, props} = await flyToLegChange(p => {
            const adjust = p.messageHandler.persistentMessages.find(m => m.message[0].startsWith('Adj Nav Crs to'));
            expect(adjust).toBeDefined();
            adjust!.seen = true;
        });
        const adjust = props.messageHandler.getMessages().find(m => m.message[0].startsWith('Adj Nav Crs to'));
        expect(adjust?.message).toEqual([`Adj Nav Crs to 90${D}`]);
        expect(adjust!.seen).toBe(false);
        expect(await prompt(unit)).toBe('flashing');
        expect(unit.errors).toEqual([]);
    });

    it('not while the Self Test page shows, whose DTK is 315', async () => {
        const {unit, props} = await startedUnit();
        props.gps.gpsSatComputer.acquireAndUseSatellites();
        setIndicator(0);
        await unit.ticks(2 * CALC_TICK);
        expect(props.memory.nav.isSelfTestActive).toBe(true);
        expect(props.modeController.getDtkOrObsMagnetic()).toBeCloseTo(315, 6);
        expect(props.modeController.isObsReadFromIndicator()).toBe(true);
        await unit.ticks(15 * CALC_TICK);
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });
});

describe('two messages at once', () => {
    it('OBS Waypoint > 200nm and a variation message list as two entries', async () => {
        const {unit, props} = await poweredUnit();
        directTo(props, here(props), waypointAt('OBSWP', destination(here(props), 9, 250)));
        await unit.ticks(2 * CALC_TICK);
        unit.panel.obs();
        await unit.ticks();
        clearMessages(props);
        props.magvar.setManualMagvar(-12);
        await unit.ticks(CALC_TICK);
        expect([...texts(props)].sort()).toEqual([OBS_200_NM, USER_DEFINED.join('/')].sort());
        expect(fromTo(here(props), destination(here(props), 9, 250)).nm).toBeGreaterThan(200);
        expect(unit.errors).toEqual([]);
    });
});

const ALTITUDE_FAIL = ['Altitude Fail'];
const panelOf = (approval: string, altimeter: boolean) => `<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Approval>${approval}</Approval><Input><AltimeterInterfaced>${altimeter}</AltimeterInterfaced></Input></Instrument></PlaneHTMLConfig>`;

describe('Altitude Fail (B-1, IM 2-71; design of session 14, section 13)', () => {
    it('is listed after the power-on of an IFR unit without an altitude input, flashing, steady once read', async () => {
        for (const approval of ['EnRoute', 'Approach']) {
            const {unit, props} = await poweredUnit({panelXml: panelOf(approval, false)});
            await unit.ticks(2 * CALC_TICK);
            expect(texts(props)).toEqual(['Altitude Fail']);
            expect(await prompt(unit)).toBe('flashing');
            expect(await readMessages(unit)).toEqual([...pageLines(ALTITUDE_FAIL), BLANK_ROW, BLANK_ROW, BLANK_ROW]);
            expect(texts(props)).toEqual(['Altitude Fail']);
            expect(await prompt(unit)).toBe('steady');
            expect(unit.errors).toEqual([]);
        }
    });

    it('is not listed for a VFR unit, nor with an altitude input', async () => {
        for (const panelXml of [panelOf('VFR', false), panelOf('EnRoute', true), panelOf('Approach', true), panelOf('VFR', true)]) {
            const {unit, props} = await poweredUnit({panelXml});
            await unit.ticks(2 * CALC_TICK);
            expect(texts(props)).toEqual([]);
            expect(await prompt(unit)).toBe('none');
        }
    });

    it('is not listed when an air data computer supplies the altitude without an encoding altimeter (#617)', async () => {
        for (const approval of ['EnRoute', 'Approach']) {
            const panelXml = panelOf(approval, false).replace('</Input>', '<Airdata><IsInterfaced>true</IsInterfaced></Airdata></Input>');
            const {unit, props} = await poweredUnit({panelXml});
            await unit.ticks(2 * CALC_TICK);
            expect(props.planeSettings.input.airdata.isInterfaced).toBe(true);
            expect(texts(props)).toEqual([]);
            expect(await prompt(unit)).toBe('none');
        }
    });

    it('is listed again after a power cycle, once Ok? is approved (a read message comes back read, #351)', async () => {
        const {unit, props} = await poweredUnit({panelXml: panelOf('EnRoute', false)});
        await unit.ticks(2 * CALC_TICK);
        await readMessages(unit);
        expect(await prompt(unit)).toBe('steady');
        await powerCycleToFrame(unit);
        await unit.ticks(2 * CALC_TICK);
        expect(texts(props)).toEqual(['Altitude Fail']);
        expect(await prompt(unit)).toBe('steady');
    });

    it('is not listed while the Self Test page shows, and is after the approval of Ok?', async () => {
        const {unit, props} = await startedUnit({panelXml: panelOf('EnRoute', false)});
        await unit.ticks(2 * CALC_TICK);
        expect(texts(props)).toEqual([]);
        unit.panel.ent();
        await unit.ticks(2 * CALC_TICK);
        expect(texts(props)).toEqual(['Altitude Fail']);
    });
});
