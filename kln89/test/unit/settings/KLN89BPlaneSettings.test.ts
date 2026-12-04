// @vitest-environment happy-dom
import {describe, expect, it} from 'vitest';
import {INSTRUMENT_NAME, KLN89BPlaneSettingsParser} from '../../../src/settings/KLN89BPlaneSettings';
import {saveKey} from '../../../src/settings/KLN89BUserSettings';

// The parser reads no key yet. The session that adds the first key (roadmap session 2) adds, with that key, the cases
// "a KLN90B instrument's keys are not read" and "the KLN89B instrument's keys are read".

describe('KLN89BPlaneSettingsParser', () => {
    it('names its own instrument, not a borrowed one', () => {
        expect(INSTRUMENT_NAME).toBe('KLN89B');
    });

    it('gives no settings and no problem, and does not throw, for a missing document and for a document', () => {
        const parser = new KLN89BPlaneSettingsParser();
        const document = new DOMParser().parseFromString('<PlaneHTMLConfig><Instrument><Name>KLN89B</Name></Instrument></PlaneHTMLConfig>', 'text/xml');
        expect(parser.parsePlaneSettings(null)).toEqual({});
        expect(parser.problems).toEqual([]);
        expect(parser.parsePlaneSettings(document)).toEqual({});
        expect(parser.problems).toEqual([]);
    });
});

describe('saveKey', () => {
    it('starts with the prefix of the KLN 89B and ends with the profile', () => {
        expect(saveKey('TT:ATCCOM.AC_MODEL_C172')).toBe('KLN89B.TT:ATCCOM.AC_MODEL_C172.profile_1');
    });
});
