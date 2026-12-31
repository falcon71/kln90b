import {DefaultUserSettingManager, EventBus} from "@microsoft/msfs-sdk";
import {CoreUserSettingsTypes} from "@klncore/settings/CoreUserSettings";
import {SURFACE_HRD_SFT} from "@klncore/data/navdata/NearestSurfaces";
import {AltitudeUnit, BaroUnit, DistanceUnit} from "../data/UnitFormat";

/**
 * The settings of the core, and the unit's own; every session that gives the unit a setting adds its key here. The
 * receiver's settings (the clock, the last position, the almanac, the ephemeris, the fast acquisition) are the core's
 * and are declared there; the class below defines them with their defaults
 */
export type KLN89BUserSettingsTypes = CoreUserSettingsTypes & {
    /** The zone of SET 2, an index into the zone list (Timezones) */
    timezone: number;
    /** The offset of the zone LCL in minutes, kept while another zone is selected (Timezones) */
    localTimeOffset: number;
    /** The units of SET 8 (UnitFormat) */
    baroUnit: BaroUnit;
    altitudeUnit: AltitudeUnit;
    distanceUnit: DistanceUnit;
    /** The character a click on an empty ident cell starts from (SET 5) */
    defaultFirstCharacter: string;
    /** The last waypoint each waypoint page showed, an ICAO in the format V2; empty for none (WaypointTypes) */
    lastVor: string;
    lastNdb: string;
    lastInt: string;
    /** The last airport the APT pages showed, an ICAO in the format V2; empty for none */
    lastApt: string;
    /** The last user waypoint the USR pages showed, an ICAO in the format V2; empty for none */
    lastUsr: string;
    /** NAV 4's range in NM, 0 for AUTO (the KLN 89 trainer, 2026-12-08; design of session 12, section 8.10) */
    nav4Range: number;
    /** NAV 4's orientation: north up, desired track up, track up */
    nav4Orientation: Nav4Orientation;
    /** NAV 4's VOR layer and airport layer */
    nav4Vor: boolean;
    nav4Apt: boolean;
    /** NAV 4's row 3: 0 groundspeed, 1 ETE, 2 cross-track, 3 DTK */
    nav4Row3: 0 | 1 | 2 | 3;
    /** The ground speed in knots that ALT 2's VNAV entry kept, 0 for none */
    vnavGroundspeed: number;
    /** The indicated altitude in feet that ALT 2's VNAV entry kept, 0 for none */
    vnavFromAltitude: number;
    /** SET 10: whether the bus voltage alert is on; kept over a power cycle (the KLN 89 trainer, 2026-12-09; design of session 16, section 7) */
    busAlertEnabled: boolean;
    /** SET 11: the step 0 to 9 of the display's minimum brightness; 4 is the default (3-9, 3-10 figures 3-25 and 3-26; the KLN 89 trainer, 2026-12-09, for the kept setting) */
    minBrightness: number;
    /** The reserve fuel of OTH 7 and OTH 8, in the unit of the fuel computer, kept over a power cycle (design of session 16, section 11) */
    fuelReserve: number;
    /** CAL 1: whether the trip runs on a flight plan (design of session 15, section 8) */
    calTripFpl: boolean;
    /** CAL 1: the plan, 0 to 25 (design of session 15, section 8) */
    calTripPlan: number;
    /** CAL 1: the From waypoint, an ICAO in the format V2, empty for none (design of session 15, section 8) */
    calTripFrom: string;
    /** CAL 1: From is the present position (design of session 15, section 8) */
    calTripFromPPos: boolean;
    /** CAL 1: the To waypoint, an ICAO in the format V2, empty for none (design of session 15, section 8) */
    calTripTo: string;
    /** CAL 1: To is the present position (design of session 15, section 8) */
    calTripToPPos: boolean;
    /** CAL 1: the ground speed in knots (design of session 15, section 8) */
    calTripGs: number;
    /** CAL 2: the fuel flow per hour (design of session 15, section 8) */
    calFuelFlow: number;
    /** CAL 2: the reserve fuel (design of session 15, section 8) */
    calReserve: number;
    /** CAL 4: the indicated altitude in feet (design of session 15, section 8) */
    cal4Ind: number;
    /** CAL 4: the barometer in inches (design of session 15, section 8) */
    cal4Baro: number;
    /** CAL 5: the pressure altitude in feet (design of session 15, section 8) */
    calPrs: number;
    /** CAL 5: whether the temperature is below zero (design of session 15, section 8) */
    calTempNegative: boolean;
    /** CAL 5: the magnitude of the temperature (design of session 15, section 8) */
    calTempMagnitude: number;
    /** CAL 6: the calibrated airspeed in knots (design of session 15, section 8) */
    calCas: number;
    /** CAL 7: the true airspeed in knots (design of session 15, section 8) */
    cal7Tas: number;
    /** CAL 7: the heading, magnetic (design of session 15, section 8) */
    cal7Heading: number;
}

/** The orientations of NAV 4 */
export type Nav4Orientation = 'N' | 'DTK' | 'TK' | 'HDG';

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
                name: "clockOffset", //The receiver's battery-backed clock as its offset from the sim's time in ms (GPS, ReceiverClock)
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
                name: "lastLatitude", //The last position in degrees, north and east positive (GPS, the Initialization page)
                defaultValue: 0,
            },
            {
                name: "lastLongitude",
                defaultValue: 0,
            },
            {
                name: "lastAlmanacDownload", //The receiver's almanac: the sim time in ms of its download, 0 for none (GPS)
                defaultValue: 0,
            },
            {
                name: "lastEphemeris", //"prn:time,prn:time": the ephemeris in the receiver's memory, by satellite (GPS)
                defaultValue: "",
            },
            {
                name: "fastGpsAcquisition", //The fictitious setting that sets the receiver's memory to the true state at power-on (GPS)
                defaultValue: true, //Fast, as on the KLN 90B: on Real a new unit searches the almanac for many minutes (#640)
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
            {
                name: "defaultFirstCharacter",
                defaultValue: 'A',
            },
            {
                name: "lastVor",
                defaultValue: '',
            },
            {
                name: "lastNdb",
                defaultValue: '',
            },
            {
                name: "lastInt",
                defaultValue: '',
            },
            {
                name: "lastApt",
                defaultValue: '',
            },
            {
                name: "lastUsr",
                defaultValue: '',
            },
            {
                name: "activeWaypoint", //The waypoint for the first page after a power-on (ActiveWaypoint.rememberActive), its ICAO in the format V2, empty for none
                defaultValue: "",
            },
            {
                name: "turnAnticipation", //Whether the unit anticipates turns (NavCalculator)
                defaultValue: true,
            },
            {
                name: "nearestAptMinRunwayLength", //SET 6: the shortest runway of a nearest airport in feet (3-28)
                defaultValue: 1000,
            },
            {
                name: "nearestAptSurface", //SET 6: HRD or ANY (3-28); the trainer was found in ANY, the factory value is not known
                defaultValue: SURFACE_HRD_SFT,
            },
            {
                name: "nav4Range", //NAV 4: the range in NM, 0 for AUTO
                defaultValue: 0,
            },
            {
                name: "nav4Orientation",
                defaultValue: 'N' as Nav4Orientation,
            },
            {
                name: "nav4Vor",
                defaultValue: false,
            },
            {
                name: "nav4Apt",
                defaultValue: false,
            },
            {
                name: "nav4Row3",
                defaultValue: 0 as 0 | 1 | 2 | 3,
            },
            {
                name: "altAlertEnabled", //SET 9: Alert, ON or OFF, of the altitude alert (4-14)
                defaultValue: false,
            },
            {
                name: "altAlertWarn", //SET 9: Warn, the deviation in feet that sounds the four tones (4-14)
                defaultValue: 300,
            },
            {
                name: "altAlertVolume", //SET 9: the volume of the alert's tone
                defaultValue: 99,
            },
            {
                name: "vnavGroundspeed", //ALT 2: the ground speed in knots of the VNAV entry
                defaultValue: 0,
            },
            {
                name: "vnavFromAltitude", //ALT 2: the indicated altitude in feet of the VNAV entry
                defaultValue: 0,
            },
            {
                name: "fuelOnBoard", //The fuel on board the pilot entered, kept over a power cycle (FuelComputer)
                defaultValue: 0,
            },
            {
                name: "fuelUsedSample", //The total fuel used at the last countdown tick, -1 for none (FuelComputer)
                defaultValue: -1,
            },
            {
                name: "airspaceAlertEnabled", //SET 7: whether the airspace alert is on (3-70, the core's AirspaceAlert)
                defaultValue: true,
            },
            {
                name: "airspaceAlertBuffer", //SET 7: the airspace alert's vertical buffer in feet (3-70, the core's AirspaceAlert)
                defaultValue: 500,
            },
            {
                name: "busAlertEnabled", //SET 10: whether the bus voltage alert is on
                defaultValue: false,
            },
            {
                name: "minBrightness", //SET 11: the display's minimum brightness, step 0 to 9
                defaultValue: 4,
            },
            {
                name: "fuelReserve", //The reserve fuel of OTH 7 and OTH 8, in the unit of the fuel computer
                defaultValue: 0,
            },
            {
                name: "calTripFpl", //CAL 1: whether the trip runs on a flight plan
                defaultValue: false,
            },
            {
                name: "calTripPlan", //CAL 1: the plan, 0 to 25
                defaultValue: 0,
            },
            {
                name: "calTripFrom", //CAL 1: the From waypoint, an ICAO in the format V2, empty for none
                defaultValue: '',
            },
            {
                name: "calTripFromPPos", //CAL 1: From is the present position
                defaultValue: false,
            },
            {
                name: "calTripTo", //CAL 1: the To waypoint, an ICAO in the format V2, empty for none
                defaultValue: '',
            },
            {
                name: "calTripToPPos", //CAL 1: To is the present position
                defaultValue: false,
            },
            {
                name: "calTripGs", //CAL 1: the ground speed in knots
                defaultValue: 0,
            },
            {
                name: "calFuelFlow", //CAL 2: the fuel flow per hour
                defaultValue: 0,
            },
            {
                name: "calReserve", //CAL 2: the reserve fuel
                defaultValue: 0,
            },
            {
                name: "cal4Ind", //CAL 4: the indicated altitude in feet
                defaultValue: 0,
            },
            {
                name: "cal4Baro", //CAL 4: the barometer in inches
                defaultValue: 29.92,
            },
            {
                name: "calPrs", //CAL 5: the pressure altitude in feet
                defaultValue: 0,
            },
            {
                name: "calTempNegative", //CAL 5: whether the temperature is below zero
                defaultValue: false,
            },
            {
                name: "calTempMagnitude", //CAL 5: the magnitude of the temperature
                defaultValue: 0,
            },
            {
                name: "calCas", //CAL 6: the calibrated airspeed in knots
                defaultValue: 0,
            },
            {
                name: "cal7Tas", //CAL 7: the true airspeed in knots
                defaultValue: 0,
            },
            {
                name: "cal7Heading", //CAL 7: the heading, magnetic
                defaultValue: 0,
            },
        ]);
    }

}

/**
 * The storage key of a profile. Every key of the KLN 89B starts with "KLN89.", so that it never reads or overwrites
 * what the KLN 90B stored for the same aircraft.
 * @param atcModel The ATC MODEL SimVar of the aircraft
 */
export function saveKey(atcModel: string): string {
    return `KLN89.${atcModel}.profile_1`;
}
