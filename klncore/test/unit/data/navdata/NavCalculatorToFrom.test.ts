import {beforeEach, describe, expect, it} from 'vitest';
import {ICAO, UserFacilityUtils} from '@microsoft/msfs-sdk';
import {KLNFixType, KLNFlightplanLeg, KLNLegType} from '../../../../src/data/flightplan/Flightplan';
import {FROM, TO, ToFrom} from '../../../../src/data/NavState';
import {FakeNav, fakeNav} from '../../../../testing/nav/fakeNav';
import {intersection} from '../../../../testing/navdata/builders';
import {angleBetween, courseDeg, LatLon, pointFrom} from '../../../../testing/flight/geo';
import {coreSimEnv} from '../../../../testing/sim/install';

/*
 * #705: FROM only behind a waypoint without a next leg: the last one of FPL 0, the missed approach point, a Direct To outside the plan and OBS
 * mode. TO in every other case, in an anticipated turn too, where the DTK is the next leg's already (KLN 90B 4-8, KLN 89 4-9). The KLN 89
 * trainer, 2026-12-30 and 2027-01-01 (docs/kln89-trainer-record.md). The plan: AAA, 15 NM on 090 to WWW, and a leg of 15 NM to NNN. The
 * aircraft flies at 160 kt straight on along 090, whatever the unit shows.
 */

const GS = 160;
const LEG_NM = 15;
const W: LatLon = {lat: 47, lon: 8.5};
const A = pointFrom(W, 270, LEG_NM);
/** The course of the leg at WWW is 090 */
const AT_W = 90;

interface Plan {
    /** The turn at WWW, right positive; null = WWW is the last waypoint */
    turn: number | null;
    anticipation?: boolean;
    /** The aircraft beside the leg, NM to the left, which is the outside of a right turn. Off course then */
    left?: number;
    fixType?: KLNFixType;
}

interface Calculation {
    active: string;
    toFrom: ToFrom | null;
    output: ToFrom | null | undefined;
    /** The angle between the bearing to the active waypoint and the DTK */
    off: number;
    turning: boolean;
}

/** The aircraft's place `nm` before the line abeam WWW, negative past it */
function before(nm: number, left = 0): LatLon {
    const beside = pointFrom(W, AT_W - 90, left);
    return nm >= 0 ? pointFrom(beside, AT_W + 180, nm) : pointFrom(beside, AT_W, -nm);
}

/** The engine with the plan in FPL 0 and WWW active, the aircraft 5 NM before it */
function plan(o: Plan): FakeNav {
    const start = before(5, o.left);
    const nav = fakeNav({lat: start.lat, lon: start.lon, groundspeed: GS, trackTrue: AT_W, turnAnticipation: o.anticipation ?? true});
    const legs: KLNFlightplanLeg[] = [
        {wpt: intersection('AAA', A.lat, A.lon), type: KLNLegType.USER},
        {wpt: intersection('WWW', W.lat, W.lon), type: KLNLegType.USER, fixType: o.fixType},
    ];
    if (o.turn !== null) {
        const n = pointFrom(W, AT_W + o.turn, LEG_NM);
        legs.push({wpt: intersection('NNN', n.lat, n.lon), type: KLNLegType.USER});
    }
    legs.forEach((leg, i) => nav.state.activeWaypoint.fpl0.insertLeg(i, leg));
    nav.state.activeWaypoint.activateFpl0();
    nav.state.onCourse = o.left === undefined;
    nav.tick();
    expect(active(nav)).toBe('WWW');
    return nav;
}

function active(nav: FakeNav): string {
    return nav.state.activeWaypoint.getActiveWpt()!.icaoStruct.ident;
}

/** Calculates once `nm` before WWW on the leg */
function at(nav: FakeNav, nm: number): void {
    const pos = before(nm);
    nav.move(pos.lat, pos.lon);
    nav.tick();
}

/** Flies on from 5 NM before WWW, a calculation a second, up to and with the one that sequences it */
function flyPastW(o: Plan): Calculation[] {
    const nav = plan(o);
    const flown: Calculation[] = [];
    for (let s = 1; s < 300 && flown[flown.length - 1]?.active !== 'NNN'; s++) {
        const pos = before(5 - s * GS / 3600, o.left);
        nav.move(pos.lat, pos.lon);
        nav.tick();
        flown.push({
            active: active(nav), toFrom: nav.state.toFrom, output: nav.outputs.last('setToFrom'),
            off: angleBetween(nav.state.bearingToActive, nav.state.desiredTrack!), turning: nav.state.activeWaypoint.ownTurnStarted,
        });
    }
    return flown;
}

function expectToUntilSequenced(flown: Calculation[]): void {
    expect(flown[flown.length - 1].active).toBe('NNN');
    expect(new Set(flown.map(s => s.toFrom))).toEqual(new Set([TO]));
    expect(new Set(flown.map(s => s.output))).toEqual(new Set([TO]));
}

beforeEach(() => {
    coreSimEnv().magvar = () => 0;
});

describe('TO/FROM at a waypoint with a next leg (#705)', () => {
    it.each([100, 120, 150])('stays on TO in an anticipated turn of %d degrees', turn => {
        const flown = flyPastW({turn});
        // Precondition: in the turn, WWW still active, the bearing to it is more than 90 degrees off the DTK
        expect(Math.max(...flown.filter(s => s.active === 'WWW' && s.turning).map(s => s.off))).toBeGreaterThan(90);
        expectToUntilSequenced(flown);
    });

    it('stays on TO in a turn that starts at the abeam line, 1.5 NM outside a turn of 120 degrees', () => {
        const flown = flyPastW({turn: 120, left: 1.5});
        expect(flown.some(s => s.active === 'WWW' && s.turning)).toBe(true); // Precondition
        expectToUntilSequenced(flown);
    });

    it.each([['without turn anticipation', 120, false], ['over a turn of 178 degrees, which is not anticipated', 178, true]])('stays on TO %s', (_case, turn, anticipation) => {
        const flown = flyPastW({turn, anticipation});
        expect(flown.some(s => s.active === 'WWW' && s.turning)).toBe(false); // Precondition
        expectToUntilSequenced(flown);
    });
});

describe('TO/FROM at a waypoint without a next leg (#705)', () => {
    /** TO 1 NM before WWW and FROM 0.1 NM past it, WWW active in both */
    function expectFromBehindW(nav: FakeNav): void {
        for (const [nm, expected] of [[1, TO], [-0.1, FROM]] as const) {
            at(nav, nm);
            expect(active(nav)).toBe('WWW');
            expect(nav.state.toFrom, `${nm} NM before WWW`).toBe(expected);
            expect(nav.outputs.last('setToFrom')).toBe(expected);
        }
    }

    it('changes to FROM behind the last waypoint of FPL 0', () => {
        expectFromBehindW(plan({turn: null}));
    });

    it('changes to FROM behind the missed approach point, with a leg behind it', () => {
        expectFromBehindW(plan({turn: 120, fixType: KLNFixType.MAP}));
    });

    it('changes to FROM behind a Direct To outside FPL 0, which has legs', () => {
        const nav = plan({turn: 120});
        const aw = nav.state.activeWaypoint;
        for (let i = aw.fpl0.getLegs().length - 1; i >= 0; i--) {
            aw.fpl0.deleteLeg(i);
        }
        for (const [i, ident] of ['XXX', 'YYY'].entries()) {
            const p = pointFrom(W, 0, 20 + 10 * i);
            aw.fpl0.insertLeg(i, {wpt: intersection(ident, p.lat, p.lon), type: KLNLegType.USER});
        }
        const here = before(5);
        aw.directTo(UserFacilityUtils.createFromLatLon(ICAO.value('U', 'XX', '', ''), here.lat, here.lon, true), intersection('WWW', W.lat, W.lon));
        expect(aw.getActiveFplIdx()).toBe(-1); // Precondition
        expectFromBehindW(nav);
    });

    it('changes to FROM in OBS mode, with a leg behind the waypoint', () => {
        const nav = plan({turn: 120});
        nav.modeController.switchToEnrObsMode();
        expect(angleBetween(nav.state.obsTrue, courseDeg(before(5), W))).toBeLessThan(0.2); // Precondition: the course of the leg
        expectFromBehindW(nav);
    });
});
