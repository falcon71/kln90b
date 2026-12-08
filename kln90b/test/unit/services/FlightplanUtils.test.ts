import {describe, expect, it} from 'vitest';
import {EventBus, Facility, GeoPoint} from '@microsoft/msfs-sdk';
import {ActiveWaypoint} from '@klncore/data/flightplan/ActiveWaypoint';
import {Flightplan, KLNFixType, KLNFlightplanLeg, KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {KLN90B_FLIGHTPLAN_SIZES} from '../../../src/data/flightplan/KLN90BFlightplanSizes';
import {coreSettingsOf, KLN90BUserSettings} from '../../../src/settings/KLN90BUserSettings';
import {Sensors} from '../../../src/Sensors';
import {airport, intersection, vor} from '@klncore/testing/navdata/builders';
import {pointFrom} from '@klncore/testing/flight/geo';
import {identsOf} from '../../harness/readers';

const user = (wpt: Facility): KLNFlightplanLeg => ({wpt, type: KLNLegType.USER});

/**
 * FPL 0 with a real ActiveWaypoint over it. activateFpl0 and the direct-to methods read only gps.coords of the
 * sensors, so nothing is booted.
 */
function build(legs: KLNFlightplanLeg[], position: { lat: number; lon: number }) {
    const bus = new EventBus();
    const sensors = {in: {gps: {coords: new GeoPoint(position.lat, position.lon)}}} as unknown as Sensors;
    const fpl0 = new Flightplan(0, legs, bus, KLN90B_FLIGHTPLAN_SIZES);
    const aw = new ActiveWaypoint(bus, coreSettingsOf(new KLN90BUserSettings(bus)), sensors, fpl0, null);
    return {bus, fpl0, aw};
}


// An invented route: B is 40 NM east of A, C 25 NM north of B, D 15 NM west of C, E 10 NM north of D
const A = airport('KAAA', 47.0, 8.0);
const bPos = pointFrom(A, 90, 40);
const B = vor('ABC', bPos.lat, bPos.lon);
const cPos = pointFrom(B, 0, 25);
const C = vor('DEF', cPos.lat, cPos.lon);
const dPos = pointFrom(C, 270, 15);
const D = vor('GHI', dPos.lat, dPos.lon);
const ePos = pointFrom(D, 0, 10);
const E = intersection('EEEEE', ePos.lat, ePos.lon);

describe('ActiveWaypoint.getDestination', () => {
    // 6-20: the default destination is the MAP of a loaded approach, else the last waypoint of the plan
    it('is the last waypoint of the plan (6-20)', () => {
        const {aw} = build([A, B, C].map(user), pointFrom(B, 270, 7));
        aw.activateFpl0();

        expect(aw.getDestination()!.icaoStruct.ident).toBe('DEF');
    });

    it('is the MAP when an approach is loaded, not the missed approach point behind it (6-20)', () => {
        const map: KLNFlightplanLeg = {wpt: C, type: KLNLegType.APP, fixType: KLNFixType.MAP};
        const missed: KLNFlightplanLeg = {wpt: D, type: KLNLegType.APP, fixType: KLNFixType.MAHP};
        const {aw} = build([user(A), user(B), map, missed], pointFrom(B, 270, 7));
        aw.activateFpl0();

        expect(aw.getDestination()!.icaoStruct.ident).toBe('DEF');
    });

    // Not stated by the 6-20 rule above; the behavior of the code
    it('is the direct-to waypoint for a direct-to outside the plan (characterization)', () => {
        const {aw} = build([A, B, C].map(user), pointFrom(A, 0, 3));
        aw.directTo(A, E);

        expect(aw.getDestination()!.icaoStruct.ident).toBe('EEEEE');
    });

    // Not in the manual; the behavior of the code
    it('is null without an active waypoint (characterization)', () => {
        const {aw} = build([], {lat: 47, lon: 8});

        expect(aw.getDestination()).toBeNull();
    });
});

// 4-10, 4-11: a Direct To to a waypoint of the plan resumes the plan behind it. Adding a waypoint in front of the
// target shifts its index, and the direct-to follows the shift. Checked in the KLN 89 trainer: the direct-to follows its
// target to the new index. In leg mode every edit activates the leg nearest the aircraft (checked in the KLN 89 trainer,
// 2026-11-29, #551)
describe('ActiveWaypoint after a leg is inserted in front of the active waypoint', () => {
    // On the line A to B, 10 NM from A
    const f = pointFrom(A, 90, 10);
    const F = intersection('FFFFF', f.lat, f.lon);

    // #551: F goes behind the aircraft, which is 7 NM before B and so past F: the leg F to B passes through the aircraft
    // and becomes active, from F. Before #551 F itself became active, by a 3f rule of its own
    it('activates the nearest leg when a waypoint is inserted on the active leg behind the aircraft (#551)', () => {
        const {fpl0, aw} = build([A, B, C, D].map(user), pointFrom(B, 270, 7));
        aw.activateFpl0();
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('ABC');

        fpl0.insertLeg(1, user(F));

        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('ABC');
        expect(aw.getActiveFplIdx()).toBe(2);
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('FFFFF');
        expect(identsOf(aw.getFutureLegs())).toEqual(['ABC', 'DEF', 'GHI']);
    });

    it('keeps a direct-to to a waypoint of the plan in the plan (#149)', () => {
        const {fpl0, aw} = build([A, B, C, D].map(user), pointFrom(A, 0, 3));
        aw.directToFlightplanIndex(A, 2); // Direct to C
        expect(aw.getActiveFplIdx()).toBe(2);

        fpl0.insertLeg(1, user(F));

        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('DEF');
        expect(aw.isDctNavigation()).toBe(true);
        expect(aw.getActiveFplIdx()).toBe(3);
        expect(identsOf(aw.getFutureLegs())).toEqual(['DEF', 'GHI']);
    });

    // The shifts are the plain bookkeeping of the same rule: the direct-to stays on its target, wherever the edit is.
    // KAAA, ABC, DEF, GHI; the direct-to is to DEF (index 2) or, where named, to another leg
    describe('and the direct-to is to a waypoint of the plan (4-10, 4-11)', () => {
        const directTo = (idx: number) => {
            const built = build([A, B, C, D].map(user), pointFrom(A, 0, 3));
            built.aw.directToFlightplanIndex(A, idx);
            expect(built.aw.getActiveFplIdx()).toBe(idx); // Precondition
            return built;
        };

        it('moves to the new index when a leg is inserted in front of the first waypoint', () => {
            const {fpl0, aw} = directTo(2);

            fpl0.insertLeg(0, user(F));

            expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('DEF');
            expect(aw.getActiveFplIdx()).toBe(3);
            expect(identsOf(aw.getFutureLegs())).toEqual(['DEF', 'GHI']);
        });

        it('moves to the new index when a leg is inserted directly in front of it', () => {
            const {fpl0, aw} = directTo(2);

            fpl0.insertLeg(2, user(F));

            expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('DEF');
            expect(aw.getActiveFplIdx()).toBe(3);
            expect(identsOf(aw.getFutureLegs())).toEqual(['DEF', 'GHI']);
        });

        it('stays at its index when a leg is inserted behind it, and when one is appended', () => {
            const {fpl0, aw} = directTo(2);

            fpl0.insertLeg(3, user(F));
            fpl0.insertLeg(fpl0.getLegs().length, user(E));

            expect(aw.getActiveFplIdx()).toBe(2);
            expect(identsOf(aw.getFutureLegs())).toEqual(['DEF', 'FFFFF', 'GHI', 'EEEEE']);
        });

        it('moves up when a leg in front of it is deleted', () => {
            const {fpl0, aw} = directTo(2);

            fpl0.deleteLeg(1);

            expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('DEF');
            expect(aw.isDctNavigation()).toBe(true);
            expect(aw.getActiveFplIdx()).toBe(1);
            expect(identsOf(aw.getFutureLegs())).toEqual(['DEF', 'GHI']);
        });

        it('moves up when the first leg is deleted', () => {
            const {fpl0, aw} = directTo(2);

            fpl0.deleteLeg(0);

            expect(aw.getActiveFplIdx()).toBe(1);
            expect(identsOf(aw.getFutureLegs())).toEqual(['DEF', 'GHI']);
        });

        it('stays at its index when a leg behind it is deleted', () => {
            const {fpl0, aw} = directTo(2);

            fpl0.deleteLeg(3);

            expect(aw.getActiveFplIdx()).toBe(2);
            expect(identsOf(aw.getFutureLegs())).toEqual(['DEF']);
        });

        // #67: a direct-to whose target is deleted from the plan goes on as a direct-to outside the plan
        it('becomes a direct-to outside the plan when the target itself is deleted', () => {
            const {fpl0, aw} = directTo(2);

            fpl0.deleteLeg(2);

            expect(aw.isDctNavigation()).toBe(true);
            expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('DEF');
            expect(aw.getActiveFplIdx()).toBe(-1);
            expect(identsOf(aw.getFutureLegs())).toEqual(['DEF']);
        });

        // #544: where another copy of the deleted target remains in the plan, the direct-to moves to it, earlier or later,
        // with the same from point and path (checked in the KLN 89 trainer, 2026-11-27, 4 runs). Several copies left: the
        // first one, the design's call (not observed)
        describe('and another copy of the deleted target remains (#544)', () => {
            const withCopy = (idx: number) => {
                const built = build([A, B, C, D, B].map(user), pointFrom(A, 0, 3));
                built.aw.directToFlightplanIndex(A, idx);
                expect(built.aw.getActiveFplIdx()).toBe(idx); // Precondition
                return built;
            };

            it('moves to the earlier copy when the later target copy is deleted (#544)', () => {
                const {fpl0, aw} = withCopy(4);

                fpl0.deleteLeg(4);

                expect(aw.isDctNavigation()).toBe(true);
                expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('ABC');
                expect(aw.getActiveFplIdx()).toBe(1);
                expect(aw.getActiveLeg()).toBe(fpl0.getLegs()[1]); // The remaining copy itself, with its metadata
                expect(identsOf(aw.getFutureLegs())).toEqual(['ABC', 'DEF', 'GHI']);
            });

            it('moves to the later copy when the earlier target copy is deleted (#544)', () => {
                const {fpl0, aw} = withCopy(1);

                fpl0.deleteLeg(1);

                expect(aw.isDctNavigation()).toBe(true);
                expect(aw.getActiveFplIdx()).toBe(3);
                expect(identsOf(aw.getFutureLegs())).toEqual(['ABC']);
            });

            it('keeps the from point of the direct-to (#544)', () => {
                const {fpl0, aw} = withCopy(4);
                const from = aw.getFromWpt();

                fpl0.deleteLeg(4);

                expect(aw.getActiveFplIdx()).toBe(1); // Precondition: moved to the copy
                expect(aw.getFromWpt()).toBe(from);
            });

            it('takes the first of several remaining copies (#544, a call of the design)', () => {
                const {fpl0, aw} = build([B, A, B, C, B].map(user), pointFrom(A, 0, 3));
                aw.directToFlightplanIndex(A, 2);

                fpl0.deleteLeg(2);

                expect(aw.getActiveFplIdx()).toBe(0);
            });
        });

        // A direct-to to the first waypoint has no leg in front of it: an insert in front of it moves it, and a delete
        // behind it does not
        it('follows a direct-to the first waypoint when a leg is inserted in front of it', () => {
            const {fpl0, aw} = directTo(0);

            fpl0.insertLeg(0, user(F));

            expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('KAAA');
            expect(aw.getActiveFplIdx()).toBe(1);
            expect(identsOf(aw.getFutureLegs())).toEqual(['KAAA', 'ABC', 'DEF', 'GHI']);
        });

        it('stays on a direct-to the first waypoint when a later leg is deleted', () => {
            const {fpl0, aw} = directTo(0);

            fpl0.deleteLeg(2);

            expect(aw.getActiveFplIdx()).toBe(0);
            expect(identsOf(aw.getFutureLegs())).toEqual(['KAAA', 'ABC', 'GHI']);
        });

        // A direct-to the last waypoint
        it('follows a direct-to the last waypoint when a leg is inserted or deleted in front of it', () => {
            const {fpl0, aw} = directTo(3);

            fpl0.insertLeg(1, user(F));
            expect(aw.getActiveFplIdx()).toBe(4);
            expect(identsOf(aw.getFutureLegs())).toEqual(['GHI']);

            fpl0.deleteLeg(0);
            fpl0.deleteLeg(0);
            expect(aw.getActiveFplIdx()).toBe(2);
            expect(identsOf(aw.getFutureLegs())).toEqual(['GHI']);
        });

        // The same waypoint twice in the plan: the target is the leg that was chosen, not the first one with its ident
        it('follows the chosen leg of a waypoint that the plan holds twice', () => {
            const {fpl0, aw} = build([A, B, C, B, D].map(user), pointFrom(A, 0, 3));
            aw.directToFlightplanIndex(A, 3); // Direct to the second ABC
            expect(aw.getActiveFplIdx()).toBe(3); // Precondition

            fpl0.insertLeg(0, user(F));

            expect(aw.getActiveFplIdx()).toBe(4);
            expect(identsOf(aw.getFutureLegs())).toEqual(['ABC', 'GHI']);
        });
    });
});
