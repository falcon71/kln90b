import {describe, expect, it} from 'vitest';
import {Facility} from '@microsoft/msfs-sdk';
import {intersection} from '@klncore/testing/navdata/builders';
import {ActiveWaypoint} from '@klncore/data/flightplan/ActiveWaypoint';
import {KLNFixType, KLNFlightplanLeg, KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {kln89PlannerContent, legWindow} from '../../../src/data/PlannerContent';

function makeLegs(count: number, mods: {[idx: number]: Partial<{fixType: KLNFixType, arcData: unknown}>} = {}): KLNFlightplanLeg[] {
    const legs: KLNFlightplanLeg[] = [];
    for (let i = 0; i < count; i++) {
        legs.push({wpt: intersection('W' + i, 50 + i / 60, 8), type: KLNLegType.USER, ...mods[i]} as KLNFlightplanLeg);
    }
    return legs;
}

function stub(legs: KLNFlightplanLeg[], isDct = false, from: Facility | null = null, target: Facility | null = null): ActiveWaypoint {
    return {
        fpl0: {getLegs: () => legs},
        isDctNavigation: () => isDct,
        getFromWpt: () => from,
        getActiveWpt: () => target,
    } as unknown as ActiveWaypoint;
}

const idents = (fac: readonly Facility[]) => fac.map(f => f.icaoStruct.ident);
const range = (a: number, b: number) => {
    const r: string[] = [];
    for (let i = a; i <= b; i++) {
        r.push('W' + i);
    }
    return r;
};

const leg = (legs: KLNFlightplanLeg[], active: number) => kln89PlannerContent(stub(legs), () => false)(active);

describe('kln89PlannerContent', () => {
    it('sends the whole plan of 25 waypoints', () => {
        const p = leg(makeLegs(25), 3);
        expect(idents(p.plan0)).toEqual(range(0, 24));
        expect(p.plan0Lateral).toBe(3);
        expect(p.plan0DirectTo).toBe(-1);
        expect(p.directTo).toBeNull();
    });

    it('drops the front of 26 waypoints', () => {
        const p = leg(makeLegs(26), 5);
        expect(idents(p.plan0)).toEqual(range(1, 25));
        expect(p.plan0Lateral).toBe(4);
    });

    it("keeps the active leg's first waypoint", () => {
        const p = leg(makeLegs(35), 2);
        expect(idents(p.plan0)).toEqual(range(1, 25));
        expect(p.plan0Lateral).toBe(1);
    });

    it("keeps the active waypoint at the window's first row", () => {
        const p = leg(makeLegs(35), 0);
        expect(idents(p.plan0)).toEqual(range(0, 24));
        expect(p.plan0Lateral).toBe(0);
    });

    it('cuts the end at the MAP while the MAP is ahead', () => {
        const p = leg(makeLegs(10, {6: {fixType: KLNFixType.MAP}}), 2);
        expect(idents(p.plan0)).toEqual(range(0, 6));
        expect(p.plan0Lateral).toBe(2);
    });

    it('starts after an arc behind the active waypoint', () => {
        const p = leg(makeLegs(10, {3: {arcData: {}}}), 5);
        expect(idents(p.plan0)).toEqual(range(4, 9));
        expect(p.plan0Lateral).toBe(1);
    });

    it('stops at the entry of an arc ahead', () => {
        const p = leg(makeLegs(10, {6: {arcData: {}}}), 2);
        expect(idents(p.plan0)).toEqual(range(0, 6));
    });

    it('a Direct To to a plan waypoint sends the target and the rest in plan 1', () => {
        const legs = makeLegs(10);
        const p = kln89PlannerContent(stub(legs, true, intersection('FROM', 50, 7), legs[4].wpt), () => false)(4);
        expect(idents(p.plan0)).toEqual(range(0, 9));
        expect(p.plan0Lateral).toBe(4);
        expect(p.plan0DirectTo).toBe(4);
        expect(idents(p.directTo!.legs)).toEqual(range(4, 9));
    });

    it('a Direct To stops plan 1 at the MAP and at 24 waypoints', () => {
        const withMap = makeLegs(10, {7: {fixType: KLNFixType.MAP}});
        const a = kln89PlannerContent(stub(withMap, true, intersection('FROM', 50, 7), withMap[4].wpt), () => false)(4);
        expect(idents(a.directTo!.legs)).toEqual(range(4, 7));
        const long = makeLegs(35);
        const b = kln89PlannerContent(stub(long, true, intersection('FROM', 50, 7), long[2].wpt), () => false)(2);
        expect(idents(b.directTo!.legs)).toEqual(range(2, 25));
    });

    it('a Direct To off the plan sends the target alone and an empty plan 0', () => {
        const legs = makeLegs(5);
        const target = intersection('OFFPL', 51, 9);
        const from = intersection('FROM', 50, 7);
        const p = kln89PlannerContent(stub(legs, true, from, target), () => false)(-1);
        expect(idents(p.plan0)).toEqual([]);
        expect(p.plan0Lateral).toBe(-1);
        expect(p.plan0DirectTo).toBe(-1);
        expect(idents(p.directTo!.legs)).toEqual(['OFFPL']);
        expect(p.directTo!.from).toBe(from);
    });

    it('OBS mode sends nothing', () => {
        const legs = makeLegs(5);
        const p = kln89PlannerContent(stub(legs, true, intersection('FROM', 50, 7), legs[2].wpt), () => true)(2);
        expect(p.plan0).toEqual([]);
        expect(p.plan0Lateral).toBe(-1);
        expect(p.plan0DirectTo).toBe(-1);
        expect(p.directTo).toBeNull();
    });
});

describe('legWindow', () => {
    it('is the whole plan without an active waypoint of a short plan', () => {
        expect(legWindow(makeLegs(5), -1)).toEqual({first: 0, last: 4});
    });
});

describe('boundaries of the window and of plan 1', () => {
    const arc = {} as never;
    const dct = (legs: KLNFlightplanLeg[], active: number) =>
        kln89PlannerContent(stub(legs, true, intersection('FROM', 50, 7), legs[active]?.wpt ?? intersection('OFFPL', 51, 9)), () => false)(active);

    it('an active arc entry ends the window and an arc behind it starts it', () => {
        expect(legWindow(makeLegs(10, {5: {arcData: arc}}), 5)).toEqual({first: 0, last: 5});
        expect(legWindow(makeLegs(10, {2: {arcData: arc}, 5: {arcData: arc}}), 5)).toEqual({first: 3, last: 5});
    });

    it('an active MAP ends the window although legs follow it', () => {
        expect(legWindow(makeLegs(10, {6: {fixType: KLNFixType.MAP}}), 6)).toEqual({first: 0, last: 6});
        expect(idents(leg(makeLegs(10, {6: {fixType: KLNFixType.MAP}}), 6).plan0)).toEqual(range(0, 6));
    });

    it('keeps the first waypoint of the active leg when the active waypoint is index 1 of 30', () => {
        expect(legWindow(makeLegs(30), 1)).toEqual({first: 0, last: 24});
    });

    it('a Direct To stops plan 1 at an arc entry ahead and at a MAP ahead, each alone', () => {
        const a = dct(makeLegs(10, {7: {arcData: arc}}), 4);
        expect(idents(a.directTo!.legs)).toEqual(range(4, 7));
        const m = dct(makeLegs(10, {7: {fixType: KLNFixType.MAP}}), 4);
        expect(idents(m.directTo!.legs)).toEqual(range(4, 7));
    });

    it('a Direct To with an index past the plan is off the plan', () => {
        const p = dct(makeLegs(5), 5);
        expect(idents(p.plan0)).toEqual([]);
        expect(p.plan0Lateral).toBe(-1);
        expect(p.plan0DirectTo).toBe(-1);
        expect(idents(p.directTo!.legs)).toEqual(['OFFPL']);
    });

    it('without an active waypoint a plan over 25 loses its front and has no lateral leg', () => {
        const p = leg(makeLegs(30), -1);
        expect(idents(p.plan0)).toEqual(range(5, 29));
        expect(p.plan0Lateral).toBe(-1);
        expect(p.plan0DirectTo).toBe(-1);
    });
});
