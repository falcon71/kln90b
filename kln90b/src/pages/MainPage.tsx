import {AirportFacility, DisplayComponent, FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {
    EVT_ALT,
    EVT_APPR_ARM,
    EVT_CLR,
    EVT_DCT,
    EVT_ENT,
    EVT_L_CURSOR,
    EVT_L_INNER_LEFT,
    EVT_L_INNER_RIGHT,
    EVT_L_OUTER_LEFT,
    EVT_L_OUTER_RIGHT,
    EVT_MSG,
    EVT_R_CURSOR,
    EVT_R_INNER_LEFT,
    EVT_R_INNER_RIGHT,
    EVT_R_OUTER_LEFT,
    EVT_R_OUTER_RIGHT,
    EVT_R_SCAN,
    EVT_R_SCAN_LEFT,
    EVT_R_SCAN_RIGHT,
} from "../HEvents";
import {FivePageProps, SixLineHalfPage} from "./FiveSegmentPage";
import {NO_CHILDREN, Page, PageProps, PageSide} from "./Page";
import {StatusLine} from "../controls/StatusLine";
import {reportErrors} from "@klncore/ErrorEvent";
import {EnterResult} from "./CursorController";
import {MessagePage} from "../controls/MessagePage";
import {DirectToPage} from "./left/DirectToPage";
import {FplPage} from "./left/FplPage";
import {Nav1Page} from "./left/Nav1Page";
import {SixLinePage} from "./FourSegmentPage";
import {SuperNav1Page} from "./left/SuperNav1Page";
import {AltPage} from "./left/AltPage";
import {DuplicateWaypointPage} from "./left/DuplicateWaypointPage";
import {Nav5Page} from "./left/Nav5Page";
import {SuperNav5Page} from "./left/SuperNav5Page";
import {SevenLinePage} from "./OneSegmentPage";
import {isCustomPageTreeController, PageTreeController} from "./PageTreeController";
import {buildLeftPageTree, buildRightPageTree} from "./PageTrees";
import {Nav4RightPage} from "./left/Nav4Page";
import {Set0DummyPage, Set0Page} from "./left/Set0Page";
import {KeyboardService} from "../services/KeyboardService";
import {FlrPage} from "./left/Flr1Page";
import {WaypointConfirmPage, WaypointConfirmProps} from "./right/WaypointConfirmPage";
import {Apt7Page} from "./right/Apt7Page";
import {Apt8Page} from "./right/Apt8Page";
import {SupCreation, SupPage} from "./right/SupPage";
import {KLNLegType} from "@klncore/data/flightplan/Flightplan";


class PageStack {

    private stack: { page: SixLineHalfPage, parent: SixLineHalfPage | null }[] = [];

    public push(page: SixLineHalfPage, parent: SixLineHalfPage | null): void {
        this.stack.push({page, parent});
    }

    public pop(): SixLineHalfPage {
        if (this.isBasePageShown()) {
            throw new Error("Cannot pop the base page");
        }
        const page = this.stack.pop()!.page;
        page.destroy(); //#96
        return page;
    }

    public setCurrentPage(page: SixLineHalfPage): void {
        this.stack[this.stack.length - 1].page.destroy(); //#96: every caller passes a new page
        this.stack[this.stack.length - 1] = {page, parent: null};
    }

    public getCurrentPage(): SixLineHalfPage {
        return this.stack[this.stack.length - 1].page;
    }

    /**
     * Returns wether a normale cursor selected base page is shown.
     * False, if an overlay, like DCT, ALT, Duplicalte WPT, ... ist shown
     */
    public isBasePageShown(): boolean {
        return this.stack.length === 1;
    }

    /**
     * True if the page is in this stack, shown or covered by a page pushed on top of it
     */
    public contains(page: SixLineHalfPage): boolean {
        return this.stack.some(p => p.page === page);
    }

    public getBasePage(): SixLineHalfPage {
        return this.stack[0].page;
    }

    public isBasePage(page: SixLineHalfPage): boolean {
        return this.getBasePage() === page;
    }

    /**
     * Should be called whenever a page is removed. This checks, if it is a parent page and removes those children
     * as well. Returns true, if children have been removed;
     * @param parent
     */
    public parentRemoved(parent: SixLineHalfPage): boolean {
        const lengthBefore = this.stack.length;
        this.stack.filter(p => p.parent === parent).forEach(p => p.page.destroy()); //#96
        this.stack = this.stack.filter(p => p.parent !== parent);
        return this.stack.length !== lengthBefore;
    }

    /** Power off (#96) */
    public destroyAll(): void {
        this.stack.forEach(p => p.page.destroy());
        this.stack = [];
    }

}

class OverlayStack {

    private stack: (SixLinePage | SevenLinePage)[] = [];

    public push(page: SixLinePage | SevenLinePage): void {
        this.stack.push(page);
    }

    public pop(): SixLinePage | SevenLinePage {
        if (this.stack.length === 0) {
            throw new Error("No pages left to pop");
        }
        const page = this.stack.pop()!;
        page.destroy(); //#96
        return page;
    }

    /**
     * Removes the page of that type wherever it lies: a super page ends while the MSG page may lie above it (#334)
     */
    public remove(type: typeof SuperNav1Page | typeof Set0Page): void {
        this.take(type)?.destroy(); //#96
    }

    /** As remove, but the page is not destroyed: it can come back */
    public take(type: typeof SuperNav1Page | typeof SuperNav5Page | typeof Set0Page): SixLinePage | SevenLinePage | null {
        const idx = this.stack.findIndex(page => page instanceof type);
        return idx === -1 ? null : this.stack.splice(idx, 1)[0];
    }

    /** Power off (#96) */
    public destroyAll(): void {
        this.stack.forEach(p => p.destroy());
        this.stack = [];
    }

    public getCurrentPage(): SixLinePage | SevenLinePage | null {
        if (this.stack.length === 0) {
            return null;
        }
        return this.stack[this.stack.length - 1];
    }

    public contains(type: typeof SuperNav1Page | typeof SuperNav5Page | typeof Set0Page): boolean {
        for (const page of this.stack) {
            if (page instanceof type) {
                return true;
            }
        }
        return false;
    }

    /**
     * Returns, wether an overlaypage is currently shown
     */
    public isShown(): boolean {
        return this.stack.length > 0;
    }
}


/**
 * The keys that close the MSG page and then act on the page beneath (#333), the pull and the push of the right inner knob and
 * its turns while pulled included (the KLN 89 trainer, 2026-12-31, #721)
 */
const MSG_CLOSING_EVENTS = [
    EVT_L_OUTER_LEFT, EVT_L_OUTER_RIGHT, EVT_R_OUTER_LEFT, EVT_R_OUTER_RIGHT,
    EVT_L_INNER_LEFT, EVT_L_INNER_RIGHT, EVT_R_INNER_LEFT, EVT_R_INNER_RIGHT,
    EVT_R_SCAN, EVT_R_SCAN_LEFT, EVT_R_SCAN_RIGHT,
    EVT_L_CURSOR, EVT_R_CURSOR,
];

/**
 * This is the primary page, that will be shown after all the startup screens. The outer and inner knobs
 * can be used to switch between indiviual pages, called SixLineHalfPage here.
 * The page trees are defined in PageTrees.ts and walked by PageTreeController.
 */
export class MainPage extends DisplayComponent<FivePageProps> implements Page {


    readonly children = NO_CHILDREN; //wo do all updates ourself
    protected readonly leftRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();
    protected readonly rightRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();
    protected readonly overlayRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();
    protected rerenderLeftPage = false;
    protected rerenderRightPage = false;
    protected rerenderOverlayPage = false;
    private leftPageStack = new PageStack();
    private rightPageStack = new PageStack();
    //This full screen covers the left and the right page. User for the Super NAV 1, Super NAV 5 and message screen
    private overlayPageStack = new OverlayStack();
    private readonly statusLine = new StatusLine({...this.props, "screen": this});
    private leftTreeController: PageTreeController;
    private rightTreeController: PageTreeController;
    /** The left page that showed after the last key or at the last display tick, null under a full screen page (#674) */
    private shownLeftPage: SixLineHalfPage | null = null;
    /** The right page viewed at the last key or display tick, for the page its type comes back on (#692) */
    private viewedRightPage: SixLineHalfPage | null = null;
    /**
     * Super NAV 5 from when it first shows until a side leaves NAV 5. It lives on while a page pushed over it (the Direct To
     * page, the ALT page) takes its place, and comes back as it was, with its cursors, its menu and its declutter, as
     * the KLN 89's NAV 4 does (the KLN 89 trainer, 2026-12-31; the maintainer in the AVsoftech KLN 90B trainer, that day,
     * for the menu and the left cursor over a Direct To; #728, #730). Only the declutter ends with D-> (EVT_DCT)
     */
    private superNav5: SuperNav5Page | null = null;

    constructor(props: FivePageProps) {
        super(props);

        this.leftTreeController = new PageTreeController(buildLeftPageTree(this.props), this.props.lPage, this.props, this.setLeftPage.bind(this));
        this.rightTreeController = new PageTreeController(buildRightPageTree(this.props), this.props.rPage, this.props, this.continueOnRightPage.bind(this)); //It tells the page left itself (#720)

        this.leftPageStack.push(this.props.lPage, null);
        this.rightPageStack.push(this.props.rPage, null);

        //We do not use these fields anymore, and we want to allow those instances to be freed
        // @ts-ignore
        this.props.lPage = null;
        // @ts-ignore
        this.props.rPage = null;
    }

    render(): VNode {
        return (
            <div>
                <div ref={this.leftRef} class="left-page">
                    {this.getLeftPage().render()}
                </div>
                <div ref={this.rightRef} class="right-page">
                    {this.getRightPage().render()}
                </div>
                <div ref={this.overlayRef} class="d-none full-page">
                </div>
                {this.statusLine.render()}
            </div>

        );
    }

    public getLeftPage(): SixLineHalfPage {
        return this.leftPageStack.getCurrentPage();
    }

    public getRightPage(): SixLineHalfPage {
        return this.rightPageStack.getCurrentPage();
    }

    public getOverlayPage(): SixLinePage | SevenLinePage | null {
        return this.overlayPageStack.getCurrentPage();
    }


    public setLeftPage(page: SixLineHalfPage) {
        this.leftPageStack.setCurrentPage(page);
        this.leftTreeController.setPage(page);
        this.rerenderLeftPage = true;
        this.checkIfSuperPageIsShown();
    }

    /**
     * #395, the maintainer's ruling: the EFB load always wins. Every page pushed on the left closes (with its right-side
     * children), the right-side children of the old base page go too, and the page becomes the left base page
     */
    public replaceLeftBasePage(page: SixLineHalfPage): void {
        while (!this.leftPageStack.isBasePageShown()) {
            this.popLeftPage();
        }
        this.rerenderRightPage = this.rightPageStack.parentRemoved(this.leftPageStack.getCurrentPage()) || this.rerenderRightPage;
        this.setLeftPage(page);
    }

    /** The page takes the place of the right base page, which is left (#720), also with a page pushed over it (NAV 4 beside the ALT page) */
    public setRightPage(page: SixLineHalfPage) {
        this.rightPageStack.getBasePage().left();
        this.continueOnRightPage(page);
    }

    /** As setRightPage, for a page that goes on with the entry of the one shown: the creation form of APT 1 keeps the ident typed (#720) */
    public continueOnRightPage(page: SixLineHalfPage): void {
        this.rightPageStack.setCurrentPage(page);
        this.rightTreeController.setPage(page);
        this.rerenderRightPage = true;
        this.checkIfSuperPageIsShown();
    }

    /**
     * Displays an overlay page like Duplicate Waypoint or DCT
     * @param page
     * @param parent If a parent is defined, then this page will be removed, if the parent is removed
     * @param side
     */
    public pushPage(page: SixLineHalfPage, parent: SixLineHalfPage, side: PageSide) {
        if (side == PageSide.RightPage) {
            this.pushRightPage(page, parent);
        } else {
            this.pushLeftPage(page, parent);
        }
    }

    /**
     * Displays an overlay page like Duplicate Waypoint or DCT
     * @param page
     * @param parent
     */
    public pushLeftPage(page: SixLineHalfPage, parent: SixLineHalfPage | null) {
        this.leftPageStack.push(page, parent);
        this.rerenderLeftPage = true;
        this.checkIfSuperPageIsShown();
    }

    /**
     * The FLR pages over the left page, opened by the FAILURES button of SET 10 (#458). Built here, as MainPage builds the
     * other pages that controls and pages open over the trees, so that no page or control imports another page (#557)
     */
    public openFailurePages(): void {
        this.pushLeftPage(new FlrPage(this.props), null);
    }

    /**
     * Pushes the waypoint page of the facility in props on the right, to approve it (3-14) or to ask before it is deleted
     * (5-20). The editors and list items call this, so that no control imports the page (#557)
     */
    public showWaypointConfirmation(props: WaypointConfirmProps, parent: SixLineHalfPage): void {
        if ("idx" in props) {
            delete props.idx; //Just to make sure, this does not get interpreted as ActiveWaypointPageProps
        }
        this.pushRightPage(new WaypointConfirmPage(props, parent), parent);
    }

    /**
     * #262: pushes the SUP page in its creation state on the right and returns it. WaypointEditor calls this, so that the
     * control does not import the page (#557)
     */
    public showWaypointCreation(props: PageProps, creation: SupCreation, parent: SixLineHalfPage): SupPage {
        const page = SupPage.createWaypointPage(props, creation);
        this.pushRightPage(page, parent);
        return page;
    }

    /**
     * True while the right page is a waypoint page pushed by {@link showWaypointConfirmation}
     */
    public isWaypointConfirmationShown(): boolean {
        return this.getRightPage() instanceof WaypointConfirmPage;
    }

    /**
     * Shows APT 7 or APT 8 of the airport on the right, on the page of the procedure type, to change the procedure FPL 0
     * holds (6-7, 6-21). FlightplanList calls this, so that the control imports no page (#557)
     */
    public openProcedurePage(facility: AirportFacility, type: KLNLegType): void {
        let page;
        //Should this be push?
        this.props.memory.aptPage.facility = facility;
        switch (type) {
            case KLNLegType.SID:
                page = new Apt7Page(this.props);
                page.setCurrentPage(0);
                this.setRightPage(page);
                break;
            case KLNLegType.STAR:
                page = new Apt7Page(this.props);
                page.setCurrentPage(1); //Will be clamped if too large
                this.setRightPage(page);
                break;
            case KLNLegType.APP:
                //Approach legs come only from APT 8 and ACT 8, so the unit has APT 8 in its tree here (3-49, #133)
                this.setRightPage(new Apt8Page(this.props));
                break;
            default:
                throw new Error(`Type ${type} not supported`)
        }
    }

    /**
     * Displays an overlay page like VNAV or Waypoint page
     * @param page
     * @param parent
     */
    public pushRightPage(page: SixLineHalfPage, parent: SixLineHalfPage | null) {
        this.rightPageStack.push(page, parent);
        this.rerenderRightPage = true;
        this.checkIfSuperPageIsShown();
    }

    public popLeftPage(): SixLineHalfPage {
        const oldPage = this.leftPageStack.pop();

        //#395: parentRemoved first, so that a flag already set by an earlier pop does not skip the children of this page
        this.rerenderRightPage = this.rightPageStack.parentRemoved(oldPage) || this.rerenderRightPage;

        this.rerenderLeftPage = true;
        this.checkIfSuperPageIsShown();
        return oldPage;
    }

    /**
     * True if the page is on the right stack, shown or covered by a page pushed on top of it (#262: the REF waypoint
     * page that a creation page pushes for approval)
     */
    public isInRightStack(page: SixLineHalfPage): boolean {
        return this.rightPageStack.contains(page);
    }

    /** True if the page is the page of the tree on the right, shown or covered */
    public isRightBasePage(page: SixLineHalfPage): boolean {
        return this.rightPageStack.isBasePage(page);
    }

    public popRightPage(): SixLineHalfPage {
        const oldPage = this.rightPageStack.pop();

        //#395: the same order as in popLeftPage
        this.rerenderLeftPage = this.leftPageStack.parentRemoved(oldPage) || this.rerenderLeftPage;

        this.rerenderRightPage = true;
        this.checkIfSuperPageIsShown();
        return oldPage;
    }

    public popPage(side: PageSide) {
        if (side == PageSide.RightPage) {
            this.popRightPage();
        } else {
            this.popLeftPage();
        }
    }


    public pushOverlayPage(page: SixLinePage | SevenLinePage) {
        this.overlayPageStack.push(page);
        this.rerenderOverlayPage = true;
    }

    public popOverlayPage(): SixLinePage | SevenLinePage {
        const oldPage = this.overlayPageStack.pop();

        this.rerenderOverlayPage = true;
        return oldPage;
    }

    private removeOverlayPage(type: typeof SuperNav1Page | typeof Set0Page): void {
        this.overlayPageStack.remove(type);
        this.rerenderOverlayPage = true;
    }

    onInteractionEvent(evt: string): boolean {
        this.tellViewedRightPage();
        const handled = this.dispatchEvent(evt);
        this.tellShownLeftPage();
        return handled;
    }

    /**
     * Tells the left page when it shows again, after the key that uncovered it has acted, so that the state it leaves the
     * cursor in counts: CRSR closes the MSG page and turns the cursor beneath on or off (the KLN 89 trainer, 2026-12-28;
     * the maintainer, 2026-12-28; #674). Called after every key, and in the display tick for the rest: an ENT that
     * closes its page only later, and a page change without a key
     */
    private tellShownLeftPage(): void {
        const shown = this.overlayPageStack.isShown() ? null : this.getLeftPage();
        if (shown !== this.shownLeftPage) {
            this.shownLeftPage = shown;
            shown?.shownAgain();
        }
    }

    /**
     * 3-12: a page type comes back on the page of it that was viewed last. A waypoint page shown for approval counts,
     * however the approval ends, and so does the page beneath once it shows again; one that a Direct To replaces with NAV 1
     * in the same key does not (the KLN 89 trainer, 2026-12-29; the maintainer, 2026-12-29; #692). Called before every key,
     * so that a knob counts from the page shown
     */
    private tellViewedRightPage(): void {
        const page = this.getRightPage();
        let viewed: SixLineHalfPage | null = null; //Another pushed page is no page of its type (NAV 4 beside the ALT page)
        if (page instanceof WaypointConfirmPage) {
            viewed = page.pageTreeController.currentPage;
        } else if (this.rightPageStack.isBasePageShown()) {
            viewed = page;
        }
        if (viewed !== this.viewedRightPage) {
            this.viewedRightPage = viewed;
            if (viewed !== null) {
                this.rightTreeController.pageViewed(viewed);
            }
        }
    }

    private dispatchEvent(evt: string): boolean {
        let leftPage: SixLineHalfPage;
        let rightPage: SixLineHalfPage;

        if (this.isMessagePageShown() && MSG_CLOSING_EVENTS.includes(evt)) {
            //#56, the KLN 89 trainer, 2026-10-09 (T3, T4): the knobs and CRSR close the MSG page and act on the page
            //beneath; CLR on it is ignored (#333)
            this.popOverlayPage();
            return this.onInteractionEvent(evt);
        }

        if (this.overlayPageStack.isShown()) {
            KeyboardService.routeKeyboardEvent(evt, this.getOverlayPage()!.lCursorController, this.getOverlayPage()!.rCursorController);
        } else {
            KeyboardService.routeKeyboardEvent(evt, this.getLeftPage().getCursorController(), this.getRightPage().getCursorController());
        }
        // noinspection FallThroughInSwitchStatementJS
        switch (evt) {
            case EVT_L_CURSOR:
                if (this.overlayPageStack.isShown()) {
                    return this.getOverlayPage()!.lCursorController.toggleCursor();
                }
                return this.getLeftPage().cursorPressed();
            case EVT_R_CURSOR:
                if (this.overlayPageStack.isShown()) {
                    const overlay = this.getOverlayPage()!;
                    return overlay instanceof SuperNav5Page ? overlay.menuPressed() : overlay.rCursorController.toggleCursor();
                }
                return this.getRightPage().cursorPressed();
            case EVT_L_OUTER_LEFT:
                if (this.overlayPageStack.isShown()) {
                    if (this.getOverlayPage()!.lCursorController.cursorActive) {
                        //#336: with the cursor on, a knob its field refuses does nothing (the KLN 89 trainer, 2026-10-09,
                        //T5, checked the inner knob on a prompt)
                        this.getOverlayPage()!.lCursorController.outerLeft();
                        return true;
                    } else if (this.isSuperPageShown()) {
                        this.leftTreeController.movePage(-1);
                    }
                    return true;
                }
                if (this.getLeftPage().getCursorController().cursorActive) {
                    return this.getLeftPage().getCursorController().outerLeft();
                } else if (this.leftPageStack.isBasePageShown()) {
                    this.leftTreeController.movePage(-1);
                } else {
                    //The KLN 89 trainer closes the page and then sends the event to the previos page, until it is handled
                    this.popLeftPage();
                    return this.onInteractionEvent(evt);
                }
                return true;
            case EVT_L_OUTER_RIGHT:
                if (this.overlayPageStack.isShown()) {
                    if (this.getOverlayPage()!.lCursorController.cursorActive) {
                        this.getOverlayPage()!.lCursorController.outerRight();
                        return true;
                    } else if (this.isSuperPageShown()) {
                        this.leftTreeController.movePage(1);
                    }
                    return true;
                }
                if (this.getLeftPage().getCursorController().cursorActive) {
                    return this.getLeftPage().getCursorController().outerRight();
                } else if (this.leftPageStack.isBasePageShown()) {
                    this.leftTreeController.movePage(1);
                } else {
                    //The KLN 89 trainer closes the page and then sends the event to the previos page, until it is handled
                    this.popLeftPage();
                    return this.onInteractionEvent(evt);
                }
                return true;
            case EVT_R_OUTER_LEFT:
                if (this.overlayPageStack.isShown()) {
                    if (this.getOverlayPage()!.rCursorController.cursorActive) {
                        this.getOverlayPage()!.rCursorController.outerLeft();
                        return true;
                    } else if (this.isSuperPageShown()) {
                        this.rightTreeController.movePage(-1);
                    }
                    return true;
                }
                if (this.getRightPage().getCursorController().cursorActive) {
                    return this.getRightPage().getCursorController().outerLeft();
                } else if (this.rightPageStack.isBasePageShown()) {
                    this.rightTreeController.movePage(-1);
                } else {
                    //The KLN 89 trainer closes the page and then sends the event to the previos page, until it is handled
                    this.popRightPage();
                    return this.onInteractionEvent(evt);
                }
                return true;
            case EVT_R_OUTER_RIGHT:
                if (this.overlayPageStack.isShown()) {
                    if (this.getOverlayPage()!.rCursorController.cursorActive) {
                        this.getOverlayPage()!.rCursorController.outerRight();
                        return true;
                    } else if (this.isSuperPageShown()) {
                        this.rightTreeController.movePage(1);
                    }
                    return true;
                }
                if (this.getRightPage().getCursorController().cursorActive) {
                    return this.getRightPage().getCursorController().outerRight();
                } else if (this.rightPageStack.isBasePageShown()) {
                    this.rightTreeController.movePage(1);
                } else {
                    //The KLN 89 trainer closes the page and then sends the event to the previos page, until it is handled
                    this.popRightPage();
                    return this.onInteractionEvent(evt);
                }
                return true;
            case EVT_L_INNER_LEFT:
                if (this.overlayPageStack.isShown()) {
                    if (this.getOverlayPage()!.lCursorController.cursorActive) {
                        //#336: with the cursor on, a knob its field refuses does nothing (the KLN 89 trainer, 2026-10-09,
                        //T5, checked the inner knob on a prompt)
                        this.getOverlayPage()!.lCursorController.innerLeft();
                        return true;
                    } else if (this.isSuperPageShown()) {
                        this.leftTreeController.moveSubpage(-1);
                    }
                    return true;
                }
                leftPage = this.getLeftPage();
                if (leftPage.getCursorController().cursorActive) {
                    return leftPage.getCursorController().innerLeft();
                } else if (isCustomPageTreeController(leftPage)) {
                    leftPage.pageTreeController.moveSubpage(-1);
                } else if (this.leftPageStack.isBasePageShown()) {
                    this.leftTreeController.moveSubpage(-1);
                } else {
                    //The KLN 89 trainer closes the page and then sends the event to the previos page, until it is handled
                    this.popLeftPage();
                    return this.onInteractionEvent(evt);
                }
                return true;
            case EVT_L_INNER_RIGHT:
                if (this.overlayPageStack.isShown()) {
                    if (this.getOverlayPage()!.lCursorController.cursorActive) {
                        this.getOverlayPage()!.lCursorController.innerRight();
                        return true;
                    } else if (this.isSuperPageShown()) {
                        this.leftTreeController.moveSubpage(1);
                    }
                    return true;
                }
                leftPage = this.getLeftPage();
                if (leftPage.getCursorController().cursorActive) {
                    return leftPage.getCursorController().innerRight();
                } else if (isCustomPageTreeController(leftPage)) {
                    leftPage.pageTreeController.moveSubpage(1);
                } else if (this.leftPageStack.isBasePageShown()) {
                    this.leftTreeController.moveSubpage(1);
                } else {
                    //The KLN 89 trainer closes the page and then sends the event to the previos page, until it is handled
                    this.popLeftPage();
                    return this.onInteractionEvent(evt);
                }
                return true;
            case EVT_R_SCAN: {
                //#394: Super NAV 5 closes its menu when the knob is pulled. A covered one looks at the knob when it shows again
                const overlay = this.getOverlayPage();
                if (overlay instanceof SuperNav5Page) {
                    overlay.followKnob();
                    return true;
                }
                return false;
            }
            case EVT_R_SCAN_LEFT:
                //#394: with an overlay shown, its own right cursor decides
                if (!this.isRightCursorActive()) {
                    if (this.overlayPageStack.isShown()) {
                        return this.getOverlayPage()!.scanLeft();
                    }
                    return this.getRightPage().scanLeft();
                }
            //Falltrough! Based on the KLN 89 trainer it behaves like EVT_R_INNER_LEFT when the cursor is active
            case EVT_R_INNER_LEFT:
                if (this.overlayPageStack.isShown()) {
                    if (this.getOverlayPage()!.rCursorController.cursorActive) {
                        this.getOverlayPage()!.rCursorController.innerLeft();
                        return true;
                    } else if (this.isSuperPageShown()) {
                        this.rightTreeController.moveSubpage(-1);
                    }
                    return true;
                }
                rightPage = this.getRightPage();
                if (rightPage.getCursorController().cursorActive) {
                    return rightPage.getCursorController().innerLeft();
                } else if (isCustomPageTreeController(rightPage)) {
                    rightPage.pageTreeController.moveSubpage(-1);
                } else if (this.rightPageStack.isBasePageShown()) {
                    this.rightTreeController.moveSubpage(-1);
                } else {
                    //The KLN 89 trainer closes the page and then sends the event to the previos page, until it is handled
                    this.popRightPage();
                    return this.onInteractionEvent(evt);
                }
                return true;
            case EVT_R_SCAN_RIGHT:
                //#394: with an overlay shown, its own right cursor decides
                if (!this.isRightCursorActive()) {
                    if (this.overlayPageStack.isShown()) {
                        return this.getOverlayPage()!.scanRight();
                    }
                    return this.getRightPage().scanRight();
                }
            //Falltrough! Based on the KLN 89 trainer it behaves like EVT_R_INNER_LEFT when the cursor is active
            case EVT_R_INNER_RIGHT:
                if (this.overlayPageStack.isShown()) {
                    if (this.getOverlayPage()!.rCursorController.cursorActive) {
                        this.getOverlayPage()!.rCursorController.innerRight();
                        return true;
                    } else if (this.isSuperPageShown()) {
                        this.rightTreeController.moveSubpage(1);
                    }
                    return true;
                }
                rightPage = this.getRightPage();
                if (rightPage.getCursorController().cursorActive) {
                    return rightPage.getCursorController().innerRight();
                } else if (isCustomPageTreeController(rightPage)) {
                    rightPage.pageTreeController.moveSubpage(1);
                } else if (this.rightPageStack.isBasePageShown()) {
                    this.rightTreeController.moveSubpage(1);
                } else {
                    //The KLN 89 trainer closes the page and then sends the event to the previos page, until it is handled
                    this.popRightPage();
                    return this.onInteractionEvent(evt);
                }
                return true;
            case EVT_ENT:
                if (this.overlayPageStack.isShown()) {
                    return this.getOverlayPage()!.enter();
                }
                reportErrors(this.handleEnter(), this.props.bus);
                return true;
            case EVT_CLR:
                if (this.overlayPageStack.isShown()) {
                    return this.getOverlayPage()!.clear();
                }
                //#307: as with ENT, a side with an open entry takes CLR first, so a page that answers CLR on the
                //other side (FPL with its cursor off asks DELETE FPL?, 4-5) does not take it away
                if (!this.getLeftPage().hasOpenEntry() && this.getRightPage().hasOpenEntry()) {
                    return this.getRightPage().clear() || this.getLeftPage().clear();
                }
                return this.getLeftPage().clear() || this.getRightPage().clear();
            case EVT_MSG:
                if (this.getOverlayPage() instanceof MessagePage) {
                    return this.getOverlayPage()!.msg();
                } else {
                    this.endShownEntry();
                    this.dropRightLookUp();
                    this.dropDirectToPage();
                    this.closeLeftEntry();
                    this.getLeftPage().covered();
                    this.pushOverlayPage(new MessagePage(this.props));
                    return true;
                }
            case EVT_DCT:
                if (this.isMessagePageShown()) {
                    //3-27 (3-39, 3-55 for ALT) and the KLN 89 trainer, 2026-10-09 (T1, T2): the key closes the MSG page
                    //and its page shows at once (#335)
                    this.popOverlayPage();
                }
                leftPage = this.getLeftPage();
                if (leftPage instanceof DirectToPage) {
                    leftPage.directToPressed(); //The page's own key, also during an approval (5-37)
                } else {
                    if (this.endShownEntry() && this.getLeftPage() instanceof DirectToPage) {
                        this.popLeftPage(); //The page of the entry that ended goes too: a new one offers its default (#694)
                    }
                    this.dropRightLookUp();
                    const overlay = this.getOverlayPage(); //Before the new page, which may cover it at once with the waypoint to approve
                    if (overlay instanceof SuperNav5Page) {
                        overlay.endDeclutter();
                    }
                    //The question of OTH 3 shows its waypoint on the right, which the new page offers (3-28), so the offer is taken
                    //before the question goes. A typed entry goes first: then the waypoint under the cursor is offered
                    const shownOffer = this.isWaypointConfirmationShown() ? DirectToPage.offer(this.props) : undefined;
                    this.closeLeftEntry();
                    this.getLeftPage().covered();
                    this.pushLeftPage(new DirectToPage(this.props, shownOffer), null);
                }
                return true;
            case EVT_ALT:
                if (this.isMessagePageShown()) {
                    //3-27 (3-39, 3-55 for ALT) and the KLN 89 trainer, 2026-10-09 (T1, T2): the key closes the MSG page
                    //and its page shows at once (#335)
                    this.popOverlayPage();
                }
                leftPage = this.getLeftPage();
                if (this.endShownEntry()) {
                    if (leftPage instanceof AltPage && this.getLeftPage() !== leftPage) {
                        return true; //Closed with the entry on NAV 4 beside it
                    }
                    leftPage = this.getLeftPage();
                }
                this.dropRightLookUp(); //On NAV 4 beside the ALT page too, which goes with it
                if (leftPage instanceof AltPage) {
                    this.popLeftPage();
                } else {
                    if (this.dropDirectToPage() && this.getLeftPage() instanceof AltPage) {
                        this.popLeftPage(); //D-> was pressed on the ALT page: it goes as well, and ALT opens it anew
                    }
                    this.closeLeftEntry();
                    this.getLeftPage().covered();
                    const altPage = new AltPage(this.props);
                    this.pushLeftPage(altPage, null);
                    const page = new Nav4RightPage(this.props);
                    page.getCursorController().setCursorActive(true);
                    this.pushRightPage(page, altPage);
                }
                return true;
            case EVT_APPR_ARM:
                //Real unit: P901 pin 30 APPROACH ARM SELECT, a momentary ground from the GPS APR switch arms or disarms
                //the approach. A real unit has it only with that switch installed
                //(Input.ExternalSwitches.AppArmSwitchInstalled); otherwise the pin is strapped at power-up (Installation
                //manual 2-6, figure 2-17 sheet 8 on 2-57)
                this.props.modeController.armApproachPressed();
                return true;
        }
        return false;
    }

    /**
     * MSG, ALT and D-> end an entry whose approval or Duplicate Waypoint page shows, before they act: the field gets its old
     * value back, its cursor stays. The waypoint page of an approval stays on the right as a normal page of its type, which
     * shows the waypoint from now on; the Duplicate Waypoint page goes. The waypoint the Direct To page offers by itself is
     * no entry, so its approval stays, and D-> on the Direct To page is that page's own key. The approval of a reference
     * waypoint (5-21) stays too: the unit computed it, and the KLN 89 has no REF page to ask. The guide is silent;
     * the KLN 89 trainer, 2026-12-29, and the maintainer, 2026-12-29 (#694)
     * @returns whether there was such an entry
     */
    private endShownEntry(): boolean {
        if (this.getLeftPage() instanceof DuplicateWaypointPage) {
            this.popLeftPage();
            this.getLeftPage().getCursorController().dropOpenEntry();
            return true;
        }
        const rightPage = this.getRightPage();
        if (rightPage instanceof DuplicateWaypointPage) {
            this.popRightPage();
            this.getRightPage().getCursorController().dropOpenEntry();
            return true;
        }
        if (!(rightPage instanceof WaypointConfirmPage) || !rightPage.endsByKey()) {
            return false;
        }
        if (this.isApprovalKept()) {
            return false;
        }
        const leftPage = this.getLeftPage();
        if (leftPage instanceof AltPage) {
            this.popRightPage();
            this.popLeftPage(); //The field is on NAV 4 beside it, and the two pages close together
            if (this.getRightPage() instanceof WaypointConfirmPage) {
                //ALT leaves only the approvals that stay. The one beneath shows again and has
                //its ENT on the left, so the waypoint page of the entry has no place, and its waypoint is dropped with it
                return true;
            }
        } else if (!rightPage.isForRightBasePage()) {
            leftPage.getCursorController().dropOpenEntry();
        }
        const shown = rightPage.takeShownPage();
        const subPage = shown.currentPage;
        while (!this.rightPageStack.isBasePageShown()) {
            this.popRightPage();
        }
        const page = new (shown.constructor as new (props: PageProps) => SixLineHalfPage)(this.props);
        this.setRightPage(page);
        page.setCurrentPage(subPage);
        return true;
    }

    /**
     * MSG, ALT and D-> close what is open in the field under the cursor of the left page, which keeps its cursor: a half-typed
     * waypoint or value gets its old value back, and the DEL question of a waypoint goes. The guide is silent; the KLN 89
     * trainer, 2026-12-28 and 2026-12-31, which this unit follows (the maintainer, 2027-01-01; #747, #750).
     * The question of a deletion on OTH 3 goes with its waypoint page on the right (#752). A reference waypoint that
     * waits for its approval is no open entry, and stays. So does an ident whose waypoint is being created on the right: dropping
     * it would close the creation page
     */
    private closeLeftEntry(): void {
        const cursorController = this.getLeftPage().getCursorController();
        if (!cursorController.getCurrentFocusedField()?.isWaitingForCreation?.()) {
            cursorController.dropOpenEntry();
        }
    }

    /**
     * MSG, ALT and D-> end an entry of the right page whose ident is still looked up, as they end one whose approval shows
     * (endShownEntry, #694): otherwise the approval would come up later, over whatever shows then (#697). The field gets its old
     * value back. An ident that is still being typed there stays open. On the left closeLeftEntry does it
     */
    private dropRightLookUp(): void {
        const cursorController = this.getRightPage().getCursorController();
        if (cursorController.getCurrentFocusedField()?.isLookingUp?.()) {
            cursorController.dropOpenEntry();
        }
    }

    /**
     * MSG and ALT drop the Direct To page with its offer or its entry, and the page beneath shows afterwards as it was. 3-28 is
     * silent; the KLN 89 trainer, 2026-12-06 and 2026-12-31, which this unit follows (the maintainer, 2027-01-01; #751). With the
     * page's cursor off ALT does nothing in the trainer, which is taken for a defect (#718): here both keys drop it. The page stays while its waypoint is being created: dropping it would close the creation page
     * @returns whether the page was dropped
     */
    private dropDirectToPage(): boolean {
        const leftPage = this.getLeftPage();
        if (!(leftPage instanceof DirectToPage) || leftPage.isCreatingWaypoint()) {
            return false;
        }
        leftPage.getCursorController().setCursorActive(false); //Closes an entry: a look-up still running drops its answer
        this.popLeftPage();
        return true;
    }

    /** Whether the left page waits for an approval that endShownEntry leaves */
    private isApprovalKept(): boolean {
        const leftPage = this.getLeftPage();
        return (leftPage instanceof DirectToPage && leftPage.isDefaultOffered()) || (leftPage instanceof FplPage && leftPage.isRefApprovalWaiting());
    }

    leftPageName(): string {
        if (this.overlayPageStack.isShown()) {
            const page = this.getOverlayPage()!;
            return page instanceof SixLinePage ? page.name : "     ";
        }
        let name = this.getLeftPage().name;
        if (this.getLeftPage().numPages > 1) {
            name = `${name.substring(0, 3)}+${name.substring(4, 5)}`;
        }
        return name;
    }

    rightPageName(): string {
        if (this.overlayPageStack.isShown()) {
            const page = this.getOverlayPage()!;
            return page instanceof SixLinePage ? page.name : "     ";
        }
        let name = this.getRightPage().name;
        if (this.getRightPage().numPages > 1) {
            name = `${name.substring(0, 3)}+${name.substring(4, 5)}`;
        }
        return name;
    }

    isEnterAccepted(): boolean {
        if (this.overlayPageStack.isShown()) {
            return this.getOverlayPage()!.isEnterAccepted();
        }
        return this.getLeftPage().isEnterAccepted() || this.getRightPage().isEnterAccepted();
    }

    isLeftCursorActive(): boolean {
        if (this.overlayPageStack.isShown()) {
            return this.getOverlayPage()!.lCursorController.cursorActive;
        }
        return this.getLeftPage().getCursorController().cursorActive;
    }

    isRightCursorActive(): boolean {
        if (this.overlayPageStack.isShown()) {
            return this.getOverlayPage()!.rCursorController.cursorActive;
        }
        return this.getRightPage().getCursorController().cursorActive;
    }

    tick(blink: boolean): void {
        this.tellShownLeftPage();

        if (this.rerenderOverlayPage) {
            this.overlayRef.instance.innerHTML = "";
            if (this.overlayPageStack.isShown()) {
                FSComponent.render(this.getOverlayPage()!.render()!, this.overlayRef.instance);
                this.leftRef.instance.classList.add("d-none");
                this.rightRef.instance.classList.add("d-none");
                this.overlayRef.instance.classList.remove("d-none");
                this.statusLine.isVisible = !(this.getOverlayPage() instanceof SevenLinePage);
            } else {
                this.leftRef.instance.classList.remove("d-none");
                this.rightRef.instance.classList.remove("d-none");
                this.overlayRef.instance.classList.add("d-none");
                this.statusLine.isVisible = true;
            }
            this.rerenderOverlayPage = false;
        }

        const leftPage = this.getLeftPage();
        const rightPage = this.getRightPage();

        if (this.rerenderLeftPage) {
            this.leftRef.instance.innerHTML = "";
            FSComponent.render(leftPage.render(), this.leftRef.instance);
            this.rerenderLeftPage = false;
        }
        if (this.rerenderRightPage) {
            this.rightRef.instance.innerHTML = "";
            FSComponent.render(rightPage.render(), this.rightRef.instance);
            this.rerenderRightPage = false;
        }

        //We direct the ticks ourself
        this.statusLine.tick(blink);
        this.statusLine.children.walk((el) => el.tick(blink));

        if (this.overlayPageStack.isShown()) {
            this.getOverlayPage()!.tick(blink);
            this.getOverlayPage()!.children.walk((el) => el.tick(blink));
        } else {
            leftPage.tick(blink);
            leftPage.children.walk((el) => el.tick(blink));
            rightPage.tick(blink);
            rightPage.children.walk((el) => el.tick(blink));
        }
    }

    public isMessagePageShown(): boolean {
        return this.overlayPageStack.isShown() && this.getOverlayPage() instanceof MessagePage;
    }

    private checkIfSuperPageIsShown() {
        const showSuperNav1 = this.getLeftPage() instanceof Nav1Page && this.getRightPage() instanceof Nav1Page;
        const superNav1Shown = this.overlayPageStack.contains(SuperNav1Page);
        if (showSuperNav1 && !superNav1Shown) {
            this.pushOverlayPage(new SuperNav1Page(this.props));
        } else if (!showSuperNav1 && superNav1Shown) {
            this.removeOverlayPage(SuperNav1Page);
        }
        this.updateSuperNav5();

        const showSet0 = this.getLeftPage() instanceof Set0DummyPage;
        const set0Shown = this.overlayPageStack.contains(Set0Page);
        if (showSet0 && !set0Shown) {
            this.pushOverlayPage(new Set0Page(this.props));
        } else if (!showSet0 && set0Shown) {
            this.removeOverlayPage(Set0Page);
        }


    }

    /** Shows Super NAV 5 with NAV 5 on both sides, hides it while a page is pushed over a side, and ends it when a side leaves NAV 5 */
    private updateSuperNav5(): void {
        const shown = this.getLeftPage() instanceof Nav5Page && this.getRightPage() instanceof Nav5Page;
        const inStack = this.overlayPageStack.contains(SuperNav5Page);
        if (shown && !inStack) {
            this.superNav5 ??= new SuperNav5Page(this.props);
            this.superNav5.followKnob();
            this.pushOverlayPage(this.superNav5);
        } else if (!shown && inStack) {
            this.overlayPageStack.take(SuperNav5Page);
            this.rerenderOverlayPage = true;
        }
        if (!(this.leftPageStack.getBasePage() instanceof Nav5Page && this.rightPageStack.getBasePage() instanceof Nav5Page)) {
            this.superNav5?.destroy(); //#96
            this.superNav5 = null;
        }
    }

    private isSuperPageShown() {
        const overlayPage = this.getOverlayPage();
        return overlayPage instanceof SuperNav1Page || overlayPage instanceof SuperNav5Page || overlayPage instanceof Set0Page;
    }

    private async handleEnter(): Promise<boolean> {
        if (this.getLeftPage().isEnterAccepted()) { //If right requires confirmation, then it has priority
            return await this.getLeftPage().enter() != EnterResult.Not_Handled;
        } else if (this.getRightPage().isEnterAccepted()) { //If right requires confirmation, then it has priority
            return await this.getRightPage().enter() != EnterResult.Not_Handled;
        }


        //Otherwise, we see if left does something
        if (await this.getLeftPage().enter() != EnterResult.Not_Handled) {
            return true;
        }

        //Next right
        return await this.getRightPage().enter() != EnterResult.Not_Handled;
    }

    public override destroy(): void {
        //#96 power off
        this.leftPageStack.destroyAll();
        this.rightPageStack.destroyAll();
        this.overlayPageStack.take(SuperNav5Page); //Destroyed below, whether it shows or is covered
        this.overlayPageStack.destroyAll();
        this.superNav5?.destroy();
        this.superNav5 = null;
        this.statusLine.destroy();
        super.destroy();
    }

    public hasStatusline(): boolean {
        const overlayPage = this.getOverlayPage();
        return !(overlayPage instanceof SuperNav5Page);
    }
}
