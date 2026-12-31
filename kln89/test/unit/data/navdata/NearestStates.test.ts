import {Facility} from '@microsoft/msfs-sdk';
import {describe, expect, it} from 'vitest';
import {fakeNav} from '@klncore/testing/nav/fakeNav';
import {vor} from '@klncore/testing/navdata/builders';
import {NearestLists, NearestType} from '../../../../src/data/navdata/NearestLists';
import {NearestStateTick} from '../../../../src/data/navdata/NearestStates';
import {VolatileMemory} from '../../../../src/data/VolatileMemory';

const VVV = vor('VVV', 47, 8);
const XXW = vor('XXW', 47.1, 8);

/** The nearest state of the VOR type after one calculation tick over a VOR list of the waypoints given */
function nearestAfterTick(listed: Facility[], shown: Facility | null, lastMatch: Facility | null): boolean {
    const nav = fakeNav({lat: 47, lon: 8, groundspeed: 0, trackTrue: 0}).state;
    const memory = new VolatileMemory(nav, [nav.activeWaypoint.fpl0]);
    Object.assign(memory.vorPage, {facility: shown, ident: 'W', lastMatch: lastMatch?.icaoStruct ?? null, nearest: true});
    const lists = {list: (type: NearestType) => type === 'VOR' ? listed.map(facility => ({facility})) : []} as unknown as NearestLists;
    new NearestStateTick(lists, memory).tick();
    return memory.vorPage.nearest;
}

// KLN 89 3-29; the KLN 89 trainer, 2026-12-31 (#714): under an ident without a match the last match counts
describe('NearestStateTick', () => {
    it('keeps the state while the list holds the waypoint shown, or the last match of an ident without a match', () => {
        expect(nearestAfterTick([XXW, VVV], VVV, null)).toBe(true);
        expect(nearestAfterTick([XXW, VVV], null, VVV)).toBe(true);
    });

    it('clears the state once the list does not hold it', () => {
        expect(nearestAfterTick([XXW], VVV, null)).toBe(false);
        expect(nearestAfterTick([XXW], null, VVV)).toBe(false);
    });

    it('clears the state without a waypoint and without a last match', () => {
        expect(nearestAfterTick([XXW, VVV], null, null)).toBe(false);
    });
});
