import {afterEach, describe, expect, it, vi} from 'vitest';
import {SimVarValueType} from '@microsoft/msfs-sdk';
import {Hardware} from '../../src/Hardware';
import {LVAR_POWER, LVAR_SCAN} from '../../src/LVars';

afterEach(() => vi.restoreAllMocks());

describe('Hardware', () => {
    it('borrows the LVars of the KLN 90B for its knobs', () => {
        expect(LVAR_POWER).toBe('L:KLN90B_Power');
        expect(LVAR_SCAN).toBe('L:KLN90B_RightScan');
    });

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
