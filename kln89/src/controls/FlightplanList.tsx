import {Facility, FSComponent, VNode} from "@microsoft/msfs-sdk";
import {reportErrors} from "@klncore/ErrorEvent";
import {Flightplan, KLNFlightplanLeg, KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {deleteFrontLegs, insertLegIntoFpl, roomSteps} from "@klncore/data/flightplan/FlightplanEdit";
import {flightplanColumn, FlightplanColumnValue, FlightplanColumnSources} from "@klncore/data/flightplan/FlightplanColumn";
import {NO_CHILDREN, PageProps} from "../pages/Page";
import {EnterResult, Field} from "../pages/CursorController";
import {autoTop, BLANK_END, EMPTY_ROW, scrollTop, viewRows} from "./FlightplanView";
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
        return this.entry !== null || this.question;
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

    /** The plan index under the cursor; null while the cursor is not on a waypoint row */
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
    }

    /** The rows the window counts as waypoints: the plan's, and the entry row while an entry is open */
    private windowedRows(): number {
        return this.options.fpl.getLegs().length + (this.entry !== null ? 1 : 0);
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

    /** The length of the sequence S: [EMPTY_ROW if leadingEmpty], the windowed rows, [BLANK_END if shown] */
    private sequenceLength(): number {
        return (this.leadingEmpty ? 1 : 0) + this.windowedRows() + (this.blankEndShown() ? 1 : 0);
    }

    /** The position in the sequence of a windowed row */
    private positionOf(windowed: number): number {
        return windowed + (this.leadingEmpty ? 1 : 0);
    }

    /** What the position of the sequence holds: a plan index, BLANK_END, EMPTY_ROW or ENTRY_ROW */
    private valueAt(position: number): number {
        const index = this.leadingEmpty ? position - 1 : position;
        if (index < 0) {
            return EMPTY_ROW;
        }
        return index < this.windowedRows() ? this.windowedValue(index) : BLANK_END;
    }

    /** A windowed row as the plan index it shows, or ENTRY_ROW; the other values of viewRows pass unchanged */
    private windowedValue(windowed: number): number {
        if (windowed < 0 || this.entry === null || windowed < this.entry.at) {
            return windowed;
        }
        return windowed === this.entry.at ? ENTRY_ROW : windowed - 1;
    }

    /**
     * The cursor's stops in the order of the outer knob: the positions of the sequence that are a row with a number
     * (a waypoint or the blank end), with LABEL in front of the first one below the top visible row (Q3)
     */
    private stops(): number[] {
        const top = this.topRowIdx();
        const stops: number[] = [];
        for (let position = 0; position < this.sequenceLength(); position++) {
            if (position > top && stops.indexOf(LABEL) === -1) {
                stops.push(LABEL);
            }
            if (this.valueAt(position) !== EMPTY_ROW) {
                stops.push(position);
            }
        }
        if (stops.indexOf(LABEL) === -1) {
            stops.push(LABEL);
        }
        return stops;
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
        this.scrollToStop(direction);
        return true;
    }

    /**
     * Scrolls the window to the stop as the outer knob does in the direction (scrollTop); a scrolled view is held until
     * the active leg or the Direct To changes (computeView). Nothing on the label, which is always shown
     */
    private scrollToStop(direction: 1 | -1): void {
        if (this.stop === LABEL) {
            return;
        }
        const current = this.topRowIdx();
        const top = scrollTop(current, this.stop, this.rows, direction, this.windowedRows(), this.blankEndShown(), this.leadingEmpty);
        this.top = top;
        if (top !== current) {
            const active = this.props.memory.nav.activeWaypoint;
            this.held = {leg: active.getActiveLeg(), directTo: active.isDctNavigation()};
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
    }

    /** The first stop, row 1 above the window included: the window scrolls up to it */
    public focusFirstStop(): void {
        this.stop = this.stops()[0];
        this.scrollToStop(-1);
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
        const windowed = this.windowedRows();
        const shown = viewRows(windowed, this.rows, this.top, this.blankEndShown(), this.leadingEmpty);
        for (let i = 0; i < shown.length; i++) {
            shown[i] = this.windowedValue(shown[i]);
        }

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
        const cursorValue = onRow ? this.valueAt(Math.min(this.stop, this.sequenceLength() - 1)) : EMPTY_ROW;
        const entryAt = this.entry !== null ? this.entry.at : Number.MAX_VALUE;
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
            content.entryCursor = null;
            content.question = false;
            if (idx === EMPTY_ROW) {
                Object.assign(content, EMPTY_CONTENT);
            } else if (idx === BLANK_END) {
                setContent(content, ' ', windowed + 1, '_____', '     ');
            } else if (idx === ENTRY_ROW) {
                const open = this.editor.openEntryCells();
                setContent(content, ' ', entryAt + 1, open !== null ? open.cells : '     ', ENTRY_DASHES);
                content.entryCursor = open !== null ? open.cursor : null;
            } else if (idx >= entryAt) {
                //After the entry row: one number on, and dashed while the entry is open (4-4 figures)
                setContent(content, this.symbol(idx), idx + 2, identCells(legs[idx]), ENTRY_DASHES);
            } else {
                const value = columnCells(choice, this.cellKind(idx, choice, obsMode), this.column[idx], this.props.unitFormat, zoneNow);
                setContent(content, this.symbol(idx), idx + 1, identCells(legs[idx]), value);
                content.question = this.question && onRow && idx === cursorValue;
            }
            content.symbolFlashes = alert && content.symbol === ACTIVE_ARROW;
            content.label = line === offset ? label : null;
            content.labelFocused = line === offset && this.isFocused && this.stop === LABEL;
            content.identFocused = onRow && idx === cursorValue;
            row.tick(blink);
        }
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
        const view = autoTop(this.options.fpl.getLegs().length, active.getActiveFplIdx(), active.isDctNavigation());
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
        if (this.question) {
            this.question = false;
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
     * entry's cursor. On a waypoint row or the blank end position it starts an entry, its first click giving the SET 5
     * character with its fill-in (#374): at the blank end an append, on a waypoint an entry row in front of it (4-5); on
     * the delete question it drops the question first (#317 b). A full plan answers the click first (startEntry)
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
        this.question = false;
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
        const at = value === BLANK_END ? legs.length : value;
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
        this.stop = this.positionOf(at);
        this.reveal(this.stop);
        first(this.editor);
    }

    /**
     * The approved waypoint of the entry goes into the plan through the core's insertLegIntoFpl, so that the engine
     * (#551) and the store follow it; the cursor goes to the row after it: the waypoint it was inserted in front of (the
     * trainer, 2026-10-15 and 2026-12-07), or the new blank end position (4-2). The leg comes from legFor, which may ask
     * the pilot first and drop the entry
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
        this.stop = Math.min(this.positionOf(entry.at + 1), this.sequenceLength() - 1);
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
        return this.entry !== null ? this.editor.isEnterAccepted() : this.question;
    }

    /**
     * ENT: in an open entry the editor's (the look-up, then the approval); on the delete question it deletes the
     * waypoint, and the cursor goes to the waypoint that moved up into its row (#242), else to the blank end position or
     * the last row left
     */
    enter(): Promise<EnterResult> {
        if (this.entry !== null) {
            return this.editor.enter();
        }
        if (!this.question) {
            return Promise.resolve(EnterResult.Not_Handled);
        }
        this.question = false;
        const idx = this.cursorLeg();
        if (idx !== null) {
            this.options.fpl.deleteLeg(idx);
            this.stop = Math.min(this.stop, this.sequenceLength() - 1);
            this.reveal(this.stop);
        }
        return Promise.resolve(EnterResult.Handled_Keep_Focus);
    }

    /**
     * CLR: on the label it steps the column's choice, and from the last to the first (4-4, 4-13; the trainer, Q5); in an
     * open entry it closes the entry, and the entry row drops (#310); on a waypoint row it asks the delete question, and
     * on the question it drops it (4-6)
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
        if (this.cursorLeg() !== null) {
            this.question = true;
            return true;
        }
        return false;
    }

    isClearAccepted(): boolean {
        if (this.stop === LABEL || this.question) {
            return true;
        }
        if (this.entry !== null) {
            return this.editor.isClearAccepted();
        }
        return this.cursorLeg() !== null;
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
        this.question = false;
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
            this.editor.setFocused(false);
            this.entry = null;
        } else if (!this.isFocused) {
            this.stop = this.stops()[0];
        }
        this.editor.setFocused(focused);
        this.isFocused = focused;
    }
}

/** Cells 11 to 15 of a waypoint's row */
function identCells(leg: KLNFlightplanLeg): string {
    return leg.wpt.icaoStruct.ident.padEnd(5, ' ');
}

function setContent(content: FlightplanRowContent, symbol: string, number: number, ident: string, value: string): void {
    content.symbol = symbol;
    content.number = number;
    content.ident = ident;
    content.value = value;
}
