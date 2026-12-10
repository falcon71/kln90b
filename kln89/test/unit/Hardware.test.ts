import {afterEach, describe, expect, it, vi} from 'vitest';
import {SimVarValueType} from '@microsoft/msfs-sdk';
import {Hardware} from '../../src/Hardware';
import * as LVars from '../../src/LVars';
import {LVAR_SCAN} from '../../src/LVars';

afterEach(() => vi.restoreAllMocks());

describe('the LVars', () => {
    it('have the names an aircraft built for the KLN 90B reads and writes', () => {
        // Borrowed, as the H events are (kln89/CLAUDE.md): such an aircraft takes them as the unit's state. The Black
        // Square Duke sends the power toggle at its start while L:KLN90B_Power is false, takes the unit out with
        // L:KLN90B_Disabled, and animates its knobs and lamps from the others (the maintainer, 2026-12-08)
        expect({...LVars}).toEqual({
            LVAR_POWER: 'L:KLN90B_Power',
            LVAR_SCAN: 'L:KLN90B_RightScan',
            LVAR_HSI_TF_FLAGS: 'L:KLN90B_HSI_TF_FLAGS',
            LVAR_GPS_WP_BEARING: 'L:KLN90B_GPS_WP_BEARING',
            LVAR_MSG_LIGHT: 'L:KLN90B_MsgLight',
            LVAR_WPT_LIGHT: 'L:KLN90B_WptLight',
            LVAR_RS232_OUTPUT_TRANSMITTED: 'L:KLN90B_Rs232OutputTransmitted',
            LVAR_ELECTRICITY_INDEX: 'L:KLN90B_ElectricitySimVarIndex',
            LVAR_DISABLE: 'L:KLN90B_Disabled',
            LVAR_OBS_SOURCE: 'L:KLN90B_ObsSource',
            LVAR_GPS_SIMVARS: 'L:KLN90B_WriteGpsSimvars',
            LVAR_ALERT_VOLUME: 'L:KLN90B_AlertVolume',
            LVAR_ALT_ALERT: 'L:KLN90B_AltAlert',
            LVAR_HEADING_INPUT: 'L:KLN90B_HeadingInput',
            LVAR_FCS_LOC_ENG: 'L:KLN90B_FcsLocEng',
        });
    });
});

describe('Hardware', () => {
    it('writes the scan LVar false when it is constructed', () => {
        const write = vi.spyOn(SimVar, 'SetSimVarValue');
        const hardware = new Hardware();
        expect(hardware.isScanPulled).toBe(false);
        expect(write.mock.calls).toEqual([[LVAR_SCAN, SimVarValueType.Bool, false]]);
    });

    it('writes the scan LVar once when the knob is pulled, and nothing for the same value again', () => {
        const hardware = new Hardware();
        const write = vi.spyOn(SimVar, 'SetSimVarValue');
        hardware.setScanPulled(true);
        hardware.setScanPulled(true);
        expect(hardware.isScanPulled).toBe(true);
        expect(write.mock.calls).toEqual([[LVAR_SCAN, SimVarValueType.Bool, true]]);
    });

    it('writes again when the knob is pushed back in', () => {
        const hardware = new Hardware();
        hardware.setScanPulled(true);
        const write = vi.spyOn(SimVar, 'SetSimVarValue');
        hardware.setScanPulled(false);
        hardware.setScanPulled(false);
        expect(write.mock.calls).toEqual([[LVAR_SCAN, SimVarValueType.Bool, false]]);
    });
});
