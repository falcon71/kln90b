import {describe, expect, it} from 'vitest';
import {Facility, GeoCircle, ICAO, UnitType, UserFacilityUtils} from '@microsoft/msfs-sdk';
import {TurnPlan} from '../../../../src/data/flightplan/ActiveWaypoint';
import {Flightplan, KLNFixType, KLNFlightplanLeg, KLNLegType} from '../../../../src/data/flightplan/Flightplan';
import {NavMode} from '../../../../src/data/NavState';
import {FakeNav, fakeNav} from '../../../../testing/nav/fakeNav';
import {vor} from '../../../../testing/navdata/builders';
import {courseDeg, distanceNm, LatLon, pointFrom} from '../../../../testing/navdata/geometry';
import {coreSimEnv} from '../../../../testing/sim/install';

// KLN 90B 4-8, 4-9, KLN 89 4-9, 4-10. The numbers are those of the KLN 89 trainer, 2026-12-26 (docs/kln89-trainer-record.md, the
// reports report-straight-turns.md, sections 1, 2 and 4, and report-on-course.md)

const W: LatLon = {lat: 47, lon: 8};
/** The course of the leg into WWW */
const IN = 20;
const DEG = Math.PI / 180;

interface Setup {
    /** Before WWW along the leg; negative past it */
    along: number;
    /** Right of the leg, negative left of it */
    right?: number;
    gs?: number;
    /** The track, degrees right of the leg's course */
    off?: number;
    /** The turn at WWW, positive right */
    turn?: number;
    onCourse?: boolean;
    anticipation?: boolean;
    fixType?: KLNFixType;
    flyOver?: boolean;
    /** The plan ends at WWW */
    last?: boolean;
    outbound?: number;
}

function at(along: number, right: number): LatLon {
    const onLeg = pointFrom(W, along >= 0 ? IN + 180 : IN, Math.abs(along));
    return right === 0 ? onLeg : pointFrom(onLeg, right > 0 ? IN + 90 : IN - 90, Math.abs(right));
}

/**
 * SSS, 25 NM, WWW, `outbound` NM (20) after a turn of `turn` degrees (90 right) NNN, then 20 NM straight on OOO. The aircraft on
 * the leg to WWW, 120 kt, the state on course as given (on), nothing calculated yet. The counter of the tenth calculation at 0
 */
function setup(o: Setup): FakeNav {
    coreSimEnv().magvar = () => 0;
    const pos = at(o.along, o.right ?? 0);
    const nav = fakeNav({
        ...pos, groundspeed: o.gs ?? 120, trackTrue: (IN + (o.off ?? 0) + 360) % 360, turnAnticipation: o.anticipation ?? true,
    });
    const out = (IN + (o.turn ?? 90) + 360) % 360;
    const n = pointFrom(W, out, o.outbound ?? 20);
    const s = pointFrom(W, IN + 180, 25);
    const e = pointFrom(n, out, 20);
    const legs: KLNFlightplanLeg[] = [vor('SSS', s.lat, s.lon), vor('WWW', W.lat, W.lon), vor('NNN', n.lat, n.lon), vor('OOO', e.lat, e.lon)]
        .map((wpt, i) => ({wpt, type: KLNLegType.USER, ...(i === 1 ? {fixType: o.fixType, flyOver: o.flyOver} : {})}));
    const fpl0 = plan(nav);
    legs.slice(0, o.last ? 2 : 4).forEach((leg, i) => fpl0.insertLeg(i, leg));
    nav.state.onCourse = o.onCourse ?? true;
    // The plan leg to WWW active whatever the position, where the nearest leg could be another
    const aw = nav.state.activeWaypoint;
    aw.activateFpl0();
    aw.getActiveLeg();
    aw['setActiveIdx'](1);
    aw['setFplData'](1);
    expect(active(nav)).toBe('WWW');
    return nav;
}

const plan = (nav: FakeNav) => (nav.state.activeWaypoint as unknown as {fpl0: Flightplan}).fpl0;
const active = (nav: FakeNav) => nav.state.activeWaypoint.getActiveWpt()!.icaoStruct.ident;
const turnPlan = (nav: FakeNav) => nav.state.activeWaypoint.turnPlan;
const alongNow = (nav: FakeNav) => -distanceNm(W, nav.gps.coords) * Math.cos((courseDeg(W, nav.gps.coords) - IN) * DEG);

/** Flies a second on the track of the GPS, then calculates */
function fly(nav: FakeNav): void {
    const pos = pointFrom(nav.gps.coords, nav.gps.trackTrue, nav.gps.groundspeed / 3600);
    nav.move(pos.lat, pos.lon);
    nav.tick();
}

/** Flies until `done`, at most `max` seconds; the along-track distance to go then */
function flyUntil(nav: FakeNav, done: () => boolean, max = 1200): number {
    for (let t = 0; t < max; t++) {
        fly(nav);
        if (done()) {
            return alongNow(nav);
        }
    }
    throw new Error('flyUntil: it never happened');
}

/** The lead of 90 degrees at 120 kt, 0.6365 NM (3 degrees a second), and the roll-in: 18.34 degrees at 5 a second, 0.122 NM */
const LEAD = 120 / 3600 / (3 * DEG);
const TURN_POINT = LEAD + Math.atan(120 / 362.1) / DEG / 5 * 120 / 3600;
const SECOND = 120 / 3600;

describe('the on-course state (#614)', () => {
    const after = (o: Setup) => {
        const nav = setup(o);
        nav.tick();
        return nav.state.onCourse;
    };

    it.each([
        // gained below 1 NM
        [0, 0, false, true], [0.98, 0, false, true], [-0.98, 0, false, true], [1.02, 0, false, false], [-1.02, 0, false, false],
        // kept below 5 NM
        [1.02, 0, true, true], [4.98, 0, true, true], [-4.98, 0, true, true], [5.02, 0, true, false], [-5.02, 0, true, false],
        // the track less than 60 degrees off, in both cases and to either side
        [0, 59.5, false, true], [0, -59.5, false, true], [0, 60.5, false, false], [0, -60.5, false, false],
        [3, 59.5, true, true], [3, 60.5, true, false], [3, -60.5, true, false], [0, 180, true, false],
    ])('%d NM right of the leg on a track %d degrees off it, %s before: %s', (right, off, before, expected) => {
        expect(after({along: 15, right, off, onCourse: before})).toBe(expected);
    });

    it('is worked out against the tangent of the circle in a turn, not against the leg', () => {
        const nav = setup({along: 3});
        flyUntil(nav, () => nav.state.activeWaypoint.ownTurnStarted);
        // 80 degrees into the turn on its circle: 80 off the leg, on the tangent
        const start = at(LEAD, 0);
        const center = pointFrom(start, IN + 90, LEAD);
        const pos = pointFrom(center, IN - 90 + 80, LEAD);
        nav.gps.trackTrue = IN + 80;
        nav.move(pos.lat, pos.lon);
        nav.tick();
        expect(nav.state.activeWaypoint.turnStack.length).toBeGreaterThan(0);
        nav.move(pos.lat, pos.lon);
        nav.tick();
        expect(nav.state.onCourse).toBe(true);
        nav.gps.trackTrue = IN; // on the leg's course there, 80 off the tangent
        nav.tick();
        expect(nav.state.onCourse).toBe(false);
    });

    it('is worked out at a right angle to the waypoint in a turn of no size', () => {
        for (const [turn, right] of [[90, -2], [-90, 2]]) {
            // 2 NM abeam on the outside: the tangent there is the leg's course; a mile on it has turned by 27 degrees
            const nav = setup({along: 0.05, right, turn, onCourse: false});
            flyUntil(nav, () => nav.state.activeWaypoint.ownTurnStarted, 5);
            nav.state.onCourse = true;
            nav.gps.trackTrue = (IN + (turn > 0 ? 55 : -55) + 360) % 360;
            nav.tick();
            expect(nav.state.onCourse, `turn ${turn}, 55 degrees`).toBe(true);
            nav.gps.trackTrue = (IN + (turn > 0 ? 65 : -65) + 360) % 360;
            nav.tick();
            expect(nav.state.onCourse, `turn ${turn}, 65 degrees`).toBe(false);
        }
    });

    it('is worked out in OBS mode against the OBS course', () => {
        const nav = setup({along: 15, right: 0.5, onCourse: false});
        nav.modeController.switchToEnrObsMode();
        nav.tick();
        expect(nav.modeController.isObsModeActive()).toBe(true);
        expect(nav.state.onCourse).toBe(true);
        nav.gps.trackTrue = IN + 90;
        nav.tick();
        expect(nav.state.onCourse).toBe(false);
    });

    it.each([true, false])('is kept at a standstill, where there is no track (%s)', before => {
        const nav = setup({along: 15, onCourse: before});
        nav.gps.groundspeed = 0;
        nav.gps.getTrackTrueRespectingGroundspeed = () => null;
        nav.tick();
        expect(nav.state.onCourse).toBe(before);
    });

    it('is kept while the navigation is flagged and in the self-test', () => {
        const nav = setup({along: 15, right: 3});
        nav.gps.isValid = () => false;
        nav.tick();
        expect(nav.state.onCourse).toBe(true);
        nav.gps.isValid = () => true;
        nav.state.isSelfTestActive = true;
        nav.tick();
        expect(nav.state.onCourse).toBe(true);
    });

    it('is worked out against the leg, not the circle, in the roll-in before a turn', () => {
        // 0.72 NM inside the turn, beyond the center of its circle, whose tangent runs backward there
        const nav = setup({along: 1, right: 0.72});
        flyUntil(nav, () => nav.state.activeWaypoint.ownTurnStarted);
        expect(nav.state.activeWaypoint.turnStack).toHaveLength(2);
        expect(nav.state.onCourse).toBe(true);
    });

    it('is worked out in the calculation of a leg change too, against the new leg', () => {
        const nav = setup({along: 0.5, flyOver: true});
        flyUntil(nav, () => {
            if (active(nav) === 'WWW') {
                expect(nav.state.onCourse).toBe(true);
            }
            return active(nav) === 'NNN';
        });
        expect(nav.state.onCourse).toBe(false); // 90 degrees off the new leg
    });

    it('is kept on the VOR of an arc, where the path has no course', () => {
        const nav = setup({along: 5});
        const circle = GeoCircle.createFromPoint(nav.gps.coords, UnitType.NMILE.convertTo(4.5, UnitType.GA_RADIAN));
        nav.state.xtkToActive = 4.5;
        nav.state.onCourse = false;
        nav.calculator['updateOnCourse'](circle);
        expect(nav.state.onCourse).toBe(false);
        nav.state.onCourse = true;
        nav.calculator['updateOnCourse'](circle);
        expect(nav.state.onCourse).toBe(true);
    });

    it('carries over a Direct To, an edit and a jump to less than 5 NM, and is off after a power-on', () => {
        const nav = setup({along: 15, right: 3});
        nav.tick();
        const here = nav.gps.coords;
        nav.state.activeWaypoint.directToFlightplanIndex(UserFacilityUtils.createFromLatLon(ICAO.value('U', 'XX', '', ''), here.lat, here.lon, true), 1);
        expect(nav.state.onCourse).toBe(true);
        const far = vor('FAR', 48, 9);
        plan(nav).insertLeg(4, {wpt: far as Facility, type: KLNLegType.USER});
        nav.tick();
        expect(nav.state.onCourse).toBe(true);
        const aside = pointFrom(nav.gps.coords, IN - 90, 1.5);
        nav.move(aside.lat, aside.lon);
        nav.tick();
        expect(Math.abs(nav.state.xtkToActive!)).toBeGreaterThan(1.3);
        expect(nav.state.onCourse).toBe(true);
        nav.state.resetForPowerOn();
        expect(nav.state.onCourse).toBe(false);
        expect(nav.state.turnPlanCheckPhase).toBe(0);
    });
});

describe('the lead of a turn follows the on-course state (#614)', () => {
    it('is decided at the first calculation of a leg with the state of the calculation before', () => {
        // 5.5 NM off, on course before: the lead at first, the state is lost at the end of that calculation
        const nav = setup({along: 15, right: 5.5});
        nav.tick();
        expect(turnPlan(nav)).toBe(TurnPlan.AT_LEAD);
        expect(nav.state.onCourse).toBe(false);

        const off = setup({along: 15, right: 0.5, onCourse: false});
        off.tick();
        expect(turnPlan(off)).toBe(TurnPlan.AT_ABEAM);
        expect(off.state.onCourse).toBe(true);
    });

    it.each([[true, 0.5], [false, 1.5]])('follows a change of the state at every tenth calculation (gained: %s)', (gained, right) => {
        const nav = setup({along: 15, right, onCourse: !gained, off: gained ? 0 : 70});
        const plans: (TurnPlan | null)[] = [];
        for (let i = 0; i < 12; i++) {
            nav.tick();
            plans.push(turnPlan(nav));
        }
        const [old, now] = gained ? [TurnPlan.AT_ABEAM, TurnPlan.AT_LEAD] : [TurnPlan.AT_LEAD, TurnPlan.AT_ABEAM];
        expect(plans).toEqual([...new Array(9).fill(old), now, now, now]);
    });

    it('counts the ten calculations on while the GPS is invalid (the design\'s call)', () => {
        const nav = setup({along: 15});
        nav.gps.isValid = () => false;
        for (let i = 0; i < 7; i++) {
            nav.tick();
        }
        expect(nav.state.turnPlanCheckPhase).toBe(7);
    });

    // The sequencing beyond the limit, on course, is one without a turn: the lead of the next leg is the state's on the leg before
    it('is decided at a sequencing with the state on the leg just flown', () => {
        const nav = setup({along: 0.8, right: -4.5});
        flyUntil(nav, () => active(nav) === 'NNN');
        expect(turnPlan(nav)).toBe(TurnPlan.AT_LEAD);
        expect(nav.state.onCourse).toBe(false); // 90 degrees off the new leg already
        nav.state.turnPlanCheckPhase = 1;
        nav.tick();
        expect(turnPlan(nav)).toBe(TurnPlan.AT_LEAD); // until the tenth calculation
        nav.state.turnPlanCheckPhase = 9;
        nav.tick();
        expect(turnPlan(nav)).toBe(TurnPlan.AT_ABEAM);
    });

    it('is decided so past a duplicated waypoint too', () => {
        const nav = setup({along: 0.5});
        plan(nav).insertLeg(2, {wpt: plan(nav).getLegs()[1].wpt, type: KLNLegType.USER});
        nav.state.onCourse = true;
        flyUntil(nav, () => active(nav) === 'NNN');
        expect(turnPlan(nav)).toBe(TurnPlan.AT_LEAD);
        expect(nav.state.onCourse).toBe(false);
    });

    it('does not follow the state in the turn onto the leg either', () => {
        const nav = setup({along: 1});
        flyUntil(nav, () => nav.state.activeWaypoint.ownTurnStarted);
        const past = pointFrom(W, IN + 90, 0.1);
        nav.move(past.lat, past.lon);
        nav.tick();
        expect(active(nav)).toBe('NNN');
        const before = turnPlan(nav);
        expect(before).toBe(TurnPlan.AT_LEAD);
        nav.gps.trackTrue = IN - 90;
        for (let i = 0; i < 12; i++) {
            nav.tick();
            expect(nav.state.activeWaypoint.turnStack.length).toBeGreaterThan(0);
        }
        expect(nav.state.onCourse).toBe(false);
        expect(turnPlan(nav)).toBe(before);
    });

    it('is none while turn anticipation is off, and comes back at a tenth calculation', () => {
        // On course, then off course with the setting off: switched on again just before the old turn point there is no turn at the lead
        const nav = setup({along: 5, right: -2});
        nav.tick();
        expect(turnPlan(nav)).toBe(TurnPlan.AT_LEAD);
        nav.calculator['turnAnticipation'].set(false);
        for (let i = 0; i < 10; i++) {
            nav.tick();
        }
        expect(nav.state.onCourse).toBe(true);
        expect(turnPlan(nav)).toBe(TurnPlan.AT_ABEAM);
        nav.calculator['turnAnticipation'].set(true);
        nav.state.turnPlanCheckPhase = 0;
        for (let i = 1; i <= 10; i++) {
            nav.tick();
            expect(turnPlan(nav)).toBe(i === 10 ? TurnPlan.AT_LEAD : TurnPlan.AT_ABEAM);
        }
    });

    it('is decided again at an edit of FPL 0, with the state carried over', () => {
        const nav = setup({along: 15, right: 0.5, onCourse: false});
        nav.tick();
        expect(turnPlan(nav)).toBe(TurnPlan.AT_ABEAM);
        plan(nav).insertLeg(4, {wpt: vor('FAR', 48, 9), type: KLNLegType.USER});
        nav.tick();
        expect(active(nav)).toBe('WWW');
        expect(turnPlan(nav)).toBe(TurnPlan.AT_LEAD);
    });

    // The flights of report-straight-turns.md, section 1.4, that separate the rule from the one it replaced. A turn of 90 degrees
    it.each<[string, Setup, boolean]>([
        ['parallel 3.5 NM outside, on course before', {along: 4, right: -3.5}, true],
        ['the same mirrored', {along: 4, right: 3.5, turn: -90}, true],
        ['60 kt, parallel 3.0 NM outside, on course before', {along: 4, right: -3, gs: 60}, true],
        ['parallel 1.5 NM outside, never on course', {along: 4, right: -1.5, onCourse: false}, false],
        ['parallel 0.9 NM outside, never on course', {along: 4, right: -0.9, onCourse: false}, true],
        ['239 kt, parallel 3.9 NM outside, on course before', {along: 6, right: -3.9, gs: 239}, true],
    ])('%s: a turn at the lead %s', (_name, o, lead) => {
        const nav = setup(o);
        const along = flyUntil(nav, () => nav.state.activeWaypoint.ownTurnStarted);
        const second = (o.gs ?? 120) / 3600;
        expect(nav.state.activeWaypoint.turnStack[0].abeamTurnSign === null).toBe(lead);
        if (lead) {
            // The lead of 90 degrees is the radius: 0.318 NM at 60 kt, 0.6365 at 120, 1.785 at 239; the roll-in on top
            const [l, bank] = o.gs === 60 ? [0.318, 9.4] : o.gs === 239 ? [1.785, 25] : [LEAD, 18.34];
            expect(along).toBeGreaterThan(l + bank / 5 * second - 0.01);
            expect(along).toBeLessThan(l + bank / 5 * second + second + 0.01);
        } else {
            expect(Math.abs(along)).toBeLessThan(second + 0.005);
        }
    });

    it.each([[70, false], [50, true]])('drifting from 1 NM outside on a track %d degrees off: a turn at the lead %s', (off, lead) => {
        // The flown pair: at 70 degrees the state goes at once, at 50 it stays
        const start = setup({along: off === 70 ? 0.95 : 2.0, right: -1, off: -off});
        const along = flyUntil(start, () => start.state.activeWaypoint.ownTurnStarted || active(start) !== 'WWW');
        expect(active(start)).toBe('WWW');
        expect(start.state.activeWaypoint.turnStack[0].abeamTurnSign === null).toBe(lead);
        expect(along > 0.6).toBe(lead);
    });

    it('is not changed while the turn is flown', () => {
        const nav = setup({along: 1, right: -0.5});
        flyUntil(nav, () => nav.state.activeWaypoint.ownTurnStarted);
        nav.gps.trackTrue = IN - 90; // away from the turn: the state is lost
        for (let i = 0; i < 25; i++) {
            fly(nav);
            expect(turnPlan(nav)).toBe(TurnPlan.AT_LEAD);
        }
        expect(nav.state.onCourse).toBe(false);
        expect(active(nav)).toBe('WWW');
    });

    it('is decided again once the turn onto the leg has ended', () => {
        // NNN is active from the bisector on, 0.5 NM of leg to go in the turn; the counter is held off its tenth calculation
        const nav = setup({along: 1});
        flyUntil(nav, () => nav.state.activeWaypoint.ownTurnStarted);
        const out = IN + 90;
        const past = (nm: number) => { const p = pointFrom(W, out, nm); nav.move(p.lat, p.lon); nav.gps.trackTrue = out; nav.state.turnPlanCheckPhase = 1; nav.tick(); };
        past(0.1);
        expect(active(nav)).toBe('NNN');
        expect(nav.state.activeWaypoint.turnStack.length).toBeGreaterThan(0);
        nav.state.onCourse = false;
        nav.state.activeWaypoint.turnPlan = TurnPlan.AT_LEAD;
        past(LEAD + 0.1);
        expect(nav.state.activeWaypoint.turnStack).toEqual([]);
        expect(turnPlan(nav)).toBe(TurnPlan.AT_ABEAM);
    });
});

describe('the limit of the cross track in a turn (#614)', () => {
    const inApproach = (nav: FakeNav, mode: NavMode) => { nav.state.navmode = mode; return nav; };
    // Without a mode controller, which would leave the approach mode again: there is no approach in the plan
    const tick = (nav: FakeNav) => nav.calculator.tick();

    /** Flies parallel to the leg until WWW is no longer active: whether a turn was started, where it changed, where the alert began */
    function pass(nav: FakeNav) {
        let alert: number | null = null;
        let turned = false;
        for (let t = 0; t < 600; t++) {
            const pos = pointFrom(nav.gps.coords, nav.gps.trackTrue, nav.gps.groundspeed / 3600);
            nav.move(pos.lat, pos.lon);
            tick(nav);
            if (active(nav) !== 'WWW') {
                return {changed: alongNow(nav), turned, alert, stack: nav.state.activeWaypoint.turnStack.length};
            }
            turned ||= nav.state.activeWaypoint.ownTurnStarted;
            alert ??= nav.state.waypointAlert ? alongNow(nav) : null;
        }
        throw new Error('WWW is never sequenced');
    }

    it('above 4.0 NM on course the waypoint changes at the lead, without a turn and without a roll-in (flown at 4.5 NM)', () => {
        const {changed, turned, alert, stack} = pass(setup({along: 4, right: -4.5}));
        expect(turned).toBe(false);
        expect(stack).toBe(0);
        expect(changed).toBeGreaterThan(LEAD - 0.005);
        expect(changed).toBeLessThan(LEAD + SECOND + 0.005);
        // 36 s and a third of 18.34 degrees of bank, 42.1 s
        expect(alert!).toBeGreaterThan(LEAD + 41.1 * SECOND - 0.01);
        expect(alert!).toBeLessThan(LEAD + 42.2 * SECOND + 0.01);
    });

    it('above 4.0 NM off course the waypoint changes at the abeam line, with an alert of 36 s', () => {
        const {changed, turned, alert, stack} = pass(setup({along: 4, right: -6, onCourse: false}));
        expect(turned).toBe(false);
        expect(stack).toBe(0);
        expect(Math.abs(changed)).toBeLessThan(SECOND + 0.005);
        expect(alert!).toBeGreaterThan(35 * SECOND - 0.01);
        expect(alert!).toBeLessThan(36 * SECOND + 0.01);
    });

    it('the leg change at the limit switches the DTK in the same calculation and counts as one', () => {
        const nav = setup({along: 1.0, right: -4.5});
        flyUntil(nav, () => active(nav) === 'NNN');
        expect(nav.state.desiredTrack!).toBeCloseTo(IN + 90, 0);
        expect(nav.state.legChangeDtkDelta!).toBeCloseTo(90, 0);
    });

    it.each([
        [NavMode.ARM_LEG, 0.9, true], [NavMode.ARM_LEG, 1.1, false], [NavMode.APR_LEG, 0.9, true], [NavMode.APR_LEG, 1.1, false],
        [NavMode.ENR_LEG, 1.1, true], [NavMode.ENR_LEG, 3.9, true], [NavMode.ENR_LEG, 4.1, false],
    ])('mode %d, %d NM outside, on course: a turn %s', (mode, outside, expected) => {
        const {turned, alert} = pass(inApproach(setup({along: 4, right: -outside}), mode));
        expect(turned).toBe(expected);
        // 21.1 s before the turn point, or 42.1 s before the lead
        const [from, seconds] = expected ? [TURN_POINT, 21.1] : [LEAD, 42.1];
        expect(Math.abs((alert! - from) / SECOND - seconds)).toBeLessThan(1.3);
    });

    it.each([[NavMode.ENR_LEG, 4.0], [NavMode.APR_LEG, 1.0], [NavMode.ARM_LEG, 1.0]])('mode %d: a turn ends in the calculation after its XTK exceeds %d NM', (mode, limit) => {
        const nav = inApproach(setup({along: 1}), mode);
        for (let t = 0; t < 30 && !nav.state.activeWaypoint.ownTurnStarted; t++) {
            const pos = pointFrom(nav.gps.coords, IN, SECOND);
            nav.move(pos.lat, pos.lon);
            tick(nav);
        }
        // Beside the start of the circle on the outside, so that the XTK is the distance from the leg
        for (const [outside, ident] of [[limit - 0.05, 'WWW'], [limit + 0.05, 'WWW'], [limit + 0.05, 'NNN']] as const) {
            const pos = at(LEAD, -outside);
            nav.move(pos.lat, pos.lon);
            tick(nav);
            expect(active(nav), `${outside} NM`).toBe(ident);
            expect(nav.state.activeWaypoint.turnStack.length > 0).toBe(ident === 'WWW');
        }
        expect(nav.state.desiredTrack!).toBeCloseTo(IN + 90, 0);
        expect(nav.state.legChangeDtkDelta).toBeNull(); // The DTK switched at the turn's start
    });

    it('drops what is left of a turn after its waypoint has changed, and keeps the next one active', () => {
        const nav = setup({along: 1});
        flyUntil(nav, () => nav.state.activeWaypoint.ownTurnStarted);
        const past = pointFrom(W, IN + 90, 0.1);
        nav.move(past.lat, past.lon);
        nav.tick();
        expect(active(nav)).toBe('NNN');
        expect(nav.state.activeWaypoint.turnStack.length).toBeGreaterThan(0);
        const far = pointFrom(past, IN, 4.5);
        nav.move(far.lat, far.lon);
        nav.tick();
        nav.tick();
        expect(nav.state.activeWaypoint.turnStack).toEqual([]);
        expect(active(nav)).toBe('NNN');
        expect(nav.state.waypointAlert).toBe(false);
    });

    it('decides the lead again where the limit ends the turn onto the leg', () => {
        const nav = setup({along: 1});
        flyUntil(nav, () => nav.state.activeWaypoint.ownTurnStarted);
        const past = pointFrom(W, IN + 90, 0.1);
        nav.move(past.lat, past.lon);
        nav.tick();
        expect(turnPlan(nav)).toBe(TurnPlan.AT_LEAD);
        const far = pointFrom(past, IN, 5.5);
        nav.move(far.lat, far.lon);
        nav.state.turnPlanCheckPhase = 1;
        nav.tick();
        expect(nav.state.onCourse).toBe(false);
        expect(turnPlan(nav)).toBe(TurnPlan.AT_LEAD);
        nav.tick();
        expect(nav.state.activeWaypoint.turnStack).toEqual([]);
        expect(turnPlan(nav)).toBe(TurnPlan.AT_ABEAM);
    });

    it.each([[NavMode.ARM_LEG, true], [NavMode.APR_LEG, true], [NavMode.ENR_LEG, false], [NavMode.ARM_OBS, false]])('mode %d: 20 s before the last waypoint, 2 NM beside the leg, an alert %s', (mode, alert) => {
        const nav = inApproach(setup({along: 20 * SECOND, right: 2, last: true}), NavMode.ENR_LEG);
        if (mode === NavMode.ARM_OBS) {
            nav.modeController.switchToEnrObsMode();
        }
        inApproach(nav, mode);
        tick(nav);
        expect(active(nav)).toBe('WWW');
        expect(nav.state.waypointAlert).toBe(alert);
    });

    it.each([false, true])('ends a turn when turn anticipation is switched off in it (after the waypoint changed: %s)', later => {
        const nav = setup({along: 1});
        flyUntil(nav, () => nav.state.activeWaypoint.ownTurnStarted);
        if (later) {
            const past = pointFrom(W, IN + 90, 0.1);
            nav.move(past.lat, past.lon);
            nav.tick();
        }
        expect(active(nav)).toBe(later ? 'NNN' : 'WWW');
        nav.calculator['turnAnticipation'].set(false);
        nav.tick();
        expect(active(nav)).toBe('NNN');
        expect(nav.state.activeWaypoint.turnStack).toEqual([]);
        expect(nav.state.waypointAlert).toBe(false);
    });

    it('starts no turn and changes no waypoint at the MAP', () => {
        const nav = setup({along: 1, right: -4.5, fixType: KLNFixType.MAP});
        for (let t = 0; t < 90; t++) {
            fly(nav);
        }
        expect(active(nav)).toBe('WWW');
        expect(nav.state.waypointAlert).toBe(false);
    });
});

// The KLN 89 trainer, 2026-12-26 (report-straight-turns.md, section 2): no lead at 48 and 49.5 kt, a normal turn at 50.5 and 52 kt;
// the program compares "above 50 kt"
describe('no lead at 50 kt and below (#611)', () => {
    it.each([[48, false], [49.5, false], [50, false], [50.5, true], [52, true]])('at %d kt on course: a turn at the lead %s', (gs, lead) => {
        const nav = setup({along: 0.7, gs});
        const along = flyUntil(nav, () => nav.state.activeWaypoint.turnStack.length > 0);
        // The roll-in and the circle, or the turn of no size alone
        expect(nav.state.activeWaypoint.turnStack).toHaveLength(lead ? 2 : 1);
        expect(active(nav)).toBe(lead ? 'WWW' : 'NNN');
        // The lead of 90 degrees at 50.5 kt is 0.268 NM and the roll-in 0.022 NM. Without one the turn starts at the waypoint
        if (lead) {
            expect(along).toBeGreaterThan(0.28);
        } else {
            expect(Math.abs(along)).toBeLessThan(gs / 3600 + 0.002);
        }
    });

    it('alerts 15 s before the waypoint', () => {
        const alertAt = (seconds: number) => {
            const nav = setup({along: seconds * 48 / 3600, gs: 48});
            nav.tick();
            return nav.state.waypointAlert;
        };
        expect(alertAt(14.5)).toBe(true);
        expect(alertAt(15.5)).toBe(false);
    });

    it.each([[120, 45, TurnPlan.AT_ABEAM], [45, 120, TurnPlan.AT_LEAD]])('from %d to %d kt: the lead changes at the tenth calculation', (before, after, expected) => {
        const nav = setup({along: 5, gs: before});
        nav.tick();
        nav.gps.groundspeed = after;
        const plans: (TurnPlan | null)[] = [];
        for (let i = 2; i <= 10; i++) {
            nav.tick();
            plans.push(turnPlan(nav));
        }
        expect(plans.slice(0, 8).every(p => p !== expected)).toBe(true);
        expect(plans[8]).toBe(expected);
    });

    // No hysteresis: 52 to 48 kt loses the lead, and 48 to 52 kt gains it
    it.each([[52, 48, TurnPlan.AT_ABEAM], [48, 52, TurnPlan.AT_LEAD]])('has no hysteresis: from %d to %d kt', (before, after, expected) => {
        const nav = setup({along: 5, gs: before});
        nav.tick();
        expect(turnPlan(nav)).not.toBe(expected);
        nav.gps.groundspeed = after;
        for (let i = 0; i < 10; i++) {
            nav.tick();
        }
        expect(turnPlan(nav)).toBe(expected);
    });

    it('compares the ground speed, not its component along the leg (the design\'s call)', () => {
        const nav = setup({along: 5, gs: 60, off: 40}); // 46 kt along the leg
        nav.tick();
        expect(turnPlan(nav)).toBe(TurnPlan.AT_LEAD);
    });

    it('starts the turn at the lead when the aircraft slows down after the last tenth calculation before it', () => {
        // The lead of 90 degrees at 49 kt is 0.260 NM, the roll-in 0.021 NM
        const nav = setup({along: 0.33, gs: 52});
        nav.tick();
        nav.gps.groundspeed = 49;
        const along = flyUntil(nav, () => nav.state.activeWaypoint.turnStack.length > 0, 8);
        expect(active(nav)).toBe('WWW');
        expect(along).toBeGreaterThan(0.27);
    });

    it('a started turn is flown to its end at 45 kt, with the alert', () => {
        const nav = setup({along: 1});
        flyUntil(nav, () => nav.state.activeWaypoint.ownTurnStarted);
        const circle = nav.state.activeWaypoint.turnStack[0];
        nav.gps.groundspeed = 45;
        // To the start of the circle, then around it: 45 kt on a radius of LEAD are 1.125 degrees a second
        flyUntil(nav, () => alongNow(nav) <= LEAD);
        const rate = 45 / 3600 / LEAD / DEG;
        let changedAt: number | null = null;
        let turned = 0;
        while (nav.state.activeWaypoint.turnStack.length > 0) {
            expect(nav.state.activeWaypoint.turnStack[0]).toBe(circle);
            expect(nav.state.waypointAlert).toBe(true);
            turned = Math.min(turned + rate, 90);
            expect(turned).toBeGreaterThan(0);
            nav.gps.trackTrue = IN + turned - rate / 2;
            fly(nav);
            if (changedAt === null && active(nav) === 'NNN') {
                changedAt = turned;
            }
        }
        // The waypoint changes in the middle of the turn, and the turn ends after 90 degrees
        expect(Math.abs(changedAt! - 45)).toBeLessThan(2.5);
        expect(turned).toBeGreaterThan(86);
        expect(nav.state.waypointAlert).toBe(false);
    });

    // KLN 89 trainer: the arrow flashes until the next leg is taken, once the aircraft is past the waypoint on it. The program has no
    // tolerance there. An aircraft that turns at 3 degrees a second from the waypoint on flies back along a next leg 120 or 150
    // degrees away at first: a circle of radius r passes abeam of the waypoint again after twice the angle over 90
    it.each([[120, 20], [150, 40]])('keeps the alert of a sharp turn on until the aircraft is past the waypoint on the next leg: %d degrees, %d s', (turn, seconds) => {
        const nav = setup({along: 0.1, gs: 48, turn});
        flyUntil(nav, () => active(nav) === 'NNN');
        let t = 0;
        while (nav.state.waypointAlert) {
            nav.gps.trackTrue = IN + Math.min(++t * 3, turn);
            fly(nav);
            expect(t).toBeLessThan(120);
        }
        expect(Math.abs(t - seconds)).toBeLessThan(2.5);
    });
});

// The KLN 89 trainer, 2026-12-26 (report-on-course.md, section 6; 2026-11-30 too): the cross track of a turn of no size stays the
// distance to the waypoint until the turn ends, abeam of the waypoint on the next leg, although the next waypoint is active
describe('the cross track of an abeam turn after its waypoint has changed (#624)', () => {
    /** The flown pass: 118 kt, 2 NM on the outside of 90 degrees, never on course, halfway between the courses from the abeam line on */
    function passOutside(turn: number): FakeNav {
        const nav = setup({along: 0.5, right: turn > 0 ? -2 : 2, turn, gs: 118, onCourse: false});
        flyUntil(nav, () => nav.state.activeWaypoint.ownTurnStarted);
        nav.gps.trackTrue = (IN + turn / 2 + 360) % 360;
        return nav;
    }

    it.each([90, -90])('is the distance to the waypoint up to the end of the turn, a turn of %d degrees', turn => {
        const nav = passOutside(turn);
        const out = IN + turn;
        /** Right of the leg to NNN and past WWW along it */
        const onNext = () => {
            const [nm, angle] = [distanceNm(W, nav.gps.coords), (courseDeg(W, nav.gps.coords) - out) * DEG];
            return {xtk: nm * Math.sin(angle), past: nm * Math.cos(angle)};
        };
        let atChange: number | null = null;
        for (let t = 0; nav.state.activeWaypoint.turnStack.length > 0; t++) {
            expect(t).toBeLessThan(150);
            const dist = distanceNm(W, nav.gps.coords);
            expect(Math.abs(nav.state.xtkToActive! + Math.sign(turn) * dist)).toBeLessThan(0.005);
            expect(Math.abs((nav.state.desiredTrack! - out + 540) % 360 - 180)).toBeLessThan(0.5);
            expect(nav.state.waypointAlert).toBe(true);
            if (active(nav) === 'NNN' && atChange === null) {
                atChange = dist;
                // The trainer: 1.43 NM where the cross track to the next leg is 1.04
                expect(dist).toBeCloseTo(1.41, 1);
                expect(Math.abs(onNext().xtk)).toBeLessThan(1.1);
            }
            fly(nav);
        }
        expect(atChange).not.toBeNull();
        // It ends abeam of WWW on the next leg, where both are the same: 2.0 NM
        expect(active(nav)).toBe('NNN');
        expect(Math.abs(onNext().past)).toBeLessThan(0.07);
        expect(Math.abs(nav.state.xtkToActive!)).toBeCloseTo(2.0, 1);
        expect(nav.state.waypointAlert).toBe(false);
    });

    // On the inside the bisector comes before the abeam line. With both in one calculation there is no turn of no size, whose cross track
    // counts from the outside: the XTK goes on as the one of the leg
    it.each([[0, 2, 120], [2, 2, 480], [3, 2, 480], [-2, -2, 480], [-3, -2, 480]])('does not jump to the other side on the inside of a turn of %d degrees, %d NM right, %d kt', (turn, right, gs) => {
        // The last calculation before the waypoint lies 0.05 NM before the abeam line, short of the bisector, and the next one past both
        const nav = setup({along: 0.05 + 10 * gs / 3600, right, turn, gs, onCourse: false});
        let changed = 0;
        for (let t = 0; t < 90 && changed < 5; t++) {
            fly(nav);
            expect(Math.abs(nav.state.xtkToActive! - right), `calculation ${t}`).toBeLessThan(0.05);
            expect(nav.state.activeWaypoint.turnStack).toEqual([]);
            changed += active(nav) === 'NNN' ? 1 : 0;
        }
        expect(changed).toBe(5);
    });

    it('is kept until the waypoint has changed, also past the abeam line on the next leg', () => {
        const nav = setup({along: 0.05, right: -2, onCourse: false});
        flyUntil(nav, () => nav.state.activeWaypoint.ownTurnStarted);
        const turn = nav.state.activeWaypoint.turnStack[0];
        // 0.5 NM past WWW on the course of the next leg, but 1 NM before it on the leg: before the bisector
        const pos = pointFrom(at(1, 0), IN + 90, 0.5);
        nav.move(pos.lat, pos.lon);
        nav.tick();
        expect(active(nav)).toBe('WWW');
        expect(nav.state.activeWaypoint.turnStack).toEqual([turn]);
        expect(nav.state.xtkToActive!).toBeCloseTo(-Math.hypot(1, 0.5), 2);
    });

    it('is kept with the turn through an edit of FPL 0 in front', () => {
        const nav = passOutside(90);
        flyUntil(nav, () => active(nav) === 'NNN');
        fly(nav);
        const turn = nav.state.activeWaypoint.turnStack[0];
        plan(nav).deleteLeg(0);
        nav.tick();
        expect(active(nav)).toBe('NNN');
        expect(nav.state.activeWaypoint.turnStack).toEqual([turn]);
        expect(Math.abs(nav.state.xtkToActive! + distanceNm(W, nav.gps.coords))).toBeLessThan(0.005);
    });
});

// The KLN 89 trainer, 2026-12-26 (report-on-course.md, section 1): in a turn the unit does not look at the next waypoint
describe('the next bisector while the turn onto the leg is flown (#621)', () => {
    /** The last leg of the plan replaced: 120 degrees left at NNN, 4 NM past WWW, whose bisector 2.5 NM left of the leg lies 4.3 NM before NNN */
    function withSharpLeftAtNnn(nav: FakeNav): FakeNav {
        const o = pointFrom(plan(nav).getLegs()[2].wpt, IN + 90 - 120, 20);
        plan(nav).deleteLeg(3);
        plan(nav).insertLeg(3, {wpt: vor('PPP', o.lat, o.lon), type: KLNLegType.USER});
        return nav;
    }

    /** The aircraft `past` WWW along the leg to NNN and 2.5 NM left of it */
    function placeLeft(nav: FakeNav, past: number, track = IN + 90): void {
        const p = pointFrom(pointFrom(W, IN + 90, past), IN, 2.5);
        nav.move(p.lat, p.lon);
        nav.gps.trackTrue = (track + 360) % 360;
        nav.tick();
    }

    it('does not count before a turn of no size has run out either', () => {
        const nav = withSharpLeftAtNnn(setup({along: 0.05, right: -2, onCourse: false, outbound: 4}));
        flyUntil(nav, () => nav.state.activeWaypoint.ownTurnStarted);
        nav.gps.trackTrue = IN + 45;
        flyUntil(nav, () => active(nav) !== 'WWW');
        expect(active(nav)).toBe('NNN');
        placeLeft(nav, -0.2);
        placeLeft(nav, -0.1);
        expect(active(nav)).toBe('NNN');
        expect(nav.state.activeWaypoint.turnStack).toHaveLength(1);
        placeLeft(nav, 0.01);
        expect(active(nav)).toBe('PPP');
    });

    it('counts at once when the waypoint\'s own turn replaces the one onto the leg', () => {
        const nav = withSharpLeftAtNnn(setup({along: 1, outbound: 4}));
        flyUntil(nav, () => nav.state.activeWaypoint.ownTurnStarted);
        const mid = pointFrom(W, IN + 90, 0.1);
        nav.move(mid.lat, mid.lon);
        nav.tick();
        expect(active(nav)).toBe('NNN');
        // Inside the turn point of NNN, 0.9 NM before it, and past its bisector. On a track 100 degrees off the leg the turn at WWW has not ended
        placeLeft(nav, 2.0, IN - 10);
        expect(active(nav)).toBe('NNN');
        expect(nav.state.activeWaypoint.turnStack.length).toBeGreaterThan(0);
        placeLeft(nav, 3.1, IN - 10);
        expect(active(nav)).toBe('PPP');
        expect(nav.state.activeWaypoint.turnStack.length).toBeGreaterThan(0); // the turn at NNN
        expect(nav.state.desiredTrack!).toBeCloseTo((IN - 30 + 360) % 360, 0);
    });

    it('does not count before that turn has ended', () => {
        // 90 degrees right at WWW, and at NNN, 4 NM on, 120 degrees left. The aircraft is 2.5 NM left of the leg to NNN, the inside of
        // the turn there and past its bisector, which lies 2.5 / tan 30 = 4.3 NM before NNN. The turn at WWW ends LEAD past WWW
        const nav = setup({along: 1, outbound: 4});
        const last = plan(nav).getLegs()[2].wpt;
        const o = pointFrom(last, IN + 90 - 120, 20);
        plan(nav).deleteLeg(3);
        plan(nav).insertLeg(3, {wpt: vor('PPP', o.lat, o.lon), type: KLNLegType.USER});
        flyUntil(nav, () => nav.state.activeWaypoint.ownTurnStarted);
        const place = (past: number) => {
            const p = pointFrom(pointFrom(W, IN + 90, past), IN, 2.5);
            nav.move(p.lat, p.lon);
            nav.gps.trackTrue = IN + 90;
            nav.tick();
        };
        const mid = pointFrom(W, IN + 90, 0.1);
        nav.move(mid.lat, mid.lon);
        nav.tick();
        expect(active(nav)).toBe('NNN');
        for (const past of [0.2, 0.4, LEAD - 0.1]) {
            place(past);
            expect(active(nav), `${past} NM past WWW`).toBe('NNN');
            expect(nav.state.activeWaypoint.turnStack.length).toBeGreaterThan(0);
        }
        place(LEAD + 0.05);
        expect(active(nav)).toBe('PPP');
        expect(nav.state.activeWaypoint.turnStack).toEqual([]);
    });
});

// The KLN 89 trainer, 2026-12-26 (report-straight-turns.md, section 4, and report-on-course.md): without turn anticipation the bisector
// sequences as well as the abeam line, but not at a fly-over and a turn of more than 175 degrees
describe('the bisector without turn anticipation (#616)', () => {
    /** Flies parallel to the leg until the waypoint changes: the distance to go then */
    const changesAt = (o: Partial<Setup>) => {
        const nav = setup({along: 3, anticipation: false, ...o});
        const along = flyUntil(nav, () => {
            expect(nav.state.activeWaypoint.turnStack).toEqual([]);
            return active(nav) !== 'WWW';
        });
        expect(active(nav)).toBe('NNN');
        expect(nav.state.desiredTrack!).toBeCloseTo((IN + (o.turn ?? 90) + 360) % 360, 0);
        return along;
    };

    it.each<[string, Partial<Setup>, number]>([
        ['1.5 NM inside a right turn of 90 degrees', {right: 1.5}, 1.5],
        ['1.5 NM inside a left turn of 90 degrees', {right: -1.5, turn: -90}, 1.5],
        ['1.5 NM inside a turn of 60 degrees', {right: 1.5, turn: 60}, 1.5 * Math.tan(30 * DEG)],
        ['1.5 NM inside, on course or not', {right: 1.5, onCourse: false}, 1.5],
        ['5 NM inside a turn of 30 degrees', {right: 5, turn: 30}, 5 * Math.tan(15 * DEG)],
        ['1.5 NM outside', {right: -1.5}, 0],
        ['on course', {}, 0],
        ['a fly-over, 1.5 NM inside', {right: 1.5, flyOver: true}, 0],
        ['a turn of 176 degrees, 0.5 NM inside', {right: 0.5, turn: 176}, 0],
        ['a fly-over with turn anticipation, 1.5 NM inside', {right: 1.5, flyOver: true, anticipation: true}, 0],
    ])('%s', (_name, o, expected) => {
        const along = changesAt(o);
        expect(along).toBeLessThan(expected + 0.005);
        expect(along).toBeGreaterThan(expected - SECOND - 0.005);
    });

    it('counts the abeam line alone on a Direct To (KLN 89 trainer, 2026-12-26)', () => {
        const nav = setup({along: 3, anticipation: false});
        const here = nav.gps.coords;
        nav.state.activeWaypoint.directToFlightplanIndex(UserFacilityUtils.createFromLatLon(ICAO.value('U', 'XX', '', ''), here.lat, here.lon, true), 1);
        nav.tick();
        const beside = at(2.5, 1.5);
        nav.move(beside.lat, beside.lon);
        const along = flyUntil(nav, () => active(nav) !== 'WWW');
        expect(Math.abs(along)).toBeLessThan(SECOND + 0.005);
    });

    it('marks the leg change at the bisector, for the course message (KLN 90B 4-8, B-1)', () => {
        const nav = setup({along: 2, right: 1.5, anticipation: false});
        flyUntil(nav, () => active(nav) !== 'WWW');
        expect(nav.state.legChangeDtkDelta!).toBeCloseTo(90, 0);
        fly(nav);
        expect(nav.state.legChangeDtkDelta).toBeNull();
    });

    it('does not sequence the MAP', () => {
        const nav = setup({along: 3, right: 1.5, anticipation: false, fixType: KLNFixType.MAP});
        for (let t = 0; t < 150; t++) {
            fly(nav);
        }
        expect(active(nav)).toBe('WWW');
    });
});

// The KLN 89 trainer, 2026-12-26 (report-on-course.md, section 3): the alert counts the closure along the leg to the abeam line, so it is as
// long 2 NM beside the leg as on it, in OBS mode along the OBS course
describe('the alert of a waypoint without an anticipated turn counts along the leg (#622)', () => {
    /** The seconds before the abeam line at which the alert is first on, flown parallel to the leg, and whether it is off past the line */
    function alertBefore(o: Partial<Setup>, obs = false): { seconds: number, past: boolean } {
        const nav = setup({along: 2, ...o});
        if (obs) {
            nav.modeController.switchToEnrObsMode();
        }
        const along = flyUntil(nav, () => nav.state.waypointAlert);
        expect(active(nav)).toBe('WWW');
        flyUntil(nav, () => alongNow(nav) < -0.02);
        const closure = Math.cos((o.off ?? 0) * DEG) * SECOND;
        return {seconds: along / closure, past: nav.state.waypointAlert};
    }

    it.each<[string, Partial<Setup>, number, boolean]>([
        ['a fly-over on the leg', {flyOver: true}, 36, false],
        ['a fly-over, 1 NM beside', {flyOver: true, right: 1}, 36, false],
        ['a fly-over, 2 NM beside', {flyOver: true, right: -2}, 36, false],
        ['a turn of 176 degrees, 2 NM beside', {turn: 176, right: -2}, 36, false],
        ['no anticipation, 2 NM outside', {anticipation: false, right: -2}, 36, false],
        ['the last waypoint, 2 NM beside', {last: true, right: 2}, 15, false],
        ['the last waypoint, 4.5 NM beside', {last: true, right: 4.5}, 36, false],
        ['the last waypoint, 8 NM beside', {last: true, right: -8}, 36, false],
        ['the last waypoint, on a track 40 degrees off', {last: true, right: 1, off: -40}, 15, false],
        ['OBS mode, on the course', {}, 15, true],
        ['OBS mode, 1 NM beside', {right: 1}, 15, true],
        ['OBS mode, 2 NM beside', {right: -2}, 15, true],
        ['OBS mode without anticipation, 2 NM beside', {right: 2, anticipation: false}, 36, true],
        ['OBS mode, 4.5 NM beside (read, not flown)', {right: 4.5}, 36, true],
    ])('%s', (_name, o, expected, obs) => {
        const {seconds, past} = alertBefore(o, obs);
        expect(seconds).toBeLessThan(expected + 0.1);
        expect(seconds).toBeGreaterThan(expected - 1.1);
        expect(past).toBe(false);
    });

    it('counts along the line of a Direct To to a waypoint outside the plan too', () => {
        const nav = setup({along: 4});
        const here = nav.gps.coords;
        // The point of WWW under another ident, so that no plan leg matches
        nav.state.activeWaypoint.directTo(UserFacilityUtils.createFromLatLon(ICAO.value('U', 'XX', '', ''), here.lat, here.lon, true), vor('OFF', W.lat, W.lon));
        nav.tick();
        expect(nav.state.activeWaypoint.getActiveFplIdx()).toBe(-1);
        const beside = at(2, 1.5);
        nav.move(beside.lat, beside.lon);
        const along = flyUntil(nav, () => nav.state.waypointAlert);
        expect(along / SECOND).toBeLessThan(15.1);
        expect(along / SECOND).toBeGreaterThan(13.9);
    });

    // #426: the waypoint is reached, not passed, with the aircraft exactly on it, where the along-track distance comes out up to 0.0001 NM off
    it('is on exactly on the last waypoint, and off 0.005 NM past it', () => {
        for (let course = 0; course < 360; course += 15) {
            const nav = setup({along: 1, last: true});
            nav.state.activeWaypoint.directTo(vor('FRM', pointFrom(W, course + 180, 30).lat, pointFrom(W, course + 180, 30).lon), vor('OFF', W.lat, W.lon));
            nav.gps.trackTrue = course;
            nav.move(W.lat, W.lon);
            nav.tick();
            expect(nav.state.waypointAlert, `course ${course}`).toBe(true);
            const past = pointFrom(W, course, 0.005);
            nav.move(past.lat, past.lon);
            nav.tick();
            expect(nav.state.waypointAlert, `course ${course}, past it`).toBe(false);
        }
    });

    it('gives none while the aircraft flies away from the waypoint, or stands still', () => {
        for (const o of [{off: 180}, {off: 100}]) {
            const nav = setup({along: 0.3, last: true, ...o});
            nav.tick();
            expect(nav.state.waypointAlert).toBe(false);
        }
        const still = setup({along: 0.3, last: true, gs: 0});
        still.tick();
        expect(still.state.waypointAlert).toBe(false);
    });
});

// The KLN 89 trainer, 2026-12-28 (docs/kln89-trainer-record.md): in the first calculation of every leg the alert is off, also where the one of
// its waypoint is already due. Flown on legs of 1 NM with turns of 0, 5 and 30 degrees
describe('the waypoint alert pauses in the first calculation of a leg (#623)', () => {
    interface Calculation {
        active: string;
        /** A turn is on the stack */
        turning: boolean;
        alert: boolean;
    }

    /**
     * Flies SSS, 10 NM, AAA, `leg` NM, BBB, `leg` NM, CCC, 20 NM, DDD along the path of the unit, with turns of `turn` degrees right and left
     * in turn, from 7 NM after SSS and `late` seconds: every calculation from the first alert until CCC is passed
     */
    function flyShortLegs(o: {turn: number, gs: number, late: number, leg?: number, anticipation?: boolean, flyOver?: boolean}): Calculation[] {
        coreSimEnv().magvar = () => 0;
        const points: LatLon[] = [W];
        [10, o.leg ?? 1, o.leg ?? 1, 20].forEach((nm, i) => points.push(pointFrom(points[i], 90 + (i % 2 === 1 ? o.turn : 0), nm)));
        const nav = fakeNav({...pointFrom(W, 90, 7 + o.late * o.gs / 3600), groundspeed: o.gs, trackTrue: 90, turnAnticipation: o.anticipation ?? true});
        points.forEach((p, i) => plan(nav).insertLeg(i, {
            wpt: vor(['SSS', 'AAA', 'BBB', 'CCC', 'DDD'][i], p.lat, p.lon), type: KLNLegType.USER, flyOver: o.flyOver === true && i > 0 && i < 4,
        }));
        nav.state.onCourse = true;
        const log: Calculation[] = [];
        for (let t = 0; t < 300; t++) {
            nav.tick();
            const turning = nav.state.activeWaypoint.turnStack.length > 0;
            if (log.length > 0 || nav.state.waypointAlert) {
                log.push({active: active(nav), turning, alert: nav.state.waypointAlert});
            }
            if (active(nav) === 'DDD' && !turning) {
                return log;
            }
            const path = nav.state.steeringPath!;
            nav.gps.trackTrue = path.bearingAt(path.closest(nav.gps.coords, new Float64Array(3)));
            const pos = pointFrom(nav.gps.coords, nav.gps.trackTrue, o.gs / 3600);
            nav.move(pos.lat, pos.lon);
        }
        throw new Error('flyShortLegs: CCC was never passed');
    }

    // The fraction of a second moves the calculations against the waypoints
    const LATE = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];

    it.each<[string, {turn: number, gs: number, leg?: number, anticipation?: boolean, flyOver?: boolean}]>([
        ['straight ahead, 239 kt', {turn: 0, gs: 239}],
        ['straight ahead, 119 kt, 0.5 NM', {turn: 0, gs: 119, leg: 0.5}],
        ['a turn of 1 degree', {turn: 1, gs: 239}],
        ['a turn of 5 degrees', {turn: 5, gs: 239}],
        ['fly-overs', {turn: 0, gs: 239, flyOver: true}],
        ['no anticipation, straight ahead', {turn: 0, gs: 239, anticipation: false}],
        ['no anticipation, straight ahead, 119 kt', {turn: 0, gs: 119, anticipation: false}],
        ['no anticipation, turns of 30 degrees', {turn: 30, gs: 239, anticipation: false}],
    ])('for one calculation on each leg: %s', (_name, o) => {
        for (const late of LATE) {
            const log = flyShortLegs({...o, late});
            for (const wpt of ['BBB', 'CCC']) {
                const start = log.findIndex(c => c.active === wpt && !c.turning);
                expect(log.map((c, i) => c.active === wpt && !c.alert ? i : -1).filter(i => i >= 0), `${wpt}, ${late} s late`).toEqual([start]);
            }
            expect(log.filter(c => c.active === 'AAA' && !c.alert), `AAA, ${late} s late`).toEqual([]);
        }
    });

    it('goes on through the turn, whose waypoint is sequenced in it', () => {
        const log = flyShortLegs({turn: 5, gs: 239, late: 0});
        const turning = log.filter(c => c.turning);
        expect(turning.map(c => c.active)).toEqual(expect.arrayContaining(['AAA', 'BBB', 'CCC', 'DDD']));
        expect(turning.filter(c => !c.alert)).toEqual([]);
    });

    // Our roll-in, which the trainer does not have, can start the next turn before the turn onto the leg has ended
    it('does not pause where the next turn begins in the turn onto the leg, which is then never flown by itself', () => {
        const log = flyShortLegs({turn: 60, gs: 239, late: 0});
        const bbb = log.filter(c => c.active === 'BBB');
        expect(bbb.length).toBeGreaterThan(5);
        expect(bbb.filter(c => !c.turning)).toEqual([]);
        expect(bbb.filter(c => !c.alert)).toEqual([]);
    });

    /** Whether the alert is on in the calculation before `done`, in the one that brings it, and in the next */
    function alertAround(nav: FakeNav, done: () => boolean): boolean[] {
        let before = nav.state.waypointAlert;
        flyUntil(nav, () => {
            if (done()) {
                return true;
            }
            before = nav.state.waypointAlert;
            return false;
        });
        const at = nav.state.waypointAlert;
        fly(nav);
        return [before, at, nav.state.waypointAlert];
    }

    // The trainer always has the pause between two turns; here the second can start in the calculation in which the first ends
    it('also where the next turn starts in the calculation in which the turn onto the leg ends', () => {
        const log = flyShortLegs({turn: 5, gs: 180, late: 0, leg: 0.5});
        const off = log.map((c, i) => c.alert ? -1 : i).filter(i => i >= 0 && log[i].active !== 'DDD');
        expect(off.filter(i => log[i].turning).length).toBeGreaterThan(0);
        for (const i of off) {
            expect(log[i - 1].turning).toBe(true);
            expect([log[i - 1].alert, log[i + 1].alert]).toEqual([true, true]);
        }
    });

    /** Turns the last waypoint of the plan into NNN */
    const endAtNnn = (nav: FakeNav) => plan(nav).deleteLeg(3);

    // WWW is passed, then the leg to NNN is flown on its course, whose alert is due from the start
    it.each<[string, Setup, ((nav: FakeNav) => void)?]>([
        ['at the end of a turn of no size', {along: 0.2, right: -0.1, turn: 30, gs: 45, outbound: 0.15}],
        ['at a sequencing inside the bisector', {along: 1.5, right: 0.8, turn: 90, outbound: 1.2}],
        ['at a sequencing beyond the limit of the cross track', {along: 1, right: -4.3, turn: 5, outbound: 0.5}],
        ['on the last leg', {along: 1, turn: 5, gs: 239, outbound: 0.9}, endAtNnn],
        ['on the leg to the MAP', {along: 1, turn: 5, gs: 239, outbound: 0.9}, nav => {
            (plan(nav).getLegs()[2] as {fixType?: KLNFixType}).fixType = KLNFixType.MAP;
        }],
    ])('with turn anticipation %s', (_name, o, prepare) => {
        const nav = setup(o);
        prepare?.(nav);
        flyUntil(nav, () => {
            if (active(nav) === 'NNN' || nav.state.activeWaypoint.ownTurnStarted) {
                nav.gps.trackTrue = IN + o.turn!;
            }
            return active(nav) === 'NNN' && nav.state.activeWaypoint.turnStack.length === 0;
        }, 120);
        const at = nav.state.waypointAlert;
        fly(nav);
        expect(active(nav)).toBe('NNN');
        expect([at, nav.state.waypointAlert]).toEqual([false, true]);
    });

    it('where a turn ends because of its cross track', () => {
        const nav = setup({along: 1, turn: 5, outbound: 0.5});
        flyUntil(nav, () => nav.state.activeWaypoint.ownTurnStarted);
        const beside = at(0.1, -4.3);
        nav.move(beside.lat, beside.lon);
        nav.gps.trackTrue = IN + 5;
        const alerts: boolean[] = [];
        for (let t = 0; t < 3; t++) {
            nav.tick();
            expect(nav.state.activeWaypoint.turnStack.length > 0).toBe(t === 0);
            alerts.push(nav.state.waypointAlert);
        }
        expect(active(nav)).toBe('NNN');
        expect(alerts).toEqual([true, false, true]);
    });

    it('where the bisector sequences without anticipation, before the abeam line', () => {
        // 0.3 NM inside 90 degrees the bisector lies 9 s before the abeam line, and NNN 21 s of the next leg away
        const nav = setup({along: 1, right: 0.3, anticipation: false, outbound: 1});
        const alerts = alertAround(nav, () => active(nav) === 'NNN');
        expect(alongNow(nav)).toBeGreaterThan(0.2);
        nav.gps.trackTrue = IN + 90;
        fly(nav);
        expect([...alerts.slice(0, 2), nav.state.waypointAlert]).toEqual([true, false, true]);
    });

    it('where a turn ends because anticipation is switched off', () => {
        const nav = setup({along: 1, turn: 5, outbound: 1});
        flyUntil(nav, () => nav.state.activeWaypoint.ownTurnStarted);
        expect(nav.state.waypointAlert).toBe(true);
        nav.calculator['turnAnticipation'].set(false);
        const alerts: boolean[] = [];
        for (let t = 0; t < 3; t++) {
            fly(nav);
            expect(active(nav)).toBe('NNN');
            alerts.push(nav.state.waypointAlert);
        }
        expect(alerts).toEqual([false, true, true]);
    });
});
