import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {KnobSelect} from "../controls/selects/KnobSelect";
import {StepField} from "../controls/selects/StepField";
import {TextDisplay} from "../controls/displays/TextDisplay";

/** Meters in a foot: the feet of a meter value convert through the same factor */
const METERS_PER_FOOT = 0.3048;
const WARN_MIN_FT = 200;
const WARN_MAX_FT = 900;
const WARN_MIN_M = 60;
const WARN_MAX_M = 270;
/** The glyph of the deviation, U+00B1 */
const PLUS_MINUS = '\u00B1';

type Set9Children = {
    alert: KnobSelect,
    warn: StepField,
    volume: StepField,
    warnLabel: TextDisplay,
    warnUnit: TextDisplay,
    volumeLabel: TextDisplay,
    volumeRest: TextDisplay,
};

/**
 * SET 9, the altitude alert (4-14 to 4-16; the KLN 89 trainer, 2026-12-09, design of session 14, sections 3a and 11.1).
 * The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  |   Altitude     |
 * row 1  | Alert: ON      |   OFF or ON in 8-10, underlined
 * row 2  | Warn: (U+00B1)300ft   |   the value in 8-10, the unit from 11
 * row 3  | Volume: 99     |   the value in 9-10
 * ```
 *
 * - Alert is a KnobSelect, Warn and Volume are StepFields: the inner knob changes them at once, both ways, wrapping;
 *   ENT and CLR do nothing. With Alert OFF rows 2 and 3 are blank and the two fields are no stops. The cursor's order is
 *   `Leg`, Alert, Warn, Volume.
 * - Warn is 200 to 900 ft by 100; in meters of SET 8 it is 60 to 270 by 10 (4-14), stored as the feet of the shown value,
 *   so that a click always steps the shown value (a call: the trainer was not set to meters here).
 * - Without `Output.AltitudeAlertEnabled` the page shows `Feature Disabled` (4-16) and has no field but `Leg`.
 * - The settings are the core's altAlertEnabled, altAlertWarn and altAlertVolume, kept over a power cycle.
 */
export class Set9Page extends FourLinePage {
    readonly pageType = 'SET';
    readonly pageNumber = 9;
    readonly children: UIElementChildren<Set9Children>;
    readonly cursorController: CursorController;
    private readonly installed: boolean;

    constructor(props: PageProps) {
        super(props);
        const settings = props.userSettings;
        this.installed = props.planeSettings.output.altitudeAlertEnabled;
        const enabled = settings.getSetting('altAlertEnabled');
        const warn = settings.getSetting('altAlertWarn');
        const volume = settings.getSetting('altAlertVolume');
        const detail = () => enabled.get();
        if (!this.installed) {
            //No field: the cursor has the mode field only
            this.children = new UIElementChildren<Set9Children>({} as never);
            this.cursorController = new CursorController(this.children);
            return;
        }
        this.children = new UIElementChildren<Set9Children>({
            alert: new KnobSelect(['OFF', 'ON '], () => enabled.get() ? 1 : 0, index => enabled.set(index === 1)),
            warn: new StepField(3, () => detail() ? this.warnText() : '', direction => this.stepWarn(direction), () => !detail()),
            volume: new StepField(2, () => detail() ? String(volume.get()).padStart(2, '0') : '', direction => {
                volume.set((volume.get() + direction + 100) % 100);
            }, () => !detail()),
            warnLabel: new TextDisplay(' '.repeat(8)),
            warnUnit: new TextDisplay(' '.repeat(5)),
            volumeLabel: new TextDisplay(' '.repeat(9)),
            volumeRest: new TextDisplay(' '.repeat(5)),
        });
        this.cursorController = new CursorController(this.children);
    }

    private inMeters(): boolean {
        return this.props.unitFormat.altitudeUnit() === 'm';
    }

    /** The shown Warn in meters, on the grid of 10 and within the range: the feet converted and rounded */
    private warnMeters(): number {
        const feet = this.props.userSettings.getSetting('altAlertWarn').get();
        const meters = Math.round(feet * METERS_PER_FOOT / 10) * 10;
        return Math.min(WARN_MAX_M, Math.max(WARN_MIN_M, meters));
    }

    /** The shown Warn, right-aligned in three cells */
    private warnText(): string {
        const shown = this.inMeters() ? this.warnMeters() : this.props.userSettings.getSetting('altAlertWarn').get();
        return String(shown).padStart(3, ' ');
    }

    /** One click: the next value of the shown unit, wrapping, stored in feet */
    private stepWarn(direction: 1 | -1): void {
        const setting = this.props.userSettings.getSetting('altAlertWarn');
        if (this.inMeters()) {
            let meters = this.warnMeters() + 10 * direction;
            if (meters > WARN_MAX_M) {
                meters = WARN_MIN_M;
            } else if (meters < WARN_MIN_M) {
                meters = WARN_MAX_M;
            }
            setting.set(Math.round(meters / METERS_PER_FOOT));
            return;
        }
        //The next hundred in the direction, also from a stored value off the grid (feet stored from meters)
        const feet = setting.get();
        let next = direction === 1 ? Math.floor(feet / 100) * 100 + 100 : Math.ceil(feet / 100) * 100 - 100;
        if (next > WARN_MAX_FT) {
            next = WARN_MIN_FT;
        } else if (next < WARN_MIN_FT) {
            next = WARN_MAX_FT;
        }
        setting.set(next);
    }

    render(): VNode {
        if (!this.installed) {
            return (<pre>{'   Altitude     \n   Alert        \nFeature Disabled\n' + ' '.repeat(16)}</pre>);
        }
        const c = this.children;
        return (
            <pre>
                {'   Altitude     \n Alert: '}{c.get('alert').render()}{'     \n'}
                {c.get('warnLabel').render()}{c.get('warn').render()}{c.get('warnUnit').render()}{'\n'}
                {c.get('volumeLabel').render()}{c.get('volume').render()}{c.get('volumeRest').render()}
            </pre>
        );
    }

    tick(blink: boolean): void {
        super.tick(blink);
        if (!this.installed) {
            return;
        }
        const c = this.children;
        const detail = this.props.userSettings.getSetting('altAlertEnabled').get();
        c.get('warnLabel').text = detail ? ` Warn: ${PLUS_MINUS}` : ' '.repeat(8);
        c.get('warnUnit').text = detail ? (this.inMeters() ? 'm    ' : 'ft   ') : ' '.repeat(5);
        c.get('volumeLabel').text = detail ? ' Volume: ' : ' '.repeat(9);
        c.get('volumeRest').text = ' '.repeat(5);
    }
}
