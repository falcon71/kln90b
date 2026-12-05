import {DefaultUserSettingManager, EventBus} from "@microsoft/msfs-sdk";
import {CoreUserSettingsTypes} from "@klncore/settings/CoreUserSettings";
import {AltitudeUnit, BaroUnit, DistanceUnit} from "../data/UnitFormat";

/** The settings of the core, and the unit's own; every session that gives the unit a setting adds its key here */
export type KLN89BUserSettingsTypes = CoreUserSettingsTypes & {
    /** The battery clock: the time of the unit minus the sim's time, in milliseconds (BatteryClock) */
    clockOffset: number;
    /** The zone of SET 2, an index into the zone list (Timezones) */
    timezone: number;
    /** The offset of the zone LCL in minutes, kept while another zone is selected (Timezones) */
    localTimeOffset: number;
    /** The last position of the unit in degrees, north and east positive (the Initialization page) */
    lastLatitude: number;
    lastLongitude: number;
    /** The units of SET 8 (UnitFormat) */
    baroUnit: BaroUnit;
    altitudeUnit: AltitudeUnit;
    distanceUnit: DistanceUnit;
}

export class KLN89BUserSettings extends DefaultUserSettingManager<KLN89BUserSettingsTypes> {

    constructor(bus: EventBus) {
        super(bus, [
            {
                name: "powercycles",
                defaultValue: 0,
            },
            {
                name: "barosetting",
                defaultValue: 29.92,
            },
            {
                name: "clockOffset",
                defaultValue: 0,
            },
            {
                name: "timezone",
                defaultValue: 0,
            },
            {
                name: "localTimeOffset",
                defaultValue: 0,
            },
            {
                name: "lastLatitude",
                defaultValue: 0,
            },
            {
                name: "lastLongitude",
                defaultValue: 0,
            },
            {
                name: "baroUnit",
                defaultValue: 'inHg' as BaroUnit,
            },
            {
                name: "altitudeUnit",
                defaultValue: 'ft' as AltitudeUnit,
            },
            {
                name: "distanceUnit",
                defaultValue: 'nm' as DistanceUnit,
            },
        ]);
    }

}

/**
 * The storage key of a profile. Every key of the KLN 89B starts with "KLN89B.", so that it never reads or overwrites
 * what the KLN 90B stored for the same aircraft.
 * @param atcModel The ATC MODEL SimVar of the aircraft
 */
export function saveKey(atcModel: string): string {
    return `KLN89B.${atcModel}.profile_1`;
}
