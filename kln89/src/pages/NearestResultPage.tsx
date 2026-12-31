import {FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {TickController} from "@klncore/TickController";
import {NO_CHILDREN, PageProps} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController, EnterResult} from "./CursorController";
import {PAGE_COLUMNS, STATUS_COLUMNS} from "../Screen";
import type {MainPage} from "./MainPage";

/**
 * The base of the pages the NRST menu opens besides the waypoint types: SUA 1 and 2, the FSS pages and CTR (KLN 89 3-30
 * to 3-32; spec of session 7b, section 7.3; the KLN 89 trainer, 2026-12-06). A page pushed in the menu's place, without a
 * field and without a page bar, whose id stands in the status column's row 3:
 *
 * - The outer knob, either way, closes the page: the page shown when NRST was pressed shows again, with its page number
 *   and its cursor off. The knob does not then act on that page (the page returns true, so MainPage does not pop and
 *   dispatch again).
 * - The inner knob, pushed, walks the screens of the page, wrapping; with one screen it does nothing.
 * - The scan, CLR and ENT do nothing. (The pulled inner knob of the SUA pages is theirs to add.)
 * - CRSR puts the cursor on the mode field `Leg` of the frame, the page's one stop (while the course is not read from the indicator), with `*CRSR*` in place of the page
 *   id, and the outer knob keeps it there; CRSR again turns it off (the KLN 89 trainer, 2026-12-06, FSS and CTR; design
 *   of session 13, section 8.2). With the cursor on, the knobs go to the mode field (MainPage).
 * - The page closes by itself, as by the outer knob, in the display tick that finds nothing to show any more: no Center,
 *   no point of contact, or the area not among the five nearest. The cursor on the mode field does not hold it (the
 *   KLN 89 trainer, 2026-12-31, #654).
 * - NRST closes the page and opens the menu in its place (MainPage.nearestPressed), so that CLR on the menu returns to
 *   the page before the first NRST. ALT drops the page too. MSG and D-> leave it beneath the page they open, on its
 *   screen and rank, its cursor on the mode field or off (the KLN 89 trainer, 2026-12-31, #718).
 *
 * A page gives its four rows through `rows()` and sets `requiresRedraw` when they change; the DOM changes in the display
 * tick.
 */
export abstract class NearestResultPage extends FourLinePage {
    readonly pageType = null;
    readonly pageNumber = null;
    readonly children = NO_CHILDREN;
    /** Over no field of the page: the mode field of the frame is its one stop, while the course is not read from the indicator (FourLinePage.setModeField) */
    readonly cursorController: CursorController = new CursorController(NO_CHILDREN);

    private readonly rowsRef: NodeReference<HTMLPreElement> = FSComponent.createRef<HTMLPreElement>();

    constructor(props: PageProps, protected readonly mainPage: MainPage) {
        super(props);
    }

    /** The page id: `CTR`, `FSS+1`; it shows in the six cells of the status column's row 3 */
    abstract pageId(): string;

    /** Whether what the page shows has left its nearest list for good, so that the page closes */
    protected abstract hasNothingToShow(): boolean;

    /** The rows of the page area; each is padded to 16 cells, and the rows beyond the fourth are dropped */
    protected abstract rows(): readonly string[];

    override tick(blink: boolean): void {
        if (this.hasNothingToShow()) {
            this.mainPage.popPage(this);
            return;
        }
        super.tick(blink);
    }

    render(): VNode {
        return (<pre ref={this.rowsRef}>{this.rowsText()}</pre>);
    }

    private rowsText(): string {
        const rows = this.rows();
        const text: string[] = [];
        for (let i = 0; i < 4; i++) {
            text.push((rows[i] ?? '').padEnd(PAGE_COLUMNS, ' ').substring(0, PAGE_COLUMNS));
        }
        return text.join('\n');
    }

    protected override redraw(): void {
        if (!TickController.checkRef(this.rowsRef)) {
            return;
        }
        const text = this.rowsText();
        if (this.rowsRef.instance.textContent !== text) {
            this.rowsRef.instance.textContent = text;
        }
    }

    /** The page id while the cursor is off; `*CRSR*` of the status column while it is on */
    public override statusRow(): string | null {
        return this.isCursorActive() ? null : this.pageId().padEnd(STATUS_COLUMNS, ' ').substring(0, STATUS_COLUMNS);
    }

    public override hasPageBar(): boolean {
        return false;
    }

    public override closesForNearestMenu(): boolean {
        return true;
    }

    public override outerLeft(): boolean {
        this.mainPage.popPage(this);
        return true;
    }

    public override outerRight(): boolean {
        this.mainPage.popPage(this);
        return true;
    }

    public override innerLeft(): boolean {
        this.setCurrentPage((this.currentPage - 1 + this.numPages) % this.numPages);
        return true;
    }

    public override innerRight(): boolean {
        this.setCurrentPage((this.currentPage + 1) % this.numPages);
        return true;
    }

    /** With the cursor on the mode field the pulled knob is the cursor's: it steps the OBS course (design 8.2) */
    public override scanLeft(): boolean {
        return !this.isCursorActive();
    }

    public override scanRight(): boolean {
        return !this.isCursorActive();
    }

    public override clear(): boolean {
        return true;
    }

    public override enter(): Promise<EnterResult> {
        return Promise.resolve(EnterResult.Not_Handled);
    }

    public override cursorPressed(): boolean {
        super.cursorPressed();
        return true;
    }
}
