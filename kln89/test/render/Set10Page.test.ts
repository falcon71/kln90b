import {describe, expect, it} from 'vitest';
import {flashLooks, mainPage, poweredUnit} from '../harness/pages';
import {HeadlessUnit} from '../harness/boot';
import {CALC_TICK} from '../harness/nearest';
import {Set10Page} from '../../src/pages/Set10Page';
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

    // Source: a call of the design (session 16, section 7, the maintainer 2026-12-09): 0 V is invalid
    it('0 V shows dashes', async () => {
        const unit = await set10Unit(0);
        expect(page(unit)[1]).toBe('Bus Volt   --.-V');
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
