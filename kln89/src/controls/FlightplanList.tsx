import {AirportFacility, Facility, FSComponent, VNode} from "@microsoft/msfs-sdk";
import {reportErrors} from "@klncore/ErrorEvent";
import {moveArcEntry} from "@klncore/data/flightplan/ArcEntryMove";
import {Flightplan, KLNFixType, KLNFlightplanLeg, KLNLegType, ProcedureInformation} from "@klncore/data/flightplan/Flightplan";
import {deleteFrontLegs, insertLegIntoFpl, roomSteps} from "@klncore/data/flightplan/FlightplanEdit";
import {flightplanColumn, FlightplanColumnValue, FlightplanColumnSources} from "@klncore/data/flightplan/FlightplanColumn";
import {NO_CHILDREN, PageProps} from "../pages/Page";
import {EnterResult, Field} from "../pages/CursorController";
import {autoTop, BLANK_END, EMPTY_ROW, FENCE, hasLeadingEmpty, HEADER, scrollTop, viewRows} from "./FlightplanView";
import {EMPTY_CONTENT, FlightplanRow, FlightplanRowContent} from "./FlightplanRow";
import {CellKind, columnCells, columnLabel, fpl0CellKind, FplColumnChoice, nextChoice} from "../data/flightplan/FplColumn";
import {ZONES} from "../data/Timezones";
import {ACTIVE_ARROW, LEG_FROM, LEG_TO} from "../data/Format";
import {WaypointEditor} from "./editors/WaypointEditor";
import {cellOffers} from "./IdentCells";
import {ScratchpadMessage, showScratchpad} from "./StatusColumn";
import {FplMakeRoomPage} from "../pages/FplMakeRoomPage";
import {WaypointTypePage} from "../pages/WaypointTypePage";
import {isSidStarFlyOver} from "@klncore/data/navdata/FlyOverWaypoints";
import {approachSuffix} from "../data/navdata/ApproachTexts";

/** What differs between the list of FPL 0 and the list of a numbered plan; passed in, never branched on the plan's index */
export interface FlightplanListOptions {
    fpl: Flightplan;
    /** The list rows at first: 3 under a numbered plan's header, 4 on FPL 0 (setRows changes it) */
    rows: 3 | 4;
    /** The column's choices, in the order CLR steps them */
    choices: readonly FplColumnChoice[];
    /** The column's choice, kept in the volatile memory */
    choice: { get(): FplColumnChoice; set(choice: FplColumnChoice): void };
    /** The view with the cursor off (design 7.2): the active leg's (FPL 0) or the first waypoints' (a numbered plan) */
    autoView: 'activeLeg' | 'firstWaypoints';
    /** The leg symbols, the active arrow and the live values of the plan the engine flies (FPL 0) */
    live: boolean;
    /**
     * A full plan at the first click of an entry (design 7.7): 'unlessInUse' asks the make-room question unless waypoint 1
     * is in use by the active leg or the Direct To (`roomSteps`), and refuses with `Fpl Is Full` then (FPL 0);
     * 'always' always asks, and ENT deletes waypoint 1 (a numbered plan, which has no active leg; the trainer, Q1 e)
     */
    makeRoom: 'unlessInUse' | 'always';
    /**
     * ENT on `CHANGE APPR?`, the header of FPL 0's approach under the cursor (5-9; design of session 18, section 6.8):
     * the approach's airport and the approach as loaded. Absent, ENT there does nothing
     */
    onChangeApproach?: (airport: AirportFacility, procedure: ProcedureInformation) => void;
}

/** The page area's lines the list can take: all four, the top one given to a header with three list rows */
const LINES = 4;
/** The stop of the column's label among the stops of the rows, which are positions in the sequence (0 and up) */
const LABEL = -1;
/** A position of the sequence: the row of an open entry, in front of the waypoint it is inserted before (4-5) */
const ENTRY_ROW = -3;
/** The value of the entry row and of the rows after it while the entry is open (4-4 figures) */
const ENTRY_DASHES = '----'.padStart(5, ' ');
/** The refusal of a full FPL 0 whose waypoint 1 is in use (C-1; the trainer, 2026-12-07, Q1 a and b) */
const FPL_FULL: ScratchpadMessage = ['Fpl Is', 'Full'];
/** The refusal of an entry in front of an approach waypoint (the trainer, 2026-10-15; design of session 18, 8.2; the program's text) */
const INVALID_ADD: ScratchpadMessage = ['Invald', 'Add'];
/** The refusal to delete an approach waypoint (design of session 18, section 8.2; the program's text) */
const INVALID_DEL: ScratchpadMessage = ['Invald', 'Del'];
/**
 * The answer of MOVE? when the present track does not meet the arc, and of CLR on an arc entry without a track (KLN 89 5-25;
 * the trainer, 2026-11-26 and the follow-up of 2026-12-11; the program's text). NAV 4's scan field posts it too
 */
export const NO_INTERCEPT: ScratchpadMessage = ['No', 'Intcpt'];
/** The header's prompts with the cursor on it, cells 8 to 22 (the trainer, 2026-12-10; design of session 18, 8.2; the program's texts) */
const CHANGE_APPROACH = 'CHANGE APPR?';
const DELETE_APPROACH = 'DELETE APPR?';
/** The cells of a header row's text, 8 to 22 */
const HEADER_CELLS = 15;

/** An open entry: the plan index the waypoint goes to, and whether that is the blank end position */
interface Entry {
    readonly at: number;
    readonly append: boolean;
}

/**
 * A field with several cursor stops of its own, which the outer knob walks before the cursor moves to the next field
 * (the FPL pages' cursor controller, FplPage.tsx). setFocused(true) on a field that had no cursor puts it on the first
 * stop
 */
export interface MultiStopField extends Field {
    /**
     * Moves the cursor to the next stop in the direction; false at the field's last (first) stop, where the cursor goes
     * on to the next (previous) field
     */
    stepStop(direction: 1 | -1): boolean;

    /** Puts the cursor on the field's last stop, when the cursor comes to it counter-clockwise */
    focusLastStop(): void;

    /**
     * Puts the cursor on the field's first stop, shown, when the cursor comes to it clockwise: from the mode field of the
     * frame to FPL 0's row 1, which the view may have scrolled away (design of session 13, sections 3a and 8.3)
     */
    focusFirstStop(): void;
}

export function isMultiStopField(field: Field): field is MultiStopField {
    return 'stepStop' in field;
}

/**
 * The waypoints of a flight plan, the list of the FPL pages (KLN 89 4-2, 4-4, 4-9, 4-13; the trainer, 2026-12-07, Q4 and
 * Q5; design of session 10, sections 7.1, 7.2 and 7.8). FPL 0 and the numbered plans share it; what differs comes in
 * the options.
 *
 * - **The rows** are a window over the sequence of FlightplanView: the waypoints, the blank end position `n:_____` while
 *   the plan has room, and on FPL 0 during a Direct To to waypoint 1 an empty row above them (`viewRows`). The list
 *   has four lines of the page area, of which it shows the bottom `rows`: four on FPL 0, three under a header (a
 *   numbered plan's, and FPL 0's `Delete FPL?`, the trainer, Q8). `setRows` switches at run time; the page shows its
 *   header in the line the list leaves, so that no two elements share it.
 * - **The view with the cursor off** is computed anew in every display tick: FPL 0 follows the active leg (`autoTop`),
 *   so that the sequencing scrolls it; a numbered plan shows its first waypoints. The last waypoint stays in the bottom
 *   row while the window does not reach the end.
 * - **The column** is computed once per display tick by the core's `flightplanColumn`, up to the largest index shown.
 *   The column's label (`>` and the choice) stands on the top row and hides its value.
 * - **The symbols in cell 7** (FPL 0 only): `leg-from` and `leg-to` on the rows of the active leg while the navigation
 *   is valid (4-8; flagged is `nav.distToActive === null`, a ruling of the plan); during a Direct To to a waypoint of
 *   the plan the active arrow on its row and no leg symbol (4-8, 4-12). The arrow flashes during the waypoint alert,
 *   dark on the dark tick, as NAV 1's (3-35, 4-10: on the FPL 0 page; design of session 10, section 11.4); the leg
 *   symbols stay lit (a call: the guide speaks of the arrow only).
 * - **The column's label** is a cursor stop, with the look of a data field: the name goes dark on the dark tick, the
 *   underline and the `>` stay lit (the trainer, Q2 and Follow-up 1). CLR there steps the choice, wrapping (4-13; Q5);
 *   the inner knob does nothing, except on the ETA, where it steps the zone of SET 2 and the label follows (Follow-up 2).
 * - **The cursor's stops** (design 7.3; the trainer, Q3): the waypoint rows and the blank end position, each a stop,
 *   with the label as the stop after the top visible row, wherever the window is scrolled; the empty row above
 *   waypoint 1 is none. The outer knob walks them and never wraps (#218). Clockwise the cursor goes down to the
 *   second-last list row and then the window scrolls under it (`scrollTop`), the bottom row keeping the last waypoint
 *   until the cursor reaches it; counter-clockwise it goes up to the top row and the window scrolls down. A row under
 *   the cursor has the look of a data field on its ident cells (Q3: cells 11 to 15 underlined).
 * - **A view the cursor scrolled stays** when the cursor goes off and on (Q2), until the active leg changes (FPL 0):
 *   the list keeps the active leg's instance and whether it was a Direct To from the moment the cursor scrolled, and a
 *   difference in a display tick with the cursor off returns it to the view that follows the active leg (D7.2; a ruling
 *   of the plan). While the cursor is on, the view stays where it is.
 * - **Entering a waypoint** (4-2, 4-5; design 7.4): the inner knob, or a key in keyboard mode, on the blank end position
 *   or a waypoint row opens an entry row there, the rows after it one number on and dashed while it is open; its ident
 *   field is one WaypointEditor of the list, with the fill-in, the approval, the Duplicate Waypoint page and the creation
 *   of a user waypoint, which the row draws (FlightplanRow). The view does not jump (#319). An entry that ends without a
 *   waypoint drops its row, the cursor on the row it stood in front of (#310). A full plan answers the first input first
 *   (startEntry, design 7.7). After the second ENT a fix that a SID or STAR flies over asks how it is flown
 *   (WaypointTypePage; 4-3, design 8); the waypoint goes in only once it has answered. Every change goes through the
 *   core's Flightplan, so that the engine (#551) and the store follow it.
 * - **Deleting a waypoint** (4-6; design 7.5): CLR on a waypoint row asks `Del XXXXX ?`; ENT deletes, the cursor on the
 *   waypoint that moved up (#242); CLR drops the question, the outer knob drops it and moves on (#317), the inner knob
 *   drops it and opens an entry in front of the waypoint (#317 b).
 * - **An approach in FPL 0** (5-7 to 5-9; the trainer, 2026-12-10; design of session 18, section 8): the window's items
 *   (FlightplanView) are the waypoints with **the header** in front of the approach's first waypoint and **the fence**
 *   `*NO WPT SEQ` after its MAP; the window's rules hold for them, the last waypoint pinned. The numbers run on across
 *   the approach; its rows have a blank separator and the suffix after the ident. A plan that starts with the header has
 *   an empty row above it, for the label. The header's row cannot hold the label: with the header on the top row the
 *   label does not show, and the cursor coming to the label scrolls one row up (the trainer, q5-fpl0-or1 and or4).
 *   The stops: the header is one, before the approach rows; the fence is none. With the cursor the header reads
 *   `CHANGE APPR?`, a prompt; CLR toggles it with `DELETE APPR?`, whose ENT removes the approach (an edit), the cursor
 *   on the row after it; ENT on `CHANGE APPR?` calls `onChangeApproach`. The inner knob on the header opens an en route
 *   entry in front of it (T27, the KLN 90B's #377); on an approach row it refuses with `Invald` / `Add`, and CLR there
 *   with `Invald` / `Del`, the arc's entry included. **A call:** with the cursor off and the approach's first waypoint
 *   active, the header takes the top row and the from waypoint is scrolled away (#239); the trainer record does not
 *   settle cell 7 there, so the header's row draws the leg-from symbol while the from waypoint's row is not shown.
 */
export class FlightplanList implements MultiStopField {
    /** The rows are the list's own and ticked by it, so that no walk order matters */
    readonly children = NO_CHILDREN;
    /** The page area's four lines, top first */
    private readonly lines: readonly FlightplanRow[];
    public isFocused: boolean = false;
    public readonly isReadonly: boolean = false;
    private rows: 3 | 4;
    /** The view the window shows: the position in the sequence of the top row, and the empty row above waypoint 1 */
    private top = 0;
    private leadingEmpty = false;
    /**
     * The view the cursor scrolled, kept with the cursor off until FPL 0's active leg changes: the leg and whether it was
     * a Direct To when the cursor scrolled; null while the view is the one with the cursor off
     */
    private held: { leg: KLNFlightplanLeg | null, directTo: boolean } | null = null;
    /** The cursor's stop: LABEL, or a position of the sequence */
    private stop: number = 0;
    /** The column's values; flightplanColumn reuses its objects */
    private readonly column: FlightplanColumnValue[] = [];
    private readonly sources: FlightplanColumnSources;
    /** The ident field of the entry row: one for the list, as only one entry is open at a time (design 7.4) */
    private readonly editor: WaypointEditor;
    /** The open entry, from its first input until its waypoint is in the plan or it ends without one */
    private entry: Entry | null = null;
    /** Whether the waypoint row under the cursor asks the delete question (design 7.5) */
    private question = false;
    /**
     * The arc entry whose row asks `MOVE? `, from CLR on it while the aircraft has a track until ENT or anything that ends
     * the question; held as the leg, so that a change of FPL 0 that takes the leg away ends the question (KLN 89 5-24; the
     * trainer, 2026-12-11)
     */
    private moveLeg: KLNFlightplanLeg | null = null;
    /** Whether the approach's header under the cursor reads `DELETE APPR?` rather than `CHANGE APPR?` */
    private approachQuestion = false;
    /** The items of the window, refilled by items() */
    private readonly itemBuffer: number[] = [];

    constructor(private readonly props: PageProps, private readonly options: FlightplanListOptions) {
        this.rows = options.rows;
        this.lines = [
            new FlightplanRow(false, this.isLineShown(0)),
            new FlightplanRow(false, this.isLineShown(1)),
            new FlightplanRow(false, this.isLineShown(2)),
            new FlightplanRow(true, this.isLineShown(3)),
        ];
        this.sources = {
            nav: props.memory.nav,
            modeController: props.modeController,
            magvar: props.magvar,
            groundspeed: 0,
        };
        this.editor = new WaypointEditor(props, {
            value: () => null,
            entered: facility => this.entered(facility),
            closed: () => this.entry = null,
            approval: true,
            unknown: 'creation',
            duplicates: (ident, facilities) => props.pageManager.getMainPage()!.selectDuplicateWaypoint(ident, facilities),
        });
        this.computeView();
    }

    /**
     * Gives the list three rows under a header line, or all four lines, from the next display tick. The page shows its
     * header in the top line while the list has three
     */
    public setRows(rows: 3 | 4): void {
        this.rows = rows;
    }

    /** The list rows: 3 under a header, 4 without one */
    public getRows(): 3 | 4 {
        return this.rows;
    }

    /** An entry is open (or waits for its approval and the insert), or the delete question shows */
    public get isEntered(): boolean {
        return this.entry !== null || this.question || this.moveLeg !== null;
    }

    /**
     * The position in the sequence of FlightplanView of the top visible row: the view of the last display tick, which
     * the screen shows, clamped to the plan of now
     */
    public topRowIdx(): number {
        return this.clampTop(this.top);
    }

    private clampTop(top: number): number {
        const length = this.sequenceLength();
        return length <= this.rows ? 0 : Math.max(0, Math.min(top, length - this.rows));
    }

    /** The plan index under the cursor, an approach waypoint's too; null while the cursor is not on a waypoint row */
    public cursorLeg(): number | null {
        if (!this.isFocused || this.stop === LABEL) {
            return null;
        }
        const value = this.valueAt(this.stop);
        return value >= 0 ? value : null;
    }

    /** Puts the cursor, which is on the list, on the column's label (CRSR on FPL 0 with waypoints; the trainer, Q2) */
    public focusLabel(): void {
        this.stop = LABEL;
        this.showLabel();
    }

    /**
     * The window's items (FlightplanView): the plan's waypoints by their index, the entry row in front of the waypoint it
     * is inserted before (or after the last, for an append), the header in front of an approach's first waypoint and the
     * fence after its MAP. One array, refilled at each call
     */
    private items(): number[] {
        const items = this.itemBuffer;
        items.length = 0;
        const legs = this.options.fpl.getLegs();
        const entryAt = this.entry !== null ? this.entry.at : -1;
        for (let i = 0; i < legs.length; i++) {
            if (i === entryAt) {
                items.push(ENTRY_ROW);
            }
            if (startsApproach(legs, i)) {
                items.push(HEADER);
            }
            items.push(i);
            if (legs[i].type === KLNLegType.APP && legs[i].fixType === KLNFixType.MAP) {
                items.push(FENCE);
            }
        }
        if (entryAt === legs.length) {
            items.push(ENTRY_ROW);
        }
        return items;
    }

    /** Whether the sequence starts with an empty row: a Direct To to waypoint 1, or a plan that starts with a header */
    private hasLeadingEmpty(items: readonly number[]): boolean {
        return hasLeadingEmpty(items, this.leadingEmpty);
    }

    /**
     * Whether the blank end position shows: the plan takes another waypoint (4-2; #241), the entry row counted as one;
     * an entry at the blank end stands in its place
     */
    private blankEndShown(): boolean {
        if (this.entry === null) {
            return this.hasRoom();
        }
        return !this.entry.append && this.options.fpl.fits(2, 0);
    }

    /** The length of the sequence S: [EMPTY_ROW if leading], the items, [BLANK_END if shown] */
    private sequenceLength(items: readonly number[] = this.items()): number {
        return (this.hasLeadingEmpty(items) ? 1 : 0) + items.length + (this.blankEndShown() ? 1 : 0);
    }

    /** What the position of the sequence holds: a plan index, BLANK_END, EMPTY_ROW, ENTRY_ROW, HEADER or FENCE */
    private valueAt(position: number, items: readonly number[] = this.items()): number {
        const index = this.hasLeadingEmpty(items) ? position - 1 : position;
        if (index < 0) {
            return EMPTY_ROW;
        }
        return index < items.length ? items[index] : BLANK_END;
    }

    /** The position in the sequence of the value (a plan index, ENTRY_ROW, HEADER or BLANK_END); -1 where none holds it */
    private positionOfValue(value: number): number {
        const items = this.items();
        for (let position = 0; position < this.sequenceLength(items); position++) {
            if (this.valueAt(position, items) === value) {
                return position;
            }
        }
        return -1;
    }

    /** Whether the value is the plan index of an approach waypoint, a row the pilot cannot edit (design of session 18, 8.2) */
    private isApproachLeg(value: number): boolean {
        return value >= 0 && this.options.fpl.getLegs()[value]?.type === KLNLegType.APP;
    }

    /**
     * The position in the sequence below which the label's stop comes: the top visible row, or the row above it where
     * the top row is a header, whose row cannot hold the label (showLabel scrolls to it)
     */
    private labelRow(items: readonly number[]): number {
        const top = this.topRowIdx();
        return this.valueAt(top, items) === HEADER ? top - 1 : top;
    }

    /**
     * The cursor's stops in the order of the outer knob: the positions of the sequence that are a row with a number
     * (a waypoint or the blank end) or a header, with LABEL in front of the first one below the label's row (Q3; the
     * trainer, 2026-12-10, q5-fpl0-or1 to or7). The empty row and the fence are none
     */
    private stops(): number[] {
        const items = this.items();
        const labelRow = this.labelRow(items);
        const stops: number[] = [];
        for (let position = 0; position < this.sequenceLength(items); position++) {
            if (position > labelRow && stops.indexOf(LABEL) === -1) {
                stops.push(LABEL);
            }
            const value = this.valueAt(position, items);
            if (value !== EMPTY_ROW && value !== FENCE) {
                stops.push(position);
            }
        }
        if (stops.indexOf(LABEL) === -1) {
            stops.push(LABEL);
        }
        return stops;
    }

    /**
     * The stop at the position, or the stop before it where the position holds none or lies past the end: the cursor's
     * place after an edit
     */
    private stopAtOrBefore(position: number): number {
        const stops = this.stops().filter(stop => stop !== LABEL);
        for (let i = stops.length - 1; i >= 0; i--) {
            if (stops[i] <= position) {
                return stops[i];
            }
        }
        return stops.length > 0 ? stops[0] : LABEL;
    }

    /** The stop that holds the value, or the last row's where none does: the cursor's place after a deletion */
    private stopOfValue(value: number): number {
        const position = this.positionOfValue(value);
        return this.stopAtOrBefore(position === -1 ? Number.MAX_VALUE : position);
    }

    public stepStop(direction: 1 | -1): boolean {
        const stops = this.stops();
        if (stops.indexOf(this.stop) === -1) {
            //The plan got shorter under the cursor: its stop is the last one left
            this.stop = stops[stops.length - 1];
        }
        const next = stops.indexOf(this.stop) + direction;
        if (next < 0 || next >= stops.length) {
            return false;
        }
        this.stop = stops[next];
        this.approachQuestion = false;
        this.scrollToStop(direction);
        return true;
    }

    /**
     * Scrolls the window to the stop as the outer knob does in the direction (scrollTop); a scrolled view is held until
     * the active leg or the Direct To changes (computeView). On the label only where the header has the top row
     */
    private scrollToStop(direction: 1 | -1): void {
        if (this.stop === LABEL) {
            this.showLabel();
            return;
        }
        const current = this.topRowIdx();
        this.scrollTo(scrollTop(current, this.stop, this.rows, direction, this.items(), this.blankEndShown(), this.leadingEmpty));
    }

    /** Puts the window's top row at the position, as the cursor scrolls it: a view that changed is held (computeView) */
    private scrollTo(top: number): void {
        const current = this.topRowIdx();
        this.top = top;
        if (this.topRowIdx() !== current) {
            const active = this.props.memory.nav.activeWaypoint;
            this.held = {leg: active.getActiveLeg(), directTo: active.isDctNavigation()};
        }
    }

    /**
     * The cursor on the label: where the header has the top row, whose row cannot hold the label, the window scrolls one
     * row up (the trainer, 2026-12-10, q5-fpl0-or1: `>Dis` on the empty row above the header)
     */
    private showLabel(): void {
        const top = this.topRowIdx();
        if (this.valueAt(top) === HEADER) {
            this.scrollTo(top - 1);
        }
    }

    /**
     * Scrolls the window as little as needed to show the position: up to it when it lies above the window, else so that
     * it is no lower than the second-last list row where the window does not reach the end, as the outer knob scrolls
     * (scrollTop). A row the window shows stays where it is (#319)
     */
    private reveal(position: number): void {
        const current = this.topRowIdx();
        this.top = this.clampTop(position < current ? position : Math.max(current, position - (this.rows - 2)));
    }

    public focusLastStop(): void {
        const stops = this.stops();
        this.stop = stops[stops.length - 1];
        if (this.stop === LABEL) {
            this.showLabel();
        }
    }

    /**
     * The first stop of the window scrolled to its top, row 1 above the window included: the window scrolls up to it.
     * Where the sequence starts with an empty row, that is the label on it (the trainer, 2026-12-10, q5-fpl0-or1: from
     * `Leg` clockwise to `>Dis` over the header)
     */
    public focusFirstStop(): void {
        this.scrollTo(0);
        this.stop = this.stops()[0];
    }

    public render(): VNode {
        const l = this.lines;
        return (<span>{l[0].render()}{l[1].render()}{l[2].render()}{l[3].render()}</span>);
    }

    /** Works out what each row shows and has the row draw it, in this one display tick */
    public tick(blink: boolean): void {
        this.computeView();
        const fpl = this.options.fpl;
        const legs = fpl.getLegs();
        if (this.moveLeg !== null && legs.indexOf(this.moveLeg) === -1) {
            this.moveLeg = null; //FPL 0 changed under the question: the leg is gone (the trainer, 2026-12-11)
        }
        const items = this.items();
        const shown = viewRows(items, this.rows, this.top, this.blankEndShown(), this.leadingEmpty);

        const lastLeg = Math.max(...shown);
        if (lastLeg >= 0) {
            this.sources.groundspeed = this.props.gps.groundspeed;
            flightplanColumn(fpl, this.sources, lastLeg, this.column);
        }

        const choice = this.options.choice.get();
        const obsMode = this.props.modeController.isObsModeActive();
        const label = columnLabel(choice, obsMode, this.props.timezones.current().code);
        const zoneNow = this.props.timezones.toZone(this.props.clock.now());
        const offset = LINES - this.rows;
        const onRow = this.isFocused && this.stop !== LABEL;
        const cursorValue = onRow ? this.valueAt(Math.min(this.stop, this.sequenceLength(items) - 1), items) : EMPTY_ROW;
        const entryAt = this.entry !== null ? this.entry.at : Number.MAX_VALUE;
        const blankNumber = legs.length + (this.entry !== null ? 1 : 0) + 1;
        const alert = this.props.memory.nav.waypointAlert;
        for (let line = 0; line < LINES; line++) {
            const row = this.lines[line];
            row.setVisible(this.isLineShown(line));
            if (line < offset) {
                row.tick(blink);
                continue;
            }
            const content = row.content;
            const idx = shown[line - offset];
            Object.assign(content, EMPTY_CONTENT);
            if (idx === EMPTY_ROW) {
                //A row with nothing: the content as reset
            } else if (idx === BLANK_END) {
                setContent(content, ' ', blankNumber, '_____', '     ');
            } else if (idx === ENTRY_ROW) {
                const open = this.editor.openEntryCells();
                setContent(content, ' ', entryAt + 1, open !== null ? open.cells : '     ', ENTRY_DASHES);
                content.entryCursor = open !== null ? open.cursor : null;
            } else if (idx === HEADER) {
                content.kind = 'header';
                content.symbol = this.headerSymbol(shown);
                content.headerFocused = onRow && cursorValue === HEADER;
                content.header = this.headerText(legs, content.headerFocused);
            } else if (idx === FENCE) {
                content.kind = 'fence';
            } else if (idx >= entryAt) {
                //After the entry row: one number on, and dashed while the entry is open (4-4 figures)
                setContent(content, this.symbol(idx), idx + 2, '', ENTRY_DASHES);
                setWaypointCells(content, legs[idx]);
            } else {
                const value = columnCells(choice, this.cellKind(idx, choice, obsMode), this.column[idx], this.props.unitFormat, zoneNow);
                setContent(content, this.symbol(idx), idx + 1, '', value);
                setWaypointCells(content, legs[idx]);
                content.question = this.question && onRow && idx === cursorValue;
                content.move = this.moveLeg !== null && legs[idx] === this.moveLeg;
            }
            content.symbolFlashes = alert && content.symbol === ACTIVE_ARROW;
            //The header's row cannot hold the label (the trainer, 2026-12-10, q5-fpl0-or4 and q5-fpl0-rnav05)
            const labelLine = line === offset && idx !== HEADER;
            content.label = labelLine ? label : null;
            content.labelFocused = labelLine && this.isFocused && this.stop === LABEL;
            content.identFocused = onRow && idx === cursorValue && idx !== HEADER;
            row.tick(blink);
        }
    }

    /**
     * Cells 8 to 22 of the approach's header: with the cursor its prompt, `CHANGE APPR?` or after CLR `DELETE APPR?`
     * (the trainer, 2026-12-10; T26); else the approach's name, the conversion's displayName (`NDB   23   KUGN`, type in
     * cell 8, runway in 14, airport in 19)
     */
    private headerText(legs: KLNFlightplanLeg[], focused: boolean): string {
        if (focused) {
            return (this.approachQuestion ? DELETE_APPROACH : CHANGE_APPROACH).padEnd(HEADER_CELLS, ' ');
        }
        const first = legs[firstApproachLeg(legs)];
        return (first?.procedure?.displayName ?? '').padEnd(HEADER_CELLS, ' ').substring(0, HEADER_CELLS);
    }

    /**
     * Cell 7 of the header's row (a call, the class comment): the leg-from symbol while the active leg is the plan leg to
     * the approach's first waypoint and the row of its from waypoint is not shown, so that the leg keeps its from mark
     * with the from waypoint scrolled away (the trainer, 2026-10-15, #239)
     */
    private headerSymbol(shown: readonly number[]): string {
        const first = firstApproachLeg(this.options.fpl.getLegs());
        const fromMark = first > 0 && this.symbol(first) === LEG_TO && shown.indexOf(first - 1) === -1;
        return fromMark ? LEG_FROM : ' ';
    }

    /** Whether the line of the page area is one of the list's: the bottom `rows` */
    private isLineShown(line: number): boolean {
        return line >= LINES - this.rows;
    }

    /** Whether the plan takes another waypoint (4-2; #241) */
    private hasRoom(): boolean {
        return this.options.fpl.fits(1, 0);
    }

    /**
     * The view of this display tick: kept while the cursor is on, and with the cursor off while a view the cursor
     * scrolled is held; else the view with the cursor off (design 7.2)
     */
    private computeView(): void {
        if (this.isFocused) {
            return;
        }
        const active = this.props.memory.nav.activeWaypoint;
        if (this.held !== null) {
            //A numbered plan has no active leg: its scrolled view stays while the page shows (the trainer, Q4)
            if (!this.options.live || (active.getActiveLeg() === this.held.leg && active.isDctNavigation() === this.held.directTo)) {
                return;
            }
            this.held = null;
        }
        if (this.options.autoView === 'firstWaypoints') {
            this.top = 0;
            this.leadingEmpty = false;
            return;
        }
        const view = autoTop(this.items(), active.getActiveFplIdx(), active.isDctNavigation());
        this.top = view.top;
        this.leadingEmpty = view.leadingEmpty;
    }

    /** What the column shows beside the waypoint: FPL 0 by the active leg (fpl0CellKind), a numbered plan from waypoint 2 */
    private cellKind(idx: number, choice: FplColumnChoice, obsMode: boolean): CellKind {
        if (!this.options.live) {
            return idx === 0 ? 'blank' : 'value';
        }
        const nav = this.props.memory.nav;
        const active = nav.activeWaypoint;
        return fpl0CellKind(idx, active.getActiveFplIdx(), active.isDctNavigation(), obsMode, nav.distToActive === null, null, choice);
    }

    /**
     * Cell 7 of the waypoint's row. OBS mode is a Direct To in the engine, so the Direct To rule gives what the trainer
     * showed there: the arrow beside the active row and no FROM mark on the row before it (the trainer, 2026-12-08,
     * follow-up; design 7.3)
     */
    private symbol(idx: number): string {
        if (!this.options.live) {
            return ' ';
        }
        const nav = this.props.memory.nav;
        const activeIdx = nav.activeWaypoint.getActiveFplIdx();
        //The arrow too shows only while the navigation is valid (4-8; a ruling of the review of session 10)
        if (activeIdx === -1 || nav.distToActive === null) {
            return ' ';
        }
        if (nav.activeWaypoint.isDctNavigation()) {
            return idx === activeIdx ? ACTIVE_ARROW : ' ';
        }
        if (idx === activeIdx) {
            return LEG_TO;
        }
        return idx === activeIdx - 1 ? LEG_FROM : ' ';
    }

    /**
     * The outer knob: in an open entry it moves the entry's cursor (WaypointEditor); on the delete question it drops the
     * question and moves the cursor on (#317), to the next field where the list has no stop left that way
     */
    outerLeft(): boolean {
        return this.turnOuter(-1);
    }

    outerRight(): boolean {
        return this.turnOuter(1);
    }

    private turnOuter(direction: 1 | -1): boolean {
        if (this.entry !== null) {
            return direction === 1 ? this.editor.outerRight() : this.editor.outerLeft();
        }
        if (this.question || this.moveLeg !== null) {
            this.question = false;
            this.moveLeg = null; //An outer click ends MOVE? and moves the cursor on (the trainer, 2026-12-11)
            return this.stepStop(direction);
        }
        return false;
    }

    innerLeft(): boolean {
        return this.turnInner(-1);
    }

    innerRight(): boolean {
        return this.turnInner(1);
    }

    /**
     * The inner knob. On the label it steps the zone of the ETA (stepZone). In an open entry it steps the cell under the
     * entry's cursor. On a waypoint row, an approach's header or the blank end position it starts an entry, its first
     * click giving the SET 5 character with its fill-in (#374): at the blank end an append, on a waypoint or the header an
     * entry row in front of it (4-5; T27); on the delete question it drops the question first (#317 b). A full plan
     * answers the click first (startEntry). On an approach waypoint it refuses with `Invald` / `Add` and opens nothing
     * (the trainer, 2026-10-15; design of session 18, 8.2)
     */
    private turnInner(direction: 1 | -1): boolean {
        if (this.stop === LABEL) {
            return this.stepZone(direction);
        }
        if (this.entry !== null) {
            if (this.editor.openEntryCells() === null) {
                return true; //The entry waits for its approval or for the step after it
            }
            return direction === 1 ? this.editor.innerRight() : this.editor.innerLeft();
        }
        if (this.moveLeg !== null) {
            this.moveLeg = null; //An inner click ends MOVE? silently: no Invald / Add, no entry (the trainer, 2026-12-11)
            return true;
        }
        if (this.isApproachLeg(this.valueAt(this.stop))) {
            showScratchpad(this.props.bus, INVALID_ADD);
            return true;
        }
        this.question = false;
        this.approachQuestion = false;
        return this.startEntry(editor => direction === 1 ? editor.innerRight() : editor.innerLeft());
    }

    /**
     * The inner knob on the label of the ETA steps the zone of SET 2, wrapping as SET 2's field does, and the label
     * follows; the cursor stays (4-13; the trainer, 2026-12-07, Follow-up 2). On the other choices it does nothing (Q5)
     */
    private stepZone(step: 1 | -1): boolean {
        if (this.options.choice.get() !== 'eta') {
            return false;
        }
        const timezones = this.props.timezones;
        timezones.setIndex((timezones.index() + step + ZONES.length) % ZONES.length);
        return true;
    }

    /**
     * Starts an entry at the stop of the cursor and gives the editor its first input. A plan without room answers first,
     * before any character (design 7.7; the trainer, Q1): FPL 0 refuses with `Fpl Is Full` while waypoint 1 cannot go
     * (roomSteps gives null), and nothing else changes; otherwise the make-room question (FplMakeRoomPage), whose ENT
     * deletes the front waypoints roomSteps names (waypoint 1 on a numbered plan) and opens the entry on the same
     * waypoint, now one number up, with this first input applied: the trainer's "last ident used" pending after the
     * question was the fill-in of the click that asked (a reading of the trainer, Q1 c)
     * @param first the first input: a click of the inner knob or a key of the PC keyboard
     * @returns false where the cursor is on no row that takes an entry
     */
    private startEntry(first: (editor: WaypointEditor) => void): boolean {
        const value = this.valueAt(this.stop);
        const legs = this.options.fpl.getLegs();
        //In front of the header, the approach's first waypoint: the waypoint goes in before the approach (T27; #377)
        const at = value === BLANK_END ? legs.length : value === HEADER ? firstApproachLeg(legs) : value;
        if (at < 0) {
            return false;
        }
        if (this.hasRoom()) {
            this.openEntry(at, first);
            return true;
        }
        if (this.frontStepsToDelete() === null) {
            showScratchpad(this.props.bus, FPL_FULL);
            return true;
        }
        const mainPage = this.props.pageManager.getMainPage()!;
        mainPage.pushPage(new FplMakeRoomPage(this.props, mainPage, () => {
            //Asked again at ENT: the active leg or a Direct To may have put waypoint 1 in use while the question showed
            const count = this.frontStepsToDelete();
            if (count === null) {
                showScratchpad(this.props.bus, FPL_FULL);
                return;
            }
            deleteFrontLegs(this.options.fpl, count);
            this.openEntry(Math.max(0, at - count), first);
        }, () => undefined));
        return true;
    }

    /**
     * The legs to delete from the front of a full plan for one more waypoint: waypoint 1 on a numbered plan; on FPL 0 the
     * first step of roomSteps, or null while waypoint 1 is in use by the active leg or the Direct To (C-1)
     */
    private frontStepsToDelete(): number | null {
        if (this.options.makeRoom === 'always') {
            return 1;
        }
        const steps = roomSteps(this.options.fpl.getLegs(), this.props.memory.nav.activeWaypoint, 1, 0);
        return steps === null ? null : steps[0];
    }

    /** Opens the entry row at the plan index, with the cursor on it, and gives the editor its first input */
    private openEntry(at: number, first: (editor: WaypointEditor) => void): void {
        this.entry = {at, append: at === this.options.fpl.getLegs().length};
        this.stop = this.positionOfValue(ENTRY_ROW);
        this.reveal(this.stop);
        first(this.editor);
    }

    /**
     * The approved waypoint of the entry goes into the plan through the core's insertLegIntoFpl, so that the engine
     * (#551) and the store follow it; the cursor goes to the row after it: the waypoint or the approach's header it was
     * inserted in front of (the trainer, 2026-10-15 and 2026-12-07), or the new blank end position (4-2). The leg comes
     * from legFor, which may ask the pilot first and drop the entry
     */
    private entered(facility: Facility): void {
        const entry = this.entry;
        if (entry !== null) {
            reportErrors(this.insertEntered(entry, facility), this.props.bus);
        }
    }

    private async insertEntered(entry: Entry, facility: Facility): Promise<void> {
        const fpl = this.options.fpl;
        const edits = fpl.editCount;
        const leg = await this.legFor(entry, facility);
        if (this.entry !== entry) {
            return; //The entry ended in the meantime (CRSR, a power-off), or another one is open now
        }
        this.entry = null;
        if (leg === null) {
            return; //The entry row drops, the cursor on the row it stood in front of
        }
        if (fpl.editCount !== edits) {
            return; //The plan changed while the pilot was asked: the index of the entry may name another place now
        }
        insertLegIntoFpl(fpl, this.props.memory.nav.activeWaypoint, entry.at, leg);
        this.stop = this.stopAtOrBefore(this.positionOfValue(entry.at) + 1);
        this.reveal(this.stop);
    }

    /**
     * The leg of an approved waypoint, or null where the entry drops without one: the step between the approval and the
     * insert. A fix that a SID or STAR flies over (the core's isSidStarFlyOver, #77) asks how it is flown first
     * (WaypointTypePage; KLN 89 4-3, design 8): SID/STAR? makes the leg a fly-over, which the store keeps in its trailer;
     * CLR drops the entry. An entry that ended while the airport was loading asks nothing; insertEntered drops it
     */
    private async legFor(entry: Entry, facility: Facility): Promise<KLNFlightplanLeg | null> {
        const plain: KLNFlightplanLeg = {wpt: facility, type: KLNLegType.USER};
        // The parentheses are needed: Coherent GT cannot parse an await right after a prefix operator (the build checks)
        if (!(await isSidStarFlyOver(facility, this.props.facilityLoader)) || this.entry !== entry) {
            return plain;
        }
        const sidStar = await WaypointTypePage.ask(this.props, this.props.pageManager.getMainPage()!, facility, entry.at + 1);
        if (sidStar === null) {
            return null;
        }
        return sidStar ? {wpt: facility, type: KLNLegType.USER, flyOver: true} : plain;
    }

    isEnterAccepted(): boolean {
        if (this.entry !== null) {
            return this.editor.isEnterAccepted();
        }
        return this.question || this.moveLeg !== null || this.onHeader();
    }

    /** Whether the cursor is on an approach's header */
    private onHeader(): boolean {
        return this.isFocused && this.stop !== LABEL && this.valueAt(this.stop) === HEADER;
    }

    /**
     * ENT: in an open entry the editor's (the look-up, then the approval); on the delete question it deletes the
     * waypoint, and the cursor goes to the row that moved up into its place (#242), else to the blank end position or
     * the last row left; on the approach's header the header's prompt (enterHeader)
     */
    enter(): Promise<EnterResult> {
        if (this.entry !== null) {
            return this.editor.enter();
        }
        if (this.onHeader()) {
            this.enterHeader();
            return Promise.resolve(EnterResult.Handled_Keep_Focus);
        }
        if (this.moveLeg !== null) {
            this.enterMove(this.moveLeg);
            return Promise.resolve(EnterResult.Handled_Keep_Focus);
        }
        if (!this.question) {
            return Promise.resolve(EnterResult.Not_Handled);
        }
        this.question = false;
        const idx = this.cursorLeg();
        if (idx !== null) {
            const items = this.items();
            const k = items.indexOf(idx);
            //The row after it, by what it holds: a waypoint one index lower after the deletion, a header, the blank end
            let next = k + 1 < items.length ? items[k + 1] : BLANK_END;
            if (next >= 0) {
                next--;
            }
            this.options.fpl.deleteLeg(idx);
            this.stop = this.stopOfValue(next);
            this.reveal(this.stop);
        }
        return Promise.resolve(EnterResult.Handled_Keep_Focus);
    }

    /**
     * ENT on `MOVE? `: the core moves the entry to the intercept of the present track with the arc and the row shows the
     * new ident, the cursor staying; a track that misses the arc posts `No` / `Intcpt` and keeps the entry (KLN 89 5-24,
     * 5-25; the trainer, 2026-11-26 and 2026-12-11). The question ends either way
     */
    private enterMove(leg: KLNFlightplanLeg): void {
        this.moveLeg = null;
        const idx = this.options.fpl.getLegs().indexOf(leg);
        if (idx === -1) {
            return;
        }
        if (moveArcEntry(this.options.fpl, idx, this.props.memory.nav.activeWaypoint, this.props.gps) === 'noIntercept') {
            showScratchpad(this.props.bus, NO_INTERCEPT);
        }
    }

    /**
     * ENT on the approach's header (the trainer, 2026-12-10; design of session 18, section 8.2): `DELETE APPR?` removes the
     * approach, an edit after which the engine activates the nearest leg (#551), and the cursor goes to the row after
     * it, the waypoint that followed the approach or the blank end; `CHANGE APPR?` hands the approach to the page
     * (onChangeApproach), which shows APT 8 of its airport (design 6.8)
     */
    private enterHeader(): void {
        const fpl = this.options.fpl;
        const legs = fpl.getLegs();
        const first = firstApproachLeg(legs);
        if (first < 0) {
            return;
        }
        if (!this.approachQuestion) {
            const leg = legs[first];
            this.options.onChangeApproach?.(leg.parentFacility!, leg.procedure!);
            return;
        }
        this.approachQuestion = false;
        let after = first;
        while (after < legs.length && legs[after].type === KLNLegType.APP) {
            after++;
        }
        //The waypoint after the approach takes the index of its first waypoint
        const next = after < legs.length ? first : BLANK_END;
        fpl.removeProcedure(KLNLegType.APP);
        this.stop = this.stopOfValue(next);
        this.reveal(this.stop);
    }

    /**
     * CLR: on the label it steps the column's choice, and from the last to the first (4-4, 4-13; the trainer, Q5); in an
     * open entry it closes the entry, and the entry row drops (#310); on a waypoint row it asks the delete question, and
     * on the question it drops it (4-6). On the approach's header it turns `CHANGE APPR?` into `DELETE APPR?` and back
     * (T26); on an approach waypoint it refuses with `Invald` / `Del` (design of session 18, section 8.2), except on the
     * entry of a DME arc, which asks `MOVE? ` while the aircraft has a track (enterMove) and answers `No` / `Intcpt` at
     * once without one (KLN 89 5-24; the trainer, 2026-12-11), and on `MOVE? ` a second CLR ends it
     */
    clear(): boolean {
        if (this.stop === LABEL) {
            const choice = this.options.choice;
            choice.set(nextChoice(this.options.choices, choice.get()));
            return true;
        }
        if (this.entry !== null) {
            return this.editor.clear();
        }
        if (this.question) {
            this.question = false;
            return true;
        }
        if (this.moveLeg !== null) {
            this.moveLeg = null; //A second CLR ends MOVE?, the cursor kept
            return true;
        }
        if (this.onHeader()) {
            this.approachQuestion = !this.approachQuestion;
            return true;
        }
        const idx = this.cursorLeg();
        if (idx !== null && this.isApproachLeg(idx)) {
            const leg = this.options.fpl.getLegs()[idx];
            if (leg.arcData === undefined) {
                showScratchpad(this.props.bus, INVALID_DEL);
            } else if (this.props.gps.getTrackTrueRespectingGroundspeed() === null) {
                showScratchpad(this.props.bus, NO_INTERCEPT); //No track: no question (the trainer)
            } else {
                this.moveLeg = leg;
            }
            return true;
        }
        if (idx !== null) {
            this.question = true;
            return true;
        }
        return false;
    }

    isClearAccepted(): boolean {
        if (this.stop === LABEL || this.question || this.moveLeg !== null) {
            return true;
        }
        if (this.entry !== null) {
            return this.editor.isClearAccepted();
        }
        return this.cursorLeg() !== null || this.onHeader();
    }

    /**
     * A key of the PC keyboard: in an open entry it types into the cell under the entry's cursor; on a waypoint row, the
     * blank end position or the delete question it starts an entry with that key, as the inner knob does with its click
     * (design 7.12). A key the first cell does not offer changes nothing. Not on the label: Delete reaches it as CLR
     * (KLN89BCore)
     */
    keyboard(key: string): boolean {
        if (this.stop === LABEL) {
            return false;
        }
        if (this.entry !== null) {
            return this.editor.openEntryCells() !== null && this.editor.keyboard(key);
        }
        if (!cellOffers(0, key)) {
            return false;
        }
        if (this.moveLeg !== null) {
            this.moveLeg = null; //As the inner knob: MOVE? ends silently
            return true;
        }
        if (this.isApproachLeg(this.valueAt(this.stop))) {
            showScratchpad(this.props.bus, INVALID_ADD);
            return true;
        }
        this.question = false;
        this.approachQuestion = false;
        return this.startEntry(editor => editor.keyboard(key));
    }

    /**
     * D-> during an open entry or the delete question (MainPage.directToPressed): the entry row drops and the question
     * goes, and the cursor stays on its stop, so that the Direct To page offers the waypoint of that row (3-33, rule 1)
     * and the list shows it under the cursor again once the page closes. After an entry that is the waypoint the entry
     * stood in front of, or the blank end position after an append, as when an entry ends without a waypoint (#310)
     */
    public closeEntry(): void {
        this.question = false;
        this.moveLeg = null;
        this.approachQuestion = false;
        this.editor.setFocused(false);
        this.entry = null;
        this.editor.setFocused(this.isFocused);
    }

    /**
     * The cursor comes to the list on its first stop: the top visible row, or the label above the empty row. The cursor
     * leaving it (CRSR) closes an open entry, whose row drops, and the delete question
     */
    setFocused(focused: boolean): void {
        if (!focused) {
            this.question = false;
            this.moveLeg = null;
            this.approachQuestion = false;
            this.editor.setFocused(false);
            this.entry = null;
        } else if (!this.isFocused) {
            this.stop = this.stops()[0];
            if (this.stop === LABEL) {
                this.showLabel();
            }
        }
        this.editor.setFocused(focused);
        this.isFocused = focused;
    }
}

/**
 * Cells 10 to 16 of a waypoint's row: the separator, `:` for an en route waypoint and a blank for an approach waypoint
 * (the trainer, 2026-12-10, report section 2), and the ident in 11 to 15 with an approach waypoint's suffix right
 * after it (5-8: `UGi`, `RW23m`), in cell 16 after an ident of five letters (`LEESRi`, the trainer's q5-fpl0-rnav05)
 */
function setWaypointCells(content: FlightplanRowContent, leg: KLNFlightplanLeg): void {
    const approach = leg.type === KLNLegType.APP;
    const cells = (leg.wpt.icaoStruct.ident + (approach ? approachSuffix(leg.fixType) : '')).padEnd(6, ' ');
    content.separator = approach ? ' ' : ':';
    content.ident = cells.substring(0, 5);
    content.suffix = cells.charAt(5);
}

/** Whether the leg at the index is the first of an approach: the header's place (design of session 18, section 8.1) */
function startsApproach(legs: readonly KLNFlightplanLeg[], index: number): boolean {
    return legs[index].type === KLNLegType.APP && (index === 0 || legs[index - 1].type !== KLNLegType.APP);
}

/** The index of the approach's first waypoint, -1 without an approach. FPL 0 holds one approach at most: a load replaces it */
function firstApproachLeg(legs: readonly KLNFlightplanLeg[]): number {
    return legs.findIndex(leg => leg.type === KLNLegType.APP);
}

function setContent(content: FlightplanRowContent, symbol: string, number: number, ident: string, value: string): void {
    content.symbol = symbol;
    content.number = number;
    content.ident = ident;
    content.value = value;
}
