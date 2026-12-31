import {Facility, FacilityType, FSComponent, ICAO, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {NO_CHILDREN, PageProps, UIElementChildren} from "./Page";
import {CoverKind, FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {ActContext} from "./WaypointPage";
import {UsrPageState} from "../data/VolatileMemory";
import {Apt1Page, Apt2Page, Apt3Page, Apt4Page, Apt5Page, Apt6Page} from "./AptPage";
import {Apt7Page} from "./Apt7Page";
import {Apt8Page} from "./Apt8Page";
import {Vor1Page, Vor2Page} from "./VorPage";
import {Ndb1Page, Ndb2Page} from "./NdbPage";
import {Int1Page, Int2Page} from "./IntPage";
import {Usr1Page, Usr2Page, Usr3Page} from "./UsrPage";
import {PAGE_COLUMNS} from "../Screen";
import {TickController} from "@klncore/TickController";
import {ModeField} from "../controls/ModeField";
import {KLNFlightplanLeg, KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {approachSuffix} from "../data/navdata/ApproachTexts";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";

/** A waypoint ACT can show: a waypoint of FPL 0 with its index, or the Direct To target outside the plan (fplIdx null) */
interface ActEntry {
    facility: Facility;
    fplIdx: number | null;
}

/** Builds one page of a waypoint type as an ACT page */
type ActPageBuilder = (props: PageProps, act: ActContext) => FourLinePage;

const APT_PAGES: readonly ActPageBuilder[] = [
    (props, act) => new Apt1Page(props, null, act),
    (props, act) => new Apt2Page(props, null, act),
    (props, act) => new Apt3Page(props, null, act),
    (props, act) => new Apt4Page(props, null, act),
    (props, act) => new Apt5Page(props, null, act),
    (props, act) => new Apt6Page(props, null, act),
    (props, act) => new Apt7Page(props, null, act),
];
/** An airport's pages on a unit approved for approaches: ACT 8 after them (design of session 18, section 6.1) */
const APT_PAGES_WITH_APPROACHES: readonly ActPageBuilder[] = [
    ...APT_PAGES,
    (props, act) => new Apt8Page(props, null, act),
];
const VOR_PAGES: readonly ActPageBuilder[] = [
    (props, act) => new Vor1Page(props, null, act),
    (props, act) => new Vor2Page(props, null, act),
];
const NDB_PAGES: readonly ActPageBuilder[] = [
    (props, act) => new Ndb1Page(props, null, act),
    (props, act) => new Ndb2Page(props, null, act),
];
const INT_PAGES: readonly ActPageBuilder[] = [
    (props, act) => new Int1Page(props, null, act),
    (props, act) => new Int2Page(props, null, act),
];
const USR_PAGES: readonly ActPageBuilder[] = [
    (props, act) => new Usr1Page(props, null, null, act),
    (props, act) => new Usr2Page(props, null, null, act),
    (props, act) => new Usr3Page(props, null, null, act),
];

/** The pages of the waypoint's type, in the order of the type's own pages; an airport's by the unit's approval */
function pagesOf(props: PageProps, facility: Facility): readonly ActPageBuilder[] {
    switch (ICAO.getFacilityTypeFromValue(facility.icaoStruct)) {
        case FacilityType.Airport:
            return Apt8Page.isBuilt(props) ? APT_PAGES_WITH_APPROACHES : APT_PAGES;
        case FacilityType.VOR:
            return VOR_PAGES;
        case FacilityType.NDB:
            return NDB_PAGES;
        case FacilityType.USR:
            return USR_PAGES;
        default:
            //Intersections, and the runway fixes of a plan's procedures
            return INT_PAGES;
    }
}

/**
 * The suffix of the FPL 0 leg on an ACT page's row 0: an approach waypoint's (the trainer, 2026-12-10, report follow-up
 * B), else empty, also for a Direct To target outside the plan (no leg)
 */
function actSuffix(leg: KLNFlightplanLeg | undefined): string {
    return leg !== undefined && leg.type === KLNLegType.APP ? approachSuffix(leg.fixType) : '';
}

/** A text centered in a row of the page area, the odd blank on the right */
function centered(text: string): string {
    const left = Math.floor((PAGE_COLUMNS - text.length) / 2);
    return ' '.repeat(left) + text + ' '.repeat(PAGE_COLUMNS - left - text.length);
}

/**
 * The rows with nothing active (#293: a text and no message). The guide shows no figure of it (4-11), so the text is a
 * call of the plan of session 10
 */
const NO_ACTIVE_ROWS = [' '.repeat(PAGE_COLUMNS), centered('No Active'), centered('Waypoint'), ' '.repeat(PAGE_COLUMNS)];

/**
 * The page type ACT (KLN 89 4-11, figures 4-38 to 4-41; design of session 10, section 9): the pages of the active
 * waypoint's type, ACT 1 to ACT n, in the order of the type's own pages (an airport's with ACT 7, its SIDs and STARs,
 * and, on a unit approved for approaches, ACT 8; design of session 18, section 6.1; design of session 20, section 5.1).
 * Each is the KLN 89's own waypoint page over an ActContext of this page's own, so that ACT changes no type's state; this
 * page holds it and shows it in its own place in the page area. CRSR goes to the page shown, so that ACT 8 shows
 * `D Base` / `Expire` as APT 8 does (the KLN 89 trainer, 2026-12-10, section 1).
 *
 * - **Selecting ACT** builds a new page with ACT 1 of the active waypoint, also after a scan (#552; the video of the
 *   ACT pages at 02:40 and 11:20).
 * - **The pushed inner knob** walks the pages of the waypoint shown and wraps (the video at 05:18 and 08:35), through
 *   the screens of a page that has more than one (ACT+5 of an airport, the video at 07:40 to 08:25). The tree controller
 *   walks the screens of this page (`numPages`, `currentPage`): every page of the type counts one, and the page shown
 *   counts its screens. The page id has the "+" while the page shown has more than one screen, as the type's own page
 *   (`ACT 1` and `ACT+5` of an airport, figures 4-38 and 4-41; the video at 07:40).
 * - **The pulled inner knob** scans FPL 0 in plan order, all its waypoints, those before the active one included, and
 *   wraps both ways; a Direct To target outside the plan stands between the last waypoint and waypoint 1 (the KLN 89
 *   trainer, 2026-12-07, Q6). A scan shows ACT 1 of the waypoint (a call: the trainer scanned on ACT 1 only).
 * - **A shown page does not follow a sequencing** (the trainer, 2026-11-27, #491): it keeps its waypoint and number, and
 *   only the arrow goes. With nothing active it shows its text, and the active waypoint once there is one (a call).
 * - **Covered by NRST, D-> or ALT** it comes back as ACT 1 of the active waypoint with the cursor off (the KLN 89
 *   trainer, 2026-12-31, #719), and D-> still offers the waypoint shown. MSG leaves it as it is (the trainer). The reset
 *   waits until the page shows again; MSG over the page itself does it at once, which is so only after D->, whose page
 *   MSG drops, and a key on the message page then acts on the page as restored. Calls, not read in the trainer on ACT:
 *   those sequences with the Direct To page, a waypoint that turns active under the cover, nothing active, the cursor on
 *   `Leg` with nothing active, and a knob right after the reset.
 * - **No field of the waypoint takes the cursor** (the trainer, 2026-11-29, #546); the bearing line and the remarks do
 *   (ACT 6 of an airport, ACT 3 of a user waypoint). The waypoint pages make their fields read-only themselves.
 */
export class ActPage extends FourLinePage {
    readonly pageType = 'ACT';
    children: UIElementChildren<any> = NO_CHILDREN;
    /** The waypoint page shown; null with nothing active */
    private inner: FourLinePage | null = null;
    /** The waypoint shown; null with nothing active */
    private shown: ActEntry | null;
    /** The index of the type's page shown, 0 for ACT 1 */
    private pageIdx = 0;
    /** NRST, D-> or ALT covered the page, which has not shown again since */
    private resetWhenUncovered = false;
    /** The frame's mode field, which MainPage handed over and every page shown gets; null before */
    private modeField: ModeField | null = null;
    /**
     * The cursor with nothing active, over no field: the mode field is its one stop (while the course is not read from the indicator), as on ACT 2 of an airport (design of
     * session 13, section 8.2; a call: the trainer was not tried with nothing active)
     */
    private readonly noActiveCursor = new CursorController(NO_CHILDREN);
    private readonly containerRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();

    constructor(props: PageProps) {
        super(props);
        this.shown = this.activeEntry();
        if (this.shown !== null) {
            this.build();
        }
    }

    /** The number of the type's page shown; null with nothing active, whose page id reads `ACT` */
    get pageNumber(): number | null {
        return this.inner === null ? null : this.pageIdx + 1;
    }

    get cursorController(): CursorController {
        return this.inner === null ? this.noActiveCursor : this.inner.cursorController;
    }

    /** The cursor is the page's shown, so each page shown gets the mode field (design of session 13, section 8.2) */
    public override setModeField(field: ModeField): void {
        this.modeField = field;
        this.noActiveCursor.setLeadingField(field, () => field.showsCourse(), () => this.modeStopNow());
        this.inner?.setModeField(field);
    }

    /** CRSR is the page shown's (class comment); with nothing active the mode field's cursor */
    public override cursorPressed(): boolean {
        return this.inner === null ? super.cursorPressed() : this.inner.cursorPressed();
    }

    render(): VNode {
        this.requiresRedraw = false;
        return <div ref={this.containerRef}>{this.renderShown()}</div>;
    }

    private renderShown(): VNode {
        return this.inner === null ? <pre>{NO_ACTIVE_ROWS.join('\n')}</pre> : this.inner.render();
    }

    override tick(blink: boolean): void {
        if (this.shown === null) {
            this.shown = this.activeEntry();
            if (this.shown !== null) {
                this.build();
            }
        }
        this.syncScreens();
        super.tick(blink);
    }

    /**
     * NRST, D-> and ALT are only remembered here: until the page shows again it keeps the waypoint, which D-> offers. MSG
     * does a pending reset at once: the pages that covered this one are gone by then (class comment)
     */
    public override covered(by: CoverKind): void {
        if (by === 'page') {
            this.resetWhenUncovered = true;
        } else {
            this.uncovered();
        }
    }

    /** ACT 1 of the active waypoint, or the text for nothing active, with the cursor off (class comment) */
    public override uncovered(): void {
        if (!this.resetWhenUncovered) {
            return;
        }
        this.resetWhenUncovered = false;
        //A waypoint's page built below has a cursor of its own, off; this one is kept
        this.noActiveCursor.setCursorActive(false);
        this.shown = this.activeEntry();
        this.pageIdx = 0;
        if (this.shown !== null) {
            this.build();
        } else {
            this.removeInner();
        }
        //A knob may act on the page before its next display tick
        this.syncScreens();
    }

    /** Takes the waypoint's page away: nothing is active. The page draws itself anew, whether MainPage renders it or not */
    private removeInner(): void {
        this.inner?.destroy();
        this.inner = null;
        this.children = NO_CHILDREN;
        this.requiresRedraw = true;
    }

    /** Shows the page built last in place of the one before */
    protected override redraw(): void {
        if (!TickController.checkRef(this.containerRef)) {
            return;
        }
        const container = this.containerRef.instance;
        container.innerHTML = '';
        FSComponent.render(this.renderShown(), container);
    }

    /**
     * A step of the pushed inner knob from the tree controller, which counts this page's screens (class comment): one
     * screen on, also from the last to the first, or one back. The direction is read from the step: with two screens a
     * step forward and a step back cannot be told apart, but they arrive at the same screen (only a VOR, an NDB and an
     * intersection have two, one screen per page), so the walk is the same
     */
    public override setCurrentPage(page: number): void {
        if (this.inner === null || page === this.currentPage) {
            return;
        }
        const forward = page === this.currentPage + 1 || (page === 0 && this.currentPage === this.numPages - 1);
        this.walk(forward ? 1 : -1);
    }

    /** One screen on or back: within the page shown, else to the type's next or previous page, wrapping */
    private walk(direction: 1 | -1): void {
        const inner = this.inner!;
        if (direction > 0 && inner.currentPage + 1 < inner.numPages) {
            inner.setCurrentPage(inner.currentPage + 1);
        } else if (direction < 0 && inner.currentPage > 0) {
            inner.setCurrentPage(inner.currentPage - 1);
        } else {
            const count = pagesOf(this.props, this.shown!.facility).length;
            this.pageIdx = (this.pageIdx + direction + count) % count;
            this.build();
            if (direction < 0) {
                this.inner!.showLastPage();
            }
        }
        this.syncScreens();
    }

    /** The screens the tree controller walks: each page of the type one, the page shown with its own screens */
    private syncScreens(): void {
        const inner = this.inner;
        if (inner === null) {
            this.numPages = 1;
            this.currentPage = 0;
            return;
        }
        this.numPages = pagesOf(this.props, this.shown!.facility).length + inner.numPages - 1;
        this.currentPage = this.pageIdx + inner.currentPage;
    }

    public override scanLeft(): boolean {
        return this.scan(-1);
    }

    public override scanRight(): boolean {
        return this.scan(1);
    }

    /**
     * The pulled inner knob: the next or previous waypoint of FPL 0, wrapping, on ACT 1 (class comment). With the cursor
     * on it acts as the pushed knob (MainPage): no ident takes the cursor here. With nothing active it does nothing
     */
    private scan(direction: 1 | -1): boolean {
        if (this.isCursorActive()) {
            return false;
        }
        const shown = this.shown;
        if (shown === null) {
            return true;
        }
        const entries = this.entries();
        if (entries.length === 0) {
            return true;
        }
        let at = entries.findIndex(entry => entry.fplIdx === shown.fplIdx
            && sameWaypoint(entry.facility.icaoStruct, shown.facility.icaoStruct));
        if (at === -1) {
            //The waypoint shown left the plan or the Direct To: the scan starts at either end
            at = direction > 0 ? -1 : entries.length;
        }
        this.shown = entries[(at + direction + entries.length) % entries.length];
        this.pageIdx = 0;
        this.build();
        this.syncScreens();
        return true;
    }

    /** FPL 0's waypoints in plan order, then the Direct To target outside the plan while there is one (Q6) */
    private entries(): ActEntry[] {
        const entries: ActEntry[] = this.fpl0Legs().map((leg, fplIdx) => ({facility: leg.wpt, fplIdx}));
        const active = this.activeEntry();
        if (active !== null && active.fplIdx === null) {
            entries.push(active);
        }
        return entries;
    }

    /** The active waypoint with its index in FPL 0, null outside the plan; null with nothing active */
    private activeEntry(): ActEntry | null {
        const activeWaypoint = this.props.memory.nav.activeWaypoint;
        const facility = activeWaypoint.getActiveWpt();
        if (facility === null) {
            return null;
        }
        const idx = activeWaypoint.getActiveFplIdx();
        return {facility, fplIdx: idx === -1 ? null : idx};
    }

    private fpl0Legs() {
        return this.props.memory.nav.activeWaypoint.fpl0.getLegs();
    }

    /** Builds the type's page pageIdx of the waypoint shown over a state of its own, in place of the page before */
    private build(): void {
        const shown = this.shown!;
        const act: ActContext = {
            own: {facility: shown.facility, ident: shown.facility.icaoStruct.ident, lastMatch: null, nearest: false, creation: null} as UsrPageState,
            number: shown.fplIdx === null ? null : shown.fplIdx + 1,
            suffix: actSuffix(shown.fplIdx === null ? undefined : this.fpl0Legs()[shown.fplIdx]),
        };
        //A waypoint turned active under the cursor on the mode field (old null): the page built shows with its own
        //cursor, which is off (a call). The cursor with nothing active is kept: uncovered turns it off
        const old = this.inner;
        this.inner = pagesOf(this.props, shown.facility)[this.pageIdx](this.props, act);
        if (this.modeField !== null) {
            this.inner.setModeField(this.modeField);
        }
        old?.destroy();
        this.children = new UIElementChildren<any>({page: this.inner});
        this.requiresRedraw = true;
    }

    public override showsActiveWaypoint(): boolean {
        return this.inner !== null && this.inner.showsActiveWaypoint();
    }

    /** The waypoint shown, the default of the Direct To page (3-33) */
    public override shownWaypoint(): Facility | null {
        return this.shown?.facility ?? null;
    }

    /**
     * The index in FPL 0 of the copy shown (#493): null outside the plan and with nothing active, and when FPL 0 no
     * longer holds the waypoint at that index
     */
    public override shownFplIdx(): number | null {
        const shown = this.shown;
        if (shown === null || shown.fplIdx === null) {
            return null;
        }
        const leg = this.fpl0Legs()[shown.fplIdx];
        return leg !== undefined && sameWaypoint(leg.wpt.icaoStruct, shown.facility.icaoStruct) ? shown.fplIdx : null;
    }

    public override hasMoreScreens(): boolean {
        return this.inner !== null && this.inner.numPages > 1;
    }

    public override destroy(): void {
        this.inner?.destroy();
        super.destroy();
    }
}
