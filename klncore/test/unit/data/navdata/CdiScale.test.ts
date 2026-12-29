import {describe, expect, it} from "vitest";
import {CdiScale} from "../../../../src/data/navdata/CdiScale";

// The rules of the CDI scale (the design of 2026-12-29 for #643, #660, #670, #671 and #702, sections 5.1 to 5.6; the KLN 89 trainer,
// 2026-12-29, docs/kln89-trainer-record.md). Every expected number is worked out by hand from the rule or was read in the trainer

/** Runs the scale on in the steps of a tenth of a second the trainer moves it in */
function run(scale: CdiScale, seconds: number): void {
    for (let i = 0; i < Math.round(seconds * 10); i++) {
        scale.advance(0.1);
    }
}

/** In approach arm within 30 NM, the ramp from 5 to 1 done */
function armed(): CdiScale {
    const scale = new CdiScale();
    scale.setUnitStep(1);
    run(scale, 30);
    return scale;
}

/** In approach active at a scale of 0.30 by the law, nothing held: past the FAF */
function activePastFaf(): CdiScale {
    const scale = armed();
    scale.setUnitStep(0.3);
    scale.updateLaw(0, 119);
    run(scale, 5);
    scale.updateLaw(null, 119);
    return scale;
}

describe("CdiScale: the unit's step changes (5.2)", () => {
    it("starts at 5 NM, settled", () => {
        const scale = new CdiScale();

        expect(scale.inUse).toBe(5);
        expect(scale.chosenStep).toBe(5);
        expect(scale.settled).toBe(true);
        expect(scale.held).toBe(false);
    });

    it("ramps from 5 to 1 in 30 s in a straight line, and is exactly 1 and settled then", () => {
        const scale = new CdiScale();

        scale.setUnitStep(1);

        expect(scale.inUse).toBe(5); // No jump at the change
        expect(scale.settled).toBe(false);
        expect(scale.chosenStep).toBe(1); // The target counts as chosen when the change begins (5.1)
        run(scale, 7.5);
        expect(scale.inUse).toBeCloseTo(4, 3);
        run(scale, 7.5);
        expect(scale.inUse).toBeCloseTo(3, 3);
        run(scale, 14.9);
        expect(scale.settled).toBe(false);
        run(scale, 0.1);
        expect(scale.inUse).toBe(1);
        expect(scale.settled).toBe(true);
    });

    it("takes the same 30 s in steps of a second", () => {
        const scale = new CdiScale();
        scale.setUnitStep(1);

        for (let i = 0; i < 29; i++) {
            scale.advance(1);
        }
        expect(scale.inUse).toBeCloseTo(5 - 29 * 4 / 30, 6);
        scale.advance(1);

        expect(scale.inUse).toBe(1);
    });

    it("ramps from 1 to 5 in 30 s", () => {
        const scale = armed();

        scale.setUnitStep(5);

        expect(scale.inUse).toBe(1);
        run(scale, 15);
        expect(scale.inUse).toBeCloseTo(3, 3);
        run(scale, 15);
        expect(scale.inUse).toBe(5);
        expect(scale.settled).toBe(true);
    });

    it("the same step again changes nothing, also during its ramp", () => {
        const scale = new CdiScale();
        scale.setUnitStep(1);
        run(scale, 15);

        scale.setUnitStep(1);
        run(scale, 7.5);

        expect(scale.inUse).toBeCloseTo(2, 3); // A new ramp would be at 2.5
    });

    it("stays at 1 chosen en route when the unit arms", () => {
        const scale = new CdiScale();
        scale.click(true);

        scale.setUnitStep(1);

        expect(scale.inUse).toBe(1);
        expect(scale.settled).toBe(true);
        run(scale, 30);
        expect(scale.inUse).toBe(1);
    });

    it("stays at 0.3 chosen en route when the unit arms", () => {
        const scale = new CdiScale();
        scale.click(false);

        scale.setUnitStep(1);

        expect(scale.inUse).toBe(0.3);
        expect(scale.settled).toBe(true);
    });

    it("stays at 0.3 chosen in arm when the unit goes en route", () => {
        const scale = armed();
        scale.click(true);

        scale.setUnitStep(5);

        expect(scale.settled).toBe(true);
        for (let s = 0; s < 30; s++) {
            expect(scale.inUse).toBe(0.3);
            run(scale, 1);
        }
        expect(scale.inUse).toBe(0.3);
    });

    it("stays at 0.3 chosen during the arming ramp when the unit goes en route, which ends the ramp behind it", () => {
        const scale = new CdiScale();
        scale.setUnitStep(1);
        run(scale, 10);
        scale.click(false);
        expect(scale.held).toBe(true);

        scale.setUnitStep(5);

        // At once: the old ramp to 1 is gone, not still running behind the step
        expect(scale.inUse).toBe(0.3);
        expect(scale.held).toBe(false);
        expect(scale.settled).toBe(true);
        run(scale, 5);
        expect(scale.inUse).toBe(0.3);
        run(scale, 35);
        expect(scale.inUse).toBe(0.3);
        expect(scale.settled).toBe(true);
    });

    it("stays at 1 chosen during the ramp back to 5 when the unit arms again, and that ramp is over", () => {
        const scale = armed();
        scale.setUnitStep(5);
        run(scale, 10);
        scale.click(true);
        expect(scale.held).toBe(true);

        scale.setUnitStep(1);

        expect(scale.inUse).toBe(1);
        expect(scale.held).toBe(false);
        expect(scale.settled).toBe(true);
        run(scale, 5);
        expect(scale.inUse).toBe(1);
    });

    // 1 is not tighter than both 1 and 5, so 1 chosen in arm is no choice that survives the way out (flown: settled at 1, GPS APR)
    it("ramps from 1 set by the pilot during the arming ramp when the unit goes en route", () => {
        const scale = new CdiScale();
        scale.setUnitStep(1);
        run(scale, 10);
        scale.click(true);
        expect(scale.inUse).toBe(1);
        expect(scale.held).toBe(true);

        scale.setUnitStep(5);

        expect(scale.held).toBe(false);
        run(scale, 15);
        expect(scale.inUse).toBeCloseTo(3, 3);
    });

    it("a change during a ramp starts a new ramp of 30 s from the scale in use", () => {
        const scale = new CdiScale();
        scale.setUnitStep(1);
        run(scale, 15);

        scale.setUnitStep(5);

        expect(scale.inUse).toBeCloseTo(3, 3);
        run(scale, 15);
        expect(scale.inUse).toBeCloseTo(4, 3);
        run(scale, 15);
        expect(scale.inUse).toBe(5);
    });

    it("a held step stays while the ramp behind it runs to its end, and is settled then", () => {
        const scale = new CdiScale();
        scale.setUnitStep(1);
        run(scale, 10);

        scale.click(false);

        expect(scale.settled).toBe(false);
        run(scale, 19.9);
        expect(scale.inUse).toBe(0.3);
        expect(scale.held).toBe(true);
        run(scale, 0.1);
        expect(scale.inUse).toBe(0.3);
        expect(scale.held).toBe(false);
        expect(scale.settled).toBe(true);
    });
});

describe("CdiScale: approach active (5.3)", () => {
    it("follows the law from 2 NM: 1.0 there, 0.65 at 1 NM, 0.30 without an active FAF", () => {
        const scale = armed();
        scale.setUnitStep(0.3);

        scale.updateLaw(2, 120);

        expect(scale.inUse).toBeCloseTo(1, 3);
        expect(scale.settled).toBe(false);
        expect(scale.chosenStep).toBe(0.3);
        run(scale, 6);
        scale.updateLaw(1, 120);
        expect(scale.inUse).toBeCloseTo(0.65, 3);
        scale.updateLaw(null, 120);
        expect(scale.inUse).toBe(0.3);
        expect(scale.settled).toBe(true);
    });

    // The trainer's activation at 0.96 NM with 1.0: it read 0.57 after 5 s
    it("goes in a straight line in 5 s to the value the law will have then, activated at 0.96 NM and 119 kt", () => {
        const scale = armed();
        scale.setUnitStep(0.3);

        scale.updateLaw(0.96, 119);

        expect(scale.inUse).toBe(1); // No jump at the activation
        run(scale, 2.5);
        expect(scale.inUse).toBeCloseTo(0.789, 3);
        run(scale, 2.5);
        expect(scale.inUse).toBeCloseTo(0.578, 3);
        expect(scale.settled).toBe(false); // The law goes on
    });

    it("the distances of the calculations during the 5 s do not bend the line, and the law follows it", () => {
        const scale = armed();
        scale.setUnitStep(0.3);
        scale.updateLaw(0.96, 119);

        for (let s = 1; s <= 2; s++) {
            run(scale, 1);
            scale.updateLaw(0.5, 119);
        }

        expect(scale.inUse).toBeCloseTo(1 - 0.422 * 2 / 5, 3);
        run(scale, 3);
        expect(scale.inUse).toBeCloseTo(0.578, 3);
        scale.updateLaw(0.5, 119);
        expect(scale.inUse).toBeCloseTo(0.475, 3);
    });

    it("the line runs to its end at 0.30 when the FAF is sequenced within the 5 s, activated from 5 NM", () => {
        const scale = new CdiScale();
        scale.setUnitStep(0.3);
        scale.updateLaw(0.1, 119);

        run(scale, 2);
        expect(scale.inUse).toBeCloseTo(3.12, 3);
        scale.updateLaw(null, 119);
        expect(scale.inUse).toBeCloseTo(3.12, 3);
        run(scale, 2.9);
        expect(scale.settled).toBe(false);
        run(scale, 0.1);

        expect(scale.inUse).toBe(0.3);
        expect(scale.settled).toBe(true);
    });

    it("is at 0.30 after a line to a wider value when the FAF was sequenced meanwhile", () => {
        const scale = armed();
        scale.setUnitStep(0.3);
        scale.updateLaw(0.96, 119); // The line to 0.578
        run(scale, 2);

        scale.updateLaw(null, 119);

        expect(scale.inUse).toBeCloseTo(1 - 0.422 * 2 / 5, 3); // The line goes on
        run(scale, 3);
        expect(scale.inUse).toBe(0.3);
        expect(scale.settled).toBe(true);
    });

    it("the law applies at once where it is wider than the scale in use, also above 1.0 (no limit of #163)", () => {
        const scale = activePastFaf();
        expect(scale.inUse).toBe(0.3); // Preconditions
        expect(scale.held).toBe(false);

        scale.updateLaw(4.2, 119);

        expect(scale.inUse).toBeCloseTo(1.77, 3);
        expect(scale.settled).toBe(false);
    });

    it("the law applies at once at an activation with a tighter scale in use", () => {
        const scale = activePastFaf();
        scale.setUnitStep(1);
        run(scale, 1);

        scale.setUnitStep(0.3);
        scale.updateLaw(1, 119);

        expect(scale.inUse).toBeCloseTo(0.65, 3);
    });

    it("grows with the law to 5 NM at most", () => {
        const scale = activePastFaf();

        scale.updateLaw(20, 119);

        expect(scale.inUse).toBe(5);
    });

    it("ramps from the scale in use to 1 in 30 s when the unit goes back to arm", () => {
        const scale = activePastFaf();
        scale.updateLaw(4.2, 119);

        scale.setUnitStep(1);

        expect(scale.inUse).toBeCloseTo(1.77, 3);
        run(scale, 15);
        expect(scale.inUse).toBeCloseTo(1.385, 3);
        run(scale, 15);
        expect(scale.inUse).toBe(1);
        expect(scale.settled).toBe(true);
    });

    it("ramps from 0.30 to 1 in 30 s past the FAF, although 0.3 is the step chosen", () => {
        const scale = activePastFaf();
        expect(scale.chosenStep).toBe(0.3); // Precondition

        scale.setUnitStep(1);

        run(scale, 15);
        expect(scale.inUse).toBeCloseTo(0.65, 3);
        run(scale, 15);
        expect(scale.inUse).toBe(1);
    });

    it("leaves the 5 s line with a ramp from the scale in use", () => {
        const scale = armed();
        scale.setUnitStep(0.3);
        scale.updateLaw(0.96, 119);
        run(scale, 2.5);

        scale.setUnitStep(1);

        expect(scale.inUse).toBeCloseTo(0.789, 3);
        run(scale, 15);
        expect(scale.inUse).toBeCloseTo((0.789 + 1) / 2, 3);
    });

    it("0.3 chosen in arm stays 0.30, held before the law", () => {
        const scale = armed();
        scale.click(true);
        scale.setUnitStep(0.3);

        scale.updateLaw(1.5, 119);

        expect(scale.inUse).toBe(0.3);
        expect(scale.held).toBe(true);
        run(scale, 6);
        scale.updateLaw(1.3, 119);
        expect(scale.inUse).toBe(0.3);
        expect(scale.held).toBe(true);
    });

    it("keeps the scale in use between the change of the step and the first law", () => {
        const scale = armed();

        scale.setUnitStep(0.3);

        expect(scale.inUse).toBe(1);
        expect(scale.settled).toBe(false);
    });

    it("the law changes nothing outside approach active", () => {
        const scale = armed();

        scale.updateLaw(0.5, 119);

        expect(scale.inUse).toBe(1);
        expect(scale.settled).toBe(true);
    });
});

/** The value of a change in a straight line of 30 s, worked out here and not by the class */
function ramp(from: number, to: number, seconds: number): number {
    return from + (to - from) * seconds / 30;
}

/** Out of approach active at 4 NM, where the law was 0.30 + 0.35 x 4 = 1.7: the ramp down to 1 in arm */
function outOfActiveAt4Nm(): CdiScale {
    const scale = activePastFaf();
    scale.updateLaw(4, 119);
    scale.setUnitStep(1);
    return scale;
}

/** 0.30 in approach active, and the approach deleted: the ramp up to 5 en route */
function upFrom030To5(): CdiScale {
    const scale = activePastFaf();
    scale.setUnitStep(5);
    return scale;
}

/** The knob to the tighter (T) or the wider (W) side, click by click with a second between them, and the scale in use after each */
function clicks(scale: CdiScale, knob: string): number[] {
    return knob.split(' ').map((side, i) => {
        if (i > 0) {
            run(scale, 1);
        }
        scale.click(side === 'T');
        return scale.inUse;
    });
}

function expectClicks(scale: CdiScale, knob: string, expected: number[]): void {
    const inUse = clicks(scale, knob);
    expect(inUse.map(value => Number(value.toFixed(6)))).toEqual(expected.map(value => Number(value.toFixed(6))));
}

// 5.4: the trainer's program has one rule for all of them, and most sequences were flown there (2026-12-29, docs/kln89-trainer-data/2026-12-29/
// report-643-scale.md, section 4 and round three). KLN 90B 5-38, KLN 89 4-41 describe the knob without a running change only
describe("CdiScale: the knob (5.4, #660)", () => {
    it("in the ramp from 5 to 1: T sets 1, W goes back to the ramp", () => {
        const scale = new CdiScale();
        scale.setUnitStep(1);
        run(scale, 3);

        expectClicks(scale, "T W", [1, ramp(5, 1, 4)]);
        expect(scale.held).toBe(false);
    });

    it("in the ramp from 5 to 1: W wraps around to 0.3", () => {
        const scale = new CdiScale();
        scale.setUnitStep(1);
        run(scale, 3);

        expectClicks(scale, "W", [0.3]);
        expect(scale.held).toBe(true);
    });

    it.each<[string, (t: (seconds: number) => number) => number[]]>([
        ["T T T T T", at => [1, 0.3, at(2), 1, 0.3]],
        ["W W W W W", at => [0.3, at(1), 0.3, at(3), 0.3]],
        ["T W W T", at => [1, at(1), 0.3, at(3)]],
    ])("in the ramp from 1.7 down to 1, out of approach active at 4 NM: %s", (knob, expected) => {
        const scale = outOfActiveAt4Nm();
        run(scale, 4);

        expectClicks(scale, knob, expected(seconds => ramp(1.7, 1, 4 + seconds)));
    });

    // 1 is set at once although the scale in use is tighter: the unit's behavior
    it("in the ramp from 0.3 up to 5, at 0.63: T W T W", () => {
        const scale = upFrom030To5();
        run(scale, 2.1);
        expect(scale.inUse).toBeCloseTo(0.629, 3); // Precondition

        expectClicks(scale, "T W T W", [1, ramp(0.3, 5, 3.1), 1, ramp(0.3, 5, 5.1)]);
    });

    it.each<[string, (t: (seconds: number) => number) => number[]]>([
        ["T T T T T", at => [1, 0.3, at(2), 1, 0.3]],
        ["W W W W W", at => [0.3, at(1), 0.3, at(3), 0.3]],
    ])("in the ramp from 0.3 up to 5, at 2.0: %s", (knob, expected) => {
        const scale = upFrom030To5();
        run(scale, 11);
        expect(scale.inUse).toBeCloseTo(2.023, 3); // Precondition

        expectClicks(scale, knob, expected(seconds => ramp(0.3, 5, 11 + seconds)));
    });

    it.each<[string, (t: (seconds: number) => number) => number[]]>([
        ["T T T T", at => [0.3, at(1), 0.3, at(3)]],
        ["W W T W", at => [at(0), at(1), 0.3, at(3)]],
    ])("in the ramp from 0.3 up to 1, where 1 cannot be set: %s", (knob, expected) => {
        const scale = activePastFaf();
        scale.setUnitStep(1);
        run(scale, 4);

        expectClicks(scale, knob, expected(seconds => ramp(0.3, 1, 4 + seconds)));
    });

    it.each<[string, number[]]>([
        ["T W", [0.3, 0.825]],
        ["T T", [0.3, 0.825]],
        ["W", [0.825]],
    ])("in approach active under the law, 1.5 NM before the FAF: %s", (knob, expected) => {
        const scale = activePastFaf();
        scale.updateLaw(1.5, 119);

        expectClicks(scale, knob, expected);
    });

    // The click after the 0.3 gives the law of now, not the scale the click left
    it("the law goes on behind the 0.3 of the knob", () => {
        const scale = activePastFaf();
        scale.updateLaw(1.5, 119);
        scale.click(true);
        scale.updateLaw(1, 119);
        expect(scale.inUse).toBe(0.3);

        scale.click(false);

        expect(scale.inUse).toBeCloseTo(0.65, 6);
    });

    // [call] of the design: flown only for a 0.3 chosen in approach active
    it.each([true, false])("a 0.3 chosen in arm gives way to the law at the first click, tighter: %s", tighter => {
        const scale = armed();
        scale.click(true);
        scale.setUnitStep(0.3);
        scale.updateLaw(1.5, 119);
        run(scale, 6);
        scale.updateLaw(1.5, 119);
        expect(scale.inUse).toBe(0.3); // Precondition

        scale.click(tighter);

        expect(scale.inUse).toBeCloseTo(0.825, 6);
    });

    it("in the 5 s line: T sets 0.3, and the next click goes back to the line", () => {
        const scale = armed();
        scale.setUnitStep(0.3);
        scale.updateLaw(0.96, 119); // The line from 1 to 0.578
        run(scale, 1);

        expectClicks(scale, "T W", [0.3, 1 - (1 - 0.578153) * 2 / 5]);
    });

    it("in the 5 s line with the FAF sequenced meanwhile: W changes nothing, T sets 0.3, which stays after the line", () => {
        const scale = new CdiScale();
        scale.setUnitStep(0.3);
        scale.updateLaw(0.1, 119); // The line from 5 to 0.3
        run(scale, 2);
        scale.updateLaw(null, 119);

        expectClicks(scale, "W T", [5 - 4.7 * 2 / 5, 0.3]);
        run(scale, 5);
        scale.updateLaw(null, 119);
        expect(scale.inUse).toBe(0.3);
    });

    it.each<[string, () => CdiScale, string, number[]]>([
        ["en route at 5", () => new CdiScale(), "T T T", [1, 0.3, 5]],
        ["en route at 5", () => new CdiScale(), "W W W", [0.3, 1, 5]],
        ["in arm at 1", armed, "T T", [0.3, 1]],
        ["in arm at 1", armed, "W W", [1, 1]],
        ["in approach active past the FAF", activePastFaf, "T W", [0.3, 0.3]],
    ])("settled %s: %s %s", (_state, inState, knob, expected) => {
        const scale = inState();
        expect(scale.settled).toBe(true); // Precondition

        expectClicks(scale, knob, expected);
        expect(scale.settled).toBe(true);
    });

    it("1 held in the ramp from 5 to 1 is settled when the ramp is over", () => {
        const scale = new CdiScale();
        scale.setUnitStep(1);
        run(scale, 3);
        scale.click(true);
        expect(scale.held).toBe(true);

        run(scale, 30);

        expect(scale.inUse).toBe(1);
        expect(scale.held).toBe(false);
        expect(scale.settled).toBe(true);
    });

    // A click in the second of a mode change: the wheel ends at the new step, whatever the field still shows
    it.each<[string, () => CdiScale, 1 | 0.3]>([
        ["1 chosen en route, now arm", () => new CdiScale(), 1],
        ["1 in arm, now approach active past the FAF", armed, 0.3],
    ])("never sets a step wider than the unit's: %s", (_state, inState, step) => {
        for (const knob of ["T", "W", "T T", "W W", "T W", "W T", "T T T", "W W W"]) {
            const scale = inState();
            if (scale.inUse === 5) {
                scale.click(true);
            }
            expect(scale.inUse).toBe(1); // Precondition
            scale.setUnitStep(step);
            scale.updateLaw(null, 119);

            for (const side of knob.split(' ')) {
                scale.click(side === 'T');
                expect(scale.chosenStep, knob).toBeLessThanOrEqual(step);
                expect(scale.inUse, knob).toBeLessThanOrEqual(1); // The 5 s line of approach active starts at 1
            }
        }
    });
});

describe("CdiScale: the value of the field (5.5)", () => {
    it("starts at 5", () => {
        expect(new CdiScale().shown).toBe(5);
    });

    it("is the scale in use of the last latchShown", () => {
        const scale = new CdiScale();
        scale.setUnitStep(1);
        run(scale, 3);
        expect(scale.shown).toBe(5);

        scale.latchShown();

        expect(scale.shown).toBeCloseTo(4.6, 6);
        run(scale, 0.9);
        expect(scale.shown).toBeCloseTo(4.6, 6);
    });

    it("follows a click at once, also one that goes back to the ramp or changes nothing", () => {
        const scale = new CdiScale();
        scale.setUnitStep(1);
        run(scale, 3);
        scale.click(true);
        expect(scale.shown).toBe(1);
        run(scale, 1);

        scale.click(false);
        expect(scale.shown).toBeCloseTo(5 - 4 * 4 / 30, 6);

        const law = activePastFaf();
        law.updateLaw(1.5, 119);
        law.click(false);
        expect(law.shown).toBeCloseTo(0.825, 6);
    });
});

describe("CdiScale: a power-on (5.6)", () => {
    it.each<[string, () => CdiScale]>([
        ["during a ramp", () => {
            const scale = new CdiScale();
            scale.setUnitStep(1);
            run(scale, 10);
            return scale;
        }],
        ["with a step held in a ramp", () => {
            const scale = new CdiScale();
            scale.setUnitStep(1);
            run(scale, 10);
            scale.click(false);
            return scale;
        }],
        ["before the first law of approach active", () => {
            const scale = armed();
            scale.setUnitStep(0.3);
            return scale;
        }],
        ["during the 5 s line", () => {
            const scale = armed();
            scale.setUnitStep(0.3);
            scale.updateLaw(0.96, 119);
            run(scale, 2);
            return scale;
        }],
        ["under the law", () => {
            const scale = activePastFaf();
            scale.updateLaw(4.2, 119);
            return scale;
        }],
    ])("is at 5 NM and settled, %s", (_state, inState) => {
        const scale = inState();
        scale.latchShown();

        scale.resetForPowerOn();

        expect(scale.inUse).toBe(5);
        expect(scale.shown).toBe(5);
        expect(scale.settled).toBe(true);
        expect(scale.chosenStep).toBe(5);
        expect(scale.held).toBe(false);
        // Nothing of the state before runs on, and the unit's step is that of en route again
        run(scale, 10);
        scale.setUnitStep(5);
        expect(scale.inUse).toBe(5);
        scale.setUnitStep(1);
        run(scale, 15);
        expect(scale.inUse).toBeCloseTo(3, 3);
    });
});
