import {describe, expect, it} from "vitest";
import {CdiScale} from "../../../../src/data/navdata/CdiScale";

// The rules of the CDI scale (the design of 2026-12-29 for #643, #660, #670, #671 and #702, sections 5.1 to 5.3; the KLN 89 trainer,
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
        scale.setStep(1);

        scale.setUnitStep(1);

        expect(scale.inUse).toBe(1);
        expect(scale.settled).toBe(true);
        run(scale, 30);
        expect(scale.inUse).toBe(1);
    });

    it("stays at 0.3 chosen en route when the unit arms", () => {
        const scale = new CdiScale();
        scale.setStep(0.3);

        scale.setUnitStep(1);

        expect(scale.inUse).toBe(0.3);
        expect(scale.settled).toBe(true);
    });

    it("stays at 0.3 chosen in arm when the unit goes en route", () => {
        const scale = armed();
        scale.setStep(0.3);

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
        scale.setStep(0.3);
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
        scale.setStep(1);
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
        scale.setStep(1);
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

        scale.setStep(0.3);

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
        scale.setStep(0.3);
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
            scale.setStep(0.3);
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

        scale.resetForPowerOn();

        expect(scale.inUse).toBe(5);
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
