import {describe, expect, it, vi} from 'vitest';
import {Facility, ICAO, UserFacilityUtils} from '@microsoft/msfs-sdk';
import {FakeNav, fakeNav} from '@klncore/testing/nav/fakeNav';
import {intersection} from '@klncore/testing/navdata/builders';
import {courseDeg, pointFrom} from '@klncore/testing/navdata/geometry';
import {KLNFlightplanLeg, KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {MessageHandler} from '@klncore/data/MessageHandler';
import {KLNMagvar} from '@klncore/data/navdata/KLNMagvar';
import {NavMode} from '@klncore/data/NavState';
import {CourseMessage, courseChanged} from '../../../src/data/CourseMessage';

/*
 * The message `GPS Course is nnn` and the degree sign after a Direct To (KLN 89 B-3; design of session 8b, section 7.5). The trainer of
 * 2026-12-06: a recentering raised nothing at 0 and 4 degrees of change and the message at 10; two Direct Tos before reading
 * gave one entry with the newer course. The engine is the core's over fake sensors with the variation 0, so the
 * magnetic desired track is the true course.
 */

const START = {lat: 47, lon: 8};
const NORTH = intersection('NORTH', 48, 8);
const EAST = intersection('EAST', 47, 9);

describe('courseChanged, the rule of more than 5\u00B0 (B-3)', () => {
    it('no former track: changed', () => {
        expect(courseChanged(null, 10)).toBe(true);
    });

    it('5\u00B0 is no change, 6\u00B0 is, in both directions', () => {
        expect(courseChanged(100, 105)).toBe(false);
        expect(courseChanged(100, 106)).toBe(true);
        expect(courseChanged(100, 95)).toBe(false);
        expect(courseChanged(100, 94)).toBe(true);
    });

    it('a fraction above 5 is a change: the raw tracks are compared, not the whole degrees', () => {
        expect(courseChanged(100, 105.4)).toBe(true);
        expect(courseChanged(100, 94.6)).toBe(true);
        expect(courseChanged(359.6, 5)).toBe(true);
        expect(courseChanged(100.4, 105.3)).toBe(false);
    });

    it('across north the smaller angle counts, from both sides', () => {
        expect(courseChanged(358, 3)).toBe(false);
        expect(courseChanged(357, 3)).toBe(true);
        expect(courseChanged(3, 358)).toBe(false);
        expect(courseChanged(3, 357)).toBe(true);
    });
});

interface Rig {
    nav: FakeNav;
    handler: MessageHandler;
    course: CourseMessage;

    /** One calculation tick: the engine, then the course message, then the handler, as KLN89BCore orders them */
    tick(): void;

    /** The texts of the messages listed */
    texts(): string[];

    /** Whether the stub receiver has a fix */
    fix(valid: boolean): void;
}

function rig(): Rig {
    const nav = fakeNav({lat: START.lat, lon: START.lon, groundspeed: 120, trackTrue: 0});
    const handler = new MessageHandler();
    //The variation 0, as the engine's own (fakeNav): never ticked, it gives the model's 0
    const magvar = new KLNMagvar(() => nav.gps.coords, {userMagvar: 0, obsWaypoint: () => null});
    const course = new CourseMessage(nav.bus, nav.state, nav.modeController, magvar, handler);
    let valid = true;
    vi.spyOn(nav.gps, 'isValid').mockImplementation(() => valid);
    return {
        nav, handler, course,
        tick(): void {
            nav.tick();
            course.tick();
            handler.tick();
        },
        texts(): string[] {
            return handler.getMessages().map(m => m.message.join('/'));
        },
        fix(v: boolean): void {
            valid = v;
        },
    };
}

/** A Direct To from the aircraft's present position, as the Direct To page makes it */
function directTo(r: Rig, to: Facility): void {
    const here = r.nav.gps.coords;
    const from = UserFacilityUtils.createFromLatLon(ICAO.value('U', 'XX', '', 'd'), here.lat, here.lon, true);
    r.nav.state.activeWaypoint.directTo(from, to);
}

/** The text of the message for a course in whole degrees, written independently of the unit's format */
const text = (deg: number): string => `GPS Course is ${deg}\u00B0`;

/** The course from START to a waypoint in whole degrees */
const courseTo = (wpt: Facility): number => Math.round(courseDeg(START, wpt));

/** A waypoint 60 NM from START on the true course */
function ahead(ident: string, deg: number): Facility {
    const p = pointFrom(START, deg, 60);
    return intersection(ident, p.lat, p.lon);
}

/** Marks every listed message read, as the message page does, and runs a tick, which drops them */
function read(r: Rig): void {
    for (const m of r.handler.getMessages()) {
        m.seen = true;
    }
    r.tick();
    expect(r.texts()).toEqual([]);
}

describe('the course message (design of session 8b, section 7.5)', () => {
    it('a Direct To with nothing active posts the course, rounded to a whole degree', () => {
        const r = rig();
        const to = ahead('TGT', 123.6);
        directTo(r, to);
        r.tick();
        expect(courseTo(to)).toBe(124);
        expect(r.texts()).toEqual([text(124)]);
    });

    it('a course below 100\u00B0 is not padded, `%u` of the trainer\'s program (design of session 17, section 11)', () => {
        const r = rig();
        directTo(r, ahead('TGT', 3));
        r.tick();
        expect(r.texts()).toEqual(['GPS Course is 3\u00B0']);
    });

    it('a recentering on the same course posts nothing (the trainer, 2026-12-06: 0\u00B0)', () => {
        const r = rig();
        directTo(r, NORTH);
        r.tick();
        read(r);
        directTo(r, NORTH);
        r.tick();
        expect(r.texts()).toEqual([]);
    });

    it('a new Direct To 5\u00B0 off posts nothing, one more than 5\u00B0 off posts the new course (B-3)', () => {
        const r = rig();
        const a = ahead('A', 100);
        const b = ahead('B', 104.9);
        const c = ahead('C', 111.1);
        directTo(r, a);
        r.tick();
        read(r);
        expect(courseDeg(START, b) - courseDeg(START, a)).toBeLessThan(5);
        directTo(r, b);
        r.tick();
        expect(r.texts()).toEqual([]);
        // The former track is B's, the last tick's: about 6.2\u00B0 to C
        expect(courseDeg(START, c) - courseDeg(START, b)).toBeGreaterThan(6);
        directTo(r, c);
        r.tick();
        expect(r.texts()).toEqual([text(courseTo(c))]);
    });

    it('a newer course message replaces an unread one', () => {
        const r = rig();
        directTo(r, NORTH);
        r.tick();
        expect(r.texts()).toEqual([text(0)]);
        directTo(r, EAST);
        r.tick();
        expect(r.texts()).toEqual([text(courseTo(EAST))]);
    });

    it('two Direct Tos before a tick post one message with the newer course (the trainer, 2026-12-06)', () => {
        const r = rig();
        directTo(r, NORTH);
        directTo(r, EAST);
        r.tick();
        expect(r.texts()).toEqual([text(courseTo(EAST))]);
    });

    it('a cancel posts nothing, and disarms a Direct To that waits for its track', () => {
        const r = rig();
        r.fix(false);
        directTo(r, NORTH);
        r.tick();
        expect(r.texts()).toEqual([]);
        r.nav.state.activeWaypoint.cancelDirectTo();
        r.tick();
        r.fix(true);
        r.tick();
        r.tick();
        expect(r.texts()).toEqual([]);
    });

    it('a Direct To without a fix posts nothing until the fix gives a track, then the message once', () => {
        const r = rig();
        r.fix(false);
        directTo(r, EAST);
        r.tick();
        r.tick();
        expect(r.texts()).toEqual([]);
        r.fix(true);
        r.tick();
        expect(r.texts()).toEqual([text(courseTo(EAST))]);
        read(r);
        r.tick();
        expect(r.texts()).toEqual([]);
    });

    it('a Direct To while one waits compares with the track from before the first', () => {
        const r = rig();
        directTo(r, NORTH);
        r.tick();
        read(r);
        r.fix(false);
        r.tick();
        directTo(r, EAST);
        r.tick();
        directTo(r, ahead('N2', 2));
        r.fix(true);
        r.tick();
        // 0\u00B0 before, 2\u00B0 now: no message, although EAST came in between
        expect(r.texts()).toEqual([]);
    });

    it('the flag forgets the track: a Direct To right after it posts any course', () => {
        const r = rig();
        directTo(r, NORTH);
        r.tick();
        read(r);
        // The flag of a lost memory, and at once a Direct To on the same course, with no tick between
        r.nav.state.activeWaypoint.forgetAll();
        directTo(r, NORTH);
        r.tick();
        expect(r.texts()).toEqual([text(0)]);
    });

    it('an activation of FPL 0 and a sequencing outside the engine post nothing: neither arms it, and neither is a leg change of the engine', () => {
        const r = rig();
        const fpl0 = r.nav.state.activeWaypoint.fpl0;
        const user = (wpt: Facility): KLNFlightplanLeg => ({wpt, type: KLNLegType.USER});
        fpl0.insertLeg(0, user(intersection('P1', 46.5, 8)));
        fpl0.insertLeg(1, user(intersection('P2', 47.5, 8)));
        fpl0.insertLeg(2, user(intersection('P3', 47.5, 9)));
        r.nav.state.activeWaypoint.activateFpl0();
        r.tick();
        expect(r.nav.state.activeWaypoint.getActiveWpt()?.icaoStruct.ident).toBe('P2');
        expect(r.nav.state.desiredTrack).not.toBeNull();
        r.nav.state.activeWaypoint.sequenceToNextWaypoint();
        r.tick();
        expect(r.nav.state.activeWaypoint.getActiveWpt()?.icaoStruct.ident).toBe('P3');
        expect(r.texts()).toEqual([]);
    });

    it('a cancel onto FPL 0 posts nothing, also when the Direct To still waited for its track', () => {
        const r = rig();
        const fpl0 = r.nav.state.activeWaypoint.fpl0;
        const user = (wpt: Facility): KLNFlightplanLeg => ({wpt, type: KLNLegType.USER});
        fpl0.insertLeg(0, user(intersection('P1', 46.5, 8)));
        fpl0.insertLeg(1, user(intersection('P2', 47.5, 8)));
        r.fix(false);
        directTo(r, EAST);
        r.tick();
        // The cancel activates the nearest leg of FPL 0: a waypoint is active, but no Direct To
        r.nav.state.activeWaypoint.cancelDirectTo();
        expect(r.nav.state.activeWaypoint.getActiveWpt()?.icaoStruct.ident).toBe('P2');
        r.fix(true);
        r.tick();
        r.tick();
        expect(r.nav.state.desiredTrack).not.toBeNull();
        expect(r.texts()).toEqual([]);
    });

    it('onPowerOn disarms a waiting Direct To', () => {
        const r = rig();
        r.fix(false);
        directTo(r, NORTH);
        r.tick();
        r.course.onPowerOn();
        r.fix(true);
        r.tick();
        expect(r.texts()).toEqual([]);
    });

    it('onPowerOn keeps the last track of a Direct To kept: a recentering right after it posts nothing', () => {
        const r = rig();
        directTo(r, NORTH);
        r.tick();
        read(r);
        r.course.onPowerOn();
        directTo(r, NORTH);
        r.tick();
        expect(r.texts()).toEqual([]);
    });

    // #593: the flag publishes its event only when something was active, so the track the ticks record from the OBS
    // course of the hidden OBS mode (#537) is forgotten by the tick itself while nothing is active
    it('the hidden OBS mode leaves no track: a Direct To on its course after it posts the course', () => {
        const r = rig();
        const a = ahead('A', 124);
        r.nav.modeController.setExternalObsMode(true);
        r.nav.modeController.setObsTrue(124);
        r.tick();
        r.tick();
        expect(r.nav.modeController.isObsModeActive()).toBe(true); // Precondition: the hidden OBS mode
        expect(r.nav.state.activeWaypoint.getActiveWpt()).toBeNull(); // Precondition
        r.nav.modeController.setExternalObsMode(false);
        r.tick();
        r.tick();

        directTo(r, a);
        r.tick();

        expect(r.texts()).toEqual([text(124)]);
    });

    it('a Direct To dropped at a power-on forgets the last track: the next Direct To posts any course', () => {
        const r = rig();
        directTo(r, NORTH);
        r.tick();
        read(r);
        // The power-on after a long power-off: the memory's reset drops the Direct To, then the unit calls onPowerOn
        r.nav.state.activeWaypoint.dropDirectTo();
        r.course.onPowerOn();
        directTo(r, NORTH);
        r.tick();
        expect(r.texts()).toEqual([text(0)]);
    });

    it('the tick that posts keeps its track as the last one: a Direct To 3 degrees from it a tick later posts nothing', () => {
        const r = rig();
        directTo(r, NORTH);
        r.tick();
        read(r);
        const a = ahead('A', 20);
        const b = ahead('B', 23);
        directTo(r, a);
        r.tick();
        expect(r.texts()).toEqual([text(courseTo(a))]);
        // B is within 5 degrees of A and more than 5 from NORTH
        directTo(r, b);
        r.tick();
        expect(r.texts()).toEqual([text(courseTo(a))]);
    });
});

describe('the course message in OBS mode (B-3; design of session 13, sections 11 and 3b)', () => {
    it('a Direct To of the pilot in OBS mode arms nothing, also when Leg mode comes before the next calculation', () => {
        //In the unit the engine's own Direct To of the OBS course follows the pilot's and disarms it as well; here the
        //modes are set directly, so that only the rule of the arming holds it
        const r = rig();
        r.nav.state.navmode = NavMode.ENR_OBS;
        directTo(r, ahead('TGT', 123.6));
        r.nav.state.navmode = NavMode.ENR_LEG;
        r.tick();
        expect(r.nav.modeController.isObsModeActive()).toBe(false);
        expect(r.texts()).toEqual([]);
    });
});

describe('the course message at a leg change of the engine (B-3; design of session 10, section 11.3)', () => {
    /** A plan leg P1 - P2 active, a tick, the messages read; then one calculation with the engine's leg change set to the delta */
    function legChange(obs: boolean, delta: number): Rig {
        const r = rig();
        const fpl0 = r.nav.state.activeWaypoint.fpl0;
        const user = (wpt: Facility): KLNFlightplanLeg => ({wpt, type: KLNLegType.USER});
        fpl0.insertLeg(0, user(intersection('P1', 46.5, 8)));
        fpl0.insertLeg(1, user(intersection('P2', 47.5, 8)));
        r.nav.state.activeWaypoint.activateFpl0();
        r.tick();
        if (obs) {
            r.nav.modeController.switchToEnrObsMode();
            r.tick();
            expect(r.nav.modeController.isObsModeActive()).toBe(true);
        }
        expect(r.texts()).toEqual([]);
        //The engine's calculation, then the leg change it marks (NavCalculator sets it only where it moves on by itself)
        r.nav.tick();
        r.nav.state.legChangeDtkDelta = delta;
        r.course.tick();
        r.handler.tick();
        return r;
    }

    it('posts the DTK at a leg change of more than 5 degrees in Leg mode, in either direction', () => {
        expect(legChange(false, 5.1).texts()).toEqual([text(0)]);
        expect(legChange(false, -5.1).texts()).toEqual([text(0)]);
    });

    it('posts nothing at a leg change of 5 degrees', () => {
        expect(legChange(false, 5).texts()).toEqual([]);
        expect(legChange(false, -5).texts()).toEqual([]);
    });

    it('posts nothing in OBS mode', () => {
        expect(legChange(true, 30).texts()).toEqual([]);
    });
});
