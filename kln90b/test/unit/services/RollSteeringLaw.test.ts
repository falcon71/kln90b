import {describe, expect, it} from 'vitest';
import {courseToSteer, SteeringInput, wantedBank} from '../../../src/services/RollSteeringLaw';

// The law of the KLN 89 trainer's program (#702, read and flown 2026-12-29; docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md,
// 7.2 and 7.5; docs/kln89-trainer-data/2026-12-29/report-roll-steering.md, sections 2, 6 and 9). Every expectation is worked out by hand from the formulas
// there, right positive, unless it says that the trainer flew it:
// a = -2 w V sin(e) - w² x + V² / R, bank = atan(a / g), with w = 2 pi / 200 s and g = 9.7536 m/s²

/** Wings level on the course 040 at 119 kt, on course, for more than a second */
function input(over: Partial<SteeringInput> & {trackError?: number}): SteeringInput {
    const {trackError = 0, ...rest} = over;
    const groundspeed = over.groundspeed ?? 119;
    const course = over.course ?? 40;
    const track = over.track ?? (course + trackError + 360) % 360;
    const heading = over.heading ?? track;
    return {crossTrack: 0, course, groundspeed, track, heading, previous: {groundspeed, track, heading}, onCourse: true, turn: null, arc: null, ...rest};
}

/** A right turn at 3 degrees a second at 119 kt: 61.22 m/s / 0.05236 = 1169.2 m = 0.6313 NM, which needs 18.19 degrees */
const STANDARD_TURN = {radius: 0.6313, direction: 'right', toStart: -0.1, toEnd: 0.5} as const;

describe('the wanted bank (7.2)', () => {
    it.each<[string, Partial<SteeringInput> & {trackError?: number}, number]>([
        ['0.5 NM right, parallel, 120 kt', {crossTrack: 0.5, groundspeed: 120}, -5.35],
        ['0.5 NM left, parallel, 120 kt', {crossTrack: -0.5, groundspeed: 120}, 5.35],
        ['on the leg, the track 10 degrees right, 120 kt', {trackError: 10, groundspeed: 120}, -3.95],
        ['on the leg, the track 10 degrees left, 120 kt', {trackError: -10, groundspeed: 120}, 3.95],
        ['off course, 5 NM right, parallel', {crossTrack: 5, onCourse: false}, -15.58],
        ['off course, 5 NM left, parallel', {crossTrack: -5, onCourse: false}, 15.58],
        ['off course, 5 NM right on the 45 degree intercept', {crossTrack: 5, trackError: -45, onCourse: false}, 0],
        ['off course, the track 120 degrees right of the course', {trackError: 120, onCourse: false}, -25],
        ['off course, the track 120 degrees left of the course', {trackError: -120, onCourse: false}, 25],
        // The side of the path does not count
        ['off course, 3 NM left, the track 120 degrees right of the course', {crossTrack: -3, trackError: 120, onCourse: false}, -25],
        ['off course, the track opposite', {trackError: 180, onCourse: false}, -25],
        ['the same by a course of 220', {course: 220, trackError: 180, onCourse: false}, -25],
        ['the same by a course of 0', {course: 0, trackError: 180, onCourse: false}, -25],
        // The 25 degrees count off course only, also where the state belongs to the path before while the next leg is steered on, which may lie
        // behind (NavState.steeringPath). The maintainer's decision, 2026-12-30: the trainer's program is followed to the letter. Vx = 61.219 x sin 165 =
        // 15.845 m/s: a = -0.9956 + 1.8279 = 0.8323, and with the other sign 0.9956 + 1.8279 = 2.8234
        ['on course, 1 NM left of a leg behind, the track 165 degrees right of it', {crossTrack: -1, trackError: 165}, 4.88],
        ['on course, 1 NM left of a leg behind, the track 165 degrees left of it', {crossTrack: -1, trackError: -165}, 16.14],
        // The cross track counts in full: a = -0.9956 + 8.2253 = 7.2297, 36.5 degrees, limited to 25. With the limit of off course it would be 10.0
        ['on course, 4.5 NM left of a leg behind', {crossTrack: -4.5, trackError: 165}, 25],
        ['at 30 kt', {crossTrack: 0.5, groundspeed: 30}, 0],
        ['at 31 kt', {crossTrack: 0.5, groundspeed: 31}, -5.35],
    ])('%s', (_name, over, expected) => {
        expect(wantedBank(input(over))).toBeCloseTo(expected, 2);
    });

    // On course the cross track counts in full: w² x 4.5 NM / g = 0.8432, 40.1 degrees, limited to 25
    it('on course does not limit the cross track, only the bank', () => {
        expect(wantedBank(input({crossTrack: 4.5}))).toBe(-25);
        expect(wantedBank(input({crossTrack: -4.5}))).toBe(25);
    });
});

describe('the bank of a turn (7.2)', () => {
    it('on the circle of a standard rate turn, on either side', () => {
        expect(wantedBank(input({turn: STANDARD_TURN}))).toBeCloseTo(18.19, 1);
        expect(wantedBank(input({turn: {...STANDARD_TURN, direction: 'left'}}))).toBeCloseTo(-18.19, 1);
    });

    it('is not there off course', () => {
        expect(wantedBank(input({turn: STANDARD_TURN, onCourse: false}))).toBeCloseTo(0, 6);
    });

    // 18.19 / 3 = 6.06 s at 119 kt = 0.2004 NM
    it.each<[number, number, number]>([
        [0.2015, Infinity, 0], [0.1995, Infinity, 18.19], [-0.8, 0.2015, 18.19], [-0.8, 0.1995, 0], [-1, -0.01, 0],
    ])('%d NM to the start and %d to the end: %d degrees', (toStart, toEnd, expected) => {
        expect(wantedBank(input({turn: {...STANDARD_TURN, toStart, toEnd}}))).toBeCloseTo(expected, 1);
    });

    // A turn that needs more than 25 degrees counts with 25: 25 / 3 s at 240 kt = 0.5556 NM. By hand 34.0 degrees at 1.29 NM
    it.each([[0.554, 25], [0.557, 0]])('a turn too tight for 25 degrees, %d NM to its start: %d', (toStart, expected) => {
        expect(wantedBank(input({groundspeed: 240, turn: {radius: 1.29, direction: 'right', toStart, toEnd: Infinity}}))).toBeCloseTo(expected, 6);
    });

    // 25 degrees need 1.7947 NM at 239 kt. The trainer: 0.002 NM right, the track before 1.09 degrees right of the course, the heading 0.67 on
    it('the sample of the trainer before a turn at 239 kt: 23.83 flown', () => {
        const bank = wantedBank(input({
            crossTrack: 0.002, course: 22.43, groundspeed: 239, track: 24.19, heading: 24.19, previous: {groundspeed: 239, track: 23.52, heading: 23.52},
            turn: {radius: 1.7947, direction: 'right', toStart: 0.3, toEnd: Infinity},
        }));
        expect(Math.abs(bank - 23.83)).toBeLessThan(0.05);
    });
});

// V² / (R g) = 61.22² / (18520 x 9.7536) = 0.02075: 1.19 degrees. The trainer wanted 1.0 to 1.3 on an arc of 10 NM at 119 kt
describe('the bank of a DME arc (7.2)', () => {
    const ARC = {radius: 10, direction: 'left'} as const;

    it('counts on course, on either side', () => {
        expect(wantedBank(input({arc: ARC}))).toBeCloseTo(-1.19, 2);
        expect(wantedBank(input({arc: {...ARC, direction: 'right'}}))).toBeCloseTo(1.19, 2);
        expect(wantedBank(input({arc: ARC, onCourse: false}))).toBeCloseTo(0, 6);
    });

    it('gives way to the bank of a turn and takes over where that ends', () => {
        expect(wantedBank(input({arc: ARC, turn: STANDARD_TURN}))).toBeCloseTo(18.19, 1);
        expect(wantedBank(input({arc: ARC, turn: {...STANDARD_TURN, toStart: 0.5, toEnd: Infinity}}))).toBeCloseTo(-1.19, 2);
        expect(wantedBank(input({arc: ARC, turn: {...STANDARD_TURN, toEnd: 0.1}}))).toBeCloseTo(-1.19, 2);
    });
});

// The report's section 9: the intercept at 1.374 NM right, 48.95 degrees left of the course 22.43 a second ago. The heading turned by 10.31
// degrees in the second with the jump of 10 degrees, and by 0.31 in the same second without it
describe('the heading over the last second (7.2)', () => {
    const TRACK_BEFORE = 360 + 22.43 - 48.95;
    const second = (headingBefore: number, heading: number, over: Partial<SteeringInput> = {}) => wantedBank(input({
        crossTrack: 1.374, course: 22.43, track: TRACK_BEFORE + 0.31, heading, previous: {groundspeed: 119, track: TRACK_BEFORE, heading: headingBefore}, ...over,
    }));

    it('a jump of 10 degrees: -1.76, -1.75 flown', () => {
        expect(second(10, 20.31)).toBeCloseTo(-1.76, 2);
    });

    it('without it 2.16', () => {
        expect(second(10, 10.31)).toBeCloseTo(2.16, 2);
    });

    it('through north', () => {
        expect(second(358, 8.31)).toBeCloseTo(-1.76, 2);
    });

    it('a drift angle or the kind of north changes nothing', () => {
        expect(second(20, 30.31)).toBeCloseTo(-1.76, 2);
    });

    it('the ground speed of the calculation before belongs to its track', () => {
        // V1 = 59.5 kt: -23.08 m/s; + 0.33 of the heading: -22.75; a = 1.4295 - 2.5115 = -1.0820: -6.33
        expect(second(10, 10.31, {previous: {groundspeed: 59.5, track: TRACK_BEFORE, heading: 10}})).toBeCloseTo(-6.33, 2);
    });

    it('without a calculation before the present track counts', () => {
        expect(wantedBank(input({trackError: 10, groundspeed: 120, previous: null}))).toBeCloseTo(-3.95, 2);
        // The control: after a calculation on the course, with the heading unchanged, the same track gives nothing
        expect(wantedBank(input({trackError: 10, groundspeed: 120, previous: {groundspeed: 120, track: 40, heading: 50}}))).toBeCloseTo(0, 6);
    });

    // The present track decides whether the course lies behind, the bridged one which way to turn
    it('the way to a course behind follows it, whether it lies behind does not', () => {
        const before = (trackError: number) => ({groundspeed: 119, track: (40 + trackError + 360) % 360, heading: 0});
        expect(wantedBank(input({onCourse: false, trackError: 91, heading: 0, previous: before(-170)}))).toBe(25);
        expect(wantedBank(input({onCourse: false, trackError: 91, heading: 0, previous: before(60)}))).toBe(-25);
        // sin 95 = 0.99619: a = -0.0628319 x 61.2189 x 0.99619 = -3.8319, -21.45 degrees
        expect(wantedBank(input({onCourse: false, trackError: 89, heading: 0, previous: before(95)}))).toBeCloseTo(-21.45, 2);
    });
});

describe('the course to steer (7.5)', () => {
    it.each<[string, Partial<SteeringInput> & {trackError?: number}, number]>([
        // asin(0.0314159 x 926 / (2 x 61.733)) = 13.63
        ['0.5 NM right at 120 kt', {crossTrack: 0.5, groundspeed: 120}, 40 - 13.63],
        ['0.5 NM left at 120 kt', {crossTrack: -0.5, groundspeed: 120}, 40 + 13.63],
        ['0.5 NM right at 240 kt', {crossTrack: 0.5, groundspeed: 240}, 40 - 6.77],
        ['5 NM right', {crossTrack: 5, onCourse: false}, 355],
        ['5 NM left', {crossTrack: -5, onCourse: false}, 85],
        ['off course, the course behind', {crossTrack: 5, trackError: 91, onCourse: false}, 40],
        // As the law: the course itself counts off course only
        ['on course, the course behind', {crossTrack: 0.5, trackError: 165, groundspeed: 120}, 40 - 13.63],
        ['on course, the course behind and far off it', {crossTrack: 3, trackError: 165, groundspeed: 120}, 355],
        ['in a turn', {turn: STANDARD_TURN}, 40],
    ])('%s', (_name, over, expected) => {
        expect(courseToSteer(input(over))).toBeCloseTo(expected, 2);
    });

    it('is the track without a bank', () => {
        for (const crossTrack of [-3, -0.7, 0.2, 1.1]) {
            const track = courseToSteer(input({crossTrack}));
            expect(wantedBank(input({crossTrack, track, onCourse: false}))).toBeCloseTo(0, 1);
        }
    });
});
