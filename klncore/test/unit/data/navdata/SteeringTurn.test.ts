import {describe, expect, it} from 'vitest';
import {GeoCircle, LegTurnDirection, UnitType} from '@microsoft/msfs-sdk';
import {ArcData} from '../../../../src/data/flightplan/ArcData';
import {KLNFixType, KLNFlightplanLeg, KLNLegType} from '../../../../src/data/flightplan/Flightplan';
import {SteeringTurn} from '../../../../src/data/NavState';
import {FakeNav, fakeNav, FakeNavOptions} from '../../../../testing/nav/fakeNav';
import {vor} from '../../../../testing/navdata/builders';
import {courseDeg, crossTrackNm, EARTH_RADIUS_NM, LatLon, pointFrom} from '../../../../testing/flight/geo';
import {coreSimEnv} from '../../../../testing/sim/install';

// #702: the anticipated turn NavCalculator publishes for the bank the KLN 90B's roll steering adds
// (docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md, 7.2; the KLN 89 trainer, 2026-12-29)

const W: LatLon = {lat: 47, lon: 8};
/** NM in a second at 120 kt */
const V = 1 / 30;
/** The circle of 3 degrees a second at 120 kt; the lead of a 90 degree turn is as long */
const RADIUS = V / (3 * Math.PI / 180);
/** The turn starts up to a calculation before its turn point, and the radius of the engine differs a little from 3 degrees a second */
const TOLERANCE = 0.005;

const leg = (ident: string, at: LatLon, more: Partial<KLNFlightplanLeg> = {}): KLNFlightplanLeg => ({wpt: vor(ident, at.lat, at.lon), type: KLNLegType.USER, ...more});

/** On course at 120 kt with turn anticipation, `before` NM before WWW on the leg 090 from SSS; then WWW, a turn of `turn` degrees (right) and NNN */
function beforeTurn(before: number, turn = 90, o: {wwwLeg?: Partial<KLNFlightplanLeg>, options?: Partial<FakeNavOptions>} = {}): FakeNav {
    coreSimEnv().magvar = () => 0;
    const nav = fakeNav({...pointFrom(W, 270, before), groundspeed: 120, trackTrue: 90, turnAnticipation: true, ...o.options});
    [leg('SSS', pointFrom(W, 270, 25)), leg('WWW', W, o.wwwLeg), leg('NNN', pointFrom(W, 90 + turn, 20))].forEach((l, i) => nav.state.activeWaypoint.fpl0.insertLeg(i, l));
    nav.state.activeWaypoint.activateFpl0();
    nav.state.onCourse = true;
    return nav;
}

/** The aircraft flies a second on its track, and the engine calculates */
function fly(nav: FakeNav): void {
    const to = pointFrom(nav.gps.coords, nav.gps.trackTrue, nav.gps.groundspeed / 3600);
    nav.move(to.lat, to.lon);
    nav.tick();
}

const active = (nav: FakeNav) => nav.state.activeWaypoint.getActiveWpt()!.icaoStruct.ident;

describe('the turn ahead (7.2)', () => {
    it.each([[90, 'right'], [-90, 'left']] as const)('a turn of %d degrees: its radius, its side and the way to its lead, without the roll-in', (turn, direction) => {
        const nav = beforeTurn(5, turn);
        nav.tick();
        const ahead = nav.state.steeringTurn!;
        expect(ahead.direction).toBe(direction);
        expect(Math.abs(ahead.radius - RADIUS)).toBeLessThan(TOLERANCE);
        expect(Math.abs(ahead.toStart - (5 - RADIUS))).toBeLessThan(TOLERANCE);
        expect(ahead.toEnd).toBe(Infinity);
    });

    it('counts the way along the leg, also beside it', () => {
        const nav = beforeTurn(5);
        const beside = pointFrom(nav.gps.coords, 0, 0.8);
        nav.move(beside.lat, beside.lon);
        nav.tick();
        expect(Math.abs(nav.state.steeringTurn!.toStart - (5 - RADIUS))).toBeLessThan(TOLERANCE);
    });

    it.each<[string, () => FakeNav]>([
        ['a turn of more than 175 degrees', () => beforeTurn(5, 178)],
        ['a fly-over', () => beforeTurn(5, 90, {wwwLeg: {flyOver: true}})],
        ['the MAP', () => beforeTurn(5, 90, {wwwLeg: {fixType: KLNFixType.MAP}})],
        ['turn anticipation off', () => beforeTurn(5, 90, {options: {turnAnticipation: false}})],
        ['next to no turn', () => beforeTurn(5, 0.3)],
        ['off course', () => {
            const nav = beforeTurn(5);
            nav.state.onCourse = false;
            const beside = pointFrom(nav.gps.coords, 0, 2);
            nav.move(beside.lat, beside.lon);
            return nav;
        }],
        ['farther from the leg than a turn may be', () => {
            const nav = beforeTurn(5);
            const beside = pointFrom(nav.gps.coords, 0, 4.2);
            nav.move(beside.lat, beside.lon);
            return nav;
        }],
        ['the last waypoint', () => {
            const nav = beforeTurn(5);
            nav.state.activeWaypoint.fpl0.deleteLeg(2);
            return nav;
        }],
        ['OBS mode', () => {
            const nav = beforeTurn(5);
            nav.tick();
            nav.modeController.switchToEnrObsMode();
            return nav;
        }],
    ])('there is none: %s', (_name, build) => {
        const nav = build();
        nav.tick();
        expect(active(nav)).toBe('WWW');
        expect(nav.state.steeringPath).not.toBeNull(); // Precondition: navigating
        expect(nav.state.steeringTurn).toBeNull();
    });

    it('is none all the way through next to no turn', () => {
        const nav = beforeTurn(0.5, 0.3);
        let started = 0;
        for (let i = 0; i < 20; i++) {
            fly(nav);
            started += nav.state.activeWaypoint.turnStack.length > 0 ? 1 : 0;
            expect(nav.state.steeringTurn).toBeNull();
        }
        expect(started).toBeGreaterThan(0); // Precondition: the unit flies it as a turn
    });

    // 1.5 NM inside the turn the aircraft passes its bisector, the line from WWW to the south-west, before the turn point, and WWW is sequenced there
    // without a turn (#443)
    it('is gone in the calculation that sequences its waypoint without a turn', () => {
        const nav = beforeTurn(1.55);
        const inside = pointFrom(nav.gps.coords, 180, 1.5);
        nav.move(inside.lat, inside.lon);
        nav.tick();
        expect(active(nav)).toBe('WWW'); // Preconditions
        expect(nav.state.steeringTurn).not.toBeNull();
        for (let i = 0; i < 5 && active(nav) === 'WWW'; i++) {
            fly(nav);
        }
        expect(active(nav)).toBe('NNN');
        expect(nav.state.activeWaypoint.turnStack).toHaveLength(0);
        expect(nav.state.steeringTurn).toBeNull();
    });

    it('goes with its waypoint in the next calculation, before the turn and in it', () => {
        for (const seconds of [0, 200]) {
            const nav = beforeTurn(3);
            nav.tick();
            for (let i = 0; i < seconds && !nav.state.activeWaypoint.ownTurnStarted; i++) {
                fly(nav);
            }
            expect(nav.state.activeWaypoint.ownTurnStarted).toBe(seconds > 0); // Preconditions
            expect(nav.state.steeringTurn).not.toBeNull();
            nav.state.activeWaypoint.fpl0.deleteLeg(2);
            nav.tick();
            expect(nav.state.steeringTurn).toBeNull();
        }
    });

    it('is gone while the navigation is flagged, in the self-test and after a power-on', () => {
        const nav = beforeTurn(5);
        nav.tick();
        expect(nav.state.steeringTurn).not.toBeNull();
        nav.gps.isValid = () => false;
        nav.tick();
        expect(nav.state.steeringTurn).toBeNull();

        nav.gps.isValid = () => true;
        nav.tick();
        expect(nav.state.steeringTurn).not.toBeNull();
        nav.state.isSelfTestActive = true;
        nav.tick();
        expect(nav.state.steeringTurn).toBeNull();

        nav.state.isSelfTestActive = false;
        nav.tick();
        expect(nav.state.steeringTurn).not.toBeNull();
        nav.state.resetForPowerOn();
        expect(nav.state.steeringTurn).toBeNull();
    });
});

describe('the turn being flown (7.2)', () => {
    /** The turn of 90 degrees right at WWW, with the aircraft in the calculation that started it */
    function atTurn(): FakeNav {
        const nav = beforeTurn(2);
        nav.tick();
        for (let i = 0; i < 100 && !nav.state.activeWaypoint.ownTurnStarted; i++) {
            fly(nav);
        }
        expect(nav.state.activeWaypoint.turnStack).toHaveLength(2); // Precondition: in the roll-in, the DTK of the next leg
        expect(nav.state.desiredTrack).toBeCloseTo(180, 0);
        return nav;
    }

    /** The turn of atTurn once the roll-in is over */
    function onCircle(): FakeNav {
        const nav = atTurn();
        for (let i = 0; i < 10 && nav.state.activeWaypoint.turnStack.length > 1; i++) {
            fly(nav);
        }
        expect(nav.state.activeWaypoint.turnStack).toHaveLength(1);
        return nav;
    }

    it('in the roll-in the start still lies ahead', () => {
        const nav = atTurn();
        const turn = nav.state.steeringTurn!;
        const toWww = crossTrackNm(nav.gps.coords, W, 180); // East of WWW is left of the course 180, so west of it is positive
        expect(turn.toStart).toBeGreaterThan(0);
        expect(Math.abs(turn.toStart - (toWww - RADIUS))).toBeLessThan(TOLERANCE);
        expect(turn.toEnd).toBe(Infinity);
        expect(turn.direction).toBe('right');
    });

    it('on the circle the start lies behind and the way to the end falls to 0', () => {
        const nav = onCircle();
        const center = pointFrom(pointFrom(W, 270, RADIUS), 180, RADIUS);
        const turns: SteeringTurn[] = [];
        for (const into of [10, 45, 80, 84]) {
            nav.gps.trackTrue = 90 + into;
            const at = pointFrom(center, into, RADIUS);
            nav.move(at.lat, at.lon);
            nav.tick();
            const turn = nav.state.steeringTurn!;
            turns.push(turn);
            const along = into * Math.PI / 180 * RADIUS;
            expect(Math.abs(turn.toStart + along), `${into} degrees`).toBeLessThan(TOLERANCE);
            expect(Math.abs(turn.toEnd - (Math.PI / 2 * RADIUS - along)), `${into} degrees`).toBeLessThan(TOLERANCE);
            expect(Math.abs(turn.radius - RADIUS)).toBeLessThan(TOLERANCE);
            expect(turn.direction).toBe('right');
        }
        expect(turns).toHaveLength(4);
    });

    it('past its end it is over: no way left, and gone with the turn', () => {
        const nav = onCircle();
        const center = pointFrom(pointFrom(W, 270, RADIUS), 180, RADIUS);
        // On the circle, but past the end with the track across the next leg, which keeps the turn
        nav.gps.trackTrue = 280;
        const past = pointFrom(center, 100, RADIUS);
        nav.move(past.lat, past.lon);
        nav.tick();
        expect(nav.state.activeWaypoint.turnStack).toHaveLength(1); // Precondition
        expect(nav.state.steeringTurn!.toEnd).toBeLessThan(0);
        expect(nav.state.steeringTurn!.toStart).toBeLessThan(0);

        nav.gps.trackTrue = 180;
        nav.tick();
        expect(nav.state.activeWaypoint.turnStack).toHaveLength(0);
        expect(nav.state.steeringTurn).toBeNull(); // NNN is the last waypoint
    });

    // XXX 1.4 NM after WWW with another right turn: from 8 seconds after the start of the first turn on, its own turn is near
    it('it is the one at hand, not the turn at the next waypoint', () => {
        const short = beforeTurn(2);
        short.state.activeWaypoint.fpl0.deleteLeg(2);
        short.state.activeWaypoint.fpl0.insertLeg(2, leg('XXX', pointFrom(W, 180, 1.4)));
        short.state.activeWaypoint.fpl0.insertLeg(3, leg('YYY', pointFrom(pointFrom(W, 180, 1.4), 90, 20)));
        short.tick();
        let onXxx = 0;
        for (let i = 0; i < 200 && active(short) !== 'YYY'; i++) {
            const path = short.state.steeringPath!;
            short.gps.trackTrue = path.bearingAt(path.closest(short.gps.coords, new Float64Array(3)));
            fly(short);
            const flown = short.state.activeWaypoint.turnStack.length > 0;
            if (flown && active(short) === 'XXX' && !short.state.activeWaypoint.ownTurnStarted) {
                onXxx++;
                expect(short.state.steeringTurn!.direction).toBe('right');
                expect(short.state.steeringTurn!.toStart).toBeLessThan(0);
            }
        }
        expect(onXxx).toBeGreaterThan(5);
        expect(active(short)).toBe('YYY');
    });

    // Farther from the circle than its radius the unit steers on the next leg, where the circle's bank would only push it off
    it('is none where the unit steers on the next leg', () => {
        const nav = atTurn();
        const far = pointFrom(pointFrom(W, 270, RADIUS), 0, 1.5);
        nav.move(far.lat, far.lon);
        nav.tick();
        const turn = nav.state.activeWaypoint.turnStack[0];
        expect(nav.state.steeringPath).toBe(turn.pathForDtk); // Precondition
        expect(nav.state.steeringTurn).toBeNull();
    });

    // 2 NM off the leg on the outside of the turn and off course, so without a lead
    it('is none in a turn of no size', () => {
        const nav = beforeTurn(0.1, 90, {options: pointFrom(pointFrom(W, 270, 0.1), 0, 2)});
        nav.state.onCourse = false;
        for (let i = 0; i < 10 && nav.state.activeWaypoint.turnStack.length === 0; i++) {
            fly(nav);
        }
        const turn = nav.state.activeWaypoint.turnStack[0];
        expect(turn.abeamTurnSign).not.toBeNull(); // Precondition
        expect(nav.state.steeringPath).toBe(turn.pathForDtk);
        expect(nav.state.steeringTurn).toBeNull();
    });
});

// The path is the one the cross track is measured to (7.2, The path), which before was the circle from the DTK switch on
describe('the steering path of a turn (7.2)', () => {
    it('is the inbound leg in the roll-in and the circle after it', () => {
        const nav = beforeTurn(2);
        nav.tick();
        for (let i = 0; i < 100 && !nav.state.activeWaypoint.ownTurnStarted; i++) {
            fly(nav);
        }
        const [circle, rollIn] = nav.state.activeWaypoint.turnStack;
        let rollInCalculations = 0;
        for (; nav.state.activeWaypoint.turnStack.length === 2; rollInCalculations++) {
            expect(nav.state.steeringPath).toBe(rollIn.path);
            expect(rollIn.path.isGreatCircle()).toBe(true);
            fly(nav);
        }
        expect(rollInCalculations).toBeGreaterThan(1);
        expect(nav.state.steeringPath).toBe(circle.path);
        expect(nav.state.steeringPath!.distance(nav.gps.coords) * EARTH_RADIUS_NM).toBeCloseTo(nav.state.xtkToActive!, 6);
    });
});

// #605: the turn from a straight leg onto a right arc of 12 NM and 80 degrees, met at a right angle from outside, is a left one on its
// own circle. By hand (SequencingGeometry.arcTurn): the offset is 2 NM, the circle touches the arc
// atan(2 sin 45 / (12 + 2 cos 45)) = 6.01 degrees past its start, and its radius is (12 sin 6.01 + 12 (1 - cos 6.01) / tan 83.99) / tan 41.99 = 1.40 NM
describe('the turn at a DME arc (#605)', () => {
    const STATION = vor('STN', 47, 8);

    it('has the radius of its own circle and starts where that touches the leg, whatever the ground speed', () => {
        const [p, q] = [pointFrom(STATION, 230, 12), pointFrom(STATION, 310, 12)];
        const [P, Q] = [vor('PPP', p.lat, p.lon), vor('QQQ', q.lat, q.lon)];
        const arcData = {
            beginRadial: 230, beginPoint: p, entryPoint: p, entryFacility: P, endRadial: 310, endFacility: Q, endPoint: q,
            turnDirection: LegTurnDirection.Right, vor: STATION, entryTerminal: true, movable: true,
            circle: GeoCircle.createFromPoint(STATION, UnitType.NMILE.convertTo(12, UnitType.GA_RADIAN)).reverse(),
        } as unknown as ArcData;
        coreSimEnv().magvar = () => 0;
        for (const groundspeed of [90, 180]) {
            const at = pointFrom(STATION, 230, 15);
            const nav = fakeNav({...at, groundspeed, trackTrue: courseDeg(at, p), turnAnticipation: true});
            const legs: KLNFlightplanLeg[] = [leg('SSS', pointFrom(STATION, 230, 30)), {wpt: P, type: KLNLegType.USER, arcData}, {wpt: Q, type: KLNLegType.USER}];
            legs.forEach((l, i) => nav.state.activeWaypoint.fpl0.insertLeg(i, l));
            nav.state.activeWaypoint.activateFpl0();
            nav.state.onCourse = true;
            nav.tick();
            expect(active(nav)).toBe('PPP'); // Precondition
            const turn = nav.state.steeringTurn!;
            expect(turn.direction).toBe('left');
            expect(turn.radius).toBeCloseTo(1.40, 1);
            // The corner lies 12 (1 / cos 6.01 - 1) = 0.066 NM before PPP, the start 1.40 x tan 41.99 = 1.26 NM before the corner
            expect(turn.toStart).toBeCloseTo(3 - 0.066 - 1.26, 1);
        }
    });
});
