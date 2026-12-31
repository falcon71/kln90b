/**
 * The KLN 89's LVars under the names the KLN 90B has for them, `L:KLN90B_*`. TEMPORARY, borrowed as the H events of
 * HEvents.ts and the names of BorrowedIdentity.ts are (kln89/CLAUDE.md): an aircraft built for the KLN 90B takes these
 * LVars as the unit's state. The Black Square Duke sends the power toggle at its start while L:KLN90B_Power is false,
 * so a unit that names its power otherwise is switched off when it has started with the engine running, and its hot
 * swap writes L:KLN90B_Disabled and L:KLN90B_WriteGpsSimvars (read in the aircraft's files; the maintainer had the
 * names borrowed again on 2026-12-08). A test holds every name (test/unit/Hardware.test.ts), and tests play the
 * aircraft's side (test/render/Power.test.ts).
 */

/**
 * The prefix of every LVar of the unit when panel.xml names none (LVarPrefix, #578), borrowed from the KLN 90B (above):
 * an LVar is `L:<prefix><name>`. The comments below name the LVars with this prefix
 */
export const DEFAULT_LVAR_PREFIX = "KLN90B_";

/** What a prefix of panel.xml may hold: an LVar's name has no space and no punctuation but the underscore */
export const NAME_PATTERN = /^[A-Za-z0-9_]+$/;

/** The flight planner id when panel.xml names none (FlightPlannerId, #578) */
export const DEFAULT_FLIGHT_PLANNER_ID = "kln89";

/**
 * Every LVar of the unit under the prefix the aircraft chose. An aircraft that uses the attachment system gives both KLN
 * units one prefix and reads either the same way; an aircraft that hot swaps keeps a prefix per unit (#578)
 */
export function lvarNames(prefix: string) {
    return {

        /** Bool, the position of the power knob */
        POWER: `L:${prefix}Power`,

        /** Bool, true while the inner knob is pulled out */
        SCAN: `L:${prefix}RightScan`,

        /**
         * Enum, the TO/FROM output and its flag: 0 flagged, 1 TO, 2 FROM, and -1 valid but neither TO nor FROM, the KLN 89's
         * band of 10 degrees on each side between them (src/data/ToFromOutput.ts). The KLN 90B's LVar has only 0, 1 and 2
         */
        HSI_TF_FLAGS: `L:${prefix}HSI_TF_FLAGS`,

        /** Radians, the bearing to the active waypoint for an RMI, magnetic with the variation at the aircraft; 0 without one */
        GPS_WP_BEARING: `L:${prefix}GPS_WP_BEARING`,

        /** Bool, the MSG annunciator: true while the lamp is lit, flashing with an unread message, steady with only read ones */
        MSG_LIGHT: `L:${prefix}MsgLight`,

        /** Bool, the WPT annunciator: true while the lamp is lit, flashing during the waypoint alert, steady in the turn */
        WPT_LIGHT: `L:${prefix}WptLight`,

        /**
         * Bool, true while the unit transmits on its RS-232 output: false while it is off and while it boots until the Self Test
         * page shows (or the frame, at a start with the engine running), true from then on. An EFIS or a moving map that takes
         * the navigation data over RS-232 cannot see when the data stop, so the aircraft reads this
         */
        RS232_OUTPUT_TRANSMITTED: `L:${prefix}Rs232OutputTransmitted`,

        /**
         * Number, writable: the index of the SimVar of Input.ElectricitySimVar, for a name that ends in `:<index>`. Fictional, a
         * runtime override, as on the KLN 90B: the parser seeds it with the index of panel.xml,
         * and the poll of SimVarSync reads it back, so that the aircraft can move the unit to another circuit
         */
        ELECTRICITY_INDEX: `L:${prefix}ElectricitySimVarIndex`,

        /**
         * Bool, writable: 1 takes the unit out of the aircraft for hot swapping, without a power-off, as on the KLN 90B.
         * Fictional. The boot reads it once and then only the poll of SimVarSync, into Hardware.isDisabled
         */
        DISABLE: `L:${prefix}Disabled`,

        /**
         * Enum, writable: which indicator's selected course the unit reads, 0 none, 1 or 2 the CDI/HSI of NAV 1 or NAV 2.
         * Fictional, a runtime override of the panel.xml key Input.ObsSource, as on the KLN 90B: the parser seeds it with the
         * panel.xml value, and the poll of SimVarSync reads it back
         */
        OBS_SOURCE: `L:${prefix}ObsSource`,

        /**
         * Bool, writable: whether the unit writes the sim's GPS SimVars and claims them with GPS OVERRIDDEN. Fictional, a runtime
         * override of the panel.xml key Output.WriteGPSSimVars, as on the KLN 90B: the parser seeds it with the panel.xml
         * value, and the poll of SimVarSync reads it back
         */
        GPS_SIMVARS: `L:${prefix}WriteGpsSimvars`,

        /**
         * Number, 0 to 99: the volume of the altitude alert's tone, the setting of SET 9. The instrument cannot set the loudness
         * of a sound, so the aircraft's sound.xml reads this LVar (the KLN 90B's, #197)
         */
        ALERT_VOLUME: `L:${prefix}AlertVolume`,

        /**
         * Bool: whether the altitude alert sounds (#579), from the first of its tones to the end of the last. For a lamp or a
         * Sonalert, as the real unit's ALT ALERT annunciator output (the KLN 90B's, with its name). Needs
         * Output.AltitudeAlertEnabled for the tones; false while the unit is off
         */
        ALT_ALERT: `L:${prefix}AltAlert`,

        /**
         * Bool, writable: whether the heading input is on. Fictional, a runtime override of the panel.xml key Input.HeadingInput,
         * as on the KLN 90B: the parser seeds it, and the poll of SimVarSync reads it back. It takes effect only with an air data
         * computer (Input.Airdata.IsInterfaced): the heading arrives inside its RS-232 formats (IM 2-68)
         */
        HEADING_INPUT: `L:${prefix}HeadingInput`,

        /**
         * Bool: the FCS LOC ENG output, P892-17, for a flight control system (IM 2-7): true while 0.3 NM is the chosen step of the
         * CDI scale, so in approach active from its first moment, the scale still on its way there, and also when the pilot chose
         * 0.3 NM in another mode (the trainer, 2026-12-29). False otherwise, during the self test and while the unit is off
         */
        FCS_LOC_ENG: `L:${prefix}FcsLocEng`,

        /**
         * Bool: whether the unit is on and runs on the aircraft's emergency battery (Input.EmergencyBattery, #711). Fictional: the
         * aircraft puts the unit's load on its battery with it, because L:KLN90B_Power is the knob, which stays on when the unit
         * has shut itself down to save the battery. False without a battery and while the unit is off
         */
        EMERGENCY_BATTERY_IN_USE: `L:${prefix}EmergencyBatteryInUse`,
    } as const;
}

/** The names of the unit's LVars, built once from the prefix of panel.xml (LVarPrefix, #578) */
export type LVarNames = ReturnType<typeof lvarNames>;

/** The names with the default prefix, for the tests: the unit itself reads the names from its plane settings */
export const DEFAULT_LVARS: LVarNames = lvarNames(DEFAULT_LVAR_PREFIX);
