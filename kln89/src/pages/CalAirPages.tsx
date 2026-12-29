import {FSComponent, UnitType, VNode} from "@microsoft/msfs-sdk";
import {cas2Mach, indicatedAlt2PressureAlt, mach2Tas, pressureAlt2DensityAlt} from "@klncore/data/Conversions";
import {Celsius, Feet, Inhg} from "@klncore/data/Units";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {StepField} from "../controls/selects/StepField";
import {TextDisplay} from "../controls/displays/TextDisplay";
import {DEGREE} from "../data/Format";
import {formatAltitude5} from "../data/CalFormat";
import {METERS_PER_FOOT, SPEED_FIELD_MAX, speedFieldKt, speedFieldValue, stepSpeedField, stepBaro, UnitFormat} from "../data/UnitFormat";

/** The range of CAL 4's Ind and of the Prs of CAL 5 and 6 in feet, and their step (the KLN 89 trainer, 2026-12-09) */
const ALT_MIN_FT = -9900;
const ALT_MAX_FT = 99900;
const ALT_STEP_FT = 100;
/** The step in meters of SET 8 (the trainer, 2026-12-09, section 10) */
const ALT_STEP_M = 10;
/**
 * The same range in meters: the ends of the feet range on the 10 m grid, each rounded, so that a value of the feet range
 * shows within it (-3020 and 30450; design of session 15, section 13, a call: the trainer was not walked to the ends in
 * meters)
 */
const ALT_MIN_M = Math.round(ALT_MIN_FT * METERS_PER_FOOT / ALT_STEP_M) * ALT_STEP_M;
const ALT_MAX_M = Math.round(ALT_MAX_FT * METERS_PER_FOOT / ALT_STEP_M) * ALT_STEP_M;
/** A result rounded to the nearest 100 ft before it is shown or converted (the trainer, 2026-12-09) */
const RESULT_STEP_FT = 100;
/** The values of the temperature's magnitude and of CAS, 00 to 99 and 000 to 999 */
const TEMP_VALUES = 100;

function inMeters(unitFormat: UnitFormat): boolean {
    return unitFormat.altitudeUnit() === 'm';
}

/** The whole number an altitude field shows for a stored altitude: the feet, or in meters of SET 8 on the 10 m grid */
function altitudeFieldValue(feet: Feet, unitFormat: UnitFormat): number {
    if (inMeters(unitFormat)) {
        return Math.round(feet * METERS_PER_FOOT / ALT_STEP_M) * ALT_STEP_M;
    }
    return Math.round(feet);
}

/** The feet of the value an altitude field shows, which every computation uses (design of session 15, section 13) */
function altitudeFieldFeet(feet: Feet, unitFormat: UnitFormat): Feet {
    const shown = altitudeFieldValue(feet, unitFormat);
    return inMeters(unitFormat) ? shown / METERS_PER_FOOT : shown;
}

/**
 * The next value in the direction, wrapping at the ends of the range: past the maximum to the minimum and past the
 * minimum to the maximum. A value outside the range (CAL 4's Prs of an extreme barometer, written into the shared Prs)
 * goes to the near end when stepped back towards the range (a call)
 */
function wrap(next: number, direction: 1 | -1, min: number, max: number): number {
    if (next > max) {
        return direction === 1 ? min : max;
    }
    if (next < min) {
        return direction === -1 ? max : min;
    }
    return next;
}

/**
 * One click of an altitude field (CAL 4's Ind, the Prs of CAL 5 and 6): 100 ft, or 10 m of the shown value in meters
 * of SET 8, -9900 to 99900 ft wrapping both ways; stored in feet, from meters as the whole feet of the shown value (SET
 * 9's pattern), so that a click always steps the shown value and never stalls on a rounding
 * @returns the new stored altitude in feet
 */
function stepAltitudeField(feet: Feet, unitFormat: UnitFormat, direction: 1 | -1): Feet {
    if (inMeters(unitFormat)) {
        const meters = wrap(altitudeFieldValue(feet, unitFormat) + ALT_STEP_M * direction, direction, ALT_MIN_M, ALT_MAX_M);
        return Math.round(meters / METERS_PER_FOOT);
    }
    //The next hundred in the direction, also from a stored value off the grid (feet stored from meters)
    const next = direction === 1 ? Math.floor(feet / ALT_STEP_FT) * ALT_STEP_FT + ALT_STEP_FT : Math.ceil(feet / ALT_STEP_FT) * ALT_STEP_FT - ALT_STEP_FT;
    return wrap(next, direction, ALT_MIN_FT, ALT_MAX_FT);
}

/** An altitude field's text: five cells, zero padded, the sign in the first */
function altitudeFieldText(feet: Feet, unitFormat: UnitFormat): string {
    return formatAltitude5(altitudeFieldValue(feet, unitFormat));
}

/** A result's feet rounded to 100 ft (Prs of CAL 4, Den) */
function roundResult(feet: Feet): Feet {
    return Math.round(feet / RESULT_STEP_FT) * RESULT_STEP_FT;
}

/**
 * A result's whole number: the feet rounded to 100 ft, or in meters of SET 8 those feet converted to the nearest 10 m
 * (design of session 15, section 13; the trainer, 2026-12-09, section 10, low: Prs in meters moved in steps of 100 ft).
 * CAL 4's Prs and CAL 5's Den, and in feet the air data page's Prs and Den (4-46)
 */
export function resultValue(feet: Feet, unitFormat: UnitFormat): number {
    const rounded = roundResult(feet);
    if (inMeters(unitFormat)) {
        return Math.round(rounded * METERS_PER_FOOT / ALT_STEP_M) * ALT_STEP_M;
    }
    return rounded;
}

/** A result in five cells (resultValue) */
function resultText(feet: Feet, unitFormat: UnitFormat): string {
    return formatAltitude5(resultValue(feet, unitFormat));
}

/** The unit after an altitude: `ft` or `m`, padded to four cells */
function altitudeUnitText(unitFormat: UnitFormat): string {
    return unitFormat.altitudeUnit().padEnd(4, ' ');
}

/** The Prs of CAL 5 and 6, the step field over the shared setting */
function prsField(props: PageProps): StepField {
    const prs = props.userSettings.getSetting('calPrs');
    return new StepField(5, () => altitudeFieldText(prs.get(), props.unitFormat),
        direction => prs.set(stepAltitudeField(prs.get(), props.unitFormat, direction)));
}

/** The temperature's sign cell: `0` or `-`, toggled by the inner knob either way */
function tempSignField(props: PageProps): StepField {
    const negative = props.userSettings.getSetting('calTempNegative');
    return new StepField(1, () => negative.get() ? '-' : '0', () => negative.set(!negative.get()));
}

/** The temperature's magnitude, one block of two digits, 00 to 99 wrapping both ways */
function tempMagnitudeField(props: PageProps): StepField {
    const magnitude = props.userSettings.getSetting('calTempMagnitude');
    return new StepField(2, () => String(magnitude.get()).padStart(2, '0'),
        direction => magnitude.set((Math.round(magnitude.get()) + direction + TEMP_VALUES) % TEMP_VALUES));
}

/** The temperature of CAL 5 and 6 in degrees C, from the sign and the magnitude */
function temperature(props: PageProps): Celsius {
    const settings = props.userSettings;
    const magnitude = settings.getSetting('calTempMagnitude').get();
    return settings.getSetting('calTempNegative').get() ? -magnitude : magnitude;
}

/** The feet of the shared Prs as shown, which CAL 5 and 6 compute from */
function prsFeet(props: PageProps): Feet {
    return altitudeFieldFeet(props.userSettings.getSetting('calPrs').get(), props.unitFormat);
}

type Cal4Children = {
    ind: StepField,
    indUnit: TextDisplay,
    baro: StepField,
    baroUnit: TextDisplay,
    prs: TextDisplay,
    prsUnit: TextDisplay,
};

/**
 * CAL 4, the pressure altitude (4-26, figures 4-85 and 4-86; the KLN 89 trainer, 2026-12-09,
 * report-session-15-cal.md, section 5; design of session 15, sections 3a, 10 and 13). The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  | PRESSURE ALT   |
 * row 1  |Ind:   05000ft  |   `Ind:` 0-3, the value 7-11 (zero padded, the sign in 7), `ft` 12-13 or `m` 12
 * row 2  |Baro:   30.03"  |   `Baro:` 0-4, the value 8-12 and `"` 13, or in mB and hP 8-11 and the unit 12-13
 * row 3  |Prs    04900ft  |   `Prs` 0-2, the value 7-11, the unit 12-13
 * ```
 *
 * Ind and Baro are StepFields, both CAL 4's own and kept: Ind 100 ft a click, -9900 to 99900 wrapping both ways; Baro by
 * ALT 1's rule (stepBaro), but not ALT 1's value (the trainer). ENT and CLR do nothing. Prs is the core's
 * indicatedAlt2PressureAlt of the shown Ind and the shown barometer, rounded to the nearest 100 ft, and no stop.
 * **Its display tick writes that Prs into the shared Prs of CAL 5 and 6** (`calPrs`): the trainer put it there whenever
 * CAL 4 was shown, also passed through with the inner knob. The cursor walks `Leg`, Ind, Baro; CRSR lands on Ind.
 */
export class Cal4Page extends FourLinePage {
    readonly pageType = 'CAL';
    readonly pageNumber = 4;
    readonly children: UIElementChildren<Cal4Children>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        const settings = props.userSettings;
        const ind = settings.getSetting('cal4Ind');
        const baro = settings.getSetting('cal4Baro');
        //The order of the fields is the cursor's
        this.children = new UIElementChildren<Cal4Children>({
            ind: new StepField(5, () => altitudeFieldText(ind.get(), props.unitFormat),
                direction => ind.set(stepAltitudeField(ind.get(), props.unitFormat, direction))),
            indUnit: new TextDisplay(altitudeUnitText(props.unitFormat)),
            baro: new StepField(() => this.baroMetric() ? 4 : 5, () => this.baroText(),
                direction => baro.set(stepBaro(baro.get(), props.unitFormat.baroUnit(), direction))),
            baroUnit: new TextDisplay('"  '),
            prs: new TextDisplay('00000'),
            prsUnit: new TextDisplay(altitudeUnitText(props.unitFormat)),
        });
        this.cursorController = new CursorController(this.children);
    }

    private baroMetric(): boolean {
        return this.props.unitFormat.baroUnit() !== 'inHg';
    }

    /** The barometer's value shown: `30.03` in inHg, the whole mB or hP right-aligned in four cells (ALT 1) */
    private baroText(): string {
        const inHg = this.props.userSettings.getSetting('cal4Baro').get();
        if (!this.baroMetric()) {
            return (Math.round(inHg * 100) / 100).toFixed(2);
        }
        return String(Math.round(UnitType.IN_HG.convertTo(inHg, UnitType.HPA))).padStart(4, ' ');
    }

    /** The inches of the barometer shown, which Prs is computed from */
    private baroShownInHg(): Inhg {
        const inHg = this.props.userSettings.getSetting('cal4Baro').get();
        if (!this.baroMetric()) {
            return Math.round(inHg * 100) / 100;
        }
        return UnitType.HPA.convertTo(Math.round(UnitType.IN_HG.convertTo(inHg, UnitType.HPA)), UnitType.IN_HG);
    }

    /** The pressure altitude of the shown Ind and barometer, in feet rounded to 100 ft */
    private pressureAltitude(): Feet {
        const ind = altitudeFieldFeet(this.props.userSettings.getSetting('cal4Ind').get(), this.props.unitFormat);
        return roundResult(indicatedAlt2PressureAlt(ind, this.baroShownInHg()));
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {' PRESSURE ALT   \n'}
                {'Ind:   '}{c.get('ind').render()}{c.get('indUnit').render()}{'\n'}
                {'Baro:   '}{c.get('baro').render()}{c.get('baroUnit').render()}{'\n'}
                {'Prs    '}{c.get('prs').render()}{c.get('prsUnit').render()}
            </pre>
        );
    }

    override tick(blink: boolean): void {
        const c = this.children;
        const unitFormat = this.props.unitFormat;
        const prs = this.pressureAltitude();
        const shared = this.props.userSettings.getSetting('calPrs');
        if (shared.get() !== prs) {
            shared.set(prs);
        }
        c.get('indUnit').text = altitudeUnitText(unitFormat);
        c.get('baroUnit').text = this.baroMetric() ? `${unitFormat.baroUnit()}  ` : '"  ';
        c.get('prs').text = resultText(prs, unitFormat);
        c.get('prsUnit').text = altitudeUnitText(unitFormat);
        super.tick(blink);
    }
}

type Cal5Children = {
    prs: StepField,
    prsUnit: TextDisplay,
    tempSign: StepField,
    tempMagnitude: StepField,
    den: TextDisplay,
    denUnit: TextDisplay,
};

/**
 * CAL 5, the density altitude (4-27, figures 4-87 and 4-88; the KLN 89 trainer, 2026-12-09, report-session-15-cal.md,
 * section 6; design of session 15, sections 3a, 6, 10 and 13). The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  | DENSITY ALT    |
 * row 1  |Prs:   05500ft  |   `Prs:` 0-3, the value 7-11, the unit 12-13
 * row 2  |Temp:    010(U+00B0)C  |   `Temp:` 0-4, the sign 9 (`0` or `-`), the magnitude 10-11, the degree sign 12, `C` 13
 * row 3  |Den    06200ft  |   `Den` 0-2, the value 7-11 (cut to five characters), the unit 12-13
 * ```
 *
 * Prs and the temperature are one set with CAL 6, kept; CAL 4 shown overwrites the Prs. Prs steps as CAL 4's Ind. The
 * sign and the magnitude are two stops kept apart, so that `-00` stays shown (a call). Den is the core's ISA density
 * altitude (#580) of the shown Prs and the temperature, rounded to the nearest 100 ft. The temperature is always in
 * degrees C (4-27). The cursor walks `Leg`, Prs, the sign, the magnitude; CRSR lands on Prs.
 */
export class Cal5Page extends FourLinePage {
    readonly pageType = 'CAL';
    readonly pageNumber = 5;
    readonly children: UIElementChildren<Cal5Children>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        //The order of the fields is the cursor's
        this.children = new UIElementChildren<Cal5Children>({
            prs: prsField(props),
            prsUnit: new TextDisplay(altitudeUnitText(props.unitFormat)),
            tempSign: tempSignField(props),
            tempMagnitude: tempMagnitudeField(props),
            den: new TextDisplay('00000'),
            denUnit: new TextDisplay(altitudeUnitText(props.unitFormat)),
        });
        this.cursorController = new CursorController(this.children);
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {' DENSITY ALT    \n'}
                {'Prs:   '}{c.get('prs').render()}{c.get('prsUnit').render()}{'\n'}
                {'Temp:    '}{c.get('tempSign').render()}{c.get('tempMagnitude').render()}{`${DEGREE}C  \n`}
                {'Den    '}{c.get('den').render()}{c.get('denUnit').render()}
            </pre>
        );
    }

    override tick(blink: boolean): void {
        const c = this.children;
        const unitFormat = this.props.unitFormat;
        c.get('prsUnit').text = altitudeUnitText(unitFormat);
        c.get('den').text = resultText(pressureAlt2DensityAlt(prsFeet(this.props), temperature(this.props)), unitFormat);
        c.get('denUnit').text = altitudeUnitText(unitFormat);
        super.tick(blink);
    }
}

type Cal6Children = {
    cas: StepField,
    casUnit: TextDisplay,
    prs: StepField,
    prsUnit: TextDisplay,
    tempSign: StepField,
    tempMagnitude: StepField,
    tas: TextDisplay,
    tasUnit: TextDisplay,
};

/**
 * CAL 6, the TAS (4-28, figures 4-89 and 4-90; the KLN 89 trainer, 2026-12-09, report-session-15-cal.md, section 7;
 * design of session 15, sections 3a, 10 and 13). The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  |CAS:     130kt  |   `CAS:` 0-3, the value 9-11 zero padded, `kt` or kph 12-13
 * row 1  |Prs:   05500ft  |   as CAL 5
 * row 2  |Temp:    006(U+00B0)C  |   as CAL 5
 * row 3  |TAS      141kt  |   `TAS` 0-2, the value 9-11 zero padded, `kt` or kph 12-13
 * ```
 *
 * CAS is a speed field of SET 8's unit, 000 to 999 wrapping (UnitFormat.stepSpeedField), kept; Prs and the temperature
 * are CAL 5's. TAS is the core's cas2Mach of the shown CAS and Prs, times the speed of sound at the entered temperature
 * taken as the static one (mach2Tas with a recovery factor of 0: figures 4-89 and 4-90 give 141 and 143, the corrected
 * formula 140 and 142), truncated to the whole unit shown; `---` above 999 and where no TAS results. **Its display tick
 * writes the TAS shown into CAL 7's** (`cal7Tas`, as the knots of the value shown), not while it is dashed (a call). The
 * cursor walks `Leg`, CAS, Prs, the sign, the magnitude; CRSR lands on CAS.
 */
export class Cal6Page extends FourLinePage {
    readonly pageType = 'CAL';
    readonly pageNumber = 6;
    readonly children: UIElementChildren<Cal6Children>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        const cas = props.userSettings.getSetting('calCas');
        //The order of the fields is the cursor's
        this.children = new UIElementChildren<Cal6Children>({
            cas: new StepField(3, () => String(speedFieldValue(cas.get(), props.unitFormat)).padStart(3, '0'),
                direction => cas.set(stepSpeedField(cas.get(), props.unitFormat, direction))),
            casUnit: new TextDisplay(props.unitFormat.speedUnit()),
            prs: prsField(props),
            prsUnit: new TextDisplay(altitudeUnitText(props.unitFormat)),
            tempSign: tempSignField(props),
            tempMagnitude: tempMagnitudeField(props),
            tas: new TextDisplay('---'),
            tasUnit: new TextDisplay(props.unitFormat.speedUnit()),
        });
        this.cursorController = new CursorController(this.children);
    }

    /** The TAS as the whole number shown in SET 8's speed unit, truncated, or null where it is dashed */
    private shownTas(): number | null {
        const unitFormat = this.props.unitFormat;
        const casKt = speedFieldKt(this.props.userSettings.getSetting('calCas').get(), unitFormat);
        const tasKt = mach2Tas(cas2Mach(casKt, prsFeet(this.props)), temperature(this.props), 0);
        const shown = Math.floor(unitFormat.speed(tasKt));
        return Number.isFinite(shown) && shown >= 0 && shown <= SPEED_FIELD_MAX ? shown : null;
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {'CAS:     '}{c.get('cas').render()}{c.get('casUnit').render()}{'  \n'}
                {'Prs:   '}{c.get('prs').render()}{c.get('prsUnit').render()}{'\n'}
                {'Temp:    '}{c.get('tempSign').render()}{c.get('tempMagnitude').render()}{`${DEGREE}C  \n`}
                {'TAS      '}{c.get('tas').render()}{c.get('tasUnit').render()}{'  '}
            </pre>
        );
    }

    override tick(blink: boolean): void {
        const c = this.children;
        const unitFormat = this.props.unitFormat;
        const tas = this.shownTas();
        if (tas !== null) {
            const cal7Tas = this.props.userSettings.getSetting('cal7Tas');
            const kt = unitFormat.speedToKt(tas);
            if (cal7Tas.get() !== kt) {
                cal7Tas.set(kt);
            }
        }
        c.get('casUnit').text = unitFormat.speedUnit();
        c.get('prsUnit').text = altitudeUnitText(unitFormat);
        c.get('tas').text = tas === null ? '---' : String(tas).padStart(3, '0');
        c.get('tasUnit').text = unitFormat.speedUnit();
        super.tick(blink);
    }
}
