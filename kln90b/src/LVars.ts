/**
 * The prefix of every LVar of the unit when panel.xml names none (LVarPrefix, #578): an LVar is `L:<prefix><name>`. The
 * comments below name the LVars with this prefix
 */
export const DEFAULT_LVAR_PREFIX = "KLN90B_";

/** What a prefix of panel.xml may hold: an LVar's name has no space and no punctuation but the underscore */
export const NAME_PATTERN = /^[A-Za-z0-9_]+$/;

/** The flight planner id when panel.xml names none (FlightPlannerId, #578) */
export const DEFAULT_FLIGHT_PLANNER_ID = "kln90b";

/**
 * Every LVar of the unit under the prefix the aircraft chose. An aircraft that uses the attachment system gives both KLN
 * units one prefix and reads either the same way; an aircraft that hot swaps keeps a prefix per unit (#578)
 */
export function lvarNames(prefix: string) {
    return {
        //##############
        //###Readonly###
        //##############
        POWER: `L:${prefix}Power`, // Boolean, position of the power switch. The unit itelf will still be off if electricity is not avaiable. Use H:KLN90B_Power_Toggle, H:KLN90B_Power_On or H:KLN90B_Power_Off to set
        RIGHT_SCAN: `L:${prefix}RightScan`, //Boolean. false = in, normal. true = out, scan. Use H:KLN90B_RightScan_Toggle to set

        // Do not use GPS WP BEARING to animate a RMI, as that is optimized for the autopilot. This one will display the bearing according to appendix A of the manual.
        // Please see https://github.com/falcon71/kln90b/wiki/RMI for details
        GPS_WP_BEARING: `L:${prefix}GPS_WP_BEARING`,

        HSI_TF_FLAGS: `L:${prefix}HSI_TF_FLAGS`, //Enum. To from to animate the HSI: 0 = flagged (no TO/FROM), 1 = TO, 2 = FROM. Please see https://github.com/falcon71/kln90b/wiki/CDI--HSI for details

        ROLL_COMMAND: `L:${prefix}RollCommand`, //Degrees, positive for a left bank, at most 25.3 either way. Roll steering command for the autopilot, sent ten times a second and moving by at most 2 degrees a second, except in the self test, whose pattern goes in steps of 1 degree once a second; 0 at once without a command (#702). Please see https://github.com/falcon71/kln90b/wiki/Autopilot for details

        INTEGRITY_WARNING: `L:${prefix}IntegrityWarn`, //ARINC label 261 bit 24 (GPS integrity): true when integrity fails, i.e. no valid fix or RAIM unavailable at the alert limit of the current flight phase (#453)

        // Number, nautical miles, positive = fly left. The cross track of ARINC label 116, for EFIS displays. The unit measures it once
        // per second and carries it forward every 0.1 s in between, as the KLN 89's software does; for the KLN 90B there are only hints
        // of that (TickController, #643). Being digital, it is not smoothed like the analog deviation bar, which GPS WP CROSS TRK follows. 0 without an active waypoint. Please see https://github.com/falcon71/kln90b/wiki/CDI--HSI for details
        XTK: `L:${prefix}XTK`,

        //External annunciators, see https://github.com/falcon71/kln90b/wiki/External-Annunciators for details
        MSG_LIGHT: `L:${prefix}MsgLight`, //Boolean. true whenever the MSG light flashes
        // Boolean. true while the waypoint alert is on. It flashes before a turn and before a waypoint without a turn and is
        // steady during the turn and on the self-test, as the real light does (3-29, 4-8, #437). Like L:KLN90B_MsgLight, the
        // aircraft adds no flash of its own
        WPT_LIGHT: `L:${prefix}WptLight`,
        // Boolean. true if the self-test is shown and all external annunciator lights should light up.
        // Deprecated (#451): still written as before, but not needed. On the self-test the lamp outputs light every lamp
        // themselves: L:KLN90B_MsgLight, L:KLN90B_WptLight and GPS APPROACH MODE 3 (ARM and ACTV)
        ANNUN_TEST: `L:${prefix}AnnunTest`,

        // Number, 0 to 99. The altitude alert volume of SET 9 (3-57). The unit cannot set the loudness of kln_short_beep and
        // kln_long_beep itself; an aircraft that wants it maps this LVar to a Wwise RTPC on both sounds in its sound.xml. Please
        // see https://github.com/falcon71/kln90b/wiki/panel.xml-customization for details
        ALERT_VOLUME: `L:${prefix}AlertVolume`,

        // Boolean. true while the altitude alert sounds (#579): from the first of its tones to the end of the last (KLN 90B 3-56,
        // 3-58), also while the self-test's five tones sound. For a lamp or a Sonalert, as the real unit's ALT ALERT output on P901
        // pin 38, which is pulled low while the tones sound (installation manual 1-8, 2-7). Like the beeps, it needs
        // Output.AltitudeAlertEnabled; it is false while the unit is off. If the aircraft declares no kln_short_beep in its
        // sound.xml, no end of a tone is ever reported, and the output goes dark 3 s after a tone. Please see
        // https://github.com/falcon71/kln90b/wiki/External-Annunciators for details
        ALT_ALERT: `L:${prefix}AltAlert`,

        // Boolean. true while the unit transmits on its ARINC 429 output, or on its RS-232 output with the nav data
        // (Output.DataInterface RS232; without it the RS-232 output carries nothing in the sim). Fictional: no pin carries it. An
        // EFIS that takes the nav data and the MSG annunciation over the bus cannot see when the data stop, so it reads these: 0
        // while the unit is off, while it boots until the Self Test page shows (the main page at an engine-running start), and
        // while the failure simulation has failed that output (#458, FLR pages 429 OUTPUT and RS-232 OUT).
        // Please see https://github.com/falcon71/kln90b/wiki/Failures for details
        ARINC429_OUTPUT_TRANSMITTED: `L:${prefix}Arinc429OutputTransmitted`,
        RS232_OUTPUT_TRANSMITTED: `L:${prefix}Rs232OutputTransmitted`,

        //##############
        //###Writable###
        //##############
        BRIGHTNESS: `L:${prefix}Brightness`,  // Float, 0 to 1. This SimVar is writable for hardware, though the events H:KLN90B_Brt_Inc and H:KLN90B_Brt_Dec are preferred
        DISABLE: `L:${prefix}Disabled`, // Set to 1 to disable this device completely for hot swapping. See https://github.com/falcon71/kln90b/wiki/Hot-Swapping-and-Package-Detection for details
        OBS_SOURCE: `L:${prefix}ObsSource`, // Changes Input.ObsSource from the panel.xml on the fly
        ELECTRICITY_INDEX: `L:${prefix}ElectricitySimVarIndex`, // Changes the index of Input.ElectricitySimVar from the panel.xml on the fly
        OBS_TARGET: `L:${prefix}ObsTarget`, // Changes Output.ObsTarget from the panel.xml on the fly
        HEADING_INPUT: `L:${prefix}HeadingInput`, // Changes Input.HeadingInput from the panel.xml on the fly. Roll steering and HDG up on NAV 5 and Super NAV 5 need it. The heading SimVar named in Input.HeadingInput is kept
        GPS_SIMVARS: `L:${prefix}WriteGpsSimvars`, // Changes Output.WriteGPSSimVars from the panel.xml on the fly
    } as const;
}

/** The names of the unit's LVars, built once from the prefix of panel.xml (LVarPrefix, #578) */
export type LVarNames = ReturnType<typeof lvarNames>;

/** The names with the default prefix, for the tests: the unit itself reads the names from its plane settings */
export const DEFAULT_LVARS: LVarNames = lvarNames(DEFAULT_LVAR_PREFIX);
