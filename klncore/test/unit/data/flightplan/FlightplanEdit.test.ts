import {describe, expect, it} from 'vitest';
import {EventBus, AirportFacility, Facility, ICAO} from '@microsoft/msfs-sdk';
import {Flightplan, FlightplanSizes, KLNFlightplanLeg, KLNLegType} from '../../../../src/data/flightplan/Flightplan';
import {deleteLegs, findUsageInFlightplans, insertLegIntoFpl, isArcEnd, isArcFix, legsToMakeRoom, mayAddWaypointBefore, nextLegToMakeRoom, procedureAirportIndex, roomSteps} from '../../../../src/data/flightplan/FlightplanEdit';
import {fakeNav} from '../../../../testing/nav/fakeNav';
import {airport, intersection, userAirport, vor} from '../../../../testing/navdata/builders';
import {arcRoute} from '../../../../testing/navdata/arcRoute';
import {pointFrom} from '../../../../testing/navdata/geometry';

const user = (wpt: Facility): KLNFlightplanLeg => ({wpt, type: KLNLegType.USER});
const identsOf = (legs: readonly KLNFlightplanLeg[]): string[] => legs.map(l => l.wpt.icaoStruct.ident);

// The sizes of the KLN 90B (KLN 90B 4-1, 4-4; 45 for FPL 0 is the maintainer's ruling) and of the KLN 89 (KLN 89 4-5, its
// trainer, 2026-10-15: 20 en-route waypoints, 35 legs with procedures). The unit passes its own
const KLN90B_SIZES: FlightplanSizes = {enRouteLegs: 30, fpl0Legs: 45};
const KLN89_SIZES: FlightplanSizes = {enRouteLegs: 20, fpl0Legs: 35};

/** FPL 0 of the core's fake navigation engine, filled with `legs`, and its real ActiveWaypoint, the aircraft at `position` */
function build(legs: KLNFlightplanLeg[], position: { lat: number; lon: number }, sizes: FlightplanSizes = KLN90B_SIZES) {
    const nav = fakeNav({lat: position.lat, lon: position.lon, groundspeed: 0, trackTrue: 0, sizes});
    const aw = nav.state.activeWaypoint;
    const fpl0 = aw.fpl0;
    fpl0.loadLegs(legs);
    return {bus: nav.bus, fpl0, aw};
}

// An invented route: B is 40 NM east of A, C 25 NM north of B, D 15 NM west of C, E 10 NM north of D
const A = airport('KAAA', 47.0, 8.0);
const bPos = pointFrom(A, 90, 40);
const B = vor('ABC', bPos.lat, bPos.lon);
const cPos = pointFrom(B, 0, 25);
const C = vor('DEF', cPos.lat, cPos.lon);
const dPos = pointFrom(C, 270, 15);
const D = vor('GHI', dPos.lat, dPos.lon);
const E = intersection('EEEEE', pointFrom(D, 0, 10).lat, pointFrom(D, 0, 10).lon);

// A full plan of 30 legs along one line north from 47N 8E, FIX00 at the start and 5 NM between the legs
const START = {lat: 47, lon: 8};
function fullPlanLegs(): KLNFlightplanLeg[] {
    return Array.from({length: 30}, (_, i) => {
        const p = pointFrom(START, 0, 5 * i);
        return user(intersection(`FIX${String(i).padStart(2, '0')}`, p.lat, p.lon));
    });
}

const NEW = intersection('NEWWP', 48.0, 9.0);

describe('insertLegIntoFpl', () => {
    // KLN 90B 4-4: a waypoint may be added to a plan with fewer than 30
    it('inserts into a plan with room', () => {
        const {fpl0, aw} = build([A, B].map(user), START);

        insertLegIntoFpl(fpl0, aw, 1, user(C));

        expect(identsOf(fpl0.getLegs())).toEqual(['KAAA', 'DEF', 'ABC']);
    });

    // KLN 90B 4-4: a plan of 29 takes a 30th without losing its first waypoint
    it('inserts the 30th leg into FPL 0 and keeps the first leg (KLN 90B 4-4)', () => {
        const {fpl0, aw} = build(fullPlanLegs().slice(0, 29), START);

        insertLegIntoFpl(fpl0, aw, 29, user(NEW));

        expect(fpl0.getLegs()).toHaveLength(30);
        expect(identsOf(fpl0.getLegs())[0]).toBe('FIX00');
        expect(identsOf(fpl0.getLegs())[28]).toBe('FIX28');
        expect(identsOf(fpl0.getLegs())[29]).toBe('NEWWP');
    });

    // KLN 90B 4-1: at most 30 waypoints. Only FPL 0 makes room (the status line message FPL FULL, C-1, names the case of the
    // active first leg), so a numbered plan refuses the 31st
    it('refuses the 31st leg of a numbered plan and leaves the plan alone', () => {
        const {bus, aw} = build([], START);
        const fpl5 = new Flightplan(5, fullPlanLegs(), bus, KLN90B_SIZES);

        expect(() => insertLegIntoFpl(fpl5, aw, 30, user(NEW))).toThrow('Cannot have more than 30 legs!');

        expect(identsOf(fpl5.getLegs())).not.toContain('NEWWP');
        expect(fpl5.getLegs()).toHaveLength(30);
    });

    // Checked in the KLN 89 trainer, 2026-10-15: a waypoint inserted in front of a STAR row of a plan whose en-route
    // waypoints are at the limit is a STAR waypoint and goes in without deleting anything
    it('inserts a STAR leg into FPL 0 with 30 en-route waypoints and keeps the first leg (checked in the KLN 89 trainer, 2026-10-15)', () => {
        const star = (ident: string): KLNFlightplanLeg => ({wpt: intersection(ident, 46.9, 8.1), type: KLNLegType.STAR});
        const {fpl0, aw} = build([...fullPlanLegs(), star('STRAA'), star('STRAB')], START);

        insertLegIntoFpl(fpl0, aw, 31, star('STRAC'));

        expect(fpl0.getLegs()).toHaveLength(33);
        expect(identsOf(fpl0.getLegs())[0]).toBe('FIX00');
        expect(identsOf(fpl0.getLegs()).slice(30)).toEqual(['STRAA', 'STRAC', 'STRAB']);
    });

    // characterization: the Pilot's Guide names only the refusal (FPL FULL when the first waypoint is part of the active
    // leg). That the first waypoint makes room in every other case is the rule of FlightplanEdit
    it('drops the first leg of a full FPL 0 to append when no waypoint is active (characterization)', () => {
        const {fpl0, aw} = build(fullPlanLegs(), START);

        insertLegIntoFpl(fpl0, aw, 30, user(NEW));

        expect(fpl0.getLegs()).toHaveLength(30);
        expect(identsOf(fpl0.getLegs()).slice(0, 2)).toEqual(['FIX01', 'FIX02']);
        expect(identsOf(fpl0.getLegs())[29]).toBe('NEWWP');
    });

    it('drops the first leg of a full FPL 0 and inserts at the cursor position behind it (characterization)', () => {
        const {fpl0, aw} = build(fullPlanLegs(), START);

        // Typed in front of the second waypoint: the plan would read FIX00, NEWWP, FIX01, and FIX00 goes
        insertLegIntoFpl(fpl0, aw, 1, user(NEW));

        expect(identsOf(fpl0.getLegs()).slice(0, 3)).toEqual(['NEWWP', 'FIX01', 'FIX02']);
        expect(fpl0.getLegs()).toHaveLength(30);
    });

    it('refuses when the first leg is part of the active leg (C-1)', () => {
        const {fpl0, aw} = build(fullPlanLegs(), pointFrom(START, 0, 2));
        aw.activateFpl0();
        expect(aw.getActiveFplIdx()).toBe(1); // On the leg FIX00 to FIX01

        expect(() => insertLegIntoFpl(fpl0, aw, 30, user(NEW))).toThrow('First waypoint is part of the active leg');

        expect(identsOf(fpl0.getLegs())).not.toContain('NEWWP');
        expect(identsOf(fpl0.getLegs())[0]).toBe('FIX00');
    });

    it('drops the first leg once the active leg is the second one, and keeps the active waypoint (characterization)', () => {
        const {fpl0, aw} = build(fullPlanLegs(), pointFrom(START, 0, 7));
        aw.activateFpl0();
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('FIX02'); // On the leg FIX01 to FIX02

        insertLegIntoFpl(fpl0, aw, 30, user(NEW));

        expect(identsOf(fpl0.getLegs())[0]).toBe('FIX01');
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('FIX02');
        expect(aw.getActiveFplIdx()).toBe(1);
    });

    // A direct to the second waypoint has no from waypoint, so the first one is free
    it('drops the first leg for a direct-to the second waypoint (characterization)', () => {
        const {fpl0, aw} = build(fullPlanLegs(), START);
        aw.directToFlightplanIndex(fpl0.getLegs()[0].wpt, 1);

        insertLegIntoFpl(fpl0, aw, 30, user(NEW));

        expect(identsOf(fpl0.getLegs())[0]).toBe('FIX01');
        expect(identsOf(fpl0.getLegs())[29]).toBe('NEWWP');
    });

    // The first waypoint itself is the to waypoint of a direct to it, which is part of the active leg
    it('refuses for a direct-to the first waypoint (C-1)', () => {
        const {fpl0, aw} = build(fullPlanLegs(), START);
        aw.directToFlightplanIndex(fpl0.getLegs()[0].wpt, 0);

        expect(() => insertLegIntoFpl(fpl0, aw, 30, user(NEW))).toThrow('First waypoint is part of the active leg');

        expect(identsOf(fpl0.getLegs())[0]).toBe('FIX00');
        expect(identsOf(fpl0.getLegs())).not.toContain('NEWWP');
    });

    // KLN 90B 4-4: a waypoint typed over the first row goes in front of the first waypoint, so it becomes the first one. The
    // first waypoint makes room and the index follows it (#148)
    it('puts a waypoint typed in front of the first leg of a full FPL 0 first (KLN 90B 4-4, #148)', () => {
        const {fpl0, aw} = build(fullPlanLegs(), START);

        insertLegIntoFpl(fpl0, aw, 0, user(NEW));

        expect(identsOf(fpl0.getLegs()).slice(0, 2)).toEqual(['NEWWP', 'FIX01']);
        expect(identsOf(fpl0.getLegs())[29]).toBe('FIX29');
    });
});

describe('roomSteps, the legs that go to make room in FPL 0 (#148)', () => {
    const sidOf = (apt: Facility, ident: string): KLNFlightplanLeg =>
        ({wpt: intersection(ident, 47.0, 8.2), type: KLNLegType.SID, parentFacility: apt as AirportFacility});

    it('is empty when the legs fit (characterization)', () => {
        const {fpl0, aw} = build(fullPlanLegs().slice(0, 29), START);
        expect(roomSteps(fpl0.getLegs(), aw, 1, 0)).toEqual([]);
    });

    it('deletes one waypoint for one en-route waypoint in a full plan (characterization)', () => {
        const {fpl0, aw} = build(fullPlanLegs(), START);
        expect(roomSteps(fpl0.getLegs(), aw, 1, 0)).toEqual([1]);
        expect(fpl0.getLegs()).toHaveLength(30); // nothing changed
    });

    // An airport deleted from the front takes its SID: the SID would otherwise start the plan without its airport
    it('deletes the airport at the front together with the SID legs that follow it (characterization)', () => {
        const kdep = airport('KDEP', 46.9, 8.0);
        const legs = [{wpt: kdep, type: KLNLegType.USER}, sidOf(kdep, 'SIDAA'), sidOf(kdep, 'SIDAB'), ...fullPlanLegs().slice(0, 29)];
        const {aw} = build(legs, START);
        expect(roomSteps(legs, aw, 1, 0)).toEqual([3]);
    });

    // C-1: FPL FULL while the first waypoint is part of the active leg
    it('is null while the first leg is part of the active leg (C-1)', () => {
        const {fpl0, aw} = build(fullPlanLegs(), pointFrom(START, 0, 2));
        aw.activateFpl0();
        expect(aw.getActiveFplIdx()).toBe(1);
        expect(roomSteps(fpl0.getLegs(), aw, 1, 0)).toBeNull();
    });

    it('is null when the protected airport would have to go (characterization)', () => {
        const legs = fullPlanLegs();
        const {aw} = build(legs, START);
        expect(roomSteps(legs, aw, 1, 0, legs[0].wpt)).toBeNull();
    });

    it('deletes only the airport at the front when the SID legs behind it belong to another airport (characterization)', () => {
        const kdep = airport('KDEP', 46.9, 8.0);
        const koth = airport('KOTH', 46.8, 8.0);
        const legs = [{wpt: kdep, type: KLNLegType.USER}, sidOf(koth, 'SIDAA'), sidOf(koth, 'SIDAB'), ...fullPlanLegs().slice(0, 29)];
        const {aw} = build(legs, START);
        expect(roomSteps(legs, aw, 1, 0)).toEqual([1]);
    });

    // A procedure that holds the active leg: the list it offers lacks that leg, and none may go
    it('is null when the active leg is not in the legs (characterization)', () => {
        const {fpl0, aw} = build(fullPlanLegs(), pointFrom(START, 0, 7));
        aw.activateFpl0();
        expect(aw.getActiveFplIdx()).toBe(2); // Precondition: an active leg exists, FIX02
        const active = aw.getActiveLeg();
        const without = fpl0.getLegs().filter(leg => leg !== active);
        expect(without).toHaveLength(29);
        expect(roomSteps(without, aw, 2, 0)).toBeNull(); // 31 en-route would need FIX00 to go
    });

    it('is null when `keep` is a later leg that would have to go (characterization)', () => {
        const legs = fullPlanLegs();
        const {aw} = build(legs, START);
        expect(roomSteps(legs, aw, 2, 0, legs[1].wpt)).toBeNull();
    });

    it('is null when no number of deleted legs makes room (characterization)', () => {
        const legs = fullPlanLegs();
        const {aw} = build(legs, START);
        expect(roomSteps(legs, aw, 31, 0)).toBeNull();
    });

    // The total of 45 (#221): 30 en-route and 15 STAR legs, one more STAR leg deletes the first waypoint
    it('deletes the first waypoint for a procedure leg past 45 legs (characterization)', () => {
        const star = Array.from({length: 15}, (_, i): KLNFlightplanLeg => ({wpt: intersection(`ST${String(i).padStart(3, '0')}`, 46.8, 8 + 0.01 * i), type: KLNLegType.STAR}));
        const legs = [...fullPlanLegs(), ...star];
        const {aw} = build(legs, START);
        expect(roomSteps(legs, aw, 0, 1)).toEqual([1]);
    });
});

// The KLN 89 trainer, 2027-01-01 (#664, #739); the KLN 90B by the maintainer's decision of that day (#740)
describe('the waypoints that make room in FPL 0', () => {
    const {USER, SID, STAR, APP} = {USER: KLNLegType.USER, SID: KLNLegType.SID, STAR: KLNLegType.STAR, APP: KLNLegType.APP};

    /** FPL 0 of waypoints 5 NM apart toward the north, one per type, the aircraft at the first */
    function rig(types: KLNLegType[], sizes: FlightplanSizes = KLN89_SIZES) {
        const legs = types.map((type, i): KLNFlightplanLeg => {
            const p = pointFrom(START, 0, 5 * i);
            return {wpt: intersection(`WP${i}`, p.lat, p.lon), type};
        });
        const {fpl0, aw} = build(legs, START, sizes);
        return {
            fpl0, aw, legs: fpl0.getLegs(),
            /** The index of the leg that goes next, null for none */
            next(keep: KLNFlightplanLeg | null = null): number | null {
                const leg = nextLegToMakeRoom(fpl0.getLegs(), aw, keep);
                return leg === null ? null : fpl0.getLegs().indexOf(leg);
            },
            leg(idx: number) {
                aw.activateFpl0();
                while (aw.getActiveFplIdx() < idx) {
                    aw.sequenceToNextWaypoint();
                }
                expect([aw.isDctNavigation(), aw.getActiveFplIdx()]).toEqual([false, idx]);
            },
            directTo(idx: number) {
                aw.directToFlightplanIndex(C, idx);
                expect([aw.isDctNavigation(), aw.getActiveFplIdx()]).toEqual([true, idx]);
            },
        };
    }

    it.each([
        ['an en route waypoint first', [USER, USER, USER, USER], 0],
        ['an airport in front of its SID', [USER, SID, SID, USER], 0],
        ['a SID first', [SID, SID, USER, USER], 2],
        ['a STAR first', [STAR, STAR, USER, USER], 2],
        ['an approach first', [APP, APP, USER, USER], 2],
        ['a STAR and an approach first', [STAR, APP, USER, USER], 2],
    ])('%s: the first waypoint outside every procedure', (_, types, expected) => {
        const r = rig(types);
        expect(r.aw.getActiveFplIdx()).toBe(-1);
        expect(r.next()).toBe(expected);
    });

    it('none where every waypoint is a procedure\'s', () => {
        expect(rig([SID, STAR, STAR]).next()).toBeNull();
    });

    it('a leg to keep is passed over, not refused', () => {
        const r = rig([SID, USER, STAR, USER, USER]);
        expect(r.next(r.legs[1])).toBe(3);
        expect(r.next(r.legs[3])).toBe(1);
    });

    //The first en route waypoint is number 3 of six
    const PLAN = [SID, SID, USER, USER, USER, USER];

    it.each([[1, 2], [2, null], [3, null], [4, 2], [5, 2]])('on the leg to index %i: %s, as the from and the active waypoint stay (C-1)', (idx, expected) => {
        const r = rig(PLAN);
        r.leg(idx);
        expect(r.next()).toBe(expected);
    });

    it.each([[0, 2], [1, 2], [2, null], [3, 2], [5, 2]])('in a Direct To to index %i: %s, as only the target stays (C-1)', (idx, expected) => {
        const r = rig(PLAN);
        r.directTo(idx);
        expect(r.next()).toBe(expected);
    });

    //`legs` may lack the legs of a procedure that is replaced, the active one among them: what remains is judged by itself
    it('the active waypoint goes with the legs a load replaces: the from waypoint still stays', () => {
        const r = rig([USER, USER, APP, APP, USER]);
        r.leg(2);
        const remaining = r.legs.filter(leg => leg.type === USER);
        expect(nextLegToMakeRoom(remaining, r.aw)).toBe(r.legs[0]);
        expect(nextLegToMakeRoom(remaining.slice(1), r.aw)).toBeNull();
    });

    const many = (count: number, type: KLNLegType) => Array.from({length: count}, () => type);

    it.each([
        ['20 en route behind a STAR, one more en route', [...many(5, STAR), ...many(20, USER)], 1, 0, [5]],
        ['35 in all with 5 en route, one more of the STAR', [...many(30, STAR), ...many(5, USER)], 0, 1, [30]],
        ['34 in all, 14 of a STAR, an approach of four', [...many(14, STAR), ...many(20, USER)], 0, 4, [14, 15, 16]],
        ['room left', [...many(5, STAR), ...many(19, USER)], 1, 0, []],
    ])('%s: as many as the limits need, in their order', (_, types, enRoute, procedure, expected) => {
        const r = rig(types);
        expect(legsToMakeRoom(r.legs, r.aw, enRoute, procedure)!.map(leg => r.legs.indexOf(leg))).toEqual(expected);
        expect(r.fpl0.getLegs()).toHaveLength(types.length);
    });

    it('the limits are those of the unit', () => {
        const types = many(20, USER);
        expect(legsToMakeRoom(rig(types).legs, rig(types).aw, 1, 0)).toHaveLength(1);
        const large = rig(types, KLN90B_SIZES);
        expect(legsToMakeRoom(large.legs, large.aw, 1, 0)).toEqual([]);
    });

    it('null where one of them is in use, and where no number of them is enough', () => {
        const r = rig([...many(14, STAR), ...many(20, USER)]);
        r.directTo(16);
        expect(legsToMakeRoom(r.legs, r.aw, 0, 3)).toHaveLength(2);
        expect(legsToMakeRoom(r.legs, r.aw, 0, 4)).toBeNull();
        expect(legsToMakeRoom(rig(many(30, STAR)).legs, rig(many(30, STAR)).aw, 0, 6)).toBeNull();
    });

    it('deleteLegs deletes these legs and no other', () => {
        const r = rig([STAR, USER, STAR, USER, USER]);
        const [a, b, , d, e] = r.legs;
        deleteLegs(r.fpl0, [b, d]);
        expect(r.fpl0.getLegs().map(leg => leg.wpt.icaoStruct.ident)).toEqual(['WP0', 'WP2', 'WP4']);
        expect([r.fpl0.getLegs()[0], r.fpl0.getLegs()[2]]).toEqual([a, e]);
        deleteLegs(r.fpl0, [b]); // not in the plan any more
        expect(r.fpl0.getLegs()).toHaveLength(3);
    });
});

describe('mayAddWaypointBefore, the approach legs (KLN 90B 6-7)', () => {
    // KLN 90B 6-7: no waypoint is added between two waypoints of an approach. The plan is the airport A, the approach B, C, D and
    // the airport E after them
    const app = (wpt: Facility): KLNFlightplanLeg => ({wpt, type: KLNLegType.APP});
    const approachLegs: KLNFlightplanLeg[] = [user(A), app(B), app(C), app(D), user(E)];

    it('refuses a waypoint between two waypoints of an approach (KLN 90B 6-7, #349)', () => {
        expect(mayAddWaypointBefore(approachLegs, 2)).toBe(false);
        expect(mayAddWaypointBefore(approachLegs, 3)).toBe(false);
    });
});

describe('mayAddWaypointBefore, the legs at the ends of an approach (characterization)', () => {
    const app = (wpt: Facility): KLNFlightplanLeg => ({wpt, type: KLNLegType.APP});
    const approachLegs: KLNFlightplanLeg[] = [user(A), app(B), app(C), app(D), user(E)];

    // The leg into the IAF and the leg from the approach to the airport stay open for a waypoint (#349)
    it('characterization: allows a waypoint on the leg into the IAF (#349)', () => {
        expect(mayAddWaypointBefore(approachLegs, 1)).toBe(true);
    });

    it('characterization: allows a waypoint on the leg from the approach to the airport (#349)', () => {
        expect(mayAddWaypointBefore(approachLegs, 4)).toBe(true);
    });
});

describe('mayAddWaypointBefore, the en-route legs (characterization)', () => {
    it('characterization: allows a waypoint on every en-route leg', () => {
        const legs = [A, B, C].map(user);
        expect(mayAddWaypointBefore(legs, 1)).toBe(true);
        expect(mayAddWaypointBefore(legs, 2)).toBe(true);
    });
});

// #511, #603: in a STAR (or a SID) only the end fix of a DME arc refuses a waypoint in front of it. The start fix takes one, as
// the KLN 89 trainer showed on 2026-12-15 (docs/kln89-trainer-record.md)
describe('mayAddWaypointBefore, the fixes of a DME arc in a STAR', () => {
    it('allows a waypoint in front of the start fix and behind the end fix, and none between the two', () => {
        const legs = arcRoute([A]).legs.map((leg, i) => i === 0 ? leg : {...leg, type: KLNLegType.STAR});
        expect(identsOf(legs)).toEqual(['KAAA', 'PPP', 'QQQ', 'RRR']); // The arc is PPP to QQQ
        expect([1, 2, 3].map(i => mayAddWaypointBefore(legs, i))).toEqual([true, false, true]);
    });

    it('allows a waypoint in front of an arc that begins the plan', () => {
        const legs = arcRoute([]).legs.map(leg => ({...leg, type: KLNLegType.STAR}));
        expect([0, 1].map(i => mayAddWaypointBefore(legs, i))).toEqual([true, false]);
    });
});

// #603: the start fix of a DME arc holds the arc data, its end fix follows it
describe('isArcFix and isArcEnd', () => {
    it('are true for the fixes of an arc only: the waypoints around it are none', () => {
        const {legs} = arcRoute([A]); // KAAA, the arc PPP to QQQ, RRR
        expect(identsOf(legs)).toEqual(['KAAA', 'PPP', 'QQQ', 'RRR']);
        expect([-1, 0, 1, 2, 3, 4].map(i => isArcFix(legs, i))).toEqual([false, false, true, true, false, false]);
        expect([-1, 0, 1, 2, 3, 4].map(i => isArcEnd(legs, i))).toEqual([false, false, false, true, false, false]);
    });

    it('take the fix between two arcs for a fix of an arc, and for the end of one', () => {
        const {legs} = arcRoute([]);
        legs[1].arcData = legs[0].arcData; // QQQ ends one arc and starts the next one, which ends at RRR
        expect([0, 1, 2].map(i => isArcFix(legs, i))).toEqual([true, true, true]);
        expect([0, 1, 2].map(i => isArcEnd(legs, i))).toEqual([false, true, true]);
    });
});

// A full FPL 0 drops its first waypoint to make room (KLN 90B 4-4, KLN 89 4-5): every index behind it moves up, the
// direct-to target with it
describe('ActiveWaypoint after a full FPL 0 makes room', () => {
    it('characterization: moves up when a full plan drops its first waypoint to make room for an appended one', () => {
        const {fpl0, aw} = build(fullPlanLegs(), START);
        aw.directToFlightplanIndex(fpl0.getLegs()[0].wpt, 6);
        expect(aw.getActiveFplIdx()).toBe(6); // Precondition

        insertLegIntoFpl(fpl0, aw, 30, user(NEW));

        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('FIX06');
        expect(aw.getActiveFplIdx()).toBe(5);
        expect(aw.getFutureLegs()).toHaveLength(25);
    });
});

// The KLN 89's limits come from its plan's sizes (KLN 89 4-5: 20 en-route waypoints), not from a constant of the core. The
// first waypoint of a full FPL 0 goes unless it is part of the active leg (KLN 89 C-1; its trainer, 2026-12-07)
describe('the room logic over FPL 0 of the KLN 89', () => {
    const planOf = (count: number): KLNFlightplanLeg[] => Array.from({length: count}, (_, i) => {
        const p = pointFrom(START, 0, 5 * i);
        return user(intersection(`FIX${String(i).padStart(2, '0')}`, p.lat, p.lon));
    });
    const kln89 = (legs: KLNFlightplanLeg[], position: { lat: number; lon: number }) => build(legs, position, KLN89_SIZES);

    it('inserts the 20th waypoint into FPL 0 of the KLN 89 and refuses the 21st without room (KLN 89 4-5)', () => {
        const {fpl0, aw} = kln89(planOf(19), pointFrom(START, 0, 2));

        insertLegIntoFpl(fpl0, aw, 19, user(NEW));
        expect(fpl0.getLegs()).toHaveLength(20);
        expect(identsOf(fpl0.getLegs())[0]).toBe('FIX00');
        expect(identsOf(fpl0.getLegs())[19]).toBe('NEWWP');

        // The 21st: the first waypoint is part of the active leg (FIX00 to FIX01), so nothing may go
        aw.activateFpl0();
        expect(aw.getActiveFplIdx()).toBe(1); // Precondition
        expect(() => insertLegIntoFpl(fpl0, aw, 20, user(E))).toThrow('First waypoint is part of the active leg');
        expect(fpl0.getLegs()).toHaveLength(20);
        expect(identsOf(fpl0.getLegs())).not.toContain('EEEEE');
    });

    it('gives one step for a full FPL 0 of 20 with leg 19 to 20 active (the KLN 89 trainer, 2026-12-07)', () => {
        const {fpl0, aw} = kln89(planOf(20), pointFrom(START, 0, 5 * 18 + 2));
        aw.activateFpl0();
        expect(aw.getActiveFplIdx()).toBe(19); // Precondition: the leg FIX18 to FIX19

        expect(roomSteps(fpl0.getLegs(), aw, 1, 0)).toEqual([1]);
    });

    it('is null for a full FPL 0 of 20 while waypoint 1 is the from waypoint of leg 1 to 2 (KLN 89 C-1, trainer 2026-12-07)', () => {
        const {fpl0, aw} = kln89(planOf(20), pointFrom(START, 0, 2));
        aw.activateFpl0();
        expect(aw.getActiveFplIdx()).toBe(1); // Precondition

        expect(roomSteps(fpl0.getLegs(), aw, 1, 0)).toBeNull();
    });

    it('is null for a full FPL 0 of 20 during a Direct To to waypoint 1 (trainer 2026-12-07)', () => {
        const {fpl0, aw} = kln89(planOf(20), START);
        aw.directToFlightplanIndex(fpl0.getLegs()[0].wpt, 0);
        expect(aw.getActiveFplIdx()).toBe(0); // Precondition

        expect(roomSteps(fpl0.getLegs(), aw, 1, 0)).toBeNull();
    });

    it('gives one step during a Direct To off the plan (trainer 2026-12-07)', () => {
        const {fpl0, aw} = kln89(planOf(20), START);
        aw.directTo(fpl0.getLegs()[0].wpt, E);
        expect(aw.getActiveFplIdx()).toBe(-1); // Precondition

        expect(roomSteps(fpl0.getLegs(), aw, 1, 0)).toEqual([1]);
    });
});

// The limits are the plan's sizes (KLN 90B 4-4, KLN 89 4-5), and a procedure leg counts against the total of FPL 0 (#221)
describe('the room logic holds the limits of the plan it is given', () => {
    const planOf = (count: number): KLNFlightplanLeg[] => Array.from({length: count}, (_, i) => {
        const p = pointFrom(START, 0, 5 * i);
        return user(intersection(`FIX${String(i).padStart(2, '0')}`, p.lat, p.lon));
    });
    const starLeg = (ident: string, i: number): KLNFlightplanLeg => ({wpt: intersection(ident, 46.8, 8 + 0.01 * i), type: KLNLegType.STAR});

    it('makes room for the 21st en-route waypoint at the sizes of the KLN 89, where the KLN 90B has room', () => {
        const legs = planOf(20);
        const small = build(legs, START, KLN89_SIZES);
        const large = build(legs, START, KLN90B_SIZES);

        expect(roomSteps(small.fpl0.getLegs(), small.aw, 1, 0)).toEqual([1]);
        expect(roomSteps(large.fpl0.getLegs(), large.aw, 1, 0)).toEqual([]);

        insertLegIntoFpl(small.fpl0, small.aw, 20, user(NEW));
        insertLegIntoFpl(large.fpl0, large.aw, 20, user(NEW));

        expect(small.fpl0.getLegs()).toHaveLength(20);
        expect(identsOf(small.fpl0.getLegs())[0]).toBe('FIX01');
        expect(large.fpl0.getLegs()).toHaveLength(21);
        expect(identsOf(large.fpl0.getLegs())[0]).toBe('FIX00');
    });

    it('refuses the 21st en-route waypoint of a numbered plan of the KLN 89 and takes it at the KLN 90B\'s', () => {
        const {bus, aw} = build([], START, KLN89_SIZES);
        const fpl5 = new Flightplan(5, planOf(20), bus, KLN89_SIZES);
        const fpl6 = new Flightplan(6, planOf(20), bus, KLN90B_SIZES);

        expect(() => insertLegIntoFpl(fpl5, aw, 20, user(NEW))).toThrow('Cannot have more than 20 legs!');
        insertLegIntoFpl(fpl6, aw, 20, user(NEW));

        expect(fpl5.getLegs()).toHaveLength(20);
        expect(fpl6.getLegs()).toHaveLength(21);
    });

    // Full by the total of 35, not by the en-route limit of 20: a STAR leg counts as a procedure leg, so the first waypoint
    // goes to make room for it
    it('makes room for a STAR leg in an FPL 0 that is full by its total limit (#221)', () => {
        const star = Array.from({length: 25}, (_, i) => starLeg(`ST${String(i).padStart(3, '0')}`, i));
        const {fpl0, aw} = build([...planOf(10), ...star], START, KLN89_SIZES);
        expect(fpl0.getLegs()).toHaveLength(35); // Precondition: full by the total, 10 en-route waypoints
        expect(roomSteps(fpl0.getLegs(), aw, 0, 1)).toEqual([1]);

        insertLegIntoFpl(fpl0, aw, 35, starLeg('STNEW', 25));

        expect(fpl0.getLegs()).toHaveLength(35);
        expect(identsOf(fpl0.getLegs())[0]).toBe('FIX01');
        expect(identsOf(fpl0.getLegs())[34]).toBe('STNEW');
    });
});

describe('findUsageInFlightplans', () => {
    const wpt = vor('ABC', 47.1, 8.1);
    const other = vor('XYZ', 47.2, 8.2);
    const sameIdentNdb = {...wpt, icaoStruct: ICAO.value('N', wpt.icaoStruct.region, '', 'ABC')};
    const bus = new EventBus();
    const plans = (holding: { [idx: number]: Facility[] }) => Array.from({length: 10}, (_, idx) =>
        new Flightplan(idx, (holding[idx] ?? []).map(user), bus, KLN90B_SIZES));

    it('gives the index of the first plan that holds the waypoint', () => {
        expect(findUsageInFlightplans(wpt.icaoStruct, plans({3: [other, wpt], 7: [wpt]}))).toBe(3);
    });

    it('gives 0 when only FPL 0 holds it', () => {
        expect(findUsageInFlightplans(wpt.icaoStruct, plans({0: [wpt]}))).toBe(0);
    });

    it('gives null when no plan holds it', () => {
        expect(findUsageInFlightplans(wpt.icaoStruct, plans({2: [other]}))).toBeNull();
    });

    it('does not match another type of the same ident', () => {
        expect(findUsageInFlightplans(wpt.icaoStruct, plans({4: [sameIdentNdb]}))).toBeNull();
    });

    // #564; KLN 90B 5-22, 5-26: deleting the user airport is not blocked by a plan that holds the database airport
    it('keeps a user airport apart from the database airport of its ident', () => {
        const db = airport('KAAA', 47.0, 8.0);
        const usr = userAirport('KAAA', 47.0, 8.0);
        expect(findUsageInFlightplans(usr.icaoStruct, plans({2: [db]}))).toBeNull();
        expect(findUsageInFlightplans(db.icaoStruct, plans({2: [usr]}))).toBeNull();
        expect(findUsageInFlightplans(usr.icaoStruct, plans({5: [db], 6: [usr]}))).toBe(6);
    });
});

describe('procedureAirportIndex', () => {
    const apt = airport('KAAA', 47.0, 8.0);
    const other = vor('XYZ', 47.5, 8.5);
    // A round trip: the airport is the first and the last waypoint
    const legs: KLNFlightplanLeg[] = [user(apt), user(other), user(apt)];

    it('puts a SID after the first occurrence of the airport', () => {
        expect(procedureAirportIndex(legs, apt, KLNLegType.SID)).toBe(0);
    });

    it('puts a STAR and an approach in front of the last occurrence', () => {
        expect(procedureAirportIndex(legs, apt, KLNLegType.STAR)).toBe(2);
        expect(procedureAirportIndex(legs, apt, KLNLegType.APP)).toBe(2);
    });

    it('returns -1 when the airport is not in the plan', () => {
        expect(procedureAirportIndex([user(other)], apt, KLNLegType.SID)).toBe(-1);
        expect(procedureAirportIndex([user(other)], apt, KLNLegType.APP)).toBe(-1);
    });
});
