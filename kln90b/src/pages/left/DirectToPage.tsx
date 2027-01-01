import {Facility, FSComponent, ICAO, UserFacilityUtils, VNode} from '@microsoft/msfs-sdk';
import {SixLineHalfPage} from "../FiveSegmentPage";
import {PageProps, UIElementChildren} from "../Page";
import {CursorController} from "../CursorController";
import {WaypointEditor} from "../../controls/editors/WaypointEditor";
import {MainPage} from "../MainPage";
import {isWapointPage, unpackFacility} from "../right/WaypointPage";
import {Nav1Page} from "./Nav1Page";
import {Fpl0Page} from "./FplPage";
import {SuperNav5Page} from "./SuperNav5Page";
import {StatusLineMessageEvents} from "../../controls/StatusLine";
import {reportErrors} from "@klncore/ErrorEvent";
import {padInt} from "@klncore/data/NumberFormat";
import {roundBearing} from "../../data/Coordinates";
import {TextDisplay} from "../../controls/displays/TextDisplay";
import {KLNFixType} from "@klncore/data/flightplan/Flightplan";
import {FROM} from "../../data/VolatileMemory";
import {FlightPlanWaypint, isFlightPlanWaypint} from "../../controls/FlightplanList";
import {courseAtWaypoint} from "@klncore/data/navdata/ObsGeometry";
import {ActPagePage} from "../right/ActPage";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";


type DirectToPageTypes = {
    title: TextDisplay,
    wpt: WaypointEditor,
}

/**
 * 3-27
 */
export class DirectToPage extends SixLineHalfPage {

    public readonly cursorController;
    readonly children: UIElementChildren<DirectToPageTypes>;

    readonly name: string = "DIR  "; //The KLN 89 and KLN 90B trainer display DIR

    private activateMode: boolean = false;
    //If the user performs a direct to by selecting a wpt from the fpl 0 page, then the KLN knows wheter you selected
    //the first or any other occurence
    private readonly flightPlanIndex: number | null = null;

    /** @param directToAutoFill the waypoint to offer, or null for a blank field; left out, the one of the pages shown (offer) */
    constructor(props: PageProps, directToAutoFill: Facility | FlightPlanWaypint | null = DirectToPage.offer(props)) {
        super(props);

        let facility: Facility | null;
        if (isFlightPlanWaypint(directToAutoFill)) {
            facility = directToAutoFill.wpt;
            this.flightPlanIndex = directToAutoFill.index;
        } else {
            facility = directToAutoFill;
            this.flightPlanIndex = null;
        }


        this.children = new UIElementChildren<DirectToPageTypes>({
            title: new TextDisplay("DIRECT TO:"),
            wpt: new WaypointEditor({
                ...this.props,
                enterCallback: this.performDirectTo.bind(this),
                value: facility,
                parent: this,
                offerCreation: true, //#262 4-2, checked in the KLN 89 trainer, 2026-10-15
            }),
        });

        this.cursorController = new CursorController(this.children);
        this.cursorController.setCursorActive(true);
        if (directToAutoFill !== null) {
            reportErrors(this.children.get("wpt").confirmCurrentValue(), this.props.bus);
        }
    }

    /** True while the page asks for the approval of the waypoint it offers (3-28), with nothing entered */
    public isDefaultOffered(): boolean {
        return this.children.get("wpt").isApprovingOwnValue();
    }

    /** True while the page that creates the waypoint of the typed ident is open on the right (#262) */
    public isCreatingWaypoint(): boolean {
        return this.children.get("wpt").isWaitingForCreation();
    }

    public directToPressed(): void {
        if (!this.props.modeController.isObsModeActive()) {
            return;
        }
        this.activateMode = !this.activateMode;
        this.children.get("title").text = this.activateMode ? "ACTIVATE:" : "DIRECT TO:";
    }

    /**
     * CLR blanks a default or an entry (3-29). On the blank field it closes the page, and with the cursor off this page
     * does nothing (checked in the KLN 89 trainer, 2026-12-16, #607). The page beneath shows with its cursor on the same
     * field or off (the trainer, 2026-12-07). D-> itself has closed what was open there (MainPage.closeLeftEntry, #750), but for
     * an ident whose waypoint was being created, which goes now, as ENT drops it by turning that cursor off: the next ENT must not
     * act on it (#483). MOVE ? of FPL 0 (#746) and a procedure header's DELETE ...? (#747) stay open
     */
    public override clear(): boolean {
        if (this.cursorController.cursorActive && this.children.get("wpt").isBlank()) {
            const mainPage = this.props.pageManager.getCurrentPage() as MainPage;
            mainPage.popLeftPage();
            mainPage.getLeftPage().getCursorController().dropOpenEntry();
            return true;
        }
        return super.clear();
    }

    public override tick(blink: boolean): void {
        super.tick(blink);

        if (this.activateMode && !this.props.modeController.isObsModeActive()) {
            this.activateMode = false;
            this.children.get("title").text = "DIRECT TO:";
        }
    }

    public render(): VNode {
        return (<pre>
            {this.children.get("title").render()}<br/>
            <br/>
            &nbsp &nbsp{this.children.get("wpt").render()}
        </pre>);
    }

    private performDirectTo(waypoint: Facility | null) {
        const mainPage = this.props.pageManager.getCurrentPage() as MainPage;
        mainPage.popLeftPage();
        //4-11 figure 4-42 (FPL 0): the left page comes back with the cursor off. Super NAV 5 keeps its left cursor (both
        //trainers, 2026-12-31, #730)
        mainPage.getLeftPage().getCursorController().setCursorActive(false);
        if (waypoint === null) { //3-29 clear DCT
            //In OBS mode the cancel changes nothing: the active waypoint, the OBS course and the deviation from the OBS
            //line through that waypoint all stay, with no message (checked in the KLN 89 trainer, 2026-11-25, #496)
            if (!this.props.modeController.isObsModeActive()) {
                this.props.memory.navPage.activeWaypoint.cancelDirectTo();
            }
        } else {
            const from = UserFacilityUtils.createFromLatLon(ICAO.value("U", "XX", "", "d"), this.props.sensors.in.gps.coords.lat, this.props.sensors.in.gps.coords.lon, true);
            //FPL 0 can change while the page is open (an EFB route sync), so the index may no longer name the waypoint
            const leg = this.flightPlanIndex === null ? undefined : this.props.memory.fplPage.flightplans[0].getLegs()[this.flightPlanIndex];
            if (this.flightPlanIndex !== null && leg !== undefined && sameWaypoint(leg.wpt.icaoStruct, waypoint.icaoStruct)) {
                this.props.memory.navPage.activeWaypoint.directToFlightplanIndex(from, this.flightPlanIndex);
            } else {
                this.props.memory.navPage.activeWaypoint.directTo(from, waypoint);
            }

            this.props.modeController.deactivateApproach();
            if (this.props.modeController.isObsModeActive()) {
                const obsIndicator = this.props.sensors.in.obsMag;
                if (obsIndicator !== null && this.props.modeController.isObsReadFromIndicator()) {
                    //5-37, the maintainer's ruling of 2026-10-26: the course on an indicator the unit reads and cannot drive is
                    //the input, and the unit only reads it, so neither the Direct To nor ACTIVATE sets it (#435). The course is
                    //still laid, as read, through the new waypoint: the leg from the aircraft that the Direct To set up is not
                    //the course line, and the next tick would not lay it again with the same variation. No output is written,
                    //so there is nothing to slew (#261)
                    this.props.modeController.setObs(obsIndicator, true);
                    if (!this.activateMode) {
                        //The course to set is the direct path's course at the waypoint (#370), or the course held with the
                        //aircraft on the waypoint (#426), in the variation of the new waypoint: the number the pilot would see
                        //once it is set. It is not set here, so it is converted only
                        const obsTrue = courseAtWaypoint(this.props.sensors.in.gps.coords, waypoint) ?? this.props.modeController.getObsTrue();
                        this.props.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", `d› CRS ${padInt(roundBearing(this.props.modeController.trueToObsMag(obsTrue)), 3)}°`);
                    }
                } else if (this.activateMode) {
                    //5-37: ACTIVATE keeps the course and lays it through the new waypoint, so the bar is not recentered (#154).
                    //The course kept is the true one, so the number shown changes with the variation of the new waypoint
                    //(checked in the KLN 89 trainer, 2026-10-25, #425); the output is written at once, so that a driven
                    //indicator is slewed to the new number before it is read again (#261)
                    this.props.modeController.setObsTrueOnUnit(this.props.modeController.getObsTrue(), true);
                } else {
                    //5-37: the course set is the direct path's course at the waypoint, where the deviation is measured, not the
                    //bearing at the aircraft, which differs on a long direct path (#370). With the aircraft on the waypoint
                    //there is no such course, and the course held is kept (#426)
                    this.props.modeController.setObsTrueOnUnit(courseAtWaypoint(this.props.sensors.in.gps.coords, waypoint) ?? this.props.modeController.getObsTrue(), true);

                    if (this.props.planeSettings.output.obsTarget === 0) {
                        this.props.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", `d› CRS ${padInt(roundBearing(this.props.modeController.getObsMag()), 3)}°`);
                    }
                }

            }
            //3-28: NAV 1 comes up on the right unless it is on the left. A Direct To made on Super NAV 5, which shows again once
            //this page has gone, stays there (the maintainer in the AVsoftech KLN 90B trainer, 2026-12-31, and the KLN 89
            //trainer on its NAV 4, that day; #728)
            if (!(mainPage.getLeftPage() instanceof Nav1Page) && !(mainPage.getOverlayPage() instanceof SuperNav5Page)) {
                mainPage.setRightPage(new Nav1Page(this.props));
            }
        }
    }

    /** The waypoint a Direct To page opened now offers (3-28), with its place in FPL 0 where it is one of the plan */
    public static offer(props: PageProps): Facility | FlightPlanWaypint | null {
        const mainPage = props.pageManager.getCurrentPage() as MainPage;
        //1 flightplan 0 with cursor
        const leftPage = mainPage.getLeftPage();
        if (leftPage instanceof Fpl0Page) {
            const selectedFacility = leftPage.getSelectedWaypoint();
            if (selectedFacility !== null) {
                return selectedFacility;
            }
        }
        //2 super nav 5 page
        const overlayPage = mainPage.getOverlayPage();
        if (overlayPage instanceof SuperNav5Page) {
            const selectedFacility = overlayPage.getDirectToTarget();
            if (selectedFacility !== null) {
                return selectedFacility;
            }
        }

        //3 waypoint page is shown
        const rightPage = mainPage.getRightPage();

        if (rightPage instanceof ActPagePage) {
            //#493: the ACT page gives the copy it shows by its place in FPL 0 (checked in the KLN 89 trainer, 2026-11-27)
            const shownIdx = rightPage.getShownFplIdx();
            const shown = unpackFacility(rightPage.facility);
            if (shown !== null && shownIdx !== null) {
                return {wpt: shown, index: shownIdx};
            }
        }
        if (isWapointPage(rightPage)) {
            //An empty waypoint page, such as the SUP page after power-up, shows no waypoint and falls through to rule 4
            const shown = unpackFacility(rightPage.facility);
            if (shown !== null) {
                return shown;
            }
        }

        //4 current active waypoint or missed approach if MAP. #493: a plan waypoint is given with its index in FPL 0, so
        //that recentering keeps the active copy of a waypoint that FPL 0 holds twice (checked in the KLN 89 trainer,
        //2026-11-27), and the missed approach is the leg after the MAP, not an earlier copy (by the same rule, not
        //trainer-checked)
        const activeWaypoint = props.memory.navPage.activeWaypoint;
        const active = activeWaypoint.getActiveLeg();
        if (active !== null) {
            const activeIdx = activeWaypoint.getActiveFplIdx();
            if (active.fixType === KLNFixType.MAP && props.memory.navPage.toFrom === FROM) {
                //Special rule for MAP. Activates the missed approach
                const following = activeWaypoint.getFollowingLeg();
                return following === null ? null : {wpt: following.wpt, index: activeIdx + 1};
            } else if (activeIdx >= 0) {
                return {wpt: active.wpt, index: activeIdx};
            } else {
                return active.wpt;
            }
        }

        //5 blank
        return null;

    }

}