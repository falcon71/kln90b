import {describe, expect, it} from 'vitest';
import * as HEvents from '../../src/HEvents';

describe('HEvents', () => {
    it.each([
        // The two buttons the KLN 90B does not have, on the left outer knob until there is a KLN 89 aircraft
        ['EVT_OBS', 'KLN90B_LeftLargeKnob_Left'],
        ['EVT_NRST', 'KLN90B_LeftLargeKnob_Right'],
        // The KLN 89B's single knob pair and cursor button are the KLN 90B's right ones
        ['EVT_CURSOR', 'KLN90B_RightCursor_Toggle'],
        ['EVT_OUTER_LEFT', 'KLN90B_RightLargeKnob_Left'],
        ['EVT_OUTER_RIGHT', 'KLN90B_RightLargeKnob_Right'],
        ['EVT_INNER_LEFT', 'KLN90B_RightSmallKnob_Left'],
        ['EVT_INNER_RIGHT', 'KLN90B_RightSmallKnob_Right'],
        ['EVT_SCAN', 'KLN90B_RightScan_Toggle'],
        ['EVT_POWER', 'KLN90B_Power_Toggle'],
        ['EVT_POWER_ON', 'KLN90B_Power_On'],
        ['EVT_POWER_OFF', 'KLN90B_Power_Off'],
        ['EVT_MSG', 'KLN90B_MSG_Push'],
        ['EVT_ALT', 'KLN90B_ALT_Push'],
        ['EVT_DCT', 'KLN90B_DCT_Push'],
        ['EVT_CLR', 'KLN90B_CLR_Push'],
        ['EVT_ENT', 'KLN90B_ENT_Push'],
        ['EVT_APPR_ARM', 'KLN90B_ApprArm_Push'],
        // Keyboard mode, the KLN 90B's right toggle
        ['EVT_KEYBOARD', 'KLN90B_RightKeyboard_Toggle'],
        // The unit's own: the turned inner knob while it is pulled out. No aircraft sends them
        ['EVT_SCAN_LEFT', 'KLN89B_Internal_Scan_Left'],
        ['EVT_SCAN_RIGHT', 'KLN89B_Internal_Scan_Right'],
        // The unit's own: a key typed in keyboard mode
        ['EVT_KEY', 'KLN89B_Internal_Key'],
    ])('%s is %s', (name, event) => {
        expect((HEvents as Record<string, unknown>)[name]).toBe(event);
    });

    it('no two constants hold the same event string', () => {
        const strings = Object.entries(HEvents).filter(([name]) => name.startsWith('EVT_')).map(([, value]) => value);
        expect(strings).toHaveLength(21);
        expect(new Set(strings).size).toBe(strings.length);
    });
});
