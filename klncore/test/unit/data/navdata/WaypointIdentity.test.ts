import {describe, expect, it} from 'vitest';
import {ICAO, IcaoType, IcaoValue} from '@microsoft/msfs-sdk';
import {compareWaypointsOfOneIdent, sameWaypoint, waypointKey} from '../../../../src/data/navdata/WaypointIdentity';

function apt(region: string, ident: string): IcaoValue {
    return ICAO.value(IcaoType.Airport, region, '', ident);
}

function vor(region: string, ident: string): IcaoValue {
    return ICAO.value(IcaoType.Vor, region, '', ident);
}

describe('the identity of waypoints (#564)', () => {
    describe('sameWaypoint', () => {
        it('treats a database airport with and without a region as one', () => {
            expect(sameWaypoint(apt('', 'KAAA'), apt('K1', 'KAAA'))).toBe(true);
        });
        it('separates a user airport from a database airport of one ident', () => {
            expect(sameWaypoint(apt('', 'KAAA'), apt('XX', 'KAAA'))).toBe(false);
            expect(sameWaypoint(apt('K1', 'KAAA'), apt('XX', 'KAAA'))).toBe(false);
        });
        it('treats two user airports of one ident as one', () => {
            expect(sameWaypoint(apt('XX', 'KAAA'), apt('XX', 'KAAA'))).toBe(true);
        });
        it('separates a user airport from a temporary airport of one ident', () => {
            expect(sameWaypoint(apt('XX', 'KAAA'), apt('XY', 'KAAA'))).toBe(false);
        });
        it('keeps the region of every other type', () => {
            expect(sameWaypoint(vor('XX', 'ABC'), vor('K1', 'ABC'))).toBe(false);
            expect(sameWaypoint(vor('K1', 'ABC'), vor('K1', 'ABC'))).toBe(true);
            expect(sameWaypoint(vor('LS', 'ABC'), vor('ED', 'ABC'))).toBe(false);
        });
        it('separates types', () => {
            expect(sameWaypoint(apt('', 'KAAA'), vor('', 'KAAA'))).toBe(false);
        });
    });

    describe('waypointKey', () => {
        it('is equal for a database airport with and without a region', () => {
            expect(waypointKey(apt('', 'KAAA'))).toBe(waypointKey(apt('K1', 'KAAA')));
        });
        it('differs between database, user and temporary airports of one ident', () => {
            expect(waypointKey(apt('', 'KAAA'))).not.toBe(waypointKey(apt('XX', 'KAAA')));
            expect(waypointKey(apt('XX', 'KAAA'))).not.toBe(waypointKey(apt('XY', 'KAAA')));
        });
        it('is the SDK uid for any other type', () => {
            const v = vor('K1', 'ABC');
            expect(waypointKey(v)).toBe(ICAO.getUid(v));
            expect(waypointKey(v)).toBe('V\nK1\n\nABC');
            expect(waypointKey(ICAO.value('U', 'XX', '', 'ABC'))).toBe('U\nXX\n\nABC');
        });
        it('leaves the cached uid as the SDK sets it', () => {
            const x = apt('XX', 'KAAA');
            waypointKey(x);
            expect(ICAO.getUid(x)).toBe('A\n\n\nKAAA');
        });
    });

    describe('compareWaypointsOfOneIdent', () => {
        it('is 0 for one waypoint', () => {
            expect(compareWaypointsOfOneIdent(apt('K1', 'KAAA'), apt('', 'KAAA'))).toBe(0);
        });
        it('puts the database airport before the user airport', () => {
            expect(compareWaypointsOfOneIdent(apt('', 'KAAA'), apt('XX', 'KAAA'))).toBeLessThan(0);
            expect(compareWaypointsOfOneIdent(apt('ZB', 'KAAA'), apt('XX', 'KAAA'))).toBeLessThan(0);
            expect(compareWaypointsOfOneIdent(apt('XX', 'KAAA'), apt('', 'KAAA'))).toBeGreaterThan(0);
        });
        it('orders other types by their ICAO string', () => {
            expect(compareWaypointsOfOneIdent(vor('ED', 'ABC'), vor('LS', 'ABC'))).toBeLessThan(0);
        });
    });
});
