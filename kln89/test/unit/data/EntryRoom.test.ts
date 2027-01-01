import {describe, expect, it} from 'vitest';
import {fakeNav} from '@klncore/testing/nav/fakeNav';
import {intersection} from '@klncore/testing/navdata/builders';
import {KLNFlightplanLeg, KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {KLN89B_FLIGHTPLAN_SIZES} from '../../../src/data/flightplan/KLN89BFlightplanSizes';
import {waypointToMakeRoom} from '../../../src/data/flightplan/EntryRoom';

// The waypoint of FPL 0 that goes for a new one (#664; the KLN 89 trainer, 2027-01-01)

const USER = KLNLegType.USER;
const SID = KLNLegType.SID;
const STAR = KLNLegType.STAR;
const APP = KLNLegType.APP;

/** FPL 0 of waypoints 5 NM apart toward the north, one per type, and its engine */
function rig(types: KLNLegType[]) {
    const nav = fakeNav({lat: 43, lon: -88, groundspeed: 0, trackTrue: 0, sizes: KLN89B_FLIGHTPLAN_SIZES});
    const active = nav.state.activeWaypoint;
    const legs: KLNFlightplanLeg[] = types.map((type, i) => ({wpt: intersection(`WP${i}`, 43 + i / 12, -88), type}));
    active.fpl0.loadLegs(legs);
    const from = intersection('FROM', 42.9, -88);
    return {
        active,
        /** Waypoint `idx` active on the leg from the one in front of it */
        leg(idx: number) {
            active.activateFpl0(); //The aircraft stands at the first waypoint, so the first leg is the nearest
            while (active.getActiveFplIdx() < idx) {
                active.sequenceToNextWaypoint();
            }
            expect([active.isDctNavigation(), active.getActiveFplIdx()]).toEqual([false, idx]);
        },
        directTo(idx: number) {
            active.directToFlightplanIndex(from, idx);
            expect([active.isDctNavigation(), active.getActiveFplIdx()]).toEqual([true, idx]);
        },
        room: () => waypointToMakeRoom(active.fpl0.getLegs(), active),
    };
}

describe('waypointToMakeRoom, the waypoint a full FPL 0 gives up (#664)', () => {
    it.each([
        ['an en route waypoint first', [USER, USER, USER, USER], 0],
        ['an airport in front of its SID', [USER, SID, SID, USER], 0],
        ['a SID first', [SID, SID, USER, USER], 2],
        ['a STAR first', [STAR, STAR, USER, USER], 2],
        ['an approach first', [APP, APP, USER, USER], 2],
        ['a STAR and an approach first', [STAR, APP, USER, USER], 2],
    ])('%s: the first waypoint outside every procedure', (_, types, expected) => {
        const r = rig(types);
        expect(r.active.getActiveFplIdx()).toBe(-1);
        expect(r.room()).toBe(expected);
    });

    it('none where every waypoint is a procedure\'s', () => {
        expect(rig([SID, STAR, STAR]).room()).toBeNull();
    });

    //The first en route waypoint is number 3 of six
    const PLAN = [SID, SID, USER, USER, USER, USER];

    it.each([[1, 2], [2, null], [3, null], [4, 2], [5, 2]])('on the leg to index %i: %s, as the from and the active waypoint stay', (idx, expected) => {
        const r = rig(PLAN);
        r.leg(idx);
        expect(r.room()).toBe(expected);
    });

    it.each([[0, 2], [1, 2], [2, null], [3, 2], [5, 2]])('in a Direct To to index %i: %s, as only the target stays', (idx, expected) => {
        const r = rig(PLAN);
        r.directTo(idx);
        expect(r.room()).toBe(expected);
    });
});
