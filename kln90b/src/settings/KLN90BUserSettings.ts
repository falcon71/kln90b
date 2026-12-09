import {DefaultUserSettingManager, EventBus, UserSettingManager} from '@microsoft/msfs-sdk';
import {Celsius, Degrees, Fahrenheit, Feet, Inhg, Knots, Mph} from "@klncore/data/Units";
import type {AltAlertSettingsTypes} from "../services/AltAlert";
import {CoreUserSettingsTypes} from "@klncore/settings/CoreUserSettings";
import {SURFACE_HRD, SURFACE_HRD_SFT} from "@klncore/data/navdata/NearestSurfaces";


export const BARO_UNIT_INHG = true;
export const BARO_UNIT_HPA = false;

export {SURFACE_HRD, SURFACE_HRD_SFT};

export const FLT_TIMER_GS30 = false;
export const FLT_TIMER_POWER = true;

export const GPS_ACQUISITION_REAL = false;
export const GPS_ACQUISITION_FAST = true;


export const enum Nav5Orientation {
    NORTH_UP = 0,
    DTK_UP = 1,
    TK_UP = 2,
    HDG_UP = 3,
}

/**
 * #368: HDG up needs a heading input. Without one the map is drawn north up; the stored setting is the pilot's and is kept
 * for when the input returns (an aircraft may switch it on after loading)
 * @param headingInput Whether a heading input is configured (Input.HeadingInput, L:KLN90B_HeadingInput), not whether a
 * heading arrives: a configured input that fails keeps HDG up, and the map shows no heading, as TK up without a track
 * (3-35, #498)
 */
export function effectiveMapOrientation(orientation: Nav5Orientation, headingInput: boolean): Nav5Orientation {
    return orientation === Nav5Orientation.HDG_UP && !headingInput ? Nav5Orientation.NORTH_UP : orientation;
}

export const enum SuperNav5Field1 {
    ETE = 0,
    XTK = 1,
    VNAV = 2,
}

export const enum SuperNav5Field2 {
    DTK = 0,
    BRG = 1,
    RAD = 2,
}

export const enum SuperNav5Field3 {
    TK = 0,
    BRG = 1,
    RAD = 2,
    ARC,
}

export const enum SuperNav5VOR {
    OFF = 0,
    H = 1,
    LH = 2,
    TLH = 3,
}

/** The settings of the core (CoreUserSettingsTypes) and those of the KLN 90B alone */
export type KLN90BUserSettingsTypes = CoreUserSettingsTypes & {
    welcome1: string;
    welcome2: string;
    welcome3: string;
    welcome4: string;
    totalTime: number;
    timezone: number;
    barounit: boolean;
    activeWaypoint: string;
    airspaceAlertEnabled: boolean;
    airspaceAlertBuffer: number;
    altAlertVolume: number;
    altAlertEnabled: boolean;
    altAlertWarn: number;
    htAboveAptEnabled: boolean;
    htAboveAptOffset: number;
    turnAnticipation: boolean;
    nav5MapOrientation: Nav5Orientation;
    nav5MapRange: number;
    superNav5MapOrientation: Nav5Orientation;
    superNav5MapRange: number;
    superNav5Field1: SuperNav5Field1;
    superNav5Field2: SuperNav5Field2;
    superNav5Field3: SuperNav5Field3;
    superNav5Vor: SuperNav5VOR,
    superNav5Ndb: boolean,
    superNav5Apt: boolean,
    flightTimer: boolean,

    cal12IndicatedAltitude: Feet;
    cal12Barometer: Inhg;
    cal1SAT: Celsius;

    cal2Cas: Knots,
    cal2TAT: Celsius;

    cal3Tas: Knots,
    cal3HeadingMag: Degrees,

    cal4GS: Knots,
    cal4Fpm: number,
    cal4Angle: number,

    cal5TempC: Celsius,
    cal5TempF: Fahrenheit,
    cal5SpeedKt: Knots,
    cal5SpeedMph: Mph,

    triTas: Knots,
    triWindDirTrue: Degrees,
    triWindSpeed: Knots,
    triFuelFlow: number,
    triReserve: number,
    tri5Fpl: number,
    othReserve: number,
    fuelOnBoard: number,
    fuelUsedSample: number,

    aptPageWpt: string,
    vorPageWpt: string,
    ndbPageWpt: string,
    intPageWpt: string,
    supPageWpt: string,
    tri1To: string,
    tri3From: string,
    tri3To: string,

    /**
     * The format of the user waypoint and flight plan slots. 2 (V2) is the only format and the default (#575): the slots
     * are read as V2 whatever the value says, and the V1 data of version 1, which never had the key, does not parse
     */
    userDataFormat: number,
}

/**
 * The unit's battery-backed nonvolatile memory, which a failed battery wipes (#461). Its keys that are not that memory:
 * userDataFormat describes the storage itself, and fastGpsAcquisition is the fictional SET 10 page of this simulation (not the real unit's maintenance page of that number).
 * The unit's EEPROM is KLN90BEepromSettings, the failure simulation KLN90BFailureSettings.
 */
export class KLN90BUserSettings extends DefaultUserSettingManager<KLN90BUserSettingsTypes> {


    constructor(bus: EventBus) {
        super(bus, [
            {
                name: "welcome1",
                defaultValue: "                       ",
            },
            {
                name: "welcome2",
                defaultValue: "                       ",
            },
            {
                name: "welcome3",
                defaultValue: "                       ",
            },
            {
                name: "welcome4",
                defaultValue: "                       ",
            },
            {
                name: "powercycles",
                defaultValue: 0,
            },
            {
                name: "totalTime",
                defaultValue: 0,
            },
            {
                name: "timezone",
                defaultValue: 0,
            },
            {
                name: "barounit",
                defaultValue: BARO_UNIT_INHG,
            },
            {
                name: "barosetting",
                defaultValue: 29.92,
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
                name: "lastAlmanacDownload",
                defaultValue: 0,
            },
            {
                name: "lastEphemeris", //"prn:time,prn:time": the ephemeris in the receiver's memory, by satellite (#62)
                defaultValue: "",
            },
            {
                name: "clockOffset", //The battery-backed clock as its offset from the sim time in ms, so that a wrong era is kept across sessions (#461)
                defaultValue: 0,
            },
            {
                name: "nearestAptSurface",
                defaultValue: SURFACE_HRD_SFT,
            },
            {
                name: "nearestAptMinRunwayLength",
                defaultValue: 1000,
            },
            {
                name: "activeWaypoint",
                defaultValue: "",
            },
            {
                name: "airspaceAlertEnabled",
                defaultValue: true,
            },
            {
                name: "airspaceAlertBuffer",
                defaultValue: 500,
            },
            {
                name: "altAlertVolume",
                defaultValue: 99,
            },
            {
                //ALT page ALERT ON/OFF, kept over a power cycle (the maintainer's ruling, #259)
                name: "altAlertEnabled",
                defaultValue: false,
            },
            {
                //ALT page WARN in ft; 3-55: entered only the first time altitude alerting is used, so it is kept (#259)
                name: "altAlertWarn",
                defaultValue: 300,
            },
            {
                name: "htAboveAptEnabled",
                defaultValue: false,
            },
            {
                name: "htAboveAptOffset",
                defaultValue: 800,
            },
            {
                name: "turnAnticipation",
                defaultValue: true,
            },
            {
                name: "nav5MapOrientation",
                defaultValue: Nav5Orientation.NORTH_UP,
            },
            {
                name: "nav5MapRange",
                defaultValue: 40,
            },
            {
                name: "superNav5MapOrientation",
                defaultValue: Nav5Orientation.NORTH_UP,
            },
            {
                name: "superNav5MapRange",
                defaultValue: 40,
            },
            {
                name: "superNav5Field1",
                defaultValue: SuperNav5Field1.ETE,
            },
            {
                name: "superNav5Field2",
                defaultValue: SuperNav5Field2.DTK,
            },
            {
                name: "superNav5Field3",
                defaultValue: SuperNav5Field3.TK,
            },
            {
                name: "superNav5Vor",
                defaultValue: SuperNav5VOR.OFF,
            },
            {
                name: "superNav5Ndb",
                defaultValue: false,
            },
            {
                name: "superNav5Apt",
                defaultValue: false,
            },
            {
                name: "flightTimer",
                defaultValue: FLT_TIMER_GS30,
            },
            {
                name: "fastGpsAcquisition",
                defaultValue: GPS_ACQUISITION_FAST,
            },
            {
                name: "cal12IndicatedAltitude",
                defaultValue: 0,
            },
            {
                name: "cal12Barometer",
                // #527: A KLN 88 video shows 0 here (https://youtu.be/gjmVrkHTdP0?t=27), but that is a much older unit.
                // A KLN 90B video shows 29.92, though with values entered, so factory settings are not known. The
                // maintainer ruled 29.92: it is a sensible default, and 0 clamps to 700 MB on the SET 7 millibar display
                // while the calculation uses 0. It only affects the display of the CAL pages, so nothing else corrects it.
                defaultValue: 29.92,
            },
            {
                name: "cal1SAT",
                defaultValue: 0,
            },
            {
                name: "cal2Cas",
                defaultValue: 0,
            },
            {
                name: "cal2TAT",
                defaultValue: 0,
            },
            {
                name: "cal3Tas",
                defaultValue: 0,
            },
            {
                name: "cal3HeadingMag",
                defaultValue: 0,
            },
            {
                name: "cal4GS",
                defaultValue: 0,
            },
            {
                name: "cal4Fpm",
                defaultValue: 0,
            },
            {
                name: "cal4Angle",
                defaultValue: 0,
            },
            {
                name: "cal5TempC",
                defaultValue: 0,
            },
            {
                name: "cal5TempF",
                defaultValue: 32,
            },
            {
                name: "cal5SpeedKt",
                defaultValue: 0,
            },
            {
                name: "cal5SpeedMph",
                defaultValue: 0,
            },
            {
                //TRI 0 TAS in kt, kept over a power cycle (AVsoftech trainer 2026-10-24, unreliable; the KLN 89 CAL 7 TAS came back 0, docs/kln89-trainer-record.md, #192)
                name: "triTas",
                defaultValue: 150,
            },
            {
                //TRI 0 wind direction, true, kept over a power cycle (AVsoftech trainer 2026-10-24, unreliable, docs/kln89-trainer-record.md, #192)
                name: "triWindDirTrue",
                defaultValue: 0,
            },
            {
                //TRI 0 wind speed in kt, kept over a power cycle (AVsoftech trainer 2026-10-24, unreliable, docs/kln89-trainer-record.md, #192)
                name: "triWindSpeed",
                defaultValue: 0,
            },
            {
                //TRI 1/3/5 fuel flow, kept over a power cycle (both trainers 2026-10-24, docs/kln89-trainer-record.md, #192)
                name: "triFuelFlow",
                defaultValue: 0,
            },
            {
                //TRI 1/3/5 fuel reserve, kept over a power cycle (both trainers 2026-10-24, docs/kln89-trainer-record.md, #192)
                name: "triReserve",
                defaultValue: 0,
            },
            {
                //TRI 5/6 flight plan number, kept over a power cycle (AVsoftech trainer 2026-10-24, unreliable, docs/kln89-trainer-record.md, #192)
                name: "tri5Fpl",
                defaultValue: 0,
            },
            {
                //OTH 5/6 reserve, kept like the TRI reserve (no trainer has OTH; #192)
                name: "othReserve",
                defaultValue: 0,
            },
            {
                //OTH 5 fuel on board the pilot entered (FOBTransmitted false), counted down by the fuel used and kept over a
                //power cycle: nothing but the unit knows it (5-40, Installation manual A-13, #530)
                name: "fuelOnBoard",
                defaultValue: 0,
            },
            {
                //The total fuel used the fuel computer sent last, in the unit of panel.xml; -1 = none yet (#530)
                name: "fuelUsedSample",
                defaultValue: -1,
            },
            {
                //The APT page waypoint, an ICAO string (V2), kept over a power cycle (KLN 89 trainer 2026-10-24, #192)
                name: "aptPageWpt",
                defaultValue: "",
            },
            {
                //The VOR page waypoint, an ICAO string (V2), kept over a power cycle (KLN 89 trainer 2026-10-24, #192)
                name: "vorPageWpt",
                defaultValue: "",
            },
            {
                //The NDB page waypoint, an ICAO string (V2), kept over a power cycle (KLN 89 trainer 2026-10-24, #192)
                name: "ndbPageWpt",
                defaultValue: "",
            },
            {
                //The INT page waypoint, an ICAO string (V2), kept over a power cycle (KLN 89 trainer 2026-10-24, #192)
                name: "intPageWpt",
                defaultValue: "",
            },
            {
                //The SUP page waypoint, an ICAO string (V2), kept over a power cycle (KLN 89 trainer 2026-10-24, #192)
                name: "supPageWpt",
                defaultValue: "",
            },
            {
                //The TRI 1 and TRI 2 TO waypoint, an ICAO string (V2), kept over a power cycle (AVsoftech TRI 1 and KLN 89 CAL 1 trip waypoints, 2026-10-24, docs/kln89-trainer-record.md, #192)
                name: "tri1To",
                defaultValue: "",
            },
            {
                //The TRI 3 and TRI 4 FROM waypoint, an ICAO string (V2), kept over a power cycle (KLN 89 CAL 1 trip waypoints; the AVsoftech TRI 3 came back inconsistent, 2026-10-24, docs/kln89-trainer-record.md, #192)
                name: "tri3From",
                defaultValue: "",
            },
            {
                //The TRI 3 and TRI 4 TO waypoint, an ICAO string (V2), kept over a power cycle (KLN 89 CAL 1 trip waypoints; the AVsoftech TRI 3 came back inconsistent, 2026-10-24, docs/kln89-trainer-record.md, #192)
                name: "tri3To",
                defaultValue: "",
            },
            {
                name: "userDataFormat",
                defaultValue: 2, //#575
            },
        ]);
    }

}
/**
 * The unit's settings as the core's type, for a core class that takes the SDK's UserSettingManager of the core's
 * settings. Through the interface: its type parameter is covariant, the class's is not, so a direct assignment of the
 * class fails on tryGetSetting.
 */
export function coreSettingsOf(userSettings: KLN90BUserSettings): UserSettingManager<CoreUserSettingsTypes> {
    const unitSettings: UserSettingManager<KLN90BUserSettingsTypes> = userSettings;
    return unitSettings;
}

/** The settings the altitude alert reads, through the interface for the reason coreSettingsOf gives */
export function altAlertSettingsOf(userSettings: KLN90BUserSettings): UserSettingManager<AltAlertSettingsTypes> {
    const unitSettings: UserSettingManager<KLN90BUserSettingsTypes> = userSettings;
    return unitSettings;
}
