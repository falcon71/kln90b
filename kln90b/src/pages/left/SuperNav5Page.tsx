import {
    AirportFacility,
    AirportRunway,
    Facility,
    FacilityType,
    FacilityUtils,
    FSComponent,
    GeoPoint,
    ICAO,
    OneWayRunway,
    RunwayUtils,
    UnitType,
    UserSetting,
    VNode,
    VorClass,
    VorFacility,
} from '@microsoft/msfs-sdk';
import {NO_CHILDREN, PageProps, UIElementChildren} from "../Page";
import {CursorController} from "../CursorController";
import {Canvas, CanvasSize} from "../../controls/Canvas";
import {CoordinateMapDrawContext} from "@klncore/map/MapDrawContext";
import {isUserWaypoint} from "@klncore/data/navdata/IcaoBuilder";
import {effectiveMapOrientation, Nav5Orientation, SuperNav5VOR} from "../../settings/KLN90BUserSettings";
import {SuperNav5Left} from "../../controls/SuperNav5Left";
import {SevenLinePage} from "../OneSegmentPage";
import {KLNFixType, KLNFlightplanLeg} from "@klncore/data/flightplan/Flightplan";
import {ActiveWaypoint} from "@klncore/data/flightplan/ActiveWaypoint";
import {SuperNav5Right} from "../../controls/SuperNav5Right";
import {NearestWpt} from '@klncore/data/navdata/NearestList';
import {SuperNav5DirectToSelector} from "../../controls/selects/SuperNav5DirectToSelector";
import {NauticalMiles} from "@klncore/data/Units";
import {MAP_RANGES} from "../../data/MapRanges";
import type {FlightPlanWaypint} from "../../controls/FlightplanList";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";

/** 3-38: an airport's runways with two ends, and the index of the longest of them */
interface RunwayDiagram {
    runways: OneWayRunway[][];
    longestRunwayIdx: number;
}

type SuperNav5PageTypes = {
    canvas: Canvas,
    left: SuperNav5Left,
    right: SuperNav5Right,
    directTo: SuperNav5DirectToSelector,
}


export class SuperNav5Page extends SevenLinePage {

    public readonly lCursorController;
    public readonly rCursorController;
    readonly children: UIElementChildren<SuperNav5PageTypes>;

    readonly name: string = "NAV 5";
    private rangeSetting: UserSetting<number> = this.props.userSettings.getSetting("superNav5MapRange");
    private orientationSetting: UserSetting<Nav5Orientation> = this.props.userSettings.getSetting("superNav5MapOrientation");
    private vorSetting: UserSetting<SuperNav5VOR> = this.props.userSettings.getSetting("superNav5Vor");
    private ndbSetting: UserSetting<boolean> = this.props.userSettings.getSetting("superNav5Ndb");
    private aptSetting: UserSetting<boolean> = this.props.userSettings.getSetting("superNav5Apt");

    private isDecluttered: boolean = false;

    /** The legs of FPL 0 whose waypoints a redraw draws, filled by each redraw (flightplanWaypointsDrawn) */
    private readonly planWaypoints: KLNFlightplanLeg[] = [];
    /** The runway diagrams of one redraw by airport: its lines and its numbers are drawn from one computation */
    private readonly runwayDiagrams = new Map<AirportFacility, RunwayDiagram>();

    /*
    private timeMeasuresCount = 0;
    private timeCumulated = 0;
    */

    constructor(props: PageProps) {
        super(props);

        this.rCursorController = new CursorController(NO_CHILDREN);

        this.children = new UIElementChildren<SuperNav5PageTypes>({
            canvas: new Canvas(CanvasSize.FULLPAGE),
            left: new SuperNav5Left(props),
            right: new SuperNav5Right(props, this.rCursorController),
            directTo: new SuperNav5DirectToSelector(this.props.bus, this.props.hardware, this.props.memory.fplPage.flightplans[0], this.props.memory.navPage.activeWaypoint, this.props.sensors, () => this.isScanWindowShown()),
        });

        this.lCursorController = new CursorController(this.children.get("left").children);
        this.lCursorController.setDefaultCursorFieldToLast(); //3-36: The cursor first lands on the map scale
        this.rCursorController.refreshChildren(this.children.get("right").children);
    }


    public render(): VNode {
        return (<div>
            {this.children.get("canvas").render()}
            {this.children.get("left").render()}
            {this.children.get("right").render()}
            {this.children.get("directTo").render()}
        </div>);
    }

    public override tick(blink: boolean): void {
        super.tick(blink);
        this.redraw();
    }

    /**
     * 3-38: the scan window shows while the right inner knob is pulled. #394: the open menu takes its place, and a
     * hidden window takes neither DCT, CLR nor ENT; it keeps its waypoint for when the menu closes
     */
    private isScanWindowShown(): boolean {
        return this.props.hardware.isScanPulled && !this.rCursorController.cursorActive;
    }

    public override clear(): boolean {
        if (this.isScanWindowShown()) {
            const didSomething = this.children.get("directTo").clear();
            if (!didSomething) {
                this.isDecluttered = !this.isDecluttered;
            }
        } else {
            this.isDecluttered = !this.isDecluttered;
        }
        return true;
    }

    /**
     * #394, the maintainer's own check on the KLN 89 trainer (2026-10-17): pulling the right knob while the menu is open
     * closes the menu, and the scan window shows. Pushing it in changes nothing (the maintainer's ruling, #394)
     */
    public scanPulledChanged(): void {
        this.children.get("directTo").restart();
        if (this.props.hardware.isScanPulled && this.rCursorController.cursorActive) {
            this.rCursorController.setCursorActive(false);
        }
    }

    /** The field of the open menu (3-37) that its cursor is on, null while the menu is closed */
    public getMenuField(): number | null {
        return this.rCursorController.cursorActive ? this.rCursorController.cursorField : null;
    }

    /** Opens the menu with its cursor on the field, as it was before another page covered Super NAV 5 (#728) */
    public openMenuAt(field: number): void {
        this.rCursorController.setCursorActive(true);
        this.rCursorController.focusIndex(field);
    }

    public override scanRight(): boolean {
        return this.children.get("directTo").scanRight();
    }

    public override scanLeft(): boolean {
        return this.children.get("directTo").scanLeft();
    }

    /** 3-27 rule 2: the waypoint of the scan window, null while the window is not shown (#394) */
    public getDirectToTarget(): FlightPlanWaypint | null {
        return this.children.get("directTo").getDirectToTarget();
    }

    public override enter(): boolean {
        if (this.isScanWindowShown() && this.children.get("directTo").enter()) {
            return true;
        }
        return super.enter();
    }

    protected redraw() {
        if (!this.props.sensors.in.gps.isValid()) {
            this.children.get("canvas").clear();
            return;
        }

        //const start = performance.now();

        let range = this.rangeSetting.get();
        if (range === 0) {
            //3-36 Auto zoom

            range = this.calculateAutoRange();
            this.props.memory.navPage.superNav5ActualRange = range;
        }

        let ctx: CoordinateMapDrawContext;


        switch (effectiveMapOrientation(this.orientationSetting.get(), this.props.planeSettings.input.headingInput)) {
            case Nav5Orientation.NORTH_UP:
                ctx = this.children.get("canvas").getDrawingContextWithCenterRange(this.props.sensors.in.gps.coords, range);
                break;
            case Nav5Orientation.DTK_UP:
                //#627: without an active waypoint there is no desired track, in OBS mode too, and no map (the KLN 89
                //trainer, 2026-12-27), as TK up without a track
                const dtk = this.props.memory.navPage.activeWaypoint.getActiveWpt() === null ? null : this.props.modeController.getDtkOrObsTrue();
                if (dtk === null) {
                    this.children.get("canvas").clear();
                    return;
                }
                ctx = this.children.get("canvas").getDrawingContextWithOffsetCenterRangeRotation(this.props.sensors.in.gps.coords, range, dtk);
                break;
            case Nav5Orientation.TK_UP:
                const tk = this.props.sensors.in.gps.getTrackTrueRespectingGroundspeed();
                if (tk === null) {
                    this.children.get("canvas").clear();
                    return;
                }
                ctx = this.children.get("canvas").getDrawingContextWithOffsetCenterRangeRotation(this.props.sensors.in.gps.coords, range, tk);
                break;
            case Nav5Orientation.HDG_UP:
                //3-35, #498: a configured heading input that fails draws no map, as TK up without a track
                const heading = this.props.sensors.in.headingGyro;
                if (heading === null) {
                    this.children.get("canvas").clear();
                    return;
                }
                const hdg = this.props.magvar.magToTrue(heading);
                ctx = this.children.get("canvas").getDrawingContextWithOffsetCenterRangeRotation(this.props.sensors.in.gps.coords, range, hdg);
                break;
            default:
                throw new Error("orientation not implemented");
        }

        //The labels face away from the aircraft (the KLN 89 trainer, 2026-12-08, #577)
        ctx.setLabelReference(this.props.sensors.in.gps.coords);

        const activeWaypoint = this.props.memory.navPage.activeWaypoint;

        const legs = this.props.memory.fplPage.flightplans[0].getLegs();

        //#577: all lines first (the legs, the OBS course or the Direct To, the runways), then the symbols and labels, the
        //aircraft last. A symbol and a label darken a ring or a box around themselves, which cuts what was drawn before
        //them, as the real unit's map shows (the KLN 89 trainer, 2026-12-08)
        if (activeWaypoint.getActiveFplIdx() !== -1 && !this.props.modeController.isObsModeActive()) {
            this.drawFlightplan(ctx, legs, activeWaypoint);
        }

        if (this.props.modeController.isObsModeActive() && activeWaypoint.getActiveWpt() !== null) {
            this.drawObs(ctx, activeWaypoint, range);
        } else if (activeWaypoint.isDctNavigation()) {
            this.drawDirectTo(ctx, activeWaypoint);
        }

        const star = this.getStarWaypoint(activeWaypoint);
        const airports = !this.isDecluttered && this.aptSetting.get();
        const planWaypoints = this.flightplanWaypointsDrawn(legs);
        this.runwayDiagrams.clear();

        if (range <= 2) {
            if (airports) {
                for (const airport of this.props.nearestLists.aptNearestList.getNearestList()) {
                    if (this.isNearestAirportDrawn(airport.facility, legs, star) && !isUserWaypoint(airport.facility)) {
                        this.drawRunwayLines(ctx, airport.facility);
                    }
                }
            }
            for (const leg of planWaypoints) {
                if (FacilityUtils.isFacilityType(leg.wpt, FacilityType.Airport) && !isUserWaypoint(leg.wpt)) {
                    this.drawRunwayLines(ctx, leg.wpt as AirportFacility);
                }
            }
        }

        if (!this.isDecluttered && this.vorSetting.get() !== SuperNav5VOR.OFF) {
            this.drawNearestList(ctx, this.props.nearestLists.vorNearestList.getNearestList().filter(this.filterNearestVor.bind(this)), ")", legs, star);
        }
        if (!this.isDecluttered && this.ndbSetting.get()) {
            this.drawNearestList(ctx, this.props.nearestLists.ndbNearestList.getNearestList(), "(", legs, star);
        }
        if (airports) {
            this.drawAirports(ctx, legs, range, star)
        }

        if (star !== null) {
            this.drawStar(ctx, star, legs);
        }

        this.drawFlightplanLabels(ctx, planWaypoints, range);

        this.drawPlaneIcon(ctx);

        ctx.fill();
        //Enable this to log the drawing performance
        /*
        this.timeMeasuresCount++;
        this.timeCumulated += performance.now() - start;

        if(this.timeMeasuresCount >= 20){
            console.log(`Drawtime: ${this.timeCumulated / this.timeMeasuresCount} ms`);
            this.timeMeasuresCount = 0;
            this.timeCumulated = 0;
        }
         */
    }

    /**
     * 3-36
     * @private
     */
    private calculateAutoRange(): number {
        const activeWaypoint = this.props.memory.navPage.activeWaypoint;
        //6-9, figure 6-16: the missed approach after the MAP is not sequenced to automatically, so it does not size the scale
        const following = activeWaypoint.getActiveLeg()?.fixType === KLNFixType.MAP ? null : activeWaypoint.getFollowingLeg();
        const distToActive = this.props.memory.navPage.distToActive;
        let distance = distToActive ?? 40;
        if (following !== null) {
            //The scale shows the active waypoint and the one after it, so the farther one decides
            const distanceToFollowing = UnitType.GA_RADIAN.convertTo(this.props.sensors.in.gps.coords.distance(following.wpt), UnitType.NMILE);
            distance = Math.max(distToActive ?? 0, distanceToFollowing);
        }

        return MAP_RANGES.find((r) => r >= distance) ?? 1000;
    }

    /**
     * The legs of FPL 0. A DME arc is drawn on its circle (`entryPoint`, #603: a published start fix can lie slightly off
     * it), dashed from its published beginning to an entry that the load or MOVE ? put further along it (6-17)
     */
    private drawFlightplan(ctx: CoordinateMapDrawContext, legs: KLNFlightplanLeg[], activeWaypoint: ActiveWaypoint) {
        const actIdx = activeWaypoint.getActiveFplIdx();
        for (let i = 1; i < legs.length; i++) {
            const prevleg = legs[i - 1];
            const leg = legs[i];
            if (activeWaypoint.isDctNavigation()) {
                if (actIdx === i) {
                    const from = activeWaypoint.getFromWpt()!;
                    ctx.drawFlightplanArrow(from, leg.wpt);
                } else if (i > actIdx) {
                    if (prevleg.arcData === undefined) {
                        ctx.drawFlightplanLine(prevleg.wpt, leg.wpt);
                    } else {
                        const point = new GeoPoint(prevleg.arcData.beginPoint.lat, prevleg.arcData.beginPoint.lon);
                        if (!point.equals(prevleg.arcData.entryPoint)) {
                            ctx.drawArc(prevleg.arcData.circle, prevleg.arcData.beginPoint, prevleg.arcData.entryPoint, true);
                        }
                        ctx.drawArc(prevleg.arcData.circle, prevleg.arcData.entryPoint, prevleg.arcData.endPoint);
                    }
                }
            } else {
                if (prevleg.arcData === undefined) {
                    if (actIdx === i) {
                        ctx.drawFlightplanArrow(prevleg.wpt, leg.wpt);
                    } else {
                        ctx.drawFlightplanLine(prevleg.wpt, leg.wpt);
                    }
                } else {
                    const point = new GeoPoint(prevleg.arcData.beginPoint.lat, prevleg.arcData.beginPoint.lon);
                    if (!point.equals(prevleg.arcData.entryPoint)) {
                        ctx.drawArc(prevleg.arcData.circle, prevleg.arcData.beginPoint, prevleg.arcData.entryPoint, true);
                    }
                    if (actIdx === i) {
                        ctx.drawArcWithArrow(prevleg.arcData.circle, prevleg.arcData.entryPoint, prevleg.arcData.endPoint);
                    } else {
                        ctx.drawArc(prevleg.arcData.circle, prevleg.arcData.entryPoint, prevleg.arcData.endPoint);
                    }
                }
            }

            if (i >= actIdx && leg.fixType === KLNFixType.MAP) {
                return;  //6-9
            }
        }
    }

    /**
     * The legs whose waypoint the map draws: the same waypoint twice in a row is drawn once. Fills and returns the
     * page's one array, so that a redraw allocates none
     */
    private flightplanWaypointsDrawn(legs: KLNFlightplanLeg[]): KLNFlightplanLeg[] {
        this.planWaypoints.length = 0;
        for (let i = 0; i < legs.length; i++) {
            if (i + 1 >= legs.length || !sameWaypoint(legs[i].wpt.icaoStruct, legs[i + 1].wpt.icaoStruct)) {
                this.planWaypoints.push(legs[i]);
            }
        }
        return this.planWaypoints;
    }

    /**
     * The symbols and labels of FPL 0's waypoints. At 2 NM and below an airport of FPL 0 has its runway diagram too
     * (3-38), whose lines the page drew before every symbol
     */
    private drawFlightplanLabels(ctx: CoordinateMapDrawContext, planWaypoints: KLNFlightplanLeg[], range: NauticalMiles) {
        for (const leg of planWaypoints) {
            if (range <= 2 && FacilityUtils.isFacilityType(leg.wpt, FacilityType.Airport) && !isUserWaypoint(leg.wpt)) {
                this.drawRunwayLabels(ctx, leg.wpt as AirportFacility, range);
            }

            ctx.drawIcon(leg.wpt, "@");
            ctx.drawLabel(leg.wpt, leg.wpt.icaoStruct.ident, "@");
        }
    }

    private drawObs(ctx: CoordinateMapDrawContext, activeWaypoint: ActiveWaypoint, range: NauticalMiles) {
        const actWpt = activeWaypoint.getActiveWpt()!;
        const actGeo = new GeoPoint(actWpt.lat, actWpt.lon);
        const toGeo = new GeoPoint(0, 0);
        const obs = this.props.modeController.getObsTrue();
        const dist = UnitType.NMILE.convertTo(range + this.props.memory.navPage.distToActive!, UnitType.GA_RADIAN);

        toGeo.set(actGeo);
        toGeo.offset(obs, dist);
        ctx.drawLine(actWpt, toGeo);

        toGeo.set(actGeo);
        toGeo.offset(obs - 180, dist);
        ctx.drawLine(actWpt, toGeo);
    }

    private drawDirectTo(ctx: CoordinateMapDrawContext, activeWaypoint: ActiveWaypoint) {
        const actWpt = activeWaypoint.getActiveWpt()!;
        //Direct to, to anywhere
        const from = activeWaypoint.getFromWpt()!;
        ctx.drawFlightplanArrow(from, actWpt);
    }

    /**
     * The active waypoint outside FPL 0, the OBS waypoint or the Direct To waypoint, which is drawn as the star. Null when
     * there is none
     */
    private getStarWaypoint(activeWaypoint: ActiveWaypoint): Facility | null {
        const actWpt = activeWaypoint.getActiveWpt();
        if (actWpt === null || activeWaypoint.getActiveFplIdx() !== -1) {
            return null;
        }
        return this.props.modeController.isObsModeActive() || activeWaypoint.isDctNavigation() ? actWpt : null;
    }

    /**
     * 3-37, 3-38, #499: the star carries the identifier, like every waypoint on the map. A waypoint of FPL 0 is labeled
     * by drawFlightplanLabels already
     */
    private drawStar(ctx: CoordinateMapDrawContext, star: Facility, legs: KLNFlightplanLeg[]) {
        ctx.drawIcon(star, "%");
        if (!legs.some(leg => sameWaypoint(leg.wpt.icaoStruct, star.icaoStruct))) {
            ctx.drawLabel(star, star.icaoStruct.ident, "%");
        }
    }

    /** Whether the airport is drawn as a nearest airport: not when FPL 0 or the star draws it already (#499) */
    private isNearestAirportDrawn(airport: AirportFacility, legs: KLNFlightplanLeg[], star: Facility | null): boolean {
        return !legs.some(leg => sameWaypoint(leg.wpt.icaoStruct, airport.icaoStruct))
            && (star === null || !sameWaypoint(star.icaoStruct, airport.icaoStruct));
    }

    /**
     * The symbols and labels of the nearest airports. At 2 NM and below an airport is its runway diagram (3-38), whose
     * lines the page drew before every symbol
     */
    private drawAirports(ctx: CoordinateMapDrawContext, legs: KLNFlightplanLeg[], range: NauticalMiles, star: Facility | null) {
        const airports = this.props.nearestLists.aptNearestList.getNearestList();
        for (const airport of airports) {
            if (this.isNearestAirportDrawn(airport.facility, legs, star)) {
                if (range <= 2 && !isUserWaypoint(airport.facility)) {
                    this.drawRunwayLabels(ctx, airport.facility, range);
                    ctx.drawLabel(airport.facility, airport.facility.icaoStruct.ident);
                } else {
                    ctx.drawIcon(airport.facility, "&");
                    ctx.drawLabel(airport.facility, airport.facility.icaoStruct.ident, "&");
                }
            }
        }
    }

    /**
     * 3-38: the runways of an airport that have two ends, and the index of the longest of them, computed once per
     * redraw for the lines and the numbers
     * @param airport
     * @private
     */
    private runwaysOf(airport: AirportFacility): RunwayDiagram {
        const known = this.runwayDiagrams.get(airport);
        if (known !== undefined) {
            return known;
        }
        const runways: OneWayRunway[][] = [];

        let longestRunwayIdx = -1;
        let longestRunway: AirportRunway | null = null;

        for (let i = 0; i < airport.runways.length; i++) {
            const rwy = airport.runways[i];
            const ends = RunwayUtils.getOneWayRunways(rwy, i);
            //3-38, #476: a runway entry with a single designation (a helipad such as H1) has only one end and no line to
            //draw, so it is left out
            if (ends.length < 2) {
                continue;
            }
            runways.push(ends);

            if (longestRunway === null || rwy.length > longestRunway.length) {
                longestRunway = rwy;
                longestRunwayIdx = i;
            }
        }
        const diagram = {runways, longestRunwayIdx};
        this.runwayDiagrams.set(airport, diagram);
        return diagram;
    }

    /**
     * 3-38: the lines of an airport's runway diagram, drawn with the other lines before every symbol and label (#577)
     * @param ctx
     * @param airport
     * @private
     */
    private drawRunwayLines(ctx: CoordinateMapDrawContext, airport: AirportFacility) {
        const from = new GeoPoint(0, 0);
        const to = new GeoPoint(0, 0);
        for (const runway of this.runwaysOf(airport).runways) {
            from.set(runway[0].latitude, runway[0].longitude);
            to.set(runway[1].latitude, runway[1].longitude);
            ctx.drawLine(from, to);
        }
    }

    /**
     * 3-38: the runway numbers of the diagram, of every runway at 1 NM and of the longest at 2 NM
     * @param ctx
     * @param airport
     * @param range
     * @private
     */
    private drawRunwayLabels(ctx: CoordinateMapDrawContext, airport: AirportFacility, range: NauticalMiles) {
        const {runways, longestRunwayIdx} = this.runwaysOf(airport);
        const from = new GeoPoint(0, 0);
        const to = new GeoPoint(0, 0);
        for (const runway of runways) {
            if (range <= 1 || runway[0].parentRunwayIndex == longestRunwayIdx) {
                from.set(runway[0].latitude, runway[0].longitude);
                to.set(runway[1].latitude, runway[1].longitude);
                ctx.drawLabel(from, runway[0].designation);
                ctx.drawLabel(to, runway[1].designation);
            }
        }
    }

    private drawNearestList(ctx: CoordinateMapDrawContext, waypoints: NearestWpt<Facility>[], icon: string, legs: KLNFlightplanLeg[], star: Facility | null) {
        for (const wpt of waypoints) {
            //3-37, figures 3-121 and 3-122, #233: a waypoint of FPL 0 is drawn and labeled once, by the flight plan, as
            //drawAirports does for airports, and the active waypoint outside FPL 0 once, as the star (#499). By ICAO: the
            //plan and the nearest list load their facilities separately
            if (legs.some(leg => sameWaypoint(leg.wpt.icaoStruct, wpt.facility.icaoStruct))
                || (star !== null && sameWaypoint(star.icaoStruct, wpt.facility.icaoStruct))) {
                continue;
            }
            ctx.drawIcon(wpt.facility, icon);
            ctx.drawLabel(wpt.facility, wpt.facility.icaoStruct.ident, icon);
        }
    }

    private drawPlaneIcon(ctx: CoordinateMapDrawContext) {
        switch (effectiveMapOrientation(this.orientationSetting.get(), this.props.planeSettings.input.headingInput)) {
            case Nav5Orientation.NORTH_UP:
            case Nav5Orientation.DTK_UP:
                ctx.drawIcon(this.props.sensors.in.gps.coords, "$");
                break;
            case Nav5Orientation.TK_UP:
            case Nav5Orientation.HDG_UP:
                ctx.drawIcon(this.props.sensors.in.gps.coords, "#");
                break;
        }
    }

    private filterNearestVor(vor: NearestWpt<VorFacility>): boolean {
        switch (this.vorSetting.get()) {
            case SuperNav5VOR.OFF:
                return false;
            case SuperNav5VOR.H:
                return vor.facility.vorClass === VorClass.HighAlt;
            case SuperNav5VOR.LH:
                return vor.facility.vorClass === VorClass.HighAlt || vor.facility.vorClass === VorClass.LowAlt;
            case SuperNav5VOR.TLH:
                return true;
        }
    }

}