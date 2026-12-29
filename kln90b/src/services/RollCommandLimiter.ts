import {MathUtils} from "@microsoft/msfs-sdk";
import {Degrees} from "@klncore/data/Units";
import {CalcTickable} from "@klncore/TickController";
import type {SensorsOut} from "../Sensors";
import type {NavPageState} from "../data/VolatileMemory";

/** The most the command moves in a run, and the bank and the error above which that is allowed; below them it is SLOW_STEP */
const FAST_STEP: Degrees = 0.2;
const SLOW_STEP: Degrees = 0.1;
const FAST_FROM_BANK: Degrees = 2;
const FAST_ABOVE_ERROR: Degrees = 2;
/** The most the step changes from one run to the next */
const STEP_CHANGE: Degrees = 0.015;

/** Right positive (NavPageState) */
export interface RollCommandState {
    rollCommandBank: Degrees;
    /** What the last run added to the bank */
    rollCommandStep: Degrees;
}

/**
 * Moves the roll command toward the wanted bank with at most 2 degrees a second, and changes that rate by at most 1.5 degrees a second in a second.
 * So the command runs up to 0.28 degrees past the wanted bank. The law knows the time this takes (RollSteeringLaw).
 *
 * It is the limiter of the KLN 89 trainer's program, read there and flown (2026-12-29,
 * docs/kln89-trainer-data/2026-12-29/report-roll-steering.md, section 2.2); that the KLN 90B has it is an inference, as for the law.
 * One run is 0.1 s.
 */
export class RollCommandLimiter {

    constructor(private readonly state: RollCommandState) {
    }

    /**
     * One run
     * @param wanted right positive
     * @returns the command, right positive
     */
    public advance(wanted: Degrees): Degrees {
        const state = this.state;
        const error = wanted - state.rollCommandBank;
        const most = Math.abs(state.rollCommandBank) >= FAST_FROM_BANK && Math.abs(error) > FAST_ABOVE_ERROR ? FAST_STEP : SLOW_STEP;
        state.rollCommandStep += MathUtils.clamp(MathUtils.clamp(error, -most, most) - state.rollCommandStep, -STEP_CHANGE, STEP_CHANGE);
        state.rollCommandBank += state.rollCommandStep;
        return state.rollCommandBank;
    }

    /** The program has no reset; it is the design's call where there is no command (7.4) */
    public reset(): void {
        this.state.rollCommandBank = 0;
        this.state.rollCommandStep = 0;
    }
}

/**
 * Sends the roll command ten times a second, after the core's FastNavigation: the bank RollSteeringController wants, behind the limiter. GAMA
 * Publication 11 (v6.0, 2016, not necessarily the edition the unit was built to) has label 121 sent every 50 to 100 ms
 */
export class RollCommandTick implements CalcTickable {

    constructor(private readonly nav: NavPageState, private readonly limiter: RollCommandLimiter, private readonly outputs: Pick<SensorsOut, 'setRollCommand'>) {
    }

    public tick(): void {
        const nav = this.nav;
        if (nav.isSelfTestActive) {
            return; //The calculation sends the pattern
        }
        if (nav.wantedRollBank !== null && !nav.isRollCommandHeld) {
            this.limiter.advance(nav.wantedRollBank);
        }
        this.outputs.setRollCommand(0 - nav.rollCommandBank); //0 without a command. The output is positive to the left
    }
}
