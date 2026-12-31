import {describe, expect, it, vi} from 'vitest';
import {establishOnCourse} from '@klncore/testing/nav/onCourse';
import {BootOptions, bootToSelfTest, bootUnit, HeadlessUnit, moveAircraft, moveUntilCalcTick, settle, untilCalcTick} from '../harness/boot';
import {Screen} from '../harness/render/screen';
import {approachWorld, legWorld, standardRoute, variationNear} from '../harness/fixtures';
import {savedFlightplan} from '../harness/storage';
import {APR_ARM_SWITCH, HEADING_INPUT, LEG_OBS_SWITCH, NO_ALTIMETER, NO_GPS_SIMVARS, NO_OBS, panelXml} from '../harness/panelXml';
import {activeIdent, turnStackLength} from '../harness/readers';
import {bootOnStandardRoute} from '../harness/worldBoot';
import {NavMode} from '../../src/data/VolatileMemory';
import {courseDeg, crossTrackNm, finalCourseDeg, pointBefore, pointFrom} from '@klncore/testing/flight/geo';
import {blinkCycle} from '../harness/render/blink';
import {inhibitAllBut, liftInhibits} from '../harness/gps';
import {countAllocations, noAllocations} from '@klncore/testing/gps/allocation';
import {GpsGeometry, Raim, raimStatus} from '@klncore/gps/GpsSolution';

// Public contract: the LVar is documented in LVars.ts (ARINC label 261, bit 24, GPS integrity: 1 = fail, true when there is
// no valid fix or RAIM is unavailable at the alert limit of the flight phase; #453). An unset LVar reads 0, so "written as
// 0" is asserted with lastWrite().
/**
 * Reaches a flight phase through the unit's own mode logic (a mode written into the memory is reverted by the next
 * calculation tick): the approach world of Sta1Page.test.ts, loaded from APT 8, 20 NM out for ENR and ARM, inside the
 * FAF for APR
 */
async function inMode(mode: NavMode, panel: Record<string, unknown> = {}): Promise<HeadlessUnit> {
    const w = approachWorld();
    const unit = await bootUnit({
        facilities: w.facilities, position: w.north(mode === NavMode.APR_LEG ? 7.5 : 20),
        panelXml: panelXml({...APR_ARM_SWITCH, ...panel}),
        storage: {...savedFlightplan(0, [w.enraa, w.kprc]), turnAnticipation: false},
    });
    await settle(unit);
    if (mode === NavMode.ENR_OBS) {
        await unit.panel.obsMode();
    }
    if (mode !== NavMode.ENR_LEG && mode !== NavMode.ENR_OBS) {
        await unit.panel.loadProcedure('APT 8');
        await vi.advanceTimersByTimeAsync(31_000);
    }
    if (mode === NavMode.ARM_OBS) {
        await unit.panel.obsMode();
    }
    if (mode === NavMode.APR_LEG) {
        //Inbound on the final course and inside 2 NM of the FAF (5 NM before the airport): the approach goes active
        await moveAircraft(unit, w.north(5 + 1.95), {groundspeedKt: 120, trackTrue: 180});
        await vi.advanceTimersByTimeAsync(1000);
    }
    await vi.advanceTimersByTimeAsync(2000);
    expect(unit.props.memory.navPage.navmode).toBe(mode); // Precondition
    return unit;
}

describe('L:KLN90B_IntegrityWarn (public contract) (#87)', () => {
    it('is 1 while the GPS has no fix and 0 once it has one', async () => {
        // The last position and the almanac are valid, so the slow acquisition stays well below the cap
        const unit = await bootUnit({
            coldGps: true,
            storage: {fastGpsAcquisition: false, lastLatitude: 47.0, lastLongitude: 8.0},
            position: {lat: 47.0, lon: 8.0},
        });
        const sim = unit.env.sim;
        const gps = unit.props.sensors.in.gps;

        await vi.advanceTimersByTimeAsync(2000);
        expect(gps.isValid()).toBe(false);
        expect(sim.lastWrite('L:KLN90B_IntegrityWarn')?.value).toBe(1);

        await vi.advanceTimersByTimeAsync(28_000); // 30 s since the boot with the 2 s above
        expect(gps.isValid()).toBe(false);
        expect(sim.lastWrite('L:KLN90B_IntegrityWarn')?.value).toBe(1);

        // The acquisition time comes from the seeded random; only a generous window is asserted. The lower bound is the
        // "still invalid at 30 s" check above, the upper bound is the check below.
        let seconds = 30;
        while (!gps.isValid()) {
            expect(seconds).toBeLessThan(900);
            await vi.advanceTimersByTimeAsync(1000);
            seconds++;
        }
        expect(seconds).toBeLessThan(400);

        await vi.advanceTimersByTimeAsync(2000);
        expect(sim.lastWrite('L:KLN90B_IntegrityWarn')?.value).toBe(0);
        expect(sim.get('L:KLN90B_IntegrityWarn', 'bool')).toBe(0);
    });

    // #453, GAMA 11 label 261 bit 24: the unit cannot assure the integrity of its position. No debounce, unlike the MSG
    // messages: it is a real-time status bit. Four satellites without an altitude input give a fix but only four
    // measurements, and RAIM needs five
    it('is 1 with a valid fix while RAIM is not available en route (#453)', async () => {
        const unit = await bootUnit({panelXml: panelXml(NO_ALTIMETER)});
        await settle(unit);
        const sim = unit.env.sim;
        const gps = unit.props.sensors.in.gps;
        expect(sim.lastWrite('L:KLN90B_IntegrityWarn')?.value).toBe(0); // Precondition: healthy

        inhibitAllBut(unit, 4);
        // The SDK drops the inhibited satellites at its next position update, every 5 s
        for (let s = 0; s < 12 && gps.solution.satellites !== 4; s++) {
            await vi.advanceTimersByTimeAsync(1000);
        }
        expect(gps.solution.satellites).toBe(4);
        await vi.advanceTimersByTimeAsync(1000); // One calculation tick

        expect(gps.isValid()).toBe(true);
        expect(gps.solution.measurements).toBe(4);
        expect(sim.lastWrite('L:KLN90B_IntegrityWarn')?.value).toBe(1);

        liftInhibits(unit);
        // After a lift the SDK takes about 14 s to use satellites again
        for (let s = 0; s < 120 && gps.solution.satellites < 5; s++) {
            await vi.advanceTimersByTimeAsync(1000);
        }
        expect(gps.solution.satellites).toBeGreaterThanOrEqual(5);
        await vi.advanceTimersByTimeAsync(2000);

        expect(raimStatus(gps.solution, 2)).toBe(Raim.Available);
        expect(sim.lastWrite('L:KLN90B_IntegrityWarn')?.value).toBe(0);
    }, 60_000);


    // The alert limit of each flight phase is 2 NM (3704 m) en route, 1 NM (1852 m) armed and 0.3 NM (555.6 m) with the
    // approach active; the OBS modes use the limit of their phase. The protection level is maxSlope x 5 m x 5.3:
    // - maxSlope 120 gives about 3180 m, within the en route limit and over the other two;
    // - maxSlope 50 gives about 1325 m, within the armed limit and over the approach limit only.
    // Every NavMode has a row where a wrong limit changes the bit
    it.each([
        [NavMode.ENR_LEG, 'ENR_LEG', 120, 0],
        [NavMode.ENR_OBS, 'ENR_OBS', 120, 0],
        [NavMode.ARM_LEG, 'ARM_LEG', 120, 1],
        [NavMode.ARM_OBS, 'ARM_OBS', 120, 1],
        [NavMode.ARM_LEG, 'ARM_LEG', 50, 0],
        [NavMode.APR_LEG, 'APR_LEG', 50, 1],
    ])('follows the alert limit of the flight phase: mode %s (%s) with maxSlope %s gives %s (#453)', async (mode, _name, maxSlope, expected) => {
        const unit = await inMode(mode);
        const gps = unit.props.sensors.in.gps;
        expect(gps.isValid()).toBe(true);
        expect(unit.env.sim.lastWrite('L:KLN90B_IntegrityWarn')?.value).toBe(0); // Precondition: the real sky is healthy
        const geometry: GpsGeometry = {valid: true, satellites: 6, altitudeAided: false, measurements: 6, hdop: 1, cNorth: 0.5, cEast: 0.5, epeNm: 0.01, maxSlope};
        vi.spyOn(gps, 'solution', 'get').mockReturnValue(geometry);

        await vi.advanceTimersByTimeAsync(2000);

        expect(unit.props.memory.navPage.navmode).toBe(mode);
        expect(unit.env.sim.lastWrite('L:KLN90B_IntegrityWarn')?.value).toBe(expected);
    }, 60_000);

    // 5-29: the unit accepts the receiver's solution one calculation tick after it appears (TRAN). The solution is valid
    // then, but the unit has no accepted position yet: the integrity bit is set until it has one
    it('is 1 during TRAN, with a valid solution the unit has not accepted yet (#453)', async () => {
        const unit = await bootUnit({coldGps: true});
        const gps = unit.props.sensors.in.gps;

        for (let i = 0; i < 600 && !gps.isTransition(); i++) {
            await vi.advanceTimersByTimeAsync(250);
        }

        expect(gps.isTransition()).toBe(true);
        expect(gps.solution.valid).toBe(true);
        expect(gps.isValid()).toBe(false);
        expect(unit.env.sim.lastWrite('L:KLN90B_IntegrityWarn')?.value).toBe(1);
    }, 60_000);

    // #453, 6-20: the integrity flag flags the navigation until GPS APR, but it is not the integrity bit: once the fix and
    // RAIM are back the unit assures its position again
    it('is 0 again while the approach integrity flag is still set (#453)', async () => {
        const unit = await inMode(NavMode.APR_LEG, NO_ALTIMETER);
        const nav = unit.props.memory.navPage;
        const gps = unit.props.sensors.in.gps;
        const sim = unit.env.sim;

        inhibitAllBut(unit, 0);
        for (let s = 0; s < 30 && gps.isValid(); s++) {
            await vi.advanceTimersByTimeAsync(1000);
        }
        await vi.advanceTimersByTimeAsync(1000);
        expect(gps.isValid()).toBe(false); // Preconditions: the fix is lost, the approach flagged, the warning set
        expect(nav.integrityFlag).toBe(true);
        expect(sim.lastWrite('L:KLN90B_IntegrityWarn')?.value).toBe(1);

        liftInhibits(unit);
        for (let s = 0; s < 120 && !(gps.isValid() && raimStatus(gps.solution, 0.3) === Raim.Available); s++) {
            await vi.advanceTimersByTimeAsync(1000);
        }
        await vi.advanceTimersByTimeAsync(2000);

        expect(gps.isValid()).toBe(true);
        expect(raimStatus(gps.solution, 0.3)).toBe(Raim.Available);
        expect(nav.navmode).toBe(NavMode.APR_LEG);
        expect(nav.integrityFlag).toBe(true);
        expect(nav.xtkToActive).toBeNull(); // The navigation stays flagged
        expect(sim.lastWrite('L:KLN90B_IntegrityWarn')?.value).toBe(0);
    }, 120_000);
});

// Public contract: CLAUDE.md, "Public contract with aircraft" (GPS SimVars), and the Hot Swapping wiki page. The unit
// claims the GPS from the sim's own GPS on every calculation tick, not only at boot, because the sim resets the variable.
describe('GPS OVERRIDDEN (public contract) (#24)', () => {
    it('is asserted again within one calculation tick after something clears it', async () => {
        const unit = await bootUnit();
        await settle(unit);
        const sim = unit.env.sim;
        expect(sim.get('GPS OVERRIDDEN', 'bool')).toBe(1);

        sim.set('GPS OVERRIDDEN', 'bool', false);
        expect(sim.get('GPS OVERRIDDEN', 'bool')).toBe(0);
        await vi.advanceTimersByTimeAsync(1000);

        expect(sim.get('GPS OVERRIDDEN', 'bool')).toBe(1);
    });

    it('is released when the unit is hot-swapped off and stays released', async () => {
        const unit = await bootUnit();
        await settle(unit);
        const sim = unit.env.sim;

        sim.set('L:KLN90B_Disabled', 'bool', true);
        await vi.advanceTimersByTimeAsync(3000);
        expect(sim.get('GPS OVERRIDDEN', 'bool')).toBe(0);

        // Another unit now owns the GPS and sets the variable itself
        sim.set('GPS OVERRIDDEN', 'bool', true);
        await vi.advanceTimersByTimeAsync(3000);
        expect(sim.get('GPS OVERRIDDEN', 'bool')).toBe(1);
    });

    it('is never written when Output.WriteGPSSimVars is off', async () => {
        const unit = await bootUnit({panelXml: panelXml(NO_GPS_SIMVARS)});
        await settle(unit);
        const sim = unit.env.sim;

        expect(sim.lastWrite('GPS OVERRIDDEN')).toBeUndefined();
        sim.set('GPS OVERRIDDEN', 'bool', false);
        await vi.advanceTimersByTimeAsync(2000);

        expect(sim.lastWrite('GPS OVERRIDDEN')).toBeUndefined();
        expect(sim.get('GPS OVERRIDDEN', 'bool')).toBe(0);
    });
});

// Public contract: CLAUDE.md lists the LVars and the GPS SimVars as separate contracts, and LVars.ts documents the LVars as
// outputs of the unit, so an aircraft that leaves the GPS SimVars to another GPS (Output.WriteGPSSimVars off) still gets
// the integrity flag and the bearing from the unit, as it does the other L:KLN90B_* outputs.
describe('LVar outputs with Output.WriteGPSSimVars off (public contract) (#124)', () => {
    it('the gate holds the GPS SimVars back and lets the HSI flag LVar through', async () => {
        const unit = await bootUnit({panelXml: panelXml(NO_GPS_SIMVARS)});
        await settle(unit);
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.env.sim.lastWrite('GPS MAGVAR')).toBeUndefined();
        expect(unit.env.sim.lastWrite('L:KLN90B_HSI_TF_FLAGS')?.value).toBe(0);
    });

    it('the default panel.xml writes both LVars under test', async () => {
        const unit = await bootUnit();
        await settle(unit);
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.env.sim.lastWrite('L:KLN90B_IntegrityWarn')?.value).toBe(0);
        expect(unit.env.sim.lastWrite('L:KLN90B_GPS_WP_BEARING')?.value).toBe(0);
    });

    it('L:KLN90B_IntegrityWarn is still written (#124)', async () => {
        const unit = await bootUnit({panelXml: panelXml(NO_GPS_SIMVARS)});
        await settle(unit);
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.env.sim.lastWrite('L:KLN90B_IntegrityWarn')?.value).toBe(0);
    });

    it('L:KLN90B_GPS_WP_BEARING is still written (#124)', async () => {
        const unit = await bootUnit({panelXml: panelXml(NO_GPS_SIMVARS)});
        await settle(unit);
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.env.sim.lastWrite('L:KLN90B_GPS_WP_BEARING')?.value).toBe(0);
    });

    it('L:KLN90B_IntegrityWarn is 1 while the GPS has no fix and 0 once it has one', async () => {
        const unit = await bootUnit({
            coldGps: true,
            panelXml: panelXml(NO_GPS_SIMVARS),
            storage: {fastGpsAcquisition: false, lastLatitude: 47.0, lastLongitude: 8.0},
            position: {lat: 47.0, lon: 8.0},
        });
        const sim = unit.env.sim;
        await vi.advanceTimersByTimeAsync(2000);
        expect(unit.props.sensors.in.gps.isValid()).toBe(false);
        expect(sim.lastWrite('L:KLN90B_IntegrityWarn')?.value).toBe(1);

        await settle(unit);
        await vi.advanceTimersByTimeAsync(2000);
        expect(unit.props.sensors.in.gps.isValid()).toBe(true);
        expect(sim.lastWrite('L:KLN90B_IntegrityWarn')?.value).toBe(0);
        expect(sim.lastWrite('GPS MAGVAR')).toBeUndefined();
    });

    // Appendix A of the manual is the RMI bearing (LVars.ts): the magnetic bearing to the active waypoint, in radians. The
    // aircraft is 1 NM right of the first leg, so the bearing to ABC differs from the leg's course.
    it('L:KLN90B_GPS_WP_BEARING is the magnetic bearing to the active waypoint in radians', async () => {
        const {kaaa, abc} = standardRoute();
        const onLeg = pointBefore(kaaa, abc, 20);
        const p = pointFrom(onLeg, courseDeg(onLeg, abc) + 90, 1);
        const unit = await bootOnStandardRoute({position: p, magvar: 4, panelXml: panelXml(NO_GPS_SIMVARS)});
        await vi.advanceTimersByTimeAsync(3000);

        expect(activeIdent(unit)).toBe('ABC');
        const expected = (courseDeg(p, abc) - 4) * Math.PI / 180; // magnetic = true - 4 degrees east
        expect(unit.env.sim.lastWrite('L:KLN90B_GPS_WP_BEARING')!.unit).toBe('radians');
        expect(unit.env.sim.lastWrite('L:KLN90B_GPS_WP_BEARING')!.value).toBeCloseTo(expected, 4);
        // The GPS SimVar of the same quantity stays with the other GPS
        expect(unit.env.sim.lastWrite('GPS WP BEARING')).toBeUndefined();
        expect(unit.env.sim.lastWrite('GPS WP TRUE BEARING')).toBeUndefined();
    });
});

// The output keeps the frame of the aircraft (#371): the NAV 1 displays show the bearing at the active waypoint in OBS
// mode, but the RMI bearing stays the initial bearing at the aircraft with the aircraft's variation. The world of
// Nav1Page.test.ts: 64.8 NM west of KDDD on the leg to it, the variation 10 E within 1 NM of KDDD and 0 at the aircraft.
describe('L:KLN90B_GPS_WP_BEARING in OBS mode keeps the frame of the aircraft (#371)', () => {
    it('is the initial bearing with the variation of the aircraft, not the one at the waypoint', async () => {
        const {kaaa, kddd, west} = legWorld();
        const unit = await bootUnit({
            facilities: [kaaa, kddd], position: west(64.8), magvar: variationNear(kddd, 10), panelXml: panelXml(NO_OBS),
            storage: savedFlightplan(0, [kaaa, kddd]),
        });
        await settle(unit);
        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_OBS);
        const expected = courseDeg(west(64.8), kddd); // 088.8 true, the variation at the aircraft is 0
        expect(Math.abs(expected - 88.8)).toBeLessThan(0.1); // The literal follows from the geometry
        const written = unit.env.sim.lastWrite('L:KLN90B_GPS_WP_BEARING')!;
        expect(written.unit).toBe('radians');
        expect(Math.abs((written.value as number) * 180 / Math.PI - expected)).toBeLessThan(0.1);
    });
});

// Public contract (CLAUDE.md, "Public contract with aircraft", the GPS SimVars): GPS WP DESIRED TRACK is the DTK or the
// OBS course in the frame of the aircraft, magnetic with the variation at the aircraft, and GPS WP TRACK ANGLE ERROR is
// that course less the track, both in radians. The OBS course shown and sent to the indicator uses the variation of the
// waypoint (#371), but these two keep the aircraft's frame, as before #371 for a waypoint that is not a VOR. The world of
// the describe above: the leg KAAA to KDDD, the aircraft 64.8 NM west of KDDD at 145 kt on track 090 true, the variation
// 10 E within 1 NM of KDDD and 0 at the aircraft.
describe('GPS WP DESIRED TRACK and GPS WP TRACK ANGLE ERROR keep the frame of the aircraft (public contract) (#371)', () => {
    async function onLegToKddd(): Promise<HeadlessUnit> {
        const {kaaa, kddd, west} = legWorld();
        const unit = await bootUnit({
            facilities: [kaaa, kddd], position: west(69.8), magvar: variationNear(kddd, 10), panelXml: panelXml(NO_OBS),
            storage: savedFlightplan(0, [kaaa, kddd]),
        });
        await settle(unit);
        await moveAircraft(unit, west(64.8), {groundspeedKt: 145, trackTrue: 90});
        return unit;
    }

    /** The last value written to the SimVar, which must be in radians, in degrees */
    function degrees(unit: HeadlessUnit, name: string): number {
        const written = unit.env.sim.lastWrite(name)!;
        expect(written.unit).toBe('radians');
        return (written.value as number) * 180 / Math.PI;
    }

    it('LEG mode: the DTK at the aircraft, 088.8, and the angle error 088.8 less the track 090', async () => {
        const unit = await onLegToKddd();
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_LEG); // Precondition
        // The DTK at the aircraft is the course of the great circle there: 088.8 true (geo.ts), 0 variation
        expect(Math.abs(degrees(unit, 'GPS WP DESIRED TRACK') - 88.8)).toBeLessThan(0.1);
        expect(Math.abs(degrees(unit, 'GPS WP TRACK ANGLE ERROR') - (88.8 - 90))).toBeLessThan(0.1);
    });

    it('OBS mode: the OBS course 090 true with the variation at the aircraft, and no angle error on track 090', async () => {
        const unit = await onLegToKddd();
        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_OBS); // Precondition
        // Precondition: the unit chose the leg's course at KDDD, 090 true, shown as 080 with the variation of KDDD
        expect(Math.abs(unit.props.modeController.getDtkOrObsMagnetic()! - 80)).toBeLessThan(0.1);
        expect(Math.abs(degrees(unit, 'GPS WP DESIRED TRACK') - 90)).toBeLessThan(0.1);
        expect(Math.abs(degrees(unit, 'GPS WP TRACK ANGLE ERROR'))).toBeLessThan(0.1);
    });
});

// Public contract: LVars.ts documents L:KLN90B_HSI_TF_FLAGS without values; the values 0 (flagged), 1 (TO) and 2 (FROM)
// follow the convention of the sim's HSI TF FLAGS. 3-31: the triangle on NAV 1 behaves like the TO/FROM flag of a
// conventional CDI. The last waypoint does not sequence, so a unit that has passed it shows FROM.
describe('L:KLN90B_HSI_TF_FLAGS (public contract)', () => {
    it('is 1, TO, before the last waypoint and 2, FROM, past it (3-31)', async () => {
        const {kaaa, abc} = standardRoute();
        const unit = await bootUnit({
            facilities: [kaaa, abc],
            storage: savedFlightplan(0, [kaaa, abc]),
            position: pointBefore(kaaa, abc, 3),
        });
        await settle(unit);
        expect(activeIdent(unit)).toBe('ABC');
        expect(unit.env.sim.get('L:KLN90B_HSI_TF_FLAGS', 'enum')).toBe(1);

        await moveAircraft(unit, pointFrom(abc, finalCourseDeg(kaaa, abc), 3), {groundspeedKt: 0});
        await vi.advanceTimersByTimeAsync(1000);

        expect(activeIdent(unit)).toBe('ABC');
        expect(unit.env.sim.get('L:KLN90B_HSI_TF_FLAGS', 'enum')).toBe(2);
    });
});

// Public contract: LVars.ts, the External Annunciators wiki page: the WPT light is on during the waypoint alert. The
// Pilot's Guide (3-29, 4-8) and the Tu-154 video (https://youtu.be/S1lt2W95bLA, t=2245) show it flashing before an
// anticipated turn and steady from the start of the turn (#437). The light is written on the display tick, like the MSG
// light. firstFlight.test.ts reads it once at the start of the turn.
describe('L:KLN90B_WptLight during the waypoint alert (public contract)', () => {
    /**
     * The aircraft flies toward ABC at 120 kt in steps of 0.00833 NM, 250 ms, one per display tick; a held position would
     * sequence ABC within a few seconds. `sample` runs after each tick.
     */
    async function approachAbc(sample: (unit: HeadlessUnit) => void, steps: number, startNm = 0.8): Promise<HeadlessUnit> {
        const {kaaa, abc} = standardRoute();
        const unit = await bootOnStandardRoute({magvar: 0});
        const sim = unit.env.sim;
        establishOnCourse(unit.props.memory.navPage);
        await moveAircraft(unit, pointBefore(kaaa, abc, startNm), {groundspeedKt: 120, trackTrue: courseDeg(kaaa, abc)});
        for (let i = 0; i < steps; i++) {
            if (i > 0) {
                const p = pointBefore(kaaa, abc, startNm - i * 120 / 3600 / 4);
                sim.set('PLANE LATITUDE', 'degrees', p.lat);
                sim.set('PLANE LONGITUDE', 'degrees', p.lon);
                await vi.advanceTimersByTimeAsync(250);
            }
            sample(unit);
        }
        return unit;
    }

    // The turn starts about 0.3 NM before ABC (firstFlight.test.ts) and the alert 20 s earlier, about 0.7 NM at 120 kt, so
    // the unit is inside the alert from 0.8 NM on and 24 samples, 0.2 NM, end before the turn
    it('flashes before the turn (4-8, #437)', async () => {
        const samples: number[] = [];
        const alerts: boolean[] = [];
        const turnStacks: number[] = [];
        await approachAbc(unit => {
            alerts.push(unit.props.memory.navPage.waypointAlert);
            turnStacks.push(turnStackLength(unit));
            samples.push(unit.env.sim.get('L:KLN90B_WptLight', 'bool'));
        }, 24);

        expect(alerts).toEqual(Array(24).fill(true));
        expect(turnStacks).toEqual(Array(24).fill(0));
        expect(new Set(samples)).toEqual(new Set([0, 1]));
    });

    it('is steady during the turn (4-8, #437)', async () => {
        const samples: number[] = [];
        let turning = false;
        const unit = await approachAbc(() => undefined, 1);
        // Advance until the turn stack has a turn, then sample 8 display ticks, two blink cycles
        const {kaaa, abc} = standardRoute();
        for (let i = 1; i < 200 && !turning; i++) {
            const p = pointBefore(kaaa, abc, 0.8 - i * 120 / 3600 / 4);
            unit.env.sim.set('PLANE LATITUDE', 'degrees', p.lat);
            unit.env.sim.set('PLANE LONGITUDE', 'degrees', p.lon);
            await vi.advanceTimersByTimeAsync(250);
            turning = turnStackLength(unit) > 0;
        }
        expect(turning).toBe(true);
        for (let i = 0; i < 8; i++) {
            await vi.advanceTimersByTimeAsync(250);
            samples.push(unit.env.sim.get('L:KLN90B_WptLight', 'bool'));
        }

        expect(samples).toEqual(Array(8).fill(1));
    });

    // 3-29: without turn anticipation the alert starts 36 s before the waypoint (NavCalculator), 1.2 NM at 120 kt, and no
    // turn starts, so nothing makes the light steady: it flashes until the waypoint is sequenced (#437). The light is read
    // on every display tick of a blink cycle, since one read lands on the same phase every time
    it('flashes before a waypoint without an anticipated turn (3-29, #437)', async () => {
        const {kaaa, abc} = standardRoute();
        const unit = await bootOnStandardRoute({magvar: 0, storage: {turnAnticipation: false}});
        await moveAircraft(unit, pointBefore(kaaa, abc, 1.0), {groundspeedKt: 120, trackTrue: courseDeg(kaaa, abc)});

        const cycle = await blinkCycle(() => ({
            alert: unit.props.memory.navPage.waypointAlert,
            turnStack: turnStackLength(unit),
            light: unit.env.sim.get('L:KLN90B_WptLight', 'bool'),
        }));

        expect(cycle.map(c => c.alert)).toEqual([true, true, true, true]); // Precondition: inside the alert
        expect(cycle.map(c => c.turnStack)).toEqual([0, 0, 0, 0]); // Precondition: no turn
        expect(new Set(cycle.map(c => c.light))).toEqual(new Set([0, 1]));
    });

    it('is 0 before the alert', async () => {
        const {kaaa, abc} = standardRoute();
        const unit = await bootOnStandardRoute({magvar: 0});

        await moveAircraft(unit, pointBefore(kaaa, abc, 3), {groundspeedKt: 120, trackTrue: courseDeg(kaaa, abc)});

        expect(unit.props.memory.navPage.waypointAlert).toBe(false);
        expect(unit.env.sim.get('L:KLN90B_WptLight', 'bool')).toBe(0);
    });
});

// Public contract: LVars.ts and the wiki pages Autopilot, CDI/HSI and External Annunciators describe the L:KLN90B_*
// outputs. The basis is the maintainer's ruling "power-off only": the outputs go to zero when the unit is switched off,
// while a hot-swap Disabled stays a deliberate freeze (61f6b61). The outputs are written by ticks, and ticks stop when the
// unit loses power (TickController), so SensorsOut.setPoweredOff writes the zero state once on the power event. The
// outputs it zeroes are the roll command, the HSI flag (0 is flagged), the MSG, WPT and annunciator test lights, the
// integrity warning and the RMI bearing (the maintainer wants a switched-off unit to go silent); the switch positions (L:KLN90B_Power, L:KLN90B_RightScan) are not outputs of the unit. Installation Manual 2-69 states that
// the annunciators light during the self-test (setup B).
describe('outputs at power-off (public contract)', () => {
    const BLANK_SCREEN = Array.from({length: 7}, () => ' '.repeat(23)).join('\n');

    /** Setup A: banking towards the leg, 2 NM right of the course, the leg to the left. `opts` adds to the boot */
    async function banking(opts: BootOptions = {}) {
        const {kaaa, abc} = standardRoute();
        const unit = await bootOnStandardRoute({panelXml: panelXml(HEADING_INPUT), magvar: 0, ...opts});
        const mid = pointBefore(kaaa, abc, 10);
        const dtk = courseDeg(mid, abc);
        await moveAircraft(unit, pointFrom(mid, dtk + 90, 2), {groundspeedKt: 120, trackTrue: dtk});
        return unit;
    }

    /** Setup B: the self-test page, where the annunciators are lit */
    async function onSelfTestPage() {
        return bootToSelfTest({magvar: 0, panelXml: panelXml(HEADING_INPUT)});
    }

    it('sibling A: the roll command is a left bank and the HSI flag 1 before the power-off, and the switch-off blanks the unit', async () => {
        const unit = await banking();
        expect(unit.env.sim.get('L:KLN90B_RollCommand', 'degrees')).toBeGreaterThan(0.5); // Behind the limiter, two calculations after the move (#702)
        expect(unit.env.sim.get('L:KLN90B_HSI_TF_FLAGS', 'enum')).toBe(1);

        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.env.sim.get('L:KLN90B_Power', 'bool')).toBe(0);
        expect(Screen.read().text()).toBe(BLANK_SCREEN);
    });

    // Installation Manual 2-69: the annunciator lights are lit during the self-test, not flashing (#437). The alert is on
    // during the self-test (NavCalculator), so only the steady branch keeps the light from flashing; one read lands on the
    // same phase every time, so the light is read on every display tick of a blink cycle
    it('the WPT light is steady, not flashing, on the self-test page (2-69, #437)', async () => {
        const unit = await onSelfTestPage();
        expect(unit.props.memory.navPage.waypointAlert).toBe(true); // Precondition: the alert is on

        const cycle = await blinkCycle(() => unit.env.sim.get('L:KLN90B_WptLight', 'bool'));

        expect(cycle).toHaveLength(4);
        expect(new Set(cycle)).toEqual(new Set([1]));
    });

    it('sibling B: MSG, WPT and the annunciator test are 1 on the self-test page, and the switch-off blanks the unit', async () => {
        const unit = await onSelfTestPage();
        await vi.advanceTimersByTimeAsync(1000);
        expect(unit.env.sim.get('L:KLN90B_MsgLight', 'bool')).toBe(1);
        expect(unit.env.sim.get('L:KLN90B_WptLight', 'bool')).toBe(1);
        expect(unit.env.sim.get('L:KLN90B_AnnunTest', 'bool')).toBe(1);

        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.env.sim.get('L:KLN90B_Power', 'bool')).toBe(0);
        expect(Screen.read().text()).toBe(BLANK_SCREEN);
    });

    it('the roll command is 0 (#135)', async () => {
        const unit = await banking();

        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.env.sim.get('L:KLN90B_RollCommand', 'degrees')).toBe(0);
    });

    it('the HSI flag is 0, flagged (#135)', async () => {
        const unit = await banking();

        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.env.sim.get('L:KLN90B_HSI_TF_FLAGS', 'enum')).toBe(0);
    });

    it('the MSG light is 0 (#135)', async () => {
        const unit = await onSelfTestPage();

        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.env.sim.get('L:KLN90B_MsgLight', 'bool')).toBe(0);
    });

    it('the WPT light is 0 (#135)', async () => {
        const unit = await onSelfTestPage();

        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.env.sim.get('L:KLN90B_WptLight', 'bool')).toBe(0);
    });

    it('the annunciator test is 0 (#135)', async () => {
        const unit = await onSelfTestPage();

        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.env.sim.get('L:KLN90B_AnnunTest', 'bool')).toBe(0);
    });

    /** The names of the GPS SimVars written since the snapshot of the write count */
    const gpsWritesSince = (unit: HeadlessUnit, count: number) =>
        [...new Set(unit.env.sim.writes.slice(count).map(w => w.name.toUpperCase()).filter(n => n.startsWith('GPS ')))];

    it('writes the zero state also with Output.WriteGPSSimVars off', async () => {
        const {kaaa, abc} = standardRoute();
        const unit = await bootOnStandardRoute({panelXml: panelXml({...HEADING_INPUT, ...NO_GPS_SIMVARS}), magvar: 0});
        const mid = pointBefore(kaaa, abc, 10);
        const dtk = courseDeg(mid, abc);
        await moveAircraft(unit, pointFrom(mid, dtk + 90, 2), {groundspeedKt: 120, trackTrue: dtk});
        expect(unit.env.sim.get('L:KLN90B_RollCommand', 'degrees')).toBeGreaterThan(0.5);

        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.env.sim.get('L:KLN90B_RollCommand', 'degrees')).toBe(0);
        expect(unit.env.sim.get('L:KLN90B_HSI_TF_FLAGS', 'enum')).toBe(0);
    });

    // #462: a switched-off unit no longer leaves the GPS SimVars frozen at its last values, so a GPS-coupled autopilot
    // loses its guidance. GPS OVERRIDDEN stays claimed: the unit is still the aircraft's GPS
    it('writes the null state of the GPS SimVars (#462)', async () => {
        const unit = await banking();
        const sim = unit.env.sim;
        expect(sim.get('GPS WP DISTANCE', 'meters')).toBeGreaterThan(0); // Preconditions: live values
        expect(sim.get('GPS FLIGHT PLAN WP COUNT', 'number')).toBe(3);
        expect(sim.get('GPS FLIGHT PLAN WP INDEX', 'number')).toBe(2);
        expect(sim.get('GPS WP CROSS TRK', 'nautical miles')).not.toBe(0);
        expect(sim.get('GPS OBS VALUE', 'degrees')).not.toBe(0);
        expect(sim.get('GPS WP BEARING', 'radians')).not.toBe(0);
        expect(sim.get('GPS WP TRUE BEARING', 'radians')).not.toBe(0);
        expect(sim.get('GPS ETE', 'seconds')).not.toBe(0);
        expect(sim.get('GPS ETA', 'seconds')).not.toBe(0);

        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(3000);

        for (const [name, u] of [['GPS POSITION LAT', 'degrees'], ['GPS POSITION LON', 'degrees'], ['GPS GROUND SPEED', 'knots'],
            ['GPS WP DISTANCE', 'meters'], ['GPS WP DESIRED TRACK', 'radians'], ['GPS WP CROSS TRK', 'meters'],
            ['GPS IS ACTIVE WAY POINT', 'bool'], ['GPS IS ACTIVE FLIGHT PLAN', 'bool'], ['GPS WP NEXT LAT', 'degrees'],
            ['GPS WP PREV VALID', 'bool'], ['GPS WP ETE', 'seconds'], ['GPS COURSE TO STEER', 'number'],
            ['GPS IS APPROACH ACTIVE', 'bool'], ['GPS APPROACH MODE', 'enum'],
            ['GPS FLIGHT PLAN WP COUNT', 'number'], ['GPS FLIGHT PLAN WP INDEX', 'number'], ['GPS OBS VALUE', 'degrees'],
            ['GPS WP BEARING', 'radians'], ['GPS WP TRUE BEARING', 'radians'], ['GPS ETE', 'seconds'], ['GPS ETA', 'seconds']]) {
            expect(sim.get(name, u), name).toBe(0);
        }
        expect(sim.get('GPS OVERRIDDEN', 'bool')).toBe(1);
    });

    // GPS APPROACH MODE lights the ARM and ACTV lamps of the GPS APR switch-annunciator: a dark unit lights neither
    it('takes the approach annunciation to 0 from APR ACTV (#462)', async () => {
        const unit = await inMode(NavMode.APR_LEG);
        expect(unit.env.sim.get('GPS APPROACH MODE', 'enum')).toBe(2); // Preconditions
        expect(unit.env.sim.get('GPS IS APPROACH ACTIVE', 'bool')).toBe(1);

        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.env.sim.get('GPS APPROACH MODE', 'enum')).toBe(0);
        expect(unit.env.sim.get('GPS IS APPROACH ACTIVE', 'bool')).toBe(0);
    }, 60_000);

    it('writes no GPS SimVar and no K:GPS_OBS event while the unit stays off (#462)', async () => {
        const unit = await banking();
        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(1000);
        const written = unit.env.sim.writes.length;
        const keys = unit.env.sim.keyEvents.length;

        await vi.advanceTimersByTimeAsync(10_000);

        expect(gpsWritesSince(unit, written)).toEqual([]);
        expect(unit.env.sim.keyEvents.slice(keys).map(k => k.name)).toEqual([]);
    });

    /** The key events of the sim's OBS mode (GPS OBS ACTIVE) sent since the snapshot of the event count */
    const obsEventsSince = (unit: HeadlessUnit, count: number) =>
        unit.env.sim.keyEvents.slice(count).map(k => k.name).filter(n => n.startsWith('K:GPS_OBS'));

    // With the external switch GPS OBS ACTIVE is the position of a switch the aircraft owns, which a power change must not flip
    it('sends no K:GPS_OBS event at a power cycle with LegObsSwitchInstalled (#462, #632)', async () => {
        const unit = await banking({panelXml: panelXml({...HEADING_INPUT, ...LEG_OBS_SWITCH})});
        unit.env.sim.set('GPS OBS ACTIVE', 'bool', true);
        await vi.advanceTimersByTimeAsync(2000);
        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_OBS); // Precondition

        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(3000);
        unit.send('KLN90B_Power_On');
        await vi.advanceTimersByTimeAsync(3000);

        expect(obsEventsSince(unit, 0)).toEqual([]);
    });

    // Without the switch OBS mode is a state of the unit, chosen on MOD 2: a unit that is off does not have it, and it comes
    // back in LEG
    it('ends the sim\'s OBS mode at once when it is switched off in OBS mode, and a power-on leaves it ended (#632)', async () => {
        const unit = await inMode(NavMode.ENR_OBS);
        expect(obsEventsSince(unit, 0).pop()).toBe('K:GPS_OBS_ON'); // Precondition

        let from = unit.env.sim.keyEvents.length;
        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(10_000);
        expect(obsEventsSince(unit, from)).toEqual(['K:GPS_OBS_OFF']);

        from = unit.env.sim.keyEvents.length;
        unit.send('KLN90B_Power_On');
        await unit.panel.approveSelfTest();
        await settle(unit);
        expect(obsEventsSince(unit, from)).toContain('K:GPS_OBS_OFF');
        expect(obsEventsSince(unit, from)).not.toContain('K:GPS_OBS_ON');
        expect(unit.errors).toEqual([]);
    });

    it('leaves the sim\'s OBS mode alone at a power-off in OBS mode with Output.WriteGPSSimVars off (#632)', async () => {
        const unit = await inMode(NavMode.ENR_OBS, NO_GPS_SIMVARS);

        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(3000);

        expect(obsEventsSince(unit, 0)).toEqual([]);
    });

    // Another GPS of a hot-swap aircraft may have written the SimVars while the KLN was off
    it('overwrites a value another writer left, at the power-on (#462)', async () => {
        const unit = await banking();
        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(3000);
        unit.env.sim.set('GPS POSITION LAT', 'degrees', 12);
        unit.env.sim.set('GPS FLIGHT PLAN WP INDEX', 'number', 1);

        unit.send('KLN90B_Power_On');
        await vi.advanceTimersByTimeAsync(100); // Before the first calculation tick

        expect(unit.env.sim.get('GPS POSITION LAT', 'degrees')).toBe(0);
        expect(unit.env.sim.get('GPS FLIGHT PLAN WP INDEX', 'number')).toBe(0);
    });

    it('writes the live GPS SimVars again after the power-on (#462)', async () => {
        const unit = await banking();
        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(3000);
        unit.send('KLN90B_Power_On');
        await unit.panel.approveSelfTest();
        await settle(unit);

        expect(unit.env.sim.get('GPS WP DISTANCE', 'meters')).toBeGreaterThan(0);
        expect(unit.env.sim.get('GPS FLIGHT PLAN WP COUNT', 'number')).toBe(3);
    });

    it('writes no GPS SimVar at a power cycle with Output.WriteGPSSimVars off (#462)', async () => {
        const unit = await bootOnStandardRoute({panelXml: panelXml({...HEADING_INPUT, ...NO_GPS_SIMVARS}), magvar: 0});
        const written = unit.env.sim.writes.length;

        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(3000);
        unit.send('KLN90B_Power_On');
        await vi.advanceTimersByTimeAsync(2000);

        expect(gpsWritesSince(unit, written)).toEqual([]);
    });

    it('zeroes the outputs when the aircraft power is lost, not only at the power switch', async () => {
        const unit = await bootToSelfTest({
            magvar: 0, panelXml: panelXml({...HEADING_INPUT, 'Input.ElectricitySimVar': 'CIRCUIT ON:1'}),
            simVars: [{name: 'CIRCUIT ON:1', unit: 'bool', value: 1}],
        });
        await vi.advanceTimersByTimeAsync(1000);
        expect(unit.env.sim.get('L:KLN90B_MsgLight', 'bool')).toBe(1);
        expect(unit.env.sim.get('L:KLN90B_AnnunTest', 'bool')).toBe(1);

        unit.env.sim.set('CIRCUIT ON:1', 'bool', false);
        await vi.advanceTimersByTimeAsync(3000);

        expect(Screen.read().text()).toBe(BLANK_SCREEN);
        expect(unit.env.sim.get('L:KLN90B_MsgLight', 'bool')).toBe(0);
        expect(unit.env.sim.get('L:KLN90B_WptLight', 'bool')).toBe(0);
        expect(unit.env.sim.get('L:KLN90B_AnnunTest', 'bool')).toBe(0);
    });

    it('writes the outputs again when the unit is switched back on', async () => {
        const unit = await onSelfTestPage();

        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(3000);
        expect(unit.env.sim.get('L:KLN90B_AnnunTest', 'bool')).toBe(0);
        unit.send('KLN90B_Power_On');
        await vi.advanceTimersByTimeAsync(19_000); // the Turn-On page, then the self-test page

        expect(unit.env.sim.get('L:KLN90B_MsgLight', 'bool')).toBe(1);
        expect(unit.env.sim.get('L:KLN90B_WptLight', 'bool')).toBe(1);
        expect(unit.env.sim.get('L:KLN90B_AnnunTest', 'bool')).toBe(1);
    });

    // Hot swapping (wiki page Hot Swapping and Package Detection) freezes the outputs; only the power takes them to zero
    it('keeps the outputs of a unit that is only disabled for hot swapping', async () => {
        const unit = await banking();

        unit.env.sim.set('L:KLN90B_Disabled', 'bool', true);
        await vi.advanceTimersByTimeAsync(200);
        const command = unit.env.sim.get('L:KLN90B_RollCommand', 'degrees');
        expect(command).toBeGreaterThan(0.5); // Precondition: a left bank
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.env.sim.get('L:KLN90B_RollCommand', 'degrees')).toBe(command);
        expect(unit.env.sim.get('L:KLN90B_HSI_TF_FLAGS', 'enum')).toBe(1);
    });

    // The freeze exists so that the unit resumes where it left off; a unit that is off has nothing to resume (maintainer).
    // A disabled unit ignores the power H events (#138, the maintainer's ruling), so it is switched off by the aircraft
    // power, Input.ElectricitySimVar
    it('zeroes the outputs of a unit that is switched off while it is disabled for hot swapping', async () => {
        const unit = await banking({
            panelXml: panelXml({...HEADING_INPUT, 'Input.ElectricitySimVar': 'CIRCUIT ON:1'}),
            simVars: [{name: 'CIRCUIT ON:1', unit: 'bool', value: 1}],
        });
        unit.env.sim.set('L:KLN90B_Disabled', 'bool', true);
        await vi.advanceTimersByTimeAsync(300);
        expect(unit.env.sim.get('L:KLN90B_RollCommand', 'degrees')).toBeGreaterThan(0.5); // Precondition: frozen
        const written = unit.env.sim.writes.length;

        unit.env.sim.set('CIRCUIT ON:1', 'bool', false);
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.env.sim.get('L:KLN90B_RollCommand', 'degrees')).toBe(0);
        expect(unit.env.sim.get('L:KLN90B_HSI_TF_FLAGS', 'enum')).toBe(0);
        expect(unit.env.sim.get('L:KLN90B_GPS_WP_BEARING', 'radians')).toBe(0);
        //The GPS belongs to the unit that replaced it (#350): no null state, not even GPS OVERRIDDEN (#462)
        expect(gpsWritesSince(unit, written)).toEqual([]);
    });

    it('sibling C: the RMI bearing is the bearing to ABC (magvar 0) and the integrity warning 0 before the power-off', async () => {
        const unit = await banking();
        const {kaaa, abc} = standardRoute();
        const mid = pointBefore(kaaa, abc, 10);
        const aircraft = pointFrom(mid, courseDeg(mid, abc) + 90, 2); // The position of banking()

        expect(unit.env.sim.get('L:KLN90B_GPS_WP_BEARING', 'degrees')).toBeCloseTo(courseDeg(aircraft, abc), 2);
        expect(unit.env.sim.get('L:KLN90B_IntegrityWarn', 'bool')).toBe(0);
    });

    it('the RMI bearing is 0', async () => {
        const unit = await banking();

        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.env.sim.get('L:KLN90B_GPS_WP_BEARING', 'radians')).toBe(0);
    });

    // The warning is 1 while the GPS has no fix (#87); the dark unit drives nothing, so it is 0
    it('the integrity warning is 0', async () => {
        const unit = await bootUnit({
            coldGps: true,
            storage: {fastGpsAcquisition: false, lastLatitude: 47.0, lastLongitude: 8.0},
            position: {lat: 47.0, lon: 8.0},
        });
        await vi.advanceTimersByTimeAsync(2000);
        expect(unit.env.sim.get('L:KLN90B_IntegrityWarn', 'bool')).toBe(1); // Precondition: no fix yet

        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.env.sim.get('L:KLN90B_IntegrityWarn', 'bool')).toBe(0);
    });

    it('zeroes the RMI bearing and the integrity warning also with Output.WriteGPSSimVars off', async () => {
        const {kaaa, abc} = standardRoute();
        const unit = await bootOnStandardRoute({panelXml: panelXml({...HEADING_INPUT, ...NO_GPS_SIMVARS}), magvar: 0});
        const mid = pointBefore(kaaa, abc, 10);
        const dtk = courseDeg(mid, abc);
        await moveAircraft(unit, pointFrom(mid, dtk + 90, 2), {groundspeedKt: 120, trackTrue: dtk});
        expect(unit.env.sim.get('L:KLN90B_GPS_WP_BEARING', 'degrees')).toBeCloseTo(courseDeg(pointFrom(mid, dtk + 90, 2), abc), 2); // Precondition

        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.env.sim.get('L:KLN90B_GPS_WP_BEARING', 'radians')).toBe(0);
        expect(unit.env.sim.get('L:KLN90B_IntegrityWarn', 'bool')).toBe(0);
    });
});

// Public contract: with Output.WriteGPSSimVars false the unit writes no GPS SimVar and no K:GPS key event; the wiki page
// panel.xml customization lists the variables under "If set to true", and CLAUDE.md, "Public contract with aircraft",
// names the option. An aircraft that turns the option off leaves the GPS SimVars to another GPS. The unit is the known
// state of SensorsOutSimVars.test.ts: ABC active, 1 NM right of the first leg, moving at 120 kt, so every output has a
// value to write.
describe('GPS SimVars with Output.WriteGPSSimVars off (public contract) (#126)', () => {
    async function bootMovingOnRoute(xml?: string): Promise<HeadlessUnit> {
        const {kaaa, abc} = standardRoute();
        const onLeg = pointBefore(kaaa, abc, 20);
        const legCourse = courseDeg(onLeg, abc);
        const p = pointFrom(onLeg, legCourse + 90, 1);
        const unit = await bootOnStandardRoute({position: p, magvar: 4, panelXml: xml});
        await moveAircraft(unit, p, {groundspeedKt: 120, trackTrue: (legCourse + 10) % 360});
        await vi.advanceTimersByTimeAsync(4000);
        return unit;
    }

    /** The names written from the GPS SimVar namespace; FakeSim stores them in upper case */
    const writtenGpsNames = (unit: HeadlessUnit) =>
        [...new Set(unit.env.sim.writes.map(w => w.name.toUpperCase()).filter(n => n.startsWith('GPS ')))].sort();

    it('writes no GPS SimVar and no K:GPS key event while the unit runs', async () => {
        const unit = await bootMovingOnRoute(panelXml(NO_GPS_SIMVARS));

        // Preconditions: the unit runs and has a route, so the silence is the option and not a missing state
        expect(activeIdent(unit)).toBe('ABC');
        expect(unit.env.sim.lastWrite('L:KLN90B_HSI_TF_FLAGS')?.value).toBe(1);

        expect(writtenGpsNames(unit)).toEqual([]);
        expect(unit.env.sim.keyEvents.filter(k => k.name.startsWith('K:GPS'))).toEqual([]);
    });

    // The control of the two pins: the default panel.xml writes both variables, so that a pin that sees no write is
    // looking at the right names
    it('the default panel.xml writes GPS WP CROSS TRK and GPS COURSE TO STEER', async () => {
        const unit = await bootMovingOnRoute();

        // 1 NM right of the leg; the sign follows the SDK convention (negated), see SensorsOutSimVars.test.ts
        expect(unit.env.sim.get('GPS WP CROSS TRK', 'meters')).toBeCloseTo(-1852, -1);
        // Only that the name is written, with a finite number: the value has no contract source (the code adds the
        // variable on its own), so the characterization test below holds it
        const written = unit.env.sim.lastWrite('GPS COURSE TO STEER');
        expect(written).toBeDefined();
        expect(Number.isFinite(written!.value)).toBe(true);
    });

    // No contract source beyond the unit, radians (written as a plain number): this is what the code writes today. The
    // roll steering steers to a leg it is 1 NM right of at 120 kt with asin(2 pi / 200 x 1852 m / (2 x 61.73 m/s)) = 28.1 degrees (#702,
    // docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md, 7.5), so the course is the leg's 50.75 less that. It boots
    // with the heading input, because without one the course is 0 (the maintainer's decision, 2026-10-19, #143; held in
    // RollSteeringController.test.ts)
    it('writes GPS COURSE TO STEER as the intercept course in radians (characterization)', async () => {
        const unit = await bootMovingOnRoute(panelXml(HEADING_INPUT));

        const {kaaa, abc} = standardRoute();
        const legCourse = courseDeg(pointBefore(kaaa, abc, 20), abc);
        const cts = unit.env.sim.lastWrite('GPS COURSE TO STEER')!.value as number;
        expect(cts).toBeCloseTo((legCourse - 28.1) * Math.PI / 180, 2);
    });

    it('GPS COURSE TO STEER is not written (#126)', async () => {
        const unit = await bootMovingOnRoute(panelXml(NO_GPS_SIMVARS));

        expect(unit.env.sim.lastWrite('GPS COURSE TO STEER')).toBeUndefined();
    });

    it('GPS WP CROSS TRK is not written (#126)', async () => {
        const unit = await bootMovingOnRoute(panelXml(NO_GPS_SIMVARS));

        expect(unit.env.sim.lastWrite('GPS WP CROSS TRK')).toBeUndefined();
    });

    // Roll steering needs the heading input (2-69, #143), so this one boots with it
    it('L:KLN90B_RollCommand is still written, as an output of the unit', async () => {
        const unit = await bootMovingOnRoute(panelXml({...NO_GPS_SIMVARS, ...HEADING_INPUT}));

        // Which bank it is, RollSteeringController.test.ts holds
        const written = unit.env.sim.lastWrite('L:KLN90B_RollCommand');
        expect(written).toBeDefined();
        expect(written!.value).not.toBe(0);
    });
});

// Public contract (#158): L:KLN90B_XTK is the cross track the unit sends on ARINC 429 label 116 (GAMA ARINC 429 General
// Aviation Subset: nautical miles, positive = fly left), for EFIS displays that take the digital data. Being digital it
// is not smoothed like the analog D-bar, which GPS WP CROSS TRK follows (SignalOutputFilter), so it is opt-in. It is an
// output of the unit, written whatever Output.WriteGPSSimVars says.
describe('L:KLN90B_XTK, the ARINC 429 cross track (public contract) (#158)', () => {
    /** ABC active, 1 NM right of the first leg (fly left), moving at 120 kt along the leg */
    async function bootRightOfLeg(xml?: string) {
        const {kaaa, abc} = standardRoute();
        const onLeg = pointBefore(kaaa, abc, 20);
        const legCourse = courseDeg(onLeg, abc);
        const p = pointFrom(onLeg, legCourse + 90, 1);
        const unit = await bootOnStandardRoute({position: p, magvar: 0, panelXml: xml});
        await moveAircraft(unit, p, {groundspeedKt: 120, trackTrue: legCourse});
        return {unit, onLeg, legCourse};
    }

    it('is the cross track in nautical miles, positive to fly left', async () => {
        const {unit} = await bootRightOfLeg();

        expect(activeIdent(unit)).toBe('ABC'); // Precondition
        expect(unit.env.sim.get('L:KLN90B_XTK', 'nautical miles')).toBeCloseTo(1, 3);
    });

    it('is written also with Output.WriteGPSSimVars off', async () => {
        const {unit} = await bootRightOfLeg(panelXml(NO_GPS_SIMVARS));

        expect(unit.env.sim.get('L:KLN90B_XTK', 'nautical miles')).toBeCloseTo(1, 3);
    });

    it('is 0 without an active waypoint', async () => {
        const unit = await bootUnit();
        await settle(unit);

        expect(unit.props.memory.navPage.xtkToActive).toBeNull(); // Precondition
        expect(unit.env.sim.lastWrite('L:KLN90B_XTK')?.value).toBe(0);
    });

    // The aircraft jumps from 1 NM right of the leg to 1 NM left of it. Right after the calculation tick the LVar is the
    // new cross track, while the smoothed GPS WP CROSS TRK (negated: +1 NM is 1 NM left) is still on its way there: the
    // calculation tick ran 0 to 250 ms ago and τ = 0.24 s, so at least a third of the 2 NM is left to go.
    it('is not smoothed: right after a jump across the leg it is the new cross track', async () => {
        const {unit, onLeg, legCourse} = await bootRightOfLeg();
        const left = pointFrom(onLeg, legCourse - 90, 1);
        unit.env.sim.set('PLANE LATITUDE', 'degrees', left.lat);
        unit.env.sim.set('PLANE LONGITUDE', 'degrees', left.lon);
        await untilCalcTick(unit);

        expect(unit.props.memory.navPage.xtkToActive).toBeCloseTo(-1, 3); // Precondition: the unit has the new position
        //Within the 0.3 s it may have been carried on since, at the 120 kt of the jump's track (#643, the design of 2026-12-29, 4.3)
        expect(Math.abs(unit.env.sim.get('L:KLN90B_XTK', 'nautical miles') + 1)).toBeLessThan(0.011);
        expect(unit.env.sim.get('GPS WP CROSS TRK', 'nautical miles')).toBeLessThan(0.4);

        // Sibling: the smoothed output gets there too, 12 τ later
        await vi.advanceTimersByTimeAsync(3000);
        expect(unit.env.sim.get('GPS WP CROSS TRK', 'nautical miles')).toBeCloseTo(-unit.env.sim.get('L:KLN90B_XTK', 'nautical miles'), 4);
    });

    it('is 0 at the power-off', async () => {
        const {unit} = await bootRightOfLeg();
        expect(unit.env.sim.get('L:KLN90B_XTK', 'nautical miles')).toBeCloseTo(1, 3); // Precondition

        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.env.sim.get('L:KLN90B_XTK', 'nautical miles')).toBe(0);
    });
});

// #643: between the calculations the cross track is carried forward ten times a second and goes to L:KLN90B_XTK and, through the D-bar's filter, to
// GPS WP CROSS TRK (docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md, sections 4 and 5.5). The steps of GPS WP CROSS TRK are
// held by a flight (crossTrackCarry.test.ts). At 360 kt and 30 degrees off the leg the cross track changes by 0.05 NM a second
describe('the outputs of the cross track between two calculations (public contract) (#643)', () => {
    const {kaaa, abc, kbbb} = standardRoute();
    const onLeg = pointBefore(kaaa, abc, 20);
    const legCourse = courseDeg(onLeg, abc);
    const XTK = 'L:KLN90B_XTK';

    /** ABC active, `right` NM right of the leg to it, flying `off` degrees right of its course; a calculation has just run */
    async function crossing(right: number, off: number, xml?: string): Promise<HeadlessUnit> {
        const at = pointFrom(onLeg, legCourse + (right >= 0 ? 90 : -90), Math.abs(right));
        const unit = await bootOnStandardRoute({position: at, magvar: 0, panelXml: xml, storage: {turnAnticipation: false}});
        await moveUntilCalcTick(unit, at, {groundspeedKt: 360, trackTrue: (legCourse + off + 360) % 360});
        return unit;
    }

    /** The values written to a SimVar since the mark, in the unit they were written in */
    const since = (unit: HeadlessUnit, mark: number, name: string) =>
        unit.env.sim.writes.slice(mark).filter(w => w.name === name.toUpperCase()).map(w => w.value as number);

    it.each([[1, 30, 0.005], [-1, -30, -0.005]])('L:KLN90B_XTK moves on every 0.1 s, %d NM right of the leg, and keeps its sign', async (right, off, step) => {
        const unit = await crossing(right, off);
        const mark = unit.env.sim.writes.length;
        const distances = unit.env.sim.writeCount('GPS WP DISTANCE');
        await vi.advanceTimersByTimeAsync(700);

        expect(unit.env.sim.writeCount('GPS WP DISTANCE')).toBe(distances); // Precondition: no calculation meanwhile
        const values = since(unit, mark, XTK);
        expect(values).toHaveLength(7);
        expect(Math.abs(values[0] - right)).toBeLessThan(0.03);
        for (let i = 1; i < values.length; i++) {
            expect(values[i] - values[i - 1]).toBeCloseTo(step, 4);
        }
    });

    it('GPS WP CROSS TRK follows it with the opposite sign', async () => {
        const unit = await crossing(1, 30);
        const mark = unit.env.sim.writes.length;
        await vi.advanceTimersByTimeAsync(700);

        const values = since(unit, mark, 'GPS WP CROSS TRK').map(meters => meters / 1852);
        expect(values.length).toBeGreaterThan(8);
        for (let i = 1; i < values.length; i++) {
            expect(values[i]).toBeLessThan(values[i - 1]);
        }
        //The filter lags a steady change by its time constant, 0.24 s: 0.012 NM. Settled on the value of the calculation it would be 0.03 off
        expect(Math.abs(values[values.length - 1] + unit.env.sim.get(XTK, 'nautical miles') - 0.012)).toBeLessThan(0.007);
    });

    it('setCarriedXtk allocates nothing on its way to the sim', async () => {
        const unit = await crossing(1, 30);
        const out = unit.props.sensors.out;
        const written: string[] = [];
        const original = SimVar.SetSimVarValue;
        let counts: Record<string, number>;
        try {
            SimVar.SetSimVarValue = ((name: string) => {
                written[written.length] = name;
            }) as unknown as typeof SimVar.SetSimVarValue;
            ({counts} = countAllocations(() => out.setCarriedXtk(0.5, 1)));
        } finally {
            SimVar.SetSimVarValue = original;
        }

        expect(written).toEqual([XTK, 'GPS CDI SCALING']); // Precondition: the whole path ran
        expect(counts).toEqual(noAllocations());
    });

    // #407: the outputs of a calculation leave together, not with the next run of the fast task
    it('the calculation itself sends both, too', async () => {
        const unit = await crossing(1, 30);
        vi.spyOn(unit.props.sensors.out, 'setCarriedXtk').mockImplementation(() => undefined);
        const left = pointFrom(onLeg, legCourse - 90, 0.5);
        unit.env.sim.set('PLANE LATITUDE', 'degrees', left.lat);
        unit.env.sim.set('PLANE LONGITUDE', 'degrees', left.lon);
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.env.sim.get(XTK, 'nautical miles')).toBeCloseTo(-0.5, 2);
        expect(unit.env.sim.get('GPS WP CROSS TRK', 'nautical miles')).toBeCloseTo(0.5, 2);
    });

    // The position held and the ground speed kept is a paused sim
    it('nothing moves in a paused sim', async () => {
        const unit = await crossing(1, 30);
        await vi.advanceTimersByTimeAsync(3000);
        const mark = unit.env.sim.writes.length;
        await vi.advanceTimersByTimeAsync(3000);

        const values = since(unit, mark, XTK);
        expect(values.length).toBeGreaterThan(20);
        expect(new Set(values).size).toBe(1);
        expect(values[0]).toBeCloseTo(1, 2);
        const deviations = since(unit, mark, 'GPS WP CROSS TRK');
        expect(Math.max(...deviations) - Math.min(...deviations)).toBeLessThan(0.1); // Meters: the filter's last settling
    });

    it('GPS CDI SCALING goes out with each calculation, and between them only when the scale has changed', async () => {
        const unit = await crossing(1, 30);
        let mark = unit.env.sim.writes.length;
        await vi.advanceTimersByTimeAsync(5000);
        expect(since(unit, mark, 'GPS CDI SCALING')).toEqual([9260, 9260, 9260, 9260, 9260]);

        // The mode controller would set the step of en route again
        vi.spyOn(unit.props.modeController, 'tick').mockImplementation(() => undefined);
        unit.props.memory.navPage.cdiScale.setUnitStep(1);
        mark = unit.env.sim.writes.length;
        await vi.advanceTimersByTimeAsync(5000);

        const scales = since(unit, mark, 'GPS CDI SCALING');
        const distinct = [...new Set(scales)];
        expect(distinct.length).toBeGreaterThanOrEqual(49); // 4 NM in 300 steps
        for (let i = 1; i < distinct.length; i++) {
            expect((distinct[i - 1] - distinct[i]) / 1852).toBeCloseTo(4 / 300, 6);
        }
        // The flags and the constants belong to the calculation
        expect(since(unit, mark, 'GPS IS ACTIVE WAY POINT')).toHaveLength(5);
        expect(since(unit, mark, 'GPS IS ACTIVE FLIGHT PLAN')).toHaveLength(5);
        expect(since(unit, mark, 'GPS VERTICAL ERROR')).toHaveLength(5);
    });

    // The null-state pass of a failed port changes no state (#458): the scale of 5 NM it stands for is not taken for the one last sent
    it('a null state of another port does not send the scale again', async () => {
        const unit = await crossing(1, 30);
        unit.props.memory.navPage.cdiScale.click(true);
        await vi.advanceTimersByTimeAsync(2000);
        expect(unit.env.sim.get('GPS CDI SCALING', 'nautical miles')).toBeCloseTo(1, 6); // Precondition
        await untilCalcTick(unit);
        const mark = unit.env.sim.writes.length;
        unit.props.failures.fail('arinc429Out');
        await vi.advanceTimersByTimeAsync(600);

        expect(since(unit, mark, 'GPS CDI SCALING')).toEqual([]);
    });

    it('a failed ARINC 429 port sends no carried value, and the analog deviation goes on', async () => {
        const unit = await crossing(1, 30);
        unit.props.failures.fail('arinc429Out');
        const mark = unit.env.sim.writes.length;
        await vi.advanceTimersByTimeAsync(600);

        expect(since(unit, mark, XTK)).toEqual([]);
        const values = since(unit, mark, 'GPS WP CROSS TRK');
        expect(values[values.length - 1]).toBeLessThan(values[0] - 10); // Meters
    });

    it('with Output.WriteGPSSimVars off only the LVar goes out, also while the scale changes', async () => {
        const unit = await crossing(1, 30, panelXml(NO_GPS_SIMVARS));
        unit.props.memory.navPage.cdiScale.setUnitStep(1);
        const mark = unit.env.sim.writes.length;
        await vi.advanceTimersByTimeAsync(600);

        expect(unit.props.memory.navPage.xtkScale).toBeLessThan(5); // Precondition
        expect(since(unit, mark, XTK)).toHaveLength(6);
        expect(unit.env.sim.writes.filter(w => w.name.startsWith('GPS '))).toEqual([]);
    });

    // #407: 1 NM right of the leg, the aircraft jumps past the abeam line of ABC, where the leg to KBBB begins. The two legs' cross tracks are
    // more than 0.15 NM apart there, and a carried value is at most 0.06 NM old
    it('at a sequencing the new waypoint and the cross track of its leg go out together', async () => {
        const unit = await crossing(1, 30);
        const arrival = finalCourseDeg(kaaa, abc);
        const at = pointFrom(pointFrom(abc, arrival, 0.05), arrival + 90, 1);
        const [oldLeg, newLeg] = [crossTrackNm(at, abc, arrival), crossTrackNm(at, abc, courseDeg(abc, kbbb))];
        expect(Math.abs(oldLeg - newLeg)).toBeGreaterThan(0.15); // Precondition
        await moveAircraft(unit, pointFrom(at, arrival + 180, 0.2), {groundspeedKt: 360, trackTrue: arrival});
        expect(activeIdent(unit)).toBe('ABC'); // Precondition
        unit.env.sim.set('PLANE LATITUDE', 'degrees', at.lat);
        unit.env.sim.set('PLANE LONGITUDE', 'degrees', at.lon);

        const seen = new Set<unknown>();
        for (let ms = 0; ms < 1500; ms += 10) {
            await vi.advanceTimersByTimeAsync(10);
            const ident = unit.env.sim.get('GPS WP NEXT ID', 'string');
            const xtk = unit.env.sim.get(XTK, 'nautical miles');
            seen.add(ident);
            expect(Math.abs(xtk - (ident === 'ABC' ? oldLeg : newLeg)), `${ident} after ${ms} ms: ${xtk}`).toBeLessThan(0.07);
        }
        expect(seen).toEqual(new Set(['ABC', 'KBBB']));
    });

    // The Hot Swapping wiki page. Until the first calculation the D-bar's filter holds the value it had, as before #643
    it('after a hot swap the first second carries nothing on', async () => {
        const unit = await crossing(1, 30);
        const sim = unit.env.sim;
        await vi.advanceTimersByTimeAsync(300);
        sim.set('L:KLN90B_Disabled', 'bool', true);
        await vi.advanceTimersByTimeAsync(200);
        const away = pointFrom(pointFrom(onLeg, legCourse, 4), legCourse - 90, 2);
        sim.set('PLANE LATITUDE', 'degrees', away.lat);
        sim.set('PLANE LONGITUDE', 'degrees', away.lon);
        await vi.advanceTimersByTimeAsync(60_000);

        const mark = sim.writes.length;
        const distances = sim.writeCount('GPS WP DISTANCE');
        sim.set('L:KLN90B_Disabled', 'bool', false);
        await vi.advanceTimersByTimeAsync(1000);
        expect(sim.writeCount('GPS WP DISTANCE')).toBe(distances); // Precondition: no calculation yet
        expect(since(unit, mark, XTK)).toEqual([]);
        const deviations = since(unit, mark, 'GPS WP CROSS TRK');
        expect(deviations.length).toBeGreaterThan(8);
        expect(Math.max(...deviations) - Math.min(...deviations)).toBeLessThan(0.01); // Meters

        await vi.advanceTimersByTimeAsync(300);
        expect(sim.get(XTK, 'nautical miles')).toBeCloseTo(-2, 1);
    });
});

// The design, 5.6: a NAV flag changes neither the scale nor its ramp (#159), and the first value after it is the new one
describe('a fix lost during a ramp of the CDI scale (#643)', () => {
    it('sends no cross track and the scale of the ramp, which is over when the fix is back', async () => {
        const w = approachWorld();
        const unit = await inMode(NavMode.ARM_LEG);
        const sim = unit.env.sim;
        const nav = unit.props.memory.navPage;
        const gps = unit.props.sensors.in.gps;
        await vi.advanceTimersByTimeAsync(5000);
        expect(nav.xtkScale).toBe(1); // Precondition
        const beside = (nm: number) => pointFrom(w.north(20), 90, nm); // Left of the course south
        await moveAircraft(unit, beside(1), {groundspeedKt: 120, trackTrue: 180});
        expect(sim.get('L:KLN90B_XTK', 'nautical miles')).toBeCloseTo(-1, 2); // Precondition

        unit.props.modeController.armApproachPressed(); // En route again: 1 to 5 NM in 30 s
        await vi.advanceTimersByTimeAsync(10_000);
        const valid = vi.spyOn(gps, 'isValid').mockReturnValue(false);
        await untilCalcTick(unit);
        const mark = sim.writes.length;
        await vi.advanceTimersByTimeAsync(10_000);
        const flagged = sim.writes.slice(mark);
        expect(new Set(flagged.filter(w => w.name === 'L:KLN90B_XTK').map(w => w.value))).toEqual(new Set([0]));
        expect(sim.get('GPS CDI SCALING', 'nautical miles')).toBeCloseTo(1 + 4 * 20 / 30, 0);
        expect(new Set(flagged.filter(w => w.name === 'GPS CDI SCALING').map(w => w.value)).size).toBeGreaterThan(95);

        await vi.advanceTimersByTimeAsync(10_000);
        expect(sim.get('GPS CDI SCALING', 'nautical miles')).toBeCloseTo(5, 6);
        const back = beside(3);
        sim.set('PLANE LATITUDE', 'degrees', back.lat);
        sim.set('PLANE LONGITUDE', 'degrees', back.lon);
        await vi.advanceTimersByTimeAsync(3000); // The receiver itself follows
        valid.mockRestore();
        const returned = sim.writes.length;
        await untilCalcTick(unit);
        await vi.advanceTimersByTimeAsync(700);

        const values = sim.writes.slice(returned).filter(w => w.name === 'L:KLN90B_XTK').map(w => w.value as number);
        const first = values.findIndex(v => v !== 0);
        expect(first).toBeGreaterThanOrEqual(0);
        expect(values[first]).toBeCloseTo(-3, 2);
        for (const value of values.slice(first)) {
            expect(Math.abs(value + 3)).toBeLessThan(0.04); // At most a second of flight on from there
        }
        expect(sim.get('GPS CDI SCALING', 'nautical miles')).toBeCloseTo(5, 6);
    }, 60_000);
});

// The D-bar filter's capacitor discharges while the unit is off, so after a power cycle GPS WP CROSS TRK starts from 0
// rather than from the deviation before the power-off. The first signal tick runs 62 ms after the power-on, before the
// first calculation tick.
describe('GPS WP CROSS TRK after a power cycle (#158)', () => {
    it('starts from 0', async () => {
        const {kaaa, abc} = standardRoute();
        const onLeg = pointBefore(kaaa, abc, 20);
        const p = pointFrom(onLeg, courseDeg(onLeg, abc) + 90, 1);
        const unit = await bootOnStandardRoute({position: p, magvar: 0});
        await moveAircraft(unit, p, {groundspeedKt: 120, trackTrue: courseDeg(onLeg, abc)});
        expect(unit.env.sim.get('GPS WP CROSS TRK', 'nautical miles')).toBeCloseTo(-1, 3); // Precondition

        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(3000);
        unit.send('KLN90B_Power_On');
        await vi.advanceTimersByTimeAsync(100);

        expect(unit.env.sim.get('GPS WP CROSS TRK', 'nautical miles')).toBe(0);
    });
});

// #462: GPS FLIGHT PLAN WP INDEX above 0 with GPS FLIGHT PLAN WP COUNT 0 crashes MSFS 2024 when another GPS unit takes over
// in a hot swap (the sim tests of 2026-11-03, docs/sim-flight-record.md). The index is 1-based, and index = count, the last
// waypoint active, is safe. So the unit never writes an index above the count, whoever calls setWPIndex
describe('GPS FLIGHT PLAN WP INDEX never exceeds the count (#462)', () => {
    it('setWPIndex keeps the index within the count', async () => {
        const unit = await bootUnit();
        const indexFor = (index: number, count: number): number => {
            unit.props.sensors.out.setWPIndex(index, count);
            return unit.env.sim.get('GPS FLIGHT PLAN WP INDEX', 'number');
        };

        expect(indexFor(0, 0)).toBe(0);
        expect(indexFor(-1, 0)).toBe(0);
        expect(indexFor(-1, 3)).toBe(0);
        expect(indexFor(0, 3)).toBe(1);
        expect(indexFor(2, 3)).toBe(3);
        expect(indexFor(3, 3)).toBe(3);
    });

    it('holds in every write through a Direct To the last waypoint and a power cycle', async () => {
        const unit = await bootOnStandardRoute({magvar: 0});
        await unit.panel.directTo('KBBB');
        await vi.advanceTimersByTimeAsync(3000);
        unit.send('KLN90B_Power_Off');
        await vi.advanceTimersByTimeAsync(3000);
        unit.send('KLN90B_Power_On');
        await unit.panel.approveSelfTest();
        await settle(unit);

        let count: number | null = null;
        const indexes: number[] = [];
        for (const w of unit.env.sim.writes) {
            if (w.name === 'GPS FLIGHT PLAN WP COUNT') {
                count = Number(w.value);
            } else if (w.name === 'GPS FLIGHT PLAN WP INDEX') {
                indexes.push(Number(w.value));
                expect(count, 'a count is written before the index').not.toBeNull();
                expect(Number(w.value), `index ${w.value} with count ${count}`).toBeLessThanOrEqual(count!);
            }
        }
        expect(indexes).toContain(3); // The Direct To KBBB, the last of three, was written
        expect(indexes).toContain(0); // The null state of the power-off
    });
});
