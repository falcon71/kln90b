import {Knots, NauticalMiles, Seconds} from "../Units";
import {HOURS_TO_SECONDS} from "../../services/KLNNavmath";

/** The scales a mode allows and the pilot can choose, NM at full deflection (KLN 90B 5-38, KLN 89 4-41) */
export type ScaleStep = 5 | 1 | 0.3;

const POWER_ON_STEP: ScaleStep = 5;
const APPROACH_ACTIVE_STEP: ScaleStep = 0.3;

/** The steps in the order of the knob to the tighter side; it wraps around (KLN 90B 5-38, KLN 89 4-41) */
const WHEEL: readonly ScaleStep[] = [5, 1, 0.3];

/** KLN 90B 6-1, 6-3, KLN 89 5-2, 5-3: the scale changes over 30 seconds; the KLN 89 trainer ramps so in either direction */
const RAMP_TIME: Seconds = 30;

/** The KLN 89 trainer, 2026-12-29: the time from the scale in use down to the law of approach active */
const LAW_ENTRY_TIME: Seconds = 5;

/** The KLN 89 trainer, 2026-12-29: the law of approach active grows by this much for each NM to the FAF, up to 5 NM */
const LAW_PER_NM = 0.35;
const LAW_LIMIT: NauticalMiles = 5;

/** A change that is over but for the rounding of its summed tenths of a second is over */
const TIME_MARGIN: Seconds = 1e-6;

/** A change of the scale in a straight line over time */
interface ScaleLine {
    readonly from: NauticalMiles;
    readonly to: NauticalMiles;
    readonly duration: Seconds;
    elapsed: Seconds;
}

/** The scale of approach active, 0.30 NM without an active FAF */
function activeLaw(distToFaf: NauticalMiles | null): NauticalMiles {
    return distToFaf === null ? APPROACH_ACTIVE_STEP : Math.min(APPROACH_ACTIVE_STEP + LAW_PER_NM * distToFaf, LAW_LIMIT);
}

/**
 * The scale of the CDI and its rules, as the KLN 89 trainer's program has them (read and flown, 2026-12-29, docs/kln89-trainer-record.md;
 * the design docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md, section 5). Both Pilot's Guides describe the scales in nearly the
 * same words and do not say how the scale returns to 1.0 or 5.0 (KLN 90B 5-38, 6-1, 6-3, 6-11, KLN 89 4-41, 5-2 to 5-4).
 *
 * - **The unit's step** is the widest scale the mode allows, which ModeController sets. When it changes, the scale goes there by itself: in a
 *   ramp of 30 s, or in approach active by a law of the distance to the FAF.
 * - **The chosen step** is the target of the last such change, or what the pilot has set since. A step the pilot set during a change is **held**,
 *   and the change runs on behind it, until a click to a wider step goes back to it (#660). The trainer's quirk that a reversed ramp jumps is
 *   left out (the maintainer, 2026-12-29).
 *
 * The state of the scale is part of NavState, which resets it in place at a power-on.
 */
export class CdiScale {
    private unitStep: ScaleStep = POWER_ON_STEP;
    private chosen: ScaleStep = POWER_ON_STEP;
    private isHeld: boolean = false;
    /** The ramp to the unit's step, or in approach active the 5 s to the law; null without one */
    private line: ScaleLine | null = null;
    //Approach active: the scale by the law, whether an active FAF gives it a distance, and whether its first calculation is still to come
    private lawScale: NauticalMiles = APPROACH_ACTIVE_STEP;
    private lawHasFaf: boolean = false;
    private lawIsNew: boolean = false;
    private latchedScale: NauticalMiles = POWER_ON_STEP;

    /**
     * The value of the scale field, NM: the scale in use, also during a change, as of the last calculation or click (the KLN 89 trainer,
     * 2026-12-29: once a second)
     */
    public get shown(): NauticalMiles {
        return this.latchedScale;
    }

    /** The scale in use, NM: the chosen step while it is held or settled, else the value of the change now */
    public get inUse(): NauticalMiles {
        if (this.isHeld) {
            return this.chosen;
        }
        if (this.line !== null) {
            return this.line.from + (this.line.to - this.line.from) * this.line.elapsed / this.line.duration;
        }
        return this.unitStep === APPROACH_ACTIVE_STEP ? this.lawScale : this.chosen;
    }

    public get chosenStep(): ScaleStep {
        return this.chosen;
    }

    /** No ramp, no line and no law under way, and nothing held. Without an active FAF the law has ended at 0.30 */
    public get settled(): boolean {
        return !this.isHeld && this.line === null && !this.lawIsNew && !this.lawHasFaf;
    }

    /** Whether the pilot has taken the scale off the change that is under way */
    public get held(): boolean {
        return this.isHeld;
    }

    /**
     * The widest scale the mode allows. The same step again changes nothing. A new one becomes the chosen step, and the scale ramps to it from
     * the scale in use, or follows the law of approach active from the next updateLaw. A step the pilot chose stays when it is the new one
     * already, or tighter than both the old and the new one: 0.3 chosen in arm stays when the approach is disarmed
     */
    public setUnitStep(step: ScaleStep): void {
        if (step === this.unitStep) {
            return;
        }
        const from = this.inUse;
        const keepsChosen = this.chosen === step || this.chosen < Math.min(this.unitStep, step);
        this.unitStep = step;
        this.line = null;
        this.lawHasFaf = false;
        this.lawIsNew = step === APPROACH_ACTIVE_STEP;
        this.isHeld = keepsChosen && this.lawIsNew; //0.3 chosen before approach active holds the scale off the law
        if (this.lawIsNew) {
            this.lawScale = from;
        }
        if (keepsChosen) {
            return;
        }
        this.chosen = step;
        if (!this.lawIsNew) {
            this.line = {from, to: step, duration: RAMP_TIME, elapsed: 0};
        }
    }

    /**
     * The law of approach active, once a calculation: 0.30 NM plus 0.35 times the direct distance to the active FAF, and 0.30 without one, also
     * wider than 1.0 when flying back out. In the first calculation a scale in use that is wider than the law starts a straight line of 5 s to
     * the value the law will have then at the present ground speed, so a late activation changes the scale faster (KLN 90B 6-11). It runs to its
     * end also when the FAF is sequenced meanwhile
     * @param distToFaf the direct distance to the active FAF, null without one
     * @param groundspeed
     */
    public updateLaw(distToFaf: NauticalMiles | null, groundspeed: Knots): void {
        if (this.unitStep !== APPROACH_ACTIVE_STEP) {
            return;
        }
        const wasNew = this.lawIsNew;
        this.lawIsNew = false;
        this.lawHasFaf = distToFaf !== null;
        if (this.line !== null) {
            return;
        }
        const scale = activeLaw(distToFaf);
        if (wasNew && this.lawScale > scale) {
            const distThen = distToFaf === null ? null : Math.max(distToFaf - groundspeed / HOURS_TO_SECONDS * LAW_ENTRY_TIME, 0);
            this.line = {from: this.lawScale, to: activeLaw(distThen), duration: LAW_ENTRY_TIME, elapsed: 0};
            return;
        }
        this.lawScale = scale;
    }

    /** Moves a ramp or the 5 s line on, also behind a step that is held */
    public advance(seconds: Seconds): void {
        const line = this.line;
        if (line === null) {
            return;
        }
        line.elapsed += seconds;
        if (line.elapsed < line.duration - TIME_MARGIN) {
            return;
        }
        this.line = null;
        if (this.unitStep === APPROACH_ACTIVE_STEP) {
            this.lawScale = this.lawHasFaf ? line.to : APPROACH_ACTIVE_STEP; //The law goes on with the next updateLaw
        } else {
            this.isHeld = false; //Nothing is left that the step would be held off
        }
    }

    /**
     * One click of the knob on the scale field (#660), the rule of the KLN 89 trainer's program, 2026-12-29. It moves one position from the
     * chosen step, or from one position wider while the scale narrows to it by itself, so that the step the change goes to can be set.
     *
     * - The chosen step or a tighter one is set at once and held off the change. In the ramp up from 0.3 to 5 a click so gives 1 at once, also
     *   while the scale in use is still tighter than that.
     * - A wider one, whichever, goes back to the change where that is by now. Without a change it is set, but never wider than the unit's step.
     */
    public click(tighter: boolean): void {
        const isChanging = !this.settled;
        let position = WHEEL.indexOf(this.chosen);
        if (this.inUse > this.chosen) { //Only in a change that narrows: a held or settled scale is the chosen step
            position--;
        }
        const target = WHEEL[(position + (tighter ? 1 : -1) + WHEEL.length) % WHEEL.length];
        if (target <= this.chosen) {
            this.chosen = target;
            this.isHeld = isChanging;
        } else if (isChanging) {
            this.chosen = this.unitStep;
            this.isHeld = false;
        } else {
            this.chosen = target < this.unitStep ? target : this.unitStep;
        }
        this.latchShown();
    }

    /** Takes over the scale in use for the scale field, at the end of each calculation */
    public latchShown(): void {
        this.latchedScale = this.inUse;
    }

    /** A power-up starts at 5 NM (the KLN 89 trainer, 2026-12-29); a NAV flag changes neither the scale nor the chosen step (#159) */
    public resetForPowerOn(): void {
        this.unitStep = POWER_ON_STEP;
        this.chosen = POWER_ON_STEP;
        this.isHeld = false;
        this.line = null;
        this.lawScale = APPROACH_ACTIVE_STEP;
        this.lawHasFaf = false;
        this.lawIsNew = false;
        this.latchedScale = POWER_ON_STEP;
    }
}
