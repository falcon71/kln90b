import {FSComponent, GeoPoint, UnitType, UserSetting, VNode} from '@microsoft/msfs-sdk';
import {SixLineHalfPage} from "../FiveSegmentPage";
import {PageProps, UIElementChildren} from "../Page";
import {CursorController} from "../CursorController";
import {aircraftOffset, Canvas, OBS_LINE_RANGES} from "../../controls/Canvas";
import {CoordinateMapDrawContext} from "@klncore/map/MapDrawContext";
import {SelectField} from "../../controls/selects/SelectField";
import {MainPage} from "../MainPage";
import {unpackFacility, WaypointPage} from "../right/WaypointPage";
import {MapOrientationSelector} from "../../controls/selects/MapOrientationSelector";
import {effectiveMapOrientation, Nav5Orientation} from "../../settings/KLN90BUserSettings";
import {KLNFixType, KLNFlightplanLeg} from "@klncore/data/flightplan/Flightplan";
import {ActiveWaypoint} from "@klncore/data/flightplan/ActiveWaypoint";
import {NauticalMiles} from "@klncore/data/Units";
import {knownMapRange, MAP_RANGES} from "../../data/MapRanges";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";

type Nav5PageTypes = {
    canvas: Canvas,
    orientation: MapOrientationSelector,
    range: SelectField,
}

const RANGES = MAP_RANGES.map(r => r.toString().padStart(4, " "));

export class Nav5Page extends SixLineHalfPage {

    public readonly cursorController;
    readonly children: UIElementChildren<Nav5PageTypes>;

    readonly name: string = "NAV 5";
    private rangeSetting: UserSetting<number>;
    private readonly orientationSetting: UserSetting<Nav5Orientation>;

    constructor(props: PageProps) {
        super(props);

        this.rangeSetting = this.props.userSettings.getSetting("nav5MapRange");
        this.rangeSetting.set(knownMapRange(this.rangeSetting.get())); //#236
        this.orientationSetting = this.props.userSettings.getSetting("nav5MapOrientation");

        this.children = new UIElementChildren<Nav5PageTypes>({
            canvas: new Canvas(),
            orientation: MapOrientationSelector.build(this.props.planeSettings, this.orientationSetting, this.props.sensors, this.props.modeController, this.props.memory.navPage),
            range: new SelectField(RANGES, RANGES.indexOf(this.rangeSetting.get().toString().padStart(4, " ")), this.saveRange.bind(this)),
        });


        this.cursorController = new CursorController(this.children);
        this.cursorController.setDefaultCursorField(1); //3-34: the cursor first lands on the range scale
    }


    public render(): VNode {
        return (<div>
            {this.children.get("canvas").render()}
            <pre
                class="nav-5-bottom-controls">{this.children.get("orientation").render()}&nbsp&nbsp&nbsp{this.children.get("range").render()}</pre>
        </div>);
    }

    public override tick(blink: boolean): void {
        this.requiresRedraw = true;
        super.tick(blink);
    }

    protected override redraw() {
        if (!this.props.sensors.in.gps.isValid()) {
            this.children.get("canvas").clear();
            return;
        }

        //#738: in an OBS mode with an active waypoint the aircraft stands in the middle in every orientation
        const isObs = this.props.modeController.isObsModeActive() && this.props.memory.navPage.activeWaypoint.getActiveWpt() !== null;
        const orientation = effectiveMapOrientation(this.orientationSetting.get(), this.props.planeSettings.input.headingInput);
        const offset = aircraftOffset(orientation, isObs);
        let ctx: CoordinateMapDrawContext;
        switch (orientation) {
            case Nav5Orientation.NORTH_UP:
                ctx = this.children.get("canvas").getDrawingContextWithOffsetCenterRangeRotation(this.props.sensors.in.gps.coords, this.rangeSetting.get(), 0, offset);
                break;
            case Nav5Orientation.DTK_UP:
                //#627: without an active waypoint there is no desired track, in OBS mode too, and no map (the KLN 89
                //trainer, 2026-12-27), as TK up without a track
                const dtk = this.props.memory.navPage.activeWaypoint.getActiveWpt() === null ? null : this.props.modeController.getDtkOrObsTrue();
                if (dtk === null) {
                    this.children.get("canvas").clear();
                    return;
                }
                ctx = this.children.get("canvas").getDrawingContextWithOffsetCenterRangeRotation(this.props.sensors.in.gps.coords, this.rangeSetting.get(), dtk, offset);
                break;
            case Nav5Orientation.TK_UP:
                const tk = this.props.sensors.in.gps.getTrackTrueRespectingGroundspeed();
                if (tk === null) {
                    this.children.get("canvas").clear();
                    return;
                }
                ctx = this.children.get("canvas").getDrawingContextWithOffsetCenterRangeRotation(this.props.sensors.in.gps.coords, this.rangeSetting.get(), tk, offset);
                break;
            case Nav5Orientation.HDG_UP:
                //3-35, #498: a configured heading input that fails draws no map, as TK up without a track
                const heading = this.props.sensors.in.headingGyro;
                if (heading === null) {
                    this.children.get("canvas").clear();
                    return;
                }
                const hdg = this.props.magvar.magToTrue(heading);
                ctx = this.children.get("canvas").getDrawingContextWithOffsetCenterRangeRotation(this.props.sensors.in.gps.coords, this.rangeSetting.get(), hdg, offset);
                break;
            default:
                throw new Error("orientation not implemented");
        }


        //#577: all lines first, then the symbols, the aircraft last. A symbol darkens a ring around itself, which cuts the
        //lines drawn before it, as the real unit's map shows (the KLN 89 trainer, 2026-12-08)
        const activeWaypoint = this.props.memory.navPage.activeWaypoint;

        const legs = this.props.memory.fplPage.flightplans[0].getLegs();

        if (activeWaypoint.getActiveFplIdx() !== -1 && !this.props.modeController.isObsModeActive()) {
            this.drawFlightplan(ctx, legs, activeWaypoint);
        }

        const obs = this.props.modeController.isObsModeActive() && activeWaypoint.getActiveWpt() !== null;
        const directTo = !obs && activeWaypoint.isDctNavigation();
        if (obs) {
            this.drawObs(ctx, activeWaypoint, this.rangeSetting.get());
        } else if (directTo) {
            this.drawDirectTo(ctx, activeWaypoint);
        }

        this.drawWaypointPageIcon(ctx);

        //3-34: the active waypoint outside FPL 0, of the OBS or the Direct To, is the star
        if ((obs || directTo) && activeWaypoint.getActiveFplIdx() === -1) {
            ctx.drawIcon(activeWaypoint.getActiveWpt()!, "%");
        }

        this.drawFlightplanLabels(ctx, legs);

        this.drawPlaneIcon(ctx);

        ctx.fill();
    }

    /**
     * 3-35
     * @param ctx
     * @private
     */
    private drawWaypointPageIcon(ctx: CoordinateMapDrawContext) {
        const mainPage = this.props.pageManager.getCurrentPage() as MainPage;
        const rightPage = mainPage.getRightPage();
        if (rightPage instanceof WaypointPage) {
            const facility = unpackFacility(rightPage.facility);
            if (facility !== null) {
                ctx.drawIcon(facility, "+");
            }
        }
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
                return; //6-9
            }
        }
    }

    private drawObs(ctx: CoordinateMapDrawContext, activeWaypoint: ActiveWaypoint, range: NauticalMiles) {
        const actWpt = activeWaypoint.getActiveWpt()!;
        const actGeo = new GeoPoint(actWpt.lat, actWpt.lon);
        const toGeo = new GeoPoint(0, 0);
        const obs = this.props.modeController.getObsTrue();
        const dist = UnitType.NMILE.convertTo(OBS_LINE_RANGES * range + this.props.memory.navPage.distToActive!, UnitType.GA_RADIAN);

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

    private drawFlightplanLabels(ctx: CoordinateMapDrawContext, legs: KLNFlightplanLeg[]) {
        for (let i = 0; i < legs.length; i++) {
            const leg = legs[i];
            const nextLeg = legs[i + 1];

            if (nextLeg === undefined || !sameWaypoint(leg.wpt.icaoStruct, nextLeg.wpt.icaoStruct)) { //Don't draw the same waypoint twice
                ctx.drawIcon(leg.wpt, (i + 1).toString());
            }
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

    private saveRange(rangeIdx: number): void {
        this.rangeSetting.set(Number(RANGES[rangeIdx]));
    }
}