import {Message} from "./MessageHandler";
import {CalcTickable} from "../TickController";
import {NavMode, NavState} from "./NavState";
import {ModeController} from "../services/ModeController";

/*
 * The reminders of an approach, which both units post on their message pages. Each takes its text from the unit and
 * computes its condition in a calculation tick that the unit runs right before its message handler; isConditionValid
 * answers from that flag. Moved from the KLN 90B in session 19a of the KLN 89
 */

/**
 * KLN 90B B-1, KLN 89 B-1: the approach is not armed, and the FAF is 3 NM or less ahead. The FAF counts also at the IAF
 * copy of a fix that is IAF and FAF (#369)
 */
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
        //KLN 90B B-1, KLN 89 B-1: near the FAF, also at the IAF copy of a fix that is IAF and FAF (#369)
        const faf = this.navstate.activeWaypoint.getActiveFafLeg();
        if (faf === null || !(this.navstate.navmode === NavMode.ENR_LEG || this.navstate.navmode === NavMode.ENR_OBS)) {
            return false;
        }

        //Without a position (NAV flag) the distance is null, and null <= 3 would be true in JavaScript (#417)
        return this.navstate.distToActive !== null && this.navstate.distToActive <= 3;
    }
}

/**
 * KLN 90B B-2 and 6-10, KLN 89 B-3 and 5-15: the active leg is one where a course reversal may be flown (askObs, which
 * the procedure conversion sets), the unit is in Leg mode, and the fix is 4 NM or less ahead
 */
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

        //KLN 90B B-2 and 6-10, KLN 89 B-3 and 5-15: 4 NM before the fix, which a unit without a position does not know (#417)
        return this.navstate.distToActive !== null && this.navstate.distToActive <= 4;
    }
}

/**
 * KLN 90B 6-8 and B-3, KLN 89 5-10 and B-5: posted when the approach arms, and gone once the unit's ALT page shows.
 * The unit passes whether its ALT page shows now and whether an air data computer sends the barometric pressure
 */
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
        //KLN 90B 6-8, KLN 89 5-10: not displayed when an air data computer supplies the barometric pressure. The KLN 90B's
        //ALT page is read-only then
        if (this.baroTransmitted()) {
            return false;
        }

        const mode = this.navState.navmode;
        if (mode !== this.lastMode) {
            //KLN 90B 6-8 and B-3, KLN 89 5-10 and B-5: asked at the arming, which is the change from en route into an arm
            //mode. A change between the arm modes or from approach active back to arm is no new arming (#513)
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
