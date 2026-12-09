import {UnitType, UserSettingManager} from "@microsoft/msfs-sdk";
import {UNIT_KPH} from "../Screen";
import {KLN89BUserSettingsTypes} from "../settings/KLN89BUserSettings";
import {NAV4_RANGE_LABELS_KM, NAV4_RANGES_NM} from "./MapRanges";

/** The barometer setting's unit of SET 8: inHg (`"`), millibars (`mB`) or hectopascals (`hP`) (3-58) */
export type BaroUnit = 'inHg' | 'mB' | 'hP';
/** The altitude unit of SET 8: feet or meters (3-58) */
export type AltitudeUnit = 'ft' | 'm';
/** The distance unit of SET 8; the speed unit follows it, `nm-kt` or `km-k/h` (3-58) */
export type DistanceUnit = 'nm' | 'km';

/**
 * Formats a distance, a speed, an altitude and a barometer setting in the units of SET 8 (3-58, ORS 02). Every display
 * and editor of a value with a unit takes the unit from here. A stored unit outside the lists reads as the default and
 * is not written back.
 */
export class UnitFormat {

    /** @param userSettings passed as the SDK's manager of the unit's settings type (kln89/CLAUDE.md, Settings) */
    constructor(private readonly userSettings: UserSettingManager<KLN89BUserSettingsTypes>) {
    }

    private distanceSetting(): DistanceUnit {
        return this.userSettings.getSetting('distanceUnit').get() === 'km' ? 'km' : 'nm';
    }

    private altitudeSetting(): AltitudeUnit {
        return this.userSettings.getSetting('altitudeUnit').get() === 'm' ? 'm' : 'ft';
    }

    private baroSetting(): BaroUnit {
        const stored = this.userSettings.getSetting('baroUnit').get();
        return stored === 'mB' || stored === 'hP' ? stored : 'inHg';
    }

    /** `nm` or `km`; the text is the unit's own, two cells */
    public distanceUnit(): string {
        return this.distanceSetting();
    }

    /** `kt`, or the glyph `k/h` of two cells, which follows the distance unit */
    public speedUnit(): string {
        return this.distanceSetting() === 'km' ? UNIT_KPH : 'kt';
    }

    /** `ft` or `m` */
    public altitudeUnit(): string {
        return this.altitudeSetting();
    }

    /** A distance in the chosen unit; the display rounds */
    public distance(nm: number): number {
        return this.distanceSetting() === 'km' ? UnitType.NMILE.convertTo(nm, UnitType.KILOMETER) : nm;
    }

    /**
     * The label of a range of NAV 4 in the chosen unit: the range itself in NM, and in km the trainer's label of the same
     * step, which is rounded and no exact conversion (10 NM shows 18; the KLN 89 trainer, 2026-12-08,
     * report-session-12-nav4.md, section 2). The map keeps the NM scale. A range off the list, a saved setting of another
     * version, is converted and rounded (a call)
     * @param nm a range of NAV4_RANGES_NM
     */
    public rangeLabel(nm: number): number {
        if (this.distanceSetting() === 'nm') {
            return nm;
        }
        const index = NAV4_RANGES_NM.indexOf(nm);
        return index === -1 ? Math.round(this.distance(nm)) : NAV4_RANGE_LABELS_KM[index];
    }

    /** A speed in the chosen unit, knots or km/h; the display rounds */
    public speed(kt: number): number {
        return this.distanceSetting() === 'km' ? UnitType.KNOT.convertTo(kt, UnitType.KPH) : kt;
    }

    /** The knots of a speed in the chosen unit, knots or km/h: the inverse of speed() */
    public speedToKt(value: number): number {
        return this.distanceSetting() === 'km' ? UnitType.KPH.convertTo(value, UnitType.KNOT) : value;
    }

    /** An altitude in the chosen unit; the display rounds */
    public altitude(ft: number): number {
        return this.altitudeSetting() === 'm' ? UnitType.FOOT.convertTo(ft, UnitType.METER) : ft;
    }

    /** The barometer setting's unit of SET 8 */
    public baroUnit(): BaroUnit {
        return this.baroSetting();
    }

    /**
     * The barometer setting in the chosen unit, six cells: `29.92"`, `1013mB` or `1013hP`. The metric value is the
     * hectopascals rounded to a whole number; below four digits it is padded with blanks on the left.
     */
    public baro(inHg: number): string {
        const unit = this.baroSetting();
        if (unit === 'inHg') {
            return `${inHg.toFixed(2)}"`.padStart(6, ' ');
        }
        const hPa = Math.round(UnitType.IN_HG.convertTo(inHg, UnitType.HPA));
        return `${hPa}${unit}`.padStart(6, ' ');
    }
}

/**
 * The largest value of a speed field of three cells, and of a speed shown in three: the GS of CAL 1 and CAL 2 (design
 * of session 15, section 13), CAL 6's TAS (the trainer, 2026-10-17: dashes above it) and CAL 7's speeds (a call)
 */
export const SPEED_FIELD_MAX = 999;

/** Meters in a foot: the feet of a meter value convert through the same factor (ALT 1, ALT 2, SET 9, CAL 4 to 6) */
export const METERS_PER_FOOT = 0.3048;

/**
 * The whole number a speed field of three cells shows for a stored speed: the knots, or in km of SET 8 the km/h, each
 * rounded to the nearest whole and kept within 000 to 999 (design of session 15, section 13; the KLN 89 trainer,
 * 2026-12-09, section 10: 21 kt shows `039`)
 * @param kt the stored speed in knots
 * @param unitFormat the units of SET 8
 */
export function speedFieldValue(kt: number, unitFormat: UnitFormat): number {
    return Math.min(SPEED_FIELD_MAX, Math.max(0, Math.round(unitFormat.speed(kt))));
}

/**
 * The knots of the value a speed field shows, which every computation uses, so that the value shown is the value used
 * (the trainer, 2026-12-09, section 10: the ETE from 39 kph is `6:40` where 21 kt give `6:41`)
 */
export function speedFieldKt(kt: number, unitFormat: UnitFormat): number {
    return unitFormat.speedToKt(speedFieldValue(kt, unitFormat));
}

/**
 * One click of a speed field: the shown whole number one up or down, wrapping 999 to 000 and back, stored as its exact
 * knots, so that the next display shows that number again and repeated clicks never stall on a rounding (design of
 * session 15, section 13)
 * @returns the new stored speed in knots
 */
export function stepSpeedField(kt: number, unitFormat: UnitFormat, direction: 1 | -1): number {
    const values = SPEED_FIELD_MAX + 1;
    return unitFormat.speedToKt((speedFieldValue(kt, unitFormat) + direction + values) % values);
}

/**
 * A minimum safe altitude as ALT 1 and CAL 1 show it: the feet, or in meters of SET 8 the meters up to the next 10
 * (3-59; design of session 14, section 8.2: 3500 ft show `1070m`, the KLN 89 trainer, 2026-12-09, section 10)
 */
export function safeAltitude(feet: number, unitFormat: UnitFormat): number {
    return unitFormat.altitudeUnit() === 'm' ? Math.ceil(UnitType.FOOT.convertTo(feet, UnitType.METER) / 10) * 10 : feet;
}

/** The barometer field's range in hundredths of inHg, 22.00" to 32.99" (the KLN 89 trainer, 2026-12-09, section B) */
const BARO_MIN_CENTS = 2200;
const BARO_MAX_CENTS = 3299;
/** The same range in mB and hP: the whole numbers the inch ends show (the trainer, section B) */
const BARO_MIN_HPA = 745;
const BARO_MAX_HPA = 1117;

/**
 * One click of the barometer field of ALT 1 and of the Self Test page (3-3, 3-58; design of session 14, section 8.1; the
 * KLN 89 trainer, 2026-12-09, section B): 0.01" in inHg, or one whole mB or hP of the value shown, wrapping at both ends
 * of 22.00" to 32.99" (745 to 1117). The value is kept in inHg with two decimals (the trainer: 1013 hP read back as
 * 29.91"); in mB and hP the next whole number is stored as its inches rounded to 0.01, which shows as that number again
 * (an inch rounded by at most 0.005 is less than 0.2 hPa off), so that a click never stalls on a rounding
 * @param inHg the stored setting
 * @param unit the unit of SET 8
 * @param direction the click
 * @returns the new setting in inHg
 */
export function stepBaro(inHg: number, unit: BaroUnit, direction: 1 | -1): number {
    if (unit === 'inHg') {
        let cents = Math.round(inHg * 100) + direction;
        if (cents > BARO_MAX_CENTS) {
            cents = BARO_MIN_CENTS;
        } else if (cents < BARO_MIN_CENTS) {
            cents = BARO_MAX_CENTS;
        }
        return cents / 100;
    }
    let hPa = Math.round(UnitType.IN_HG.convertTo(inHg, UnitType.HPA)) + direction;
    if (hPa > BARO_MAX_HPA) {
        hPa = BARO_MIN_HPA;
    } else if (hPa < BARO_MIN_HPA) {
        hPa = BARO_MAX_HPA;
    }
    return Math.round(UnitType.HPA.convertTo(hPa, UnitType.IN_HG) * 100) / 100;
}
