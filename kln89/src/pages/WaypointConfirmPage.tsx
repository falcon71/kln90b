import {
    AirportFacility,
    Facility,
    FSComponent,
    IntersectionFacility,
    NdbFacility,
    UserFacility,
    NodeReference,
    VNode,
    VorFacility,
} from "@microsoft/msfs-sdk";
import {TickController} from "@klncore/TickController";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {EnterResult, NO_CURSOR_CONTROLLER} from "./CursorController";
import {Vor1Page, Vor2Page} from "./VorPage";
import {Ndb1Page, Ndb2Page} from "./NdbPage";
import {Int1Page, Int2Page} from "./IntPage";
import {Apt1Page, Apt2Page, Apt3Page, Apt4Page, Apt5Page, Apt6Page} from "./AptPage";
import {Apt7Page} from "./Apt7Page";
import {Apt8Page} from "./Apt8Page";
import {WaypointPage} from "./WaypointPage";
import {Usr1Page, Usr2Page, Usr3Page} from "./UsrPage";
import {PageType} from "../Screen";
import {waypointTypeOfIcao} from "../data/navdata/WaypointTypes";
import type {MainPage} from "./MainPage";

/** The entry whose waypoint the approval shows: the outer knob and CRSR close it (WaypointEditor is one) */
export interface ApprovalEntry {
    /** Closes the entry with its old value */
    cancel(): void;
}

/** What the approval tells the field whose entry it shows */
export interface ApprovalResult {
    /** ENT: the pilot approved the waypoint */
    approved(): void;

    /** CLR: the pilot dropped it */
    cleared(): void;
}

/** Builds one page of the waypoint's type, showing the waypoint outside the type's state */
type View = (props: PageProps) => FourLinePage;

/**
 * The pages of the waypoint's type, page 1 first; none for a facility the unit has no page type for. An airport shows
 * the APT pages the unit has (the KLN 89 trainer, 2026-12-29, #691). A user waypoint shows on USR 1 to USR 3, never on
 * USR 0 (spec of session 6, section 8). A user waypoint made as a VOR is a user waypoint (WaypointTypes)
 * @param facility the waypoint
 * @param approaches whether the unit has APT 8 (Apt8Page.isBuilt)
 */
function viewsOf(facility: Facility, approaches: boolean): readonly View[] {
    switch (waypointTypeOfIcao(facility.icaoStruct)) {
        case 'VOR':
            return [props => new Vor1Page(props, facility as VorFacility), props => new Vor2Page(props, facility as VorFacility)];
        case 'NDB':
            return [props => new Ndb1Page(props, facility as NdbFacility), props => new Ndb2Page(props, facility as NdbFacility)];
        case 'INT':
            return [props => new Int1Page(props, facility as IntersectionFacility), props => new Int2Page(props, facility as IntersectionFacility)];
        case 'APT':
            return [Apt1Page, Apt2Page, Apt3Page, Apt4Page, Apt5Page, Apt6Page, Apt7Page, ...(approaches ? [Apt8Page] : [])]
                .map(type => (props: PageProps) => new type(props, facility as AirportFacility));
        case 'USR':
            return [Usr1Page, Usr2Page, Usr3Page].map(type => (props: PageProps) => new type(props, facility as UserFacility));
        default:
            return [];
    }
}

/**
 * The approval of a waypoint that an untyped ident field found (SET 1, `Ref` of INT 2; 3-19; spec of session 4, section
 * 7; the KLN 89 trainer, 2026-12-05). Pushed on the page stack, it shows page 1 of the waypoint's type for that
 * waypoint, whatever page the type was last on, and leaves the type's own waypoint alone: the type's page keeps what it
 * showed (a call, spec section 11). The page shown is the page of the type built with the waypoint
 * (WaypointPage's approval), so the page id is that page's own and the page bar stands under its type; its ident is in
 * reverse video over the type's whole ident field and flashes as a block, and the Ent prompt flashes. The cursor is off.
 *
 * - ENT approves: the page pops, and the field gets the waypoint.
 * - CLR pops; the field closes with its old value and keeps the cursor.
 * - The inner knob turns through the pages of the type and the sub-pages of each (APT 4, APT 5, APT 7), and wraps, as
 *   the page tree does (PageTreeController.moveSubpage): counter-clockwise a page is entered on its last sub-page. The
 *   approval stays (the KLN 89 trainer, 2026-12-29, #638).
 * - The outer knob ends the approval and the entry, and shows the next page type counted from the approval's type, with
 *   the cursor off. CRSR ends both and leaves the unit on the page shown, on the same sub-page (the trainer, 2026-12-29),
 *   now as the page of the tree, with the cursor on as CRSR turns it on there: on its ident, on APT 7 and APT 8 on the
 *   first procedure and with their `D Base` / `Expire` (the trainer, 2026-12-29, #691). Both make the waypoint its
 *   type's current one.
 * - NRST, MSG, ALT and D-> end both as CRSR does, but with the cursor off, before they act: the waypoint page is what
 *   shows beneath the page they open (endEntry; the trainer, 2026-12-29, #694). OBS leaves the approval as it is.
 * - The pulled inner knob does nothing.
 *
 * However it ends, the type comes back on the page the approval was on, with its own waypoint after ENT and CLR
 * (viewedPage; the trainer, 2026-12-29, #692).
 *
 * A user waypoint shows on USR 1 to USR 3 like the other types, and ENT on any of them approves it.
 */
export class WaypointConfirmPage extends FourLinePage {
    readonly cursorController = NO_CURSOR_CONTROLLER;
    private readonly views: readonly View[];
    private viewIndex = 0;
    private view: FourLinePage;
    /** Whether the next display tick draws a page of the type that the inner knob chose */
    private rerender = false;
    private readonly containerRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();

    /** Whether the unit has a page that can show the facility for its approval */
    public static canShow(facility: Facility): boolean {
        //APT 8 is never an airport's only page
        return viewsOf(facility, false).length > 0;
    }

    /**
     * @param props the services
     * @param mainPage the page that shows this one
     * @param facility the waypoint to approve
     * @param editor the entry, which the outer knob and CRSR close
     * @param result told when ENT approves the waypoint or CLR drops it, after the page has popped itself
     * @throws Error for a facility the unit has no page for (canShow)
     */
    constructor(props: PageProps,
                private readonly mainPage: MainPage,
                facility: Facility,
                private readonly editor: ApprovalEntry,
                private readonly result: ApprovalResult) {
        super(props);
        this.views = viewsOf(facility, Apt8Page.isBuilt(props));
        if (this.views.length === 0) {
            throw new Error('WaypointConfirmPage: no page shows the facility');
        }
        this.view = this.views[0](props);
        //The page id shows the + of a page with several sub-pages (APT 4, APT 5, APT 7).
        //Forwarded on the instance: FourLinePage declares numPages as a field, which the base's constructor sets as an own
        //property, so a getter of this class would be shadowed by it (and TypeScript refuses an accessor over a property)
        Object.defineProperty(this, 'numPages', {get: () => this.view.numPages, set: () => undefined});
    }

    /**
     * No stop at the mode field of the frame: the outer knob leaves the page (the KLN 89 trainer, 2026-12-08; design of
     * session 13, section 8.2). Its cursor is off, and it keeps the shared NO_CURSOR_CONTROLLER
     */
    public override hasModeStop(): boolean {
        return false;
    }

    /** The page of the type shown: the type comes back on it, however the approval ends (the trainer, 2026-12-29, #692) */
    public override viewedPage(): FourLinePage {
        return this.view;
    }

    /** The type of the page shown, for the page id and the page bar */
    get pageType(): PageType | null {
        return this.view.pageType;
    }

    get pageNumber(): number | null {
        return this.view.pageNumber;
    }

    /** The elements of the page shown, which MainPage ticks */
    get children(): UIElementChildren<any> {
        return this.view.children;
    }

    render(): VNode {
        return (<div ref={this.containerRef}>{this.view.render()}</div>);
    }

    override tick(blink: boolean): void {
        if (this.rerender && TickController.checkRef(this.containerRef)) {
            this.containerRef.instance.innerHTML = '';
            FSComponent.render(this.view.render(), this.containerRef.instance);
            this.rerender = false;
        }
        this.view.tick(blink);
    }

    /**
     * The page shown draws the arrow when the waypoint approved is the active one, so the status column shows the
     * groundspeed in row 1 as it does over that page in the tree (a call: no trainer reading covers the approval of the
     * active waypoint). shownWaypoint stays null: the Direct To page takes its default only from a page of the tree
     */
    public override showsActiveWaypoint(): boolean {
        return this.view.showsActiveWaypoint();
    }

    /** The entry of the field waits for the approval: keyboard mode stays on, and its Enter approves */
    public override continuesEntry(): boolean {
        return true;
    }

    /** The Ent prompt flashes while the approval shows */
    public override isEnterAccepted(): boolean {
        return true;
    }

    public override enter(): Promise<EnterResult> {
        this.mainPage.popPage(this);
        this.result.approved();
        return Promise.resolve(EnterResult.Handled_Keep_Focus);
    }

    public override clear(): boolean {
        this.mainPage.popPage(this);
        this.result.cleared();
        return true;
    }

    public override innerLeft(): boolean {
        return this.turn(-1);
    }

    public override innerRight(): boolean {
        return this.turn(1);
    }

    /** The next sub-page of the page shown, or past its last one the type's next page, from the next display tick */
    private turn(direction: -1 | 1): boolean {
        const subPage = this.view.currentPage + direction;
        if (subPage >= 0 && subPage < this.view.numPages) {
            this.view.setCurrentPage(subPage);
        } else if (this.views.length > 1) {
            this.view.destroy();
            this.viewIndex = (this.viewIndex + direction + this.views.length) % this.views.length;
            this.view = this.views[this.viewIndex](this.props);
            if (direction < 0) {
                this.view.showLastPage();
            }
            this.rerender = true;
            this.mainPage.pageViewed();
        }
        return true;
    }

    public override outerLeft(): boolean {
        return this.leaveType(-1);
    }

    public override outerRight(): boolean {
        return this.leaveType(1);
    }

    private leaveType(direction: -1 | 1): boolean {
        this.end();
        //Closes this page, and the page it was pushed over
        this.mainPage.movePageTypeFrom(this.view, direction);
        return true;
    }

    public override cursorPressed(): boolean {
        const page = this.becomeTreePage();
        if (page instanceof WaypointPage) {
            page.cursorPressed();
        }
        return true;
    }

    public override endEntry(): void {
        this.becomeTreePage();
    }

    /** Ends the approval and the entry, and the page shown stays as the page of the tree, on its sub-page, the cursor off */
    private becomeTreePage(): FourLinePage {
        this.end();
        const page = new (this.view.constructor as new (props: PageProps) => FourLinePage)(this.props);
        page.setCurrentPage(this.view.currentPage);
        //Closes this page, and the page it was pushed over
        this.mainPage.setPage(page);
        return page;
    }

    /** Ends the approval and the entry, and makes the waypoint its type's current one */
    private end(): void {
        this.editor.cancel();
        if (this.view instanceof WaypointPage) {
            this.view.makeCurrent();
        }
    }

    public override scanLeft(): boolean {
        return true;
    }

    public override scanRight(): boolean {
        return true;
    }

    public override destroy(): void {
        this.view.destroy();
        super.destroy();
    }
}
