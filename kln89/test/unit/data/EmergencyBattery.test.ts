import {describe, expect, it} from 'vitest';
import {EmergencyBattery} from '../../../src/data/EmergencyBattery';

/*
 * The aircraft's emergency battery (#711; the design of 2026-12-31, sections 3 and 4). The setting is MNT 1's (IM 2-63), the
 * prompt with its count and its 3.0 V is the KLN 89 trainer's (2026-12-31). What starts the message and the prompt is
 * inferred: the trainer's program has both without a caller.
 */

interface Rig {
    battery: EmergencyBattery;
    sources: { circuitOn: boolean, batterySupplies: boolean };
    volts: { value: number };
    screen: { canPrompt: boolean };
    /** Every value the battery told the aircraft */
    inUse: boolean[];
    /** Calculations, one a second */
    run(seconds: number): void;
}

/** A unit on its circuit at 28 V, with a battery that can supply */
function rig(useBelowVoltage: number = 10.2): Rig {
    const sources = {circuitOn: true, batterySupplies: true};
    const volts = {value: 28};
    const screen = {canPrompt: true};
    const inUse: boolean[] = [];
    const battery = new EmergencyBattery(useBelowVoltage, sources, () => volts.value, () => screen.canPrompt, value => inUse.push(value));
    return {
        battery, sources, volts, screen, inUse, run: seconds => {
            for (let i = 0; i < seconds; i++) {
                battery.tick();
            }
        },
    };
}

/** The circuit is lost, or back: the unit then measures 0 V or 28 V (IM 2-57) */
function circuit(r: Rig, on: boolean): void {
    r.sources.circuitOn = on;
    r.volts.value = on ? 28 : 0;
}

describe('the message', () => {
    it.each([
        ['the circuit on at 10.1 V', true, 10.1, true, 10.2, true],
        ['the circuit on at 10.2 V', true, 10.2, true, 10.2, false],
        ['the circuit off', false, 0, true, 10.2, true],
        ['the circuit off with 0 V as the limit', false, 0, true, 0, true],
        ['the circuit off and a battery that does not supply', false, 0, false, 10.2, false],
        ['the circuit on at 5 V and a battery that does not supply', true, 5, false, 10.2, false],
    ] as const)('%s', (_name, circuitOn, volts, batterySupplies, limit, onBattery) => {
        const r = rig(limit);
        r.sources.circuitOn = circuitOn;
        r.sources.batterySupplies = batterySupplies;
        r.volts.value = volts;
        r.run(1);
        expect(r.battery.message.isConditionValid()).toBe(onBattery);
        expect(r.inUse).toEqual([onBattery]);
    });

    it('is the text of the unit\'s program, and goes when the circuit is back', () => {
        const r = rig();
        expect(r.battery.message.message).toEqual(['Using Emergency', 'Battery']);
        circuit(r, false);
        r.run(1);
        circuit(r, true);
        r.run(1);
        expect(r.battery.message.isConditionValid()).toBe(false);
        expect(r.inUse).toEqual([true, false]);
    });
});

describe('the prompt', () => {
    it('counts from 30 and asks for the shutdown at 0, once', () => {
        const r = rig();
        r.run(5);
        expect(r.battery.promptSeconds).toBeNull();
        circuit(r, false);
        r.run(1);
        expect(r.battery.promptSeconds).toBe(30);
        r.run(29);
        expect(r.battery.promptSeconds).toBe(1);
        expect(r.battery.takeShutdownRequest()).toBe(false);
        r.run(1);
        expect(r.battery.promptSeconds).toBe(0);
        expect(r.battery.takeShutdownRequest()).toBe(true);
        expect(r.battery.takeShutdownRequest()).toBe(false);
    });

    it.each([[3.0, 30], [3.1, null]] as const)('at %d V with the circuit on it is %s', (volts, seconds) => {
        const r = rig();
        r.volts.value = volts;
        r.run(1);
        expect(r.battery.promptSeconds).toBe(seconds);
        expect(r.battery.message.isConditionValid()).toBe(true);
    });

    it('ends at 3.1 V, and starts again at 30', () => {
        const r = rig();
        r.volts.value = 0;
        r.run(10);
        expect(r.battery.promptSeconds).toBe(21);
        r.volts.value = 3.1;
        r.run(1);
        expect(r.battery.promptSeconds).toBeNull();
        r.volts.value = 0;
        r.run(1);
        expect(r.battery.promptSeconds).toBe(30);
    });

    it('an answer ends it at once and keeps it away until the bus was back', () => {
        const r = rig();
        circuit(r, false);
        r.run(3);
        r.battery.answer();
        expect(r.battery.promptSeconds).toBeNull();
        r.run(100);
        expect(r.battery.promptSeconds).toBeNull();
        expect(r.battery.takeShutdownRequest()).toBe(false);
        expect(r.battery.message.isConditionValid()).toBe(true);
        circuit(r, true);
        r.run(1);
        circuit(r, false);
        r.run(1);
        expect(r.battery.promptSeconds).toBe(30);
    });

    it('a button without a prompt is no answer to the next one', () => {
        const r = rig();
        circuit(r, false);
        r.battery.answer();
        r.run(1);
        expect(r.battery.promptSeconds).toBe(30);
    });

    it('waits without counting until a page can show it', () => {
        const r = rig();
        r.screen.canPrompt = false;
        circuit(r, false);
        r.run(50);
        expect(r.battery.promptSeconds).toBeNull();
        r.screen.canPrompt = true;
        r.run(1);
        expect(r.battery.promptSeconds).toBe(30);
    });

    // Review Focus of the plan: the avionics flicker, and the unit must never go off by it
    it('never gets past 30 with a circuit that flickers', () => {
        const r = rig();
        for (let i = 0; i < 100; i++) {
            circuit(r, false);
            r.run(1);
            expect(r.battery.promptSeconds).toBe(30);
            circuit(r, true);
            r.run(3);
            expect(r.battery.promptSeconds).toBeNull();
        }
        expect(r.battery.takeShutdownRequest()).toBe(false);
    });

    // Review Focus of the plan: the unit rides through, and the count begins anew
    it('starts again at 30 after the battery was gone for a second', () => {
        const r = rig();
        circuit(r, false);
        r.run(20);
        r.sources.batterySupplies = false;
        r.run(1);
        expect(r.battery.promptSeconds).toBeNull();
        r.sources.batterySupplies = true;
        r.run(1);
        expect(r.battery.promptSeconds).toBe(30);
    });

    it('the battery gone for a second does not take the pilot\'s answer back', () => {
        const r = rig();
        circuit(r, false);
        r.run(1);
        r.battery.answer();
        r.sources.batterySupplies = false;
        r.run(1);
        r.sources.batterySupplies = true;
        r.run(1);
        expect(r.battery.promptSeconds).toBeNull();
    });

    // Review Focus of the plan: up to 100 ms pass between 00 and the power-off
    it('an answer at 0 comes too late', () => {
        const r = rig();
        circuit(r, false);
        r.run(31);
        r.battery.answer();
        expect(r.battery.promptSeconds).toBe(0);
        expect(r.battery.takeShutdownRequest()).toBe(true);
    });
});

describe('a power-off', () => {
    it('clears the message, the prompt and the request', () => {
        const r = rig();
        circuit(r, false);
        r.run(31);
        r.battery.message.onPowerOff!();
        expect(r.battery.promptSeconds).toBeNull();
        expect(r.battery.takeShutdownRequest()).toBe(false);
        expect(r.battery.message.isConditionValid()).toBe(false);
    });

    it('clears the answer: the next power-on with a lost bus prompts again', () => {
        const r = rig();
        circuit(r, false);
        r.run(1);
        r.battery.answer();
        r.battery.message.onPowerOff!();
        r.run(1);
        expect(r.battery.promptSeconds).toBe(30);
    });
});
