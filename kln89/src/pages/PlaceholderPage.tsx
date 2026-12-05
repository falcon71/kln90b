import {FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {TickController} from "@klncore/TickController";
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

/**
 * A page class made by placeholderPage, which knows the session that builds the page. The second argument is the ident
 * of a waypoint shown for its approval (WaypointConfirmPage), for the types whose page 1 is not built yet
 */
export type PlaceholderPageClass = (new (props: PageProps, approvalIdent?: string) => FourLinePage) & { readonly session: number };

/** The ident field of a waypoint page starts in cell 1 of the page area, after the cell of the arrow (cell 8 of the screen) */
const IDENT_COLUMN = 1;

/**
 * A page class of its own for one slot of the page tree, until its session builds the page. The tree finds a page by
 * its class, so every slot needs one. The page shows its field in row 3: ">Not built yet", or after CLR the session
 * that builds the page (3-17 for the cyclic field).
 *
 * Built with the ident of a waypoint, the page stands for page 1 of the waypoint's type during its approval (APT 1 and
 * USR 1, until sessions 5 and 6 build them): the ident shows in reverse video in the ident position, from cell 8 of the
 * screen, and flashes as a block (the KLN 89 trainer, 2026-12-05: a field of four cells for an airport, five for a user
 * waypoint).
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
        private readonly identRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

        /**
         * @param props the services
         * @param approvalIdent the ident of a waypoint shown for its approval, as wide as the type's ident field; none
         * for the page of the tree
         */
        constructor(props: PageProps, private readonly approvalIdent?: string) {
            super(props);
            this.field = new CyclicField(texts, props.memory.placeholderChoice.get(id) ?? 0,
                index => props.memory.placeholderChoice.set(id, index));
            this.children = UIElementChildren.forList([this.field]);
            this.cursorController = new CursorController(this.children);
        }

        render(): VNode {
            const ident = this.approvalIdent;
            const firstRow = ident === undefined
                ? `${BLANK_ROW}\n`
                : [' '.repeat(IDENT_COLUMN), <span ref={this.identRef} class="inverted">{ident}</span>,
                    `${' '.repeat(PAGE_COLUMNS - IDENT_COLUMN - ident.length)}\n`];
            return (
                <pre>
                    {firstRow}
                    {`${BLANK_ROW}\n`}
                    {this.field.render()}
                    {`${ROW_REST}\n${BLANK_ROW}`}
                </pre>
            );
        }

        tick(blink: boolean): void {
            super.tick(blink);
            //The ident of the approval flashes as a block (the KLN 89 trainer, 2026-12-05)
            if (this.approvalIdent !== undefined && TickController.checkRef(this.identRef)) {
                this.identRef.instance.classList.toggle('blink', blink);
            }
        }
    };
}
