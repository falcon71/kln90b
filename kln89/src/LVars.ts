/**
 * The KLN 89's LVars under the names the KLN 90B has for them, `L:KLN90B_*`. TEMPORARY, borrowed as the H events of
 * HEvents.ts and the names of BorrowedIdentity.ts are (kln89/CLAUDE.md): an aircraft built for the KLN 90B takes these
 * LVars as the unit's state. The Black Square Duke sends the power toggle at its start while L:KLN90B_Power is false,
 * so a unit that names its power otherwise is switched off when it has started with the engine running, and its hot
 * swap writes L:KLN90B_Disabled and L:KLN90B_WriteGpsSimvars (read in the aircraft's files; the maintainer had the
 * names borrowed again on 2026-12-08). A test holds every name (test/unit/Hardware.test.ts), and tests play the
 * aircraft's side (test/render/Power.test.ts).
 */

/** Bool, the position of the power knob */
export const LVAR_POWER = "L:KLN90B_Power";

/** Bool, true while the inner knob is pulled out */
export const LVAR_SCAN = "L:KLN90B_RightScan";

/**
 * Enum, the TO/FROM output and its flag: 0 flagged, 1 TO, 2 FROM, and -1 valid but neither TO nor FROM, the KLN 89's
 * band of 10 degrees on each side between them (src/data/ToFromOutput.ts). The KLN 90B's LVar has only 0, 1 and 2
 */
export const LVAR_HSI_TF_FLAGS = "L:KLN90B_HSI_TF_FLAGS";

/** Radians, the bearing to the active waypoint for an RMI, magnetic with the variation at the aircraft; 0 without one */
export const LVAR_GPS_WP_BEARING = "L:KLN90B_GPS_WP_BEARING";

/** Bool, the MSG annunciator: true while the lamp is lit, flashing with an unread message, steady with only read ones */
export const LVAR_MSG_LIGHT = "L:KLN90B_MsgLight";

/** Bool, the WPT annunciator: true while the lamp is lit, flashing during the waypoint alert, steady in the turn */
export const LVAR_WPT_LIGHT = "L:KLN90B_WptLight";

/**
 * Bool, true while the unit transmits on its RS-232 output: false while it is off and while it boots until the Self Test
 * page shows (or the frame, at a start with the engine running), true from then on. An EFIS or a moving map that takes
 * the navigation data over RS-232 cannot see when the data stop, so the aircraft reads this
 */
export const LVAR_RS232_OUTPUT_TRANSMITTED = "L:KLN90B_Rs232OutputTransmitted";

/**
 * Number, writable: the index of the SimVar of Input.ElectricitySimVar, for a name that ends in `:<index>`. Fictional, a
 * runtime override, as on the KLN 90B: the parser seeds it with the index of panel.xml,
 * and the poll of SimVarSync reads it back, so that the aircraft can move the unit to another circuit
 */
export const LVAR_ELECTRICITY_INDEX = "L:KLN90B_ElectricitySimVarIndex";

/**
 * Bool, writable: 1 takes the unit out of the aircraft for hot swapping, without a power-off, as on the KLN 90B.
 * Fictional. Only the poll of SimVarSync reads it, into Hardware.isDisabled
 */
export const LVAR_DISABLE = "L:KLN90B_Disabled";

/**
 * Enum, writable: which indicator's selected course the unit reads, 0 none, 1 or 2 the CDI/HSI of NAV 1 or NAV 2.
 * Fictional, a runtime override of the panel.xml key Input.ObsSource, as on the KLN 90B: the parser seeds it with the
 * panel.xml value, and the poll of SimVarSync reads it back
 */
export const LVAR_OBS_SOURCE = "L:KLN90B_ObsSource";

/**
 * Bool, writable: whether the unit writes the sim's GPS SimVars and claims them with GPS OVERRIDDEN. Fictional, a runtime
 * override of the panel.xml key Output.WriteGPSSimVars, as on the KLN 90B: the parser seeds it with the panel.xml
 * value, and the poll of SimVarSync reads it back
 */
export const LVAR_GPS_SIMVARS = "L:KLN90B_WriteGpsSimvars";

/**
 * Number, 0 to 99: the volume of the altitude alert's tone, the setting of SET 9. The instrument cannot set the loudness
 * of a sound, so the aircraft's sound.xml reads this LVar (the KLN 90B's, #197)
 */
export const LVAR_ALERT_VOLUME = "L:KLN90B_AlertVolume";

/**
 * Bool: whether the altitude alert sounds (#579), from the first of its tones to the end of the last. For a lamp or a
 * Sonalert, as the real unit's ALT ALERT annunciator output (the KLN 90B's, with its name). Needs
 * Output.AltitudeAlertEnabled for the tones; false while the unit is off
 */
export const LVAR_ALT_ALERT = "L:KLN90B_AltAlert";

/**
 * Bool, writable: whether the heading input is on. Fictional, a runtime override of the panel.xml key Input.HeadingInput,
 * as on the KLN 90B: the parser seeds it, and the poll of SimVarSync reads it back. It takes effect only with an air data
 * computer (Input.Airdata.IsInterfaced): the heading arrives inside its RS-232 formats (IM 2-68)
 */
export const LVAR_HEADING_INPUT = "L:KLN90B_HeadingInput";

/**
 * Bool: the FCS LOC ENG output, P892-17, for a flight control system (IM 2-7): true while the approach is active, the
 * CDI scale then on its way from its value at the activation to 0.3 NM or there. False en route, in approach arm, during
 * the self test and while the unit is off
 */
export const LVAR_FCS_LOC_ENG = "L:KLN90B_FcsLocEng";
