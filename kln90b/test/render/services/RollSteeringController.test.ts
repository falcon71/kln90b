import {describe, expect, it, vi} from 'vitest';
import {bootUnit, HeadlessUnit, moveAircraft, settle, untilCalcTick} from '../../harness/boot';
import {GeoCircle, GeoPoint, UnitType} from '@microsoft/msfs-sdk';
import {standardRoute} from '../../harness/fixtures';
import {HEADING_INPUT, NO_OBS, panelXml} from '../../harness/panelXml';
import {activeIdent} from '../../harness/readers';
import {RollSteeringController} from '../../../src/services/RollSteeringController';
import {RollCommandLimiter} from '../../../src/services/RollCommandLimiter';
import {TurnStackEntry} from '@klncore/data/flightplan/ActiveWaypoint';
import {bootOnStandardRoute} from '../../harness/worldBoot';
import {savedFlightplan} from '../../harness/storage';
import {airport, vor} from '@klncore/testing/navdata/builders';
import {angleDiff, courseDeg, LatLon, pointBefore, pointFrom} from '@klncore/testing/flight/geo';

const HEADING_INPUT_XML = panelXml(HEADING_INPUT);

const roll = (unit: HeadlessUnit): number => unit.env.sim.get('L:KLN90B_RollCommand', 'degrees');
const courseToSteerDeg = (unit: HeadlessUnit): number => (unit.env.sim.lastWrite('GPS COURSE TO STEER')!.value as number) * 180 / Math.PI;

/** Every value written to L:KLN90B_RollCommand from the write `since` on, at least one */
function rollWrites(unit: HeadlessUnit, since = 0): number[] {
    const values = unit.env.sim.writes.filter(w => w.name === 'L:KLN90B_ROLLCOMMAND').slice(since).map(w => w.value as number); // FakeSim keeps the names in upper case
    expect(values.length).toBeGreaterThan(0);
    return values;
}

/**
 * Flies straight on, a position and a calculation each second. The jump to the first position shows in the GPS track of the first calculation and
 * in the memory of the second one (#702), so from the third on the bank is that of the flight
 */
async function flyStraight(unit: HeadlessUnit, from: LatLon, o: {kt: number, trackTrue: number}, seconds: number): Promise<LatLon> {
    const sim = unit.env.sim;
    sim.set('GROUND VELOCITY', 'knots', o.kt);
    let at = from;
    for (let s = 0; s < seconds; s++) {
        at = pointFrom(from, o.trackTrue, o.kt * s / 3600);
        sim.set('PLANE LATITUDE', 'degrees', at.lat);
        sim.set('PLANE LONGITUDE', 'degrees', at.lon);
        await vi.advanceTimersByTimeAsync(1000);
    }
    return at;
}

/** FPL 0 is KAAA, ABC, KBBB and the aircraft stands at KAAA; ABC is active after the settle */
async function onRoute(xml?: string) {
    const {kaaa, abc} = standardRoute();
    const unit = await bootOnStandardRoute({panelXml: xml, magvar: 0});
    // 10 NM before ABC, on the course of the leg
    const mid = pointBefore(kaaa, abc, 10);
    return {unit, kaaa, abc, mid, dtk: courseDeg(mid, abc)};
}

// Public contract: the Autopilot wiki page and the doc comment of DEFAULT_LVARS.ROLL_COMMAND in LVars.ts: the roll command is in
// degrees, a left bank is positive and a right bank negative. The Installation Manual (2-69) lets the unit give roll
// steering only with a heading input; these tests run with HeadingInput on, the case without follows below (#143).
describe('L:KLN90B_RollCommand (public contract)', () => {
    it('is written as 0 without a flight plan', async () => {
        const unit = await bootUnit({panelXml: HEADING_INPUT_XML});
        await settle(unit);

        // lastWrite: an unset LVar reads 0 as well
        expect(unit.env.sim.lastWrite('L:KLN90B_RollCommand')?.value).toBe(0);
    });

    // Installation Manual 2-70: roll steering needs a ground speed (the page names no threshold). The aircraft is 2 NM off
    // the leg, where it would bank if it moved
    it('is 0 without ground speed, off the leg (2-70)', async () => {
        const {unit, mid, dtk} = await onRoute(HEADING_INPUT_XML);

        await moveAircraft(unit, pointFrom(mid, dtk + 90, 2), {groundspeedKt: 0});

        expect(activeIdent(unit)).toBe('ABC');
        expect(unit.env.sim.lastWrite('L:KLN90B_RollCommand')?.value).toBe(0);
    });

    // The leg lies to the left of an aircraft that is right of the course (looking along it), so the bank is left. By hand
    // (docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md, 7.2): atan((2 pi / 200)² x 926 m / 9.7536) = 5.35 degrees
    it('is positive, a left bank, when the leg is to the left', async () => {
        const {unit, mid, dtk} = await onRoute(HEADING_INPUT_XML);

        await flyStraight(unit, pointFrom(mid, dtk + 90, 0.5), {kt: 120, trackTrue: dtk}, 12);

        expect(unit.props.memory.navPage.wantedRollBank).toBeCloseTo(-5.35, 1);
        expect(roll(unit)).toBeCloseTo(5.35, 0);
    });

    it('is negative, a right bank, when the leg is to the right', async () => {
        const {unit, mid, dtk} = await onRoute(HEADING_INPUT_XML);

        await flyStraight(unit, pointFrom(mid, dtk - 90, 0.5), {kt: 120, trackTrue: dtk}, 12);

        expect(unit.props.memory.navPage.wantedRollBank).toBeCloseTo(5.35, 1);
        expect(roll(unit)).toBeCloseTo(-5.35, 0);
    });

    // Flying straight away from the leg on its right side, with the course behind to the left: 25 degrees, which the limiter passes by 0.28 at most
    it('settles at 25 degrees with the course behind', async () => {
        const {unit, mid, dtk} = await onRoute(HEADING_INPUT_XML);

        await flyStraight(unit, pointFrom(mid, dtk + 90, 2), {kt: 120, trackTrue: (dtk + 100) % 360}, 25);

        expect(roll(unit)).toBeCloseTo(25, 1);
        expect(Math.max(...rollWrites(unit))).toBeLessThan(25.3);
    });
});

// #702, 7.3: the limiter's first runs toward a bank are 0.015, 0.045, 0.09, 0.15, 0.225, 0.315, 0.415, 0.515, 0.615 and 0.715 degrees (the KLN 89 trainer,
// 2026-12-29)
const FIRST_SECOND = [0.015, 0.045, 0.09, 0.15, 0.225, 0.315, 0.415, 0.515, 0.615, 0.715];

describe('L:KLN90B_RollCommand is sent ten times a second (#702)', () => {
    /** On the left bank of the test above, in the calculation tick, with the limiter at rest */
    async function onLeftBank() {
        const {unit, mid, dtk} = await onRoute(HEADING_INPUT_XML);
        const at = await flyStraight(unit, pointFrom(mid, dtk + 90, 0.5), {kt: 120, trackTrue: dtk}, 15);
        return {unit, nav: unit.props.memory.navPage, at, dtk};
    }

    /** Switches the heading input and flies on: the calculation after it */
    async function switchHeading(unit: HeadlessUnit, on: boolean, at: LatLon) {
        unit.env.sim.set('L:KLN90B_HeadingInput', 'bool', on);
        await vi.advanceTimersByTimeAsync(200);
        unit.env.sim.set('PLANE LATITUDE', 'degrees', at.lat);
        unit.env.sim.set('PLANE LONGITUDE', 'degrees', at.lon);
    }

    it('in steps of the limiter, and GPS COURSE TO STEER once', async () => {
        const {unit, at, dtk} = await onLeftBank();
        const sim = unit.env.sim;
        const [rolls, courses] = [sim.writeCount('L:KLN90B_RollCommand'), sim.writeCount('GPS COURSE TO STEER')];

        await flyStraight(unit, pointFrom(at, dtk, 120 / 3600), {kt: 120, trackTrue: dtk}, 1);

        expect(sim.writeCount('L:KLN90B_RollCommand') - rolls).toBe(10);
        expect(sim.writeCount('GPS COURSE TO STEER') - courses).toBe(1);
    });

    // Installation Manual 2-69. 0 at once, where the bus marks the word invalid, and afterwards from 0 again
    it('is 0 at once without a heading input and starts again from 0', async () => {
        const {unit, nav, at, dtk} = await onLeftBank();
        expect(roll(unit)).toBeGreaterThan(4); // Preconditions
        expect(nav.steeringMemory).not.toBeNull();

        await switchHeading(unit, false, pointFrom(at, dtk, 1 / 30));
        const before = unit.env.sim.writeCount('L:KLN90B_RollCommand');
        await vi.advanceTimersByTimeAsync(1000);

        const written = rollWrites(unit, before);
        const zero = written.findIndex(value => value === 0);
        expect(zero).toBeGreaterThanOrEqual(0);
        expect(written.slice(0, zero).every(value => value > 4), JSON.stringify(written)).toBe(true); // No ramp down
        expect(written.slice(zero).every(value => value === 0), JSON.stringify(written)).toBe(true);
        expect(nav.wantedRollBank).toBeNull();
        expect(nav.steeringMemory).toBeNull();
        expect(unit.env.sim.lastWrite('GPS COURSE TO STEER')?.value).toBe(0);

        await switchHeading(unit, true, pointFrom(at, dtk, 2 / 30));
        const off = unit.env.sim.writeCount('L:KLN90B_RollCommand');
        await vi.advanceTimersByTimeAsync(1800);

        const again = rollWrites(unit, off).filter(value => value !== 0);
        FIRST_SECOND.forEach((expected, i) => expect(again[i], `run ${i + 1}`).toBeCloseTo(expected, 6));
    });

    it('is 0 at once and starts from 0 when the navigation is flagged and comes back', async () => {
        const {unit, nav, at, dtk} = await onLeftBank();
        const valid = vi.spyOn(unit.props.sensors.in.gps, 'isValid').mockReturnValue(false);

        await flyStraight(unit, pointFrom(at, dtk, 1 / 30), {kt: 120, trackTrue: dtk}, 1);

        expect(nav.steeringPath).toBeNull(); // Precondition
        expect(roll(unit)).toBe(0);
        expect(nav.rollCommandBank).toBe(0);
        expect(unit.env.sim.lastWrite('GPS COURSE TO STEER')?.value).toBe(0);

        valid.mockRestore();
        const before = unit.env.sim.writeCount('L:KLN90B_RollCommand');
        await flyStraight(unit, pointFrom(at, dtk, 2 / 30), {kt: 120, trackTrue: dtk}, 1);
        expect(rollWrites(unit, before).find(value => value !== 0)).toBeCloseTo(FIRST_SECOND[0], 6);
    });

    // Installation Manual 2-70: roll steering needs a ground speed. The course to steer goes at once
    it('runs to 0 within its limits at 30 kt', async () => {
        const {unit, nav, at, dtk} = await onLeftBank();
        const before = unit.env.sim.writeCount('L:KLN90B_RollCommand');

        await flyStraight(unit, pointFrom(at, dtk, 1 / 30), {kt: 30, trackTrue: dtk}, 10);

        expect(nav.wantedRollBank).toBe(0);
        const written = rollWrites(unit, before);
        written.slice(1).forEach((value, i) => expect(Math.abs(value - written[i])).toBeLessThanOrEqual(0.2001));
        expect(written.filter(value => value > 1 && value < 4).length).toBeGreaterThan(10);
        expect(Math.abs(roll(unit))).toBeLessThan(0.3);
        expect(unit.env.sim.lastWrite('GPS COURSE TO STEER')?.value).toBe(0);
    });

    // The receiver holds the position in a paused sim but keeps the ground speed and the track (#643). The first calculation of the pause still sees
    // the movement up to it
    it('is held in a paused sim, and goes on after it', async () => {
        const {unit, mid, dtk} = await onRoute(HEADING_INPUT_XML);
        const nav = unit.props.memory.navPage;
        const at = await flyStraight(unit, pointFrom(mid, dtk + 90, 1.4), {kt: 120, trackTrue: dtk}, 4);
        await vi.advanceTimersByTimeAsync(1000);
        const [held, wanted] = [roll(unit), nav.wantedRollBank];
        expect(Math.abs(held + wanted!)).toBeGreaterThan(1); // Precondition: on the way to the wanted bank
        const before = unit.env.sim.writeCount('L:KLN90B_RollCommand');

        await vi.advanceTimersByTimeAsync(20_000);

        expect(new Set(rollWrites(unit, before))).toEqual(new Set([held]));
        expect(nav.wantedRollBank).toBe(wanted);

        await flyStraight(unit, pointFrom(at, dtk, 1 / 30), {kt: 120, trackTrue: dtk}, 1);
        await vi.advanceTimersByTimeAsync(100);
        expect(roll(unit)).toBeGreaterThan(held);
        expect(roll(unit) - held).toBeLessThan(2.01); // At most a second of the limiter
    });

    // A parked aircraft holds its position too, without a ground speed: there the command runs to 0
    it('is not held on an aircraft that stands still', async () => {
        const {unit, nav} = await onLeftBank();
        await vi.advanceTimersByTimeAsync(3000);
        expect(nav.isRollCommandHeld).toBe(true); // Precondition: held before
        const before = unit.env.sim.writeCount('L:KLN90B_RollCommand');
        unit.env.sim.set('GROUND VELOCITY', 'knots', 0);
        await vi.advanceTimersByTimeAsync(10_000);

        expect(nav.isPositionHeld).toBe(true); // Precondition
        const written = rollWrites(unit, before);
        written.slice(1).forEach((value, i) => expect(Math.abs(value - written[i])).toBeLessThanOrEqual(0.2001));
        expect(Math.abs(roll(unit))).toBeLessThan(0.3);
    });

    // The wiki page Hot Swapping: a disabled unit freezes its outputs. The intercept it was on is over when it comes back
    it('sends nothing old in the first second after a hot swap', async () => {
        const {unit, nav, at, dtk} = await onLeftBank();
        const sim = unit.env.sim;
        sim.set('L:KLN90B_Disabled', 'bool', true);
        await vi.advanceTimersByTimeAsync(60_000);
        expect(roll(unit)).toBeGreaterThan(4); // Precondition: frozen
        expect(nav.steeringMemory).toBeNull();

        const right = pointFrom(pointFrom(at, dtk, 2), dtk - 90, 1);
        sim.set('PLANE LATITUDE', 'degrees', right.lat);
        sim.set('PLANE LONGITUDE', 'degrees', right.lon);
        const before = sim.writeCount('L:KLN90B_RollCommand');
        sim.set('L:KLN90B_Disabled', 'bool', false);
        await vi.advanceTimersByTimeAsync(1000);
        const written = rollWrites(unit, before);
        expect(written.length).toBeGreaterThan(5);
        expect(new Set(written)).toEqual(new Set([0]));

        await vi.advanceTimersByTimeAsync(300);
        const started = rollWrites(unit, before).find(value => value !== 0)!;
        expect(Math.abs(started)).toBeCloseTo(FIRST_SECOND[0], 6);
    });

    it('has nothing left over after a short power cycle', async () => {
        const {unit, nav} = await onLeftBank();
        const before = unit.env.sim.writeCount('L:KLN90B_RollCommand');

        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(2000);
        expect(nav.wantedRollBank).toBeNull();
        expect([nav.rollCommandBank, nav.rollCommandStep]).toEqual([0, 0]);
        expect(nav.steeringMemory).toBeNull();
        unit.send('KLN90B_Power_On');
        await vi.advanceTimersByTimeAsync(5000);

        const written = rollWrites(unit, before);
        const zero = written.findIndex(value => value === 0);
        expect(zero).toBeLessThan(5); // The power-off comes within a few runs
        expect(new Set(written.slice(zero))).toEqual(new Set([0]));
    });

    // Installation Manual 2-70: the pattern goes out as it is, and the command starts from 0 after it
    it('sends the pattern of the self-test outside the limiter', async () => {
        const {unit, nav} = await onLeftBank();
        nav.isSelfTestActive = true;
        await untilCalcTick(unit);
        const pattern = [roll(unit)];
        for (let s = 0; s < 10; s++) {
            await vi.advanceTimersByTimeAsync(1000);
            pattern.push(roll(unit));
        }

        expect(pattern).toEqual([-1, -2, -3, -4, -5, -4, -3, -2, -1, 0, -1]);
        expect([nav.wantedRollBank, nav.rollCommandBank]).toEqual([null, 0]);

        nav.isSelfTestActive = false;
        await vi.advanceTimersByTimeAsync(100);
        expect(Math.abs(roll(unit))).toBeLessThan(0.02);
    });

    // Installation Manual 2-69: without a heading input there is no roll steering, also not the pattern of the self-test (#143)
    it('is 0 at once when the heading input goes off in the self-test', async () => {
        const {unit, nav} = await onLeftBank();
        nav.isSelfTestActive = true;
        await untilCalcTick(unit);
        await vi.advanceTimersByTimeAsync(2000);
        expect(roll(unit)).toBe(-3); // Precondition: in the pattern

        unit.env.sim.set('L:KLN90B_HeadingInput', 'bool', false);
        await vi.advanceTimersByTimeAsync(1200);
        expect(unit.props.sensors.in.headingGyro).toBeNull(); // Precondition
        expect(roll(unit)).toBe(0);
        await vi.advanceTimersByTimeAsync(10_000);
        expect(roll(unit)).toBe(0);
    });

    // The heading bridges the second since the calculation before, so what it knew is remembered in every one, also without a command
    it('remembers the ground speed, the track and the heading of every calculation that has them', async () => {
        const {unit, nav, at, dtk} = await onLeftBank();
        unit.env.sim.set('PLANE HEADING DEGREES GYRO', 'degrees', 123);
        await flyStraight(unit, pointFrom(at, dtk, 1 / 30), {kt: 119, trackTrue: dtk}, 1);
        expect(nav.steeringMemory!.groundspeed).toBeCloseTo(119, 6);
        expect(angleDiff(nav.steeringMemory!.track, dtk)).toBeCloseTo(0, 1);
        expect(nav.steeringMemory!.heading).toBeCloseTo(123, 6);

        nav.isSelfTestActive = true;
        unit.env.sim.set('PLANE HEADING DEGREES GYRO', 'degrees', 124);
        await vi.advanceTimersByTimeAsync(1000);
        expect(nav.steeringMemory!.heading).toBeCloseTo(124, 6);

        nav.isSelfTestActive = false;
        unit.env.sim.set('GROUND VELOCITY', 'knots', 1); // No track below 2 kt
        await vi.advanceTimersByTimeAsync(1000);
        expect(nav.steeringMemory).toBeNull();
    });

    // A turn of the heading by 10 degrees in the last second, with the track not yet turned: by the law -4.2 degrees less than the 5.35 to the left
    it('steers with the turn of the heading since the calculation before', async () => {
        const {unit, nav, at, dtk} = await onLeftBank();
        unit.env.sim.set('PLANE HEADING DEGREES GYRO', 'degrees', 350); // It was 0
        await flyStraight(unit, pointFrom(at, dtk, 1 / 30), {kt: 120, trackTrue: dtk}, 1);

        // a = 0.0628319 x 61.733 x sin 10 - 0.9139 = -0.2403: -1.41 degrees
        expect(nav.wantedRollBank).toBeCloseTo(-1.41, 1);
    });
});

// Installation Manual 2-69: without a heading input the unit gives no roll steering, so the command is 0 (#143)
describe('L:KLN90B_RollCommand without a heading input (public contract)', () => {
    it('the setup: HeadingInput is off, ABC is active and the aircraft is 2 NM off the leg at 120 kt', async () => {
        const {unit, abc, mid, dtk} = await onRoute();

        await moveAircraft(unit, pointFrom(mid, dtk + 90, 2), {groundspeedKt: 120, trackTrue: dtk});

        expect(unit.props.planeSettings.input.headingInput).toBe(false);
        expect(activeIdent(unit)).toBe(abc.icaoStruct.ident);
        expect(unit.props.memory.navPage.xtkToActive).toBeCloseTo(2, 1);
        expect(unit.props.sensors.in.gps.groundspeed).toBeCloseTo(120, 6);
    });

    it('is 0 (2-69, #143)', async () => {
        const {unit, mid, dtk} = await onRoute();

        await moveAircraft(unit, pointFrom(mid, dtk + 90, 2), {groundspeedKt: 120, trackTrue: dtk});

        expect(unit.env.sim.lastWrite('L:KLN90B_RollCommand')?.value).toBe(0);
    });

    // GPS COURSE TO STEER is not an output of the real unit (the code adds it). The maintainer held it at 0 in the sim
    // on 2026-10-19 and the default autopilot still tracked the flight plan perfectly, so the sim's autopilot does not
    // read it. Without a heading input it is 0 like the roll command, 2 NM off the leg too (the maintainer's decision,
    // 2026-10-19, reversing the #143 exemption)
    it('writes GPS COURSE TO STEER as 0 without a heading input (#143)', async () => {
        const {unit, mid, dtk} = await onRoute();

        await moveAircraft(unit, pointFrom(mid, dtk + 90, 2), {groundspeedKt: 120, trackTrue: dtk});

        expect(unit.env.sim.lastWrite('GPS COURSE TO STEER')!.value).toBe(0);
    });

});

// #100 (its comment of 2026-10-05): far left of the leg on a track parallel to it, case 1 ("on track") of the old
// controller's updateBankAngle took any negative XTK, and its course to steer DTK - 50 x XTK passed 180 degrees off the
// DTK beyond about 3.6 NM, so the unit banked away from the leg. HeadingInput is on, because the unit gives roll
// steering only with it (2-69, #143).
describe('L:KLN90B_RollCommand far left of the leg on a parallel track (#100)', () => {
    /** Abeam the point 20 NM before ABC, 5 NM left of the leg KAAA - ABC, flying the leg's course at 120 kt */
    async function farLeftParallel() {
        const {unit, kaaa, abc} = await onRoute(HEADING_INPUT_XML);
        const abeam = pointBefore(kaaa, abc, 20);
        const dtk = courseDeg(abeam, abc);
        await flyStraight(unit, pointFrom(abeam, dtk - 90, 5), {kt: 120, trackTrue: dtk}, 5);
        return {unit, dtk};
    }

    // The sibling of the pin: the setup works. The heading input is on, ABC is active, the aircraft is 5 NM left of the
    // leg (XTK negative) at 120 kt, with the track of the leg.
    it('the pin setup: 5 NM left of the leg, parallel to it, at 120 kt with HeadingInput on', async () => {
        const {unit, dtk} = await farLeftParallel();
        const nav = unit.props.memory.navPage;

        expect(unit.props.planeSettings.input.headingInput).toBe(true);
        expect(activeIdent(unit)).toBe('ABC');
        expect(nav.xtkToActive).toBeCloseTo(-5, 1);
        expect(nav.desiredTrack).toBeCloseTo(dtk, 0);
        expect(unit.props.sensors.in.gps.groundspeed).toBeCloseTo(120, 6);
        expect(Math.abs(angleDiff(unit.props.sensors.in.gps.trackTrue!, dtk))).toBeLessThan(1);
    });

    // Autopilot wiki: far from the leg the unit turns toward it to a 45 degree intercept, from either side. The leg is to
    // the right, so the bank is right (negative) and the course to steer lies right of the track, less than 90 off it.
    it('banks right, toward the leg (#100)', async () => {
        const {unit, dtk} = await farLeftParallel();

        expect(roll(unit)).toBeLessThan(0);
        // Off course the cross track counts with 0.7071 x 61.733 m/s x 63.66 s = 2779 m: atan(w² x 2779 / g) = 15.7
        expect(unit.props.memory.navPage.wantedRollBank).toBeCloseTo(15.7, 1);
        expect(Math.abs(angleDiff(courseToSteerDeg(unit), dtk) - 45)).toBeLessThan(0.5);
    });
});

// #373: with a plan whose only leg has no length, [KAAA, KAAA], NavCalculator has no leg before it to navigate on (#120),
// so DTK and XTK are null. The unit then has nothing to steer on and the roll command is 0 (the roll steering design,
// docs/superpowers/specs/2026-10-19-roll-steering-design.md, section 3 and section 5 item 2; the 0 output is an analogy to
// the case without a heading input, Installation Manual 2-69, which is about a missing input, not a missing path). The old
// controller steered on the degenerate path with null coerced to 0. GPS COURSE TO STEER is written as 0 in the same case (the
// maintainer's decision, 2026-10-19). HeadingInput is on.
describe('L:KLN90B_RollCommand with a plan without a leg before the zero-length one (#373)', () => {
    it('is 0 and GPS COURSE TO STEER 0 with KAAA, KAAA, where there is no DTK (#373)', async () => {
        const kaaa = airport('KAAA', 47.0, 8.0);
        const unit = await bootUnit({
            panelXml: HEADING_INPUT_XML, facilities: [kaaa], storage: savedFlightplan(0, [kaaa, kaaa]),
            position: pointFrom(kaaa, 270, 2),
        });
        await settle(unit);
        // A leftover path would have to be cleared by NavCalculator; the sentinel is the path of an earlier tick
        unit.props.memory.navPage.steeringPath = GeoCircle.createGreatCircle(new GeoPoint(0, 0), new GeoPoint(0, 1));

        await moveAircraft(unit, pointFrom(kaaa, 270, 2), {groundspeedKt: 120, trackTrue: 90});

        const nav = unit.props.memory.navPage;
        expect(nav.desiredTrack).toBeNull();
        expect(nav.xtkToActive).toBeNull();
        expect(nav.steeringPath).toBeNull();
        expect(unit.errors).toEqual([]); // a controller that reads the missing path fails with an exception, caught by the tick
        expect(unit.props.planeSettings.input.headingInput).toBe(true);
        expect(unit.env.sim.lastWrite('L:KLN90B_RollCommand')?.value).toBe(0);
        expect(unit.env.sim.lastWrite('GPS COURSE TO STEER')?.value).toBe(0);
    });
});

// #373: NavPageState.steeringPath is the path XTK is measured on (NavCalculator) and null where there is none. The
// sentinel is a path left by an earlier tick; each state below has to clear it.
describe('NavPageState.steeringPath (#373)', () => {
    const sentinel = () => GeoCircle.createGreatCircle(new GeoPoint(0, 0), new GeoPoint(0, 1));

    it('is the leg KAAA to ABC on the standard route, the path of its XTK (#373)', async () => {
        const {unit, kaaa, abc, mid} = await onRoute(HEADING_INPUT_XML);

        await moveAircraft(unit, pointFrom(mid, courseDeg(mid, abc) + 90, 2), {groundspeedKt: 120});

        const path = unit.props.memory.navPage.steeringPath!;
        expect(path).not.toBeNull();
        // Both ends lie on the path, and the aircraft is 2 NM off it
        expect(path.distance(new GeoPoint(kaaa.lat, kaaa.lon))).toBeLessThan(1e-6);
        expect(path.distance(new GeoPoint(abc.lat, abc.lon))).toBeLessThan(1e-6);
        expect(Math.abs(unit.props.memory.navPage.xtkToActive!)).toBeCloseTo(2, 1);
    });

    it('is null without a flight plan (#373)', async () => {
        const unit = await bootUnit({panelXml: HEADING_INPUT_XML});
        await settle(unit);
        unit.props.memory.navPage.steeringPath = sentinel();

        await vi.advanceTimersByTimeAsync(2000);

        expect(unit.props.memory.navPage.steeringPath).toBeNull();
    });

    it('is null during the self-test, which has its own roll command (#373)', async () => {
        const {unit} = await onRoute(HEADING_INPUT_XML);
        unit.props.memory.navPage.steeringPath = sentinel();
        unit.props.memory.navPage.isSelfTestActive = true;

        await vi.advanceTimersByTimeAsync(2000);

        expect(unit.props.memory.navPage.steeringPath).toBeNull();
    });
});

// #373: the controller steers on NavState.steeringPath and not on the path of the from leg. NavCalculator rewrites the field every calculation, so the
// test sets it and ticks a controller itself. The aircraft is 0.3 NM right of the leg flying at it at 200 kt, where the course of the leg lies to the
// right. The path set instead is the meridian 10 NM west of the aircraft, running north: far off it the course to steer is 45 degrees left of 000.
// The track is about 320.5, 39.5 left of it, and by hand (7.2) a = 0.0628319 x 102.889 x sin 39.5 - 4.5711 = -0.459, a left bank of 2.7 degrees
describe('RollSteeringController steers on NavState.steeringPath (#373)', () => {
    it('steers 45 degrees left of a meridian 10 NM to the left (#373)', async () => {
        const {unit, mid, dtk} = await onRoute(HEADING_INPUT_XML);
        const track = (dtk + 270) % 360;
        const at = await flyStraight(unit, pointFrom(mid, dtk + 90, 0.5), {kt: 200, trackTrue: track}, 4);
        const nav = unit.props.memory.navPage;
        expect(nav.onCourse).toBe(false); // Precondition: across the leg
        const west = pointFrom(at, 270, 10);
        nav.steeringPath = GeoCircle.createGreatCircle(new GeoPoint(west.lat, west.lon), new GeoPoint(west.lat + 1, west.lon));

        new RollSteeringController(unit.props.sensors, unit.props.memory, new RollCommandLimiter(nav)).tick();

        expect(Math.abs(angleDiff(courseToSteerDeg(unit), 315))).toBeLessThan(0.01);
        expect(Math.abs(nav.wantedRollBank! + 2.7)).toBeLessThan(0.2);
    });
});

// #702: a DME arc adds its bank for the whole leg. On the circle of a turn onto it, it is the arc after it that counts, once the bank of the turn has
// ended (7.2). NavCalculator builds both in its own tests; here a controller is ticked over the state it publishes, on the leg's course and on course
describe('the bank of a DME arc in L:KLN90B_RollCommand (#702)', () => {
    /** The wanted bank at 120 kt on `circle`, a circle of 1 NM or 10 NM that touches the track, `turn` as published with it */
    async function onCircles(kind: 'arc' | 'turn ending' | 'turn'): Promise<number> {
        const {unit, mid, dtk} = await onRoute(HEADING_INPUT_XML);
        const at = await flyStraight(unit, mid, {kt: 120, trackTrue: dtk}, 5);
        const nav = unit.props.memory.navPage;
        const circle = (side: 1 | -1, nm: number) => { // Right of the track, clockwise, or left of it
            const center = pointFrom(at, dtk + 90 * side, nm);
            const c = GeoCircle.createFromPoint(new GeoPoint(center.lat, center.lon), UnitType.NMILE.convertTo(nm, UnitType.GA_RADIAN));
            return side === 1 ? c.reverse() : c;
        };
        const arc = circle(-1, 10);
        nav.onCourse = true;
        nav.steeringPath = arc;
        if (kind !== 'arc') {
            nav.steeringPath = circle(1, 1);
            const end = new GeoPoint(at.lat, at.lon);
            nav.activeWaypoint.turnStack.push(new TurnStackEntry(nav.steeringPath, end, arc, {wpt: end, inboundDtk: dtk, nextDtk: dtk + 90}));
            nav.steeringTurn = {radius: 1, direction: 'right', toStart: -1, toEnd: kind === 'turn' ? 0.5 : 0.01};
        }
        new RollSteeringController(unit.props.sensors, unit.props.memory, new RollCommandLimiter(nav)).tick();
        return nav.wantedRollBank!;
    }

    // atan(61.733² / (18520 x 9.7536)) = 1.21 degrees on the arc, atan(61.733² / (1852 x 9.7536)) = 11.91 on the circle of the turn
    it.each<['arc' | 'turn ending' | 'turn', number]>([['arc', -1.21], ['turn', 11.91], ['turn ending', -1.21]])('%s: %d degrees', async (kind, expected) => {
        expect(Math.abs(await onCircles(kind) - expected)).toBeLessThan(0.1);
    });
});

// #433: on the VOR of a DME arc no point of the arc is abeam, so it has no course there. The track counts as the course: no bank for the
// speed of the cross track, only the one that leads out to the arc
describe('L:KLN90B_RollCommand on the center of a DME arc (#433, #702)', () => {
    it.each([['right', true, -15.7], ['left', false, 15.7]] as const)('steers out to a %s arc of 10 NM', async (_side, clockwise, expected) => {
        const {unit, mid, dtk} = await onRoute(HEADING_INPUT_XML);
        const at = await flyStraight(unit, mid, {kt: 120, trackTrue: dtk}, 5);
        const nav = unit.props.memory.navPage;
        const center = unit.props.sensors.in.gps.coords;
        const arc = GeoCircle.createFromPoint(new GeoPoint(center.lat, center.lon), UnitType.NMILE.convertTo(10, UnitType.GA_RADIAN));
        nav.steeringPath = clockwise ? arc.reverse() : arc;
        nav.onCourse = false;
        expect(center.lat).toBeCloseTo(at.lat, 6); // Precondition

        new RollSteeringController(unit.props.sensors, unit.props.memory, new RollCommandLimiter(nav)).tick();

        // 10 NM inside the arc, which counts as 45 degrees: atan(w² x 2779 m / g) = 15.7 degrees away from the VOR, 45 degrees off the track
        expect(nav.wantedRollBank).toBeCloseTo(expected, 1);
        expect(angleDiff(courseToSteerDeg(unit), dtk)).toBeCloseTo(Math.sign(expected) * 45, 0);
    });
});

// #403: in OBS mode NavCalculator sets NavPageState.desiredTrack to null and the XTK is measured to the OBS leg
// (NavPageState.steeringPath). The controller passed that null on as 0, so it steered on a DTK of 000 with the right XTK.
// The expected 45 degree intercept from far off was checked in the KLN 89 trainer, 2026-10-19 (OBS and Leg steering looked
// alike; the intercept builds up to about 45 degrees and does not exceed it, from parallel starts only). The course to
// steer is read from GPS COURSE TO STEER (Output.WriteGPSSimVars defaults to on, KLN90BPlaneSettings.ts), HeadingInput is
// on, and the OBS source is off so that OBS mode starts on the leg's course.

/** On the standard route 10 NM before ABC in OBS mode, then moved to the given side of the OBS course at 120 kt */
async function inObsMode(sideOffsetNm: number, trackOffsetDeg: number) {
    const {unit, mid} = await onRoute(panelXml({...HEADING_INPUT, ...NO_OBS}));
    await unit.panel.obsMode();
    const obsTrue = unit.props.modeController.getObsTrue();
    // sideOffsetNm is positive to the right of the course, trackOffsetDeg positive turns the track right of it
    await flyStraight(unit, pointFrom(mid, obsTrue + 90, sideOffsetNm), {kt: 120, trackTrue: (obsTrue + trackOffsetDeg + 360) % 360}, 5);
    return {unit, obsTrue, cts: courseToSteerDeg(unit)};
}

describe('L:KLN90B_RollCommand in OBS mode (#403)', () => {
    // The sibling: the setup works. OBS mode is active on the leg's course (about 051) and the desired track is null.
    it('the setup: OBS mode is active, the OBS course is that of the leg and the desired track is null', async () => {
        const {unit, obsTrue} = await inObsMode(2, 0);
        const nav = unit.props.memory.navPage;

        expect(unit.props.modeController.isObsModeActive()).toBe(true);
        expect(unit.props.planeSettings.input.headingInput).toBe(true);
        expect(obsTrue).toBeGreaterThan(50.5);
        expect(obsTrue).toBeLessThan(51.5);
        expect(nav.desiredTrack).toBeNull();
        expect(nav.xtkToActive).toBeCloseTo(2, 1);
        expect(unit.props.sensors.in.gps.groundspeed).toBeCloseTo(120, 6);
    });

    // Spec: the 45 degree intercept from a parallel start (trainer, 2026-10-19).
    it('banks left and steers 45 degrees left of the course from 2 NM right, parallel (#403)', async () => {
        const {unit, obsTrue, cts} = await inObsMode(2, 0);

        expect(roll(unit)).toBeGreaterThan(0);
        expect(Math.abs(angleDiff(cts, obsTrue) - -45)).toBeLessThan(0.5);
    });

    // 2 NM left at 120 kt, more than the 1.5 NM from which the course to steer is 45 degrees off the course (7.5). From a track of
    // OBS + 30 that is 15 degrees to the right
    it('banks right and steers 45 degrees right of the course from 2 NM left, converging at 30 degrees (#403)', async () => {
        const {unit, obsTrue, cts} = await inObsMode(-2, 30);

        expect(roll(unit)).toBeLessThan(0);
        expect(Math.abs(angleDiff(cts, obsTrue) - 45)).toBeLessThan(0.5);
    });
});

// The trainer recorded parallel starts only (2026-10-19). By the law the course to steer does not depend on the track (7.5)
describe('L:KLN90B_RollCommand in OBS mode, diverging from the left (characterization, #403)', () => {
    it('banks right and steers 45 degrees right of the course from 2 NM left, diverging at 30 degrees (characterization, #403)', async () => {
        const {unit, obsTrue, cts} = await inObsMode(-2, -30);

        expect(roll(unit)).toBeLessThan(0);
        expect(Math.abs(angleDiff(cts, obsTrue) - 45)).toBeLessThan(0.5);
    });
});

// #702: with the track more than 90 degrees off the course the wanted bank is 25 degrees the shorter way to the course, whatever the side of the path. No
// latch holds it: the aircraft passes the opposite of the course away from it. The setup puts the aircraft 0.3 NM right of the leg KAAA - ABC flying nearly
// backward at 120 kt, with the shorter way to the right
describe('the turn of L:KLN90B_RollCommand onto a course behind (#702)', () => {
    /** On the standard route with DTO 10 NM from the setup point, 160 degrees left of the track */
    async function turningRight() {
        const {kaaa, abc} = standardRoute();
        const mid = pointBefore(kaaa, abc, 10);
        const dtk = courseDeg(mid, abc);
        const at = pointFrom(mid, dtk + 90, 0.3);
        const track = (dtk + 190) % 360;
        const dtoAt = pointFrom(at, track - 160, 10);
        const unit = await bootOnStandardRoute({panelXml: HEADING_INPUT_XML, magvar: 0, facilities: [vor('DTO', dtoAt.lat, dtoAt.lon)]});
        await flyStraight(unit, at, {kt: 120, trackTrue: track}, 6);
        return {unit, nav: unit.props.memory.navPage, at: pointFrom(at, track, 6 / 30), track};
    }

    it('goes the shorter way, away from the leg', async () => {
        const {unit, nav} = await turningRight();

        expect(activeIdent(unit)).toBe('ABC');
        expect(nav.xtkToActive).toBeGreaterThan(0.2); // Preconditions: the leg to the left of its course
        expect(nav.wantedRollBank).toBe(25);
        expect(roll(unit)).toBeLessThan(-2);
    });

    it('turns to the new course at a Direct To, and the command goes there within its limits', async () => {
        const {unit, nav, at, track} = await turningRight();
        const before = unit.env.sim.writeCount('L:KLN90B_RollCommand');

        await unit.panel.directTo('DTO', {waitMs: 0});
        await flyStraight(unit, at, {kt: 120, trackTrue: track}, 3);

        expect(activeIdent(unit)).toBe('DTO');
        expect(nav.wantedRollBank).toBe(-25);
        const written = rollWrites(unit, before - 1);
        written.slice(1).forEach((value, i) => expect(Math.abs(value - written[i])).toBeLessThanOrEqual(0.2001));
    });
});
