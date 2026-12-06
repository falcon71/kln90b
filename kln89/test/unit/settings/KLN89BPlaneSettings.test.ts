// @vitest-environment happy-dom
import {describe, expect, it} from 'vitest';
import {Approval, INSTRUMENT_NAME, KLN89BPlaneSettingsParser} from '../../../src/settings/KLN89BPlaneSettings';
import {saveKey} from '../../../src/settings/KLN89BUserSettings';

/** A panel.xml document with one instrument of the given name and the given keys (XML text) */
function panelXml(name: string, keys: string): Document {
    return new DOMParser().parseFromString(`<PlaneHTMLConfig><Instrument><Name>${name}</Name>${keys}</Instrument></PlaneHTMLConfig>`, 'text/xml');
}

describe('KLN89BPlaneSettingsParser', () => {
    it('names its own instrument, not a borrowed one', () => {
        expect(INSTRUMENT_NAME).toBe('KLN89B');
    });

    it('gives every key its default, and no problem, for a missing document and for an instrument without keys', () => {
        const parser = new KLN89BPlaneSettingsParser();
        const defaults = {
            approval: Approval.Approach,
            input: {
                altimeterInterfaced: true,
                obsSource: 1,
                airdata: {isInterfaced: false, baroSource: 0},
                headingInput: false,
                headingSimVar: 'PLANE HEADING DEGREES GYRO',
                externalSwitches: {legObsSwitchInstalled: false},
            },
            output: {writeGPSSimVars: true, obsTarget: 0},
        };
        expect(parser.parsePlaneSettings(null)).toEqual(defaults);
        expect(parser.problems).toEqual([]);
        expect(parser.parsePlaneSettings(panelXml('KLN89B', ''))).toEqual(defaults);
        expect(parser.problems).toEqual([]);
    });

    it('reads Output.WriteGPSSimVars, true by default as on the KLN 90B', () => {
        const parser = new KLN89BPlaneSettingsParser();
        expect(parser.parsePlaneSettings(panelXml('KLN89B', '<Output><WriteGPSSimVars>false</WriteGPSSimVars></Output>')).output.writeGPSSimVars).toBe(false);
        expect(parser.parsePlaneSettings(panelXml('KLN89B', '<Output><WriteGPSSimVars>true</WriteGPSSimVars></Output>')).output.writeGPSSimVars).toBe(true);
        expect(parser.problems).toEqual([]);
    });

    it('reads Approval: VFR, EnRoute and Approach', () => {
        const parser = new KLN89BPlaneSettingsParser();
        expect(parser.parsePlaneSettings(panelXml('KLN89B', '<Approval>VFR</Approval>')).approval).toBe(Approval.VFR);
        expect(parser.parsePlaneSettings(panelXml('KLN89B', '<Approval>EnRoute</Approval>')).approval).toBe(Approval.EnRoute);
        expect(parser.parsePlaneSettings(panelXml('KLN89B', '<Approval>Approach</Approval>')).approval).toBe(Approval.Approach);
        expect(parser.problems).toEqual([]);
    });

    it('gives a problem line and the default for an invalid Approval', () => {
        const parser = new KLN89BPlaneSettingsParser();
        expect(parser.parsePlaneSettings(panelXml('KLN89B', '<Approval>IFR</Approval>')).approval).toBe(Approval.Approach);
        expect(parser.problems).toEqual(['Approval: "IFR" is not one of VFR, EnRoute, Approach. The default Approach is used.']);
    });

    it('reads Input.AltimeterInterfaced as a boolean', () => {
        const parser = new KLN89BPlaneSettingsParser();
        expect(parser.parsePlaneSettings(panelXml('KLN89B', '<Input><AltimeterInterfaced>false</AltimeterInterfaced></Input>')).input.altimeterInterfaced).toBe(false);
        expect(parser.parsePlaneSettings(panelXml('KLN89B', '<Input><AltimeterInterfaced>true</AltimeterInterfaced></Input>')).input.altimeterInterfaced).toBe(true);
        expect(parser.problems).toEqual([]);
        expect(parser.parsePlaneSettings(panelXml('KLN89B', '<Input><AltimeterInterfaced>yes</AltimeterInterfaced></Input>')).input.altimeterInterfaced).toBe(true);
        expect(parser.problems).toEqual(['Input.AltimeterInterfaced: "yes" is not true or false. The default true is used.']);
    });

    it('reads Input.ObsSource as 0, 1 or 2', () => {
        const parser = new KLN89BPlaneSettingsParser();
        for (const source of [0, 1, 2]) {
            expect(parser.parsePlaneSettings(panelXml('KLN89B', `<Input><ObsSource>${source}</ObsSource></Input>`)).input.obsSource).toBe(source);
        }
        expect(parser.problems).toEqual([]);
        expect(parser.parsePlaneSettings(panelXml('KLN89B', '<Input><ObsSource>3</ObsSource></Input>')).input.obsSource).toBe(1);
        expect(parser.problems).toEqual(['Input.ObsSource: "3" is not one of 0, 1, 2. The default 1 is used.']);
    });

    it('does not read the keys of an instrument named KLN90B, and reads those of KLN89B', () => {
        const keys = '<Approval>VFR</Approval><Input><AltimeterInterfaced>false</AltimeterInterfaced><ObsSource>2</ObsSource></Input>';
        const parser = new KLN89BPlaneSettingsParser();
        const other = parser.parsePlaneSettings(panelXml('KLN90B', keys));
        expect(other.approval).toBe(Approval.Approach);
        expect(other.input.altimeterInterfaced).toBe(true);
        expect(other.input.obsSource).toBe(1);
        const own = parser.parsePlaneSettings(panelXml('KLN89B', keys));
        expect(own.approval).toBe(Approval.VFR);
        expect(own.input.altimeterInterfaced).toBe(false);
        expect(own.input.obsSource).toBe(2);
    });

    it('forgets the problems of an earlier parse', () => {
        const parser = new KLN89BPlaneSettingsParser();
        parser.parsePlaneSettings(panelXml('KLN89B', '<Approval>x</Approval>'));
        expect(parser.problems).toHaveLength(1);
        parser.parsePlaneSettings(panelXml('KLN89B', ''));
        expect(parser.problems).toEqual([]);
    });
});

describe('saveKey', () => {
    it('starts with the prefix of the KLN 89B and ends with the profile', () => {
        expect(saveKey('TT:ATCCOM.AC_MODEL_C172')).toBe('KLN89B.TT:ATCCOM.AC_MODEL_C172.profile_1');
    });
});
