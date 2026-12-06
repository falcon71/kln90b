import {FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {TickController} from "@klncore/TickController";
import {NO_CHILDREN, PageProps} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController, EnterResult, NO_CURSOR_CONTROLLER} from "./CursorController";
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
 * - The scan, CLR, ENT and CRSR do nothing. (The pulled inner knob of the SUA pages is theirs to add.)
 * - NRST closes the page and opens the menu in its place (MainPage.nearestPressed), so that CLR on the menu returns to
 *   the page before the first NRST.
 *
 * A page gives its four rows through `rows()` and sets `requiresRedraw` when they change; the DOM changes in the display
 * tick.
 */
export abstract class NearestResultPage extends FourLinePage {
    readonly pageType = null;
    readonly pageNumber = null;
    readonly children = NO_CHILDREN;
    readonly cursorController: CursorController = NO_CURSOR_CONTROLLER;

    private readonly rowsRef: NodeReference<HTMLPreElement> = FSComponent.createRef<HTMLPreElement>();

    constructor(props: PageProps, protected readonly mainPage: MainPage) {
        super(props);
    }

    /** The page id: `CTR`, `FSS+1`; it shows in the six cells of the status column's row 3 */
    abstract pageId(): string;

    /** The rows of the page area; each is padded to 16 cells, and the rows beyond the fourth are dropped */
    protected abstract rows(): readonly string[];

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

    protected redraw(): void {
        if (!TickController.checkRef(this.rowsRef)) {
            return;
        }
        const text = this.rowsText();
        if (this.rowsRef.instance.textContent !== text) {
            this.rowsRef.instance.textContent = text;
        }
    }

    public statusRow(): string | null {
        return this.pageId().padEnd(STATUS_COLUMNS, ' ').substring(0, STATUS_COLUMNS);
    }

    public hasPageBar(): boolean {
        return false;
    }

    public closesForNearestMenu(): boolean {
        return true;
    }

    public outerLeft(): boolean {
        this.mainPage.popPage(this);
        return true;
    }

    public outerRight(): boolean {
        this.mainPage.popPage(this);
        return true;
    }

    public innerLeft(): boolean {
        this.setCurrentPage((this.currentPage - 1 + this.numPages) % this.numPages);
        return true;
    }

    public innerRight(): boolean {
        this.setCurrentPage((this.currentPage + 1) % this.numPages);
        return true;
    }

    public scanLeft(): boolean {
        return true;
    }

    public scanRight(): boolean {
        return true;
    }

    public clear(): boolean {
        return true;
    }

    public enter(): Promise<EnterResult> {
        return Promise.resolve(EnterResult.Not_Handled);
    }

    public cursorPressed(): boolean {
        return true;
    }
}
