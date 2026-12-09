import {ICAO} from '@microsoft/msfs-sdk';
import {describe, expect, it} from 'vitest';
import {fakeNav} from '@klncore/testing/nav/fakeNav';
import {VolatileMemory} from '../../../src/data/VolatileMemory';
import {NavMode, NavState} from '@klncore/data/NavState';
import {airport} from '@klncore/testing/navdata/builders';
import {KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {VnavState} from '../../../src/data/Vnav';

/** A memory over a navigation state, with FPL 0 its only plan */
function memoryOver(nav: NavState): VolatileMemory {
    return new VolatileMemory(nav, [nav.activeWaypoint.fpl0]);
}

/** A memory over the core's navigation state of a fake engine, which these tests do not look at */
function newMemory(): VolatileMemory {
    return memoryOver(fakeNav({lat: 47, lon: 8, groundspeed: 0, trackTrue: 0}).state);
}

describe('VolatileMemory', () => {
    it('forgets a placeholder choice at reset, in the same Map', () => {
        const memory = newMemory();
        const choices = memory.placeholderChoice;
        choices.set('NAV 4', 2);
        expect(memory.placeholderChoice.get('NAV 4')).toBe(2);

        memory.reset({isPowered: true, timeSincePowerChange: 0});

        expect(memory.placeholderChoice).toBe(choices);
        expect(choices.size).toBe(0);
    });

    it('resets aptPage and bearingTo.apt at a power-on', () => {
        const memory = newMemory();
        const page = memory.aptPage;
        expect(memory.bearingTo.apt).toBe(true);
        expect(page).toEqual({facility: null, ident: '', lastMatch: null, nearest: false});
        page.ident = 'KAIG';
        page.nearest = true;
        page.lastMatch = ICAO.value('A', 'K1', '', 'KAIG');
        memory.bearingTo.apt = false;
        memory.bearingTo.vor = false;

        memory.reset({isPowered: true, timeSincePowerChange: 0});

        expect(memory.aptPage).toBe(page);
        expect(page).toEqual({facility: null, ident: '', lastMatch: null, nearest: false});
        expect(memory.bearingTo).toEqual({vor: true, ndb: true, int: true, apt: true, usr: true});
    });

    it('resets the choices of NAV 1 to the first at a power-on', () => {
        const memory = newMemory();
        expect([memory.nav1Line2, memory.nav1Line4]).toEqual([0, 0]);
        memory.nav1Line2 = 2;
        memory.nav1Line4 = 1;

        memory.reset({isPowered: true, timeSincePowerChange: 0});

        expect([memory.nav1Line2, memory.nav1Line4]).toEqual([0, 0]);
    });

    it('resets usrPage with its creation and bearingTo.usr at a power-on, in the same object', () => {
        const memory = newMemory();
        const page = memory.usrPage;
        expect(memory.bearingTo.usr).toBe(true);
        expect(page).toEqual({facility: null, ident: '', lastMatch: null, nearest: false, creation: null});
        page.ident = 'ZQA';
        page.nearest = true;
        page.lastMatch = ICAO.value('U', 'XX', '', 'ZQA');
        page.creation = {latitude: 44, longitude: null, reference: null, radial: null, distance: null};
        memory.bearingTo.usr = false;

        memory.reset({isPowered: true, timeSincePowerChange: 0});

        expect(memory.usrPage).toBe(page);
        expect(page).toEqual({facility: null, ident: '', lastMatch: null, nearest: false, creation: null});
        expect(memory.bearingTo.usr).toBe(true);
    });

    it('resets the state of NAV 4 in place at a power-on (the KLN 89 trainer, 2026-12-08)', () => {
        const memory = newMemory();
        const state = memory.nav4;
        const fresh = {
            sua: false, declutter: false, menuOpen: false, autoRangeNm: null, autoShownAtCursor: false, autoFrom: null,
            autoLeg: null,
        };
        expect(state).toEqual(fresh);
        state.sua = true;
        state.declutter = true;
        state.menuOpen = true;
        state.autoRangeNm = 7;
        state.autoShownAtCursor = true;
        state.autoFrom = {} as typeof state.autoFrom;
        state.autoLeg = {} as typeof state.autoLeg;

        memory.reset({isPowered: true, timeSincePowerChange: 0});

        expect(memory.nav4).toBe(state);
        expect(state).toEqual(fresh);
    });

    it('resets ALT 2\'s VNAV in place at a power-on: inactive, selected 0, the active waypoint, offset and VS 0 (design of session 14, section 14)', () => {
        const memory = newMemory();
        const vnav = memory.vnav;
        const fresh = {
            state: VnavState.Inactive, selectedAltitude: 0, waypointLeg: null, targetWaypoint: null, offsetNm: 0,
            verticalSpeedFpm: 0, slopeFtPerNm: null, alertDone: false,
        };
        expect(vnav).toEqual(fresh);
        const wpt = airport('KAIG', 45, -89);
        vnav.state = VnavState.Active;
        vnav.selectedAltitude = 4500;
        vnav.waypointLeg = {wpt, type: KLNLegType.USER};
        vnav.targetWaypoint = wpt;
        vnav.offsetNm = -3;
        vnav.verticalSpeedFpm = -800;
        vnav.slopeFtPerNm = 400;
        vnav.alertDone = true;

        memory.reset({isPowered: true, timeSincePowerChange: 10_000});

        expect(memory.vnav).toBe(vnav);
        expect(vnav).toEqual(fresh);
    });

    it('keeps the manual variation over a power-off of 5 minutes and less (4-47)', () => {
        const memory = newMemory();
        const state = memory.magvar;
        expect([state.manual, state.userMagvar]).toEqual([false, 0]);
        state.manual = true;
        state.userMagvar = 20;

        memory.reset({isPowered: true, timeSincePowerChange: 5 * 60 * 1000});

        expect(memory.magvar).toBe(state);
        expect([state.manual, state.userMagvar]).toEqual([true, 20]);
    });

    it('drops the manual variation after a power-off of more than 5 minutes and after a memory loss (4-47)', () => {
        for (const evt of [{isPowered: true, timeSincePowerChange: 5 * 60 * 1000 + 1}, {isPowered: true, timeSincePowerChange: 0, memoryLost: true}]) {
            const memory = newMemory();
            const state = memory.magvar;
            state.manual = true;
            state.userMagvar = 20;

            memory.reset(evt);

            expect(memory.magvar).toBe(state);
            expect([state.manual, state.userMagvar]).toEqual([false, 0]);
        }
    });

    it('gives the active waypoint as the OBS waypoint in OBS mode only', () => {
        const fake = fakeNav({lat: 47, lon: 8, groundspeed: 0, trackTrue: 0});
        const memory = memoryOver(fake.state);
        const target = airport('KNNN', 47.5, 8);
        fake.state.activeWaypoint.directTo(airport('KHOM', 47, 8), target);
        expect(memory.magvar.obsWaypoint()).toBeNull();
        fake.state.navmode = NavMode.ENR_OBS;
        expect(memory.magvar.obsWaypoint()).toBe(target);
        fake.state.navmode = NavMode.ARM_OBS;
        expect(memory.magvar.obsWaypoint()).toBe(target);
        fake.state.navmode = NavMode.ARM_LEG;
        expect(memory.magvar.obsWaypoint()).toBeNull();
    });

    it('resets the CAL memory in place at a power-on', () => {
        const memory = newMemory();
        const cal = memory.cal;
        const fresh = {
            tripFrom: null, tripTo: null, alarmMinute: null, alarmArmed: false, elapsedMinutes: 0, lastClockMinute: null,
            cal8Wpt: null, cal8Entered: false, cal8Date: null, cal8Zone: null,
        };
        expect(cal).toEqual(fresh);
        cal.tripFrom = airport('KAIG', 45, -89);
        cal.tripTo = airport('KAIG', 45, -89);
        cal.alarmMinute = 725;
        cal.alarmArmed = true;
        cal.elapsedMinutes = 42;
        cal.lastClockMinute = 700;
        cal.cal8Wpt = airport('KAIG', 45, -89);
        cal.cal8Entered = true;
        cal.cal8Date = {year: 2026, month: 11, day: 9};
        cal.cal8Zone = 3;

        memory.reset({isPowered: true, timeSincePowerChange: 1_000});

        expect(memory.cal).toBe(cal);
        expect(cal).toEqual(fresh);
    });
});
