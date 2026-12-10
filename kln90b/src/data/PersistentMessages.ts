import {PageProps} from "../pages/Page";
import {Sensors} from "../Sensors";
import {ModeController} from "@klncore/services/ModeController";
import {padInt} from "@klncore/data/NumberFormat";
import {roundBearing} from "./Coordinates";
import {NavMath} from "@microsoft/msfs-sdk";
import {NavMode, NavPageState, VolatileMemory} from "./VolatileMemory";
import {NavState} from "@klncore/data/NavState";
import {Battery} from "../failures/Battery";
import {DatabaseOutOfDateMessage} from "@klncore/data/navdata/DatabaseOutOfDateMessage";
import {KLNMagvar} from "@klncore/data/navdata/KLNMagvar";
import {Message} from "@klncore/data/MessageHandler";
import {CalcTickable} from "@klncore/TickController";
import {KLN90PlaneSettings} from "../settings/KLN90BPlaneSettings";
import {SustainedCondition} from "@klncore/data/SustainedCondition";
import {BadGeometryMessage, RaimNotAvailableMessage, RAIM_MESSAGE_DELAY, RAIM_NOT_AVAILABLE, raimLost} from "@klncore/data/ReceiverIntegrityMessages";
import {halForMode} from "@klncore/services/ModeController";
import {GPS} from "@klncore/gps/Gps";
import {FailureDetector} from "../failures/FailureDetector";
import {FAILURE_CATALOG, FailedInputPort, FailureKey} from "../failures/FailureCatalog";
import {DataInterface} from "../settings/KLN90BPlaneSettings";
import {formatReceiverCode, ReceiverErrors} from "@klncore/gps/failures/ReceiverErrors";

/**
 * How long the course must be off before a course message that waits shows: the KA 90 Installation Manual pp. 3-43 and
 * 3-45 give 12 s for a readable indicator, and the same time is carried over by analogy for a driven indicator (the
 * maintainer, 2026-10-26, #401). Counted in GPS time, which stands still while the sim is paused
 */
export const COURSE_MESSAGE_DELAY = 12_000;

/** The KLN 90B's texts of the data base and RAIM messages (B-1, B-2, B-3) */
export const KLN90B_DATABASE_OUT_OF_DATE_TEXT = ["DATA BASE OUT OF DATE", "ALL DATA MUST BE", "CONFIRMED BEFORE USE"];
export const KLN90B_RAIM_NOT_AVAILABLE_TEXT = ["RAIM NOT AVAILABLE", "CROSS CHECK POSITION"];
export const KLN90B_BAD_GEOMETRY_TEXT = ["BAD SATELLITE GEOMETRY", "SEE EPE ON STA 2 PAGE"];

/** The KLN 90B's texts of the approach messages (B-1, B-2, B-3) */
export const KLN90B_ARM_GPS_APPROACH_TEXT = ["ARM GPS APPROACH"];
export const KLN90B_IF_REQUIRED_SELECT_OBS_TEXT = ["IF REQUIRED SELECT OBS"];
export const KLN90B_PRESS_ALT_TO_SET_BARO_TEXT = ["PRESS ALT TO SET BARO"];
export const KLN90B_BAD_GEOMETRY_APPROACH_TEXT = ["BAD SATELLITE GEOMETRY", "AND RAIM NOT AVAILABLE"];
export const KLN90B_APR_MODE_INHIBITED_TEXT = ["RAIM NOT AVAILABLE", "APR MODE INHIBITED", "PREDICT RAIM ON STA 5"];
export const KLN90B_PRESS_GPS_APR_TEXT = ["PRESS GPS APR FOR NAV"];

/**
 * The messages that compute their condition in a calculation tick, built by the unit and ticked right before the message
 * handler: the data base and RAIM messages, and the approach messages
 */
export interface IntegrityMessages {
    readonly databaseOutOfDate: DatabaseOutOfDateMessage;
    readonly raimNotAvailable: RaimNotAvailableMessage;
    readonly badGeometry: BadGeometryMessage;
    readonly armGpsApproach: ArmGPSApproachMessage;
    readonly ifRequiredSelectObs: IfRequiredSelectObsMessage;
    readonly pressAltToSetBaro: PressAltToSetBaroMessage;
    readonly badGeometryApproach: BadGeometryApproachMessage;
    readonly aprModeInhibited: AprModeInhibitedMessage;
    readonly pressGpsApr: PressGpsAprMessage;
}

export function buildPersistentMessages(props: PageProps, integrity: IntegrityMessages): Message[] {
    return [
        new AltitudeFailMessage(props.planeSettings, props.failureDetector),
        new BatteryLowMessage(props.battery, props.memory),
        new ReceiverHardwareMessage(props.memory, props.sensors.in.gps.failures.receiverErrors),
        ...FAILURE_CATALOG.filter(d => d.message !== null).map(d => new FailureMessage(d.key, [...d.message!], props.failureDetector)),
        integrity.armGpsApproach,
        integrity.databaseOutOfDate,
        integrity.ifRequiredSelectObs,
        new MagvarMessage(props.magvar, props.memory.navPage),
        new Obs200NMMessage(props.memory.navPage, props.modeController),
        integrity.pressAltToSetBaro,
        //Both course messages are always built: Output.ObsTarget can change while the unit runs (L:KLN90B_ObsTarget,
        //SimVarSync), so each decides on every call which indicator case applies (#401)
        new AdjustCourseToMessage(props.sensors, props.modeController, props.memory.navPage, props.planeSettings),
        new AdjustCourseMessage(props.sensors, props.memory.navPage, props.planeSettings),
        new SatelliteCoverageMessage(props.sensors.in.gps),
        integrity.raimNotAvailable,
        integrity.badGeometry,
        integrity.badGeometryApproach,
        new RaimPositionErrorMessage(props.sensors.in.gps, props.memory.navPage),
        integrity.aprModeInhibited,
        integrity.pressGpsApr,
    ];
}


/**
 * ADJ NAV IND CRS TO nnn°: set the indicator's course to the DTK. Only in Leg mode with a DTK, and never for an indicator
 * the unit drives (4-8, B-1), whose message is AdjustCourseMessage. The number follows the live DTK. It goes once it is
 * read (the maintainer's ruling, 2026-10-27, unlike the messages that stay listed when read, 3-16). The case is that of
 * the current calculation, since the CDI can be switched to and away from GPS at any time.
 *
 * With an indicator course the unit reads (sensors.in.obsMag), the message shows while that course is more than 5
 * degrees off the DTK (B-1): at once at a leg change (4-8, B-1; NavPageState.legChangeDtkDelta), otherwise once the
 * course has been off for more than 12 s of GPS time (KA 90 Installation Manual pp. 3-43, 3-45). It goes on the next
 * calculation once the course is within 5 degrees; while the course stays off it comes back, unread, more than 12 s after
 * the read. The AVsoftech trainer showed each of these (docs/kln89-trainer-record.md, 2026-10-26). #434
 *
 * Without one, the unit cannot tell where the indicator points, so the message comes at a leg change of more than 5
 * degrees (4-8, B-1): at an anticipated or abeam turn the moment the WPT light goes from flashing to steady. If the leg
 * change started a turn, the message goes when the turn ends and the WPT light goes off, read or not. Both videos show
 * this, and both are proven unreadable installations: the Tu-154 (https://youtu.be/S1lt2W95bLA, about t=2245 and
 * t=2574), whose self-test page at about 02:57 shows OBS IN dashed (the maintainer, 2026-10-27), and the Air Chathams
 * CV580 at 30:38, its CDI on NAV 1. A Direct To, an activation, the first DTK and a switch between LEG and OBS are no
 * leg change and post nothing (the Tu-154 video at about 43:52; the maintainer's ruling, 2026-10-27). Without a turn
 * nothing marks an end, so the message stays until it is read or the next leg change (the maintainer's ruling,
 * 2026-10-27, low confidence). This replaces the 30 s window of #177. #436
 */
class AdjustCourseToMessage implements Message {

    public message: string[] = ["ADJ NAV IND CRS"];
    public seen: boolean = false;
    /** The readable course more than 5 degrees off the DTK */
    private readonly offTimer = new SustainedCondition(COURSE_MESSAGE_DELAY);
    /** The unreadable case: posted by a leg change and not yet removed */
    private posted = false;
    /** The unreadable case: the leg change that posted the message started a turn, whose end removes it */
    private endsWithTurn = false;


    constructor(private readonly sensors: Sensors, private readonly modeController: ModeController, private readonly navState: NavPageState,
                private readonly planeSettings: KLN90PlaneSettings) {
    }


    public isConditionValid(): boolean {
        if (this.planeSettings.output.obsTarget !== 0) {
            //4-8, B-1: no TO message when the unit slews the indicator itself. The plain message is the one for a driven
            //indicator that does not follow (#401)
            this.reset();
            return false;
        }

        if (!this.navState.isSelfTestApproved) {
            //#330: not evaluated before the self-test is approved, neither on the Turn-On page nor on the self-test page,
            //whose fixed course is part of the check and not a course to set (figure 3-4). The count starts at the
            //approval, and a message posted before the power-off is not posted again
            this.reset();
            return false;
        }

        const dtk = this.modeController.getDtkOrObsMagnetic();
        if (dtk === null || this.modeController.isObsModeActive()) {
            this.reset();
            return false;
        }

        this.message = [`ADJ NAV IND CRS TO ${padInt(roundBearing(dtk), 3)}°`];

        const obsMag = this.sensors.in.obsMag;
        if (obsMag === null) {
            //The unreadable case
            this.offTimer.reset();
            const delta = this.navState.legChangeDtkDelta;
            if (delta !== null && delta > 5) {
                //4-8, B-1: at the leg change, at a turn the WPT light going steady. A later leg change gives the
                //message the new DTK and decides anew whether a turn ends it. Each leg change is a new message, so it
                //is unread, also in the second the one before was read (#436). Both calls of the tick see the same mark
                this.seen = false;
                this.posted = true;
                this.endsWithTurn = this.navState.activeWaypoint.turnStack.length > 0;
            } else if (this.seen) {
                //Removed once read, for good until the next leg change (the maintainer, 2026-10-27)
                this.posted = false;
            } else if (this.posted && this.endsWithTurn && this.navState.activeWaypoint.turnStack.length === 0) {
                //The end of the turn, the WPT light going off (the Tu-154 and CV580 videos)
                this.posted = false;
            }
            return this.posted;
        }

        //The readable case
        this.posted = false;
        //The GPS replaces its time object on some ticks, so it is read through the GPS each time. MessageHandler.tick
        //asks twice per tick, and the time is the same for both
        const now = this.sensors.in.gps.timeZulu.getTimestamp();
        const off = Math.abs(NavMath.diffAngle(dtk, obsMag)) > 5;
        if (this.navState.legChangeDtkDelta !== null && off) {
            //4-8 with B-1: a leg change posts at once. It is a new message, so it is unread, also in the second the one
            //before was read, and the read does not hold it back for 12 s. Both calls of the tick see the same mark
            this.seen = false;
            this.offTimer.satisfy(now);
        }
        if (this.seen) {
            //Removed once read, and counted again from the read (the maintainer, 2026-10-27). MessageHandler sets seen
            //back to false while the message is invalid, so it comes back unread
            this.offTimer.restart(now);
            return false;
        }
        return this.offTimer.update(off, now);
    }

    /** Neither case carries over a time the message is not evaluated */
    private reset(): void {
        this.offTimer.reset();
        this.posted = false;
    }
}

/**
 * B-1: the indicator the unit drives (Output.ObsTarget other than 0) does not follow the course the unit sent. The unit
 * reads the course back one calculation tick after it sends it, and the sim slews the indicator in the time between, so
 * the message waits until the indicator has been more than 0.5 degrees off for more than 12 s of GPS time. The KA 90
 * Installation Manual (pp. 3-43, 3-45) gives the 12 s for a readable indicator, and they are carried over by analogy
 * for a driven one (the maintainer, 2026-10-26, #401).
 */
class AdjustCourseMessage implements Message {

    public readonly message: string[] = ["ADJ NAV IND CRS"];
    public seen: boolean = false;
    private readonly off = new SustainedCondition(COURSE_MESSAGE_DELAY);


    constructor(private readonly sensors: Sensors, private readonly navState: NavPageState, private readonly planeSettings: KLN90PlaneSettings) {
    }

    public isConditionValid(): boolean {
        if (!this.navState.isSelfTestApproved) {
            //#330: not evaluated before the self-test is approved, as for the readable indicator. The self-test page
            //sends its fixed course (figure 3-4) to a driven indicator, which reads it back one tick later
            this.off.reset();
            return false;
        }

        if (this.planeSettings.output.obsTarget === 0) {
            //An indicator the unit does not drive is the readable case, which has its own message
            this.off.reset();
            return false;
        }

        if (this.sensors.out.obsOut === null || this.sensors.in.obsMag === null) {
            this.off.reset();
            return false;
        }

        //The GPS replaces its time object on some ticks, so it is read through the GPS each time. MessageHandler.tick
        //asks twice per tick, and the time is the same for both
        const now = this.sensors.in.gps.timeZulu.getTimestamp();
        return this.off.update(Math.abs(NavMath.diffAngle(this.sensors.out.obsOut, this.sensors.in.obsMag)) > 0.5, now);
    }
}

/**
 * The failure messages of the unit's own hardware and interfaces (B-1 to B-4): each shows while the unit has detected
 * its failure (FailureDetector, #458) and goes when the failure is repaired
 */
class FailureMessage implements Message {

    public seen: boolean = false;

    constructor(private readonly key: FailureKey, public readonly message: string[], private readonly detector: FailureDetector) {
    }

    public isConditionValid(): boolean {
        return this.detector.isDetected(this.key);
    }
}

/**
 * B-2, CMM 22: the internal battery is low (at or below BATTERY_LOW_PERCENT) or has failed. Like the other hardware
 * messages it is not posted while the unit runs its self-test, but from the first main page on (#461)
 */
class BatteryLowMessage implements Message {

    public readonly message: string[] = ["BATTERY LOW: SERVICE", "REQUIRED TO PREVENT", "LOSS OF USER DATA"];
    public seen: boolean = false;

    constructor(private readonly battery: Battery, private readonly memory: VolatileMemory) {
    }

    public isConditionValid(): boolean {
        return this.memory.failureDetection.mainPageShown && this.battery.isLow;
    }
}

/**
 * RCVR HARDWARE ERROR: with the receiver error word as four hex digits (IM C-3, C-4; KLN 900 Pilot's Guide B-6; #471). It
 * shows while the host reads a code other than 0 (ReceiverErrors.reportedCode, 0 while NO RCVR DATA), from the first main
 * page of the power-on on like the unit's other hardware messages. A bit the code did not have at the last check makes the
 * message unread again, so the MSG prompt flashes; a bit that ends only changes the text (the maintainer, 2026-11-08).
 * Checked at 1 Hz, it allocates only when the code changes
 */
class ReceiverHardwareMessage implements Message {

    public readonly message: string[] = ["RCVR HARDWARE ERROR:", "0000"];
    public seen: boolean = false;
    /** The code of the last check; 0 while the message was not valid */
    private lastCode = 0;

    constructor(private readonly memory: VolatileMemory, private readonly errors: ReceiverErrors) {
    }

    public isConditionValid(): boolean {
        const code = this.memory.failureDetection.mainPageShown ? this.errors.reportedCode : 0;
        if (code !== this.lastCode) {
            if ((code & ~this.lastCode) !== 0) {
                this.seen = false;
            }
            this.message[1] = formatReceiverCode(code);
            this.lastCode = code;
        }
        return code !== 0;
    }

    /** The code remembered for the re-alert starts at 0 at every power-on, so the message comes back unread */
    public onPowerOff(): void {
        this.lastCode = 0;
    }
}

/** The failures that take the altitude when the input port that carries it fails */
const ALTITUDE_FAILURES: readonly FailureKey[] = ['altitude', 'rs232In', 'rs232Data', 'airdata429'];

/**
 * B-1: the altitude input is missing. That is the unit configured without one (the case of a unit that has none, VFR-only
 * units excluded), or the failure of the input port that carries the altitude: the air data computer when there is one,
 * else the gray code of the encoding altimeter. The failure of another port (the RS-232 of a fuel computer, say) does not
 * take the altitude
 */
class AltitudeFailMessage implements Message {

    public message: string[] = ["ALTITUDE FAIL"];
    public seen: boolean = false;

    constructor(private readonly planeSettings: KLN90PlaneSettings, private readonly detector: FailureDetector) {
    }

    public isConditionValid(): boolean {
        const input = this.planeSettings.input;
        if (!this.planeSettings.vfrOnly && !input.altimeterInterfaced && !input.airdata.isInterfaced) {
            return true;
        }

        const port = this.altitudePort();
        return port !== null && FAILURE_CATALOG.some(d => ALTITUDE_FAILURES.includes(d.key) && d.inputs.includes(port) && this.detector.isDetected(d.key));
    }

    private altitudePort(): FailedInputPort | null {
        const input = this.planeSettings.input;
        if (input.airdata.isInterfaced) {
            return input.airdata.interface === DataInterface.ARINC429 ? 'arinc429AirdataRx' : 'rs232In';
        }
        return input.altimeterInterfaced ? 'grayCode' : null;
    }
}

export class ArmGPSApproachMessage implements Message, CalcTickable {

    public seen: boolean = false;
    private condition: boolean = false;

    constructor(public readonly message: string[], private readonly navstate: NavState) {
    }


    public tick(): void {
        this.condition = this.holds();
    }

    public isConditionValid(): boolean {
        return this.condition;
    }

    private holds(): boolean {
        //B-1: near the FAF, also at the IAF copy of a fix that is IAF and FAF (#369)
        const faf = this.navstate.activeWaypoint.getActiveFafLeg();
        if (faf === null || !(this.navstate.navmode === NavMode.ENR_LEG || this.navstate.navmode === NavMode.ENR_OBS)) {
            return false;
        }

        //Without a position (NAV flag) the distance is null, and null <= 3 would be true in JavaScript (#417)
        return this.navstate.distToActive !== null && this.navstate.distToActive <= 3;
    }
}

export class IfRequiredSelectObsMessage implements Message, CalcTickable {

    public seen: boolean = false;
    private condition: boolean = false;

    constructor(public readonly message: string[], private readonly navstate: NavState, private readonly modeController: ModeController) {
    }


    public tick(): void {
        this.condition = this.holds();
    }

    public isConditionValid(): boolean {
        return this.condition;
    }

    private holds(): boolean {
        const active = this.navstate.activeWaypoint.getActiveLeg();
        if (active === null || active.askObs !== true || this.modeController.isObsModeActive()) {
            return false;
        }

        //B-2, 6-10: 4 NM before the fix, which a unit without a position does not know (#417)
        return this.navstate.distToActive !== null && this.navstate.distToActive <= 4;
    }
}


class MagvarMessage implements Message {

    public readonly message: string[] = ["MAGNETIC VAR INVALID", "ALL DATA REFERENCED", "TO TRUE NORTH"];
    public seen: boolean = false;


    constructor(private readonly magvar: KLNMagvar, private readonly navState: NavPageState) {
    }

    public isConditionValid(): boolean {
        return !this.magvar.isMagvarValid() && this.navState.userMagvar === 0;
    }
}


class Obs200NMMessage implements Message {

    public message: string[] = ["OBS WPT > 200NM"];
    public seen: boolean = false;

    constructor(private readonly navstate: NavPageState, private readonly modeController: ModeController) {
    }


    public isConditionValid(): boolean {
        const active = this.navstate.activeWaypoint.getActiveLeg();
        if (active === null || !this.modeController.isObsModeActive()) {
            return false;
        }

        return this.navstate.distToActive! > 200;
    }
}

export class PressAltToSetBaroMessage implements Message, CalcTickable {

    public seen: boolean = false;
    private condition: boolean = false;
    private lastMode: NavMode = NavMode.ENR_LEG;
    private altShown = true;


    /**
     * @param altPageShown whether the unit's ALT page shows now
     * @param baroTransmitted whether an air data computer sends the barometric pressure
     */
    constructor(public readonly message: string[], private readonly navState: NavState, private readonly altPageShown: () => boolean,
                private readonly baroTransmitted: () => boolean) {
    }

    /**
     * A power-on starts in ENR-LEG. The mode controller ticks first and may arm again before this message sees the
     * ENR-LEG, which is still an arming (#513)
     */
    public onPowerOff(): void {
        this.lastMode = NavMode.ENR_LEG;
        this.condition = false;
    }

    public tick(): void {
        this.condition = this.holds();
    }

    public isConditionValid(): boolean {
        return this.condition;
    }

    /** Follows the mode for the arming and the ALT page for the answer, so it runs once per calculation tick */
    private holds(): boolean {
        //6-8: Not displayed when an air data computer supplies the barometric pressure. The ALT page is read-only then
        if (this.baroTransmitted()) {
            return false;
        }

        const mode = this.navState.navmode;
        if (mode !== this.lastMode) {
            //6-8, B-3: asked at the arming, which is the change from en route into an arm mode. A change between the
            //arm modes or from approach active back to arm is no new arming (#513)
            const wasEnroute = this.lastMode === NavMode.ENR_LEG || this.lastMode === NavMode.ENR_OBS;
            if (wasEnroute && (mode === NavMode.ARM_OBS || mode === NavMode.ARM_LEG)) {
                this.altShown = false;
            }
            this.lastMode = mode;
        }

        if (!this.altShown && this.altPageShown()) {
            this.altShown = true;
        }


        return !this.altShown;
    }
}


/**
 * B-4: the fix is lost in flight. It needs no delay, and it is not posted during the start-up search: the unit has to
 * have had a fix since it was powered on. It goes with the fix, which is the unit accepting the position (isValid), not the
 * solution being valid again: during TRAN the NAV flag is still up. #453
 */
class SatelliteCoverageMessage implements Message {

    public readonly message: string[] = ["SATELLITE COVERAGE", "INADEQUATE FOR NAV"];
    public seen: boolean = false;

    constructor(private readonly gps: GPS) {
    }

    public isConditionValid(): boolean {
        //#460: during a receiver failure the hardware message names the cause (design, "The #453 messages during a receiver failure")
        return !this.gps.failures.receiverFailed && this.gps.hadFixSincePowerOn && !this.gps.isValid();
    }
}

/**
 * B-1: in an approach mode (the 0.3 NM alert limit) the one message says both: the geometry and the missing RAIM, for too
 * few measurements as well as for a geometry that fails the limit. #453
 */
export class BadGeometryApproachMessage implements Message, CalcTickable {

    public seen: boolean = false;
    private condition: boolean = false;
    private readonly held = new SustainedCondition(RAIM_MESSAGE_DELAY);

    constructor(public readonly message: string[], private readonly gps: GPS, private readonly navState: NavState) {
    }

    public tick(): void {
        const mode = this.navState.navmode;
        //The GPS replaces its time object on some ticks, so it is read through the GPS each time
        const holds = mode === NavMode.APR_LEG && raimLost(this.gps, mode, RAIM_NOT_AVAILABLE);
        this.condition = this.held.update(holds, this.gps.timeZulu.getTimestamp());
    }

    public isConditionValid(): boolean {
        return this.condition;
    }

    public onPowerOff(): void {
        this.held.reset();
        this.condition = false;
    }
}

/**
 * B-3: RAIM has detected a range that is wrong (the faulty satellite, #460; a spoofer's fake satellites or the altitude
 * against them, #465) by the residual test, for the alert limit of the mode (halForMode, Gps.rangeErrorDetected). No delay:
 * a detected fault is an alarm, not a dropout (design, "The faulty satellite"). The unit detects the error and does not
 * exclude a satellite, so the message stays while the error is detected
 */
class RaimPositionErrorMessage implements Message {

    public readonly message: string[] = ["RAIM POSITION ERROR", "CROSS CHECK POSITION"];
    public seen: boolean = false;

    constructor(private readonly gps: GPS, private readonly navState: NavPageState) {
    }

    public isConditionValid(): boolean {
        return this.gps.isValid() && this.gps.rangeErrorDetected(halForMode(this.navState.navmode));
    }
}

/**
 * B-3, 6-20: the last ACTV check refused the switch, because RAIM is not available now or not predicted at the FAF or the
 * MAP (ModeController.checkApproachIntegrity). It leaves once ACTV succeeds, the unit leaves ARM, or the gate stops
 * checking (the FAF no longer active, or more than 2 NM from it): our own call for the end, design 5.4. #453
 */
export class AprModeInhibitedMessage implements Message, CalcTickable {

    public seen: boolean = false;
    private condition: boolean = false;

    constructor(public readonly message: string[], private readonly navState: NavState) {
    }

    public tick(): void {
        this.condition = this.navState.aprIntegrityInhibit;
    }

    public isConditionValid(): boolean {
        return this.condition;
    }
}

/**
 * B-3, 6-20: the navigation is flagged in APR for integrity (NavState.integrityFlag), and GPS APR brings it back for the
 * missed approach. It leaves with the flag, however that clears. #453
 */
export class PressGpsAprMessage implements Message, CalcTickable {

    public seen: boolean = false;
    private condition: boolean = false;

    constructor(public readonly message: string[], private readonly navState: NavState) {
    }

    public tick(): void {
        this.condition = this.navState.integrityFlag;
    }

    public isConditionValid(): boolean {
        return this.condition;
    }
}
