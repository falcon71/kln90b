// @vitest-environment happy-dom
/// <reference types="node" />
import {readFileSync} from 'node:fs';
import {beforeEach, describe, expect, it} from 'vitest';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {Approval, hasAltitudeInput, INSTRUMENT_NAME, isBaroTransmitted, KLN89BPlaneSettings, KLN89BPlaneSettingsParser} from '../../../src/settings/KLN89BPlaneSettings';
import {saveKey} from '../../../src/settings/KLN89BUserSettings';
import {DEFAULT_LVARS} from '../../../src/LVars';

/** A panel.xml document with one instrument of the given name and the given keys (XML text) */
function panelXml(name: string, keys: string): Document {
    return new DOMParser().parseFromString(`<PlaneHTMLConfig><Instrument><Name>${name}</Name>${keys}</Instrument></PlaneHTMLConfig>`, 'text/xml');
}

describe('KLN89BPlaneSettingsParser', () => {
    beforeEach(() => {
        coreSimEnv().sim.reset();
    });

    it('names its own instrument, not a borrowed one', () => {
        expect(INSTRUMENT_NAME).toBe('KLN89');
    });

    it('gives every key its default, and no problem, for a missing document and for an instrument without keys', () => {
        const parser = new KLN89BPlaneSettingsParser();
        const defaults = {
            approval: Approval.Approach,
            lvars: DEFAULT_LVARS,
            flightPlannerId: 'kln89',
            input: {
                altimeterInterfaced: true,
                obsSource: 1,
                airdata: {isInterfaced: false, baroSource: 0},
                headingInput: false,
                headingConfigured: false,
                headingSimVar: 'PLANE HEADING DEGREES GYRO',
                fuelComputer: {isInterfaced: false, unit: 'GAL', type: 'Avgas', fobTransmitted: true, fuelUsedTransmitted: true, fullFuel: null},
                busVoltageSimVar: 'ELECTRICAL MAIN BUS VOLTAGE',
                busVoltageAlert: 10,
                busVoltageAlertDelay: 15,
                electricitySimVar: '',
                emergencyBattery: {electricitySimVar: '', useBelowVoltage: 10.2},
                externalSwitches: {legObsSwitchInstalled: false},
            },
            output: {
                writeGPSSimVars: true, altitudeAlertEnabled: false, obsTarget: 0,
                externalAnnunciators: {msgInstalled: false, wptInstalled: false, armInstalled: false, actvInstalled: false},
            },
        };
        expect(parser.parsePlaneSettings(null)).toEqual(defaults);
        expect(parser.problems).toEqual([]);
        expect(parser.parsePlaneSettings(panelXml('KLN89', ''))).toEqual(defaults);
        expect(parser.problems).toEqual([]);
    });

    it('reads Output.WriteGPSSimVars, true by default as on the KLN 90B', () => {
        const parser = new KLN89BPlaneSettingsParser();
        expect(parser.parsePlaneSettings(panelXml('KLN89', '<Output><WriteGPSSimVars>false</WriteGPSSimVars></Output>')).output.writeGPSSimVars).toBe(false);
        expect(parser.parsePlaneSettings(panelXml('KLN89', '<Output><WriteGPSSimVars>true</WriteGPSSimVars></Output>')).output.writeGPSSimVars).toBe(true);
        expect(parser.problems).toEqual([]);
    });

    it('reads Output.AltitudeAlertEnabled, false by default as on the KLN 90B', () => {
        const parser = new KLN89BPlaneSettingsParser();
        expect(parser.parsePlaneSettings(panelXml('KLN89', '')).output.altitudeAlertEnabled).toBe(false);
        expect(parser.parsePlaneSettings(panelXml('KLN89', '<Output><AltitudeAlertEnabled>true</AltitudeAlertEnabled></Output>')).output.altitudeAlertEnabled).toBe(true);
        expect(parser.parsePlaneSettings(panelXml('KLN89', '<Output><AltitudeAlertEnabled>false</AltitudeAlertEnabled></Output>')).output.altitudeAlertEnabled).toBe(false);
        expect(parser.problems).toEqual([]);
    });

    it('reads Input.ElectricitySimVar trimmed, empty by default', () => {
        const parser = new KLN89BPlaneSettingsParser();
        // A pretty-printed element ends in whitespace, which would hide the index
        expect(parser.parsePlaneSettings(panelXml('KLN89', '<Input><ElectricitySimVar>  ELECTRICAL MAIN BUS VOLTAGE:1 \n</ElectricitySimVar></Input>')).input.electricitySimVar)
            .toBe('ELECTRICAL MAIN BUS VOLTAGE:1');
        expect(parser.parsePlaneSettings(panelXml('KLN89', '')).input.electricitySimVar).toBe('');
        expect(parser.problems).toEqual([]);
    });

    it('seeds the index override with the index of Input.ElectricitySimVar, as a number', () => {
        new KLN89BPlaneSettingsParser().parsePlaneSettings(panelXml('KLN89', '<Input><ElectricitySimVar>ELECTRICAL MAIN BUS VOLTAGE:1</ElectricitySimVar></Input>'));
        expect(coreSimEnv().sim.lastWrite(DEFAULT_LVARS.ELECTRICITY_INDEX)!.value).toBe(1);
    });

    it('writes no index override for a name without an index, nor without the key', () => {
        const parser = new KLN89BPlaneSettingsParser();
        parser.parsePlaneSettings(panelXml('KLN89', '<Input><ElectricitySimVar>L:MY_AVIONICS_BUS</ElectricitySimVar></Input>'));
        parser.parsePlaneSettings(panelXml('KLN89', ''));
        expect(coreSimEnv().sim.lastWrite(DEFAULT_LVARS.ELECTRICITY_INDEX)).toBeUndefined();
    });

    it('seeds the overrides of the course source and the GPS SimVars with Input.ObsSource and Output.WriteGPSSimVars', () => {
        const parser = new KLN89BPlaneSettingsParser();
        parser.parsePlaneSettings(panelXml('KLN89', '<Input><ObsSource>2</ObsSource></Input><Output><WriteGPSSimVars>false</WriteGPSSimVars></Output>'));
        expect(coreSimEnv().sim.lastWrite(DEFAULT_LVARS.OBS_SOURCE)!.value).toBe(2);
        expect(coreSimEnv().sim.get(DEFAULT_LVARS.GPS_SIMVARS, 'bool')).toBe(0);
        coreSimEnv().sim.reset(); // Another aircraft
        parser.parsePlaneSettings(panelXml('KLN89', '<Input><ObsSource>0</ObsSource></Input>'));
        expect(coreSimEnv().sim.get(DEFAULT_LVARS.OBS_SOURCE, 'number')).toBe(0);
        expect(coreSimEnv().sim.lastWrite(DEFAULT_LVARS.GPS_SIMVARS)!.value).toBe(1);
        // The defaults are seeded too
        parser.parsePlaneSettings(null);
        expect(coreSimEnv().sim.lastWrite(DEFAULT_LVARS.OBS_SOURCE)!.value).toBe(1);
        expect(coreSimEnv().sim.lastWrite(DEFAULT_LVARS.GPS_SIMVARS)!.value).toBe(1);
    });

    it('reads Approval: VFR, EnRoute and Approach', () => {
        const parser = new KLN89BPlaneSettingsParser();
        expect(parser.parsePlaneSettings(panelXml('KLN89', '<Approval>VFR</Approval>')).approval).toBe(Approval.VFR);
        expect(parser.parsePlaneSettings(panelXml('KLN89', '<Approval>EnRoute</Approval>')).approval).toBe(Approval.EnRoute);
        expect(parser.parsePlaneSettings(panelXml('KLN89', '<Approval>Approach</Approval>')).approval).toBe(Approval.Approach);
        expect(parser.problems).toEqual([]);
    });

    it('gives a problem line and the default for an invalid Approval', () => {
        const parser = new KLN89BPlaneSettingsParser();
        expect(parser.parsePlaneSettings(panelXml('KLN89', '<Approval>IFR</Approval>')).approval).toBe(Approval.Approach);
        expect(parser.problems).toEqual(['Approval: "IFR" is not one of VFR, EnRoute, Approach. The default Approach is used.']);
    });

    it('reads Input.AltimeterInterfaced as a boolean', () => {
        const parser = new KLN89BPlaneSettingsParser();
        expect(parser.parsePlaneSettings(panelXml('KLN89', '<Input><AltimeterInterfaced>false</AltimeterInterfaced></Input>')).input.altimeterInterfaced).toBe(false);
        expect(parser.parsePlaneSettings(panelXml('KLN89', '<Input><AltimeterInterfaced>true</AltimeterInterfaced></Input>')).input.altimeterInterfaced).toBe(true);
        expect(parser.problems).toEqual([]);
        expect(parser.parsePlaneSettings(panelXml('KLN89', '<Input><AltimeterInterfaced>yes</AltimeterInterfaced></Input>')).input.altimeterInterfaced).toBe(true);
        expect(parser.problems).toEqual(['Input.AltimeterInterfaced: "yes" is not true or false. The default true is used.']);
    });

    it('reads Input.ObsSource as 0, 1 or 2', () => {
        const parser = new KLN89BPlaneSettingsParser();
        for (const source of [0, 1, 2]) {
            coreSimEnv().sim.reset(); // Another aircraft: the parser keeps an override that is set (#706)
            expect(parser.parsePlaneSettings(panelXml('KLN89', `<Input><ObsSource>${source}</ObsSource></Input>`)).input.obsSource).toBe(source);
        }
        expect(parser.problems).toEqual([]);
        coreSimEnv().sim.reset();
        expect(parser.parsePlaneSettings(panelXml('KLN89', '<Input><ObsSource>3</ObsSource></Input>')).input.obsSource).toBe(1);
        expect(parser.problems).toEqual(['Input.ObsSource: "3" is not one of 0, 1, 2. The default 1 is used.']);
    });

    it('does not read the keys of an instrument named KLN90B, and reads those of KLN89', () => {
        const keys = '<Approval>VFR</Approval><Input><AltimeterInterfaced>false</AltimeterInterfaced><ObsSource>2</ObsSource></Input>';
        const parser = new KLN89BPlaneSettingsParser();
        const other = parser.parsePlaneSettings(panelXml('KLN90B', keys));
        expect(other.approval).toBe(Approval.Approach);
        expect(other.input.altimeterInterfaced).toBe(true);
        expect(other.input.obsSource).toBe(1);
        coreSimEnv().sim.reset(); // Another aircraft: the parser keeps an override that is set (#706)
        const own = parser.parsePlaneSettings(panelXml('KLN89', keys));
        expect(own.approval).toBe(Approval.VFR);
        expect(own.input.altimeterInterfaced).toBe(false);
        expect(own.input.obsSource).toBe(2);
    });

    it('forgets the problems of an earlier parse', () => {
        const parser = new KLN89BPlaneSettingsParser();
        parser.parsePlaneSettings(panelXml('KLN89', '<Approval>x</Approval>'));
        expect(parser.problems).toHaveLength(1);
        parser.parsePlaneSettings(panelXml('KLN89', ''));
        expect(parser.problems).toEqual([]);
    });
});

/** The problem of a fuel computer that sends neither the fuel on board nor the fuel used (#619) */
const NO_FUEL_USED_PROBLEM = 'Input.FuelComputer.FuelUsedTransmitted: a fuel computer that sends no fuel on board (FOBTransmitted false) sends format D, which always carries the fuel used. The entered fuel on board is not counted down.';

describe('KLN89BPlaneSettingsParser, the keys of session 16', () => {
    // Characterization of the parser's rules, design 13: the defaults are the IM's (2-62 to 2-64), the rest are calls
    const parse = (keys: string) => {
        const parser = new KLN89BPlaneSettingsParser();
        const settings = parser.parsePlaneSettings(panelXml('KLN89', `<Input>${keys}</Input>`));
        return {settings, problems: parser.problems};
    };

    beforeEach(() => {
        coreSimEnv().sim.reset();
    });

    it('reads every key', () => {
        const {settings, problems} = parse('<FuelComputer><IsInterfaced>true</IsInterfaced><Unit>KG</Unit><Type>JetA1</Type>'
            + '<FOBTransmitted>false</FOBTransmitted><FuelUsedTransmitted>false</FuelUsedTransmitted><FullFuel>120</FullFuel></FuelComputer>'
            + '<Airdata><IsInterfaced>true</IsInterfaced><BaroSource>1</BaroSource></Airdata><HeadingInput>true</HeadingInput>'
            + '<BusVoltageSimVar>\n  ELECTRICAL AVIONICS BUS VOLTAGE:2 </BusVoltageSimVar><BusVoltageAlert>24.5</BusVoltageAlert><BusVoltageAlertDelay>5</BusVoltageAlertDelay>');
        expect(problems).toEqual([NO_FUEL_USED_PROBLEM]);
        expect(settings.input.fuelComputer).toEqual({isInterfaced: true, unit: 'KG', type: 'JetA1', fobTransmitted: false, fuelUsedTransmitted: false, fullFuel: 120});
        expect(settings.input.airdata).toEqual({isInterfaced: true, baroSource: 1});
        expect(settings.input.headingInput).toBe(true);
        expect(settings.input.headingConfigured).toBe(true);
        expect(settings.input.headingSimVar).toBe('PLANE HEADING DEGREES GYRO');
        expect(settings.input.busVoltageSimVar).toBe('ELECTRICAL AVIONICS BUS VOLTAGE:2');
        expect(settings.input.busVoltageAlert).toBe(24.5);
        expect(settings.input.busVoltageAlertDelay).toBe(5);
    });

    it('takes a SimVar name for the heading, with the air data computer', () => {
        const {settings, problems} = parse('<Airdata><IsInterfaced>true</IsInterfaced></Airdata><HeadingInput>HEADING INDICATOR</HeadingInput>');
        expect(problems).toEqual([]);
        expect(settings.input.headingSimVar).toBe('HEADING INDICATOR');
    });

    it('HeadingInput without the air data computer is a problem and stays off', () => {
        const {settings, problems} = parse('<HeadingInput>true</HeadingInput>');
        expect(settings.input.headingInput).toBe(false);
        expect(settings.input.headingConfigured).toBe(false);
        expect(problems).toHaveLength(1);
        expect(problems[0]).toContain('Input.HeadingInput');
    });

    it('seeds L:KLN90B_HeadingInput with the live flag', () => {
        parse('<Airdata><IsInterfaced>true</IsInterfaced></Airdata><HeadingInput>true</HeadingInput>');
        expect(coreSimEnv().sim.lastWrite(DEFAULT_LVARS.HEADING_INPUT)!.value).toBe(1);
        coreSimEnv().sim.reset();
        parse('<HeadingInput>true</HeadingInput>'); // Without the air data computer
        expect(coreSimEnv().sim.get(DEFAULT_LVARS.HEADING_INPUT, 'bool')).toBe(0);
    });

    // The KLN 90B's #706: an EFIS that sets an override while the unit starts often comes first
    it('keeps the overrides that are already set, and starts with them (#706)', () => {
        const sim = coreSimEnv().sim;
        sim.set(DEFAULT_LVARS.OBS_SOURCE, 'number', 2);
        sim.set(DEFAULT_LVARS.GPS_SIMVARS, 'bool', 1);
        sim.set(DEFAULT_LVARS.ELECTRICITY_INDEX, 'number', 5);

        const settings = new KLN89BPlaneSettingsParser().parsePlaneSettings(panelXml('KLN89',
            '<Input><ObsSource>1</ObsSource><ElectricitySimVar>CIRCUIT ON:3</ElectricitySimVar></Input><Output><WriteGPSSimVars>false</WriteGPSSimVars></Output>'));

        expect(sim.get(DEFAULT_LVARS.OBS_SOURCE, 'number')).toBe(2);
        expect(sim.get(DEFAULT_LVARS.GPS_SIMVARS, 'bool')).toBe(1);
        expect(sim.get(DEFAULT_LVARS.ELECTRICITY_INDEX, 'number')).toBe(5);
        expect(settings.input.obsSource).toBe(2);
        expect(settings.output.writeGPSSimVars).toBe(true);
    });

    it('leaves the heading off without the air data computer, and L:KLN90B_HeadingInput to the EFIS that has set it (#706)', () => {
        coreSimEnv().sim.set(DEFAULT_LVARS.HEADING_INPUT, 'bool', 1);

        const {settings} = parse('<HeadingInput>true</HeadingInput>');

        expect(settings.input.headingInput).toBe(false);
        expect(coreSimEnv().sim.get(DEFAULT_LVARS.HEADING_INPUT, 'bool')).toBe(1);
    });

    it('fuel keys without IsInterfaced are a problem (a call of the KLN 89, design 13)', () => {
        const {problems} = parse('<FuelComputer><Unit>KG</Unit><FullFuel>100</FullFuel></FuelComputer>');
        expect(problems).toEqual([
            'Input.FuelComputer.Unit: a key of the fuel computer without Input.FuelComputer.IsInterfaced true. The fuel computer is off.',
            'Input.FuelComputer.FullFuel: a key of the fuel computer without Input.FuelComputer.IsInterfaced true. The fuel computer is off.',
        ]);
    });

    // #619, IM A-1 to A-7: only format D leaves out the fuel on board, and it always carries the fuel used. The
    // combination is reported, but both values are kept as configured
    const fuelSent = (fob: boolean, fuelUsed: boolean, interfaced: boolean) => parse(`<FuelComputer><IsInterfaced>${interfaced}</IsInterfaced>`
        + `<FOBTransmitted>${fob}</FOBTransmitted><FuelUsedTransmitted>${fuelUsed}</FuelUsedTransmitted></FuelComputer>`);

    it('a fuel computer that sends neither fuel on board nor fuel used is a problem, and both values stay (#619)', () => {
        const {settings, problems} = fuelSent(false, false, true);
        expect(problems).toEqual([NO_FUEL_USED_PROBLEM]);
        expect(settings.input.fuelComputer).toEqual({isInterfaced: true, unit: 'GAL', type: 'Avgas', fobTransmitted: false, fuelUsedTransmitted: false, fullFuel: null});
    });

    it('a fuel computer that sends the fuel on board or the fuel used is no problem (#619)', () => {
        expect(fuelSent(false, true, true).problems).toEqual([]);
        expect(fuelSent(true, false, true).problems).toEqual([]);
        expect(fuelSent(true, true, true).problems).toEqual([]);
    });

    it('without a fuel computer only the two keys themselves are reported, not their combination (#619)', () => {
        expect(fuelSent(false, false, false).problems).toEqual([
            'Input.FuelComputer.FOBTransmitted: a key of the fuel computer without Input.FuelComputer.IsInterfaced true. The fuel computer is off.',
            'Input.FuelComputer.FuelUsedTransmitted: a key of the fuel computer without Input.FuelComputer.IsInterfaced true. The fuel computer is off.',
        ]);
    });

    it('BaroSource without the air data computer is a problem, and the value stays as parsed (a call of the KLN 89, design 13)', () => {
        const {settings, problems} = parse('<Airdata><BaroSource>1</BaroSource></Airdata>');
        expect(problems).toHaveLength(1);
        expect(problems[0]).toContain('Input.Airdata.BaroSource');
        expect(settings.input.airdata).toEqual({isInterfaced: false, baroSource: 1});
        expect(parse('<Airdata><IsInterfaced>true</IsInterfaced><BaroSource>1</BaroSource></Airdata>').problems).toEqual([]);
    });

    // ALT 1, the Self Test page and Press ALT To Set Baro (5-10) take the barometer as sent only with the computer itself
    it('hasAltitudeInput: an encoding altimeter or an air data computer is enough (#617)', () => {
        const input = (altimeter: boolean, airdata: boolean) =>
            parse(`<AltimeterInterfaced>${altimeter}</AltimeterInterfaced><Airdata><IsInterfaced>${airdata}</IsInterfaced></Airdata>`).settings;
        expect(hasAltitudeInput(input(false, false))).toBe(false);
        expect(hasAltitudeInput(input(true, false))).toBe(true);
        expect(hasAltitudeInput(input(false, true))).toBe(true);
        expect(hasAltitudeInput(input(true, true))).toBe(true);
    });

    it('isBaroTransmitted: a BaroSource without the air data computer sends no barometer (a call of the KLN 89, design 13)', () => {
        expect(isBaroTransmitted(parse('<Airdata><BaroSource>1</BaroSource></Airdata>').settings)).toBe(false);
        expect(isBaroTransmitted(parse('<Airdata><IsInterfaced>true</IsInterfaced><BaroSource>1</BaroSource></Airdata>').settings)).toBe(true);
        expect(isBaroTransmitted(parse('<Airdata><IsInterfaced>true</IsInterfaced><BaroSource>0</BaroSource></Airdata>').settings)).toBe(false);
    });

    it.each(['', ' \n '])('rejects the empty BusVoltageSimVar %j to its default (#630)', text => {
        const {settings, problems} = parse(`<BusVoltageSimVar>${text}</BusVoltageSimVar>`);
        expect(settings.input.busVoltageSimVar).toBe('ELECTRICAL MAIN BUS VOLTAGE');
        expect(problems).toEqual(['Input.BusVoltageSimVar: "" is not a SimVar. The default ELECTRICAL MAIN BUS VOLTAGE is used.']);
    });

    // Empty means that no SimVar is configured, so it is no problem there
    it.each(['', ' \n '])('takes the empty ElectricitySimVar %j without a problem (#630)', text => {
        const {settings, problems} = parse(`<ElectricitySimVar>${text}</ElectricitySimVar>`);
        expect(settings.input.electricitySimVar).toBe('');
        expect(problems).toEqual([]);
    });

    it('BusVoltageAlert 40 and Delay 120 are rejected to their defaults', () => {
        const {settings, problems} = parse('<BusVoltageAlert>40</BusVoltageAlert><BusVoltageAlertDelay>120</BusVoltageAlertDelay>');
        expect(settings.input.busVoltageAlert).toBe(10);
        expect(settings.input.busVoltageAlertDelay).toBe(15);
        expect(problems).toEqual([
            'Input.BusVoltageAlert: "40" is not a number from 0 to 33. The default 10 is used.',
            'Input.BusVoltageAlertDelay: "120" is not a whole number from 0 to 99. The default 15 is used.',
        ]);
    });

    it('BusVoltageAlertDelay is whole seconds: 7.5 is a problem and the default 15 (IM 2-64)', () => {
        const {settings, problems} = parse('<BusVoltageAlert>24.5</BusVoltageAlert><BusVoltageAlertDelay>7.5</BusVoltageAlertDelay>');
        expect(settings.input.busVoltageAlert).toBe(24.5);
        expect(settings.input.busVoltageAlertDelay).toBe(15);
        expect(problems).toEqual(['Input.BusVoltageAlertDelay: "7.5" is not a whole number from 0 to 99. The default 15 is used.']);
    });

    it('rejects a bus alert that is not a number, and keeps the limits 0, 33 and 99', () => {
        for (const bad of ['abc', '', '0x10', '1e1']) {
            const result = parse(`<BusVoltageAlert>${bad}</BusVoltageAlert>`);
            expect(result.problems).toHaveLength(1);
            expect(result.settings.input.busVoltageAlert).toBe(10);
        }
        const edge = parse('<BusVoltageAlert>33</BusVoltageAlert><BusVoltageAlertDelay>99</BusVoltageAlertDelay>');
        expect(edge.problems).toEqual([]);
        expect(edge.settings.input.busVoltageAlert).toBe(33);
        expect(edge.settings.input.busVoltageAlertDelay).toBe(99);
        expect(parse('<BusVoltageAlert>0</BusVoltageAlert>').settings.input.busVoltageAlert).toBe(0);
    });

    it('FullFuel is a whole number from 0 to 9999, else a problem and null', () => {
        const fuel = (v: string) => parse(`<FuelComputer><IsInterfaced>true</IsInterfaced><FullFuel>${v}</FullFuel></FuelComputer>`);
        expect(fuel('9999').settings.input.fuelComputer.fullFuel).toBe(9999);
        expect(fuel('0').settings.input.fuelComputer.fullFuel).toBe(0);
        for (const bad of ['10000', '12.5', '-1', 'x', '']) {
            const result = fuel(bad);
            expect(result.settings.input.fuelComputer.fullFuel).toBeNull();
            // #631: null stands for the aircraft's capacity, which the line names
            expect(result.problems).toEqual([`Input.FuelComputer.FullFuel: "${bad}" is not a whole number from 0 to 9999. The aircraft's fuel capacity is used.`]);
        }
    });
});

// #710: the lamps' keys, which the failure simulation will need and nothing uses yet; #711: the emergency battery's
describe('the keys of the remote lamps (#710) and of the emergency battery (#711)', () => {
    beforeEach(() => coreSimEnv().sim.reset());

    const parse = (keys: string) => {
        const parser = new KLN89BPlaneSettingsParser();
        const settings = parser.parsePlaneSettings(panelXml('KLN89', keys));
        return {settings, problems: parser.problems};
    };

    const NO_LAMP = {msgInstalled: false, wptInstalled: false, armInstalled: false, actvInstalled: false};
    const lamps = (keys: string, approval = '') => parse(`${approval}<Output><ExternalAnnunciators>${keys}</ExternalAnnunciators></Output>`);

    it.each([
        ['MsgInstalled', {...NO_LAMP, msgInstalled: true}],
        ['WptInstalled', {...NO_LAMP, wptInstalled: true}],
        ['ArmInstalled', {...NO_LAMP, armInstalled: true}],
        ['ActvInstalled', {...NO_LAMP, actvInstalled: true}],
    ])('reads Output.ExternalAnnunciators.%s for its own lamp alone', (key, expected) => {
        const {settings, problems} = lamps(`<${key}>true</${key}>`);
        expect(settings.output.externalAnnunciators).toEqual(expected);
        expect(problems).toEqual([]);
        expect(lamps(`<${key}>yes</${key}>`).problems).toEqual([`Output.ExternalAnnunciators.${key}: "yes" is not true or false. The default false is used.`]);
    });

    // The KLN 90B drops a lamp on a strapped pin; the KLN 89 has no straps, and its self test lights every lamp
    it.each(['VFR', 'EnRoute', 'Approach'])('takes the ARM and ACTV lamps with Approval %s', approval => {
        const {settings, problems} = lamps('<ArmInstalled>true</ArmInstalled><ActvInstalled>true</ActvInstalled>', `<Approval>${approval}</Approval>`);
        expect(settings.output.externalAnnunciators).toEqual({...NO_LAMP, armInstalled: true, actvInstalled: true});
        expect(problems).toEqual([]);
    });

    const battery = (keys: string) => parse(`<Input><ElectricitySimVar>CIRCUIT ON:1</ElectricitySimVar><EmergencyBattery>${keys}</EmergencyBattery></Input>`);

    it('reads the SimVar of the emergency battery trimmed, with the voltage of the unit\'s program as the default', () => {
        const {settings, problems} = battery('<ElectricitySimVar>  CIRCUIT ON:12 \n</ElectricitySimVar>');
        expect(settings.input.emergencyBattery).toEqual({electricitySimVar: 'CIRCUIT ON:12', useBelowVoltage: 10.2});
        expect(problems).toEqual([]);
    });

    it.each(['', '<ElectricitySimVar></ElectricitySimVar>', '<ElectricitySimVar/>', '<ElectricitySimVar> \n </ElectricitySimVar>'])('%j is no emergency battery and no problem', keys => {
        const {settings, problems} = battery(keys);
        expect(settings.input.emergencyBattery.electricitySimVar).toBe('');
        expect(problems).toEqual([]);
    });

    it('UseBelowVoltage is a number from 0 to 33, else a problem and the default (IM 2-63)', () => {
        const voltage = (v: string) => battery(`<ElectricitySimVar>CIRCUIT ON:12</ElectricitySimVar><UseBelowVoltage>${v}</UseBelowVoltage>`);
        for (const [text, value] of [['0', 0], ['24.5', 24.5], ['33', 33]] as const) {
            expect(voltage(text).settings.input.emergencyBattery.useBelowVoltage).toBe(value);
            expect(voltage(text).problems).toEqual([]);
        }
        for (const bad of ['33.1', '-1', 'x', '']) {
            const result = voltage(bad);
            expect(result.settings.input.emergencyBattery.useBelowVoltage).toBe(10.2);
            expect(result.problems).toEqual([`Input.EmergencyBattery.UseBelowVoltage: "${bad}" is not a number from 0 to 33. The default 10.2 is used.`]);
        }
    });

    it.each(['', '<ElectricitySimVar> </ElectricitySimVar>'])('UseBelowVoltage without the battery is a problem (%j)', keys => {
        expect(battery(`${keys}<UseBelowVoltage>12</UseBelowVoltage>`).problems).toEqual([
            'Input.EmergencyBattery.UseBelowVoltage: a key of the emergency battery without Input.EmergencyBattery.ElectricitySimVar. The aircraft has no emergency battery.',
        ]);
    });

    // Source: a call of the design of 2026-12-31 (#711, section 6): without the main key the unit's circuit is always on
    it.each(['', '<UseBelowVoltage>12</UseBelowVoltage>'])('a battery without Input.ElectricitySimVar is a problem and no battery (%j)', keys => {
        const {settings, problems} = parse(`<Input><EmergencyBattery><ElectricitySimVar>CIRCUIT ON:12</ElectricitySimVar>${keys}</EmergencyBattery></Input>`);
        expect(settings.input.emergencyBattery.electricitySimVar).toBe('');
        expect(problems).toEqual([
            'Input.EmergencyBattery.ElectricitySimVar: an emergency battery without Input.ElectricitySimVar. The unit follows only its power knob then, so the battery is never used.',
        ]);
    });

    describe('the two keys named ElectricitySimVar', () => {
        const MAIN = '<ElectricitySimVar>CIRCUIT ON:1</ElectricitySimVar>';
        const BATTERY = '<EmergencyBattery><ElectricitySimVar>CIRCUIT ON:12</ElectricitySimVar></EmergencyBattery>';

        it.each([['the main key first', MAIN + BATTERY], ['the battery first', BATTERY + MAIN]])('are kept apart, %s', (_name, keys) => {
            const {settings} = parse(`<Input>${keys}</Input>`);
            expect(settings.input.electricitySimVar).toBe('CIRCUIT ON:1');
            expect(settings.input.emergencyBattery.electricitySimVar).toBe('CIRCUIT ON:12');
            expect(coreSimEnv().sim.lastWrite(DEFAULT_LVARS.ELECTRICITY_INDEX)!.value).toBe(1);
        });

        it('the battery\'s is not taken for a missing main key, nor the main one for a missing battery', () => {
            expect(parse(`<Input>${BATTERY}</Input>`).settings.input.electricitySimVar).toBe('');
            expect(coreSimEnv().sim.lastWrite(DEFAULT_LVARS.ELECTRICITY_INDEX)).toBeUndefined();
            expect(parse(`<Input>${MAIN}</Input>`).settings.input.emergencyBattery.electricitySimVar).toBe('');
        });
    });
});

describe('saveKey', () => {
    it('starts with the prefix of the KLN 89 and ends with the profile', () => {
        expect(saveKey('TT:ATCCOM.AC_MODEL_C172')).toBe('KLN89.TT:ATCCOM.AC_MODEL_C172.profile_1');
    });

    // #578: an aircraft that takes either KLN unit as an attachment gives both one prefix and one planner id
    describe('LVarPrefix and FlightPlannerId (#578)', () => {
        it('names every LVar with the prefix of LVarPrefix and seeds the runtime overrides under it', () => {
            const sim = coreSimEnv().sim;
            sim.reset(); // The writes of the tests before
            const settings = new KLN89BPlaneSettingsParser().parsePlaneSettings(panelXml('KLN89',
                '<LVarPrefix>GPS_</LVarPrefix><Input><Airdata><IsInterfaced>true</IsInterfaced></Airdata><HeadingInput>true</HeadingInput><ObsSource>2</ObsSource><ElectricitySimVar>CIRCUIT ON:3</ElectricitySimVar></Input>'));

            expect(Object.values(settings.lvars).every(name => name.startsWith('L:GPS_'))).toBe(true);
            expect(settings.lvars.POWER).toBe('L:GPS_Power');
            expect(sim.lastWrite('L:GPS_ObsSource')!.value).toBe(2);
            expect(sim.lastWrite('L:GPS_WriteGpsSimvars')!.value).toBe(1);
            expect(sim.lastWrite('L:GPS_HeadingInput')!.value).toBe(1);
            expect(sim.lastWrite('L:GPS_ElectricitySimVarIndex')!.value).toBe(3);
            expect(sim.writes.filter(w => w.name.startsWith('L:KLN90B_'))).toEqual([]);
        });

        it('takes the planner id of FlightPlannerId', () => {
            expect(new KLN89BPlaneSettingsParser().parsePlaneSettings(panelXml('KLN89', '<FlightPlannerId>gps</FlightPlannerId>')).flightPlannerId).toBe('gps');
        });

        it.each(['MY PREFIX', 'L:GPS_', 'GPS-', ''])('rejects the prefix "%s" and keeps the default', prefix => {
            const parser = new KLN89BPlaneSettingsParser();
            const settings = parser.parsePlaneSettings(panelXml('KLN89', `<LVarPrefix>${prefix}</LVarPrefix>`));

            expect(settings.lvars).toEqual(DEFAULT_LVARS);
            expect(parser.problems).toEqual([`LVarPrefix: "${prefix}" is not a name of letters, digits and _. The default KLN90B_ is used.`]);
        });

        it('rejects a planner id that is no name and keeps the default', () => {
            const parser = new KLN89BPlaneSettingsParser();
            const settings = parser.parsePlaneSettings(panelXml('KLN89', '<FlightPlannerId>my plan</FlightPlannerId>'));

            expect(settings.flightPlannerId).toBe('kln89');
            expect(parser.problems).toEqual(['FlightPlannerId: "my plan" is not a name of letters, digits and _. The default kln89 is used.']);
        });
    });

    // cfg/panel.xml is the sample for aircraft developers: every key with its default, but for the electricity
    describe('the sample cfg/panel.xml', () => {
        const sample = readFileSync('cfg/panel.xml', 'utf8');
        beforeEach(() => coreSimEnv().sim.reset());

        const parseSample = (text: string) => {
            const parser = new KLN89BPlaneSettingsParser();
            return {parser, settings: parser.parsePlaneSettings(new DOMParser().parseFromString(text, 'text/xml'))};
        };

        it('parses without a problem to the defaults, except the electricity SimVar', () => {
            const defaults = new KLN89BPlaneSettingsParser().parsePlaneSettings(null);
            const {parser, settings} = parseSample(sample);

            expect(parser.problems).toEqual([]);
            expect(settings).toEqual({...defaults, input: {...defaults.input, electricitySimVar: 'CIRCUIT ON:1'}});
        });

        // A default in the sample passes the test above even when its tag is misspelled, so each key is changed in the
        // sample's own text to a value that is not its default, and must then arrive
        it.each([
            ['<Approval>Approach</Approval>', '<Approval>VFR</Approval>', (s: KLN89BPlaneSettings) => s.approval, Approval.VFR],
            ['<LVarPrefix>KLN90B_</LVarPrefix>', '<LVarPrefix>GPS_</LVarPrefix>', (s: KLN89BPlaneSettings) => s.lvars.POWER, 'L:GPS_Power'],
            ['<FlightPlannerId>kln89</FlightPlannerId>', '<FlightPlannerId>gps</FlightPlannerId>', (s: KLN89BPlaneSettings) => s.flightPlannerId, 'gps'],
            ['<AltimeterInterfaced>true</AltimeterInterfaced>', '<AltimeterInterfaced>false</AltimeterInterfaced>', (s: KLN89BPlaneSettings) => s.input.altimeterInterfaced, false],
            ['<ObsSource>1</ObsSource>', '<ObsSource>2</ObsSource>', (s: KLN89BPlaneSettings) => s.input.obsSource, 2],
            ['<BusVoltageSimVar>ELECTRICAL MAIN BUS VOLTAGE</BusVoltageSimVar>', '<BusVoltageSimVar>L:BUS</BusVoltageSimVar>', (s: KLN89BPlaneSettings) => s.input.busVoltageSimVar, 'L:BUS'],
            ['<BusVoltageAlert>10</BusVoltageAlert>', '<BusVoltageAlert>24</BusVoltageAlert>', (s: KLN89BPlaneSettings) => s.input.busVoltageAlert, 24],
            ['<BusVoltageAlertDelay>15</BusVoltageAlertDelay>', '<BusVoltageAlertDelay>5</BusVoltageAlertDelay>', (s: KLN89BPlaneSettings) => s.input.busVoltageAlertDelay, 5],
            ['<AltitudeAlertEnabled>false</AltitudeAlertEnabled>', '<AltitudeAlertEnabled>true</AltitudeAlertEnabled>', (s: KLN89BPlaneSettings) => s.output.altitudeAlertEnabled, true],
            ['<WriteGPSSimVars>true</WriteGPSSimVars>', '<WriteGPSSimVars>false</WriteGPSSimVars>', (s: KLN89BPlaneSettings) => s.output.writeGPSSimVars, false],
            ['<ElectricitySimVar></ElectricitySimVar>', '<ElectricitySimVar>L:BATTERY</ElectricitySimVar>', (s: KLN89BPlaneSettings) => s.input.emergencyBattery.electricitySimVar, 'L:BATTERY'],
            ['<MsgInstalled>false</MsgInstalled>', '<MsgInstalled>true</MsgInstalled>', (s: KLN89BPlaneSettings) => s.output.externalAnnunciators.msgInstalled, true],
            ['<WptInstalled>false</WptInstalled>', '<WptInstalled>true</WptInstalled>', (s: KLN89BPlaneSettings) => s.output.externalAnnunciators.wptInstalled, true],
            ['<ArmInstalled>false</ArmInstalled>', '<ArmInstalled>true</ArmInstalled>', (s: KLN89BPlaneSettings) => s.output.externalAnnunciators.armInstalled, true],
            ['<ActvInstalled>false</ActvInstalled>', '<ActvInstalled>true</ActvInstalled>', (s: KLN89BPlaneSettings) => s.output.externalAnnunciators.actvInstalled, true],
        ] as const)('carries the key %s', (tag, changed, read, expected) => {
            expect(sample.split(tag).length - 1).toBe(1);
            expect(read(parseSample(sample.replace(tag, changed)).settings)).toBe(expected);
        });

        it('carries the keys of the air data computer, the heading and the fuel computer', () => {
            // The sample keeps the keys of a computer in a comment, since the unit reports them without the computer. The
            // comment's two lines are taken away, which leaves the keys with their explanations as text between them
            const open = /^ *<!-- Only with IsInterfaced true; the unit reports the keys? otherwise\r?\n/gm;
            const close = /^ *-->\r?\n/gm;
            expect(sample.match(open)).toHaveLength(2);
            expect(sample.match(close)).toHaveLength(2);
            const change = (text: string, from: string, to: string) => {
                expect(text.split(from).length - 1).toBe(1);
                return text.replace(from, to);
            };
            let text = sample.replace(open, '').replace(close, '').replace(/<IsInterfaced>false<\/IsInterfaced>/g, '<IsInterfaced>true</IsInterfaced>');
            text = change(text, '<HeadingInput>false</HeadingInput>', '<HeadingInput>true</HeadingInput>');
            text = change(text, '<BaroSource>0</BaroSource>', '<BaroSource>2</BaroSource>');
            text = change(text, '<Unit>GAL</Unit>', '<Unit>LB</Unit>');
            text = change(text, '<Type>Avgas</Type>', '<Type>JetA1</Type>');
            text = change(text, '<FOBTransmitted>true</FOBTransmitted>', '<FOBTransmitted>false</FOBTransmitted>');
            text = change(text, '<FuelUsedTransmitted>true</FuelUsedTransmitted>', '<FuelUsedTransmitted>false</FuelUsedTransmitted>');
            const {parser, settings} = parseSample(text);

            expect(parser.problems).toEqual([NO_FUEL_USED_PROBLEM]);
            expect(settings.input.airdata).toEqual({isInterfaced: true, baroSource: 2});
            expect(settings.input.headingInput).toBe(true);
            expect(settings.input.fuelComputer).toEqual({isInterfaced: true, unit: 'LB', type: 'JetA1', fobTransmitted: false, fuelUsedTransmitted: false, fullFuel: 100});
        });

        it('carries the voltage of the emergency battery', () => {
            // In a comment of one line, since the unit reports it without the battery: the key is taken out of the comment
            const commented = '<!-- <UseBelowVoltage>10.2</UseBelowVoltage> ';
            expect(sample.split(commented)).toHaveLength(2);
            const text = sample
                .replace('<ElectricitySimVar></ElectricitySimVar>', '<ElectricitySimVar>CIRCUIT ON:12</ElectricitySimVar>')
                .replace(commented, '<UseBelowVoltage>24</UseBelowVoltage><!-- ');
            const {parser, settings} = parseSample(text);

            expect(parser.problems).toEqual([]);
            expect(settings.input.emergencyBattery).toEqual({electricitySimVar: 'CIRCUIT ON:12', useBelowVoltage: 24});
        });
    });
});
