import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {KnobSelect} from "../controls/selects/KnobSelect";

/**
 * The choices in the order of the knob, the setting's value with its text; ENABLED, the default, first. `ENABLED` is
 * padded with a blank to the width of `DISABLED`, so that the underline covers eight cells in both states (a call: the
 * trainer's logs read the text, not the underline)
 */
const CHOICES: readonly (readonly [boolean, string])[] = [[true, 'ENABLED '], [false, 'DISABLED']];

type Set4Children = {
    anticipation: KnobSelect,
};

/**
 * SET 4, turn anticipation (4-10, figures 4-36 and 4-37; the KLN 89 trainer, which showed the page in both states in
 * its screen logs of 2026-10-20, docs/kln89-trainer-data/2026-10-20/q2b.csv and run120.csv). The page is in capitals
 * in the guide's figures and on the trainer alike. The guide's figures place the lines inexactly; the cells are the
 * trainer's. The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  |     TURN       |
 * row 1  | ANTICIPATION   |
 * row 2  |   ENABLED      |   the select 3-10: ENABLED or DISABLED
 * row 3  |                |
 * ```
 *
 * - One field, the select of SET 8 (KnobSelect): CRSR puts the cursor on it, and the inner knob switches between
 *   ENABLED and DISABLED at once, without ENT (4-10); ENT and CLR do nothing. In keyboard mode `E` and `D` choose.
 * - The choice is the core's user setting turnAnticipation, which the engine reads (NavCalculator), true by default and
 *   kept over a power cycle.
 */
export class Set4Page extends FourLinePage {
    readonly pageType = 'SET';
    readonly pageNumber = 4;
    readonly children: UIElementChildren<Set4Children>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        const setting = props.userSettings.getSetting('turnAnticipation');
        this.children = new UIElementChildren<Set4Children>({
            anticipation: new KnobSelect(
                CHOICES.map(([, text]) => text),
                () => Math.max(0, CHOICES.findIndex(([value]) => value === setting.get())),
                index => setting.set(CHOICES[index][0]),
            ),
        });
        this.cursorController = new CursorController(this.children);
    }

    render(): VNode {
        return (
            <pre>
                {'     TURN       \n ANTICIPATION   \n   '}{this.children.get('anticipation').render()}{'     \n                '}
            </pre>
        );
    }
}
