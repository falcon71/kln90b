import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {KnobSelect} from "../controls/selects/KnobSelect";
import {StepField} from "../controls/selects/StepField";
import {TextDisplay} from "../controls/displays/TextDisplay";
import {METERS_PER_FOOT} from "../data/UnitFormat";

const BUFFER_MAX_FT = 99900;
const BUFFER_MAX_M = 30440;
/** The glyph of the deviation, U+00B1 */
const PLUS_MINUS = '\u00B1';

type Set7Children = {
    alert: KnobSelect,
    buffer: StepField,
    bufferLabel: TextDisplay,
    bufferUnit: TextDisplay,
};

/**
 * SET 7, the SUA alert (3-70, figures 3-204 to 3-206; the KLN 89 trainer, 2026-12-09, `report-session-15-set9.md`;
 * design of session 17, section 8). The cells are measured from figures 3-204 to 3-206 (screen cells 0 to 22, the page
 * area from cell 7); the strings are the figures' and the trainer report's (`Buffer:` + U+00B1 + `00300ft`, 100 ft a
 * click). The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  |   SUA ALERT    |   screen cells 10-18
 * row 1  |    ENABLED     |   DISABLED or ENABLED from page cell 4 (screen cell 11), underlined
 * row 2  |Buffer:(U+00B1)00500ft |   Buffer: from cell 0, the sign in 7, the five digits in 8-12, the unit in 13-14
 * row 3  |                |
 * ```
 *
 * The cursor underlines the select over its eight cells (a call: SET 9's rule for a KnobSelect, which the figures
 * show as underlined over its text) and the buffer over its five digits.
 *
 * - The switch is a KnobSelect and the buffer a StepField: the inner knob changes them at once, both ways. ENT and CLR
 *   do nothing. With `DISABLED` the buffer row is blank and the buffer is no stop (the video of the real unit, 08:00).
 *   The cursor's order is `Leg`, the switch, the buffer.
 * - The buffer is 0 to 99900 ft by 100; in meters of SET 8 it is 0 to 30440 by 10 (the five digits of the cells hold
 *   no more), stored as the feet of the shown value, as SET 9's Warn, so that a click always steps the shown value.
 *   Both ranges wrap (a ruling: 0 counter-clockwise gives the top).
 * - The settings are the core's `airspaceAlertEnabled` and `airspaceAlertBuffer`, kept over a power cycle and read by
 *   the core's airspace alert.
 */
export class Set7Page extends FourLinePage {
    readonly pageType = 'SET';
    readonly pageNumber = 7;
    readonly children: UIElementChildren<Set7Children>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        const settings = props.userSettings;
        const enabled = settings.getSetting('airspaceAlertEnabled');
        this.children = new UIElementChildren<Set7Children>({
            alert: new KnobSelect(['DISABLED', 'ENABLED '], () => enabled.get() ? 1 : 0, index => enabled.set(index === 1)),
            buffer: new StepField(5, () => enabled.get() ? this.bufferText() : '', direction => this.stepBuffer(direction), () => !enabled.get()),
            bufferLabel: new TextDisplay(' '.repeat(8)),
            bufferUnit: new TextDisplay(' '.repeat(2)),
        });
        this.cursorController = new CursorController(this.children);
    }

    private inMeters(): boolean {
        return this.props.unitFormat.altitudeUnit() === 'm';
    }

    /** The shown buffer in meters, on the grid of 10 and within the range: the feet converted and rounded */
    private bufferMeters(): number {
        const feet = this.props.userSettings.getSetting('airspaceAlertBuffer').get();
        const meters = Math.round(feet * METERS_PER_FOOT / 10) * 10;
        return Math.min(BUFFER_MAX_M, Math.max(0, meters));
    }

    /** The shown buffer, zero-padded to five digits */
    private bufferText(): string {
        const shown = this.inMeters() ? this.bufferMeters() : this.props.userSettings.getSetting('airspaceAlertBuffer').get();
        return String(shown).padStart(5, '0');
    }

    /** One click: the next value of the shown unit, wrapping, stored in feet */
    private stepBuffer(direction: 1 | -1): void {
        const setting = this.props.userSettings.getSetting('airspaceAlertBuffer');
        if (this.inMeters()) {
            let meters = this.bufferMeters() + 10 * direction;
            if (meters > BUFFER_MAX_M) {
                meters = 0;
            } else if (meters < 0) {
                meters = BUFFER_MAX_M;
            }
            setting.set(Math.round(meters / METERS_PER_FOOT));
            return;
        }
        //The next hundred in the direction, also from a stored value off the grid (feet stored from meters)
        const feet = setting.get();
        let next = direction === 1 ? Math.floor(feet / 100) * 100 + 100 : Math.ceil(feet / 100) * 100 - 100;
        if (next > BUFFER_MAX_FT) {
            next = 0;
        } else if (next < 0) {
            next = BUFFER_MAX_FT;
        }
        setting.set(next);
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {'   SUA ALERT    \n    '}{c.get('alert').render()}{'    \n'}
                {c.get('bufferLabel').render()}{c.get('buffer').render()}{c.get('bufferUnit').render()}{'\n'}
                {' '.repeat(16)}
            </pre>
        );
    }

    override tick(blink: boolean): void {
        super.tick(blink);
        const c = this.children;
        const detail = this.props.userSettings.getSetting('airspaceAlertEnabled').get();
        c.get('bufferLabel').text = detail ? `Buffer:${PLUS_MINUS}` : ' '.repeat(8);
        c.get('bufferUnit').text = detail ? (this.inMeters() ? 'm ' : 'ft') : '  ';
    }
}
