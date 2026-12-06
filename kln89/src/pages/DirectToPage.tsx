import {Facility, FSComponent, ICAO, UserFacilityUtils, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController, EnterResult} from "./CursorController";
import {WaypointEditor} from "../controls/editors/WaypointEditor";
import type {MainPage} from "./MainPage";

type DirectToChildren = {
    ident: WaypointEditor,
};

/** A blank row of the page area */
const BLANK_ROW = ' '.repeat(16);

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
 * - **The default ident** (3-33): the waypoint the page beneath shows (a waypoint page, nearest included;
 *   FourLinePage.shownWaypoint), else the active waypoint, else blank. Rules 1 and 2 of 3-33 (FPL 0, NAV 4) come with
 *   sessions 10 and 12. A default shows in reverse video with the Ent prompt (WaypointEditorOptions.presented); a blank
 *   field shows its underline and no prompt (the trainer).
 * - **CLR** blanks a default or an open entry; on a blank field it pops the page, and the page beneath shows as it was,
 *   its cursor on the same field or off (the trainer).
 * - **ENT** on a default flies it at once, with no approval, also the active waypoint (the recentering, 3-34). ENT on a
 *   typed ident shows its approval (WaypointConfirmPage), whose ENT flies it; an ident no waypoint has opens the creation
 *   of a user waypoint (UserWaypointCreationPage, then the approval; 4-2 note, the trainer, 2026-10-15, #262 of the
 *   KLN 90B). ENT on a blank field cancels the Direct To (3-35) and pops the page: the unit stays on the page beneath,
 *   with nothing active when FPL 0 is empty (the trainer). After every Direct To flown, every pushed page closes and NAV 1
 *   shows (the trainer).
 * - **The knobs:** the inner knob types into the field; the outer knob moves within an open entry and does nothing else.
 *   The page consumes both, so that no knob reaches the page beneath or the page tree (the trainer: the outer knob never
 *   left the page). D-> on the page does nothing until ACTIVATE (session 13); NRST pops it before it pushes the menu.
 * - **CRSR** does nothing: the cursor stays on the field (a call; the trainer was not asked).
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

    /**
     * @param props the services
     * @param mainPage the page that shows this one
     * @param beneath the page D-> was pressed on, whose waypoint is the default
     */
    constructor(props: PageProps, private readonly mainPage: MainPage, beneath: FourLinePage) {
        super(props);
        this.default = beneath.shownWaypoint() ?? props.memory.nav.activeWaypoint.getActiveWpt();
        this.children = new UIElementChildren<DirectToChildren>({
            ident: new WaypointEditor(props, {
                value: () => this.default,
                presented: () => this.default !== null,
                opened: () => {
                    this.default = null;
                },
                entered: facility => this.fly(facility),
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
        if (this.children.get('ident').isEntered) {
            return this.cursorController.enter();
        }
        if (this.default !== null) {
            this.fly(this.default);
        } else {
            //3-35: the cancel. With FPL 0 empty nothing is active then
            this.props.memory.nav.activeWaypoint.cancelDirectTo();
            this.mainPage.popPage(this);
        }
        return EnterResult.Handled_Keep_Focus;
    }

    /**
     * Flies the Direct To from a temporary waypoint at the present position, as the KLN 90B's page does; the recentering
     * is the same call with the active waypoint. Then NAV 1 shows, and every pushed page, this one included, closes
     */
    private fly(facility: Facility): void {
        const coords = this.props.gps.coords;
        const from = UserFacilityUtils.createFromLatLon(ICAO.value("U", "XX", "", "d"), coords.lat, coords.lon, true);
        this.props.memory.nav.activeWaypoint.directTo(from, facility);
        this.mainPage.showFirstPage('NAV');
    }

    /** The cursor stays on the field */
    public cursorPressed(): boolean {
        return true;
    }

    public innerLeft(): boolean {
        return true;
    }

    public innerRight(): boolean {
        return true;
    }

    public outerLeft(): boolean {
        return true;
    }

    public outerRight(): boolean {
        return true;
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
