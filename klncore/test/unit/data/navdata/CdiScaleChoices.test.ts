import {describe, expect, it} from "vitest";
import {selectableScales, shownScale} from "../../../../src/data/navdata/CdiScaleChoices";
import {NavMode, NavState} from "../../../../src/data/NavState";

function nav(navmode: NavMode, xtkScale: number): NavState {
    return {navmode, xtkScale} as NavState;
}

describe("CdiScaleChoices", () => {
    it("offers all three scales en route at 5 NM", () => {
        expect(selectableScales(nav(NavMode.ENR_LEG, 5))).toEqual([0.3, 1, 5]);
    });

    it("offers all three scales in OBS mode en route", () => {
        expect(selectableScales(nav(NavMode.ENR_OBS, 5))).toEqual([0.3, 1, 5]);
    });

    it("offers only 0.3 and 1 once armed and below 5 NM", () => {
        expect(selectableScales(nav(NavMode.ARM_LEG, 1))).toEqual([0.3, 1]);
    });

    it("offers 5 while armed at 5 NM", () => {
        expect(selectableScales(nav(NavMode.ARM_OBS, 5))).toEqual([0.3, 1, 5]);
        expect(selectableScales(nav(NavMode.ARM_LEG, 5))).toEqual([0.3, 1, 5]);
    });

    it("offers only 0.3 and 1 in ARM OBS below 5 NM", () => {
        expect(selectableScales(nav(NavMode.ARM_OBS, 3))).toEqual([0.3, 1]);
    });

    it("offers only 0.3 in APR", () => {
        expect(selectableScales(nav(NavMode.APR_LEG, 1))).toEqual([0.3]);
    });

    it("shows the step the scale is at", () => {
        expect(shownScale(nav(NavMode.ENR_LEG, 5))).toBe(5);
    });

    it("shows 1 at exactly 1 NM outside APR", () => {
        expect(shownScale(nav(NavMode.ENR_LEG, 1))).toBe(1);
    });

    it("shows 1 on the ARM ramp", () => {
        expect(shownScale(nav(NavMode.ARM_LEG, 3))).toBe(1);
    });

    it("shows 0.3 in APR and below 1 NM", () => {
        expect(shownScale(nav(NavMode.APR_LEG, 1))).toBe(0.3);
        expect(shownScale(nav(NavMode.ENR_LEG, 0.5))).toBe(0.3);
    });
});
