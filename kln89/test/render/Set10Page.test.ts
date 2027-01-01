import {describe, expect, it} from 'vitest';
import {flashLooks, mainPage, poweredUnit} from '../harness/pages';
import {HeadlessUnit} from '../harness/boot';
import {CALC_TICK} from '../harness/nearest';
import {formatVolts, Set10Page} from '../../src/pages/Set10Page';
import {coreSimEnv} from '@klncore/testing/sim/install';

const KEY = 'KLN89.TEST.profile_1.';
const VOLTAGE = 'ELECTRICAL MAIN BUS VOLTAGE';
const SET_BAR = 136;

/** A powered unit at SET 10: the outer knob three types on to SET 1, the inner knob nine pages on; the aircraft drives the voltage */
async function set10Unit(volts: number = 28.5, storage: Record<string, unknown> = {}, panelXml?: string): Promise<HeadlessUnit> {
    const {unit} = await poweredUnit(panelXml ? {storage, panelXml} : {storage});
    coreSimEnv().sim.set(VOLTAGE, 'volts', volts);
    unit.panel.outer(3);
    unit.panel.inner(9);
    await unit.ticks(CALC_TICK * 2);
    return unit;
}

function page(unit: HeadlessUnit): string[] {
    return unit.screen.text().map(row => row.substring(7));
}

async function cursorCells(unit: HeadlessUnit): Promise<string[]> {
    const lit = (await flashLooks(unit)).lit;
    const runs: string[] = [];
    lit.forEach((row, index) => {
        for (const match of row.matchAll(/U+/g)) {
            runs.push(`r${index} ${match.index}-${match.index! + match[0].length - 1}`);
        }
    });
    return runs;
}

describe('SET 10', () => {
    // Source: the KLN 89 trainer, 2026-12-09 (report-session-15-set9.md): Bus Volt and Alert Volt OFF; the cells are the design's
    it('shows the bus voltage and Alert Volt OFF with nothing below', async () => {
        const unit = await set10Unit();
        expect(unit.screen.text()).toEqual([
            '--.-nm| BUS MONITOR    ',
            '------|Bus Volt   28.5V',
            '   Leg|Alert Volt OFF  ',
            'SET 10|                ',
        ]);
        expect(unit.screen.pageBarColumn()).toBe(SET_BAR);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set10Page);
        expect(unit.errors).toEqual([]);
    });

    // Source: the trainer (2026-12-09): the inner knob toggles OFF and 10.0V at once, Alert Delay 15S appears; a call: both ways, kept
    // The cells of the delay row: the KLN 89 trainer, 2026-12-31 (#712)
    it('toggles OFF and 10.0V at once both ways, shows the delay row only when on, and keeps the setting', async () => {
        const unit = await set10Unit();
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)).toEqual([' BUS MONITOR    ', 'Bus Volt   28.5V', 'Alert Volt 10.0V', 'Alert Delay  15S']);
        expect(unit.props().userSettings.getSetting('busAlertEnabled').get()).toBe(true);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(page(unit)).toEqual([' BUS MONITOR    ', 'Bus Volt   28.5V', 'Alert Volt OFF  ', ' '.repeat(16)]);
        expect(unit.props().userSettings.getSetting('busAlertEnabled').get()).toBe(false);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(page(unit)[2]).toBe('Alert Volt 10.0V');
    });

    // Source: the trainer (2026-12-09): the outer knob found no second stop; the cells of the underline are a call
    it('puts the cursor on the alert value, the only stop after Leg', async () => {
        const unit = await set10Unit();
        unit.panel.crsr();
        expect(await cursorCells(unit)).toEqual(['r2 18-22']);
        unit.panel.outer(1);
        expect(await cursorCells(unit)).toEqual(['r2 18-22']);
        unit.panel.outer(-1);
        expect(await cursorCells(unit)).toEqual(['r2 3-5']);
    });

    // Source: the KLN 89 trainer, 2026-12-31, and the maintainer's decision of that day (design of 2026-12-31, section 4.4)
    it('0 V shows 0.0V', async () => {
        const unit = await set10Unit(0);
        expect(page(unit)[1]).toBe('Bus Volt    0.0V');
    });

    // Source: a call: a SimVar in another unit must not break the row
    it('28000 V keeps the row in its cells', async () => {
        const unit = await set10Unit(28000);
        expect(page(unit)[1]).toBe('Bus Volt   ----V');
        expect(unit.errors).toEqual([]);
    });

    // Source: a call of the design (session 16, section 7): one decimal, right-aligned
    it('shows a voltage below 10 right-aligned with one decimal', async () => {
        const unit = await set10Unit(9.46);
        expect(page(unit)[1]).toBe('Bus Volt    9.5V');
    });

    // Source: the configuration keys of the design (session 16, section 7): Input.BusVoltageAlert and Input.BusVoltageAlertDelay
    it('shows a configured alert voltage of 24.0 V and a delay of 5 s', async () => {
        const xml = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><BusVoltageAlert>24.0</BusVoltageAlert>'
            + '<BusVoltageAlertDelay>5</BusVoltageAlertDelay></Input></Instrument></PlaneHTMLConfig>';
        const unit = await set10Unit(28.5, {[KEY + 'busAlertEnabled']: true}, xml);
        expect(page(unit)).toEqual([' BUS MONITOR    ', 'Bus Volt   28.5V', 'Alert Volt 24.0V', 'Alert Delay   5S']);
    });

    // Source: 3-67 (the message after the delay below the alert voltage), B-3; the 16 s and the setting are the design's
    it('lists Low Bus Voltage after 16 s at 9 V with the alert on, and not before', async () => {
        const unit = await set10Unit(9, {[KEY + 'busAlertEnabled']: true});
        const texts = () => unit.props().messageHandler.getMessages().map(m => m.message.join('/'));
        expect(texts()).not.toContain('Low Bus Voltage/Check Charging System');
        await unit.ticks(CALC_TICK * 20);
        expect(texts()).toContain('Low Bus Voltage/Check Charging System');
    });
});

// Source: the KLN 89 trainer, 2026-12-31, for the voltages up to 100. The absurd ones follow the rule read in its program (a text
// that is more than two characters too long is dashes), and never leave the four cells (a call)
describe('formatVolts', () => {
    it.each([
        [0, ' 0.0'], [0.04, ' 0.0'], [-0.04, ' 0.0'], [0.5, ' 0.5'], [9.94, ' 9.9'], [9.96, '10.0'], [28, '28.0'], [33, '33.0'],
        [100, ' 100'], [-1, '-1.0'], [-10, ' -10'], [28000, '----'],
        [999.7, '1000'], [9999.7, '----'], [-999.7, '----'], [1e21, '----'],
    ])('%d V is "%s"', (volts, text) => {
        expect(formatVolts(volts)).toBe(text);
    });
});

// Source: the KLN 89 trainer, 2026-12-31; the wiring of the battery is MNT 1's (IM 2-63)
describe('SET 10 with an emergency battery', () => {
    const batteryXml = (keys: string = '') => '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input>'
        + '<ElectricitySimVar>L:TEST_CIRCUIT</ElectricitySimVar>'
        + `<EmergencyBattery><ElectricitySimVar>L:TEST_BATTERY</ElectricitySimVar>${keys}</EmergencyBattery></Input></Instrument></PlaneHTMLConfig>`;
    const BLANK = ' '.repeat(16);

    async function batterySet10(keys?: string): Promise<HeadlessUnit> {
        const {unit} = await poweredUnit({panelXml: batteryXml(keys), beforeInit: () => coreSimEnv().sim.set('L:TEST_CIRCUIT', 'bool', 1)});
        coreSimEnv().sim.set(VOLTAGE, 'volts', 28.5);
        unit.panel.outer(3);
        unit.panel.inner(9);
        await unit.ticks(CALC_TICK * 2);
        return unit;
    }

    const statusRow = (unit: HeadlessUnit) => unit.screen.text()[3].substring(0, 6);

    it.fails('shows the second screen again after another page was over it (#754)', async () => {
        const unit = await batterySet10();
        unit.panel.inner(1);
        await unit.ticks();
        const before = page(unit);
        expect(before[0]).toBe(' EMERGENCY BAT  '); // Precondition
        unit.panel.directTo();
        await unit.ticks();
        unit.panel.clr();
        await unit.ticks();
        unit.panel.clr();
        await unit.ticks(CALC_TICK);
        expect(page(unit)).toEqual(before);
    });

    it('shows EMERGENCY BAT and Use At on the second screen, SET+10 on both', async () => {
        const unit = await batterySet10();
        expect(page(unit)).toEqual([' BUS MONITOR    ', 'Bus Volt   28.5V', 'Alert Volt OFF  ', BLANK]);
        expect(statusRow(unit)).toBe('SET+10');
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)).toEqual([' EMERGENCY BAT  ', BLANK, ' Use At 10.2 V  ', BLANK]);
        expect(statusRow(unit)).toBe('SET+10');
        expect(unit.errors).toEqual([]);
    });

    it('shows the configured voltage right-aligned', async () => {
        const unit = await batterySet10('<UseBelowVoltage>9.5</UseBelowVoltage>');
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)[2]).toBe(' Use At  9.5 V  ');
    });

    it('the inner knob walks both screens to SET 11, and back from there to the second one', async () => {
        const unit = await batterySet10();
        unit.panel.inner(1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(statusRow(unit)).toBe('SET 11');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(page(unit)[0]).toBe(' EMERGENCY BAT  ');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(page(unit)[0]).toBe(' BUS MONITOR    ');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(statusRow(unit)).toBe('SET 9 ');
    });

    it('the outer knob comes back to the first screen', async () => {
        const unit = await batterySet10();
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.outer(-1);
        await unit.ticks();
        expect(page(unit)[0]).toBe(' BUS MONITOR    ');
    });

    it('CRSR on the second screen puts the cursor on Leg, and the knobs then do nothing', async () => {
        const unit = await batterySet10();
        unit.panel.inner(1);
        unit.panel.crsr();
        expect(await cursorCells(unit)).toEqual(['r2 3-5']);
        unit.panel.inner(1);
        unit.panel.outer(1);
        expect(await cursorCells(unit)).toEqual(['r2 3-5']);
        expect(page(unit)[0]).toBe(' EMERGENCY BAT  ');
        expect(unit.props().userSettings.getSetting('busAlertEnabled').get()).toBe(false);
    });

    it('the alert is still a stop on the first screen after the second one showed', async () => {
        const unit = await batterySet10();
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.inner(-1);
        unit.panel.crsr();
        expect(await cursorCells(unit)).toEqual(['r2 18-22']);
    });

    it('has one screen without a battery', async () => {
        const unit = await set10Unit();
        expect(statusRow(unit)).toBe('SET 10');
        unit.panel.inner(1);
        await unit.ticks();
        expect(statusRow(unit)).toBe('SET 11');
    });
});
