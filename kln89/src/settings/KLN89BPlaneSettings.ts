import {PanelXmlReader} from "@klncore/settings/PanelXmlReader";

/** The name of the instrument in the PlaneHTMLConfig of panel.xml: the unit's own, not borrowed */
export const INSTRUMENT_NAME = "KLN89B";

/** Every key comes with the function that reads it */
export interface KLN89BPlaneSettings {
}

export class KLN89BPlaneSettingsParser {

    private reader: PanelXmlReader = new PanelXmlReader(null, INSTRUMENT_NAME);

    /** One line for each invalid value of the last parse, for the aircraft developer */
    public get problems(): readonly string[] {
        return this.reader.problems;
    }

    public parsePlaneSettings(xmlConfig: Document | null): KLN89BPlaneSettings {
        this.reader = new PanelXmlReader(xmlConfig, INSTRUMENT_NAME);
        return {};
    }

}
