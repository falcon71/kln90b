import {AirportFacility, Facility, FSComponent, VNode} from "@microsoft/msfs-sdk";
import {reportErrors} from "@klncore/ErrorEvent";
import {canMoveArcEntry, moveArcEntry} from "@klncore/data/flightplan/ArcEntryMove";
import {Flightplan, KLNFixType, KLNFlightplanLeg, KLNLegType, ProcedureInformation} from "@klncore/data/flightplan/Flightplan";
import {insertLegIntoFpl, isArcFix, legsToMakeRoom, mayAddWaypointBefore} from "@klncore/data/flightplan/FlightplanEdit";
import {flightplanColumn, FlightplanColumnValue, FlightplanColumnSources} from "@klncore/data/flightplan/FlightplanColumn";
import {NO_CHILDREN, PageProps} from "../pages/Page";
import {EnterResult, Field} from "../pages/CursorController";
import {
    autoTop, BLANK_END, EMPTY_ROW, ENTRY_ROW, FENCE, headerItem, headerType, isHeader, leadingRows, planWindow, sequenceAt, sequenceLength,
    viewRows,
} from "./FlightplanView";
import {keptTop, PlanWindow, scrollToCursor} from "@klncore/data/flightplan/PlanWindow";
import {EMPTY_CONTENT, FlightplanRow, FlightplanRowContent} from "./FlightplanRow";
import {CellKind, columnCells, columnLabel, fpl0CellKind, FplColumnChoice, nextChoice} from "../data/flightplan/FplColumn";
import {ZONES} from "../data/Timezones";
import {ACTIVE_ARROW, LEG_BAR, LEG_FROM, LEG_TO} from "../data/Format";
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
     * A full plan at the first click of an entry (design 7.7): 'unlessInUse' asks the make-room question unless the
     * first en route waypoint is in use by the active leg or the Direct To (`legsToMakeRoom`), and refuses with
     * `Fpl Is Full` then (FPL 0);
     * 'always' always asks, and ENT deletes waypoint 1 (a numbered plan, which has no active leg; the trainer, Q1 e)
     */
    makeRoom: 'unlessInUse' | 'always';
    /**
     * ENT on `CHANGE APPR?`, `CHANGE SID?` or `CHANGE STAR?`, the header of a procedure of FPL 0 under the cursor (5-9;
     * design of session 18, section 6.8, and of session 20, section 8.2): the procedure's airport, the procedure as
     * loaded and its type. Absent, ENT there does nothing
     */
    onChangeProcedure?: (airport: AirportFacility, procedure: ProcedureInformation, type: KLNLegType) => void;
}

/** The page area's lines the list can take: all four, the top one given to a header with three list rows */
const LINES = 4;
/** The stop of the column's label among the stops of the rows, which are positions in the sequence (0 and up) */
const LABEL = -1;
/** The value of the entry row and of the rows after it while the entry is open (4-4 figures) */
const ENTRY_DASHES = '----'.padStart(5, ' ');
/** The refusal of a full FPL 0 whose first en route waypoint is in use (C-1; the trainer, 2026-12-07, Q1 a and b) */
const FPL_FULL: ScratchpadMessage = ['Fpl Is', 'Full'];
/** The refusal of an entry in front of an approach waypoint (the trainer, 2026-10-15; design of session 18, 8.2; the program's text) */
const INVALID_ADD: ScratchpadMessage = ['Invald', 'Add'];
/** The refusal to delete an approach waypoint (design of session 18, section 8.2; the program's text) */
const INVALID_DEL: ScratchpadMessage = ['Invald', 'Del'];
/**
 * The answer of MOVE? when the present track does not meet the arc, and of CLR on an arc entry at 30 kt or below or without a
 * track (KLN 89 5-25; the trainer, 2026-11-26, the follow-up of 2026-12-11 and 2026-12-15; the program's text). NAV 4's scan
 * field posts it too
 */
export const NO_INTERCEPT: ScratchpadMessage = ['No', 'Intcpt'];
/**
 * The word of a header's prompts by the procedure's type, after `CHANGE ` and `DELETE ` in cells 8 to 22: `APPR?` the
 * trainer's (2026-12-10; design of session 18, 8.2), `STAR?` the trainer's (2026-12-11, section 7 and F6), `SID?` the
 * design's (session 20, 8.2) with the program's texts (0x60B53 to 0x60B73), which the trainer never showed
 */
const PROMPT_WORDS: Readonly<Record<number, string>> = {[KLNLegType.APP]: 'APPR?', [KLNLegType.SID]: 'SID?', [KLNLegType.STAR]: 'STAR?'};
/** The cells of a header row's text, 8 to 22 */
const HEADER_CELLS = 15;

/**
 * What the leg of an entry's waypoint takes from the row the entry stands in front of (design of session 20, section
 * 8.3): a SID's or a STAR's type, procedure and airport, else the en route type
 */
type LegTemplate = Pick<KLNFlightplanLeg, 'type' | 'procedure' | 'parentFacility'>;

/** The template of an en route entry */
const EN_ROUTE: LegTemplate = {type: KLNLegType.USER};

/** An open entry: the plan index the waypoint goes to, and what its leg takes from the row it stands in front of */
interface Entry {
    readonly at: number;
    readonly template: LegTemplate;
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

    /** Puts the cursor on the field's first stop, shown, when the cursor comes to it clockwise from the field before it */
    focusFirstStop(): void;

    /**
     * Puts the cursor on the field's first stop on the page, when the cursor comes to it clockwise from the mode field of the
     * frame; nothing scrolls (the trainer, 2026-12-28; #667)
     */
    focusFirstShownStop(): void;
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
 *   the plan has room, and on FPL 0 during a Direct To to waypoint 1 an empty row above them (`viewRows`), but not with
 *   the cursor off while that is the only waypoint: then FPL 0 marks no active row (`getFplPageActiveIdx`, #633); nor while
 *   a header is in front of it, which is on the top row then (the trainer, 2026-12-28; #656). The list
 *   has four lines of the page area, of which it shows the bottom `rows`: four on FPL 0, three under a header (a
 *   numbered plan's, and FPL 0's `Delete FPL?`, the trainer, Q8). `setRows` switches at run time; the page shows its
 *   header in the line the list leaves, so that no two elements share it.
 * - **The view with the cursor off** is computed anew in every display tick: FPL 0 follows the active leg (`autoTop`),
 *   the row in front of the active waypoint on top, a waypoint, a header or the fence (the trainer, 2026-12-28; #656), so
 *   that the sequencing scrolls it, but no further down than what puts the last waypoint in the bottom row (#650); a
 *   numbered plan shows its first waypoints. The last waypoint stays in the bottom row while it lies further down.
 * - **The column** is computed once per display tick by the core's `flightplanColumn`, up to the largest index shown.
 *   The column's label (`>` and the choice) stands on the top row and hides its value.
 * - **The symbols in cell 7** (FPL 0 only): `leg-from` and `leg-to` on the rows of the active leg while the navigation
 *   is valid (4-8; flagged is `nav.distToActive === null`, a ruling of the plan), with `leg-bar` on a procedure's header
 *   between them, wherever the page shows it and whatever the cursor is on (the trainer, 2026-12-28; #655); during a
 *   Direct To to a waypoint of the plan the active arrow on its row and no leg symbol (4-8, 4-12). While an entry is
 *   open, no row has a symbol, the arrow gone too (the trainer, 2026-12-28; #657); `Del XXXXX ?` leaves those of the other
 *   rows (a call). The arrow and `leg-to` flash during the waypoint alert, dark on the dark tick, as NAV 1's arrow (3-35,
 *   4-10: on the FPL 0 page), wherever the cursor is; `leg-from` and `leg-bar` stay lit (the trainer, 2026-12-28; #658).
 *   The alert is on during a turn too, so that the flashing goes on beside the new to waypoint.
 * - **The column's label** is a cursor stop, with the look of a data field: the name goes dark on the dark tick, the
 *   underline and the `>` stay lit (the trainer, Q2 and Follow-up 1). CLR there steps the choice, wrapping (4-13; Q5);
 *   the inner knob does nothing, except on the ETA, where it steps the zone of SET 2 and the label follows (Follow-up 2).
 * - **The cursor's stops** (design 7.3; the trainer, Q3): the waypoint rows and the blank end position, each a stop,
 *   with the label as the stop after the top visible row, wherever the window is scrolled, but not while that is a
 *   procedure's header (below); the empty row above waypoint 1 is none. The outer knob walks them and never wraps
 *   (#218). Clockwise the cursor goes down to the second-last list row and then the window scrolls under it, the bottom
 *   row keeping the last waypoint; the cursor goes onto the last waypoint in the bottom row, without a scroll, and what
 *   follows it takes that row too (the core's `scrollToCursor`; #645). Counter-clockwise it goes up to the top row and the
 *   window scrolls down. A row under the cursor has the look of a data field on its ident cells (Q3: cells 11 to 15
 *   underlined). From the mode field clockwise the cursor comes to the top row, wherever the window is scrolled, and
 *   nothing scrolls (focusFirstShownStop; the trainer, 2026-12-28; #667); the mode field is the stop before the plan's first
 *   row only.
 * - **The cursor keeps the view** (Q2; the trainer, 2026-12-28; #651): while the page's cursor is on, wherever it is, on
 *   the list, a header, the course or `Leg` (setCursorOn), only the cursor and `Delete FPL?` move the rows, and the view stays
 *   when the cursor goes off. FPL 0 remembers what the view on the active leg rests on, as it was when the page last
 *   showed with the cursor off (`seen`), and compares it as the cursor goes off and in the display ticks with the cursor
 *   off, never with the cursor on. A difference brings the view that follows the active leg back, also where the cursor
 *   scrolled after the change: another active leg (its instance), another number of the active waypoint, as an edit in
 *   front of it gives it, or no active row any more (#633), a Direct To in place of a plan leg or the reverse,
 *   the waypoint alert that goes on or off (#659), and Leg mode in place of OBS mode or the reverse. So a change that is
 *   undone while the cursor is on leaves no trace (read in the trainer for the alert and the mode), and a scroll or an edit
 *   behind the active waypoint ends nothing. The rule is an interpretation of the trainer's runs. The OBS key back to Leg
 *   sets the view anew without a difference too, where it turns the cursor off (Fpl0Page.obsToLeg).
 * - **Another page over the plan page** (MSG, NRST, D->, ALT; the trainer, 2026-12-28; #665): with the cursor off, the page
 *   that shows again has the view of a page newly shown, on a numbered plan too; with the cursor on, the rows, the cursor and
 *   the kept view stay (FplPage.uncovered). An open entry and `Del XXXXX ?` are closed, the cursor on their row, while
 *   `DELETE APPR?`, `DELETE SID?` and `DELETE STAR?` stay (the trainer, 2026-12-28; read for a STAR's), and so does `MOVE? `
 *   (the trainer, 2027-01-01; #746).
 * - **`Delete FPL?`** (the trainer, 2026-12-28; #648): under the page's question the rows start at the plan's first item,
 *   also with a leg active or a Direct To to waypoint 1, and a scrolled view is given up: once the question is gone, the
 *   view is the one of a page newly shown.
 * - **Entering a waypoint** (4-2, 4-5; design 7.4): the inner knob, or a key in keyboard mode, on the blank end position
 *   or a waypoint row opens an entry row there, the rows after it one number on and dashed while it is open; its ident
 *   field is one WaypointEditor of the list, with the fill-in, the approval, the Duplicate Waypoint page and the creation
 *   of a user waypoint, which the row draws (FlightplanRow). The view does not jump (#319). An entry that ends without a
 *   waypoint drops its row, the cursor on the row it stood in front of (#310). The blank end shows under an append too, one
 *   number on, unless the open entry fills the plan. Opening an entry scrolls nothing: in the bottom row it is drawn
 *   there, also in front of the last waypoint, which is then out of view (the trainer, 2026-12-28; #646). A full plan
 *   answers the first input first (startEntry, design 7.7). After the second ENT a fix that a SID or STAR flies over asks
 *   how it is flown (WaypointTypePage; 4-3, design 8); the waypoint goes in only once it has answered. Every change goes
 *   through the core's Flightplan, so that the engine (#551) and the store follow it.
 * - **Deleting a waypoint** (4-6; design 7.5): CLR on a waypoint row asks `Del XXXXX ?`; ENT deletes, the cursor on the
 *   waypoint that moved up (#242); CLR drops the question, the outer knob drops it and moves on (#317), the inner knob
 *   drops it and opens an entry in front of the waypoint (#317 b).
 * - **A deletion keeps the top row** (the trainer, 2026-12-28; #647; the core's `keptTop`), a waypoint's as a procedure's:
 *   the rows behind the blank end are empty, down to the blank end alone on the top row. An emptied plan shows from its
 *   start (a call).
 * - **An approach in FPL 0** (5-7 to 5-9; the trainer, 2026-12-10; design of session 18, section 8): the window's items
 *   (FlightplanView) are the waypoints with **the header** in front of the approach's first waypoint and **the fence**
 *   `*NO WPT SEQ` after its MAP; the window's rules hold for them, the last waypoint pinned. The numbers run on across
 *   the approach; its rows have a blank separator and the suffix after the ident. A plan that starts with the header has
 *   an empty row above it, for the label. The header's row cannot hold the label: with the header on the top row the
 *   label does not show and is no stop, CRSR puts the cursor on the header without a scroll, and counter-clockwise the
 *   waypoint in front of the header scrolls in and takes the cursor. Only the empty row above a header that starts the
 *   plan comes in with the cursor on the label (the trainer, 2026-12-10, q5-fpl0-or1 and or4, and 2026-12-28; #644), also
 *   in a plan that is one procedure waypoint alone, whose rows fit on the page with the empty row and without it (#634).
 *   The stops: the header is one, before the approach rows; the fence is none. With the cursor the header reads
 *   `CHANGE APPR?`, a prompt; CLR toggles it with `DELETE APPR?`, whose ENT removes the approach (an edit), the cursor
 *   on the row after it; ENT on `CHANGE APPR?` calls `onChangeProcedure`. The inner knob on the header opens an en route
 *   entry in front of it (T27, the KLN 90B's #377); on an approach row it refuses with `Invald` / `Add`, and CLR there
 *   with `Invald` / `Del`, except on the start of a DME arc that begins the approach, where CLR asks `MOVE? `. With
 *   the cursor off and the approach's first waypoint active, the header takes the top row and the from waypoint is
 *   scrolled away (#239).
 * - **A SID and a STAR in FPL 0** (5-33; design of session 20, sections 8.1 and 8.2; the STAR's the trainer's, 2026-12-11,
 *   section 7, F4 to F6, the SID's the design's and the program's texts): each has a header of its own in front of its first waypoint, with every rule of the approach's header
 *   above: the name (` TRUDO1-STAR`), `CHANGE SID?` / `CHANGE STAR?` with `DELETE SID?` / `DELETE STAR?`, ENT on
 *   `CHANGE` calling `onChangeProcedure` with the type, the en route entry in front of it and the middle piece of the leg
 *   symbol.
 *   Their rows have bare idents and the separator `.`, a blank on the start and the end fix of a DME arc (the trainer,
 *   2026-12-15, #603). A header item is a type's (`headerItem`), so FPL 0 may show three.
 * - **Editing a SID or a STAR** (5-33; design of session 20, sections 8.3 and 8.4; the trainer, 2026-12-11, section 7):
 *   an entry in front of a SID's or a STAR's row makes a leg of that procedure (its type, procedure and airport; the
 *   entry row after the header with `.`), any other entry an en route leg; the room question takes the entry's type
 *   (#221: a procedure's leg counts toward the 35 only). Nothing goes in front of a DME arc's end fix (#511, `Invald` /
 *   `Add`). CLR on a SID's or a STAR's row asks `Del XXXXX ?` as on an en route row, but on the fixes of a DME arc (the
 *   trainer, 2026-12-15, #603): on the start of an arc that begins a STAR it asks `MOVE? ` (#509), and any other start fix
 *   and every end fix refuse with `Invald` / `Del`, so that CLR on a waypoint never takes an arc apart. The last row of a
 *   procedure takes its header with it, since a header stands only in front of a procedure's first leg (#592; the
 *   trainer's program, 2026-12-27).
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
     * Whether the page's cursor is on, wherever it is (setCursorOn); isFocused says whether it is on the list
     */
    private cursorOn = false;
    /**
     * Whether the view stays as it is with the cursor off: from the page's cursor coming on until FPL 0, with the cursor
     * off, differs from `seen`, the page asks `Delete FPL?` or it shows again after another page (dropKeptView). While it is
     * false, the page shows the automatic view as soon as the cursor is off
     */
    private viewKept = false;
    /**
     * What ends a kept view of FPL 0 when it differs, as it was when the page last showed with its cursor off,
     * updated in place: the active leg, whether it is a Direct To, and the index of the active waypoint the page marks, -1 for
     * none (getFplPageActiveIdx). An edit in front of the active waypoint changes the index (the trainer, 2026-12-28). It
     * is -1 when a plan shrinks to the target of a Direct To (#633), and when the target of a Direct To is deleted from a plan
     * of any length (the trainer, 2026-12-27, 2 runs, and one without the deletion, which kept the scrolled view). The waypoint
     * alert, which is on during a turn too, ends the kept view by its start as by its end (the trainer, 2026-12-28; #659).
     * A Direct To against a plan leg to the same waypoint counts by itself, and so does the mode, Leg or OBS (the trainer,
     * 2026-12-28). The trainer tells a third kind from both, what OBS mode leaves behind; to our engine that is a Direct To, so
     * OBS mode that starts and ends under the cursor during a Direct To makes no difference here
     */
    private readonly seen: { leg: KLNFlightplanLeg | null, directTo: boolean, activeIdx: number, alert: boolean, obsMode: boolean } =
        {leg: null, directTo: false, activeIdx: -1, alert: false, obsMode: false};
    /** Whether the page asks `Delete FPL?`, under which the view starts at the plan's first item (setDeleteQuestion) */
    private deleteQuestion = false;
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
     * The arc entry whose row asks `MOVE? `, from CLR on it while the aircraft is in motion until ENT or anything that ends
     * the question; held as the leg, so that a change of FPL 0 that takes the leg away ends the question (KLN 89 5-24; the
     * trainer, 2026-12-11)
     */
    private moveLeg: KLNFlightplanLeg | null = null;
    /** Whether the header under the cursor reads `DELETE ...?` rather than `CHANGE ...?` */
    private headerQuestion = false;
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

    /**
     * While the page asks `Delete FPL?`, the view starts at the plan's first item (the trainer, 2026-12-28; #648). The
     * question comes and goes with the page's cursor, and setCursorOn, called after this, does the rest: the cursor coming on
     * with the question gives a scrolled view up, and its going off shows the automatic one
     */
    public setDeleteQuestion(asked: boolean): void {
        this.deleteQuestion = asked;
    }

    /**
     * The page's cursor went on or off, wherever it is. Coming on it keeps the view there is; as it goes off, the view is
     * compared at once, so that a change under the cursor is not lost when the cursor is on again before the next display
     * tick (a call; #651)
     */
    public setCursorOn(on: boolean): void {
        this.cursorOn = on;
        if (on) {
            this.viewKept = !this.deleteQuestion;
        } else {
            this.computeView();
        }
    }

    /**
     * Gives the kept view up: the automatic one is there at once with the page's cursor off, else when it goes off. For the
     * page that shows again with its cursor off after another page covered it, where CRSR may follow before the next display
     * tick (FplPage.uncovered; the trainer, 2026-12-28; #665), and for the OBS key back to Leg (#651)
     */
    public dropKeptView(): void {
        this.viewKept = false;
        this.computeView();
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
     * the screen shows, held inside the plan of now (the core's `keptTop`)
     */
    public topRowIdx(): number {
        return keptTop(this.top, this.window());
    }

    /** The sequence as the core's scroll rule sees it */
    private window(): PlanWindow {
        return planWindow(this.items(), this.rows, this.blankEndShown(), this.leadingEmpty);
    }

    /** The plan index under the cursor, an approach waypoint's too; null while the cursor is not on a waypoint row */
    public cursorLeg(): number | null {
        if (!this.isFocused || this.stop === LABEL) {
            return null;
        }
        const value = this.valueAt(this.stop);
        return value >= 0 ? value : null;
    }

    /**
     * Puts the cursor on the top row's header, whose row cannot hold the label, else on the column's label. Nothing scrolls
     * (CRSR on FPL 0 with waypoints; the trainer, Q2, and 2026-12-28; #644)
     */
    public focusTopRow(): void {
        const top = this.topRowIdx();
        this.stop = isHeader(this.valueAt(top)) ? top : LABEL;
    }

    /**
     * The window's items (FlightplanView): the plan's waypoints by their index, the entry row in front of the waypoint it
     * is inserted before (or after the last, for an append), the header of its type in front of each procedure's first
     * waypoint (design of session 20, section 8.1) and the fence after an approach's MAP. One array, refilled at each call
     */
    private items(): number[] {
        const items = this.itemBuffer;
        items.length = 0;
        const legs = this.options.fpl.getLegs();
        const entryAt = this.entry !== null ? this.entry.at : -1;
        //An entry of a SID's or a STAR's leg stands after the header of its procedure, an en route one in front of it
        const inProcedure = this.entry !== null && this.entry.template.type !== KLNLegType.USER;
        for (let i = 0; i < legs.length; i++) {
            if (i === entryAt && !inProcedure) {
                items.push(ENTRY_ROW);
            }
            if (startsProcedure(legs, i)) {
                items.push(headerItem(legs[i].type));
            }
            if (i === entryAt && inProcedure) {
                items.push(ENTRY_ROW);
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

    /**
     * Whether the blank end position shows: the plan takes another waypoint (4-2; #241), an open entry counted as one of
     * its type, an append too (the trainer, 2026-12-28; #646)
     */
    private blankEndShown(): boolean {
        if (this.entry === null) {
            return this.hasRoom();
        }
        const enRoute = this.entry.template.type === KLNLegType.USER ? 1 : 0;
        return this.options.fpl.fits(1 + enRoute, 1 - enRoute);
    }

    /** The length of the sequence of FlightplanView as the list shows it now */
    private sequenceLength(items: readonly number[] = this.items()): number {
        return sequenceLength(items, this.blankEndShown(), this.leadingEmpty);
    }

    /** What the position of that sequence holds (sequenceAt) */
    private valueAt(position: number, items: readonly number[] = this.items()): number {
        return sequenceAt(position, items, this.leadingEmpty);
    }

    /** The position in the sequence of the value (a plan index, ENTRY_ROW, a header or BLANK_END); -1 where none holds it */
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
     * Whether an entry in front of the row of the value is refused with `Invald` / `Add`: an approach row (design of
     * session 18, 8.2), and the end fix of a DME arc of any procedure, since nothing goes between an arc's entry and its
     * end fix (#511; the core's mayAddWaypointBefore; design of session 20, section 8.3)
     */
    private refusesEntry(value: number): boolean {
        return this.isApproachLeg(value) || (value >= 0 && !mayAddWaypointBefore(this.options.fpl.getLegs(), value));
    }

    /**
     * The position in the sequence below which the label's stop comes: the top visible row. A header there cannot hold the
     * label: then it is the empty row right above the header, which the cursor coming to the label scrolls in (scrollToStop),
     * and null, no stop, where a waypoint is above it (the trainer, 2026-12-28; #644)
     */
    private labelRow(items: readonly number[]): number | null {
        const top = this.topRowIdx();
        if (!isHeader(this.valueAt(top, items))) {
            return top;
        }
        return this.valueAt(top - 1, items) === EMPTY_ROW ? top - 1 : null;
    }

    /**
     * The cursor's stops in the order of the outer knob: the positions of the sequence that are a row with a number
     * (a waypoint or the blank end) or a header, with LABEL, where it is a stop, in front of the first one below the
     * label's row (Q3; the trainer, 2026-12-10, q5-fpl0-or1 to or7). The empty row and the fence are none
     */
    private stops(): number[] {
        const items = this.items();
        const labelRow = this.labelRow(items);
        const stops: number[] = [];
        for (let position = 0; position < this.sequenceLength(items); position++) {
            if (labelRow !== null && position > labelRow && stops.indexOf(LABEL) === -1) {
                stops.push(LABEL);
            }
            const value = this.valueAt(position, items);
            if (value !== EMPTY_ROW && value !== FENCE) {
                stops.push(position);
            }
        }
        if (labelRow !== null && stops.indexOf(LABEL) === -1) {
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
            if (this.stop === LABEL) {
                //FPL 0 changed since the last tick, and a header came to the top row under the label (tick)
                this.focusTopRow();
            } else {
                //The plan got shorter under the cursor: its stop is the last row left, never the label, which is the last
                //stop where the top row is the plan's last (#647)
                this.stop = this.stopAtOrBefore(Number.MAX_VALUE);
            }
        }
        const next = stops.indexOf(this.stop) + direction;
        if (next < 0 || next >= stops.length) {
            return false;
        }
        this.stop = stops[next];
        this.headerQuestion = false;
        this.scrollToStop();
        return true;
    }

    /**
     * Scrolls the window to the stop (reveal). To the label only from the header on the top row, one row up onto the empty
     * row above it (labelRow; the trainer, 2026-12-10, q5-fpl0-or1: `>Dis` on the empty row above the header)
     */
    private scrollToStop(): void {
        if (this.stop !== LABEL) {
            this.reveal(this.stop);
            return;
        }
        const top = this.topRowIdx();
        if (isHeader(this.valueAt(top))) {
            this.top = top - 1;
        }
    }

    /**
     * Scrolls the window to the position the cursor moved to, by the outer knob, an entry that opened or an edit: the
     * core's scroll rule. A position the window shows stays where it is (#319), unless an approved entry leaves the
     * cursor in the bottom row in front of the last waypoint, which that row holds. An entry opens on the row of the
     * cursor, so only the one after the make-room question may scroll (#646), and after a deletion the top row stays (#647)
     */
    private reveal(position: number): void {
        this.top = scrollToCursor(this.topRowIdx(), position, this.window());
    }

    public focusLastStop(): void {
        const stops = this.stops();
        this.stop = stops[stops.length - 1];
        this.scrollToStop();
    }

    /** Row 1, from a numbered plan's header: the window scrolls up to it */
    public focusFirstStop(): void {
        this.top = 0;
        this.stop = this.stops()[0];
    }

    /**
     * The top row, a waypoint, the blank end or a procedure's header (the trainer, 2026-12-28; #667). The empty row and the
     * fence are no stops: there the label beside them (for the empty row the trainer, 2026-12-10, q5-fpl0-or1; for the fence
     * a call, the trainer underlines the fence itself there and nowhere else)
     */
    public focusFirstShownStop(): void {
        const top = this.topRowIdx();
        const value = this.valueAt(top);
        this.stop = value === EMPTY_ROW || value === FENCE ? LABEL : top;
    }

    public render(): VNode {
        const l = this.lines;
        return (<span>{l[0].render()}{l[1].render()}{l[2].render()}{l[3].render()}</span>);
    }

    /** Works out what each row shows and has the row draw it, in this one display tick */
    public tick(blink: boolean): void {
        this.computeView();
        this.top = this.topRowIdx(); //A plan that got shorter and longer again does not scroll back down (#647)
        const fpl = this.options.fpl;
        const legs = fpl.getLegs();
        if (this.moveLeg !== null && legs.indexOf(this.moveLeg) === -1) {
            this.moveLeg = null; //FPL 0 changed under the question: the leg is gone (the trainer, 2026-12-11)
        }
        if (this.isFocused && this.stop === LABEL) {
            //A header on the top row holds no label: FPL 0 changed under the cursor, or the cursor came to the list by itself
            this.focusTopRow();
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
        //A numbered plan shows the courses of its own legs, so its title stays `Dtk` in OBS mode (the trainer, 2027-01-01; #663)
        const label = columnLabel(choice, obsMode && this.options.live, this.props.timezones.current().code);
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
                //`.` in front of a SID's or a STAR's row (the trainer, 2026-12-11, section 7: `3.`), else `:`
                content.separator = this.entry!.template.type === KLNLegType.USER ? ':' : '.';
                content.entryCursor = open !== null ? open.cursor : null;
            } else if (isHeader(idx)) {
                content.kind = 'header';
                content.symbol = this.headerSymbol(headerType(idx));
                content.headerFocused = onRow && cursorValue === idx;
                content.header = this.headerText(legs, headerType(idx), content.headerFocused);
            } else if (idx === FENCE) {
                content.kind = 'fence';
            } else if (idx >= entryAt) {
                //After the entry row: one number on, and dashed while the entry is open (4-4 figures)
                setContent(content, this.symbol(idx), idx + 2, '', ENTRY_DASHES);
                setWaypointCells(content, legs, idx);
            } else {
                const value = columnCells(choice, this.cellKind(idx, choice, obsMode), this.column[idx], this.props.unitFormat, zoneNow);
                setContent(content, this.symbol(idx), idx + 1, '', value);
                setWaypointCells(content, legs, idx);
                content.question = this.question && onRow && idx === cursorValue;
                content.move = this.moveLeg !== null && legs[idx] === this.moveLeg;
            }
            content.symbolFlashes = alert && (content.symbol === ACTIVE_ARROW || content.symbol === LEG_TO);
            //The header's row cannot hold the label (the trainer, 2026-12-10, q5-fpl0-or4 and q5-fpl0-rnav05)
            const labelLine = line === offset && !isHeader(idx);
            content.label = labelLine ? label : null;
            content.labelFocused = labelLine && this.isFocused && this.stop === LABEL;
            content.identFocused = onRow && idx === cursorValue && !isHeader(idx);
            row.tick(blink);
        }
    }

    /**
     * Cells 8 to 22 of a procedure's header: with the cursor its prompt, `CHANGE APPR?` or after CLR `DELETE APPR?` (the
     * trainer, 2026-12-10; T26), `CHANGE STAR?` / `DELETE STAR?` (the trainer, 2026-12-11, section 7 and F6) and
     * `CHANGE SID?` / `DELETE SID?` (design of session 20, section 8.2, and the program's texts; the trainer showed no SID);
     * else the procedure's name, the conversion's displayName: an approach's `NDB   23   KUGN` (type in cell 8, runway in
     * 14, airport in 19), a SID's or a STAR's name right-aligned in cells 8 to 13 and `-SID` or `-STAR` from 14 (a STAR's
     * ` TRUDO1-STAR`, the trainer, section 7; a SID's `PORTE9-SID`, figure 5-37 and design of session 20, section 8.1)
     */
    private headerText(legs: KLNFlightplanLeg[], type: KLNLegType, focused: boolean): string {
        if (focused) {
            return `${this.headerQuestion ? 'DELETE' : 'CHANGE'} ${PROMPT_WORDS[type]}`.padEnd(HEADER_CELLS, ' ');
        }
        const first = legs[firstLegOf(legs, type)];
        return (first?.procedure?.displayName ?? '').padEnd(HEADER_CELLS, ' ').substring(0, HEADER_CELLS);
    }

    /**
     * Cell 7 of a header's row, its prompt's too: the middle piece of the leg symbol while the active leg is the plan leg
     * to the procedure's first waypoint, whichever rows show; nothing during a Direct To (the trainer, 2026-12-28, a STAR's
     * and an approach's; #655; a SID's by the same rule)
     */
    private headerSymbol(type: KLNLegType): string {
        const first = firstLegOf(this.options.fpl.getLegs(), type);
        return first > 0 && this.symbol(first) === LEG_TO ? LEG_BAR : ' ';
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
     * The view of now, in each display tick and as the cursor goes off: under `Delete FPL?` the plan's start, else the one
     * there is while the page's cursor is on and while the view is kept (`viewKept`), else the automatic one (design 7.2)
     */
    private computeView(): void {
        if (this.deleteQuestion) {
            //No empty row of a Direct To to waypoint 1; a header that starts the plan is on the top row
            this.top = leadingRows(this.items(), false);
            this.leadingEmpty = false;
            return;
        }
        if (this.cursorOn) {
            return; //`seen` keeps the state from before the cursor came on
        }
        //A numbered plan has no active leg: its view stays while the page shows (the trainer, Q4)
        if (this.options.live && this.seenChanged()) {
            this.viewKept = false;
        }
        if (!this.viewKept) {
            this.setAutomaticView();
        }
    }

    /** The view the page sets by itself: on the active leg (FPL 0), or at the plan's start (a numbered plan) */
    private setAutomaticView(): void {
        if (this.options.autoView === 'firstWaypoints') {
            this.top = 0;
            this.leadingEmpty = false;
            return;
        }
        const active = this.props.memory.nav.activeWaypoint;
        const view = autoTop(this.items(), active.getFplPageActiveIdx(), active.isDctNavigation(), this.rows);
        this.top = view.top;
        this.leadingEmpty = view.leadingEmpty;
    }

    /** Whether FPL 0 differs from what `seen` holds; updates it. Called with the page's cursor off */
    private seenChanged(): boolean {
        const seen = this.seen;
        const nav = this.props.memory.nav;
        const active = nav.activeWaypoint;
        const leg = active.getActiveLeg();
        const directTo = active.isDctNavigation();
        const activeIdx = active.getFplPageActiveIdx();
        const alert = nav.waypointAlert;
        const obsMode = this.props.modeController.isObsModeActive();
        const changed = leg !== seen.leg || directTo !== seen.directTo || activeIdx !== seen.activeIdx || alert !== seen.alert
            || obsMode !== seen.obsMode;
        seen.leg = leg;
        seen.directTo = directTo;
        seen.activeIdx = activeIdx;
        seen.alert = alert;
        seen.obsMode = obsMode;
        return changed;
    }

    /** What the column shows beside the waypoint: FPL 0 by the active leg (fpl0CellKind), a numbered plan from waypoint 2 */
    private cellKind(idx: number, choice: FplColumnChoice, obsMode: boolean): CellKind {
        if (!this.options.live) {
            return idx === 0 ? 'blank' : 'value';
        }
        const nav = this.props.memory.nav;
        const active = nav.activeWaypoint;
        return fpl0CellKind(idx, active.getFplPageActiveIdx(), active.isDctNavigation(), obsMode, nav.distToActive === null, null, choice);
    }

    /**
     * Cell 7 of the waypoint's row. OBS mode is a Direct To in the engine, so the Direct To rule gives what the trainer
     * showed there: the arrow beside the active row and no FROM mark on the row before it (the trainer, 2026-12-08,
     * follow-up; design 7.3). An open entry blanks it on every row (the trainer, 2026-12-28; #657)
     */
    private symbol(idx: number): string {
        if (!this.options.live || this.entry !== null) {
            return ' ';
        }
        const nav = this.props.memory.nav;
        const activeIdx = nav.activeWaypoint.getFplPageActiveIdx();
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
     * entry's cursor. On a waypoint row, a procedure's header or the blank end position it starts an entry, its first
     * click giving the SET 5 character with its fill-in (#374): at the blank end an append, on a waypoint or the header an
     * entry row in front of it (4-5; T27); on the delete question it drops the question first (#317 b). A full plan
     * answers the click first (startEntry). On an approach waypoint and on a DME arc's end fix it refuses with
     * `Invald` / `Add` and opens nothing (the trainer, 2026-10-15; design of session 18, 8.2; #511, design of session
     * 20, 8.3)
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
        if (this.refusesEntry(this.valueAt(this.stop))) {
            showScratchpad(this.props.bus, INVALID_ADD);
            return true;
        }
        this.question = false;
        this.headerQuestion = false;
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
     * Starts an entry at the stop of the cursor and gives the editor its first input. The entry's leg is of the SID or
     * STAR whose row the cursor is on, else en route (design of session 20, section 8.3). A plan without room for that
     * leg answers first, before any character (design 7.7; the trainer, Q1): FPL 0 refuses with `Fpl Is Full` while
     * its first en route waypoint cannot go (legsToMakeRoom gives null), and nothing else changes; otherwise the
     * make-room question (FplMakeRoomPage), whose ENT deletes that one waypoint (waypoint 1 on a numbered plan) and opens
     * the entry on the same waypoint, one number up when the deleted one was in front of it, with this first input
     * applied: the trainer's "last ident used" pending after the question was the fill-in of the click that asked (a
     * reading of the trainer, Q1 c)
     * @param first the first input: a click of the inner knob or a key of the PC keyboard
     * @returns false where the cursor is on no row that takes an entry
     */
    private startEntry(first: (editor: WaypointEditor) => void): boolean {
        const value = this.valueAt(this.stop);
        const legs = this.options.fpl.getLegs();
        //In front of a header, the procedure's first waypoint, which follows it: the waypoint goes in before the procedure
        //(T27; #377; the trainer, 2026-12-11, section 7: `3:` in front of the STAR's header)
        const at = value === BLANK_END ? legs.length : isHeader(value) ? this.valueAt(this.stop + 1) : value;
        if (at < 0) {
            return false;
        }
        //In front of a SID's or a STAR's row the waypoint becomes a leg of that procedure; in front of a header, an en
        //route row, the row after an approach or at the blank end an en route one (design of session 20, section 8.3)
        const row = value >= 0 ? legs[value] : undefined;
        const template: LegTemplate = row !== undefined && (row.type === KLNLegType.SID || row.type === KLNLegType.STAR)
            ? {type: row.type, procedure: row.procedure, parentFacility: row.parentFacility}
            : EN_ROUTE;
        //The room by the entry's type: a SID's or a STAR's leg counts toward the 35 only (#221; design of session 20,
        //8.3)
        const enRoute = template.type === KLNLegType.USER ? 1 : 0;
        if (this.options.fpl.fits(enRoute, 1 - enRoute)) {
            this.openEntry(at, template, first);
            return true;
        }
        if (this.roomWaypoint(enRoute) === null) {
            showScratchpad(this.props.bus, FPL_FULL);
            return true;
        }
        const mainPage = this.props.pageManager.getMainPage()!;
        mainPage.pushPage(new FplMakeRoomPage(this.props, mainPage, () => {
            //Asked again at ENT: there may be room by then, or the active leg or a Direct To may have put the waypoint in use
            if (this.options.fpl.fits(enRoute, 1 - enRoute)) {
                this.openEntry(Math.min(at, this.options.fpl.getLegs().length), template, first);
                return;
            }
            const idx = this.roomWaypoint(enRoute);
            if (idx === null) {
                showScratchpad(this.props.bus, FPL_FULL);
                return;
            }
            this.keepTopRow(() => this.options.fpl.deleteLeg(idx));
            this.openEntry(idx < at ? at - 1 : at, template, first);
        }, () => undefined));
        return true;
    }

    /**
     * The index of the waypoint a full plan gives up for one more: waypoint 1 on a numbered plan; on FPL 0 the first en
     * route waypoint (the core's legsToMakeRoom), or null while that one is in use by the active leg or the Direct To
     * (C-1). One always makes the room, also for a leg of a SID or STAR: an en route waypoint counts toward the 20 and
     * the 35
     * @param enRoute 1 for an en route entry, 0 for a SID's or a STAR's
     */
    private roomWaypoint(enRoute: number): number | null {
        if (this.options.makeRoom === 'always') {
            return 0;
        }
        const legs = this.options.fpl.getLegs();
        const going = legsToMakeRoom(legs, this.props.memory.nav.activeWaypoint, enRoute, 1 - enRoute);
        return going === null ? null : legs.indexOf(going[0]);
    }

    /** Opens the entry row at the plan index, with the cursor on it, and gives the editor its first input */
    private openEntry(at: number, template: LegTemplate, first: (editor: WaypointEditor) => void): void {
        this.entry = {at, template};
        this.stop = this.positionOfValue(ENTRY_ROW);
        this.reveal(this.stop);
        first(this.editor);
    }

    /**
     * The approved waypoint of the entry goes into the plan through the core's insertLegIntoFpl, so that the engine
     * (#551) and the store follow it; the cursor goes to the row after it: the waypoint or the procedure's header it was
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
        this.editRows(
            () => insertLegIntoFpl(fpl, this.props.memory.nav.activeWaypoint, entry.at, leg),
            () => this.stopAtOrBefore(this.positionOfValue(entry.at) + 1),
        );
    }

    /**
     * The leg of an approved waypoint, or null where the entry drops without one: the step between the approval and the
     * insert, the entry's template with the facility. A fix that a SID or STAR flies over (the core's
     * isSidStarFlyOver, #77) asks how it is flown first (WaypointTypePage; KLN 89 4-3, design 8): SID/STAR? makes the
     * leg a fly-over, which the store keeps in its trailer for an en route leg (a SID's or a STAR's leg is never
     * stored); CLR drops the entry. An entry that ended while the airport was loading asks nothing; insertEntered drops
     * it
     */
    private async legFor(entry: Entry, facility: Facility): Promise<KLNFlightplanLeg | null> {
        //The leg the entry makes: en route, or of the SID or STAR whose row it stood in front of (design of session 20,
        //8.3)
        const plain: KLNFlightplanLeg = {...entry.template, wpt: facility};
        // The parentheses are needed: Coherent GT cannot parse an await right after a prefix operator (the build checks)
        if (!(await isSidStarFlyOver(facility, this.props.facilityLoader)) || this.entry !== entry) {
            return plain;
        }
        const sidStar = await WaypointTypePage.ask(this.props, this.props.pageManager.getMainPage()!, facility, entry.at + 1);
        if (sidStar === null) {
            return null;
        }
        return sidStar ? {...plain, flyOver: true} : plain;
    }

    isEnterAccepted(): boolean {
        if (this.entry !== null) {
            return this.editor.isEnterAccepted();
        }
        return this.question || this.moveLeg !== null || this.onHeader();
    }

    /** Whether the cursor is on a procedure's header */
    private onHeader(): boolean {
        return this.isFocused && this.stop !== LABEL && isHeader(this.valueAt(this.stop));
    }

    /**
     * ENT: in an open entry the editor's (the look-up, then the approval); on the delete question it deletes the
     * waypoint, and the cursor goes to the row that moved up into its place (#242), else to the blank end position
     * or the last row left; on a procedure's header the header's prompt (enterHeader)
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
            //The row after it, by what it holds: a waypoint one index lower after the deletion, a header, the blank end. The
            //last row of a procedure takes its header with it (#592; design of session 20, 8.4)
            let next = k + 1 < items.length ? items[k + 1] : BLANK_END;
            if (next >= 0) {
                next--;
            }
            this.editRows(() => this.options.fpl.deleteLeg(idx), () => this.stopOfValue(next));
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
     * ENT on a procedure's header (the trainer, 2026-12-10 for the approach, 2026-12-11, F5 and F6, for the STAR; design
     * of session 18, section 8.2, and of session 20, section 8.2): `DELETE ...?` removes the procedure of the header's
     * type with every leg of it, an edit after which the engine activates the nearest leg (#551), posts nothing, and the
     * cursor goes to the row that followed the procedure, the waypoint or the next procedure's header, else the blank end;
     * `CHANGE ...?` hands the procedure to the page (onChangeProcedure), which shows APT 8 or APT 7 of its airport
     */
    private enterHeader(): void {
        const fpl = this.options.fpl;
        const legs = fpl.getLegs();
        const type = headerType(this.valueAt(this.stop));
        const first = firstLegOf(legs, type);
        if (first < 0) {
            return;
        }
        if (!this.headerQuestion) {
            const leg = legs[first];
            this.options.onChangeProcedure?.(leg.parentFacility!, leg.procedure!, type);
            return;
        }
        this.headerQuestion = false;
        //The row that followed the procedure, by what it holds: a waypoint, whose index drops by the procedure's legs in
        //front of it, the next procedure's header, or the blank end
        const items = this.items();
        let k = items.indexOf(headerItem(type)) + 1;
        while (k < items.length && (items[k] === FENCE || (items[k] >= 0 && legs[items[k]].type === type))) {
            k++;
        }
        let next = k < items.length ? items[k] : BLANK_END;
        if (next >= 0) {
            const removed = legs.slice(0, next).filter(leg => leg.type === type).length;
            next -= removed;
        }
        this.editRows(() => fpl.removeProcedure(type), () => this.stopOfValue(next));
    }

    /** Edits the plan, the top row kept, and puts the cursor on the stop `stopAfter` gives for the edited plan */
    private editRows(edit: () => void, stopAfter: () => number): void {
        this.keepTopRow(edit);
        this.stop = stopAfter();
        this.reveal(this.stop);
    }

    /**
     * Edits the plan. The top row keeps its index in the plan (#319, #647; the trainer, 2026-12-28). The empty row above a
     * header that starts the plan is no row of the plan, so the top moves with it when the edit makes it come or go; that
     * follows from the trainer's rule and was not read
     */
    private keepTopRow(edit: () => void): void {
        const top = this.topRowIdx();
        const before = leadingRows(this.items(), this.leadingEmpty);
        edit();
        this.top = top - before + leadingRows(this.items(), this.leadingEmpty);
    }

    /**
     * CLR: on the label it steps the column's choice, and from the last to the first (4-4, 4-13; the trainer, Q5); in an
     * open entry it closes the entry, and the entry row drops (#310); on a waypoint row it asks the delete question, and
     * on the question it drops it (4-6). On a procedure's header it turns `CHANGE ...?` into `DELETE ...?` and back
     * (T26; the trainer, 2026-12-11, F6); on the start of a DME arc that begins an approach or a STAR it asks `MOVE? ` while
     * the aircraft is in motion (enterMove) and answers `No` / `Intcpt` at once at 30 kt or below or without a track (KLN 89
     * 5-24; the trainer, 2026-12-11 and 2026-12-15; #509, #603), and on `MOVE? ` a second CLR ends it; on another approach
     * waypoint (design of session 18, section 8.2) and on every other fix of an arc (the trainer, 2026-12-15, #603) it
     * refuses with `Invald` / `Del`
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
            this.headerQuestion = !this.headerQuestion;
            return true;
        }
        const idx = this.cursorLeg();
        const legs = this.options.fpl.getLegs();
        const leg = idx !== null ? legs[idx] : undefined;
        if (leg?.arcData?.movable === true) {
            if (canMoveArcEntry(this.props.gps)) {
                this.moveLeg = leg;
            } else {
                showScratchpad(this.props.bus, NO_INTERCEPT); //Not in motion: no question (the trainer)
            }
            return true;
        }
        if (idx !== null && (this.isApproachLeg(idx) || isArcFix(legs, idx))) {
            showScratchpad(this.props.bus, INVALID_DEL);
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
        if (this.refusesEntry(this.valueAt(this.stop))) {
            showScratchpad(this.props.bus, INVALID_ADD);
            return true;
        }
        this.question = false;
        this.headerQuestion = false;
        return this.startEntry(editor => editor.keyboard(key));
    }

    /**
     * D-> during an open entry or the delete question (MainPage.directToPressed): the entry row drops and the question
     * goes, and the cursor stays on its stop, so that the Direct To page offers the waypoint of that row (3-33, rule 1)
     * and the list shows it under the cursor again once the page closes. NRST and MSG close them the same way
     * (MainPage.coverPage; the trainer, 2026-12-28, for all three keys). A procedure's `DELETE ...?` is no entry and stays, and
     * `MOVE? ` stays open and live (the trainer, 2027-01-01, for the three keys and ALT; #746). After an entry that is the waypoint the entry
     * stood in front of, or the blank end position after an append, as when an entry ends without a waypoint (#310)
     */
    public closeEntry(): void {
        this.closeDeleteQuestion();
        this.editor.setFocused(false);
        this.entry = null;
        this.editor.setFocused(this.isFocused);
    }

    /**
     * Closes the delete question of the row under the cursor, which stays there: `Del XXXXX ?`, and `DELETE ...?` of a
     * procedure's header, which reads `CHANGE ...?` again. A half-typed waypoint and `MOVE? ` stay open. For the OBS key where
     * the cursor stays on its field (the trainer, 2027-01-01; #669)
     */
    public closeDeleteQuestion(): void {
        this.question = false;
        this.headerQuestion = false;
    }

    /**
     * The cursor comes to the list on its first stop, and nothing scrolls: whoever wants another stop or a scroll asks for it
     * afterwards (focusTopRow, focusFirstShownStop, focusFirstStop, focusLastStop), and the tick moves it from the label to a
     * header on the top row. The cursor leaving the list closes an open entry, whose row drops, and the delete question
     */
    setFocused(focused: boolean): void {
        if (!focused) {
            this.closeDeleteQuestion();
            this.moveLeg = null;
            this.editor.setFocused(false);
            this.entry = null;
        } else if (!this.isFocused) {
            this.stop = this.stops()[0];
        }
        this.editor.setFocused(focused);
        this.isFocused = focused;
    }
}

/**
 * Cells 10 to 16 of a waypoint's row: the separator, `:` for an en route waypoint, a blank for an approach waypoint (the
 * trainer, 2026-12-10, report section 2) and for the start and the end fix of a SID's or a STAR's DME arc (the trainer,
 * 2026-12-15, #603), and `.` for its other waypoints (5-33; a STAR's the trainer's, 2026-12-11, section 7; a SID's design of
 * session 20, section 8.1), and the ident in 11 to 15 with an approach waypoint's suffix
 * right after it (5-8: `UGi`, `RW23m`), in cell 16 after an ident of five letters (`LEESRi`, the trainer's
 * q5-fpl0-rnav05); a SID's or a STAR's ident is bare whatever its fix type (a STAR's the trainer's, section 7; design 8.1)
 */
function setWaypointCells(content: FlightplanRowContent, legs: KLNFlightplanLeg[], idx: number): void {
    const leg = legs[idx];
    const approach = leg.type === KLNLegType.APP;
    const cells = (leg.wpt.icaoStruct.ident + (approach ? approachSuffix(leg.fixType) : '')).padEnd(6, ' ');
    content.separator = approach || isArcFix(legs, idx) ? ' ' : leg.type === KLNLegType.USER ? ':' : '.';
    content.ident = cells.substring(0, 5);
    content.suffix = cells.charAt(5);
}

/**
 * Whether the leg at the index is the first of a procedure: a leg that is not en route and whose type differs from the
 * leg's before it, the place of a header (design of session 18, section 8.1, and of session 20, section 8.1)
 */
function startsProcedure(legs: readonly KLNFlightplanLeg[], index: number): boolean {
    const type = legs[index].type;
    return type !== KLNLegType.USER && (index === 0 || legs[index - 1].type !== type);
}

/**
 * The index of the first waypoint of the procedure of the type, -1 without one. FPL 0 holds one procedure of a type at
 * most: a load replaces it
 */
function firstLegOf(legs: readonly KLNFlightplanLeg[], type: KLNLegType): number {
    return legs.findIndex(leg => leg.type === type);
}

function setContent(content: FlightplanRowContent, symbol: string, number: number, ident: string, value: string): void {
    content.symbol = symbol;
    content.number = number;
    content.ident = ident;
    content.value = value;
}
