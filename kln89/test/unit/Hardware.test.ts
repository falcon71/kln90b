import {afterEach, describe, expect, it, vi} from 'vitest';
import {SimVarValueType} from '@microsoft/msfs-sdk';
import {Hardware} from '../../src/Hardware';
import {DEFAULT_FLIGHT_PLANNER_ID, DEFAULT_LVAR_PREFIX, DEFAULT_LVARS, lvarNames} from '../../src/LVars';

afterEach(() => vi.restoreAllMocks());

describe('the LVars', () => {
    it('have the names an aircraft built for the KLN 90B reads and writes', () => {
        // Borrowed, as the H events are (kln89/CLAUDE.md): such an aircraft takes them as the unit's state. The Black
        // Square Duke sends the power toggle at its start while L:KLN90B_Power is false, takes the unit out with
        // L:KLN90B_Disabled, and animates its knobs and lamps from the others (the maintainer, 2026-12-08)
        expect(DEFAULT_LVAR_PREFIX).toBe('KLN90B_');
        expect(DEFAULT_LVARS).toEqual({
            POWER: 'L:KLN90B_Power',
            SCAN: 'L:KLN90B_RightScan',
            HSI_TF_FLAGS: 'L:KLN90B_HSI_TF_FLAGS',
            GPS_WP_BEARING: 'L:KLN90B_GPS_WP_BEARING',
            MSG_LIGHT: 'L:KLN90B_MsgLight',
            WPT_LIGHT: 'L:KLN90B_WptLight',
            RS232_OUTPUT_TRANSMITTED: 'L:KLN90B_Rs232OutputTransmitted',
            ELECTRICITY_INDEX: 'L:KLN90B_ElectricitySimVarIndex',
            DISABLE: 'L:KLN90B_Disabled',
            OBS_SOURCE: 'L:KLN90B_ObsSource',
            GPS_SIMVARS: 'L:KLN90B_WriteGpsSimvars',
            ALERT_VOLUME: 'L:KLN90B_AlertVolume',
            ALT_ALERT: 'L:KLN90B_AltAlert',
            HEADING_INPUT: 'L:KLN90B_HeadingInput',
            FCS_LOC_ENG: 'L:KLN90B_FcsLocEng',
            EMERGENCY_BATTERY_IN_USE: 'L:KLN90B_EmergencyBatteryInUse',
        });
    });

    // #578: an aircraft names the prefix in panel.xml (LVarPrefix); the suffixes are the same under every prefix
    it('take the prefix of the aircraft, with the same suffixes (#578)', () => {
        const suffixes = (names: object, prefix: string) => Object.entries(names).map(([key, name]) => {
            expect(name.startsWith(prefix)).toBe(true);
            return [key, name.slice(prefix.length)];
        });
        expect(suffixes(lvarNames('GPS_'), 'L:GPS_')).toEqual(suffixes(DEFAULT_LVARS, 'L:KLN90B_'));
        expect(lvarNames('GPS_').POWER).toBe('L:GPS_Power');
    });

    it('come with the flight planner id kln89, the unit\'s own', () => {
        expect(DEFAULT_FLIGHT_PLANNER_ID).toBe('kln89');
    });
});

describe('Hardware', () => {
    // The prefix of the LVars is a key of panel.xml, which the boot reads after the first events can arrive (#578)
    it('writes nothing before it has the names of its LVars, and then the kept position under the prefix (#578)', () => {
        const write = vi.spyOn(SimVar, 'SetSimVarValue');
        const hardware = new Hardware();
        hardware.setScanPulled(true);
        expect(write.mock.calls).toEqual([]);
        hardware.setLVars(lvarNames('GPS_'));
        expect(write.mock.calls).toEqual([['L:GPS_RightScan', SimVarValueType.Bool, true]]);
    });

    it('writes the scan LVar false when it gets the names of its LVars', () => {
        const write = vi.spyOn(SimVar, 'SetSimVarValue');
        const hardware = new Hardware();
        hardware.setLVars(DEFAULT_LVARS);
        expect(hardware.isScanPulled).toBe(false);
        expect(write.mock.calls).toEqual([['L:KLN90B_RightScan', SimVarValueType.Bool, false]]);
    });

    it('writes the scan LVar once when the knob is pulled, and nothing for the same value again', () => {
        const hardware = new Hardware();
        hardware.setLVars(DEFAULT_LVARS);
        const write = vi.spyOn(SimVar, 'SetSimVarValue');
        hardware.setScanPulled(true);
        hardware.setScanPulled(true);
        expect(hardware.isScanPulled).toBe(true);
        expect(write.mock.calls).toEqual([['L:KLN90B_RightScan', SimVarValueType.Bool, true]]);
    });

    it('writes again when the knob is pushed back in', () => {
        const hardware = new Hardware();
        hardware.setLVars(DEFAULT_LVARS);
        hardware.setScanPulled(true);
        const write = vi.spyOn(SimVar, 'SetSimVarValue');
        hardware.setScanPulled(false);
        hardware.setScanPulled(false);
        expect(write.mock.calls).toEqual([['L:KLN90B_RightScan', SimVarValueType.Bool, false]]);
    });
});
