import {describe, expect, it} from 'vitest';
import {GeoCircle, LegTurnDirection, UnitType} from '@microsoft/msfs-sdk';
import {ArcData} from '../../../../src/data/flightplan/ArcData';
import {KLNFlightplanLeg, KLNLegType} from '../../../../src/data/flightplan/Flightplan';
import {FakeNav, fakeNav, FakeNavOptions} from '../../../../testing/nav/fakeNav';
import {vor} from '../../../../testing/navdata/builders';
import {courseDeg, LatLon, pointFrom} from '../../../../testing/navdata/geometry';
import {coreSimEnv} from '../../../../testing/sim/install';

// #643: the speed of the cross track, which the fast task carries it forward with (docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md,
// 4.1; the KLN 89 trainer, 2026-12-29). Every expectation is the ground speed times the sine of an angle the test sets: right of the course is
// positive

const HERE: LatLon = {lat: 47.3, lon: 8.2};
/** 120 kt in NM a second */
const V = 1 / 30;

/** The engine at 120 kt with the legs in FPL 0 and the leg nearest the aircraft active, nothing calculated yet */
function navWithLegs(legs: KLNFlightplanLeg[], options: Partial<FakeNavOptions> & {trackTrue: number}): FakeNav {
    coreSimEnv().magvar = () => 0;
    const nav = fakeNav({...HERE, groundspeed: 120, ...options});
    legs.forEach((leg, i) => nav.state.activeWaypoint.fpl0.insertLeg(i, leg));
    nav.state.activeWaypoint.activateFpl0();
    nav.state.onCourse = true;
    return nav;
}

const leg = (ident: string, at: LatLon): KLNFlightplanLeg => ({wpt: vor(ident, at.lat, at.lon), type: KLNLegType.USER});

/** On a leg that passes the aircraft on the course 090, 10 NM from either end, or `right` NM right of it */
function onLeg(trackTrue: number, options: Partial<FakeNavOptions> = {}): FakeNav {
    return navWithLegs([leg('AAA', pointFrom(HERE, 270, 10)), leg('BBB', pointFrom(HERE, 90, 10))], {trackTrue, ...options});
}

function moveTo(nav: FakeNav, at: LatLon): void {
    nav.move(at.lat, at.lon);
}

const STATION = vor('STN', 47, 8);

/** The legs of a right DME arc of 12 NM around STATION, clockwise from the radial 230 to 310, with its end fix */
function arcLegs(): KLNFlightplanLeg[] {
    const p = pointFrom(STATION, 230, 12);
    const q = pointFrom(STATION, 310, 12);
    const [P, Q] = [vor('PPP', p.lat, p.lon), vor('QQQ', q.lat, q.lon)];
    const arcData = {
        beginRadial: 230, beginPoint: p, entryPoint: p, entryFacility: P, endRadial: 310, endFacility: Q, endPoint: q,
        turnDirection: LegTurnDirection.Right, vor: STATION, entryTerminal: true, movable: true,
        circle: GeoCircle.createFromPoint(STATION, UnitType.NMILE.convertTo(12, UnitType.GA_RADIAN)).reverse(),
    } as unknown as ArcData;
    return [{wpt: P, type: KLNLegType.USER, arcData}, {wpt: Q, type: KLNLegType.USER}];
}

/** The aircraft flies a second on its track, and the engine calculates */
function fly(nav: FakeNav): void {
    moveTo(nav, pointFrom(nav.gps.coords, nav.gps.trackTrue, nav.gps.groundspeed / 3600));
    nav.tick();
}

describe('the speed of the cross track (#643)', () => {
    it.each([
        [120, V / 2], [60, -V / 2], [90, 0], [180, V], [0, -V], [270, 0],
    ])('on a leg on the course 090 and the track %d: %f NM a second', (track, expected) => {
        const nav = onLeg(track);
        nav.tick();
        expect(nav.state.desiredTrack).toBeCloseTo(90, 4); // Precondition
        expect(nav.state.xtkSpeed).toBeCloseTo(expected, 5);
    });

    it('grows with the ground speed', () => {
        const nav = onLeg(120, {groundspeed: 360});
        nav.tick();
        expect(nav.state.xtkSpeed).toBeCloseTo(3 * V / 2, 5);
    });

    // The OBS course north through a waypoint on the aircraft's meridian, which has the course 000 all along; the leg has 090
    it('in OBS mode against the OBS course', () => {
        const nav = navWithLegs([leg('AAA', pointFrom(HERE, 270, 10)), leg('BBB', {lat: HERE.lat + 0.2, lon: HERE.lon})], {trackTrue: 30});
        nav.tick();
        nav.modeController.switchToEnrObsMode();
        nav.modeController.setObsTrue(0, true);
        moveTo(nav, {lat: HERE.lat + 0.01, lon: HERE.lon});
        nav.tick();
        expect(nav.modeController.isObsModeActive()).toBe(true); // Preconditions
        expect(nav.state.xtkToActive).toBeCloseTo(0, 6);
        expect(nav.state.xtkSpeed).toBeCloseTo(V / 2, 5);
    });

    // A right turn of 90 degrees at 120 kt: a circle of 0.6365 NM (3 degrees a second) that starts that far before WWW
    it('in a turn against the tangent of its circle, not against either leg', () => {
        const w: LatLon = {lat: 47, lon: 8};
        const radius = V / (3 * Math.PI / 180);
        const start = pointFrom(w, 270, radius);
        const nav = navWithLegs([leg('SSS', pointFrom(w, 270, 25)), leg('WWW', w), leg('NNN', pointFrom(w, 180, 20))],
            {trackTrue: 90, turnAnticipation: true, ...pointFrom(w, 270, 2)});
        for (let i = 0; i < 100 && !nav.state.activeWaypoint.ownTurnStarted; i++) {
            fly(nav);
        }
        const center = pointFrom(start, 180, radius);
        for (const [intoTurn, off] of [[30, 0], [35, 30], [40, -30]]) {
            nav.gps.trackTrue = 90 + intoTurn + off;
            moveTo(nav, pointFrom(center, intoTurn, radius));
            nav.tick();
            expect(nav.state.activeWaypoint.turnStack, `${intoTurn} degrees into the turn`).toHaveLength(1); // Preconditions: on the circle
            expect(Math.abs(nav.state.xtkToActive!)).toBeLessThan(0.005);
            expect(nav.state.xtkSpeed, `${intoTurn} degrees into the turn, ${off} off its tangent`).toBeCloseTo(V * Math.sin(off * Math.PI / 180), 4);
        }
    });

    it('on a DME arc against its tangent', () => {
        // On the radial 270, where the tangent runs north
        const at = pointFrom(STATION, 270, 12);
        const tangent = courseDeg(at, STATION) - 90;
        for (const [off, expected] of [[0, 0], [30, V / 2], [-30, -V / 2]]) {
            const nav = navWithLegs(arcLegs(), {...at, trackTrue: (tangent + off + 360) % 360});
            nav.tick();
            expect(nav.state.steeringPath!.isGreatCircle()).toBe(false); // Preconditions: on the arc
            expect(nav.state.xtkToActive!).toBeCloseTo(0, 3);
            expect(nav.state.xtkSpeed, `${off} off the tangent`).toBeCloseTo(expected, 5);
        }
    });

    // The cross track of a turn of no size is the distance to its waypoint, negative for a right turn, so it grows in size straight away from it
    it.each([[90, 'right', -V], [-90, 'left', V]])('in a turn of no size (%d, %s), flying straight away from the waypoint: %f NM a second', (turn, side, expected) => {
        const w: LatLon = {lat: 47, lon: 8};
        const outside = turn > 0 ? 0 : 180; // 2 NM off the leg on the outside of the turn
        const nav = navWithLegs([leg('SSS', pointFrom(w, 270, 25)), leg('WWW', w), leg('NNN', pointFrom(w, 90 + turn, 20))],
            {trackTrue: 90, turnAnticipation: true, ...pointFrom(pointFrom(w, 270, 0.1), outside, 2)});
        nav.state.onCourse = false;
        for (let i = 0; i < 10 && !nav.state.activeWaypoint.ownTurnStarted; i++) {
            fly(nav);
        }
        expect(nav.state.activeWaypoint.turnStack[0]?.abeamTurnSign).toBe(turn > 0 ? -1 : 1); // Precondition

        // Past the abeam line, where the way away from the waypoint is not at a right angle to either leg
        const away = pointFrom(w, side === 'right' ? 40 : 140, 2);
        nav.gps.trackTrue = courseDeg(w, away);
        moveTo(nav, away);
        nav.tick();
        expect(nav.state.activeWaypoint.turnStack[0]?.abeamTurnSign).toBe(turn > 0 ? -1 : 1); // Precondition: still that turn
        const before = nav.state.xtkToActive!;
        fly(nav);

        expect(nav.state.xtkSpeed).toBeCloseTo(expected, 5);
        expect(nav.state.xtkToActive! - before).toBeCloseTo(expected, 4);
    });

    it('is the new leg\'s in the calculation that sequences', () => {
        const nav = navWithLegs([leg('AAA', pointFrom(HERE, 270, 10)), leg('BBB', HERE), leg('CCC', pointFrom(HERE, 180, 20))],
            {trackTrue: 90, ...pointFrom(HERE, 270, 0.05)});
        nav.tick();
        expect(nav.state.xtkSpeed).toBeCloseTo(0, 5);

        for (let i = 0; i < 5 && nav.state.activeWaypoint.getActiveFplIdx() === 1; i++) {
            fly(nav);
        }

        expect(nav.state.activeWaypoint.getActiveFplIdx()).toBe(2); // Eastbound, left of the course 180
        expect(nav.state.xtkSpeed).toBeCloseTo(-V, 5);
        expect(nav.state.xtkCarried).toBe(nav.state.xtkToActive);
    });

    it('is the arc\'s in the calculation that sequences onto it', () => {
        const legs = arcLegs();
        const p = legs[0].wpt;
        const nav = navWithLegs([leg('AAA', pointFrom(p, 270, 10)), ...legs], {...pointFrom(p, 270, 1), trackTrue: 90});
        nav.tick();
        expect(nav.state.activeWaypoint.getActiveFplIdx()).toBe(1); // Precondition
        expect(Math.abs(nav.state.xtkSpeed)).toBeLessThan(0.0001);

        for (let i = 0; i < 40 && nav.state.activeWaypoint.getActiveFplIdx() === 1; i++) {
            fly(nav);
        }

        expect(nav.state.activeWaypoint.getActiveFplIdx()).toBe(2);
        const tangent = courseDeg(nav.gps.coords, STATION) - 90;
        expect(nav.state.xtkSpeed).toBeCloseTo(V * Math.sin((nav.gps.trackTrue - tangent) * Math.PI / 180), 5);
    });
});

describe('no speed of the cross track (#643)', () => {
    /** Crossing the leg at 30 degrees, calculated once, so that a speed is there to go */
    function crossing(): FakeNav {
        const nav = onLeg(120);
        nav.tick();
        expect(nav.state.xtkSpeed).toBeGreaterThan(0.01);
        return nav;
    }

    it('at a ground speed of 1 kt, where there is no track', () => {
        const nav = crossing();
        nav.gps.groundspeed = 1;
        fly(nav);
        expect(nav.state.xtkSpeed).toBe(0);
        expect(nav.state.xtkCarried).toBe(nav.state.xtkToActive);
        expect(nav.state.xtkToActive).not.toBeNull();
    });

    it.each<[string, (nav: FakeNav) => void]>([
        ['without a fix', nav => nav.gps.isValid = () => false],
        ['with the integrity flag', nav => nav.state.integrityFlag = true],
        ['without an active waypoint', nav => {
            nav.state.activeWaypoint.fpl0.deleteLeg(1);
            nav.state.activeWaypoint.fpl0.deleteLeg(0);
        }],
    ])('%s, and no cross track to carry', (_name, flag) => {
        const nav = crossing();
        flag(nav);
        nav.calculator.tick();
        expect(nav.state.xtkToActive).toBeNull();
        expect(nav.state.xtkSpeed).toBe(0);
        expect(nav.state.xtkCarried).toBeNull();
    });

    it('in the self test, whose value stands still', () => {
        const nav = crossing();
        nav.state.isSelfTestActive = true;
        fly(nav);
        expect(nav.state.xtkSpeed).toBe(0);
        expect(nav.state.xtkCarried).toBe(-2.5);
    });

    // The receiver holds the position while the sim is paused, but keeps the ground speed and the track
    it('at the same position in two calculations in a row, and it comes back with the next move', () => {
        const nav = crossing();
        nav.tick();
        expect(nav.state.xtkSpeed).toBe(0);
        nav.tick();
        expect(nav.state.xtkSpeed).toBe(0);
        fly(nav);
        expect(nav.state.xtkSpeed).toBeCloseTo(V / 2, 5);
    });

    it.each([['latitude', 0.0001, 0], ['longitude', 0, 0.0001]])('not while only the %s changes', (_name, dLat, dLon) => {
        const nav = crossing();
        nav.move(nav.gps.coords.lat + dLat, nav.gps.coords.lon + dLon);
        nav.tick();
        expect(nav.state.xtkSpeed).toBeCloseTo(V / 2, 5);
    });

    // A fix that is lost and comes back in a pause: the calculation before is the flagged one
    it('at the position of a calculation that was flagged', () => {
        const nav = crossing();
        nav.gps.isValid = () => false;
        fly(nav);
        nav.gps.isValid = () => true;
        nav.tick();
        expect(nav.state.xtkToActive).not.toBeNull();
        expect(nav.state.xtkSpeed).toBe(0);
    });

    it('after the ticks stopped, until the next calculation', () => {
        const nav = crossing();
        nav.calculator.onTicksStopped();
        expect(nav.state.xtkSpeed).toBe(0);
        fly(nav);
        expect(nav.state.xtkSpeed).toBeCloseTo(V / 2, 5);
    });

    // The first calculation of a power-on has none before it, also at the position of the last one before the power-off
    it('after a power-on, which forgets the position of the calculation before too', () => {
        const nav = crossing();
        nav.state.resetForPowerOn();
        expect(nav.state.xtkSpeed).toBe(0);
        expect(nav.state.xtkCarried).toBeNull();
        nav.tick();
        expect(nav.state.xtkSpeed).toBeCloseTo(V / 2, 5);
    });
});

// The design, 4.3: turns, sequencing, the alert and the on-course state are decided on the value of the calculation
describe('the decisions read the calculated cross track, not the carried one (#643)', () => {
    it('a turn goes on and the state on course stays with a carried value beyond every limit', () => {
        const w: LatLon = {lat: 47, lon: 8};
        const nav = navWithLegs([leg('SSS', pointFrom(w, 270, 25)), leg('WWW', w), leg('NNN', pointFrom(w, 180, 20))],
            {trackTrue: 90, turnAnticipation: true, ...pointFrom(w, 270, 2)});
        for (let i = 0; i < 100 && !nav.state.activeWaypoint.ownTurnStarted; i++) {
            fly(nav);
        }
        const turns = nav.state.activeWaypoint.turnStack.length;
        expect(turns).toBeGreaterThan(0); // Precondition

        nav.state.xtkCarried = 100;
        fly(nav);

        expect(nav.state.activeWaypoint.turnStack.length).toBe(turns);
        expect(nav.state.onCourse).toBe(true);
        expect(Math.abs(nav.state.xtkCarried!)).toBeLessThan(1);
    });
});
