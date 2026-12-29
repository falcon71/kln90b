import {describe, expect, it} from 'vitest';
import {FastNavigation} from '../../../src/services/FastNavigation';
import {TICK_TIME_FAST} from '../../../src/TickController';
import {FakeNav, fakeNav} from '../../../testing/nav/fakeNav';
import {countAllocations, noAllocations} from '../../../testing/gps/allocation';
import {intersection} from '../../../testing/navdata/builders';

/** The state of an engine that calculated 1 NM right of the course, moving right at 60 kt */
function moving(): FakeNav {
    const nav = fakeNav({lat: 47, lon: 8, groundspeed: 60, trackTrue: 90});
    nav.state.xtkToActive = 1;
    nav.state.xtkCarried = 1;
    nav.state.xtkSpeed = 1 / 60;
    return nav;
}

function run(nav: FakeNav, times: number): void {
    for (let i = 0; i < times; i++) {
        nav.tickFast();
    }
}

const sent = (nav: FakeNav) => nav.outputs.calls.filter(call => call.method === 'setCarriedXtk');

// #643: the fast task of the KLN 89's program (the trainer, 2026-12-29): every 0.1 s it adds the speed of the cross track times 0.1 s
// (docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md, section 4)
describe('FastNavigation (#643)', () => {
    it('runs every 0.1 s', () => {
        expect(TICK_TIME_FAST).toBe(100);
    });

    it('adds a tenth of a second of the speed in each run and leaves the calculated value alone', () => {
        const nav = moving();
        run(nav, 3);
        expect(nav.state.xtkCarried).toBeCloseTo(1.005, 6);
        expect(nav.state.xtkToActive).toBe(1);
        expect(nav.state.xtkSpeed).toBe(1 / 60);
    });

    it('sends the carried value in every run, with the scale in use', () => {
        const nav = moving();
        run(nav, 2);
        expect(sent(nav).map(call => call.args)).toEqual([[expect.closeTo(1 + 1 / 600, 9), 5], [expect.closeTo(1 + 2 / 600, 9), 5]]);
        expect(nav.outputs.calls).toHaveLength(2); // And nothing else
    });

    it('moves a ramp of the scale on by a tenth of a second in each run, and sends the value with the scale of the same run', () => {
        const nav = moving();
        nav.state.cdiScale.setUnitStep(1);
        run(nav, 1);
        expect(nav.outputs.lastArgs('setCarriedXtk')![1]).toBeCloseTo(5 - 4 / 300, 9);
        run(nav, 149);
        expect(nav.outputs.lastArgs('setCarriedXtk')![1]).toBeCloseTo(3, 6);
        run(nav, 149);
        expect(nav.state.xtkScale).toBeGreaterThan(1);
        run(nav, 1);
        expect(nav.state.xtkScale).toBe(1);
    });

    it('carries nothing while the navigation is flagged, and the ramp of the scale goes on behind it', () => {
        const nav = moving();
        nav.state.xtkToActive = null;
        nav.state.xtkCarried = null;
        nav.state.xtkSpeed = 0;
        nav.state.cdiScale.setUnitStep(1);
        run(nav, 150);
        expect(nav.state.xtkCarried).toBeNull();
        expect(sent(nav)).toHaveLength(150);
        expect(nav.outputs.lastArgs('setCarriedXtk')).toEqual([null, expect.closeTo(3, 6)]);
    });

    it('does nothing in the self test', () => {
        const nav = moving();
        nav.state.cdiScale.setUnitStep(1);
        nav.state.isSelfTestActive = true;
        run(nav, 5);
        expect(nav.outputs.calls).toEqual([]);
        expect(nav.state.xtkCarried).toBe(1);
        expect(nav.state.xtkScale).toBe(5);
    });

    it('allocates nothing, also in a ramp', () => {
        const nav = moving();
        nav.state.cdiScale.setUnitStep(1);
        const fast = new FastNavigation(nav.state, {setCarriedXtk: () => undefined});
        const {counts} = countAllocations(() => {
            for (let i = 0; i < 400; i++) {
                fast.tick();
            }
        });
        expect(counts).toEqual(noAllocations());
        expect(nav.state.xtkScale).toBe(1); // The ramp ran
    });
});

describe('the carried cross track between the calculations (#643)', () => {
    /** On a leg to TARGT east of the aircraft, crossing it to the right at 30 degrees and 120 kt */
    function crossing(): FakeNav {
        const nav = fakeNav({lat: 47, lon: 8, groundspeed: 120, trackTrue: 120});
        const from = intersection('START', 47, 7.9);
        nav.state.activeWaypoint.directTo(from, intersection('TARGT', 47, 8.5));
        nav.tick();
        return nav;
    }

    it('starts from the calculated value, which goes out with the calculation', () => {
        const nav = crossing();
        expect(nav.state.xtkCarried).toBe(nav.state.xtkToActive);
        run(nav, 10);
        expect(nav.state.xtkCarried! - nav.state.xtkToActive!).toBeCloseTo(1 / 60, 3);

        nav.move(47, 8.001);
        nav.tick();

        expect(nav.outputs.last('setXTK')).toBe(nav.state.xtkToActive);
        expect(nav.state.xtkCarried).toBe(nav.state.xtkToActive);
    });

    // The outputs keep the fixed values until the calculation sends the navigation's
    it('no value of the self test and none from before it goes out between its end and the next calculation', () => {
        const nav = crossing();
        nav.state.isSelfTestActive = true;
        nav.tick();
        expect(nav.outputs.lastArgs('setXTK')).toEqual([-2.5, 5]);
        run(nav, 5);
        nav.state.isSelfTestActive = false;
        run(nav, 10);
        expect(sent(nav)).toEqual([]);

        nav.move(47, 8.001);
        nav.tick();
        run(nav, 1);
        expect(sent(nav)).toHaveLength(1);
        expect(nav.outputs.last('setCarriedXtk')).toBeCloseTo(nav.state.xtkToActive! + 1 / 600, 4);
    });

    // A hot swap: the unit that took over wrote the outputs meanwhile, and the return writes their null state
    it('nothing goes out between a stop of the ticks and the next calculation, and the ramp goes on', () => {
        const nav = crossing();
        nav.state.cdiScale.setUnitStep(1);
        run(nav, 1);
        nav.outputs.calls.length = 0;
        nav.calculator.onTicksStopped();
        run(nav, 9);
        expect(nav.outputs.calls).toEqual([]);
        expect(nav.state.xtkScale).toBeCloseTo(5 - 4 / 30, 6);
        nav.move(47, 8.001);
        nav.calculator.tick();
        run(nav, 1);
        expect(sent(nav)).toHaveLength(1);
    });

    it('a power-on has nothing to carry and does not wait', () => {
        const nav = crossing();
        nav.calculator.onTicksStopped();
        nav.state.resetForPowerOn();
        nav.outputs.calls.length = 0;
        run(nav, 1);
        expect(nav.outputs.calls).toEqual([{method: 'setCarriedXtk', args: [null, 5]}]);
    });
});
