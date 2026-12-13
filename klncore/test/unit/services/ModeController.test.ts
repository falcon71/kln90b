import {describe, expect, it} from 'vitest';
import {ICAO, UserFacilityUtils} from '@microsoft/msfs-sdk';
import {halForMode, ModeEvents} from '../../../src/services/ModeController';
import {NavMode} from '../../../src/data/NavState';
import {fakeNav, FakeNav} from '../../../testing/nav/fakeNav';
import {intersection} from '../../../testing/navdata/builders';

// #453: the alert limit of the RAIM check by flight phase, in NM. The values are literals of the design (5.2)
describe('halForMode', () => {
    it.each([
        [NavMode.ENR_LEG, 2],
        [NavMode.ENR_OBS, 2],
        [NavMode.ARM_LEG, 1],
        [NavMode.ARM_OBS, 1],
        [NavMode.APR_LEG, 0.3],
    ])('mode %d has the alert limit %d NM', (mode, expected) => {
        expect(halForMode(mode)).toBe(expected);
    });
});

/** The obsModeChanged events published from now on */
function obsModeEvents(nav: FakeNav): boolean[] {
    const events: boolean[] = [];
    nav.bus.getSubscriber<ModeEvents>().on('obsModeChanged').handle(isObs => events.push(isObs));
    return events;
}

// #593: a switch between Leg and OBS without an active waypoint (the hidden OBS mode, #537) changes no active waypoint,
// so a unit whose planner content reads the mode needs an event of the switch itself
describe('ModeController publishes obsModeChanged', () => {
    it('when the external switch enters and leaves OBS mode without an active waypoint', () => {
        const nav = fakeNav({lat: 47, lon: 8, groundspeed: 120, trackTrue: 90});
        const events = obsModeEvents(nav);

        nav.modeController.setExternalObsMode(true);
        expect(nav.modeController.isObsModeActive()).toBe(true); // Precondition: the hidden OBS mode
        expect(nav.state.activeWaypoint.getActiveWpt()).toBeNull(); // Precondition
        nav.modeController.setExternalObsMode(false);

        expect(events).toEqual([true, false]);
    });

    it('not when the external switch repeats the mode', () => {
        const nav = fakeNav({lat: 47, lon: 8, groundspeed: 120, trackTrue: 90});
        const events = obsModeEvents(nav);

        nav.modeController.setExternalObsMode(false);

        expect(events).toEqual([]);
    });

    it('also with an active waypoint, on MOD 2 and MOD 1 of the KLN 90B', () => {
        const nav = fakeNav({lat: 47, lon: 8, groundspeed: 120, trackTrue: 90});
        const from = UserFacilityUtils.createFromLatLon(ICAO.value('U', 'XX', '', ''), 47, 8, true);
        nav.state.activeWaypoint.directTo(from, intersection('TARGT', 47, 8.5));
        const events = obsModeEvents(nav);

        nav.modeController.switchToEnrObsMode();
        nav.modeController.switchToEnrLegMode();

        expect(events).toEqual([true, false]);
    });
});
