import {describe, expect, it} from 'vitest';
import {ICAO, UserFacilityUtils} from '@microsoft/msfs-sdk';
import {ArmGPSApproachMessage, IfRequiredSelectObsMessage, PressAltToSetBaroMessage} from '../../../src/data/ApproachMessages';
import {NavMode} from '../../../src/data/NavState';
import {KLNFixType, KLNFlightplanLeg, KLNLegType} from '../../../src/data/flightplan/Flightplan';
import {FakeNav, fakeNav} from '../../../testing/nav/fakeNav';
import {intersection} from '../../../testing/navdata/builders';

// The approach reminders over the core's fake navigation (testing/nav/fakeNav.ts): its NavState with a real FPL 0 and
// active waypoint, and its ModeController. The engine itself is not ticked: the messages read only the state it writes
// (the mode, the distance to the active waypoint), and the test writes that state directly, so that 3 and 3.1 NM are
// exact

const ENTRY = intersection('ENTRY', 47, 8);
const FIX = intersection('FIXAA', 47, 8.2);
const MAP = intersection('MAPAA', 47, 8.4);

const app = (wpt: typeof FIX, fixType?: KLNFixType, askObs?: boolean): KLNFlightplanLeg => ({wpt, type: KLNLegType.APP, fixType, askObs});

/** The fake navigation with the legs in FPL 0 and the leg at activeIdx active, as a Direct To from the aircraft makes it */
function navWith(legs: KLNFlightplanLeg[], activeIdx: number): FakeNav {
    const nav = fakeNav({lat: 47, lon: 7.9, groundspeed: 120, trackTrue: 90});
    const active = nav.state.activeWaypoint;
    active.fpl0.loadLegs(legs);
    const here = UserFacilityUtils.createFromLatLon(ICAO.value('U', 'XX', '', ''), 47, 7.9, true);
    active.directToFlightplanIndex(here, activeIdx);
    return nav;
}

describe('ArmGPSApproachMessage', () => {
    /** The answer after one tick, with the FAF (or the legs given) active in a mode at a distance */
    const arm = (navmode: NavMode, dist: number | null, legs: KLNFlightplanLeg[] = [app(ENTRY), app(FIX, KLNFixType.FAF), app(MAP, KLNFixType.MAP)], activeIdx = 1) => {
        const nav = navWith(legs, activeIdx);
        const message = new ArmGPSApproachMessage(['T'], nav.state);
        nav.state.navmode = navmode;
        nav.state.distToActive = dist;
        message.tick();
        return message.isConditionValid();
    };

    it('takes the message text first, as the unit gives it', () => {
        const nav = navWith([app(FIX, KLNFixType.FAF)], 0);
        expect(new ArmGPSApproachMessage(['T'], nav.state).message).toEqual(['T']);
    });

    it('shows 3 NM before the FAF in ENR-LEG (KLN 90B B-1, KLN 89 B-1)', () => {
        expect(arm(NavMode.ENR_LEG, 3)).toBe(true);
    });

    it('does not show 3.01 or 3.1 NM before the FAF (KLN 90B B-1, KLN 89 B-1)', () => {
        expect(arm(NavMode.ENR_LEG, 3.01)).toBe(false);
        expect(arm(NavMode.ENR_LEG, 3.1)).toBe(false);
    });

    // En route in OBS mode the approach is not armed either, as in ENR-LEG
    it('shows 3 NM before the FAF in ENR-OBS too (characterization)', () => {
        expect(arm(NavMode.ENR_OBS, 3)).toBe(true);
    });

    it('does not show while the approach is armed (KLN 90B B-1, KLN 89 B-1)', () => {
        expect(arm(NavMode.ARM_LEG, 3)).toBe(false);
    });

    // Without a position (the NAV flag) the distance is null, which is not within the 3 NM
    it('does not show without a distance to the FAF (#417)', () => {
        expect(arm(NavMode.ENR_LEG, null)).toBe(false);
    });

    it('does not show before an IAF that is not the FAF (KLN 90B B-1, KLN 89 B-1)', () => {
        expect(arm(NavMode.ENR_LEG, 3, [app(ENTRY), app(FIX, KLNFixType.IAF), app(MAP, KLNFixType.FAF)], 1)).toBe(false);
    });

    // The fix that is IAF and FAF is two legs, its IAF copy first: the reminder comes before the IAF copy already
    it('shows before the IAF copy of a fix that is IAF and FAF (#369)', () => {
        expect(arm(NavMode.ENR_LEG, 3, [app(ENTRY), app(FIX, KLNFixType.IAF), app(FIX, KLNFixType.FAF), app(MAP, KLNFixType.MAP)], 1)).toBe(true);
    });

    it('computes in tick and only answers in isConditionValid (characterization)', () => {
        const nav = navWith([app(ENTRY), app(FIX, KLNFixType.FAF)], 1);
        const message = new ArmGPSApproachMessage(['T'], nav.state);
        nav.state.distToActive = 3;
        expect(message.isConditionValid()).toBe(false); // Not ticked yet
        message.tick();
        expect(message.isConditionValid()).toBe(true);
        nav.state.distToActive = 5;
        expect(message.isConditionValid()).toBe(true); // Not ticked: asking changes nothing
        message.tick();
        expect(message.isConditionValid()).toBe(false);
    });
});

describe('IfRequiredSelectObsMessage', () => {
    /** The answer after one tick, with a leg active in a mode at a distance */
    const obs = (dist: number | null, askObs: boolean, navmode = NavMode.ENR_LEG) => {
        const nav = navWith([app(ENTRY), app(FIX, KLNFixType.IAF, askObs), app(MAP, KLNFixType.FAF)], 1);
        const message = new IfRequiredSelectObsMessage(['T'], nav.state, nav.modeController);
        nav.state.navmode = navmode;
        nav.state.distToActive = dist;
        message.tick();
        return message.isConditionValid();
    };

    it('takes the message text first, as the unit gives it', () => {
        const nav = navWith([app(FIX)], 0);
        expect(new IfRequiredSelectObsMessage(['T'], nav.state, nav.modeController).message).toEqual(['T']);
    });

    it('shows 4 NM before a fix of a course reversal in Leg mode (KLN 90B B-2, KLN 89 B-3, 5-15)', () => {
        expect(obs(4, true)).toBe(true);
    });

    it('does not show 4.01 or 4.1 NM before it (KLN 90B B-2, KLN 89 B-3, 5-15)', () => {
        expect(obs(4.01, true)).toBe(false);
        expect(obs(4.1, true)).toBe(false);
    });

    it('does not show before a fix without a course reversal (KLN 90B B-2, KLN 89 B-3)', () => {
        expect(obs(2, false)).toBe(false);
    });

    it('does not show in OBS mode (KLN 90B B-2, KLN 89 B-3, 5-15)', () => {
        expect(obs(2, true, NavMode.ENR_OBS)).toBe(false);
        expect(obs(2, true, NavMode.ARM_OBS)).toBe(false);
    });

    it('does not show without a distance to the fix (#417)', () => {
        expect(obs(null, true)).toBe(false);
    });
});

describe('PressAltToSetBaroMessage', () => {
    /** The message over the fake navigation, with the ALT page and the air data computer as the test sets them */
    function baro() {
        const nav = fakeNav({lat: 47, lon: 8, groundspeed: 120, trackTrue: 90});
        const world = {altPage: false, baroTransmitted: false};
        const message = new PressAltToSetBaroMessage(['T'], nav.state, () => world.altPage, () => world.baroTransmitted);
        const tickIn = (mode: NavMode): boolean => {
            nav.state.navmode = mode;
            message.tick();
            return message.isConditionValid();
        };
        return {nav, world, message, tickIn};
    }

    /** Armed from en route and answered on the ALT page, back on another page */
    function answeredAtArming() {
        const b = baro();
        expect(b.tickIn(NavMode.ENR_LEG)).toBe(false);
        expect(b.tickIn(NavMode.ARM_LEG)).toBe(true);
        b.world.altPage = true;
        expect(b.tickIn(NavMode.ARM_LEG)).toBe(false);
        b.world.altPage = false;
        return b;
    }

    it('takes the message text first, as the unit gives it', () => {
        expect(baro().message.message).toEqual(['T']);
    });

    it('does not show en route (KLN 90B 6-8, B-3; KLN 89 5-10, B-5)', () => {
        const b = baro();
        expect(b.tickIn(NavMode.ENR_LEG)).toBe(false);
        expect(b.tickIn(NavMode.ENR_OBS)).toBe(false);
        expect(b.tickIn(NavMode.ENR_LEG)).toBe(false);
    });

    it('shows at the arming, ENR-LEG to ARM-LEG, until the ALT page shows (KLN 90B 6-8, B-3; KLN 89 5-10, B-5)', () => {
        const b = baro();
        expect(b.tickIn(NavMode.ENR_LEG)).toBe(false);
        expect(b.tickIn(NavMode.ARM_LEG)).toBe(true);
        expect(b.tickIn(NavMode.ARM_LEG)).toBe(true);
        b.world.altPage = true;
        expect(b.tickIn(NavMode.ARM_LEG)).toBe(false);
        b.world.altPage = false;
        expect(b.tickIn(NavMode.ARM_LEG)).toBe(false); // Answered: it does not come back while still armed
    });

    // The KLN 90B's order: the arming asks, and the ALT page that shows in the same tick answers at once
    it('does not show at an arming while the ALT page already shows (characterization)', () => {
        const b = baro();
        expect(b.tickIn(NavMode.ENR_LEG)).toBe(false);
        b.world.altPage = true;
        expect(b.tickIn(NavMode.ARM_LEG)).toBe(false);
        b.world.altPage = false;
        expect(b.tickIn(NavMode.ARM_LEG)).toBe(false); // Answered at the arming: it does not come later either
    });

    it('shows at the arming in OBS, ENR-OBS to ARM-OBS (KLN 90B 6-8, B-3; KLN 89 5-10, B-5)', () => {
        const b = baro();
        expect(b.tickIn(NavMode.ENR_OBS)).toBe(false);
        expect(b.tickIn(NavMode.ARM_OBS)).toBe(true);
    });

    it('does not come back from ARM-LEG to ARM-OBS and back (#513)', () => {
        const b = answeredAtArming();
        expect(b.tickIn(NavMode.ARM_OBS)).toBe(false);
        expect(b.tickIn(NavMode.ARM_LEG)).toBe(false);
    });

    it('does not come back from APR-LEG to ARM-LEG (#513)', () => {
        const b = answeredAtArming();
        expect(b.tickIn(NavMode.APR_LEG)).toBe(false);
        expect(b.tickIn(NavMode.ARM_LEG)).toBe(false);
    });

    it('comes back at a new arming after en route (KLN 90B 6-8, B-3; KLN 89 5-10, B-5) (#513)', () => {
        const b = answeredAtArming();
        expect(b.tickIn(NavMode.ENR_LEG)).toBe(false);
        expect(b.tickIn(NavMode.ARM_LEG)).toBe(true);
    });

    // KLN 90B 6-8, KLN 89 5-10: not given while an air data computer supplies the barometric pressure
    it('does not show while an air data computer sends the barometer (KLN 90B 6-8, KLN 89 5-10)', () => {
        const b = baro();
        b.world.baroTransmitted = true;
        expect(b.tickIn(NavMode.ENR_LEG)).toBe(false);
        expect(b.tickIn(NavMode.ARM_LEG)).toBe(false);
        expect(b.tickIn(NavMode.ARM_LEG)).toBe(false);
    });

    // A power-on starts in ENR-LEG, and the mode controller ticks before the message: within 30 NM it arms again in the
    // first tick, so the message never sees the ENR-LEG. onPowerOff makes it take ENR-LEG as the last mode, and the
    // ARM-LEG of the first tick is an arming
    it('asks again at the first ARM-LEG after onPowerOff, its last mode ENR-LEG (#513)', () => {
        const b = answeredAtArming();
        b.message.onPowerOff();
        expect(b.tickIn(NavMode.ARM_LEG)).toBe(true);
    });

    it('clears its condition at onPowerOff, before the next tick (characterization)', () => {
        const b = baro();
        b.tickIn(NavMode.ENR_LEG);
        expect(b.tickIn(NavMode.ARM_LEG)).toBe(true); // Precondition: asked and not answered
        b.message.onPowerOff();
        expect(b.message.isConditionValid()).toBe(false);
    });

    it('computes in tick and only answers in isConditionValid (characterization)', () => {
        const b = baro();
        b.tickIn(NavMode.ENR_LEG);
        b.nav.state.navmode = NavMode.ARM_LEG;
        expect(b.message.isConditionValid()).toBe(false); // Not ticked yet
        b.message.tick();
        expect(b.message.isConditionValid()).toBe(true);
        b.world.altPage = true;
        expect(b.message.isConditionValid()).toBe(true); // Not ticked: asking changes nothing
        b.message.tick();
        expect(b.message.isConditionValid()).toBe(false);
    });
});
