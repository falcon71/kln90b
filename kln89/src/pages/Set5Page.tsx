import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {KnobSelect} from "../controls/selects/KnobSelect";
import {FIRST_CELL_CHARS} from "../controls/IdentCells";

type Set5Children = {
    character: KnobSelect,
};

/**
 * SET 5, the first character an empty ident starts at (3-15; spec of session 4, section 8). The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  |Default First   |
 * row 1  | Character of   |
 * row 2  |Wpt Identifier  |
 * row 3  |   Entry: A     |   the field in cell 10 (cell 17 of the screen)
 * ```
 *
 * - One field, a select of one cell (KnobSelect): `A` to `Z`, then `0` to `9`, round again, no blank, as the first cell
 *   of an ident (IdentCells.FIRST_CELL_CHARS). The inner knob sets the character at once, without ENT; ENT and CLR do
 *   nothing.
 * - The character is the user setting defaultFirstCharacter, kept over a power cycle. A stored value outside the list
 *   shows as `A`, and the knob steps from there.
 * - Which ident fields use it is theirs to say (IdentCells.openingChar): the page ident only when it is empty.
 */
export class Set5Page extends FourLinePage {
    readonly pageType = 'SET';
    readonly pageNumber = 5;
    readonly children: UIElementChildren<Set5Children>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        const setting = props.userSettings.getSetting('defaultFirstCharacter');
        this.children = new UIElementChildren<Set5Children>({
            character: new KnobSelect(
                FIRST_CELL_CHARS,
                () => Math.max(0, FIRST_CELL_CHARS.indexOf(setting.get())),
                index => setting.set(FIRST_CELL_CHARS[index]),
            ),
        });
        this.cursorController = new CursorController(this.children);
    }

    render(): VNode {
        return (
            <pre>
                {'Default First   \n Character of   \nWpt Identifier  \n   Entry: '}{this.children.get('character').render()}{'     '}
            </pre>
        );
    }
}
