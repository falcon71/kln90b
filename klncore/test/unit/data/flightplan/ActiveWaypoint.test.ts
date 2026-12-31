import {describe, expect, it} from 'vitest';
import {DefaultUserSettingManager, EventBus, Facility, GeoCircle, GeoPoint, UnitType} from '@microsoft/msfs-sdk';
import {ActiveWaypoint, ActiveWaypointChangedEvents, TurnPlan, TurnStackEntry} from '../../../../src/data/flightplan/ActiveWaypoint';
import {Flightplan, FlightplanSizes, KLNFixType, KLNFlightplanLeg, KLNLegType} from '../../../../src/data/flightplan/Flightplan';
import {ArcData} from '../../../../src/data/flightplan/ArcData';
import {CoreUserSettingsTypes} from '../../../../src/settings/CoreUserSettings';
import {NavSensors} from '../../../../src/data/navdata/NavSensors';
import {airport, intersection, vor} from '../../../../testing/navdata/builders';
import {courseDeg, pointFrom} from '../../../../testing/navdata/geometry';
import {ARC_STATION, arcRoute} from '../../../../testing/navdata/arcRoute';

// The sizes of the KLN 90B: 30 en-route legs (KLN 90B 4-1, 4-4); 45 for FPL 0 is the maintainer's ruling (see
// kln90b/src/data/flightplan/KLN90BFlightplanSizes.ts), not a page of the guide. The unit passes its own sizes.
const KLN90B_FLIGHTPLAN_SIZES: FlightplanSizes = {enRouteLegs: 30, fpl0Legs: 45};
const identsOf = (legs: readonly KLNFlightplanLeg[]): string[] => legs.map(l => l.wpt.icaoStruct.ident);

const NM = (nm: number) => UnitType.NMILE.convertTo(nm, UnitType.GA_RADIAN);

const user = (wpt: Facility): KLNFlightplanLeg => ({wpt, type: KLNLegType.USER});

/**
 * An ActiveWaypoint over FPL 0 with the aircraft at a given position. activateFpl0 reads only gps.coords of the
 * sensors, so nothing is booted.
 */
function activeWaypointOver(legs: KLNFlightplanLeg[], position: { lat: number; lon: number }) {
    return activeWaypointWith(legs, position).aw;
}

/**
 * The same, with the settings, FPL 0 and the bus the ActiveWaypoint works on, for tests that read or edit them, and the
 * aircraft position, which coords.set moves without re-orienting anything
 */
function activeWaypointWith(legs: KLNFlightplanLeg[], position: { lat: number; lon: number }) {
    const bus = new EventBus();
    const settings = new DefaultUserSettingManager<CoreUserSettingsTypes>(bus, [{name: 'activeWaypoint', defaultValue: ''}]);
    const coords = new GeoPoint(position.lat, position.lon);
    const sensors = {in: {gps: {coords}}} as unknown as NavSensors;
    const fpl = new Flightplan(0, legs, bus, KLN90B_FLIGHTPLAN_SIZES);
    return {aw: new ActiveWaypoint(bus, settings, sensors, fpl, null), settings, fpl, bus, coords};
}

// An open box of invented waypoints: B is 40 NM east of A, C 40 NM north of B, D 40 NM west of C
const A = airport('KAAA', 47.0, 8.0);
const bPos = pointFrom(A, 90, 40);
const B = vor('ABC', bPos.lat, bPos.lon);
const cPos = pointFrom(B, 0, 40);
const C = vor('DEF', cPos.lat, cPos.lon);
const dPos = pointFrom(C, 270, 40);
const D = vor('GHI', dPos.lat, dPos.lon);

// characterization: the Pilot's Guide does not say which leg FPL 0 activates in flight, and issue #41 asks what the
// right behavior is. The rule tested is the maintainer's: the leg the aircraft is on, else the closest. The
// missed-approach scenario of the issue needs procedures, which the harness navdata does not have.
describe('ActiveWaypoint.activateFpl0 activates the leg the aircraft is on (#41, characterization)', () => {
    it('activates the first leg when the aircraft is on it, 5 NM before B (#41)', () => {
        // The second leg is at least 5 NM away (B is its nearest point)
        const aw = activeWaypointOver([A, B, C].map(user), pointFrom(B, 270, 5));

        expect(aw.activateFpl0()).not.toBeNull();
        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('ABC');
    });

    it('activates the last leg of a dogleg when the aircraft is 1 NM beside its middle (#41)', () => {
        // 20 NM west of C on the leg C - D, 1 NM north of it. The other legs are 40 NM or more away
        const aw = activeWaypointOver([A, B, C, D].map(user), pointFrom(pointFrom(C, 270, 20), 0, 1));

        expect(aw.activateFpl0()).not.toBeNull();
        expect(aw.getActiveFplIdx()).toBe(3);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('GHI');
    });

    it('activates the first leg when the aircraft is 10 NM before A, the start of the plan (#41)', () => {
        // Before the start of the plan the closest point of the first leg lies outside the leg, so the distance to its
        // start decides: 10 NM for the first leg against at least 50 NM for the second
        const aw = activeWaypointOver([A, B, C].map(user), pointFrom(A, 270, 10));

        expect(aw.activateFpl0()).not.toBeNull();
        expect(aw.getActiveFplIdx()).toBe(1);
    });

    it('activates the first leg when the aircraft is 2 NM beside its middle (#41)', () => {
        // Predicted survivor of the #41 break: the leg the aircraft is nearest to is also the one the pre-fix check
        // picks, because the second leg is 20 NM away whichever way its closest point is judged
        const aw = activeWaypointOver([A, B, C].map(user), pointFrom(pointFrom(A, 90, 20), 0, 2));

        expect(aw.activateFpl0()).not.toBeNull();
        expect(aw.getActiveFplIdx()).toBe(1);
    });
});

describe('ActiveWaypoint.activateFpl0 with two waypoints always activates (#34)', () => {
    // KLN 90B 4-1: FPL 0 needs at least two waypoints, so two are enough to navigate. That it holds wherever the aircraft is
    // was checked in the KLN 89 trainer (the comment on findClosestLegIdx, fix commit 2b06e54).
    // "Far to the side" does not flag the old code: the foot of the perpendicular is still inside a long leg. A point
    // beyond the end or before the start of the only leg does.
    it('activates the only leg when the aircraft is 100 NM beyond its end (#34)', () => {
        const aw = activeWaypointOver([A, B].map(user), pointFrom(B, 90, 100));

        expect(aw.activateFpl0()).not.toBeNull();
        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('ABC');
    });

    it('activates the only leg when the aircraft is 100 NM before its start (#34)', () => {
        const aw = activeWaypointOver([A, B].map(user), pointFrom(A, 270, 100));

        expect(aw.activateFpl0()).not.toBeNull();
        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('ABC');
    });
});

// #554: the closest-leg search measures past a leg's end to its nearer end. In the KLN 89 trainer (2026-11-29, the abeam
// check, 2 runs; 2026-11-30, 2 runs with the leg into the waypoint as the plan's second leg) USE? with the aircraft past
// the waypoint's abeam line on the outside of the turn, before the bisector, activated the leg into the waypoint: both
// legs are as far as the waypoint there, and the earlier one won. Here the left turn at ABC of the open box; the
// aircraft is 1 NM past ABC and 3 NM south of the inbound line. Measured to its from end, KAAA - ABC would be about 41 NM
// away and DEF would win
describe('ActiveWaypoint.activateFpl0 past the abeam line of a waypoint', () => {
    it('activates the leg into the waypoint when both legs are as far as the waypoint (#554)', () => {
        const aw = activeWaypointOver([A, B, C, D].map(user), pointFrom(pointFrom(B, 90, 1), 180, 3));

        aw.activateFpl0();

        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('ABC');
    });
});

// #554, KLN 89 trainer 2026-11-30 (B2a, B2b, X1: Use? 4 runs, jump 3): 5 NM past the last waypoint on the extension of
// the last leg, the last leg is active with the FROM flag. KAAA - ABC runs east 40 NM; XYZ is 30 NM from ABC on 300. The
// aircraft, 5 NM past XYZ, is about 17.5 NM north of KAAA - ABC (the foot on the leg) and 35 NM from ABC: measured to
// the from end, the first leg would win
describe('ActiveWaypoint.activateFpl0 past the last waypoint', () => {
    it('activates the last leg when the aircraft is past its end and an earlier leg is nearer than its from waypoint (#554)', () => {
        const xPos = pointFrom(B, 300, 30);
        const X = vor('XYZ', xPos.lat, xPos.lon);
        const aw = activeWaypointOver([A, B, X].map(user), pointFrom(xPos, courseDeg(B, xPos), 5));

        aw.activateFpl0();

        expect(aw.getActiveFplIdx()).toBe(2);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('XYZ');
    });
});

// #553: on an out-and-back plan KAAA OUT KAAA the return leg lies on the outbound leg, and the two distances differ only
// by float noise. The KLN 89 activated the earlier leg, the outbound one, at every position on and beside the common
// track, whatever the heading (KLN 89 trainer, 2026-11-30: OSH GRB OSH, 12 positions, Use? 10 runs, jump 8). The leg
// runs on 037, since on a leg along a parallel the two distances happen to come out identical
describe('ActiveWaypoint.activateFpl0 on an out-and-back plan', () => {
    const outPos = pointFrom(A, 37, 40);
    const out = vor('OUT', outPos.lat, outPos.lon);

    // Before the fix the noise picked the return leg here, 2 NM along and 0.75 NM to the right (one of 19 positions in 507)
    it('activates the outbound leg when the aircraft is on it, not the return leg on top of it (#553)', () => {
        const aw = activeWaypointOver([A, out, A].map(user), pointFrom(pointFrom(A, 37, 2), 127, 0.75));

        aw.activateFpl0();

        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('OUT');
    });

    it('activates the outbound leg wherever the aircraft is on or beside the common track (#553)', () => {
        const flipped: string[] = [];
        for (let along = 1; along <= 39; along += 1) {
            for (let beside = -1.5; beside <= 1.5; beside += 0.25) {
                const aw = activeWaypointOver([A, out, A].map(user), pointFrom(pointFrom(A, 37, along), 127, beside));
                aw.activateFpl0();
                if (aw.getActiveFplIdx() !== 1) {
                    flipped.push(`${along}/${beside}`);
                }
            }
        }
        expect(flipped).toEqual([]);
    });

    // Not flown in the trainer: the same tie inside a longer plan GHI KAAA OUT KAAA GHI. GHI lies 40 NM north of KAAA, so
    // GHI - KAAA and KAAA - GHI pass about 1.8 NM from the aircraft, against 0.75 NM for the two legs of the tie
    it('activates the outbound leg of an out-and-back in the middle of a plan (#553)', () => {
        const aw = activeWaypointOver([D, A, out, A, D].map(user), pointFrom(pointFrom(A, 37, 2), 127, 0.75));

        aw.activateFpl0();

        expect(aw.getActiveFplIdx()).toBe(2);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('OUT');
    });
});

/**
 * The arc data of `arc` with its entry moved to `radial` at 10 NM, keeping the same circle object, as
 * SidStar.recalculateArcEntryData does for MOVE ? (KLN 90B 6-17)
 */
function movedArcData(arc: ArcData, radial: number): ArcData {
    const point = pointFrom(ARC_STATION, radial, 10);
    return {...arc, entryPoint: point, entryFacility: intersection(`D${radial}J`, point.lat, point.lon)};
}

/** A point `nm` out on `radial` of the arc's VOR */
const onRadial = (radial: number, nm: number) => pointFrom(ARC_STATION, radial, nm);

describe('ActiveWaypoint.activateFpl0 on a DME arc', () => {
    // #41 continued (closed): the expected leg is the leg the aircraft is on, the rule of the #41 describe above.
    // On a DME arc the closest point lies on the small circle, and it is between FROM and TO when its angle along the
    // arc, in the circle's own direction, is no larger than TO's (#121).
    // The arc P to Q runs 10 NM around a VOR from the west radial to the north radial; R is 30 NM east of Q
    const arcPlan = () => arcRoute();

    it('activates the arc leg P to Q for an aircraft at the start of the arc, so the setup holds (#121)', () => {
        // The next test stands on this: the plan and the hand-built arc work when the aircraft is at P
        const {station, legs} = arcPlan();
        const atStart = activeWaypointOver(legs, pointFrom(station, 270, 10));
        // The position of the next test lies on the arc as well, so it is a point of the leg and not a stray one
        const onArc = pointFrom(station, 330, 10);
        expect(legs[0].arcData!.circle.distance(onArc)).toBeCloseTo(0, 6);
        atStart.activateFpl0();
        expect(atStart.getActiveFplIdx()).toBe(1);
    });

    it('activates the arc leg P to Q when the aircraft is on the arc at the 330° radial (#121)', () => {
        const {station, legs} = arcPlan();
        const aw = activeWaypointOver(legs, pointFrom(station, 330, 10));

        expect(aw.activateFpl0()).not.toBeNull();
        expect(aw.getActiveFplIdx()).toBe(1);
    });

    // The other side of the rule: on the same DME circle but outside the arc's span, beside the leg Q to R, the aircraft
    // is on that leg. Deciding "always between" for an arc leg would activate the arc here (#121)
    it('activates the leg Q to R when the aircraft is on the DME circle outside the arc, at the 090° radial (#121)', () => {
        const {station, legs} = arcPlan();
        const aw = activeWaypointOver(legs, pointFrom(station, 90, 10));

        expect(aw.activateFpl0()).not.toBeNull();
        expect(aw.getActiveFplIdx()).toBe(2);
    });

    // The arc must reach the leg search as an arc. Treated as the great circle P to Q (the chord), this position inside
    // the circle, 3 NM out on the 040 radial, is about 6.8 NM from the chord with its foot inside the chord, against
    // about 7.7 NM from the leg Q to R, so the chord would win. On the arc it lies on the radial beyond the arc's end
    // at Q, so its foot is outside the arc and the arc counts its distance to the nearer end Q (#554), about 7.9 NM,
    // which loses against Q to R (#121)
    it('activates the leg Q to R for an aircraft inside the DME circle beyond the end of the arc, at the 040 radial (#121)', () => {
        const {station, legs} = arcPlan();
        const aw = activeWaypointOver(legs, pointFrom(station, 40, 3));

        expect(aw.activateFpl0()).not.toBeNull();
        expect(aw.getActiveFplIdx()).toBe(2);
    });
});

const fromHere = (p: { lat: number; lon: number }) => intersection('PPOS', p.lat, p.lon);

describe('ActiveWaypoint direct-to flows', () => {
    // characterization: the Pilot's Guide does not say which leg a cancelled direct-to returns to; the unit takes the
    // rule of the #41 tests (the comment in ActiveWaypoint.cancelDirectTo says it never keeps the old leg)
    it('characterization: cancelDirectTo activates the leg closest to the aircraft, not the leg before the direct-to', () => {
        const position = pointFrom(pointFrom(C, 270, 20), 0, 1); // beside the middle of C-D
        const aw = activeWaypointOver([A, B, C, D].map(user), position);
        aw.directToFlightplanIndex(fromHere(position), 1); // direct to B
        // Precondition: the direct-to to B is active and is not the closest leg
        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.isDctNavigation()).toBe(true);

        aw.cancelDirectTo();

        expect(aw.isDctNavigation()).toBe(false);
        expect(aw.getActiveFplIdx()).toBe(3);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('GHI');
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('DEF');
    });

    // KLN 90B 4-10: a direct-to to a waypoint of FPL 0 flies to it and then resumes the plan after it
    it('a direct-to to a waypoint of FPL 0 skips the earlier waypoints and resumes the plan after it (KLN 90B 4-10)', () => {
        const position = pointFrom(A, 90, 10); // on the first leg
        const aw = activeWaypointOver([A, B, C, D].map(user), position);
        aw.directTo(fromHere(position), C);

        expect(aw.getActiveFplIdx()).toBe(2);
        expect(identsOf(aw.getFutureLegs())).toEqual(['DEF', 'GHI']);
        expect(aw.getFollowingLeg()!.wpt.icaoStruct.ident).toBe('GHI');

        aw.sequenceToNextWaypoint();

        expect(aw.isDctNavigation()).toBe(false);
        expect(aw.getActiveFplIdx()).toBe(3);
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('DEF'); // the plan leg C-D, not the direct-to start
        // The path of the new leg is the great circle C-D: its midpoint lies on it
        expect(aw.getFromLeg()!.path.distance(pointFrom(C, 270, 20))).toBeLessThan(NM(0.01));
    });

    // KLN 90B 4-10: the plan is only resumed when the direct-to target is a waypoint of FPL 0
    it('a direct-to to a waypoint outside FPL 0 never resumes the plan (KLN 90B 4-10)', () => {
        const position = pointFrom(A, 90, 10);
        const off = vor('OFF', 46.5, 8.5);
        const aw = activeWaypointOver([A, B, C, D].map(user), position);
        aw.directTo(fromHere(position), off);

        expect(aw.getActiveFplIdx()).toBe(-1);
        expect(aw.getFollowingLeg()).toBeNull();
        expect(identsOf(aw.getFutureLegs())).toEqual(['OFF']);
        expect(aw.getDestination()!.icaoStruct.ident).toBe('OFF');

        aw.sequenceToNextWaypoint();

        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('OFF');
        expect(aw.isDctNavigation()).toBe(true);
    });

    // characterization: nothing follows the last waypoint, so the unit keeps it active (no page states it)
    it('characterization: stays on the last leg when sequencing at the end of FPL 0', () => {
        const aw = activeWaypointOver([A, B, C, D].map(user), pointFrom(C, 270, 30));
        aw.activateFpl0();
        expect(aw.getActiveFplIdx()).toBe(3); // Precondition: the last leg is active

        aw.sequenceToNextWaypoint();

        expect(aw.getActiveFplIdx()).toBe(3);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('GHI');
        expect(aw.getFollowingLeg()).toBeNull();
    });

    // KLN 90B 6-20: the destination defaults to the MAP of a loaded approach, else the last waypoint
    it('the destination is the MAP of an approach, not the last waypoint (KLN 90B 6-20)', () => {
        const legs: KLNFlightplanLeg[] = [
            user(A), user(B),
            {wpt: C, type: KLNLegType.APP, fixType: KLNFixType.FAF},
            {wpt: D, type: KLNLegType.APP, fixType: KLNFixType.MAP},
            {wpt: B, type: KLNLegType.APP, fixType: KLNFixType.MAHP},
        ];
        const aw = activeWaypointOver(legs, pointFrom(A, 90, 10));
        aw.activateFpl0();

        // The future legs stop at the MAP, so the missed approach waypoint B at the end is not among them
        expect(identsOf(aw.getFutureLegs())).toEqual(['ABC', 'DEF', 'GHI']);
        expect(aw.getDestination()!.icaoStruct.ident).toBe('GHI');
    });

    // characterization: the turn of the old leg no longer applies after a direct-to
    it('characterization: a direct-to clears the turn stack', () => {
        const aw = activeWaypointOver([A, B, C, D].map(user), pointFrom(A, 90, 10));
        aw.activateFpl0();
        const circle = GeoCircle.createGreatCircle(A, B);
        aw.turnStack.push(new TurnStackEntry(circle, new GeoPoint(B.lat, B.lon), circle));
        expect(aw.turnStack.length).toBe(1); // Precondition: the stack holds an entry

        aw.directTo(fromHere(pointFrom(A, 90, 10)), C);

        expect(aw.turnStack).toEqual([]);
    });

    // characterization: the saved waypoint is the one the unit restores at the next power-up. The ICAO V2 literal
    // is region K1, eight blanks for the airport, the ident padded to eight
    it('characterization: a direct-to saves the active waypoint', () => {
        const position = pointFrom(A, 90, 10);
        const {aw, settings} = activeWaypointWith([A, B, C, D].map(user), position);
        aw.activateFpl0();
        expect(settings.getSetting('activeWaypoint').get()).toBe('VK1        ABC     '); // Precondition: the leg before the direct-to is saved

        aw.directTo(fromHere(position), C);

        expect(settings.getSetting('activeWaypoint').get()).toBe('VK1        DEF     ');
        expect(aw.lastactiveWaypoint!.icaoStruct.ident).toBe('DEF');
    });
});

// KLN 90B 3-8, KLN 89 3-7: the first page after a power-on is the one of the waypoint active at the power-off. What counts as that
// waypoint was checked in the KLN 89 trainer, 2026-12-31 (#641); for the KLN 90B by the maintainer's ruling
describe('ActiveWaypoint, the waypoint remembered for the next power-on (#641)', () => {
    const KDDD = airport('KDDD', 47.2, 8.4);
    const saved = (settings: DefaultUserSettingManager<CoreUserSettingsTypes>) => settings.getSetting('activeWaypoint').get();
    const C_SAVED = 'VK1        DEF     ';

    it('remembers the airport of the approach for an approach waypoint, on a plan leg and with a Direct To', () => {
        const app = (wpt: Facility): KLNFlightplanLeg => ({wpt, type: KLNLegType.APP, parentFacility: KDDD});
        const position = pointFrom(A, 90, 10);
        const {aw, settings} = activeWaypointWith([user(A), app(B), app(C)], position);

        aw.activateFpl0();
        expect(aw.getActiveWpt()).toBe(B); // Precondition: the leg to the approach waypoint is active
        expect(aw.lastactiveWaypoint).toBe(KDDD);
        expect(saved(settings)).toBe('A          KDDD    ');

        aw.directTo(fromHere(position), D);
        expect(aw.lastactiveWaypoint).toBe(D); // Precondition: something else is remembered in between
        aw.directTo(fromHere(position), C);
        expect(aw.lastactiveWaypoint).toBe(KDDD);
        expect(saved(settings)).toBe('A          KDDD    ');
    });

    it.each([['SID', KLNLegType.SID], ['STAR', KLNLegType.STAR]])('remembers the waypoint itself for a waypoint of a %s', (_, type) => {
        const {aw} = activeWaypointWith([user(A), {wpt: B, type, parentFacility: KDDD}], pointFrom(A, 90, 10));

        aw.activateFpl0();

        expect(aw.lastactiveWaypoint).toBe(B);
    });

    it('forgets the waypoint, also in the setting, when a Direct To is canceled and nothing is active after it', () => {
        const position = pointFrom(A, 90, 10);
        const {aw, settings} = activeWaypointWith([], position);
        aw.directTo(fromHere(position), C);
        expect(saved(settings)).toBe(C_SAVED); // Precondition: there is something to forget

        aw.cancelDirectTo();

        expect(aw.lastactiveWaypoint).toBeNull();
        expect(saved(settings)).toBe('');
    });

    it('forgets the waypoint when an edit of FPL 0 leaves nothing active', () => {
        const {aw, settings, fpl} = activeWaypointWith([A, B].map(user), pointFrom(A, 90, 10));
        aw.activateFpl0();
        expect(saved(settings)).toBe('VK1        ABC     '); // Precondition: the leg to B is active

        fpl.deleteLeg(1);

        expect(aw.getActiveWpt()).toBeNull();
        expect(aw.lastactiveWaypoint).toBeNull();
        expect(saved(settings)).toBe('');
    });

    it('remembers the target of a Direct To to a chosen leg of the plan', () => {
        const position = pointFrom(A, 90, 10);
        const {aw, settings} = activeWaypointWith([A, B, C].map(user), position);
        aw.activateFpl0();
        expect(aw.lastactiveWaypoint).toBe(B); // Precondition: something else is remembered

        aw.directToFlightplanIndex(fromHere(position), 2);

        expect(aw.lastactiveWaypoint).toBe(C);
        expect(saved(settings)).toBe(C_SAVED);
    });

    // The unit drops the leg at the power-on, before it has a position. The trainer forgot the waypoint only once it navigated
    // with nothing active, so a second power cycle in between still finds it
    it('keeps the waypoint when the power-on drops a Direct To, until a calculation finds nothing active', () => {
        const position = pointFrom(A, 90, 10);
        const {aw, settings} = activeWaypointWith([], position);
        aw.directTo(fromHere(position), C);

        aw.dropDirectTo();
        expect(aw.getActiveWpt()).toBeNull(); // Precondition: the Direct To is gone
        expect(aw.lastactiveWaypoint).toBe(C);
        expect(saved(settings)).toBe(C_SAVED);

        aw.activateFpl0();
        expect(aw.lastactiveWaypoint).toBeNull();
        expect(saved(settings)).toBe('');
    });

    it('keeps the approach\'s airport when the power-on drops the leg to an approach waypoint', () => {
        const app: KLNFlightplanLeg = {wpt: B, type: KLNLegType.APP, parentFacility: KDDD};
        const {aw, settings} = activeWaypointWith([user(A), app], pointFrom(A, 90, 10));
        aw.activateFpl0();

        aw.dropProcedureLeg();

        expect(aw.getActiveLeg()).toBeNull(); // Precondition: the leg is gone
        expect(aw.lastactiveWaypoint).toBe(KDDD);
        expect(saved(settings)).toBe('A          KDDD    ');
    });

    // The KLN 89 trainer took the airport from the approach in FPL 0: without one, 4 of 4 starts came up on NAV 1
    it('forgets the airport when the approach is deleted under a Direct To to one of its waypoints', () => {
        const app: KLNFlightplanLeg = {wpt: C, type: KLNLegType.APP, parentFacility: KDDD};
        const position = pointFrom(A, 90, 10);
        const {aw, settings, fpl} = activeWaypointWith([user(A), user(B), app], position);
        aw.directToFlightplanIndex(fromHere(position), 2);
        expect(aw.lastactiveWaypoint).toBe(KDDD); // Precondition

        fpl.removeProcedure(KLNLegType.APP);

        expect(aw.getActiveWpt()).toBe(C); // The Direct To goes on outside the plan
        expect(aw.getActiveFplIdx()).toBe(-1);
        expect(aw.lastactiveWaypoint).toBeNull();
        expect(saved(settings)).toBe('');
    });

    // As above, but by the power-on, which is no edit: the airport stays until a calculation finds nothing active
    it('keeps the airport when the power-on removes the approach under a Direct To to one of its waypoints', () => {
        const app: KLNFlightplanLeg = {wpt: C, type: KLNLegType.APP, parentFacility: KDDD};
        const position = pointFrom(A, 90, 10);
        const {aw, fpl} = activeWaypointWith([user(A), user(B), app], position);
        aw.directToFlightplanIndex(fromHere(position), 2);

        fpl.removeProcedures();
        expect(aw.getActiveFplIdx()).toBe(-1); // The active waypoint is read between the two, as a subscriber of the plan does
        aw.dropDirectTo();

        expect(aw.lastactiveWaypoint).toBe(KDDD);
    });

    // The KLN 89 trainer: D-> HENNI, then an approach with HENNI loaded, came up on NAV 1, as after HENNI itself
    it('keeps remembering the waypoint itself when an approach that holds it is loaded during a Direct To', () => {
        const position = pointFrom(A, 90, 10);
        const {aw, fpl} = activeWaypointWith([user(A), user(B)], position);
        aw.directTo(fromHere(position), C);

        fpl.insertLeg(2, {wpt: C, type: KLNLegType.APP, parentFacility: KDDD});

        expect(aw.getActiveWpt()).toBe(C);
        expect(aw.lastactiveWaypoint).toBe(C);
    });

    it.fails('stays outside the plan when an approach that holds its target is loaded during a Direct To (KLN 89 trainer, 2026-12-31, #713)', () => {
        const position = pointFrom(A, 90, 10);
        const {aw, fpl} = activeWaypointWith([user(A), user(B)], position);
        aw.directTo(fromHere(position), C);

        fpl.insertLeg(2, {wpt: C, type: KLNLegType.APP, parentFacility: KDDD});

        expect(aw.getActiveFplIdx()).toBe(-1);
    });

    it('leaves the stored waypoint alone while nothing was active and nothing is remembered', () => {
        // A stored waypoint that did not load is not remembered (restoreLastActiveWaypoint), and its string stays
        const {aw, settings} = activeWaypointWith([], pointFrom(A, 90, 10));
        settings.getSetting('activeWaypoint').set(C_SAVED);

        aw.activateFpl0();

        expect(aw.lastactiveWaypoint).toBeNull();
        expect(saved(settings)).toBe(C_SAVED);
    });
});

// KLN 90B 6-3: the FAF is the active waypoint of the switch. That the IAF copy of a fix that is IAF and FAF counts as the FAF
// follows the maintainer's ruling of #153 (an IAF copy directly followed by the FAF copy of the same fix), so those
// cases are characterizations (#129)
describe('ActiveWaypoint.getActiveFafLeg', () => {
    const app = (wpt: Facility, fixType: KLNFixType): KLNFlightplanLeg => ({wpt, type: KLNLegType.APP, fixType});
    /** The aircraft 5 NM before B on the leg A - B, so that B (index 1) is the active waypoint */
    const activeAtB = (legs: KLNFlightplanLeg[]) => {
        const aw = activeWaypointOver(legs, pointFrom(B, 270, 5));
        aw.activateFpl0();
        expect(aw.getActiveFplIdx()).toBe(1); // Precondition: the leg at index 1 is active
        return aw;
    };

    it('returns the FAF leg itself while it is active (KLN 90B 6-3)', () => {
        const faf = app(B, KLNFixType.FAF);
        const aw = activeAtB([user(A), faf, app(C, KLNFixType.MAP)]);

        expect(aw.getActiveFafLeg()).toBe(faf);
    });

    it('returns the FAF copy while the IAF copy of the same fix is active (characterization, #129)', () => {
        const fafCopy = app(B, KLNFixType.FAF);
        const aw = activeAtB([user(A), app(B, KLNFixType.IAF), fafCopy, app(C, KLNFixType.MAP)]);

        expect(aw.getActiveFafLeg()).toBe(fafCopy);
    });

    it('returns null while an IAF is active and the next leg is the FAF of another fix (characterization, #129)', () => {
        const aw = activeAtB([user(A), app(B, KLNFixType.IAF), app(C, KLNFixType.FAF), app(D, KLNFixType.MAP)]);

        expect(aw.getActiveFafLeg()).toBeNull();
    });

    it('returns null while an IAF is active and the next leg is not a FAF (characterization, #129)', () => {
        const aw = activeAtB([user(A), app(B, KLNFixType.IAF), app(C, KLNFixType.MAP)]);

        expect(aw.getActiveFafLeg()).toBeNull();
    });

    it('returns null while an IAF is active and the FAF of the same fix is not the next leg (characterization, #129)', () => {
        const aw = activeAtB([user(A), app(B, KLNFixType.IAF), app(C, KLNFixType.IAF), app(B, KLNFixType.FAF), app(D, KLNFixType.MAP)]);

        expect(aw.getActiveFafLeg()).toBeNull();
    });

    it('returns null while the IAF is the last leg of the plan (characterization, #129)', () => {
        const aw = activeAtB([user(A), app(B, KLNFixType.IAF)]);

        expect(aw.getActiveFafLeg()).toBeNull();
    });

    // #670: the Direct To stays on the leg object, which FPL 0 no longer holds
    it('returns null while a Direct To is on a FAF that was removed from FPL 0', () => {
        const faf = app(B, KLNFixType.FAF);
        const aw = activeAtB([user(A), faf, app(C, KLNFixType.MAP)]);
        aw.directToFlightplanIndex(A, 1);
        expect(aw.getActiveFafLeg()).toBe(faf); // Precondition: a Direct To the FAF of FPL 0 counts

        aw.fpl0.removeProcedure(KLNLegType.APP);

        expect([aw.getActiveLeg(), aw.getActiveFplIdx()]).toEqual([faf, -1]); // Precondition: the Direct To goes on
        expect(aw.getActiveFafLeg()).toBeNull();
    });

    it('returns null while a leg that is neither IAF nor FAF is active (characterization, #129)', () => {
        const aw = activeAtB([user(A), app(B, KLNFixType.MAP)]);

        expect(aw.getActiveFafLeg()).toBeNull();
    });
});

// KLN 90B 6-17: MOVE ? moves a DME arc entry in place (Flightplan.setArcEntry), so ArcEntryMove.moveArcEntry tells the active
// waypoint which leg moved (the design, docs/superpowers/specs/2026-10-28-arc-entry-move-design.md)
describe('ActiveWaypoint.onArcEntryMoved (KLN 90B 6-17)', () => {
    /** A turn entry of no particular geometry: the tests only follow the objects */
    const anyTurn = () => {
        const circle = GeoCircle.createGreatCircle(A, B);
        return new TurnStackEntry(circle, new GeoPoint(B.lat, B.lon), circle);
    };

    /** KAAA 40 NM and ABC 20 NM out on the 270 radial, then the arc entry: ABC is active, the entry is the next leg */
    function entryAfterActive() {
        const kaaa = onRadial(270, 40);
        const abc = onRadial(270, 20);
        const {legs} = arcRoute([airport('KAAA', kaaa.lat, kaaa.lon), vor('ABC', abc.lat, abc.lon)]);
        const position = onRadial(270, 30);
        const {aw, fpl} = activeWaypointWith(legs, position);
        aw.activateFpl0();
        expect(aw.getActiveFplIdx()).toBe(1); // Precondition: ABC, the arc entry is the next leg
        return {aw, fpl, legs, position};
    }

    // #441: the same handling as an edit of the next leg (#408, rule (c)): the own started turn goes, a lead plan is
    // decided again
    it('drops the own started turn and a lead plan when the entry after the active waypoint moves (#441)', () => {
        const {aw, fpl, legs} = entryAfterActive();
        aw.startOwnTurn(anyTurn());
        aw.turnPlan = TurnPlan.AT_LEAD;

        fpl.setArcEntry(2, movedArcData(legs[2].arcData!, 280));
        aw.onArcEntryMoved(2);

        expect(aw.ownTurnStarted).toBe(false);
        expect(aw.turnStack).toEqual([]);
        expect(aw.turnPlan).toBeNull();
    });

    it('keeps a leftover of the previous turn when the entry after the active waypoint moves, and opens an abeam plan (#441, #614)', () => {
        const {aw, fpl, legs} = entryAfterActive();
        const leftover = anyTurn();
        aw.turnStack.push(leftover);
        aw.turnPlan = TurnPlan.AT_ABEAM;

        fpl.setArcEntry(2, movedArcData(legs[2].arcData!, 280));
        aw.onArcEntryMoved(2);

        expect(aw.turnPlan).toBeNull(); // Decided again with the on-course state carried over (#614)
        expect(aw.turnStack).toHaveLength(1);
        expect(aw.turnStack[0]).toBe(leftover);
    });

    it('changes nothing when an entry two legs after the active waypoint moves', () => {
        const kaaa = onRadial(270, 40);
        const abc = onRadial(270, 25);
        const def = onRadial(270, 15);
        const {legs} = arcRoute([airport('KAAA', kaaa.lat, kaaa.lon), vor('ABC', abc.lat, abc.lon), vor('DEF', def.lat, def.lon)]);
        const {aw, fpl} = activeWaypointWith(legs, onRadial(270, 32));
        aw.activateFpl0();
        expect(aw.getActiveFplIdx()).toBe(1); // Precondition: ABC, the arc entry two legs after it
        const turn = anyTurn();
        aw.startOwnTurn(turn);
        aw.turnPlan = TurnPlan.AT_LEAD;
        const from = aw.getFromLeg();

        fpl.setArcEntry(3, movedArcData(legs[3].arcData!, 280));
        aw.onArcEntryMoved(3);

        expect(aw.ownTurnStarted).toBe(true);
        expect(aw.turnStack).toHaveLength(1);
        expect(aw.turnStack[0]).toBe(turn);
        expect(aw.turnPlan).toBe(TurnPlan.AT_LEAD);
        expect(aw.getFromLeg()).toBe(from);
    });

    it('changes nothing during a Direct To outside FPL 0', () => {
        const {aw, fpl, legs, position} = entryAfterActive();
        aw.directTo(fromHere(position), vor('OFF', 46.5, 8.5));
        expect(aw.getActiveFplIdx()).toBe(-1); // Precondition: a Direct To outside FPL 0
        const turn = anyTurn();
        aw.startOwnTurn(turn);
        aw.turnPlan = TurnPlan.AT_LEAD;
        const from = aw.getFromLeg();

        fpl.setArcEntry(2, movedArcData(legs[2].arcData!, 280));
        aw.onArcEntryMoved(2);

        expect(aw.ownTurnStarted).toBe(true);
        expect(aw.turnStack).toHaveLength(1);
        expect(aw.turnStack[0]).toBe(turn);
        expect(aw.turnPlan).toBe(TurnPlan.AT_LEAD);
        expect(aw.getFromLeg()).toBe(from);
    });
});

// #442: a move of the entry that is the active waypoint calculates the path again, and the turn by the rule of #441
describe('ActiveWaypoint.onArcEntryMoved on the active entry (KLN 90B 6-17, #442)', () => {
    const anyTurn = () => {
        const circle = GeoCircle.createGreatCircle(A, B);
        return new TurnStackEntry(circle, new GeoPoint(B.lat, B.lon), circle);
    };

    /** KAAA 40 NM out on the 270 radial, then the arc entry, which is active with the aircraft 20 NM out */
    function entryActive() {
        const kaaa = onRadial(270, 40);
        const {legs} = arcRoute([airport('KAAA', kaaa.lat, kaaa.lon)]);
        const position = onRadial(270, 20);
        const {aw, fpl} = activeWaypointWith(legs, position);
        aw.activateFpl0();
        expect(aw.getActiveFplIdx()).toBe(1); // Precondition: the arc entry PPP is active
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('PPP');
        return {aw, fpl, legs, position};
    }

    it('drops the own started turn and a lead plan when the active entry moves, and calculates the path again (#442)', () => {
        const {aw, fpl, legs} = entryActive();
        aw.startOwnTurn(anyTurn());
        aw.turnPlan = TurnPlan.AT_LEAD;
        const oldEntry = legs[1].wpt;

        fpl.setArcEntry(1, movedArcData(legs[1].arcData!, 280));
        aw.onArcEntryMoved(1);

        expect(aw.ownTurnStarted).toBe(false);
        expect(aw.turnStack).toEqual([]);
        expect(aw.turnPlan).toBeNull();
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('KAAA');
        // GeoCircle.distance is signed, so both sides are measured as absolute values: the moved entry on the path, the
        // old one, about 1.7 NM away, off it
        expect(Math.abs(aw.getFromLeg()!.path.distance(legs[1].wpt))).toBeLessThan(NM(0.01));
        expect(Math.abs(aw.getFromLeg()!.path.distance(oldEntry))).toBeGreaterThan(NM(1));
    });

    it('opens an abeam plan when the active entry moves (#442, #614)', () => {
        const {aw, fpl, legs} = entryActive();
        aw.turnPlan = TurnPlan.AT_ABEAM;

        fpl.setArcEntry(1, movedArcData(legs[1].arcData!, 280));
        aw.onArcEntryMoved(1);

        expect(aw.turnPlan).toBeNull(); // Decided again with the on-course state carried over (#614)
    });

    // Unlike an edit of the next leg (#408, #441), the move changes the active leg itself, and a turn left over from the
    // previous waypoint, such as the run-out of its abeam turn, was made onto the old one: it goes too (the maintainer,
    // 2026-10-28)
    it('drops a turn left over from the previous waypoint when the active entry moves (#442)', () => {
        const {aw, fpl, legs} = entryActive();
        aw.turnStack.push(anyTurn());
        expect(aw.ownTurnStarted).toBe(false); // Precondition: the turn on the stack is not PPP's own

        fpl.setArcEntry(1, movedArcData(legs[1].arcData!, 280));
        aw.onArcEntryMoved(1);

        expect(aw.turnStack).toEqual([]);
    });

    it('applies the same rule to a Direct To to the entry (#442)', () => {
        const {aw, fpl, legs, position} = entryActive();
        const origin = fromHere(position);
        aw.directToFlightplanIndex(origin, 1);
        aw.startOwnTurn(anyTurn());
        aw.turnPlan = TurnPlan.AT_LEAD;
        const oldEntry = legs[1].wpt;

        fpl.setArcEntry(1, movedArcData(legs[1].arcData!, 280));
        aw.onArcEntryMoved(1);

        expect(aw.ownTurnStarted).toBe(false);
        expect(aw.turnStack).toEqual([]);
        expect(aw.turnPlan).toBeNull();
        expect(aw.isDctNavigation()).toBe(true);
        expect(aw.getFromWpt()).toBe(origin);
        // GeoCircle.distance is signed, so both sides are measured as absolute values: the moved entry on the path, the
        // old one, about 1.7 NM away, off it
        expect(Math.abs(aw.getFromLeg()!.path.distance(legs[1].wpt))).toBeLessThan(NM(0.01));
        expect(Math.abs(aw.getFromLeg()!.path.distance(oldEntry))).toBeGreaterThan(NM(1));
    });
});

// #420: the from waypoint is a copy made at the activation, so a move of the entry of the active arc renews it
describe('ActiveWaypoint.onArcEntryMoved on the entry of the active arc (KLN 90B 6-17, #420)', () => {
    const anyTurn = () => {
        const circle = GeoCircle.createGreatCircle(A, B);
        return new TurnStackEntry(circle, new GeoPoint(B.lat, B.lon), circle);
    };

    /** KAAA 40 NM out on the 270 radial, then the arc, which is active with the aircraft on it at the 330 radial */
    function arcActive() {
        const kaaa = onRadial(270, 40);
        const {legs} = arcRoute([airport('KAAA', kaaa.lat, kaaa.lon)]);
        const position = onRadial(330, 10);
        const {aw, fpl} = activeWaypointWith(legs, position);
        aw.activateFpl0();
        expect(aw.getActiveFplIdx()).toBe(2); // Precondition: the arc PPP to QQQ is the active leg
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('QQQ');
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('PPP');
        return {aw, fpl, legs, position};
    }

    it('makes the moved entry the from waypoint of the active arc, with the arc as its path (#420)', () => {
        const {aw, fpl, legs} = arcActive();
        const turn = anyTurn();
        aw.startOwnTurn(turn);
        aw.turnPlan = TurnPlan.AT_LEAD;

        fpl.setArcEntry(1, movedArcData(legs[1].arcData!, 300));
        aw.onArcEntryMoved(1);

        expect(aw.getFromWpt()).toBe(legs[1].wpt);
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('D300J');
        expect(aw.getFromLeg()!.path).toBe(legs[1].arcData!.circle);
        // Only the from waypoint changes: the turn state of the active waypoint QQQ stays
        expect(aw.ownTurnStarted).toBe(true);
        expect(aw.turnStack).toHaveLength(1);
        expect(aw.turnStack[0]).toBe(turn);
        expect(aw.turnPlan).toBe(TurnPlan.AT_LEAD);
    });

    // The turn onto the arc, left over from the entry's sequencing, is the previous waypoint's and on the arc's circle,
    // which the move keeps: it stays
    it('keeps the turn onto the arc left over from the entry when the entry of the active arc moves (#420)', () => {
        const {aw, fpl, legs} = arcActive();
        const leftover = anyTurn();
        aw.turnStack.push(leftover);
        expect(aw.ownTurnStarted).toBe(false); // Precondition: the turn on the stack is not QQQ's own

        fpl.setArcEntry(1, movedArcData(legs[1].arcData!, 300));
        aw.onArcEntryMoved(1);

        expect(aw.turnStack).toHaveLength(1);
        expect(aw.turnStack[0]).toBe(leftover);
        expect(aw.turnPlan).toBeNull();
    });

    it('drops an abeam turn left over from the entry when the entry of the active arc moves, whose XTK would count to the old one (#624)', () => {
        const {aw, fpl, legs} = arcActive();
        const leftover = TurnStackEntry.abeamTurn(B, GeoCircle.createGreatCircle(B, C), 'left');
        aw.turnStack.push(leftover);
        expect(aw.ownTurnStarted).toBe(false); // Precondition: the turn on the stack is not QQQ's own

        fpl.setArcEntry(1, movedArcData(legs[1].arcData!, 300));
        aw.onArcEntryMoved(1);

        expect(aw.turnStack).toEqual([]);
        expect(aw.turnPlan).toBeNull();
    });

    // After the arc and its end QQQ are flown, MOVE ? is still offered on its entry (KLN 90B 6-17); the entry is two legs before the
    // active waypoint RRR, whose from waypoint is QQQ
    it('changes nothing when an entry two legs before the active waypoint moves (#420)', () => {
        const kaaa = onRadial(270, 40);
        const {legs} = arcRoute([airport('KAAA', kaaa.lat, kaaa.lon)]);
        const {aw, fpl} = activeWaypointWith(legs, pointFrom(onRadial(0, 10), 90, 15));
        aw.activateFpl0();
        expect(aw.getActiveFplIdx()).toBe(3); // Precondition: RRR, from QQQ
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('QQQ');
        const from = aw.getFromLeg();

        fpl.setArcEntry(1, movedArcData(legs[1].arcData!, 300));
        aw.onArcEntryMoved(1);

        expect(aw.getFromLeg()).toBe(from);
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('QQQ');
    });

    it('keeps the Direct To origin as from when the entry before the Direct To waypoint moves (#420)', () => {
        const {aw, fpl, legs, position} = arcActive();
        const origin = fromHere(position);
        aw.directToFlightplanIndex(origin, 2);
        const from = aw.getFromLeg();

        fpl.setArcEntry(1, movedArcData(legs[1].arcData!, 300));
        aw.onArcEntryMoved(1);

        expect(aw.getFromWpt()).toBe(origin);
        expect(aw.getFromLeg()).toBe(from);
    });
});

// #440: an edit in front of the active waypoint moves the active leg to another index (the design,
// docs/superpowers/specs/2026-10-29-turn-plan-decision-design.md, section 3.3; checked in the KLN 89 trainer, 2026-10-28)
describe('ActiveWaypoint through an edit in front of the active waypoint (#440)', () => {
    /** A turn entry of no particular geometry: the tests only follow the objects */
    const anyTurn = () => {
        const circle = GeoCircle.createGreatCircle(A, B);
        return new TurnStackEntry(circle, new GeoPoint(B.lat, B.lon), circle);
    };

    /** The run-out of an abeam turn at ABC onto the leg to DEF (#406) */
    const runOut = () => TurnStackEntry.abeamTurn(B, GeoCircle.createGreatCircle(B, C), 'left');

    /**
     * The open box A B C D with the aircraft 20 NM along the leg B - C: DEF is active from ABC. Records the indexes the
     * activeWaypointChanged event publishes
     */
    function activeOnBC() {
        const position = pointFrom(B, 0, 20);
        const {aw, fpl, bus, settings} = activeWaypointWith([A, B, C, D].map(user), position);
        aw.activateFpl0();
        expect(aw.getActiveFplIdx()).toBe(2); // Precondition: DEF is active, from ABC
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('ABC');
        const published: number[] = [];
        bus.getSubscriber<ActiveWaypointChangedEvents>().on('activeWaypointChanged').handle(idx => published.push(idx));
        published.length = 0; // a subscription may replay the last value
        return {aw, fpl, settings, published, position};
    }

    // 3a'': the own started turn and the plan stay, and the FROM is the same object
    it("keeps the own started turn, the plan and the FROM when a waypoint in front of the FROM is deleted (KLN 89 trainer, 3a'')", () => {
        const {aw, fpl, published} = activeOnBC();
        const rollIn = anyTurn();
        const circle = anyTurn();
        aw.startOwnTurn(rollIn, circle);
        aw.turnPlan = TurnPlan.AT_LEAD;
        const from = aw.getFromLeg();

        fpl.deleteLeg(0);

        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('DEF');
        expect(aw.getFromLeg()).toBe(from);
        expect(aw.isDctNavigation()).toBe(false);
        expect(aw.ownTurnStarted).toBe(true);
        expect(aw.turnPlan).toBe(TurnPlan.AT_LEAD);
        expect(aw.turnStack).toHaveLength(2);
        expect(aw.turnStack[0]).toBe(rollIn);
        expect(aw.turnStack[1]).toBe(circle);
        expect(published).toEqual([1]);
    });

    // 3b, 3b': a turn circle left over from the waypoint just sequenced goes. 3c kept the abeam plan at 1.5 NM, because the unit was off
    // course and stays so above 1.0 NM (#614; nextLegEdit.test.ts of the KLN 90B holds it with the engine)
    it("drops a turn circle left over from the previous waypoint and opens the plan (KLN 89 trainer, 3b, 3b'; #614)", () => {
        const {aw, fpl} = activeOnBC();
        aw.turnStack.push(anyTurn(), anyTurn());
        aw.turnPlan = TurnPlan.AT_ABEAM;

        fpl.deleteLeg(0);

        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.turnStack).toEqual([]);
        expect(aw.ownTurnStarted).toBe(false);
        expect(aw.turnPlan).toBeNull(); // Decided again with the on-course state carried over (#614)
    });

    // A turn stands for the leg that is flown after it. The waypoint's own turn outlives its sequencing (#624), a turn left over from the
    // waypoint before does not
    it.each([[true, 'circle', 1], [false, 'circle', 0], [true, 'abeam turn', 1], [false, 'abeam turn', 0]])('at a sequencing with a turn of the waypoint\'s own %s (%s) keeps %d turns', (own, kind, kept) => {
        const {aw, fpl} = activeOnBC();
        fpl.insertLeg(3, user(vor('ZZZ', 49, 9)));
        expect(aw.getActiveFplIdx()).toBe(2);
        aw.turnStack.push(kind === 'circle' ? anyTurn() : runOut());
        aw.ownTurnStarted = own;

        aw.sequenceToNextWaypoint();

        expect(aw.getActiveFplIdx()).toBe(3);
        expect(aw.turnStack).toHaveLength(kept);
        expect(aw.ownTurnStarted).toBe(false);
    });

    // 3d: the run-out of a zero-size abeam turn stays (one pass, medium)
    it('keeps the run-out of an abeam turn of the previous waypoint (KLN 89 trainer, 3d)', () => {
        const {aw, fpl} = activeOnBC();
        const kept = runOut();
        aw.turnStack.push(kept);

        fpl.deleteLeg(0);

        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.turnStack).toHaveLength(1);
        expect(aw.turnStack[0]).toBe(kept);
    });

    // 3f: an insert in front of the FROM changed nothing of the active leg
    it('follows the active leg when a waypoint is inserted in front of the FROM (KLN 89 trainer, 3f)', () => {
        const {aw, fpl, published} = activeOnBC();
        aw.turnPlan = TurnPlan.AT_LEAD;
        const from = aw.getFromLeg();

        fpl.insertLeg(1, user(vor('XXX', 46.5, 8.5)));

        expect(aw.getActiveFplIdx()).toBe(3);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('DEF');
        expect(aw.getFromLeg()).toBe(from);
        expect(aw.turnPlan).toBeNull(); // Decided again with the on-course state carried over (#614)
        expect(published).toEqual([3]);
    });

    // #408: the leg after the active waypoint is checked once the index has followed, as for a Direct To. Here one batch
    // deletes a waypoint in front and the waypoint after the active one: the own turn and a lead plan go
    it('checks the leg after the active waypoint once the index has followed (#408)', () => {
        const {aw, fpl} = activeOnBC();
        aw.startOwnTurn(anyTurn());
        aw.turnPlan = TurnPlan.AT_LEAD;

        fpl.deleteLeg(0);
        fpl.deleteLeg(2); // GHI, now after DEF at index 1

        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.ownTurnStarted).toBe(false);
        expect(aw.turnStack).toEqual([]);
        expect(aw.turnPlan).toBeNull();
    });

    // 3f: the inserted waypoint became the active one from the FROM, 138 NM away, because its leg was the nearest (8T - 8Q
    // about 1.5 NM from the aircraft, 8Q - 8S about 26 NM; the nearest rule of 2026-11-29, #551). XXX goes 150 NM from B
    // on bearing 007, between ABC and DEF: ABC - XXX is about 2.4 NM from the aircraft, XXX - DEF about 20 NM. The old
    // leg's index is the new leg's, so the turn state must be cleared although the index stays
    it('makes a waypoint inserted between the FROM and the TO active when its leg is the nearest (KLN 89 trainer, 3f)', () => {
        const {aw, fpl, settings, published} = activeOnBC();
        aw.turnStack.push(anyTurn());
        aw.startOwnTurn(anyTurn());
        aw.turnPlan = TurnPlan.AT_ABEAM;
        const xPos = pointFrom(B, 7, 150);

        fpl.insertLeg(2, user(vor('XXX', xPos.lat, xPos.lon)));

        expect(aw.getActiveFplIdx()).toBe(2);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('XXX');
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('ABC');
        expect(aw.isDctNavigation()).toBe(false);
        // The path is the great circle ABC - XXX: a point 50 NM along it lies on it
        expect(Math.abs(aw.getFromLeg()!.path.distance(pointFrom(B, courseDeg(B, xPos), 50)))).toBeLessThan(NM(0.01));
        expect(aw.turnStack).toEqual([]);
        expect(aw.ownTurnStarted).toBe(false);
        expect(aw.turnPlan).toBeNull();
        expect(aw.getFollowingLeg()!.wpt.icaoStruct.ident).toBe('DEF');
        expect(settings.getSetting('activeWaypoint').get()).toBe('VK1        XXX     ');
        expect(published).toEqual([2]);
    });

    // #551: where the inserted waypoint's own leg is not the nearest, the nearest leg wins. XXX goes 100 NM east of B,
    // between ABC and DEF: XXX - DEF is about 18 NM from the aircraft, ABC - XXX about 20 NM, so DEF becomes active from XXX
    it('activates the nearest leg when the inserted waypoint\'s leg is not the nearest (#551)', () => {
        const {aw, fpl} = activeOnBC();
        aw.turnStack.push(anyTurn());
        aw.startOwnTurn(anyTurn());
        aw.turnPlan = TurnPlan.AT_ABEAM;
        const xPos = pointFrom(B, 90, 100);

        fpl.insertLeg(2, user(vor('XXX', xPos.lat, xPos.lon)));

        expect(aw.getActiveFplIdx()).toBe(3);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('DEF');
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('XXX');
        expect(aw.turnStack).toEqual([]);
        expect(aw.ownTurnStarted).toBe(false);
        expect(aw.turnPlan).toBeNull();
    });

    // 3e: deleting the FROM activates the closest leg. Without ABC the legs are KAAA - DEF, about 14 NM from the
    // aircraft, and DEF - GHI, 20 NM: DEF active from KAAA
    it('activates the closest leg when the FROM is deleted (KLN 89 trainer, 3e)', () => {
        const {aw, fpl} = activeOnBC();
        aw.turnStack.push(runOut());
        aw.turnPlan = TurnPlan.AT_ABEAM;

        fpl.deleteLeg(1);

        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('DEF');
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('KAAA');
        expect(aw.turnStack).toEqual([]);
        expect(aw.turnPlan).toBeNull();
    });

    // 3e with the FROM further down the plan: GHI is active from DEF at index 2, and DEF goes, so GHI comes to index 2.
    // The leg two in front of it (ABC) is not the FROM's, so no insert is assumed between them: without DEF the legs are
    // KAAA - ABC, 40 NM from the aircraft, and ABC - GHI, about 14 NM: GHI active from ABC
    it('activates the closest leg when a FROM further down the plan is deleted (KLN 89 trainer, 3e)', () => {
        const {aw, fpl} = activeWaypointWith([A, B, C, D].map(user), pointFrom(C, 270, 20));
        aw.activateFpl0();
        expect(aw.getActiveFplIdx()).toBe(3); // Precondition: GHI is active, from DEF
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('DEF');
        aw.turnStack.push(anyTurn());
        aw.turnPlan = TurnPlan.AT_LEAD;

        fpl.deleteLeg(2);

        expect(aw.getActiveFplIdx()).toBe(2);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('GHI');
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('ABC');
        expect(aw.turnStack).toEqual([]);
        expect(aw.turnPlan).toBeNull();
    });

    // Two waypoints inserted between the FROM and the TO in one batch: the closest leg is activated, as for any edit
    // (#551). XXX and YYY go 10 and 30 NM north of B, on the active leg B - C: the aircraft, 20 NM north of B, is on
    // XXX - YYY
    it('activates the closest leg when two waypoints are inserted between the FROM and the TO in one batch', () => {
        const {aw, fpl} = activeOnBC();
        const xPos = pointFrom(B, 0, 10);
        const yPos = pointFrom(B, 0, 30);

        fpl.insertLeg(2, user(vor('XXX', xPos.lat, xPos.lon)));
        fpl.insertLeg(3, user(vor('YYY', yPos.lat, yPos.lon)));

        expect(aw.getActiveFplIdx()).toBe(3);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('YYY');
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('XXX');
    });

    // A Direct To follows its target and keeps its origin; the FPL 0 rule does not apply to it (the design, Review
    // Focus 5)
    it('keeps a Direct To to an FPL 0 waypoint when the plan leg before it is deleted', () => {
        const {aw, fpl, position} = activeOnBC();
        const origin = fromHere(position);
        aw.directToFlightplanIndex(origin, 2);
        const leftover = runOut();
        aw.turnStack.push(anyTurn(), leftover);
        aw.turnPlan = TurnPlan.AT_LEAD;

        fpl.deleteLeg(0); // KAAA: ABC, the plan leg the FROM was made from before the Direct To, is now before DEF

        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.isDctNavigation()).toBe(true);
        expect(aw.getFromWpt()).toBe(origin);
        expect(aw.turnStack).toHaveLength(2);
        expect(aw.turnStack[1]).toBe(leftover);
        expect(aw.turnPlan).toBeNull(); // Decided again with the on-course state carried over (#614)
    });
});

// #445: a SID replaced by one of the same length, in one batch as Apt7Page.loadNow does it, leaves the active waypoint
// at its index, and only the leg in front of it shows the edit. assertToMatchesFplIdx compares that leg by instance too,
// so the FROM gone is noticed as for a replacement of a different length, and the closest leg is activated, by analogy
// with deleting the FROM (KLN 89 trainer, 3e); a batch that deletes the FROM and inserts procedure legs at once was not
// flown in the trainer (the design's call).
// FPL 0 is KAAA SIDA1 SIDA2 ABC DEF; the aircraft is 10 NM along the leg SIDA2 - ABC, so ABC (index 3) is active from
// SIDA2. The new SID is SIDB1 SIDB2. SIDB2 lies 15° off SIDA2 as seen from ABC, so that the leg SIDB2 - ABC is the
// closest leg after the batch, and keeping the old FROM is told apart from activating the closest leg
describe('ActiveWaypoint when the active SID or STAR is replaced by one of the same length (#445)', () => {
    const sid = (ident: string, p: { lat: number; lon: number }): KLNFlightplanLeg => ({wpt: intersection(ident, p.lat, p.lon), type: KLNLegType.SID});
    const star = (ident: string, p: { lat: number; lon: number }): KLNFlightplanLeg => ({wpt: intersection(ident, p.lat, p.lon), type: KLNLegType.STAR});
    const app = (wpt: Facility, fixType: KLNFixType): KLNFlightplanLeg => ({wpt, type: KLNLegType.APP, fixType});
    const sidA2 = pointFrom(B, 315, 20);

    /** A turn entry of no particular geometry: the tests only follow the objects */
    const anyTurn = () => {
        const circle = GeoCircle.createGreatCircle(A, B);
        return new TurnStackEntry(circle, new GeoPoint(B.lat, B.lon), circle);
    };

    /** The run-out of an abeam turn at ABC onto the leg to DEF (#406) */
    const runOut = () => TurnStackEntry.abeamTurn(B, GeoCircle.createGreatCircle(B, C), 'left');

    /** Replaces SIDA1 SIDA2 by SIDB1 SIDB2 in one batch, as Apt7Page.loadNow does it */
    function swapSid(fpl: Flightplan, sidB1 = pointFrom(A, 180, 10), sidB2 = pointFrom(B, 300, 20)) {
        fpl.startBatchInsert();
        fpl.removeProcedure(KLNLegType.SID);
        fpl.insertLeg(1, sid('SIDB1', sidB1));
        fpl.insertLeg(2, sid('SIDB2', sidB2));
        fpl.finishBatchInsert();
    }

    /** The aircraft, 10 NM along the leg SIDA2 - ABC */
    const aircraft = pointFrom(B, 315, 10);

    /** ABC active from SIDA2, then `beforeBatch`, then the SID swapped */
    function replaceSid(beforeBatch: (aw: ActiveWaypoint) => void = () => {}, sidB1?: { lat: number; lon: number }, sidB2?: { lat: number; lon: number }) {
        const legs = [user(A), sid('SIDA1', pointFrom(A, 0, 10)), sid('SIDA2', sidA2), user(B), user(C)];
        const {aw, fpl} = activeWaypointWith(legs, aircraft);
        aw.activateFpl0();
        const before = {idx: aw.getActiveFplIdx(), from: aw.getFromWpt()!.icaoStruct.ident};
        beforeBatch(aw);
        swapSid(fpl, sidB1, sidB2);
        return {aw, fpl, before};
    }

    // The sibling that holds the preconditions of the tests below: ABC was active from SIDA2, and after the batch it is
    // still at index 3, with SIDB2 in front of it
    it('leaves the active waypoint at its index with the new SID in front of it (control of the #445 tests)', () => {
        const {aw, fpl, before} = replaceSid();
        expect(before).toEqual({idx: 3, from: 'SIDA2'});
        expect(identsOf(fpl.getLegs())).toEqual(['KAAA', 'SIDB1', 'SIDB2', 'ABC', 'DEF']);
        expect(aw.getActiveFplIdx()).toBe(3);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('ABC');
    });

    it('makes the new SID\'s last fix the FROM when the active SID is replaced by one of the same length (#445)', () => {
        const {aw} = replaceSid();
        // As NavCalculator.updateActiveLeg reads it: the active leg first, which runs assertToMatchesFplIdx, then the FROM
        expect(aw.getActiveLeg()!.wpt.icaoStruct.ident).toBe('ABC');
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('SIDB2');
        expect(aw.getActiveFplIdx()).toBe(3);
        // The path is the great circle SIDB2 - ABC: a point 10 NM from B toward SIDB2 lies on it
        expect(Math.abs(aw.getFromLeg()!.path.distance(pointFrom(B, 300, 10)))).toBeLessThan(NM(0.01));
    });

    // The closest leg is taken also when it is not the leg into the active waypoint: the new SID's leg SIDB1 - SIDB2
    // runs through the aircraft, 10 NM to either side of it, while the leg SIDB2 - ABC is about 7 NM away. The active
    // waypoint does not stay at its index, as it would if only the FROM were made again
    it('activates the closest leg also when it is a leg of the new SID (#445)', () => {
        const {aw} = replaceSid(undefined, pointFrom(aircraft, 45, 10), pointFrom(aircraft, 225, 10));

        expect(aw.getActiveFplIdx()).toBe(2);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('SIDB2');
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('SIDB1');
    });

    it('clears the turn state, the run-out included, as a replacement of a different length does (#445)', () => {
        const {aw} = replaceSid(aw => {
            aw.turnStack.push(runOut());
            aw.turnPlan = TurnPlan.AT_ABEAM;
        });

        expect(aw.getActiveFplIdx()).toBe(3);
        expect(aw.turnStack).toEqual([]);
        expect(aw.turnPlan).toBeNull();
    });

    // KAAA ABC STA1 STA2 DEF GHI, with DEF the IAF and GHI the FAF of the approach; the aircraft is 10 NM along STA2 - DEF,
    // so DEF (index 4) is active from STA2. Apt7Page.loadNow inserts the new STAR in front of the approach, which keeps its
    // legs. STB2 lies 15° off STA2 as seen from DEF, so that the leg STB2 - DEF is the closest leg after the batch
    it('makes the new STAR\'s last fix the FROM when the STAR in front of the first approach fix is replaced by one of the same length (#445)', () => {
        const legs = [user(A), user(B), star('STA1', pointFrom(C, 225, 30)), star('STA2', pointFrom(C, 180, 20)),
            app(C, KLNFixType.IAF), app(D, KLNFixType.FAF)];
        const {aw, fpl} = activeWaypointWith(legs, pointFrom(C, 180, 10));
        aw.activateFpl0();
        expect(aw.getActiveFplIdx()).toBe(4); // Precondition: DEF is active, from STA2
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('STA2');
        const iaf = fpl.getLegs()[4];

        fpl.startBatchInsert();
        fpl.removeProcedure(KLNLegType.STAR);
        fpl.insertLeg(2, star('STB1', pointFrom(B, 270, 20)));
        fpl.insertLeg(3, star('STB2', pointFrom(C, 195, 20)));
        fpl.finishBatchInsert();

        expect(identsOf(fpl.getLegs())).toEqual(['KAAA', 'ABC', 'STB1', 'STB2', 'DEF', 'GHI']);
        expect(aw.getActiveLeg()).toBe(iaf);
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('STB2');
    });

    // A Direct To flies from its own origin, so the leg in front of its target is not its FROM, and it follows its target
    // as before
    it('keeps a Direct To to the first en-route waypoint when the SID in front of it is replaced by one of the same length', () => {
        const origin = fromHere(pointFrom(B, 315, 10));
        const leftover = anyTurn();
        const {aw} = replaceSid(aw => {
            aw.directToFlightplanIndex(origin, 3);
            aw.turnStack.push(leftover);
            aw.turnPlan = TurnPlan.AT_LEAD;
        });

        expect(aw.getActiveFplIdx()).toBe(3);
        expect(aw.isDctNavigation()).toBe(true);
        expect(aw.getFromWpt()).toBe(origin);
        expect(aw.turnStack).toEqual([leftover]);
        expect(aw.turnPlan).toBeNull(); // Decided again with the on-course state carried over (#614)
    });

    // KAAA SIDA1 SIDA2 ABC DEF GHI with the aircraft 20 NM along ABC - DEF: DEF (index 4) is active from ABC, and the
    // same SID swap leaves the FROM's leg as it was
    it('keeps the leg when the SID is replaced while an en-route leg further down is active', () => {
        const legs = [user(A), sid('SIDA1', pointFrom(A, 0, 10)), sid('SIDA2', sidA2), user(B), user(C), user(D)];
        const {aw, fpl} = activeWaypointWith(legs, pointFrom(B, 0, 20));
        aw.activateFpl0();
        expect(aw.getActiveFplIdx()).toBe(4); // Precondition: DEF is active, from ABC
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('ABC');
        const leftover = anyTurn();
        aw.turnStack.push(leftover);
        aw.turnPlan = TurnPlan.AT_LEAD;
        const from = aw.getFromLeg();

        swapSid(fpl);

        expect(aw.getActiveFplIdx()).toBe(4);
        expect(aw.getFromLeg()).toBe(from);
        expect(aw.turnStack).toEqual([leftover]);
        expect(aw.turnPlan).toBeNull(); // Decided again with the on-course state carried over (#614)
    });
});

// The KLN 89 trainer, 2026-11-29 (docs/kln89-trainer-record.md, #551): in Leg mode with a plan leg active, every edit of
// FPL 0 made the leg nearest the aircraft active, wherever the edit was and with the TO or the FROM flag alike; the
// edit is the trigger, not a new nearer leg (case 7). Where the active leg stayed the nearest nothing changed (case 3),
// and a Direct To kept its waypoint (case 8). The aircraft is P, 3 NM west of the middle of the leg ABC - DEF of the
// open box, so DEF is active from ABC (KAAA - ABC is about 20 NM away)
describe('ActiveWaypoint after an FPL 0 edit with a plan leg active (KLN 89 trainer, 2026-11-29, #551)', () => {
    const P = pointFrom(pointFrom(B, 0, 20), 270, 3);
    /** A point 30 NM beyond P as seen from DEF: a leg DEF - XXX passes through the aircraft */
    const xPos = pointFrom(P, courseDeg(C, P), 30);
    const X = vor('XXX', xPos.lat, xPos.lon);

    /** A turn entry of no particular geometry: the tests only follow the objects */
    const anyTurn = () => {
        const circle = GeoCircle.createGreatCircle(B, C);
        return new TurnStackEntry(circle, new GeoPoint(C.lat, C.lon), circle);
    };

    function activeOver(wpts: Facility[], position: { lat: number; lon: number }, idx: number, ident: string) {
        const setup = activeWaypointWith(wpts.map(user), position);
        setup.aw.activateFpl0();
        expect(setup.aw.getActiveFplIdx()).toBe(idx); // Precondition
        expect(setup.aw.getActiveWpt()!.icaoStruct.ident).toBe(ident);
        return setup;
    }

    // Case 1: KAAA ABC DEF, XXX appended: DEF - XXX is 0 NM from the aircraft, ABC - DEF 3 NM
    it('activates a new last leg through the aircraft (case 1)', () => {
        const {aw, fpl} = activeOver([A, B, C], P, 2, 'DEF');
        aw.startOwnTurn(anyTurn());
        aw.turnPlan = TurnPlan.AT_LEAD;

        fpl.insertLeg(3, user(X));

        expect(aw.getActiveFplIdx()).toBe(3);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('XXX');
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('DEF');
        expect(aw.isDctNavigation()).toBe(false);
        expect(aw.turnStack).toEqual([]);
        expect(aw.ownTurnStarted).toBe(false);
        expect(aw.turnPlan).toBeNull();
    });

    // Case 3: KAAA ABC DEF GHI, JJJ appended 40 NM west of GHI: GHI - JJJ is about 40 NM from the aircraft, farther than
    // the active leg (3 NM). The leg after DEF stays GHI, so the #408 handling of the next leg does not run either
    it('keeps the active leg when the new last leg is farther (case 3)', () => {
        const {aw, fpl} = activeOver([A, B, C, D], P, 2, 'DEF');
        const turn = anyTurn();
        aw.startOwnTurn(turn);
        aw.turnPlan = TurnPlan.AT_LEAD;
        const from = aw.getFromLeg();
        const jPos = pointFrom(D, 270, 40);

        fpl.insertLeg(4, user(vor('JJJ', jPos.lat, jPos.lon)));

        expect(aw.getActiveFplIdx()).toBe(2);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('DEF');
        expect(aw.getFromLeg()).toBe(from);
        expect(aw.turnStack).toHaveLength(1);
        expect(aw.turnStack[0]).toBe(turn);
        expect(aw.ownTurnStarted).toBe(true);
        expect(aw.turnPlan).toBe(TurnPlan.AT_LEAD);
    });

    // Case 4: XXX inserted between DEF and GHI: DEF - XXX through the aircraft, XXX - GHI about 20 NM away
    it('activates a leg inserted behind the active waypoint through the aircraft (case 4)', () => {
        const {aw, fpl} = activeOver([A, B, C, D], P, 2, 'DEF');

        fpl.insertLeg(3, user(X));

        expect(aw.getActiveFplIdx()).toBe(3);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('XXX');
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('DEF');
    });

    // Case 4: KAAA ABC DEF YYY XXX, YYY 60 NM east of DEF (DEF - YYY about 20 NM from the aircraft, YYY - XXX about
    // 21 NM); deleting YYY joins DEF - XXX, through the aircraft
    it('activates the joining leg when a waypoint behind the active one is deleted (case 4)', () => {
        const yPos = pointFrom(C, 90, 60);
        const {aw, fpl} = activeOver([A, B, C, vor('YYY', yPos.lat, yPos.lon), X], P, 2, 'DEF');

        fpl.deleteLeg(3);

        expect(aw.getActiveFplIdx()).toBe(3);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('XXX');
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('DEF');
    });

    // Case 6: KKK lies 60 NM from ABC beyond the aircraft, so KKK - ABC passes through it; MMM lies 60 NM west of ABC.
    // KKK - MMM is about 30 NM and MMM - ABC about 20 NM from the aircraft
    const kPos = pointFrom(B, courseDeg(B, P), 60);
    const K = vor('KKK', kPos.lat, kPos.lon);
    const mPos = pointFrom(B, 270, 60);
    const M = vor('MMM', mPos.lat, mPos.lon);

    it('activates a nearer leg made by a delete in front of the FROM (case 6)', () => {
        const {aw, fpl} = activeOver([K, M, B, C], P, 3, 'DEF');

        fpl.deleteLeg(1);

        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('ABC');
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('KKK');
    });

    it('activates a nearer leg made by an insert in front of the FROM (case 6)', () => {
        const {aw, fpl} = activeOver([M, B, C], P, 2, 'DEF');

        fpl.insertLeg(1, user(K));

        expect(aw.getActiveFplIdx()).toBe(2);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('ABC');
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('KKK');
    });

    // Case 7: ABC is active, and the aircraft moves to 1 NM south of the middle of DEF - GHI without an edit (nothing
    // re-orients). EEE, 60 NM west of KAAA, inserted at the start makes a leg far from the aircraft, and the existing
    // leg DEF - GHI, 1 NM away, becomes active
    it('activates an existing nearer leg after an edit far from the aircraft (case 7)', () => {
        const {aw, fpl, coords} = activeOver([A, B, C, D], pointFrom(A, 90, 20), 1, 'ABC');
        const near = pointFrom(pointFrom(C, 270, 20), 180, 1);
        coords.set(near.lat, near.lon);
        expect(aw.getActiveFplIdx()).toBe(1); // No edit, no re-orientation
        const ePos = pointFrom(A, 270, 60);

        fpl.insertLeg(0, user(vor('EEE', ePos.lat, ePos.lon)));

        expect(aw.getActiveFplIdx()).toBe(4);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('GHI');
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('DEF');
    });

    // Case 7 again with an append: the active leg keeps its index and its neighbors, so only the edit count tells the edit.
    // JJJ, 60 NM west of GHI, makes a leg about 20 NM from the aircraft (its nearest point is GHI)
    it('activates an existing nearer leg after an append far from the aircraft (case 7)', () => {
        const {aw, fpl, coords} = activeOver([A, B, C, D], pointFrom(A, 90, 20), 1, 'ABC');
        const near = pointFrom(pointFrom(C, 270, 20), 180, 1);
        coords.set(near.lat, near.lon);
        expect(aw.getActiveFplIdx()).toBe(1); // No edit, no re-orientation
        const jPos = pointFrom(D, 270, 60);

        fpl.insertLeg(4, user(vor('JJJ', jPos.lat, jPos.lon)));

        expect(aw.getActiveFplIdx()).toBe(3);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('GHI');
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('DEF');
    });

    // A tie goes to the earlier leg, at an edit as at an activation (#553). On an out-and-back plan KAAA OUT KAAA the
    // return leg lies on the outbound leg, at the same distance from the aircraft but for float noise: an edit far from
    // the aircraft must not turn the outbound leg around. Sampled over positions on and beside the outbound leg; the leg
    // runs on 037, since on a leg along a parallel the two distances happen to come out identical
    it('keeps the outbound leg of an out-and-back plan through an append far from the aircraft', () => {
        const outPos = pointFrom(A, 37, 40);
        const out = vor('OUT', outPos.lat, outPos.lon);
        const far = pointFrom(A, 217, 60);
        const flipped: string[] = [];
        for (let along = 1; along <= 39; along += 1) {
            for (let beside = -1.5; beside <= 1.5; beside += 0.25) {
                const {aw, fpl, coords} = activeOver([A, out, A], pointFrom(A, 37, 20), 1, 'OUT');
                const pos = pointFrom(pointFrom(A, 37, along), 127, beside);
                coords.set(pos.lat, pos.lon);

                fpl.insertLeg(3, user(intersection('FAR', far.lat, far.lon)));

                if (aw.getActiveFplIdx() !== 1) {
                    flipped.push(`${along}/${beside}`);
                }
            }
        }
        expect(flipped).toEqual([]);
    });

    // The other side of the tie (#553): with the return leg active, an append and a delete far from the aircraft turned
    // the KLN 89 to the outbound leg, the earlier one (KLN 89 trainer, 2026-11-30, E1 and E2, OSH GRB OSH 2.1 to 2.6 NM
    // before GRB). Here 6 NM before OUT, 0.3 NM to the right of the outbound leg
    it('turns to the outbound leg at an append and at a delete when the return leg of an out-and-back plan is active (KLN 89 trainer, 2026-11-30)', () => {
        const outPos = pointFrom(A, 37, 40);
        const out = vor('OUT', outPos.lat, outPos.lon);
        const far = pointFrom(A, 217, 60);
        const {aw, fpl, coords} = activeOver([A, out, A], pointFrom(A, 37, 20), 1, 'OUT');
        aw.sequenceToNextWaypoint();
        const pos = pointFrom(pointFrom(A, 37, 34), 127, 0.3);
        coords.set(pos.lat, pos.lon);
        expect(aw.getActiveFplIdx()).toBe(2); // Precondition: the return leg is active, no edit yet
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('KAAA');

        fpl.insertLeg(3, user(intersection('FAR', far.lat, far.lon)));

        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('OUT');
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('KAAA');

        aw.sequenceToNextWaypoint();
        expect(aw.getActiveFplIdx()).toBe(2); // Precondition: the return leg is active again

        fpl.deleteLeg(3);

        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('OUT');
    });

    // Past the bisector of a turn on its outside, after the waypoint was sequenced, the inbound and the next leg are both
    // still as far as the waypoint. That tie lies at the active leg's from waypoint, and an edit kept the active leg and
    // its turn: the KLN 89 showed FAH active in every frame and line 2 went on with the run-out of the abeam turn (KLN 89
    // trainer, 2026-11-30, the edit after the bisector, 3 runs; #553). The left turn at ABC of the open box: on its
    // outside, between the bearings 090 and 180 from ABC, both legs are nearest at ABC; the bisector's outside ray is 135,
    // so 110 is past it
    // The tie at the from waypoint keeps the active leg only while no leg is nearer (#551: an edit far from the aircraft
    // activated an existing nearer leg, KLN 89 trainer, 2026-11-29). DEF is active, but the aircraft is 5 NM before ABC
    // and 0.5 NM south of KAAA - ABC: ABC - DEF is nearest at ABC, its from waypoint, about 5 NM away, KAAA - ABC 0.5 NM
    it('activates a nearer leg at an edit while the active leg is nearest at its from waypoint (#551, #553)', () => {
        const {aw, fpl, coords} = activeOver([A, B, C, D], pointFrom(A, 90, 20), 1, 'ABC');
        aw.sequenceToNextWaypoint();
        const pos = pointFrom(pointFrom(B, 270, 5), 180, 0.5);
        coords.set(pos.lat, pos.lon);
        expect(aw.getActiveFplIdx()).toBe(2); // Precondition: DEF is active, no edit yet
        const jPos = pointFrom(D, 270, 60);

        fpl.insertLeg(4, user(vor('JJJ', jPos.lat, jPos.lon)));

        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('ABC');
    });

    // The same tie through the branch of an edit in front of the from waypoint (#440): the KLN 89 run E2 inserted C29 at
    // the start of the plan 10.75 s after the bisector sequencing, and FAH stayed active with the run-out on line 2
    // (KLN 89 trainer, 2026-11-30, the edit after the bisector). A real run-out, since followActiveLeg drops any other
    // turn left over from the waypoint just sequenced (3b)
    it('keeps the next leg and the run-out at an insert at the start past the bisector (KLN 89 trainer, 2026-11-30, E2)', () => {
        const {aw, fpl, coords} = activeOver([A, B, C, D], pointFrom(A, 90, 20), 1, 'ABC');
        aw.sequenceToNextWaypoint();
        const runOut = TurnStackEntry.abeamTurn(B, GeoCircle.createGreatCircle(B, C), 'left');
        aw.turnStack.push(runOut);
        const pos = pointFrom(B, 110, 3);
        coords.set(pos.lat, pos.lon);
        expect(aw.getActiveFplIdx()).toBe(2); // Precondition: DEF is active, no edit yet
        const jPos = pointFrom(A, 270, 60);

        fpl.insertLeg(0, user(vor('JJJ', jPos.lat, jPos.lon)));

        expect(aw.getActiveFplIdx()).toBe(3);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('DEF');
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('ABC');
        expect(aw.turnStack).toEqual([runOut]);
    });

    it('keeps the next leg and its turn at an edit past the bisector, where both legs are as far as the waypoint (KLN 89 trainer, 2026-11-30)', () => {
        const {aw, fpl, coords} = activeOver([A, B, C, D], pointFrom(A, 90, 20), 1, 'ABC');
        aw.sequenceToNextWaypoint();
        const runOut = anyTurn();
        aw.turnStack.push(runOut);
        const pos = pointFrom(B, 110, 3);
        coords.set(pos.lat, pos.lon);
        expect(aw.getActiveFplIdx()).toBe(2); // Precondition: DEF is active, no edit yet
        const jPos = pointFrom(D, 270, 60);

        fpl.insertLeg(4, user(vor('JJJ', jPos.lat, jPos.lon)));

        expect(aw.getActiveFplIdx()).toBe(2);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('DEF');
        expect(aw.turnStack).toEqual([runOut]);
    });

    // Removing the procedure is an edit (#511, #551), as the pilot removes a DME arc, whose fixes refuse CLR (#603): without the arc PPP - QQQ behind
    // the active leg BBB - RRR joins, through the aircraft.
    // AAA and BBB lie 80 and 50 NM out on the west radial of the arc's VOR; the aircraft moves onto the joining leg without
    // an edit while AAA - BBB is active
    it('activates the joining leg when the procedure with the arc behind the active leg is deleted', () => {
        const aPos = onRadial(270, 80);
        const bPos = onRadial(270, 50);
        const route = arcRoute([vor('AAA', aPos.lat, aPos.lon), vor('BBB', bPos.lat, bPos.lon)]);
        const legs = route.legs.map((leg, i) => i === 2 || i === 3 ? {...leg, type: KLNLegType.STAR} : leg); // PPP and QQQ
        const {aw, fpl, coords} = activeWaypointWith(legs, pointFrom(aPos, 90, 10));
        aw.activateFpl0();
        expect(aw.getActiveFplIdx()).toBe(1); // Precondition: BBB is active
        const rLeg = route.legs[4].wpt;
        const onJoin = pointFrom(bPos, courseDeg(bPos, rLeg), 20);
        coords.set(onJoin.lat, onJoin.lon);
        expect(aw.getActiveFplIdx()).toBe(1); // No edit, no re-orientation

        fpl.removeProcedure(KLNLegType.STAR);

        expect(identsOf(fpl.getLegs())).toEqual(['AAA', 'BBB', 'RRR']); // Precondition
        expect(aw.getActiveFplIdx()).toBe(2);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('RRR');
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('BBB');
    });

    // An edit during a Direct To is consumed there: after the sequencing at the target, the plan leg that follows is not
    // re-oriented by that old edit. Direct To DEF; the appended YYY makes a leg GHI - YYY through the aircraft, nearer than
    // DEF - GHI (about 20 NM), which becomes active at the sequencing
    it('does not re-orient the leg after a Direct To target because of an edit made during the Direct To', () => {
        const {aw, fpl} = activeOver([A, B, C, D], P, 2, 'DEF');
        aw.directToFlightplanIndex(fromHere(pointFrom(B, 270, 30)), 2);
        const yPos = pointFrom(P, courseDeg(D, P), 30);
        fpl.insertLeg(4, user(vor('YYY', yPos.lat, yPos.lon))); // GHI - YYY passes through the aircraft
        expect(aw.isDctNavigation()).toBe(true); // Kept through the edit
        expect(aw.getActiveFplIdx()).toBe(2);

        aw.sequenceToNextWaypoint();

        expect(aw.getActiveFplIdx()).toBe(3);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('GHI');
        expect(aw.isDctNavigation()).toBe(false);
    });

    // The abeam window (KLN 89 trainer, 2026-11-29, abeam check): on the abeam plan the aircraft passes the active waypoint
    // well off the inbound leg, on the outside of the turn, and the waypoint stays active until the sequencing at the
    // bisector. A far edit (4 runs) and an insert after the active waypoint (2 runs) in that window kept it: the distances
    // to the inbound leg and to the next leg both run to the waypoint and tie, and a tie goes to the earlier leg, the
    // active one here (#553; the 2026-11-30 check showed it is the earlier leg, not the active one, that wins). Here the
    // left turn at ABC from KAAA - ABC (east) onto ABC - DEF (north); the aircraft is 1 NM past ABC and 3 NM south of the
    // inbound line, about 3.2 NM from ABC, which is the nearest point of both legs. Measured to the from end past a leg,
    // KAAA - ABC would be about 41 NM away and DEF would win
    const pastAbc = pointFrom(pointFrom(B, 90, 1), 180, 3);

    function activeInAbeamWindow(wpts: Facility[]) {
        const setup = activeOver(wpts, pointFrom(A, 90, 20), 1, 'ABC');
        setup.coords.set(pastAbc.lat, pastAbc.lon);
        expect(setup.aw.getActiveFplIdx()).toBe(1); // No edit, no re-orientation
        return setup;
    }

    it('keeps the active waypoint at a far edit past its abeam line (KLN 89 trainer, abeam window)', () => {
        const {aw, fpl} = activeInAbeamWindow([A, B, C, D]);
        const jPos = pointFrom(D, 270, 60);

        fpl.insertLeg(4, user(vor('JJJ', jPos.lat, jPos.lon)));

        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('ABC');
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('KAAA');
    });

    it('keeps the active waypoint when a waypoint is inserted after it past its abeam line (KLN 89 trainer, abeam window)', () => {
        const {aw, fpl} = activeInAbeamWindow([A, B, C, D]);
        const xPos = pointFrom(B, 45, 30);

        fpl.insertLeg(2, user(vor('XXX', xPos.lat, xPos.lon)));

        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('ABC');
        expect(aw.getFollowingLeg()!.wpt.icaoStruct.ident).toBe('XXX');
    });

    // Case 8: a Direct To keeps its waypoint through an edit that makes a leg through the aircraft
    it('keeps a Direct To to an FPL 0 waypoint through an append through the aircraft (case 8)', () => {
        const {aw, fpl} = activeOver([A, B, C], P, 2, 'DEF');
        const origin = fromHere(P);
        aw.directToFlightplanIndex(origin, 2);

        fpl.insertLeg(3, user(X));

        expect(aw.isDctNavigation()).toBe(true);
        expect(aw.getActiveFplIdx()).toBe(2);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('DEF');
        expect(aw.getFromWpt()).toBe(origin);
    });

    it('keeps a Direct To outside FPL 0 through an append through the aircraft (case 8)', () => {
        const {aw, fpl} = activeOver([A, B, C], P, 2, 'DEF');
        const outPos = pointFrom(C, 0, 50);
        aw.directTo(fromHere(P), vor('OUT', outPos.lat, outPos.lon));

        fpl.insertLeg(3, user(X));

        expect(aw.isDctNavigation()).toBe(true);
        expect(aw.getActiveFplIdx()).toBe(-1);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('OUT');
    });

    // #423: the power-on after a long interruption removes the procedures; that is not the pilot's edit, and the
    // position is the one stored at the power-off, so it re-orients nothing. The approach lies far east of DEF; the
    // aircraft moves to 1 NM east of the middle of ABC - DEF while KAAA - ABC is active
    function activeBeforeApproach() {
        const fafPos = pointFrom(C, 90, 80);
        const mapPos = pointFrom(C, 90, 100);
        const legs: KLNFlightplanLeg[] = [
            user(A), user(B), user(C),
            {wpt: vor('FAF', fafPos.lat, fafPos.lon), type: KLNLegType.APP, fixType: KLNFixType.FAF},
            {wpt: vor('MAP', mapPos.lat, mapPos.lon), type: KLNLegType.APP, fixType: KLNFixType.MAP},
        ];
        const setup = activeWaypointWith(legs, pointFrom(A, 90, 20));
        setup.aw.activateFpl0();
        expect(setup.aw.getActiveFplIdx()).toBe(1); // Precondition: ABC is active
        const near = pointFrom(pointFrom(B, 0, 20), 90, 1);
        setup.coords.set(near.lat, near.lon);
        expect(setup.aw.getActiveFplIdx()).toBe(1); // No edit, no re-orientation
        return setup;
    }

    it('does not re-orient when the power-on removes the procedures (#423)', () => {
        const {aw, fpl} = activeBeforeApproach();

        fpl.removeProcedures();

        expect(identsOf(fpl.getLegs())).toEqual(['KAAA', 'ABC', 'DEF']); // Precondition
        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('ABC');
    });

    it('activates the nearest leg when the pilot removes the approach', () => {
        const {aw, fpl} = activeBeforeApproach();

        fpl.removeProcedure(KLNLegType.APP);

        expect(identsOf(fpl.getLegs())).toEqual(['KAAA', 'ABC', 'DEF']); // Precondition
        expect(aw.getActiveFplIdx()).toBe(2);
        expect(aw.getActiveWpt()!.icaoStruct.ident).toBe('DEF');
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('ABC');
    });
});

// The KLN 89 trainer, 2026-12-27: with one waypoint in FPL 0 and a Direct To to it, FPL 0 drew no arrow, no empty row above
// waypoint 1 and dashes for its value, while the ACT pages showed the arrow and the number 1 (docs/kln89-trainer-record.md)
describe('ActiveWaypoint.getFplPageActiveIdx, the active row on the flight plan pages (#633)', () => {
    it('is -1 during a Direct To to the only waypoint of FPL 0, which stays the active waypoint of the plan', () => {
        const {aw} = activeWaypointWith([user(B)], A);
        aw.directToFlightplanIndex(intersection('d', A.lat, A.lon), 0);

        expect(aw.getFplPageActiveIdx()).toBe(-1);
        expect(aw.getActiveFplIdx()).toBe(0);
        expect(aw.isDctNavigation()).toBe(true);
    });

    it('is the index again once a second waypoint is appended or inserted in front', () => {
        const {aw, fpl} = activeWaypointWith([user(B)], A);
        aw.directToFlightplanIndex(intersection('d', A.lat, A.lon), 0);
        fpl.insertLeg(1, user(C));
        expect(aw.getFplPageActiveIdx()).toBe(0);
        fpl.insertLeg(0, user(D));
        expect(aw.getFplPageActiveIdx()).toBe(1);
    });

    it('is -1 again once the Direct To target is the only waypoint left', () => {
        const {aw, fpl} = activeWaypointWith([user(A), user(B)], D);
        aw.directToFlightplanIndex(intersection('d', D.lat, D.lon), 1);
        expect(aw.getFplPageActiveIdx()).toBe(1);
        fpl.deleteLeg(0);
        expect(aw.getFplPageActiveIdx()).toBe(-1);
        expect(aw.getActiveFplIdx()).toBe(0);
    });

    it('is the index of an active plan leg, and -1 with a Direct To outside the plan', () => {
        const {aw} = activeWaypointWith([user(A), user(B)], pointFrom(B, 270, 5));
        aw.activateFpl0();
        expect(aw.getFplPageActiveIdx()).toBe(1);
        aw.directTo(intersection('d', D.lat, D.lon), C);
        expect(aw.getFplPageActiveIdx()).toBe(-1);
    });
});
