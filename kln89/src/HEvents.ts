/**
 * The H events of the KLN 89B: one constant per control of the unit, holding the event string the aircraft sends.
 *
 * TEMPORARY: there is no KLN 89 aircraft yet, so the strings are those of the KLN 90B, and an aircraft built for the
 * KLN 90B operates the unit. The KLN 89B has one knob pair and one cursor button, which are the KLN 90B's right ones.
 * Its OBS and NRST buttons have no KLN 90B counterpart and sit on the KLN 90B's left outer knob. Once there is a
 * KLN 89 aircraft, only the strings in this file change.
 */

//POWER (a knob with OFF and ON; the brightness is automatic, with its minimum on SET 11)
export const EVT_POWER = "KLN90B_Power_Toggle";
export const EVT_POWER_ON = "KLN90B_Power_On"; //Intended for hardware
export const EVT_POWER_OFF = "KLN90B_Power_Off"; //Intended for hardware

//BUTTONS (the bottom row, left to right)
export const EVT_MSG = "KLN90B_MSG_Push";
export const EVT_OBS = "KLN90B_LeftLargeKnob_Left"; //TEMPORARY: the KLN 90B has no OBS button
export const EVT_ALT = "KLN90B_ALT_Push";
export const EVT_NRST = "KLN90B_LeftLargeKnob_Right"; //TEMPORARY: the KLN 90B has no NRST button
export const EVT_DCT = "KLN90B_DCT_Push";
export const EVT_CLR = "KLN90B_CLR_Push";
export const EVT_ENT = "KLN90B_ENT_Push";

//KNOBS (one concentric pair with the CRSR button above it; the inner knob pulls out to scan)
export const EVT_CURSOR = "KLN90B_RightCursor_Toggle";
export const EVT_OUTER_LEFT = "KLN90B_RightLargeKnob_Left";
export const EVT_OUTER_RIGHT = "KLN90B_RightLargeKnob_Right";
export const EVT_INNER_LEFT = "KLN90B_RightSmallKnob_Left";
export const EVT_INNER_RIGHT = "KLN90B_RightSmallKnob_Right";
export const EVT_SCAN = "KLN90B_RightScan_Toggle";

//External Devices (the GPS APR switch of the KLN 89B)
export const EVT_APPR_ARM = "KLN90B_ApprArm_Push";

/** Every constant above by its name. A new constant is added here too. */
const EVENTS: Record<string, string> = {
    EVT_POWER, EVT_POWER_ON, EVT_POWER_OFF,
    EVT_MSG, EVT_OBS, EVT_ALT, EVT_NRST, EVT_DCT, EVT_CLR, EVT_ENT,
    EVT_CURSOR, EVT_OUTER_LEFT, EVT_OUTER_RIGHT, EVT_INNER_LEFT, EVT_INNER_RIGHT, EVT_SCAN,
    EVT_APPR_ARM,
};

const NAMES = new Map(Object.entries(EVENTS).map(([name, event]) => [event, name] as const));

/**
 * The name of the constant an event string belongs to ("EVT_OBS"), or null if the KLN 89B does not use the event.
 * @param event the event as the sim delivers it, without the "H:" prefix
 */
export function eventName(event: string): string | null {
    return NAMES.get(event) ?? null;
}
