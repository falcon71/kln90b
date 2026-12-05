import {beforeEach, describe, expect, it} from 'vitest';
import {DefaultUserSettingManager, EventBus, SimVarValueType, UserSettingManager} from '@microsoft/msfs-sdk';
import {Airdata} from '../../../src/inputs/Airdata';
import {AircraftInputPorts, SimVarInput} from '../../../src/inputs/InputPort';
import {InputSettings} from '../../../src/inputs/InputSettings';
import {CoreUserSettingsTypes} from '../../../src/settings/CoreUserSettings';
import {coreSimEnv} from '../../../testing/sim/install';

interface Rig {
    airdata: Airdata;
    settings: UserSettingManager<CoreUserSettingsTypes>;
    /** Set a flag to fail the port */
    failed: { grayCode: boolean; rs232In: boolean; airdata: boolean };
}

function rig(input: Partial<InputSettings['input']> = {}, barosetting = 29.92): Rig {
    const failed = {grayCode: false, rs232In: false, airdata: false};
    const unused = new SimVarInput('unused');
    const ports: AircraftInputPorts = {
        grayCode: new SimVarInput('Gray code', () => failed.grayCode),
        rs232In: new SimVarInput('RS-232 IN', () => failed.rs232In),
        airdata: new SimVarInput('Air data', () => failed.airdata),
        obs: unused,
        heading: unused,
        gpsDisplayed: unused,
    };
    const options: InputSettings = {
        input: {
            altimeterInterfaced: false,
            airdata: {isInterfaced: false, baroSource: 0},
            obsSource: 0,
            headingInput: false,
            headingSimVar: 'PLANE HEADING DEGREES GYRO',
            ...input,
        },
    };
    const settings = new DefaultUserSettingManager<CoreUserSettingsTypes>(new EventBus(), [
        {name: 'powercycles', defaultValue: 0},
        {name: 'barosetting', defaultValue: barosetting},
    ]);
    return {airdata: new Airdata(settings, options, ports), settings, failed};
}

beforeEach(() => {
    coreSimEnv().sim.reset();
});

describe('Airdata', () => {
    describe('gray code altimeter', () => {
        it('rounds the pressure altitude to 100 ft', () => {
            const r = rig({altimeterInterfaced: true});
            coreSimEnv().sim.set('PRESSURE ALTITUDE', SimVarValueType.Feet, 4949);
            r.airdata.tick();
            expect(r.airdata.pressureAltitude).toBe(4900);

            coreSimEnv().sim.set('PRESSURE ALTITUDE', SimVarValueType.Feet, 4951);
            r.airdata.tick();
            expect(r.airdata.pressureAltitude).toBe(5000);
        });

        it('is null when the port does not receive', () => {
            const r = rig({altimeterInterfaced: true});
            coreSimEnv().sim.set('PRESSURE ALTITUDE', SimVarValueType.Feet, 5000);
            r.airdata.tick();
            expect(r.airdata.pressureAltitude).toBe(5000);

            r.failed.grayCode = true;
            r.airdata.tick();
            expect(r.airdata.pressureAltitude).toBeNull();
        });
    });

    it('leaves the pressure altitude null without an altimeter and without air data', () => {
        const r = rig();
        coreSimEnv().sim.set('PRESSURE ALTITUDE', SimVarValueType.Feet, 5000);
        r.airdata.tick();
        expect(r.airdata.pressureAltitude).toBeNull();
        expect(r.airdata.getIndicatedAlt()).toBeNull();
    });

    it('reads the pressure altitude, the speeds and the temperatures from an air data computer', () => {
        const r = rig({airdata: {isInterfaced: true, baroSource: 0}});
        const sim = coreSimEnv().sim;
        sim.set('PRESSURE ALTITUDE', SimVarValueType.Feet, 4949);
        sim.set('AIRSPEED TRUE', SimVarValueType.Knots, 120);
        sim.set('AIRSPEED MACH', SimVarValueType.Mach, 0.25);
        sim.set('AMBIENT TEMPERATURE', SimVarValueType.Celsius, 7);
        sim.set('TOTAL AIR TEMPERATURE', SimVarValueType.Celsius, 9);
        r.airdata.tick();
        expect(r.airdata.pressureAltitude).toBe(4949);
        expect(r.airdata.tas).toBe(120);
        expect(r.airdata.mach).toBe(0.25);
        expect(r.airdata.sat).toBe(7);
        expect(r.airdata.tat).toBe(9);

        r.failed.airdata = true;
        r.airdata.tick();
        expect(r.airdata.pressureAltitude).toBeNull();
        expect(r.airdata.tas).toBeNull();
        expect(r.airdata.mach).toBeNull();
        expect(r.airdata.sat).toBeNull();
        expect(r.airdata.tat).toBeNull();
    });

    it('reads the barometer from the RS-232 input of the chosen source, and keeps it while the port fails', () => {
        const r = rig({airdata: {isInterfaced: true, baroSource: 2}});
        const sim = coreSimEnv().sim;
        sim.set('KOHLSMAN SETTING HG:1', SimVarValueType.InHG, 29.5);
        sim.set('KOHLSMAN SETTING HG:2', SimVarValueType.InHG, 30.12);
        r.airdata.tick();
        expect(r.airdata.barometer).toBeCloseTo(30.12, 4);

        r.failed.rs232In = true;
        sim.set('KOHLSMAN SETTING HG:2', SimVarValueType.InHG, 28.8);
        r.airdata.tick();
        expect(r.airdata.barometer).toBeCloseTo(30.12, 4);
    });

    describe('indicated altitude', () => {
        it('at 29.92 inHg is the pressure altitude, less the 1.2 ft of the formula against 29.92126', () => {
            const r = rig({altimeterInterfaced: true});
            coreSimEnv().sim.set('PRESSURE ALTITUDE', SimVarValueType.Feet, 5000);
            r.airdata.tick();
            expect(r.airdata.getIndicatedAlt()).toBeCloseTo(4998.8, 1);
        });

        it('at 30.92 inHg is 911.4 ft above the pressure altitude', () => {
            const r = rig({altimeterInterfaced: true}, 30.92);
            coreSimEnv().sim.set('PRESSURE ALTITUDE', SimVarValueType.Feet, 5000);
            r.airdata.tick();
            expect(r.airdata.getIndicatedAlt()).toBeCloseTo(5911.4, 1);
        });
    });

    describe('barosetting', () => {
        it('starts with the stored value', () => {
            expect(rig({}, 30.01).airdata.barometer).toBe(30.01);
        });

        it('is written back by the tick', () => {
            const r = rig();
            r.airdata.barometer = 29.5;
            r.airdata.tick();
            expect(r.settings.getSetting('barosetting').get()).toBe(29.5);
        });
    });
});
