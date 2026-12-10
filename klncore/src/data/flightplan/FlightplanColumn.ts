import {GeoPoint, UnitType} from '@microsoft/msfs-sdk';
import {Flightplan, KLNFlightplanLeg} from './Flightplan';
import {NavState} from '../NavState';
import {ModeController} from '../../services/ModeController';
import {KLNMagvar} from '../navdata/KLNMagvar';
import {Degrees, Knots, NauticalMiles, Seconds} from '../Units';

/**
 * The values beside one waypoint of a flight plan. Each is null where the unit shows nothing or dashes there; which of
 * the two is the page's own rule
 */
export interface FlightplanColumnValue {
    /** The distance along the plan, cumulative */
    dis: NauticalMiles | null;
    ete: Seconds | null;
    dtkMag: Degrees | null;
}

/** What the values are computed from */
export interface FlightplanColumnSources {
    nav: NavState;
    /** The DTK, or the OBS course in OBS mode, beside the active waypoint */
    modeController: ModeController;
    magvar: KLNMagvar;
    groundspeed: Knots;
}

const CACHED_POINT = new GeoPoint(0, 0);

/**
 * The values beside the waypoints of a flight plan (KLN 90B 4-11, 4-12; KLN 89 4-4, 4-13, 4-14), computed for the
 * rows the caller shows: it fills out[0..lastLeg] and computes nothing past lastLeg. It runs in display ticks, so it
 * reuses the objects of out, which grows once to the plan's length. FPL 0 is the plan the active waypoint runs on.
 *
 * FPL 0: null before the active leg, the from waypoint included, and everywhere without an active leg. The active leg
 * has the distance and the ETE to the active waypoint and the active DTK (or the OBS course); the later legs the
 * cumulative distance, its ETE above 2 kt and their own DTK at the variation the source gives for the leg
 * (KLNMagvar.getMagvarForLeg: the variation at the waypoint before, unless a unit overrides it). While the
 * navigation is flagged, the active leg and the later ones are null (KLN 90B 4-16, figure 4-56).
 * A numbered plan: nothing beside its first waypoint, then the cumulative distance and the DTK, never an ETE.
 */
export function flightplanColumn(fpl: Flightplan, sources: FlightplanColumnSources, lastLeg: number, out: FlightplanColumnValue[]): void {
    const legs = fpl.getLegs();
    while (out.length < legs.length) {
        out.push({dis: null, ete: null, dtkMag: null});
    }
    const last = Math.min(lastLeg, legs.length - 1);
    const nav = sources.nav;

    if (fpl === nav.activeWaypoint.fpl0) {
        const actIdx = nav.activeWaypoint.getActiveFplIdx();
        const etePossible = sources.groundspeed > 2;
        let distanceTotal = 0;
        for (let i = 0; i <= last; i++) {
            const row = out[i];
            if (actIdx === -1 || i < actIdx || nav.distToActive === null) {
                setRow(row, null, null, null);
            } else if (i === actIdx) {
                distanceTotal += nav.distToActive;
                setRow(row, distanceTotal, nav.eteToActive, sources.modeController.getDtkOrObsMagnetic());
            } else {
                distanceTotal = legRow(legs, i, out, distanceTotal, sources, etePossible);
            }
        }
    } else {
        let distanceTotal = 0;
        for (let i = 0; i <= last; i++) {
            if (i === 0) {
                setRow(out[i], null, null, null);
            } else {
                distanceTotal = legRow(legs, i, out, distanceTotal, sources, false);
            }
        }
    }
}

function setRow(row: FlightplanColumnValue, dis: NauticalMiles | null, ete: Seconds | null, dtkMag: Degrees | null): void {
    row.dis = dis;
    row.ete = ete;
    row.dtkMag = dtkMag;
}

/**
 * Fills the row of the leg to legs[i]: the cumulative distance, the ETE at the groundspeed when withEte (else null)
 * and the leg's DTK; returns the new cumulative distance. A leg to the same point has the DTK of the row before (the
 * KLN 89 trainer displays the same DTK), and its distance and ETE as any other leg.
 */
function legRow(legs: readonly KLNFlightplanLeg[], i: number, out: FlightplanColumnValue[], distanceTotal: NauticalMiles, sources: FlightplanColumnSources, withEte: boolean): NauticalMiles {
    const prev = legs[i - 1];
    const next = legs[i];
    CACHED_POINT.set(prev.wpt.lat, prev.wpt.lon);
    distanceTotal += UnitType.GA_RADIAN.convertTo(CACHED_POINT.distance(next.wpt), UnitType.NMILE);
    const ete = withEte ? distanceTotal / sources.groundspeed * 60 * 60 : null;
    let dtkMag: Degrees | null;
    if (CACHED_POINT.equals(next.wpt)) {
        dtkMag = out[i - 1].dtkMag;
    } else {
        const magvar = sources.magvar.getMagvarForLeg(next, prev);
        dtkMag = sources.magvar.trueToMag(CACHED_POINT.bearingTo(next.wpt), magvar);
    }
    setRow(out[i], distanceTotal, ete, dtkMag);
    return distanceTotal;
}
