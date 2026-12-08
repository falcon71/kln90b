import {afterEach, describe, expect, it, vi} from 'vitest';
import {bootUnit} from '../harness/boot';
import {powerCycleToFrame, poweredUnit, startedUnit, START_UP_MS} from '../harness/pages';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {LVAR_RS232_OUTPUT_TRANSMITTED} from '../../src/LVars';

afterEach(() => {
    vi.restoreAllMocks();
});

const NO_GPS_SIMVARS = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Output><WriteGPSSimVars>false</WriteGPSSimVars></Output></Instrument></PlaneHTMLConfig>';

function transmitted(): number | undefined {
    const write = coreSimEnv().sim.lastWrite(LVAR_RS232_OUTPUT_TRANSMITTED);
    return write === undefined ? undefined : Number(write.value);
}

describe('L:KLN90B_Rs232OutputTransmitted', () => {
    it('is false after the boot of a unit that is off', async () => {
        await bootUnit();
        expect(transmitted()).toBe(0);
    });

    it('is false during the Power-On page', async () => {
        const unit = await bootUnit();
        unit.panel.power();
        await unit.advance(3000);
        expect(transmitted()).toBe(0);
    });

    it('is true from the Self Test page', async () => {
        const {unit} = await startedUnit();
        expect(transmitted()).toBe(1);
        await unit.ticks();
        expect(transmitted()).toBe(1);
    });

    it('is true at a start with the engine running', async () => {
        await poweredUnit();
        expect(transmitted()).toBe(1);
    });

    it('is false after a power-off and true again after a power cycle to the frame', async () => {
        const {unit} = await poweredUnit();
        unit.panel.power();
        await unit.ticks();
        expect(transmitted()).toBe(0);
        unit.panel.power();
        await unit.advance(START_UP_MS);
        expect(transmitted()).toBe(1);
    });

    it('is true after a power cycle to the frame', async () => {
        const {unit} = await poweredUnit();
        await powerCycleToFrame(unit);
        expect(transmitted()).toBe(1);
    });

    it('is false again while the next boot runs', async () => {
        const {unit} = await poweredUnit();
        unit.panel.power();
        await unit.ticks();
        unit.panel.power();
        await unit.advance(3000);
        expect(transmitted()).toBe(0);
    });

    it('is written also without Output.WriteGPSSimVars', async () => {
        const {unit} = await poweredUnit({panelXml: NO_GPS_SIMVARS});
        expect(transmitted()).toBe(1);
        unit.panel.power();
        await unit.ticks();
        expect(transmitted()).toBe(0);
    });
});
