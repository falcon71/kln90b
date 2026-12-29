import {describe, expect, it, vi} from 'vitest';
import {BoundaryAltitudeType, BoundaryType} from '@microsoft/msfs-sdk';
import {BootOptions, bootUnit, HeadlessUnit, moveAircraft, NEAREST_SEARCH_WAIT_MS, settle} from '../../../harness/boot';
import {airspace, AirspaceOptions, circularAirspace} from '@klncore/testing/navdata/airspaces';
import {Screen} from '../../../harness/render/screen';
import {approachWorld} from '../../../harness/fixtures';
import {savedFlightplan} from '../../../harness/storage';
import {pointFrom} from '@klncore/testing/flight/geo';
import {APR_ARM_SWITCH, NO_ALTIMETER, panelXml} from '../../../harness/panelXml';
import {messages} from '../../../harness/readers';
import {boxCopy, r6714e, R6714E_BOX} from '@klncore/testing/navdata/airspaceCopies';
import {ALERT_SEARCH_CAP} from '@klncore/data/navdata/AirspaceAlert';
import {SUA_SEARCH_FILTER} from '@klncore/data/navdata/SuaRules';
import {NavMode} from '../../../../src/data/VolatileMemory';

/** REAL GPS acquisition: an engine-running boot with no stored position posts POSITION DIFFERS, which a FAST one no longer does (#468) */
const REAL = {fastGpsAcquisition: false};

/** One search period of the alert (AirspaceAlert.ts, ALERT_TICK_TIME): the wait for the next search */
const ALERT_PERIOD_MS = 10_000;

const square: [number, number][] = [[47.1, 7.9], [47.1, 8.1], [46.9, 8.1], [46.9, 7.9]];

/** Boots inside a restricted area with the given vertical limits and opens the MSG page after the alert has run */
async function messagesInside(altitudeFt: number, minFt: number, maxFt: number): Promise<string> {
    const unit = await bootUnit({
        position: {lat: 47.0, lon: 8.0}, altitudeFt,
        airspaces: [airspace('R-TEST', BoundaryType.Restricted, square, {minFt, maxFt})],
    });
    await settle(unit);
    // The alert searches every 10 s
    await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
    await unit.panel.msg();
    return Screen.read().text();
}

// 3-39, 3-40: the SUA alert is three-dimensional; inside the lateral boundary and between the limits (widened by the
// vertical buffer of SET 8, 500 ft by default, 3-41) the unit shows INSIDE SPC USE AIRSPACE
describe('SUA alert, vertical limits of an MSL airspace', () => {
    it('alerts on the ground inside an area whose floor is at 0 ft', async () => {
        expect(await messagesInside(0, 0, 5000)).toContain('INSIDE SPC USE AIRSPACE');
    });

    it('does not alert below the floor and its buffer', async () => {
        expect(await messagesInside(0, 1000, 5000)).not.toContain('SPC USE AIRSPACE');
    });

    it('does not alert above the ceiling and its buffer', async () => {
        expect(await messagesInside(8000, 1000, 5000)).not.toContain('SPC USE AIRSPACE');
    });

    it('alerts between the floor and the ceiling (#127)', async () => {
        expect(await messagesInside(3000, 1000, 5000)).toContain('INSIDE SPC USE AIRSPACE');
    });

    // 3-41: the default buffer of 500 ft stretches the area up as well as down. The ceiling is 5000 ft: 4900 ft is inside,
    // 5400 ft is inside the buffer and 5600 ft is beyond it.
    it.each([
        [4900, true],
        [5400, true],
        [5600, false],
    ])('alerts at %i ft near a ceiling of 5000 ft with the default buffer: %s (3-41, #127)', async (altitudeFt, alerts) => {
        const text = await messagesInside(altitudeFt, 1000, 5000);

        expect(text.includes('INSIDE SPC USE AIRSPACE')).toBe(alerts);
    });
});

const sua = (unit: HeadlessUnit) => messages(unit).filter(m => m.includes('AIRSPACE'));

// 3-39, 3-40: inside the lateral boundary and between the limits the unit shows INSIDE SPC USE AIRSPACE, whatever the
// shape of the boundary; here a circle of 5 NM around the aircraft
describe('circular areas (3-39, 3-40, #209)', () => {
    it('shows INSIDE SPC USE AIRSPACE in a circular restricted area (3-39, 3-40, #209)', async () => {
        const unit = await bootUnit({
            position: {lat: 47.0, lon: 8.0}, altitudeFt: 0,
            airspaces: [circularAirspace('R-CIRCLE', BoundaryType.Restricted, [47.0, 8.0], 5, {minFt: 0, maxFt: 5000})],
        });
        await settle(unit);
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);

        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE R-CIRCLE          REST 0ft to 5000ft']);
    });
});

/** NM of longitude at 47 N, flat over these few NM */
const NM_LON = 1 / (60 * Math.cos(47 * Math.PI / 180));
const NM_LAT = 1 / 60;

/** A box from south to north latitude and west to east longitude */
const box = (south: number, north: number, west: number, east: number): [number, number][] => [[north, west], [north, east], [south, east], [south, west]];

/** The aircraft at 47 N 8 E, flying `trackTrue` at 120 kt (20 NM in 10 minutes), after one search of the alert */
async function flying(trackTrue: number, airspaces: ReturnType<typeof airspace>[], o: Partial<BootOptions> = {}) {
    const unit = await bootUnit({position: {lat: 47.0, lon: 8.0}, altitudeFt: 1200, airspaces, ...o});
    await settle(unit);
    await moveAircraft(unit, {lat: 47.0, lon: 8.0}, {groundspeedKt: 120, trackTrue});
    // The alert searches every 10 s
    await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
    return unit;
}

// Figure 3-125's vertical limits, 1000 to 18000 ft MSL. The aircraft flies at 1200 ft, between the floor and the
// ceiling.
const LIMITS: AirspaceOptions = {minFt: 1000, maxFt: 18000};

describe('AIRSPACE ALERT ahead on the track', () => {
    // 10 NM ahead at 120 kt: 5 minutes to the boundary
    const fiveMinutes = () => airspace('R-AHEAD', BoundaryType.Restricted, box(47 + 10 * NM_LAT, 47.4, 7.9, 8.1), LIMITS);

    it('alerts 5 minutes before the boundary (3-40, B-1)', async () => {
        const unit = await flying(0, [fiveMinutes()]);

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: R-AHEAD           REST 1000ft to 18000ft']);
    });

    // Figure 3-125: the message, its name and type, and its vertical limits. The figure also shows the controlling
    // agency on line 3, which the sim's boundary data does not carry, so this test does not look at line 3
    it('shows the name, the type and the vertical limits on the MSG page (3-39, figure 3-125)', async () => {
        const unit = await flying(0, [fiveMinutes()]);
        await unit.panel.msg();

        const rows = Screen.read().text().split('\n');
        const at = rows.findIndex(r => r.trimEnd() === 'AIRSPACE ALERT:');
        expect(at).toBeGreaterThanOrEqual(0);
        expect(rows[at + 1]).toBe(' R-AHEAD           REST');
        expect(rows[at + 2].trimEnd()).toBe(' 1000ft to 18000ft');
    });

    // 30 NM ahead at 120 kt: 15 minutes, and far beyond 2 NM
    it('does not alert 15 minutes before the boundary (3-40, B-1)', async () => {
        const unit = await flying(0, [airspace('R-FAR', BoundaryType.Restricted, box(47.5, 47.7, 7.9, 8.1), LIMITS)], {storage: REAL});

        expect(sua(unit)).toEqual([]);
        // The list is the live one: the empty storage has no last position, so the first fix differs from it
        expect(messages(unit)).toContain('POSITION DIFFERS FROM LAST POSITION BY > 2NM');
    });

    // The message is given once while the projection keeps meeting the area (characterization: the manual names the
    // trigger, not the repetition)
    it('alerts once over two searches (characterization)', async () => {
        const unit = await flying(0, [fiveMinutes()]);
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit)).toHaveLength(1);
    });

    // 3-39, 3-40: the alert is three-dimensional, and the 10 minute projection checks the altitude like the alert inside
    // the area does (#127). The same area 5 minutes ahead, with the aircraft at 3000 ft, well above the floor plus the
    // buffer and below the ceiling, alerts; with the aircraft above the ceiling and the buffer (3-41) it does not
    it('alerts 5 minutes before an area ahead that the aircraft is below the ceiling of (3-39, 3-40, #127)', async () => {
        const unit = await flying(0, [fiveMinutes()], {altitudeFt: 3000});

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: R-AHEAD           REST 1000ft to 18000ft']);
    });

    it('does not alert for an area ahead that the aircraft is above the ceiling and buffer of (3-39, 3-40, 3-41, #127)', async () => {
        const unit = await flying(0, [fiveMinutes()], {altitudeFt: 18600});

        expect(sua(unit)).toEqual([]);
    });

    // 3-39: the alert is three-dimensional. The same area 5 minutes ahead, but from 5000 ft up: the aircraft at 1200 ft
    // passes below it and its 500 ft buffer
    it('does not alert for an area ahead whose floor is above the aircraft (3-39)', async () => {
        const unit = await flying(0, [airspace('R-HIGH', BoundaryType.Restricted, box(47 + 10 * NM_LAT, 47.4, 7.9, 8.1), {minFt: 5000, maxFt: 18000})], {storage: REAL});

        expect(sua(unit)).toEqual([]);
        // The list is the live one: the empty storage has no last position, so the first fix differs from it
        expect(messages(unit)).toContain('POSITION DIFFERS FROM LAST POSITION BY > 2NM');
    });

    // After the pilot has read the alert and turned away, turning back toward the area alerts again (characterization)
    it('alerts again after the track turned away and back (characterization)', async () => {
        const unit = await flying(0, [fiveMinutes()]);
        await unit.panel.msg();
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.msg();
        await moveAircraft(unit, {lat: 47.0, lon: 8.0}, {groundspeedKt: 120, trackTrue: 180});
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);
        expect(sua(unit)).toEqual([]); // Precondition: read, and away from the area

        await moveAircraft(unit, {lat: 47.0, lon: 8.0}, {groundspeedKt: 120, trackTrue: 0});
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: R-AHEAD           REST 1000ft to 18000ft']);
    });
});

// B-1, 3-40: the alert is also given within about 2 NM of an area, even if the projected track never enters it. The
// area's west edge is 1 NM east of the aircraft and runs north-south beside it, 12 NM south and north.
describe('AIRSPACE ALERT within 2 NM (3-40, B-1)', () => {
    const beside = () => airspace('R-BESIDE', BoundaryType.Restricted, box(47 - 12 * NM_LAT, 47 + 12 * NM_LAT, 8 + NM_LON, 8 + 10 * NM_LON), LIMITS);

    // The sibling of the next test: the same area and position, turned toward the area, alerts by the 10-minute rule, so
    // the setup holds
    it('alerts when the track turns toward the area 1 NM away (3-40, B-1)', async () => {
        const unit = await flying(90, [beside()]);

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: R-BESIDE          REST 1000ft to 18000ft']);
    });

    it('alerts on a track along the area 1 NM away (3-40, B-1, #189)', async () => {
        const unit = await flying(0, [beside()]);

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: R-BESIDE          REST 1000ft to 18000ft']);
    });

    // The same area 3 NM away: beyond 2 NM, and the track never meets it
    it('does not alert on a track along an area 3 NM away (3-40, B-1)', async () => {
        const unit = await flying(0, [airspace('R-FAR', BoundaryType.Restricted, box(47 - 12 * NM_LAT, 47 + 12 * NM_LAT, 8 + 3 * NM_LON, 8 + 10 * NM_LON), LIMITS)]);

        expect(sua(unit)).toEqual([]);
    });

    // 3-39, 3-40: the alert is three-dimensional, so the 2 NM rule checks the altitude too: the floor of 5000 ft and its
    // buffer are above the aircraft at 1200 ft
    it('does not alert along an area 1 NM away whose floor is above the aircraft and the buffer (3-39, 3-40)', async () => {
        const unit = await flying(0, [airspace('R-HIGH', BoundaryType.Restricted, box(47 - 12 * NM_LAT, 47 + 12 * NM_LAT, 8 + NM_LON, 8 + 10 * NM_LON), {minFt: 5000, maxFt: 18000})]);

        expect(sua(unit)).toEqual([]);
    });

    // The edge of a circle is a curve: the aircraft is 1 NM from it, 11 NM from the center of a circle of 10 NM
    it('alerts beside a circular area 1 NM away (3-40, B-1, #189)', async () => {
        const unit = await flying(0, [circularAirspace('R-CIRCLE', BoundaryType.Restricted, [47.0, 8 + 11 * NM_LON], 10, LIMITS)]);

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: R-CIRCLE          REST 1000ft to 18000ft']);
    });
});

// The guide gives the distance as about 2 NM; these two rows hold the code's reading of it, ALERT_DISTANCE_NM = 2, not the
// real unit: an edge 1.8 NM away alerts, an edge 2.2 NM away does not. The area is that of the describe above, moved east.
describe('AIRSPACE ALERT at the 2 NM threshold (characterization)', () => {
    it.each([
        [1.8, ['AIRSPACE ALERT: R-EDGE            REST 1000ft to 18000ft']],
        [2.2, []],
    ])('on a track along an area %s NM away the alert is: %j (characterization)', async (nm, expected) => {
        const unit = await flying(0, [airspace('R-EDGE', BoundaryType.Restricted, box(47 - 12 * NM_LAT, 47 + 12 * NM_LAT, 8 + nm * NM_LON, 8 + 10 * NM_LON), LIMITS)]);

        expect(sua(unit)).toEqual(expected);
    });
});

describe('INSIDE SPC USE AIRSPACE after the alert', () => {
    // 1 NM ahead: the aircraft is alerted, then enters
    const enter = () => airspace('R-ENTER', BoundaryType.Restricted, box(47 + NM_LAT, 47.4, 7.9, 8.1), LIMITS);

    it('shows INSIDE SPC USE AIRSPACE once the aircraft is in the area (3-40)', async () => {
        const unit = await flying(0, [enter()]);
        expect(sua(unit)).toEqual(['AIRSPACE ALERT: R-ENTER           REST 1000ft to 18000ft']); // Precondition

        await moveAircraft(unit, pointFrom({lat: 47.0, lon: 8.0}, 0, 2), {groundspeedKt: 120, trackTrue: 0});
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit).filter(m => m.startsWith('INSIDE'))).toEqual(['INSIDE SPC USE AIRSPACE R-ENTER           REST 1000ft to 18000ft']);
    });

    // The alert goes once the aircraft is in the area (characterization)
    it('removes AIRSPACE ALERT once the aircraft is in the area (characterization)', async () => {
        const unit = await flying(0, [enter()]);
        expect(sua(unit)).toEqual(['AIRSPACE ALERT: R-ENTER           REST 1000ft to 18000ft']); // Precondition

        await moveAircraft(unit, pointFrom({lat: 47.0, lon: 8.0}, 0, 2), {groundspeedKt: 120, trackTrue: 0});
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit).filter(m => m.startsWith('AIRSPACE ALERT'))).toEqual([]);
    });

    // The message goes with the aircraft leaving the area laterally (characterization)
    it('removes INSIDE SPC USE AIRSPACE once the aircraft has left the area (characterization)', async () => {
        const unit = await flying(0, [airspace('R-AROUND', BoundaryType.Restricted, box(46.9, 47.1, 7.9, 8.1), LIMITS)]);
        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE R-AROUND          REST 1000ft to 18000ft']); // Precondition

        await moveAircraft(unit, {lat: 47.3, lon: 8.0}, {groundspeedKt: 120, trackTrue: 0});

        expect(sua(unit)).toEqual([]);
    });

    // While the aircraft stays inside, the message is given once (characterization)
    it('shows INSIDE SPC USE AIRSPACE once over two searches (characterization)', async () => {
        const unit = await flying(0, [airspace('R-AROUND', BoundaryType.Restricted, box(46.9, 47.1, 7.9, 8.1), LIMITS)]);
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit)).toHaveLength(1);
    });

    // Leaving and entering again gives the message again, once the first was read (characterization)
    it('shows INSIDE SPC USE AIRSPACE again on entering a second time (characterization)', async () => {
        const unit = await flying(0, [airspace('R-AROUND', BoundaryType.Restricted, box(46.9, 47.1, 7.9, 8.1), LIMITS)]);
        await unit.panel.msg();
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.msg();
        await moveAircraft(unit, {lat: 47.3, lon: 8.0}, {groundspeedKt: 120, trackTrue: 0});
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);
        expect(sua(unit)).toEqual([]); // Precondition: read, and outside

        await moveAircraft(unit, {lat: 47.0, lon: 8.0}, {groundspeedKt: 120, trackTrue: 180});
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE R-AROUND          REST 1000ft to 18000ft']);
    });
});

describe('the vertical limits', () => {
    /** Parked inside a box around the aircraft at the given altitude, after one search */
    async function inside(altitudeFt: number, o: AirspaceOptions, boot: Partial<BootOptions> = {}) {
        const unit = await bootUnit({
            position: {lat: 47.0, lon: 8.0}, altitudeFt,
            airspaces: [airspace('R-TEST', BoundaryType.Restricted, box(46.9, 47.1, 7.9, 8.1), o)], ...boot,
        });
        await settle(unit);
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        return sua(unit);
    }

    // 3-41: the manual's example. A buffer of 1000 ft stretches an area from 5000 to 12000 ft down to 4000 ft, and up to
    // 13000 ft (#127)
    it('alerts 900 ft below the floor with a buffer of 1000 ft (3-41)', async () => {
        expect(await inside(4100, {minFt: 5000, maxFt: 12000}, {storage: {airspaceAlertBuffer: 1000}}))
            .toEqual(['INSIDE SPC USE AIRSPACE R-TEST            REST 5000ft to 12000ft']);
    });

    it('does not alert 1100 ft below the floor with a buffer of 1000 ft (3-41)', async () => {
        expect(await inside(3900, {minFt: 5000, maxFt: 12000}, {storage: {airspaceAlertBuffer: 1000}})).toEqual([]);
    });

    it('alerts 900 ft above the ceiling with a buffer of 1000 ft (3-41, #127)', async () => {
        expect(await inside(12900, {minFt: 5000, maxFt: 12000}, {storage: {airspaceAlertBuffer: 1000}}))
            .toEqual(['INSIDE SPC USE AIRSPACE R-TEST            REST 5000ft to 12000ft']);
    });

    it('does not alert 1100 ft above the ceiling with a buffer of 1000 ft (3-41, #127)', async () => {
        expect(await inside(13100, {minFt: 5000, maxFt: 12000}, {storage: {airspaceAlertBuffer: 1000}})).toEqual([]);
    });

    // 3-41: the same margins at the floor of 1000 ft with the default buffer of 500 ft: 550 ft is inside the buffer, 450 ft
    // is beyond it
    it.each([
        [550, true],
        [450, false],
    ])('alerts at %i ft near a floor of 1000 ft with the default buffer: %s (3-41)', async (altitudeFt, alerts) => {
        expect(await inside(altitudeFt, {minFt: 1000, maxFt: 5000}))
            .toEqual(alerts ? ['INSIDE SPC USE AIRSPACE R-TEST            REST 1000ft to 5000ft'] : []);
    });

    // 3-41: the default buffer of the SET 8 page is 500 ft (KLN90BUserSettings), so 300 ft below the floor is inside it
    it('alerts 300 ft below the floor with the default buffer (3-41)', async () => {
        expect(await inside(700, {minFt: 1000, maxFt: 18000})).toEqual(['INSIDE SPC USE AIRSPACE R-TEST            REST 1000ft to 18000ft']);
    });

    // 3-39: a floor charted AGL is stored as the surface, so the aircraft at 500 ft is inside an area "from 3000 ft AGL".
    // Figure 3-126 shows such an area as BELOW and the ceiling
    it('treats a floor above ground as the surface (3-39, figure 3-126)', async () => {
        expect(await inside(500, {minFt: 3000, minType: BoundaryAltitudeType.AGL, maxFt: 5000}))
            .toEqual(['INSIDE SPC USE AIRSPACE R-TEST            REST BELOW 5000ft']);
    });

    // 3-39: a ceiling charted AGL is stored as unlimited, so the aircraft at 25000 ft is inside an area "up to 3000 ft AGL".
    // Only the start of the message is looked at here; the limits line has its own test below
    it('treats a ceiling above ground as unlimited (3-39)', async () => {
        const messages = await inside(25000, {minFt: 1000, maxFt: 3000, maxType: BoundaryAltitudeType.AGL});

        expect(messages).toHaveLength(1);
        expect(messages[0].slice(0, 30)).toBe('INSIDE SPC USE AIRSPACE R-TEST');
    });

    // No figure shows the limits line of an area without a ceiling
    it('shows ABOVE and the floor for an area without a ceiling (characterization)', async () => {
        expect(await inside(25000, {minFt: 1000, maxFt: 3000, maxType: BoundaryAltitudeType.AGL}))
            .toEqual(['INSIDE SPC USE AIRSPACE R-TEST            REST ABOVE 1000ft']);
    });

    // 3-40 NOTE: without an altitude input every altitude counts as inside the area
    it('counts every altitude as inside without an altitude input (3-40)', async () => {
        const noAltitude = panelXml(NO_ALTIMETER);
        expect(await inside(25000, {minFt: 1000, maxFt: 5000}, {panelXml: noAltitude}))
            .toEqual(['INSIDE SPC USE AIRSPACE R-TEST            REST 1000ft to 5000ft']);
    });

    // The limits show to the nearest 100 ft, as on the KLN 89 (the KLN 89 trainer, 2026-12-29)
    it.each<[string, AirspaceOptions, string]>([
        ['both limits below the half', {minFt: 1049, maxFt: 4949}, '1000ft to 4900ft'],
        ['both limits at the half', {minFt: 1050, maxFt: 4950}, '1100ft to 5000ft'],
        ['a ceiling alone', {minFt: 3000, minType: BoundaryAltitudeType.AGL, maxFt: 4949}, 'BELOW 4900ft'],
        ['a floor alone', {minFt: 1050, maxFt: 3000, maxType: BoundaryAltitudeType.AGL}, 'ABOVE 1100ft'],
        ['a floor just below zero', {minFt: -30, maxFt: 4999}, '0ft to 5000ft'],
    ])('shows %s to the nearest 100 ft', async (_, limits, line) => {
        expect(await inside(2000, limits)).toEqual([`INSIDE SPC USE AIRSPACE R-TEST            REST ${line}`]);
    });

    // The floor of 1060 ft shows as 1100 ft, and the alert still judges 1060 ft, 560 ft with the buffer of 500 ft. A pressure
    // altitude of 600 ft is an indicated one of 599 ft at 29.92": above 560 ft, but below the 600 ft of the floor shown
    it.each<[number, boolean]>([
        [600, true],
        [500, false],
    ])('judges the exact floor, not the one shown: at %i ft %s', async (altitudeFt, alerts) => {
        expect(await inside(altitudeFt, {minFt: 1060, maxFt: 5000}))
            .toEqual(alerts ? ['INSIDE SPC USE AIRSPACE R-TEST            REST 1100ft to 5000ft'] : []);
    });
});

// 3-40: Class B and C (and CTA and TMA, #582, tested below) are stored by their outer boundary as a cylinder, so every
// altitude below the upper limit counts as inside. Figure 3-126, on 3-39, shows such an alert with the upper limit only
describe('Class B and C as cylinders (#352)', () => {
    async function insideOf(type: BoundaryType, altitudeFt: number) {
        const unit = await bootUnit({
            position: {lat: 47.0, lon: 8.0}, altitudeFt,
            airspaces: [airspace('B-TEST', type, box(46.9, 47.1, 7.9, 8.1), {minFt: 3000, maxFt: 10000})],
        });
        await settle(unit);
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        return sua(unit);
    }

    it('shows the ceiling of a cylinder to the nearest 100 ft', async () => {
        const unit = await bootUnit({
            position: {lat: 47.0, lon: 8.0}, altitudeFt: 1500,
            airspaces: [airspace('B-TEST', BoundaryType.ClassB, box(46.9, 47.1, 7.9, 8.1), {minFt: 3000, maxFt: 10049})],
        });
        await settle(unit);
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE B-TEST            CL B BELOW 10000ft']);
    });

    it('alerts below the floor of a Class B sector and shows only its ceiling (3-40, 3-39, figure 3-126, #352)', async () => {
        expect(await insideOf(BoundaryType.ClassB, 1500)).toEqual(['INSIDE SPC USE AIRSPACE B-TEST            CL B BELOW 10000ft']);
    });

    it('alerts below the floor of a Class C sector and shows only its ceiling (3-40, 3-39, figure 3-126, #352)', async () => {
        expect(await insideOf(BoundaryType.ClassC, 1500)).toEqual(['INSIDE SPC USE AIRSPACE B-TEST            CL C BELOW 10000ft']);
    });

    it('shows only the ceiling between the floor and the ceiling of a Class B sector (3-40, 3-39, figure 3-126, #352)', async () => {
        expect(await insideOf(BoundaryType.ClassB, 5000)).toEqual(['INSIDE SPC USE AIRSPACE B-TEST            CL B BELOW 10000ft']);
    });

    it('does not alert above the ceiling and buffer of a Class B sector (3-39, 3-40, 3-41)', async () => {
        expect(await insideOf(BoundaryType.ClassB, 11000)).toEqual([]);
    });

    // The cylinder rule is for Class B, C, TMA and CTA only: any other type keeps its floor (3-39, 3-41)
    // and its buffer
    it('does not alert below the floor and its buffer of a Danger area (3-39, 3-41, #352)', async () => {
        expect(await insideOf(BoundaryType.Danger, 1500)).toEqual([]);
    });

    // The 10 minute projection uses the same vertical check, so the cylinder also alerts ahead of an aircraft that is
    // below the sector's floor (#352)
    it('alerts 5 minutes before a Class B sector ahead whose floor is above the aircraft (3-40, #352)', async () => {
        const unit = await flying(0, [airspace('B-AHEAD', BoundaryType.ClassB, box(47 + 10 * NM_LAT, 47.4, 7.9, 8.1), {minFt: 5000, maxFt: 10000})]);

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: B-AHEAD           CL B BELOW 10000ft']);
    });
});

// The name is cut so that a blank stays before the type (characterization)
describe('a long airspace name', () => {
    it('is cut one character before the type (characterization)', async () => {
        const unit = await bootUnit({
            position: {lat: 47.0, lon: 8.0}, altitudeFt: 0,
            airspaces: [airspace('LONG RESTRICTED AREA NAME', BoundaryType.Restricted, box(46.9, 47.1, 7.9, 8.1), {minFt: 0, maxFt: 5000})],
        });
        await settle(unit);
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);

        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE LONG RESTRICTED A REST 0ft to 5000ft']);
    });
});

describe('when the unit gives no SUA message (3-39, 3-41)', () => {
    async function parkedIn(type: BoundaryType, boot: Partial<BootOptions> = {}) {
        const unit = await bootUnit({
            position: {lat: 47.0, lon: 8.0}, altitudeFt: 0,
            airspaces: [airspace('AREA', type, box(46.9, 47.1, 7.9, 8.1), {minFt: 0, maxFt: 5000})], ...boot,
        });
        await settle(unit);
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        return unit;
    }

    // The passing sibling of the cases below
    it('alerts inside a MOA (3-39)', async () => {
        expect(sua(await parkedIn(BoundaryType.MOA))).toEqual(['INSIDE SPC USE AIRSPACE AREA               MOA 0ft to 5000ft']);
    });

    // 3-39: Class D is not among the SUA types the database stores
    it('does not alert inside a Class D (3-39)', async () => {
        expect(sua(await parkedIn(BoundaryType.ClassD))).toEqual([]);
    });

    // 3-41: SET 8 disables the alert
    it('does not alert with the alert disabled on SET 8 (3-41)', async () => {
        expect(sua(await parkedIn(BoundaryType.MOA, {storage: {airspaceAlertEnabled: false}}))).toEqual([]);
    });
});

// 3-41 NOTE: SUA alerting is disabled in the approach arm and approach active modes. The approach world of
// fixtures.ts arms the approach 29 NM north of KPRC; an area around that point is entered only there.
describe('SUA alert in the approach modes (3-41)', () => {
    async function at29(armed: boolean) {
        const w = approachWorld();
        const p = w.north(29);
        const unit = await bootUnit({
            facilities: w.facilities, position: w.north(40),
            airspaces: [airspace('R-APR', BoundaryType.Restricted, box(p.lat - 0.05, p.lat + 0.05, p.lon - 0.1, p.lon + 0.1), {minFt: 0, maxFt: 5000})],
            panelXml: panelXml(APR_ARM_SWITCH),
            storage: {...savedFlightplan(0, [w.enraa, w.kprc]), turnAnticipation: false},
        });
        await settle(unit);
        if (armed) await unit.panel.loadProcedure('APT 8');
        await moveAircraft(unit, p, {groundspeedKt: 120});
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        return unit;
    }

    // The passing sibling: without the approach the unit alerts at the same point
    it('alerts in the enroute mode (3-41)', async () => {
        const unit = await at29(false);

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_LEG);
        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE R-APR             REST 0ft to 5000ft']);
    });

    it('does not alert with the approach armed (3-41)', async () => {
        const unit = await at29(true);

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ARM_LEG);
        expect(sua(unit)).toEqual([]);
    });
});

// 3-41 NOTE, approach active: the approach world reaches APR 6.5 NM north of KPRC (approachWorld.test.ts); an area
// around that point, 0.6 NM north and south, is not reached before
describe('SUA alert in the approach active mode (3-41)', () => {
    const area = (w: ReturnType<typeof approachWorld>) => {
        const p = w.north(6.5);
        return airspace('R-FINAL', BoundaryType.Restricted, box(p.lat - 0.01, p.lat + 0.01, p.lon - 0.1, p.lon + 0.1), {minFt: 0, maxFt: 5000});
    };

    async function at6p5(approach: boolean) {
        const w = approachWorld();
        const unit = await bootUnit({
            facilities: w.facilities, position: w.north(7.5), airspaces: [area(w)],
            panelXml: panelXml(APR_ARM_SWITCH),
            storage: {...savedFlightplan(0, [w.enraa, w.kprc]), turnAnticipation: false},
        });
        await settle(unit);
        if (approach) {
            await unit.panel.loadProcedure('APT 8');
            // The approach arms and FAFAA becomes active: the wait of approachWorld.test.ts before the unit reaches APR
            await vi.advanceTimersByTimeAsync(31_000);
        }
        await moveAircraft(unit, w.north(6.5), {groundspeedKt: 120, trackTrue: 180});
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        return unit;
    }

    // The passing sibling
    it('alerts at that point in the enroute mode (3-41)', async () => {
        const unit = await at6p5(false);

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_LEG);
        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE R-FINAL           REST 0ft to 5000ft']);
    });

    it('does not alert with the approach active (3-41)', async () => {
        const unit = await at6p5(true);

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.APR_LEG);
        expect(sua(unit)).toEqual([]);
    });
});

// #410: the sim holds most areas as several boundaries with the same type, limits and vectors but other names. They are
// one area for the alert, under the shortest name. The copies are invented; there is no manual page for this.
describe('copies of one area (#410)', () => {
    const copies = () => [
        airspace('R-4711 ALPHA', BoundaryType.Restricted, box(47 + 10 * NM_LAT, 47.4, 7.9, 8.1), LIMITS),
        airspace('R-4711', BoundaryType.Restricted, box(47 + 10 * NM_LAT, 47.4, 7.9, 8.1), LIMITS),
    ];

    it('gives one AIRSPACE ALERT for two copies of an area, under the shortest name (#410)', async () => {
        const unit = await flying(0, copies());

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: R-4711            REST 1000ft to 18000ft']);
    });

    it('gives one INSIDE SPC USE AIRSPACE for two copies of an area (#410)', async () => {
        const unit = await bootUnit({
            position: {lat: 47.0, lon: 8.0}, altitudeFt: 1200,
            airspaces: [
                airspace('R-4711 ALPHA', BoundaryType.Restricted, box(46.9, 47.1, 7.9, 8.1), LIMITS),
                airspace('R-4711', BoundaryType.Restricted, box(46.9, 47.1, 7.9, 8.1), LIMITS),
            ],
        });
        await settle(unit);
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);

        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE R-4711            REST 1000ft to 18000ft']);
    });

    // The inside twin of the next test: the shortest copy was the one the unit is inside of; when it leaves the search the
    // other copy takes over, and the area is the same one, so there is no second message
    it('gives no second INSIDE SPC USE AIRSPACE when the copy with the shortest name leaves the search (#410)', async () => {
        const alpha = airspace('R-4711 ALPHA', BoundaryType.Restricted, box(46.9, 47.1, 7.9, 8.1), LIMITS);
        const plain = airspace('R-4711', BoundaryType.Restricted, box(46.9, 47.1, 7.9, 8.1), LIMITS);
        const unit = await bootUnit({position: {lat: 47.0, lon: 8.0}, altitudeFt: 1200, airspaces: [alpha, plain]});
        await settle(unit);
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE R-4711            REST 1000ft to 18000ft']); // Precondition

        unit.navdata.removeAirspace(plain.id);
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE R-4711            REST 1000ft to 18000ft']);
    });

    // The shortest copy was the one warned of; when it leaves the search the other copy takes over, and the area is the
    // same one, so there is no second message
    it('gives no second AIRSPACE ALERT when the copy with the shortest name leaves the search (#410)', async () => {
        const [alpha, plain] = copies();
        const unit = await flying(0, [alpha, plain]);
        expect(sua(unit)).toEqual(['AIRSPACE ALERT: R-4711            REST 1000ft to 18000ft']); // Precondition

        unit.navdata.removeAirspace(plain.id);
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: R-4711            REST 1000ft to 18000ft']);
    });

    // The area alerts again after the track turned away and back; by then only the longer-named copy is left, and the
    // message shows its name
    it('shows the name of the remaining copy when the area alerts again after the shortest copy left the search (#410)', async () => {
        const [alpha, plain] = copies();
        const unit = await flying(0, [alpha, plain]);
        unit.navdata.removeAirspace(plain.id);
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);
        await unit.panel.msg();
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.msg();
        await moveAircraft(unit, {lat: 47.0, lon: 8.0}, {groundspeedKt: 120, trackTrue: 180});
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);
        expect(sua(unit)).toEqual([]); // Precondition: read, and away from the area

        await moveAircraft(unit, {lat: 47.0, lon: 8.0}, {groundspeedKt: 120, trackTrue: 0});
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: R-4711 ALPHA      REST 1000ft to 18000ft']);
    });
});

// #412: the two airspace messages live as long as their condition holds; reading one does not remove it. The source is the
// AVsoftech KLN 90B trainer, 2026-10-22 (third-party, unreliable, no manual page): it kept both messages on the MSG page
// after they were read, replaced the alert with the INSIDE message on entering, and alerted again right after leaving.
describe('airspace messages while their condition holds (characterization, #412)', () => {
    // 10 NM ahead at 120 kt: 5 minutes to the boundary
    const fiveMinutes = () => airspace('R-AHEAD', BoundaryType.Restricted, box(47 + 10 * NM_LAT, 47.4, 7.9, 8.1), LIMITS);
    const around = () => airspace('R-AROUND', BoundaryType.Restricted, box(46.9, 47.1, 7.9, 8.1), LIMITS);

    /** Opens the MSG page to read the messages, and leaves it again with a second press, as the pilot does */
    async function readMessages(unit: HeadlessUnit) {
        await unit.panel.msg();
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.msg();
    }

    it('keeps AIRSPACE ALERT after it was read while the area is still ahead (characterization, #412)', async () => {
        const unit = await flying(0, [fiveMinutes()]);
        await readMessages(unit);
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: R-AHEAD           REST 1000ft to 18000ft']);
    });

    it('keeps INSIDE SPC USE AIRSPACE after it was read while inside (characterization, #412)', async () => {
        const unit = await flying(0, [around()]);
        await readMessages(unit);
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE R-AROUND          REST 1000ft to 18000ft']);
    });

    // Entering ends the alert of the area, so leaving it within 2 NM alerts again. The aircraft starts inside, moves 1 NM
    // north of the edge and is checked once
    it('alerts again on leaving an area within 2 NM (characterization, #412)', async () => {
        const unit = await flying(0, [around()]);
        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE R-AROUND          REST 1000ft to 18000ft']); // Precondition

        await moveAircraft(unit, {lat: 47.1 + NM_LAT, lon: 8.0}, {groundspeedKt: 120, trackTrue: 0});
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: R-AROUND          REST 1000ft to 18000ft']);
    });

    // The same, after the alert was given before the aircraft entered: entering ends that alert, or the area would stay
    // warned of and leaving it would give no new one
    it('alerts again on leaving an area it was alerted to before entering (characterization, #412)', async () => {
        const unit = await flying(0, [airspace('R-ENTER', BoundaryType.Restricted, box(47 + NM_LAT, 47.4, 7.9, 8.1), LIMITS)]);
        expect(sua(unit)).toEqual(['AIRSPACE ALERT: R-ENTER           REST 1000ft to 18000ft']); // Precondition
        await moveAircraft(unit, {lat: 47.2, lon: 8.0}, {groundspeedKt: 120, trackTrue: 0});
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);
        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE R-ENTER           REST 1000ft to 18000ft']); // Precondition

        await moveAircraft(unit, {lat: 47.4 + NM_LAT, lon: 8.0}, {groundspeedKt: 120, trackTrue: 0});
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: R-ENTER           REST 1000ft to 18000ft']);
    });

    // The unit loses its messages at power-off; the condition still holds at power-on, so the alert comes again
    it('shows AIRSPACE ALERT again after a power cycle while the area is still ahead (characterization, #412)', async () => {
        const unit = await flying(0, [fiveMinutes()]);
        expect(sua(unit)).toEqual(['AIRSPACE ALERT: R-AHEAD           REST 1000ft to 18000ft']); // Precondition

        await unit.panel.powerCycle();
        await unit.panel.approveSelfTest();
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: R-AHEAD           REST 1000ft to 18000ft']);
    });

    // SET 8 disables the alert; the open message goes with it
    it('removes AIRSPACE ALERT when the alert is disabled on SET 8 (characterization, #412)', async () => {
        const unit = await flying(0, [fiveMinutes()]);
        expect(sua(unit)).toEqual(['AIRSPACE ALERT: R-AHEAD           REST 1000ft to 18000ft']); // Precondition

        unit.props.userSettings.getSetting('airspaceAlertEnabled').set(false);
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit)).toEqual([]);
    });

    // An area that left the search entirely is not warned of any more; its key must not keep the message valid
    it('removes AIRSPACE ALERT when its area leaves the search (characterization, #412)', async () => {
        const ahead = fiveMinutes();
        const unit = await flying(0, [ahead]);
        expect(sua(unit)).toEqual(['AIRSPACE ALERT: R-AHEAD           REST 1000ft to 18000ft']); // Precondition

        unit.navdata.removeAirspace(ahead.id);
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit)).toEqual([]);
    });

    // The inside twin: the aircraft is still where the area was, but the area is gone from the search
    it('removes INSIDE SPC USE AIRSPACE when its area leaves the search (characterization, #412)', async () => {
        const area = around();
        const unit = await flying(0, [area]);
        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE R-AROUND          REST 1000ft to 18000ft']); // Precondition

        unit.navdata.removeAirspace(area.id);
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit)).toEqual([]);
    });

    // The live position makes the alert go at once when the aircraft enters, before the next check (10 s) drops the key
    it('removes AIRSPACE ALERT at once when the aircraft enters the area (characterization, #412)', async () => {
        const unit = await flying(0, [fiveMinutes()]);
        expect(sua(unit)).toEqual(['AIRSPACE ALERT: R-AHEAD           REST 1000ft to 18000ft']); // Precondition

        await moveAircraft(unit, {lat: 47.2, lon: 8.0}, {groundspeedKt: 120, trackTrue: 0});
        await vi.advanceTimersByTimeAsync(1000);

        expect(sua(unit).filter(m => m.startsWith('AIRSPACE ALERT'))).toEqual([]);
    });

    /**
     * Advances the clock a second at a time until a check of the alert has posted a message that starts with prefix, so
     * that the next check is about 10 s away
     */
    async function untilPosted(unit: HeadlessUnit, prefix: string) {
        for (let i = 0; !sua(unit).some(m => m.startsWith(prefix)); i++) {
            if (i >= ALERT_PERIOD_MS / 1000) throw new Error(`untilPosted: no ${prefix} within one period of the alert`);
            await vi.advanceTimersByTimeAsync(1000);
        }
    }

    // The aircraft enters an area 1 NM north of it, is out of it for a few seconds between two checks, and back in. The
    // live position drops the message at once; the next check finds the aircraft inside again and posts a new message,
    // which is unread although the first one was read, so MSG flashes
    it('shows INSIDE SPC USE AIRSPACE again after a few seconds outside between two checks (characterization, #412)', async () => {
        const unit = await flying(0, [airspace('R-ENTER', BoundaryType.Restricted, box(47 + NM_LAT, 47.4, 7.9, 8.1), LIMITS)]);
        await moveAircraft(unit, {lat: 47.2, lon: 8.0}, {groundspeedKt: 120, trackTrue: 0});
        await untilPosted(unit, 'INSIDE');
        await readMessages(unit);
        expect(unit.props.messageHandler.hasUnreadMessages()).toBe(false); // Precondition: read

        await moveAircraft(unit, {lat: 47.0, lon: 8.0}, {groundspeedKt: 120});
        expect(sua(unit)).toEqual([]); // Precondition: outside, the message is gone and no check has run
        await moveAircraft(unit, {lat: 47.2, lon: 8.0}, {groundspeedKt: 120});
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE R-ENTER           REST 1000ft to 18000ft']);
        expect(unit.props.messageHandler.getMessages().filter(m => m.message[0] === 'INSIDE SPC USE AIRSPACE').map(m => m.seen)).toEqual([false]);
        expect(unit.props.messageHandler.hasUnreadMessages()).toBe(true);
    });

    // The alert twin: the aircraft flies north 1 NM beside an area, nicks into it for a few seconds between two checks and
    // flies on beside it. The next check finds the area within 2 NM again and posts a new alert
    it('alerts again after a few seconds in the area between two checks, beside it within 2 NM (characterization, #412)', async () => {
        const unit = await flying(0, [airspace('R-SKIRT', BoundaryType.Restricted, box(47 - 12 * NM_LAT, 47 + 12 * NM_LAT, 8 + 3 * NM_LON, 8 + 10 * NM_LON), LIMITS)]);
        expect(sua(unit)).toEqual([]); // Precondition: 3 NM away, no alert
        await moveAircraft(unit, {lat: 47.0, lon: 8 + 2 * NM_LON}, {groundspeedKt: 120, trackTrue: 0});
        await untilPosted(unit, 'AIRSPACE ALERT');

        await moveAircraft(unit, {lat: 47.0, lon: 8 + 3.5 * NM_LON}, {groundspeedKt: 120});
        expect(sua(unit)).toEqual([]); // Precondition: inside, the alert is gone and no check has run
        await moveAircraft(unit, {lat: 47.0, lon: 8 + 2 * NM_LON}, {groundspeedKt: 120, trackTrue: 0});
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: R-SKIRT           REST 1000ft to 18000ft']);
    });

    // The inside twin of the power cycle test
    it('shows INSIDE SPC USE AIRSPACE again after a power cycle while inside (characterization, #412)', async () => {
        const unit = await flying(0, [around()]);
        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE R-AROUND          REST 1000ft to 18000ft']); // Precondition

        await unit.panel.powerCycle();
        await unit.panel.approveSelfTest();
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);

        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE R-AROUND          REST 1000ft to 18000ft']);
    });

    it('removes INSIDE SPC USE AIRSPACE when the alert is disabled on SET 8 (characterization, #412)', async () => {
        const unit = await flying(0, [around()]);
        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE R-AROUND          REST 1000ft to 18000ft']); // Precondition

        unit.props.userSettings.getSetting('airspaceAlertEnabled').set(false);
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit)).toEqual([]);
    });

    // The approach world of fixtures.ts arms the approach 29 NM north of KPRC. The unit flies south toward KPRC, 9 NM
    // before an area it is alerted to in the enroute mode, then passes 1 NM past its south edge, where the approach arms
    async function alertedBeforeArming() {
        const w = approachWorld();
        const p = w.north(31);
        const unit = await bootUnit({
            facilities: w.facilities, position: w.north(40),
            airspaces: [airspace('R-APR', BoundaryType.Restricted, box(p.lat - 0.01, p.lat + 0.01, p.lon - 0.1, p.lon + 0.1), LIMITS)],
            panelXml: panelXml(APR_ARM_SWITCH), altitudeFt: 1200,
            storage: {...savedFlightplan(0, [w.enraa, w.kprc]), turnAnticipation: false},
        });
        await settle(unit);
        await moveAircraft(unit, w.north(40), {groundspeedKt: 120, trackTrue: 180});
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        return unit;
    }

    it('removes AIRSPACE ALERT when the approach is armed (characterization, #412)', async () => {
        const unit = await alertedBeforeArming();
        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_LEG); // Precondition
        expect(sua(unit)).toEqual(['AIRSPACE ALERT: R-APR             REST 1000ft to 18000ft']); // Precondition

        await unit.panel.loadProcedure('APT 8');
        await moveAircraft(unit, approachWorld().north(29), {groundspeedKt: 120, trackTrue: 180});
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ARM_LEG);
        expect(sua(unit)).toEqual([]);
    });

    // The inside twin: the aircraft is in an area around the point where the approach arms, 29 NM north of KPRC
    it('removes INSIDE SPC USE AIRSPACE when the approach is armed (characterization, #412)', async () => {
        const w = approachWorld();
        const p = w.north(29);
        const unit = await bootUnit({
            facilities: w.facilities, position: w.north(40),
            airspaces: [airspace('R-APR', BoundaryType.Restricted, box(p.lat - 0.05, p.lat + 0.05, p.lon - 0.1, p.lon + 0.1), LIMITS)],
            panelXml: panelXml(APR_ARM_SWITCH), altitudeFt: 1200,
            storage: {...savedFlightplan(0, [w.enraa, w.kprc]), turnAnticipation: false},
        });
        await settle(unit);
        await moveAircraft(unit, p, {groundspeedKt: 120, trackTrue: 180});
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_LEG); // Precondition
        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE R-APR             REST 1000ft to 18000ft']); // Precondition

        await unit.panel.loadProcedure('APT 8');
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ARM_LEG);
        expect(sua(unit)).toEqual([]);
    });

    // Leaving the band vertically ends the entered state while the aircraft stays laterally inside; coming back down
    // posts a new message
    it('removes INSIDE SPC USE AIRSPACE when the aircraft climbs out of the area (characterization, #412)', async () => {
        const unit = await flying(0, [around()]);
        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE R-AROUND          REST 1000ft to 18000ft']); // Precondition

        unit.env.sim.set('PRESSURE ALTITUDE', 'feet', 25000);
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);
        expect(sua(unit)).toEqual([]);

        unit.env.sim.set('PRESSURE ALTITUDE', 'feet', 1200);
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE R-AROUND          REST 1000ft to 18000ft']);
    });
});

// #523 and its comment: the sim holds a Class B or C area as several sectors with the same name and type. They are one
// area for the alert: one message, inside when in any sector, near when near any sector, and the cylinder of 3-40 under
// the highest ceiling of the sectors. The sectors are invented.
describe('the sectors of a Class B (3-40, #523)', () => {
    const SEATTLE = (corners: [number, number][], maxFt = 10000) => airspace('SEATTLE', BoundaryType.ClassB, corners, {minFt: 3000, maxFt});

    /** Opens the MSG page to read the messages, and leaves it again with a second press, as the pilot does */
    async function readMessages(unit: HeadlessUnit) {
        await unit.panel.msg();
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.msg();
    }

    // Two sectors one behind the other, 5 to 10 NM and 10 to 15 NM ahead: the 10 minute track meets both
    it('posts one AIRSPACE ALERT for two sectors of a Class B (3-40, #523)', async () => {
        const unit = await flying(0, [
            SEATTLE(box(47 + 5 * NM_LAT, 47 + 10 * NM_LAT, 7.9, 8.1)),
            SEATTLE(box(47 + 10 * NM_LAT, 47 + 15 * NM_LAT, 7.9, 8.1)),
        ]);

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: SEATTLE           CL B BELOW 10000ft']);
    });

    it('posts one AIRSPACE ALERT for two sectors of a Class C (3-40, #523)', async () => {
        const unit = await flying(0, [
            airspace('BOEING', BoundaryType.ClassC, box(47 + 5 * NM_LAT, 47 + 10 * NM_LAT, 7.9, 8.1), {minFt: 1500, maxFt: 4000}),
            airspace('BOEING', BoundaryType.ClassC, box(47 + 10 * NM_LAT, 47 + 15 * NM_LAT, 7.9, 8.1), {minFt: 2000, maxFt: 4000}),
        ]);

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: BOEING            CL C BELOW 4000ft']);
    });

    // 3-39: a ceiling above ground counts as unlimited. One sector's ceiling is 7000 ft MSL, the other's (6 NM north) is
    // above ground, so the area has no ceiling: the aircraft at 8000 ft in the first sector is inside, and the message
    // shows no limits line
    it('shows no ceiling when the ceiling of one sector is above ground (3-39, 3-40, #523)', async () => {
        const unit = await flying(0, [
            SEATTLE(box(46.9, 47.1, 7.9, 8.1), 7000),
            airspace('SEATTLE', BoundaryType.ClassB, box(47.2, 47.4, 7.9, 8.1), {minFt: 3000, maxFt: 3000, maxType: BoundaryAltitudeType.AGL}),
        ], {altitudeFt: 8000});

        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE SEATTLE           CL B']);
    });

    // The alert's search holds the boundaries of the circle of its next 10 minutes; a sector of an area that enters or leaves it on a later
    // check must not post the area's alert anew. The aircraft has read the alert; the other sector has the lower ceiling
    it('posts no second AIRSPACE ALERT when a second sector enters the search (#523)', async () => {
        const unit = await flying(0, [SEATTLE(box(47 + 5 * NM_LAT, 47 + 10 * NM_LAT, 7.9, 8.1))]);
        expect(sua(unit)).toEqual(['AIRSPACE ALERT: SEATTLE           CL B BELOW 10000ft']); // Precondition
        await readMessages(unit);

        unit.navdata.addAirspace(SEATTLE(box(47 + 10 * NM_LAT, 47 + 15 * NM_LAT, 7.9, 8.1), 7000));
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: SEATTLE           CL B BELOW 10000ft']);
        expect(unit.props.messageHandler.getMessages().filter(m => m.message[0] === 'AIRSPACE ALERT:').map(m => m.seen)).toEqual([true]);
    });

    it('posts no second AIRSPACE ALERT when a sector leaves the search (#523)', async () => {
        const second = SEATTLE(box(47 + 10 * NM_LAT, 47 + 15 * NM_LAT, 7.9, 8.1), 7000);
        const unit = await flying(0, [SEATTLE(box(47 + 5 * NM_LAT, 47 + 10 * NM_LAT, 7.9, 8.1)), second]);
        expect(sua(unit)).toEqual(['AIRSPACE ALERT: SEATTLE           CL B BELOW 10000ft']); // Precondition
        await readMessages(unit);

        unit.navdata.removeAirspace(second.id);
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: SEATTLE           CL B BELOW 10000ft']);
        expect(unit.props.messageHandler.getMessages().filter(m => m.message[0] === 'AIRSPACE ALERT:').map(m => m.seen)).toEqual([true]);
    });

    it('shows the highest ceiling of the sectors (3-40, #523)', async () => {
        const unit = await flying(0, [
            SEATTLE(box(47 + 5 * NM_LAT, 47 + 10 * NM_LAT, 7.9, 8.1), 7000),
            SEATTLE(box(47 + 10 * NM_LAT, 47 + 15 * NM_LAT, 7.9, 8.1), 10000),
        ]);

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: SEATTLE           CL B BELOW 10000ft']);
    });

    // 3-40: the area is one cylinder under its highest ceiling. At 8000 ft the aircraft is above the ceiling of the sector
    // it is in, and its buffer, but below the ceiling of the other sector, 6 NM north
    it('counts an altitude above the ceiling of one sector but below the highest ceiling as inside (3-40, #523)', async () => {
        const unit = await flying(0, [
            SEATTLE(box(46.9, 47.1, 7.9, 8.1), 7000),
            SEATTLE(box(47.2, 47.4, 7.9, 8.1), 10000),
        ], {altitudeFt: 8000});

        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE SEATTLE           CL B BELOW 10000ft']);
    });

    // #573: the alert searches only its circle (#570), and a second search finds the rest of a cylinder area it holds.
    // Flying south at 120 kt the circle (12.3 NM around a point 10 NM south) ends about 2 NM north of the aircraft; the
    // sector with the higher ceiling starts 12 NM north of it. The aircraft at 8000 ft is inside the area's cylinder
    it('counts the ceiling of a sector of the Class B outside the alert circle (3-40, #573)', async () => {
        const unit = await flying(180, [
            SEATTLE(box(46.9, 47.1, 7.9, 8.1), 7000),
            SEATTLE(box(47.2, 47.4, 7.9, 8.1), 10000),
        ], {altitudeFt: 8000});

        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE SEATTLE           CL B BELOW 10000ft']);
    });

    // Two overlapping sectors, both around the aircraft
    it('posts one INSIDE SPC USE AIRSPACE when inside a Class B with two sectors (#523)', async () => {
        const unit = await flying(0, [
            SEATTLE(box(46.9, 47.1, 7.9, 8.1)),
            SEATTLE(box(46.95, 47.2, 7.95, 8.2), 7000),
        ]);

        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE SEATTLE           CL B BELOW 10000ft']);
    });

    // The first sector is a triangle west of the aircraft: its bounding box holds the aircraft, so the search hands it
    // out first, but its edge is 4 NM away and the track north never meets it. The second sector's west edge is 1 NM east
    it('alerts beside the second sector of a Class B (3-40, #523)', async () => {
        const unit = await flying(0, [
            SEATTLE([[47 - 20 * NM_LAT, 8 - 20 * NM_LON], [47 + 20 * NM_LAT, 8 - 20 * NM_LON], [47 - 20 * NM_LAT, 8 + 10 * NM_LON]]),
            SEATTLE(box(47 - 12 * NM_LAT, 47 + 12 * NM_LAT, 8 + NM_LON, 8 + 10 * NM_LON)),
        ]);

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: SEATTLE           CL B BELOW 10000ft']);
    });

    // The same triangle first; the second sector lies 5 to 10 NM ahead, where only the 10 minute track meets it
    it('alerts ahead of the second sector of a Class B (3-40, #523)', async () => {
        const unit = await flying(0, [
            SEATTLE([[47 - 20 * NM_LAT, 8 - 20 * NM_LON], [47 + 20 * NM_LAT, 8 - 20 * NM_LON], [47 - 20 * NM_LAT, 8 + 10 * NM_LON]]),
            SEATTLE(box(47 + 5 * NM_LAT, 47 + 10 * NM_LAT, 7.95, 8.05)),
        ]);

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: SEATTLE           CL B BELOW 10000ft']);
    });

    // The live position makes the alert go at once when the aircraft enters the area, here its second sector: the
    // triangle comes first, and the aircraft flies into the sector ahead before the next check
    it('removes AIRSPACE ALERT at once when the aircraft enters the second sector of a Class B (#523)', async () => {
        const unit = await flying(0, [
            SEATTLE([[47 - 20 * NM_LAT, 8 - 20 * NM_LON], [47 + 20 * NM_LAT, 8 - 20 * NM_LON], [47 - 20 * NM_LAT, 8 + 10 * NM_LON]]),
            SEATTLE(box(47 + 5 * NM_LAT, 47 + 10 * NM_LAT, 7.95, 8.05)),
        ]);
        expect(sua(unit)).toEqual(['AIRSPACE ALERT: SEATTLE           CL B BELOW 10000ft']); // Precondition

        await moveAircraft(unit, {lat: 47 + 7 * NM_LAT, lon: 8.0}, {groundspeedKt: 120, trackTrue: 0});
        await vi.advanceTimersByTimeAsync(1000);

        expect(sua(unit).filter(m => m.startsWith('AIRSPACE ALERT'))).toEqual([]);
    });

    // The aircraft is in the southern sector, reads the message and flies on into the northern one: the area is the
    // same, so the read message stays and none is posted anew
    it('keeps INSIDE SPC USE AIRSPACE when moving from one sector into the next (#523)', async () => {
        const unit = await flying(0, [
            SEATTLE(box(46.9, 47.05, 7.9, 8.1)),
            SEATTLE(box(47.05, 47.2, 7.9, 8.1), 7000),
        ]);
        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE SEATTLE           CL B BELOW 10000ft']); // Precondition
        await readMessages(unit);

        await moveAircraft(unit, {lat: 47.1, lon: 8.0}, {groundspeedKt: 120, trackTrue: 0});
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE SEATTLE           CL B BELOW 10000ft']);
        expect(unit.props.messageHandler.getMessages().filter(m => m.message[0] === 'INSIDE SPC USE AIRSPACE').map(m => m.seen)).toEqual([true]);
    });

    // The open message must test the area as it is now: the northern sector joins the search only after the message was
    // posted, and the aircraft then flies into it. The area is the same, so the read message stays and none is posted
    // anew
    it('keeps INSIDE SPC USE AIRSPACE when moving into a sector that joined the search after the message (#523)', async () => {
        const unit = await flying(0, [SEATTLE(box(46.9, 47.05, 7.9, 8.1))]);
        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE SEATTLE           CL B BELOW 10000ft']); // Precondition
        await readMessages(unit);

        unit.navdata.addAirspace(SEATTLE(box(47.05, 47.2, 7.9, 8.1), 7000));
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);
        await moveAircraft(unit, {lat: 47.1, lon: 8.0}, {groundspeedKt: 120, trackTrue: 0});
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE SEATTLE           CL B BELOW 10000ft']);
        expect(unit.props.messageHandler.getMessages().filter(m => m.message[0] === 'INSIDE SPC USE AIRSPACE').map(m => m.seen)).toEqual([true]);
    });
});

// #548: in the MSFS 2024 navdata (sim check 2026-11-28) the copies of one area differ slightly in their vectors, boxes
// and limits. The restricted area of the fixture is held twice, with 81 and 33 vectors, boxes 0.001 degrees and limits a
// foot apart; the alert sees one area under the shortest name, with the limits of the copy with the most vectors, which
// is the sector's geometry
describe('copies of one area that differ slightly (#548)', () => {
    it('gives one INSIDE SPC USE AIRSPACE for the two copies of a restricted area (#548)', async () => {
        const unit = await bootUnit({position: {lat: 46.65, lon: -120.175}, altitudeFt: 1200, airspaces: r6714e()});
        await settle(unit);
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);

        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE R-6714E           REST 0ft to 29000ft']);
    });

    // The copy with the shortest name is a coarse diamond inside the box, the other copy fills it. The aircraft near the
    // north-east corner is inside the detailed outline only
    it('tests the position against the copy with the most vectors (#548)', async () => {
        const b = R6714E_BOX;
        const midLat = (b.top + b.bottom) / 2;
        const midLon = (b.left + b.right) / 2;
        const unit = await bootUnit({
            position: {lat: b.top - 0.01, lon: b.right - 0.01}, altitudeFt: 1200, airspaces: [
                airspace('R-6714E', BoundaryType.Restricted, [[b.top, midLon], [midLat, b.right], [b.bottom, midLon], [midLat, b.left]], {minFt: 0, maxFt: 29000}),
                boxCopy('R-6714E YAKIMA', BoundaryType.Restricted, b, 80, {minFt: 0, maxFt: 29000}),
            ],
        });
        await settle(unit);
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);

        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE R-6714E           REST 0ft to 29000ft']);
    });
});

// #571: Europe's en-route Class C blocks (FL100 to FL660) are not special use airspace. A Class B or C is dropped with an
// unlimited ceiling or one stored MSL above FL195; a ceiling stored above ground or of an unknown type stays (KLN 90B
// 3-39, KLN 89 3-29; the maintainer, 2026-12-06)
describe('Europe\'s en-route Class C (#571)', () => {
    const classCInside = async (altitudeFt: number, minFt: number, maxFt: number): Promise<string> => {
        const unit = await bootUnit({
            position: {lat: 47.0, lon: 8.0}, altitudeFt,
            airspaces: [airspace('AIRSPACE CLASS C', BoundaryType.ClassC, square, {minFt, maxFt})],
        });
        await settle(unit);
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        await unit.panel.msg();
        return Screen.read().text();
    };

    it('does not show INSIDE SPC USE AIRSPACE in a Class C of FL100 to FL660 at 12000 ft (#571)', async () => {
        expect(await classCInside(12000, 10000, 66000)).not.toContain('SPC USE AIRSPACE');
    });

    it('still shows INSIDE SPC USE AIRSPACE in a Class C of 0 to 4000 ft at 2000 ft (#571)', async () => {
        expect(await classCInside(2000, 0, 4000)).toContain('INSIDE SPC USE AIRSPACE');
    });
});

// #582: the sim files a TMA or CTA as a Class A to E with the word in its name. 3-39 lists both among the SUA types the
// unit knows, and 3-40 stores them as Class B and C are, by their outer boundary as one cylinder below the upper limit.
// The message names a TMA or CTA by the words before TMA or CTA, so that the type does not show twice (as the KLN 89's
// SUA 1, KLN 89 3-30). The areas are invented
describe('TMAs and CTAs (3-39, 3-40, #582)', () => {
    // Two sectors one behind the other, 5 to 10 NM and 10 to 15 NM ahead, the second with the higher ceiling. The aircraft
    // at 1500 ft is below the floor of both, also with the 500 ft buffer (2000 and 3000 ft), so it is inside only as a
    // cylinder, whichever sector comes first
    it('alerts for a TMA ahead as one cylinder below its highest ceiling (KLN 90B 3-39, 3-40, #582)', async () => {
        const unit = await flying(0, [
            airspace('LONDON TMA 1', BoundaryType.ClassA, box(47 + 5 * NM_LAT, 47 + 10 * NM_LAT, 7.9, 8.1), {minFt: 2500, maxFt: 6000}),
            airspace('LONDON TMA 8', BoundaryType.ClassA, box(47 + 10 * NM_LAT, 47 + 15 * NM_LAT, 7.9, 8.1), {minFt: 3500, maxFt: 11500}),
        ], {altitudeFt: 1500});

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: LONDON             TMA BELOW 11500ft']);
    });

    it('shows INSIDE SPC USE AIRSPACE in a CTA (#582)', async () => {
        const unit = await bootUnit({
            position: {lat: 47.0, lon: 8.0}, altitudeFt: 1200,
            airspaces: [airspace('ALPHA CTA', BoundaryType.ClassD, square, {minFt: 2500, maxFt: 5500})],
        });
        await settle(unit);
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);

        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE ALPHA              CTA BELOW 5500ft']);
    });

    it('does not alert for a Class E without TMA or CTA in its name (#582)', async () => {
        const unit = await bootUnit({
            position: {lat: 47.0, lon: 8.0}, altitudeFt: 1200,
            airspaces: [airspace('ALPHA', BoundaryType.ClassE, square, {minFt: 0, maxFt: 5500})],
        });
        await settle(unit);
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);

        expect(sua(unit)).toEqual([]);
    });

    // #571 holds for a TMA as for a Class B or C: a sector with a ceiling stored MSL above FL195 is an en-route block and
    // is left out, so the area's ceiling is that of its other sector
    it('leaves out a TMA sector whose ceiling is above FL195 (#571, #582)', async () => {
        const unit = await flying(0, [
            airspace('LONDON TMA 1', BoundaryType.ClassA, box(47 + 5 * NM_LAT, 47 + 10 * NM_LAT, 7.9, 8.1), {minFt: 2500, maxFt: 6000}),
            airspace('LONDON TMA 8', BoundaryType.ClassA, box(47 + 10 * NM_LAT, 47 + 15 * NM_LAT, 7.9, 8.1), {minFt: 3500, maxFt: 24500}),
        ], {altitudeFt: 2000});

        expect(sua(unit)).toEqual(['AIRSPACE ALERT: LONDON             TMA BELOW 6000ft']);
    });

    it('still leaves out a Class C above FL195 (#571)', async () => {
        const unit = await bootUnit({
            position: {lat: 47.0, lon: 8.0}, altitudeFt: 12000,
            airspaces: [airspace('AIRSPACE CLASS C', BoundaryType.ClassC, square, {minFt: 10000, maxFt: 66000})],
        });
        await settle(unit);
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);

        expect(sua(unit)).toEqual([]);
    });
});

// #570: the sim fills a capped search in no order of distance (observed 2026-12-06), so the alert searches only the circle
// of its next 10 minutes (3-40), with a cap far above what it holds
describe("the alert's search (#570)", () => {
    it('searches the circle ahead with a cap of 5000 (#570)', async () => {
        const unit = await bootUnit({position: {lat: 47.0, lon: 8.0}, altitudeFt: 0, airspaces: []});
        await settle(unit);
        await moveAircraft(unit, {lat: 47.0, lon: 8.0}, {groundspeedKt: 150, trackTrue: 90});
        await vi.advanceTimersByTimeAsync(ALERT_PERIOD_MS);

        const searches = unit.navdata.boundarySearches.filter(s => s.mask === SUA_SEARCH_FILTER);
        const last = searches[searches.length - 1];
        expect(last.maxItems).toBe(ALERT_SEARCH_CAP);
        expect(ALERT_SEARCH_CAP).toBe(5000);
        //150 kt east: 25 NM in 10 minutes, so the center lies 12.5 NM east (8.3055 E at 47 N) and the radius is
        //12.5 NM + 2 NM + 150 kt * 10 s = 14.917 NM
        expect(last.radiusNm).toBeCloseTo(14.917, 2);
        expect(last.lat).toBeCloseTo(47.0, 2);
        expect(last.lon).toBeCloseTo(8.3055, 2);
    });

    it('alerts inside an area that a cut of 100 would have dropped (#570)', async () => {
        const small: ReturnType<typeof circularAirspace>[] = [];
        for (let i = 0; i < 150; i++) {
            const lon = 8.0 + (20 + i * 70 / 150) / 41; //between 20 and 90 NM east
            small.push(circularAirspace(`R-FAR${i}`, BoundaryType.Restricted, [47.0, lon], 1, {minFt: 0, maxFt: 5000}));
        }
        const unit = await bootUnit({
            position: {lat: 47.0, lon: 8.0}, altitudeFt: 0,
            airspaces: [circularAirspace('R-HERE', BoundaryType.Restricted, [47.0, 8.0], 5, {minFt: 0, maxFt: 5000}), ...small],
        });
        unit.navdata.boundaryCut = 'farthest';
        await settle(unit);
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);

        expect(sua(unit)).toEqual(['INSIDE SPC USE AIRSPACE R-HERE            REST 0ft to 5000ft']);
    });
});
