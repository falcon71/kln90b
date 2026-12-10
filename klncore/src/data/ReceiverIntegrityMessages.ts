import {Message} from "./MessageHandler";
import {CalcTickable} from "../TickController";
import {SustainedCondition} from "./SustainedCondition";
import {NavMode, NavState} from "./NavState";
import {Raim, raimStatus} from "../gps/GpsSolution";
import {halForMode} from "../services/ModeController";
import {GPS} from "../gps/Gps";

/**
 * How long the RAIM and satellite geometry conditions must hold before their messages show: more than 10 s. The
 * Pilot's Guide gives no time for it (the messages are on KLN 90B B-1 and B-3, KLN 89 B-2 and B-5): the 10 s are our
 * own choice, so that a short dropout of a satellite posts nothing. The count is in GPS time, which stands still while
 * the sim is paused and starts again at a jump of the clock
 */
export const RAIM_MESSAGE_DELAY = 10_000;

/** The causes the RAIM messages test for, module constants so that a message check allocates nothing */
export const RAIM_NOT_AVAILABLE = (r: Raim): boolean => r !== Raim.Available;
export const RAIM_GEOMETRY = (r: Raim): boolean => r === Raim.Geometry;

/**
 * Whether the position is valid and RAIM, for the alert limit of the mode (halForMode), fails for one of the causes. A
 * unit without a position has the coverage message instead, and a failed receiver neither: its hardware message names
 * the cause (#460)
 */
export function raimLost(gps: GPS, mode: NavMode, causes: (r: Raim) => boolean): boolean {
    return !gps.failures.receiverFailed && gps.isValid() && causes(raimStatus(gps.solution, halForMode(mode)));
}

/**
 * KLN 90B B-3, KLN 89 B-2 and B-5: RAIM is not available, for too few measurements (four satellites without an altitude
 * input) or for a geometry that fails the alert limit. It shows once that has held for more than RAIM_MESSAGE_DELAY of
 * GPS time. A geometry that fails the limit has the geometry message with it (BadGeometryMessage), and the approach
 * modes have their own message (BadGeometryApproachMessage). #453
 */
export class RaimNotAvailableMessage implements Message, CalcTickable {

    public seen: boolean = false;
    private condition: boolean = false;
    private readonly held = new SustainedCondition(RAIM_MESSAGE_DELAY);

    constructor(public readonly message: string[], private readonly gps: GPS, private readonly navState: NavState) {
    }

    public tick(): void {
        const mode = this.navState.navmode;
        //The GPS replaces its time object on some ticks, so it is read through the GPS each time
        const holds = mode !== NavMode.APR_LEG && raimLost(this.gps, mode, RAIM_NOT_AVAILABLE);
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
 * KLN 90B B-1, KLN 89 B-2 and B-5: the satellites are there, but their geometry does not give the alert limit of the
 * mode, so RAIM cannot be used. It comes with RaimNotAvailableMessage, which says what to do; this one says why and
 * where to look (the KLN 90B's STA 2, the KLN 89's OTH 1). #453
 */
export class BadGeometryMessage implements Message, CalcTickable {

    public seen: boolean = false;
    private condition: boolean = false;
    private readonly held = new SustainedCondition(RAIM_MESSAGE_DELAY);

    constructor(public readonly message: string[], private readonly gps: GPS, private readonly navState: NavState) {
    }

    public tick(): void {
        const mode = this.navState.navmode;
        const holds = mode !== NavMode.APR_LEG && raimLost(this.gps, mode, RAIM_GEOMETRY);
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
 * KLN 90B B-1, KLN 89 B-2: in the approach active mode (the 0.3 NM alert limit) the one message says both: the geometry
 * and the missing RAIM, for too few measurements as well as for a geometry that fails the limit. It shows once that
 * has held for more than RAIM_MESSAGE_DELAY of GPS time. Moved from the KLN 90B in session 19a of the KLN 89. #453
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
 * KLN 90B B-3 and 6-20, KLN 89 B-5 and 5-27: the last ACTV check refused the switch, because RAIM is not available now
 * or not predicted at the FAF or the MAP (ModeController.checkApproachIntegrity). It leaves once ACTV succeeds, the unit
 * leaves ARM, or the gate stops checking (the FAF no longer active, or more than 2 NM from it): our own call for the
 * end, the design of #453 (5.4). Moved from the KLN 90B in session 19a of the KLN 89. #453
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
 * KLN 90B B-3 and 6-20, KLN 89 B-5 and 5-29: the navigation is flagged in APR for integrity (NavState.integrityFlag),
 * and GPS APR brings it back for the missed approach. It leaves with the flag, however that clears. Moved from the
 * KLN 90B in session 19a of the KLN 89. #453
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
