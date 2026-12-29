import {describe, expect, it} from 'vitest';
import {ICAO, UserFacilityUtils} from '@microsoft/msfs-sdk';
import {halForMode, ModeEvents} from '../../../src/services/ModeController';
import {NavMode} from '../../../src/data/NavState';
import {fakeNav, FakeNav} from '../../../testing/nav/fakeNav';
import {airport, intersection} from '../../../testing/navdata/builders';
import {pointFrom} from '../../../testing/navdata/geometry';
import {KLNFixType, KLNLegType} from '../../../src/data/flightplan/Flightplan';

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

// The step of the CDI scale follows from the mode, the distance and the self-test (docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md,
// 5.1, 5.2 and 5.6). The scale's own rules are held by CdiScale.test.ts, and the modes of a flown approach by the units' tests
describe('ModeController sets the step of the CDI scale', () => {
    const APT = airport('KAPT', 47, 8);

    /** The engine `nm` north of KAPT, with an approach to it in FPL 0 */
    function nearApproach(nm: number): FakeNav {
        const at = pointFrom(APT, 0, nm);
        const nav = fakeNav({lat: at.lat, lon: at.lon, groundspeed: 120, trackTrue: 0});
        const app = (ident: string, northNm: number, fixType: KLNFixType) => {
            const fix = pointFrom(APT, 0, northNm);
            return {wpt: intersection(ident, fix.lat, fix.lon), type: KLNLegType.APP, parentFacility: APT, fixType};
        };
        nav.state.activeWaypoint.fpl0.insertLeg(0, app('FAFIX', 5, KLNFixType.FAF));
        nav.state.activeWaypoint.fpl0.insertLeg(1, app('MAPIX', 0, KLNFixType.MAP));
        return nav;
    }

    /** `count` calculations, each after the second of fast runs before it, which move a ramp of the scale on (#643) */
    function ticks(nav: FakeNav, count: number): void {
        for (let i = 0; i < count; i++) {
            for (let run = 0; run < 10; run++) {
                nav.tickFast();
            }
            nav.tick();
        }
    }

    it('5 NM in arm beyond 30 NM, 1 NM within, and 5 NM again beyond, the mode staying arm', () => {
        const nav = nearApproach(31);
        nav.modeController.armApproachPressed();
        ticks(nav, 40);
        expect(nav.state.navmode).toBe(NavMode.ARM_LEG);
        expect(nav.state.xtkScale).toBe(5);

        const inside = pointFrom(APT, 0, 29);
        nav.move(inside.lat, inside.lon);
        ticks(nav, 1); // The ramp starts in this calculation
        expect(nav.state.xtkScale).toBe(5);
        ticks(nav, 15);
        expect(nav.state.xtkScale).toBeCloseTo(3, 6);
        ticks(nav, 15);
        expect(nav.state.xtkScale).toBe(1);

        const outside = pointFrom(APT, 0, 31);
        nav.move(outside.lat, outside.lon);
        ticks(nav, 31);
        expect(nav.state.xtkScale).toBe(5);
        expect(nav.state.navmode).toBe(NavMode.ARM_LEG);
    });

    // 5.5: the scale field follows once a second, as the KLN 89 trainer's
    it('the field shows the scale of each calculation, the law of that calculation too, and follows a key only with the next one', () => {
        const nav = nearApproach(6);
        const from = pointFrom(APT, 0, 10);
        nav.state.activeWaypoint.directToFlightplanIndex(intersection('START', from.lat, from.lon), 0);
        nav.state.navmode = NavMode.APR_LEG;
        ticks(nav, 7);
        expect(nav.state.cdiScale.shown).toBeCloseTo(0.65, 3); // 0.30 + 0.35 x 1 NM

        const nearer = pointFrom(APT, 0, 5.5);
        nav.move(nearer.lat, nearer.lon);
        ticks(nav, 1);
        expect(nav.state.cdiScale.shown).toBeCloseTo(0.475, 3);

        nav.move(from.lat, from.lon); // 5 NM before the FAF, so that approach active does not come back
        nav.modeController.armApproachPressed();
        nav.state.cdiScale.advance(0.5);
        expect(nav.state.cdiScale.shown).toBeCloseTo(0.475, 3);
        ticks(nav, 1);
        expect(nav.state.cdiScale.shown).toBe(nav.state.xtkScale);
        expect(nav.state.cdiScale.shown).toBeCloseTo(0.475 + 0.525 * 1.5 / 30, 3);
    });

    it('the field shows 5 NM in the self-test, also after a click', () => {
        const nav = nearApproach(20);
        ticks(nav, 11);
        nav.state.isSelfTestActive = true;
        ticks(nav, 1);
        expect(nav.state.cdiScale.shown).toBe(5);
        nav.state.cdiScale.click(true);

        ticks(nav, 1);

        expect(nav.state.cdiScale.shown).toBe(5);
    });

    // KLN 89 installation manual 2-7: a flight control system asks for the 0.3 NM scale, from the first moment of the change to it
    it('the chosen step goes to the outputs with the mode', () => {
        const nav = nearApproach(6);
        const from = pointFrom(APT, 0, 10);
        nav.state.activeWaypoint.directToFlightplanIndex(intersection('START', from.lat, from.lon), 0);
        ticks(nav, 1);
        expect(nav.outputs.lastArgs('setMode')).toEqual([NavMode.ARM_LEG, false, true, 1]);
        expect(nav.state.xtkScale).toBe(5); // Precondition: the scale in use is not the step

        nav.state.navmode = NavMode.APR_LEG;
        ticks(nav, 1);

        expect(nav.outputs.lastArgs('setMode')).toEqual([NavMode.APR_LEG, false, true, 0.3]);
    });

    it('with the key, before the next calculation', () => {
        const nav = nearApproach(20);

        nav.modeController.armApproachPressed();
        expect(nav.state.cdiScale.settled).toBe(false);
        expect(nav.state.cdiScale.chosenStep).toBe(1);
        nav.modeController.armApproachPressed();

        expect(nav.state.navmode).toBe(NavMode.ENR_LEG);
        expect(nav.state.cdiScale.chosenStep).toBe(5);
    });

    // An approach arms on the pages before the self-test too, and the pilot may approve that within seconds
    it('5 NM at once in the self-test, whatever ramp ran before it, and the arming ramp starts from there after it', () => {
        const nav = nearApproach(20);
        ticks(nav, 11);
        expect(nav.state.xtkScale).toBeLessThan(4); // Precondition: the arming ramp is under way

        nav.state.isSelfTestActive = true;
        ticks(nav, 1);
        expect(nav.outputs.lastArgs('setXTK')).toEqual([-2.5, 5]);
        expect(nav.state.xtkScale).toBe(5);
        expect(nav.state.cdiScale.settled).toBe(true);
        nav.state.isSelfTestActive = false;
        ticks(nav, 1);
        expect(nav.state.xtkScale).toBe(5); // The ramp starts in this calculation
        ticks(nav, 15);
        expect(nav.state.xtkScale).toBeCloseTo(3, 6);
    });

    // #670: the MAP is the last leg here, which a lookup from the index -1 of a Direct To outside FPL 0 would still find
    it('has no MAP ahead in approach active without an active leg in FPL 0', () => {
        const nav = nearApproach(6);
        const at = pointFrom(APT, 0, 10);
        const outside = intersection('OUTSD', at.lat, at.lon);
        nav.state.activeWaypoint.directTo(outside, outside);
        nav.state.navmode = NavMode.APR_LEG;

        ticks(nav, 1);

        expect(nav.state.navmode).toBe(NavMode.ARM_LEG);
    });

    it('5 NM during the self-test, also with a key of the aircraft', () => {
        const nav = nearApproach(20);
        nav.state.isSelfTestActive = true;
        ticks(nav, 40);
        expect(nav.state.navmode).toBe(NavMode.ARM_LEG);
        expect(nav.state.xtkScale).toBe(5);
        nav.modeController.setExternalObsMode(true); // A key of the aircraft during it starts no ramp either
        expect(nav.state.cdiScale.settled).toBe(true);

        nav.state.isSelfTestActive = false;
        ticks(nav, 16);
        expect(nav.state.xtkScale).toBeCloseTo(3, 6);
        expect(nav.outputs.lastArgs('setXTK')![1]).toBeCloseTo(3, 6);
    });

    // 1 NM before the FAF at 120 kt: the law is 0.65, and 5 s later 0.30 + 0.35 x (1 - 0.1667) = 0.5917. The aircraft stands here
    it('5 NM in a self-test during approach active, and the 5 s to the law after it', () => {
        const nav = nearApproach(6);
        const from = pointFrom(APT, 0, 10);
        nav.state.activeWaypoint.directToFlightplanIndex(intersection('START', from.lat, from.lon), 0);
        nav.state.navmode = NavMode.APR_LEG;
        ticks(nav, 7);
        expect(nav.state.xtkScale).toBeCloseTo(0.65, 3); // Precondition: under the law

        nav.state.isSelfTestActive = true;
        for (let i = 0; i < 3; i++) {
            ticks(nav, 1);
            expect(nav.state.xtkScale).toBe(5);
            expect(nav.state.cdiScale.settled).toBe(true);
        }
        nav.state.isSelfTestActive = false;
        ticks(nav, 1);
        expect(nav.state.navmode).toBe(NavMode.APR_LEG);
        expect(nav.state.xtkScale).toBe(5);
        ticks(nav, 2);
        expect(nav.state.xtkScale).toBeCloseTo(5 - (5 - 0.5917) * 2 / 5, 3);
        ticks(nav, 2);
        expect(nav.state.xtkScale).toBeCloseTo(5 - (5 - 0.5917) * 4 / 5, 3);
        ticks(nav, 1);
        expect(nav.state.xtkScale).toBeCloseTo(0.65, 3);
    });
});
