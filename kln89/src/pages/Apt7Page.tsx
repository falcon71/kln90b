import {AirportFacility, FSComponent, Procedure, VNode} from "@microsoft/msfs-sdk";
import {SidStar} from "@klncore/data/navdata/SidStar";
import {KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {PageProps, UIElementChildren} from "./Page";
import {CursorController} from "./CursorController";
import {ActContext} from "./WaypointPage";
import {AptPage} from "./AptPage";
import {AirportSelector} from "../controls/selects/AirportSelector";
import {RankField} from "../controls/RankField";
import {PinnedList} from "../controls/PinnedList";
import {TextDisplay} from "../controls/displays/TextDisplay";
import {CursorLook} from "../controls/FieldLook";
import {showScratchpad} from "../controls/StatusColumn";
import {NO_MATCH_ROWS} from "./WaypointRows";
import {startSidStarSteps} from "./SidStarSteps";

/** The type of a SID or STAR screen */
export type SidStarType = KLNLegType.SID | KLNLegType.STAR;

/**
 * The rows of an airport without a SID or STAR the unit lists (the KLN 89 trainer, 2026-12-11, report of session 20,
 * section 2; the program's texts at 0x62147 to 0x62169)
 */
const NO_SID_STAR_ROWS: readonly string[] = ['   No SID/STAR  ', '  In Data Base  ', 'For This Airport'];
/** The rows of an ident without a match, as on APT 8 (a call of the design of session 20, section 5.2) */
const NO_MATCH: readonly string[] = [...NO_MATCH_ROWS, ''];
/** The scratchpad at CRSR while the data base is not current (5-1; the trainer, 2026-12-11, sections 1, 2 and F1) */
const DATABASE_EXPIRED: [string, string] = ['D Base', 'Expire'];
/** The cells of a procedure's name, which the cursor underlines: 10 to 15 (the trainer, section 1) */
const NAME_CELLS = 6;
/** The word of a screen in cells 18 to 21 (the trainer, sections 1 and F1); blank without a procedure (section 2) */
const TYPE_WORDS: Record<SidStarType, string> = {[KLNLegType.SID]: 'SID ', [KLNLegType.STAR]: 'STAR'};
const NO_TYPE_WORD = '    ';

type Apt7Children = {
    ident: AirportSelector,
    rank: RankField,
    word: TextDisplay,
    procedures: PinnedList<Procedure>,
};

/** The procedures the unit lists, alphabetical by name (a call of the design of session 20, section 5.2) */
function recognized(procedures: readonly Procedure[]): readonly Procedure[] {
    return procedures.filter(proc => SidStar.isProcedureRecognized(proc))
        .sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
}

/**
 * APT 7, the SIDs and STARs of an airport (3-51, 5-29; the KLN 89 trainer, 2026-12-11, report of session 20, sections 1,
 * 2 and F1; design of session 20, section 5). On every unit, an en route unit too (5-1), and on a unit approved for VFR
 * only (a call of the design, section 5.1). Cells of the whole screen:
 *
 * ```
 * |>KMKE      STAR |   the active arrow 7, the ident 8-11, the rank 14, SID or STAR 18-21
 * | 1 TRUDO1       |   the number in 8 (from 10 on in 7 and 8), the name 10-15
 * | 2 ...          |
 * |10 ...          |   more than three: the last procedure pinned on row 3, the others scrolling above it
 * ```
 *
 * - **One screen per type** (3-51, 5-29): an airport with SIDs and STARs has the SID screen and the STAR screen, both
 *   with the page id `APT+7`, which the pushed inner knob walks as the screens of any page (`numPages`); one type has
 *   one screen, `APT 7`. The SID screen first (a call of the design, section 5.2: the order of the guide's text, of the
 *   program's table and of the KLN 90B; the trainer has no airport with both types). A new airport starts at the
 *   first screen; entered from APT 8 by the knob, the page shows the last.
 * - **The list** is the airport's procedures of the screen's type that the core's SidStar recognizes, alphabetical by
 *   name (a call of the design, section 5.2: figures 5-32 and 3-150 list alphabetically; the navdata's order is not
 *   known to be). The name in six cells from cell 10. An airport without one shows `No SID/STAR` / `In Data Base` /
 *   `For This Airport` (the trainer, section 2), and the list is no cursor stop; an ident without a match shows
 *   `No Matching` / `Waypoint`, as APT 8.
 * - **The cursor.** CRSR puts it on the first name, cells 10 to 15, the number not underlined (the trainer, section 1),
 *   its underline lit on the dark tick as on APT 8; on the ident without a procedure. The outer knob moves it through
 *   the names and stops on the last; counter-clockwise from the first name it goes through the ident's cells, last to
 *   first, to the frame's mode field `Leg`. The inner knob and CLR do nothing on the list.
 * - **`D Base` / `Expire`** in the scratchpad when CRSR turns the cursor on while the data base is not current (5-1; the
 *   trainer, sections 1, 2 and F1), also without a procedure; not when `CHANGE` opens the page (showForChange).
 * - **ENT on a procedure** starts the steps of its selection (design of session 20, section 6).
 * - **ACT 7** is this page over an ActContext (ActPage): its row 0 is the ACT row with `SID` or `STAR` in cells 18 to 21
 *   (the trainer, F1; not ACT 8's `A`), and its ident takes no cursor, so that counter-clockwise from the first name the
 *   cursor goes straight to `Leg` (F1). An airport with both types has both screens there too, `ACT+7` (a call of the
 *   design, section 5.2).
 */
export class Apt7Page extends AptPage {
    readonly pageNumber = 7;
    readonly children: UIElementChildren<Apt7Children>;
    readonly cursorController: CursorController;
    /** The airport the lists were built for; undefined before the first look */
    private listFor: AirportFacility | null | undefined = undefined;
    private sids: readonly Procedure[] = [];
    private stars: readonly Procedure[] = [];
    /** The types of the screens, in their order; empty without a procedure */
    private screens: readonly SidStarType[] = [];
    /**
     * Entered from APT 8 before the lists have the airport (showLastPage): the airport comes at the next look, and then
     * the last screen shows, as AptListPage does it. Only that next look
     */
    private lastForNextAirport = false;
    /** False once the page is closed or the unit turned off */
    private alive = true;

    /**
     * @param props the services
     * @param approval the airport to show for its approval, outside the type's state (WaypointPage), as the other APT
     * pages take it; null so far, since the approval of an entry shows APT 1 to APT 6 only (WaypointConfirmPage)
     * @param act makes the page ACT 7 (ActPage)
     */
    constructor(props: PageProps, approval: AirportFacility | null = null, act: ActContext | null = null) {
        super(props, approval, null, act);
        this.children = new UIElementChildren<Apt7Children>({
            ident: this.newSelector(),
            rank: this.newRankField(),
            word: new TextDisplay(NO_TYPE_WORD),
            procedures: new PinnedList<Procedure>({
                items: () => this.procedureList(),
                rows: 3,
                emptyRows: () => this.facility === null ? NO_MATCH : NO_SID_STAR_ROWS,
                lead: index => `${String(index + 1).padStart(2, ' ')} `,
                text: proc => proc.name.padEnd(NAME_CELLS, ' ').substring(0, NAME_CELLS),
                textCells: NAME_CELLS,
                passesBefore: true,
                passesAfter: false,
                entersAt: 'first',
                enter: proc => this.select(proc),
                look: CursorLook.UnderlineStaysLit,
            }),
        });
        this.cursorController = new CursorController(this.children);
        //CRSR puts the cursor on the first name (the trainer, section 1), on the ident without one (section 2)
        this.cursorController.setStartFieldProvider(() => {
            const list = this.children.get('procedures');
            return list.isReadonly ? null : list;
        });
        this.syncLists();
        this.children.get('word').text = this.typeWord();
    }

    /**
     * ENT on `CHANGE SID?` or `CHANGE STAR?` of FPL 0 (the trainer, 2026-12-11, F5; design of session 20, section 8.2):
     * APT 7 of the procedure's airport, which becomes the APT type's waypoint as a waypoint called up does, as the base
     * page, on the screen of the procedure's type, with the cursor on, on the procedure of the name or on the first one
     * of the screen when the list has no such procedure, and no `D Base` / `Expire`
     * @param props the services
     * @param airport the procedure's airport
     * @param procedureName the name of the procedure in the navdata (Procedure.name)
     * @param type SID or STAR
     */
    public static showForChange(props: PageProps, airport: AirportFacility, procedureName: string, type: SidStarType): void {
        const page = new Apt7Page(props);
        page.showWaypoint(airport);
        page.openOnProcedure(procedureName, type);
        props.pageManager.getMainPage()!.setPage(page);
    }

    /** The type of the screen shown; SID, the first screen's, for an airport without a procedure */
    public procedureType(): SidStarType {
        this.syncLists();
        return this.screens[this.currentPage] ?? KLNLegType.SID;
    }

    /** Shows the type's screen and turns the cursor on, on the procedure of the name, else on the first one */
    private openOnProcedure(procedureName: string, type: SidStarType): void {
        this.syncLists();
        const screen = this.screens.indexOf(type);
        if (screen !== -1) {
            this.setCurrentPage(screen);
        }
        const list = this.children.get('procedures');
        this.cursorController.setCursorActive(true);
        if (list.isReadonly) {
            return;
        }
        this.cursorController.focusField(list);
        const proc = this.procedureList().find(p => p.name === procedureName);
        if (proc !== undefined) {
            list.focusItem(proc);
        }
    }

    protected selector(): AirportSelector {
        return this.children.get('ident');
    }

    /**
     * Builds the lists and the screens once per airport, and starts a new airport at its first screen, or at its last
     * when the page was entered from APT 8 before it had the airport (lastForNextAirport). The tree controller reads
     * `numPages` at every step of the inner knob, so the page's constructor and every display tick call it
     */
    private syncLists(): void {
        const facility = this.facility;
        if (facility === this.listFor) {
            return;
        }
        this.listFor = facility;
        this.sids = facility === null ? [] : recognized(facility.departures);
        this.stars = facility === null ? [] : recognized(facility.arrivals);
        const screens: SidStarType[] = [];
        if (this.sids.length > 0) {
            screens.push(KLNLegType.SID);
        }
        if (this.stars.length > 0) {
            screens.push(KLNLegType.STAR);
        }
        this.screens = screens;
        this.numPages = Math.max(1, screens.length);
        this.currentPage = this.lastForNextAirport && facility !== null ? this.numPages - 1 : 0;
    }

    /** The procedures of the screen shown: the same array while the airport and the screen stay */
    private procedureList(): readonly Procedure[] {
        this.syncLists();
        const type = this.screens[this.currentPage];
        return type === KLNLegType.SID ? this.sids : type === KLNLegType.STAR ? this.stars : [];
    }

    /** SID or STAR in cells 18 to 21 by the screen shown; blank without a procedure */
    private typeWord(): string {
        const type = this.screens[this.currentPage];
        return type === undefined ? NO_TYPE_WORD : TYPE_WORDS[type];
    }

    /** A new airport, or an ident without a match: its screens at once, which the status column reads before this page's tick */
    protected override changeFacility(facility: AirportFacility | null, ident: string): void {
        super.changeFacility(facility, ident);
        this.syncLists();
    }

    public override showLastPage(): void {
        super.showLastPage();
        this.lastForNextAirport = this.facility === null || this.facility !== this.listFor;
    }

    override tick(blink: boolean): void {
        this.syncLists();
        this.lastForNextAirport = false;
        this.children.get('word').text = this.typeWord();
        super.tick(blink);
    }

    /** CRSR, and `D Base` / `Expire` when it turns the cursor on while the data base is not current (5-1; the trainer) */
    public override cursorPressed(): boolean {
        const wasOn = this.isCursorActive();
        const handled = super.cursorPressed();
        if (!wasOn && this.isCursorActive() && !this.props.database.isAiracCurrent()) {
            showScratchpad(this.props.bus, DATABASE_EXPIRED);
        }
        return handled;
    }

    /**
     * Cells 16 and 17 of the ACT row, blank: the type's word follows in 18 to 21 as an element of its own (rowZero), since
     * it changes with the screen while the ACT row is drawn once (WaypointPage.rowZero)
     */
    protected override actValue(facility: AirportFacility): string {
        return '  ';
    }

    /** On ACT 7 the ACT row with the type's word in cells 18 to 21 (the trainer, F1); the page's own row on APT 7 */
    protected override rowZero(plain: VNode): VNode {
        if (!this.isAct() || this.facility === null) {
            return super.rowZero(plain);
        }
        return <span>{super.rowZero(plain)}{this.children.get('word').render()}{' '}</span>;
    }

    /**
     * ENT on a procedure: the steps of its selection (design of session 20, section 6), whose conversion's answer is
     * dropped when this page no longer shows on top, its airport changed, as on APT 8, or the inner knob went on to the
     * airport's other screen in the meantime
     */
    private async select(proc: Procedure): Promise<void> {
        const airport = this.facility;
        if (airport === null) {
            return;
        }
        const mainPage = this.props.pageManager.getMainPage()!;
        const top = mainPage.getPage();
        const screen = this.currentPage;
        await startSidStarSteps(this.props, mainPage, {airport, proc, type: this.procedureType(), pageType: this.isAct() ? 'ACT' : 'APT'},
            () => this.alive && mainPage.getPage() === top && this.facility === airport && this.currentPage === screen);
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {this.rowZero(<span>{this.arrowCell()}{c.get('ident').render()}{'  '}{c.get('rank').render()}{'   '}{c.get('word').render()}{' '}</span>)}{'\n'}
                {c.get('procedures').render()}
            </pre>
        );
    }

    public override destroy(): void {
        this.alive = false;
        super.destroy();
    }
}
