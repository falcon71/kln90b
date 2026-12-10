import {AirportFacility, ApproachProcedure, ApproachTransition, FSComponent, VNode} from "@microsoft/msfs-sdk";
import {KLNFlightplanLeg, KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import type {MainPage} from "./MainPage";
import {PinnedList} from "../controls/PinnedList";
import {Button} from "../controls/Button";
import {CursorLook} from "../controls/FieldLook";
import {showScratchpad} from "../controls/StatusColumn";
import {approachHeaderName, approachSuffix} from "../data/navdata/ApproachTexts";
import {ApproachLoadPlan, loadApproach, planApproachLoad} from "../data/ApproachLoad";
import {ApproachMakeRoomPage} from "./ApproachMakeRoomPage";

/** What the steps of an approach's selection hold: the airport and the approach, chosen on APT 8 or ACT 8 */
export interface ApproachSelection {
    readonly airport: AirportFacility;
    readonly app: ApproachProcedure;
    /** The page type the steps stand in: APT for APT 8, ACT for ACT 8 */
    readonly pageType: 'APT' | 'ACT';
}

/**
 * The scratchpad of a load that cannot make room (C; the trainer, 2026-12-10, section 2, run 2). ` Full ` with its blanks is
 * the program's text verbatim (0x5D693 of Kln89.exe; report of session 18, section 6), not a padding of this code
 */
const FPL_FULL: [string, string] = ['Fpl Is', ' Full '];
/** The cells of an IAF's ident on the IAF list */
const IAF_CELLS = 5;
/** The cells of a waypoint's ident with its suffix on the preview */
const WAYPOINT_CELLS = 6;

/**
 * Starts the steps of an approach's selection after ENT on its row of APT 8 or ACT 8 (5-5; the KLN 89 trainer,
 * 2026-12-10, report of session 18, section 5; design of session 18, section 6.3): the IAF list when the approach has
 * two transitions or more, else the preview of the approach from its one transition, or without one
 * @param props the services
 * @param mainPage the page that shows the steps
 * @param selection the airport and the approach
 * @param stillShown whether the page ENT was pressed on still shows, unchanged, once the conversion has answered: a
 * page left, an airport changed or a power-off in the meantime drops the answer
 */
export async function startApproachSteps(props: PageProps, mainPage: MainPage, selection: ApproachSelection,
                                         stillShown: () => boolean): Promise<void> {
    const transitions = selection.app.transitions;
    if (transitions.length > 1) {
        mainPage.pushPage(new ApproachIafPage(props, mainPage, selection));
        return;
    }
    await showPreview(props, mainPage, selection, transitions[0] ?? null, stillShown);
}

/**
 * Converts the approach from the IAF (the core's SidStar, once per ENT, in the input's handler) and pushes its preview,
 * while the page ENT was pressed on still shows
 */
async function showPreview(props: PageProps, mainPage: MainPage, selection: ApproachSelection, iaf: ApproachTransition | null,
                           stillShown: () => boolean): Promise<void> {
    const legs = await props.sidstar.getKLNApproachLegList(selection.airport, selection.app, iaf);
    if (stillShown()) {
        mainPage.pushPage(new ApproachPreviewPage(props, mainPage, selection, legs));
    }
}

/**
 * Loads the approach into FPL 0 (design of session 18, sections 6.5 and 7): planned on the plan of the moment
 * (planApproachLoad); a load that cannot make room shows `Fpl Is` / ` Full ` and changes nothing, the page shown staying
 * (the trainer, run 2). A load that needs room asks first (ApproachMakeRoomPage), and its ENT plans again on the plan of
 * that moment, which may have changed while the question showed (#222 of the KLN 90B): a plan that now cannot make room
 * shows `Fpl Is Full`; one that needs another number of waypoints loads nothing and asks again with the new count, so
 * that no more waypoints go than the question named (the controller's ruling R7 of session 18), and one that needs none
 * any more loads (a call: nothing goes that the question did not name). Its CLR shows FPL 0 with nothing loaded (the
 * trainer, run 3). A load shows FPL 0 with the cursor off, every pushed page closed, scrolled to the active leg (the
 * trainer, #274; 2026-11-30), also from ACT 8
 */
function loadSelectedApproach(props: PageProps, mainPage: MainPage, airport: AirportFacility, legs: KLNFlightplanLeg[]): void {
    const plan = (): ApproachLoadPlan | null =>
        planApproachLoad(props.memory.flightplans[0], props.memory.nav.activeWaypoint, airport, legs);
    const load = (planned: ApproachLoadPlan): void => {
        loadApproach(props, legs, planned);
        mainPage.showFirstPage('FPL');
    };
    const planned = plan();
    if (planned === null) {
        showScratchpad(props.bus, FPL_FULL);
        return;
    }
    if (planned.deleteFront === 0) {
        load(planned);
        return;
    }
    const ask = (count: number): void => mainPage.pushPage(new ApproachMakeRoomPage(props, count, () => {
        const now = plan();
        if (now === null) {
            showScratchpad(props.bus, FPL_FULL);
        } else if (now.deleteFront !== count && now.deleteFront > 0) {
            ask(now.deleteFront);
        } else {
            load(now);
        }
    }, () => mainPage.showFirstPage('FPL')));
    ask(planned.deleteFront);
}

/**
 * The base of the steps of an approach's selection (design of session 18, section 6.7): pages pushed on the page stack
 * over APT 8 or ACT 8, one class per step, each holding its part of the selection, so that a page change, which closes
 * every pushed page, drops it. Row 0 of every step is the approach's header from cell 8: the type in 8 to 13, the runway
 * or letter from 14, the airport from 19 (the trainer, 2026-12-10, section 5).
 *
 * The builder's calls (design 15; the trainer showed the steps with their cursor on only):
 * - **The page id** is the page beneath's, `APT 8` or `ACT 8`, with the page bar over its type: the steps stand in that
 *   page. While the cursor is on the column shows `*CRSR*`, as everywhere.
 * - **CLR** steps back one step, the cursor on or off: the page pops, and the page beneath shows as it was, its cursor on
 *   the choice made there (#273; the trainer: CLR on the preview returned to the approach list on the chosen approach).
 * - **CRSR** turns the cursor off and on, on the step's start field. With it off, ENT does nothing, and the knobs close
 *   the step and act on the page beneath, as on every pushed page that does not take a knob (MainPage); the pulled inner
 *   knob does nothing.
 * - **The mode field** is no stop: the outer knob stays within the step.
 */
abstract class ApproachStepPage extends FourLinePage {
    readonly pageNumber = 8;
    readonly pageType: 'APT' | 'ACT';
    /** False once the page is closed or the unit turned off */
    private alive = true;

    protected constructor(props: PageProps, protected readonly mainPage: MainPage, protected readonly selection: ApproachSelection) {
        super(props);
        this.pageType = selection.pageType;
    }

    /** Row 0: the approach's header from cell 8, as on FPL 0 (approachHeaderName) */
    protected headerRow(): string {
        return ` ${approachHeaderName(this.selection.app, this.selection.airport).padEnd(15, ' ').substring(0, 15)}\n`;
    }

    /** Whether the step still shows on top, for an answer that comes after an input */
    protected stillShown(): boolean {
        return this.alive && this.mainPage.getPage() === this;
    }

    /** CLR steps back: the page pops (class comment) */
    public clear(): boolean {
        this.mainPage.popPage(this);
        return true;
    }

    public hasModeStop(): boolean {
        return false;
    }

    public destroy(): void {
        this.alive = false;
        super.destroy();
    }
}

type IafChildren = {
    iafs: PinnedList<ApproachTransition>,
};

/**
 * The IAF list of an approach with two transitions or more (5-5; the KLN 89 trainer, 2026-12-10, section 5), over APT 8
 * or ACT 8. Cells of the whole screen:
 *
 * ```
 * | VOR/D 12   KAUW|   the header (ApproachStepPage)
 * |  IAF 1 D104U   |   IAF in 9 on row 1 only; the number in 13, the ident 15-19, which the cursor underlines
 * |      2 D271U   |
 * |      3 HENNI   |   more than three: the last pinned on row 3
 * ```
 *
 * Every transition of the approach, whose first fix is its IAF (the conversion's rule: only an IAF starts an approach,
 * the maintainer's ruling for the KLN 90B), by its name. The cursor comes on on the first IAF; the outer knob moves it
 * and stops at either end. ENT converts the approach from the IAF and shows its preview; CLR goes back to the approach
 * list (ApproachStepPage).
 */
export class ApproachIafPage extends ApproachStepPage {
    readonly children: UIElementChildren<IafChildren>;
    readonly cursorController: CursorController;

    constructor(props: PageProps, mainPage: MainPage, selection: ApproachSelection) {
        super(props, mainPage, selection);
        const transitions = selection.app.transitions;
        this.children = new UIElementChildren<IafChildren>({
            iafs: new PinnedList<ApproachTransition>({
                items: () => transitions,
                rows: 3,
                lead: (index, row) => `${row === 0 ? '  IAF' : '     '}${String(index + 1).padStart(2, ' ')} `,
                text: iaf => iaf.name.padEnd(IAF_CELLS, ' ').substring(0, IAF_CELLS),
                textCells: IAF_CELLS,
                passesBefore: false,
                passesAfter: false,
                entersAt: 'first',
                enter: iaf => showPreview(props, mainPage, selection, iaf, () => this.stillShown()),
                look: CursorLook.UnderlineStaysLit,
            }),
        });
        this.cursorController = new CursorController(this.children);
        this.cursorController.setCursorActive(true);
    }

    render(): VNode {
        return (
            <pre>
                {this.headerRow()}
                {this.children.get('iafs').render()}
            </pre>
        );
    }
}

type PreviewChildren = {
    waypoints: PinnedList<KLNFlightplanLeg>,
    add: Button,
};

/**
 * The preview of an approach from its IAF (5-5, 5-6; the KLN 89 trainer, 2026-12-10, section 5): its waypoints as the
 * core's SidStar converted them, and `ADD TO FPL 0?`. Cells of the whole screen:
 *
 * ```
 * |  RNAV  05   KUGN|   the header (ApproachStepPage)
 * | 1 LEESRi        |   the number in 8, the ident with its suffix from 10, which the cursor underlines (10-15)
 * | 4 WAUKEh        |   always the last waypoint, the row above scrolling
 * |  ADD TO FPL 0?  |   a prompt in 9 to 21, the cursor on it and the Ent prompt
 * ```
 *
 * The outer knob counter-clockwise moves the cursor onto the waypoints, from the last upward, row 1 showing the waypoint
 * before the cursor's, and stops at the first (a call); clockwise from the last it comes back to the prompt. ENT on a
 * waypoint does nothing. ENT on `ADD TO FPL 0?` asks the replace question while FPL 0 holds an approach (design 6.5,
 * #274), else loads (loadSelectedApproach). CLR goes back to the IAF list, or to the approach list when the approach has
 * one transition or none (ApproachStepPage).
 */
export class ApproachPreviewPage extends ApproachStepPage {
    readonly children: UIElementChildren<PreviewChildren>;
    readonly cursorController: CursorController;

    constructor(props: PageProps, mainPage: MainPage, selection: ApproachSelection, private readonly legs: KLNFlightplanLeg[]) {
        super(props, mainPage, selection);
        this.children = new UIElementChildren<PreviewChildren>({
            waypoints: new PinnedList<KLNFlightplanLeg>({
                items: () => legs,
                rows: 2,
                lead: index => `${String(index + 1).padStart(2, ' ')} `,
                text: leg => (leg.wpt.icaoStruct.ident + approachSuffix(leg.fixType)).padEnd(WAYPOINT_CELLS, ' ').substring(0, WAYPOINT_CELLS),
                textCells: WAYPOINT_CELLS,
                passesBefore: false,
                passesAfter: true,
                entersAt: 'last',
                look: CursorLook.UnderlineStaysLit,
            }),
            add: new Button('ADD TO FPL 0?', () => this.add()),
        });
        this.cursorController = new CursorController(this.children);
        this.cursorController.setDefaultCursorFieldToLast();
        this.cursorController.setCursorActive(true);
    }

    render(): VNode {
        return (
            <pre>
                {this.headerRow()}
                {this.children.get('waypoints').render()}{'\n'}
                {'  '}{this.children.get('add').render()}{' '}
            </pre>
        );
    }

    /** ENT on `ADD TO FPL 0?` */
    private add(): void {
        if (this.props.memory.flightplans[0].getLegs().some(leg => leg.type === KLNLegType.APP)) {
            this.mainPage.pushPage(new ApproachReplacePage(this.props, this.mainPage, this.selection, this.legs));
            return;
        }
        loadSelectedApproach(this.props, this.mainPage, this.selection.airport, this.legs);
    }
}

type ReplaceChildren = {
    approve: Button,
};

/**
 * The question before an approach replaces the one FPL 0 holds, also the same one, and also when the new approach's
 * airport is not in FPL 0 (5-9; the KLN 89 trainer, #274, and 2026-12-10, section 5; design of session 18, section 6.5).
 * Cells of the whole screen:
 *
 * ```
 * |  NDB   23   KUGN|   the header (ApproachStepPage)
 * |Replace Existing |   7-22
 * |    Approach     |   from 11
 * |    APPROVE?     |   a prompt in 11 to 18, the cursor on it, flashing
 * ```
 *
 * ENT pops the page and loads in place of the old approach (loadSelectedApproach: the room is judged on the plan
 * without the old approach, so a question for room comes after this one); CLR returns to the preview with the cursor on
 * `ADD TO FPL 0?`, the old approach kept (ApproachStepPage).
 */
export class ApproachReplacePage extends ApproachStepPage {
    readonly children: UIElementChildren<ReplaceChildren>;
    readonly cursorController: CursorController;

    constructor(props: PageProps, mainPage: MainPage, selection: ApproachSelection, legs: KLNFlightplanLeg[]) {
        super(props, mainPage, selection);
        this.children = new UIElementChildren<ReplaceChildren>({
            approve: new Button('APPROVE?', () => {
                mainPage.popPage(this);
                loadSelectedApproach(props, mainPage, selection.airport, legs);
            }),
        });
        this.cursorController = new CursorController(this.children);
        this.cursorController.setCursorActive(true);
    }

    render(): VNode {
        return (
            <pre>
                {this.headerRow()}
                {'Replace Existing\n'}
                {'    Approach    \n'}
                {'    '}{this.children.get('approve').render()}{'    '}
            </pre>
        );
    }
}
