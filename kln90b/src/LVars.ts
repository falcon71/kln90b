//##############
//###Readonly###
//##############
export const LVAR_POWER = "L:KLN90B_Power"; // Boolean, position of the power switch. The unit itelf will still be off if electricity is not avaiable. Use H:KLN90B_Power_Toggle, H:KLN90B_Power_On or H:KLN90B_Power_Off to set
export const LVAR_RIGHT_SCAN = "L:KLN90B_RightScan"; //Boolean. false = in, normal. true = out, scan. Use H:KLN90B_RightScan_Toggle to set

// Do not use GPS WP BEARING to animate a RMI, as that is optimized for the autopilot. This one will display the bearing according to appendix A of the manual.
// Please see https://github.com/falcon71/kln90b/wiki/RMI for details
export const LVAR_GPS_WP_BEARING = "L:KLN90B_GPS_WP_BEARING";

export const LVAR_HSI_TF_FLAGS = "L:KLN90B_HSI_TF_FLAGS"; //Enum. To from to animate the HSI: 0 = flagged (no TO/FROM), 1 = TO, 2 = FROM. Please see https://github.com/falcon71/kln90b/wiki/CDI--HSI for details

export const LVAR_ROLL_COMMAND = "L:KLN90B_RollCommand"; //Roll steering command for the autopilot. Please see https://github.com/falcon71/kln90b/wiki/Autopilot for details

export const LVAR_INTEGRITY_WARNING = "L:KLN90B_IntegrityWarn"; //ARINC label 261 bit 24 (GPS integrity): true when integrity fails, i.e. no valid fix or RAIM unavailable at the alert limit of the current flight phase (#453)

// Number, nautical miles, positive = fly left. The cross track of ARINC label 116, for EFIS displays. Being digital, it
// changes once per second and is not smoothed like the analog deviation bar, which GPS WP CROSS TRK follows. 0 without an
// active waypoint. Please see https://github.com/falcon71/kln90b/wiki/CDI--HSI for details
export const LVAR_XTK = "L:KLN90B_XTK";

//External annunciators, see https://github.com/falcon71/kln90b/wiki/External-Annunciators for details
export const LVAR_MSG_LIGHT = "L:KLN90B_MsgLight"; //Boolean. true whenever the MSG light flashes
// Boolean. true while the waypoint alert is on. It flashes before a turn and before a waypoint without a turn and is
// steady during the turn and on the self-test, as the real light does (3-29, 4-8, #437). Like L:KLN90B_MsgLight, the
// aircraft adds no flash of its own
export const LVAR_WPT_LIGHT = "L:KLN90B_WptLight";
// Boolean. true if the self-test is shown and all external annunciator lights should light up.
// Deprecated (#451): still written as before, but not needed. On the self-test the lamp outputs light every lamp
// themselves: L:KLN90B_MsgLight, L:KLN90B_WptLight and GPS APPROACH MODE 3 (ARM and ACTV)
export const LVAR_ANNUN_TEST = "L:KLN90B_AnnunTest";

// Number, 0 to 99. The altitude alert volume of SET 9 (3-57). The unit cannot set the loudness of kln_short_beep and
// kln_long_beep itself; an aircraft that wants it maps this LVar to a Wwise RTPC on both sounds in its sound.xml. Please
// see https://github.com/falcon71/kln90b/wiki/panel.xml-customization for details
export const LVAR_ALERT_VOLUME = "L:KLN90B_AlertVolume";

// Boolean. true while the altitude alert sounds (#579): from the first of its tones to the end of the last (KLN 90B 3-56,
// 3-58), also while the self-test's five tones sound. For a lamp or a Sonalert, as the real unit's ALT ALERT output on P901
// pin 38, which is pulled low while the tones sound (installation manual 1-8, 2-7). Like the beeps, it needs
// Output.AltitudeAlertEnabled; it is false while the unit is off. If the aircraft declares no kln_short_beep in its
// sound.xml, no end of a tone is ever reported, and the output goes dark 3 s after a tone. Please see
// https://github.com/falcon71/kln90b/wiki/External-Annunciators for details
export const LVAR_ALT_ALERT = "L:KLN90B_AltAlert";

// Boolean. true while the unit transmits on its ARINC 429 output, or on its RS-232 output with the nav data
// (Output.DataInterface RS232; without it the RS-232 output carries nothing in the sim). Fictional: no pin carries it. An
// EFIS that takes the nav data and the MSG annunciation over the bus cannot see when the data stop, so it reads these: 0
// while the unit is off, while it boots until the Self Test page shows (the main page at an engine-running start), and
// while the failure simulation has failed that output (#458, FLR pages 429 OUTPUT and RS-232 OUT).
// Please see https://github.com/falcon71/kln90b/wiki/Failures for details
export const LVAR_ARINC429_OUTPUT_TRANSMITTED = "L:KLN90B_Arinc429OutputTransmitted";
export const LVAR_RS232_OUTPUT_TRANSMITTED = "L:KLN90B_Rs232OutputTransmitted";

//##############
//###Writable###
//##############
export const LVAR_BRIGHTNESS = "L:KLN90B_Brightness";  // Float, 0 to 1. This SimVar is writable for hardware, though the events H:KLN90B_Brt_Inc and H:KLN90B_Brt_Dec are preferred
export const LVAR_DISABLE = "L:KLN90B_Disabled"; // Set to 1 to disable this device completely for hot swapping. See https://github.com/falcon71/kln90b/wiki/Hot-Swapping-and-Package-Detection for details
export const LVAR_OBS_SOURCE = "L:KLN90B_ObsSource"; // Changes Input.ObsSource from the panel.xml on the fly
export const LVAR_ELECTRICITY_INDEX = "L:KLN90B_ElectricitySimVarIndex"; // Changes the index of Input.ElectricitySimVar from the panel.xml on the fly
export const LVAR_OBS_TARGET = "L:KLN90B_ObsTarget"; // Changes Output.ObsTarget from the panel.xml on the fly
export const LVAR_HEADING_INPUT = "L:KLN90B_HeadingInput"; // Changes Input.HeadingInput from the panel.xml on the fly. Roll steering and HDG up on NAV 5 and Super NAV 5 need it. The heading SimVar named in Input.HeadingInput is kept
export const LVAR_GPS_SIMVARS = "L:KLN90B_WriteGpsSimvars"; // Changes Output.WriteGPSSimVars from the panel.xml on the fly



