import {describe, expect, it} from 'vitest';
import {Facility} from '@microsoft/msfs-sdk';
import {intersection} from '@klncore/testing/navdata/builders';
import {World} from '@klncore/testing/flight/World';
import {angleBetween, courseDeg, crossTrackNm, distanceNm, finalCourseDeg, LatLon, norm360, pointFrom} from '@klncore/testing/flight/geo';
import {Flight, READ_COURSE_PANEL} from '../harness/flight/Flight';
import {savedFlightplan} from '../harness/flightplan';
import {pageRows} from '../harness/waypointPages';
import {DEFAULT_LVARS} from '../../src/LVars';

/*
 * Flights of OBS mode (the roadmap's "done when" of session 13; design of session 13, sections 7 and 13): both mode
 * changes on both sides of a waypoint of FPL 0, with the deviation and the outputs, and the course read from the
 * indicator. The rules are the KLN 89 Pilot's Guide's: Leg to OBS keeps the active waypoint and lays the course of the
 * leg through it, so the deviation stays (4-38; the trainer, 2026-10-14, #151); OBS mode does not sequence (4-35); OBS
 * to Leg on the TO side makes the OBS course the desired track and the plan goes on at the waypoint (4-39 item 4), NAV 1
 * without the Direct To symbol (the trainer, 2026-11-25, #495); on the FROM side the unit re-orients on FPL 0 (4-39; the
 * trainer, 2026-10-06, 2026-11-27, #497); the course follows an indicator the GPS drives (4-37; the maintainer,
 * 2026-12-08). The outputs are those of design section 7.4; the TO/FROM output changes at 90 degrees as the triangle does (#705).
 *
 * The plan FPA FPB FPC: 12 NM on 030 to FPB, a right turn of 30 degrees, 10 NM on 060 to FPC. The aircraft flies at
 * 120 kt on navModeAutopilot. The world's variation is 10 degrees east, also at the waypoints (intersections, whose
 * variation is the model's), so every magnetic course is the true one less 10. Every expected course, cross-track and
 * position comes from klncore/testing/flight/geo.ts, not from the unit's code.
 */

const GS = 120;
/** East: magnetic = true - 10 */
const MAGVAR = 10;
const ARROW = '\u25B6';

const FPA: LatLon = {lat: 47, lon: 8};
const FPB = pointFrom(FPA, 30, 12);
const FPC = pointFrom(FPB, 60, 10);
/** On the first leg, 3.5 NM before FPB */
const START = pointFrom(FPA, 30, 8.5);
/** On the last leg, 2 NM before FPC */
const START_LAST_LEG = pointFrom(FPB, 60, 8);

/** The course of the leg FPA to FPB at FPB: the OBS course of Leg to OBS before FPB (4-38) */
const COURSE_AT_FPB = finalCourseDeg(FPA, FPB);
/** The course of the leg FPB to FPC at FPC */
const COURSE_AT_FPC = finalCourseDeg(FPB, FPC);

/** Deviation: the GPS position of the last calculation against the aircraft at the read, and the autopilot's motion between */
const XTK_TOLERANCE_NM = 0.05;
/** A course written as a float: what the unit computes against what geo computes */
const COURSE_TOLERANCE = 0.05;

function mag(courseTrue: number): number {
    return norm360(courseTrue - MAGVAR);
}

/** The mode field's three digits of a magnetic course, zero padded, never 360 (design section 8.1) */
function modeDigits(courseMag: number): string {
    return String(Math.round(courseMag) % 360).padStart(3, '0');
}

async function startPlan(start: LatLon, toward: LatLon, panelXml?: string, indicatorMag?: number): Promise<Flight> {
    const legs: Facility[] = [intersection('FPA', FPA.lat, FPA.lon), intersection('FPB', FPB.lat, FPB.lon), intersection('FPC', FPC.lat, FPC.lon)];
    const flight = await Flight.start({
        world: new World({magvar: MAGVAR}).add(...legs),
        storage: savedFlightplan(0, legs),
        aircraft: {lat: start.lat, lon: start.lon, altitudeFt: 3000, groundspeedKt: GS, trackTrue: courseDeg(start, toward)},
        panelXml,
    });
    if (indicatorMag !== undefined) {
        // Before the first calculation: the aircraft sets GPS DRIVES NAV1, so the unit reads it from then on
        flight.sim.set('Nav OBS:1', 'degrees', indicatorMag);
    }
    await flight.flyUntil(() => flight.nav.activeIdent !== null, {timeout: 5, description: 'a waypoint active'});
    expect(flight.props.modeController.isObsModeActive()).toBe(false);
    expect(isDirectTo(flight)).toBe(false);
    return flight;
}

function isDirectTo(flight: Flight): boolean {
    return flight.props.memory.nav.activeWaypoint.isDctNavigation();
}

function activeFplIdx(flight: Flight): number {
    return flight.props.memory.nav.activeWaypoint.getActiveFplIdx();
}

/** Cells 3 to 5 of status row 2 */
function modeField(flight: Flight): string {
    return flight.screen.text()[2].substring(3, 6);
}

function simDegrees(flight: Flight, name: string): number {
    return norm360(flight.sim.get(name, 'degrees'));
}

function tfFlags(flight: Flight): number {
    return Number(flight.sim.lastWrite(DEFAULT_LVARS.HSI_TF_FLAGS)?.value ?? NaN);
}

function obsValueWrites(flight: Flight): number {
    return flight.sim.writes.filter(w => w.name === 'GPS OBS VALUE').length;
}

function courseMessages(flight: Flight): string[] {
    return flight.props.messageHandler.getMessages().map(m => m.message.join('/')).filter(text => text.startsWith('GPS Course'));
}

/** The signed distance of `p` past the line through `at` perpendicular to `course`: negative before it */
function pastLine(p: LatLon, at: LatLon, course: number): number {
    return distanceNm(at, p) * Math.cos((courseDeg(at, p) - course) * Math.PI / 180);
}

/** The unit's deviation against geo's from the line through `through` on `courseTrue`, positive right of it */
function expectDeviation(flight: Flight, through: LatLon, courseTrue: number, what: string): number {
    const xtk = flight.nav.xtkNm!;
    expect(Math.abs(xtk - crossTrackNm(flight.aircraft, through, courseTrue)), `${what}: unit ${xtk}`).toBeLessThan(XTK_TOLERANCE_NM);
    return xtk;
}

/**
 * OBS pressed with nothing between the key and the reads: the course is laid and GPS OBS VALUE written at once, before
 * any calculation tick (ModeController.setObsTrueOnUnit; Task 7's review)
 */
function pressObsIntoObsMode(flight: Flight, expectedTrue: number): void {
    const writes = obsValueWrites(flight);
    const now = Date.now();
    flight.unit.panel.obs();
    expect(Date.now()).toBe(now);
    expect(flight.props.modeController.isObsModeActive()).toBe(true);
    expect(angleBetween(flight.props.modeController.getObsTrue(), expectedTrue)).toBeLessThan(COURSE_TOLERANCE);
    expect(obsValueWrites(flight)).toBe(writes + 1);
    expect(angleBetween(Number(flight.sim.lastWrite('GPS OBS VALUE')!.value), mag(expectedTrue))).toBeLessThan(COURSE_TOLERANCE);
}

/** OBS mode before FPB, flown past it without sequencing: the aircraft 2.5 NM past FPB on the course */
async function obsModePastFpb(flight: Flight): Promise<void> {
    await flight.fly(2);
    pressObsIntoObsMode(flight, COURSE_AT_FPB);
    flight.monitor('no sequencing in OBS mode', f => !f.props.modeController.isObsModeActive() || f.nav.activeIdent === 'FPB' || `${f.nav.activeIdent} active`);
    await flight.flyUntil(() => pastLine(flight.aircraft, FPB, COURSE_AT_FPB) > 2.5, {timeout: 300, description: '2.5 NM past FPB', stepSeconds: 1});
}

describe('Leg to OBS (4-38)', () => {
    it('before a waypoint: the course of the leg at it, the deviation kept, the outputs and the TO/FROM of the course, no sequencing, FROM past it', async () => {
        const flight = await startPlan(START, FPB);
        expect(flight.nav.activeIdent).toBe('FPB');
        expect(modeField(flight)).toBe('Leg');
        await flight.fly(2);
        // 0.4 NM right of the leg, as a gust leaves it; one calculation measures it
        flight.teleport(pointFrom(flight.aircraft, flight.aircraft.trackTrue + 90, 0.4));
        await flight.fly(1);
        const before = expectDeviation(flight, FPB, COURSE_AT_FPB, 'Leg mode');
        expect(before).toBeGreaterThan(0.3);

        pressObsIntoObsMode(flight, COURSE_AT_FPB);
        await flight.fly(1);
        // The leg's course through FPB: the deviation is the leg's, not laid anew through the aircraft (#151)
        const after = expectDeviation(flight, FPB, COURSE_AT_FPB, 'OBS mode');
        expect(Math.abs(after - before)).toBeLessThan(XTK_TOLERANCE_NM);
        expect(flight.nav.activeIdent).toBe('FPB');
        expect(activeFplIdx(flight)).toBe(1);
        expect(modeField(flight)).toBe(modeDigits(mag(COURSE_AT_FPB)));
        expect(modeField(flight)).toBe('020');
        expect(angleBetween(simDegrees(flight, 'GPS OBS VALUE'), mag(COURSE_AT_FPB))).toBeLessThan(COURSE_TOLERANCE);
        expect(angleBetween(simDegrees(flight, 'GPS WP DESIRED TRACK'), mag(COURSE_AT_FPB))).toBeLessThan(COURSE_TOLERANCE);
        expect(flight.nav.toFrom).toBe('TO');
        expect(tfFlags(flight)).toBe(1);
        // NAV 1: the arrow and the ident, no Direct To symbol (#495)
        expect(pageRows(flight.unit)[0]).toBe(`        ${ARROW} FPB   `);

        // TO/FROM is the course's: turned on the unit 86 degrees off the bearing, TO; 94 off, FROM, the aircraft still before FPB (the KLN 89
        // trainer, 2027-01-01: the change at 90 degrees, with no band as in IM 1-4, #705)
        const bearing = courseDeg(flight.aircraft, FPB);
        const startMag = Math.round(mag(COURSE_AT_FPB));
        const clicks = Math.round(norm360(mag(bearing) + 86 - startMag));
        flight.unit.panel.inner(clicks);
        // The course a click sets is written at once, a whole magnetic degree
        expect(Number(flight.sim.lastWrite('GPS OBS VALUE')!.value)).toBe(norm360(startMag + clicks));
        await flight.fly(1);
        expect(angleBetween(flight.props.modeController.getObsTrue(), courseDeg(flight.aircraft, FPB) + 86)).toBeLessThan(2);
        expect(tfFlags(flight)).toBe(1);
        flight.unit.panel.inner(8);
        await flight.fly(1);
        expect(angleBetween(flight.props.modeController.getObsTrue(), courseDeg(flight.aircraft, FPB) + 94)).toBeLessThan(2);
        expect(pastLine(flight.aircraft, FPB, COURSE_AT_FPB)).toBeLessThan(-2);
        expect(tfFlags(flight)).toBe(2);
        flight.unit.panel.inner(-(clicks + 8));
        await flight.fly(1);
        // Back at 020 magnetic, a whole degree: 030 true (#425: a click loses the fraction)
        const course = startMag + MAGVAR;
        expect(modeField(flight)).toBe('020');
        expect(angleBetween(flight.props.modeController.getObsTrue(), course)).toBeLessThan(COURSE_TOLERANCE);
        expect(tfFlags(flight)).toBe(1);

        flight.monitor('no sequencing in OBS mode', f => f.nav.activeIdent === 'FPB' || `${f.nav.activeIdent} active`);
        await flight.flyUntil(() => pastLine(flight.aircraft, FPB, course) > 1.5, {timeout: 300, description: '1.5 NM past FPB', stepSeconds: 1});
        expect(flight.props.modeController.isObsModeActive()).toBe(true);
        expect(flight.nav.activeIdent).toBe('FPB');
        expect(flight.nav.toFrom).toBe('FROM');
        expect(tfFlags(flight)).toBe(2);
        // Flown outbound on the course through FPB
        expectDeviation(flight, FPB, course, 'past FPB');
        expect(Math.abs(crossTrackNm(flight.aircraft, FPB, course))).toBeLessThan(0.1);
        expect(angleBetween(flight.aircraft.trackTrue, course)).toBeLessThan(3);
        expect(flight.unit.errors).toEqual([]);
    });

    it('past the last waypoint: the course of the last leg at it, the deviation kept, FROM', async () => {
        const flight = await startPlan(START_LAST_LEG, FPC);
        expect(flight.nav.activeIdent).toBe('FPC');
        // In Leg mode the last waypoint stays active past it
        await flight.flyUntil(() => pastLine(flight.aircraft, FPC, COURSE_AT_FPC) > 1, {timeout: 200, description: '1 NM past FPC', stepSeconds: 1});
        expect(flight.nav.activeIdent).toBe('FPC');
        expect(flight.nav.toFrom).toBe('FROM');
        flight.teleport(pointFrom(flight.aircraft, flight.aircraft.trackTrue - 90, 0.3));
        await flight.fly(1);
        const before = expectDeviation(flight, FPC, COURSE_AT_FPC, 'Leg mode');
        expect(before).toBeLessThan(-0.2);

        pressObsIntoObsMode(flight, COURSE_AT_FPC);
        await flight.fly(1);
        const after = expectDeviation(flight, FPC, COURSE_AT_FPC, 'OBS mode');
        expect(Math.abs(after - before)).toBeLessThan(XTK_TOLERANCE_NM);
        expect(flight.nav.activeIdent).toBe('FPC');
        expect(flight.nav.toFrom).toBe('FROM');
        expect(tfFlags(flight)).toBe(2);
        expect(modeField(flight)).toBe(modeDigits(mag(COURSE_AT_FPC)));
        expect(angleBetween(simDegrees(flight, 'GPS OBS VALUE'), mag(COURSE_AT_FPC))).toBeLessThan(COURSE_TOLERANCE);
        expect(angleBetween(simDegrees(flight, 'GPS WP DESIRED TRACK'), mag(COURSE_AT_FPC))).toBeLessThan(COURSE_TOLERANCE);

        // Flown back onto the course, outbound from FPC
        await flight.fly(90);
        expect(flight.nav.activeIdent).toBe('FPC');
        expect(flight.nav.toFrom).toBe('FROM');
        expectDeviation(flight, FPC, COURSE_AT_FPC, 'later');
        expect(Math.abs(crossTrackNm(flight.aircraft, FPC, COURSE_AT_FPC))).toBeLessThan(0.1);
        expect(flight.unit.errors).toEqual([]);
    });
});

describe('OBS to Leg (4-39)', () => {
    it('on the FROM side past the waypoint: the unit re-orients on FPL 0, here onto the next leg, its DTK, no course message', async () => {
        const flight = await startPlan(START, FPB);
        await obsModePastFpb(flight);
        expect(flight.nav.toFrom).toBe('FROM');
        expect(flight.nav.activeIdent).toBe('FPB');

        flight.unit.panel.obs();
        await flight.fly(1);
        expect(flight.props.modeController.isObsModeActive()).toBe(false);
        expect(modeField(flight)).toBe('Leg');
        // Past FPB the nearest leg of FPL 0 is also the next one (the aircraft 2.5 NM past FPB on 030: 1.25 NM from the
        // leg FPB to FPC, 2.5 from FPA to FPB), so this flight does not tell the re-orientation from a sequencing; the
        // next flight does
        expect(flight.nav.activeIdent).toBe('FPC');
        expect(activeFplIdx(flight)).toBe(2);
        expect(isDirectTo(flight)).toBe(false);
        const legCourse = courseDeg(FPB, FPC);
        expect(angleBetween(flight.nav.dtkTrue, legCourse)).toBeLessThan(0.5);
        expectDeviation(flight, FPB, legCourse, 'the leg FPB to FPC');
        expect(flight.nav.xtkNm!).toBeLessThan(-1);
        expect(flight.nav.toFrom).toBe('TO');
        expect(tfFlags(flight)).toBe(1);
        // In Leg mode both outputs carry the DTK, magnetic
        expect(angleBetween(simDegrees(flight, 'GPS OBS VALUE'), mag(flight.nav.dtkTrue!))).toBeLessThan(COURSE_TOLERANCE);
        expect(angleBetween(simDegrees(flight, 'GPS WP DESIRED TRACK'), mag(flight.nav.dtkTrue!))).toBeLessThan(COURSE_TOLERANCE);
        expect(pageRows(flight.unit)[0]).toBe(` FPB    ${ARROW} FPC   `);
        // B-3, design section 3b: the re-orientation posts no `GPS Course is`
        await flight.fly(3);
        expect(courseMessages(flight)).toEqual([]);

        await flight.flyUntil(() => Math.abs(crossTrackNm(flight.aircraft, FPB, legCourse)) < 0.1, {timeout: 120, description: 'the leg FPB to FPC captured', stepSeconds: 1});
        expect(flight.nav.activeIdent).toBe('FPC');
        expect(flight.unit.errors).toEqual([]);
    });

    it('on the FROM side before the waypoint: the nearest leg of FPL 0 becomes active, not the next one (4-39, #497)', async () => {
        const flight = await startPlan(START, FPB);
        await flight.fly(2);
        pressObsIntoObsMode(flight, COURSE_AT_FPB);
        // The course turned to its reciprocal, 200 magnetic, 210 true: the aircraft, still 3 NM before FPB on the leg FPA
        // to FPB, is on the FROM side of it
        flight.unit.panel.inner(180);
        expect(Number(flight.sim.lastWrite('GPS OBS VALUE')!.value)).toBe(200);
        await flight.fly(1);
        expect(flight.nav.toFrom).toBe('FROM');
        expect(tfFlags(flight)).toBe(2);
        expect(flight.nav.activeIdent).toBe('FPB');
        expect(pastLine(flight.aircraft, FPB, COURSE_AT_FPB)).toBeLessThan(-2);

        flight.unit.panel.obs();
        await flight.fly(1);
        expect(flight.props.modeController.isObsModeActive()).toBe(false);
        expect(modeField(flight)).toBe('Leg');
        // The nearest leg is FPA to FPB, on which the aircraft flies: FPB active as the plan's waypoint, where a sequencing
        // would have made FPC active
        expect(flight.nav.activeIdent).toBe('FPB');
        expect(activeFplIdx(flight)).toBe(1);
        expect(isDirectTo(flight)).toBe(false);
        expect(angleBetween(flight.nav.dtkTrue, COURSE_AT_FPB)).toBeLessThan(0.5);
        expectDeviation(flight, FPB, COURSE_AT_FPB, 'the leg FPA to FPB');
        expect(flight.nav.toFrom).toBe('TO');
        expect(tfFlags(flight)).toBe(1);
        expect(angleBetween(simDegrees(flight, 'GPS OBS VALUE'), mag(flight.nav.dtkTrue!))).toBeLessThan(COURSE_TOLERANCE);
        expect(angleBetween(simDegrees(flight, 'GPS WP DESIRED TRACK'), mag(flight.nav.dtkTrue!))).toBeLessThan(COURSE_TOLERANCE);
        expect(pageRows(flight.unit)[0]).toBe(` FPA    ${ARROW} FPB   `);
        await flight.fly(3);
        expect(courseMessages(flight)).toEqual([]);
        expect(flight.unit.errors).toEqual([]);
    });

    it('on the TO side: the OBS course becomes the DTK, NAV 1 without the Direct To symbol, and the plan goes on at the waypoint (4-39 item 4)', async () => {
        const flight = await startPlan(START, FPB);
        await flight.fly(2);
        pressObsIntoObsMode(flight, COURSE_AT_FPB);
        // OBS put the cursor on the course; 20 clicks turn it to 040 magnetic, 050 true
        flight.unit.panel.inner(20);
        expect(Number(flight.sim.lastWrite('GPS OBS VALUE')!.value)).toBe(40);
        const obsTrue = 40 + MAGVAR;
        await flight.fly(20);
        expect(modeField(flight)).toBe('040');
        expect(pastLine(flight.aircraft, FPB, obsTrue)).toBeLessThan(-2);
        const before = expectDeviation(flight, FPB, obsTrue, 'OBS mode');

        flight.unit.panel.obs();
        await flight.fly(1);
        expect(flight.props.modeController.isObsModeActive()).toBe(false);
        expect(modeField(flight)).toBe('Leg');
        // FPB stays active as the plan's waypoint, on the OBS course: the engine's Direct To from a point of its own
        expect(flight.nav.activeIdent).toBe('FPB');
        expect(activeFplIdx(flight)).toBe(1);
        expect(angleBetween(flight.nav.dtkTrue, obsTrue)).toBeLessThan(0.5);
        const after = expectDeviation(flight, FPB, obsTrue, 'Leg mode');
        expect(Math.abs(after - before)).toBeLessThan(XTK_TOLERANCE_NM);
        expect(flight.nav.toFrom).toBe('TO');
        expect(tfFlags(flight)).toBe(1);
        expect(angleBetween(simDegrees(flight, 'GPS OBS VALUE'), 40)).toBeLessThan(0.5);
        expect(angleBetween(simDegrees(flight, 'GPS WP DESIRED TRACK'), 40)).toBeLessThan(0.5);
        expect(pageRows(flight.unit)[0]).toBe(`        ${ARROW} FPB   `);
        await flight.fly(3);
        expect(courseMessages(flight)).toEqual([]);

        // At FPB the plan goes on: FPC active on the leg FPB to FPC
        await flight.flyUntil(() => flight.nav.activeIdent !== 'FPB', {timeout: 200, description: 'the sequencing of FPB', stepSeconds: 1});
        expect(flight.nav.activeIdent).toBe('FPC');
        expect(activeFplIdx(flight)).toBe(2);
        expect(isDirectTo(flight)).toBe(false);
        await flight.fly(1);
        expect(pageRows(flight.unit)[0]).toBe(` FPB    ${ARROW} FPC   `);
        const legCourse = courseDeg(FPB, FPC);
        await flight.flyUntil(() => Math.abs(crossTrackNm(flight.aircraft, FPB, legCourse)) < 0.1 && angleBetween(flight.aircraft.trackTrue, legCourse) < 3,
            {timeout: 120, description: 'the leg FPB to FPC flown', stepSeconds: 1});
        expect(angleBetween(flight.nav.dtkTrue, legCourse)).toBeLessThan(1);
        expect(flight.unit.errors).toEqual([]);
    });
});

describe('the course read from the indicator (4-37; the maintainer, 2026-12-08)', () => {
    it('the mode field shows the indicator\'s course and the deviation follows it as the indicator is turned', async () => {
        // The indicator set to the leg's course before the first calculation, so that no `Adj Nav Crs` lists
        const flight = await startPlan(START, FPB, READ_COURSE_PANEL, 20);
        expect(modeField(flight)).toBe('Leg');
        await flight.fly(2);
        // Turned off the leg's course before the press, and read by one calculation; too short for `Adj Nav Crs` (12 s)
        flight.sim.set('Nav OBS:1', 'degrees', 35);
        await flight.fly(1);
        expect(flight.props.modeController.isObsModeActive()).toBe(false);

        // OBS lays the indicator's course at the press, not the leg's (4-37; KLN 90B 5-37, #435)
        flight.unit.panel.obs();
        expect(flight.props.modeController.isObsModeActive()).toBe(true);
        expect(flight.props.modeController.isObsReadFromIndicator()).toBe(true);
        expect(angleBetween(flight.props.modeController.getObsMag(), 35)).toBeLessThan(COURSE_TOLERANCE);
        await flight.unit.ticks();
        expect(modeField(flight)).toBe('035');
        // No stop: the cursor stays off, the page id shows
        expect(flight.screen.text()[3].substring(0, 6)).toBe('NAV 1 ');
        await flight.fly(1);
        expectDeviation(flight, FPB, 35 + MAGVAR, 'indicator 035');

        for (const course of [27, 41, 13, 48]) {
            flight.sim.set('Nav OBS:1', 'degrees', course);
            await flight.fly(2);
            expect(modeField(flight), `indicator ${course}`).toBe(modeDigits(course));
            expect(angleBetween(flight.props.modeController.getObsMag(), course), `indicator ${course}`).toBeLessThan(COURSE_TOLERANCE);
            expect(angleBetween(simDegrees(flight, 'GPS OBS VALUE'), course), `indicator ${course}`).toBeLessThan(COURSE_TOLERANCE);
            expect(angleBetween(simDegrees(flight, 'GPS WP DESIRED TRACK'), course), `indicator ${course}`).toBeLessThan(COURSE_TOLERANCE);
            expectDeviation(flight, FPB, course + MAGVAR, `indicator ${course}`);
        }
        expect(flight.nav.activeIdent).toBe('FPB');
        expect(flight.unit.errors).toEqual([]);
    });
});
