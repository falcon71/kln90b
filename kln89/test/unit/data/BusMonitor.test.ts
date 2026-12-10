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
    /** One calculation tick, one second of the receiver's time after the last */
    tick(): void;
    /** Ticks of one second each */
    run(seconds: number): void;
}

function rig(alert: number = 10, delay: number = 15): Rig {
    const volts = {value: 28};
    const enabled = {value: true};
    const clock = {ms: 1_000_000};
    const settings = {input: {busVoltageSimVar: 'ELECTRICAL MAIN BUS VOLTAGE', busVoltageAlert: alert, busVoltageAlertDelay: delay}};
    const interconnect = {power: {read: () => volts.value}};
    const monitor = new BusMonitor(settings as any, interconnect as any, {get: () => enabled.value} as any, () => clock.ms);
    const tick = () => {
        clock.ms += 1000;
        monitor.tick();
    };
    return {
        monitor, volts, enabled, tick, run: seconds => {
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

    // Source: the maintainer's ruling of 2026-12-09 (design of session 16, section 7): 0 V is no reading
    it('0 V is invalid: voltage null and never a message', () => {
        const r = rig();
        r.volts.value = 0;
        r.run(600);
        expect(r.monitor.voltage).toBeNull();
        expect(r.monitor.message.isConditionValid()).toBe(false);
    });

    // Source: a call of the design (session 16, section 7): the page has four digits
    it('a reading above 99.9 V is null', () => {
        const r = rig();
        r.volts.value = 99.9;
        r.tick();
        expect(r.monitor.voltage).toBe(99.9);
        r.volts.value = 100;
        r.tick();
        expect(r.monitor.voltage).toBeNull();
    });

    it('reads the voltage of the last tick', () => {
        const r = rig();
        r.volts.value = 28.5;
        r.tick();
        expect(r.monitor.voltage).toBe(28.5);
    });

    // Source: a call of the design (session 16, section 7)
    it('an invalid reading restarts the delay', () => {
        const r = rig();
        r.volts.value = 9;
        r.run(10);
        r.volts.value = 0;
        r.run(1);
        r.volts.value = 9;
        r.run(10);
        expect(r.monitor.message.isConditionValid()).toBe(false);
        r.run(7);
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
