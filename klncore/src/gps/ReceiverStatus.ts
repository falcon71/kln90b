import {GPSSatelliteState, GPSSystemState, UnitType} from "@microsoft/msfs-sdk";
import {GPS} from "./Gps";
import {SearchMode} from "./GpsSearch";
import {Raim, raimStatus} from "./GpsSolution";
import {MASK_ZENITH_RAD} from "./GpsSignal";

/**
 * What the receiver reports of itself and of its satellites, for the pages that show it (STA 1 and OTH 1). The decisions
 * are the receiver's, so they live beside it; the pages only name them. Both units read it, each mapping the rows and
 * the state to its own texts. This file imports no page, no memory and no plane settings.
 */

/** The state of the receiver, in the order of the checks that decide it */
export enum ReceiverState {
    /** #460: a dead antenna or receiver (KLN 90B installation manual C-7) */
    Failed,
    /** The solution's geometry is too poor for RAIM at the alert limit */
    Degraded,
    /** A solution with an acquired satellite that is not in use yet (NAV D) */
    NavData,
    /** A solution that uses the altitude input as a measurement (NAV A) */
    NavAltitude,
    Nav,
    /** Enough satellites are tracked, but the unit has not accepted the position yet */
    Transition,
    Acquisition,
    /** Searching the sky, or no start model and no acquisition under way */
    Init,
}

/** One satellite of the receiver as its pages show it */
export interface SatelliteRow {
    prn: number;
    /** The SDK's state of the satellite, or what a spoofer's fake satellite holds in its channel */
    state: GPSSatelliteState;
    /** The SNR of the last calculation tick (GpsSignal.ts, #464, #467), shown while the satellite is in use */
    snr: number;
    /** Degrees above the horizon, or null when the receiver does not know where the satellite stands */
    elevationDeg: number | null;
    /** Degrees clockwise from true north, 0 to below 360. Null with the elevation */
    azimuthDeg: number | null;
    /**
     * The receiver has had the satellite in an acquired state in its channels since the power-on. Always false for a
     * spoofer's fake satellite: the fake receiver keeps no such memory, and a fake PRN is also a real PRN
     */
    trackedSincePowerOn: boolean;
    /** KLN 89 3-64: the pilot deselected the satellite. It stays in its channel and keeps its signal, but is not in the solution. Never for a fake satellite */
    deselected: boolean;
}

/** The rows of both STA 1 pages: four each (KLN 90B 5-29) */
const MAX_ROWS = 8;

const toElevation = (zenith: number): number | null => {
    const ele = 90 - UnitType.RADIAN.convertTo(zenith, UnitType.DEGREE);
    return ele >= 0 ? ele : null;
};

/**
 * The SDK's hour angle turns from north towards the west (GPSSatellite.applyProjection, held by a test; GpsSolution.ts),
 * the azimuth turns clockwise from north, so the azimuth is its negative
 */
const toAzimuth = (hourAngle: number, elevation: number | null): number | null => {
    if (elevation === null || !Number.isFinite(hourAngle)) {
        return null;
    }
    const azimuth = (((-UnitType.RADIAN.convertTo(hourAngle, UnitType.DEGREE)) % 360) + 360) % 360;
    return azimuth < 360 ? azimuth : 0; //A tiny negative sum rounds up to 360
};

/**
 * The state of the receiver as STA 1 (KLN 90B 5-29) and OTH 1 (KLN 89 3-62) name it
 * @param halNm The alert limit of the flight phase, which decides DEGRD (KLN 90B 5-29)
 */
export function receiverState(gps: GPS, halNm: number): ReceiverState {
    //#460: a dead antenna or receiver (KLN 90B installation manual C-7), before every other state
    if (gps.failures.receiverFailed) {
        return ReceiverState.Failed;
    }
    if (gps.isValid()) {
        const solution = gps.solution;
        //KLN 90B 5-29: DEGRD is shown when the satellite geometry is too poor for RAIM. The condition is the spec's
        //low-confidence call (design of #453, 5.3): RAIM available in principle (enough measurements) but the
        //protection level of the geometry exceeds the alert limit of the flight phase. With too few measurements
        //there is no RAIM to degrade, and the state stays NAV
        if (raimStatus(solution, halNm) === Raim.Geometry) {
            return ReceiverState.Degraded;
        }
        if (receiverRows(gps).some(r => r.state === GPSSatelliteState.Acquired)) {
            return ReceiverState.NavData;
        }
        //KLN 90B 5-29: NAV A is a solution that uses the altitude input as a measurement (three satellites plus altitude, or
        //four and more with it)
        return solution.altitudeAided ? ReceiverState.NavAltitude : ReceiverState.Nav;
    }
    if (gps.isTransition()) {
        return ReceiverState.Transition;
    }
    switch (gps.search.mode) {
        case SearchMode.Acquisition:
            return ReceiverState.Acquisition;
        case SearchMode.AlmanacSearch:
        case SearchMode.SkySearch:
            return ReceiverState.Init; //ORS 20 has no state of its own for a search of the sky (ORS 01 had SRCH)
    }
    if (searchesLostSatellite(gps)) {
        //#467: the receiver lost the signal of a satellite it has in a channel, whatever the cause (jamming, the
        //antenna's tilt, a fade). It still knows the time, the almanac and roughly where it is, and searches it
        return ReceiverState.Acquisition;
    }
    return gps.gpsSatComputer.state === GPSSystemState.Acquiring ? ReceiverState.Acquisition : ReceiverState.Init;
}

/**
 * A satellite in a channel whose signal the receiver lost, above the 5 degree mask (KLN 90B 5-30), or a channel searching a
 * spoofer's fake satellite (#465)
 */
function searchesLostSatellite(gps: GPS): boolean {
    const rows = gps.channelRows();
    for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        if (row.fake ? row.state === GPSSatelliteState.None
            : gps.signals.isLost(row.prn) && row.zenithRad !== null && row.zenithRad < MASK_ZENITH_RAD) {
            return true;
        }
    }
    return false;
}

/**
 * The satellites the receiver knows of: the predicted ones during an acquisition without a fix, else its channels. In
 * no order. Allocates its rows anew, as the page it was cut from did
 */
export function receiverRows(gps: GPS): readonly SatelliteRow[] {
    if (gps.failures.receiverFailed) {
        return []; //#460: the receiver tracks nothing
    }
    //#467: a satellite whose signal the receiver lost stays in its channel and is searched, not found: the SDK's own
    //None state, which reads *xx 00 (KLN 90B 5-30)

    const channels = gps.channelRows();
    if (gps.search.mode === SearchMode.Acquisition && !gps.isValid()) {
        //A real-unit video: during ACQ the page lists the satellites predicted for the stored position and the unit's
        //clock, with the predicted elevation (#213)
        return gps.search.predictedSatellites().map(p => {
            //#465: a channel locked on the PRN's fake signal shows that signal
            const fake = channels.find(r => r.fake && r.prn === p.prn);
            const sat = gps.gpsSatComputer.getSatellites().find(s => s.prn === p.prn);
            const position = p.position.get();
            const elevationDeg = toElevation(position[0]);
            return {
                prn: p.prn,
                state: fake !== undefined ? fake.state : sat === undefined ? GPSSatelliteState.None : sat.state.get(),
                //The signal comes from where the satellite really stands, not from where the unit predicts it
                snr: fake !== undefined ? fake.snr : sat === undefined ? 0 : gps.signals.snr(sat.prn),
                elevationDeg,
                azimuthDeg: toAzimuth(position[1], elevationDeg),
                trackedSincePowerOn: fake === undefined && gps.hasBeenTracked(p.prn),
                deselected: fake === undefined && gps.isDeselected(p.prn),
            };
        });
    }

    //#465: the unit's channels, a fake satellite in the channel it claims (FakeReceiver)
    return channels.slice(0, MAX_ROWS).map(row => {
        const elevationDeg = row.zenithRad === null || !(row.fake || gps.isValid() || hasOrbitData(gps, row.prn)) ? null : toElevation(row.zenithRad);
        return {
            prn: row.prn,
            state: row.state,
            snr: row.snr,
            elevationDeg,
            azimuthDeg: toAzimuth(row.fake ? gps.fakeReceiver.rowHourAngle(row.prn) : sdkHourAngle(gps, row.prn), elevationDeg),
            trackedSincePowerOn: !row.fake && gps.hasBeenTracked(row.prn),
            deselected: !row.fake && gps.isDeselected(row.prn),
        };
    });
}

/** A satellite searched blindly has no known position until its orbit data is in (#213) */
function hasOrbitData(gps: GPS, prn: number): boolean {
    const sat = gps.gpsSatComputer.getSatellites().find(s => s.prn === prn);
    return sat !== undefined && sat.isCachedEphemerisValid(gps.simTimeUnix);
}

/** The SDK's hour angle of a real satellite, NaN for an unknown PRN */
function sdkHourAngle(gps: GPS, prn: number): number {
    const sat = gps.gpsSatComputer.getSatellites().find(s => s.prn === prn);
    return sat === undefined ? NaN : sat.position.get()[1];
}
