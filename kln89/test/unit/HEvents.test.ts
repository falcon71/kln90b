import {describe, expect, it} from 'vitest';
import * as HEvents from '../../src/HEvents';
import {eventName} from '../../src/HEvents';

describe('eventName', () => {
    it.each([
        // The two buttons the KLN 90B does not have, on the left outer knob until there is a KLN 89 aircraft
        ['KLN90B_LeftLargeKnob_Left', 'EVT_OBS'],
        ['KLN90B_LeftLargeKnob_Right', 'EVT_NRST'],
        // The KLN 89B's single knob pair and cursor button are the KLN 90B's right ones
        ['KLN90B_RightCursor_Toggle', 'EVT_CURSOR'],
        ['KLN90B_RightLargeKnob_Left', 'EVT_OUTER_LEFT'],
        ['KLN90B_RightLargeKnob_Right', 'EVT_OUTER_RIGHT'],
        ['KLN90B_RightSmallKnob_Left', 'EVT_INNER_LEFT'],
        ['KLN90B_RightSmallKnob_Right', 'EVT_INNER_RIGHT'],
        ['KLN90B_RightScan_Toggle', 'EVT_SCAN'],
        ['KLN90B_Power_Toggle', 'EVT_POWER'],
        ['KLN90B_Power_On', 'EVT_POWER_ON'],
        ['KLN90B_Power_Off', 'EVT_POWER_OFF'],
        ['KLN90B_MSG_Push', 'EVT_MSG'],
        ['KLN90B_ALT_Push', 'EVT_ALT'],
        ['KLN90B_DCT_Push', 'EVT_DCT'],
        ['KLN90B_CLR_Push', 'EVT_CLR'],
        ['KLN90B_ENT_Push', 'EVT_ENT'],
        ['KLN90B_ApprArm_Push', 'EVT_APPR_ARM'],
    ])('%s is %s', (event, name) => {
        expect(eventName(event)).toBe(name);
    });

    it.each([
        'KLN90B_Brt_Inc', // no brightness knob: a photocell, with the minimum on SET 11
        'KLN90B_Brt_Dec',
        'KLN90B_LeftSmallKnob_Left', // no left knob pair
        'KLN90B_LeftSmallKnob_Right',
        'KLN90B_LeftCursor_Toggle',
        'KLN90B_LeftKeyboard_Toggle',
        'KLN90B_RightKeyboard_Toggle',
        'KLN90B_Internal_RightScan_Left',
        'AS1000_PFD_SOFTKEYS_1', // another instrument's event
        'KLN90B_ENT_Push ', // no trimming, no prefix match
        'KLN90B_ENT',
        'EVT_ENT', // the name of a constant is not an event
        '',
    ])('%j is not an event of the KLN 89B', event => {
        expect(eventName(event)).toBeNull();
    });

    it('no two constants hold the same event string', () => {
        const strings = Object.entries(HEvents).filter(([name]) => name.startsWith('EVT_')).map(([, value]) => value);
        expect(strings).toHaveLength(17);
        expect(new Set(strings).size).toBe(strings.length);
    });
});
