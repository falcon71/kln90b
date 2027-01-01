import {EventBus, Facility, GeoCircle, UserSettingManager} from "@microsoft/msfs-sdk";
import {CoreUserSettingsTypes} from "../settings/CoreUserSettings";
import {Degrees, NauticalMiles, Seconds} from "./Units";
import {Flightplan, KLNFlightplanLeg} from "./flightplan/Flightplan";
import {ActiveWaypoint} from "./flightplan/ActiveWaypoint";
import {NavSensors} from "./navdata/NavSensors";
import {SustainedCondition} from "./SustainedCondition";
import {CdiScale} from "./navdata/CdiScale";
import type {AirspaceAlertMessage, InsideAirspaceMessage} from "./navdata/AirspaceAlert";

export const TO = true;
export const FROM = false;
export type ToFrom = boolean;

export const enum NavMode {
    ENR_LEG,
    ENR_OBS,
    ARM_LEG,
    ARM_OBS,
    APR_LEG

}

/**
 * The OBS modes (ENR-OBS and ARM-OBS), in which the unit flies a course to the active waypoint and not the plan
 */
export function isObsMode(mode: NavMode): boolean {
    return mode === NavMode.ENR_OBS || mode === NavMode.ARM_OBS;
}

/** The approach modes: approach arm, in an OBS mode too, and approach active */
export function isApproachMode(mode: NavMode): boolean {
    return mode === NavMode.ARM_LEG || mode === NavMode.ARM_OBS || mode === NavMode.APR_LEG;
}

/**
 * #702: the anticipated turn ahead of the aircraft or being flown (KLN 90B 4-8, KLN 89 4-9), for the bank a roll steering adds. It is the turn
 * NavCalculator flies, with the turn's own lead and circle. The roll-in in front of the lead is not part of it
 */
export interface SteeringTurn {
    readonly radius: NauticalMiles;
    readonly direction: 'left' | 'right';
    /** To the start of the turn, its lead: along the leg, and on the turn's circle along that. Negative once past it */
    readonly toStart: NauticalMiles;
    /** Along the turn's circle to its end, negative past it; Infinity before the start */
    readonly toEnd: NauticalMiles;
}

/**
 * #453, KLN 90B B-1: how long RAIM must be unavailable for the approach limit in APR before the navigation is flagged
 * (NavState.aprRaimLoss, ModeController). The page says only that the flag may follow some minutes later, without a figure; 2
 * minutes is the design's call, with low confidence (docs/superpowers/specs/2026-11-01-gps-signal-loss-design.md, 5.5). It is defined
 * here and not in ModeController, which re-exports it, because an import of ModeController here would be a cycle
 */
export const APR_RAIM_FLAG_DELAY = 120_000;

/**
 * The part of the navigation state the navigation engine reads and writes: NavCalculator, ModeController, the waypoint
 * alert and the distance to the destination. It holds the ActiveWaypoint, which the engine reads and drives through it,
 * and resets the ActiveWaypoint's turn stack at a power-on. The state only the KLN 90B's pages and
 * services read is in its NavPageState, which extends this class. The unit's volatile memory holds one object of it and
 * resets it in place at a power-on (resetForPowerOn), so every holder of the reference sees the reset.
 * **Every field needs an initializer** (`= null`, `= 0`, ...): the guard test of the KLN 90B's VolatileMemory finds the
 * fields as the own keys of the object.
 */
export class NavState {

    public isSelfTestActive: boolean = false;
    public activeWaypoint: ActiveWaypoint;
    public navmode: NavMode = NavMode.ENR_LEG;

    /** The cross track as the last calculation measured it, positive right of the course. Everything that decides reads this one */
    public xtkToActive: NauticalMiles | null = null;
    /**
     * #643: the cross track carried forward between two calculations by FastNavigation, for the needles and the outputs. Each calculation
     * sets it to xtkToActive
     */
    public xtkCarried: NauticalMiles | null = null;
    /** #643: how fast the cross track changes, NM per second, positive to the right (NavCalculator.updateXtkSpeed) */
    public xtkSpeed: number = 0;
    /**
     * #643: the outputs hold what the fast task must not write over until the next calculation: the fixed values of the self-test, or after a
     * stop of the ticks (power off, hot swap) their null state or another unit's values
     */
    public xtkAwaitsCalculation: boolean = false;
    /** #643: the position the last calculation read, null before the first one of a power-on. The receiver holds it while the sim is paused */
    public calculatedLat: Degrees | null = null;
    public calculatedLon: Degrees | null = null;
    /** #643, #702: the last calculation read the position of the one before, as in a paused sim: nothing is carried on then */
    public isPositionHeld: boolean = false;
    public distToActive: NauticalMiles | null = null;
    public eteToActive: Seconds | null = null;
    public distToDest: NauticalMiles | null = null;
    public eteToDest: Seconds | null = null;
    public bearingToActive: Degrees | null = null; //true, based on appendix A of the manual
    /**
     * The course at the active waypoint of the great circle from the aircraft, true (KLN 90B 5-37, #371): the bearing the NAV 1
     * family of displays shows in OBS mode, in the frame of the waypoint. Null where there is none: without navigation, as
     * bearingToActive, and with the aircraft on the waypoint (#426)
     */
    public bearingAtActive: Degrees | null = null;
    public bearingForAP: Degrees | null = null; //true. Will be set to desiredTrack in DME arcs to improve autopilot tracking
    public desiredTrack: Degrees | null = null;  //true
    /**
     * The path roll steering follows (#373); null when there is nothing to steer on. It is the path the cross track is measured to (#702,
     * docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md, 7.2), so a final leg without length gives the path of the
     * leg before it (#120). Two exceptions: in a turn of no size, and once the aircraft was farther from the turn's circle than its
     * radius, it is the next leg (#100, NavCalculator.steeringPath).
     */
    public steeringPath: GeoCircle | null = null;
    /** #702: the turn whose bank roll steering adds; null without an anticipated turn, and where the next leg is steered on instead of its circle */
    public steeringTurn: SteeringTurn | null = null;
    public obsTrue: Degrees = 0; //The OBS course, true; the magnetic course is ModeController.getObsMag() (#425)
    /**
     * TO/FROM as the pages and the outputs show it, null while flagged. FROM only behind a waypoint without a next leg (#705, NavCalculator.updateCourse),
     * so it does not say whether a waypoint of the plan is passed
     */
    public toFrom: ToFrom | null = null;
    /** The CDI scale and its rules. ModeController sets the step of the mode and runs the law of approach active */
    public readonly cdiScale: CdiScale = new CdiScale();
    public approachDisarmedLeg: KLNFlightplanLeg | null = null; //KLN 90B 6-1: the first APP leg of FPL 0 when the pilot disarmed the approach (#139)
    public approachActiveLeg: KLNFlightplanLeg | null = null; //The leg of the MAP of the approach for which approach active began (#670)
    /**
     * #453, KLN 90B 6-20, B-3: the last ACTV check refused the switch for integrity, and the gate is still checking (ARM, the FAF
     * active, within 2 NM). It drives RAIM NOT AVAILABLE APR MODE INHIBITED
     */
    public aprIntegrityInhibit: boolean = false;
    /** #453: the GPS time of the last integrity check of the ACTV gate, for its retry (ModeController) */
    public aprIntegrityCheckTime: number = 0;
    /**
     * #453, KLN 90B 6-20, B-1, B-3: the navigation is flagged in APR for a loss of integrity or of the fix, until the mode leaves
     * APR (GPS APR, Direct To, OBS). It drives PRESS GPS APR FOR NAV
     */
    public integrityFlag: boolean = false;
    /** #453: how long RAIM has been unavailable for the approach limit in APR, for the integrity flag */
    public aprRaimLoss: SustainedCondition = new SustainedCondition(APR_RAIM_FLAG_DELAY);

    public waypointAlert = false;
    /**
     * Non-null in exactly the calculation in which the active flight plan moved on to the next leg by itself: an
     * anticipated or abeam turn started (KLN 90B 4-8), or a waypoint was sequenced without a turn (KLN 90B 4-9). That calculation shows the
     * new leg's DTK already (#407), and the value is how far the DTK moved against the previous calculation, in degrees.
     * The course messages post at once at a leg change (KLN 90B 4-8, B-1) and count 12 s at any other DTK change (#434). A Direct
     * To, activating a flight plan or an approach, editing FPL 0 and switching between LEG and OBS are no leg change
     */
    public legChangeDtkDelta: Degrees | null = null;
    /**
     * #614: whether the unit counts as on course, which gives the turns their lead: near enough to the active leg, the OBS course or the turn's
     * circle, on a track close to its course (NavCalculator.updateOnCourse). One state for all legs: only a power-on resets it, to
     * off, so a turn is anticipated once the aircraft was within 1 NM (the KLN 89 trainer, 2026-12-26)
     */
    public onCourse: boolean = false;
    /**
     * #614: the seconds since the lead last followed the on-course state (NavCalculator, TURN_PLAN_CHECK_PERIOD). It runs free, also over a
     * new leg, and starts again at a power-on
     */
    public turnPlanCheckPhase: Seconds = 0;

    /**
     * The waypoint whose page is shown first after the power-on, the one remembered from the power-off (KLN 90B 3-8, KLN 89
     * 3-7; ActiveWaypoint.rememberActive). Starts as the constructor's last active waypoint; each unit sets it again at a power-on, because a leg
     * activated before the first page is chosen overwrites the remembered one (#422)
     */
    public startPageWaypoint: Facility | null = null;

    /**
     * The areas (AirspaceAreas keys) AIRSPACE ALERT warns of and the areas the aircraft is inside of, each with the
     * message posted for it (KLN 90B 3-39, KLN 89 3-69). A message answers from its own flag, which the alert ends when
     * it removes the key; the maps are the alert's only way to its open messages. A power-on ends every message of both
     * maps and clears them (#412), also one that a search's answer posted while the unit was off
     */
    public readonly airspaceWarned = new Map<string, AirspaceAlertMessage>();
    public readonly airspaceEntered = new Map<string, InsideAirspaceMessage>();

    constructor(bus: EventBus, userSettings: UserSettingManager<CoreUserSettingsTypes>, sensors: NavSensors, fpl0: Flightplan, lastActiveWaypoint: Facility | null) {
        this.activeWaypoint = new ActiveWaypoint(bus, userSettings, sensors, fpl0, lastActiveWaypoint);
        this.startPageWaypoint = lastActiveWaypoint;
    }

    /** The scale of the CDI in use, NM at full deflection */
    public get xtkScale(): NauticalMiles {
        return this.cdiScale.inUse;
    }

    /**
     * What a power-on forgets of the navigation state, reset in place. The decisions that depend on how long the unit
     * was off (the Direct To, the procedure legs, KLN 90B 6-5) are the unit's and come before this call
     */
    public resetForPowerOn(): void {
        this.navmode = NavMode.ENR_LEG;
        this.cdiScale.resetForPowerOn(); //A power-up starts at 5 NM, a NAV flag keeps the scale (#159)
        this.approachDisarmedLeg = null; //The legs of a short power-off stay in FPL 0, the disarm does not (#139)
        this.approachActiveLeg = null; //Approach active ends with the power-off (#670)
        //#453: the integrity state of the approach belongs to the mode, which starts again in ENR-LEG
        this.aprIntegrityInhibit = false;
        this.aprIntegrityCheckTime = 0;
        this.integrityFlag = false;
        this.aprRaimLoss = new SustainedCondition(APR_RAIM_FLAG_DELAY);
        //#192: the OBS course is not offered again: the unit powers up in LEG (KLN 90B 3-3)
        this.obsTrue = 0;
        //The derived values are recomputed by the first calculation tick
        this.xtkToActive = null;
        this.xtkCarried = null;
        this.xtkSpeed = 0;
        this.xtkAwaitsCalculation = false;
        this.calculatedLat = null;
        this.calculatedLon = null;
        this.isPositionHeld = false;
        this.distToActive = null;
        this.eteToActive = null;
        this.distToDest = null;
        this.eteToDest = null;
        this.bearingToActive = null;
        this.bearingAtActive = null;
        this.bearingForAP = null;
        this.desiredTrack = null;
        this.steeringPath = null;
        this.steeringTurn = null;
        this.toFrom = null;
        this.waypointAlert = false;
        this.legChangeDtkDelta = null; //A leg change before the power-off is not one of this power-on (#434)
        this.onCourse = false; //#614
        this.turnPlanCheckPhase = 0;
        this.isSelfTestActive = false; //A power-off during the self-test ends it (#400)
        //The power-off dropped the airspace messages (#412). Each is ended before its key goes: a search's answer that
        //came while the unit was off may have posted one after the handler was cleared, and it answers from its flag only
        for (const message of this.airspaceWarned.values()) {
            message.end();
        }
        for (const message of this.airspaceEntered.values()) {
            message.end();
        }
        this.airspaceWarned.clear();
        this.airspaceEntered.clear();
        this.activeWaypoint.clearTurnStack(); //A turn started before the power-off is not kept, nor its plan or its own-turn flag (#375)
    }
}
