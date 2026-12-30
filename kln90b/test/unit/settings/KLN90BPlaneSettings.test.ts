// @vitest-environment happy-dom
/// <reference types="node" />
import {readFileSync} from 'node:fs';
import {beforeEach, describe, expect, it} from 'vitest';
import {KLN90BPlaneSettingsParser, KLN90PlaneSettings} from '../../../src/settings/KLN90BPlaneSettings';
import {DEFAULT_FLIGHT_PLANNER_ID, DEFAULT_LVARS, lvarNames} from '../../../src/LVars';
import {simEnv} from '../../harness/sim/install';

/**
 * Contract with aircraft: the panel.xml keys, their defaults and the LVars the parser writes (CLAUDE.md "Public
 * contract with aircraft", the wiki page panel.xml customization, cfg/panel.xml, the doc comments of LVars.ts).
 * FuelUnit, FuelType and the interface enums are const enums, so their values are written as literals.
 */

const sample = readFileSync('cfg/panel.xml', 'utf8');

const DEFAULTS = {
    takeHomeMode: false, basePath: 'html_ui/Pages/VCockpit/Instruments/NavSystems/GPS/KLN90B', debugMode: false, vfrOnly: false,
        lvars: DEFAULT_LVARS,
        flightPlannerId: DEFAULT_FLIGHT_PLANNER_ID,
    input: {
        altimeterInterfaced: true, obsSource: 1, headingInput: false, headingSimVar: 'PLANE HEADING DEGREES GYRO', electricitySimVar: '',
        airdata: {isInterfaced: false, baroSource: 0, interface: 'RS232'},
        obsInterface: 'Analog', headingInterface: 'ARINC429',
        fuelComputer: {isInterfaced: false, unit: 'GAL', type: 'Avgas', fobTransmitted: true, fuelUsedTransmitted: true},
        externalSwitches: {legObsSwitchInstalled: false, appArmSwitchInstalled: false},
    },
    output: {
        obsTarget: 0, altitudeAlertEnabled: false, writeGPSSimVars: true, rmiInterface: 'OBI', dataInterface: 'ARINC429',
        externalAnnunciators: {msgInstalled: false, wptInstalled: false, armInstalled: false, actvInstalled: false},
    },
};

/** A deep copy of DEFAULTS with the field at the dotted path changed */
function withField(path: string, value: unknown) {
    const copy = JSON.parse(JSON.stringify(DEFAULTS));
    const keys = path.split('.');
    let target = copy;
    for (const key of keys.slice(0, -1)) {
        target = target[key];
    }
    target[keys[keys.length - 1]] = value;
    return copy;
}

function parse(xml: string): KLN90PlaneSettings {
    return new KLN90BPlaneSettingsParser().parsePlaneSettings(new DOMParser().parseFromString(xml, 'text/xml'));
}

/** A document with a KLN90B instrument holding only the given elements */
const kln = (inner: string) => `<PlaneHTMLConfig><Instrument><Name>KLN90B</Name>${inner}</Instrument></PlaneHTMLConfig>`;

/** The LVar writes of a parse that read no key: the defaults of the synced LVars */
function expectDefaultLVars(): void {
    const sim = simEnv().sim;
    expect(sim.lastWrite('L:KLN90B_ObsSource')!.value).toBe(1);
    expect(sim.lastWrite('L:KLN90B_ObsTarget')).toBeUndefined(); // A 0 is never written (#706)
    expect(sim.lastWrite('L:KLN90B_HeadingInput')).toBeUndefined();
    expect(sim.lastWrite('L:KLN90B_WriteGpsSimvars')!.value).toBe(1);
    expect(sim.lastWrite('L:KLN90B_ElectricitySimVarIndex')).toBeUndefined();
}

describe('panel.xml parser', () => {
    beforeEach(() => {
        simEnv().sim.reset();
    });

    // 1676e56: the index was written as the string "2", not the number
    it('writes the ElectricitySimVar index as a number (1676e56)', () => {
        const xml = '<PlaneHTMLConfig><Instrument><Name>KLN90B</Name><Input><ElectricitySimVar>CIRCUIT SWITCH ON:2</ElectricitySimVar></Input></Instrument></PlaneHTMLConfig>';
        new KLN90BPlaneSettingsParser().parsePlaneSettings(new DOMParser().parseFromString(xml, 'text/xml'));

        expect(simEnv().sim.lastWrite('L:KLN90B_ElectricitySimVarIndex')!.value).toBe(2);
    });

    // Contract: cfg/panel.xml is the documented sample. It sets nearly every key to its default, so this test alone
    // cannot tell a key that was read from a default that was returned; the per-key table below does.
    describe('the sample cfg/panel.xml', () => {
        it('parses to the defaults, except the electricity SimVar', () => {
            const settings = parse(sample);

            expect(settings).toEqual(withField('input.electricitySimVar', 'CIRCUIT ON:1'));
            expect(typeof settings.input.obsSource).toBe('number');
        });

        it('disables the altitude alert, as the sample says', () => {
            expect(parse(sample).output.altitudeAlertEnabled).toBe(false);
        });

        // false is the parser default (#141), so the test above passes even if the sample loses or misspells the key.
        // Setting the value in the sample's own text to true shows that the sample carries the key the parser reads
        it('carries the AltitudeAlertEnabled key the parser reads', () => {
            const tag = '<AltitudeAlertEnabled>false</AltitudeAlertEnabled>';
            expect(sample.split(tag).length - 1).toBe(1);

            expect(parse(sample.replace(tag, '<AltitudeAlertEnabled>true</AltitudeAlertEnabled>')).output.altitudeAlertEnabled).toBe(true);
        });

        it('writes the electricity index of the sample as 1', () => {
            parse(sample);

            expect(simEnv().sim.lastWrite('L:KLN90B_ElectricitySimVarIndex')!.value).toBe(1);
        });
    });

    // Contract: what an aircraft gets for every key it omits (wiki: panel.xml customization)
    describe('defaults', () => {
        it('are all defaults for an empty PlaneHTMLConfig', () => {
            expect(parse('<PlaneHTMLConfig></PlaneHTMLConfig>')).toEqual(DEFAULTS);
            expectDefaultLVars();
        });

        it('are all defaults when only another instrument is configured', () => {
            const xml = '<PlaneHTMLConfig><Instrument><Name>AS530</Name><VFROnly>true</VFROnly>'
                + '<Input><ObsSource>2</ObsSource></Input><Output><WriteGPSSimVars>false</WriteGPSSimVars></Output></Instrument></PlaneHTMLConfig>';

            expect(parse(xml)).toEqual(DEFAULTS);
            expectDefaultLVars();
        });

        it('are all defaults for a KLN90B instrument without keys', () => {
            expect(parse(kln(''))).toEqual(DEFAULTS);
            expectDefaultLVars();
        });

        it('read the keys of the KLN90B instrument when another instrument comes first', () => {
            const xml = '<PlaneHTMLConfig><Instrument><Name>AS530</Name><VFROnly>true</VFROnly></Instrument>'
                + '<Instrument><Name>KLN90B</Name><Input><ObsSource>2</ObsSource></Input></Instrument></PlaneHTMLConfig>';

            expect(parse(xml)).toEqual(withField('input.obsSource', 2));
            expect(simEnv().sim.lastWrite('L:KLN90B_ObsSource')!.value).toBe(2);
        });
    });

    // Contract: the wiki page lists every key. One document per key, only that key, at a non-default value. The whole
    // parsed object must equal DEFAULTS with exactly that field changed: a wrong lookup path, swapped keys or a value
    // of the wrong type fails here although the sample test stays green.
    describe('each key alone', () => {
        // TakeHomeMode is not a supported key and is deliberately absent
        it.each([
            ['BasePath', '<BasePath>html_ui/Pages/VCockpit/Instruments/Foo/KLN</BasePath>', 'basePath', 'html_ui/Pages/VCockpit/Instruments/Foo/KLN'],
            ['VFROnly', '<VFROnly>true</VFROnly>', 'vfrOnly', true],
            ['Input.AltimeterInterfaced', '<Input><AltimeterInterfaced>false</AltimeterInterfaced></Input>', 'input.altimeterInterfaced', false],
            ['Input.ObsSource', '<Input><ObsSource>2</ObsSource></Input>', 'input.obsSource', 2],
            ['Input.HeadingInput', '<Input><HeadingInput>true</HeadingInput></Input>', 'input.headingInput', true],
            ['Input.ElectricitySimVar', '<Input><ElectricitySimVar>CIRCUIT SWITCH ON:3</ElectricitySimVar></Input>', 'input.electricitySimVar', 'CIRCUIT SWITCH ON:3'],
            ['Input.Airdata.IsInterfaced', '<Input><Airdata><IsInterfaced>true</IsInterfaced></Airdata></Input>', 'input.airdata.isInterfaced', true],
            ['Input.Airdata.BaroSource', '<Input><Airdata><BaroSource>2</BaroSource></Airdata></Input>', 'input.airdata.baroSource', 2],
            ['Input.FuelComputer.IsInterfaced', '<Input><FuelComputer><IsInterfaced>true</IsInterfaced></FuelComputer></Input>', 'input.fuelComputer.isInterfaced', true],
            ['Input.FuelComputer.Unit', '<Input><FuelComputer><Unit>KG</Unit></FuelComputer></Input>', 'input.fuelComputer.unit', 'KG'],
            ['Input.FuelComputer.Type', '<Input><FuelComputer><Type>JetA1</Type></FuelComputer></Input>', 'input.fuelComputer.type', 'JetA1'],
            ['Input.FuelComputer.FOBTransmitted', '<Input><FuelComputer><FOBTransmitted>false</FOBTransmitted></FuelComputer></Input>', 'input.fuelComputer.fobTransmitted', false],
            ['Input.FuelComputer.FuelUsedTransmitted', '<Input><FuelComputer><FuelUsedTransmitted>false</FuelUsedTransmitted></FuelComputer></Input>', 'input.fuelComputer.fuelUsedTransmitted', false],
            ['Input.ExternalSwitches.LegObsSwitchInstalled', '<Input><ExternalSwitches><LegObsSwitchInstalled>true</LegObsSwitchInstalled></ExternalSwitches></Input>', 'input.externalSwitches.legObsSwitchInstalled', true],
            ['Input.ExternalSwitches.AppArmSwitchInstalled', '<Input><ExternalSwitches><AppArmSwitchInstalled>true</AppArmSwitchInstalled></ExternalSwitches></Input>', 'input.externalSwitches.appArmSwitchInstalled', true],
            ['Output.ObsTarget', '<Output><ObsTarget>2</ObsTarget></Output>', 'output.obsTarget', 2],
            ['Output.AltitudeAlertEnabled', '<Output><AltitudeAlertEnabled>true</AltitudeAlertEnabled></Output>', 'output.altitudeAlertEnabled', true],
            ['Output.WriteGPSSimVars', '<Output><WriteGPSSimVars>false</WriteGPSSimVars></Output>', 'output.writeGPSSimVars', false],
            // #451: the interfaces, only used by the failure simulation (#366)
            ['Input.Airdata.Interface', '<Input><Airdata><Interface>ARINC429</Interface></Airdata></Input>', 'input.airdata.interface', 'ARINC429'],
            ['Input.ObsInterface', '<Input><ObsInterface>ARINC429</ObsInterface></Input>', 'input.obsInterface', 'ARINC429'],
            ['Input.HeadingInterface', '<Input><HeadingInterface>RS232</HeadingInterface></Input>', 'input.headingInterface', 'RS232'],
            ['Output.RmiInterface', '<Output><RmiInterface>ARINC429</RmiInterface></Output>', 'output.rmiInterface', 'ARINC429'],
            ['Output.DataInterface', '<Output><DataInterface>RS232</DataInterface></Output>', 'output.dataInterface', 'RS232'],
            ['Output.ExternalAnnunciators.MsgInstalled', '<Output><ExternalAnnunciators><MsgInstalled>true</MsgInstalled></ExternalAnnunciators></Output>', 'output.externalAnnunciators.msgInstalled', true],
            ['Output.ExternalAnnunciators.WptInstalled', '<Output><ExternalAnnunciators><WptInstalled>true</WptInstalled></ExternalAnnunciators></Output>', 'output.externalAnnunciators.wptInstalled', true],
            ['Output.ExternalAnnunciators.ActvInstalled', '<Output><ExternalAnnunciators><ActvInstalled>true</ActvInstalled></ExternalAnnunciators></Output>', 'output.externalAnnunciators.actvInstalled', true],
        ])('%s is read and nothing else changes', (_key, inner, path, value) => {
            expect(parse(kln(inner))).toEqual(withField(path, value));
        });
    });

    // #405: Input.HeadingInput takes the name of a SimVar instead of true, for aircraft with their own gyro simulation.
    // true keeps PLANE HEADING DEGREES GYRO (DEFAULTS, so the table above holds it), and a name switches the input on
    describe('Input.HeadingInput with a SimVar (#405)', () => {
        it.each(['L:MY_GYRO_HEADING', 'HEADING INDICATOR:2', 'A:PLANE HEADING DEGREES MAGNETIC'])('reads %s as the heading SimVar', name => {
            const expected = withField('input.headingInput', true);
            expected.input.headingSimVar = name;

            expect(parse(kln(`<Input><HeadingInput>${name}</HeadingInput></Input>`))).toEqual(expected);
            expect(simEnv().sim.lastWrite('L:KLN90B_HeadingInput')!.value).toBe(1);
        });

        it('trims the whitespace around the name', () => {
            expect(parse(kln('<Input><HeadingInput>\n    L:MY_GYRO_HEADING\n</HeadingInput></Input>')).input.headingSimVar).toBe('L:MY_GYRO_HEADING');
        });

        it('keeps the default SimVar for false', () => {
            expect(parse(kln('<Input><HeadingInput>false</HeadingInput></Input>'))).toEqual(DEFAULTS);
            expect(simEnv().sim.get('L:KLN90B_HeadingInput', 'bool')).toBe(0);
        });
    });

    // Contract: LVars.ts doc comments ("Changes ... from the panel.xml on the fly") and the wiki's "synced with" notes.
    // The parser seeds these LVars, which aircraft may then override at runtime.
    describe('LVar writes', () => {
        it('seeds the synced LVars from the keys', () => {
            parse(kln('<Input><ObsSource>2</ObsSource><HeadingInput>true</HeadingInput><ElectricitySimVar>CIRCUIT ON:3</ElectricitySimVar></Input>'
                + '<Output><ObsTarget>1</ObsTarget><WriteGPSSimVars>false</WriteGPSSimVars></Output>'));

            const sim = simEnv().sim;
            expect(sim.lastWrite('L:KLN90B_ObsSource')!.value).toBe(2);
            expect(sim.lastWrite('L:KLN90B_ObsTarget')!.value).toBe(1);
            expect(sim.lastWrite('L:KLN90B_HeadingInput')!.value).toBe(1);
            expect(sim.get('L:KLN90B_WriteGpsSimvars', 'bool')).toBe(0);
            expect(sim.lastWrite('L:KLN90B_ElectricitySimVarIndex')!.value).toBe(3);
        });

        // #706: an EFIS that sets an override while the unit starts often comes first. Every value differs from its key
        it('keeps the overrides that are already set, and starts with them (#706)', () => {
            const sim = simEnv().sim;
            sim.set('L:KLN90B_ObsSource', 'number', 2);
            sim.set('L:KLN90B_ObsTarget', 'number', 1);
            sim.set('L:KLN90B_HeadingInput', 'bool', 1);
            sim.set('L:KLN90B_WriteGpsSimvars', 'bool', 1);
            sim.set('L:KLN90B_ElectricitySimVarIndex', 'number', 5);

            const settings = parse(kln('<Input><ObsSource>1</ObsSource><HeadingInput>false</HeadingInput><ElectricitySimVar>CIRCUIT ON:3</ElectricitySimVar></Input>'
                + '<Output><ObsTarget>2</ObsTarget><WriteGPSSimVars>false</WriteGPSSimVars></Output>'));

            expect(sim.get('L:KLN90B_ObsSource', 'number')).toBe(2);
            expect(sim.get('L:KLN90B_ObsTarget', 'number')).toBe(1);
            expect(sim.get('L:KLN90B_HeadingInput', 'bool')).toBe(1);
            expect(sim.get('L:KLN90B_WriteGpsSimvars', 'bool')).toBe(1);
            expect(sim.get('L:KLN90B_ElectricitySimVarIndex', 'number')).toBe(5);
            expect(settings.input.obsSource).toBe(2);
            expect(settings.output.obsTarget).toBe(1);
            expect(settings.input.headingInput).toBe(true);
            expect(settings.output.writeGPSSimVars).toBe(true);
        });

        it('writes no electricity index for a SimVar without one', () => {
            parse(kln('<Input><ElectricitySimVar>ELECTRICAL MAIN BUS VOLTAGE</ElectricitySimVar></Input>'));

            expect(simEnv().sim.lastWrite('L:KLN90B_ElectricitySimVarIndex')).toBeUndefined();
        });

        // #136: the index is a trailing colon and digits; the colon of a prefix is part of the name, which the parser keeps
        it.each(['L:MY_AVIONICS_BUS', 'A:ELECTRICAL MAIN BUS VOLTAGE', 'CIRCUIT ON:A', 'L:MY_BUS:', 'L:BUS:1_MAIN'])('writes no electricity index for %s (#136)', name => {
            const settings = parse(kln(`<Input><ElectricitySimVar>${name}</ElectricitySimVar></Input>`));

            expect(settings.input.electricitySimVar).toBe(name);
            expect(simEnv().sim.lastWrite('L:KLN90B_ElectricitySimVarIndex')).toBeUndefined();
        });

        // A padded or pretty-printed value is trimmed, so its index still seeds the LVar and the sync finds it
        it.each(['CIRCUIT ON:1 ', '\nCIRCUIT ON:1\n    ', '\tCIRCUIT ON:1'])('trims the whitespace around %j and writes its index (#136)', name => {
            const settings = parse(kln(`<Input><ElectricitySimVar>${name}</ElectricitySimVar></Input>`));

            expect(settings.input.electricitySimVar).toBe('CIRCUIT ON:1');
            expect(simEnv().sim.lastWrite('L:KLN90B_ElectricitySimVarIndex')!.value).toBe(1);
        });

        it.each([
            ['A:CIRCUIT ON:1', 1],
            ['L:MY_BUS:2', 2],
            ['CIRCUIT ON:12', 12],
        ])('writes the trailing index of %s as %i (#136)', (name, index) => {
            const settings = parse(kln(`<Input><ElectricitySimVar>${name}</ElectricitySimVar></Input>`));

            expect(settings.input.electricitySimVar).toBe(name);
            expect(simEnv().sim.lastWrite('L:KLN90B_ElectricitySimVarIndex')!.value).toBe(index);
        });
    });

    // #145: an invalid value is never used. The parser falls back to the default of the key and records one line per
    // problem, which the unit shows to the aircraft developer on the panel.xml error page
    describe('invalid values (#145)', () => {
        const parseWithProblems = (xml: string) => {
            const parser = new KLN90BPlaneSettingsParser();
            const settings = parser.parsePlaneSettings(new DOMParser().parseFromString(xml, 'text/xml'));
            return {settings, problems: parser.problems};
        };

        it('records no problem for the sample cfg/panel.xml', () => {
            expect(parseWithProblems(sample).problems).toEqual([]);
        });

        it('records no problem for an empty PlaneHTMLConfig', () => {
            expect(parseWithProblems('<PlaneHTMLConfig></PlaneHTMLConfig>').problems).toEqual([]);
        });

        // A pretty-printed element ends in whitespace; that is formatting and not part of the value
        it.each([
            ['<VFROnly>\n    true\n</VFROnly>', 'vfrOnly', true],
            ['<Input><ObsSource> 2 </ObsSource></Input>', 'input.obsSource', 2],
            ['<Input><FuelComputer><Unit>\tKG\n</Unit></FuelComputer></Input>', 'input.fuelComputer.unit', 'KG'],
            ['<Output><DataInterface> RS232 </DataInterface></Output>', 'output.dataInterface', 'RS232'],
            ['<BasePath>\n    html_ui/Foo/KLN\n</BasePath>', 'basePath', 'html_ui/Foo/KLN'],
            ['<Input><ElectricitySimVar> \n </ElectricitySimVar></Input>', 'input.electricitySimVar', ''], //Empty: no SimVar
        ])('accepts the value of %j with the whitespace around it', (inner, path, value) => {
            const {settings, problems} = parseWithProblems(kln(inner));

            expect(problems).toEqual([]);
            expect(settings).toEqual(withField(path, value));
        });

        it.each([
            //#630: the unit would look for its files in coui:///Assets and show the error page instead of booting
            ['<BasePath></BasePath>', 'BasePath: "" is not a path. The default html_ui/Pages/VCockpit/Instruments/NavSystems/GPS/KLN90B is used.'],
            ['<BasePath> \n </BasePath>', 'BasePath: "" is not a path. The default html_ui/Pages/VCockpit/Instruments/NavSystems/GPS/KLN90B is used.'],
            ['<VFROnly>True</VFROnly>', 'VFROnly: "True" is not true or false. The default false is used.'],
            ['<Input><HeadingInput>1</HeadingInput></Input>', 'Input.HeadingInput: "1" is not true, false or a SimVar. The default false is used.'],
            ['<Input><HeadingInput>True</HeadingInput></Input>', 'Input.HeadingInput: "True" is not true, false or a SimVar. The default false is used.'],
            ['<Input><HeadingInput>FALSE</HeadingInput></Input>', 'Input.HeadingInput: "FALSE" is not true, false or a SimVar. The default false is used.'],
            ['<Input><HeadingInput></HeadingInput></Input>', 'Input.HeadingInput: "" is not true, false or a SimVar. The default false is used.'],
            ['<Input><HeadingInput>:MY_GYRO</HeadingInput></Input>', 'Input.HeadingInput: ":MY_GYRO" is not true, false or a SimVar. The default false is used.'],
            ['<Input><HeadingInput>flase</HeadingInput></Input>', 'Input.HeadingInput: "flase" is not true, false or a SimVar. The default false is used.'],
            ['<Input><HeadingInput>no</HeadingInput></Input>', 'Input.HeadingInput: "no" is not true, false or a SimVar. The default false is used.'],
            ['<Input><HeadingInput>L:</HeadingInput></Input>', 'Input.HeadingInput: "L:" is not true, false or a SimVar. The default false is used.'],
            ['<Input><HeadingInput>HEADING INDICATOR:</HeadingInput></Input>', 'Input.HeadingInput: "HEADING INDICATOR:" is not true, false or a SimVar. The default false is used.'],
            ['<Input><AltimeterInterfaced></AltimeterInterfaced></Input>', 'Input.AltimeterInterfaced: "" is not true or false. The default true is used.'],
            ['<Output><WriteGPSSimVars>yes</WriteGPSSimVars></Output>', 'Output.WriteGPSSimVars: "yes" is not true or false. The default true is used.'],
            ['<Input><ObsSource>one</ObsSource></Input>', 'Input.ObsSource: "one" is not one of 0, 1, 2. The default 1 is used.'],
            ['<Input><ObsSource></ObsSource></Input>', 'Input.ObsSource: "" is not one of 0, 1, 2. The default 1 is used.'],
            ['<Input><ObsSource>2.0</ObsSource></Input>', 'Input.ObsSource: "2.0" is not one of 0, 1, 2. The default 1 is used.'],
            ['<Output><ObsTarget>3</ObsTarget></Output>','Output.ObsTarget: "3" is not one of 0, 1, 2. The default 0 is used.'],
            ['<Input><Airdata><BaroSource>1.5</BaroSource></Airdata></Input>', 'Input.Airdata.BaroSource: "1.5" is not one of 0, 1, 2. The default 0 is used.'],
            ['<Input><FuelComputer><Unit>gal</Unit></FuelComputer></Input>', 'Input.FuelComputer.Unit: "gal" is not one of GAL, IMP, L, KG, LB. The default GAL is used.'],
            ['<Input><FuelComputer><Type>Jet A1</Type></FuelComputer></Input>', 'Input.FuelComputer.Type: "Jet A1" is not one of Avgas, JetA1, JetB. The default Avgas is used.'],
            ['<Output><DataInterface>rs232</DataInterface></Output>', 'Output.DataInterface: "rs232" is not one of ARINC429, RS232. The default ARINC429 is used.'],
            ['<Input><Airdata><Interface>ARINC 429</Interface></Airdata></Input>', 'Input.Airdata.Interface: "ARINC 429" is not one of RS232, ARINC429. The default RS232 is used.'],
            ['<Input><ObsInterface>analog</ObsInterface></Input>', 'Input.ObsInterface: "analog" is not one of Analog, ARINC429. The default Analog is used.'],
            ['<Input><HeadingInterface>RS-232</HeadingInterface></Input>', 'Input.HeadingInterface: "RS-232" is not one of ARINC429, RS232. The default ARINC429 is used.'],
            ['<Output><RmiInterface>Obi</RmiInterface></Output>', 'Output.RmiInterface: "Obi" is not one of OBI, ARINC429. The default OBI is used.'],
            ['<Output><ExternalAnnunciators><MsgInstalled>1</MsgInstalled></ExternalAnnunciators></Output>', 'Output.ExternalAnnunciators.MsgInstalled: "1" is not true or false. The default false is used.'],
        ])('uses the default for %s and records the problem', (inner, problem) => {
            const {settings, problems} = parseWithProblems(kln(inner));

            expect(settings).toEqual(DEFAULTS);
            expect(problems).toEqual([problem]);
            expectDefaultLVars();
        });

        // #141: the default is false
        it('uses the default for an invalid AltitudeAlertEnabled and records the problem', () => {
            const {settings, problems} = parseWithProblems(kln('<Output><AltitudeAlertEnabled>no</AltitudeAlertEnabled></Output>'));

            expect(settings).toEqual(DEFAULTS);
            expect(problems).toEqual(['Output.AltitudeAlertEnabled: "no" is not true or false. The default false is used.']);
        });

        // The maintainer, 2026-12-30: aircraft copy the sample, so a key in another place is not one of the unit's (#710)
        it.each([
            '<Input><Airdata><ElectricitySimVar>CIRCUIT ON:5</ElectricitySimVar></Airdata></Input>',
            '<Input><VFROnly>true</VFROnly></Input>',
        ])('does not read a key in another place: %s', inner => {
            const {settings, problems} = parseWithProblems(kln(inner));

            expect(settings).toEqual(DEFAULTS);
            expect(problems).toEqual([]);
        });

        // #710: an RMI on the OBI bus can fail without a key that declares it. An aircraft that still has the key loses nothing
        it.each(['true', 'yes'])('ignores the dropped key Output.RmiInstalled %s', text => {
            const {settings, problems} = parseWithProblems(kln(`<Output><RmiInstalled>${text}</RmiInstalled></Output>`));

            expect(settings).toEqual(DEFAULTS);
            expect(problems).toEqual([]);
        });

        it('records every problem, in the order of the keys, and keeps the valid keys', () => {
            const {settings, problems} = parseWithProblems(kln('<VFROnly>1</VFROnly><Input><HeadingInput>true</HeadingInput>'
                + '<ObsSource>4</ObsSource></Input><Output><ObsTarget>2</ObsTarget></Output>'));

            expect(problems).toEqual([
                'VFROnly: "1" is not true or false. The default false is used.',
                'Input.ObsSource: "4" is not one of 0, 1, 2. The default 1 is used.',
            ]);
            const expected = withField('input.headingInput', true);
            expected.output.obsTarget = 2;
            expect(settings).toEqual(expected);
        });

        // Installation Manual 2-6: the approach arm select pin is strapped for VFR only, so a VFR only unit has no
        // approach arm switch (and therefore no APT 8, 3-49, #133). VFROnly is kept and the switch falls back
        it('drops the approach arm switch of a VFR only unit', () => {
            const {settings, problems} = parseWithProblems(kln('<VFROnly>true</VFROnly>'
                + '<Input><ExternalSwitches><AppArmSwitchInstalled>true</AppArmSwitchInstalled></ExternalSwitches></Input>'));

            expect(settings).toEqual(withField('vfrOnly', true));
            expect(problems).toEqual(['Input.ExternalSwitches.AppArmSwitchInstalled: a VFR only unit (VFROnly true) has no approach arm switch. The default false is used.']);
        });

        // #451, Installation Manual 2-6 and figure 2-17 sheet 8 (2-57): the approach arm select pin 30 is strapped to pin
        // 16 APPROACH ACTIVE for VFR only, and to pin 17 APPROACH ARM for IFR en route only. The strapped pin drives no
        // lamp, so the annunciator falls back to not installed
        it('drops the ACTV annunciator of a VFR only unit (#451)', () => {
            const {settings, problems} = parseWithProblems(kln('<VFROnly>true</VFROnly>'
                + '<Output><ExternalAnnunciators><ActvInstalled>true</ActvInstalled></ExternalAnnunciators></Output>'));

            expect(settings).toEqual(withField('vfrOnly', true));
            expect(problems).toEqual(['Output.ExternalAnnunciators.ActvInstalled: pin 16 of a VFR only unit (VFROnly true) is strapped and drives no ACTV lamp. The default false is used.']);
        });

        it('drops the ARM annunciator of an IFR unit without the approach arm switch (#451)', () => {
            const {settings, problems} = parseWithProblems(kln('<Output><ExternalAnnunciators><ArmInstalled>true</ArmInstalled></ExternalAnnunciators></Output>'));

            expect(settings).toEqual(DEFAULTS);
            expect(problems).toEqual(['Output.ExternalAnnunciators.ArmInstalled: pin 17 of an IFR unit without the approach arm switch (AppArmSwitchInstalled false) is strapped and drives no ARM lamp. The default false is used.']);
        });

        it('keeps the ARM and ACTV annunciators with the approach arm switch (#451)', () => {
            const {settings, problems} = parseWithProblems(kln('<Input><ExternalSwitches><AppArmSwitchInstalled>true</AppArmSwitchInstalled></ExternalSwitches></Input>'
                + '<Output><ExternalAnnunciators><ArmInstalled>true</ArmInstalled><ActvInstalled>true</ActvInstalled></ExternalAnnunciators></Output>'));

            const expected = withField('input.externalSwitches.appArmSwitchInstalled', true);
            expected.output.externalAnnunciators.armInstalled = true;
            expected.output.externalAnnunciators.actvInstalled = true;
            expect(settings).toEqual(expected);
            expect(problems).toEqual([]);
        });

        it('records no problem for a VFR only unit without the approach arm switch', () => {
            expect(parseWithProblems(kln('<VFROnly>true</VFROnly>'
                + '<Input><ExternalSwitches><AppArmSwitchInstalled>false</AppArmSwitchInstalled></ExternalSwitches></Input>')).problems).toEqual([]);
        });

        // #530, Installation Manual A-11 and A-13: a fuel computer without a fuel on board sends format D, which always
        // carries the fuel used. The combination is reported, but both values are kept as configured
        const fuel = (fob: boolean, fuelUsed: boolean, interfaced = true) => kln('<Input><FuelComputer>'
            + (interfaced ? '<IsInterfaced>true</IsInterfaced>' : '')
            + `<FOBTransmitted>${fob}</FOBTransmitted><FuelUsedTransmitted>${fuelUsed}</FuelUsedTransmitted></FuelComputer></Input>`);

        it('reports a fuel computer that sends neither fuel on board nor fuel used, and keeps both values (#530)', () => {
            const {settings, problems} = parseWithProblems(fuel(false, false));

            const expected = withField('input.fuelComputer.isInterfaced', true);
            expected.input.fuelComputer.fobTransmitted = false;
            expected.input.fuelComputer.fuelUsedTransmitted = false;
            expect(settings).toEqual(expected);
            expect(problems).toEqual(['Input.FuelComputer.FuelUsedTransmitted: a fuel computer that sends no fuel on board (FOBTransmitted false) sends format D, which always carries the fuel used. The entered fuel on board is not counted down.']);
        });

        it('accepts a Shadin without fuel on board and an ARNAV without fuel used (#530)', () => {
            expect(parseWithProblems(fuel(false, true)).problems).toEqual([]);
            expect(parseWithProblems(fuel(true, false)).problems).toEqual([]);
        });

        it('does not report the combination without a fuel computer (#530)', () => {
            expect(parseWithProblems(fuel(false, false, false)).problems).toEqual([]);
        });
    });

    // The maintainer's ruling (#141): false is intended, as the wiki sample and cfg/panel.xml show. An aircraft that
    // omits the key gets no altitude alerter, and SET 9 shows FEATURE DISABLED
    it('defaults AltitudeAlertEnabled to false (#141)', () => {
        expect(parse('<PlaneHTMLConfig></PlaneHTMLConfig>').output.altitudeAlertEnabled).toBe(false);
    });

    // #578: an aircraft that takes either KLN unit as an attachment gives both one prefix and one planner id. The
    // expected names are literals: lvarNames would move with a bug in itself
    describe('LVarPrefix and FlightPlannerId (#578)', () => {
        it('names every LVar with the default prefix KLN90B_ and the planner kln90b without the keys', () => {
            const settings = parse(kln(''));

            expect(settings.flightPlannerId).toBe('kln90b');
            expect(Object.values(settings.lvars).every(name => name.startsWith('L:KLN90B_'))).toBe(true);
            expect(settings.lvars.POWER).toBe('L:KLN90B_Power');
            expect(settings.lvars.GPS_WP_BEARING).toBe('L:KLN90B_GPS_WP_BEARING');
        });

        it('names every LVar with the prefix of LVarPrefix, the suffixes unchanged', () => {
            const custom = parse(kln('<LVarPrefix>GPS_</LVarPrefix>')).lvars;

            const suffixes = (names: object, prefix: string) => Object.entries(names).map(([key, name]) => {
                expect(name.startsWith(prefix)).toBe(true);
                return [key, name.slice(prefix.length)];
            });
            expect(suffixes(custom, 'L:GPS_')).toEqual(suffixes(DEFAULT_LVARS, 'L:KLN90B_'));
            expect(custom.POWER).toBe('L:GPS_Power');
            expect(custom.DISABLE).toBe('L:GPS_Disabled');
        });

        it('seeds the runtime overrides under the prefix and leaves the default names alone', () => {
            parse(kln('<LVarPrefix>GPS_</LVarPrefix><Input><ObsSource>2</ObsSource><HeadingInput>true</HeadingInput><ElectricitySimVar>CIRCUIT ON:3</ElectricitySimVar></Input><Output><ObsTarget>1</ObsTarget></Output>'));
            const sim = simEnv().sim;

            expect(sim.lastWrite('L:GPS_ObsSource')!.value).toBe(2);
            expect(sim.lastWrite('L:GPS_ObsTarget')!.value).toBe(1);
            expect(sim.lastWrite('L:GPS_HeadingInput')!.value).toBe(1);
            expect(sim.lastWrite('L:GPS_WriteGpsSimvars')!.value).toBe(1);
            expect(sim.lastWrite('L:GPS_ElectricitySimVarIndex')!.value).toBe(3);
            expect(sim.writes.filter(w => w.name.startsWith('L:KLN90B_'))).toEqual([]);
        });

        it('takes the planner id of FlightPlannerId', () => {
            expect(parse(kln('<FlightPlannerId>gps</FlightPlannerId>')).flightPlannerId).toBe('gps');
        });

        it.each(['MY PREFIX', 'L:GPS_', 'GPS-', ''])('rejects the prefix "%s" and keeps the default', prefix => {
            const parser = new KLN90BPlaneSettingsParser();
            const settings = parser.parsePlaneSettings(new DOMParser().parseFromString(kln(`<LVarPrefix>${prefix}</LVarPrefix>`), 'text/xml'));

            expect(settings.lvars).toEqual(DEFAULT_LVARS);
            expect(parser.problems).toEqual([`LVarPrefix: "${prefix}" is not a name of letters, digits and _. The default KLN90B_ is used.`]);
        });

        it('rejects a planner id that is no name and keeps the default', () => {
            const parser = new KLN90BPlaneSettingsParser();
            const settings = parser.parsePlaneSettings(new DOMParser().parseFromString(kln('<FlightPlannerId>my plan</FlightPlannerId>'), 'text/xml'));

            expect(settings.flightPlannerId).toBe('kln90b');
            expect(parser.problems).toEqual(['FlightPlannerId: "my plan" is not a name of letters, digits and _. The default kln90b is used.']);
        });
    });
});
