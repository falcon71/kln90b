import {
    DebounceTimer,
    Facility,
    FSComponent,
    GeoPoint,
    ICAO,
    NodeReference,
    UnitType,
    UserFacility,
    UserFacilityType,
    VNode,
} from '@microsoft/msfs-sdk';
import {PageProps, PageSide, UIElementChildren} from "../Page";
import {CursorController} from "../CursorController";
import {LatitudeEditor} from "../../controls/editors/LatitudeEditor";
import {LongitudeEditor} from "../../controls/editors/LongitudeEditor";
import {SupplementarySelector} from "../../controls/selects/SupplementarySelector";
import {WaypointEditor} from "../../controls/editors/WaypointEditor";
import {isWaypointPageProps, unpackFacility, WaypointPage} from "./WaypointPage";
import {CreateWaypointMessage} from "../../controls/selects/CreateWaypointMessage";
import {WaypointPageState} from "../../data/VolatileMemory";
import {RadialEditor} from "../../controls/editors/RadialEditor";
import {DistanceEditor} from "../../controls/editors/DistanceEditor";
import {StatusLineMessageEvents} from "../../controls/StatusLine";
import {Scanlist} from "@klncore/data/navdata/Scanlist";
import {ActiveArrow} from "../../controls/displays/ActiveArrow";
import {TextDisplay} from "../../controls/displays/TextDisplay";
import {TickController} from "@klncore/TickController";
import {buildIcao, buildIcaoStruct, isUserWaypoint, USER_WAYPOINT} from "@klncore/data/navdata/IcaoBuilder";
import {KLNMagvar} from "@klncore/data/navdata/KLNMagvar";
import type {MainPage} from "../MainPage";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";
import {bearingBetween} from "@klncore/data/navdata/Bearing";


type SupPageTypes = {
    activeArrow: ActiveArrow,
    activeIdx: TextDisplay,
    sup: SupplementarySelector

    waypointType: TextDisplay,
    ref: WaypointEditor,
    refBearing: RadialEditor,
    refDist: DistanceEditor,
    lat: LatitudeEditor,
    lon: LongitudeEditor,

    createWpt: CreateWaypointMessage,
}

const REF_CALCULATION_TIME = 8000; //yes, it's really that slow

interface UserSupplementary {
    lat: number | null,
    lon: number | null,
}

/**
 * #262: the SUP page that creates a user waypoint for an ident in no database, entered on a flight plan page or on D->
 */
export interface SupCreation {
    ident: string,
    /** Called once the new waypoint is stored; not on USR DB FULL */
    onCreated: (facility: UserFacility) => void,
}

export class SupPage extends WaypointPage<UserFacility> {
    public readonly cursorController;
    readonly children: UIElementChildren<SupPageTypes>;

    readonly name: string = "SUP  ";
    protected readonly mainRef: NodeReference<HTMLDivElement>;
    private ref: Facility | null = null;
    private rad: number | null = null;
    private dis: number | null = null;
    private refDebounce = new DebounceTimer();
    private userSupplementary: UserSupplementary | null = null;
    private readonly onCreated: ((facility: UserFacility) => void) | null = null;
    /**
     * #490: true only on the approval of a reference waypoint just made on the REF page, which shows the reference it
     * was made from (figure 5-85). Every other view, later approvals and the OTH 3 delete question included, shows the
     * nearest VOR (5-19 note; the KLN 89 trainer, 2026-11-26, during the approval of a user waypoint)
     */
    private readonly showsStoredReference: boolean;

    /**
     * @param props
     * @param creation #262: the creation page of a flight plan page or D->. Not part of the props, which the REF editor
     * passes on to the pages it pushes
     */
    constructor(props: PageProps, creation: SupCreation | null = null) {
        super(props);

        if (creation !== null) {
            //#262 4-2, 5-16: the page shows CREATE NEW WPT AT: for the typed ident. It has no waypoint yet, so it
            //neither reads nor writes the memory of the SUP page
            this.ident = creation.ident;
            this.onCreated = creation.onCreated;
        }

        //C-2 The message belongs to selecting the SUP page type. A page built with a waypoint (or none) is the placeholder of the ACT page or the confirmation of a waypoint
        if (!isWaypointPageProps(props) && this.props.scanLists.supScanlist.isEmpty()) {
            props.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "NO SUP WPTS");
        }

        const facility = unpackFacility(this.facility);

        console.log(this.facility);


        this.children = new UIElementChildren<SupPageTypes>({
            activeArrow: new ActiveArrow(facility?.icaoStruct ?? null, this.props.memory.navPage, this.getActiveArrowFplIdx()),
            activeIdx: new TextDisplay(this.getActiveIdxText()),
            sup: new SupplementarySelector(this.props.bus, this.ident, this.props.facilityLoader, this.changeFacility.bind(this)),
            waypointType: new TextDisplay(this.activeIdx === -1 ? "" : "S"),
            ref: new WaypointEditor({
                ...this.props,
                enterCallback: this.setRef.bind(this),
                emptyFieldValue: null,
                pageSite: PageSide.RightPage,
                parent: this,
                //#490, checked in the KLN 89 trainer, 2026-11-26: CLR on REF of a stored waypoint only closes an open
                //edit; the creation page keeps its blanking CLR (#359)
                clearKeepsValue: () => unpackFacility(this.facility) !== null,
            }),
            refBearing: new RadialEditor(this.props.bus, null, this.setRad.bind(this)),
            refDist: new DistanceEditor(this.props.bus, null, this.setDist.bind(this)),
            lat: new LatitudeEditor(this.props.bus, facility ? facility.lat : null, this.setLatitude.bind(this)),
            lon: new LongitudeEditor(this.props.bus, facility ? facility.lon : null, this.setLongitude.bind(this)),
            createWpt: new CreateWaypointMessage(this.createAtUserPosition.bind(this), this.createAtPresentPosition.bind(this)),
        });

        this.mainRef = FSComponent.createRef<HTMLDivElement>();
        //The approval is built while the page that asks for it is still the right page
        const mainPage = props.pageManager.getCurrentPage();
        const pageBelow = "getRightPage" in mainPage ? (mainPage as MainPage).getRightPage() : null;
        const newReferenceWaypoint = pageBelow !== null && "newReferenceWaypoint" in pageBelow ? (pageBelow as { newReferenceWaypoint: Facility | null }).newReferenceWaypoint : null;
        this.showsStoredReference = "callingEditor" in props && facility !== null && newReferenceWaypoint !== null
            && sameWaypoint(newReferenceWaypoint.icaoStruct, facility.icaoStruct);

        if (this.activeIdx !== -1 || this.onCreated !== null) {
            this.children.get("sup").setReadonly(true);
        }

        this.calculateRef();

        this.cursorController = new CursorController(this.children);

        if (this.onCreated !== null) {
            //#262: the cursor is on at once, over USER POS?, so that the next ENT goes to this page (characterization)
            this.showCreateWpt();
            this.cursorController.setCursorActive(true);
            this.cursorController.focusField(this.children.get("createWpt").children.get("userPos"));
        }
    }

    /**
     * #262: the SUP page in its creation state for an ident in no database, which calls onCreated once the new waypoint
     * is stored. The editor passes the ident cut at its trailing blanks only (#343)
     */
    public static createWaypointPage(props: PageProps, creation: SupCreation): SupPage {
        const creationProps = {...props, facility: null};
        if ("idx" in creationProps) {
            delete creationProps.idx; //Not an ACT page
        }
        return new SupPage(creationProps, creation);
    }

    /**
     * The fields of the creation state: only USER POS? and PRES POS? (5-16)
     */
    private showCreateWpt(): void {
        this.children.get("ref").isReadonly = true;
        this.children.get("refBearing").isReadonly = true;
        this.children.get("refDist").isReadonly = true;
        this.children.get("lat").isReadonly = true;
        this.children.get("lon").isReadonly = true;
        this.children.get("createWpt").setVisible(true);
    }


    public render(): VNode {
        this.requiresRedraw = true;
        return (<pre>
            {this.children.get("activeArrow").render()}{this.children.get("activeIdx").render()}{this.children.get("sup").render()} {this.children.get("waypointType").render()}<br/>
            <div ref={this.mainRef}>
            REF:&nbsp&nbsp{this.children.get("ref").render()}<br/>
            RAD: {this.children.get("refBearing").render()}°<br/>
            DIS:{this.children.get("refDist").render()}nm<br/>
                {this.children.get("lat").render()}'<br/>
                {this.children.get("lon").render()}'
            </div>
            {this.children.get("createWpt").render()}
        </pre>);
    }

    public getScanlist(): Scanlist {
        return this.props.scanLists.supScanlist;
    }

    protected override changeFacility(fac: string | UserFacility) {
        super.changeFacility(fac);
        this.children.get("sup").setValue(this.ident);
        this.children.get("activeArrow").icao = unpackFacility(this.facility)?.icaoStruct ?? null;
        this.userSupplementary = null;

        this.calculateRef();
    }

    protected override redraw() {
        if (!TickController.checkRef(this.mainRef)) {
            return;
        }

        const facility = unpackFacility(this.facility);
        if (facility === null) {
            if (this.userSupplementary === null) {
                this.showCreateWpt();
                this.mainRef.instance.classList.add("d-none");
            } else {

                this.children.get("ref").setValue(this.ref);
                this.children.get("refBearing").setValue(this.rad);
                this.children.get("refDist").setValue(this.dis);


                this.children.get("lat").setValue(this.userSupplementary.lat);
                this.children.get("lon").setValue(this.userSupplementary.lon);

                this.children.get("ref").isReadonly = false;
                this.children.get("refBearing").isReadonly = false;
                this.children.get("refDist").isReadonly = false;
                this.children.get("lat").isReadonly = false;
                this.children.get("lon").isReadonly = false;


                this.mainRef.instance.classList.remove("d-none");
                this.children.get("createWpt").setVisible(false);
            }
        } else {
            this.mainRef.instance.classList.remove("d-none");
            this.children.get("createWpt").setVisible(false);
            this.children.get("ref").setValue(this.ref);
            this.children.get("refBearing").setValue(this.rad);
            this.children.get("refDist").setValue(this.dis);


            this.children.get("lat").setValue(facility.lat);
            this.children.get("lon").setValue(facility.lon);

            //6-17, the KLN 89 trainer, 2026-11-26 and 2026-11-28 (#510, #542): the arc intercept is a terminal intersection,
            //found by no ident lookup, so this page never holds it and no edit can take it off the arc
            const editable = isUserWaypoint(facility);

            //4-10, the KLN 89 trainer, 2026-11-29 (#546): no field takes the cursor on ACT
            const isAct = this.isActPage();

            this.children.get("ref").isReadonly = isAct;
            this.children.get("refBearing").isReadonly = isAct || !editable;
            this.children.get("refDist").isReadonly = isAct || !editable;
            this.children.get("lat").isReadonly = isAct || !editable;
            this.children.get("lon").isReadonly = isAct || !editable;
        }
    }

    protected getMemory(): WaypointPageState<UserFacility> {
        return this.props.memory.supPage;
    }

    protected getNearestList(): null {
        return null;
    }

    private setRef(ref: Facility | null) {
        this.ref = ref;
        this.refDebounce.clear(); //The entered reference ends the automatic search for the nearest VOR
        const facility = unpackFacility(this.facility);
        if (ref !== null && facility) {
            //3-51 The page shows radial and distance from the entered reference
            this.calculateRadialAndDistance(ref, facility);
        } else if (ref !== null) {
            //#540, checked in the KLN 89 trainer, 2026-11-26: on the creation page an approved reference blanks the radial
            //and the distance; the ENT that fills the last of the three creates the waypoint (setRad, setDist, 5-19)
            this.rad = null;
            this.dis = null;
        }
        this.requiresRedraw = true;
    }

    private calculateRadialAndDistance(ref: Facility, facility: Facility) {
        const refCoords = new GeoPoint(ref.lat, ref.lon);
        const intCoords = new GeoPoint(facility.lat, facility.lon);
        this.dis = UnitType.GA_RADIAN.convertTo(intCoords.distance(refCoords), UnitType.NMILE);
        //5-19, figure 5-76 The radial is the initial bearing at the VOR
        //#280: the radial is magnetic, with the variation of the reference (5-44)
        //#569: a waypoint exactly at its reference has no radial, which is dashed (the KLN 89 trainer, 2026-12-05)
        this.rad = this.props.magvar.trueToMag(bearingBetween(refCoords, intCoords), KLNMagvar.getReferenceMagvar(ref));
    }

    private calculateRef() {
        this.ref = null;
        this.rad = null;
        this.dis = null;
        if (!this.facility) {
            this.refDebounce.clear();
            return;
        }
        const facility = unpackFacility(this.facility);
        if (this.showsStoredReference && facility.reference1IcaoStruct !== undefined) {
            this.props.facilityLoader.getFacility(ICAO.getFacilityTypeFromValue(facility.reference1IcaoStruct), facility.reference1IcaoStruct).then(ref => {
                this.ref = ref; //5-22, figure 5-85: the reference a REF waypoint was made from
                this.dis = facility.reference1Distance!;
                this.rad = this.props.magvar.trueToMag(facility.reference1Radial!, KLNMagvar.getReferenceMagvar(ref)); //#280: stored true, shown magnetic
                this.requiresRedraw = true;
            });
            return;
        }

        this.refDebounce.schedule(async () => {
            //We do not use the provided nearestVorICAO, because that does not respect user VORs!
            const facility = unpackFacility(this.facility);
            if (facility) {
                this.ref = await this.props.nearestUtils.getNearestVor(facility.lat, facility.lon);
                if (this.ref) {
                    this.calculateRadialAndDistance(this.ref, facility);
                }
                this.requiresRedraw = true;
            }
        }, REF_CALCULATION_TIME);
    }

    private setRad(radial: number) {
        const facility = unpackFacility(this.facility);
        if (facility) {
            this.rad = radial;
            if (this.ref === null) {
                //No reference VOR (none within range, or the REF calculation still runs): the radial is shown but moves
                //nothing. Checked in the KLN 89 trainer, 2026-10-12 (#286)
                this.requiresRedraw = true;
                return;
            }

            this.props.facilityRepository.update(facility, fac => {
                const refCoords = new GeoPoint(this.ref!.lat, this.ref!.lon);
                const newCoords = refCoords.offset(this.trueRadial(radial), UnitType.NMILE.convertTo(this.dis!, UnitType.GA_RADIAN), new GeoPoint(0, 0));
                fac.lat = newCoords.lat;
                fac.lon = newCoords.lon;
            });
            this.requiresRedraw = true;
        } else {
            this.rad = radial;
            this.createIfReady();
        }
    }

    /** #280: the page keeps the magnetic radial; the geometry needs the true one, converted with the reference in use */
    private trueRadial(radial: number): number {
        return this.props.magvar.magToTrue(radial, KLNMagvar.getReferenceMagvar(this.ref!));
    }

    private setDist(dist: number) {
        const facility = unpackFacility(this.facility);
        if (facility) {
            this.dis = dist;
            if (this.ref === null || this.rad === null) {
                //No reference VOR (none within range, or the REF calculation still runs): the distance is shown but moves
                //nothing. Checked in the KLN 89 trainer, 2026-10-12 (#286)
                //#569: neither does it on a waypoint at its reference, which has no radial to move along
                this.requiresRedraw = true;
                return;
            }
            this.props.facilityRepository.update(facility!, fac => {
                const refCoords = new GeoPoint(this.ref!.lat, this.ref!.lon);
                const newCoords = refCoords.offset(this.trueRadial(this.rad!), UnitType.NMILE.convertTo(dist, UnitType.GA_RADIAN), new GeoPoint(0, 0));
                fac.lat = newCoords.lat;
                fac.lon = newCoords.lon;
            });
            this.requiresRedraw = true;
        } else {
            this.dis = dist;
            this.createIfReady();
        }
    }

    private setLatitude(latitude: number) {
        const facility = unpackFacility(this.facility);
        if (facility) {
            this.props.facilityRepository.update(facility!, fac => fac.lat = latitude);
            //#490, checked in the KLN 89 trainer, 2026-11-26: the new position shows the nearest VOR
            this.calculateRef();
            this.requiresRedraw = true;
        } else {
            this.userSupplementary!.lat = latitude;
            this.createIfReady();
        }
    }

    private setLongitude(longitude: number) {
        const facility = unpackFacility(this.facility);
        if (facility) {
            this.props.facilityRepository.update(facility!, fac => fac.lon = longitude);
            //#490, checked in the KLN 89 trainer, 2026-11-26: the new position shows the nearest VOR
            this.calculateRef();
            this.requiresRedraw = true;
        } else {
            this.userSupplementary!.lon = longitude;
            this.createIfReady();
        }
    }

    private createAtUserPosition(): void {
        this.ref = null;
        this.rad = null;
        this.dis = null;
        this.userSupplementary = {
            lat: null,
            lon: null,
        };

        //We need to position the cursor over the lat field. But we can't do so without setting the readonly state for all fields
        this.children.get("ref").isReadonly = false;
        this.children.get("refBearing").isReadonly = false;
        this.children.get("refDist").isReadonly = false;
        this.children.get("lat").isReadonly = false;
        this.children.get("lon").isReadonly = false;
        this.children.get("createWpt").setVisible(false);
        //The cursor goes to DIS, and the ENT that pressed USER POS? moves it on to the latitude. Found by field, not by
        //index: the creation page of #262 has no ident cells under the cursor
        this.cursorController.focusField(this.children.get("refDist"));

        this.requiresRedraw = true;
    }

    /**
     * 5-19
     * @private
     */
    private createIfReady() {
        let lat = this.userSupplementary!.lat;
        let lon = this.userSupplementary!.lon;
        let calcRef = true;

        if (this.ref !== null && this.rad !== null && this.dis !== null) {
            const refCoords = new GeoPoint(this.ref.lat, this.ref.lon);
            const newCoords = refCoords.offset(this.trueRadial(this.rad), UnitType.NMILE.convertTo(this.dis, UnitType.GA_RADIAN), new GeoPoint(0, 0));
            lat = newCoords.lat;
            lon = newCoords.lon;
            calcRef = false;

            this.children.get("lat").setValue(lat);
            this.children.get("lon").setValue(lon);
        }

        if (lat === null || lon === null) {
            this.props.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "ENT LAT/LON");
            return;
        }

        // noinspection JSDeprecatedSymbols
        this.facility = {
            icao: buildIcao('U', USER_WAYPOINT, this.ident),
            icaoStruct: buildIcaoStruct('U', USER_WAYPOINT, this.ident),
            name: "",
            lat: lat,
            lon: lon,
            region: USER_WAYPOINT,
            city: "",
            isTemporary: false,
            userFacilityType: UserFacilityType.LAT_LONG,
        };
        try {
            this.props.facilityRepository.add(this.facility);
        } catch (e) {
            this.props.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "USR DB FULL");
            console.error(e);
            this.facility = null; //#289 the refused waypoint is not created
            this.requiresRedraw = true;
            return;
        }
        if (this.handOverCreated(this.facility)) {
            return;
        }
        this.props.memory.supPage.facility = this.facility;
        this.cursorController.setCursorActive(false);

        if (calcRef) {
            this.calculateRef();
        }
    }

    private createAtPresentPosition(): void {
        // noinspection JSDeprecatedSymbols
        this.facility = {
            icao: buildIcao('U', USER_WAYPOINT, this.ident),
            icaoStruct: buildIcaoStruct('U', USER_WAYPOINT, this.ident),
            name: "",
            lat: this.props.sensors.in.gps.coords.lat,
            lon: this.props.sensors.in.gps.coords.lon,
            region: USER_WAYPOINT,
            city: "",
            isTemporary: false,
            userFacilityType: UserFacilityType.LAT_LONG,
        };
        try {
            this.props.facilityRepository.add(this.facility);
        } catch (e) {
            this.props.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "USR DB FULL");
            console.error(e);
            this.facility = null; //#289 the refused waypoint is not created
            this.requiresRedraw = true;
            return;
        }
        if (this.handOverCreated(this.facility)) {
            return;
        }
        this.props.memory.supPage.facility = this.facility;
        this.cursorController.setCursorActive(false);
        this.calculateRef();
        this.requiresRedraw = true;
    }

    /**
     * #262: the creation page of a flight plan page or D-> hands the stored waypoint to its editor, whose approval
     * follows (checked in the KLN 89 trainer, 2026-10-15). The editor removes this page; the SUP page's memory stays as
     * it was
     * @return true if the waypoint was handed over
     */
    private handOverCreated(facility: UserFacility): boolean {
        if (this.onCreated === null) {
            return false;
        }
        this.cursorController.setCursorActive(false);
        this.onCreated(facility);
        return true;
    }

    override scanLeft(): boolean {
        return this.onCreated === null ? super.scanLeft() : false; //#262 the creation page shows only its ident
    }

    override scanRight(): boolean {
        return this.onCreated === null ? super.scanRight() : false; //#262 the creation page shows only its ident
    }
}