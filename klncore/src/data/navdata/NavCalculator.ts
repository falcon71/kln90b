import {CalcTickable, TICK_TIME_CALC} from "../../TickController";
import {NavSensors} from "./NavSensors";
import {FROM, NavMode, NavState, SteeringTurn, TO} from "../NavState";
import {FlightPathUtils, GeoCircle, GeoPoint, NavMath, UnitType, UserSetting, UserSettingManager} from "@microsoft/msfs-sdk";
import {CoreUserSettingsTypes} from "../../settings/CoreUserSettings";
import {NavPlaneSettings} from "../../settings/NavPlaneSettings";
import {Degrees, Knots, NauticalMiles, Seconds} from "../Units";
import {halForMode, ModeController} from "../../services/ModeController";
import {Raim, raimStatus} from "../../gps/GpsSolution";
import {KLNFixType, KLNFlightplanLeg} from "../flightplan/Flightplan";
import {KLNMagvar} from "./KLNMagvar";
import {calcDistToDestination} from "../flightplan/DestinationDistance";
import {distanceToAchieveBankAngleChange, HOURS_TO_SECONDS, MAX_BANK_ANGLE} from "../../services/KLNNavmath";
import {FromLeg, TurnBisector, TurnPlan, TurnStackEntry} from "../flightplan/ActiveWaypoint";
import {courseAtWaypoint} from "./ObsGeometry";
import {bearingBetween} from "./Bearing";
import {alongTrackDistance, alongTurnToEnd, arcTurn, ArcTurn, bisectorSide, crossesBisectorForward, dtkAtClosest, legLength, isBeforeStartOfArc, MIN_TURN_ANGLE, moreThanHalfCircleAhead, plannedBank, turnLead} from "./SequencingGeometry";


/**
 * The waypoint alert with turn anticipation starts this long before the turn, the abeam line or the waypoint (#372, #614; the KLN 89
 * trainer, 2026-10-14 and 2026-12-26). The guides give 36 s for a Direct To (KLN 90B 3-29) without this distinction. #613: before an anticipated turn
 * it is longer by the bank of the turn divided by WPT_ALERT_BANK_RATE: 16 to 23 s, 18 and more except for small turns (KLN 90B 4-8, KLN 89
 * 4-9; checked in the KLN 89 trainer, 2026-12-26, docs/kln89-trainer-record.md)
 */
const WPT_ALERT_WITH_TURN_ANTI: Seconds = 15;
/**
 * The waypoint is reached and not passed up to this far past it, 2 m: the along-track distance of an aircraft right on it comes out up to
 * about 0.0001 NM negative (#426)
 */
const ON_WAYPOINT_NM: NauticalMiles = 0.001;
/** Degrees of bank a second, the roll rate the alert before a turn allows for (#613) */
const WPT_ALERT_BANK_RATE = 3;
/**
 * The same without turn anticipation (KLN 90B 4-9, KLN 89 4-10), and with it at more cross track than turnXtkLimit (#614)
 */
const WPT_ALERT_WITHOUT_TURN_ANTI: Seconds = 36;

/** The fixed deviation of the self-test, FROM and half the scale left of the course (KLN 90B 3-4, KLN 89 3-3) */
const SELF_TEST_XTK: NauticalMiles = -2.5;
const SELF_TEST_SCALE: NauticalMiles = 5;

const VEC3_CACHE = new Float64Array(3);
const TO_GEOPOINT_CACHE = new GeoPoint(0, 0);

/**
 * #614: the unit is on course with a cross track below ON_COURSE_GAIN_XTK, and stays so below ON_COURSE_KEEP_XTK, in both cases only while the
 * track is less than ON_COURSE_MAX_TRACK_ANGLE from the desired track (read in the KLN 89 trainer's program and flown, 2026-12-26,
 * docs/kln89-trainer-record.md; the design, docs/superpowers/specs/2026-12-26-614-on-course-design.md, section 3.1)
 */
const ON_COURSE_GAIN_XTK: NauticalMiles = 1.0;
const ON_COURSE_KEEP_XTK: NauticalMiles = 5.0;
const ON_COURSE_MAX_TRACK_ANGLE: Degrees = 60;

/**
 * #614: the lead of a turn follows the on-course state at every tenth calculation, a second each. The count runs free from the power-on,
 * whatever the leg (the KLN 89 trainer, 2026-12-26)
 */
const TURN_PLAN_CHECK_PERIOD: Seconds = 10;

/** #611: a turn has a lead only above this ground speed (read in the KLN 89 trainer's program, and flown at 49.5 and 50.5 kt, 2026-12-26) */
const MIN_LEAD_GROUNDSPEED: Knots = 50;

/**
 * #614: a turn ends once its cross track is above this, and none is started with more of it to the leg. The alert of such a waypoint is
 * the one without turn anticipation. Less in the approach modes (the KLN 89 trainer, 2026-12-26: 4.0 NM flown en route, 1.0 NM flown
 * in an armed approach and read in the program for the active one)
 */
const TURN_MAX_XTK: NauticalMiles = 4.0;
const TURN_MAX_XTK_APPROACH: NauticalMiles = 1.0;

/**
 * #444: the largest turn angle (the course leaving the waypoint minus the course arriving at it) at which the unit
 * anticipates the turn (KLN 90B 4-8). A larger turn is flown over the waypoint as without turn anticipation (KLN 90B 4-9). Checked in the
 * KLN 89 trainer, 2026-10-29: lead turns were flown at 171.2°, 173.48° and 175.00°, and turns of 175.26°, 175.52°, 176.1°
 * and 180° were flown over the waypoint, with no sequencing at the inside bisector (#443) even 0.72 NM inside. The bracket
 * of 175.00° to 175.26° fits a round 175° compared with "above"; the trainer's whole-degree DTKs cannot tell a finer
 * comparison
 */
const MAX_ANTICIPATED_TURN_ANGLE: Degrees = 175;

/**
 * #444: the margin of the comparison with MAX_ANTICIPATED_TURN_ANGLE, so that the rounding in the courses does not make a
 * turn of exactly 175° a fly-over: the courses of a turn built at 175° come out up to about 0.000001° above it. The design's
 * call, far below what the trainer can resolve (its waypoints are entered to 0.01', 0.04° of course at 12 NM)
 */
const TURN_ANGLE_MARGIN: Degrees = 0.001;


/**
 * The active leg as NavCalculator resolves it in a calculation
 */
interface ActiveLeg {
    /** The active waypoint */
    toLeg: KLNFlightplanLeg;
    /** The start of the active leg, for a Direct To where it was activated */
    fromLeg: FromLeg;
    /** The path of the active leg: the path of fromLeg, or past a leg without length the leg before it (#120) */
    legPath: GeoCircle;
}

/**
 * This class updates all navigation variables
 */
export class NavCalculator implements CalcTickable {
    private readonly turnAnticipation: UserSetting<boolean>;

    private lastTurnStackDistance: NauticalMiles | null = null;

    /**
     * Set when the active flight plan moves on to the next leg by itself in this calculation: an anticipated or abeam turn
     * starts (KLN 90B 4-8), or a waypoint is sequenced without a turn (KLN 90B 4-9). tick() clears it first and turns it into
     * NavState.legChangeDtkDelta last, so it holds nothing from one calculation to the next (#434, #407)
     */
    private legChange = false;

    /**
     * Set when the turn onto the active leg has ended in this calculation, or the waypoint before it was sequenced without a turn. The alert is
     * off in this calculation (#623), also when the waypoint's own turn starts in it. tick() clears it first
     */
    private legStarted = false;

    /**
     * #705: whether the aircraft is past the line abeam the active waypoint: the bearing to it is more than 90 degrees off the course of this
     * calculation. The decisions read this one and not TO/FROM, which stays on TO while there is a next leg. updateCourse sets it in every
     * pass, so the decisions read the value of the leg as it was before them
     */
    private pastAbeamLine = false;


    constructor(private readonly sensors: NavSensors, private readonly navState: NavState, private readonly magvar: KLNMagvar, userSettings: UserSettingManager<CoreUserSettingsTypes>, private readonly modeController: ModeController, private readonly planeSettings: NavPlaneSettings) {
        this.turnAnticipation = userSettings.getSetting("turnAnticipation");
    }


    tick(): void {
        const nav = this.navState;
        //#614: the count of the tenth calculation runs free, in every calculation of the power-on whatever the state, so it does
        //not restart at a new leg (TURN_PLAN_CHECK_PERIOD). That it also runs in the self-test and with the GPS invalid is the
        //design's call
        nav.turnPlanCheckPhase += TICK_TIME_CALC / 1000;
        if (nav.turnPlanCheckPhase >= TURN_PLAN_CHECK_PERIOD) {
            nav.turnPlanCheckPhase = 0;
        }
        //#434: a leg change is measured against the DTK the previous calculation showed
        const previousDtk = nav.desiredTrack;
        this.legChange = false;
        this.legStarted = false;
        nav.legChangeDtkDelta = null;
        this.updatePosition();
        nav.xtkSpeed = 0; //#643: every calculation that ends early has none
        nav.steeringTurn = null; //#702: nor a turn
        if (nav.isSelfTestActive) {
            //The fixed values are magnetic, by the variation the outputs write them with (setOutput)
            const selfTestMagvar = this.magvar.getNavigationMagvar();
            nav.xtkToActive = SELF_TEST_XTK;
            nav.steeringPath = null;
            nav.distToActive = 34.5;
            nav.desiredTrack = this.magvar.magToTrue(315, selfTestMagvar);
            nav.eteToActive = null;
            nav.distToDest = null;
            nav.eteToDest = null;
            nav.bearingToActive = this.magvar.magToTrue(130, selfTestMagvar);
            nav.bearingAtActive = nav.bearingToActive;
            nav.bearingForAP = this.magvar.magToTrue(130, selfTestMagvar);
            nav.toFrom = FROM;
            nav.waypointAlert = true;
            nav.activeWaypoint.clearTurnStack();
            this.setOutput();
            return;
        } else if (!this.sensors.in.gps.isValid() || nav.integrityFlag) {
            //#453, KLN 90B 6-20: the integrity flag of APR flags the navigation as a lost fix does; the position stays valid
            this.setFlag();
            this.setOutput();
            return;
        }

        this.endTurnAtLimit();

        const leg = this.updateActiveLeg(false);
        if (leg === null) {
            this.setOutput();
            return;
        }
        const {toLeg, fromLeg, legPath} = leg;

        //The distance flown in one calculation tick
        const tickDistance = this.sensors.in.gps.groundspeed / HOURS_TO_SECONDS / 1000 * TICK_TIME_CALC;

        this.popEndedTurn(tickDistance);
        this.updateCourse(leg);

        //#407: what the decisions below may change, which then shows in this calculation
        const activeWaypoint = nav.activeWaypoint;
        const fromLegBefore = activeWaypoint.getFromLeg();
        const turnBefore = activeWaypoint.turnStack[activeWaypoint.turnStack.length - 1];
        let turnAhead: SteeringTurn | null = null; //#702: the turn at the active waypoint, while it has not started

        //waypoint sequencing
        if (this.modeController.isObsModeActive()) {
            //KLN 90B 5-35: no sequencing in OBS mode; the alert as for a waypoint without a turn (#147, checked in the KLN 89
            //trainer, 2026-10-14)
            nav.waypointAlert = this.sensors.in.gps.groundspeed > 2 && this.isAlertWithoutTurn(leg, this.alertTime());
        } else if (this.sensors.in.gps.groundspeed > 2) {
            TO_GEOPOINT_CACHE.set(toLeg.wpt);
            const followingLeg = activeWaypoint.getFollowingLeg();

            if (followingLeg !== null
                && toLeg.flyOver !== true
                && !TO_GEOPOINT_CACHE.equals(followingLeg.wpt))  //Based on the KLN 89 trainer, it will overfly the waypoint, if it is duplicated
            {
                const fromDtk = fromLeg.path.bearingAt(fromLeg.path.closest(toLeg.wpt, VEC3_CACHE)); //Important for DME arcs, we need the DTK at the end of the arc, not the current one. Also helps for very long GC legs

                let nextDtk: number;
                let nextPath: GeoCircle;
                if (toLeg.arcData === undefined) {
                    nextPath = GeoCircle.createGreatCircle(toLeg.wpt, followingLeg.wpt);
                    nextDtk = nextPath.bearingAt(toLeg.wpt);
                } else {
                    nextPath = toLeg.arcData.circle;
                    nextDtk = toLeg.arcData.circle.bearingAt(toLeg.arcData.entryPoint); //The waypoint itself can lie off the circle (#603)
                }
                const turnAngle = Math.abs(NavMath.diffAngle(fromDtk, nextDtk));
                //#605: a turn onto or off a DME arc is flown on a circle of its own, while the aircraft can fly it. Its own angle
                //decides whether it is anticipated at all, whatever the ground speed (checked in the KLN 89 trainer, 2026-12-26)
                const arcTurnHere = this.arcTurnAt(fromLeg, toLeg, fromDtk, nextDtk);
                const anticipated = (arcTurnHere?.turnAngle ?? turnAngle) <= MAX_ANTICIPATED_TURN_ANGLE + TURN_ANGLE_MARGIN;
                const ownArcTurn = arcTurnHere !== null && anticipated && this.bankForRadius(arcTurnHere.radius) <= MAX_BANK_ANGLE ? arcTurnHere : null;
                const turnDirection = NavMath.getTurnDirection(fromDtk, nextDtk);
                //#605: the bisector of a turn at a DME arc goes through the corner of its circle
                const bisectorAt = (arcTurn: ArcTurn | null): TurnBisector => arcTurn === null
                    ? {wpt: new GeoPoint(toLeg.wpt.lat, toLeg.wpt.lon), inboundDtk: fromDtk, nextDtk: nextDtk}
                    : {wpt: arcTurn.corner, inboundDtk: arcTurn.inboundDtk, nextDtk: arcTurn.nextDtk};
                //#404, #612: the lead is capped at 60 s of ground speed and half the shorter leg, and a capped turn is flown on
                //the tighter circle tangent to both legs (checked in the KLN 89 trainer, 2026-10-20)
                const {lead, radius: turnRadius} = ownArcTurn === null
                    ? turnLead(this.sensors.in.gps.groundspeed, turnAngle, legLength(fromLeg.wpt, fromLeg.path, toLeg.wpt), legLength(toLeg.wpt, nextPath, followingLeg.wpt))
                    : {lead: alongTrackDistance(legPath, toLeg.wpt, ownArcTurn.startOfTurn), radius: ownArcTurn.radius};
                //The roll-in on top of the lead is a deliberate departure from the trainer, which adds none: the unit
                //calculates at 1 Hz and can start a turn up to a second late, and the sim's autopilot and aircraft need
                //time to roll in. Users reported overshoots before it was added, and the default autopilot follows the GPS
                //SimVars, so the displayed and the commanded turn start cannot be split. In the sim flights of 2026-11-02
                //(docs/sim-flight-record.md) the Turbine Duke's default autopilot banked 27° against the planned 20° and
                //rolled out 220 to 310 m inside the next leg at 130 kt with the roll-in, 15 to 67 m without it; a model of
                //an autopilot that flies the planned bank ends about 40 m outside with it and about 300 m outside without
                //it. aircraftTurns.test.ts holds the Duke's turns
                //
                //#605: none for the circle of a turn at a DME arc (the maintainer, 2026-12-26). It is wide and needs little bank, so
                //an autopilot ends up inside it and not outside, and the turn starts where the trainer starts it
                const rollIn = ownArcTurn === null
                    ? distanceToAchieveBankAngleChange(plannedBank(this.sensors.in.gps.groundspeed, turnAngle), this.sensors.in.gps.groundspeed) : 0;
                const turnPoint = lead + rollIn;
                //The turn starts at an along-track distance, measured along the inbound leg: on course it is the straight
                //distance, off course it is not (checked in the KLN 89 trainer, 2026-10-20)
                const along = alongTrackDistance(legPath, toLeg.wpt, this.sensors.in.gps.coords);
                //#591: before the start of an arc (the leg was activated there, or a large turn leads onto it) more than 180
                //degrees can lie ahead as well, also of a shorter arc, and the along-track distance is negative although the
                //end fix has not been reached. Nothing of the end fix is due there, neither its turn nor its sequencing: the
                //aircraft flies on to the arc (the design's call, no trainer check)
                const arcNotReached = !legPath.isGreatCircle() && along < 0
                    && isBeforeStartOfArc(legPath, fromLeg.wpt, toLeg.wpt, this.sensors.in.gps.coords);
                //#444: a turn of more than MAX_ANTICIPATED_TURN_ANGLE is not anticipated (checked in the KLN 89 trainer,
                //2026-10-29). It is flown over as without turn anticipation (KLN 90B 4-9): no turn plan, no turn at the
                //lead or the abeam line, no sequencing at the inside bisector, the DTK on the inbound leg up to the
                //waypoint, which is sequenced at its abeam line, and the alert of WPT_ALERT_WITHOUT_TURN_ANTI
                //before it, although turn anticipation is on: the trainer's alert started 36 to 39 s before the
                //waypoint and ended with the sequencing
                if (!anticipated) {
                    this.tickWithoutTurn(leg, WPT_ALERT_WITHOUT_TURN_ANTI, false);
                } else if (!this.turnAnticipation.get()) {
                    this.updateTurnPlan(); //No lead, also in the first calculations after it is switched on again (#614)
                    const bisector = bisectorAt(arcTurnHere);
                    //#616: without turn anticipation no turn is flown, but the bisector of the turn counts beside the abeam line, so on the inside
                    //of a turn the waypoint is sequenced before it (KLN 90B 4-9; flown in the KLN 89 trainer 1.5 NM inside turns off a
                    //straight leg and off a DME arc, 2026-12-26, docs/kln89-trainer-record.md). At an arc the line goes through the corner
                    //of the turn there whatever the ground speed, since no circle has to be flown. Not on a Direct To, where the abeam
                    //line alone counts (flown 1.5 NM inside in the trainer, 2026-12-26).
                    //Without a turn nothing holds the bisector back (#621), so a long arc or a short leg after a sharp turn can be sequenced
                    //right after it became active, also on course. The real unit does that: it dropped an arc of 170 degrees one second after
                    //turns of 90 and of 120 degrees onto it, and flew one of 120 degrees (2026-12-26, report-on-course.md, section 2)
                    this.tickWithoutTurn(leg, this.alertTime(), !activeWaypoint.isDctNavigation() && this.isPastBisector(bisector, legPath));
                } else {
                    this.updateTurnPlan();
                    //#614: with more cross track than a turn may have, the turn would end where it starts. So none is started: the
                    //waypoint is sequenced there, on course at the lead (flown at 4.5 NM in the KLN 89 trainer, 2026-12-26) and
                    //otherwise at the abeam line. Without a turn there is no roll-in either
                    const beyondLimit = this.isBeyondTurnLimit(legPath);
                    const start = beyondLimit ? lead : turnPoint;
                    let passed = false;

                    //We have reached the start of the turn but not the waypoint yet. XTK will now follow a curved path and DTK will indicate the next path
                    //#404: also when the leg became active with the aircraft already inside the lead (a Direct To, a short
                    //leg): the turn is started at once and flown, the waypoint is not skipped (checked in the KLN 89 trainer,
                    //2026-10-20; this replaces the skip of #76)
                    //#375: the waypoint's own turn is started once. A turn that ended while the waypoint is still active is
                    //not started again, which flipped the DTK between the legs every tick
                    //The waypoint's own turn supersedes a turn left over from the previous waypoint once its turn point is
                    //reached by the plan: the leftover entries are dropped (ActiveWaypoint.startOwnTurn). Waiting for the
                    //leftover to end delayed the turn, and the sequencing at the bisector that the turn arms, whenever the
                    //previous turn's lead reached past this turn point: on a leg shorter than that lead the waypoint was
                    //sequenced past it, its turn flown from behind. No trainer evidence; the final review of the waypoint
                    //sequencing, 2026-10-21
                    //#591: a DME arc with more than 180 degrees ahead is abandoned as without turn anticipation, where the
                    //abeam line sequences it: the end fix is sequenced at once. The unit cannot fly such an arc and dropped the end fix
                    //within seconds (checked in the KLN 89 trainer with 205 degrees ahead, 2026-12-15,
                    //docs/kln89-trainer-record.md; flying an arc: KLN 90B 6-16 to 6-18, KLN 89 5-22 to 5-25). The along-track
                    //distance is negative there, so the turn at the end fix would start at once
                    const arcAbandoned = !legPath.isGreatCircle()
                        && moreThanHalfCircleAhead(legPath, fromLeg.wpt, toLeg.wpt, this.sensors.in.gps.coords);
                    if (toLeg.fixType !== KLNFixType.MAP && !activeWaypoint.ownTurnStarted && !arcAbandoned && !arcNotReached) {
                        if (activeWaypoint.turnPlan === TurnPlan.AT_LEAD && !beyondLimit && turnAngle >= MIN_TURN_ANGLE) {
                            turnAhead = {radius: turnRadius, direction: turnDirection, toStart: along - lead, toEnd: Infinity};
                        }
                        const atLead = activeWaypoint.turnPlan === TurnPlan.AT_LEAD
                            && along <= start + tickDistance; //Distance is within the next tick, we rather start the turn a little too early than too late
                        //#591: on an arc the end fix must also have been reached along it. Off the circle the aircraft counts as past the abeam line
                        //from slightly less than 180 degrees ahead on (179.86 at 47 degrees of latitude, 3.5 NM off), because the
                        //earth is round. At the end fix that can come a few meters before the end radial for the same reason,
                        //hence the distance of one calculation: the turn starts at the abeam line there, as at any waypoint
                        const atAbeam = activeWaypoint.turnPlan === TurnPlan.AT_ABEAM && this.pastAbeamLine
                            && (legPath.isGreatCircle() || along <= tickDistance)
                            //#624: on the inside of the turn, past the bisector already, it is sequenced there without a turn (below). The turn of no
                            //size is one of the outside: its XTK would jump to the other side
                            && !(nav.xtkToActive! * (turnDirection === "right" ? 1 : -1) > ON_WAYPOINT_NM && this.isPastBisector(bisectorAt(ownArcTurn), legPath));
                        if (beyondLimit) {
                            passed = atLead || atAbeam;
                        } else if (atLead) {
                            const fromPath = new GeoCircle(fromLeg.path.center, fromLeg.path.radius);

                            //KLN 90B 4-8 We save information on how this turn was calculated
                            const startOfTurn = ownArcTurn?.startOfTurn ?? new GeoPoint(toLeg.wpt.lat, toLeg.wpt.lon)
                                .offset(NavMath.reciprocateHeading(fromDtk), UnitType.NMILE.convertTo(lead, UnitType.GA_RADIAN));

                            const turnCircle = this.calculateTurnCircle(turnRadius, startOfTurn, ownArcTurn?.inboundDtk ?? fromDtk, turnDirection);
                            const endOfTurn = ownArcTurn?.endOfTurn ?? new GeoPoint(toLeg.wpt.lat, toLeg.wpt.lon)
                                .offset(nextDtk, UnitType.NMILE.convertTo(lead, UnitType.GA_RADIAN));
                            const turnBisector = bisectorAt(ownArcTurn);
                            const fixedDtk = ownArcTurn !== null && toLeg.arcData !== undefined ? ownArcTurn.nextDtk : null;
                            //Since we add a few seconds before the turn to reach the desired bank angle, we need to keep the old path for a short moment
                            this.lastTurnStackDistance = UnitType.GA_RADIAN.convertTo(this.sensors.in.gps.coords.distance(startOfTurn), UnitType.NMILE);
                            activeWaypoint.startOwnTurn(
                                new TurnStackEntry(turnCircle, endOfTurn, nextPath, turnBisector, null, fixedDtk),
                                new TurnStackEntry(fromPath, startOfTurn, nextPath, undefined, null, fixedDtk));
                            this.legChange = true; //KLN 90B 4-8: the DTK switches to the next leg with the turn (#434)
                            console.log("turn: moving to next wpt", toLeg.wpt, activeWaypoint.getActiveWpt(), along, turnPoint);
                        } else if (atAbeam) {
                            //The abeam turn reproduces the real unit: on the abeam plan the turn starts at the abeam line as a
                            //turn of no size at the waypoint, XTK is the distance to the waypoint with the sign of the side the
                            //turn goes to, and DTK is the next leg's, until the bisector (line 2 equal to the distance for 35 to
                            //115 s, checked in the KLN 89 trainer, 2026-10-20). It happens when a waypoint is passed off
                            //course, in practice when hand flying, and at 50 kt and below (#611); a default autopilot coupled at that moment steers
                            //back toward the waypoint until the turn ends. Roll steering steers on the next leg at once
                            //(TurnStackEntry.abeamTurn)
                            activeWaypoint.startOwnTurn(TurnStackEntry.abeamTurn(toLeg.wpt, nextPath, turnDirection));
                            this.legChange = true; //The DTK is the next leg's from the abeam line (#434)
                            console.log("abeam turn: moving to next wpt", toLeg.wpt, activeWaypoint.getActiveWpt());
                        }
                    }

                    nav.waypointAlert = this.isAlertWithTurn(legPath, along, start, turnAngle < MIN_TURN_ANGLE ? Infinity : turnRadius); //Arrow flashes until end of turn and the light remains on until end of turn: https://youtu.be/S1lt2W95bLA?si=C45kt8pik15Iodoy&t=2245

                    //#375: sequenced where the aircraft crosses the bisector of the turn, the line through the waypoint that
                    //halves the angle between the legs: on course the middle of the turn, for a big turn well before the
                    //waypoint (3.2 NM for 171° at 239 kt, checked in the KLN 89 trainer, 2026-10-20). #443: on every plan,
                    //also before the turn has started: on the inside of a turn the aircraft crosses the bisector before
                    //the turn point, and is sequenced there with no turn and no alert, on the abeam plan and on the turn
                    //plan alike (checked in the KLN 89 trainer, 2026-10-29, passes I3'a, I3'b and I3'c of the inside check).
                    //With a lead on course, and on the outside of a turn, the turn starts before the bisector is reached, so nothing
                    //changes there. The test is a state, not a crossing, so an aircraft already past the line sequences
                    //at once. It does not read the waypoint alert: a turn still on the stack from the previous waypoint
                    //keeps the alert on, and the abeam test that read it sequenced a waypoint 13 NM away.
                    //#591: the line meets the circle of a DME arc a second time, 180 degrees less the turn before the end fix
                    //for a turn toward the VOR, and with more of the arc ahead the aircraft is past the line. On an arc the
                    //line therefore counts only while the aircraft also crosses it forward (read in the KLN 89 trainer's
                    //program, which kept the end fix with up to 155 degrees ahead, 2026-12-15,
                    //docs/kln89-trainer-record.md; the turn off an arc: KLN 90B 6-18, KLN 89 5-25). With more than 180
                    //degrees ahead the end fix is sequenced whatever the bisector says (arcAbandoned)
                    //#621: neither counts while the turn onto this leg is still flown: right after a sharp turn onto a long arc has
                    //passed its middle the aircraft can be past the line of the end fix and fly nearly the course of the leg before, which
                    //crosses it forward. The real unit does not look at the next waypoint before a turn has ended (flown in the KLN 89
                    //trainer with turns of 120 to 140 degrees onto arcs of 160 and 170, 2026-12-26, docs/kln89-trainer-record.md)
                    const turnOntoLegFlown = activeWaypoint.turnStack.length > 0 && !activeWaypoint.ownTurnStarted;
                    //#605: a turn that has started keeps its own bisector, whatever the ground speed is by then
                    const bisector: TurnBisector = (activeWaypoint.ownTurnStarted ? activeWaypoint.turnStack.find(entry => entry.turnBisector !== undefined)?.turnBisector : undefined)
                        ?? bisectorAt(ownArcTurn);
                    if (toLeg.fixType !== KLNFixType.MAP //don't move missed approach waypoint!
                        && !arcNotReached
                        && (passed || !turnOntoLegFlown && (arcAbandoned || this.isPastBisector(bisector, legPath)))) {
                        this.sequenceToNextWaypoint();
                        console.log("moving to next wpt", toLeg.wpt, activeWaypoint.getActiveWpt());
                    }
                }

            } else {
                //#613: a fly-over has the alert of a waypoint without turn anticipation with it on too (KLN 90B 4-9, KLN 89 4-10;
                //checked in the KLN 89 trainer, 2026-12-26), also as the last waypoint (the design's call: the trainer's program flies
                //every fly-over so, but none was flown as the last one)
                this.tickWithoutTurn(leg, toLeg.flyOver === true ? WPT_ALERT_WITHOUT_TURN_ANTI : this.alertTime(), false);
            }
        } else {
            nav.waypointAlert = false;
        }

        //#623: in the first calculation of a leg the alert is off, also where the one of its waypoint is already due, so on short legs it pauses
        //for a second, on the pages and on the light alike. The real unit does that (flown in the KLN 89 trainer with
        //turns of 0, 5 and 30 degrees, with and without turn anticipation and at fly-overs, 2026-12-28, docs/kln89-trainer-record.md;
        //KLN 90B 4-8, 4-9, KLN 89 4-9, 4-10). Also when the waypoint's own turn has just started above: the trainer always has the pause
        //between two turns. There is none where that turn replaced the one onto the leg before its end, which only our roll-in brings about
        if (this.legStarted) {
            nav.waypointAlert = false;
        }

        //#407: a turn start or a sequencing shows its new leg in the calculation that made it: ident, distance, bearing,
        //ETE, DTK, XTK and TO/FROM, on the pages and in every output alike (checked in the KLN 89 trainer, 2026-10-27,
        //docs/kln89-trainer-record.md: no lag at any turn start or sequencing, also with turn anticipation off, run a12).
        //The decisions above read the values of the leg as it was, so the values are computed again after them, and only
        //when they changed the active leg or the turn in use. The end-of-turn pop is not run again
        let shown = leg;
        if (activeWaypoint.getFromLeg() !== fromLegBefore || activeWaypoint.turnStack[activeWaypoint.turnStack.length - 1] !== turnBefore) {
            turnAhead = null; //A turn that has started is on the stack; the one at the next waypoint is worked out in the next calculation
            const after = this.updateActiveLeg(true);
            if (after === null) {
                this.setLegChangeDtkDelta(previousDtk);
                this.setOutput();
                return;
            }
            this.updateCourse(after);
            shown = after;
        }

        //#373, #100: the path roll steering follows, taken after the sequencing of this tick (which may have changed the
        //leg), so that a turn pushed in this tick is steered in this tick
        nav.steeringPath = this.steeringPath(shown.legPath);
        nav.steeringTurn = this.steeringTurn(turnAhead);

        this.updateOnCourse(shown.legPath);
        if (!nav.isPositionHeld) {
            this.updateXtkSpeed(shown.legPath);
        }

        this.setLegChangeDtkDelta(previousDtk);
        this.setOutput();
    }

    /** #643: after the ticks stopped, the first second carries nothing old and writes nothing over the null state of the outputs */
    public onTicksStopped(): void {
        this.navState.xtkSpeed = 0;
        this.navState.xtkAwaitsCalculation = true;
    }

    /**
     * Resolves the active leg and writes its distance, bearing and ETE values (KLN 90B 6-18: always the direct distance, even for
     * arcs). Without an active leg it activates FPL 0, and without one there either it flags the values. A leg of no
     * length (FROM and TO the same waypoint) is sequenced past at once, onto the leg after it. The last one keeps the
     * course of the leg before it (#120), and without a leg before only distance, bearing and ETE remain
     * @param afterDecisions true for the pass after the turn and sequencing decisions of the calculation (#407)
     * @returns the active leg, or null when the values were flagged or no leg before one of no length gives a course
     */
    private updateActiveLeg(afterDecisions: boolean): ActiveLeg | null {
        const nav = this.navState;
        const activeWaypoint = nav.activeWaypoint;
        let toLeg = activeWaypoint.getActiveLeg();

        if (toLeg === null) {
            toLeg = activeWaypoint.activateFpl0();
            if (toLeg !== null && this.modeController.isObsModeActive()) {
                //#537: OBS mode without an active waypoint, or after a power-on that dropped the Direct To (#422), and FPL 0
                //has a leg: its TO waypoint is active in OBS mode with the course of the leg at it (checked in the KLN 89
                //trainer, 2026-11-25; KLN 90B 5-34 item 2). Laying the course makes a new from leg, which is read below
                this.modeController.layObsCourseOnActiveLeg();
            }
        }

        if (toLeg === null) {
            this.setFlag();
            return null;
        }

        let fromLeg = activeWaypoint.getFromLeg()!;
        let legPath: GeoCircle | null = fromLeg.path;
        while (!this.modeController.isObsModeActive() && isNaN(fromLeg.path.center[0])) { //Happens when FROM and TO are the same waypoint
            const idx = activeWaypoint.getActiveFplIdx();
            activeWaypoint.sequenceToNextWaypoint();
            if (activeWaypoint.getActiveFplIdx() === idx) {
                //#120: the last leg has no length. The unit keeps navigating on the course of the leg before it (checked
                //in the KLN 89 trainer, 2026-10-14); without a leg before, only distance, bearing and ETE remain
                legPath = this.getIncomingPath(idx);
                break;
            }
            console.warn("invalid path, sequencing to the next waypoint", fromLeg);
            if (afterDecisions) {
                //#434, #407: the leg change of this calculation onto a duplicated waypoint (KLN 90B 4-9) goes on past the leg of
                //no length, and its DTK is the one of the leg after it. In the first pass the active leg was changed
                //between two calculations, by a Direct To, an activation, an FPL 0 edit or a switch to LEG, which is no
                //leg change (the design's call, not flown in the trainer). A defensive duplicate of the mark that
                //sequenceToNextWaypoint sets: a skip here always follows a sequencing without an own turn (an own turn
                //is never started toward a copy of the waypoint), which has set the flag already; the line stays
                //so that the leg change is marked here too should that ever change
                this.legChange = true;
                this.updateTurnPlan(); //As at every sequencing (sequenceToNextWaypoint, #614)
            }
            toLeg = activeWaypoint.getActiveLeg()!;
            fromLeg = activeWaypoint.getFromLeg()!;
            legPath = fromLeg.path;
        }

        //KLN 90B 6-18 Always direct distance, even for arcs
        nav.distToActive = UnitType.GA_RADIAN.convertTo(this.sensors.in.gps.coords.distance(toLeg.wpt), UnitType.NMILE);

        const futureLegs = activeWaypoint.getFutureLegs();
        nav.distToDest = calcDistToDestination(nav, futureLegs);

        //#426: with the aircraft on the waypoint there is no bearing to it. It is null, as any missing value, so the
        //displays show dashes (KLN 90B 3-31) and the outputs write their null value. The course at the waypoint is null there too
        nav.bearingToActive = bearingBetween(this.sensors.in.gps.coords, toLeg.wpt);
        nav.bearingAtActive = courseAtWaypoint(this.sensors.in.gps.coords, toLeg.wpt);

        //ETE
        if (this.sensors.in.gps.groundspeed > 2) {
            nav.eteToActive = nav.distToActive / this.sensors.in.gps.groundspeed * HOURS_TO_SECONDS;
            nav.eteToDest = nav.distToDest !== null ? nav.distToDest / this.sensors.in.gps.groundspeed * HOURS_TO_SECONDS : null; //#393: 0 is a value
        } else {
            nav.eteToActive = null;
            nav.eteToDest = null;
            nav.waypointAlert = false;
        }

        if (legPath === null) {
            nav.xtkToActive = null;
            nav.steeringPath = null;
            nav.desiredTrack = null;
            nav.toFrom = null;
            nav.bearingForAP = nav.bearingToActive;
            nav.waypointAlert = false;
            return null;
        }

        return {toLeg, fromLeg, legPath};
    }

    /**
     * Pops the entry on top of the turn stack once the aircraft is past its end, so that XTK and DTK follow the next
     * entry or the leg again. Run once per calculation, before the course values, and not in the pass after the decisions
     * (#407), so an entry pushed by the decisions cannot end in the calculation that pushed it. The abeam turn ends only
     * after its waypoint was sequenced, by isPastEndOfRunOut (#406)
     * @param tickDistance the distance flown in one calculation tick
     */
    private popEndedTurn(tickDistance: NauticalMiles): void {
        const activeWaypoint = this.navState.activeWaypoint;
        if (activeWaypoint.turnStack.length === 0) {
            return;
        }
        const turnStackEntry = activeWaypoint.turnStack[activeWaypoint.turnStack.length - 1];
        const distFromCurrent = UnitType.GA_RADIAN.convertTo(this.sensors.in.gps.coords.distance(turnStackEntry.switchPoint), UnitType.NMILE);
        if (turnStackEntry.abeamTurnSign !== null ? !activeWaypoint.ownTurnStarted && this.isPastEndOfRunOut(turnStackEntry)
            : (turnStackEntry.turnBisector !== undefined ? this.isPastEndOfTurn(turnStackEntry, turnStackEntry.turnBisector, tickDistance)
            : distFromCurrent <= tickDistance || distFromCurrent > this.lastTurnStackDistance!)) {
            console.debug("Reached end of turn", distFromCurrent, this.lastTurnStackDistance, activeWaypoint.turnStack);
            //We have reached the end of the turn, XTK will now use the normal leg again
            activeWaypoint.turnStack.pop();
            const nextEntry = activeWaypoint.turnStack[activeWaypoint.turnStack.length - 1];
            if (nextEntry) {
                this.lastTurnStackDistance = UnitType.GA_RADIAN.convertTo(this.sensors.in.gps.coords.distance(nextEntry.switchPoint), UnitType.NMILE);
            } else {
                this.lastTurnStackDistance = null;
                activeWaypoint.onTurnEnded();
                this.legStarted = true;
            }
        } else {
            this.lastTurnStackDistance = distFromCurrent;
        }
    }

    /**
     * Writes XTK, DTK, the bearing for the autopilot and TO/FROM of the active leg, or of the turn on top of the turn
     * stack (KLN 90B 4-8)
     * @param leg the active leg as updateActiveLeg resolved it
     */
    private updateCourse(leg: ActiveLeg): void {
        const nav = this.navState;
        const turnStack = nav.activeWaypoint.turnStack;
        const legPath = leg.legPath;

        //XTK
        if (turnStack.length > 0) {
            //KLN 90B 4-8 XTK will be based on a smooth turn
            const turnStackEntry = turnStack[turnStack.length - 1];
            //#624: an abeam turn is measured to its own waypoint, which is no longer the active one in the run-out
            nav.xtkToActive = turnStackEntry.abeamTurnSign !== null
                ? turnStackEntry.abeamTurnSign * UnitType.GA_RADIAN.convertTo(this.sensors.in.gps.coords.distance(turnStackEntry.switchPoint), UnitType.NMILE)
                : UnitType.GA_RADIAN.convertTo(turnStackEntry.path.distance(this.sensors.in.gps.coords), UnitType.NMILE);
        } else {
            nav.xtkToActive = UnitType.GA_RADIAN.convertTo(legPath.distance(this.sensors.in.gps.coords), UnitType.NMILE);
        }

        //DTK
        let dtk: Degrees;
        if (this.modeController.isObsModeActive()) {
            nav.desiredTrack = null;
            nav.bearingForAP = nav.bearingToActive;
            dtk = this.modeController.getObsTrue();
        } else {
            //XTK will be switched to the next XTK right at the start of the turn, even if the active waypoint has not been switched yet
            const pathForDtk = turnStack.length > 0 ? turnStack[turnStack.length - 1].pathForDtk : legPath;

            //#433: on the VOR of the DME arc the DTK at the end of the arc
            dtk = (turnStack.length > 0 ? turnStack[turnStack.length - 1].fixedDtk : null)
                ?? dtkAtClosest(pathForDtk, this.sensors.in.gps.coords) ?? pathForDtk.bearingAt(pathForDtk.closest(leg.toLeg.wpt, VEC3_CACHE));
            nav.desiredTrack = dtk;

            if (legPath.isGreatCircle()) {
                nav.bearingForAP = nav.bearingToActive;
            } else {
                //The autopilot does not play well with DME arcs, when DTK and bearing to does not match.
                nav.bearingForAP = dtk;
            }
        }

        //#426: on the waypoint the aircraft is on the line, which counts as not past it
        this.pastAbeamLine = nav.bearingToActive !== null && Math.abs(NavMath.diffAngle(nav.bearingToActive, dtk)) > 90;
        //#705: FROM only behind a waypoint that has no next leg: the last one, the MAP, a Direct To outside FPL 0, or in OBS mode. At every other one
        //it stays on TO until the sequencing, also in a turn, where the DTK is the next leg's already (read in the KLN 89 trainer's program and
        //flown, 2026-12-30 and 2027-01-01, docs/kln89-trainer-record.md; the KLN 90B has no evidence of its own)
        const hasNextLeg = !this.modeController.isObsModeActive() && leg.toLeg.fixType !== KLNFixType.MAP
            && nav.activeWaypoint.getFollowingLeg() !== null;
        nav.toFrom = this.pastAbeamLine && !hasNextLeg ? FROM : TO;
    }

    /**
     * #434: marks a leg change of this calculation (legChange) with how far the DTK moved against the one the previous
     * calculation showed. The course messages post at once at a leg change (KLN 90B 4-8, B-1). A Direct To, an activation or an
     * FPL 0 edit between two calculations sets no legChange, so it marks nothing
     * @param previousDtk the DTK of the previous calculation
     */
    private setLegChangeDtkDelta(previousDtk: Degrees | null): void {
        const nav = this.navState;
        nav.legChangeDtkDelta = this.legChange && previousDtk !== null && nav.desiredTrack !== null
            ? Math.abs(NavMath.diffAngle(previousDtk, nav.desiredTrack)) : null;
    }

    /**
     * The path roll steering follows: the one the cross track is measured to, the leg, in the roll-in still the inbound leg, or the turn's
     * circle (#702, the program of the KLN 89 trainer, 2026-12-29; the bank of the turn does not wait for the circle, steeringTurn). Two exceptions
     * are the design's call (docs/superpowers/specs/2026-10-19-roll-steering-design.md, section 4A). More than one radius from the circle
     * the turn is no path to follow: beyond its center the closest point lies on the far side, where the circle runs
     * backward, and farther outside the circle steering back to it is a detour. The aircraft then steers on the next leg
     * (pathForDtk) until the turn ends. An abeam turn steers on the next leg from its start (TurnStackEntry.abeamTurn)
     */
    private steeringPath(legPath: GeoCircle): GeoCircle {
        const turnStack = this.navState.activeWaypoint.turnStack;
        if (turnStack.length === 0) {
            return legPath;
        }
        const turn = turnStack[0];
        if (Math.abs(turn.path.distance(this.sensors.in.gps.coords)) > FlightPathUtils.getTurnRadiusFromCircle(turn.path)) {
            turn.steerOnPathForDtk = true;
        }
        return turn.steerOnPathForDtk ? turn.pathForDtk : turnStack[turnStack.length - 1].path;
    }

    /**
     * #702: the turn whose bank roll steering adds. While a turn is flown it is that one, also when the next waypoint's is near. None where the
     * next leg is steered on (steeringPath): the bank of the circle would push the aircraft off that leg. Taken after steeringPath
     * @param ahead the anticipated turn at the active waypoint, null when it has none
     */
    private steeringTurn(ahead: SteeringTurn | null): SteeringTurn | null {
        const turnStack = this.navState.activeWaypoint.turnStack;
        if (turnStack.length === 0) {
            return ahead;
        }
        const {path, switchPoint, turnBisector, steerOnPathForDtk} = turnStack[0];
        if (steerOnPathForDtk || turnBisector === undefined) {
            return null;
        }
        const turnAngle = Math.abs(NavMath.diffAngle(turnBisector.inboundDtk, turnBisector.nextDtk));
        if (turnAngle < MIN_TURN_ANGLE) {
            return null;
        }
        const pos = this.sensors.in.gps.coords;
        const radius = UnitType.GA_RADIAN.convertTo(FlightPathUtils.getTurnRadiusFromCircle(path), UnitType.NMILE);
        let toStart: NauticalMiles;
        let toEnd = Infinity;
        if (turnStack.length > 1) {
            //The roll-in, which is ours
            const rollIn = turnStack[turnStack.length - 1];
            toStart = alongTrackDistance(rollIn.path, rollIn.switchPoint, pos);
        } else {
            const left = alongTurnToEnd(path, turnAngle, switchPoint, pos);
            toStart = left - UnitType.DEGREE.convertTo(turnAngle, UnitType.RADIAN) * radius;
            if (toStart <= 0) {
                toEnd = left;
            }
        }
        return {radius, direction: FlightPathUtils.getTurnDirectionFromCircle(path), toStart, toEnd};
    }

    /**
     * A waypoint without a turn to anticipate: the waypoint alert of isAlertWithoutTurn, and the sequencing
     * once the aircraft is past the waypoint's abeam line (KLN 90B 4-9) or past the bisector (#616). Not at the MAP
     * @param leg the active leg
     * @param alertTime how long before the waypoint the alert starts
     * @param pastBisector whether the aircraft is past the bisector of the turn; false where the abeam line alone counts, at a fly-over, a
     * turn of more than MAX_ANTICIPATED_TURN_ANGLE, on a Direct To and without a next leg
     */
    private tickWithoutTurn(leg: ActiveLeg, alertTime: Seconds, pastBisector: boolean): void {
        const nav = this.navState;
        const toLeg = leg.toLeg;
        nav.waypointAlert = this.isAlertWithoutTurn(leg, alertTime);
        if (toLeg.fixType !== KLNFixType.MAP && (this.pastAbeamLine || pastBisector)) {
            this.sequenceToNextWaypoint();
            console.log("moving to next wpt", toLeg.wpt, nav.activeWaypoint.getActiveWpt());
        }
    }

    /**
     * How long before the turn, the abeam line or the waypoint the alert starts: 15 s with turn anticipation on (#372), and 36 s with it off
     * (KLN 90B 4-9, KLN 89 4-10) or with more cross track than turnXtkLimit (#614). Not for a fly-over (#613) and a turn of more than
     * MAX_ANTICIPATED_TURN_ANGLE (#444), whose alerts take the 36 s whatever the setting
     * @param beyondLimit whether the cross track is above the limit, by default that of the path in use
     */
    private alertTime(beyondLimit = Math.abs(this.navState.xtkToActive ?? 0) > this.turnXtkLimit()): Seconds {
        return this.turnAnticipation.get() && !beyondLimit ? WPT_ALERT_WITH_TURN_ANTI : WPT_ALERT_WITHOUT_TURN_ANTI;
    }

    /**
     * The waypoint alert for a waypoint without a turn to anticipate, from alertTime before its abeam line. #622: it counts the closure along
     * the leg, in OBS mode along the OBS course, not the direct distance, so beside a straight leg it is as long as on it (flown in the KLN 89
     * trainer up to 2 NM beside the leg and the OBS course, 2026-12-26, docs/kln89-trainer-record.md; KLN 90B 4-9, KLN 89 4-10). On a DME
     * arc the distance counts along the arc itself, so inside it the alert is shorter and outside it longer. The 36 s with more cross
     * track than turnXtkLimit are read for OBS mode, not flown. It
     * ends once the waypoint is passed (#372). The turn onto the last leg is still being flown after the sequencing, so the
     * alert stays on until it ends (#156)
     * @param leg the active leg
     * @param alertTime how long before the waypoint the alert starts
     */
    private isAlertWithoutTurn(leg: ActiveLeg, alertTime: Seconds): boolean {
        return this.navState.activeWaypoint.turnStack.length > 0
            || this.isWithinTimeOfAlong(leg.legPath, alongTrackDistance(leg.legPath, leg.toLeg.wpt, this.sensors.in.gps.coords), alertTime);
    }

    /**
     * #614: decides whether the turn at the active waypoint has a lead (TurnPlan.AT_LEAD) or starts at the abeam line (TurnPlan.AT_ABEAM): it has one
     * while the unit is on course and fast enough (leadAllowed). Decided when it is open, which it is on a new leg, after an edit of FPL 0 and at the end of a turn
     * (ActiveWaypoint), and again at every tenth calculation, but not during a turn. So a change of the state acts up to ten
     * calculations later (read in the KLN 89 trainer's program and flown, 2026-12-26, docs/kln89-trainer-record.md; the design,
     * docs/superpowers/specs/2026-12-26-614-on-course-design.md, section 3.2). It explains what was fitted in October (#438, #439). The size
     * of the lead follows the ground speed in every calculation (the design's call; the trainer: every tenth)
     */
    private updateTurnPlan(): void {
        const activeWaypoint = this.navState.activeWaypoint;
        if (activeWaypoint.ownTurnStarted) {
            return;
        }
        if (activeWaypoint.turnPlan === null || (this.navState.turnPlanCheckPhase === 0 && activeWaypoint.turnStack.length === 0)) {
            activeWaypoint.turnPlan = this.leadAllowed() ? TurnPlan.AT_LEAD : TurnPlan.AT_ABEAM;
        }
    }

    /**
     * #614, #611: whether a turn is anticipated: with turn anticipation on, by the on-course state of the calculation before, and the ground speed
     * (the design's call: at a leg change the trainer takes its component along the leg just left)
     */
    private leadAllowed(): boolean {
        return this.turnAnticipation.get() && this.navState.onCourse && this.sensors.in.gps.groundspeed > MIN_LEAD_GROUNDSPEED;
    }

    /**
     * #614: works out the on-course state from the cross track this calculation shows and the course of the path it belongs to: the active leg, the
     * OBS course, the tangent of the turn's circle, or for a turn of no size the direction at a right angle to the waypoint. One state for
     * all legs, which a sequencing, a Direct To or an edit does not reset. Without a track or a cross track it is kept (the design's call)
     * @param legPath the path of the active leg
     */
    private updateOnCourse(legPath: GeoCircle): void {
        const nav = this.navState;
        const track = this.sensors.in.gps.getTrackTrueRespectingGroundspeed();
        const course = this.courseOfPath(legPath);
        if (track === null || course === null || nav.xtkToActive === null) {
            return;
        }
        nav.onCourse = Math.abs(nav.xtkToActive) < (nav.onCourse ? ON_COURSE_KEEP_XTK : ON_COURSE_GAIN_XTK)
            && Math.abs(NavMath.diffAngle(course, track)) < ON_COURSE_MAX_TRACK_ANGLE;
    }

    /**
     * #643: how fast the cross track changes, which FastNavigation carries it forward with: the ground speed across the course of the path it
     * is measured to (the KLN 89 trainer, 2026-12-29, docs/kln89-trainer-record.md). 0 without a track or a course
     * @param legPath the path of the active leg
     */
    private updateXtkSpeed(legPath: GeoCircle): void {
        const track = this.sensors.in.gps.getTrackTrueRespectingGroundspeed();
        const course = this.courseOfPath(legPath);
        if (track !== null && course !== null) {
            this.navState.xtkSpeed = this.sensors.in.gps.groundspeed / HOURS_TO_SECONDS * Math.sin(UnitType.DEGREE.convertTo(track - course, UnitType.RADIAN));
        }
    }

    /**
     * #643: remembers the position of this calculation, and whether it is the one of the calculation before: the receiver holds it while the
     * sim is paused, but keeps the ground speed and the track, and neither the needle nor the roll command (#702) must go on then (the design's
     * call). The first calculation of a pause still sees the movement up to it
     */
    private updatePosition(): void {
        const nav = this.navState;
        const pos = this.sensors.in.gps.coords;
        nav.isPositionHeld = pos.lat === nav.calculatedLat && pos.lon === nav.calculatedLon;
        nav.calculatedLat = pos.lat;
        nav.calculatedLon = pos.lon;
    }

    /**
     * The course of the path that the cross track is measured to, next to the aircraft; null where it has none
     * @param legPath the path of the active leg
     */
    private courseOfPath(legPath: GeoCircle): Degrees | null {
        const turnStack = this.navState.activeWaypoint.turnStack;
        const pos = this.sensors.in.gps.coords;
        if (turnStack.length === 0) {
            return dtkAtClosest(legPath, pos);
        }
        const entry = turnStack[turnStack.length - 1];
        if (entry.abeamTurnSign === null) {
            return dtkAtClosest(entry.path, pos);
        }
        //abeamTurnSign is -1 for a right turn, which goes clockwise around the waypoint
        const toWpt = bearingBetween(pos, entry.switchPoint);
        return toWpt === null ? null : toWpt + 90 * entry.abeamTurnSign;
    }

    /**
     * #614: the cross track above which a turn ends and none is started (TURN_MAX_XTK). In OBS mode, which has no turns, it only selects the time of
     * the alert; that an armed OBS mode has the one of en route is the design's call
     */
    private turnXtkLimit(): NauticalMiles {
        const mode = this.navState.navmode;
        return mode === NavMode.ARM_LEG || mode === NavMode.APR_LEG ? TURN_MAX_XTK_APPROACH : TURN_MAX_XTK;
    }

    /** #614: whether the aircraft is farther from the active leg than a turn may be from its path */
    private isBeyondTurnLimit(legPath: GeoCircle): boolean {
        return Math.abs(UnitType.GA_RADIAN.convertTo(legPath.distance(this.sensors.in.gps.coords), UnitType.NMILE)) > this.turnXtkLimit();
    }

    /**
     * #614: a turn ends at once when the cross track of the calculation before was above turnXtkLimit, or when turn anticipation was switched off
     * (read in the KLN 89 trainer's program and flown, 2026-12-26). The next leg is flown from this calculation on, so the waypoint of
     * the turn is sequenced if it was not yet
     */
    private endTurnAtLimit(): void {
        const activeWaypoint = this.navState.activeWaypoint;
        activeWaypoint.getActiveLeg(); //An edit of FPL 0 can drop the turn first
        if (activeWaypoint.turnStack.length === 0) {
            return;
        }
        if (!this.turnAnticipation.get() || Math.abs(this.navState.xtkToActive ?? 0) > this.turnXtkLimit()) {
            activeWaypoint.endTurn();
            this.lastTurnStackDistance = null;
            this.legStarted = true;
        }
    }

    /**
     * Sequences the active waypoint, and marks the sequencing as a leg change of this calculation (legChange, #434) when
     * no turn of the waypoint's own was started: the sequencing without a turn (KLN 90B 4-9). After an
     * own turn the DTK switched at the turn start, which was the leg change (KLN 90B 4-8), so the sequencing at the bisector is
     * none; when the turn started in this same calculation, that start has marked it already.
     * #614: the lead of the new leg follows the on-course state on the leg that was flown, before updateOnCourse meets the new one
     */
    private sequenceToNextWaypoint(): void {
        const activeWaypoint = this.navState.activeWaypoint;
        const withoutTurn = !activeWaypoint.ownTurnStarted;
        const idx = activeWaypoint.getActiveFplIdx();
        activeWaypoint.sequenceToNextWaypoint();
        if (activeWaypoint.getActiveFplIdx() !== idx) {
            this.updateTurnPlan();
            if (withoutTurn) {
                this.legChange = true;
                this.legStarted = true;
            }
        }
    }

    /**
     * Whether the aircraft is past the bisector of the turn at the active waypoint, and on a DME arc also crosses it forward (#591)
     * @param turn the bisector
     * @param legPath the path of the active leg
     */
    private isPastBisector(turn: TurnBisector, legPath: GeoCircle): boolean {
        return bisectorSide(turn.wpt, turn.inboundDtk, turn.nextDtk, this.sensors.in.gps.coords) >= 0
            && (legPath.isGreatCircle() || this.isCrossingBisectorForward(turn.inboundDtk, turn.nextDtk));
    }

    /**
     * #591: whether the aircraft crosses the bisector of the turn at the active waypoint forward
     * (SequencingGeometry.crossesBisectorForward). Without a track it does not
     * @param inboundDtk the DTK of the active leg at the active waypoint
     * @param nextDtk the DTK of the next leg there
     */
    private isCrossingBisectorForward(inboundDtk: Degrees, nextDtk: Degrees): boolean {
        const track = this.sensors.in.gps.getTrackTrueRespectingGroundspeed();
        return track !== null && crossesBisectorForward(inboundDtk, nextDtk, track);
    }

    /**
     * Whether the aircraft will reach a point ahead on the active leg within the time, at the closure rate along the leg
     * (closureAlong). False while the aircraft does not close on the point, and once it is past it. For the abeam line of the active waypoint (alongToPoint the
     * along-track distance to the waypoint): past it the waypoint is sequenced or the abeam turn is on the stack, but at the MAP
     * neither happens, and the alert would otherwise stay on through the whole missed approach (#157)
     * @param legPath the path of the active leg
     * @param alongToPoint the along-track distance to the point, negative past it
     * @param time
     */
    private isWithinTimeOfAlong(legPath: GeoCircle, alongToPoint: NauticalMiles, time: Seconds): boolean {
        const closure = this.closureAlong(legPath);
        return alongToPoint >= -ON_WAYPOINT_NM && closure > 0 && alongToPoint / closure * HOURS_TO_SECONDS <= time;
    }

    /**
     * The closure rate along the active leg: the ground speed times the cosine of the angle between the track and the leg. 0
     * without a track or a course of the leg, negative while the aircraft flies back along it
     * @param legPath the path of the active leg
     */
    private closureAlong(legPath: GeoCircle): Knots {
        const track = this.sensors.in.gps.getTrackTrueRespectingGroundspeed();
        const legDtk = dtkAtClosest(legPath, this.sensors.in.gps.coords);
        if (track === null || legDtk === null) {
            return 0;
        }
        return this.sensors.in.gps.groundspeed * Math.cos(UnitType.DEGREE.convertTo(NavMath.diffAngle(legDtk, track), UnitType.RADIAN));
    }

    /**
     * The waypoint alert of a waypoint with a turn to anticipate (KLN 90B 4-8). On the turn plan it starts
     * WPT_ALERT_WITH_TURN_ANTI and a second for each WPT_ALERT_BANK_RATE of the turn's bank (#613) before the turn point at the
     * closure rate along the leg, or once the aircraft is inside the turn point, and not with the plan, which is decided as
     * soon as the leg is active (#614; checked in the KLN 89 trainer, 2026-10-29 and 2026-12-26). The bank is the one of the
     * turn's circle at that closure, at most MAX_BANK_ANGLE. The trainer has no roll-in; here the time counts back from the
     * turn point with it, where the DTK changes (the design's call). It is a
     * condition of each calculation, so an edit of the next leg that moves the turn point farther away pauses it
     * (#408, the trainer's a3 and a4, 2026-10-27). It holds up to the abeam line of the waypoint: without a turn (at the
     * MAP, or when the aircraft turned away before the turn point) it ends once the waypoint is behind. On the abeam plan
     * it starts WPT_ALERT_WITH_TURN_ANTI before the abeam line, at the closure rate along the leg, and not while the aircraft
     * does not close on the line (checked in the KLN 89 trainer, 2026-10-20). With more cross track than turnXtkLimit both start at
     * WPT_ALERT_WITHOUT_TURN_ANTI (#614; flown at 2 NM in an armed approach, 2026-12-26). It stays on while a turn is flown, also a
     * turn of the previous waypoint (#156) or the run-out of its abeam turn (#406)
     * @param legPath the path of the active leg
     * @param along the along-track distance to the active waypoint
     * @param start the along-track distance to the active waypoint at which the turn of the turn plan starts
     * @param turnRadius the radius of that turn, Infinity for a next leg straight ahead, which needs no bank
     */
    private isAlertWithTurn(legPath: GeoCircle, along: NauticalMiles, start: NauticalMiles, turnRadius: NauticalMiles): boolean {
        const activeWaypoint = this.navState.activeWaypoint;
        if (activeWaypoint.turnStack.length > 0) {
            return true;
        }
        const alertTime = this.alertTime(this.isBeyondTurnLimit(legPath));
        if (activeWaypoint.turnPlan === TurnPlan.AT_LEAD) {
            const bank = Math.min(this.bankForRadius(turnRadius, this.closureAlong(legPath)), MAX_BANK_ANGLE);
            return !this.pastAbeamLine
                && (along <= start || this.isWithinTimeOfAlong(legPath, along - start, alertTime + bank / WPT_ALERT_BANK_RATE));
        }
        return activeWaypoint.turnPlan === TurnPlan.AT_ABEAM && this.isWithinTimeOfAlong(legPath, along, alertTime);
    }

    /**
     * #404: the turn circle ends once the aircraft is past its end point along the next leg (within the tick ahead), but
     * only past its midpoint: on the next leg's side of the turn's bisector and with the track within 90° of the next
     * leg. Near 180° the start of the turn lies barely before its end point along the next leg (lead · (1 + cos θ)), so
     * the end point alone would end the turn where it starts; short of 180° the aircraft is still on the inbound side of
     * the bisector there. At 180° the start is the end point and the bisector runs along both legs, so in the first
     * calculations of the circle the aircraft is at the end point, within the tick ahead, and not on the inbound side of
     * the bisector: only the track, still the inbound course and opposite the next leg, shows that the turn has not been
     * flown (turnLead.test.ts, the 180° turn). After that the aircraft moves away from the end point along the next leg
     * until the turn is nearly complete. A capped turn is tighter than the aircraft can fly, so the aircraft moves away
     * from the end point at first: the distance to it, which ends the roll-in, would end the turn as soon as it began.
     * Too much cross track ends it as well (endTurnAtLimit)
     * @param entry the turn circle
     * @param bisector its turnBisector
     * @param tickDistance the distance flown in one calculation tick
     */
    private isPastEndOfTurn(entry: TurnStackEntry, bisector: TurnBisector, tickDistance: NauticalMiles): boolean {
        const pos = this.sensors.in.gps.coords;
        const track = this.sensors.in.gps.getTrackTrueRespectingGroundspeed();
        if (track === null || bisectorSide(bisector.wpt, bisector.inboundDtk, bisector.nextDtk, pos) < 0) {
            return false;
        }
        const nextDtk = entry.pathForDtk.bearingAt(entry.pathForDtk.closest(pos, VEC3_CACHE));
        return Math.abs(NavMath.diffAngle(track, nextDtk)) < 90
            && alongTrackDistance(entry.pathForDtk, entry.switchPoint, pos) <= tickDistance;
    }

    /**
     * #406: an abeam turn whose waypoint was sequenced ends once the aircraft is past the abeam line of the old waypoint on the new leg
     * (read in the KLN 89 trainer's program, and flown to 0.02 NM past it, 2026-12-26; the runs R2, R6 and a10 of 2026-10-27, read from the
     * screen, ended 0.02 to 0.17 NM before it), the far end of the turn of no size. Not within the tick ahead, as a turn circle: after a sharp turn
     * at the waypoint a slow aircraft would be past it at once. A track angle, a cross track or a time
     * does not end it: an aircraft that does not progress along the new leg keeps the alert on (run a1), up to the limit that ends
     * every turn (endTurnAtLimit)
     * @param entry the abeam turn (TurnStackEntry.abeamTurn)
     */
    private isPastEndOfRunOut(entry: TurnStackEntry): boolean {
        return alongTrackDistance(entry.pathForDtk, entry.switchPoint, this.sensors.in.gps.coords) < 0;
    }

    /**
     * #120: the path of the FPL 0 leg that ends where the zero-length leg at idx starts, null if there is none or it has
     * no length either
     */
    private getIncomingPath(idx: number): GeoCircle | null {
        if (idx < 2) {
            return null;
        }
        const legs = this.navState.activeWaypoint.fpl0.getLegs();
        const from = legs[idx - 2];
        const to = legs[idx - 1];
        const path = from.arcData === undefined ? GeoCircle.createGreatCircle(from.wpt, to.wpt) : from.arcData.circle;
        return isNaN(path.center[0]) ? null : path;
    }

    /**
     * #605: the turn at the active waypoint on the unit's own circle for a turn between a DME arc and a straight leg
     * (SequencingGeometry.arcTurn), null for every other turn. tick uses it as long as the aircraft can fly it with
     * MAX_BANK_ANGLE. A faster aircraft gets the turn of straight legs, which grows with the ground speed: the real unit has no
     * such limit, and an aircraft overshoots there (the maintainer, 2026-12-26). Two arcs in a row get it too (the design's
     * call: the trainer's rule was only read)
     * @param fromLeg the start of the active leg
     * @param toLeg the active waypoint
     * @param fromDtk the course of the active leg at the waypoint
     * @param nextDtk the course of the next leg there
     */
    private arcTurnAt(fromLeg: FromLeg, toLeg: KLNFlightplanLeg, fromDtk: Degrees, nextDtk: Degrees): ArcTurn | null {
        const offArc = !fromLeg.path.isGreatCircle();
        const next = toLeg.arcData;
        if (offArc && next === undefined) {
            return arcTurn(fromLeg.path, legLength(fromLeg.wpt, fromLeg.path, toLeg.wpt), toLeg.wpt, nextDtk, 'off');
        } else if (!offArc && next !== undefined) {
            return arcTurn(next.circle, legLength(next.entryPoint, next.circle, next.endPoint), toLeg.wpt, fromDtk, 'onto');
        }
        return null;
    }

    /** The bank angle at which an aircraft flies a circle of this radius, by default at the ground speed */
    private bankForRadius(radius: NauticalMiles, speed: Knots = this.sensors.in.gps.groundspeed): Degrees {
        return NavMath.bankAngle(speed, UnitType.NMILE.convertTo(radius, UnitType.METER));
    }

    /**
     * KLN 90B 4-8 XTK calculations use a smooth path during turns. Here we calculate this path once we start the turn
     * @param turnRadius
     * @param startOfTurn
     * @param fromDtk
     * @param turnDir
     * @private
     */
    private calculateTurnCircle(turnRadius: number, startOfTurn: GeoPoint, fromDtk: number, turnDir: "left" | "right"): GeoCircle {
        //This is the point, where we ideally want to start the turn

        //This is the center point of the turn
        TO_GEOPOINT_CACHE.set(startOfTurn);
        const centerOfTurn = TO_GEOPOINT_CACHE.offset(NavMath.normalizeHeading(fromDtk + 90 * (turnDir === "right" ? 1 : -1)), UnitType.NMILE.convertTo(turnRadius, UnitType.GA_RADIAN));

        //This circle describes the entire turn
        const circleDescribingTurnTowardsLeg = GeoCircle.createFromPoint(centerOfTurn, UnitType.NMILE.convertTo(turnRadius, UnitType.GA_RADIAN));
        if (turnDir == "right") {
            circleDescribingTurnTowardsLeg.reverse();
        }

        return circleDescribingTurnTowardsLeg;
    }

    /**
     * Flags all variables
     * @private
     */
    private setFlag() {
        const nav = this.navState;
        nav.xtkToActive = null;
        nav.steeringPath = null;
        nav.distToActive = null;
        nav.distToDest = null;
        nav.desiredTrack = null;
        nav.eteToActive = null;
        nav.eteToDest = null;
        nav.bearingToActive = null;
        nav.bearingAtActive = null;
        nav.bearingForAP = null;
        nav.toFrom = null;
        nav.waypointAlert = false;
    }

    private setOutput() {
        const nav = this.navState;
        const magvar = this.magvar.getNavigationMagvar();
        //KLN 90B 3-4: the fixed course of the self-test goes out in OBS mode too, not the selected course (#604)
        const dtkTrue = nav.isSelfTestActive ? nav.desiredTrack : this.modeController.getDtkOrObsTrue();
        const obsOut = nav.isSelfTestActive ? this.magvar.trueToMag(nav.desiredTrack, magvar) : this.modeController.getDtkOrObsMagnetic();
        const track = this.sensors.in.gps.getTrackTrueRespectingGroundspeed();

        nav.xtkCarried = nav.xtkToActive; //#643: the fast task goes on from here
        nav.xtkAwaitsCalculation = nav.isSelfTestActive;

        this.sensors.out.setGpsOverriden();
        //The self-test sends fixed values, the scale too
        this.sensors.out.setXTK(nav.xtkToActive, nav.isSelfTestActive ? SELF_TEST_SCALE : nav.xtkScale);
        this.sensors.out.setToFrom(nav.toFrom);
        this.sensors.out.setObs(obsOut);
        //The GPS SimVars keep the frame of the navigation (getNavigationMagvar: the aircraft's unless a unit overrides
        //it), also in OBS mode (#371)
        this.sensors.out.setDesiredTrack(dtkTrue, track, magvar);
        this.sensors.out.setWpBearing(nav.bearingForAP, nav.bearingToActive, magvar);
        this.sensors.out.setDistance(nav.distToActive);
        this.sensors.out.setWPTETE(nav.eteToActive, this.eteToEta(nav.eteToActive));
        this.sensors.out.setDestETE(nav.eteToDest, this.eteToEta(nav.eteToDest));
        const gps = this.sensors.in.gps;
        //#453: GPS integrity fail (ARINC label 261 bit 24) is no fix, or no RAIM at the alert limit of the current phase.
        //Real time, without the debounce of the messages. The APR integrity flag does not set it. #460, #465: a bad range
        //RAIM detects for that limit (the faulty satellite, a spoofer's fake satellites) fails it too (Gps.rangeErrorDetected)
        const hal = halForMode(nav.navmode);
        const integrityFail = !gps.isValid() || raimStatus(gps.solution, hal) !== Raim.Available || gps.rangeErrorDetected(hal);
        this.sensors.out.setPos(gps.coords, gps.groundspeed, track, magvar, integrityFail);

        this.sensors.out.setWPIndex(nav.activeWaypoint.getActiveFplIdx(), nav.activeWaypoint.fpl0.getLegs().length);

        this.sensors.out.setPrevWpt(nav.activeWaypoint.getFromWpt());
        this.sensors.out.setNextWpt(nav.activeWaypoint.getActiveWpt());

        this.sensors.out.setMode(nav.navmode, nav.isSelfTestActive, !this.planeSettings.input.externalSwitches.legObsSwitchInstalled, nav.cdiScale.chosenStep);
        this.sensors.out.setAnnunTest(nav.isSelfTestActive);
    }

    /**
     * The arrival time in seconds since today's midnight UTC. Deliberately not wrapped at 86400: the SDK's GpsSynchronizer
     * writes GPS ETA and GPS WP ETA as the time to go plus E:ZULU TIME, so an arrival after midnight is more than a day
     * there too, and a reader that shows a time of day has to wrap it (#599)
     */
    private eteToEta(ete: Seconds | null): Seconds | null {
        if (ete === null) {
            return null;
        }

        return this.sensors.in.gps.timeZulu.getSecondsSinceMidnight() + ete;
    }
}
