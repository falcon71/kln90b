/**
 * The KLN 89's own LVars, all named `L:KLN89_*`. An aircraft built for the KLN 89 animates its knobs from these two
 * (the H events of HEvents.ts and the names of BorrowedIdentity.ts stay borrowed from the KLN 90B).
 */

/** Bool, the position of the power knob */
export const LVAR_POWER = "L:KLN89_Power";

/** Bool, true while the inner knob is pulled out */
export const LVAR_SCAN = "L:KLN89_RightScan";

/**
 * Enum, the TO/FROM output and its flag: 0 flagged, 1 TO, 2 FROM, and -1 valid but neither TO nor FROM, the KLN 89's
 * band of 10 degrees on each side between them (src/data/ToFromOutput.ts). The KLN 90B's LVar has only 0, 1 and 2
 */
export const LVAR_HSI_TF_FLAGS = "L:KLN89_HSI_TF_FLAGS";

/** Radians, the bearing to the active waypoint for an RMI, magnetic with the variation at the aircraft; 0 without one */
export const LVAR_GPS_WP_BEARING = "L:KLN89_GPS_WP_BEARING";

/** Bool, the MSG annunciator: true while the lamp is lit, flashing with an unread message, steady with only read ones */
export const LVAR_MSG_LIGHT = "L:KLN89_MsgLight";

/** Bool, the WPT annunciator: true while the lamp is lit, flashing during the waypoint alert, steady in the turn */
export const LVAR_WPT_LIGHT = "L:KLN89_WptLight";

/**
 * Bool, true while the unit transmits on its RS-232 output: false while it is off and while it boots until the Self Test
 * page shows (or the frame, at a start with the engine running), true from then on. An EFIS or a moving map that takes
 * the navigation data over RS-232 cannot see when the data stop, so the aircraft reads this
 */
export const LVAR_RS232_OUTPUT_TRANSMITTED = "L:KLN89_Rs232OutputTransmitted";

/**
 * Number, writable: the index of the SimVar of Input.ElectricitySimVar, for a name that ends in `:<index>`. Fictional, a
 * runtime override, as the KLN 90B's L:KLN90B_ElectricitySimVarIndex: the parser seeds it with the index of panel.xml,
 * and the poll of SimVarSync reads it back, so that the aircraft can move the unit to another circuit
 */
export const LVAR_ELECTRICITY_INDEX = "L:KLN89_ElectricitySimVarIndex";

/**
 * Bool, writable: 1 takes the unit out of the aircraft for hot swapping, without a power-off, as the KLN 90B's
 * L:KLN90B_Disabled. Fictional. Only the poll of SimVarSync reads it, into Hardware.isDisabled
 */
export const LVAR_DISABLE = "L:KLN89_Disabled";

/**
 * Enum, writable: which indicator's selected course the unit reads, 0 none, 1 or 2 the CDI/HSI of NAV 1 or NAV 2.
 * Fictional, a runtime override of the panel.xml key Input.ObsSource, as the KLN 90B's L:KLN90B_ObsSource: the parser
 * seeds it with the panel.xml value, and the poll of SimVarSync reads it back
 */
export const LVAR_OBS_SOURCE = "L:KLN89_ObsSource";

/**
 * Bool, writable: whether the unit writes the sim's GPS SimVars and claims them with GPS OVERRIDDEN. Fictional, a runtime
 * override of the panel.xml key Output.WriteGPSSimVars, as the KLN 90B's L:KLN90B_WriteGpsSimvars: the parser seeds it
 * with the panel.xml value, and the poll of SimVarSync reads it back
 */
export const LVAR_GPS_SIMVARS = "L:KLN89_WriteGpsSimvars";
