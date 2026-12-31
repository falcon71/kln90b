import {describe, expect, it} from 'vitest';
import {BusMonitor} from '../../../src/data/BusMonitor';

/*
 * The bus voltage monitor (KLN 89 3-67, 3-68, B-3; the installation manual's MNT 4, IM 2-64; the KLN 89 trainer,
 * 2026-12-09; design of session 16, section 7). The delay is counted in the receiver's time, which the rig steps.
 */

interface Rig {
    monitor: BusMonitor;
    /** The voltage the aircraft drives, as the SimVar reads it */
    volts: { value: number };
    enabled: { value: boolean };
    /** Whether the unit's circuit has power */
    circuit: { on: boolean };
    /** One calculation tick, one second of the receiver's time after the last */
    tick(): void;
    /** Ticks of one second each */
    run(seconds: number): void;
}

function rig(alert: number = 10, delay: number = 15): Rig {
    const volts = {value: 28};
    const enabled = {value: true};
    const circuit = {on: true};
    const clock = {ms: 1_000_000};
    const settings = {input: {busVoltageSimVar: 'ELECTRICAL MAIN BUS VOLTAGE', busVoltageAlert: alert, busVoltageAlertDelay: delay}};
    const interconnect = {power: {read: () => volts.value}};
    const monitor = new BusMonitor(settings as any, interconnect as any, {get: () => enabled.value} as any, () => clock.ms, () => circuit.on);
    const tick = () => {
        clock.ms += 1000;
        monitor.tick();
    };
    return {
        monitor, volts, enabled, circuit, tick, run: seconds => {
            for (let i = 0; i < seconds; i++) {
                tick();
            }
        },
    };
}

describe('BusMonitor', () => {
    // Source: 3-67 (the message after a delay below the alert voltage); the delay and the alert voltage are MNT 4's (IM 2-64)
    it('posts after the delay: 9.0 V with alert 10.0 V and delay 15 s is false at 15 s and true at 16 s', () => {
        const r = rig();
        r.volts.value = 9;
        r.tick();
        r.run(14);
        expect(r.monitor.message.isConditionValid()).toBe(false);
        r.tick();
        expect(r.monitor.message.isConditionValid()).toBe(false);
        r.tick();
        expect(r.monitor.message.isConditionValid()).toBe(true);
        expect(r.monitor.message.message).toEqual(['Low Bus Voltage', 'Check Charging System']);
    });

    // Source: a call of the design (session 16, section 7): the alert is a setting of SET 10
    it('posts nothing while the alert is off', () => {
        const r = rig();
        r.enabled.value = false;
        r.volts.value = 9;
        r.run(60);
        expect(r.monitor.message.isConditionValid()).toBe(false);
    });

    // Source: a call of the design (session 16, section 7): the guide says when it appears, not when it goes
    it('goes at the next tick after the voltage is at or above the alert voltage', () => {
        const r = rig();
        r.volts.value = 9;
        r.run(20);
        expect(r.monitor.message.isConditionValid()).toBe(true);
        r.volts.value = 10;
        r.tick();
        expect(r.monitor.message.isConditionValid()).toBe(false);
        r.volts.value = 9;
        r.tick();
        expect(r.monitor.message.isConditionValid()).toBe(false);
    });

    // Source: a call of the design (session 16, section 7): turning the alert off clears the message
    it('is cleared by turning the alert off', () => {
        const r = rig();
        r.volts.value = 9;
        r.run(20);
        r.enabled.value = false;
        r.tick();
        expect(r.monitor.message.isConditionValid()).toBe(false);
    });

    // Source: the KLN 89 trainer, 2026-12-31, whose program knows no missing voltage; the maintainer's decision of that day,
    // in place of the one of 2026-12-09 that 0 V is no reading (design of 2026-12-31, section 3)
    it('0 V is a reading: voltage 0, and the message after the delay', () => {
        const r = rig();
        r.volts.value = 0;
        r.tick();
        r.run(15);
        expect(r.monitor.voltage).toBe(0);
        expect(r.monitor.message.isConditionValid()).toBe(false);
        r.tick();
        expect(r.monitor.message.isConditionValid()).toBe(true);
    });

    // Source: IM 2-57: the pin that measures the bus voltage hangs on the unit's own breaker
    it('measures 0 V while the circuit is off, whatever the SimVar reads', () => {
        const r = rig();
        r.circuit.on = false;
        expect(r.monitor.measure()).toBe(0);
        r.tick();
        r.run(16);
        expect(r.monitor.voltage).toBe(0);
        expect(r.monitor.message.isConditionValid()).toBe(true);
        r.circuit.on = true;
        expect(r.monitor.measure()).toBe(28);
    });

    // Source: the KLN 89 trainer, 2026-12-31: every number is shown
    it.each([100, -1])('%d V is a reading', volts => {
        const r = rig();
        r.volts.value = volts;
        r.tick();
        expect(r.monitor.voltage).toBe(volts);
    });

    // Source: a call of the design of 2026-12-31, section 3
    it.each([NaN, undefined])('%s, no number, counts as 0 V', value => {
        const r = rig();
        r.volts.value = value as number;
        r.tick();
        expect(r.monitor.voltage).toBe(0);
    });

    it('reads the voltage of the last tick', () => {
        const r = rig();
        r.volts.value = 28.5;
        r.tick();
        expect(r.monitor.voltage).toBe(28.5);
    });

    // Source: the KLN 89 trainer, 2026-12-31: 0 V is a reading, and a low one
    it('0 V between two low readings does not restart the delay', () => {
        const r = rig();
        r.volts.value = 9;
        r.tick();
        r.run(9);
        r.volts.value = 0;
        r.tick();
        r.volts.value = 9;
        r.run(5);
        expect(r.monitor.message.isConditionValid()).toBe(false);
        r.tick();
        expect(r.monitor.message.isConditionValid()).toBe(true);
    });

    // Source: a call of the design (session 16, section 7): the receiver's time stands still while the sim is paused
    it('counts the receiver\'s time: ticks in a clock that stands still do not advance the delay', () => {
        const r = rig();
        r.volts.value = 9;
        r.run(10);
        for (let i = 0; i < 100; i++) {
            r.monitor.tick();
        }
        expect(r.monitor.message.isConditionValid()).toBe(false);
        r.run(7);
        expect(r.monitor.message.isConditionValid()).toBe(true);
    });

    // Source: the configuration keys of the design (session 16, section 7): Input.BusVoltageAlert and Input.BusVoltageAlertDelay
    it('uses the configured alert voltage and delay: 24 V and 5 s post at 23 V after 6 s, never at 24 V', () => {
        const r = rig(24, 5);
        r.volts.value = 23;
        r.tick();
        r.run(5);
        expect(r.monitor.message.isConditionValid()).toBe(false);
        r.tick();
        expect(r.monitor.message.isConditionValid()).toBe(true);
        r.volts.value = 24;
        r.tick();
        expect(r.monitor.message.isConditionValid()).toBe(false);
        r.run(60);
        expect(r.monitor.message.isConditionValid()).toBe(false);
    });

    // Source: a call of the design (session 16, section 7): a power-off forgets the flag and the delay
    it('a power-off forgets the flag and the delay', () => {
        const r = rig();
        r.volts.value = 9;
        r.run(20);
        r.monitor.message.onPowerOff!();
        expect(r.monitor.message.isConditionValid()).toBe(false);
        r.run(10);
        expect(r.monitor.message.isConditionValid()).toBe(false);
        r.run(7);
        expect(r.monitor.message.isConditionValid()).toBe(true);
    });
});
