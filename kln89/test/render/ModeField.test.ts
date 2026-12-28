import {afterEach, describe, expect, it} from 'vitest';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {HeadlessUnit} from '../harness/boot';
import {FieldsTestPage, flashLooks, FlashLooks, HOME, mainPage, NoModeStopTestPage, poweredUnit, showTestPage} from '../harness/pages';
import {PageProps} from '../../src/pages/Page';
import {clearMessages, directTo, waypointAt} from '../harness/navigation';
import {destination} from '../harness/geo';
import {CALC_TICK, NM} from '../harness/nearest';
import {BoundaryType, FacilityFrequencyType, ICAO} from '@microsoft/msfs-sdk';
import {airport} from '@klncore/testing/navdata/builders';
import {airspace} from '@klncore/testing/navdata/airspaces';
import {SCRATCHPAD_TICKS} from '../../src/controls/StatusColumn';

afterEach(() => {
    coreSimEnv().magvar = () => 0;
});

/*
 * The mode field of the frame (design of session 13, sections 8.1 and 8.2; the KLN 89 trainer, 2026-12-08, section 3a):
 * status row 2, cells 3 to 5, `Leg` or the OBS course, a cursor stop in front of every page's own fields
 */

const BLANK = '.'.repeat(23);
/** The mask of the screen with the cursor on the mode field: the underline under cells 3 to 5 of row 2 */
const ON_MODE_LIT = [BLANK, BLANK, `...UUU${'.'.repeat(17)}`, BLANK];
/** The same on the dark tick: the characters dark, the underline lit (a data field, FieldLook.ts) */
const ON_MODE_DARK = [BLANK, BLANK, `...uuu${'.'.repeat(17)}`, BLANK];

/** Cells 3 to 5 of status row 2 */
function mode(unit: HeadlessUnit): string {
    return unit.screen.text()[2].substring(3, 6);
}

/** The six cells of status row 3 */
function row3(unit: HeadlessUnit): string {
    return unit.screen.text()[3].substring(0, 6);
}

/** The mask of the status column's cells 3 to 5 of row 2 */
function modeMask(mask: string[]): string {
    return mask[2].substring(3, 6);
}

/** NAV 1's line 2 under the cursor: an underline in row 1 of the page area, none in the status column */
function onLine2(looks: FlashLooks): boolean {
    return looks.lit[1].substring(7).includes('U') && modeMask(looks.lit) === '...';
}

/** A Direct To to a waypoint 30 NM north of the aircraft, two calculation ticks, and no message listed */
async function activate(unit: HeadlessUnit, props: PageProps): Promise<void> {
    const here = {lat: props.gps.coords.lat, lon: props.gps.coords.lon};
    directTo(props, here, waypointAt('MODE', destination(here, 0, 30)));
    await unit.ticks(2 * CALC_TICK);
    // The course message of the Direct To (B-3) would put its prompt in row 2
    clearMessages(props);
}

/** OBS mode through the engine with the OBS course set true, one calculation tick, and no message listed */
async function obsMode(unit: HeadlessUnit, props: PageProps, obsTrue: number): Promise<void> {
    props.modeController.setExternalObsMode(true);
    props.modeController.setObsTrue(obsTrue, true);
    await unit.ticks(CALC_TICK);
    // The engine lays the course as a Direct To, whose course message (B-3) would put its prompt in row 2
    clearMessages(props);
}

describe('the mode field in Leg mode', () => {
    it('status row 2 cells 3 to 5 read Leg', async () => {
        const {unit} = await poweredUnit();
        expect(mode(unit)).toBe('Leg');
        expect(unit.screen.text()[2].substring(0, 6)).toBe('   Leg');
    });

    it('on NAV 1 CRSR lands on line 2, the outer knob counter-clockwise reaches Leg and stops, clockwise returns', async () => {
        const {unit} = await poweredUnit();
        unit.panel.crsr();
        expect(onLine2(await flashLooks(unit))).toBe(true);
        unit.panel.outer(-1);
        expect((await flashLooks(unit)).lit).toEqual(ON_MODE_LIT);
        expect(row3(unit)).toBe('*CRSR*');
        unit.panel.outer(-1);
        expect((await flashLooks(unit)).lit).toEqual(ON_MODE_LIT);
        unit.panel.outer(1);
        expect(onLine2(await flashLooks(unit))).toBe(true);
        expect(unit.errors).toEqual([]);
    });

    it('Leg flashes as a data field: the characters dark, the underline lit', async () => {
        const {unit} = await poweredUnit();
        unit.panel.crsr();
        unit.panel.outer(-1);
        const looks = await flashLooks(unit);
        expect(looks.lit).toEqual(ON_MODE_LIT);
        expect(looks.dark).toEqual(ON_MODE_DARK);
        expect(modeMask(looks.dark)).toBe('uuu');
    });

    it('the inner knob pushed and pulled, CLR and ENT change nothing on the screen', async () => {
        const {unit} = await poweredUnit();
        unit.panel.crsr();
        unit.panel.outer(-1);
        const before = await flashLooks(unit);
        expect(before.lit).toEqual(ON_MODE_LIT);
        unit.panel.inner(1);
        unit.panel.inner(-2);
        expect(await flashLooks(unit)).toEqual(before);
        unit.panel.pullScan();
        unit.panel.inner(1);
        unit.panel.inner(-2);
        unit.panel.pushScan();
        expect(await flashLooks(unit)).toEqual(before);
        unit.panel.clr();
        expect(await flashLooks(unit)).toEqual(before);
        unit.panel.ent();
        expect(await flashLooks(unit)).toEqual(before);
        expect(unit.errors).toEqual([]);
    });

    it('in keyboard mode a letter and a digit on Leg change nothing', async () => {
        const {unit} = await poweredUnit();
        unit.panel.keyboard();
        unit.panel.outer(-1);
        const before = await flashLooks(unit);
        expect(modeMask(before.lit)).toBe('UUU');
        expect(row3(unit)).toBe('*KYBD*');
        unit.panel.type('A');
        unit.panel.type('5');
        expect(await flashLooks(unit)).toEqual(before);
        expect(unit.errors).toEqual([]);
    });

    it('a pushed page takes the stop too; a page with hasModeStop() false never reaches it', async () => {
        const {unit, props} = await poweredUnit();
        await showTestPage(unit, new FieldsTestPage(props));
        unit.panel.crsr();
        unit.panel.outer(-1);
        expect(modeMask((await flashLooks(unit)).lit)).toBe('UUU');
        unit.panel.crsr();
        await showTestPage(unit, new NoModeStopTestPage(props));
        unit.panel.crsr();
        const onButton = await flashLooks(unit);
        expect(onButton.lit[0].substring(7, 13)).toBe('UUUUUU');
        unit.panel.outer(-1);
        expect(await flashLooks(unit)).toEqual(onButton);
        expect(modeMask(onButton.lit)).toBe('...');
        expect(row3(unit)).toBe('*CRSR*');
    });

    it('a base page the knobs select takes the stop', async () => {
        const {unit} = await poweredUnit();
        unit.panel.inner(1); // NAV 2
        await unit.ticks();
        expect(row3(unit)).toBe('NAV 2 ');
        unit.panel.crsr();
        unit.panel.outer(-5);
        expect(modeMask((await flashLooks(unit)).lit)).toBe('UUU');
    });

    it('the cursor on Leg shows on its own page only: a page pushed over it without the stop hides the underline', async () => {
        const {unit, props} = await poweredUnit();
        unit.panel.crsr();
        unit.panel.outer(-1);
        expect((await flashLooks(unit)).lit).toEqual(ON_MODE_LIT);
        const pushed = new NoModeStopTestPage(props);
        await showTestPage(unit, pushed);
        expect(modeMask((await flashLooks(unit)).lit)).toBe('...');
        mainPage(unit).popPage(pushed);
        expect((await flashLooks(unit)).lit).toEqual(ON_MODE_LIT);
    });
});

/** The indicator shows the GPS with its course at 123, two calculation ticks: the unit reads the course from it */
async function indicatorReadable(unit: HeadlessUnit, props: PageProps): Promise<void> {
    const sim = coreSimEnv().sim;
    sim.set('GPS DRIVES NAV1', 'bool', true);
    sim.set('NAV OBS:1', 'degrees', 123);
    await unit.ticks(2 * CALC_TICK);
    expect(props.modeController.isObsReadFromIndicator()).toBe(true);
}

/*
 * Leg is a stop only while the unit cannot read the course from the indicator, as the OBS course (the maintainer,
 * 2026-12-13): the trainer, the only source of the stop, reads no indicator
 */
describe('the mode field in Leg mode with the course read from the indicator', () => {
    it('shows Leg and is no stop: CRSR lands on line 2, the outer knob counter-clockwise stays there', async () => {
        const {unit, props} = await poweredUnit();
        await indicatorReadable(unit, props);
        expect(props.modeController.isObsModeActive()).toBe(false);
        expect(mode(unit)).toBe('Leg');
        unit.panel.crsr();
        expect(onLine2(await flashLooks(unit))).toBe(true);
        unit.panel.outer(-1);
        expect(onLine2(await flashLooks(unit))).toBe(true);
        expect(row3(unit)).toBe('*CRSR*');
        expect(unit.errors).toEqual([]);
    });

    //Not read in the trainer, which was asked in OBS mode; the rule of the course (#661)
    it('a cursor on Leg stays there once the course becomes readable; the outer knob leaves it for line 2 and does not come back', async () => {
        const {unit, props} = await poweredUnit();
        unit.panel.crsr();
        unit.panel.outer(-1);
        expect((await flashLooks(unit)).lit).toEqual(ON_MODE_LIT);
        await indicatorReadable(unit, props);
        const looks = await flashLooks(unit);
        expect(looks.lit).toEqual(ON_MODE_LIT);
        expect(looks.dark).toEqual(ON_MODE_DARK);
        expect([mode(unit), row3(unit)]).toEqual(['Leg', '*CRSR*']);
        unit.panel.outer(1);
        expect(onLine2(await flashLooks(unit))).toBe(true);
        unit.panel.outer(-1);
        expect(onLine2(await flashLooks(unit))).toBe(true);
    });

    it('the hidden OBS mode without an active waypoint acts as Leg: no stop either', async () => {
        const {unit, props} = await poweredUnit();
        await indicatorReadable(unit, props);
        props.modeController.setExternalObsMode(true);
        //Past the scratchpad's No Act / Wpt over rows 2 and 3 (ObsMode.test.ts)
        await unit.ticks(SCRATCHPAD_TICKS + 1);
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(mode(unit)).toBe('Leg');
        unit.panel.crsr();
        unit.panel.outer(-1);
        expect(onLine2(await flashLooks(unit))).toBe(true);
    });

    it('with the indicator switched back to NAV, Leg is a stop again', async () => {
        const {unit, props} = await poweredUnit();
        await indicatorReadable(unit, props);
        coreSimEnv().sim.set('GPS DRIVES NAV1', 'bool', false);
        await unit.ticks(2 * CALC_TICK);
        expect(props.modeController.isObsReadFromIndicator()).toBe(false);
        unit.panel.crsr();
        unit.panel.outer(-1);
        expect((await flashLooks(unit)).lit).toEqual(ON_MODE_LIT);
    });
});

describe('the mode field in OBS mode (through the engine)', () => {
    it('shows the OBS course in three digits, zero padded, north 000 and never 360', async () => {
        const {unit, props} = await poweredUnit();
        coreSimEnv().magvar = () => 0;
        await activate(unit, props);
        await obsMode(unit, props, 9.4);
        expect(mode(unit)).toBe('009');
        props.modeController.setObsTrue(359.6);
        await unit.ticks();
        expect(mode(unit)).toBe('000');
        props.modeController.setObsTrue(123.5);
        await unit.ticks();
        expect(mode(unit)).toBe('124');
    });

    it('the course is magnetic: 10 degrees east variation shows the true course 100 as 090', async () => {
        const {unit, props} = await poweredUnit();
        coreSimEnv().magvar = () => 10;
        await activate(unit, props);
        await obsMode(unit, props, 100);
        expect(mode(unit)).toBe('090');
    });

    it('the hidden OBS mode without an active waypoint shows Leg, and CRSR lands on the page as in Leg mode', async () => {
        const {unit, props} = await poweredUnit();
        props.modeController.setExternalObsMode(true);
        //Past the scratchpad's No Act / Wpt over rows 2 and 3 (ObsMode.test.ts)
        await unit.ticks(SCRATCHPAD_TICKS + 1);
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(mode(unit)).toBe('Leg');
        unit.panel.crsr();
        expect(onLine2(await flashLooks(unit))).toBe(true);
    });

    it('CRSR lands on the course; clockwise goes to line 2, counter-clockwise stops on the course', async () => {
        const {unit, props} = await poweredUnit();
        coreSimEnv().magvar = () => 0;
        await activate(unit, props);
        await obsMode(unit, props, 9.4);
        unit.panel.crsr();
        const looks = await flashLooks(unit);
        expect(looks.lit).toEqual(ON_MODE_LIT);
        expect(looks.dark).toEqual(ON_MODE_DARK);
        expect(row3(unit)).toBe('*CRSR*');
        unit.panel.outer(-1);
        expect((await flashLooks(unit)).lit).toEqual(ON_MODE_LIT);
        unit.panel.outer(1);
        expect(onLine2(await flashLooks(unit))).toBe(true);
    });

    it('the inner knob, pushed or pulled, steps the course one degree a click; CLR and ENT do nothing', async () => {
        const {unit, props} = await poweredUnit();
        coreSimEnv().magvar = () => 0;
        await activate(unit, props);
        await obsMode(unit, props, 9.4);
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(mode(unit)).toBe('010');
        unit.panel.inner(-3);
        await unit.ticks();
        expect(mode(unit)).toBe('007');
        unit.panel.pullScan();
        unit.panel.inner(-8);
        unit.panel.pushScan();
        await unit.ticks();
        expect(mode(unit)).toBe('359');
        expect(props.modeController.getObsTrue()).toBe(359);
        clearMessages(props);
        unit.panel.clr();
        unit.panel.ent();
        const looks = await flashLooks(unit);
        expect(looks.text[2].substring(3, 6)).toBe('359');
        expect(looks.lit).toEqual(ON_MODE_LIT);
        expect(unit.errors).toEqual([]);
    });

    //The lists must hold an entry, or ENT on the menu says No Nrst
    const NRST_DATA = {
        FSS: () => ({
            facilities: [airport('AAA', HOME.lat + NM(3), HOME.lon, {
                region: 'K1',
                frequencies: [{name: 'GREEN BAY', icao: '', icaoStruct: ICAO.emptyValue(), freqMHz: 118.7, freqBCD16: 0, type: FacilityFrequencyType.FSS}],
            })],
        }),
        SUA: () => ({
            airspaces: [airspace('R2', BoundaryType.Restricted, [[HOME.lat + NM(2), HOME.lon - 0.02], [HOME.lat + NM(2), HOME.lon + 0.02],
                [HOME.lat + NM(3), HOME.lon + 0.02], [HOME.lat + NM(3), HOME.lon - 0.02]])],
        }),
    };
    for (const [name, choice] of [['FSS', 6], ['SUA', 5]] as const) {
        it(`the pulled inner knob steps the course on the ${name} page with the cursor on it, and leaves it with the cursor off`, async () => {
            const {unit, props} = await poweredUnit(NRST_DATA[name]());
            await unit.ticks(CALC_TICK);
            coreSimEnv().magvar = () => 0;
            await activate(unit, props);
            await obsMode(unit, props, 9.4);
            unit.panel.nrst();
            await unit.ticks();
            unit.panel.outer(choice);
            unit.panel.ent();
            await unit.ticks();
            unit.panel.crsr();
            await unit.ticks();
            expect(mode(unit)).toBe('009');
            unit.panel.pullScan();
            unit.panel.inner(1);
            unit.panel.pushScan();
            await unit.ticks();
            expect(mode(unit)).toBe('010');
            unit.panel.pullScan();
            unit.panel.inner(-2);
            unit.panel.pushScan();
            await unit.ticks();
            expect(mode(unit)).toBe('008');
            //Cursor off: the pulled knob leaves the course alone
            unit.panel.crsr();
            await unit.ticks();
            unit.panel.pullScan();
            unit.panel.inner(1);
            unit.panel.pushScan();
            await unit.ticks();
            expect(mode(unit)).toBe('008');
            expect(unit.errors).toEqual([]);
        });
    }

    it('in keyboard mode a letter and a digit on the course change nothing', async () => {
        const {unit, props} = await poweredUnit();
        coreSimEnv().magvar = () => 0;
        await activate(unit, props);
        await obsMode(unit, props, 45);
        unit.panel.keyboard();
        await unit.ticks();
        expect(modeMask((await flashLooks(unit)).lit)).toBe('UUU');
        unit.panel.type('A');
        unit.panel.type('5');
        await unit.ticks();
        expect(mode(unit)).toBe('045');
        expect(props.modeController.getObsTrue()).toBe(45);
    });

    //The report of 2026-12-28 (docs/kln89-trainer-data/2026-12-28/report-fpl-window.md), "Covering pages, and the course
    //field", B, on NAV 1
    it('read from the indicator the course shows and is no stop to come to; a cursor on it stays until the outer knob takes it to line 2 (#661)', async () => {
        const {unit, props} = await poweredUnit();
        coreSimEnv().magvar = () => 0;
        await activate(unit, props);
        await obsMode(unit, props, 9.4);
        unit.panel.crsr();
        expect(modeMask((await flashLooks(unit)).lit)).toBe('UUU');

        const sim = coreSimEnv().sim;
        sim.set('GPS DRIVES NAV1', 'bool', true);
        sim.set('NAV OBS:1', 'degrees', 123);
        await unit.ticks(2 * CALC_TICK);
        expect(props.modeController.isObsReadFromIndicator()).toBe(true);
        expect(mode(unit)).toBe('123');
        const kept = await flashLooks(unit);
        expect(kept.lit).toEqual(ON_MODE_LIT);
        expect(kept.dark).toEqual(ON_MODE_DARK);
        expect(row3(unit)).toBe('*CRSR*');
        //The inner knob changes nothing (the report). Not read, calls: the pulled knob, CLR, ENT and no Ent prompt
        const screen = unit.screen.text();
        expect(mainPage(unit).getPage().isEnterAccepted()).toBe(false);
        unit.panel.inner(1);
        unit.panel.pullScan();
        unit.panel.inner(-1);
        unit.panel.pushScan();
        unit.panel.clr();
        unit.panel.ent();
        await unit.ticks(CALC_TICK);
        expect(unit.screen.text()).toEqual(screen);
        expect((await flashLooks(unit)).lit).toEqual(ON_MODE_LIT);
        //It follows the indicator under the cursor
        sim.set('NAV OBS:1', 'degrees', 130);
        await unit.ticks(2 * CALC_TICK);
        expect(mode(unit)).toBe('130');
        expect((await flashLooks(unit)).lit).toEqual(ON_MODE_LIT);

        unit.panel.outer(1);
        expect(onLine2(await flashLooks(unit))).toBe(true);
        unit.panel.outer(-1);
        expect(onLine2(await flashLooks(unit))).toBe(true);
        unit.panel.crsr();
        unit.panel.crsr();
        expect(onLine2(await flashLooks(unit))).toBe(true);
        unit.panel.inner(1);
        await unit.ticks();
        expect(mode(unit)).toBe('130');
    });
});
