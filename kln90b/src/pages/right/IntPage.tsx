import {
    DebounceTimer,
    Facility,
    FSComponent,
    GeoPoint,
    ICAO,
    IntersectionFacility,
    IntersectionType,
    NodeReference,
    RunwayFacility,
    UnitType,
    VNode,
    VorType,
} from '@microsoft/msfs-sdk';
import {PageProps, PageSide, UIElementChildren} from "../Page";
import {CursorController} from "../CursorController";
import {LatitudeEditor} from "../../controls/editors/LatitudeEditor";
import {LongitudeEditor} from "../../controls/editors/LongitudeEditor";
import {IntersectionSelector} from "../../controls/selects/IntersectionSelector";
import {WaypointEditor} from "../../controls/editors/WaypointEditor";
import {unpackFacility, WaypointPage} from "./WaypointPage";
import {CreateWaypointMessage} from "../../controls/selects/CreateWaypointMessage";
import {WaypointPageState} from "../../data/VolatileMemory";
import {StatusLineMessageEvents} from "../../controls/StatusLine";
import {RadialEditor} from "../../controls/editors/RadialEditor";
import {DistanceEditor} from "../../controls/editors/DistanceEditor";
import {Scanlist} from "@klncore/data/navdata/Scanlist";
import {ActiveArrow} from "../../controls/displays/ActiveArrow";
import {TextDisplay} from "../../controls/displays/TextDisplay";
import {buildIcao, buildIcaoStruct, isCodedTerminalIntersection, isUserWaypoint, USER_WAYPOINT} from "@klncore/data/navdata/IcaoBuilder";
import {KLNMagvar} from "@klncore/data/navdata/KLNMagvar";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";
import {bearingBetween} from "@klncore/data/navdata/Bearing";


type IntPageTypes = {
    activeArrow: ActiveArrow,
    activeIdx: TextDisplay,
    int: IntersectionSelector
    waypointType: TextDisplay,

    ref: WaypointEditor,
    refBearing: RadialEditor,
    refDist: DistanceEditor,
    lat: LatitudeEditor,
    lon: LongitudeEditor,

    createWpt: CreateWaypointMessage,
}

const REF_CALCULATION_TIME = 8000; //yes, it's really that slow

interface UserIntersection {
    lat: number | null,
    lon: number | null,
}

export class IntPage extends WaypointPage<IntersectionFacility | RunwayFacility> {

    public readonly cursorController;
    readonly children: UIElementChildren<IntPageTypes>;

    readonly name: string = "INT  ";
    protected readonly mainRef: NodeReference<HTMLDivElement>;
    private ref: Facility | null = null;
    private rad: number | null = null;
    private dis: number | null = null;
    private refDebounce = new DebounceTimer();
    private userIntersection: UserIntersection | null = null;

    constructor(props: PageProps) {
        super(props);

        console.log(this.facility);

        const facility = unpackFacility(this.facility);

        if (this.props.scanLists.intScanlist.isEmpty()) {
            props.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "NO INT WPTS");
        }

        //4-10, 6-6, the KLN 89 trainer, 2026-11-28: T only for the coded terminal points (CF12, D104U), I for the named
        //terminal fixes (PEENA). A runway fix (RW32L) exists only in a procedure and shows T too (#649). 6-16, 6-17: the arc entry takes the letter of the fix it replaces (#542)
        const isTerminalWpt = facility !== null && this.hasTerminalLetter(facility);

        let wptType = "";
        if (this.activeIdx !== -1) {
            wptType = isTerminalWpt ? "T" : "I"; //4-10
        }

        this.children = new UIElementChildren<IntPageTypes>({
            activeArrow: new ActiveArrow(facility?.icaoStruct ?? null, this.props.memory.navPage, this.getActiveArrowFplIdx()),
            activeIdx: new TextDisplay(this.getActiveIdxText()),
            int: new IntersectionSelector(this.props.bus, this.ident, this.props.facilityLoader, this.changeFacility.bind(this)),
            waypointType: new TextDisplay(wptType),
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

        this.calculateRef();

        if (this.activeIdx !== -1) {
            this.children.get("int").setReadonly(true);
        }

        this.cursorController = new CursorController(this.children);

    }


    public render(): VNode {
        this.requiresRedraw = true;
        return (<pre>
            {this.children.get("activeArrow").render()}{this.children.get("activeIdx").render()}{this.children.get("int").render()} {this.children.get("waypointType").render()}<br/>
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
        return this.props.scanLists.intScanlist;
    }

    /**
     * Whether the ACT page shows T for the facility. The entry of the DME arc at the shown FPL 0 leg takes the letter of the
     * fix it replaces (6-17); its coded ident (D225J) is no measure of that. Any other facility takes T when it is a runway
     * fix or a coded terminal intersection (4-10)
     */
    private hasTerminalLetter(facility: Facility): boolean {
        const fplIdx = this.getActiveArrowFplIdx(); //the page's idx counts the Direct To as 0
        const leg = fplIdx === null ? undefined : this.props.memory.fplPage.flightplans[0].getLegs()[fplIdx];
        if (leg !== undefined && leg.arcData !== undefined && sameWaypoint(leg.wpt.icaoStruct, facility.icaoStruct)) {
            return leg.arcData.entryTerminal;
        }
        return facility.icaoStruct.type === 'R' || isCodedTerminalIntersection(facility.icaoStruct);
    }

    protected override changeFacility(fac: string | IntersectionFacility) {
        super.changeFacility(fac);
        this.children.get("activeArrow").icao = unpackFacility(this.facility)?.icaoStruct ?? null;
        this.children.get("int").setValue(this.ident);
        this.userIntersection = null;

        this.calculateRef();
    }

    protected override redraw() {
        const facility = unpackFacility(this.facility);
        if (facility === null) {
            if (this.userIntersection === null) {
                this.children.get("ref").isReadonly = true;
                this.children.get("refBearing").isReadonly = true;
                this.children.get("refDist").isReadonly = true;
                this.children.get("lat").isReadonly = true;
                this.children.get("lon").isReadonly = true;


                this.mainRef.instance.classList.add("d-none");
                this.children.get("createWpt").setVisible(true);
            } else {

                this.children.get("ref").setValue(this.ref);
                this.children.get("refBearing").setValue(this.rad);
                this.children.get("refDist").setValue(this.dis);


                this.children.get("lat").setValue(this.userIntersection.lat);
                this.children.get("lon").setValue(this.userIntersection.lon);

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

            const isUserWpt = isUserWaypoint(facility);

            //4-10, the KLN 89 trainer, 2026-11-29 (#546): no field takes the cursor on ACT
            const isAct = this.isActPage();

            this.children.get("ref").isReadonly = isAct;
            this.children.get("refBearing").isReadonly = isAct || !isUserWpt;
            this.children.get("refDist").isReadonly = isAct || !isUserWpt;
            this.children.get("lat").isReadonly = isAct || !isUserWpt;
            this.children.get("lon").isReadonly = isAct || !isUserWpt;
        }
    }

    protected getMemory(): WaypointPageState<IntersectionFacility | RunwayFacility> {
        return this.props.memory.intPage;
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
            //#540, as on the SUP page (the KLN 89 trainer, 2026-11-26, on USR; the 89 has no user INT): on the creation
            //page an approved reference blanks the radial and the distance; the ENT that fills the last of the three
            //creates the waypoint (setRad, setDist, 5-19)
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
        this.refDebounce.schedule(async () => {
            const facility = unpackFacility(this.facility);
            //We do not use the provided nearestVorICAO, because that does not respect user VORs!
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
            this.props.facilityRepository.update(facility, fac => {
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
            this.props.facilityRepository.update(facility, fac => fac.lat = latitude);
            //#490, checked in the KLN 89 trainer, 2026-11-26: the new position shows the nearest VOR
            this.calculateRef();
            this.requiresRedraw = true;
        } else {
            this.userIntersection!.lat = latitude;
            this.createIfReady();
        }
    }

    private setLongitude(longitude: number) {
        const facility = unpackFacility(this.facility);
        if (facility) {
            this.props.facilityRepository.update(facility, fac => fac.lon = longitude);
            //#490, checked in the KLN 89 trainer, 2026-11-26: the new position shows the nearest VOR
            this.calculateRef();
            this.requiresRedraw = true;
        } else {
            this.userIntersection!.lon = longitude;
            this.createIfReady();
        }
    }

    private createAtUserPosition(): void {
        this.ref = null;
        this.rad = null;
        this.dis = null;
        this.userIntersection = {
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
        this.cursorController.focusIndex(7);

        this.requiresRedraw = true;
    }

    /**
     * 5-19
     * @private
     */
    private createIfReady() {
        let lat = this.userIntersection!.lat;
        let lon = this.userIntersection!.lon;
        let calcRef = true;

        if (this.ref !== null && this.rad !== null && this.dis !== null) {
            const refCoords = new GeoPoint(this.ref.lat, this.ref.lon);
            const newCoords = refCoords.offset(this.trueRadial(this.rad), UnitType.NMILE.convertTo(this.dis, UnitType.GA_RADIAN), new GeoPoint(0, 0));
            lat = newCoords.lat;
            lon = newCoords.lon;

            this.children.get("lat").setValue(lat);
            this.children.get("lon").setValue(lon);
            calcRef = false;
        }

        if (lat === null || lon === null) {
            this.props.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "ENT LAT/LON");
            return;
        }

        // noinspection JSDeprecatedSymbols
        this.facility = {
            icao: buildIcao('W', USER_WAYPOINT, this.ident),
            icaoStruct: buildIcaoStruct('W', USER_WAYPOINT, this.ident),
            name: "",
            lat: lat,
            lon: lon,
            region: USER_WAYPOINT,
            city: "",
            routes: [],
            nearestVorICAO: "",
            nearestVorICAOStruct: ICAO.emptyValue(),
            nearestVorType: VorType.Unknown,
            nearestVorFrequencyBCD16: 0,
            nearestVorFrequencyMHz: 0,
            nearestVorTrueRadial: 0,
            nearestVorMagneticRadial: 0,
            nearestVorDistance: 0,
            type: IntersectionType.Named,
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
        this.props.memory.intPage.facility = this.facility;
        this.cursorController.setCursorActive(false);

        if (calcRef) {
            this.calculateRef();
        }
    }

    private createAtPresentPosition(): void {
        // noinspection JSDeprecatedSymbols
        this.facility = {
            icao: buildIcao('W', USER_WAYPOINT, this.ident),
            icaoStruct: buildIcaoStruct('W', USER_WAYPOINT, this.ident),
            name: "",
            lat: this.props.sensors.in.gps.coords.lat,
            lon: this.props.sensors.in.gps.coords.lon,
            region: USER_WAYPOINT,
            city: "",
            routes: [],
            nearestVorICAO: "",
            nearestVorICAOStruct: ICAO.emptyValue(),
            nearestVorType: VorType.Unknown,
            nearestVorFrequencyBCD16: 0,
            nearestVorFrequencyMHz: 0,
            nearestVorTrueRadial: 0,
            nearestVorMagneticRadial: 0,
            nearestVorDistance: 0,
            type: IntersectionType.Named,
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
        this.props.memory.intPage.facility = this.facility;
        this.cursorController.setCursorActive(false);
        this.calculateRef();
        this.requiresRedraw = true;
    }


}