import path from 'path';
import {describe, expect, it} from 'vitest';
import {directIcaoComparisons} from '@klncore/testing/sourceScan';

// #564: a user airport and a database airport of one ident are two waypoints, which the SDK's ICAO.valueEquals and
// ICAO.getUid do not see. Compare waypoints with sameWaypoint and key them with waypointKey
// (klncore/src/data/navdata/WaypointIdentity.ts); a direct call is listed here.
describe('waypoint identity in the sources', () => {
    it('has no direct ICAO.valueEquals or ICAO.getUid', () => {
        expect(directIcaoComparisons(path.resolve(__dirname, '../../src'))).toEqual([]);
    });
});
