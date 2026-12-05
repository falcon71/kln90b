import {DisplayComponent, FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {reportErrors} from "@klncore/ErrorEvent";
import {NO_CHILDREN, Page, PageProps} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {FullScreenPage} from "./FullScreenPage";
import {StatusColumn} from "../controls/StatusColumn";
import {PageTreeController} from "./PageTreeController";
import {buildPageTree} from "./PageTrees";
import {
    EVT_CLR,
    EVT_CURSOR,
    EVT_ENT,
    EVT_INNER_LEFT,
    EVT_INNER_RIGHT,
    EVT_OUTER_LEFT,
    EVT_OUTER_RIGHT,
    EVT_SCAN_LEFT,
    EVT_SCAN_RIGHT,
} from "../HEvents";
import {DOT_WIDTH_PX, PAGE_AREA_COLUMN, PAGE_BAR, pageBarColumn, ROWS, STATUS_COLUMNS} from "../Screen";

export interface MainPageProps extends PageProps {
    /** The page the unit shows first */
    page: FourLinePage;
    /**
     * A full-screen page that shows over the frame from the first render, with the frame hidden: the first start-up
     * page, which must show in the moment the Power-On page ends, with no frame before it (spec of session 2, section 4)
     */
    firstOverlay?: FullScreenPage;
}

/** The divider between the status column and the page area, in the cell after the status column on every row */
const DIVIDER = Array(ROWS).fill('|').join('\n');

/**
 * The pages of the page area. Element 0 is the base page, the page of the page tree that the knobs select; a page
 * pushed over it, one outside the tree, shows until it is popped. The PageStack of the KLN 90B's MainPage, with one
 * stack for the one page area.
 */
class PageStack {
    private readonly stack: FourLinePage[];

    constructor(basePage: FourLinePage) {
        this.stack = [basePage];
    }

    public push(page: FourLinePage): void {
        this.stack.push(page);
    }

    /** Removes the page on top and destroys it, as the KLN 90B does (#96) */
    public pop(): void {
        if (this.isBasePageShown()) {
            throw new Error("Cannot pop the base page");
        }
        this.stack.pop()!.destroy();
    }

    /** Replaces the base page; the pages pushed over the old one are popped first */
    public setBasePage(page: FourLinePage): void {
        while (!this.isBasePageShown()) {
            this.pop();
        }
        this.stack[0].destroy();
        this.stack[0] = page;
    }

    /** The page shown: the top of the stack */
    public getCurrentPage(): FourLinePage {
        return this.stack[this.stack.length - 1];
    }

    public isBasePageShown(): boolean {
        return this.stack.length === 1;
    }

    /** Power off */
    public destroyAll(): void {
        this.stack.forEach(page => page.destroy());
        this.stack.length = 0;
    }
}

/**
 * The full-screen pages over the frame; the top one shows. The OverlayStack of the KLN 90B's MainPage
 */
class OverlayStack {
    private readonly stack: FullScreenPage[] = [];

    public push(page: FullScreenPage): void {
        this.stack.push(page);
    }

    /** Removes the page on top and destroys it, as the KLN 90B does (#96) */
    public pop(): void {
        if (this.stack.length === 0) {
            throw new Error("No full-screen page to pop");
        }
        this.stack.pop()!.destroy();
    }

    /** The page shown, or null while the frame shows */
    public getCurrentPage(): FullScreenPage | null {
        return this.stack.length === 0 ? null : this.stack[this.stack.length - 1];
    }

    /** Power off */
    public destroyAll(): void {
        this.stack.forEach(page => page.destroy());
        this.stack.length = 0;
    }
}

/**
 * The screen of the running unit, after the power-on: the status column, the divider, the page area and the page bar
 * (3-8, 3-12), or a full-screen page over all of them (spec of session 1, section 6). A full-screen page does not cover
 * the frame: the frame is hidden while it shows, so that no cell is drawn twice (KLN89B.scss).
 *
 * The DOM changes only in a display tick: a handler changes the state, and the next tick draws it. The first render
 * shows the whole frame, or the first overlay over the hidden frame, because the page container renders a new page at
 * once.
 *
 * The dispatch of the knobs and keys follows the KLN 90B's MainPage (kln90b/docs/architecture.md, "MainPage dispatch
 * rules") for its one page area.
 */
export class MainPage extends DisplayComponent<MainPageProps> implements Page {

    readonly children = NO_CHILDREN; //MainPage directs the ticks itself
    private readonly pageRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();
    private readonly pageBarRef: NodeReference<HTMLPreElement> = FSComponent.createRef<HTMLPreElement>();
    private readonly dividerRef: NodeReference<HTMLPreElement> = FSComponent.createRef<HTMLPreElement>();
    private readonly overlayRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();
    private readonly pageStack: PageStack;
    private readonly overlayStack = new OverlayStack();
    private rerenderPage = false;
    private rerenderOverlayPage = false;
    private readonly statusColumn: StatusColumn;
    private readonly pageTreeController: PageTreeController;

    constructor(props: MainPageProps) {
        super(props);
        this.pageStack = new PageStack(props.page);
        this.statusColumn = new StatusColumn(props.bus, () => this.getPage(), props.unitFormat);
        this.pageTreeController = new PageTreeController(buildPageTree(props), props.page, props, page => this.showPage(page));
        if (props.firstOverlay !== undefined) {
            this.overlayStack.push(props.firstOverlay);
            this.statusColumn.isVisible = false;
        }

        //The pages live in this class from here on, so that an old page can be freed
        // @ts-ignore
        this.props.page = null;
        this.props.firstOverlay = undefined;
    }

    /**
     * The whole frame, or the first overlay with the frame hidden. Rendered at once by the page container, outside a
     * display tick: for the first overlay that is part of the Power-On page's exception (spec of session 2, section 4),
     * so that the frame never shows before it. Later overlays show from the next tick
     */
    render(): VNode {
        const overlay = this.getOverlayPage();
        const frameClass = (cls: string) => overlay === null ? cls : `${cls} d-none`.trim();
        return (
            <div>
                {this.statusColumn.render()}
                <pre ref={this.dividerRef} class={frameClass('')} data-row="0" data-column={String(STATUS_COLUMNS)}>{DIVIDER}</pre>
                <div ref={this.pageRef} class={frameClass('')} data-row="0" data-column={String(PAGE_AREA_COLUMN)}>
                    {this.getPage().render()}
                </div>
                <div ref={this.overlayRef} class={overlay === null ? 'd-none' : ''} data-row="0" data-column="0">
                    {overlay === null ? null : overlay.render()}
                </div>
                <pre ref={this.pageBarRef} class={this.getPage().hasPageBar() ? frameClass('page-bar') : 'page-bar d-none'}
                     style={`left: ${this.pageBarLeft()}`}>{PAGE_BAR}</pre>
            </div>
        );
    }

    /** The page in the page area: the top of the page stack */
    public getPage(): FourLinePage {
        return this.pageStack.getCurrentPage();
    }

    /**
     * Shows another page of the page tree as the base page from the next display tick; the pages pushed over the old
     * one close. The tree controller starts the knobs from it. A page outside the tree throws, as in the KLN 90B: the
     * tree controller takes the page as its current page before it looks it up, so after the throw it holds that page
     * while the page stack still shows the old base page. The error reaches the error page through the handler that
     * called this (KLN89BCore.onInteractionEvent).
     *
     * The pushed pages close because a tree page left under them would be stale: the next knob would pop them and step
     * the tree from the old base page, which the tree controller no longer holds. The KLN 90B's replaceLeftBasePage
     * closes them the same way (#395).
     *
     * A pushed page that calls this from its own ENT handler destroys itself in the middle of the handler, and
     * CursorController.enter then moves the cursor of the destroyed page (outerRight after Handled_Move_Focus). No page
     * does this yet; the session that builds one must check that the handler returns Not_Handled or Handled_Keep_Focus
     * after the call, or that moving the dead cursor does no harm.
     */
    public setPage(page: FourLinePage): void {
        this.pageTreeController.setPage(page);
    }

    /** Shows a page outside the page tree over the page shown, from the next display tick, until it is popped */
    public pushPage(page: FourLinePage): void {
        this.pageStack.push(page);
        this.rerenderPage = true;
    }

    /** Closes and destroys the pushed page on top; the page beneath shows from the next display tick */
    public popPage(): void {
        this.pageStack.pop();
        this.rerenderPage = true;
    }

    /** Shows a full-screen page over the frame from the next display tick, until it is popped */
    public pushOverlayPage(page: FullScreenPage): void {
        this.overlayStack.push(page);
        this.rerenderOverlayPage = true;
    }

    /** Closes and destroys the full-screen page on top; the page beneath, or the frame, shows from the next display tick */
    public popOverlayPage(): void {
        this.overlayStack.pop();
        this.rerenderOverlayPage = true;
    }

    /** The full-screen page shown, or null while the frame shows */
    public getOverlayPage(): FullScreenPage | null {
        return this.overlayStack.getCurrentPage();
    }

    /** The tree controller's callback: swaps the base page */
    private showPage(page: FourLinePage): void {
        this.pageStack.setBasePage(page);
        this.rerenderPage = true;
    }

    /**
     * With the cursor off, the outer knob selects the page type and the inner one the page (3-11, 3-12). With the cursor
     * on, both knobs go to the cursor controller, the pulled inner knob as the pushed one. CRSR, CLR and ENT go to the
     * page, which passes CLR and ENT to the field under the cursor. A full-screen page takes every event while it shows.
     *
     * A page pushed over the page tree that does not handle a knob with the cursor off is popped, and the knob acts on
     * the page beneath, until a page handles it: the KLN 89 trainer does so, as the KLN 90B's MainPage notes
     * (kln90b/docs/architecture.md, "MainPage dispatch rules"). The pulled inner knob goes only to the page's scan handler
     * and never pops a page, as on the KLN 90B: the trainer evidence covers the outer and the inner knob only, so this is
     * a working assumption.
     */
    onInteractionEvent(evt: string): boolean {
        const overlay = this.getOverlayPage();
        if (overlay !== null) {
            return this.onOverlayEvent(overlay, evt);
        }
        const page = this.getPage();
        const cursor = page.cursorController;
        // noinspection FallThroughInSwitchStatementJS
        switch (evt) {
            case EVT_CURSOR:
                return page.cursorPressed();
            case EVT_OUTER_RIGHT:
                if (cursor.cursorActive) {
                    //With the cursor on, a knob its field refuses does nothing (#336 of the KLN 90B, the KLN 89
                    //trainer, 2026-10-09, T5)
                    cursor.outerRight();
                    return true;
                } else if (this.pageStack.isBasePageShown()) {
                    this.pageTreeController.movePage(1);
                    return true;
                }
                return this.popAndDispatch(evt);
            case EVT_OUTER_LEFT:
                if (cursor.cursorActive) {
                    cursor.outerLeft();
                    return true;
                } else if (this.pageStack.isBasePageShown()) {
                    this.pageTreeController.movePage(-1);
                    return true;
                }
                return this.popAndDispatch(evt);
            case EVT_SCAN_RIGHT:
                if (!cursor.cursorActive) {
                    return page.scanRight();
                }
            //Falltrough! Based on the KLN 89 trainer it behaves like EVT_INNER_RIGHT when the cursor is active
            case EVT_INNER_RIGHT:
                if (cursor.cursorActive) {
                    cursor.innerRight();
                    return true;
                } else if (this.pageStack.isBasePageShown()) {
                    this.pageTreeController.moveSubpage(1);
                    return true;
                }
                return page.innerRight() || this.popAndDispatch(evt);
            case EVT_SCAN_LEFT:
                if (!cursor.cursorActive) {
                    return page.scanLeft();
                }
            //Falltrough! Based on the KLN 89 trainer it behaves like EVT_INNER_LEFT when the cursor is active
            case EVT_INNER_LEFT:
                if (cursor.cursorActive) {
                    cursor.innerLeft();
                    return true;
                } else if (this.pageStack.isBasePageShown()) {
                    this.pageTreeController.moveSubpage(-1);
                    return true;
                }
                return page.innerLeft() || this.popAndDispatch(evt);
            case EVT_CLR:
                return page.clear();
            case EVT_ENT:
                //ENT runs async: an error of it reaches the error page through the bus (#118 of the KLN 90B). A pushed
                //page whose ENT calls setPage destroys itself here: see setPage for what such a page must check
                reportErrors(page.enter(), this.props.bus);
                return true;
            default:
                return false;
        }
    }

    /**
     * The events while a full-screen page shows. Its cursor takes the knobs; with its cursor off they do nothing, and a
     * knob never pops it, as with the KLN 90B's overlays (kln90b/docs/architecture.md, "MainPage dispatch rules")
     */
    private onOverlayEvent(overlay: FullScreenPage, evt: string): boolean {
        const cursor = overlay.cursorController;
        // noinspection FallThroughInSwitchStatementJS
        switch (evt) {
            case EVT_CURSOR:
                return overlay.cursorPressed();
            case EVT_OUTER_RIGHT:
                if (cursor.cursorActive) {
                    cursor.outerRight();
                }
                return true;
            case EVT_OUTER_LEFT:
                if (cursor.cursorActive) {
                    cursor.outerLeft();
                }
                return true;
            case EVT_SCAN_RIGHT:
                if (!cursor.cursorActive) {
                    return overlay.scanRight();
                }
            //Falltrough! As on the page area
            case EVT_INNER_RIGHT:
                if (cursor.cursorActive) {
                    cursor.innerRight();
                }
                return true;
            case EVT_SCAN_LEFT:
                if (!cursor.cursorActive) {
                    return overlay.scanLeft();
                }
            //Falltrough! As on the page area
            case EVT_INNER_LEFT:
                if (cursor.cursorActive) {
                    cursor.innerLeft();
                }
                return true;
            case EVT_CLR:
                return overlay.clear();
            case EVT_ENT:
                reportErrors(overlay.enter(), this.props.bus);
                return true;
            default:
                return false;
        }
    }

    /** Pops the pushed page on top and gives the event to the page beneath */
    private popAndDispatch(evt: string): boolean {
        this.popPage();
        return this.onInteractionEvent(evt);
    }

    tick(blink: boolean): void {
        const overlay = this.getOverlayPage();
        if (this.rerenderOverlayPage) {
            this.overlayRef.instance.innerHTML = "";
            if (overlay !== null) {
                FSComponent.render(overlay.render(), this.overlayRef.instance);
            }
            this.rerenderOverlayPage = false;
        }
        if (this.rerenderPage) {
            this.pageRef.instance.innerHTML = "";
            FSComponent.render(this.getPage().render(), this.pageRef.instance);
            this.pageBarRef.instance.style.left = this.pageBarLeft();
            this.rerenderPage = false;
        }
        //The frame is hidden under a full-screen page, in the tick that shows the page
        const frameShown = overlay === null;
        this.overlayRef.instance.classList.toggle('d-none', frameShown);
        this.dividerRef.instance.classList.toggle('d-none', !frameShown);
        this.pageRef.instance.classList.toggle('d-none', !frameShown);
        this.pageBarRef.instance.classList.toggle('d-none', !frameShown || !this.getPage().hasPageBar());
        this.statusColumn.isVisible = frameShown;

        //The status column ticks under a full-screen page too, so that a scratchpad message runs out
        this.statusColumn.tick(blink);
        this.statusColumn.children.walk(el => el.tick(blink));
        const page = overlay ?? this.getPage();
        page.tick(blink);
        page.children.walk(el => el.tick(blink));
    }

    /** The left edge of the page bar over the page type; 0 for a page without a type, which has no bar */
    private pageBarLeft(): string {
        const type = this.getPage().pageType;
        return `${type === null ? 0 : pageBarColumn(type) * DOT_WIDTH_PX}px`;
    }

    public destroy(): void {
        this.overlayStack.destroyAll();
        this.pageStack.destroyAll();
        this.statusColumn.destroy();
        super.destroy();
    }
}
