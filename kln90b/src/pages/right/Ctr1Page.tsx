import {
    BitFlags,
    BoundaryType,
    Facility,
    FacilityType,
    FacilityUtils,
    FSComponent,
    GeoPoint,
    ICAO,
    LodBoundary,
    NodeReference,
    UnitType,
    UserFacility,
    UserFacilityType,
    VNode,
} from '@microsoft/msfs-sdk';
import {SixLineHalfPage} from "../FiveSegmentPage";
import {PageProps, UIElementChildren} from "../Page";
import {EnterResult, NO_CURSOR_CONTROLLER} from "../CursorController";
import {MainPage} from "../MainPage";
import {FplPage} from "../left/FplPage";
import {legsDiffer, syncCtrState} from "./CtrState";
import {TextDisplay} from "../../controls/displays/TextDisplay";
import {AirspaceIntersection, airspaceIntersectionsAlongRoute} from "../../services/AirspacesAlongRoute";
import {CtrState} from "../../data/VolatileMemory";
import {KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {StatusLineMessageEvents} from "../../controls/StatusLine";
import {insertLegIntoFpl, mayAddWaypointBefore} from "@klncore/data/flightplan/FlightplanEdit";
import {buildIcao, buildIcaoStruct, TEMPORARY_WAYPOINT} from "@klncore/data/navdata/IcaoBuilder";
import {getUniqueIdentWithNumbers} from "@klncore/data/navdata/UniqueIdentGenerator";
import {KLNMagvar} from "@klncore/data/navdata/KLNMagvar";

/** #508: a user waypoint of the plan this close to a crossing is that crossing's Center waypoint */
const SAME_WAYPOINT_DISTANCE = UnitType.NMILE.convertTo(1, UnitType.GA_RADIAN);

type Ctr1PageTypes = {
    newWpts: TextDisplay;
}

export interface CenterWaypoint {
    wpt: UserFacility,
    idx: number,
    airspaceFrom: LodBoundary,
    airspaceTo: LodBoundary,
    isNew: boolean,
    /** #362: the variation of the reference VOR, east positive; null when the waypoint has no reference yet */
    refMagvar: number | null,
    /**
     * #541: the position as CTR 1 computed it. CTR 2 shows the computation as made, also after the waypoint is moved on
     * its SUP page (the AVsoftech KLN 90B trainer, 2026-11-26)
     */
    lat: number,
    lon: number,
}

/**
 * 5-25 to 5-27
 */
export class Ctr1Page extends SixLineHalfPage {

    public cursorController = NO_CURSOR_CONTROLLER;
    readonly children: UIElementChildren<Ctr1PageTypes>;


    readonly name: string = "CTR 1";

    private readonly refFpl: NodeReference<HTMLPreElement> = FSComponent.createRef<HTMLPreElement>();
    private readonly refCalulated: NodeReference<HTMLPreElement> = FSComponent.createRef<HTMLPreElement>();
    private readonly refDone: NodeReference<HTMLPreElement> = FSComponent.createRef<HTMLPreElement>();
    private readonly refFull: NodeReference<HTMLPreElement> = FSComponent.createRef<HTMLPreElement>();
    private readonly refNoneNew: NodeReference<HTMLPreElement> = FSComponent.createRef<HTMLPreElement>();
    private readonly refOther: NodeReference<HTMLPreElement> = FSComponent.createRef<HTMLPreElement>();

    constructor(props: PageProps) {
        super(props);

        this.children = new UIElementChildren<Ctr1PageTypes>({
            newWpts: new TextDisplay("  NEW WPTS"),
        });

    }


    public override isEnterAccepted(): boolean {
        switch (this.props.memory.ctrPage.state) {
            case CtrState.FPL:
            case CtrState.CALCULATED:
                return true;
            default:
                return false;

        }
    }

    public override enter(): Promise<EnterResult> {
        switch (this.props.memory.ctrPage.state) {
            case CtrState.NO_FPL:
            case CtrState.DONE:
            case CtrState.FULL:
            case CtrState.NONE_NEW:
                return Promise.resolve(EnterResult.Not_Handled);
            case CtrState.FPL:
                return this.calculateCenterWaypoints().then(() => EnterResult.Handled_Keep_Focus);
            case CtrState.CALCULATED:
                //#348: the plan may have been edited since the computation and the next display tick has not seen it yet
                syncCtrState(this.props);
                if (this.props.memory.ctrPage.state === CtrState.CALCULATED) {
                    this.insertIntoFpl();
                }
                return Promise.resolve(EnterResult.Handled_Keep_Focus);
        }
    }

    public render(): VNode {
        return (
            <div>
                <pre ref={this.refFpl} class="d-none">
                    <br/>
                    <br/>
                    PRESS ENT<br/>
                    TO COMPUTE<br/>
                    CTR WPTS
                </pre>
                <pre ref={this.refCalulated} className="d-none">
                    {this.children.get("newWpts").render()}<br/>
                    <br/>
                    PRESS ENT<br/>
                    TO INSERT<br/>
                    INTO FPL
                </pre>
                <pre ref={this.refDone} className="d-none">
                    <br/>
                    <br/>
                    CTR WPT<br/>
                    INSERTION<br/>
                    COMPLETE
                </pre>
                <pre ref={this.refFull} className="d-none">
                    <br/>
                    <br/>
                    NOT ENOUGH<br/>
                    ROOM<br/>
                    IN FPL
                </pre>
                {/* #508: the AVsoftech KLN 90B trainer (2026-11-29), in column 0 like the other texts */}
                <pre ref={this.refNoneNew} className="d-none">
                    <br/>
                    <br/>
                    NO NEW CTR<br/>
                    WPTS FOUND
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
        const page = syncCtrState(this.props); //#301
        const pageState = this.props.memory.ctrPage;
        let shown: NodeReference<HTMLPreElement>;
        if (page === null) {
            shown = this.refOther;
        } else {
            switch (pageState.state) {
                case CtrState.FPL:
                    shown = this.refFpl;
                    break;
                case CtrState.CALCULATED:
                    shown = this.refCalulated;
                    //5-27, figure 5-96: the singular for one new waypoint
                    const newCount = pageState.waypoints.filter(wpt => wpt.isNew).length;
                    this.children.get("newWpts").text = newCount.toString().padStart(2, " ") + (newCount === 1 ? " NEW WPT " : " NEW WPTS");
                    break;
                case CtrState.DONE:
                    shown = this.refDone;
                    break;
                case CtrState.FULL:
                    shown = this.refFull;
                    break;
                case CtrState.NONE_NEW:
                    shown = this.refNoneNew;
                    break;
                default:
                    throw new Error(`Unexpected state: ${pageState.state}`);
            }
        }
        for (const ref of [this.refFpl, this.refCalulated, this.refDone, this.refFull, this.refNoneNew, this.refOther]) {
            ref.instance.classList.toggle("d-none", ref !== shown);
        }
    }

    private async calculateCenterWaypoints() {
        const state = this.props.memory.ctrPage;
        const fpl = state.lastFpl!;
        const fplLegs = fpl.getLegs();
        if (fplLegs.length < 2) {
            return;
        }
        const route = fplLegs.map(l => l.wpt);

        //#348: the legs of this computation. A computation is superseded, and writes nothing, when after an await a
        //reset has replaced or cleared them (the plan page left, or a display tick saw an edit; every reset nulls
        //computedLegs, so the page comparison only repeats that one), or when the plan itself differs from them now (an
        //edit that no display tick has seen yet)
        const legs = [...fplLegs];
        const page = state.lastFplPage;
        state.computedLegs = legs;
        const superseded = () => state.lastFplPage !== page || state.computedLegs !== legs || legsDiffer(fpl.getLegs(), legs);

        //#349 6-7: no Center waypoint between two approach waypoints, so such a crossing is dropped before the room check
        const intersections = (await airspaceIntersectionsAlongRoute(route, this.props.nearestUtils, BitFlags.createFlag(BoundaryType.Center)))
            .filter(intersection => mayAddWaypointBefore(legs, intersection.legIdx));
        if (superseded()) {
            return;
        }

        console.log("intersections", intersections);

        //5-26 Only the new waypoints count against the limit of 30. Nothing is created when they do not fit.
        //5-26, #221: only the en-route waypoints count against 30, every leg against 45
        //#348: the insertion needs no second check, because it is only offered for this unchanged plan
        const claimed = new Set<number>();
        const existing = intersections.map(intersection => this.getWaypointIfExistsInFpl(intersection, route, claimed));
        if (!fpl.fits(existing.filter(wpt => wpt === null).length, 0)) {
            state.state = CtrState.FULL;
            return;
        }

        const waypoints: CenterWaypoint[] = [];
        for (let i = 0; i < intersections.length; i++) {
            let wpt = existing[i];
            if (wpt === null) {
                wpt = await this.createWpt(intersections[i]);
                if (superseded()) {
                    return;
                }
            }
            if (wpt !== null) {
                if (wpt.refMagvar === null && wpt.wpt.reference1IcaoStruct !== undefined) {
                    //#362: CTR 2 converts the radial with the reference VOR's own variation. A reference that is gone from
                    //the database stays null: CTR 2 then falls back to the variation at the present position
                    const refVor = await this.props.facilityLoader.tryGetFacility(ICAO.getFacilityTypeFromValue(wpt.wpt.reference1IcaoStruct), wpt.wpt.reference1IcaoStruct);
                    if (superseded()) {
                        return;
                    }
                    if (refVor !== null) {
                        wpt.refMagvar = KLNMagvar.getReferenceMagvar(refVor);
                    }
                }
                waypoints.push(wpt);
            }
        }

        state.waypoints = waypoints;
        //#508: nothing to insert, NO NEW CTR WPTS FOUND (the AVsoftech KLN 90B trainer, 2026-11-29)
        state.state = waypoints.some(wpt => wpt.isNew) ? CtrState.CALCULATED : CtrState.NONE_NEW;
    }

    private insertIntoFpl() {
        const mainPage = this.props.pageManager.getCurrentPage() as MainPage;
        const page = mainPage.getLeftPage() as FplPage;

        //#348: the plan is the one the waypoints were computed for, and the computation checked that they fit
        const fpl = this.props.memory.ctrPage.lastFpl!;
        const newWpts = this.props.memory.ctrPage.waypoints.filter(wpt => wpt.isNew);

        let inserted = 0;
        for (const wpt of newWpts) {
            insertLegIntoFpl(fpl, this.props.memory.navPage.activeWaypoint, wpt.idx + inserted, {wpt: wpt.wpt, type: KLNLegType.USER});
            inserted++;
        }

        page.refreshFpl();

        //#508: the insertion is no edit; an edit after it offers the computation again (syncCtrState)
        this.props.memory.ctrPage.computedLegs = [...fpl.getLegs()];
        this.props.memory.ctrPage.state = CtrState.DONE;
    }

    /**
     * 5-27 If the waypoint already exists, then it won't be recreated.
     * Let's assume, that the waypoint exists, when it is a user WPT within 1 NM of the crossing. #508: a recomputed
     * crossing comes out a hair from the stored waypoint, never exactly on it.
     * #549: only an end of the crossing's own leg in the plan as it is now, route[legIdx - 1] or route[legIdx], counts.
     * An inserted Center waypoint is a point of the route, so its crossing always lies on a leg that ends or starts there,
     * whatever was added in front of it; a user waypoint elsewhere is not on the crossing's path. A plan entry claimed by
     * an earlier crossing of the same computation is not taken again. The claim is the entry's place in the plan, not
     * the waypoint, so a waypoint the plan holds twice serves a crossing at each of its places.
     * @param intersection
     * @param route The waypoints of the plan the crossings were computed for
     * @param claimed The indices into route already matched in this computation; a match is added
     * @private
     */
    private getWaypointIfExistsInFpl(intersection: AirspaceIntersection, route: Facility[], claimed: Set<number>): CenterWaypoint | null {
        let matchIdx = -1;
        let matchDistance = SAME_WAYPOINT_DISTANCE;
        for (const idx of [intersection.legIdx - 1, intersection.legIdx]) {
            const wpt = route[idx];
            if (wpt === undefined || claimed.has(idx) || !FacilityUtils.isFacilityType(wpt, FacilityType.USR)) {
                continue;
            }
            const distance = intersection.intersection.distance(wpt);
            if (distance < matchDistance) {
                matchIdx = idx;
                matchDistance = distance;
            }
        }

        if (matchIdx === -1) {
            return null;
        }
        claimed.add(matchIdx);
        const match = route[matchIdx];
        return {
            isNew: false,
            refMagvar: null, //Filled in from the reference VOR when the waypoints are collected
            idx: -1, //Only relevant for inserting new waypoints
            airspaceFrom: intersection.airspaceFrom,
            airspaceTo: intersection.airspaceTo,
            wpt: match as UserFacility,
            lat: match.lat,
            lon: match.lon,
        };
    }

    private async createWpt(intersection: AirspaceIntersection): Promise<CenterWaypoint | null> {
        const closestVor = await this.props.nearestUtils.getNearestVor(intersection.intersection.lat, intersection.intersection.lon);
        if (closestVor === null) {
            return null;
        }

        const ident = await getUniqueIdentWithNumbers(closestVor.icaoStruct.ident, this.props.facilityLoader);
        if (ident === null) {
            return null;
        }

        // noinspection JSDeprecatedSymbols
        const facility: UserFacility = {
            icao: buildIcao('U', TEMPORARY_WAYPOINT, ident),
            icaoStruct: buildIcaoStruct('U', TEMPORARY_WAYPOINT, ident),
            name: "",
            lat: intersection.intersection.lat,
            lon: intersection.intersection.lon,
            region: TEMPORARY_WAYPOINT,
            city: "",
            isTemporary: false, //irrelevant, because this flag is not persisted
            userFacilityType: UserFacilityType.LAT_LONG,
            reference1IcaoStruct: closestVor.icaoStruct,
            reference1Radial: new GeoPoint(closestVor.lat, closestVor.lon).bearingTo(intersection.intersection), //#339: the radial is measured at the VOR
            reference1Distance: UnitType.GA_RADIAN.convertTo(intersection.intersection.distance(closestVor), UnitType.NMILE),
        };

        try {
            this.props.facilityRepository.add(facility);
        } catch (e) {
            this.props.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "USR DB FULL");
            console.error(e);
            return null;
        }

        return {
            isNew: true,
            refMagvar: KLNMagvar.getReferenceMagvar(closestVor), //Saves the load of the collecting loop, which resolves only the nulls
            idx: intersection.legIdx,
            airspaceFrom: intersection.airspaceFrom,
            airspaceTo: intersection.airspaceTo,
            wpt: facility,
            lat: intersection.intersection.lat,
            lon: intersection.intersection.lon,
        };
    }


}