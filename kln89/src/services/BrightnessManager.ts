import {UserSetting} from "@microsoft/msfs-sdk";
import {DisplayTickable, TICK_TIME_DISPLAY} from "@klncore/TickController";

/** The step minimum of step 1 and step 9: the maintainer's tuning in the sim (design of session 16, section 8), not the guide's */
const STEP_1 = 0.35;
const STEP_9 = 1;
/** The sensor value at and below which the display is at its minimum, and at and above which it is at full brightness */
const NIGHT_LUX = 1;
const DAY_LUX = 2000;
/** The photocell's time constant in seconds */
const TIME_CONSTANT = 2;
const MIN_LUX = 0.001;
const NIGHT_LOG = Math.log10(NIGHT_LUX);
const DAY_LOG = Math.log10(DAY_LUX);

/**
 * The opacity of the lit layer at night for a step of SET 11, 0 to 9, spaced evenly on a log scale (a call; the maintainer's
 * tuning in the sim, design of session 16, section 8). SET 11 and its steps are the guide's (3-9, figures 3-25 and 3-26),
 * the values are not.
 */
export function stepMinimum(step: number): number {
    const n = Math.min(Math.max(step, 0), 9);
    return STEP_1 * Math.pow(STEP_9 / STEP_1, (n - 1) / 8);
}

/** The share 0 to 1 of the way from the step minimum to full brightness for a smoothed log10 of the sensor value */
export function sensorFraction(smoothedLog10: number): number {
    return Math.min(Math.max((smoothedLog10 - NIGHT_LOG) / (DAY_LOG - NIGHT_LOG), 0), 1);
}

/**
 * The display's brightness by its photocell (3-9: the photocell sits in the bezel's upper left). The sensor is the sim's
 * `AMBIENT LIGHT SENSOR`, smoothed on a log scale with a time constant of 2 s; the opacity of the lit layer `.glow` runs on
 * a log scale from the SET 11 step's minimum to 1. Only `.glow` is dimmed: the root element stays opaque black, which the
 * pop-out window needs (design of session 16, section 8). A display tickable, so that the DOM changes only in a tick.
 */
export class BrightnessManager implements DisplayTickable {
    private smoothedLog = NaN;
    private currentFraction = 1;
    private currentOpacity = 1;
    private element: HTMLElement | null = null;
    private written = '';

    /**
     * @param minBrightness the SET 11 step, 0 to 9
     * @param readSensor the photocell's value; NaN or a value that is no number counts as full brightness
     */
    constructor(private readonly minBrightness: UserSetting<number>, private readonly readSensor: () => number) {
    }

    /** The opacity of the lit layer as last computed */
    public get opacity(): number {
        return this.currentOpacity;
    }

    /** The share of the way from the minimum to full brightness as last computed */
    public get fraction(): number {
        return this.currentFraction;
    }

    public tick(blink: boolean): void {
        const value = this.readSensor();
        const target = typeof value !== 'number' || isNaN(value) ? DAY_LOG : Math.log10(Math.max(value, MIN_LUX));
        if (isNaN(this.smoothedLog)) {
            this.smoothedLog = target;
        } else {
            this.smoothedLog += (target - this.smoothedLog) * (1 - Math.exp(-TICK_TIME_DISPLAY / 1000 / TIME_CONSTANT));
        }
        this.currentFraction = sensorFraction(this.smoothedLog);
        const minimum = stepMinimum(this.minBrightness.get());
        this.currentOpacity = minimum * Math.pow(1 / minimum, this.currentFraction);

        if (this.element === null || !this.element.isConnected) {
            this.element = document.querySelector('.kln89b > .glow') as HTMLElement | null; //The unit's own layer (PageContainer), not another `.glow` of the instrument page
            this.written = '';
        }
        if (this.element === null) {
            return;
        }
        const text = this.currentOpacity.toFixed(3);
        if (text !== this.written) {
            this.written = text;
            this.element.style.opacity = text;
        }
    }
}
