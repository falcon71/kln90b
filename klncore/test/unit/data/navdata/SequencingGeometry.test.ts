import {describe, expect, it} from 'vitest';
import {GeoCircle, UnitType} from '@microsoft/msfs-sdk';
import {
    alongTrackDistance,
    bisectorSide,
    crossesBisectorForward,
    dtkAtClosest,
    inboundLegLength,
    isBeforeStartOfArc,
    LEAD_CAP_TIME,
    moreThanHalfCircleAhead,
    segmentDistance,
    turnLead,
} from '../../../../src/data/navdata/SequencingGeometry';
import {courseDeg, distanceNm, pointFrom} from '../../../../testing/navdata/geometry';

// Positions are placed with the harness geometry (independent haversine and destination formula); the expectations
// are literals worked out by hand from the textbook formulas.
const W = {lat: 47, lon: 9};

describe('turnLead (KLN 89 trainer, 2026-10-20)', () => {
    it('caps the lead at 60 s', () => {
        expect(LEAD_CAP_TIME).toBe(60);
    });

    it('is r·tan(θ/2) below the caps: 120° at 239 kt', () => {
        const t = turnLead(239, 120, 30);
        // 25° bank radius: 239² / (11.26 · tan 25°) ft ÷ 3.2808 = 3316 m = 1.790 NM (the constants of NavMath.turnRadius)
        expect(t.lead).toBeCloseTo(3.10, 2);   // 1.790 NM × tan 60°
        expect(t.radius).toBeCloseTo(1.790, 2);
    });

    it('caps the lead at 60 s of ground speed: 150° at 239 kt', () => {
        const t = turnLead(239, 150, 30);
        expect(t.lead).toBeCloseTo(3.983, 2);  // 239 / 60; uncapped 6.66
        expect(t.radius).toBeCloseTo(3.983 / Math.tan(75 * Math.PI / 180), 2);  // 1.067, tangent to both legs
    });

    it('caps the lead at half the inbound leg: 171° after 2.0 NM at 119 kt', () => {
        const t = turnLead(119, 171, 2.0);
        expect(t.lead).toBeCloseTo(1.0, 2);
        expect(t.radius).toBeCloseTo(1.0 / Math.tan(85.5 * Math.PI / 180), 3);
    });

    it('uses the standard-rate radius below 25° of bank: 120° at 119 kt', () => {
        expect(turnLead(119, 120, 30).lead).toBeCloseTo(1.09, 1);  // 0.628 NM × tan 60°
    });

    it('has no lead for a straight-on course, but keeps the radius: 0° at 239 kt', () => {
        const t = turnLead(239, 0, 30);
        expect(t.lead).toBe(0);
        expect(t.radius).toBeCloseTo(1.790, 2);
    });
});

describe('alongTrackDistance', () => {
    const path = GeoCircle.createGreatCircle(W, 90);

    it('is the distance still to fly to the waypoint: 3 NM before it and 2 NM to the side', () => {
        const pos = pointFrom(pointFrom(W, 270, 3), 0, 2);
        expect(alongTrackDistance(path, W, pos)).toBeCloseTo(3.0, 2);
    });

    it('is negative past the waypoint: 1 NM past it', () => {
        expect(alongTrackDistance(path, W, pointFrom(W, 90, 1))).toBeCloseTo(-1.0, 2);
    });

    it('is zero abeam the waypoint', () => {
        expect(alongTrackDistance(path, W, pointFrom(W, 0, 2))).toBeCloseTo(0, 2);
    });
});

describe('bisectorSide', () => {
    // Inbound 090, next leg 000: a 90° left turn, the bisector runs on bearing 135/315 through W
    it('is negative on the inbound side: 1 NM back along the inbound leg', () => {
        expect(bisectorSide(W, 90, 0, pointFrom(W, 270, 1))).toBeCloseTo(-0.707, 2);
    });

    it('is positive on the far side: 1 NM out along the next leg', () => {
        expect(bisectorSide(W, 90, 0, pointFrom(W, 0, 1))).toBeCloseTo(0.707, 2);
    });

    it('is zero on the line: on bearing 315 from the waypoint', () => {
        expect(bisectorSide(W, 90, 0, pointFrom(W, 315, 2))).toBeCloseTo(0, 2);
    });

    it('bisects a right turn the same way: inbound 090, next 180', () => {
        expect(bisectorSide(W, 90, 180, pointFrom(W, 270, 1))).toBeCloseTo(-0.707, 2);
        expect(bisectorSide(W, 90, 180, pointFrom(W, 180, 1))).toBeCloseTo(0.707, 2);
    });
    // The courses straddle north, where the plain mean of the two numbers is 180 and not the bisector direction 000.
    // Mean direction m = 000, so the bisector runs east-west and a point at an angle a from m is cos(a) NM out: 1 NM
    // back on bearing 170 (or 190) is at 170 degrees from m, cos 170 = -0.985; 1 NM out on bearing 010 (or 350) is +0.985
    it('crosses north to the right: inbound 350, next 010', () => {
        expect(bisectorSide(W, 350, 10, pointFrom(W, 170, 1))).toBeCloseTo(-0.985, 2);
        expect(bisectorSide(W, 350, 10, pointFrom(W, 10, 1))).toBeCloseTo(0.985, 2);
    });

    it('crosses north to the left: inbound 010, next 350', () => {
        expect(bisectorSide(W, 10, 350, pointFrom(W, 190, 1))).toBeCloseTo(-0.985, 2);
        expect(bisectorSide(W, 10, 350, pointFrom(W, 350, 1))).toBeCloseTo(0.985, 2);
    });
});

// The program of the KLN 89 trainer (docs/kln89-trainer-record.md, 2026-12-15): forward by more than 5 degrees, so a track
// less than 85 degrees from the mean of the two courses
describe('crossesBisectorForward (#591)', () => {
    it.each([
        [220, true],   // the inbound course, 45 degrees from the mean of 265
        [110, false],  // 155 degrees
        [349, true],   // 84 degrees
        [351, false],  // 86 degrees
        [179, false],  // 86 degrees on the other side
    ])('inbound 220, next 310: track %d is %s', (track, forward) => {
        expect(crossesBisectorForward(220, 310, track)).toBe(forward);
    });

    // The courses straddle north: the mean is 005, not the 185 of the two numbers
    it.each([
        [80, true],    // 75 degrees
        [95, false],   // 90 degrees
    ])('inbound 350, next 20: track %d is %s', (track, forward) => {
        expect(crossesBisectorForward(350, 20, track)).toBe(forward);
    });
});

describe('segmentDistance', () => {
    const A = {lat: 47, lon: 8};
    const B = {lat: 47, lon: 9};
    const mid = pointFrom(A, courseDeg(A, B), distanceNm(A, B) / 2);

    it('is the perpendicular distance while the foot lies on the leg: 2 NM north of the midpoint', () => {
        expect(segmentDistance(A, B, undefined, pointFrom(mid, 0, 2))).toBeCloseTo(2.0, 2);
    });

    it('is the distance to the from waypoint when the foot lies past the leg: 3 NM east of B', () => {
        const pos = pointFrom(B, 90, 3);
        expect(segmentDistance(A, B, undefined, pos)).toBeCloseTo(distanceNm(A, pos), 2);
        expect(segmentDistance(A, B, undefined, pos)).toBeGreaterThan(43);
    });

    it('is the distance to the from waypoint when the foot lies before the leg: 3 NM west of A', () => {
        expect(segmentDistance(A, B, undefined, pointFrom(A, 270, 3))).toBeCloseTo(3.0, 2);
    });

    describe('on a DME arc of 10 NM around (47 N, 9 E), counterclockwise from the east to the north point', () => {
        const center = {lat: 47, lon: 9};
        const arc = GeoCircle.createFromPoint(center, UnitType.NMILE.convertTo(10, UnitType.GA_RADIAN));
        const from = pointFrom(center, 90, 10);
        const to = pointFrom(center, 0, 10);

        it('is the radial offset while the foot lies on the arc: 2 NM outside on bearing 045', () => {
            expect(segmentDistance(from, to, arc, pointFrom(center, 45, 12))).toBeCloseTo(2.0, 2);
        });

        it('is the distance to the from waypoint past the arc: on the south point', () => {
            expect(segmentDistance(from, to, arc, pointFrom(center, 180, 10))).toBeCloseTo(14.14, 1);  // 10 NM × √2
        });
    });
});

describe('inboundLegLength (#404)', () => {
    it('is the great-circle distance between the ends of a great-circle leg: 47 N from 8 E to 9 E', () => {
        const A = {lat: 47, lon: 8};
        const B = {lat: 47, lon: 9};
        expect(inboundLegLength(A, GeoCircle.createGreatCircle(A, B), B)).toBeCloseTo(distanceNm(A, B), 3);
        expect(inboundLegLength(A, GeoCircle.createGreatCircle(A, B), B)).toBeCloseTo(40.99, 2);  // 60 arcmin × cos 47°, at 1.0018 NM per arcmin on the SDK's sphere
    });

    describe('on a DME arc of 10 NM around (47 N, 9 E), counterclockwise from the east to the north point', () => {
        const center = {lat: 47, lon: 9};
        const arc = GeoCircle.createFromPoint(center, UnitType.NMILE.convertTo(10, UnitType.GA_RADIAN));

        it('is the length along the arc, a quarter circle of 15.71 NM, not the 14.14 NM chord', () => {
            expect(inboundLegLength(pointFrom(center, 90, 10), arc, pointFrom(center, 0, 10))).toBeCloseTo(15.71, 2);  // 10 NM × π / 2
        });

        it('counts an end off the arc at its radial: the start 1 NM outside it', () => {
            expect(inboundLegLength(pointFrom(center, 90, 11), arc, pointFrom(center, 0, 10))).toBeCloseTo(15.71, 2);
        });
    });
});

describe('moreThanHalfCircleAhead (#591)', () => {
    const center = {lat: 47, lon: 9};
    const left = GeoCircle.createFromPoint(center, UnitType.NMILE.convertTo(10, UnitType.GA_RADIAN));
    const right = GeoCircle.createFromPoint(center, UnitType.NMILE.convertTo(10, UnitType.GA_RADIAN)).reverse();
    const at = (radial: number, nm = 10) => pointFrom(center, radial, nm);

    // Clockwise from the 250 radial to the 130 radial, 240 degrees: the 310 radial is 180 degrees before the end
    it.each([
        [251, 10, true], [309, 10, true], [309, 13, true], [309, 7, true],
        [311, 10, false], [311, 13, false], [311, 7, false], [129, 10, false],
        [130, 10, false],  // the end itself
        [131, 10, false], [180, 10, false],  // past the end
        [249, 10, false],  // before the start
    ])('on a right arc of 240 degrees, the %d radial at %d NM: %s', (radial, nm, expected) => {
        expect(moreThanHalfCircleAhead(right, at(250), at(130), at(radial, nm))).toBe(expected);
    });

    // Counterclockwise from the 130 radial to the 250 radial, 240 degrees: the 70 radial is 180 degrees before the end
    it.each([[129, true], [71, true], [69, false], [251, false], [249, false], [131, false]])('on a left arc of 240 degrees, the %d radial: %s', (radial, expected) => {
        expect(moreThanHalfCircleAhead(left, at(130), at(250), at(radial))).toBe(expected);
    });

    it('is never so on an arc of 170 degrees, also past its end', () => {
        for (let radial = 0; radial < 360; radial += 10) {
            expect(moreThanHalfCircleAhead(right, at(255), at(65), at(radial))).toBe(false);
        }
    });
});

describe('isBeforeStartOfArc (#591)', () => {
    const center = {lat: 47, lon: 9};
    const left = GeoCircle.createFromPoint(center, UnitType.NMILE.convertTo(10, UnitType.GA_RADIAN));
    const right = GeoCircle.createFromPoint(center, UnitType.NMILE.convertTo(10, UnitType.GA_RADIAN)).reverse();
    const at = (radial: number, nm = 10) => pointFrom(center, radial, nm);

    // Clockwise from the 325 radial to the 130 radial, 165 degrees: 195 degrees are unused, half of them up to the 227.5 radial
    it.each([
        [324, 10, true], [305, 10, true], [305, 13, true], [305, 7, true], [229, 10, true],
        [226, 10, false], [180, 10, false], [131, 10, false], [131, 13, false],  // past the end
        [326, 10, false], [50, 10, false], [129, 10, false],  // on the arc
    ])('on a right arc of 165 degrees, the %d radial at %d NM: %s', (radial, nm, expected) => {
        expect(isBeforeStartOfArc(right, at(325), at(130), at(radial, nm))).toBe(expected);
    });

    // Counterclockwise from the 130 radial to the 325 radial, 165 degrees
    it.each([[131, true], [226, true], [229, false], [324, false], [326, false], [129, false]])('on a left arc of 165 degrees, the %d radial: %s', (radial, expected) => {
        expect(isBeforeStartOfArc(left, at(130), at(325), at(radial))).toBe(expected);
    });

    // Clockwise from the 250 radial to the 130 radial, 240 degrees: half of the unused 120 up to the 190 radial
    it.each([[249, true], [191, true], [189, false], [131, false], [251, false], [309, false]])('on a right arc of 240 degrees, the %d radial: %s', (radial, expected) => {
        expect(isBeforeStartOfArc(right, at(250), at(130), at(radial))).toBe(expected);
    });

    it('counts ends off the circle at their radials', () => {
        expect(isBeforeStartOfArc(right, at(325, 10.3), at(130, 9.7), at(324))).toBe(true);
        expect(isBeforeStartOfArc(right, at(325, 10.3), at(130, 9.7), at(326))).toBe(false);
    });

    it('is false at both ends', () => {
        expect(isBeforeStartOfArc(right, at(325), at(130), at(325))).toBe(false);
        expect(isBeforeStartOfArc(right, at(325), at(130), at(130))).toBe(false);
    });
});

// #433: on the center of a circle every point of it is equally close, so there is no DTK abeam
describe('dtkAtClosest (#433)', () => {
    const circle = () => GeoCircle.createFromPoint(W, UnitType.NMILE.convertTo(10, UnitType.GA_RADIAN));

    it('is the course of the circle abeam the position', () => {
        // 5 NM south of the center the closest point is 10 NM south, where the counterclockwise circle runs due east
        expect(dtkAtClosest(circle(), pointFrom(W, 180, 5))!).toBeCloseTo(90, 1);
    });

    it('is null on the center', () => {
        expect(dtkAtClosest(circle(), W)).toBeNull();
    });
});
