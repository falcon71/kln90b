import {Facility, FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController, EnterResult} from "./CursorController";
import {WaypointEditor} from "../controls/editors/WaypointEditor";
import type {MainPage} from "./MainPage";
import {Nav4Page} from "./Nav4Page";
import {EVT_SCAN_LEFT, EVT_SCAN_RIGHT} from "../HEvents";
import {STATUS_COLUMNS} from "../Screen";
import {TextDisplay} from "../controls/displays/TextDisplay";
import {showScratchpad} from "../controls/StatusColumn";
import {ACTIVE_ARROW, DEGREE, DIRECT_TO} from "../data/Format";
import {courseAtWaypoint} from "@klncore/data/navdata/ObsGeometry";
import {roundBearing} from "@klncore/data/navdata/Bearing";
import {pilotDirectToFrom} from "../data/PilotDirectTo";
import {KLNFixType, KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {approachSuffix} from "../data/navdata/ApproachTexts";
import {FROM} from "@klncore/data/NavState";
import {approachWaypointUses} from "../data/ApproachWaypointUses";
import {ApproachWaypointUsePage} from "./ApproachWaypointUsePage";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";

type DirectToChildren = {
    title: TextDisplay,
    ident: WaypointEditor,
};

/** A blank row of the page area */
const BLANK_ROW = ' '.repeat(16);
/** The field without an ident: five dashes, the glyph on dot row 7 (the KLN 89 trainer, 2026-12-07) */
const DASHES = '_____';
/** The page id in row 3 of the status column while the cursor is off (the KLN 89 trainer, 2026-12-07) */
const PAGE_ID = 'DIR'.padEnd(STATUS_COLUMNS, ' ');
/** The title, page cells 2 to 11 (screen 9 to 18; the KLN 89 trainer, 2026-12-06) */
const DIRECT_TO_TITLE = 'DIRECT TO:';
/**
 * The title in OBS mode after D-> on the page, page cells 2 to 10 (screen 9 to 17), blank padded to the cells of
 * `DIRECT TO:` (figure 4-126; the KLN 89 trainer, 2026-12-08, report-session-13-obs.md, section 7)
 */
const ACTIVATE_TITLE = 'ACTIVATE:'.padEnd(DIRECT_TO_TITLE.length, ' ');
/**
 * Line 1 of the scratchpad after a Direct To in OBS mode with the course read from the indicator: a blank, the Direct To
 * symbol, two cells, and `CRS` (figure 4-123, which draws the symbol; C-1 lists the message as `D>CRS`, the guide's
 * glyph of the D-> key). The cells are the trainer's program's (0x5D6D4 of Kln89.exe: a blank, two glyphs and `CRS`,
 * over ` %3u` and the degree sign, the course blank-padded; design of session 17, section 11)
 */
const DIRECT_TO_COURSE = ` ${DIRECT_TO}${ACTIVE_ARROW}CRS`;

/**
 * The Direct To page (3-32 to 3-35; the KLN 89 trainer, 2026-12-06; design of session 8a, section 7.2). D-> pushes it on
 * the page stack over any page of the frame (MainPage), with the cursor on its ident field. The page area's cells
 * (columns from 0):
 *
 * ```
 * row 0    DIRECT TO:        the title 2-11 (cells 9 to 18 of the screen); ACTIVATE: 2-10 (cells 9 to 17)
 * row 2      KLO             the ident field 4-8 (cells 11 to 15 of the screen)
 * ```
 *
 * - **The default ident** (3-33): the waypoint the page beneath shows (FourLinePage.shownWaypoint: the waypoint under
 *   the cursor on FPL 0, rule 1; a waypoint page, nearest and ACT included, rule 3), else the active waypoint (rule 4),
 *   else blank; with the missed approach point active and passed (`toFrom` FROM) the waypoint after it in FPL 0, the
 *   first of the missed approach, with its index (rule 4; 5-4 step 6; the KLN 89 trainer, 2026-12-10,
 *   report-session-19a-approaches.md, section 5: `RW23m` before it, `UGh` past it, flown by one ENT). Rule 2: NAV 4
 *   offers the waypoint of its scan field while the inner knob is pulled, the passed MAP included; with the knob pushed
 *   in rule 4 applies (Nav4Page; the trainer, 2026-12-31, #653). A default from FPL 0, an ACT page or
 *   NAV 4's scan, and the active waypoint of a plan leg or a Direct To to a plan waypoint, keeps its index in FPL 0
 *   (FourLinePage.shownFplIdx), and flying that
 *   default unchanged flies that copy of a waypoint the plan holds twice (#493: the KLN 89 trainer, 2026-11-27, for the
 *   ACT page and the recentering; design of session 10, section 11.4). Any other waypoint, a typed one included, is
 *   flown by its facility, whose first copy in FPL 0 the engine finds. A Direct To to a waypoint of FPL 0 resumes the
 *   plan after it (4-12). A default shows in reverse video with the Ent prompt (WaypointEditorOptions.presented). A blank
 *   field shows five dashes over its underline, and on the dark tick of the flash the dashes go dark and the underline
 *   stays lit, the look of a data field; no reverse video, no prompt (the trainer, 2026-12-07,
 *   docs/kln89-trainer-data/2026-12-07/report-direct-to-cursor.md, section 1).
 * - **An approach fix** (3-33 note; the trainer, 2026-12-10, section 1; design of session 19a, section 9.2): an ident
 *   that FPL 0's approach uses (data/ApproachWaypointUses.ts) is flown to the approach's copy. Used once (`BAE` as the
 *   MAHP only), that copy at once; used in two ways or more, an en route copy of FPL 0 counted as one, the page that
 *   asks how it is used comes first (ApproachWaypointUsePage), and the copy chosen is flown; its CLR leaves the field
 *   blank. It comes for a typed ident, after the Duplicate Waypoint page and before the approval (the editor's
 *   `chooseUse`), and for ENT on a default from a waypoint page, which names no copy, and then the Direct To flies at
 *   once after it. Never for a default that names its copy (FPL 0's row, an ACT page, NAV 4's scan, the missed approach
 *   past the MAP) nor for the active waypoint's default (the trainer: `UGf` from FPL 0, `UGh` past the MAP; a call
 *   for the active waypoint off the plan). A use whose copy FPL 0 no longer holds at ENT flies the facility (fly).
 * - **A default that names an approach copy** shows its suffix after the ident (`UGf` from FPL 0's row, `RW23m` before
 *   the MAP, `UGh` past it; the trainer, sections 1 and 5); a default from a waypoint page and a typed ident show the
 *   bare ident (defaultSuffix).
 * - **CLR** blanks a default or an open entry; on a blank field it pops the page, and the page beneath shows as it was,
 *   its cursor on the same field or off (the trainer).
 * - **ENT** on a default flies it at once, with no approval, also the active waypoint (the recentering, 3-34). ENT on a
 *   typed ident shows its approval (WaypointConfirmPage), whose ENT flies it; an ident no waypoint has opens the creation
 *   of a user waypoint (UserWaypointCreationPage, then the approval; 4-2 note, the trainer, 2026-10-15, #262 of the
 *   KLN 90B). ENT on a blank field cancels the Direct To (3-35) and pops the page: the unit stays on the page beneath,
 *   back on the leg of FPL 0 nearest the aircraft (3-35, 4-12; the core's ActiveWaypoint.cancelDirectTo), with nothing
 *   active when FPL 0 is empty (the trainer). After every Direct To flown, every pushed page closes and NAV 1 shows (the
 *   trainer), but D-> pressed on NAV 4 returns to NAV 4: its cursor and its open menu come back, not its declutter, and the scan
 *   field of the pulled knob starts on the new active waypoint, after a default as after a typed ident (the trainer,
 *   2026-12-31, #728; a real unit in a video does it too). A page pushed over NAV 4 (ALT 1, the NRST menu) leads to NAV 1.
 * - **The approach modes:** every Direct To flown cancels APR ACTV, back to ARM and the scale of 1.0 NM (5-4 step 5; the
 *   core's ModeController.deactivateApproach, as the KLN 90B's page; design of session 18, section 9a). In ARM it changes
 *   nothing: the controller keeps an approach armed while it is loaded and the aircraft within 30 NM (5-2).
 * - **The knobs with the cursor on:** the inner knob, pushed or pulled, types into the field; the outer knob moves within
 *   an open entry and does nothing else, so that no knob reaches the page beneath or the page tree (the trainer,
 *   2026-12-06: the outer knob never left the page). D-> on the page toggles ACTIVATE in OBS mode (below) and does
 *   nothing in Leg mode; NRST pops it before it pushes the menu.
 * - **CRSR** turns the cursor off, from a default, a blank field or a typed entry alike: the default or the typed
 *   letters are dropped, the field shows five steady dashes without the underline, the status column's row 3 shows
 *   `DIR`, and nothing flashes, no Ent prompt (the trainer, 2026-12-07, section 3). With the cursor off CLR and ENT do
 *   nothing, D-> only toggles ACTIVATE in OBS mode (the trainer, 2026-12-08), and the knobs, pushed or pulled, close
 *   the page and act on the page beneath (MainPage's rule for a pushed page that does not handle a knob; section 4 and
 *   6); turning back shows the page beneath, the Direct To page is gone (section 5). CRSR turns the cursor on again,
 *   always on a blank field (section 4).
 * - **OBS mode** (4-39, 4-40; design of session 13, section 7.2; the trainer, 2026-12-08, report-session-13-obs.md,
 *   section 7), the OBS branches of the KLN 90B's page: each D-> on the page toggles the title between `DIRECT TO:` and
 *   `ACTIVATE:`, with the cursor on or off; the rest of the page stays the Direct To page's. A Direct To sets the course
 *   to the direct path's course at the waypoint (#370), or keeps the course held with the aircraft on the waypoint
 *   (#426); ACTIVATE makes the waypoint active and keeps the true course, so that the deviation is measured through the
 *   new waypoint and the course shown changes with its variation (#154, #425), a waypoint outside FPL 0 too. With the
 *   course read from the indicator (4-37) the unit cannot set it: both lay it as read through the new waypoint (#435),
 *   and a Direct To tells the course to set in the scratchpad, `D>CRS` over the course and its degree sign (4-39,
 *   figure 4-123; C-1). ENT on a blank field closes the page and changes nothing, under either title (#496; the
 *   trainer). A page in `ACTIVATE:` whose mode changes to Leg goes back to `DIRECT TO:` (the KLN 90B's `tick`).
 */
export class DirectToPage extends FourLinePage {
    readonly pageType = null;
    readonly pageNumber = null;
    readonly children: UIElementChildren<DirectToChildren>;
    readonly cursorController: CursorController;
    /** The default ident the field presents; null once CLR or an entry dropped it, or when there is none */
    private default: Facility | null;
    /** The index in FPL 0 of the default's copy (#493); null for a default outside the plan */
    private readonly defaultFplIdx: number | null;
    /**
     * Whether ENT on the default asks how an approach fix is used: a default from the page beneath that names no copy
     * of FPL 0 (a waypoint page), not the active waypoint's (design of session 19a, section 9.2)
     */
    private readonly defaultAsks: boolean;
    /** The index in FPL 0 of the copy the entry's waypoint is flown to, by its use (chooseUse); null for the facility */
    private entryFplIdx: number | null = null;
    /** The title `ACTIVATE:` in OBS mode, toggled by D-> on the page (4-40) */
    private activateMode: boolean = false;

    /**
     * @param props the services
     * @param mainPage the page that shows this one
     * @param beneath the page D-> was pressed on, whose waypoint is the default
     */
    constructor(props: PageProps, private readonly mainPage: MainPage, private readonly beneath: FourLinePage) {
        super(props);
        const shown = beneath.shownWaypoint();
        const activeWaypoint = props.memory.nav.activeWaypoint;
        const active = activeWaypoint.getActiveLeg();
        const activeIdx = activeWaypoint.getActiveFplIdx();
        if (shown !== null) {
            this.default = shown;
            this.defaultFplIdx = beneath.shownFplIdx();
            this.defaultAsks = this.defaultFplIdx === null;
        } else if (active !== null && activeIdx >= 0 && active.fixType === KLNFixType.MAP && props.memory.nav.toFrom === FROM) {
            //Rule 4 past the MAP: the leg after it, with its index, so that ENT flies that copy and the plan continues
            //after it (3-33, 5-4 step 6; the trainer, 2026-12-10, section 5). Blank when FPL 0 ends with the MAP, as the
            //KLN 90B's page (a call)
            const following = activeWaypoint.getFollowingLeg();
            this.default = following?.wpt ?? null;
            this.defaultFplIdx = following === null ? null : activeIdx + 1;
            this.defaultAsks = false;
        } else {
            this.default = activeWaypoint.getActiveWpt();
            this.defaultFplIdx = this.default !== null && activeIdx >= 0 ? activeIdx : null;
            this.defaultAsks = false;
        }
        this.children = new UIElementChildren<DirectToChildren>({
            title: new TextDisplay(DIRECT_TO_TITLE),
            ident: new WaypointEditor(props, {
                value: () => this.default,
                suffix: () => this.defaultSuffix(),
                empty: DASHES,
                presented: () => this.default !== null,
                opened: () => {
                    this.default = null;
                    this.entryFplIdx = null;
                },
                entered: facility => this.fly(facility, this.entryFplIdx),
                approval: true,
                unknown: 'creation',
                duplicates: (ident, facilities) => mainPage.selectDuplicateWaypoint(ident, facilities),
                chooseUse: facility => this.chooseUse(facility),
            }),
        });
        this.cursorController = new CursorController(this.children);
        this.cursorController.setCursorActive(true);
    }

    render(): VNode {
        return (
            <pre>
                {'  '}{this.children.get('title').render()}{`    \n${BLANK_ROW}\n    `}{this.children.get('ident').render()}{`       \n${BLANK_ROW}`}
            </pre>
        );
    }

    public override clear(): boolean {
        if (!this.isCursorActive()) {
            return true; //CLR does nothing with the cursor off (the trainer, 2026-12-07)
        }
        if (this.cursorController.clear()) {
            return true; //An open entry closes, and the field is blank: its default went when the entry opened
        }
        if (this.default !== null) {
            this.default = null;
            return true;
        }
        this.mainPage.popPage(this);
        return true;
    }

    public override async enter(): Promise<EnterResult> {
        if (!this.isCursorActive()) {
            return EnterResult.Handled_Keep_Focus; //ENT does nothing with the cursor off, no Direct To (the trainer, 2026-12-07)
        }
        if (this.children.get('ident').isEntered) {
            return this.cursorController.enter();
        }
        if (this.default !== null && this.defaultAsks) {
            //A default from a waypoint page names no copy: an approach fix asks how it is used first, and the Direct To
            //then flies at once, without the approval (the trainer, 2026-12-10, section 1: `MK` from NDB 2)
            const facility = this.default;
            const fplIdx = await this.useOf(facility);
            if (fplIdx === undefined) {
                this.default = null; //CLR on the use page: the field is blank (the trainer)
            } else {
                this.fly(facility, fplIdx);
            }
        } else if (this.default !== null) {
            this.fly(this.default, this.defaultFplIdx);
        } else {
            //3-35: the cancel. The leg of FPL 0 nearest the aircraft becomes active; with FPL 0 empty nothing is. In OBS
            //mode, under either title, it changes nothing: the active waypoint, the course and the deviation from the OBS
            //line through that waypoint all stay (the KLN 89 trainer, 2026-11-25, #496, and 2026-12-08, section 7)
            if (!this.props.modeController.isObsModeActive()) {
                this.props.memory.nav.activeWaypoint.cancelDirectTo();
            }
            this.mainPage.popPage(this);
        }
        return EnterResult.Handled_Keep_Focus;
    }

    /**
     * The suffix of the approach copy the default names by its index (`UGf` from FPL 0's row, `RW23m` before the MAP,
     * `UGh` past it; the KLN 89 trainer, 2026-12-10, report-session-19a-approaches.md, sections 1 and 5), as FPL 0 and
     * the status column show it (approachSuffix). None for a default without an index (a waypoint page), for an en route
     * copy, and for an index FPL 0 no longer holds the waypoint at
     */
    private defaultSuffix(): string {
        if (this.default === null || this.defaultFplIdx === null) {
            return '';
        }
        const leg = this.props.memory.nav.activeWaypoint.fpl0.getLegs()[this.defaultFplIdx];
        if (leg === undefined || leg.type !== KLNLegType.APP || !sameWaypoint(leg.wpt.icaoStruct, this.default.icaoStruct)) {
            return '';
        }
        return approachSuffix(leg.fixType);
    }

    /**
     * The editor's `chooseUse`: the use of a typed ident, whose copy the approval's ENT then flies
     * @returns false when the pilot chose none on the use page: the entry closes and the field is blank
     */
    private async chooseUse(facility: Facility): Promise<boolean> {
        this.entryFplIdx = null;
        const fplIdx = await this.useOf(facility);
        if (fplIdx === undefined) {
            return false;
        }
        this.entryFplIdx = fplIdx;
        return true;
    }

    /**
     * How FPL 0's approach uses a waypoint (data/ApproachWaypointUses.ts; 3-33 note; the trainer, 2026-12-10, section 1):
     * not at all, the facility is flown; once, that copy; in two ways or more, the copy the pilot chooses on the use page
     * @returns the index in FPL 0 of the copy to fly, null for the facility, undefined when the pilot chose none
     */
    private async useOf(facility: Facility): Promise<number | null | undefined> {
        const uses = approachWaypointUses(this.props.memory.nav.activeWaypoint.fpl0, facility);
        if (uses.length === 0) {
            return null;
        }
        if (uses.length === 1) {
            return uses[0].fplIdx;
        }
        const use = await ApproachWaypointUsePage.ask(this.props, this.mainPage, facility, uses);
        return use === null ? undefined : use.fplIdx;
    }

    /**
     * Flies the Direct To from a temporary waypoint at the present position, as the KLN 90B's page does; the recentering
     * is the same call with the active waypoint. A waypoint with its index in FPL 0 flies that copy (#493), while FPL 0
     * still holds the waypoint there: FPL 0 may change while the page shows, and then the facility is flown, as the
     * KLN 90B's page does. Then every pushed page, this one included, closes, and NAV 1 shows, or NAV 4 again when D-> was
     * pressed there (#728)
     * @param facility the waypoint
     * @param fplIdx the index in FPL 0 of the copy to fly; null for the first copy, or a waypoint outside the plan
     */
    private fly(facility: Facility, fplIdx: number | null): void {
        const coords = this.props.gps.coords;
        const from = pilotDirectToFrom(coords);
        const activeWaypoint = this.props.memory.nav.activeWaypoint;
        const leg = fplIdx === null ? undefined : activeWaypoint.fpl0.getLegs()[fplIdx];
        if (fplIdx !== null && leg !== undefined && sameWaypoint(leg.wpt.icaoStruct, facility.icaoStruct)) {
            activeWaypoint.directToFlightplanIndex(from, fplIdx);
        } else {
            activeWaypoint.directTo(from, facility);
        }
        //5-4 step 5: a Direct To cancels APR ACTV, back to ARM and the scale of 1.0 NM, as the KLN 90B's page does (design
        //of session 18, section 9a)
        this.props.modeController.deactivateApproach();
        if (this.props.modeController.isObsModeActive()) {
            this.layObsCourse(facility);
        }
        if (this.beneath instanceof Nav4Page) {
            this.mainPage.popPage(this);
        } else {
            this.mainPage.showFirstPage('NAV');
        }
    }

    /**
     * The course of OBS mode after a Direct To or ACTIVATE, laid through the waypoint just made active (4-39, 4-40; the
     * KLN 90B's DirectToPage, 5-37 there)
     * @param facility the waypoint made active
     */
    private layObsCourse(facility: Facility): void {
        const modeController = this.props.modeController;
        const coords = this.props.gps.coords;
        const obsIndicator = this.props.indicator.obsMag;
        if (obsIndicator !== null && modeController.isObsReadFromIndicator()) {
            //4-39: the unit cannot change a course it reads from the indicator (#435), neither by a Direct To nor by
            //ACTIVATE. It is still laid, as read, through the new waypoint: the leg from the aircraft that the Direct To
            //set up is not the course line
            modeController.setObs(obsIndicator, true);
            if (!this.activateMode) {
                //4-39, figure 4-123: the course to set is the direct path's course at the waypoint (#370), or the course
                //held with the aircraft on the waypoint (#426), shown in the variation of the new waypoint: the number
                //the pilot would see once it is set
                const obsTrue = courseAtWaypoint(coords, facility) ?? modeController.getObsTrue();
                showScratchpad(this.props.bus, [DIRECT_TO_COURSE, `${String(roundBearing(modeController.trueToObsMag(obsTrue))).padStart(3, ' ')}${DEGREE}`]);
            }
        } else if (this.activateMode) {
            //4-40: ACTIVATE keeps the course and lays it through the new waypoint, so the bar is not recentered (#154). The
            //course kept is the true one, so the number shown changes with the variation of the new waypoint (the
            //KLN 89 trainer, 2026-10-25, #425, and 2026-12-08, section 7)
            modeController.setObsTrueOnUnit(modeController.getObsTrue(), true);
        } else {
            //4-39: the course set is the direct path's course at the waypoint, where the deviation is measured, not the
            //bearing at the aircraft, which differs on a long direct path (#370). With the aircraft on the waypoint there
            //is no such course, and the course held is kept (#426)
            modeController.setObsTrueOnUnit(courseAtWaypoint(coords, facility) ?? modeController.getObsTrue(), true);
        }
    }

    /**
     * D-> on the page (MainPage.directToPressed): in OBS mode it toggles the title between `DIRECT TO:` and `ACTIVATE:`,
     * with the cursor on or off; in Leg mode it does nothing (4-40; the KLN 89 trainer, 2026-12-08, section 7)
     */
    public toggleActivate(): void {
        if (this.props.modeController.isObsModeActive()) {
            this.activateMode = !this.activateMode;
        }
    }

    /** A page in `ACTIVATE:` whose mode changed to Leg goes back to `DIRECT TO:` (the KLN 90B's DirectToPage.tick) */
    override tick(blink: boolean): void {
        super.tick(blink);
        if (this.activateMode && !this.props.modeController.isObsModeActive()) {
            this.activateMode = false;
        }
        this.children.get('title').text = this.activateMode ? ACTIVATE_TITLE : DIRECT_TO_TITLE;
    }

    /**
     * CRSR turns the cursor off and on (the trainer, 2026-12-07, sections 3 and 4). Off, the default and an open entry
     * are dropped (the editor closes the entry when it loses the cursor); on again, the field is blank
     */
    public override cursorPressed(): boolean {
        this.default = null;
        return super.cursorPressed();
    }

    /**
     * The pulled inner knob with the cursor off closes the page and acts on the page beneath, as the pushed knobs do
     * (the trainer, 2026-12-07, section 6). With the cursor on the turn goes to the field as the pushed knob's (MainPage)
     */
    public override scanLeft(): boolean {
        return !this.isCursorActive() && this.mainPage.popAndDispatch(EVT_SCAN_LEFT);
    }

    public override scanRight(): boolean {
        return !this.isCursorActive() && this.mainPage.popAndDispatch(EVT_SCAN_RIGHT);
    }

    public override statusRow(): string | null {
        return this.isCursorActive() ? null : PAGE_ID;
    }

    /**
     * The cursor never reaches the mode field here: the outer knob stays on the waypoint field (the KLN 89 trainer,
     * 2026-12-06 and 2026-12-08; design of session 13, section 8.2)
     */
    public override hasModeStop(): boolean {
        return false;
    }

    /** NRST pops the page before it pushes the menu, so that CLR on the menu returns to the page beneath (the trainer) */
    public override closesForNearestMenu(): boolean {
        return true;
    }

    /** MSG drops the page, so that the second MSG returns to the page beneath (the trainer, 2026-12-06) */
    public override closesForMessagePage(): boolean {
        return true;
    }

    /** Leaving the page or a power-off: an answer still to come for the field changes nothing */
    public override destroy(): void {
        this.children.get('ident').cancel();
        super.destroy();
    }
}
