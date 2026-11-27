import {describe, expect, it, vi} from 'vitest';
import {Facility, FixTypeFlags, FlightPlanLeg, LegTurnDirection} from '@microsoft/msfs-sdk';
import {bootUnit, HeadlessUnit, moveAircraft, settle} from '../../harness/boot';
import {standardRoute, variationNear} from '../../harness/fixtures';
import {airport, intersection, vor} from '../../harness/navdata/builders';
import {approach, Leg, withProcedures} from '../../harness/navdata/procedures';
import {savedFlightplan} from '../../harness/storage';
import {APR_ARM_SWITCH, LEG_OBS_SWITCH, NO_OBS, panelXml} from '../../harness/panelXml';
import {activeIdent, fplIdents, messageLines} from '../../harness/readers';
import {bootOnStandardRoute} from '../../harness/worldBoot';
import {Screen} from '../../harness/render/screen';
import {angleBetween, courseDeg, crossTrackNm, finalCourseDeg, pointBefore, pointFrom} from '../../harness/flight/geo';
import {KLNFixType} from '../../../kln90b/data/flightplan/Flightplan';
import {FROM, NavMode} from '../../../kln90b/data/VolatileMemory';

// The standard world: the final course KAAA - ABC is about 51.0, ABC - KBBB about 16
const {kaaa, abc, kbbb} = standardRoute();
const OBS_SOURCE_OFF = panelXml(NO_OBS);

async function legMode(unit: HeadlessUnit) {
    await unit.panel.selectPage('L', 'MOD 1');
    await unit.panel.ent();
    await vi.advanceTimersByTimeAsync(2000);
}

describe('LEG to OBS (5-36)', () => {
    // 5-36 rule 2.ii: when the unit is not the displayed source (ObsSource 0: the unit cannot read the indicator), the
    // course is chosen so that the deviation stays the same
    it('keeps a deviation of 2 NM when the unit chooses the course', async () => {
        const position = pointFrom(pointBefore(kaaa, abc, 5), 141, 2); // 2 NM right of the leg, 5 NM before ABC
        const unit = await bootOnStandardRoute({position, panelXml: OBS_SOURCE_OFF});
        const nav = unit.props.memory.navPage;
        expect(nav.xtkToActive!).toBeCloseTo(2, 1); // Precondition, by construction

        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(2000);

        expect(nav.navmode).toBe(NavMode.ENR_OBS);
        expect(activeIdent(unit)).toBe('ABC'); // 5-36 rule 1
        expect(nav.xtkToActive!).toBeCloseTo(2, 1);
    });

    // The same with a magnetic variation, so that the unit must convert the true course it chooses to the magnetic OBS.
    // The OBS course is magnetic and the path true: at a variation of 0 a missing conversion cannot be seen. The course
    // the unit chooses is the leg's course at the active waypoint (its final course) less the variation (#151).
    describe('keeps a deviation of 2 NM and sets the magnetic OBS course', () => {
        /** ObsSource 0, 5 NM before the end of the leg KAAA - `end`, 2 NM right of it */
        async function twoNmRight(end: Facility, magvar: number | ((lat: number, lon: number) => number) | undefined) {
            const position = pointFrom(pointBefore(kaaa, end, 5), finalCourseDeg(kaaa, end) + 90, 2);
            const unit = await bootUnit({facilities: [kaaa, end], position, panelXml: OBS_SOURCE_OFF, magvar, storage: savedFlightplan(0, [kaaa, end])});
            await settle(unit);
            const nav = unit.props.memory.navPage;
            expect(nav.xtkToActive!).toBeCloseTo(2, 1); // Precondition, by construction

            await unit.panel.obsMode();
            await vi.advanceTimersByTimeAsync(2000);
            return {unit, nav, trueCourse: finalCourseDeg(kaaa, end)};
        }

        // 5-35 item 6: an active VOR counts with its published variation, here 10 E (the sim stores east as negative)
        it('with the published variation of the active VOR (10 E)', async () => {
            const end = vor('ABC', abc.lat, abc.lon, {magneticVariation: -10});
            const {unit, nav, trueCourse} = await twoNmRight(end, undefined);

            expect(nav.navmode).toBe(NavMode.ENR_OBS);
            expect(Math.abs(unit.props.modeController.getObsMag() - (trueCourse - 10))).toBeLessThan(0.2);
            expect(nav.xtkToActive!).toBeCloseTo(2, 1);
        });

        // 5-35 item 6: the published variation holds where the variation model gives another one at the VOR (3 E)
        it('keeps the published variation of an active VOR where the model gives another (5-35)', async () => {
            const end = vor('ABC', abc.lat, abc.lon, {magneticVariation: -10});
            const {unit, nav, trueCourse} = await twoNmRight(end, 3);

            expect(nav.navmode).toBe(NavMode.ENR_OBS);
            expect(Math.abs(unit.props.modeController.getObsMag() - (trueCourse - 10))).toBeLessThan(0.2);
            expect(nav.xtkToActive!).toBeCloseTo(2, 1);
        });

        // 5-35; checked in the KLN 89 trainer, 2026-10-25 (the OBS variation at the waypoint) for a user waypoint and an
        // NDB: the unit used the variation at the waypoint, not the one at the aircraft. The trainer check did not cover
        // an airport; it follows by analogy with those two waypoints that are not VORs. Here 10 E within 1 NM of KBBB
        // and 0 at the aircraft, 2 NM before it
        it('with the variation at the active airport, not at the aircraft (10 E at KBBB)', async () => {
            const {unit, nav, trueCourse} = await twoNmRight(kbbb, variationNear(kbbb, 10));

            expect(nav.navmode).toBe(NavMode.ENR_OBS);
            expect(Math.abs(unit.props.modeController.getObsMag() - (trueCourse - 10))).toBeLessThan(0.2);
            expect(nav.xtkToActive!).toBeCloseTo(2, 1);
        });
    });

    // 5-36 rule 2.ii. The OBS course is laid through the active waypoint, so the unit takes the leg's course at that
    // waypoint, where the great circle of the leg has another course than at the aircraft. 100 NM before the end of a
    // 150 NM leg to the east at 47 N the two differ by about 1.8 degrees: the DTK at the aircraft would give the
    // aircraft a deviation of about 3.1 NM, the course at the waypoint keeps it on the leg.
    // Its sibling is the 2 NM test above (the same flow on a short leg); the preconditions here are the aircraft on the
    // leg and the OBS mode entered, which the sibling below asserts without the final deviation
    // (5-36 rule 1: the active waypoint stays)
    async function longLegInObs() {
        const start = airport('KAAA', 47.0, 8.0);
        const endPos = pointFrom(start, 90, 150);
        const end = vor('EEE', endPos.lat, endPos.lon);
        const position = pointBefore(start, end, 100);
        const unit = await bootUnit({facilities: [start, end], position, panelXml: OBS_SOURCE_OFF, storage: savedFlightplan(0, [start, end])});
        await settle(unit);
        const nav = unit.props.memory.navPage;
        expect(Math.abs(nav.xtkToActive!)).toBeLessThan(0.01); // On the leg

        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(2000);
        return {unit, nav};
    }

    it('enters OBS with EEE active for an aircraft on a long leg, 100 NM before the waypoint (the setup of #151)', async () => {
        const {unit, nav} = await longLegInObs();

        expect(nav.navmode).toBe(NavMode.ENR_OBS);
        expect(activeIdent(unit)).toBe('EEE');
        expect(nav.activeWaypoint.isDctNavigation()).toBe(true);
    });

    // 5-36 rule 2.ii; checked in the KLN 89 trainer, 2026-10-14: 100 NM before the end of a 136 NM leg the deviation
    // stayed 0.02 NM
    it('keeps the deviation of an aircraft on a long leg, 100 NM before the waypoint (5-36, #151)', async () => {
        const {unit, nav} = await longLegInObs();

        expect(Math.abs(nav.xtkToActive!)).toBeLessThan(0.1);
    });

    // Robustness (characterization): the end fix of a DME arc is a database fix, and nothing puts it exactly on the arc
    // circle that the unit builds from the VOR and the radius. Here ARCEN lies 30 m outside the 10 NM circle, on the 180
    // radial; the aircraft is on the arc at the 190 radial. Entering OBS must not raise an error. The course is the
    // arc's course at the end, 090 (the arc arrives at the 180 radial heading east); the wired APR switch arms the
    // approach, so the mode is ARM-OBS. By hand, with the VOR at the origin and north up, the OBS line runs east-west
    // through ARCEN, 10.0162 NM south of the VOR; the aircraft is 10 * cos(10 deg) = 9.848 NM south of the VOR, so it is
    // 10.0162 - 9.848 = 0.168 NM from the line
    it('enters OBS on a DME arc whose end fix lies 30 m off the arc circle without an error (characterization)', async () => {
        const abc = vor('ABC', 47.3, 8.3);
        const at = (bearing: number, nm: number) => pointFrom(abc, bearing, nm);
        const arcbg = intersection('ARCBG', at(270, 10).lat, at(270, 10).lon);
        const arcenPos = at(180, 10 + 30 / 1852);
        const arcen = intersection('ARCEN', arcenPos.lat, arcenPos.lon);
        const fafaa = intersection('FAFAA', 47.1, 8.7);
        const mapaa = intersection('MAPAA', 47.0, 8.7);
        const kprc = withProcedures(airport('KPRC', 47.0, 8.0), {
            approaches: [approach({
                type: ApproachType.APPROACH_TYPE_RNAV, runway: '27',
                transitions: [{
                    name: 'ARCBG', legs: [
                        Leg.IF(arcbg, FixTypeFlags.IAF),
                        Leg.AF(arcen, abc, {radiusNm: 10, fromRadial: 270, toRadial: 180, turn: LegTurnDirection.Left}),
                        Leg.TF(fafaa, FixTypeFlags.FAF),
                    ],
                }],
                final: [Leg.TF(mapaa, FixTypeFlags.MAP)],
            })],
        });
        const unit = await bootUnit({
            facilities: [kprc, abc, arcbg, arcen, fafaa, mapaa], position: at(190, 10), panelXml: panelXml({...APR_ARM_SWITCH, ...NO_OBS}),
            storage: savedFlightplan(0, [kprc]),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        await vi.advanceTimersByTimeAsync(2000);
        expect(activeIdent(unit)).toBe('ARCEN'); // Precondition: the arc is the active leg

        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(2000);

        expect(unit.errors).toEqual([]);
        const nav = unit.props.memory.navPage;
        expect(nav.navmode).toBe(NavMode.ARM_OBS);
        expect(activeIdent(unit)).toBe('ARCEN');
        expect(Math.abs(unit.props.modeController.getObsMag() - 90)).toBeLessThan(0.5);
        expect(Math.abs(nav.xtkToActive!)).toBeCloseTo(0.168, 1);
    });

    // C-1: NO ACTV WPT when OBS is selected without an active waypoint; the mode stays
    it('says NO ACTV WPT and stays in LEG without an active waypoint (C-1)', async () => {
        const unit = await bootUnit();
        await vi.advanceTimersByTimeAsync(1000);

        await unit.panel.obsMode();

        expect(Screen.read().status().mode).toBe('NO ACTV WPT');
        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_LEG);
    });
});

describe('OBS to LEG (5-36)', () => {
    /** Plan KAAA, ABC, KBBB; OBS mode with the external indicator on `obs`, ABC active */
    async function inObs(position: { lat: number; lon: number }, obs: number) {
        const unit = await bootOnStandardRoute({position});
        unit.env.sim.set('Nav OBS:1', 'degrees', obs);
        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(2000);
        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_OBS);
        return unit;
    }

    // 5-36: on the TO side the active waypoint stays (rule 1), the OBS becomes the DTK (rule 2) and the leg is a direct-to
    // (rule 3), so the deviation from the 070 course through ABC is kept
    it('keeps the waypoint and takes the OBS course as the DTK on the TO side', async () => {
        const position = pointBefore(kaaa, abc, 5);
        const unit = await inObs(position, 70);
        const nav = unit.props.memory.navPage;
        expect(crossTrackNm(position, abc, 70)).toBeCloseTo(1.63, 1); // Not about zero, so a recentered leg cannot match

        await legMode(unit);

        expect(nav.navmode).toBe(NavMode.ENR_LEG);
        expect(activeIdent(unit)).toBe('ABC');
        expect(nav.activeWaypoint.isDctNavigation()).toBe(true);
        expect(Math.abs(nav.desiredTrack! - 70)).toBeLessThan(0.2);
        expect(Math.abs(nav.xtkToActive! - crossTrackNm(position, abc, 70))).toBeLessThan(0.05);
    });

    /**
     * OBS 050 to ABC, then the aircraft 10 NM past ABC on the course ABC - KBBB and 2 NM right of it: the FROM side of
     * the OBS course, ABC still active (OBS does not sequence, 5-35)
     */
    async function pastAbcInObs() {
        const unit = await inObs(pointBefore(kaaa, abc, 5), 50);
        const nav = unit.props.memory.navPage;
        const leg2Course = courseDeg(abc, kbbb);
        const foot = pointFrom(abc, leg2Course, 10);
        const position = pointFrom(foot, leg2Course + 90, 2);
        await moveAircraft(unit, position, {groundspeedKt: 120, trackTrue: 16});
        expect(nav.navmode).toBe(NavMode.ENR_OBS);
        expect(activeIdent(unit)).toBe('ABC');
        expect(nav.toFrom).toBe(FROM);
        return {unit, nav, position, foot};
    }

    // The setup of the test below holds, and the switch itself works (5-36: the mode changes, a waypoint is
    // active)
    it('OBS 050 to ABC, 10 NM past ABC, 2 NM right of ABC - KBBB, FROM (the setup of #155)', async () => {
        const {unit, nav} = await pastAbcInObs();

        expect(nav.activeWaypoint.getActiveFplIdx()).toBe(1);
        expect(Math.abs(nav.xtkToActive! - 2)).toBeGreaterThan(1); // The OBS deviation is not the 2 NM of leg 2, so a kept leg cannot match it by chance

        await legMode(unit);

        expect(nav.navmode).toBe(NavMode.ENR_LEG);
        // The unit re-orients on FPL 0 and flies to the leg's waypoint, KBBB
        expect(activeIdent(unit)).toBe('KBBB');
    });

    // 5-36 rules 1 and 2: on the FROM side the unit re-orients on FPL 0, computes the DTK for the new leg, and the
    // deviation from that leg is kept; checked in the KLN 89 trainer, 2026-10-06 (the plan leg came back with its DTK and
    // its deviation, TO)
    it('re-activates the plan leg ABC - KBBB instead of a direct-to from the present position (#155)', async () => {
        const {unit, nav, foot} = await pastAbcInObs();

        await legMode(unit);

        expect(activeIdent(unit)).toBe('KBBB');
        expect(nav.activeWaypoint.isDctNavigation()).toBe(false);
        expect(nav.activeWaypoint.getFromWpt()!.icaoStruct.ident).toBe('ABC');
        expect(angleBetween(nav.desiredTrack, finalCourseDeg(abc, foot))).toBeLessThan(0.5);
        expect(Math.abs(nav.xtkToActive! - 2)).toBeLessThan(0.1);
    });

    // #497: the FROM side after a Direct To outside FPL 0. XYZ lies 3 NM right of the leg ABC - KBBB, 10 NM along it.
    // Checked in the KLN 89 trainer, 2026-11-27: the FPL 0 leg nearest the aircraft became active with its DTK, TO, the
    // deviation kept and no Direct To symbol (3 runs); with FPL 0 empty no waypoint was active (3 runs); on the TO side the
    // waypoint outside the plan stayed (2 runs)
    describe('after a Direct To outside FPL 0 (#497)', () => {
        const legCourse = courseDeg(abc, kbbb);
        const xyz = vor('XYZ', ...latLon(pointFrom(pointFrom(abc, legCourse, 10), legCourse + 90, 3)));

        function latLon(p: { lat: number; lon: number }): [number, number] {
            return [p.lat, p.lon];
        }

        /** FPL 0 `legs`, a D-> XYZ from 6 NM before it, OBS on the course `legCourse`, then the aircraft `alongNm` past XYZ */
        async function obsPastXyz(legs: Facility[], alongNm: number) {
            const unit = await bootUnit({
                facilities: [kaaa, abc, kbbb, xyz], position: pointFrom(xyz, legCourse + 180, 6),
                storage: legs.length > 0 ? savedFlightplan(0, legs) : {},
            });
            await settle(unit);
            await unit.panel.dct();
            await unit.panel.enterIdent('L', 'XYZ');
            await unit.panel.ent();
            await unit.panel.ent();
            expect(activeIdent(unit)).toBe('XYZ'); // Precondition
            unit.env.sim.set('Nav OBS:1', 'degrees', legCourse);
            await unit.panel.obsMode();
            await vi.advanceTimersByTimeAsync(2000);
            const position = pointFrom(xyz, legCourse, alongNm);
            await moveAircraft(unit, position, {groundspeedKt: 120, trackTrue: legCourse});
            const nav = unit.props.memory.navPage;
            expect(nav.navmode).toBe(NavMode.ENR_OBS); // Precondition
            expect(activeIdent(unit)).toBe('XYZ'); // Precondition: OBS does not sequence (5-35)
            return {unit, nav, position};
        }

        it('re-activates the FPL 0 leg nearest the aircraft on the FROM side (#497)', async () => {
            const {unit, nav, position} = await obsPastXyz([kaaa, abc, kbbb], 2);
            expect(nav.toFrom).toBe(FROM); // Precondition

            await legMode(unit);

            expect(unit.errors).toEqual([]);
            expect(nav.navmode).toBe(NavMode.ENR_LEG);
            expect(activeIdent(unit)).toBe('KBBB');
            expect(nav.activeWaypoint.isDctNavigation()).toBe(false);
            expect(nav.activeWaypoint.getFromWpt()!.icaoStruct.ident).toBe('ABC');
            expect(nav.toFrom).not.toBe(FROM);
            expect(Math.abs(Math.abs(nav.xtkToActive!) - Math.abs(crossTrackNm(position, abc, legCourse)))).toBeLessThan(0.1);
        });

        it('leaves no active waypoint on the FROM side with an empty FPL 0 (#497)', async () => {
            const {unit, nav} = await obsPastXyz([], 2);
            expect(nav.toFrom).toBe(FROM); // Precondition

            await legMode(unit);

            expect(unit.errors).toEqual([]);
            expect(nav.activeWaypoint.getActiveWpt()).toBeNull();
        });

        it('leaves no active waypoint on the FROM side with FPL 0 of one waypoint (#497)', async () => {
            const {unit, nav} = await obsPastXyz([kaaa], 2);
            expect(nav.toFrom).toBe(FROM); // Precondition

            await legMode(unit);

            expect(unit.errors).toEqual([]);
            expect(nav.activeWaypoint.getActiveWpt()).toBeNull();
        });

        it('keeps the waypoint outside the plan on the TO side (#497)', async () => {
            const {unit, nav} = await obsPastXyz([kaaa, abc, kbbb], -2);
            expect(nav.toFrom).not.toBe(FROM); // Precondition

            await legMode(unit);

            expect(activeIdent(unit)).toBe('XYZ');
            expect(nav.activeWaypoint.getActiveFplIdx()).toBe(-1);
        });
    });

    // 5-36 rule 1: the waypoint that was active in OBS stays active, and with a waypoint twice in FPL 0 that is the copy
    // that was active, not the first one
    /** FPL 0 KAAA, ABC, KBBB, ABC, the second ABC active by a direct-to from FPL 0, then OBS */
    async function secondAbcInObs() {
        const unit = await bootUnit({
            facilities: [kaaa, abc, kbbb], position: pointBefore(kbbb, abc, 10), storage: savedFlightplan(0, [kaaa, abc, kbbb, abc]),
        });
        await settle(unit);
        const aw = unit.props.memory.navPage.activeWaypoint;
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 3); // The second ABC
        await unit.panel.dct();
        await unit.panel.ent();
        expect(aw.getActiveFplIdx()).toBe(3);
        unit.env.sim.set('Nav OBS:1', 'degrees', 196);
        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(2000);
        expect(aw.getActiveFplIdx()).toBe(3); // OBS keeps the copy (setObs uses the index)
        return {unit, aw};
    }

    // 5-36 rule 1: the setup of the test below holds and the switch back to LEG works
    it('the second ABC of FPL 0 stays active in OBS, and LEG brings the unit back to ENR-LEG (the setup of #152)', async () => {
        const {unit, aw} = await secondAbcInObs();

        await legMode(unit);

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_LEG);
        expect(activeIdent(unit)).toBe('ABC');
    });

    // 5-36 rule 1, the active waypoint stays; checked in the KLN 89 trainer, 2026-10-14 (the second copy stayed active
    // through OBS and back)
    it('keeps the second copy of a waypoint that is twice in FPL 0 active (#152)', async () => {
        const {unit, aw} = await secondAbcInObs();

        await legMode(unit);

        expect(aw.getActiveFplIdx()).toBe(3);
    });
});

describe('OBS to LEG on an approach whose FAF is also the IAF or the missed approach holding point (6-11, 6-19)', () => {
    const kprc = airport('KPRC', 47.0, 8.0);
    const mapaa = intersection('MAPAA', 47.0, 8.0);
    const txoPos = pointFrom(kprc, 0, 5);
    const txo = intersection('TXOAA', txoPos.lat, txoPos.lon);
    const enrPos = pointFrom(txo, 0, 30);
    const enraa = intersection('ENRAA', enrPos.lat, enrPos.lon);

    /** VOR approach with the IAF TXOAA that is also the FAF; the IAF copy active, then OBS 180 */
    async function iafIsFafInObs() {
        const apt = withProcedures(kprc, {
            approaches: [approach({
                type: ApproachType.APPROACH_TYPE_VOR, runway: '18',
                transitions: [{name: 'TXOAA', legs: [Leg.IF(txo, FixTypeFlags.IAF)]}],
                final: [Leg.IF(txo, FixTypeFlags.FAF), Leg.TF(mapaa, FixTypeFlags.MAP)],
            })],
        });
        const unit = await bootUnit({
            facilities: [apt, enraa, txo, mapaa], position: pointFrom(txo, 0, 6),
            panelXml: panelXml(APR_ARM_SWITCH),
            storage: {...savedFlightplan(0, [enraa, apt]), turnAnticipation: false},
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        await vi.advanceTimersByTimeAsync(2000);
        const aw = unit.props.memory.navPage.activeWaypoint;
        expect(fplIdents(unit)).toEqual(['ENRAA', 'TXOAA', 'TXOAA', 'MAPAA', 'KPRC']);
        expect(aw.getActiveLeg()!.fixType).toBe(KLNFixType.IAF);
        unit.env.sim.set('Nav OBS:1', 'degrees', 180);
        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(2000);
        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ARM_OBS); // Within 30 NM of the airport the unit arms the approach
        expect(aw.getActiveFplIdx()).toBe(1);
        return {unit, aw};
    }

    // 5-36 and 6-11: the setup of the test below holds and the switch back to LEG works
    it('the IAF copy is active in ARM-OBS, and LEG brings the unit to ARM-LEG with TXOAA active (the setup of #153)', async () => {
        const {unit, aw} = await iafIsFafInObs();

        await legMode(unit);

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ARM_LEG);
        expect(activeIdent(unit)).toBe('TXOAA');
    });

    // 6-11 (the example procedure and its note): after the course reversal at a fix that is IAF and FAF, switching to
    // LEG makes the FAF active
    it('makes the FAF copy active when the IAF and the FAF are the same fix (#153)', async () => {
        const {unit, aw} = await iafIsFafInObs();

        await legMode(unit);

        expect(aw.getActiveFplIdx()).toBe(2);
        expect(aw.getActiveLeg()!.fixType).toBe(KLNFixType.FAF);
    });

    // 6-11: LEG with the FAF active is what the approach needs to become active; 6-3: within 2 NM of the FAF, heading
    // toward it, the unit goes ACTV
    it('goes ACTV after the switch to LEG, within 2 NM of the fix and heading toward it (6-3, 6-11)', async () => {
        const {unit, aw} = await iafIsFafInObs();
        await legMode(unit);
        expect(aw.getActiveLeg()!.fixType).toBe(KLNFixType.FAF);

        await moveAircraft(unit, pointFrom(txo, 0, 1.5), {groundspeedKt: 120, trackTrue: 180});

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.APR_LEG);
    });

    // 6-11 note and 6-19 note: after holding at a missed approach holding point that is also the FAF, switching to LEG
    // makes the FAF active: the MAHP copy goes to the FAF copy by the promotion of switchToEnrLegMode, while any other
    // copy stays active (#152)
    it('makes the FAF copy active when the missed approach holding point is the FAF', async () => {
        const vvvPos = pointFrom(mapaa, 0, 5);
        const vvv = vor('VVV', vvvPos.lat, vvvPos.lon);
        const ifPos = pointFrom(vvv, 0, 10);
        const ifaaa = intersection('IFAAA', ifPos.lat, ifPos.lon);
        const enr2Pos = pointFrom(ifaaa, 0, 30);
        const enr2 = intersection('ENRAA', enr2Pos.lat, enr2Pos.lon);
        const apt = withProcedures(kprc, {
            approaches: [approach({
                type: ApproachType.APPROACH_TYPE_VOR, runway: '18',
                transitions: [{name: 'IFAAA', legs: [Leg.IF(ifaaa, FixTypeFlags.IAF)]}],
                final: [Leg.IF(ifaaa), Leg.TF(vvv, FixTypeFlags.FAF), Leg.TF(mapaa, FixTypeFlags.MAP)],
                missed: [Leg.DF(vvv), Leg.HM(vvv, 180, LegTurnDirection.Right, FixTypeFlags.MAHP)],
            })],
        });
        const unit = await bootUnit({
            facilities: [apt, enr2, ifaaa, vvv, mapaa], position: pointFrom(ifaaa, 0, 5),
            panelXml: panelXml(APR_ARM_SWITCH),
            storage: {...savedFlightplan(0, [enr2, apt]), turnAnticipation: false},
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        await vi.advanceTimersByTimeAsync(2000);
        const aw = unit.props.memory.navPage.activeWaypoint;
        const legs = unit.props.memory.fplPage.flightplans[0].getLegs();
        expect(fplIdents(unit)).toEqual(['ENRAA', 'IFAAA', 'VVV', 'MAPAA', 'VVV', 'KPRC']);
        expect(legs[2].fixType).toBe(KLNFixType.FAF);
        // The missed approach: the holding point as direct-to target, from the FPL 0 page
        await moveAircraft(unit, pointFrom(vvv, 0, 3), {groundspeedKt: 120, trackTrue: 180});
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorToTop('L'); // the first waypoint: the cursor comes on at the top visible entry (#355)
        await unit.panel.outer('L', 5); // The approach header row counts as a cursor position
        await unit.panel.dct();
        await unit.panel.ent();
        expect(aw.getActiveFplIdx()).toBe(4); // Precondition: the holding point copy
        unit.env.sim.set('Nav OBS:1', 'degrees', 180);
        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(2000);
        expect(aw.getActiveFplIdx()).toBe(4);

        await legMode(unit);

        expect(aw.getActiveFplIdx()).toBe(2);
        expect(aw.getActiveLeg()!.fixType).toBe(KLNFixType.FAF);
    });
});

// The maintainer's adjacency ruling for #153 (characterization, no page): LEG promotes an IAF copy to the FAF only when
// the FAF copy of the same fix follows it directly. Real procedure data has both shapes below, and in both the IAF copy
// stays active
describe('OBS to LEG with an IAF that is not directly followed by its own FAF (characterization)', () => {
    const kprc = airport('KPRC', 47.0, 8.0);
    const mapaa = intersection('MAPAA', 47.0, 8.0);
    const txoPos = pointFrom(kprc, 0, 5);
    const txo = intersection('TXOAA', txoPos.lat, txoPos.lon);
    const othPos = pointFrom(txo, 90, 8);
    const oth = intersection('OTHAA', othPos.lat, othPos.lon);
    const enrPos = pointFrom(txo, 0, 30);
    const enraa = intersection('ENRAA', enrPos.lat, enrPos.lon);

    /** The approach is loaded behind ENRAA, the IAF copy is active, then OBS 180 */
    async function iafInObs(transition: FlightPlanLeg[], final: FlightPlanLeg[], expectedPlan: string[]) {
        const apt = withProcedures(kprc, {
            approaches: [approach({
                type: ApproachType.APPROACH_TYPE_VOR, runway: '18',
                transitions: [{name: 'TXOAA', legs: transition}],
                final,
            })],
        });
        const unit = await bootUnit({
            facilities: [apt, enraa, txo, oth, mapaa], position: pointFrom(txo, 0, 6),
            panelXml: panelXml(APR_ARM_SWITCH),
            storage: {...savedFlightplan(0, [enraa, apt]), turnAnticipation: false},
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        await vi.advanceTimersByTimeAsync(2000);
        const aw = unit.props.memory.navPage.activeWaypoint;
        expect(fplIdents(unit)).toEqual(expectedPlan);
        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.getActiveLeg()!.fixType).toBe(KLNFixType.IAF);
        unit.env.sim.set('Nav OBS:1', 'degrees', 180);
        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(2000);
        expect(aw.getActiveFplIdx()).toBe(1);
        return {unit, aw};
    }

    it('keeps the IAF copy active when the FAF copy of the same fix is not the next leg', async () => {
        const {unit, aw} = await iafInObs(
            [Leg.IF(txo, FixTypeFlags.IAF), Leg.TF(oth)],
            [Leg.IF(txo, FixTypeFlags.FAF), Leg.TF(mapaa, FixTypeFlags.MAP)],
            ['ENRAA', 'TXOAA', 'OTHAA', 'TXOAA', 'MAPAA', 'KPRC'],
        );

        await legMode(unit);

        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.getActiveLeg()!.fixType).toBe(KLNFixType.IAF);
    });

    it('keeps the IAF copy active when the next leg is a FAF at another fix', async () => {
        const {unit, aw} = await iafInObs(
            [Leg.IF(txo, FixTypeFlags.IAF)],
            [Leg.IF(txo), Leg.TF(oth, FixTypeFlags.FAF), Leg.TF(mapaa, FixTypeFlags.MAP)],
            ['ENRAA', 'TXOAA', 'OTHAA', 'MAPAA', 'KPRC'],
        );

        await legMode(unit);

        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.getActiveLeg()!.fixType).toBe(KLNFixType.IAF);
    });
});

describe('OBS course and the published variation of a VOR (5-35)', () => {
    // 5-35 item 6: with a VOR active in OBS the published variation of the VOR counts, not the computed one. The sim stores
    // VOR variation positive west (msfs-sdk FacilityUtils), so -10 is 10 E: OBS 090 is the true course 100 through VVV.
    // The aircraft is 10 NM from VVV on its 250 radial, so the deviation is 10 sin(280 - 250) = 5.0 NM by hand
    it('lays the OBS course through an active VOR with the VOR variation', async () => {
        const vvv = vor('VVV', 47.3, 8.3, {magneticVariation: -10});
        const position = pointFrom(vvv, 250, 10);
        const unit = await bootUnit({facilities: [kaaa, vvv], position, storage: savedFlightplan(0, [kaaa, vvv]), magvar: 0});
        await settle(unit);
        unit.env.sim.set('Nav OBS:1', 'degrees', 90);
        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(2000);

        const nav = unit.props.memory.navPage;
        expect(unit.props.modeController.getObsMag()).toBe(90);
        expect(nav.xtkToActive!).toBeCloseTo(5.0, 2);
    });
});

describe('OBS WPT > 200NM (B-3)', () => {
    /** The active waypoint FAR at `nm` from the aircraft, in OBS or not */
    async function messagesAt(nm: number, obs: boolean) {
        const far = vor('FAR', 47.0, 8.0);
        const startPos = pointFrom(far, 270, 400);
        const sta = vor('STA', startPos.lat, startPos.lon);
        const unit = await bootUnit({facilities: [sta, far], position: pointFrom(far, 270, nm), storage: savedFlightplan(0, [sta, far])});
        await settle(unit);
        unit.env.sim.set('Nav OBS:1', 'degrees', 90);
        if (obs) await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(2000);
        expect(activeIdent(unit)).toBe('FAR');
        return messageLines(unit);
    }

    it('shows the message in OBS with the waypoint 210 NM away', async () => {
        expect(await messagesAt(210, true)).toContainEqual(['OBS WPT > 200NM']);
    });

    it('does not show it in OBS with the waypoint 190 NM away', async () => {
        expect(await messagesAt(190, true)).not.toContainEqual(['OBS WPT > 200NM']);
    });

    it('does not show it in LEG with the waypoint 210 NM away', async () => {
        expect(await messagesAt(210, false)).not.toContainEqual(['OBS WPT > 200NM']);
    });
});

describe('the external GPS CRS switch (5-33)', () => {
    // 5-33: with the switch installed the mode follows the switch; 5-36 rule 1: the active waypoint stays both ways
    it('switches to OBS and back to LEG with the switch, keeping the active waypoint', async () => {
        const position = pointBefore(kaaa, abc, 5);
        const unit = await bootOnStandardRoute({position, panelXml: panelXml(LEG_OBS_SWITCH)});
        const nav = unit.props.memory.navPage;
        unit.env.sim.set('Nav OBS:1', 'degrees', 70);
        unit.env.sim.set('GPS OBS ACTIVE', 'bool', true);
        await vi.advanceTimersByTimeAsync(2000);
        expect(nav.navmode).toBe(NavMode.ENR_OBS);
        expect(unit.props.modeController.getObsMag()).toBe(70);

        unit.env.sim.set('GPS OBS ACTIVE', 'bool', false);
        await vi.advanceTimersByTimeAsync(2000);

        expect(nav.navmode).toBe(NavMode.ENR_LEG);
        expect(activeIdent(unit)).toBe('ABC');
        expect(Math.abs(nav.desiredTrack! - 70)).toBeLessThan(0.2); // 5-36 rule 2
    });
});

// The switch can select OBS without an active waypoint (setExternalObsMode). The unit then has no course to choose and,
// with ObsSource 0, no indicator to read, so OBS shows the course LEG left behind: 000, because a switch to LEG clears it
describe('the external GPS CRS switch without an active waypoint (characterization)', () => {
    it('characterization: shows 000 after LEG and OBS again, not the course set before (#425)', async () => {
        const unit = await bootUnit({panelXml: panelXml({...LEG_OBS_SWITCH, ...NO_OBS})});
        await settle(unit);
        const nav = unit.props.memory.navPage;
        const mc = unit.props.modeController;
        unit.env.sim.set('GPS OBS ACTIVE', 'bool', true);
        await vi.advanceTimersByTimeAsync(2000);
        expect(nav.activeWaypoint.getActiveWpt()).toBeNull(); // Preconditions: OBS without an active waypoint, course 070
        expect(nav.navmode).toBe(NavMode.ENR_OBS);
        mc.setObsOnUnit(70);
        await vi.advanceTimersByTimeAsync(6000); // NO ACTV WPT (C-1) holds the status line for 5 s
        expect(Screen.read().status().mode).toMatch(/^enr:070/);

        unit.env.sim.set('GPS OBS ACTIVE', 'bool', false);
        await vi.advanceTimersByTimeAsync(2000);
        expect(nav.navmode).toBe(NavMode.ENR_LEG);
        unit.env.sim.set('GPS OBS ACTIVE', 'bool', true);
        await vi.advanceTimersByTimeAsync(6000); // NO ACTV WPT again
        expect(nav.navmode).toBe(NavMode.ENR_OBS);

        expect(mc.getObsMag()).toBe(0);
        expect(Screen.read().status().mode).toMatch(/^enr:000/);
    });
});

// OBS mode without an active waypoint (the external switch, 3-7) and then a leg in FPL 0: the TO waypoint of the leg
// nearest the aircraft becomes active, in OBS mode, with the course set to the leg's course at that waypoint, so the
// deviation is the leg's; the old course is dropped (checked in the KLN 89 trainer, 2026-11-25, three runs, #537). 5-34
// item 2: the OBS course is defined by the active waypoint and the selected course. Where the unit reads an indicator it
// cannot drive, its course is the input (5-37, #435) and is laid through the new waypoint. The world of Nav1Page.test.ts:
// KAAA 200 NM west of KDDD on the 270 great circle, the leg's course at KDDD 090; the aircraft 2 NM north of the leg,
// 65 NM west of KDDD
describe('the external GPS CRS switch without an active waypoint when FPL 0 gets a leg (checked in the KLN 89 trainer, 2026-11-25, #537)', () => {
    const KDDD = airport('KDDD', 47.0, 9.0);
    const KAAA = airport('KAAA', pointFrom(KDDD, 270, 200).lat, pointFrom(KDDD, 270, 200).lon);
    const position = pointFrom(pointFrom(KDDD, 270, 65), 0, 2);
    const SWITCH_NO_OBS = panelXml({...LEG_OBS_SWITCH, ...NO_OBS});
    const SWITCH_READ_INDICATOR = panelXml({...LEG_OBS_SWITCH, 'Input.ObsSource': 1, 'Output.ObsTarget': 0});

    /** Boots without a plan, switches to OBS, checks there is no active waypoint, sets `course` on the unit or the indicator */
    async function obsWithoutWaypoint(xml: string, course: number, onIndicator = false): Promise<HeadlessUnit> {
        const unit = await bootUnit({facilities: [KAAA, KDDD], position, panelXml: xml});
        await settle(unit);
        if (onIndicator) unit.env.sim.set('Nav OBS:1', 'degrees', course);
        unit.env.sim.set('GPS OBS ACTIVE', 'bool', true);
        await vi.advanceTimersByTimeAsync(2000);
        expect(unit.props.memory.navPage.activeWaypoint.getActiveWpt()).toBeNull(); // Preconditions
        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_OBS);
        if (!onIndicator) unit.props.modeController.setObsOnUnit(course);
        await vi.advanceTimersByTimeAsync(6000); // NO ACTV WPT (C-1) holds the status line for 5 s
        return unit;
    }

    /** KDDD active in OBS mode on the leg's course 090, the deviation the leg's, NAV 1 without a from waypoint */
    async function expectLegCourse(unit: HeadlessUnit) {
        await unit.panel.selectPage('L', 'NAV 1');
        await vi.advanceTimersByTimeAsync(2000);
        const nav = unit.props.memory.navPage;
        expect(nav.navmode).toBe(NavMode.ENR_OBS);
        expect(activeIdent(unit)).toBe('KDDD');
        expect(Math.abs(unit.props.modeController.getObsMag() - 90)).toBeLessThan(0.2);
        expect(Math.abs(nav.xtkToActive!)).toBeCloseTo(2, 1);
        const screen = Screen.read();
        expect(screen.status().mode).toMatch(/^enr:090/);
        expect(screen.rows('L')[0].slice(0, 5)).toBe('     ');
    }

    it('sets the leg\'s course at the waypoint when FPL 0 gets two waypoints (#537)', async () => {
        const unit = await obsWithoutWaypoint(SWITCH_NO_OBS, 0);

        await unit.panel.appendToFpl0(['KAAA', 'KDDD']);

        await expectLegCourse(unit);
    });

    // 3-7: with the switch in OBS at the power-on the unit starts in OBS mode
    it('sets the leg\'s course at a power-on with the switch in OBS and FPL 0 stored (3-7, #537)', async () => {
        const unit = await bootUnit({
            facilities: [KAAA, KDDD], position, panelXml: SWITCH_NO_OBS,
            simVars: [{name: 'GPS OBS ACTIVE', unit: 'bool', value: true}], storage: savedFlightplan(0, [KAAA, KDDD]),
        });
        await settle(unit);

        await expectLegCourse(unit);
    });

    it('lays the course of an indicator the unit reads through the new active waypoint (5-37, #435, #537)', async () => {
        const unit = await obsWithoutWaypoint(SWITCH_READ_INDICATOR, 70, true);
        const nav = unit.props.memory.navPage;
        const expected = crossTrackNm(position, KDDD, 70);
        expect(Math.abs(expected)).toBeGreaterThan(10); // So the leg's deviation of 2 NM cannot match
        // What each calculation tick left behind, sampled as the next one starts: the next tick reads the indicator again
        // and would hide a wrong course laid at the activation for one second
        const left: { course: number, xtk: number | null }[] = [];
        const sensors = unit.props.sensors;
        const tick = sensors.tick.bind(sensors);
        vi.spyOn(sensors, 'tick').mockImplementation(() => {
            if (activeIdent(unit) === 'KDDD') left.push({course: unit.props.modeController.getObsMag(), xtk: nav.xtkToActive});
            tick();
        });

        await unit.panel.appendToFpl0(['KAAA', 'KDDD']);
        await vi.advanceTimersByTimeAsync(2000);

        expect(left.length).toBeGreaterThan(0); // Precondition: sampled after the activation
        for (const s of left) {
            expect(s.course).toBe(70);
            expect(Math.abs(Math.abs(s.xtk!) - Math.abs(expected))).toBeLessThan(0.1);
        }
        expect(nav.navmode).toBe(NavMode.ENR_OBS);
        expect(activeIdent(unit)).toBe('KDDD');
        expect(unit.props.modeController.getObsMag()).toBe(70);
        expect(Math.abs(Math.abs(nav.xtkToActive!) - Math.abs(expected))).toBeLessThan(0.1);
    });

    it('activates nothing and keeps the course while FPL 0 has one waypoint (#537)', async () => {
        const unit = await obsWithoutWaypoint(SWITCH_NO_OBS, 70);

        await unit.panel.appendToFpl0(['KDDD']);
        await vi.advanceTimersByTimeAsync(2000);

        expect(unit.props.memory.navPage.activeWaypoint.getActiveWpt()).toBeNull();
        expect(unit.props.modeController.getObsMag()).toBe(70);
    });
});
