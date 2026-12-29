import {Facility, GeoPoint, GPSPredictionContext, LatLonInterface} from "@microsoft/msfs-sdk";
import {Degrees, Feet, Knots, NauticalMiles, Seconds} from "../Units";
import {TimeStamp} from "../Time";
import {GpsGeometry} from "../../gps/GpsSolution";
import type {NavMode} from "../NavState";

/**
 * What the navigation engine (the calculation, the mode controller and the active waypoint) reads of the GPS receiver.
 * The core's GPS class satisfies it as it is
 */
export interface NavGps {
    readonly coords: GeoPoint;
    readonly trackTrue: Degrees;
    readonly groundspeed: Knots;
    readonly timeZulu: TimeStamp;
    readonly solution: GpsGeometry;
    readonly raimPrediction: GPSPredictionContext;
    readonly failures: { readonly receiverErrors: { readonly hostBlocked: boolean } };

    getTrackTrueRespectingGroundspeed(): Degrees | null;

    isValid(): boolean;

    rangeErrorDetected(halNm: number): boolean;
}

/**
 * What the navigation engine reads of the air data. The core's Airdata class satisfies it as it is
 */
export interface NavAirdata {
    readonly pressureAltitude: Feet | null;
}

/**
 * The inputs of the navigation engine
 */
export interface NavInputs {
    readonly gps: NavGps;
    /** The course of the indicator the unit reads, null when it reads none */
    readonly obsMag: Degrees | null;
    readonly airdata: NavAirdata;
}

/**
 * The outputs the navigation engine writes
 */
export interface NavOutputs {
    /** The course last sent to the indicator */
    readonly obsOut: number | null;

    setGpsOverriden(): void;

    /** The cross track of a calculation, with everything that goes out with it */
    setXTK(xtk: NauticalMiles | null, scaling: number): void;

    /**
     * #643: the cross track carried forward between two calculations, ten times a second (FastNavigation): the input of the deviation bar's filter
     * and the unit's digital cross track, and the scale when it changed. It allocates nothing and reads no SimVar
     * @param xtk null while flagged
     * @param scaling the scale in use, NM at full deflection
     */
    setCarriedXtk(xtk: NauticalMiles | null, scaling: NauticalMiles): void;

    /**
     * @param toFrom TO, FROM or null while flagged
     * @param onArc whether the DTK is the tangent of a DME arc, also in the turn onto the arc, which shows its DTK already;
     * false in OBS mode, in the self test and while flagged
     */
    setToFrom(toFrom: boolean | null, onArc: boolean): void;

    setObs(obsMag: number | null): void;

    setDesiredTrack(dtkTrue: Degrees | null, actualTrack: Degrees | null, magvar: Degrees): void;

    setWpBearing(bearingForAP: Degrees | null, bearingToActive: Degrees | null, magvar: Degrees): void;

    setDistance(distance: NauticalMiles | null): void;

    /**
     * @param ete time to go to the active waypoint
     * @param eta seconds since today's midnight UTC, above 86400 for an arrival after midnight (#599)
     */
    setWPTETE(ete: Seconds | null, eta: Seconds | null): void;

    /**
     * @param ete time to go to the destination
     * @param eta as in setWPTETE
     */
    setDestETE(ete: Seconds | null, eta: Seconds | null): void;

    setPos(pos: LatLonInterface | null, speed: Knots | null, track: Degrees | null, magvar: Degrees, integrityWarning: boolean): void;

    setWPIndex(index: number, countTotal: number): void;

    setNextWpt(wpt: Facility | null): void;

    setPrevWpt(wpt: Facility | null): void;

    /**
     * @param mode
     * @param isSelfTestActive
     * @param writeObs false while an external LEG/OBS switch sets the sim's OBS state
     * @param chosenScale the step of the CDI scale the mode or the pilot has chosen, not the scale in use on its way there
     */
    setMode(mode: NavMode, isSelfTestActive: boolean, writeObs: boolean, chosenScale: NauticalMiles): void;

    setAnnunTest(lightOn: boolean): void;
}

/**
 * The sensors of the navigation engine: what it reads and what it writes
 */
export interface NavSensors {
    readonly in: NavInputs;
    readonly out: NavOutputs;
}
