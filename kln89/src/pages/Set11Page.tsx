import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {StepField} from "../controls/selects/StepField";
import {TextDisplay} from "../controls/displays/TextDisplay";

/** The factory step, which the page names */
const DEFAULT_STEP = 4;

type Set11Children = {
    step: StepField,
    rest: TextDisplay,
};

/**
 * SET 11, the minimum display brightness (3-9, figures 3-25 and 3-26; the KLN 89 trainer, 2026-12-09, for the cursor on the
 * digit, no wrap, the change at once and `Default` beside 4; design of session 16, section 8). The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  |  MIN DISPLAY   |
 * row 1  | BRIGHTNESS ADJ |
 * row 2  |                |
 * row 3  |      4 Default |   the step in cell 6, underlined; ` Default` only at the factory step
 * ```
 *
 * The inner knob steps 0 to 9 and stops at both ends. The step is the user setting `minBrightness`, kept over a power
 * cycle; the BrightnessManager reads it.
 */
export class Set11Page extends FourLinePage {
    readonly pageType = 'SET';
    readonly pageNumber = 11;
    readonly children: UIElementChildren<Set11Children>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        const setting = props.userSettings.getSetting('minBrightness');
        this.children = new UIElementChildren<Set11Children>({
            step: new StepField(1, () => String(setting.get()), direction => {
                setting.set(Math.min(9, Math.max(0, setting.get() + direction)));
            }),
            rest: new TextDisplay(' '.repeat(9)),
        });
        this.cursorController = new CursorController(this.children);
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {'  MIN DISPLAY   \n BRIGHTNESS ADJ \n' + ' '.repeat(16) + '\n      '}{c.get('step').render()}{c.get('rest').render()}
            </pre>
        );
    }

    override tick(blink: boolean): void {
        super.tick(blink);
        this.children.get('rest').text = this.props.userSettings.getSetting('minBrightness').get() === DEFAULT_STEP ? ' Default ' : ' '.repeat(9);
    }
}
