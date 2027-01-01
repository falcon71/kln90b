import {Facility, FSComponent, GeoPoint, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {TickController} from "@klncore/TickController";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController, EnterResult, Field} from "./CursorController";
import {
    ClearBox, isMapDrawn, isObsCourseFlown, Nav4Map, Nav4MapState, shiftedCellsBox, upTrue,
} from "../controls/map/Nav4Map";
import {canMoveArcEntry, moveArcEntry} from "@klncore/data/flightplan/ArcEntryMove";
import {KLNFixType, KLNFlightplanLeg, KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {ArcData} from "@klncore/data/flightplan/ArcData";
import {arcRadialText, shownArc} from "../data/ArcRadial";
import {DEGREE} from "../data/Format";
import {approachSuffix} from "../data/navdata/ApproachTexts";
import {NO_INTERCEPT} from "../controls/FlightplanList";
import {showScratchpad} from "../controls/StatusColumn";
import {isAircraftLow, nav4AutoRangeMap} from "../data/Nav4Geometry";
import {chooseAutoRange, offsetFromAircraft} from "@klncore/map/AutoRange";
import {isApproachMode} from "@klncore/data/NavState";
import {STATUS_COLUMNS} from "../Screen";
import {Button} from "../controls/Button";
import {Nav4RangeField, RANGE_CELLS} from "../controls/Nav4RangeField";
import {Nav4Row3Field} from "../controls/Nav4Row3Field";
import {Nav4Menu} from "./Nav4Menu";
import {CursorLook, showFieldLook} from "../controls/FieldLook";
import type {Nav4Orientation} from "../settings/KLN89BUserSettings";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";

/**
 * The map is computed every fourth display tick: once per calculation tick of 1 s (design of session 12, section 8.5).
 * A counter of display ticks, not the calculation tick itself, so that the computation stays in the display tick; the
 * map is at most one second behind the engine
 */
const REDRAW_TICKS = 4;

/**
 * The status column's own row 3, which the page's field hides: blank, so that `*CRSR*` and a page id never show (NAV 4 has
 * neither, the trainer)
 */
const NO_PAGE_ID = ' '.repeat(STATUS_COLUMNS);

/** The first cell of NAV 4's text on the map's shifted grid: the range, `Menu?` and the menu start there */
const TEXT_CELL = 7;
/**
 * The boxes of the map the text darkens (the KLN 89 trainer, 2026-12-08, F4): `Menu?` its cells 7 to 11 of shifted row
 * 2; the range with the cursor on it cells 7 to 10 of row 3, also in the dark phase of the flash, and with the cursor
 * elsewhere or off only the cells of its text; the open menu cells 7 to 13 of all four rows
 */
const PROMPT_BOX = shiftedCellsBox(TEXT_CELL, 11, 2);
const RANGE_BOX = shiftedCellsBox(TEXT_CELL, TEXT_CELL + RANGE_CELLS - 1, 3);
/** The box of a range text of 1 to 4 cells, by its length less one */
const RANGE_TEXT_BOXES: readonly ClearBox[] = [1, 2, 3, 4].map(cells => shiftedCellsBox(TEXT_CELL, TEXT_CELL + cells - 1, 3));
const MENU_BOXES: readonly ClearBox[] = [0, 1, 2, 3].map(row => shiftedCellsBox(TEXT_CELL, 13, row));
/** The scan field's question of an arc entry: cell 17 blank, `MOVE?` in cells 18 to 22 (the program's text) */
const MOVE_QUESTION = ' MOVE?';
/** The first cell of the scan field: the ident in cells 17 to 21 of shifted row 3, the underline over cells 17 to 22 */
const SCAN_CELL = 17;
const SCAN_CELLS = 6;
/**
 * The box of the scan field: map columns 70 to 111, dot rows 31 to 39 (the trainer, section 9); also the box of `ARC`
 * and its radial, which the scan field replaces (the trainer, 2026-12-11, A5)
 */
const SCAN_BOX = shiftedCellsBox(SCAN_CELL, SCAN_CELL + SCAN_CELLS - 1, 3);
/** The radial of `ARC`: three digits in cells 19 to 21 of shifted row 3, the degree sign in cell 22 (the trainer, A5) */
const RADIAL_CELL = 19;

/** A waypoint the scan field shows: a waypoint of FPL 0 with its index, or the Direct To target off the plan (null) */
interface ScanEntry {
    facility: Facility;
    fplIdx: number | null;
}

type Nav4Children = {
    row3: Nav4Row3Field,
    prompt: Button,
    range: Nav4RangeField,
    sua: Field,
    vor: Field,
    apt: Field,
    orientation: Field,
};

/**
 * `Menu?`: a prompt whose ENT opens the menu; the cursor then goes to the menu's first item (Nav4Page), not to the next
 * field of the page
 */
class MenuPrompt extends Button {
    override enter(): Promise<EnterResult> {
        void super.enter();
        return Promise.resolve(EnterResult.Handled_Keep_Focus);
    }
}

/**
 * NAV 4, the moving map (KLN 89 3-40 to 3-45; the KLN 89 trainer, 2026-12-04, report-display-font.md section 6, and
 * 2026-12-08, report-session-12-nav4.md; design of session 12, sections 7 and 8).
 *
 * The map covers the page area and the whole height of the display (controls/map/Nav4Map.tsx): its canvas is the page's
 * map layer, and the page area itself draws nothing, not even blanks. No page bar and no page id: row 3 of the status
 * column is the page's field.
 *
 * The map is computed once per calculation tick, counted in display ticks, and at once in the next display tick after
 * an input that changes it (`mapChanged`), and painted in the display tick when it changed.
 *
 * **AUTO** (setting `nav4Range` 0) uses the range of the core's rule (`chooseAutoRange`), kept in `memory.nav4`: computed
 * when the active waypoint changes (the engine's new from or active leg, a Direct To, a sequencing, the OBS mode begun or
 * ended) and at every redraw
 * while the groundspeed is valid and above 0, not on an edit of FPL 0 at rest (the trainer, section 2), and when the
 * menu changes the orientation, in which it measures (ruling 10 of session 12, a call of the design). The points are
 * the active waypoint and the next one of FPL 0, measured in the orientation of the map; while the active waypoint is an
 * approach's missed approach point, the active waypoint alone (design of session 19b, 7.3).
 *
 * **`ARC`** (KLN 89 5-25; the KLN 89 trainer, 2026-12-11, report-session-19b.md, A5; design of session 19b, 7.4): while
 * `shownArc` names a DME arc, the map darkens the box of cells 17 to 22 of shifted row 3 and draws `ARC` in its label
 * font there, and the page shows the live radial from the arc's VOR in cells 19 to 22 (`arcRadialText` and the degree
 * sign), both computed in each redraw; the pulled scan field replaces them. Row 3 is then forced to the DTK
 * (`Nav4Row3Field`).
 *
 * **Its text and fields** (design of session 12, sections 7 and 8.6 to 8.9; the trainer, sections 2, 5 to 7, 10, 11, F4
 * to F6) stand on the map's shifted grid, and one in row 3 of the status column:
 *
 * ```
 * shifted row 0  SUA:off    the open menu, cells 7 to 13 (Nav4Menu); the values in cells 11 to 13
 * shifted row 1  VOR:off
 * shifted row 2  APT:off    with the menu closed and the cursor on: Menu? in cells 7 to 11
 * shifted row 3  N^         with the menu closed: the range from cell 7 (Nav4RangeField)
 * status row 3   >  0kt     the groundspeed, ETE, cross-track or DTK, which CLR cycles (Nav4Row3Field)
 * ```
 *
 * - CRSR turns the cursor on at the range and shows `Menu?`; the outer knob goes counterclockwise from the range to
 *   `Menu?`, row 3 and the mode field `Leg` of the status column, and does not wrap (design of session 13, section
 *   8.3; not while the menu is open, modeStopNow). CRSR again turns it off and closes the menu.
 * - ENT on `Menu?` opens the menu with the cursor on SUA's value and ends the declutter; the status column flashes the
 *   Ent prompt with `Menu?` (a prompt, Button). In the menu CLR closes it back to `Menu?`.
 * - **The declutter:** CLR with the cursor off, on the range, on `Menu?` or in the menu toggles it (the map hides the VOR,
 *   airport and SUA layers); nothing on the screen shows it. It ends when the menu opens, when NAV 4 is left (a page of
 *   NAV 4 built anew), when D-> or NRST is pressed on NAV 4, also when the page it opened is left with CLR (endDeclutter; the
 *   trainer, 2026-12-31, #728, #729), and at a power-on. The ALT pages and the message page keep it (the trainer, that day).
 * - No keyboard mode: the row 3 field stands where `*CRSR*` and `*KYBD*` would show, so neither the click nor the H event
 *   starts it here, and one that is on ends when NAV 4 shows (MainPage.showsKeyboardMode, #636).
 *
 * **The scan** (3-44; the KLN 89 trainer, 2026-12-08, section 9 and dump H; design of session 12, section 8.8):
 *
 * - While the inner knob is pulled, the scan field shows an ident in cells 17 to 21 of shifted row 3, left-aligned,
 *   underlined over cells 17 to 22, and darkens that box of the map; nothing else of the map changes. The ident
 *   flashes, its characters dark on the dark tick, and the underline stays lit as on a data field with the cursor
 *   (`CursorLook.UnderlineStaysLit`; the maintainer in the trainer, 2026-12-09).
 *   Pushing the knob in removes it. Every pull starts on the active waypoint, and so does NAV 4 shown again after a
 *   pushed page closed (`shownAgain`: D->, CLR, CLR came back to the active waypoint with the knob still pulled), and a
 *   NAV 4 that finds the knob pulled without having been told (`followKnob`: the pull answered the power-off prompt).
 * - The pull turns the cursor off and closes the menu (the trainer). Under a page that covers NAV 4 only the position of the
 *   knob when NAV 4 shows again counts: a pull and a push there leave the menu open (the trainer, 2027-01-01; #721). While
 *   the knob is pulled NAV 4 never has a cursor: CRSR does nothing, a pending `MOVE?` stays, and OBS puts no cursor on
 *   the course (the trainer, 2026-12-31, #731).
 * - The pulled knob steps through FPL 0 in plan order and wraps, with the Direct To target off the plan between the
 *   last and the first waypoint (the trainer in both directions, 2026-12-08 and 2027-01-01; the guide's "no wrap" of 3-44 is
 *   overruled). A waypoint twice in FPL 0 is two steps, each with its index.
 * - **The Direct To default** (3-44) is the field's waypoint with its index in FPL 0 (`shownWaypoint`, `shownFplIdx`),
 *   so that D-> flies that copy (#493), the MAP too once it is passed. With the knob pushed in the page names no
 *   waypoint, and the Direct To page's rule for the active waypoint applies: past the MAP the first waypoint of the
 *   missed approach (the KLN 89 trainer, 2026-12-31, #653).
 * - **FPL 0 changed under the field** (a call of the design, Review Focus 3): a waypoint that is no longer a step of
 *   the scan, a plan waypoint whose index now holds another waypoint or none, or an off-plan target that is no longer
 *   the active one, falls back to the active waypoint at once, also for D->; with nothing active the field is blank,
 *   still underlined, and shows the active waypoint once there is one (calls, as on the ACT pages). A blank field steps
 *   into FPL 0 from either end when the plan has waypoints, and does nothing when it has none (a call).
 *
 * **The knobs always select NAV 4,** also while its orientation has no direction and the map is empty (`upTrue`): its
 * status column, range, cursor and menu work, so that another orientation can be chosen (#626).
 */
export class Nav4Page extends FourLinePage {
    readonly pageType = 'NAV';
    readonly pageNumber = 4;
    readonly children: UIElementChildren<Nav4Children>;
    readonly cursorController: CursorController;

    protected readonly map: Nav4Map;
    /** Display ticks until the next redraw; 0 redraws in the next one */
    private ticksToRedraw = 0;
    private readonly state: Nav4MapState = {
        range: 0, orientation: 'N', vor: false, apt: false, sua: false, declutter: false, clearBoxes: [], arcLabel: false,
    };
    private readonly aircraft = new GeoPoint(0, 0);
    private readonly points: [number, number][] = [];
    /** The orientation AUTO was computed in last, null while it had no direction (drawnOrientation) */
    private autoOrientation: Nav4Orientation | null;
    /** The orientation that was set when AUTO was computed last */
    private autoSetting: Nav4Orientation;
    /** Whether AUTO is computed for the first time on this page or after a range of its own, and so does not hold its range */
    private isAutoAnew: boolean = true;

    private readonly row3: Nav4Row3Field;
    private readonly prompt: Button;
    private readonly range: Nav4RangeField;
    private readonly menu: Nav4Menu;
    private readonly promptRef: NodeReference<HTMLPreElement> = FSComponent.createRef<HTMLPreElement>();
    private readonly rangeRef: NodeReference<HTMLPreElement> = FSComponent.createRef<HTMLPreElement>();
    /** The boxes of the text, filled anew at every redraw */
    private readonly boxes: ClearBox[] = [];
    private readonly scanRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly scanRowRef: NodeReference<HTMLPreElement> = FSComponent.createRef<HTMLPreElement>();
    /** Whether the scan field shows: the knob's position as this page last took it */
    private scanShown: boolean;
    /** The waypoint of the scan field; null for a blank field and while it does not show */
    private scanned: ScanEntry | null = null;
    /**
     * The arc entry whose scan field asks ` MOVE?`, from CLR on it while the aircraft is in motion until ENT or anything that
     * ends the question; held as the leg, so that a change of FPL 0 that takes the leg away ends it (see pendingMove)
     */
    private moveLeg: KLNFlightplanLeg | null = null;
    /** The text in the scan field's cells */
    private scanText: string = '';
    /** The arc whose `ARC` shows, as the last redraw found it (shownArc); null for none */
    private arc: ArcData | null = null;
    /** The radial of `ARC` with its degree sign as the last redraw computed it, live; null while no arc shows */
    private radial: string | null = null;
    private readonly radialRef: NodeReference<HTMLPreElement> = FSComponent.createRef<HTMLPreElement>();

    constructor(props: PageProps) {
        super(props);
        this.map = new Nav4Map(props);
        this.autoOrientation = this.drawnOrientation();
        this.autoSetting = props.userSettings.getSetting('nav4Orientation').get();
        const changed = () => this.mapChanged();
        this.row3 = new Nav4Row3Field(props);
        this.prompt = new MenuPrompt('Menu?', () => this.openMenu());
        this.range = new Nav4RangeField(props, changed);
        this.menu = new Nav4Menu(props, changed);
        this.children = new UIElementChildren<Nav4Children>({
            //In the order of the outer knob clockwise: counterclockwise the cursor goes from the range to Menu? and row 3
            row3: this.row3,
            prompt: this.prompt,
            range: this.range,
            sua: this.menu.sua,
            vor: this.menu.vor,
            apt: this.menu.apt,
            orientation: this.menu.orientation,
        });
        this.cursorController = new CursorController(this.children);
        this.cursorController.setStartFieldProvider(() => this.range);
        //Opening the menu takes the cursor from Menu? to SUA; CLR in the menu brings it back to Menu?
        this.cursorController.setVanishedFieldTarget(() => this.props.memory.nav4.menuOpen ? this.menu.sua : this.prompt);
        //A NAV 4 built anew has its cursor off, so its menu is closed, and NAV 4 was left: the declutter ends (the
        //trainer, section 10: NAV 1 and back)
        this.setMenuOpen(false);
        props.memory.nav4.declutter = false;
        this.scanShown = props.hardware.isScanPulled;
        this.scanned = this.scanShown ? this.activeEntry() : null;
    }

    /** The page area draws nothing: the map lies under it */
    render(): VNode {
        return <pre></pre>;
    }

    /** The map's canvas and the text on its shifted grid: the menu, `Menu?` and the range */
    public override renderMapLayer(): VNode | null {
        const open = this.props.memory.nav4.menuOpen;
        return (
            <div>
                {this.map.render()}
                {this.menu.render(open)}
                <pre ref={this.promptRef} class={this.isPromptShown() ? '' : 'd-none'} data-grid="map" data-row="2"
                     data-column={String(TEXT_CELL)}>{this.prompt.render()}</pre>
                <pre ref={this.rangeRef} class={open ? 'd-none' : ''} data-grid="map" data-row="3"
                     data-column={String(TEXT_CELL)}>{this.range.render()}</pre>
                <pre ref={this.scanRowRef} class={this.scanShown ? '' : 'd-none'} data-grid="map" data-row="3"
                     data-column={String(SCAN_CELL)}><span ref={this.scanRef} class="underlined">{this.fieldText()}</span></pre>
                <pre ref={this.radialRef} class="d-none" data-grid="map" data-row="3" data-column={String(RADIAL_CELL)}></pre>
            </div>
        );
    }

    public override statusRowField(): Field | null {
        return this.row3;
    }

    /**
     * The open menu's outer knob has no further stop at either end (the trainer, report-session-12-nav4.md, section 7),
     * also not the mode field of the frame, which is a stop before row 3 while the menu is closed (design of session 13,
     * section 8.3)
     */
    public override modeStopNow(): boolean {
        return !this.props.memory.nav4.menuOpen;
    }

    /** The pull: the field on the active waypoint, the cursor off and the menu closed (the trainer, section 9) */
    public override scanPulled(): void {
        if (this.cursorController.cursorActive) {
            this.toggleCursor();
        }
        this.startScan(true);
    }

    /** OBS lays the course without a cursor on it while the knob is pulled (the KLN 89 trainer, 2026-12-31, #731) */
    public override obsMovesCursor(): boolean {
        return super.obsMovesCursor() && !this.props.hardware.isScanPulled;
    }

    public override scanPushed(): void {
        this.moveLeg = null;
        this.startScan(false);
    }

    /** The message page above has closed: a pull it was not told of counts before the key that closed the page acts (#721) */
    public override uncovered(): void {
        this.followKnob();
    }

    /**
     * Back on top after a pushed page: the field starts again on the active waypoint (the trainer, section 9). A knob pulled
     * on the page that covered NAV 4 turns the cursor off and closes the menu, as a pull on NAV 4 itself (the trainer,
     * 2026-12-31, #721)
     */
    public override shownAgain(): void {
        this.followKnob();
        this.startScan(this.props.hardware.isScanPulled);
    }

    public override scanLeft(): boolean {
        if (this.endMove()) {
            return true; //An inner click ends the question and steps nothing, as on FPL 0
        }
        return this.scan(-1);
    }

    public override scanRight(): boolean {
        if (this.endMove()) {
            return true;
        }
        return this.scan(1);
    }

    /**
     * The Direct To default (3-44): the field's waypoint while the knob is pulled. Null with the knob pushed in, so that the
     * Direct To page takes the active waypoint by its own rule, which knows the passed MAP (#653)
     */
    public override shownWaypoint(): Facility | null {
        return this.shownEntry()?.facility ?? null;
    }

    /** The index in FPL 0 of the copy shownWaypoint names (#493); null off the plan, with nothing and with the knob pushed in */
    public override shownFplIdx(): number | null {
        return this.shownEntry()?.fplIdx ?? null;
    }

    /**
     * CRSR turns the cursor on at the range, or off, which closes the menu. While the knob is pulled it does nothing, and a
     * `MOVE?` of the scan field stays (the KLN 89 trainer, 2026-12-31, #731): the page never has a cursor then
     */
    public override cursorPressed(): boolean {
        return this.props.hardware.isScanPulled || this.toggleCursor();
    }

    private toggleCursor(): boolean {
        this.moveLeg = null; //The cursor takes ENT and CLR from the scan field
        const wasOn = this.cursorController.cursorActive;
        const handled = this.cursorController.toggleCursor();
        if (wasOn) {
            this.setMenuOpen(false);
        } else {
            this.props.memory.nav4.autoShownAtCursor = this.props.userSettings.getSetting('nav4Range').get() === 0;
        }
        this.mapChanged();
        return handled;
    }

    /**
     * CLR: on row 3 it cycles the field; with the cursor off, on the range, on `Menu?` or in the menu it toggles the
     * declutter, and in the menu it also closes the menu back to `Menu?` (the trainer, sections 6, 7 and 10)
     */
    public override clear(): boolean {
        const cursor = this.cursorController;
        if (this.scanShown && !cursor.cursorActive && this.clearScanned()) {
            return true;
        }
        if (cursor.getCurrentFocusedField() === this.row3) {
            return super.clear();
        }
        if (this.props.memory.nav4.menuOpen) {
            this.setMenuOpen(false);
            //The cursor goes to Menu? at once: the status column asks the cursor for the Ent prompt only without a
            //message prompt, so its next tick may not move it
            cursor.refocus();
        }
        this.props.memory.nav4.declutter = !this.props.memory.nav4.declutter;
        this.mapChanged();
        return true;
    }

    /** The scan field's question takes ENT: the status column flashes the Ent prompt */
    public override isEnterAccepted(): boolean {
        return this.pendingMove() !== null || super.isEnterAccepted();
    }

    /** ENT on ` MOVE?`: the core moves the entry; with no question it is the cursor's */
    public override enter(): Promise<EnterResult> {
        const leg = this.pendingMove();
        if (leg === null) {
            return super.enter();
        }
        this.moveLeg = null;
        const idx = this.props.memory.nav.activeWaypoint.fpl0.getLegs().indexOf(leg);
        const result = moveArcEntry(this.props.memory.nav.activeWaypoint.fpl0, idx, this.props.memory.nav.activeWaypoint, this.props.gps);
        if (result === 'noIntercept') {
            showScratchpad(this.props.bus, NO_INTERCEPT);
        } else if (result === 'moved') {
            //The leg keeps its place and takes the new fix: the field follows it (KLN 89 5-24)
            this.scanned = {facility: leg.wpt, fplIdx: idx};
            this.mapChanged();
        }
        return Promise.resolve(EnterResult.Handled_Keep_Focus);
    }

    public override hasPageBar(): boolean {
        return false;
    }

    public override statusRow(): string | null {
        return NO_PAGE_ID;
    }

    override tick(blink: boolean): void {
        this.followKnob();
        if (TickController.checkRef(this.promptRef, this.rangeRef)) {
            const open = this.props.memory.nav4.menuOpen;
            this.menu.show(open);
            this.promptRef.instance.classList.toggle('d-none', !this.isPromptShown());
            this.rangeRef.instance.classList.toggle('d-none', open);
        }
        if (TickController.checkRef(this.scanRef, this.scanRowRef)) {
            this.scanRowRef.instance.classList.toggle('d-none', !this.scanShown);
            const text = this.fieldText();
            if (text !== this.scanText) {
                this.scanText = text;
                this.scanRef.instance.textContent = text;
            }
            showFieldLook(this.scanRef.instance, true, blink, CursorLook.UnderlineStaysLit);
        }
        if (this.ticksToRedraw <= 0) {
            this.map.redraw(this.mapState());
            this.ticksToRedraw = REDRAW_TICKS;
        }
        this.ticksToRedraw--;
        this.map.paint();
        if (TickController.checkRef(this.radialRef)) {
            //The scan field replaces the radial at once, ahead of the next redraw (the trainer, 2026-12-11, A5)
            const radial = this.scanShown ? null : this.radial;
            const element = this.radialRef.instance;
            element.classList.toggle('d-none', radial === null);
            if (radial !== null && element.textContent !== radial) {
                element.textContent = radial;
            }
        }
        super.tick(blink);
    }

    /** An input changed what the map shows: it is computed again in the next display tick */
    protected mapChanged(): void {
        this.ticksToRedraw = 0;
    }

    /**
     * The boxes of the map that the page's text darkens (the trainer, section 9 and F4): the scan field's while it
     * shows, or the same box while `ARC` shows (the trainer, 2026-12-11, A5), and the open menu's, or `Menu?`'s while it
     * shows and the range's. The array is the page's own, filled anew at every call
     */
    protected clearBoxes(): readonly ClearBox[] {
        const boxes = this.boxes;
        boxes.length = 0;
        if (this.scanShown || this.arc !== null) {
            boxes.push(SCAN_BOX);
        }
        if (this.props.memory.nav4.menuOpen) {
            for (const box of MENU_BOXES) {
                boxes.push(box);
            }
            return boxes;
        }
        if (this.isPromptShown()) {
            boxes.push(PROMPT_BOX);
        }
        if (this.range.isFocused) {
            boxes.push(RANGE_BOX);
        } else {
            const cells = Math.min(this.range.text().length, RANGE_TEXT_BOXES.length);
            if (cells > 0) {
                boxes.push(RANGE_TEXT_BOXES[cells - 1]);
            }
        }
        return boxes;
    }

    /** Shows the scan field on the active waypoint, or removes it; its box changes the map */
    private startScan(pulled: boolean): void {
        this.moveLeg = null;
        this.scanShown = pulled;
        this.scanned = pulled ? this.activeEntry() : null;
        this.mapChanged();
    }

    /**
     * The pulled knob: the next or previous step of the scan, wrapping; with nothing to scan it does nothing. The page has
     * no cursor while the knob is pulled (#731); should it have one, the knob is the pushed one (MainPage)
     */
    private scan(direction: 1 | -1): boolean {
        if (this.cursorController.cursorActive) {
            return false;
        }
        if (!this.scanShown) {
            return true;
        }
        const active = this.props.memory.nav.activeWaypoint;
        const legs = active.fpl0.getLegs();
        const offPlan = active.getActiveFplIdx() === -1 ? active.getActiveWpt() : null;
        //The steps: FPL 0's waypoints 0 to n - 1, and the off-plan target as n
        const steps = legs.length + (offPlan === null ? 0 : 1);
        if (steps === 0) {
            return true;
        }
        const current = this.validScanned();
        //A blank field (nothing active) steps in from either end: clockwise to the first waypoint, counterclockwise to
        //the last. Seen only with FPL 0 of one waypoint, where both ends are the same: with two or more the engine
        //activates the nearest leg after every edit (#551), and a cancel returns to a leg
        const at = current === null ? (direction > 0 ? -1 : steps) : current.fplIdx ?? legs.length;
        const next = (at + direction + steps) % steps;
        this.scanned = next < legs.length ? {facility: legs[next].wpt, fplIdx: next} : {facility: offPlan!, fplIdx: null};
        return true;
    }

    /** Ends the question; whether there was one (after pendingMove, so that a gone leg is no question) */
    private endMove(): boolean {
        const asked = this.pendingMove() !== null;
        this.moveLeg = null;
        return asked;
    }

    /**
     * The arc entry the field asks about: null once the field no longer shows that leg, because the knob was pushed in,
     * the field fell back to another waypoint or FPL 0 lost the leg (a call of the design: the KLN 90B's Super NAV 5 ends it
     * the same way, #317)
     */
    private pendingMove(): KLNFlightplanLeg | null {
        const leg = this.moveLeg;
        if (leg === null) {
            return null;
        }
        const scanned = this.scanShown ? this.validScanned() : null;
        const legs = this.props.memory.nav.activeWaypoint.fpl0.getLegs();
        if (scanned === null || scanned.fplIdx === null || legs[scanned.fplIdx] !== leg) {
            this.moveLeg = null;
        }
        return this.moveLeg;
    }

    /**
     * CLR with the field showing: a second CLR ends the question; on the start of a DME arc that begins an approach or a STAR
     * it asks ` MOVE?` while the aircraft is in motion and answers `No` / `Intcpt` at once at 30 kt or below or without a
     * track (KLN 89 5-24; the trainer, 2026-12-11 and 2026-12-15, #603). Whether it was handled: any other waypoint, the
     * other fixes of an arc included, is the declutter's CLR
     */
    private clearScanned(): boolean {
        if (this.endMove()) {
            return true;
        }
        const scanned = this.validScanned();
        if (scanned === null || scanned.fplIdx === null) {
            return false;
        }
        const leg = this.props.memory.nav.activeWaypoint.fpl0.getLegs()[scanned.fplIdx];
        if (leg?.arcData?.movable !== true) {
            return false;
        }
        if (canMoveArcEntry(this.props.gps)) {
            this.moveLeg = leg;
        } else {
            showScratchpad(this.props.bus, NO_INTERCEPT);
        }
        return true;
    }

    /**
     * Does what the pull or the push does when the knob changed while the page was not told: under a pushed page
     * (shownAgain), and at a knob event that answers the power-off prompt (MainPage.answerPrompt), which the display tick
     * takes up, or D-> before that tick when it asks for the default (#653)
     */
    private followKnob(): void {
        const pulled = this.props.hardware.isScanPulled;
        if (pulled && !this.scanShown) {
            this.scanPulled();
        } else if (!pulled && this.scanShown) {
            this.scanPushed();
        }
    }

    /** The field's waypoint while it shows, else null */
    private shownEntry(): ScanEntry | null {
        this.followKnob();
        return this.scanShown ? this.validScanned() : null;
    }

    /**
     * The field's waypoint, which falls back to the active waypoint when it is no longer a step of the scan (class
     * comment): a plan waypoint whose index holds another waypoint or none, an off-plan target no longer active
     */
    private validScanned(): ScanEntry | null {
        const scanned = this.scanned;
        if (scanned === null) {
            //A blank field: the active waypoint once there is one
            this.scanned = this.activeEntry();
            return this.scanned;
        }
        const active = this.props.memory.nav.activeWaypoint;
        let valid: boolean;
        if (scanned.fplIdx === null) {
            const target = active.getActiveWpt();
            valid = active.getActiveFplIdx() === -1 && target !== null
                && sameWaypoint(target.icaoStruct, scanned.facility.icaoStruct);
        } else {
            const leg = active.fpl0.getLegs()[scanned.fplIdx];
            valid = leg !== undefined && sameWaypoint(leg.wpt.icaoStruct, scanned.facility.icaoStruct);
        }
        if (!valid) {
            this.scanned = this.activeEntry();
        }
        return this.scanned;
    }

    /** The active waypoint with its index in FPL 0, null off the plan; null with nothing active */
    private activeEntry(): ScanEntry | null {
        const active = this.props.memory.nav.activeWaypoint;
        const facility = active.getActiveWpt();
        if (facility === null) {
            return null;
        }
        const idx = active.getActiveFplIdx();
        return {facility, fplIdx: idx === -1 ? null : idx};
    }

    /** The scan field's six cells: the ident left-aligned, blanks without one */
    private fieldText(): string {
        if (this.pendingMove() !== null) {
            return MOVE_QUESTION;
        }
        const scanned = this.scanShown ? this.validScanned() : null;
        if (scanned === null) {
            return ' '.repeat(SCAN_CELLS);
        }
        //An approach waypoint of FPL 0 carries its suffix, as on the status column
        const leg = scanned.fplIdx === null ? undefined : this.props.memory.nav.activeWaypoint.fpl0.getLegs()[scanned.fplIdx];
        const suffix = leg !== undefined && leg.type === KLNLegType.APP ? approachSuffix(leg.fixType) : '';
        return (scanned.facility.icaoStruct.ident + suffix).padEnd(SCAN_CELLS, ' ');
    }

    /** `Menu?` shows while the cursor is on and the menu is closed (the trainer, section 6) */
    private isPromptShown(): boolean {
        return this.cursorController.cursorActive && !this.props.memory.nav4.menuOpen;
    }

    /** D-> or NRST was pressed on the page: the layers show again once it does (#728, #729) */
    public endDeclutter(): void {
        this.props.memory.nav4.declutter = false;
        this.mapChanged();
    }

    /** ENT on `Menu?`: the menu opens and the declutter ends (the trainer, section 10) */
    private openMenu(): void {
        this.setMenuOpen(true);
        this.props.memory.nav4.declutter = false;
        this.mapChanged();
    }

    /** Opens or closes the menu: its items are the cursor's stops while it is open, the page's fields while it is closed */
    private setMenuOpen(open: boolean): void {
        this.props.memory.nav4.menuOpen = open;
        this.row3.isReadonly = open;
        this.prompt.isReadonly = open;
        this.range.isReadonly = open;
        for (const item of this.menu.items()) {
            item.isReadonly = !open;
        }
    }

    private mapState(): Nav4MapState {
        const settings = this.props.userSettings;
        const memory = this.props.memory.nav4;
        const state = this.state;
        state.orientation = settings.getSetting('nav4Orientation').get();
        const range = settings.getSetting('nav4Range').get();
        if (range === 0) {
            state.range = this.autoRange();
        } else {
            state.range = range;
            this.isAutoAnew = true; //AUTO chosen after it starts anew
        }
        state.vor = settings.getSetting('nav4Vor').get();
        state.apt = settings.getSetting('nav4Apt').get();
        state.sua = memory.sua;
        state.declutter = memory.declutter;
        //`ARC` and its live radial, computed in each redraw (design of session 19b, 7.4); neither while the map draws
        //nothing, without a fix or without a direction of the orientation (row 3 stays forced by shownArc alone)
        this.arc = isMapDrawn(this.props, state.orientation) ? shownArc(this.props) : null;
        this.radial = this.arc === null ? null : arcRadialText(this.props, this.arc) + DEGREE;
        state.arcLabel = this.arc !== null && !this.scanShown;
        state.clearBoxes = this.clearBoxes();
        return state;
    }

    /** The orientation of the map; null while it has no direction, and the map is empty (upTrue) */
    private drawnOrientation(): Nav4Orientation | null {
        const orientation = this.props.userSettings.getSetting('nav4Orientation').get();
        return upTrue(this.props, orientation) === null ? null : orientation;
    }

    /**
     * The range AUTO uses, computed again when the active waypoint changed or the aircraft moves, and when the map shows anew:
     * NAV 4 comes back after another page, AUTO was chosen or the orientation changed (the trainer, 2027-01-01, #662)
     */
    private autoRange(): number {
        const memory = this.props.memory.nav4;
        const active = this.props.memory.nav.activeWaypoint;
        const from = active.getFromLeg();
        const leg = active.getActiveLeg();
        const gps = this.props.gps;
        const moving = gps.isValid() && gps.groundspeed > 0;
        //A heading that returns at rest in HDG up changes the points
        const orientation = this.drawnOrientation();
        const isObs = isObsCourseFlown(this.props);
        //Without a fix there is nothing to measure, and the range is kept until the fix returns
        if (memory.autoRangeNm !== null && !gps.isValid()) {
            return memory.autoRangeNm;
        }
        const setting = this.props.userSettings.getSetting('nav4Orientation').get();
        const isAnew = this.isAutoAnew || setting !== this.autoSetting;
        if (memory.autoRangeNm === null || from !== memory.autoFrom || leg !== memory.autoLeg || moving || isAnew
            || orientation !== this.autoOrientation) {
            //Without a direction AUTO measures as north up, as autoPoints does
            memory.autoRangeNm = chooseAutoRange(this.autoPoints(), memory.autoRangeNm, nav4AutoRangeMap(isAircraftLow(orientation ?? 'N', isObs)),
                {obs: isObs, approach: isApproachMode(this.props.memory.nav.navmode)}, isAnew);
            memory.autoFrom = from;
            memory.autoLeg = leg;
            this.autoOrientation = orientation;
            this.autoSetting = setting;
            this.isAutoAnew = false;
        }
        return memory.autoRangeNm;
    }

    /**
     * The active waypoint and the next waypoint of FPL 0, if there is one, as offsets from the aircraft in NM, right and
     * up in the map's orientation; not the next one while the active waypoint is an approach's missed approach point, so
     * that AUTO goes down to 1 NM near the MAP and stays there past it (the KLN 89 trainer, 2026-12-11, A6; design of
     * session 19b, 7.3). None without a fix or with nothing active. While the orientation has no direction, as north up:
     * the empty map still shows its range (a call)
     */
    private autoPoints(): readonly [number, number][] {
        this.points.length = 0;
        const gps = this.props.gps;
        const active = this.props.memory.nav.activeWaypoint;
        const target = active.getActiveWpt();
        const up = upTrue(this.props, this.props.userSettings.getSetting('nav4Orientation').get());
        if (!gps.isValid() || target === null) {
            return this.points;
        }
        this.aircraft.set(gps.coords.lat, gps.coords.lon);
        this.points.push(offsetFromAircraft(this.aircraft, target, up ?? 0));
        const next = active.getFollowingLeg();
        if (next !== null && active.getActiveLeg()?.fixType !== KLNFixType.MAP) {
            this.points.push(offsetFromAircraft(this.aircraft, next.wpt, up ?? 0));
        }
        return this.points;
    }
}
