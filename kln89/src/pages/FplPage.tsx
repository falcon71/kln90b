import {Facility, FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {TickController} from "@klncore/TickController";
import {Flightplan, KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {NO_CHILDREN, PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController, EnterResult} from "./CursorController";
import {FlightplanList, FlightplanListOptions, isMultiStopField, MultiStopField} from "../controls/FlightplanList";
import {CursorLook, showFieldLook} from "../controls/FieldLook";
import {setText} from "../controls/FlightplanRow";
import {FPL0_COLUMN, FplColumnChoice, NUMBERED_COLUMN} from "../data/flightplan/FplColumn";
import {PAGE_COLUMNS} from "../Screen";
import {KLN89B_FLIGHTPLAN_COUNT} from "../settings/KLN89BUserFlightplans";
import {Apt8Page} from "./Apt8Page";
import {Apt7Page, SidStarType} from "./Apt7Page";

type FplPageChildren = {
    header: FplHeader,
    list: FlightplanList,
};

/**
 * The cursor of the FPL pages: the outer knob walks the stops inside a field (the header's two prompts, the list's rows
 * and its label) before it moves to the next field, and a field the cursor comes to counter-clockwise takes it on its
 * last stop, clockwise on its first, shown, but from the mode field of the frame on the first that the page shows, without a
 * scroll: FPL 0's top row (the trainer, 2026-12-28; #667). It never wraps (#218)
 */
class FplCursorController extends CursorController {
    public override outerRight(): boolean {
        if (this.stepInside(1)) {
            return true;
        }
        const before = this.getCurrentFocusedField();
        const fromModeField = this.hasCursorOnLeadingField();
        const handled = super.outerRight();
        const after = this.getCurrentFocusedField();
        if (after !== null && after !== before && isMultiStopField(after)) {
            if (fromModeField) {
                after.focusFirstShownStop();
            } else {
                after.focusFirstStop();
            }
        }
        return handled;
    }

    public override outerLeft(): boolean {
        if (this.stepInside(-1)) {
            return true;
        }
        const before = this.getCurrentFocusedField();
        const handled = super.outerLeft();
        const after = this.getCurrentFocusedField();
        if (after !== null && after !== before && isMultiStopField(after)) {
            after.focusLastStop();
        }
        return handled;
    }

    private stepInside(direction: 1 | -1): boolean {
        const field = this.getCurrentFocusedField();
        return field !== null && !field.isEntered && isMultiStopField(field) && field.stepStop(direction);
    }
}

/**
 * The stops of a plan's header: the numbered plan's commands, and `Delete FPL?` while the question shows (design 7.6
 * and 7.11)
 */
type HeaderStop = 'use' | 'useInverted' | 'copy' | 'delete';

/** The header's text from cell 7 at the stop; ` Inverted?` follows `Use?` as an element of its own */
const FIRST_TEXT: Record<HeaderStop, string> = {
    use: 'Use?',
    useInverted: 'Use?',
    copy: 'Copy FPL 0?',
    delete: 'Delete FPL?',
};

/** The second part of the header, cells 11 to 20 */
const INVERTED = ' Inverted?';

/**
 * The header line of an FPL page, row 0, while the page shows one, with its prompts (4-3 to 4-7; the trainer,
 * 2026-12-07, Q3, Q5, Q8, Q9 and Follow-up 1; design 7.1, 7.3, 7.6, 7.10 and 7.11). Each stop is a prompt: on the dark
 * tick it goes dark as a whole, its underline too (Follow-up 1), and it accepts ENT, so that the Ent prompt flashes.
 *
 * **`Delete FPL?`** (4-7; design 7.6): CLR with the page's cursor off asks it (`ask`, FplPage.clear), with the cursor on
 * it in row 0; ENT empties the plan and turns the cursor off. CLR, CRSR and the knobs drop it and turn the cursor off;
 * CLR and the knobs do nothing else (a ruling of the plan for 4-7's "any other key"). D->, ALT, and
 * OBS where it puts the cursor on the course, drop it and turn the cursor off too (closeEntry), and so do NRST and MSG
 * (MainPage.coverPage; the trainer for MSG, #648). OBS back to Leg leaves it standing (the trainer, 2027-01-01; #744).
 *
 * A stop that has vanished under the cursor (the plan emptied, the question dropped) counts as the first stop of now,
 * for the look, the outer knob and ENT alike (currentStop).
 */
export abstract class FplHeader implements MultiStopField {
    readonly children = NO_CHILDREN;
    public isFocused = false;
    /** Whether `Delete FPL?` shows */
    public question = false;
    private stop: HeaderStop = 'delete';
    private readonly lineRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly firstRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly invertedRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly restRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    /**
     * @param fpl the plan of the page
     * @param cursorOff turns the page's cursor off
     */
    protected constructor(protected readonly fpl: Flightplan, protected readonly cursorOff: () => void) {
    }

    /** Whether the header is no cursor stop now */
    public abstract get isReadonly(): boolean;

    /** The stops while the question does not show */
    protected abstract commandStops(): HeaderStop[];

    /** Whether the header line shows while the question does not */
    protected abstract shownWithoutQuestion(): boolean;

    /** ENT on a stop of commandStops */
    protected abstract command(stop: HeaderStop): void;

    /** The question is an open entry, so that the knobs go to it first (CursorController) */
    public get isEntered(): boolean {
        return this.question;
    }

    /** Asks `Delete FPL?`. The page then turns its cursor on, which comes to the header as its first field */
    public ask(): void {
        this.question = true;
    }

    private stops(): HeaderStop[] {
        return this.question ? ['delete'] : this.commandStops();
    }

    private currentStop(): HeaderStop {
        const stops = this.stops();
        return stops.indexOf(this.stop) === -1 ? stops[0] : this.stop;
    }

    private isShown(): boolean {
        return this.question || this.shownWithoutQuestion();
    }

    private static invertedShown(stop: HeaderStop): boolean {
        return stop === 'use' || stop === 'useInverted';
    }

    /** The blanks to cell 22 and the line break */
    private static restText(stop: HeaderStop): string {
        const used = FIRST_TEXT[stop].length + (FplHeader.invertedShown(stop) ? INVERTED.length : 0);
        return `${' '.repeat(PAGE_COLUMNS - used)}\n`;
    }

    public render(): VNode {
        const stop = this.currentStop();
        return (
            <span ref={this.lineRef} class={this.isShown() ? '' : 'd-none'}>
                <span ref={this.firstRef}>{FIRST_TEXT[stop]}</span>
                <span ref={this.invertedRef} class={FplHeader.invertedShown(stop) ? '' : 'd-none'}>{INVERTED}</span>
                <span ref={this.restRef}>{FplHeader.restText(stop)}</span>
            </span>
        );
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(this.lineRef, this.firstRef, this.invertedRef, this.restRef)) {
            return;
        }
        const stop = this.currentStop();
        this.lineRef.instance.classList.toggle('d-none', !this.isShown());
        setText(this.firstRef.instance, FIRST_TEXT[stop]);
        this.invertedRef.instance.classList.toggle('d-none', !FplHeader.invertedShown(stop));
        setText(this.restRef.instance, FplHeader.restText(stop));
        showFieldLook(this.firstRef.instance, this.isFocused, blink, CursorLook.AllDark);
        showFieldLook(this.invertedRef.instance, this.isFocused && stop === 'useInverted', blink, CursorLook.AllDark);
    }

    public stepStop(direction: 1 | -1): boolean {
        const stops = this.stops();
        const next = stops.indexOf(this.currentStop()) + direction;
        if (next < 0 || next >= stops.length) {
            return false;
        }
        this.stop = stops[next];
        return true;
    }

    public focusLastStop(): void {
        const stops = this.stops();
        this.stop = stops[stops.length - 1];
    }

    public focusFirstStop(): void {
        this.stop = this.stops()[0];
    }

    /** The header line never scrolls */
    public focusFirstShownStop(): void {
        this.focusFirstStop();
    }

    /** The cursor comes to the header on its first stop; the cursor leaving it drops the question */
    public setFocused(focused: boolean): void {
        if (!focused) {
            this.question = false;
        } else if (!this.isFocused) {
            this.stop = this.stops()[0];
        }
        this.isFocused = focused;
    }

    /**
     * Drops the question and turns the cursor off. Turning the cursor off drops the question already, through
     * setFocused(false); the question is cleared here as well, so that no path leaves it standing
     */
    private drop(): void {
        this.cursorOff();
        this.question = false;
    }

    /**
     * D-> and ALT on the question: it goes, and the page's cursor with it (the trainer, 2026-12-28, for D->; #648). OBS too,
     * where it then puts the cursor on the course (MainPage.cursorToCourse): not with a course read from the indicator or
     * without an active waypoint, where the question stays. NRST and MSG drop it through this too
     */
    public closeEntry(): void {
        this.drop();
    }

    /** On the question a knob drops it and does nothing else; on the commands the knobs are the cursor controller's */
    private dropByKnob(): boolean {
        if (!this.question) {
            return false;
        }
        this.drop();
        return true;
    }

    outerLeft(): boolean {
        return this.dropByKnob();
    }

    outerRight(): boolean {
        return this.dropByKnob();
    }

    innerLeft(): boolean {
        return this.dropByKnob();
    }

    innerRight(): boolean {
        return this.dropByKnob();
    }

    isEnterAccepted(): boolean {
        return true;
    }

    /** ENT: `Delete FPL?` empties the plan and turns the cursor off (4-7; the trainer, Q8); a command stop does its command */
    enter(): Promise<EnterResult> {
        const stop = this.currentStop();
        if (stop === 'delete') {
            this.fpl.delete();
            this.drop();
        } else {
            this.command(stop);
        }
        return Promise.resolve(EnterResult.Handled_Keep_Focus);
    }

    /** CLR drops the question */
    clear(): boolean {
        if (!this.question) {
            return false;
        }
        this.drop();
        return true;
    }

    isClearAccepted(): boolean {
        return this.question;
    }

    /** No key of the PC keyboard: Enter and Delete reach the prompts as ENT and CLR (KLN89BCore) */
    public keyboard(key: string): boolean {
        return false;
    }
}

/**
 * The header of FPL 0: only `Delete FPL?`, in row 0 over the list's three rows while the question shows (the trainer,
 * Q8: the rows move down one, and the label goes to row 1). Without the question it is hidden and no cursor stop
 */
class Fpl0Header extends FplHeader {
    constructor(fpl: Flightplan, cursorOff: () => void) {
        super(fpl, cursorOff);
    }

    public get isReadonly(): boolean {
        return !this.question;
    }

    protected commandStops(): HeaderStop[] {
        return ['delete'];
    }

    protected shownWithoutQuestion(): boolean {
        return false;
    }

    protected command(): void {
        //No command: the one stop is the question's
    }
}

/**
 * The header of a numbered plan, always in row 0 (4-4, 4-5; the trainer, 2026-12-07, Q3, Q5, Q9 and Follow-up 1; design
 * 7.1, 7.3 and 7.11): `Copy FPL 0?` (cells 7 to 17) on an empty plan, one stop; `Use? Inverted?` on a plan with
 * waypoints, two stops, `Use?` alone (7 to 10) and the whole header (7 to 20). `Use?` and ` Inverted?` are elements of
 * their own, so that the cursor on `Use?` leaves ` Inverted?` lit and without an underline (Follow-up 1).
 *
 * - `Copy FPL 0?`: ENT copies FPL 0's en route waypoints into the plan (`Flightplan.load`), and the cursor goes off (Q9).
 * - `Use?` copies the plan into FPL 0, `Use? Inverted?` in reverse order; then the core's ModeController.onFpl0Replaced
 *   (#503, #538), and FPL 0 shows with the cursor off (Q9). FPL 0 gets a copy of the list of legs, so that later edits
 *   of FPL 0 leave the plan unchanged (4-5).
 */
export class NumberedFplHeader extends FplHeader {
    public readonly isReadonly = false;

    constructor(private readonly props: PageProps, fpl: Flightplan, cursorOff: () => void) {
        super(fpl, cursorOff);
    }

    protected commandStops(): HeaderStop[] {
        return this.fpl.getLegs().length === 0 ? ['copy'] : ['use', 'useInverted'];
    }

    protected shownWithoutQuestion(): boolean {
        return true;
    }

    protected command(stop: HeaderStop): void {
        const fpl0 = this.props.memory.flightplans[0];
        if (stop === 'copy') {
            this.fpl.load(fpl0);
            this.cursorOff();
            return;
        }
        if (stop === 'useInverted') {
            fpl0.loadInverted(this.fpl);
        } else {
            fpl0.load(this.fpl);
        }
        this.props.modeController.onFpl0Replaced();
        this.cursorOff();
        this.props.pageManager.getMainPage()!.showFirstPage('FPL');
    }
}

/**
 * A page of the page type FPL: FPL 0, the plan the unit flies, or one of the numbered plans FPL 1 to FPL 25 (KLN 89 4-1
 * to 4-13; design of session 10, section 7). Both show their plan in the list control FlightplanList under a header
 * line (FplHeader); what differs (the header, the number of list rows, the column's choices, the view) is passed in by
 * the subclass.
 *
 * The page area: the header line on top while the list has three rows, else the list's four rows. A numbered plan
 * always has its header (`Use? Inverted?` or `Copy FPL 0?`) and three rows; FPL 0 has four rows, and three under the
 * header while `Delete FPL?` shows (the trainer, Q8).
 *
 * CRSR (design 7.3; the trainer, Q2 and Q9): on a numbered plan with waypoints the cursor goes to `Use?`, on an empty
 * plan to the blank row 1 (the subclass's placeCursor); on FPL 0 with waypoints to the column's label, also with the
 * list scrolled and during a Direct To off the plan, but to a procedure's header that is on the top row (the trainer,
 * 2026-12-28; #644), and on an empty FPL 0 to the blank row 1. The outer knob walks the stops of the header and of the
 * list (FplCursorController); counter-clockwise from the first stop, FPL 0's row 1 or a numbered plan's `Use?`, it goes
 * on to the mode field `Leg` of the frame and stops there (design of session 13, section 8.3). CLR with the cursor off
 * asks `Delete FPL?` (4-7; design 7.6).
 */
export abstract class FplPage extends FourLinePage {
    readonly pageType = 'FPL';
    abstract override readonly pageNumber: number;
    readonly children: UIElementChildren<FplPageChildren>;
    readonly cursorController: CursorController;
    protected readonly fpl: Flightplan;
    /** The list rows while `Delete FPL?` does not show */
    private readonly rows: 3 | 4;

    /**
     * @param props the services
     * @param idx the plan, 0 for FPL 0
     * @param options the list's options but the plan
     * @param header the page's header over the plan, given the function that turns the page's cursor off
     */
    protected constructor(props: PageProps, idx: number, options: Omit<FlightplanListOptions, 'fpl'>,
                          header: (fpl: Flightplan, cursorOff: () => void) => FplHeader) {
        super(props);
        this.fpl = props.memory.flightplans[idx];
        this.rows = options.rows;
        const list = new FlightplanList(props, {...options, fpl: this.fpl});
        //The header first: it is the first field, which the cursor comes to when CLR asks Delete FPL?
        this.children = new UIElementChildren<FplPageChildren>({
            header: header(this.fpl, () => this.cursorController.setCursorActive(false)),
            list,
        });
        this.cursorController = new FplCursorController(this.children, isActive => this.cursorChanged(isActive));
    }

    /** Puts the cursor, which CRSR has just turned on (on the first field's first stop), where the page wants it */
    protected abstract placeCursor(): void;

    /**
     * The page's cursor went on or off, by any key and wherever it is: the list keeps its view while it is on (#651). The
     * header asks `Delete FPL?` as the cursor comes on, and the question goes only with the cursor going off, so the list
     * gets its rows and its view for the question here, before the header and the list tick
     */
    private cursorChanged(isActive: boolean): void {
        const question = this.children.get('header').question;
        const list = this.children.get('list');
        list.setRows(question ? 3 : this.rows);
        list.setDeleteQuestion(question);
        list.setCursorOn(isActive);
    }

    public override cursorPressed(): boolean {
        const wasOn = this.isCursorActive();
        const handled = super.cursorPressed();
        if (!wasOn && this.isCursorActive()) {
            this.placeCursor();
        }
        return handled;
    }

    /**
     * CLR with the cursor off asks `Delete FPL?` and turns the cursor on, onto the question (4-7; design 7.6; the trainer,
     * Q8). The header is the first field and a stop while it asks, so the cursor comes to it. With the cursor on, CLR goes
     * to the field under the cursor
     */
    public override clear(): boolean {
        if (this.isCursorActive()) {
            return super.clear();
        }
        const header = this.children.get('header');
        header.ask();
        this.cursorController.setCursorActive(true);
        //Onto the question also in OBS mode, where the cursor turned on starts on the course (design of session 13, 8.2).
        //Not when it is there already: the cursor leaving the header drops the question
        if (this.cursorController.getCurrentFocusedField() !== header) {
            this.cursorController.focusField(header);
        }
        return true;
    }

    /**
     * OBS back to Leg (the KLN 89 trainer, 2026-12-08, section 2, for FPL 0, and 2027-01-01 for the numbered plans too).
     * With the course set on the unit it turns the cursor off from anywhere on the page, as CRSR does. With the course read
     * from the indicator the cursor stays on its field, and only a delete question of its row goes (#669); on the course
     * itself, where it stayed when the course became readable (#661), it goes off then too. `Delete FPL?` stays with the
     * cursor on it, wherever the course comes from (#744)
     */
    public override obsToLeg(): void {
        if (this.children.get('header').question) {
            return;
        }
        if (this.props.modeController.isObsReadFromIndicator() && !this.cursorController.hasCursorOnLeadingField()) {
            this.obsLeftCursor();
            return;
        }
        if (this.isCursorActive()) {
            this.cursorPressed();
        }
    }

    /**
     * Where OBS leaves the cursor on its field, in either direction, `Del XXXXX ?` and a header's `DELETE ...?` go, while a
     * half-typed waypoint, `MOVE? ` and `Delete FPL?` stay (the trainer, 2027-01-01; #669, #745)
     */
    public override obsLeftCursor(): void {
        this.children.get('list').closeDeleteQuestion();
    }

    /**
     * Shown again after another page covered it (MSG, NRST, D->, ALT) with the cursor off, the page is as newly opened: FPL 0
     * on the active leg, a numbered plan at its start; with the cursor on nothing changes, the view once the cursor is
     * off neither (the trainer, 2026-12-28; #665). CRSR on the message page counts by the state it leaves the cursor in
     */
    public override uncovered(): void {
        if (!this.isCursorActive()) {
            this.children.get('list').dropKeptView();
        }
    }

    render(): VNode {
        return (
            <pre>
                {this.children.get('header').render()}
                {this.children.get('list').render()}
            </pre>
        );
    }
}

/**
 * FPL 0, the plan the unit flies: four list rows, the column's choices of 4-13, the view that follows the active leg,
 * and the leg symbols and the live values (4-8 to 4-14). Its header shows only `Delete FPL?`. Emptying FPL 0 leaves the
 * engine without a plan leg: a plan leg that was active is dropped, a Direct To stays, off the plan (the trainer,
 * 2026-12-07, Q8; the core's ActiveWaypoint follows the plan's change)
 */
export class Fpl0Page extends FplPage {
    readonly pageNumber = 0;

    constructor(props: PageProps) {
        const column = props.memory.fplColumn;
        super(props, 0, {
            rows: 4,
            choices: FPL0_COLUMN,
            choice: {get: () => column.fpl0, set: (choice: FplColumnChoice) => column.fpl0 = choice},
            autoView: 'activeLeg',
            live: true,
            makeRoom: 'unlessInUse',
            //ENT on CHANGE APPR?: APT 8 of the approach's airport, on the loaded approach (5-9; design of session 18, 6.8);
            //on CHANGE SID? or CHANGE STAR?: APT 7 of the airport on the type's screen, on the loaded procedure (design of
            //session 20, 8.2; the STAR's the trainer's, 2026-12-11, F5)
            onChangeProcedure: (airport, procedure, type) => type === KLNLegType.APP
                ? Apt8Page.showForChange(props, airport, procedure.procedureName)
                : Apt7Page.showForChange(props, airport, procedure.procedureName, type as SidStarType),
        }, (fpl, cursorOff) => new Fpl0Header(fpl, cursorOff));
    }

    /**
     * With waypoints the column's label (the trainer, Q2), or a procedure's header on the top row, whose row cannot hold the
     * label (the trainer, 2026-12-28; #644), without a scroll; an empty plan's list starts on its blank row 1
     */
    protected placeCursor(): void {
        if (this.fpl.getLegs().length > 0) {
            this.children.get('list').focusTopRow();
        }
    }

    /**
     * The waypoint under the cursor on a waypoint row, the default of the Direct To page (3-33, rule 1; 4-12); null with
     * the cursor off or elsewhere (the label, the blank end position, an entry row)
     */
    public override shownWaypoint(): Facility | null {
        const idx = this.shownFplIdx();
        return idx === null ? null : this.fpl.getLegs()[idx].wpt;
    }

    /**
     * OBS back to Leg that turns the cursor off sets the view on the active leg anew in any case, also when nothing it
     * rests on differs (the trainer, 2026-12-28; #651; its reason is not known). A numbered plan keeps its view (the trainer,
     * 2027-01-01)
     */
    public override obsToLeg(): void {
        const wasOn = this.isCursorActive();
        super.obsToLeg();
        if (wasOn && !this.isCursorActive()) {
            this.children.get('list').dropKeptView();
        }
    }

    /** The index of the waypoint under the cursor (shownWaypoint), so that the Direct To flies that copy (#493) */
    public override shownFplIdx(): number | null {
        return this.children.get('list').cursorLeg();
    }
}

/**
 * A numbered plan, FPL 1 to FPL 25 (4-1 to 4-7): the header `Copy FPL 0?` while the plan is empty, else
 * `Use? Inverted?` (the trainer, 2026-12-07, Q4 and Q5), three list rows from waypoint 1, and the column's choices of
 * 4-4, which the numbered plans share. One class per slot (NUMBERED_FPL_PAGES), so that the page tree tells them apart
 */
export abstract class NumberedFplPage extends FplPage {

    protected constructor(props: PageProps, idx: number) {
        const column = props.memory.fplColumn;
        super(props, idx, {
            rows: 3,
            choices: NUMBERED_COLUMN,
            choice: {get: () => column.numbered, set: (choice: FplColumnChoice) => column.numbered = choice},
            autoView: 'firstWaypoints',
            live: false,
            makeRoom: 'always',
        }, (fpl, cursorOff) => new NumberedFplHeader(props, fpl, cursorOff));
    }

    /** With waypoints `Use?`, the first stop; an empty plan the blank row 1, skipping `Copy FPL 0?` (the trainer, Q9) */
    protected placeCursor(): void {
        if (this.fpl.getLegs().length === 0) {
            this.cursorController.focusField(this.children.get('list'));
        }
    }
}

/** The class of the slot of FPL `idx` */
function numberedFplPage(idx: number): new (props: PageProps) => NumberedFplPage {
    return class extends NumberedFplPage {
        readonly pageNumber = idx;

        constructor(props: PageProps) {
            super(props, idx);
        }
    };
}

/** FPL 1 to FPL 25, in order, each a class of its own */
export const NUMBERED_FPL_PAGES: readonly (new (props: PageProps) => NumberedFplPage)[] =
    Array.from({length: KLN89B_FLIGHTPLAN_COUNT - 1}, (_, i) => numberedFplPage(i + 1));
