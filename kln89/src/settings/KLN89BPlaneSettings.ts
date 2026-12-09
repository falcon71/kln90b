import {SimVarValueType} from "@microsoft/msfs-sdk";
import {PanelXmlReader} from "@klncore/settings/PanelXmlReader";
import {InputSettings} from "@klncore/inputs/InputSettings";
import {NavPlaneSettings} from "@klncore/settings/NavPlaneSettings";
import {LVAR_ELECTRICITY_INDEX, LVAR_GPS_SIMVARS, LVAR_OBS_SOURCE} from "../LVars";

/** The name of the instrument in the PlaneHTMLConfig of panel.xml: the unit's own, not borrowed */
export const INSTRUMENT_NAME = "KLN89";

/** What the aircraft's unit is approved for (1-2) */
export enum Approval {
    /** VFR only */
    VFR,
    /** IFR en route and terminal */
    EnRoute,
    /** IFR with approaches */
    Approach,
}

/** The names of the key's values, in the order of the enum */
const APPROVALS = ["VFR", "EnRoute", "Approach"] as const;
const OBS_DEVICES = [0, 1, 2] as const;

/**
 * The heading SimVar of an aircraft that has a heading input. A constant until the heading input has its key
 * (session 16), as the KLN 90B's default
 */
const HEADING_SIMVAR = 'PLANE HEADING DEGREES GYRO';

/** The index at the end of the name of Input.ElectricitySimVar, which L:KLN90B_ElectricitySimVarIndex overrides */
export const ELECTRICITY_INDEX = /:(\d+)$/;

/** Every key comes with the function that reads it */
export interface KLN89BPlaneSettings extends InputSettings, NavPlaneSettings {
    approval: Approval;
    input: InputSettings["input"] & NavPlaneSettings["input"] & {
        /** The bool SimVar of the aircraft's power; empty for none, which leaves the unit on its knob alone */
        electricitySimVar: string;
    };
    output: NavPlaneSettings["output"] & {
        /** Whether the unit writes the sim's GPS SimVars (Interconnect.gps) */
        writeGPSSimVars: boolean;
        /** Whether altitude alerting is installed: the alert's pins are wired, not strapped to ground */
        altitudeAlertEnabled: boolean;
    };
}

export class KLN89BPlaneSettingsParser {

    private reader: PanelXmlReader = new PanelXmlReader(null, INSTRUMENT_NAME);

    /** One line for each invalid value of the last parse, for the aircraft developer */
    public get problems(): readonly string[] {
        return this.reader.problems;
    }

    public parsePlaneSettings(xmlConfig: Document | null): KLN89BPlaneSettings {
        const reader = new PanelXmlReader(xmlConfig, INSTRUMENT_NAME);
        this.reader = reader;
        const settings: KLN89BPlaneSettings = {
            //1-2: the real unit's factory setting is VFR; the default gives an aircraft without the key the full unit
            approval: Approval[reader.getChoice("Approval", APPROVALS, "Approach")],
            input: {
                //Whether an encoding altimeter is connected (install manual, as the KLN 90B's key)
                altimeterInterfaced: reader.getBoolean("Input.AltimeterInterfaced", true),
                //Which indicator's selected course the unit reads; 0 is none. The default is the KLN 90B's
                obsSource: reader.getChoice("Input.ObsSource", OBS_DEVICES, 1),
                //The keys of the air data computer and of the heading input come with their first use (session 16)
                airdata: {isInterfaced: false, baroSource: 0},
                headingInput: false,
                headingSimVar: HEADING_SIMVAR,
                //Real unit: P892-19 aircraft power, 11 to 33 V DC, against the ground of P892-20 (IM 1-1, 2-7). The poll of
                //SimVarSync reads it. A pretty-printed element ends in whitespace, which would hide the index
                electricitySimVar: reader.getString("Input.ElectricitySimVar", "").trim(),
                //What the navigation engine reads of the switches; inert while the mode is always Leg (spec of session 8a,
                //section 7.1). Session 13 revisits it with OBS mode
                externalSwitches: {legObsSwitchInstalled: false},
            },
            output: {
                //Real unit: P891-19 ALT ALERT, sampled at power-up. Open or driving a Sonalert or a lamp = an output, and the
                //pilot can use the altitude alert; strapped to ground = an input, and the alert functions are disabled (IM
                //2-62, 2-7). The KLN 90B's key of the same name, and its default
                altitudeAlertEnabled: reader.getBoolean("Output.AltitudeAlertEnabled", false),
                //Fictional, as on the KLN 90B: it switches the sim's GPS SimVars, which stand for the unit's outputs
                writeGPSSimVars: reader.getBoolean("Output.WriteGPSSimVars", true),
                //The unit drives no course pointer; inert while the mode is always Leg. Session 13 revisits it
                obsTarget: 0,
            },
        };

        //Real unit: fictional. The runtime overrides start from the panel.xml values, as KLN90BPlaneSettingsParser seeds
        //its own; SimVarSync reads them back. A real installation's wiring does not change in flight. The seeding writes
        //over what an earlier unit of the same flight left, as the KLN 90B's does (spec of session 9, section 7.3)
        SimVar.SetSimVarValue(LVAR_OBS_SOURCE, SimVarValueType.Number, settings.input.obsSource);
        SimVar.SetSimVarValue(LVAR_GPS_SIMVARS, SimVarValueType.Bool, settings.output.writeGPSSimVars);
        const electricityIndex = ELECTRICITY_INDEX.exec(settings.input.electricitySimVar);
        if (electricityIndex !== null) {
            SimVar.SetSimVarValue(LVAR_ELECTRICITY_INDEX, SimVarValueType.Number, Number(electricityIndex[1]));
        }

        return settings;
    }

}
