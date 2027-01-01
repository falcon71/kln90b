import {afterEach, describe, expect, it} from 'vitest';
import {Facility, ICAO, UserFacilityUtils} from '@microsoft/msfs-sdk';
import {FakeNav, fakeNav} from '../../../../testing/nav/fakeNav';
import {intersection} from '../../../../testing/navdata/builders';
import {courseDeg, distanceNm, finalCourseDeg, LatLon, pointBefore, pointFrom} from '../../../../testing/flight/geo';
import {FROM, TO} from '../../../../src/data/NavState';
import {KLNMagvar} from '../../../../src/data/navdata/KLNMagvar';
import {Flightplan, KLNLegType} from '../../../../src/data/flightplan/Flightplan';
import {coreSimEnv} from '../../../../testing/sim/install';

const START: LatLon = {lat: 47, lon: 8};
const TARGET = intersection('TARGT', 47, 8.5);
const OTHER = intersection('OTHER', 47.5, 8);
const GS = 120;

/** The engine at START, flying toward TARGET at GS */
function engine(turnAnticipation: boolean): FakeNav {
    return fakeNav({lat: START.lat, lon: START.lon, groundspeed: GS, trackTrue: courseDeg(START, TARGET), turnAnticipation});
}

/** A Direct To from the aircraft's present position, as a unit's Direct To page makes it */
function directTo(nav: FakeNav, to: Facility): void {
    const here = nav.gps.coords;
    const from = UserFacilityUtils.createFromLatLon(ICAO.value('U', 'XX', '', ''), here.lat, here.lon, true);
    nav.state.activeWaypoint.directTo(from, to);
}

/** The point on the Direct To course `seconds` of GS before TARGET */
function secondsBefore(seconds: number): LatLon {
    return pointBefore(START, TARGET, GS * seconds / 3600);
}

// The core's engine without a unit: the calculation and the mode controller over a stub GPS and recorded outputs
describe('the navigation engine over fake sensors', () => {
    it('a Direct To sets the active waypoint and its leg', () => {
        const nav = engine(false);
        directTo(nav, TARGET);
        nav.tick();

        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(TARGET);
        expect(nav.state.distToActive).not.toBeNull();
        expect(Math.abs(nav.state.distToActive! - distanceNm(START, TARGET))).toBeLessThan(0.05);
        expect(Math.abs(nav.state.xtkToActive!)).toBeLessThan(0.01);
        expect(nav.state.toFrom).toBe(TO);
        expect(nav.outputs.last('setDistance')).toBe(nav.state.distToActive);
        expect(Math.abs(nav.state.desiredTrack! - courseDeg(START, TARGET))).toBeLessThan(0.1);
        expect(Math.abs(nav.outputs.last('setDesiredTrack')! - courseDeg(START, TARGET))).toBeLessThan(0.1);
    });

    // Both units compute it here; which of them writes it is theirs (the KLN 90B does, the KLN 89 does not)
    it('the arrival times go out in seconds since midnight UTC and are not wrapped after midnight, as in the SDK (#599)', () => {
        const nav = engine(false);
        nav.gps.timeZulu.setTimestamp(Date.UTC(2022, 5, 1, 23, 55, 0)); // 86100 s since midnight
        directTo(nav, TARGET);
        nav.tick();

        const ete = distanceNm(START, TARGET) / GS * 3600; // About ten minutes
        expect(ete).toBeGreaterThan(400); // Precondition: the arrival is after midnight
        expect(Math.abs(nav.outputs.lastArgs('setWPTETE')![1]! - (86100 + ete))).toBeLessThan(2);
        expect(Math.abs(nav.outputs.lastArgs('setDestETE')![1]! - (86100 + ete))).toBeLessThan(2);
    });

    it('a second Direct To replaces the active one', () => {
        const nav = engine(false);
        directTo(nav, TARGET);
        nav.tick();
        directTo(nav, OTHER);
        nav.tick();

        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(OTHER);
        expect(Math.abs(nav.state.distToActive! - distanceNm(START, OTHER))).toBeLessThan(0.05);
        expect(nav.state.toFrom).toBe(TO);
    });

    // KLN 90B 3-29, 4-9: 36 s before the waypoint without turn anticipation
    it('the alert starts 36 s out without turn anticipation', () => {
        const nav = engine(false);
        directTo(nav, TARGET);
        const early = secondsBefore(37);
        nav.move(early.lat, early.lon);
        nav.tick();
        expect(nav.state.waypointAlert).toBe(false);

        const late = secondsBefore(35);
        nav.move(late.lat, late.lon);
        nav.tick();
        expect(nav.state.waypointAlert).toBe(true);
    });

    // #372: a waypoint without a turn while turn anticipation is on, the KLN 89 trainer of 2026-10-14. A Direct To has no
    // next leg, so there is no turn
    it('the alert starts 15 s out with turn anticipation', () => {
        const nav = engine(true);
        directTo(nav, TARGET);
        const early = secondsBefore(16);
        nav.move(early.lat, early.lon);
        nav.tick();
        expect(nav.state.waypointAlert).toBe(false);

        const late = secondsBefore(14);
        nav.move(late.lat, late.lon);
        nav.tick();
        expect(nav.state.waypointAlert).toBe(true);
    });

    // characterization: past the waypoint the engine shows FROM, and with no leg after the Direct To's waypoint the
    // sequencing finds nothing to move to
    it('passing the waypoint keeps the Direct To', () => {
        const nav = engine(false);
        directTo(nav, TARGET);
        nav.tick();
        const past = pointFrom(TARGET, finalCourseDeg(START, TARGET), 1);
        nav.move(past.lat, past.lon);
        nav.tick();

        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(TARGET);
        expect(nav.state.activeWaypoint.isDctNavigation()).toBe(true);
        expect(nav.state.toFrom).toBe(FROM);
        expect(nav.state.waypointAlert).toBe(false);
        expect(Math.abs(nav.state.distToActive! - 1)).toBeLessThan(0.01);
    });
});

describe('a waypoint passed at less than 2 kt', () => {
    // The KLN 89 trainer was on the next leg at 0 kt, 0.1 NM behind a waypoint (2027-01-01, docs/kln89-trainer-record.md)
    it.fails('is sequenced, also without a movement (#741)', () => {
        const nav = engine(false);
        const fpl0 = nav.state.activeWaypoint.fpl0;
        const next = pointFrom(TARGET, 180, 15);
        [intersection('START', START.lat, START.lon), TARGET, intersection('NEXTT', next.lat, next.lon)]
            .forEach((wpt, i) => fpl0.insertLeg(i, {wpt, type: KLNLegType.USER}));
        nav.state.activeWaypoint.activateFpl0();
        nav.tick();
        if (nav.state.activeWaypoint.getActiveWpt() !== TARGET) {
            return; // Precondition: a return makes the pin red
        }

        const past = pointFrom(TARGET, finalCourseDeg(START, TARGET), 0.1);
        nav.move(past.lat, past.lon);
        nav.gps.groundspeed = 0;
        nav.tick();
        expect(nav.state.activeWaypoint.getActiveWpt()!.icaoStruct.ident).toBe('NEXTT');
    });
});

/** A variation whose navigation hook differs from the present variation by 20 degrees, east positive */
class NavigationPlus20 extends KLNMagvar {
    public override getNavigationMagvar(): number {
        return this.getCurrentMagvar() + 20;
    }
}

/** The angle a minus b, wrapped to (-180, 180] */
function angleDiff(a: number, b: number): number {
    return ((a - b) % 360 + 540) % 360 - 180;
}

// Design section 8 of session 19a (a call of the design, no guide page): the engine asks the variation of its
// navigation by a hook of its own, getNavigationMagvar, in Leg mode and for its outputs; the OBS course keeps
// getMagvarForObs, and trueToMag's default stays the present variation for every other caller. The variation model is 5
// E everywhere here, the hook's 25 E
describe('the navigation engine asks the variation of its navigation by getNavigationMagvar', () => {
    afterEach(() => {
        coreSimEnv().magvar = () => 0;
    });

    function hooked(): FakeNav {
        coreSimEnv().magvar = () => 5;
        const nav = fakeNav({
            lat: START.lat, lon: START.lon, groundspeed: GS, trackTrue: courseDeg(START, TARGET),
            magvar: (position, state) => new NavigationPlus20(position, state),
        });
        nav.magvar.tick();
        directTo(nav, TARGET);
        nav.tick();
        return nav;
    }

    it('call: the Leg mode\'s DTK, bearing and track are magnetic by the hook\'s variation', () => {
        const nav = hooked();
        expect(nav.magvar.getCurrentMagvar()).toBe(5); // precondition: the present variation is not the hook's

        expect(angleDiff(nav.state.desiredTrack!, nav.modeController.getDtkOrObsMagnetic()!)).toBeCloseTo(25, 6);
        expect(angleDiff(nav.state.bearingToActive!, nav.modeController.getBearingToActiveMag()!)).toBeCloseTo(25, 6);
        expect(angleDiff(courseDeg(START, TARGET), nav.modeController.getTrackMag()!)).toBeCloseTo(25, 6);
    });

    it('call: the outputs carry the hook\'s variation', () => {
        const nav = hooked();

        expect(angleDiff(nav.state.desiredTrack!, nav.outputs.obsOut!)).toBeCloseTo(25, 6);
        expect(nav.outputs.lastArgs('setDesiredTrack')![2]).toBe(25);
        expect(nav.outputs.lastArgs('setWpBearing')![2]).toBe(25);
        expect(nav.outputs.lastArgs('setPos')![3]).toBe(25);
    });

    // The engine's fixed self test values, 315 and 130 magnetic, stay those whatever the variation of the navigation
    it('call: the self test writes its fixed magnetic values by the hook\'s variation', () => {
        const nav = hooked();
        nav.state.isSelfTestActive = true;
        nav.tick();

        expect(nav.outputs.obsOut).toBeCloseTo(315, 6);
        const [dtkTrue, , dtkMagvar] = nav.outputs.lastArgs('setDesiredTrack')!;
        expect(dtkMagvar).toBe(25);
        expect(dtkTrue).toBeCloseTo(340, 6);
        const [bearingForApTrue, bearingTrue, bearingMagvar] = nav.outputs.lastArgs('setWpBearing')!;
        expect(bearingMagvar).toBe(25);
        expect(bearingTrue).toBeCloseTo(155, 6);
        expect(bearingForApTrue).toBeCloseTo(155, 6);
    });

    // #604: in OBS mode too, where the outputs otherwise carry the selected course with the variation of the OBS
    it('the self test writes its fixed course in OBS mode too, and the selected course comes back after it (#604)', () => {
        const nav = hooked();
        nav.modeController.switchToEnrObsMode();
        nav.modeController.setObs(77);
        nav.state.isSelfTestActive = true;
        nav.tick();

        expect(nav.modeController.isObsModeActive()).toBe(true); // precondition
        expect(nav.outputs.obsOut).toBeCloseTo(315, 6);
        const [dtkTrue, , dtkMagvar] = nav.outputs.lastArgs('setDesiredTrack')!;
        expect(dtkMagvar).toBe(25);
        expect(dtkTrue).toBeCloseTo(340, 6);

        nav.state.isSelfTestActive = false;
        nav.tick();
        expect(nav.outputs.obsOut).toBeCloseTo(77, 6);
        expect(nav.outputs.last('setDesiredTrack')).toBeCloseTo(82, 6); // 77 magnetic with the OBS variation of 5 E
    });

    // #604: entering OBS writes the course of the leg at once, without waiting for the tick
    it('entering OBS mode during the self test writes no course of the leg (#604)', () => {
        const nav = hooked();
        nav.state.isSelfTestActive = true;
        nav.tick();
        const before = nav.outputs.calls.length;
        nav.modeController.setExternalObsMode(true);
        nav.tick();

        expect(nav.modeController.isObsModeActive()).toBe(true); // precondition
        const sent = nav.outputs.calls.slice(before).filter(c => c.method === 'setObs').map(c => Math.round(c.args[0] as number));
        expect(sent).toEqual([315]);
    });

    it('call: the OBS course keeps the variation of the OBS, not the hook\'s', () => {
        const nav = hooked();
        nav.modeController.switchToEnrObsMode();
        nav.tick();
        expect(nav.modeController.isObsModeActive()).toBe(true); // precondition

        expect(angleDiff(nav.modeController.getObsTrue(), nav.modeController.getDtkOrObsMagnetic()!)).toBeCloseTo(5, 6);
        expect(angleDiff(courseDeg(START, TARGET), nav.modeController.getTrackMag()!)).toBeCloseTo(5, 6);
        expect(angleDiff(nav.state.bearingAtActive!, nav.modeController.getBearingToActiveMag()!)).toBeCloseTo(5, 6);
    });

    it('call: trueToMag\'s default stays the present variation', () => {
        const nav = hooked();

        expect(nav.magvar.trueToMag(100)).toBeCloseTo(95, 6);
        expect(nav.magvar.magToTrue(100)).toBeCloseTo(105, 6);
    });
});

/** The engine at START with FPL 0 of one leg, TARGET, and nothing active */
function oneLegEngine(): FakeNav {
    const nav = engine(false);
    const fpl0 = (nav.state.activeWaypoint as unknown as { fpl0: Flightplan }).fpl0;
    fpl0.insertLeg(0, {wpt: TARGET, type: KLNLegType.USER});
    return nav;
}

/** Counts the activeWaypointChanged events the engine publishes from now on */
function countActiveWaypointChanged(nav: FakeNav): { count: number } {
    const counter = {count: 0};
    nav.bus.getSubscriber<{ activeWaypointChanged: number }>().on('activeWaypointChanged').handle(() => counter.count++);
    return counter;
}

// #593: with nothing active the calculation asks activateFpl0 in every calculation tick, which cannot activate a leg in
// FPL 0 of fewer than two legs (or of two of the same waypoint) and flags. The flag publishes activeWaypointChanged only
// when something was active, so the planner is not written again each second. (The issue also named a save of the last
// active waypoint at each flag; it never saved anything, since nothing is active then.)
describe('the navigation engine without an active waypoint and FPL 0 of one leg', () => {
    it('stays without an active waypoint over two calculations (precondition of the #593 pin)', () => {
        const nav = oneLegEngine();
        nav.tick();
        nav.tick();

        expect(nav.state.activeWaypoint.getActiveLeg()).toBeNull();
        expect(nav.state.activeWaypoint.isDctNavigation()).toBe(false);
    });

    it('publishes no activeWaypointChanged over two calculations (#593)', () => {
        const nav = oneLegEngine();
        const changes = countActiveWaypointChanged(nav);
        nav.tick();
        nav.tick();

        expect(changes.count).toBe(0);
    });

    // Counted from the start: the bus replays the last value to a new subscriber
    it('publishes the flag once when a Direct To off the plan is cancelled (#593)', () => {
        const nav = oneLegEngine();
        const changes = countActiveWaypointChanged(nav);
        nav.tick();
        expect(changes.count).toBe(0);

        directTo(nav, OTHER);
        nav.tick();
        expect(nav.state.activeWaypoint.getActiveWpt()).toBe(OTHER); // Precondition: the Direct To is active
        expect(changes.count).toBe(1);

        nav.state.activeWaypoint.cancelDirectTo();
        nav.tick();
        nav.tick();

        expect(changes.count).toBe(2);
        expect(nav.state.activeWaypoint.getActiveLeg()).toBeNull();
    });
});
