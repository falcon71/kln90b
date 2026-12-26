import {EventBus, FSComponent, IcaoValue, ICAO, NodeReference, Subscription, VNode} from "@microsoft/msfs-sdk";
import {TickController} from "@klncore/TickController";
import {NO_CHILDREN, PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController, EnterResult, Field} from "./CursorController";
import {CursorLook, showFieldLook} from "../controls/FieldLook";
import {ScratchpadMessage, showScratchpad} from "../controls/StatusColumn";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";

/** The rows of entries under the header */
const VISIBLE_ROWS = 3;
/** The cells of a row the cursor and the delete question cover: 8 to 20 of the screen */
export const ROW_CELLS = 13;
/** The cells of an ident in a row, 13 to 17 of the screen */
const IDENT_CELLS = 5;

/**
 * The cells 8 to 20 of a row that shows an ident in 13 to 17, followed by the text given from cell 18 on
 * @param ident the ident
 * @param after the cells from 18 on, at most three
 */
export function identCells(ident: string, after: string = ''): string {
    return `     ${ident.padEnd(IDENT_CELLS, ' ')}${after}`.padEnd(ROW_CELLS, ' ');
}

/**
 * The delete question in cells 8 to 20: `Del` 8 to 10, the ident 13 to 17, the text given from cell 18 on, which ends in
 * `?` at cell 20 (the KLN 89 trainer, 2026-12-05, T25)
 * @param ident the ident
 * @param before the cells 18 and 19 before the `?`
 */
export function deleteQuestion(ident: string, before: string = '  '): string {
    return `Del  ${ident.padEnd(IDENT_CELLS, ' ')}${before}?`;
}

/** The list's order: by ident, digits first, as the scan list, and the waypoints of one ident by the V2 ICAO */
export function byIdent(a: IcaoValue, b: IcaoValue): number {
    return a.ident.localeCompare(b.ident) || ICAO.valueToStringV2(a).localeCompare(ICAO.valueToStringV2(b));
}

/**
 * A row of the list, always a cursor stop, whether it holds an entry or not (the maintainer, 2026-12-05). It shows the
 * entry of its place in the list (WaypointListPage), or blanks below the last one, in cells 8 to 20 of the screen.
 *
 * - With the cursor the cells 8 to 20 are underlined and flash as a prompt does (CursorLook.AllDark), also on a blank
 *   row, where the underline is the only sign of the cursor. A call: the trainer record names the look of the delete
 *   question only (underlined over 8 to 20, flashing), and the row looks the same without it.
 * - CLR on an entry opens the delete question, a second CLR drops it. ENT on the question deletes the entry. ENT, CLR
 *   and the inner knob do nothing on a blank row; the inner knob does nothing on an entry either (T22).
 * - An open question refuses the outer knob, so that the cursor controller drops it and moves on (#317; T22): turning
 *   the cursor away drops it (setFocused).
 */
class ListRow implements Field {
    readonly children = NO_CHILDREN;
    public isFocused = false;
    /** The delete question is open */
    public isEntered = false;
    public readonly isReadonly = false;
    /** The entry the open question asks for; null while none is open */
    private asked: IcaoValue | null = null;
    private readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    /**
     * @param list the page whose entries the row shows
     * @param row the row, 0 to 2 under the header
     */
    constructor(private readonly list: WaypointListPage, private readonly row: number) {
    }

    /** The row with its line break, cells 7 to 22: the cells 8 to 20 in an element of their own */
    public render(): VNode {
        return (<span>{' '}<span ref={this.ref}>{this.text()}</span>{this.row < VISIBLE_ROWS - 1 ? '  \n' : '  '}</span>);
    }

    /** The entry shown in the row; null for a blank row */
    private entry(): IcaoValue | null {
        return this.list.entryAt(this.row);
    }

    private text(): string {
        const entry = this.entry();
        if (entry === null) {
            return ' '.repeat(ROW_CELLS);
        }
        return this.isEntered ? this.list.questionCells(entry) : this.list.rowCells(entry);
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(this.ref)) {
            return;
        }
        const text = this.text();
        if (this.ref.instance.textContent !== text) {
            this.ref.instance.textContent = text;
        }
        showFieldLook(this.ref.instance, this.isFocused, blink, CursorLook.AllDark);
    }

    public setFocused(focused: boolean): void {
        if (!focused) {
            this.drop();
        }
        this.isFocused = focused;
    }

    /** Closes the delete question */
    public drop(): void {
        this.isEntered = false;
        this.asked = null;
    }

    /**
     * After the list changed: an open question whose entry is no longer in the row is dropped, so that ENT never deletes
     * another entry than the one asked for
     */
    public follow(): void {
        const entry = this.entry();
        if (this.asked !== null && (entry === null || !sameWaypoint(entry, this.asked))) {
            this.drop();
        }
    }

    outerLeft(): boolean {
        return false;
    }

    outerRight(): boolean {
        return false;
    }

    innerLeft(): boolean {
        return true;
    }

    innerRight(): boolean {
        return true;
    }

    isEnterAccepted(): boolean {
        return this.isEntered;
    }

    /** ENT on the question deletes the entry; the cursor stays in the row, where the entry below moves up (3-65, 3-66) */
    enter(): Promise<EnterResult> {
        if (!this.isEntered || this.asked === null) {
            return Promise.resolve(EnterResult.Not_Handled);
        }
        const asked = this.asked;
        this.drop();
        this.list.deleteEntry(asked);
        return Promise.resolve(EnterResult.Handled_Keep_Focus);
    }

    clear(): boolean {
        if (this.isEntered) {
            this.drop();
            return true;
        }
        const entry = this.entry();
        if (entry === null) {
            return false;
        }
        const refusal = this.list.refusalOf(entry);
        if (refusal !== null) {
            showScratchpad(this.list.busOf(), refusal);
            return true;
        }
        this.isEntered = true;
        this.asked = entry;
        return true;
    }

    isClearAccepted(): boolean {
        return this.isEntered || this.entry() !== null;
    }

    public keyboard(key: string): boolean {
        return false;
    }
}

type ListChildren = {
    row0: ListRow,
    row1: ListRow,
    row2: ListRow,
};

/**
 * The cursor of a list: the three rows, and at the last row (the first) the outer knob scrolls the list by one entry while
 * entries follow (precede) it. An open question is dropped by the scroll as by any move of the cursor (T22)
 */
class ListCursorController extends CursorController {
    constructor(children: UIElementChildren<ListChildren>, private readonly list: WaypointListPage) {
        super(children);
    }

    public override outerRight(): boolean {
        if (this.cursorActive && this.cursorField === VISIBLE_ROWS - 1 && this.list.scroll(1)) {
            this.dropQuestion();
            return true;
        }
        return super.outerRight();
    }

    public override outerLeft(): boolean {
        if (this.cursorActive && this.cursorField === 0 && this.list.scroll(-1)) {
            this.dropQuestion();
            return true;
        }
        return super.outerLeft();
    }

    private dropQuestion(): void {
        const field = this.getCurrentFocusedField() as ListRow | null;
        field?.drop();
    }
}

/**
 * The base of the lists of OTH 4 and OTH 5 (3-65, 3-66; spec of session 6, section 9; the KLN 89 trainer, 2026-12-05,
 * T22 to T25). The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  |User Waypoints  |   the header, cells 7-20 of the screen
 * row 1  |      LAKE      |   the rows: the cells 8-20 the subclass fills, the ident in 13-17
 * row 2  | Del  MYRWY    ?|   the delete question, cells 8-20
 * row 3  |      WPTX      |
 * ```
 *
 * - **The list** is the subclass's `entries()`, sorted by ident as the scan list (byIdent), read anew whenever its store
 *   changes while the page shows (`subscribe`). Three rows show from the scroll offset; without an entry the header
 *   stands alone (the maintainer's screenshot of OTH 4, 2026-12-05).
 * - **The cursor:** the three rows are cursor stops, with or without an entry (the maintainer, 2026-12-05). CRSR lands
 *   on the top visible row. The outer knob moves down to row 3, then scrolls one entry per click while entries follow
 *   and stops at the last; up, it scrolls back to the top, and above the top row it goes on to the mode field `Leg` of
 *   the status column and stops there, as on SET 2 and SET 8 (the trainer; design of session 13, section 8.3). The
 *   offset stays when the cursor is turned off, and the cursor comes back on the top visible row (T23).
 * - **The delete question** (ListRow): CLR, ENT deletes by the subclass's `delete`. After a deletion the entries below
 *   move up into the row and the cursor stays; deleting the last entry leaves a blank row that keeps the cursor. No
 *   waypoint page shows during a deletion (T24).
 * - **The active waypoint:** a subclass may mark a row and refuse the delete question (`refusal`); OTH 4 does, for the
 *   active waypoint (design of session 8b, section 10).
 * - **The flight plan that holds an entry:** OTH 4 shows its number on the row and refuses the delete question
 *   (`Used` / `In Fpl`); the base leaves both to `rowText` and `refusal`.
 */
export abstract class WaypointListPage extends FourLinePage {
    readonly pageType = 'OTH';
    readonly children: UIElementChildren<ListChildren>;
    readonly cursorController: CursorController;
    /** The entries, sorted; read anew when the store changes */
    private list: IcaoValue[];
    /** The entry on the first row */
    private top = 0;
    private readonly subscriptions: Subscription[];

    protected constructor(props: PageProps, private readonly header: string) {
        super(props);
        this.list = this.entries().sort(byIdent);
        this.children = new UIElementChildren<ListChildren>({
            row0: new ListRow(this, 0),
            row1: new ListRow(this, 1),
            row2: new ListRow(this, 2),
        });
        this.cursorController = new ListCursorController(this.children, this);
        this.subscriptions = this.subscribe(() => this.refresh());
    }

    /** The waypoints of the list, in any order */
    protected abstract entries(): IcaoValue[];

    /** Follows the store of the entries: calls the handler at every change while the page shows */
    protected abstract subscribe(handler: () => void): Subscription[];

    /** The cells 8 to 20 of the entry's row (identCells) */
    protected abstract rowText(icao: IcaoValue): string;

    /** The cells 8 to 20 of the delete question of the entry (deleteQuestion) */
    protected abstract questionText(icao: IcaoValue): string;

    /** The scratchpad with which CLR refuses to ask for a deletion of the entry; null (the default) lets it ask */
    protected refusal(icao: IcaoValue): ScratchpadMessage | null {
        return null;
    }

    /** Deletes the entry from its store, which then publishes the change */
    protected abstract delete(icao: IcaoValue): void;

    /** The entry on a row under the header, 0 to 2; null for a blank row */
    public entryAt(row: number): IcaoValue | null {
        return this.list[this.top + row] ?? null;
    }

    public rowCells(icao: IcaoValue): string {
        return this.rowText(icao);
    }

    public questionCells(icao: IcaoValue): string {
        return this.questionText(icao);
    }

    /** The scratchpad that refuses a deletion of the entry, or null when it may be asked for */
    public refusalOf(icao: IcaoValue): ScratchpadMessage | null {
        return this.refusal(icao);
    }

    public busOf(): EventBus {
        return this.props.bus;
    }

    public deleteEntry(icao: IcaoValue): void {
        this.delete(icao);
    }

    /**
     * Scrolls the list by one entry, down while an entry follows the last row, up while one precedes the first
     * @param direction 1 down, -1 up
     * @returns whether the list scrolled
     */
    public scroll(direction: 1 | -1): boolean {
        if (direction === 1 ? this.top + VISIBLE_ROWS >= this.list.length : this.top === 0) {
            return false;
        }
        this.top += direction;
        return true;
    }

    /**
     * The store changed: the list is read again. The offset stays, so that the entries below a deleted one move up into
     * its row; a list that shrank below the offset (a deletion by another instrument) shows its last entries
     */
    private refresh(): void {
        this.list = this.entries().sort(byIdent);
        if (this.top > 0 && this.top >= this.list.length) {
            this.top = Math.max(0, this.list.length - VISIBLE_ROWS);
        }
        this.children.getall().forEach(row => (row as ListRow).follow());
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {this.header.padEnd(16, ' ') + '\n'}{c.get('row0').render()}{c.get('row1').render()}{c.get('row2').render()}
            </pre>
        );
    }

    public override destroy(): void {
        this.subscriptions.forEach(subscription => subscription.destroy());
        super.destroy();
    }
}
