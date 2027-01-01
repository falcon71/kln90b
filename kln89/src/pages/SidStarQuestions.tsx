import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {KLNFlightplanLeg, KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {PageProps, UIElementChildren} from "./Page";
import {SidStarSelection, SidStarStepPage} from "./SidStarStepPage";
import {CursorController} from "./CursorController";
import type {MainPage} from "./MainPage";
import {loadOrAskRoom, ProcedureMakeRoomPage} from "./ProcedureMakeRoomPage";
import {Button} from "../controls/Button";
import {showScratchpad} from "../controls/StatusColumn";
import {FPL_FULL, loadSidStar, planSidStarLoad, SidStarLoadPlan} from "../data/ProcedureLoad";

/**
 * ENT on `ADD TO FPL 0?` of a SID's or STAR's preview (design of session 20, sections 6.5 and 7): the questions in their
 * order, each asked when it applies, then the load:
 * 1. **The replace question** (SidStarReplacePage) while FPL 0 holds a procedure of the type, also the same one with the
 *    same runway (the trainer, 2026-12-11, F5); a procedure of another type does not count (#274).
 * 2. **The airport question** (SidStarAirportPage) when the load adds the airport (planSidStarLoad; section 4, F2, G1).
 *    A call of the design for the order of the two: the trainer had no plan that asked both.
 * 3. **The room question** (SidStarMakeRoomPage) when the load needs room, judged on the plan without the old procedure
 *    and with the airport (section 7.4).
 *
 * The load is planned again at the ENT of each question, on the plan of that moment (ruling R7 of session 18); a plan
 * that cannot make room shows `Fpl Is` / ` Full ` and loads nothing, the page shown staying. A load shows FPL 0 with the
 * cursor off, every pushed page closed (the trainer, section 4 and F1, also from ACT 7).
 *
 * A procedure the conversion left without a waypoint loads nothing and asks nothing, so that no header without legs
 * comes into FPL 0 (ruling R2 of session 20; APT 7 lists no such procedure, ruling R3)
 * @param props the services
 * @param mainPage the page that shows the steps
 * @param selection the airport, the procedure and its type
 * @param legs the procedure's legs as the preview shows them
 */
export function addSidStar(props: PageProps, mainPage: MainPage, selection: SidStarSelection, legs: KLNFlightplanLeg[]): void {
    if (legs.length === 0) {
        return;
    }
    if (props.memory.flightplans[0].getLegs().some(leg => leg.type === selection.type)) {
        mainPage.pushPage(new SidStarReplacePage(props, mainPage, selection, () => askAirport(props, mainPage, selection, legs)));
        return;
    }
    askAirport(props, mainPage, selection, legs);
}

/**
 * The load planned on FPL 0 as it is now, with the legs to load: the entry of a DME arc that begins a STAR is computed again from
 * the position of the moment (5-22; #666, the trainer, 2027-01-01), which the preview does not show
 */
function plan(props: PageProps, selection: SidStarSelection, legs: KLNFlightplanLeg[]): SidStarLoadPlan & { legs: KLNFlightplanLeg[] } | null {
    const entered = props.sidstar.enterArcFromPresentPosition(legs);
    const planned = planSidStarLoad(props.memory.flightplans[0], props.memory.nav.activeWaypoint, selection.airport, selection.type, entered);
    return planned === null ? null : {...planned, legs: entered};
}

/** The airport question when the load adds the airport, else on to the room; `Fpl Is Full` when room cannot be made */
function askAirport(props: PageProps, mainPage: MainPage, selection: SidStarSelection, legs: KLNFlightplanLeg[]): void {
    const planned = plan(props, selection, legs);
    if (planned === null) {
        showScratchpad(props.bus, FPL_FULL);
        return;
    }
    if (planned.addAirport !== null) {
        mainPage.pushPage(new SidStarAirportPage(props, mainPage, selection, () => loadWithRoom(props, mainPage, selection, legs)));
        return;
    }
    loadWithRoom(props, mainPage, selection, legs);
}

/** The room question when the load needs room (loadOrAskRoom), and the load, which shows FPL 0 with the cursor off */
function loadWithRoom(props: PageProps, mainPage: MainPage, selection: SidStarSelection, legs: KLNFlightplanLeg[]): void {
    loadOrAskRoom(props, mainPage,
        () => plan(props, selection, legs),
        planned => {
            loadSidStar(props, selection.type, selection.airport, planned.legs, planned);
            mainPage.showFirstPage('FPL');
        },
        (count, onContinue, onCancel) => new SidStarMakeRoomPage(props, count, onContinue, onCancel));
}

/** The name of the type, centered on its row from cell 13: the program's `SID` and `STAR` lines */
function typeRow(type: KLNLegType.SID | KLNLegType.STAR): string {
    return type === KLNLegType.SID ? '      SID       ' : '      STAR      ';
}

type QuestionChildren = {
    approve: Button,
};

/**
 * The base of the two questions under the selection header (design of session 20, section 6.5): their rows 1 and 2 and
 * the prompt `APPROVE?` in cells 11 to 18, flashing, with the cursor on it and the Ent prompt. ENT pops the page and goes
 * on; CLR returns to the preview with the cursor on `ADD TO FPL 0?` (SidStarStepPage), nothing changed.
 */
abstract class SidStarQuestionPage extends SidStarStepPage {
    readonly children: UIElementChildren<QuestionChildren>;
    readonly cursorController: CursorController;

    /** @param onApprove ENT: runs after the page has popped itself */
    protected constructor(props: PageProps, mainPage: MainPage, selection: SidStarSelection, onApprove: () => void) {
        super(props, mainPage, selection);
        this.children = new UIElementChildren<QuestionChildren>({
            approve: new Button('APPROVE?', () => {
                mainPage.popPage(this);
                onApprove();
            }),
        });
        this.cursorController = new CursorController(this.children);
        this.cursorController.setCursorActive(true);
    }

    /** Rows 1 and 2 of the question, 16 cells each */
    protected abstract questionRows(): [string, string];

    render(): VNode {
        const [row1, row2] = this.questionRows();
        return (
            <pre>
                {this.headerRow()}
                {`${row1}\n`}
                {`${row2}\n`}
                {'    '}{this.children.get('approve').render()}{'    '}
            </pre>
        );
    }
}

/**
 * The question before a SID or STAR replaces the one of its type FPL 0 holds, also the same one with the same runway
 * (5-33; the KLN 89 trainer, 2026-12-11, F5; design of session 20, section 6.5). Cells of the whole screen:
 *
 * ```
 * |TRUDO1-STAR KMKE|   the selection header (SidStarStepPage)
 * |Replace Existing|   7-22
 * |      STAR      |   from 13: `STAR` or `SID` (a call of the design for the SID: the program's line)
 * |    APPROVE?    |   a prompt in 11 to 18, the cursor on it, flashing
 * ```
 *
 * ENT pops the page and goes on to the airport question or the load, which removes the old procedure with the waypoints
 * inserted into it (F5); CLR returns to the preview, the old procedure kept.
 */
export class SidStarReplacePage extends SidStarQuestionPage {
    /** @param onApprove ENT: runs after the page has popped itself */
    constructor(props: PageProps, mainPage: MainPage, selection: SidStarSelection, onApprove: () => void) {
        super(props, mainPage, selection, onApprove);
    }

    protected questionRows(): [string, string] {
        return ['Replace Existing', typeRow(this.selection.type)];
    }
}

/**
 * The question before a SID or STAR is loaded with its airport, which FPL 0 lacks (5-31; the KLN 89 trainer, 2026-12-11,
 * section 4, F2 and G2; design of session 20, sections 6.5 and 7.1): asked also on an empty FPL 0, and not for a STAR
 * while FPL 0 holds an approach to its airport (G1). Cells of the whole screen:
 *
 * ```
 * |TRUDO1-STAR KMKE|   the selection header (SidStarStepPage)
 * |   Add STAR And |   Add in 10, STAR in 14, And in 19: the program's `   Add STAR And ` and `   Add SID  And `
 * |Airport to Fpl 0|   7-22
 * |    APPROVE?    |   a prompt in 11 to 18, the cursor on it, flashing
 * ```
 *
 * ENT pops the page and loads, a STAR with the airport after it at the end, a SID with the airport before it at the start
 * (planSidStarLoad), after the room question when the load needs room; CLR returns to the preview.
 */
export class SidStarAirportPage extends SidStarQuestionPage {
    /** @param onApprove ENT: runs after the page has popped itself */
    constructor(props: PageProps, mainPage: MainPage, selection: SidStarSelection, onApprove: () => void) {
        super(props, mainPage, selection, onApprove);
    }

    protected questionRows(): [string, string] {
        return [this.selection.type === KLNLegType.SID ? '   Add SID  And ' : '   Add STAR And ', 'Airport to Fpl 0'];
    }
}

/**
 * The question before a SID or STAR is loaded into a full FPL 0 (design of session 20, sections 6.5 and 7.4): the rows,
 * texts and keys of the approach's (ProcedureMakeRoomPage; the program has no other), its count the en route waypoints
 * that go (roomForLoad). ENT pops the page and loads, or asks again with a new count (loadOrAskRoom); CLR and CRSR show FPL 0 with nothing loaded. A page of its own (the maintainer's rule of distinct pages
 * per context), not a step under the selection header.
 */
export class SidStarMakeRoomPage extends ProcedureMakeRoomPage {

    /**
     * @param props the services
     * @param count the number of waypoints the load deletes from FPL 0, one or more
     * @param onContinue ENT: runs after the page has popped itself
     * @param onCancel CLR or CRSR: runs after the page has popped itself
     */
    constructor(props: PageProps, count: number, onContinue: () => void, onCancel: () => void) {
        super(props, count, onContinue, onCancel);
    }
}
