import {PanelXmlReader} from "@klncore/settings/PanelXmlReader";
import {InputSettings} from "@klncore/inputs/InputSettings";

/** The name of the instrument in the PlaneHTMLConfig of panel.xml: the unit's own, not borrowed */
export const INSTRUMENT_NAME = "KLN89B";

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

/** Every key comes with the function that reads it */
export interface KLN89BPlaneSettings extends InputSettings {
    approval: Approval;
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
        return {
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
            },
        };
    }

}
