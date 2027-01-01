import {describe, expect, it} from "vitest";
import {isApproachMode, isObsMode, NavMode} from "../../../src/data/NavState";

describe("the groups of the navigation modes", () => {
    it.each<[string, NavMode, boolean, boolean]>([
        // OBS mode, approach mode
        ["ENR-LEG", NavMode.ENR_LEG, false, false],
        ["ENR:OBS", NavMode.ENR_OBS, true, false],
        ["ARM-LEG", NavMode.ARM_LEG, false, true],
        ["ARM:OBS", NavMode.ARM_OBS, true, true],
        ["APR-LEG", NavMode.APR_LEG, false, true],
    ])("%s", (_, mode, obs, approach) => {
        expect(isObsMode(mode)).toBe(obs);
        expect(isApproachMode(mode)).toBe(approach);
    });
});
