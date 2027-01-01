import {Facility, GeoCircle, LegTurnDirection, UnitType} from '@microsoft/msfs-sdk';
import {ArcData} from '../../src/data/flightplan/ArcData';
import {KLNFlightplanLeg, KLNLegType} from '../../src/data/flightplan/Flightplan';
import {airport, vor} from './builders';
import {pointFrom} from './geometry';

const NM = (nm: number) => UnitType.NMILE.convertTo(nm, UnitType.GA_RADIAN);

const user = (wpt: Facility): KLNFlightplanLeg => ({wpt, type: KLNLegType.USER});

export const ARC_STATION = vor('STN', 47.0, 8.0);

/** The airport of the arc's procedure */
const ARC_AIRPORT = airport('KARC', 47.0, 8.2);

/**
 * The legs `before`, then the arc P to Q that runs 10 NM around the VOR STN from the west radial to the north radial, and
 * R 30 NM east of Q. The arc data is the arc leg P's, so the arc entry is at index `before.length`
 */
export function arcRoute(before: Facility[] = []) {
    const station = ARC_STATION;
    const p = pointFrom(station, 270, 10);
    const q = pointFrom(station, 0, 10);
    const r = pointFrom(q, 90, 30);
    const P = vor('PPP', p.lat, p.lon);
    const Q = vor('QQQ', q.lat, q.lon);
    const R = vor('RRR', r.lat, r.lon);
    const arcData = {
        beginRadial: 270, beginPoint: p, entryFacility: P, endRadial: 0, endFacility: Q, endPoint: q,
        entryPoint: p, movable: true, turnDirection: LegTurnDirection.Right, vor: station,
        // A right arc (270 to 000 clockwise): SidStar reverses the circle of every arc that is not a left arc
        circle: GeoCircle.createFromPoint(station, NM(10)).reverse(), radius: 10,
    } as unknown as ArcData;
    return {station, legs: [...before.map(user), {...user(P), arcData, parentFacility: ARC_AIRPORT}, user(Q), user(R)] as KLNFlightplanLeg[]};
}
