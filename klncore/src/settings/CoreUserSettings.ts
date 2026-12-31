/**
 * The user settings that code in the core reads, with their value types. A core class takes the SDK's
 * UserSettingManager of this type. Each unit defines these settings (name, default) in its own settings manager,
 * whose type includes this one, and keeps its own storage and save key. A unit whose name for a setting differs maps
 * it with the SDK's aliasing.
 *
 * A class that moves to the core adds the settings it reads here, and nothing else.
 */
export type CoreUserSettingsTypes = {
    /** The number of power-ons of the unit (PowerSupply) */
    powercycles: number;
    /** The barometer setting in inHg that the unit keeps while no air data computer gives one (Airdata) */
    barosetting: number;
    /** The latitude of the last position the unit knew, in degrees (GPS) */
    lastLatitude: number;
    /** The longitude of the last position the unit knew, in degrees (GPS) */
    lastLongitude: number;
    /** The sim time in ms of the last almanac download, 0 for none (GPS) */
    lastAlmanacDownload: number;
    /** The ephemeris in the receiver's memory as "prn:time,prn:time", by satellite (GPS) */
    lastEphemeris: string;
    /** The battery-backed clock as its offset from the sim time in ms (GPS) */
    clockOffset: number;
    /** The fictional setting that sets the receiver's memory to the true state at power-on (GPS) */
    fastGpsAcquisition: boolean;
    /** Whether the nearest airports include soft-surface runways (true) or hard surface only (false), see NearestSurfaces (NearestList) */
    nearestAptSurface: boolean;
    /** The shortest runway in feet that a nearest airport must have (NearestList) */
    nearestAptMinRunwayLength: number;
    /** The waypoint for the first page after a power-on, its ICAO in the format V2, empty for none (ActiveWaypoint.rememberActive) */
    activeWaypoint: string;
    /** Whether the unit anticipates turns (NavCalculator) */
    turnAnticipation: boolean;
    /** ALERT ON/OFF of the altitude alert, kept over a power cycle (AltAlert) */
    altAlertEnabled: boolean;
    /** WARN of the altitude alert in feet, the deviation that sounds the four tones (AltAlert) */
    altAlertWarn: number;
    /** The volume of the altitude alert's tone (AudioGenerator) */
    altAlertVolume: number;
    /** The fuel on board the pilot entered, in the unit's fuel unit, kept over a power cycle (FuelComputer) */
    fuelOnBoard: number;
    /** The total fuel used at the last tick of the entered fuel on board's countdown, -1 for none (FuelComputer) */
    fuelUsedSample: number;
    /** Whether the airspace alert is on (AirspaceAlert) */
    airspaceAlertEnabled: boolean;
    /** The vertical buffer of the airspace alert in feet (AirspaceAlert) */
    airspaceAlertBuffer: number;
}
