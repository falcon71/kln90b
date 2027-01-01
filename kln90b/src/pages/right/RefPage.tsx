import {
    Facility,
    FSComponent,
    GeoCircle,
    GeoPoint,
    NodeReference,
    UnitType,
    UserFacility,
    UserFacilityType,
    VNode,
} from '@microsoft/msfs-sdk';
import {SixLineHalfPage} from "../FiveSegmentPage";
import {PageProps, PageSide, UIElementChildren} from "../Page";
import {CursorController} from "../CursorController";
import {MainPage} from "../MainPage";
import {FplPage} from "../left/FplPage";
import {WaypointEditor} from "../../controls/editors/WaypointEditor";
import {Flightplan} from "@klncore/data/flightplan/Flightplan";
import {mayAddWaypointBefore} from "@klncore/data/flightplan/FlightplanEdit";
import {StatusLineMessageEvents} from "../../controls/StatusLine";
import {reportErrors} from "@klncore/ErrorEvent";
import {getUniqueIdent} from "@klncore/data/navdata/UniqueIdentGenerator";
import {buildIcao, buildIcaoStruct, TEMPORARY_WAYPOINT} from "@klncore/data/navdata/IcaoBuilder";

type RefPageTypes = {
    wpt: WaypointEditor;
}

/**
 * 5-21
 */
export class RefPage extends SixLineHalfPage {

    public cursorController;
    readonly children: UIElementChildren<RefPageTypes>;


    readonly name: string = "REF  ";

    /**
     * #490: the reference waypoint just made here while its approval is built; that approval shows the reference it was
     * made from (figure 5-85). SupPage reads it on the right page below the approval. Null at any other time, so a
     * later approval of the same waypoint shows the nearest VOR
     */
    public newReferenceWaypoint: Facility | null = null;

    private readonly refFpl: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();
    private readonly refOther: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();


    constructor(props: PageProps) {
        super(props);

        this.children = new UIElementChildren<RefPageTypes>({
            wpt: new WaypointEditor({
                ...this.props,
                enterCallback: this.calcRef.bind(this),
                value: null,
                parent: this,
                pageSite: PageSide.RightPage, //#756: on the left the list of duplicates would take the flight plan page away, and the entry with it
            }),
        });

        this.cursorController = new CursorController(this.children);
    }

    public render(): VNode {
        return (
            <div>
                <pre ref={this.refFpl} class="d-none">
                    <br/>
                    <br/>
                    ENTER REF<br/>
                    WPT:&nbsp&nbsp{this.children.get("wpt").render()}
                </pre>
                <pre ref={this.refOther}>
                    <br/>
                    DISPLAY<br/>
                    DESIRED<br/>
                    FPL ON<br/>
                    LEFT PAGE
                </pre>
            </div>
        );
    }

    override tick(blink: boolean) {
        const mainPage = this.props.pageManager.getCurrentPage() as MainPage;
        const page = mainPage.getLeftPage();
        if (page instanceof FplPage) {
            this.refFpl.instance.classList.remove("d-none");
            this.refOther.instance.classList.add("d-none");
            this.children.get("wpt").isReadonly = false;
        } else {
            this.refFpl.instance.classList.add("d-none");
            this.refOther.instance.classList.remove("d-none");
            this.children.get("wpt").isReadonly = true;
            this.cursorController.setCursorActive(false);
        }
    }

    private async calcRef(wpt: Facility | null): Promise<void> {
        if (wpt === null) {
            return;
        }
        const mainPage = this.props.pageManager.getCurrentPage() as MainPage;
        const page = mainPage.getLeftPage();
        if (!(page instanceof FplPage)) { //#755: the left knob left the plan while the waypoint waited for its approval
            this.children.get("wpt").setValue(null);
            return;
        }
        const ident = await getUniqueIdent(wpt.icaoStruct.ident, this.props.facilityLoader, false); //5-22 The name always ends in a letter
        if (this.props.pageManager.getCurrentPage() !== mainPage || mainPage.getLeftPage() !== page || mainPage.getRightPage() !== this) {
            //#755: ALT, D-> or a knob has put another page on either side during the search, or the unit was turned off: the entry is over
            this.children.get("wpt").setValue(null);
            return;
        }
        if (ident === null) {
            this.props.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "INVALID REF");
            return;
        }

        const fpl = this.props.memory.fplPage.flightplans[page.fplIdx];
        const closest = this.findClosestPoint(fpl, wpt);
        if (closest === null) {
            this.props.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "INVALID REF");
            return;
        }
        //#507: a full FPL 0 asks before it deletes a waypoint, as every addition does (#380), and before the
        //reference waypoint is made, since the deletion can move it to another leg. ENT works it out again
        if (page.askRefRoom(closest.legIdx, () => reportErrors(this.calcRef(wpt), this.props.bus))) {
            return;
        }

        // noinspection JSDeprecatedSymbols
        const facility: UserFacility = {
            icao: buildIcao('U', TEMPORARY_WAYPOINT, ident),
            icaoStruct: buildIcaoStruct('U', TEMPORARY_WAYPOINT, ident),
            name: "",
            lat: closest.point.lat,
            lon: closest.point.lon,
            region: TEMPORARY_WAYPOINT,
            city: "",
            isTemporary: false, //irrelevant, because this flag is not persisted
            userFacilityType: UserFacilityType.LAT_LONG,
            reference1IcaoStruct: wpt.icaoStruct,
            reference1Radial: new GeoPoint(wpt.lat, wpt.lon).bearingTo(closest.point), //5-22 The radial is the course measured at the waypoint used
            reference1Distance: UnitType.GA_RADIAN.convertTo(closest.point.distance(wpt), UnitType.NMILE),
        };

        try {
            this.props.facilityRepository.add(facility);
        } catch (e) {
            this.props.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "USR DB FULL");
            console.error(e);
            return;
        }
        this.newReferenceWaypoint = facility;
        try {
            page.insertRefWpt(facility, closest.legIdx); //builds the approval page at once
        } finally {
            this.newReferenceWaypoint = null;
        }
        this.children.get("wpt").setValue(null);
    }


    private findClosestPoint(fpl: Flightplan, wpt: Facility): { point: GeoPoint, legIdx: number } | null {
        const legs = fpl.getLegs();
        if (legs.length < 2) {
            return null;
        }

        const circle = new GeoCircle(new Float64Array(3), 0);
        const tempGeoPoint = new GeoPoint(0, 0);
        let distMin = 99999; //This is GA Radians!
        const closestWpt = new GeoPoint(0, 0);
        let closestIdx = -1;
        for (let i = 1; i < legs.length; i++) {
            if (!mayAddWaypointBefore(legs, i)) continue; //#377 6-7
            const from = legs[i - 1].wpt;
            const to = legs[i].wpt;
            tempGeoPoint.set(from);
            const distFromTo = tempGeoPoint.distance(to);
            const path = circle.setAsGreatCircle(from, to);
            path.closest(wpt, tempGeoPoint);
            const distFromClosest = tempGeoPoint.distance(from); //We use this to check, if closest is between from and to
            const distClosestTo = tempGeoPoint.distance(to); //5-21 The perpendicular must meet the leg itself, not its extension behind from
            const distClosestWpt = tempGeoPoint.distance(wpt);
            if (distFromClosest <= distFromTo && distClosestTo <= distFromTo && distClosestWpt < distMin) {
                closestWpt.set(tempGeoPoint);
                distMin = distClosestWpt;
                closestIdx = i;
            }
        }

        if (closestIdx === -1) {
            return null;
        } else {
            return {
                point: closestWpt,
                legIdx: closestIdx,
            }
        }

    }


}