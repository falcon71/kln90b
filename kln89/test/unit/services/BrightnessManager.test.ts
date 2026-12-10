// @vitest-environment happy-dom
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {BrightnessManager, sensorFraction, stepMinimum} from '../../../src/services/BrightnessManager';

/*
 * The display's brightness by its photocell (the guide has the SET 11 page, 3-9 and figures 3-25 and 3-26, and says
 * nothing of the values). Every number here is the maintainer's tuning in the sim (design of session 16, section 8),
 * not the guide's.
 */

interface Rig {
    manager: BrightnessManager;
    sensor: { value: number };
    step: { value: number };
    /** The writes to the fake lit layer's opacity */
    writes: string[];
}

let glow: HTMLElement;

function rig(step: number = 4, sensor: number = 0.05): Rig {
    const sensorBox = {value: sensor};
    const stepBox = {value: step};
    const writes: string[] = [];
    let opacity = '';
    Object.defineProperty(glow, 'style', {
        configurable: true,
        value: {
            get opacity() {
                return opacity;
            },
            set opacity(value: string) {
                opacity = value;
                writes.push(value);
            },
        },
    });
    const manager = new BrightnessManager({get: () => stepBox.value} as any, () => sensorBox.value);
    return {manager, sensor: sensorBox, step: stepBox, writes};
}

let unitRoot: HTMLElement;

beforeEach(() => {
    //The unit's own structure, as PageContainer renders it: .kln89b > .glow
    unitRoot = document.createElement('div');
    unitRoot.className = 'kln89b';
    glow = document.createElement('div');
    glow.className = 'glow';
    unitRoot.appendChild(glow);
    document.body.appendChild(unitRoot);
});

afterEach(() => {
    unitRoot.remove();
});

describe('the lit layer the manager writes (a call: the unit scopes its query to its own root)', () => {
    it("dims the unit's .glow and leaves another .glow of the page alone", () => {
        const stray = document.createElement('div');
        stray.className = 'glow';
        document.body.insertBefore(stray, document.body.firstChild);
        try {
            const {manager, writes} = rig(4, 0.05);
            manager.tick(false);
            expect(writes).toHaveLength(1);
            expect(stray.style.opacity).toBe('');
        } finally {
            stray.remove();
        }
    });
});

describe('the brightness steps and the photocell (design of session 16, section 8: a call, the maintainer\'s tuning in the sim)', () => {
    it('spaces the step minimums on a log scale from 0.35 at step 1 to 1 at step 9', () => {
        expect(stepMinimum(1)).toBeCloseTo(0.35, 6);
        expect(stepMinimum(4)).toBeCloseTo(0.519, 3);
        expect(stepMinimum(9)).toBe(1);
        expect(stepMinimum(0)).toBeCloseTo(0.30696, 4);
    });

    it('takes the fraction as 0 at a sensor value of 1, 1 at 2000 and linear in its log10 between', () => {
        expect(sensorFraction(Math.log10(1))).toBe(0);
        expect(sensorFraction(Math.log10(2000))).toBe(1);
        expect(sensorFraction(Math.log10(Math.sqrt(2000)))).toBeCloseTo(0.5, 6);
        expect(sensorFraction(-3)).toBe(0);
        expect(sensorFraction(9)).toBe(1);
    });

    it('blends the opacity on a log scale between the minimum and 1: half way is the square root of the minimum', () => {
        const r = rig(4, Math.sqrt(2000));
        r.manager.tick(false);
        expect(r.manager.fraction).toBeCloseTo(0.5, 6);
        expect(r.manager.opacity).toBeCloseTo(0.720, 3);
        expect(glow.style.opacity).toBe('0.720');
    });

    it('clamps the step to 0 to 9', () => {
        expect(stepMinimum(-3)).toBe(stepMinimum(0));
        expect(stepMinimum(12)).toBe(1);
    });

    it('a night value gives the step\'s minimum', () => {
        const r = rig(4, 0.05);
        r.manager.tick(false);
        expect(r.manager.opacity).toBeCloseTo(0.519, 3);
        expect(glow.style.opacity).toBe('0.519');
    });

    it('a day value gives 1', () => {
        const r = rig(4, 2500);
        r.manager.tick(false);
        expect(r.manager.opacity).toBe(1);
        expect(glow.style.opacity).toBe('1.000');
    });

    it('100000 gives 1, as an MSFS 2020 aircraft reads', () => {
        const r = rig(1, 100000);
        r.manager.tick(false);
        expect(r.manager.opacity).toBe(1);
    });

    it('NaN gives 1', () => {
        const r = rig(1, NaN);
        r.manager.tick(false);
        expect(r.manager.opacity).toBe(1);
    });

    it('0 and -5 give the minimum', () => {
        const r = rig(1, 0);
        r.manager.tick(false);
        expect(r.manager.opacity).toBeCloseTo(0.35, 6);
        r.sensor.value = -5;
        for (let i = 0; i < 40; i++) {
            r.manager.tick(false);
        }
        expect(r.manager.opacity).toBeCloseTo(0.35, 6);
    });

    it('the smoothing reaches 63 % of a step in 2 s (eight ticks of 250 ms)', () => {
        const r = rig(1, 1);
        r.manager.tick(false);
        expect(r.manager.fraction).toBe(0);
        r.sensor.value = 2000;
        for (let i = 0; i < 8; i++) {
            r.manager.tick(false);
        }
        expect(r.manager.fraction).toBeCloseTo(1 - Math.exp(-1), 6);
    });

    it('follows a new step at once: the minimum is read in each tick', () => {
        const r = rig(1, 0.05);
        r.manager.tick(false);
        expect(r.manager.opacity).toBeCloseTo(0.35, 6);
        r.step.value = 9;
        r.manager.tick(false);
        expect(r.manager.opacity).toBe(1);
    });

    it('the style is written only on change', () => {
        const r = rig(4, 0.05);
        r.manager.tick(false);
        r.manager.tick(false);
        r.manager.tick(false);
        expect(r.writes).toEqual(['0.519']);
        r.step.value = 5;
        r.manager.tick(false);
        r.manager.tick(false);
        expect(r.writes).toHaveLength(2);
    });

    it('does nothing without a lit layer, and writes once it exists', () => {
        const r = rig(4, 0.05);
        glow.remove();
        r.manager.tick(false);
        expect(r.writes).toEqual([]);
        unitRoot.appendChild(glow);
        r.manager.tick(false);
        expect(r.writes).toEqual(['0.519']);
    });
});
