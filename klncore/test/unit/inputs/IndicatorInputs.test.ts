import {beforeEach, describe, expect, it} from 'vitest';
import {SimVarValueType} from '@microsoft/msfs-sdk';
import {IndicatorInputs} from '../../../src/inputs/IndicatorInputs';
import {AircraftInputPorts, SimVarInput} from '../../../src/inputs/InputPort';
import {InputSettings} from '../../../src/inputs/InputSettings';
import {coreSimEnv} from '../../../testing/sim/install';

interface Rig {
    inputs: IndicatorInputs;
    options: InputSettings;
    /** Set a flag to fail the port */
    failed: { obs: boolean; heading: boolean };
}

const HEADING = 'PLANE HEADING DEGREES GYRO';

function rig(input: Partial<InputSettings['input']> = {}): Rig {
    const failed = {obs: false, heading: false};
    const unused = new SimVarInput('unused');
    const ports: AircraftInputPorts = {
        grayCode: unused,
        rs232In: unused,
        airdata: unused,
        obs: new SimVarInput('OBS', () => failed.obs),
        heading: new SimVarInput('Heading', () => failed.heading),
        gpsDisplayed: new SimVarInput('GPS displayed'),
    };
    const options: InputSettings = {
        input: {
            altimeterInterfaced: false,
            airdata: {isInterfaced: false, baroSource: 0},
            obsSource: 1,
            headingInput: false,
            headingSimVar: HEADING,
            ...input,
        },
    };
    return {inputs: new IndicatorInputs(options, ports), options, failed};
}

function gpsDisplayed(displayed: boolean): void {
    coreSimEnv().sim.set('GPS DRIVES NAV1', SimVarValueType.Bool, displayed);
}

function setCourses(): void {
    coreSimEnv().sim.set('Nav OBS:1', SimVarValueType.Degree, 123);
    coreSimEnv().sim.set('Nav OBS:2', SimVarValueType.Degree, 321);
}

beforeEach(() => {
    coreSimEnv().sim.reset();
});

describe('IndicatorInputs', () => {
    describe('selected course', () => {
        it('reads Nav OBS:1 for source 1 while the GPS is displayed', () => {
            const r = rig({obsSource: 1});
            gpsDisplayed(true);
            setCourses();
            r.inputs.readIndicator();
            expect(Boolean(r.inputs.gpsIsNavSource)).toBe(true);
            expect(r.inputs.obsMag).toBe(123);
        });

        it('reads Nav OBS:2 for source 2', () => {
            const r = rig({obsSource: 2});
            gpsDisplayed(true);
            setCourses();
            r.inputs.readIndicator();
            expect(r.inputs.obsMag).toBe(321);
        });

        it('is null when the GPS is not displayed', () => {
            const r = rig({obsSource: 1});
            setCourses();
            gpsDisplayed(true);
            r.inputs.readIndicator();
            expect(r.inputs.obsMag).toBe(123);

            gpsDisplayed(false);
            r.inputs.readIndicator();
            expect(Boolean(r.inputs.gpsIsNavSource)).toBe(false);
            expect(r.inputs.obsMag).toBeNull();
        });

        it('is null with source 0', () => {
            const r = rig({obsSource: 0});
            gpsDisplayed(true);
            setCourses();
            r.inputs.readIndicator();
            expect(r.inputs.obsMag).toBeNull();
        });

        it('is null when the port does not receive', () => {
            const r = rig({obsSource: 1});
            gpsDisplayed(true);
            setCourses();
            r.failed.obs = true;
            r.inputs.readIndicator();
            expect(r.inputs.obsMag).toBeNull();
        });
    });

    describe('heading', () => {
        it('is null without the heading input', () => {
            const r = rig({headingInput: false});
            coreSimEnv().sim.set(HEADING, SimVarValueType.Degree, 90);
            expect(r.inputs.readHeading()).toBe(false);
            expect(r.inputs.headingGyro).toBeNull();
            expect(r.inputs.isHeadingAvailable()).toBe(false);
        });

        it('is read from the SimVar of the options with the heading input', () => {
            const r = rig({headingInput: true});
            coreSimEnv().sim.set(HEADING, SimVarValueType.Degree, 90);
            expect(r.inputs.readHeading()).toBe(true);
            expect(r.inputs.headingGyro).toBe(90);
            expect(r.inputs.isHeadingAvailable()).toBe(true);
        });

        it('is available from the construction on, before the first read', () => {
            coreSimEnv().sim.set(HEADING, SimVarValueType.Degree, 45);
            expect(rig({headingInput: true}).inputs.isHeadingAvailable()).toBe(true);
        });

        it('is null and unavailable while the port does not receive', () => {
            const r = rig({headingInput: true});
            coreSimEnv().sim.set(HEADING, SimVarValueType.Degree, 90);
            r.inputs.readHeading();
            r.failed.heading = true;
            expect(r.inputs.readHeading()).toBe(false);
            expect(r.inputs.headingGyro).toBeNull();
            expect(r.inputs.isHeadingAvailable()).toBe(false);
        });

        it('follows the heading input switched off at runtime', () => {
            const r = rig({headingInput: true});
            coreSimEnv().sim.set(HEADING, SimVarValueType.Degree, 90);
            r.inputs.readHeading();
            r.options.input.headingInput = false;
            r.inputs.readHeading();
            expect(r.inputs.headingGyro).toBeNull();
            expect(r.inputs.isHeadingAvailable()).toBe(false);
        });
    });
});
