import {describe, expect, it} from 'vitest';
import {DefaultUserSettingManager, Facility, ICAO, UserFacilityUtils, UserSetting} from '@microsoft/msfs-sdk';
import {FakeNav, fakeNav} from '@klncore/testing/nav/fakeNav';
import {intersection} from '@klncore/testing/navdata/builders';
import {angleBetween, distanceNm, pointFrom} from '@klncore/testing/flight/geo';
import {KLNFlightplanLeg, KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {FROM, NavMode, TO} from '@klncore/data/NavState';
import {freshVnavMemory, Vnav, VnavMemory, VnavState} from '../../src/data/Vnav';

/*
 * The KLN 89's VNAV by a vertical speed and a groundspeed (4-17 to 4-21; design of session 14, sections 9.2 to 9.4).
 * The engine of the core is not ticked, but in the test of a turn (#705): each other test sets the distance to the active waypoint and the TO/FROM itself, so
 * that every expected value is a literal computed by hand from the distances. The plan lies on the equator, flown east:
 * ALPHA 30 NM behind the aircraft, BRAVO 50 NM ahead, CHRLY 92.2 NM after BRAVO and DELTA 40 NM after CHRLY, placed by
 * the test's own great-circle formula (pointFrom), so that the legs have these lengths on the sphere the unit uses.
 *
 * The formulas the comments use: the slope in ft/NM = |VS| * 60 / GS(entered); the start lies |selected - from| / slope
 * before the target point; the time to the start = (distance to the target - start distance) / GPS GS * 3600; the
 * advisory altitude in a descent = selected + slope * distance to the target, in a climb selected - slope * distance.
 */

const ORIGIN = {lat: 0, lon: 0};
const ALPHA_POS = pointFrom(ORIGIN, 270, 30);
const BRAVO_POS = pointFrom(ORIGIN, 90, 50);
const CHRLY_POS = pointFrom(BRAVO_POS, 90, 92.2);
const DELTA_POS = pointFrom(CHRLY_POS, 90, 40);

const ALPHA = intersection('ALPHA', ALPHA_POS.lat, ALPHA_POS.lon);
const BRAVO = intersection('BRAVO', BRAVO_POS.lat, BRAVO_POS.lon);
const CHRLY = intersection('CHRLY', CHRLY_POS.lat, CHRLY_POS.lon);
const DELTA = intersection('DELTA', DELTA_POS.lat, DELTA_POS.lon);
/** Off the plan, for a Direct To */
const XRAY = intersection('XRAY', 1, 1);

type VnavTestSettings = {
    vnavGroundspeed: number;
    vnavFromAltitude: number;
};

interface Rig {
    nav: FakeNav;
    memory: VnavMemory;
    vnav: Vnav;
    /** The entered groundspeed of ALT 2, kept (the setting vnavGroundspeed) */
    gs: UserSetting<number>;
    /** The entered indicated altitude of ALT 2, kept (the setting vnavFromAltitude) */
    from: UserSetting<number>;
    /** FPL 0's legs: ALPHA, BRAVO, CHRLY, DELTA */
    legs: KLNFlightplanLeg[];
    /** The indicated altitude of an altitude input, null without one */
    indicated: number | null;
}

/**
 * VNAV over a navigation state whose FPL 0 is ALPHA, BRAVO, CHRLY, DELTA with the leg to BRAVO active (or, with
 * `plan` false, nothing active), 50 NM to BRAVO on the TO side, the entered and the GPS groundspeed 120 kt, the
 * entered indicated altitude 8000 ft without an altitude input and the selected altitude 2000 ft
 */
function rig(plan: boolean = true): Rig {
    const nav = fakeNav({lat: 0, lon: 0, groundspeed: 120, trackTrue: 90});
    const settings = new DefaultUserSettingManager<VnavTestSettings>(nav.bus, [
        {name: 'vnavGroundspeed', defaultValue: 120},
        {name: 'vnavFromAltitude', defaultValue: 8000},
    ]);
    const fpl0 = nav.state.activeWaypoint.fpl0;
    const legs: KLNFlightplanLeg[] = [ALPHA, BRAVO, CHRLY, DELTA].map(wpt => ({wpt, type: KLNLegType.USER}));
    if (plan) {
        legs.forEach((leg, idx) => fpl0.insertLeg(idx, leg));
        nav.state.activeWaypoint.activateFpl0();
        nav.state.distToActive = 50;
        nav.state.toFrom = TO;
    }
    const memory = freshVnavMemory();
    memory.selectedAltitude = 2000;
    const gs = settings.getSetting('vnavGroundspeed');
    const from = settings.getSetting('vnavFromAltitude');
    const r = {nav, memory, gs, from, legs, indicated: null} as unknown as Rig;
    r.vnav = new Vnav(memory, nav.state, fpl0, nav.gps, () => r.indicated ?? from.get(), gs, from);
    return r;
}

/** The aircraft at a distance from the active waypoint, then one tick of VNAV */
function at(r: Rig, distToActive: number | null): void {
    r.nav.state.distToActive = distToActive;
    r.vnav.tick();
}

/** A Direct To from the aircraft's present position, as the Direct To page makes it */
function directTo(r: Rig, to: Facility): void {
    const here = r.nav.gps.coords;
    const from = UserFacilityUtils.createFromLatLon(ICAO.value('U', 'XX', '', 'd'), here.lat, here.lon, true);
    r.nav.state.activeWaypoint.directTo(from, to);
}

/** The inputs after the end of the path or a lost waypoint (the trainer, 2026-10-06 and 2026-10-24) */
function expectResetInputs(r: Rig, selected: number, groundspeed: number): void {
    expect(r.memory.state).toBe(VnavState.Inactive);
    expect(r.from.get()).toBe(selected);
    expect(r.memory.selectedAltitude).toBe(selected);
    expect(r.gs.get()).toBe(groundspeed);
    expect(r.memory.waypointLeg).toBe(null);
    expect(r.memory.targetWaypoint).toBe(null);
    expect(r.memory.offsetNm).toBe(0);
    expect(r.memory.verticalSpeedFpm).toBe(0);
    expect(r.memory.slopeFtPerNm).toBe(null);
    expect(r.vnav.shownWaypoint()).toBe(r.nav.state.activeWaypoint.getActiveWpt());
}

describe('the required vertical speed (9.2)', () => {
    it('rounds to the nearest 100 fpm (the trainer, 2026-12-09, C2)', () => {
        const r = rig();
        r.memory.selectedAltitude = 0;
        //(0 - 8000) * 120 / (60 * 100.97) = -158.5 -> -200
        at(r, 100.97);
        expect(r.vnav.requiredVerticalSpeed()).toBe(-200);
        //(0 - 7000) * 120 / (60 * 100.97) = -138.7 -> -100
        r.from.set(7000);
        expect(r.vnav.requiredVerticalSpeed()).toBe(-100);
        //(0 - 8000) * 113 / (60 * 100.97) = -149.2 -> -100; at 114 kt -150.5 -> -200
        r.from.set(8000);
        r.gs.set(113);
        expect(r.vnav.requiredVerticalSpeed()).toBe(-100);
        r.gs.set(114);
        expect(r.vnav.requiredVerticalSpeed()).toBe(-200);
    });

    it('takes the indicated altitude of an altitude input, not the entered one (4-17)', () => {
        const r = rig();
        r.memory.selectedAltitude = 0;
        //(0 - 7000) * 120 / (60 * 100.97) = -138.7 -> -100, where the entered 8000 ft gives -200
        r.indicated = 7000;
        at(r, 100.97);
        expect(r.vnav.requiredVerticalSpeed()).toBe(-100);
    });

    it('is null above 9900 fpm, without an active waypoint and while flagged; 0 at a groundspeed of 0', () => {
        const r = rig();
        //(2000 - 8000) * 99 / (60 * 1) = -9900; at 100 kt -10000, above 9900 (#501)
        r.gs.set(99);
        at(r, 1);
        expect(r.vnav.requiredVerticalSpeed()).toBe(-9900);
        r.gs.set(100);
        expect(r.vnav.requiredVerticalSpeed()).toBe(null);

        r.gs.set(0);
        expect(r.vnav.requiredVerticalSpeed()).toBe(0);

        r.gs.set(120);
        at(r, null);
        expect(r.vnav.requiredVerticalSpeed()).toBe(null);

        const none = rig(false);
        at(none, 50);
        expect(none.vnav.requiredVerticalSpeed()).toBe(null);
    });

    it('is null with the target point not ahead, and the cursor onto VS then starts nothing, the inputs kept (9.2)', () => {
        const r = rig();
        //BRAVO 1 NM ahead with an offset of -2: the target point lies 1 NM behind the aircraft. At 60 kt a rate measured
        //to it would be (2000 - 8000) * 60 / (60 * -1) = +6000, within 9900, so only the rule of the target ahead dashes it
        r.gs.set(60);
        r.vnav.setOffset(-2);
        at(r, 1);
        expect(r.vnav.requiredVerticalSpeed()).toBe(null);

        r.vnav.startByCursor();
        expect(r.memory.state).toBe(VnavState.Inactive);
        expect(r.memory.offsetNm).toBe(-2);
        expect(r.from.get()).toBe(8000);
    });
});

describe('laying the path (9.3)', () => {
    it('the cursor onto VS lays the path from here: active at once, the advisory at the from altitude (figure 4-63)', () => {
        const r = rig();
        //(2000 - 8000) * 120 / (60 * 50) = -240, shown -200; the slope from the unrounded rate: 6000 / 50 = 120 ft/NM
        r.vnav.startByCursor();
        expect(r.memory.state).toBe(VnavState.Active);
        expect(r.vnav.advisoryAltitude).toBeCloseTo(8000, 6);
        expect(r.memory.slopeFtPerNm).toBeCloseTo(120, 9);
        expect(r.vnav.shownVerticalSpeed()).toBe(-200);
        expect(r.memory.targetWaypoint).toBe(BRAVO);
        expect(r.memory.waypointLeg).toBe(r.legs[1]);

        r.vnav.tick();
        expect(r.vnav.advisoryAltitude).toBeCloseTo(8000, 6);
        //10 NM on: 2000 + 120 * 40 = 6800
        at(r, 40);
        expect(r.vnav.advisoryAltitude).toBeCloseTo(6800, 6);
    });

    it('the cursor onto VS starts nothing at a required rate of 0 or dashes, or while VNAV runs (#73, #194)', () => {
        const r = rig();
        r.memory.selectedAltitude = 8000;
        r.vnav.startByCursor();
        expect(r.memory.state).toBe(VnavState.Inactive);

        //(2000 - 8000) * 120 / (60 * 0.5) = -24000, dashes
        r.memory.selectedAltitude = 2000;
        at(r, 0.5);
        r.vnav.startByCursor();
        expect(r.memory.state).toBe(VnavState.Inactive);

        at(r, null);
        r.vnav.startByCursor();
        expect(r.memory.state).toBe(VnavState.Inactive);

        //An armed path stays armed: 6000 / 500 = 12 NM start, (50 - 12) / 120 * 3600 = 1140 s
        at(r, 50);
        r.vnav.setVerticalSpeed(-1000);
        r.vnav.startByCursor();
        expect(r.memory.state).toBe(VnavState.Armed);
        expect(r.vnav.timeToStart).toBeCloseTo(1140, 6);
    });

    it('a VS steeper than required arms with the time to the start; a shallower one is active at once (4-19, the trainer 2026-10-24)', () => {
        const r = rig();
        //1000 * 60 / 120 = 500 ft/NM; start 6000 / 500 = 12 NM before BRAVO; (50 - 12) / 120 * 3600 = 1140 s
        r.vnav.setVerticalSpeed(-1000);
        expect(r.memory.state).toBe(VnavState.Armed);
        expect(r.vnav.timeToStart).toBeCloseTo(1140, 6);
        expect(r.vnav.advisoryAltitude).toBe(null);
        expect(r.memory.verticalSpeedFpm).toBe(-1000);
        expect(r.vnav.shownVerticalSpeed()).toBe(-1000);

        //100 * 60 / 120 = 50 ft/NM; start 120 NM before BRAVO, behind the aircraft; 2000 + 50 * 50 = 4500
        r.vnav.setVerticalSpeed(-100);
        expect(r.memory.state).toBe(VnavState.Active);
        expect(r.vnav.timeToStart).toBe(null);
        expect(r.vnav.advisoryAltitude).toBeCloseTo(4500, 6);

        //Steeper again: armed again
        r.vnav.setVerticalSpeed(-1000);
        expect(r.memory.state).toBe(VnavState.Armed);
    });

    it('stays armed while the start is more than 3599.5 s away and counts down below it (9.4)', () => {
        const r = rig();
        //500 ft/NM, start 12 NM before BRAVO: at 132 NM (132 - 12) / 120 * 3600 = 3600 s
        at(r, 132);
        r.vnav.setVerticalSpeed(-1000);
        expect(r.memory.state).toBe(VnavState.Armed);
        expect(r.vnav.timeToStart).toBeCloseTo(3600, 6);
        //at 12.5 NM: 0.5 / 120 * 3600 = 15 s
        at(r, 12.5);
        expect(r.memory.state).toBe(VnavState.Armed);
        expect(r.vnav.timeToStart).toBeCloseTo(15, 6);
        //at the start: active, 2000 + 500 * 12 = 8000
        at(r, 12);
        expect(r.memory.state).toBe(VnavState.Active);
        expect(r.vnav.timeToStart).toBe(null);
        expect(r.vnav.advisoryAltitude).toBeCloseTo(8000, 6);
    });

    it('a new groundspeed keeps the slope and the start and rescales the shown VS (4-20, C2)', () => {
        const r = rig();
        //9900 * 60 / 136 = 4367.65 ft/NM; start 6000 / 4367.65 = 1.37 NM before BRAVO, so active at 1 NM:
        //2000 + 4367.65 * 1 = 6367.65
        r.gs.set(136);
        at(r, 1);
        r.vnav.setVerticalSpeed(-9900);
        expect(r.memory.state).toBe(VnavState.Active);
        expect(r.vnav.shownVerticalSpeed()).toBe(-9900);
        expect(r.vnav.advisoryAltitude).toBeCloseTo(6367.65, 2);

        //4367.65 * 101 / 60 = 7352.2 -> -7400
        r.vnav.setGroundspeed(101);
        expect(r.gs.get()).toBe(101);
        r.vnav.tick();
        expect(r.memory.state).toBe(VnavState.Active);
        expect(r.vnav.shownVerticalSpeed()).toBe(-7400);
        expect(r.memory.slopeFtPerNm).toBeCloseTo(4367.65, 2);
        expect(r.vnav.advisoryAltitude).toBeCloseTo(6367.65, 2);
    });

    it('a new groundspeed keeps an armed start where it was: the time runs on the GPS groundspeed (option A)', () => {
        const r = rig();
        //500 ft/NM at 120 kt; (50 - 12) / 120 kt of the GPS * 3600 = 1140 s
        r.vnav.setVerticalSpeed(-1000);
        r.vnav.setGroundspeed(60);
        r.vnav.tick();
        expect(r.memory.state).toBe(VnavState.Armed);
        expect(r.vnav.timeToStart).toBeCloseTo(1140, 6);
        //500 * 60 / 60 = 500
        expect(r.vnav.shownVerticalSpeed()).toBe(-500);
        //at 0 kt the path keeps its slope and the field shows +0000 (9.1)
        r.vnav.setGroundspeed(0);
        expect(r.vnav.shownVerticalSpeed()).toBe(0);
        expect(r.memory.slopeFtPerNm).toBe(500);
        expect(r.memory.state).toBe(VnavState.Armed);
    });

    it('a climb: the selected altitude above the from altitude gives a positive rate and a path that climbs to it', () => {
        const r = rig();
        r.from.set(2000);
        r.memory.selectedAltitude = 8000;
        //(8000 - 2000) * 120 / (60 * 50) = +240 -> +200
        expect(r.vnav.requiredVerticalSpeed()).toBe(200);
        //500 * 60 / 120 = 250 ft/NM; start 6000 / 250 = 24 NM before BRAVO; (50 - 24) / 120 * 3600 = 780 s. The sign
        //of a turned VS is the direction of the path, whatever the knob gave
        r.vnav.setVerticalSpeed(-500);
        expect(r.memory.verticalSpeedFpm).toBe(500);
        expect(r.memory.state).toBe(VnavState.Armed);
        expect(r.vnav.timeToStart).toBeCloseTo(780, 6);
        expect(r.vnav.shownVerticalSpeed()).toBe(500);
        //at 20 NM: 8000 - 250 * 20 = 3000
        at(r, 20);
        expect(r.memory.state).toBe(VnavState.Active);
        expect(r.vnav.advisoryAltitude).toBeCloseTo(3000, 6);
        //at BRAVO the path reaches the selected altitude and ends
        at(r, 0);
        expectResetInputs(r, 8000, 120);
    });
});

describe('what lays no path (9.1)', () => {
    it('a VS turned at a groundspeed of 0 lays nothing: inactive, no slope, the field at +0000', () => {
        const r = rig();
        r.gs.set(0);
        r.vnav.setVerticalSpeed(-1000);
        expect(r.memory.state).toBe(VnavState.Inactive);
        expect(r.memory.slopeFtPerNm).toBe(null);
        expect(r.memory.verticalSpeedFpm).toBe(0);
        expect(r.vnav.shownVerticalSpeed()).toBe(0);
        r.vnav.tick();
        expect(r.vnav.timeToStart).toBe(null);
        expect(r.vnav.advisoryAltitude).toBe(null);
    });

    it('a VS turned with equal from and selected altitudes lays nothing: inactive, no slope', () => {
        const r = rig();
        r.memory.selectedAltitude = 8000;
        r.vnav.setVerticalSpeed(-1000);
        expect(r.memory.state).toBe(VnavState.Inactive);
        expect(r.memory.slopeFtPerNm).toBe(null);
        expect(r.memory.verticalSpeedFpm).toBe(0);
        expect(r.vnav.shownVerticalSpeed()).toBe(0);
    });

    it('a VS turned while the navigation is flagged lays nothing: inactive, no slope, dashes (#514)', () => {
        const r = rig();
        at(r, null);
        r.vnav.setVerticalSpeed(-1000);
        expect(r.memory.state).toBe(VnavState.Inactive);
        expect(r.memory.slopeFtPerNm).toBe(null);
        expect(r.memory.targetWaypoint).toBe(null);
        expect(r.vnav.shownVerticalSpeed()).toBe(null);
    });
});

describe('the armed path over the altitude input (9.3)', () => {
    it('the indicated altitude read every second moves the start', () => {
        const r = rig();
        r.indicated = 8000;
        //500 ft/NM: start 6000 / 500 = 12 NM before BRAVO, (50 - 12) / 120 * 3600 = 1140 s
        r.vnav.setVerticalSpeed(-1000);
        expect(r.vnav.timeToStart).toBeCloseTo(1140, 6);
        //At 7000 ft: start 5000 / 500 = 10 NM before BRAVO, (50 - 10) / 120 * 3600 = 1200 s
        r.indicated = 7000;
        r.vnav.tick();
        expect(r.memory.state).toBe(VnavState.Armed);
        expect(r.vnav.timeToStart).toBeCloseTo(1200, 6);
    });

    it('the shown VS is dashes when a new groundspeed rescales it above 9900 fpm', () => {
        const r = rig();
        //9900 * 60 / 60 = 9900 ft/NM; start 6000 / 9900 = 0.6 NM before BRAVO: armed at 50 NM
        r.gs.set(60);
        r.vnav.setVerticalSpeed(-9900);
        expect(r.memory.state).toBe(VnavState.Armed);
        expect(r.vnav.shownVerticalSpeed()).toBe(-9900);
        //9900 * 61 / 60 = 10065 fpm
        r.vnav.setGroundspeed(61);
        expect(r.vnav.shownVerticalSpeed()).toBe(null);
        expect(r.memory.state).toBe(VnavState.Armed);
        expect(r.memory.slopeFtPerNm).toBe(9900);
    });
});

describe('what makes VNAV inactive with its inputs kept (4-19, 4-20; the trainer 2026-10-24)', () => {
    /** An armed path to BRAVO with an offset of -3 NM: 47 NM to the target, 500 ft/NM */
    function armed(): Rig {
        const r = rig();
        r.vnav.setOffset(-3);
        r.vnav.setVerticalSpeed(-1000);
        expect(r.memory.state).toBe(VnavState.Armed);
        return r;
    }

    /** The inputs other than the one changed, as armed() left them */
    function expectKept(r: Rig): void {
        expect(r.memory.state).toBe(VnavState.Inactive);
        expect(r.vnav.timeToStart).toBe(null);
        expect(r.gs.get()).toBe(120);
        r.vnav.tick();
        expect(r.memory.state).toBe(VnavState.Inactive);
        expect(r.vnav.timeToStart).toBe(null);
    }

    it('the selected altitude', () => {
        const r = armed();
        r.vnav.setSelectedAltitude(3000);
        expectKept(r);
        expect(r.memory.selectedAltitude).toBe(3000);
        expect(r.from.get()).toBe(8000);
        expect(r.memory.offsetNm).toBe(-3);
        expect(r.vnav.shownWaypoint()).toBe(BRAVO);
    });

    it('the entered from altitude', () => {
        const r = armed();
        r.vnav.setFromAltitude(9000);
        expectKept(r);
        expect(r.from.get()).toBe(9000);
        expect(r.memory.selectedAltitude).toBe(2000);
        expect(r.memory.offsetNm).toBe(-3);
    });

    it('a different waypoint; stepping back does not bring VNAV back', () => {
        const r = armed();
        r.vnav.stepWaypoint(1);
        expectKept(r);
        expect(r.vnav.shownWaypoint()).toBe(CHRLY);
        expect(r.memory.offsetNm).toBe(-3);
        r.vnav.stepWaypoint(-1);
        expect(r.vnav.shownWaypoint()).toBe(BRAVO);
        expectKept(r);
    });

    it('the offset', () => {
        const r = armed();
        r.vnav.setOffset(-4);
        expectKept(r);
        expect(r.memory.offsetNm).toBe(-4);
        expect(r.memory.selectedAltitude).toBe(2000);
        expect(r.from.get()).toBe(8000);
    });

    it('the VS turned to 0', () => {
        const r = armed();
        r.vnav.setVerticalSpeed(0);
        expectKept(r);
        expect(r.memory.verticalSpeedFpm).toBe(0);
        expect(r.memory.offsetNm).toBe(-3);
        expect(r.memory.selectedAltitude).toBe(2000);
        expect(r.from.get()).toBe(8000);
    });
});

describe('the end of the path and the reset (9.3; the trainer, 2026-10-06 and 2026-10-24)', () => {
    it('the advisory altitude reaches the selected altitude: inactive, the from altitude := selected, the waypoint, offset and VS reset', () => {
        const r = rig();
        //Offset -3: 7 NM to the target at 10 NM; 500 ft/NM, start 12 NM before it, behind: 2000 + 500 * 7 = 5500
        at(r, 10);
        r.vnav.setOffset(-3);
        r.vnav.setVerticalSpeed(-1000);
        expect(r.memory.state).toBe(VnavState.Active);
        expect(r.vnav.advisoryAltitude).toBeCloseTo(5500, 6);
        //at 4 NM: 2000 + 500 * 1 = 2500
        at(r, 4);
        expect(r.memory.state).toBe(VnavState.Active);
        expect(r.vnav.advisoryAltitude).toBeCloseTo(2500, 6);
        //at 3 NM the target is reached
        at(r, 3);
        expectResetInputs(r, 2000, 120);
        expect(r.vnav.advisoryAltitude).toBe(null);
    });

    it('a target waypoint sequenced with an offset of 0 or less: the same reset', () => {
        const r = rig();
        r.vnav.setVerticalSpeed(-1000);
        expect(r.memory.state).toBe(VnavState.Armed);
        r.nav.state.activeWaypoint.sequenceToNextWaypoint();
        at(r, 92);
        expectResetInputs(r, 2000, 120);
        expect(r.vnav.shownWaypoint()).toBe(CHRLY);
    });

    it('a target waypoint sequenced with an offset of +5: the path goes on along the active leg and ends 5 NM past the waypoint', () => {
        const r = rig();
        //8 NM to the target at 3 NM from BRAVO; 500 ft/NM, start 12 NM before the target, behind: 2000 + 500 * 8 = 6000
        r.vnav.setOffset(5);
        at(r, 3);
        r.vnav.setVerticalSpeed(-1000);
        expect(r.memory.state).toBe(VnavState.Active);
        expect(r.vnav.advisoryAltitude).toBeCloseTo(6000, 6);

        //BRAVO sequenced; 90.2 NM to CHRLY is 92.2 - 90.2 = 2 NM past BRAVO, 3 NM to the target: 2000 + 500 * 3 = 3500
        r.nav.state.activeWaypoint.sequenceToNextWaypoint();
        at(r, 90.2);
        expect(r.memory.state).toBe(VnavState.Active);
        expect(r.vnav.advisoryAltitude).toBeCloseTo(3500, 6);
        expect(r.vnav.shownWaypoint()).toBe(BRAVO);

        //5.2 NM past BRAVO, 0.2 NM past the target: the end
        at(r, 87);
        expectResetInputs(r, 2000, 120);
        expect(r.vnav.shownWaypoint()).toBe(CHRLY);
    });

    it('offset 0 past a waypoint the unit does not sequence: active, the advisory rises again (#516, the trainer 2026-11-27)', () => {
        const r = rig();
        r.nav.state.activeWaypoint.sequenceToNextWaypoint();
        r.nav.state.activeWaypoint.sequenceToNextWaypoint();
        expect(r.nav.state.activeWaypoint.getActiveWpt()).toBe(DELTA);
        r.memory.selectedAltitude = 500;
        //1600 * 60 / 150 = 640 ft/NM; start 7500 / 640 = 11.7 NM before DELTA, behind at 2 NM: 500 + 640 * 2 = 1780
        r.gs.set(150);
        at(r, 2);
        r.vnav.setVerticalSpeed(-1600);
        expect(r.memory.state).toBe(VnavState.Active);
        expect(r.vnav.advisoryAltitude).toBeCloseTo(1780, 6);

        //Past DELTA, the last waypoint of FPL 0: 500 + 640 * 0.3 = 692, 500 + 640 * 5 = 3700 (the trainer: 700 and 3700)
        r.nav.state.toFrom = FROM;
        at(r, 0.3);
        expect(r.memory.state).toBe(VnavState.Active);
        expect(r.vnav.advisoryAltitude).toBeCloseTo(692, 6);
        at(r, 5);
        expect(r.memory.state).toBe(VnavState.Active);
        expect(r.vnav.advisoryAltitude).toBeCloseTo(3700, 6);
    });

    it('a non-zero offset past a waypoint the unit does not sequence is measured along the track (the trainer, 2026-11-27)', () => {
        const r = rig();
        r.nav.state.activeWaypoint.sequenceToNextWaypoint();
        r.nav.state.activeWaypoint.sequenceToNextWaypoint();
        r.memory.selectedAltitude = 500;
        r.gs.set(150);
        //Offset +2, 640 ft/NM: 4 NM to the target at 2 NM before DELTA: 500 + 640 * 4 = 3060
        r.vnav.setOffset(2);
        at(r, 2);
        r.vnav.setVerticalSpeed(-1600);
        expect(r.memory.state).toBe(VnavState.Active);
        expect(r.vnav.advisoryAltitude).toBeCloseTo(3060, 6);
        //1 NM past DELTA: 1 NM to the target, 500 + 640 = 1140
        r.nav.state.toFrom = FROM;
        at(r, 1);
        expect(r.memory.state).toBe(VnavState.Active);
        expect(r.vnav.advisoryAltitude).toBeCloseTo(1140, 6);
        //2 NM past: the end
        at(r, 2);
        expectResetInputs(r, 500, 150);
    });

    //#705: in the turn the DTK is the next leg's, and the bearing to the waypoint of the turn is more than 90 degrees off it. It is not passed, so the
    //offset still counts from it on. The engine flies here, straight on along the leg at 160 kt
    it('a non-zero offset in an anticipated turn of 120 degrees counts to the waypoint and on, up to the sequencing', () => {
        const turnAt = {lat: 47, lon: 8.5};
        const a = pointFrom(turnAt, 270, 15);
        const c = pointFrom(turnAt, 210, 15);
        const r = rig(false);
        const nav = fakeNav({...pointFrom(turnAt, 270, 5), groundspeed: 160, trackTrue: 90, turnAnticipation: true});
        const fpl0 = nav.state.activeWaypoint.fpl0;
        [intersection('TAA', a.lat, a.lon), intersection('TBB', turnAt.lat, turnAt.lon), intersection('TCC', c.lat, c.lon)]
            .forEach((wpt, idx) => fpl0.insertLeg(idx, {wpt, type: KLNLegType.USER}));
        nav.state.activeWaypoint.activateFpl0();
        nav.state.onCourse = true;
        nav.tick();
        r.memory.selectedAltitude = 500;
        r.gs.set(160);
        const vnav = new Vnav(r.memory, nav.state, fpl0, nav.gps, () => r.from.get(), r.gs, r.from);
        vnav.setOffset(2);
        vnav.tick();
        vnav.setVerticalSpeed(-1600);
        expect(r.memory.state).toBe(VnavState.Active);

        let largest = 0;
        for (let s = 1; s < 300; s++) {
            const pos = pointFrom(turnAt, 270, Math.max(5 - s * 160 / 3600, 0));
            nav.move(pos.lat, pos.lon);
            nav.tick();
            vnav.tick();
            if (nav.state.activeWaypoint.getActiveWpt()!.icaoStruct.ident !== 'TBB') {
                break;
            }
            largest = Math.max(largest, angleBetween(nav.state.bearingToActive, nav.state.desiredTrack!));
            //1600 * 60 / 160 = 600 ft/NM down to 500 ft, 2 NM behind TBB
            expect(vnav.advisoryAltitude).toBeCloseTo(500 + 600 * (distanceNm(pos, turnAt) + 2), 0);
        }
        expect(nav.state.activeWaypoint.getActiveWpt()!.icaoStruct.ident).toBe('TCC');
        expect(largest).toBeGreaterThan(90); //Precondition
    });
});

describe('the waypoint and the offset (9.1)', () => {
    it('the offset is capped by the whole NM of the next leg less 1, 99 at the last waypoint; a step to a lower cap clamps (C2)', () => {
        const r = rig();
        //BRAVO to CHRLY is 92.2 NM: the trainer read +91
        expect(r.vnav.shownWaypoint()).toBe(BRAVO);
        expect(r.vnav.offsetCap()).toBe(91);
        r.vnav.setOffset(95);
        expect(r.memory.offsetNm).toBe(91);
        r.vnav.setOffset(-150);
        expect(r.memory.offsetNm).toBe(-99);

        //CHRLY to DELTA is 40 NM: 39
        r.vnav.stepWaypoint(1);
        expect(r.vnav.shownWaypoint()).toBe(CHRLY);
        expect(r.vnav.offsetCap()).toBe(39);
        //DELTA is the last waypoint: 99, and the selector stops there
        r.vnav.stepWaypoint(1);
        r.vnav.stepWaypoint(1);
        expect(r.vnav.shownWaypoint()).toBe(DELTA);
        expect(r.vnav.offsetCap()).toBe(99);
        r.vnav.setOffset(95);
        expect(r.memory.offsetNm).toBe(95);
        r.vnav.stepWaypoint(-1);
        expect(r.vnav.shownWaypoint()).toBe(CHRLY);
        expect(r.memory.offsetNm).toBe(39);
        //The selector stops at the active waypoint
        r.vnav.stepWaypoint(-1);
        r.vnav.stepWaypoint(-1);
        expect(r.vnav.shownWaypoint()).toBe(BRAVO);
        expect(r.memory.waypointLeg).toBe(null);
    });

    it('the choosable waypoints: the active one, then the later FPL 0 waypoints; the active one alone in OBS mode and off the plan', () => {
        const r = rig();
        expect(r.vnav.choosableWaypoints()).toEqual([BRAVO, CHRLY, DELTA]);
        r.nav.state.navmode = NavMode.ENR_OBS;
        expect(r.vnav.choosableWaypoints()).toEqual([BRAVO]);
        expect(r.vnav.offsetCap()).toBe(99);
        r.nav.state.navmode = NavMode.ENR_LEG;
        directTo(r, XRAY);
        expect(r.vnav.choosableWaypoints()).toEqual([XRAY]);
        expect(r.vnav.offsetCap()).toBe(99);

        const none = rig(false);
        expect(none.vnav.choosableWaypoints()).toEqual([]);
        expect(none.vnav.offsetCap()).toBe(99);
        expect(none.vnav.shownWaypoint()).toBe(null);
        none.vnav.stepWaypoint(1);
        expect(none.vnav.shownWaypoint()).toBe(null);
    });
});

describe('the selector over a sequenced waypoint of the path', () => {
    it('a laid waypoint sequenced with a positive offset stands before the active one: back does nothing, forward gives the active one', () => {
        const r = rig();
        //As above: offset +5, active at 3 NM before BRAVO, BRAVO sequenced, 2 NM past it
        r.vnav.setOffset(5);
        at(r, 3);
        r.vnav.setVerticalSpeed(-1000);
        r.nav.state.activeWaypoint.sequenceToNextWaypoint();
        at(r, 90.2);
        expect(r.memory.state).toBe(VnavState.Active);
        expect(r.vnav.shownWaypoint()).toBe(BRAVO);
        expect(r.vnav.choosableWaypoints()).toEqual([CHRLY, DELTA]);

        r.vnav.stepWaypoint(-1);
        expect(r.memory.state).toBe(VnavState.Active);
        expect(r.vnav.shownWaypoint()).toBe(BRAVO);

        r.vnav.stepWaypoint(1);
        expect(r.memory.state).toBe(VnavState.Inactive);
        expect(r.vnav.shownWaypoint()).toBe(CHRLY);
        expect(r.memory.waypointLeg).toBe(null);
        //CHRLY to DELTA 40 NM: cap 39, the offset 5 stays
        expect(r.memory.offsetNm).toBe(5);
    });
});

describe('the chosen waypoint while VNAV is inactive', () => {
    it('a chosen waypoint deleted from FPL 0 gives way to the active one, the offset clamped to its cap; the from altitude stays', () => {
        const r = rig();
        r.vnav.stepWaypoint(1);
        r.vnav.stepWaypoint(1);
        r.vnav.setOffset(95);
        expect(r.vnav.shownWaypoint()).toBe(DELTA);
        r.nav.state.activeWaypoint.fpl0.deleteLeg(3);
        r.vnav.tick();
        expect(r.vnav.shownWaypoint()).toBe(BRAVO);
        expect(r.memory.waypointLeg).toBe(null);
        expect(r.memory.offsetNm).toBe(91);
        expect(r.from.get()).toBe(8000);
        //(2000 - 8000) * 120 / (60 * (50 + 91)) = -85.1 -> -100
        expect(r.vnav.requiredVerticalSpeed()).toBe(-100);
    });

    it('a Direct To again to the waypoint of a path laid off the plan keeps the path', () => {
        const r = rig();
        directTo(r, XRAY);
        //500 ft/NM, (50 - 12) / 120 * 3600 = 1140 s
        r.vnav.setVerticalSpeed(-1000);
        expect(r.memory.state).toBe(VnavState.Armed);
        directTo(r, XRAY);
        at(r, 50);
        expect(r.memory.state).toBe(VnavState.Armed);
        expect(r.vnav.timeToStart).toBeCloseTo(1140, 6);
        expect(r.vnav.shownWaypoint()).toBe(XRAY);
    });

    it('after a Direct To again to the waypoint of a path laid off the plan, a click on the waypoint keeps the path, as on the active waypoint', () => {
        const r = rig();
        directTo(r, XRAY);
        r.vnav.setVerticalSpeed(-1000);
        expect(r.memory.state).toBe(VnavState.Armed);
        directTo(r, XRAY); //A new leg object of the same waypoint
        at(r, 50);
        expect(r.memory.waypointLeg).not.toBe(r.nav.state.activeWaypoint.getActiveLeg()); //Precondition

        //The one choosable waypoint: either way the selector stops at its ends (4-19)
        r.vnav.stepWaypoint(1);
        r.vnav.stepWaypoint(-1);

        expect(r.memory.state).toBe(VnavState.Armed);
        expect(r.vnav.timeToStart).toBeCloseTo(1140, 6);
        expect(r.vnav.shownWaypoint()).toBe(XRAY);
    });
});

describe('FPL 0 edited while VNAV is armed to a later waypoint (Review Focus 3)', () => {
    /**
     * Armed to DELTA: 50 + 92.2 + 40 = 182.2 NM to it; 500 ft/NM, start 12 NM before it; (182.2 - 12) / 120 * 3600 =
     * 5106 s
     */
    function armedToDelta(): Rig {
        const r = rig();
        r.vnav.stepWaypoint(1);
        r.vnav.stepWaypoint(1);
        expect(r.vnav.shownWaypoint()).toBe(DELTA);
        r.vnav.setVerticalSpeed(-1000);
        expect(r.memory.state).toBe(VnavState.Armed);
        expect(r.vnav.timeToStart).toBeCloseTo(5106, 4);
        return r;
    }

    it('the VNAV leg deleted from FPL 0: the reset', () => {
        const r = armedToDelta();
        r.nav.state.activeWaypoint.fpl0.deleteLeg(3);
        r.vnav.tick();
        expectResetInputs(r, 2000, 120);
        expect(r.vnav.shownWaypoint()).toBe(BRAVO);
    });

    it('a leg inserted before it: still armed, the time grows by the new distance over the groundspeed', () => {
        const r = armedToDelta();
        //ECHO 10 NM beyond DELTA, between CHRLY and DELTA: CHRLY-ECHO 50 + ECHO-DELTA 10 in place of CHRLY-DELTA 40, 20 NM
        //more: 20 / 120 * 3600 = 600 s
        const echoPos = pointFrom(CHRLY_POS, 90, 50);
        r.nav.state.activeWaypoint.fpl0.insertLeg(3, {wpt: intersection('ECHO', echoPos.lat, echoPos.lon), type: KLNLegType.USER});
        r.vnav.tick();
        expect(r.nav.state.activeWaypoint.getActiveWpt()).toBe(BRAVO);
        expect(r.memory.state).toBe(VnavState.Armed);
        expect(r.vnav.timeToStart).toBeCloseTo(5706, 4);
        expect(r.vnav.shownWaypoint()).toBe(DELTA);
    });

    it('a Direct To off the plan: the reset', () => {
        const r = armedToDelta();
        directTo(r, XRAY);
        r.vnav.tick();
        expectResetInputs(r, 2000, 120);
        expect(r.vnav.shownWaypoint()).toBe(XRAY);
    });

    it('OBS mode: the reset (#338)', () => {
        const r = armedToDelta();
        r.nav.state.navmode = NavMode.ENR_OBS;
        r.vnav.tick();
        expectResetInputs(r, 2000, 120);
    });

    it('the active waypoint sequenced: still armed to DELTA (the trainer, 2026-10-24)', () => {
        const r = armedToDelta();
        r.nav.state.activeWaypoint.sequenceToNextWaypoint();
        //92 NM to CHRLY: 92 + 40 - 12 = 120 NM to the start, 3600 s
        at(r, 92);
        expect(r.memory.state).toBe(VnavState.Armed);
        expect(r.vnav.timeToStart).toBeCloseTo(3600, 4);
    });
});

describe('the navigation flagged (#514)', () => {
    it('keeps the state and the path; the time and the advisory altitude are null until the distance returns', () => {
        const r = rig();
        r.vnav.setVerticalSpeed(-1000);
        at(r, null);
        expect(r.memory.state).toBe(VnavState.Armed);
        expect(r.vnav.timeToStart).toBe(null);
        expect(r.vnav.advisoryAltitude).toBe(null);
        expect(r.memory.slopeFtPerNm).toBe(500);
        //(40 - 12) / 120 * 3600 = 840 s
        at(r, 40);
        expect(r.vnav.timeToStart).toBeCloseTo(840, 6);

        //Active: 2000 + 500 * 10 = 7000
        at(r, 10);
        expect(r.memory.state).toBe(VnavState.Active);
        expect(r.vnav.advisoryAltitude).toBeCloseTo(7000, 6);
        at(r, null);
        expect(r.memory.state).toBe(VnavState.Active);
        expect(r.vnav.advisoryAltitude).toBe(null);
        expect(r.vnav.timeToStart).toBe(null);
    });
});
