import {describe, expect, it} from 'vitest';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {startedUnit} from '../harness/pages';
import {HeadlessUnit} from '../harness/boot';
import {SelfTestPage} from '../../src/pages/startup/SelfTestPage';
import {InitializationPage} from '../../src/pages/startup/InitializationPage';
import {FROM} from '@klncore/data/NavState';
import {deviationText} from '../../src/controls/displays/DeviationIndicator';
import {decodeDeviation} from '../harness/render/deviation';

const NO_ALTITUDE_INPUT = '<PlaneHTMLConfig><Instrument><Name>KLN89B</Name><Input><AltimeterInterfaced>false</AltimeterInterfaced></Input></Instrument></PlaneHTMLConfig>';
const WITH_ALTITUDE_INPUT = '<PlaneHTMLConfig><Instrument><Name>KLN89B</Name><Input><AltimeterInterfaced>true</AltimeterInterfaced></Input></Instrument></PlaneHTMLConfig>';
const OBS_PANEL = '<PlaneHTMLConfig><Instrument><Name>KLN89B</Name><Input><ObsSource>1</ObsSource></Input></Instrument></PlaneHTMLConfig>';
const KEY = 'KLN89B.TEST.profile_1.';
/** The deviation indicator with the fixed values of the page: FROM, the bar 18 dots right of center (the trainer) */
const CDI = deviationText(-2.5, FROM, 5);

/** Lets the calculation tick read the sim and the page draw it */
async function settle(unit: HeadlessUnit): Promise<void> {
    await unit.advance(1000);
    await unit.ticks(2);
}

describe('Self Test page', () => {
    it('shows its four rows without an altitude input', async () => {
        const {unit} = await startedUnit({panelXml: NO_ALTITUDE_INPUT});
        expect(unit.screen.text()).toEqual([
            `34.5 nm    ${CDI} `,
            '   No Altitude Input   ',
            'RMI 130\u00B0     OBS ---\u00B0  ',
            'ANNUN ON     Pass  Ok? ',
        ]);
        expect(unit.errors).toEqual([]);
    });

    it('shows the deviation indicator in cells 11 to 21 with FROM and the bar 18 dots right of center', async () => {
        // The trainer, 2026-12-04 and 2026-12-05: the FROM triangle, the bar on dot columns 132 and 133
        const {unit} = await startedUnit({panelXml: NO_ALTITUDE_INPUT});
        const cells = Array.from(unit.screen.text()[0]).slice(11, 22).join('');
        expect(decodeDeviation(cells)).toEqual({barColumn: 18, triangle: 'from', flag: false});
    });

    it('shows the barometer and the indicated altitude with an altitude input', async () => {
        const {unit} = await startedUnit({panelXml: WITH_ALTITUDE_INPUT, storage: {[KEY + 'barosetting']: 30.12}});
        coreSimEnv().sim.set('PRESSURE ALTITUDE', 'feet', 1600);
        await settle(unit);
        expect(unit.screen.text()).toEqual([
            `34.5 nm    ${CDI} `,
            'Baro:30.12"  Alt 1783ft',
            'RMI 130\u00B0     OBS ---\u00B0  ',
            'ANNUN ON     Pass  Ok? ',
        ]);
    });

    it('shows dashes for a missing altitude', async () => {
        const {unit, props} = await startedUnit({panelXml: WITH_ALTITUDE_INPUT});
        // The sim fakes have no failure that leaves the altitude missing: the input's value is taken away between two calculation ticks
        props.airdata.pressureAltitude = null;
        await unit.ticks(2);
        expect(unit.screen.text()[1]).toBe('Baro:29.92"  Alt ----ft');
    });

    it('shows dashes instead of an altitude that does not fit its field, and keeps the row at 23 cells', async () => {
        const {unit, props} = await startedUnit({panelXml: WITH_ALTITUDE_INPUT});
        props.airdata.pressureAltitude = 1000000;
        await unit.ticks(2);
        expect(unit.screen.text()[1]).toBe('Baro:29.92"  Alt ----ft');
    });

    it('shows an altitude of five digits in feet in cells 16 to 22', async () => {
        const {unit, props} = await startedUnit({panelXml: WITH_ALTITUDE_INPUT});
        props.airdata.pressureAltitude = 20000;
        await unit.ticks(2);
        expect(unit.screen.text()[1]).toBe('Baro:29.92"  Alt19999ft');
    });

    it('shows kilometers, meters and millibars by SET 8', async () => {
        const {unit} = await startedUnit({
            panelXml: WITH_ALTITUDE_INPUT,
            storage: {[KEY + 'barosetting']: 30.12, [KEY + 'distanceUnit']: 'km', [KEY + 'altitudeUnit']: 'm', [KEY + 'baroUnit']: 'mB'},
        });
        coreSimEnv().sim.set('PRESSURE ALTITUDE', 'feet', 1600);
        await settle(unit);
        expect(unit.screen.text()[0]).toBe(`63.9 km    ${CDI} `);
        expect(unit.screen.text()[1]).toBe('Baro:1020mB  Alt   544m');
    });

    it('shows the selected course in three digits, and dashes without one', async () => {
        const {unit} = await startedUnit({panelXml: OBS_PANEL});
        const sim = coreSimEnv().sim;
        sim.set('GPS DRIVES NAV1', 'bool', true);
        sim.set('Nav OBS:1', 'degrees', 210);
        await settle(unit);
        expect(unit.screen.text()[2]).toBe('RMI 130\u00B0     OBS 210\u00B0  ');
        sim.set('Nav OBS:1', 'degrees', 5);
        await settle(unit);
        expect(unit.screen.text()[2]).toBe('RMI 130\u00B0     OBS 005\u00B0  ');
        sim.set('Nav OBS:1', 'degrees', 359.6);
        await settle(unit);
        expect(unit.screen.text()[2]).toBe('RMI 130\u00B0     OBS 360\u00B0  ');
        sim.set('Nav OBS:1', 'degrees', 210.4);
        await settle(unit);
        expect(unit.screen.text()[2]).toBe('RMI 130\u00B0     OBS 210\u00B0  ');
        sim.set('Nav OBS:1', 'degrees', 210.6);
        await settle(unit);
        expect(unit.screen.text()[2]).toBe('RMI 130\u00B0     OBS 211\u00B0  ');
        sim.set('Nav OBS:1', 'degrees', 0);
        await settle(unit);
        expect(unit.screen.text()[2]).toBe('RMI 130\u00B0     OBS 360\u00B0  ');
        sim.set('GPS DRIVES NAV1', 'bool', false);
        await settle(unit);
        expect(unit.screen.text()[2]).toBe('RMI 130\u00B0     OBS ---\u00B0  ');
    });

    it('draws the indicator picture in cells 11 to 21 of row 0', async () => {
        const {unit} = await startedUnit();
        expect(unit.screen.text()[0].substring(11, 22)).toBe(CDI);
        expect(unit.screen.text()[0].substring(0, 11)).toBe('34.5 nm    ');
    });

    it('underlines Ok? from the first frame and darkens it as a whole on the dark tick', async () => {
        const {unit} = await startedUnit();
        const lit = '...................UUU.';
        const dark = '...................BBB.';
        const masks: string[] = [];
        for (let i = 0; i < 4; i++) {
            masks.push(unit.screen.mask()[3]);
            await unit.ticks();
        }
        expect(masks.filter(m => m === lit)).toHaveLength(3);
        expect(masks.filter(m => m === dark)).toHaveLength(1);
        expect(unit.screen.mask().slice(0, 3)).toEqual(Array(3).fill('.'.repeat(23)));
    });

    it('turns the cursor off and on with CRSR, and it returns to Ok?', async () => {
        const {unit} = await startedUnit();
        unit.panel.crsr();
        for (let i = 0; i < 4; i++) {
            await unit.ticks();
            expect(unit.screen.mask()[3]).toBe('.'.repeat(23));
        }
        expect(unit.screen.text()[3]).toBe('ANNUN ON     Pass  Ok? ');
        unit.panel.crsr();
        await unit.ticks();
        expect(unit.screen.mask()[3]).toMatch(/^\.{19}[UB]{3}\.$/);
    });

    it('does nothing on ENT with the cursor off', async () => {
        const {unit} = await startedUnit();
        unit.panel.crsr();
        unit.panel.ent();
        await unit.ticks(2);
        expect(unit.core.pageManager.getMainPage()!.getOverlayPage()).toBeInstanceOf(SelfTestPage);
        expect(unit.screen.text()[3]).toBe('ANNUN ON     Pass  Ok? ');
    });

    it('does nothing on the knobs, CLR and MSG', async () => {
        const {unit} = await startedUnit();
        const before = unit.screen.text();
        for (const press of [() => unit.panel.outer(1), () => unit.panel.outer(-1), () => unit.panel.inner(1), () => unit.panel.inner(-1), () => unit.panel.clr(), () => unit.panel.msg()]) {
            press();
            await unit.ticks(2);
            expect(unit.screen.text()).toEqual(before);
            expect(unit.core.pageManager.getMainPage()!.getOverlayPage()).toBeInstanceOf(SelfTestPage);
        }
        expect(unit.errors).toEqual([]);
    });

    it('shows the next page after ENT on Ok?', async () => {
        const {unit} = await startedUnit();
        unit.panel.ent();
        await unit.ticks();
        expect(unit.core.pageManager.getMainPage()!.getOverlayPage()).toBeInstanceOf(InitializationPage);
        expect(unit.screen.text()[0]).toBe(' 01 JUN 26   1200 UTC  ');
        expect(unit.errors).toEqual([]);
    });
});
