/**
 * Reads the keys of one <Instrument> of a PlaneHTMLConfig document and collects what it rejects
 */
export class PanelXmlReader {

    /**
     * One line per rejected value, for the aircraft developer. A rejected value is never used; the key gets its default
     * instead.
     */
    public readonly problems: string[] = [];

    private readonly instrument: Element | null;

    /**
     * @param xmlConfig null when the aircraft has no panel.xml
     * @param instrumentName the text of <Name>
     */
    constructor(xmlConfig: Document | null, instrumentName: string) {
        this.instrument = xmlConfig === null ? null : PanelXmlReader.findInstrument(xmlConfig, instrumentName);
    }

    private static findInstrument(xmlConfig: Document, instrumentName: string): Element | null {
        const instrumentConfigs = xmlConfig.getElementsByTagName('Instrument');
        for (let i = 0; i < instrumentConfigs.length; i++) {
            const el = instrumentConfigs.item(i);

            if (el !== null) {
                const nameEl = el.getElementsByTagName('Name');
                if (nameEl.length > 0 && nameEl[0].textContent === instrumentName) {
                    return el;
                }
            }
        }
        return null;
    }

    /**
     * The text as it is. An empty element gives the empty text and no problem, so this is for a key that may be empty
     */
    public getString(key: string, defaultValue: string): string {
        return this.getText(key) ?? defaultValue;
    }

    /**
     * The trimmed text of a key that needs one. An empty element, or one of only whitespace, is rejected (#630)
     * @param expected what the text is, for the problem line: "a SimVar"
     */
    public getNonEmptyString(key: string, expected: string, defaultValue: string): string {
        const text = this.getText(key)?.trim();
        if (text === undefined) {
            return defaultValue;
        }
        return text === "" ? this.reject(key, text, expected, defaultValue) : text;
    }

    /**
     * Only true or false. Anything else, like True or 1, is rejected
     */
    public getBoolean(key: string, defaultValue: boolean): boolean {
        const text = this.getText(key)?.trim();
        if (text === undefined) {
            return defaultValue;
        }
        switch (text) {
            case "true":
                return true;
            case "false":
                return false;
            default:
                return this.reject(key, text, "true or false", defaultValue);
        }
    }

    /**
     * One of the documented values, written exactly as listed
     */
    public getChoice<T extends string | number>(key: string, choices: readonly T[], defaultValue: T): T {
        const text = this.getText(key)?.trim();
        if (text === undefined) {
            return defaultValue;
        }
        const choice = choices.find(c => String(c) === text);
        if (choice === undefined) {
            return this.reject(key, text, `one of ${choices.join(", ")}`, defaultValue);
        }
        return choice;
    }

    /**
     * Records a problem line and returns the default
     * @param used what the line says is used, for a default that says nothing to the aircraft developer, like null (#631)
     */
    public reject<T>(key: string, text: string, expected: string, defaultValue: T, used: string = `The default ${defaultValue}`): T {
        this.problems.push(`${key}: "${text}" is not ${expected}. ${used} is used.`);
        return defaultValue;
    }

    /**
     * The text of the element at the dotted path, or undefined if the key or the instrument is missing. Each element counts
     * only right below its parent, so that two keys of one name at different depths are told apart (#710)
     */
    public getText(key: string): string | undefined {
        let element = this.instrument;
        for (const subkey of key.split(".")) {
            if (element === null) {
                return undefined;
            }
            element = PanelXmlReader.findChild(element, subkey);
        }

        return element?.textContent ?? undefined;
    }

    private static findChild(parent: Element, name: string): Element | null {
        const elements = parent.getElementsByTagName(name);
        for (let i = 0; i < elements.length; i++) {
            if (elements[i].parentNode === parent) {
                return elements[i];
            }
        }
        return null;
    }

}
