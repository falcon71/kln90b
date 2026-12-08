import {Facility, FSComponent, ICAO, UserFacilityUtils, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController, EnterResult} from "./CursorController";
import {WaypointEditor} from "../controls/editors/WaypointEditor";
import type {MainPage} from "./MainPage";
import {EVT_SCAN_LEFT, EVT_SCAN_RIGHT} from "../HEvents";
import {STATUS_COLUMNS} from "../Screen";

type DirectToChildren = {
    ident: WaypointEditor,
};

/** A blank row of the page area */
const BLANK_ROW = ' '.repeat(16);
/** The field without an ident: five dashes, the glyph on dot row 7 (the KLN 89 trainer, 2026-12-07) */
const DASHES = '_____';
/** The page id in row 3 of the status column while the cursor is off (the KLN 89 trainer, 2026-12-07) */
const PAGE_ID = 'DIR'.padEnd(STATUS_COLUMNS, ' ');

/**
 * The Direct To page (3-32 to 3-35; the KLN 89 trainer, 2026-12-06; design of session 8a, section 7.2). D-> pushes it on
 * the page stack over any page of the frame (MainPage), with the cursor on its ident field. The page area's cells
 * (columns from 0):
 *
 * ```
 * row 0    DIRECT TO:        the title 2-11 (cells 9 to 18 of the screen)
 * row 2      KLO             the ident field 4-8 (cells 11 to 15 of the screen)
 * ```
 *
 * - **The default ident** (3-33): the waypoint the page beneath shows (FourLinePage.shownWaypoint: the waypoint under
 *   the cursor on FPL 0, rule 1; a waypoint page, nearest and ACT included, rule 3), else the active waypoint (rule 4),
 *   else blank. Rule 2: NAV 4 offers the waypoint of its scan field (Nav4Page). A default from FPL 0, an ACT page or
 *   NAV 4, and the active waypoint of a plan leg or a Direct To to a plan waypoint, keeps its index in FPL 0
 *   (FourLinePage.shownFplIdx), and flying that
 *   default unchanged flies that copy of a waypoint the plan holds twice (#493: the KLN 89 trainer, 2026-11-27, for the
 *   ACT page and the recentering; design of session 10, section 11.4). Any other waypoint, a typed one included, is
 *   flown by its facility, whose first copy in FPL 0 the engine finds. A Direct To to a waypoint of FPL 0 resumes the
 *   plan after it (4-12). A default shows in reverse video with the Ent prompt (WaypointEditorOptions.presented). A blank
 *   field shows five dashes over its underline, and on the dark tick of the flash the dashes go dark and the underline
 *   stays lit, the look of a data field; no reverse video, no prompt (the trainer, 2026-12-07,
 *   docs/kln89-trainer-data/2026-12-07/report-direct-to-cursor.md, section 1).
 * - **CLR** blanks a default or an open entry; on a blank field it pops the page, and the page beneath shows as it was,
 *   its cursor on the same field or off (the trainer).
 * - **ENT** on a default flies it at once, with no approval, also the active waypoint (the recentering, 3-34). ENT on a
 *   typed ident shows its approval (WaypointConfirmPage), whose ENT flies it; an ident no waypoint has opens the creation
 *   of a user waypoint (UserWaypointCreationPage, then the approval; 4-2 note, the trainer, 2026-10-15, #262 of the
 *   KLN 90B). ENT on a blank field cancels the Direct To (3-35) and pops the page: the unit stays on the page beneath,
 *   back on the leg of FPL 0 nearest the aircraft (3-35, 4-12; the core's ActiveWaypoint.cancelDirectTo), with nothing
 *   active when FPL 0 is empty (the trainer). After every Direct To flown, every pushed page closes and NAV 1 shows (the
 *   trainer).
 * - **The knobs with the cursor on:** the inner knob, pushed or pulled, types into the field; the outer knob moves within
 *   an open entry and does nothing else, so that no knob reaches the page beneath or the page tree (the trainer,
 *   2026-12-06: the outer knob never left the page). D-> on the page does nothing until ACTIVATE (session 13); NRST pops
 *   it before it pushes the menu.
 * - **CRSR** turns the cursor off, from a default, a blank field or a typed entry alike: the default or the typed
 *   letters are dropped, the field shows five steady dashes without the underline, the status column's row 3 shows
 *   `DIR`, and nothing flashes, no Ent prompt (the trainer, 2026-12-07, section 3). With the cursor off CLR, ENT and D->
 *   do nothing, and the knobs, pushed or pulled, close the page and act on the page beneath (MainPage's rule for a
 *   pushed page that does not handle a knob; section 4 and 6); turning back shows the page beneath, the Direct To page
 *   is gone (section 5). CRSR turns the cursor on again, always on a blank field (section 4).
 *
 * The OBS branches of the KLN 90B's page are left out until session 13: the mode is always Leg.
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
     * @param props the services
     * @param mainPage the page that shows this one
     * @param beneath the page D-> was pressed on, whose waypoint is the default
     */
    constructor(props: PageProps, private readonly mainPage: MainPage, beneath: FourLinePage) {
        super(props);
        const shown = beneath.shownWaypoint();
        if (shown !== null) {
            this.default = shown;
            this.defaultFplIdx = beneath.shownFplIdx();
        } else {
            const activeWaypoint = props.memory.nav.activeWaypoint;
            this.default = activeWaypoint.getActiveWpt();
            const activeIdx = activeWaypoint.getActiveFplIdx();
            this.defaultFplIdx = this.default !== null && activeIdx >= 0 ? activeIdx : null;
        }
        this.children = new UIElementChildren<DirectToChildren>({
            ident: new WaypointEditor(props, {
                value: () => this.default,
                empty: DASHES,
                presented: () => this.default !== null,
                opened: () => {
                    this.default = null;
                },
                entered: facility => this.fly(facility, null),
                approval: true,
                unknown: 'creation',
                duplicates: (ident, facilities) => mainPage.selectDuplicateWaypoint(ident, facilities),
            }),
        });
        this.cursorController = new CursorController(this.children);
        this.cursorController.setCursorActive(true);
    }

    render(): VNode {
        return (
            <pre>
                {`  DIRECT TO:    \n${BLANK_ROW}\n    `}{this.children.get('ident').render()}{`       \n${BLANK_ROW}`}
            </pre>
        );
    }

    public clear(): boolean {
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

    public async enter(): Promise<EnterResult> {
        if (!this.isCursorActive()) {
            return EnterResult.Handled_Keep_Focus; //ENT does nothing with the cursor off, no Direct To (the trainer, 2026-12-07)
        }
        if (this.children.get('ident').isEntered) {
            return this.cursorController.enter();
        }
        if (this.default !== null) {
            this.fly(this.default, this.defaultFplIdx);
        } else {
            //3-35: the cancel. The leg of FPL 0 nearest the aircraft becomes active; with FPL 0 empty nothing is
            this.props.memory.nav.activeWaypoint.cancelDirectTo();
            this.mainPage.popPage(this);
        }
        return EnterResult.Handled_Keep_Focus;
    }

    /**
     * Flies the Direct To from a temporary waypoint at the present position, as the KLN 90B's page does; the recentering
     * is the same call with the active waypoint. A waypoint with its index in FPL 0 flies that copy (#493), while FPL 0
     * still holds the waypoint there: FPL 0 may change while the page shows, and then the facility is flown, as the
     * KLN 90B's page does. Then NAV 1 shows, and every pushed page, this one included, closes
     * @param facility the waypoint
     * @param fplIdx the index in FPL 0 of the copy to fly; null for the first copy, or a waypoint outside the plan
     */
    private fly(facility: Facility, fplIdx: number | null): void {
        const coords = this.props.gps.coords;
        const from = UserFacilityUtils.createFromLatLon(ICAO.value("U", "XX", "", "d"), coords.lat, coords.lon, true);
        const activeWaypoint = this.props.memory.nav.activeWaypoint;
        const leg = fplIdx === null ? undefined : activeWaypoint.fpl0.getLegs()[fplIdx];
        if (fplIdx !== null && leg !== undefined && ICAO.valueEquals(leg.wpt.icaoStruct, facility.icaoStruct)) {
            activeWaypoint.directToFlightplanIndex(from, fplIdx);
        } else {
            activeWaypoint.directTo(from, facility);
        }
        this.mainPage.showFirstPage('NAV');
    }

    /**
     * CRSR turns the cursor off and on (the trainer, 2026-12-07, sections 3 and 4). Off, the default and an open entry
     * are dropped (the editor closes the entry when it loses the cursor); on again, the field is blank
     */
    public cursorPressed(): boolean {
        this.default = null;
        return super.cursorPressed();
    }

    /**
     * The pulled inner knob with the cursor off closes the page and acts on the page beneath, as the pushed knobs do
     * (the trainer, 2026-12-07, section 6). With the cursor on the turn goes to the field as the pushed knob's (MainPage)
     */
    public scanLeft(): boolean {
        return !this.isCursorActive() && this.mainPage.popAndDispatch(EVT_SCAN_LEFT);
    }

    public scanRight(): boolean {
        return !this.isCursorActive() && this.mainPage.popAndDispatch(EVT_SCAN_RIGHT);
    }

    public statusRow(): string | null {
        return this.isCursorActive() ? null : PAGE_ID;
    }

    /** NRST pops the page before it pushes the menu, so that CLR on the menu returns to the page beneath (the trainer) */
    public closesForNearestMenu(): boolean {
        return true;
    }

    /** Leaving the page or a power-off: an answer still to come for the field changes nothing */
    public destroy(): void {
        this.children.get('ident').cancel();
        super.destroy();
    }
}
