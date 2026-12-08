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

    /** An altitude in the chosen unit; the display rounds */
    public altitude(ft: number): number {
        return this.altitudeSetting() === 'm' ? UnitType.FOOT.convertTo(ft, UnitType.METER) : ft;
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
