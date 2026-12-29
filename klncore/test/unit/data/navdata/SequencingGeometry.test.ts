import {describe, expect, it} from 'vitest';
import {GeoCircle, GeoPoint, NavMath, UnitType} from '@microsoft/msfs-sdk';
import {
    alongTrackDistance,
    alongTurnToEnd,
    arcTurn,
    bisectorSide,
    crossesBisectorForward,
    dtkAtClosest,
    legLength,
    isBeforeStartOfArc,
    LEAD_CAP_TIME,
    moreThanHalfCircleAhead,
    plannedBank,
    segmentDistanceToNearerEnd,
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
        const t = turnLead(239, 120, 30, 30);
        // 25° bank radius: 239² / (11.26 · tan 25°) ft ÷ 3.2808 = 3316 m = 1.790 NM (the constants of NavMath.turnRadius)
        expect(t.lead).toBeCloseTo(3.10, 2);   // 1.790 NM × tan 60°
        expect(t.radius).toBeCloseTo(1.790, 2);
    });

    it('caps the lead at 60 s of ground speed: 150° at 239 kt', () => {
        const t = turnLead(239, 150, 30, 30);
        expect(t.lead).toBeCloseTo(3.983, 2);  // 239 / 60; uncapped 6.66
        expect(t.radius).toBeCloseTo(3.983 / Math.tan(75 * Math.PI / 180), 2);  // 1.067, tangent to both legs
    });

    it('caps the lead at half the inbound leg: 171° after 2.0 NM at 119 kt', () => {
        const t = turnLead(119, 171, 2.0, 30);
        expect(t.lead).toBeCloseTo(1.0, 2);
        expect(t.radius).toBeCloseTo(1.0 / Math.tan(85.5 * Math.PI / 180), 3);
    });

    // The leads the KLN 89 trainer flew on 2026-12-26 (report-straight-turns.md, sections 3 and 7), whichever leg is the short one
    it.each([
        [119, 90, 14, 1, 0.5, 0.5], [239, 90, 14, 1, 0.5, 0.5], [119, 90, 1, 14, 0.5, 0.5], [119, 90, 1, 1, 0.5, 0.5],
        [119, 150, 14, 3, 1.5, 0.402], [239, 150, 14, 3, 1.5, 0.402], [239, 120, 14, 4, 2.0, 1.155],
    ])('caps the lead at half of the shorter leg: %d kt, %d°, legs of %d and %d NM: lead %f, radius %f (#612)', (gs, turn, inbound, outbound, lead, radius) => {
        const t = turnLead(gs, turn, inbound, outbound);
        expect(t.lead).toBeCloseTo(lead, 2);
        expect(t.radius).toBeCloseTo(radius, 2);
    });

    it('uses the standard-rate radius below 25° of bank: 120° at 119 kt', () => {
        expect(turnLead(119, 120, 30, 30).lead).toBeCloseTo(1.09, 1);  // 0.628 NM × tan 60°
    });

    it('has no lead for a straight-on course, and the radius of the smallest bank: 0° at 239 kt', () => {
        const t = turnLead(239, 0, 30, 30);
        expect(t.lead).toBe(0);
        expect(t.radius).toBeCloseTo(15.93, 1); // 239² / (11.26 · tan 3°) ft
    });

    // The radii and leads the KLN 89 trainer flew on 2026-12-26 (report-straight-turns.md, section 7); from about 18 degrees on at
    // 119 kt and 25 at 239 kt they are those of the standard rate
    it.each([
        [119, 5, 2.373, 0.104], [119, 10, 1.176, 0.103], [119, 30, 0.631, 0.169],
        [239, 5, 9.571, 0.418], [239, 10, 4.745, 0.415], [239, 19.4, 2.373, 0.406], [239, 30, 1.795, 0.481],
    ])('flies a small turn on a wide circle: %d kt, %f°: radius %f, lead %f (#615)', (gs, turn, radius, lead) => {
        const t = turnLead(gs, turn, 30, 30);
        expect(Math.abs(t.radius / radius - 1)).toBeLessThan(0.01);
        expect(Math.abs(t.lead - lead)).toBeLessThan(0.005);
    });

    it.each([[240, 90, 25], [240, 25.1, 25], [240, 12, 12], [240, 1, 3], [120, 90, 18.3], [120, 10, 10], [10, 90, 3]])('plans %d kt and %f° with %f° of bank (#615)', (gs, turn, bank) => {
        expect(plannedBank(gs, turn)).toBeCloseTo(bank, 1);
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

describe('segmentDistanceToNearerEnd', () => {
    const A = {lat: 47, lon: 8};
    const B = {lat: 47, lon: 9};
    const mid = pointFrom(A, courseDeg(A, B), distanceNm(A, B) / 2);

    it('is the perpendicular distance while the foot lies on the leg: 2 NM north of the midpoint', () => {
        expect(segmentDistanceToNearerEnd(A, B, undefined, pointFrom(mid, 0, 2))).toBeCloseTo(2.0, 2);
    });

    it('is the distance to the to waypoint when the foot lies past the leg: 3 NM east of B', () => {
        expect(segmentDistanceToNearerEnd(A, B, undefined, pointFrom(B, 90, 3))).toBeCloseTo(3.0, 2);
    });

    it('is the distance to the from waypoint when the foot lies before the leg: 3 NM west of A', () => {
        expect(segmentDistanceToNearerEnd(A, B, undefined, pointFrom(A, 270, 3))).toBeCloseTo(3.0, 2);
    });

    describe('on a DME arc of 10 NM around (47 N, 9 E), counterclockwise from the east to the north point', () => {
        const center = {lat: 47, lon: 9};
        const arc = GeoCircle.createFromPoint(center, UnitType.NMILE.convertTo(10, UnitType.GA_RADIAN));
        const from = pointFrom(center, 90, 10);
        const to = pointFrom(center, 0, 10);

        it('is the radial offset while the foot lies on the arc: 2 NM outside on bearing 045', () => {
            expect(segmentDistanceToNearerEnd(from, to, arc, pointFrom(center, 45, 12))).toBeCloseTo(2.0, 2);
        });

        it('is the distance to the nearer end off the arc: the from waypoint on the 200 radial, the to waypoint on the 270 radial', () => {
            expect(segmentDistanceToNearerEnd(from, to, arc, pointFrom(center, 200, 10))).toBeCloseTo(16.38, 1);  // 20 NM × sin 55°
            expect(segmentDistanceToNearerEnd(from, to, arc, pointFrom(center, 270, 10))).toBeCloseTo(14.14, 1);  // 10 NM × √2
        });
    });
});

describe('legLength (#404)', () => {
    it('is the great-circle distance between the ends of a great-circle leg: 47 N from 8 E to 9 E', () => {
        const A = {lat: 47, lon: 8};
        const B = {lat: 47, lon: 9};
        expect(legLength(A, GeoCircle.createGreatCircle(A, B), B)).toBeCloseTo(distanceNm(A, B), 3);
        expect(legLength(A, GeoCircle.createGreatCircle(A, B), B)).toBeCloseTo(40.99, 2);  // 60 arcmin × cos 47°, at 1.0018 NM per arcmin on the SDK's sphere
    });

    describe('on a DME arc of 10 NM around (47 N, 9 E), counterclockwise from the east to the north point', () => {
        const center = {lat: 47, lon: 9};
        const arc = GeoCircle.createFromPoint(center, UnitType.NMILE.convertTo(10, UnitType.GA_RADIAN));

        it('is the length along the arc, a quarter circle of 15.71 NM, not the 14.14 NM chord', () => {
            expect(legLength(pointFrom(center, 90, 10), arc, pointFrom(center, 0, 10))).toBeCloseTo(15.71, 2);  // 10 NM × π / 2
        });

        it('counts an end off the arc at its radial: the start 1 NM outside it', () => {
            expect(legLength(pointFrom(center, 90, 11), arc, pointFrom(center, 0, 10))).toBeCloseTo(15.71, 2);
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

// A turn of 1 NM: the length along its circle is the angle in radians. `into` counts from the start of the turn
describe('alongTurnToEnd (#702)', () => {
    const CENTER = {lat: 47, lon: 8};

    it.each([
        // In the turn, a little inside or outside its circle alike
        [175, 0, 1, 3.054], [175, 100, 0.8, 1.309], [175, 100, 1.4, 1.309], [90, 45, 1, 0.785],
        // Before the start, also of a turn of nearly half a circle, where more than half a circle lies ahead
        [175, -20, 1, 3.403], [90, -100, 1, 3.316],
        // Past the end, also far past it
        [175, 185, 1, -0.175], [90, 200, 1, -1.920],
    ])('a turn of %d degrees, %d degrees into it, %f NM from its center: %f NM', (turnAngle, into, fromCenter, expected) => {
        const left = GeoCircle.createFromPoint(CENTER, UnitType.NMILE.convertTo(1, UnitType.GA_RADIAN));
        const right = GeoCircle.createFromPoint(CENTER, UnitType.NMILE.convertTo(1, UnitType.GA_RADIAN)).reverse();
        for (const [circle, side] of [[left, -1], [right, 1]] as const) {
            const at = (angle: number, nm: number) => pointFrom(CENTER, (30 + side * angle + 720) % 360, nm);
            expect(alongTurnToEnd(circle, turnAngle, at(turnAngle, 1), at(into, fromCenter)), `side ${side}`).toBeCloseTo(expected, 3);
        }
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

// KLN 90B 4-8, 6-18, KLN 89 4-9, 5-25; #605. The radius and the lead from the corner of the circle as the KLN 89 trainer flew
// them (2026-12-26, docs/kln89-trainer-data/2026-12-26/report-arc-turns.md), and the straight distance from the start of the
// turn to the fix. The arc is 60 degrees of 10 NM unless the row says otherwise; a turn to the right is positive
describe('arcTurn: the turn onto and off a DME arc (#605)', () => {
    const vorPos = {lat: 45, lon: -90};
    const nm = (x: number) => UnitType.NMILE.convertTo(x, UnitType.GA_RADIAN);
    const toNm = (x: number) => UnitType.GA_RADIAN.convertTo(x, UnitType.NMILE);

    function build(dir: 'right' | 'left', side: 'onto' | 'off', turn: number, radius = 10, sweep = 60, fixOff = 0) {
        const circle = GeoCircle.createFromPoint(new GeoPoint(vorPos.lat, vorPos.lon), nm(radius));
        if (dir === 'right') circle.reverse();
        const fix = new GeoPoint(vorPos.lat, vorPos.lon).offset(200, nm(radius + fixOff));
        const arcCourse = dir === 'right' ? 290 : 110; // the tangent on the 200 radial
        const straight = (side === 'onto' ? arcCourse - turn : arcCourse + turn + 720) % 360;
        const result = arcTurn(circle, radius * sweep * Math.PI / 180, fix, straight, side);
        return {circle, fix, straight, turn: result!};
    }

    it.each<['right' | 'left', 'onto' | 'off', number, number, number, number, number, number]>([
        ['right', 'onto', 90, 10, 60, 1.40, 1.65, 1.51],
        ['right', 'onto', -90, 10, 60, 1.40, 1.24, 1.32],
        ['right', 'off', 90, 10, 60, 1.40, 1.65, 1.63],
        ['right', 'off', -90, 10, 60, 1.40, 1.24, 1.23],
        ['left', 'onto', -30, 10, 60, 2.01, 0.61, 0.57],
        ['left', 'off', 120, 10, 60, 1.04, 1.51, 1.56],
        ['right', 'onto', -120, 10, 60, 1.04, 1.51, 1.64],
        ['right', 'onto', 120, 10, 60, 0.94, 2.05, 1.81],
        ['right', 'onto', 90, 10, 20, 0.49, 0.52, 0.51],
        ['right', 'off', -90, 7, 130, 1.39, 1.18, 1.16],
    ])('%s arc, %s it, a turn of %d degrees, %d NM, %d degrees long: radius %f, lead %f, start %f NM from the fix', (dir, side, angle, radius, sweep, r, lead, toFix) => {
        const {circle, fix, straight, turn} = build(dir, side, angle, radius, sweep);
        expect(Math.abs(turn.radius - r)).toBeLessThan(0.01);
        expect(Math.abs(toNm(turn.corner.distance(turn.startOfTurn)) - lead)).toBeLessThan(0.01);
        expect(Math.abs(toNm(turn.corner.distance(turn.endOfTurn)) - lead)).toBeLessThan(0.01);
        expect(Math.abs(toNm(fix.distance(turn.startOfTurn)) - toFix)).toBeLessThan(0.02);

        // Both ends lie on their legs, and one radius from the same center on the inside of the turn
        const [onArc, onLeg] = side === 'onto' ? [turn.endOfTurn, turn.startOfTurn] : [turn.startOfTurn, turn.endOfTurn];
        const [arcDtk, legDtk] = side === 'onto' ? [turn.nextDtk, turn.inboundDtk] : [turn.inboundDtk, turn.nextDtk];
        expect(Math.abs(toNm(circle.distance(onArc)))).toBeLessThan(0.001);
        expect(Math.abs(toNm(new GeoCircle(new Float64Array(3), 0).setAsGreatCircle(fix, straight).distance(onLeg)))).toBeLessThan(0.005);
        expect(legDtk).toBeCloseTo(straight, 6);
        const inside = Math.sign(angle) * 90;
        const center = onArc.copy().offset(arcDtk + inside, nm(turn.radius));
        expect(Math.abs(toNm(center.distance(onLeg)) - turn.radius)).toBeLessThan(0.005);
        // The course at the point of contact is the arc's there: the radial plus or minus 90 degrees
        const radial = new GeoPoint(vorPos.lat, vorPos.lon).bearingTo(onArc);
        expect(Math.abs(NavMath.diffAngle(arcDtk, radial + (dir === 'right' ? 90 : -90)))).toBeLessThan(0.2);
    });

    it.each([0.09, -0.09])('takes the projection of a fix %d NM off the circle, as the rounding of the published distance leaves it (#603)', fixOff => {
        const on = build('right', 'onto', 90).turn;
        const off = build('right', 'onto', 90, 10, 60, fixOff).turn;
        expect(off.radius).toBeCloseTo(on.radius, 2);
        expect(toNm(off.startOfTurn.distance(on.startOfTurn))).toBeLessThan(0.01);
    });

    it.each([0.11, -0.11, 0.3])('is null for a fix %d NM off the circle: the circle would miss the leg to the fix', fixOff => {
        expect(build('right', 'onto', 30, 10, 60, fixOff).turn).toBeNull();
        expect(build('left', 'off', 30, 10, 60, fixOff).turn).toBeNull();
    });

    // The turn on the circle is alpha larger in the direction of the arc, 9.4 degrees at 90 and 11.4 at 173, and as much smaller against it
    it.each<['right' | 'left', number, number]>([['right', 90, 99.4], ['right', -90, 90], ['left', -173, 184.4], ['left', 173, 173]])('%s arc, a turn of %d degrees: the larger angle is %f', (dir, angle, larger) => {
        expect(Math.abs(build(dir, 'off', angle).turn.turnAngle - larger)).toBeLessThan(0.2);
        expect(Math.abs(build(dir, 'onto', angle).turn.turnAngle - larger)).toBeLessThan(0.2);
    });

    it('is null where the straight leg runs along the tangent', () => {
        expect(build('right', 'off', 0).turn).toBeNull();
        expect(build('left', 'onto', 0.3).turn).toBeNull();
    });
});
