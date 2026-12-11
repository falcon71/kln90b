import {EnrouteTransition, FSComponent, RunwayTransition, VNode} from "@microsoft/msfs-sdk";
import {KLNFlightplanLeg, KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {RunwayChoice, SidStar} from "@klncore/data/navdata/SidStar";
import {PageProps, UIElementChildren} from "./Page";
import {SidStarSelection, SidStarStepPage} from "./SidStarStepPage";
import {addSidStar} from "./SidStarQuestions";
import {CursorController} from "./CursorController";
import type {MainPage} from "./MainPage";
import {PinnedList} from "../controls/PinnedList";
import {Button} from "../controls/Button";
import {CursorLook} from "../controls/FieldLook";

/** The cells of a runway (`RW01L`), a transition's name and a waypoint's ident on the lists: 17 to 21 */
const ENTRY_CELLS = 5;

/**
 * The lead of a row of the lists: the label in 8 to 13 on the first row only, the number in 14 and 15 (the trainer,
 * 2026-12-11, report of session 20, section 11; design of session 20, sections 6.3 and 6.4)
 */
function lead(label: string, index: number, row: number): string {
    return `${row === 0 ? ` ${label}`.padEnd(7, ' ') : '       '}${String(index + 1).padStart(2, ' ')} `;
}

/** The en route transitions the unit can fly with the runway (null: none chosen yet), in the navdata's order */
function transitionsOf(selection: SidStarSelection, rwy: RunwayTransition | null): EnrouteTransition[] {
    return selection.proc.enRouteTransitions.filter(trans => SidStar.isProcedureRecognized(selection.proc, rwy, trans));
}

/** The runway list's entries (the core's getRunwayChoices, KLN 90B 6-22, #409): parallels of the same legs one entry */
function runwayChoices(props: PageProps, selection: SidStarSelection, trans: EnrouteTransition | null): RunwayChoice[] {
    return props.sidstar.getRunwayChoices(selection.proc, selection.type, trans);
}

/**
 * Starts the steps of a SID's or STAR's selection after ENT on its row of APT 7 or ACT 7 (5-30 to 5-32; design of
 * session 20, section 6.1): a SID asks the runway, then the transition; a STAR the transition, then the runway; then the
 * preview. A step with one choice or none is skipped, as on the KLN 90B (#409): one runway entry or none loads the
 * entry's first runway, and one transition is taken, without asking (the trainer's TRUDO1 has no transition and asked
 * none, section 11)
 * @param props the services
 * @param mainPage the page that shows the steps
 * @param selection the airport, the procedure and its type
 * @param stillShown whether the page ENT was pressed on still shows, unchanged, once the conversion has answered: a
 * page left, an airport changed or a power-off in the meantime drops the answer
 */
export async function startSidStarSteps(props: PageProps, mainPage: MainPage, selection: SidStarSelection,
                                        stillShown: () => boolean): Promise<void> {
    if (selection.type === KLNLegType.SID) {
        //#409: the one transition is taken without asking, so the runways are compared with it
        const transitions = transitionsOf(selection, null);
        await askRunway(props, mainPage, selection, transitions.length === 1 ? transitions[0] : null, stillShown);
    } else {
        await askTransition(props, mainPage, selection, null, stillShown);
    }
}

/**
 * The runway step, or its skip with one entry or none: a SID goes on to the transition, a STAR to the preview
 * @param trans a STAR's transition chosen, a SID's only transition, null for none
 */
async function askRunway(props: PageProps, mainPage: MainPage, selection: SidStarSelection, trans: EnrouteTransition | null,
                         stillShown: () => boolean): Promise<void> {
    const choices = runwayChoices(props, selection, trans);
    if (choices.length > 1) {
        mainPage.pushPage(new SidStarRunwayPage(props, mainPage, selection, choices, trans));
        return;
    }
    await runwayChosen(props, mainPage, selection, choices[0]?.members[0] ?? null, trans, stillShown);
}

/**
 * After the runway: a SID asks its transition; a STAR has its transition and shows the preview
 * @param trans a STAR's transition, chosen before; a SID's transition is asked after the runway, so a SID ignores it
 */
async function runwayChosen(props: PageProps, mainPage: MainPage, selection: SidStarSelection, rwy: RunwayTransition | null,
                            trans: EnrouteTransition | null, stillShown: () => boolean): Promise<void> {
    if (selection.type === KLNLegType.SID) {
        await askTransition(props, mainPage, selection, rwy, stillShown);
    } else {
        await showPreview(props, mainPage, selection, rwy, trans, stillShown);
    }
}

/**
 * The transition step, or its skip with one transition or none: a SID goes on to the preview, a STAR to the runway
 * @param rwy a SID's runway chosen; null for a STAR, whose runway comes after
 */
async function askTransition(props: PageProps, mainPage: MainPage, selection: SidStarSelection, rwy: RunwayTransition | null,
                             stillShown: () => boolean): Promise<void> {
    const transitions = transitionsOf(selection, rwy);
    if (transitions.length > 1) {
        mainPage.pushPage(new SidStarTransitionPage(props, mainPage, selection, transitions, rwy));
        return;
    }
    await transitionChosen(props, mainPage, selection, rwy, transitions[0] ?? null, stillShown);
}

/** After the transition: a SID has its runway and shows the preview; a STAR asks its runway */
async function transitionChosen(props: PageProps, mainPage: MainPage, selection: SidStarSelection, rwy: RunwayTransition | null,
                                trans: EnrouteTransition | null, stillShown: () => boolean): Promise<void> {
    if (selection.type === KLNLegType.SID) {
        await showPreview(props, mainPage, selection, rwy, trans, stillShown);
    } else {
        await askRunway(props, mainPage, selection, trans, stillShown);
    }
}

/**
 * Converts the procedure (the core's SidStar, once per ENT, in the input's handler) and pushes its preview, while the
 * page ENT was pressed on still shows
 */
async function showPreview(props: PageProps, mainPage: MainPage, selection: SidStarSelection, rwy: RunwayTransition | null,
                           trans: EnrouteTransition | null, stillShown: () => boolean): Promise<void> {
    const legs = await props.sidstar.getKLNProcedureLegList(selection.airport, selection.proc, selection.type, rwy, trans);
    if (stillShown()) {
        mainPage.pushPage(new SidStarPreviewPage(props, mainPage, selection, legs));
    }
}

type RunwayChildren = {
    runways: PinnedList<RunwayChoice>,
};

/**
 * The runway list of a SID or STAR with two runway entries or more (5-30 to 5-32; the KLN 89 trainer, 2026-12-11,
 * report of session 20, section 11; design of session 20, section 6.3). Cells of the whole screen:
 *
 * ```
 * |TRUDO1-STAR KMKE|   the selection header (SidStarStepPage)
 * | Runway 1 RW01L |   Runway in 8 on row 1 only, the number in 15, the entry 17-21, which the cursor underlines
 * |        2 RW07R |
 * |        4 RW25L |   more than three: the last pinned on row 3
 * ```
 *
 * One entry per runway the unit can tell apart (the core's getRunwayChoices: parallels of the same legs one entry,
 * `RW01B`; TRUDO1's four runways four entries in the trainer). The cursor comes on on the first entry; the outer knob
 * moves it and stops at either end. ENT takes the entry's first runway: a SID's transition step or a STAR's preview
 * follows. CLR goes back one step (ProcedureStepPage), and the procedure opened again starts at the first entry (the
 * trainer, section 11).
 */
export class SidStarRunwayPage extends SidStarStepPage {
    readonly children: UIElementChildren<RunwayChildren>;
    readonly cursorController: CursorController;

    /**
     * @param choices the entries, two or more
     * @param trans a STAR's transition chosen before, a SID's only transition, null for none
     */
    constructor(props: PageProps, mainPage: MainPage, selection: SidStarSelection, choices: readonly RunwayChoice[],
                trans: EnrouteTransition | null) {
        super(props, mainPage, selection);
        this.children = new UIElementChildren<RunwayChildren>({
            runways: new PinnedList<RunwayChoice>({
                items: () => choices,
                rows: 3,
                lead: (index, row) => lead('Runway', index, row),
                text: choice => choice.name.padEnd(ENTRY_CELLS, ' ').substring(0, ENTRY_CELLS),
                textCells: ENTRY_CELLS,
                passesBefore: false,
                passesAfter: false,
                entersAt: 'first',
                enter: choice => runwayChosen(props, mainPage, selection, choice.members[0], trans, () => this.stillShown()),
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
                {this.children.get('runways').render()}
            </pre>
        );
    }
}

type TransitionChildren = {
    transitions: PinnedList<EnrouteTransition>,
};

/**
 * The transition list of a SID or STAR with two en route transitions or more (5-30 to 5-32; design of session 20,
 * section 6.3). Cells of the whole screen:
 *
 * ```
 * |KENOS3-SID  KUGN|   the selection header (SidStarStepPage)
 * | Trans  1 LEESR |   Trans in 8 on row 1 only (a call of the design: Runway's cells), the number in 15, the name 17-21
 * |        2 WAUKE |
 * |                |   more than three: the last pinned on row 3
 * ```
 *
 * The transitions the unit can fly, in the navdata's order, by their names. The cursor comes on on the first; the outer
 * knob moves it and stops at either end. ENT takes it: a SID's preview or a STAR's runway step follows. CLR goes back one
 * step (ProcedureStepPage).
 */
export class SidStarTransitionPage extends SidStarStepPage {
    readonly children: UIElementChildren<TransitionChildren>;
    readonly cursorController: CursorController;

    /**
     * @param transitions the transitions, two or more
     * @param rwy a SID's runway chosen before; null for a STAR
     */
    constructor(props: PageProps, mainPage: MainPage, selection: SidStarSelection, transitions: readonly EnrouteTransition[],
                rwy: RunwayTransition | null) {
        super(props, mainPage, selection);
        this.children = new UIElementChildren<TransitionChildren>({
            transitions: new PinnedList<EnrouteTransition>({
                items: () => transitions,
                rows: 3,
                lead: (index, row) => lead('Trans', index, row),
                text: trans => trans.name.padEnd(ENTRY_CELLS, ' ').substring(0, ENTRY_CELLS),
                textCells: ENTRY_CELLS,
                passesBefore: false,
                passesAfter: false,
                entersAt: 'first',
                enter: trans => transitionChosen(props, mainPage, selection, rwy, trans, () => this.stillShown()),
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
                {this.children.get('transitions').render()}
            </pre>
        );
    }
}

type PreviewChildren = {
    waypoints: PinnedList<KLNFlightplanLeg>,
    add: Button,
};

/**
 * The preview of a SID or STAR (5-30 to 5-32; the KLN 89 trainer, 2026-12-11, report of session 20, sections 4 and 11;
 * design of session 20, section 6.4): its waypoints as the core's SidStar converted them, and `ADD TO FPL 0?`. Cells of
 * the whole screen:
 *
 * ```
 * |TRUDO1-STAR KMKE|   the selection header (SidStarStepPage)
 * | Waypts 1 TRUDO |   Waypts in 8 on row 1 only, the number in 15, the ident 17-21, which the cursor underlines
 * |        4 TEELS |   always the last waypoint, the row above scrolling
 * |  ADD TO FPL 0? |   a prompt in 9 to 21, the cursor on it and the Ent prompt
 * ```
 *
 * The outer knob counter-clockwise moves the cursor onto the waypoints, from the last upward, row 1 showing the waypoint
 * before the cursor's, and stops at the first, as the approach's preview; clockwise from the last it comes back to the
 * prompt. ENT on a waypoint does nothing. ENT on `ADD TO FPL 0?` asks the questions of the load, or loads (addSidStar).
 * CLR goes back one step, with the cursor on the choice made there (the trainer, section 11; ProcedureStepPage).
 */
export class SidStarPreviewPage extends SidStarStepPage {
    readonly children: UIElementChildren<PreviewChildren>;
    readonly cursorController: CursorController;

    constructor(props: PageProps, mainPage: MainPage, selection: SidStarSelection, private readonly legs: KLNFlightplanLeg[]) {
        super(props, mainPage, selection);
        this.children = new UIElementChildren<PreviewChildren>({
            waypoints: new PinnedList<KLNFlightplanLeg>({
                items: () => legs,
                rows: 2,
                lead: (index, row) => lead('Waypts', index, row),
                text: leg => leg.wpt.icaoStruct.ident.padEnd(ENTRY_CELLS, ' ').substring(0, ENTRY_CELLS),
                textCells: ENTRY_CELLS,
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

    /** ENT on `ADD TO FPL 0?`: the questions and the load (addSidStar; design of session 20, sections 6.5 and 7) */
    private add(): void {
        addSidStar(this.props, this.mainPage, this.selection, this.legs);
    }
}
