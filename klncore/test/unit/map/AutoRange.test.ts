import {GeoPoint} from "@microsoft/msfs-sdk";
import {describe, expect, it} from "vitest";
import {AutoRangeMap, chooseAutoRange, offsetFromAircraft} from "../../../src/map/AutoRange";

/**
 * Every expected range of the first describe was read off the screen of the KLN 89 trainer on 2027-01-01 (#662,
 * docs/kln89-trainer-record.md), with the aircraft put at a place and the offsets of the waypoints taken from it. The
 * map is the trainer's NAV 4: 56 pixels from the aircraft to the side, 20 pixels to the top edge with the aircraft in the
 * middle and 29 with the aircraft low
 */
const RANGES = [1, 2, 3, 5, 7, 10, 12, 15, 17, 20, 25, 30, 40, 60, 80, 100, 120, 160, 240, 320, 500];
const MIDDLE: AutoRangeMap = {ranges: RANGES, pixelsToTop: 20, pixelsToSide: 56, isAircraftLow: false};
const LOW: AutoRangeMap = {ranges: RANGES, pixelsToTop: 29, pixelsToSide: 56, isAircraftLow: true};
const LEG = {obs: false, approach: false};
const OBS = {obs: true, approach: false};
const APPROACH = {obs: false, approach: true};

describe("AUTO as the KLN 89 trainer chooses it (2027-01-01, #662)", () => {
    it.each<[number, number, number]>([
        // right, up, the range shown
        [0.3, -1.5, 2], [-6.3, -4.5, 5], [3.7, -6.8, 7], [-22.6, 5.1, 10], [-23.8, 11.3, 12], [6.3, -15.5, 17],
        [1.9, -20.9, 25], [62.4, 34.1, 40], [61.1, -58.9, 60], [-312.6, 15.5, 160], [-295.5, 198.6, 240],
    ])("north up, the waypoint %d right and %d up: %d", (right, up, range) => {
        expect(chooseAutoRange([[right, up]], null, MIDDLE, LEG)).toBe(range);
    });

    it.each<[number, number, number]>([
        // Ahead and abeam
        [1.0, 2.8, 3], [0.0, 5.7, 7], [-1.2, 8.6, 10], [-28.7, -0.4, 20], [-48.1, 32.1, 40], [-74.9, 9.2, 60],
        [130.8, 86.1, 100], [-7.4, 102.6, 120], [12.0, 185.3, 240], [-80.9, 247.6, 320],
        // Behind: the offset counts four times
        [-0.1, -0.6, 3], [-0.0, -1.2, 5], [-0.1, -1.6, 7], [1.4, -2.4, 10], [-0.9, -3.9, 17], [0.4, -6.5, 30],
        [-3.1, -7.8, 40], [-4.0, -12.3, 60], [1.9, -24.2, 100], [0.9, -38.9, 160], [1.7, -53.5, 240], [-56.3, -63.0, 320],
    ])("the aircraft low on the map, the waypoint %d right and %d up: %d", (right, up, range) => {
        expect(chooseAutoRange([[right, up]], null, LOW, LEG)).toBe(range);
    });

    it("a waypoint more than a quarter of the largest range behind is not counted, and without one the largest shows", () => {
        expect(chooseAutoRange([[-3.2, -108.8]], null, LOW, LEG)).toBe(500);
        expect(chooseAutoRange([[63.2, -128.2]], null, LOW, LEG)).toBe(500);
        // So the other waypoint decides alone (read in the program)
        expect(chooseAutoRange([[63.2, -200], [1.0, 2.8]], null, LOW, LEG)).toBe(3);
        // To a side the largest range reaches 500 x 56/20 = 1400 NM
        expect(chooseAutoRange([[1500, 0], [1.0, 2.8]], null, MIDDLE, LEG)).toBe(3);
    });

    it("the farther of two waypoints decides", () => {
        expect(chooseAutoRange([[1.0, 2.8], [1.4, -2.4]], null, LOW, LEG)).toBe(10);
        expect(chooseAutoRange([[1.4, -2.4], [1.0, 2.8]], null, LOW, LEG)).toBe(10);
    });

    it.each<[number, number, number]>([
        [0.1, -1.1, 2], [-0.7, 1.8, 3], [0.9, -3.8, 5], [0.0, -4.4, 7], [0.8, 11.0, 15], [-34.7, 19.6, 30],
        [4.6, -28.5, 40], [1.8, -66.3, 100], [3.3, 84.4, 120], [-116.2, 362.8, 500],
    ])("in OBS mode, in the middle of the map, the waypoint %d right and %d up: %d", (right, up, range) => {
        expect(chooseAutoRange([[right, up]], null, MIDDLE, OBS)).toBe(range);
    });

    it("no more than 30 NM in the approach modes", () => {
        expect(chooseAutoRange([[0.0, -25.1], [-2.5, -19.9]], null, LOW, APPROACH)).toBe(30);
        expect(chooseAutoRange([[-0.8, -12.0], [-3.0, -6.7]], null, LOW, APPROACH)).toBe(30);
        expect(chooseAutoRange([[-1.8, 11.8], [1.5, 7.1]], null, LOW, APPROACH)).toBe(12);
        // A range from before the approach armed is left too
        expect(chooseAutoRange([[0.0, -25.1]], 100, LOW, APPROACH)).toBe(30);
    });

    it("nothing active shows the largest range, whatever showed before", () => {
        expect(chooseAutoRange([], 10, MIDDLE, LEG)).toBe(500);
        expect(chooseAutoRange([], null, LOW, LEG)).toBe(500);
    });
});

describe("AUTO keeps its range for a while (the KLN 89 trainer)", () => {
    it("the steps down read on 2026-12-08: 7 to 5 at 10.7 NM abeam and 5 to 3 at 6.4 NM", () => {
        expect(chooseAutoRange([[10.7, 0]], 7, MIDDLE, LEG)).toBe(7);
        expect(chooseAutoRange([[10.6, 0]], 7, MIDDLE, LEG)).toBe(5);
        expect(chooseAutoRange([[6.4, 0]], 5, MIDDLE, LEG)).toBe(5);
        expect(chooseAutoRange([[6.3, 0]], 5, MIDDLE, LEG)).toBe(3);
    });

    it("a larger range only once the waypoint is a tenth beyond the one that shows", () => {
        expect(chooseAutoRange([[0, 21.5]], 20, MIDDLE, LEG)).toBe(20);
        expect(chooseAutoRange([[0, 23.5]], 20, MIDDLE, LEG)).toBe(25);
    });

    it("a smaller range only once the waypoint is well inside it", () => {
        expect(chooseAutoRange([[0, 18.5]], 25, MIDDLE, LEG)).toBe(25);
        expect(chooseAutoRange([[0, 16.0]], 25, MIDDLE, LEG)).toBe(17);
    });

    it("the offset to a side is a whole pixel after its factors too (read in the program)", () => {
        // 2.1 NM is 21 pixels at 2 NM, times 1.15 x 20/56 is 8.6, so 9: 0.9 NM, not less than 0.87 NM
        expect(chooseAutoRange([[2.1, 0]], 2, MIDDLE, LEG)).toBe(2);
        expect(chooseAutoRange([[2.0, 0]], 2, MIDDLE, LEG)).toBe(1);
    });

    it("the range is greater than what is needed, not equal to it", () => {
        expect(chooseAutoRange([[0, 9.9]], null, MIDDLE, LEG)).toBe(10);
        expect(chooseAutoRange([[0, 10]], null, MIDDLE, LEG)).toBe(12);
    });

    it("without a range before, the smallest that fits; down from a large one a coarser step may be kept", () => {
        expect(chooseAutoRange([[50, 0]], null, LOW, LEG)).toBe(30);
        expect(chooseAutoRange([[50, 0]], 500, LOW, LEG)).toBe(40);
    });

    it("the map that shows anew takes the smaller range that fits: 30 held for 24.2 NM becomes 25 (the trainer, 2027-01-01)", () => {
        expect(chooseAutoRange([[0, 24.2]], 30, MIDDLE, LEG)).toBe(30);
        expect(chooseAutoRange([[0, 24.2]], 30, MIDDLE, LEG, true)).toBe(25);
        // A larger one comes no sooner
        expect(chooseAutoRange([[0, 21.5]], 20, MIDDLE, LEG, true)).toBe(20);
        // Only the first step is free: down from 500 it is the coarse one to 40, which is then held (read in the program)
        expect(chooseAutoRange([[50, 0]], 500, LOW, LEG, true)).toBe(40);
    });

    it("a range above 30 NM from before the approach modes is held too, until 26.1 NM is enough (read in the program)", () => {
        expect(chooseAutoRange([[0, 28.5]], 40, MIDDLE, APPROACH)).toBe(40);
        expect(chooseAutoRange([[0, 25.5]], 40, MIDDLE, APPROACH)).toBe(30);
        // and left at once when more than 30 NM are needed
        expect(chooseAutoRange([[0, 33]], 40, MIDDLE, APPROACH)).toBe(30);
    });

    it("a far range comes down to a near waypoint at once", () => {
        expect(chooseAutoRange([[0, 2.4]], 500, MIDDLE, LEG)).toBe(3);
    });
});

describe("offsetFromAircraft", () => {
    const aircraft = new GeoPoint(0, 10);
    const close = (values: [number, number]) => values.map(v => expect.closeTo(v, 0));

    it("is right and up in NM on a map with the direction at its top", () => {
        const east = new GeoPoint(0, 11); // 60 NM
        expect(offsetFromAircraft(aircraft, east, 0)).toEqual(close([60, 0]));
        expect(offsetFromAircraft(aircraft, east, 90)).toEqual(close([0, 60]));
        expect(offsetFromAircraft(aircraft, east, 180)).toEqual(close([-60, 0]));
        expect(offsetFromAircraft(aircraft, east, 270)).toEqual(close([0, -60]));
    });

    it("is 0 exactly on the waypoint, where there is no bearing, and AUTO then shows the smallest range", () => {
        const offset = offsetFromAircraft(aircraft, new GeoPoint(0, 10), 45);
        expect(offset).toEqual([0, 0]);
        expect(chooseAutoRange([offset], 2, LOW, LEG)).toBe(1);
    });
});
