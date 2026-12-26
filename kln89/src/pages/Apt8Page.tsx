import {AirportFacility, ApproachProcedure, FSComponent, VNode} from "@microsoft/msfs-sdk";
import {SidStar} from "@klncore/data/navdata/SidStar";
import {PageProps, UIElementChildren} from "./Page";
import {CursorController} from "./CursorController";
import {ActContext} from "./WaypointPage";
import {AptPage} from "./AptPage";
import {AirportSelector} from "../controls/selects/AirportSelector";
import {RankField} from "../controls/RankField";
import {PinnedList} from "../controls/PinnedList";
import {CursorLook} from "../controls/FieldLook";
import {showScratchpad} from "../controls/StatusColumn";
import {approachListName} from "../data/navdata/ApproachTexts";
import {NO_MATCH_ROWS} from "./WaypointRows";
import {startApproachSteps} from "./ApproachSteps";
import {Approval} from "../settings/KLN89BPlaneSettings";

/** The rows of an airport without an approach the unit lists (the trainer, 2026-12-06; the program's texts, 0x62136) */
const NO_APPROACH_ROWS: readonly string[] = ['   No Approach  ', '  In Data Base  ', 'For This Airport'];
/** The rows of an ident without a match, as on APT 4 and APT 5 (a call) */
const NO_MATCH: readonly string[] = [...NO_MATCH_ROWS, ''];
/** The scratchpad at CRSR while the data base is not current (5-1; the trainer, 2026-12-10; C) */
const DATABASE_EXPIRED: [string, string] = ['D Base', 'Expire'];
/** The cells of an approach's name, which the cursor underlines: the type in six cells, the runway or letter in three */
const NAME_CELLS = 9;

type Apt8Children = {
    ident: AirportSelector,
    rank: RankField,
    approaches: PinnedList<ApproachProcedure>,
};

/**
 * APT 8, the approaches of an airport (3-52, 5-5; the KLN 89 trainer, 2026-12-10, report of session 18, sections 1 and 5
 * and its follow-up B; design of session 18, section 6.2). Only on a unit approved for approaches (5-1; buildPageTree).
 * Cells of the whole screen:
 *
 * ```
 * |>KUGN       IAP  |   the active arrow 7, the ident 8-11, the rank 14, IAP 18-20
 * | 1 NDB   23      |   the number in 8, the name 10-18: the type 10-15, the runway or letter from 16
 * | 2 RNAV  05      |
 * |                 |   more than three: the last approach pinned on row 3, the others scrolling above it
 * ```
 *
 * - **The list** is the approaches the core's SidStar recognizes, those to a runway first, then the circling ones, each
 *   part in the alphabetical order of the names as shown (3-52; approachList). An airport without one shows
 *   `No Approach` / `In Data Base` / `For This Airport` (the trainer, 2026-12-06), and the list is no cursor stop; an
 *   ident without a match shows `No Matching` / `Waypoint`, as APT 4 does.
 * - **The cursor.** CRSR puts it on the first approach; it covers the name's cells 10 to 18 and keeps its underline lit
 *   on the dark tick (a call by the NRST menu's list, the trainer, 2026-12-06: the report says only that it flashes).
 *   The outer knob moves it through the approaches and stops on the last; counter-clockwise from the first approach it
 *   goes to the ident's cells, last to first, then to the frame's mode field `Leg` (follow-up B). The inner knob does
 *   not move it. CLR on the list does nothing.
 * - **`D Base` / `Expire`** shows in the scratchpad when CRSR turns the cursor on while the data base is not current
 *   (5-1; the trainer); it blocks nothing, and comes neither at ENT nor when `CHANGE APPR?` opens the page (showForChange).
 * - **ENT on an approach** starts the steps of its selection (ApproachSteps): pages pushed over this one, which hold the
 *   selection; this page keeps its cursor on the approach under them, so that CLR back from the steps finds it there
 *   (#273).
 * - **ACT 8** is this page over an ActContext (ActPage): its row 0 is the ACT row with `A` in cell 18 (the trainer,
 *   2026-12-10, section 5), its ident takes no cursor, so that counter-clockwise from the first approach the cursor goes
 *   straight to `Leg` (follow-up B).
 */
export class Apt8Page extends AptPage {
    readonly pageNumber = 8;
    readonly children: UIElementChildren<Apt8Children>;
    readonly cursorController: CursorController;
    /** The airport the approach list was built for; undefined before the first look */
    private listFor: AirportFacility | null | undefined = undefined;
    private approaches: readonly ApproachProcedure[] = [];
    /** False once the page is left or the unit turned off: a conversion that answers then shows nothing */
    private alive = true;

    /**
     * @param props the services
     * @param approval the airport to show for its approval, outside the type's state (WaypointPage), as the other APT
     * pages take it; null so far, since the approval of an entry shows APT 1 to APT 6 only (WaypointConfirmPage)
     * @param act makes the page ACT 8 (ActPage)
     */
    constructor(props: PageProps, approval: AirportFacility | null = null, act: ActContext | null = null) {
        super(props, approval, null, act);
        this.children = new UIElementChildren<Apt8Children>({
            ident: this.newSelector(),
            rank: this.newRankField(),
            approaches: new PinnedList<ApproachProcedure>({
                items: () => this.approachList(),
                rows: 3,
                emptyRows: () => this.facility === null ? NO_MATCH : NO_APPROACH_ROWS,
                lead: index => `${String(index + 1).padStart(2, ' ')} `,
                text: app => approachListName(app).padEnd(NAME_CELLS, ' ').substring(0, NAME_CELLS),
                textCells: NAME_CELLS,
                passesBefore: true,
                passesAfter: false,
                entersAt: 'first',
                enter: app => this.select(app),
                look: CursorLook.UnderlineStaysLit,
            }),
        });
        this.cursorController = new CursorController(this.children);
        //CRSR puts the cursor on the first approach (the trainer), on the ident without one
        this.cursorController.setStartFieldProvider(() => {
            const list = this.children.get('approaches');
            return list.isReadonly ? null : list;
        });
    }

    /**
     * Whether a unit has APT 8 and ACT 8: approved for approaches (5-1; the roadmap; design of session 18, section 6.1).
     * The guide does not say what an en route unit shows; it is left out there
     */
    public static isBuilt(props: PageProps): boolean {
        return props.planeSettings.approval === Approval.Approach;
    }

    /**
     * ENT on `CHANGE APPR?` of FPL 0 (5-9; the trainer, 2026-12-10, section 5; design of session 18, section 6.8): APT 8
     * of the approach's airport, which becomes the APT type's waypoint as a waypoint called up does, as the base page,
     * with the cursor on, on the loaded approach, and no `D Base` / `Expire`. Nothing on a unit without APT 8
     * @param props the services
     * @param airport the approach's airport
     * @param procedureName the name of the approach in the navdata (ProcedureInformation.procedureName)
     */
    public static showForChange(props: PageProps, airport: AirportFacility, procedureName: string): void {
        if (!Apt8Page.isBuilt(props)) {
            return;
        }
        const page = new Apt8Page(props);
        page.showWaypoint(airport);
        page.openOnApproach(procedureName);
        props.pageManager.getMainPage()!.setPage(page);
    }

    /** Turns the cursor on, on the approach of the name, or on the first one when the list has no such approach */
    private openOnApproach(procedureName: string): void {
        const list = this.children.get('approaches');
        this.cursorController.setCursorActive(true);
        if (list.isReadonly) {
            return;
        }
        this.cursorController.focusField(list);
        const app = this.approachList().find(a => a.name === procedureName);
        if (app !== undefined) {
            list.focusItem(app);
        }
    }

    protected selector(): AirportSelector {
        return this.children.get('ident');
    }

    /**
     * The airport's approaches the unit lists, built once per airport: those to a runway first, then the circling ones,
     * each part alphabetical by the names as shown (3-52). The trainer listed KAUW's `VOR/D 12` before `NDB- B` and
     * `VOR- A` (2026-12-10, section 5), which one alphabetical order of the names as shown would put last; the two parts
     * are the builder's call that fits every list the trainer showed
     */
    private approachList(): readonly ApproachProcedure[] {
        const facility = this.facility;
        if (facility !== this.listFor) {
            this.listFor = facility;
            this.approaches = facility === null ? [] : facility.approaches
                .filter(app => SidStar.isApproachRecognized(app))
                .map(app => ({app, circling: app.runway === '' ? 1 : 0, name: approachListName(app)}))
                .sort((a, b) => a.circling - b.circling || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
                .map(entry => entry.app);
        }
        return this.approaches;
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

    /** ENT on an approach: the steps of its selection, pushed over this page while it still shows it */
    private async select(app: ApproachProcedure): Promise<void> {
        const airport = this.facility;
        if (airport === null) {
            return;
        }
        const mainPage = this.props.pageManager.getMainPage()!;
        const top = mainPage.getPage();
        await startApproachSteps(this.props, mainPage, {airport, app, pageType: this.isAct() ? 'ACT' : 'APT'},
            () => this.alive && mainPage.getPage() === top && this.facility === airport);
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {this.rowZero(<span>{this.arrowCell()}{c.get('ident').render()}{'  '}{c.get('rank').render()}{'   IAP  '}</span>)}{'\n'}
                {c.get('approaches').render()}
            </pre>
        );
    }

    public override destroy(): void {
        this.alive = false;
        super.destroy();
    }
}
