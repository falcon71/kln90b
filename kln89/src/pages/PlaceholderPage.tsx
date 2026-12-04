import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CyclicField} from "../controls/selects/CyclicField";
import {CursorController} from "./CursorController";
import {PAGE_COLUMNS, pageId, PageType} from "../Screen";

/** The texts of a placeholder's field. Index 0 is shown after a power-on */
const NOT_BUILT = 'Not built yet';
/** The longest text the second one can be: "Session 19" */
const LONGEST_SESSION_TEXT = 'Session 00';
const TEXT_LENGTH = Math.max(NOT_BUILT.length, LONGEST_SESSION_TEXT.length);

/** The cells after the field in its row, which is 16 cells wide */
const ROW_REST = ' '.repeat(PAGE_COLUMNS - 1 - TEXT_LENGTH);
const BLANK_ROW = ' '.repeat(PAGE_COLUMNS);

/** A page class made by placeholderPage, which knows the session that builds the page */
export type PlaceholderPageClass = (new (props: PageProps) => FourLinePage) & { readonly session: number };

/**
 * A page class of its own for one slot of the page tree, until its session builds the page. The tree finds a page by
 * its class, so every slot needs one. The page shows its field in row 3: ">Not built yet", or after CLR the session
 * that builds the page (3-17 for the cyclic field).
 * @param type the page type of the slot
 * @param number the page number of the slot; null for a type with one page (ACT)
 * @param session the roadmap session that builds the page
 */
export function placeholderPage(type: PageType, number: number | null, session: number): PlaceholderPageClass {
    const id = pageId(type, number, false);
    const texts = [NOT_BUILT, `Session ${session}`].map(text => text.padEnd(TEXT_LENGTH, ' '));

    return class extends FourLinePage {
        static readonly session = session;
        readonly pageType = type;
        readonly pageNumber = number;
        readonly children: UIElementChildren<any>;
        readonly cursorController: CursorController;
        private readonly field: CyclicField;

        constructor(props: PageProps) {
            super(props);
            this.field = new CyclicField(texts, props.memory.placeholderChoice.get(id) ?? 0,
                index => props.memory.placeholderChoice.set(id, index), this.cursorLook);
            this.children = UIElementChildren.forList([this.field]);
            this.cursorController = new CursorController(this.children);
        }

        render(): VNode {
            return (
                <pre>
                    {`${BLANK_ROW}\n${BLANK_ROW}\n`}
                    {this.field.render()}
                    {`${ROW_REST}\n${BLANK_ROW}`}
                </pre>
            );
        }
    };
}
