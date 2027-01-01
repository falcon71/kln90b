import {DisplayComponent, Facility, FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {reportErrors} from "@klncore/ErrorEvent";
import {NO_CHILDREN, Page, PageProps} from "./Page";
import {CoverKind, FourLinePage} from "./FourLinePage";
import {FullScreenPage} from "./FullScreenPage";
import {PowerOffPromptPage} from "./PowerOffPromptPage";
import {StatusColumn} from "../controls/StatusColumn";
import {PageSlot, PageTreeController} from "./PageTreeController";
import {buildPageTree} from "./PageTrees";
import {
    EVT_ALT,
    EVT_APPR_ARM,
    EVT_CLR,
    EVT_CURSOR,
    EVT_DCT,
    EVT_ENT,
    EVT_INNER_LEFT,
    EVT_INNER_RIGHT,
    EVT_MSG,
    EVT_NRST,
    EVT_OBS,
    EVT_OUTER_LEFT,
    EVT_OUTER_RIGHT,
    EVT_SCAN,
    EVT_SCAN_LEFT,
    EVT_SCAN_RIGHT,
} from "../HEvents";
import {DOT_WIDTH_PX, PAGE_AREA_COLUMN, PAGE_BAR, pageBarColumn, PageType, ROWS, STATUS_COLUMNS} from "../Screen";
import {ApprovalEntry, ApprovalResult, WaypointConfirmPage} from "./WaypointConfirmPage";
import {DuplicateWaypointPage} from "./DuplicateWaypointPage";
import {CreationResult, UserWaypointCreationPage} from "./UserWaypointCreationPage";
import {routeKeyboardEvent} from "../services/KeyboardService";
import {NearestMenuPage} from "./NearestMenuPage";
import {DirectToPage} from "./DirectToPage";
import {Nav4Page} from "./Nav4Page";
import {MessagePage} from "./MessagePage";
import {ModeField} from "../controls/ModeField";
import {Alt1Page, Alt2Page, AltPage} from "./AltPage";

export interface MainPageProps extends PageProps {
    /** The page the unit shows first */
    page: FourLinePage;
    /**
     * A full-screen page that shows over the frame from the first render, with the frame hidden: the first start-up
     * page, which must show in the moment the Power-On page ends, with no frame before it (spec of session 2, section 4)
     */
    firstOverlay?: FullScreenPage;
}

/**
 * The events of the unit's own controls that a full-screen page hears of before it acts on them (beforeControl): the
 * buttons, the knobs, CRSR, the pull of the inner knob and its turns while pulled. Not the power knob, not the toggle of
 * keyboard mode and its keys, which are no control of the real unit, not the external GPS APR switch, and no event of
 * another instrument
 */
const CONTROL_EVENTS = [
    EVT_MSG, EVT_OBS, EVT_ALT, EVT_NRST, EVT_DCT, EVT_CLR, EVT_ENT,
    EVT_CURSOR, EVT_OUTER_LEFT, EVT_OUTER_RIGHT, EVT_INNER_LEFT, EVT_INNER_RIGHT, EVT_SCAN, EVT_SCAN_LEFT, EVT_SCAN_RIGHT,
];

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

    /**
     * Removes the pushed page wherever it is in the stack and destroys it: a page that closes itself, which need not be
     * the one on top
     * @returns whether the page was on top
     * @throws Error for the base page and for a page that is not in the stack
     */
    public remove(page: FourLinePage): boolean {
        const index = this.stack.indexOf(page);
        if (index === 0) {
            throw new Error("Cannot pop the base page");
        } else if (index === -1) {
            throw new Error("The page to pop is not in the page stack");
        }
        const wasTop = index === this.stack.length - 1;
        this.stack.splice(index, 1);
        page.destroy();
        return wasTop;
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
    /** The page's map layer (FourLinePage.renderMapLayer): not placed itself, so that what is in it is placed from the screen */
    private readonly mapLayerRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();
    private readonly pageBarRef: NodeReference<HTMLPreElement> = FSComponent.createRef<HTMLPreElement>();
    private readonly dividerRef: NodeReference<HTMLPreElement> = FSComponent.createRef<HTMLPreElement>();
    private readonly overlayRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();
    private readonly promptRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();
    private readonly pageStack: PageStack;
    private readonly overlayStack = new OverlayStack();
    private rerenderPage = false;
    private rerenderOverlayPage = false;
    /**
     * The power-off prompt while the display shows it (#711). Not on the overlay stack: it comes and goes by itself, and the
     * pages beneath must stay as they are, those that change their stack meanwhile included
     */
    private promptPage: PowerOffPromptPage | null = null;
    /**
     * The page a pop left on top, of a pushed page or of the last full-screen page, until the next event or display tick,
     * whichever comes first, tells it that it shows again (tellUncoveredPage)
     */
    private uncoveredPage: FourLinePage | null = null;
    /** Whether a pushed page was popped over that page, not only a full-screen page */
    private uncoveredByPop = false;
    /**
     * Whether the unit was in the hidden OBS mode when the frame was last looked at (followHiddenObsMode): OBS mode with
     * the mode field showing `Leg`, nothing active (#537)
     */
    private hiddenObsSeen = false;
    private readonly statusColumn: StatusColumn;
    private readonly pageTreeController: PageTreeController;

    constructor(props: MainPageProps) {
        super(props);
        this.pageStack = new PageStack(props.page);
        this.statusColumn = new StatusColumn(props, () => this.getPage(), () => props.pageManager.isKeyboardActive());
        props.page.setModeField(this.modeField);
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
                <div ref={this.mapLayerRef} class={frameClass('')}>
                    {this.getPage().renderMapLayer()}
                </div>
                <div ref={this.overlayRef} class={overlay === null ? 'd-none' : ''} data-row="0" data-column="0">
                    {overlay === null ? null : overlay.render()}
                </div>
                <div ref={this.promptRef} class="d-none" data-row="0" data-column="0"></div>
                <pre ref={this.pageBarRef} class={this.isPageBarShown() ? 'page-bar' : 'page-bar d-none'}
                     style={`left: ${this.pageBarLeft()}`}>{PAGE_BAR}</pre>
            </div>
        );
    }

    /**
     * The mode field of the frame, which the status column owns (design of session 13, section 8). Every page that
     * enters the page area, the base page and a pushed one, gets it (FourLinePage.setModeField)
     */
    public get modeField(): ModeField {
        return this.statusColumn.modeField;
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
     * A page that calls this from its own ENT handler destroys itself in the middle of the handler, and
     * CursorController.enter then moves the cursor of the destroyed page (outerRight after Handled_Move_Focus). USR 0's
     * prompts do this: moving the dead cursor does no harm there, it only flags fields of a page that is never drawn
     * again. A pushed page that does it must check the same, or return Not_Handled or Handled_Keep_Focus after the call.
     */
    public setPage(page: FourLinePage): void {
        this.pageTreeController.setPage(page);
    }

    /** The page class of the type the type comes back on, the one viewed last (3-12; pageViewed) */
    public slotOf(type: PageType): PageSlot {
        return this.pageTreeController.slotOf(type);
    }

    /** Shows a page outside the page tree over the page shown, from the next display tick, until it is popped */
    public pushPage(page: FourLinePage): void {
        page.setModeField(this.modeField);
        this.pageStack.push(page);
        this.rerenderPage = true;
        this.pageViewed();
    }

    /**
     * The page shown changed, by itself too (the inner knob on the approval of a waypoint): a page type comes back on the
     * page of it that was viewed last (3-12). The approval of a waypoint and the forms of a user waypoint's creation
     * count, and so does the page beneath once a page over it is popped, also when NRST opens the menu in its place at
     * once (the KLN 89 trainer, 2026-12-29, #692)
     */
    public pageViewed(): void {
        const viewed = this.getPage().viewedPage();
        if (viewed !== null) {
            this.pageTreeController.pageViewed(viewed);
        }
    }

    /**
     * Closes and destroys a pushed page; the page beneath shows from the next display tick when it was on top. A pushed
     * page that closes itself names itself, so that a page pushed over it in the meantime stays. A pop of the page on
     * top tells the page it leaves on top that it shows again (tellUncoveredPage)
     * @param page the page to close; the page on top when none is given
     * @throws Error for the base page and for a page that is not in the stack
     */
    public popPage(page?: FourLinePage): void {
        if (page === undefined) {
            this.pageStack.pop();
        } else if (!this.pageStack.remove(page)) {
            return;
        }
        this.rerenderPage = true;
        this.uncoveredPage = this.getPage();
        this.uncoveredByPop = true;
        this.pageViewed();
    }

    /**
     * Tells the page a pop left on top that it shows again, if it is still on top and no full-screen page covers it, and
     * forgets it either way: before an event acts on it (a knob that closed a pushed page, popAndDispatch) or in the
     * display tick that draws it. NRST and MSG drop a pushed page and push another at once, so the page is not told. Every
     * page that covered it counts for FourLinePage.uncovered, a pushed one only for shownAgain
     */
    private tellUncoveredPage(): void {
        const page = this.uncoveredPage;
        const byPop = this.uncoveredByPop;
        this.uncoveredPage = null;
        this.uncoveredByPop = false;
        if (page !== null && page === this.getPage() && this.getOverlayPage() === null) {
            page.uncovered();
            if (byPop) {
                page.shownAgain();
            }
        }
    }

    /**
     * Shows page 1 of the waypoint's type for the approval of an entry (WaypointConfirmPage), pushed over the page shown,
     * from the next display tick
     * @param facility the waypoint the entry found
     * @param editor the entry, which the outer knob and CRSR close (a WaypointEditor so far)
     * @param result told when ENT approves the waypoint or CLR drops it; the page has popped itself by then
     * @returns false, and nothing shows, for a facility the unit has no page for (a runway, a visual point)
     */
    public showWaypointConfirmation(facility: Facility, editor: ApprovalEntry, result: ApprovalResult): boolean {
        if (!WaypointConfirmPage.canShow(facility)) {
            return false;
        }
        this.pushPage(new WaypointConfirmPage(this.props, this, facility, editor, result));
        return true;
    }

    /**
     * Shows the creation of a user waypoint (UserWaypointCreationPage), pushed over the page shown, from the next display
     * tick: an untyped ident field's entry found no waypoint with the ident (spec of session 6, section 7)
     * @param ident the ident to create
     * @param editor the entry, which the outer knob closes (a WaypointEditor)
     * @param result told when a waypoint goes on to its approval or CLR ends the creation; the page has popped itself by then
     */
    public startUserWaypointCreation(ident: string, editor: ApprovalEntry, result: CreationResult): void {
        this.pushPage(new UserWaypointCreationPage(this.props, this, ident, editor, result));
    }

    /**
     * Shows the Duplicate Waypoint page (DuplicateWaypointPage), pushed over the page shown, from the next display tick
     * @param ident the ident the waypoints have
     * @param facilities the waypoints, nearest to the present position first
     * @returns the waypoint the pilot chose, or null at CLR or when the page is destroyed (a power-off); its
     *          continuations run after the page has popped itself
     */
    public selectDuplicateWaypoint(ident: string, facilities: Facility[]): Promise<Facility | null> {
        return new Promise<Facility | null>(resolve => this.pushPage(new DuplicateWaypointPage(this.props, this, ident, facilities, resolve)));
    }

    /**
     * Shows the page type next to the type of the given page as the base page, from the next display tick; the pages
     * pushed over the old base page close. For a pushed page that stands for a type of the tree without being its page
     * (WaypointConfirmPage), whose outer knob counts from its own type
     * @param page a page whose class is a slot of the tree
     * @param direction 1 clockwise, -1 counter-clockwise
     */
    public movePageTypeFrom(page: FourLinePage, direction: -1 | 1): void {
        this.pageTreeController.movePageFrom(page, direction);
    }

    /**
     * Shows page 1 of the type as the base page from the next display tick; the pages pushed over the old base page
     * close (PageTreeController.showFirstPage). The NRST menu's ENT
     * @param type the page type
     * @param prepare called with the new page before it is shown and before its stand-in is chosen
     */
    public showFirstPage(type: PageType, prepare?: (page: FourLinePage) => void): FourLinePage {
        return this.pageTreeController.showFirstPage(type, prepare);
    }

    /** Shows a full-screen page over the frame from the next display tick, until it is popped */
    public pushOverlayPage(page: FullScreenPage): void {
        this.overlayStack.push(page);
        this.rerenderOverlayPage = true;
    }

    /**
     * Closes and destroys the full-screen page on top; the page beneath, or the frame, shows from the next display tick.
     * With the frame, its page is told that it shows again (tellUncoveredPage)
     */
    public popOverlayPage(): void {
        this.overlayStack.pop();
        this.rerenderOverlayPage = true;
        this.uncoveredPage = this.getPage();
    }

    /** Replaces the full-screen page on top with another, the way a start-up page hands over to the next */
    public replaceOverlayPage(page: FullScreenPage): void {
        this.overlayStack.pop();
        this.overlayStack.push(page);
        this.rerenderOverlayPage = true;
    }

    /** The full-screen page shown, or null while the frame shows */
    public getOverlayPage(): FullScreenPage | null {
        return this.overlayStack.getCurrentPage();
    }

    /** Whether the unit asks to be kept on (EmergencyBattery); the display follows in its next tick */
    private isPrompting(): boolean {
        return this.props.emergencyBattery.promptSeconds !== null;
    }

    /** Whether something covers the whole frame: a full-screen page or the power-off prompt */
    public isCovered(): boolean {
        return this.getOverlayPage() !== null || this.isPrompting();
    }

    /**
     * Whether the page shows `*CRSR*` and `*KYBD*` in row 3 of the status column: not a full-screen page, which has no
     * status column, and not a page that lends row 3 a field (NAV 4, FourLinePage.statusRowField). Keyboard mode takes
     * every input device of the sim, so it is on only where the pilot can see it, and the H event starts it only where
     * the click on `*CRSR*` can (the maintainer, 2026-12-29, #636)
     */
    public showsKeyboardMode(): boolean {
        return !this.isCovered() && this.getPage().statusRowField() === null;
    }

    /**
     * Whether keyboard mode can start: the page shows it (showsKeyboardMode) and has the cursor on (spec of session 4,
     * section 9: it needs a page with a cursor)
     */
    public canStartKeyboard(): boolean {
        return this.showsKeyboardMode() && this.getPage().isCursorActive();
    }

    /**
     * Whether keyboard mode that is on stays on: the page shows it (showsKeyboardMode; a Direct To page that closes over
     * NAV 4 with its cursor on ends it, #636) and has the cursor on or continues an entry (the approval of a waypoint,
     * which has no cursor of its own and where the mode cannot start)
     */
    public isKeyboardAvailable(): boolean {
        if (!this.showsKeyboardMode()) {
            return false;
        }
        const page = this.getPage();
        return page.isCursorActive() || page.continuesEntry();
    }

    /** The tree controller's callback: swaps the base page */
    private showPage(page: FourLinePage): void {
        page.setModeField(this.modeField);
        this.pageStack.setBasePage(page);
        this.rerenderPage = true;
    }

    /**
     * With the cursor off, the outer knob selects the page type and the inner one the page (3-11, 3-12), where the page
     * lets it (FourLinePage.innerKnobWalksPages: not on USR 0). With the cursor
     * on, both knobs go to the cursor controller, the pulled inner knob as the pushed one, unless the page takes the
     * pulled knob itself (a waypoint page with the cursor on its ident scans within a prefix). CRSR, CLR and ENT go to the
     * page, which passes CLR and ENT to the field under the cursor. A full-screen page takes every event while it shows.
     *
     * A page pushed over the page tree that does not handle a knob with the cursor off (FourLinePage.innerLeft and
     * outerLeft and their pairs; the approval of a waypoint handles both) is popped, and the knob acts on
     * the page beneath, until a page handles it: the KLN 89 trainer does so, as the KLN 90B's MainPage notes
     * (kln90b/docs/architecture.md, "MainPage dispatch rules"). The pulled inner knob goes only to the page's scan handler
     * and never pops a page here, as on the KLN 90B: a working assumption. A page's own scan handler may pop it
     * (popAndDispatch): the Direct To page does with its cursor off (the trainer, 2026-12-07). Pulling the knob out and
     * pushing it in (EVT_SCAN) is told to the page in the page area, with the cursor off or on (FourLinePage.scanPulled,
     * scanPushed; NAV 4's scan field, design of session 12, section 8.8).
     */
    onInteractionEvent(evt: string): boolean {
        this.tellUncoveredPage();
        //The GPS APR switch is no key of a page: it goes to the mode controller whatever shows (approachArmPressed)
        if (evt === EVT_APPR_ARM) {
            return this.approachArmPressed();
        }
        const overlay = this.getOverlayPage();
        if (this.isPrompting() && !this.answerPrompt(overlay, evt)) {
            return true;
        }
        if (overlay !== null) {
            return this.onOverlayEvent(overlay, evt);
        }
        const page = this.getPage();
        const cursor = page.cursorController;
        //A key of keyboard mode goes to the field under the cursor, and to nothing else: a key the field does not take
        //changes nothing, it never pops a pushed page
        if (routeKeyboardEvent(evt, cursor)) {
            return true;
        }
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
                return page.outerRight() || this.popAndDispatch(evt);
            case EVT_OUTER_LEFT:
                if (cursor.cursorActive) {
                    cursor.outerLeft();
                    return true;
                } else if (this.pageStack.isBasePageShown()) {
                    this.pageTreeController.movePage(-1);
                    return true;
                }
                return page.outerLeft() || this.popAndDispatch(evt);
            case EVT_SCAN_RIGHT:
                if (!cursor.cursorActive) {
                    return page.scanRight();
                } else if (page.scanRight()) {
                    return true; //The scan within a prefix on a waypoint page's ident (3-23, 3-24)
                }
            //Falltrough! Based on the KLN 89 trainer it behaves like EVT_INNER_RIGHT when the cursor is active
            case EVT_INNER_RIGHT:
                if (cursor.cursorActive) {
                    cursor.innerRight();
                    return true;
                } else if (this.pageStack.isBasePageShown()) {
                    if (page.innerKnobWalksPages()) {
                        this.pageTreeController.moveSubpage(1);
                    }
                    return true;
                }
                return page.innerRight() || this.popAndDispatch(evt);
            case EVT_SCAN_LEFT:
                if (!cursor.cursorActive) {
                    return page.scanLeft();
                } else if (page.scanLeft()) {
                    return true;
                }
            //Falltrough! Based on the KLN 89 trainer it behaves like EVT_INNER_LEFT when the cursor is active
            case EVT_INNER_LEFT:
                if (cursor.cursorActive) {
                    cursor.innerLeft();
                    return true;
                } else if (this.pageStack.isBasePageShown()) {
                    if (page.innerKnobWalksPages()) {
                        this.pageTreeController.moveSubpage(-1);
                    }
                    return true;
                }
                return page.innerLeft() || this.popAndDispatch(evt);
            case EVT_SCAN:
                //KLN89BCore has set the knob's position before the event comes here
                if (this.props.hardware.isScanPulled) {
                    page.scanPulled();
                } else {
                    page.scanPushed();
                }
                return true;
            case EVT_NRST:
                return this.nearestPressed(page);
            case EVT_DCT:
                return this.directToPressed(page);
            case EVT_OBS:
                return this.obsPressed(page);
            case EVT_MSG:
                return this.messagePressed(page);
            case EVT_ALT:
                return this.altPressed(page);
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
     * knob never pops it, as with the KLN 90B's overlays (kln90b/docs/architecture.md, "MainPage dispatch rules"). The
     * page hears first of every input of the unit's own controls but the power knob (FullScreenPage.beforeControl,
     * CONTROL_EVENTS): the knobs, the pull and push of the inner knob, CRSR and every button, also those that then do
     * nothing on the page. An event of another instrument or an unknown one is no input of the unit
     */
    private onOverlayEvent(overlay: FullScreenPage, evt: string): boolean {
        if (CONTROL_EVENTS.indexOf(evt) !== -1) {
            overlay.beforeControl();
        }
        if (overlay instanceof MessagePage) {
            return this.onMessagePageEvent(overlay, evt);
        }
        const cursor = overlay.cursorController;
        //Keyboard mode is never on over a full-screen page (isKeyboardAvailable), so no key comes from the keyboard. A
        //key event that comes all the same goes to the field under the cursor, as on the page area
        if (routeKeyboardEvent(evt, cursor)) {
            return true;
        }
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

    /**
     * NRST over a page of the frame (KLN 89 3-26; the KLN 89 trainer, 2026-12-06): over the NRST menu it pops the menu.
     * A page it drops (closesForNearestMenu: the SUA, FSS and CTR pages the menu opened, the Direct To page, the ALT
     * pages, and the Save page of NAV 2, the trainer, 2026-12-31, #718) gives way to a new menu, so that CLR on that menu
     * returns to the page before it. So does every such page the Direct To page lies over, the menu too: one new menu
     * opens, its cursor on `APT?` (the trainer, 2026-12-31, report-overlay-pages.md, Follow-up 3, #718). Over any other
     * page, of the tree or pushed, it pushes a new menu. A cursor that is on in the page below stays on its field, an entry
     * open in it closed (coverPage; #668). NAV 4's declutter ends, as with D-> (the trainer, 2026-12-31, #729). During the
     * start-up pages NRST does nothing: onOverlayEvent does not take it
     */
    private nearestPressed(page: FourLinePage): boolean {
        page = this.endEntry(page);
        if (page instanceof NearestMenuPage) {
            this.popPage();
            return true;
        }
        page = page.closesForNearestMenu() ? this.dropPages(page) : this.coverPage(page, 'page');
        if (page instanceof Nav4Page) {
            page.endDeclutter();
        }
        this.pushPage(new NearestMenuPage(this.props, this));
        return true;
    }

    /**
     * Drops the page shown and the ones beneath it, down to the first page that NRST does not drop (closesForNearestMenu),
     * for NRST and ALT (the KLN 89 trainer, 2026-12-31, report-overlay-pages.md, Follow-up 3, #718)
     * @param page the page shown
     * @returns the page then shown
     */
    private dropPages(page: FourLinePage): FourLinePage {
        while (page.closesForNearestMenu()) {
            this.popPage(page);
            page = this.getPage();
        }
        return page;
    }

    /**
     * What NRST, MSG, ALT and D-> do with the page they cover: the page is told (FourLinePage.covered) and may give way to
     * another one; its cursor stays on its field, and an open entry or a waypoint's delete question is closed
     * (closeOpenEntry; the KLN 89 trainer, 2026-12-31, #668, and 2026-12-28 on FPL 0). `Delete FPL?` turns the cursor off
     * through its own closeEntry, and `DELETE STAR?` stays (read for a STAR; the other procedures by the same rule)
     * @param page the page shown, which stays beneath the page the key opens
     * @param by the kind of key
     * @returns the page then shown, the one covered
     */
    private coverPage(page: FourLinePage, by: CoverKind): FourLinePage {
        page.covered(by);
        page = this.getPage();
        this.closeOpenEntry(page);
        return page;
    }

    /**
     * D-> over a page of the frame (KLN 89 3-32; the KLN 89 trainer, 2026-12-06): pushes the Direct To page over the page
     * shown, of the tree or pushed. The page beneath keeps its cursor, so that leaving the Direct To page shows it as it
     * was; an entry open in it is closed with its old value first, as CRSR closes it, and the cursor stays on its field
     * (the trainer, 2026-12-28, on FPL 0; 2026-12-31 on the other pages, report-overlay-pages.md, 1.5); a field with stops of its own keeps its stop
     * (Field.closeEntry: the rows of an FPL list, whose row gives the default). NAV 4's declutter ends (the trainer,
     * 2026-12-31, #728). On the Direct To page D-> toggles
     * ACTIVATE in OBS mode and does nothing in Leg mode (4-40; DirectToPage.toggleActivate). During the start-up pages
     * D-> does nothing: onOverlayEvent does not take it
     */
    private directToPressed(page: FourLinePage): boolean {
        const pressedOn = page;
        page = this.endEntry(page);
        if (page instanceof DirectToPage && page !== pressedOn) {
            //The Direct To page of the entry that ended goes too: a new one offers its default, in OBS mode as DIRECT TO:
            //(the trainer, 2026-12-29, #694)
            this.popPage(page);
            page = this.getPage();
        }
        if (page instanceof DirectToPage) {
            page.toggleActivate();
            return true;
        }
        page = this.coverPage(page, 'page');
        if (page instanceof Nav4Page) {
            page.endDeclutter();
        }
        this.pushPage(new DirectToPage(this.props, this, page));
        return true;
    }

    /**
     * NRST, MSG, ALT and D-> end an entry that waits on a page of its own, before they act (FourLinePage.endEntry):
     * - the approval of a waypoint, the Duplicate Waypoint page and the use page of the Direct To (the KLN 89 trainer,
     *   2026-12-29, #694);
     * - the creation of a user waypoint started from an ident field (the trainer, 2026-12-31, #718), also when the
     *   Duplicate Waypoint page of its `Ref` ended first (a call);
     * - the fly-over question (a call, UsedAsPage.endEntry).
     * @returns the page shown then, on which the key acts
     */
    private endEntry(page: FourLinePage): FourLinePage {
        page.endEntry();
        while (this.getPage() !== page) {
            page = this.getPage();
            page.endEntry();
        }
        return page;
    }

    /**
     * Closes an entry open in the page with its old value, as CRSR closes it, the cursor staying on its field; a field
     * with stops of its own keeps its stop (Field.closeEntry: the rows of an FPL list), and `Delete FPL?` turns the cursor
     * off (the trainer, 2026-12-28). NRST, MSG, ALT and D-> (coverPage), and OBS (cursorToCourse)
     */
    private closeOpenEntry(page: FourLinePage): void {
        const cursor = page.cursorController;
        if (cursor.hasEnteredField()) {
            const field = cursor.getCurrentFocusedField()!;
            if (field.closeEntry !== undefined) {
                field.closeEntry();
            } else {
                field.setFocused(false);
                field.setFocused(true);
            }
        }
    }

    /**
     * OBS over a page of the frame, of the tree or pushed (KLN 89 4-35 to 4-37; design of session 13, section 7.1; the
     * KLN 89 trainer, 2026-12-08, report-session-13-obs.md, sections 1, 2 and 12): toggles Leg and OBS mode.
     *
     * - **Into OBS mode** the engine lays the course. The KLN 89's front panel key is the engine's external switch, which
     *   also enters the hidden OBS mode without an active waypoint and reports `noActiveWaypoint` (#537; KLN89BCore shows
     *   `No Act` / `Wpt`); the mode field then keeps `Leg`. When the course is a stop (set on the unit, not read from the
     *   indicator, 4-37) and the page lets OBS move its cursor (FourLinePage.obsMovesCursor, modeStopNow), an entry open
     *   in the page is closed with its old value as D-> closes it (the trainer misdraws there: a call), and the cursor
     *   goes on, from off or from a page field, onto the course (ORS 02, 4-37). The Direct To page, the NRST menu and the
     *   pages without the mode stop keep their cursor, and so does every page with the course read from the indicator.
     * - **Back to Leg** the page is told (FourLinePage.obsToLeg) when the mode field showed the course: a cursor on the
     *   course goes off, one on a page field stays, except on the FPL pages, where it goes off while the course is set on
     *   the unit (#669). Leaving the hidden mode shows nothing and changes no cursor (the trainer: the second press is
     *   silent; the cursor on a numbered plan, 2027-01-01).
     * - **Where the key leaves the cursor in place** without obsToLeg, into OBS mode or out of the hidden mode, the page is
     *   told that instead (FourLinePage.obsLeftCursor, #745).
     *
     * During the start-up pages OBS does nothing: onOverlayEvent does not take it. Over the message page,
     * onMessagePageEvent closes it first
     */
    public obsPressed(page: FourLinePage): boolean {
        const modeController = this.props.modeController;
        const field = this.modeField;
        if (modeController.isObsModeActive()) {
            const showedCourse = field.showsCourse();
            modeController.setExternalObsMode(false);
            if (showedCourse) {
                page.obsToLeg();
            } else {
                page.obsLeftCursor();
            }
            return true;
        }
        //The front panel key is the engine's external switch, which enters the hidden OBS mode without an active
        //waypoint (#537), where the KLN 90B's MOD 2 refuses
        modeController.setExternalObsMode(true);
        if (!this.cursorToCourse(page)) {
            page.obsLeftCursor();
        }
        //Entered here, so that a waypoint that becomes active before the next display tick still moves the cursor
        this.hiddenObsSeen = this.isHiddenObsMode();
        return true;
    }

    /**
     * Puts the page's cursor on the course in the mode field, from off or from a page field, when the course is a stop
     * (set on the unit, not read from the indicator, 4-37) and the page lets OBS mode move its cursor
     * (FourLinePage.obsMovesCursor, modeStopNow): OBS into OBS mode (obsPressed), and the hidden OBS mode getting an
     * active waypoint (followHiddenObsMode). An entry open in the page is closed first with its old value, by D->'s
     * rule (closeOpenEntry): defensive, as focusField closes it too, but the rule of an entry closed by a key that moves
     * the cursor away from it is D->'s, and stays one rule. Returns whether the cursor went to the course
     */
    private cursorToCourse(page: FourLinePage): boolean {
        const field = this.modeField;
        if (!field.showsCourse() || field.isReadonly || !page.obsMovesCursor() || !page.modeStopNow()) {
            return false;
        }
        this.closeOpenEntry(page);
        const cursor = page.cursorController;
        if (!cursor.cursorActive) {
            //The cursor turned on starts on the course in OBS mode (CursorController.setLeadingField)
            cursor.setCursorActive(true);
        }
        cursor.focusField(field);
        return true;
    }

    /** OBS mode with the mode field showing `Leg`: the hidden OBS mode without an active waypoint (#537) */
    private isHiddenObsMode(): boolean {
        return this.props.modeController.isObsModeActive() && !this.modeField.showsCourse();
    }

    /**
     * The hidden OBS mode that gets an active waypoint shows its course in the mode field, and the cursor goes on it, as
     * at OBS (the KLN 89 trainer, 2026-11-25, #537: a `Use?` or a second waypoint inserted into FPL 0 made the nearest
     * leg's waypoint active in OBS mode with the leg's course and the cursor on it, three runs). One rule for the
     * transition, whatever caused it (the controller's ruling of session 13): the leg the engine activates in a
     * calculation tick, a Direct To flown, an engine call. Looked at in the display tick before anything is drawn,
     * because it is the one place every cause passes: the calculation tick that activates the leg knows no page, and an
     * input handler sees only its own cause. It changes state, the cursor, as the cursor controller's vanished-field
     * rule does in a display tick, and the tick then draws it. Not under a full-screen page: the transition is kept
     * until the frame shows again
     */
    private followHiddenObsMode(): void {
        if (this.isCovered()) {
            return;
        }
        const hidden = this.isHiddenObsMode();
        if (this.hiddenObsSeen && !hidden && this.props.modeController.isObsModeActive()) {
            this.cursorToCourse(this.getPage());
        }
        this.hiddenObsSeen = hidden;
    }

    /**
     * MSG over a page of the frame (KLN 89 3-17; design of session 8b, sections 7.3 and 7.4): pushes the message page on
     * the overlay stack. The Direct To page is dropped first (closesForMessagePage), so that the second MSG returns to the
     * page beneath it (the KLN 89 trainer, 2026-12-06). An approval, the Duplicate Waypoint page, the `Used as:` pages (the
     * use page and the fly-over question) and a creation started from an ident field end first (endEntry). Any other
     * pushed page (the NRST menu and the pages it opened, the Save page of NAV 2, the ALT pages) stays beneath the message
     * page (the trainer, 2026-12-31, #718). A cursor that is on in the page stays on its field, as under NRST (coverPage;
     * the trainer, 2026-12-31, #668), so that the page comes back as it was.
     * During the start-up pages MSG does nothing: onOverlayEvent does not take it
     */
    public messagePressed(page: FourLinePage): boolean {
        page = this.endEntry(page);
        if (page.closesForMessagePage()) {
            this.popPage(page);
        }
        //The page beneath a dropped one is covered like any other: a key on the message page acts on it as it comes back
        this.coverPage(this.getPage(), 'message');
        this.pushOverlayPage(new MessagePage(this.props));
        return true;
    }

    /**
     * The keys on the message page (design of session 8b, section 7.3). MSG shows its next page, and after the last it
     * pops the page. The knobs, pushed or pulled, close it and act on the page beneath (the KLN 89 trainer, 2026-10-09,
     * T3; for the pulled knob a call), and so do the pull and the push alone (the trainer, 2026-12-31, #721), on a cursor kept there too (the trainer, 2026-12-28, over FPL 0; #665); CRSR closes it
     * and toggles the cursor of the page beneath, on where the page has one (T4) or off where it was on (the trainer,
     * 2026-12-31, #668); D->
     * closes it and presses D-> on the page beneath (T1); OBS closes it and presses OBS on the page beneath (the trainer,
     * 2026-12-08); NRST closes it and shows the NRST menu over the page beneath (a
     * call). CLR (T4) and ENT (the trainer, 2026-12-28) do nothing, nor does any other key
     */
    private onMessagePageEvent(messagePage: MessagePage, evt: string): boolean {
        switch (evt) {
            case EVT_MSG:
                if (!messagePage.showNext()) {
                    this.popOverlayPage();
                }
                return true;
            case EVT_OUTER_LEFT:
            case EVT_OUTER_RIGHT:
            case EVT_INNER_LEFT:
            case EVT_INNER_RIGHT:
            case EVT_SCAN_LEFT:
            case EVT_SCAN_RIGHT:
            case EVT_SCAN:
                this.popOverlayPage();
                return this.onInteractionEvent(evt);
            case EVT_CURSOR:
                //CRSR acts on the page beneath as pressed there: it turns the cursor on, or off where it stayed on (the KLN 89
                //trainer, 2026-12-31, #668). The page is told that it shows again after the key (tellUncoveredPage), so that
                //the state of its cursor then decides: off, a flight plan page is as newly opened; on, its rows stay (the
                //trainer, 2026-12-28; #665)
                this.popOverlayPage();
                this.getPage().cursorPressed();
                return true;
            case EVT_DCT:
                this.popOverlayPage();
                return this.directToPressed(this.getPage());
            case EVT_OBS:
                //The page closes and OBS acts on the page beneath (the KLN 89 trainer, 2026-12-08, section 1)
                this.popOverlayPage();
                return this.obsPressed(this.getPage());
            case EVT_NRST:
                this.popOverlayPage();
                return this.nearestPressed(this.getPage());
            case EVT_ALT:
                //The page closes and ALT acts on the page beneath, so that ALT, MSG, ALT gives ALT 2 (the KLN 89 trainer,
                //2026-10-09 T2 and 2026-10-12)
                this.popOverlayPage();
                return this.altPressed(this.getPage());
            case EVT_CLR:
            case EVT_ENT:
                return true;
            default:
                return false;
        }
    }

    /**
     * The external GPS APR switch (5-2, 5-3; design of session 19a, section 5): the core's ModeController arms the approach
     * of FPL 0 en route (at any distance; the scale changes only within 30 NM), disarms it in ARM with the scale 5.0 until
     * the next press, and returns ACTV to ARM with the scale 1.0; in OBS mode the same between en route and ARM. Without an
     * approach in FPL 0 it reports `noApproach`, which KLN89BCore shows as `No Apr` / `In Fpl`.
     *
     * It is not a key of the page, so no page is asked and none changes: it acts over any page of the frame, the pushed
     * ones included, and over the message page, which stays open (a call of the session). During the start-up pages, every
     * other full-screen page, it does nothing at all, as OBS (a call of the design)
     * @returns true: the event is the unit's
     */
    public approachArmPressed(): boolean {
        const overlay = this.getOverlayPage();
        if (overlay !== null && !(overlay instanceof MessagePage)) {
            return true;
        }
        this.props.modeController.armApproachPressed();
        return true;
    }

    /**
     * FPL 0 after the import of an EFB route (design of session 21, section 6): every pushed page closes and FPL 0 shows
     * with the cursor off, as after an approach's load. During the start-up pages, every other full-screen page, the
     * pages are left alone, as by the GPS APR switch (approachArmPressed); FPL 0 is loaded all the same, and its page
     * shows the new plan once the start-up pages are closed. Over the message page FPL 0 becomes the page beneath it
     */
    public showFplAfterImport(): void {
        const overlay = this.getOverlayPage();
        if (overlay !== null && !(overlay instanceof MessagePage)) {
            return;
        }
        this.showFirstPage('FPL');
    }

    /**
     * ALT over a page of the frame, of the tree or pushed (3-58, 4-15 step 8; design of session 14, section 7; the KLN 89
     * trainer, 2026-12-09, report-session-14-alt.md, sections A1 and A5): ALT 1, then ALT 2, then back to the page before.
     *
     * - On ALT 1, ALT 2 replaces it with its cursor on the selected altitude; on ALT 2 it pops, and the page beneath shows
     *   as it was, its cursor included.
     * - Any other pushed page that NRST drops (closesForNearestMenu: the Direct To page, the NRST menu, the SUA, FSS and CTR
     *   pages, the Save page of NAV 2) is dropped first, so that the third ALT returns to the page beneath it (the trainer;
     *   for the SUA, FSS and CTR pages and the Save page 2026-12-31, #718), and so is every such page the Direct To page lies
     *   over: over ALT 1 the cycle starts at ALT 1 again (the trainer, 2026-12-31, report-overlay-pages.md, Follow-up 3,
     *   #718; over ALT 2 a call), and the ALT pages never stack.
     * - Over the page then shown ALT 1 is pushed with its cursor on the barometer. An entry open in the page beneath is closed
     *   with its old value first, as D-> closes it, and the page keeps its cursor (the trainer, 2026-12-31,
     *   report-overlay-pages.md, 1.5).
     *
     * Over the message page, onMessagePageEvent closes it first. During the start-up pages ALT does nothing:
     * onOverlayEvent does not take it
     */
    public altPressed(page: FourLinePage): boolean {
        page = this.endEntry(page);
        if (page instanceof Alt1Page) {
            this.popPage(page);
            this.openAltPage(new Alt2Page(this.props, this));
            return true;
        }
        if (page instanceof Alt2Page) {
            this.popPage(page);
            return true;
        }
        this.coverPage(this.dropPages(page), 'page');
        this.openAltPage(new Alt1Page(this.props, this));
        return true;
    }

    /** Pushes an ALT page with its cursor on its opening field (the trainer, A1) */
    private openAltPage(page: AltPage): void {
        this.pushPage(page);
        page.openWithCursor();
    }

    /**
     * Pops the pushed page on top and gives the event to the page beneath. A pushed page whose scan handler passes the
     * pulled knob on calls it too (the Direct To page with its cursor off)
     */
    public popAndDispatch(evt: string): boolean {
        this.popPage();
        return this.onInteractionEvent(evt);
    }

    tick(blink: boolean): void {
        this.tellUncoveredPage();
        this.followHiddenObsMode();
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
            this.mapLayerRef.instance.innerHTML = "";
            const mapLayer = this.getPage().renderMapLayer();
            if (mapLayer !== null) {
                FSComponent.render(mapLayer, this.mapLayerRef.instance);
            }
            this.pageBarRef.instance.style.left = this.pageBarLeft();
            this.rerenderPage = false;
        }
        this.followPrompt();
        //The frame is hidden under a full-screen page, in the tick that shows the page, and both under the prompt
        const prompt = this.promptPage;
        const frameShown = overlay === null && prompt === null;
        this.promptRef.instance.classList.toggle('d-none', prompt === null);
        this.overlayRef.instance.classList.toggle('d-none', overlay === null || prompt !== null);
        this.dividerRef.instance.classList.toggle('d-none', !frameShown);
        this.pageRef.instance.classList.toggle('d-none', !frameShown);
        this.mapLayerRef.instance.classList.toggle('d-none', !frameShown);
        this.pageBarRef.instance.classList.toggle('d-none', !this.isPageBarShown());
        this.statusColumn.isVisible = frameShown;

        //The status column ticks under a full-screen page too, so that a scratchpad message runs out
        this.statusColumn.tick(blink);
        this.statusColumn.children.walk(el => el.tick(blink));
        const page = prompt ?? overlay ?? this.getPage();
        page.tick(blink);
        page.children.walk(el => el.tick(blink));
    }

    /** Builds the power-off prompt when the unit begins to ask, and removes it when it no longer does */
    private followPrompt(): void {
        if (this.isPrompting() === (this.promptPage !== null)) {
            return;
        }
        this.promptPage?.destroy();
        this.promptPage = null;
        this.promptRef.instance.innerHTML = "";
        if (this.isPrompting()) {
            this.promptPage = new PowerOffPromptPage(this.props);
            FSComponent.render(this.promptPage.render(), this.promptRef.instance);
        }
    }

    /**
     * An event while the unit asks to be kept on: every button and knob is the answer, and no page gets it (the KLN 89
     * trainer, 2026-12-31). Two go on after it. OBS switches its mode as without the prompt (the trainer), but not on a
     * start-up page, where it does nothing. And the pull and push of the inner knob, because the knob really is out or in
     * then, which NAV 4 shows (a call)
     * @returns whether the event goes on to the page beneath
     */
    private answerPrompt(overlay: FullScreenPage | null, evt: string): boolean {
        if (CONTROL_EVENTS.indexOf(evt) === -1) {
            return false;
        }
        this.props.emergencyBattery.answer();
        return evt === EVT_OBS && (overlay === null || overlay instanceof MessagePage) || evt === EVT_SCAN && overlay === null;
    }

    /**
     * Whether the page bar shows: the page in the page area has one, and the frame shows or the full-screen page over it
     * keeps the bar (the message page while it lists messages, the KLN 89 trainer, 2026-12-06)
     */
    private isPageBarShown(): boolean {
        const overlay = this.getOverlayPage();
        return this.getPage().hasPageBar() && this.promptPage === null && (overlay === null || overlay.keepsPageBar());
    }

    /** The left edge of the page bar over the page type; 0 for a page without a type, which has no bar */
    private pageBarLeft(): string {
        const type = this.getPage().pageType;
        return `${type === null ? 0 : pageBarColumn(type) * DOT_WIDTH_PX}px`;
    }

    public override destroy(): void {
        this.promptPage?.destroy();
        this.overlayStack.destroyAll();
        this.pageStack.destroyAll();
        this.statusColumn.destroy();
        super.destroy();
    }
}
