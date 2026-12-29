import {afterEach, describe, expect, it, vi} from 'vitest';
import {BoundaryType, Facility} from '@microsoft/msfs-sdk';
import {intersection} from '@klncore/testing/navdata/builders';
import {airspace} from '@klncore/testing/navdata/airspaces';
import {World} from '@klncore/testing/flight/World';
import {courseDeg, distanceNm, LatLon, pointFrom} from '@klncore/testing/flight/geo';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {GpsGeometry} from '@klncore/gps/GpsSolution';
import {NavMode} from '@klncore/data/NavState';
import {Flight} from '../harness/flight/Flight';
import {approachWorld, deleteApproachByPanel, loadApproachByPanel} from '../harness/approaches';
import {testDatabase} from '../harness/navdata';
import {savedFlightplan} from '../harness/flightplan';
import {pageRows, showPage} from '../harness/waypointPages';
import {mainPage} from '../harness/pages';
import {DEFAULT_LVARS} from '../../src/LVars';
import {DirectToPage} from '../../src/pages/DirectToPage';
import {Nav1Page} from '../../src/pages/Nav1Page';

/*
 * Flights of an approach of the KLN 89B (5-2 to 5-4, 5-9, 5-10, 5-15, 5-27 to 5-29, B-1 to B-5; design of session 19a,
 * section 12): an aircraft at 120 kt on navModeAutopilot flies the approaches of approachWorld() (the trainer's Chicago
 * geography), loaded into FPL 0 by the front panel (APT 8). The modes, the scale and the integrity gate are the core's
 * ModeController, which the KLN 90B runs too; these flights hold what the KLN 89 makes of them: the GPS APR switch
 * (EVT_APPR_ARM), the approach lamps (`GPS APPROACH MODE`, IM 1-3, 2-5), FCS LOC ENG (`L:KLN90B_FcsLocEng`, IM 2-7) and
 * the six approach messages with the program's texts. The world has no magnetic variation, so magnetic courses are the
 * true ones. Every expected distance comes from klncore/testing/flight/geo.ts, not from the unit's code.
 *
 * KMKE `NDB 01L` is `MKi MKf RW01Lm *NO WPT SEQ BAEh`, its IAF and FAF one fix, as the trainer's KUGN `NDB 23`; the
 * aircraft flies it straight in from the south, on the course from MK to the runway fix.
 */

afterEach(() => {
    vi.restoreAllMocks();
});

const GS = 120;

const ARM_GPS_APPROACH = 'Arm GPS Approach';
const SELECT_OBS = 'If Required Select OBS';
const SET_BARO = 'Press ALT To Set Baro';
const BAD_GEOMETRY_APPROACH = 'Bad Satellite Geometry/And RAIM Not Available';
const APR_MODE_INHIBITED = 'RAIM Not Available/APR Mode Inhibited/Predict RAIM on OTH 3';
const PRESS_GPS_APR = 'Press GPS APR for NAV';
const SIX = [ARM_GPS_APPROACH, SELECT_OBS, SET_BARO, BAD_GEOMETRY_APPROACH, APR_MODE_INHIBITED, PRESS_GPS_APR];

/** The indices of FPL 0 `APENT MKi MKf RW01Lm BAEh KMKE` */
const IAF_IDX = 1;
const MAP_IDX = 3;
const MAHP_IDX = 4;

/** HPL 40 x 5 m x 5.3 = 0.57 NM: within the 1 NM of ARM, beyond the 0.3 NM of ACTV (ApproachMessages.test.ts) */
const HPL_ARM_ONLY = 40;

/** The six approach messages the handler lists, in alphabetical order; the others are left out */
function approachMessages(flight: Flight): string[] {
    return flight.props.messageHandler.getMessages().map(m => m.message.join('/')).filter(text => SIX.includes(text)).sort();
}

function airspaceAlerts(flight: Flight): string[] {
    return flight.props.messageHandler.getMessages().map(m => m.message.join('/')).filter(text => text.startsWith('Airspace Alert'));
}

function mode(flight: Flight): NavMode {
    return flight.props.memory.nav.navmode;
}

function activeIdx(flight: Flight): number {
    return flight.props.memory.nav.activeWaypoint.getActiveFplIdx();
}

function written(name: string): number {
    return Number(coreSimEnv().sim.lastWrite(name)?.value ?? NaN);
}

/** The approach lamps and FCS LOC ENG: [GPS APPROACH MODE, L:KLN90B_FcsLocEng] */
function lamps(): number[] {
    return [written('GPS APPROACH MODE'), written(DEFAULT_LVARS.FCS_LOC_ENG)];
}

/** A solution of the given count and slope in place of the receiver's (RaimMessages.test.ts, ApproachMessages.test.ts) */
function spySolution(flight: Flight, measurements: number, maxSlope: number) {
    const geometry: GpsGeometry = {valid: true, satellites: measurements, altitudeAided: false, measurements, hdop: 1, cNorth: 0.5, cEast: 0.5, epeNm: 0.01, maxSlope};
    return vi.spyOn(flight.props.gps, 'solution', 'get').mockReturnValue(geometry);
}

interface MkeFlight {
    flight: Flight;
    world: ReturnType<typeof approachWorld>;
}

/**
 * Boots the unit with FPL 0 `APENT KMKE` and the aircraft `nmBeforeMk` before MK on the final, flying it. APENT lies
 * 5 NM behind the aircraft, so that the leg APENT to KMKE is active and, after the load, the leg APENT to MKi (#551)
 */
async function mkeFlight(nmBeforeMk: number, airspaces: ReturnType<typeof airspace>[] = []): Promise<MkeFlight> {
    const world = approachWorld();
    const final = courseDeg(world.mk, world.rw01l);
    const entryAt = pointFrom(world.mk, final + 180, nmBeforeMk + 5);
    const entry = intersection('APENT', entryAt.lat, entryAt.lon);
    const start = pointFrom(world.mk, final + 180, nmBeforeMk);
    const flight = await Flight.start({
        world: new World().add(...testDatabase(), ...world.facilities, entry).addAirspace(...airspaces),
        storage: savedFlightplan(0, [entry, world.kmke] as Facility[]),
        aircraft: {lat: start.lat, lon: start.lon, altitudeFt: 3000, groundspeedKt: GS, trackTrue: final},
    });
    await flight.flyUntil(() => flight.nav.activeIdent !== null, {timeout: 5, description: 'a waypoint active'});
    return {flight, world};
}

/** Loads KMKE `NDB 01L` by the front panel (APT 8, in front of KMKE) and flies a second */
async function loadMke(m: MkeFlight): Promise<void> {
    await loadApproachByPanel(m.flight.unit, m.world.kmke, 1);
    await m.flight.fly(1);
    // The precondition of every flight: the approach in front of KMKE, its IAF active on the leg from APENT
    expect(m.flight.props.memory.flightplans[0].getLegs().map(l => l.wpt.icaoStruct.ident)).toEqual(['APENT', 'MK', 'MK', 'RW01L', 'BAE', 'KMKE']);
    expect(activeIdx(m.flight)).toBe(IAF_IDX);
    expect(m.flight.props.memory.nav.activeWaypoint.isDctNavigation()).toBe(false);
}

async function loadedMkeFlight(nmBeforeMk: number): Promise<MkeFlight> {
    const m = await mkeFlight(nmBeforeMk);
    await loadMke(m);
    return m;
}

/** The distance before MK on the final that is 40 NM from KMKE, within a few tenths */
function fortyNmFromKmke(): number {
    const world = approachWorld();
    return 40 - distanceNm(world.mk, world.kmke);
}

/** The lamps as the mode asks them, IM 1-3, 2-5, 2-7: [GPS APPROACH MODE, FCS LOC ENG] */
const LAMPS_OF_MODE: Partial<Record<NavMode, number[]>> = {
    [NavMode.ENR_LEG]: [0, 0], [NavMode.ARM_LEG]: [1, 0], [NavMode.APR_LEG]: [2, 1],
};

/** Checks every simulated second that the lamps and FCS LOC ENG are those of the mode */
function watchLamps(flight: Flight): void {
    flight.monitor('the lamps follow the mode', f => {
        const expected = LAMPS_OF_MODE[mode(f)];
        return expected !== undefined && lamps().join() === expected.join() || `mode ${mode(f)}: ${lamps().join()}`;
    });
}

async function flyToActv(flight: Flight): Promise<void> {
    await flight.flyUntil(() => mode(flight) === NavMode.APR_LEG, {timeout: 1200, description: 'APR ACTV'});
}

/**
 * The ramp out of ARM or ACTV, from the moment the mode changed on: the scale in use there, halfway after 15 s and at the new mode's step after
 * 30 s, where the scale jumped to 1.0 or 5.0 at once before (docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md, 5.2;
 * flown in the trainer, 2026-12-29). The ramp moves ten times a second and can be up to a second old here (#643)
 */
async function flyRamp(flight: Flight, navmode: NavMode, to: 1 | 5): Promise<void> {
    const from = flight.nav.xtkScale;
    expect(from).not.toBe(to);
    await flight.fly(15);
    expect(Math.abs(flight.nav.xtkScale - (from + to) / 2)).toBeLessThan((to - from) / 60 + 0.001);
    await flight.fly(15);
    expect([mode(flight), flight.nav.xtkScale]).toEqual([navmode, to]);
}

/** Flies on in ACTV until the leg to the MAP is active, the FAF passed, and two seconds more */
async function flyPastFaf(flight: Flight): Promise<void> {
    await flight.flyUntil(() => activeIdx(flight) === MAP_IDX, {timeout: 300, description: 'the leg to the MAP'});
    await flight.fly(2);
    expect(mode(flight)).toBe(NavMode.APR_LEG);
}

describe('a full approach: KMKE NDB 01L from 40 NM (5-2 to 5-4)', () => {
    it('stays en route at 31 NM and arms at 30 NM from the airport with Press ALT To Set Baro and the ARM lamp; the scale goes from 5.0 to 1.0 in 30 s (5-2, 5-3, 5-10; IM 1-3)', async () => {
        const {flight, world} = await loadedMkeFlight(fortyNmFromKmke());
        watchLamps(flight);
        expect(distanceNm(flight.aircraft, world.kmke)).toBeGreaterThan(39.5);
        expect([mode(flight), flight.nav.xtkScale]).toEqual([NavMode.ENR_LEG, 5]);
        expect(lamps()).toEqual([0, 0]);

        await flight.flyUntil(() => distanceNm(flight.aircraft, world.kmke) <= 31, {timeout: 600, description: '31 NM from KMKE'});
        expect([mode(flight), flight.nav.xtkScale]).toEqual([NavMode.ENR_LEG, 5]);
        expect(approachMessages(flight)).toEqual([]);

        await flight.flyUntil(() => mode(flight) === NavMode.ARM_LEG, {timeout: 60, description: 'ARM'});
        const armedAt = distanceNm(flight.aircraft, world.kmke);
        expect(armedAt).toBeLessThanOrEqual(30);
        expect(armedAt).toBeGreaterThan(29.9);
        expect(approachMessages(flight)).toEqual([SET_BARO]);

        // One sample a second from the arming, each one calculation later: strictly falling while above 1.0, 1.0 at 30 s
        const samples = [flight.nav.xtkScale];
        for (let s = 1; s <= 32; s++) {
            await flight.fly(1);
            samples.push(flight.nav.xtkScale);
        }
        expect(samples[0]).toBeGreaterThan(5 - 4 / 30); // The ramp moves ten times a second, also in the display tick that shows ARM (#643)
        for (let s = 1; s <= 29; s++) {
            expect(samples[s]).toBeLessThan(samples[s - 1]);
        }
        expect(samples[29]).toBeGreaterThan(1);
        expect(samples.slice(30)).toEqual([1, 1, 1]);
        expect(mode(flight)).toBe(NavMode.ARM_LEG);
        expect(lamps()).toEqual([1, 0]);
    });

    it('activates within 2 NM of the FAF with FCS LOC ENG, the scale falling from 1.0 to 0.3 at the FAF; at the IAF that is also the FAF the leg to RW01Lm follows (5-3, 5-4; IM 2-7; the trainer, 2026-12-10, section 4)', async () => {
        const {flight, world} = await loadedMkeFlight(fortyNmFromKmke());
        watchLamps(flight);
        await flyToActv(flight);
        const actvAt = distanceNm(flight.aircraft, world.mk);
        expect(actvAt).toBeLessThanOrEqual(2);
        expect(actvAt).toBeGreaterThan(1.9);
        // The IAF copy of the fix is still the active waypoint: the core counts it as the FAF (#129)
        expect(activeIdx(flight)).toBe(IAF_IDX);
        await flight.fly(1);
        expect(lamps()).toEqual([2, 1]);

        // Every calculation from ACTV through the fix, sampled at every display tick: MKi, then RW01Lm, never the copy
        // MKf; and the scale of each calculation, which falls from the activation's 1.0 to 0.3 at the FAF (5-4)
        const seen: number[] = [];
        const scales: number[] = [];
        await flight.flyUntil(() => {
            const idx = activeIdx(flight);
            if (seen[seen.length - 1] !== idx) {
                seen.push(idx);
            }
            if (scales[scales.length - 1] !== flight.nav.xtkScale) {
                scales.push(flight.nav.xtkScale);
            }
            return idx !== IAF_IDX;
        }, {timeout: 120, description: 'the IAF sequenced'});
        expect(seen).toEqual([IAF_IDX, MAP_IDX]);
        // About 2 NM at 2 NM a minute: a new scale at every calculation, each smaller than the one before, down to
        // nearly 0.3 at the fix. The core's scale follows the distance to the fix, so the calculation that sequences, made with
        // the aircraft just past it, may give a scale a little above its lowest (the last sample; below)
        expect(scales[0]).toBeLessThanOrEqual(1);
        expect(scales.length).toBeGreaterThan(50);
        const lowest = scales.indexOf(Math.min(...scales));
        expect(lowest).toBeGreaterThanOrEqual(scales.length - 2);
        for (let i = 1; i <= lowest; i++) {
            expect(scales[i]).toBeLessThan(scales[i - 1]);
        }
        expect(scales[lowest]).toBeLessThan(0.31);
        expect(distanceNm(flight.aircraft, world.mk)).toBeLessThan(0.2);
        expect(flight.props.memory.nav.activeWaypoint.isDctNavigation()).toBe(false);
        // The scale of the calculation at the fix, from the distance left there, and 0.3 from the next one on
        expect(flight.nav.xtkScale).toBeGreaterThanOrEqual(0.3);
        expect(flight.nav.xtkScale).toBeLessThan(0.32);
        await flight.fly(1);
        expect(flight.nav.xtkScale).toBe(0.3);
        expect(mode(flight)).toBe(NavMode.APR_LEG);
        expect(lamps()).toEqual([2, 1]);
    });

    it('does not sequence past the MAP; D-> there offers BAEh, the first waypoint of the missed approach, and ENT flies it in ARM (5-4; 3-33 rule 4; the trainer, 2026-12-10, section 5)', async () => {
        const {flight, world} = await loadedMkeFlight(fortyNmFromKmke());
        await flyToActv(flight);
        await flyPastFaf(flight);
        await flight.flyUntil(() => flight.nav.toFrom === 'FROM', {timeout: 300, description: 'past the MAP'});
        expect(activeIdx(flight)).toBe(MAP_IDX);
        const pastAt = distanceNm(flight.aircraft, world.rw01l);

        await flight.fly(60);
        expect(activeIdx(flight)).toBe(MAP_IDX);
        expect(flight.nav.toFrom).toBe('FROM');
        expect(distanceNm(flight.aircraft, world.rw01l)).toBeGreaterThan(pastAt + 1.9);
        expect(mode(flight)).toBe(NavMode.APR_LEG);
        expect(flight.nav.xtkScale).toBe(0.3);
        expect(lamps()).toEqual([2, 1]);

        await showPage(flight.unit, 'NAV', 1);
        flight.unit.panel.directTo();
        await flight.unit.ticks();
        expect(mainPage(flight.unit).getPage()).toBeInstanceOf(DirectToPage);
        expect(pageRows(flight.unit)[2]).toBe('    BAEh        ');
        flight.unit.panel.ent();
        await flight.unit.ticks(2);
        expect(mainPage(flight.unit).getPage()).toBeInstanceOf(Nav1Page);
        expect(activeIdx(flight)).toBe(MAHP_IDX);
        expect(flight.nav.activeIdent).toBe('BAE');
        expect(flight.props.memory.nav.activeWaypoint.isDctNavigation()).toBe(true);
        expect(mode(flight)).toBe(NavMode.ARM_LEG);

        await flight.fly(30);
        expect([mode(flight), flight.nav.xtkScale]).toEqual([NavMode.ARM_LEG, 1]);
        expect(activeIdx(flight)).toBe(MAHP_IDX);
        expect(flight.nav.toFrom).toBe('TO');
        expect(lamps()).toEqual([1, 0]);
    });
});

describe('If Required Select OBS before an IAF with a hold (B-3, 5-15; the trainer, 2026-12-10, section 4)', () => {
    /** KRAC `RNAV 04` loaded into FPL 0 `KRAC`, the aircraft 8 NM before RACIA on the course to it, D-> RACIA by the panel */
    async function racFlight(): Promise<{ flight: Flight, world: ReturnType<typeof approachWorld> }> {
        const world = approachWorld();
        const course = 40;
        const start = pointFrom(world.racia, course + 180, 8);
        const flight = await Flight.start({
            world: new World().add(...testDatabase(), ...world.facilities),
            storage: savedFlightplan(0, [world.krac] as Facility[]),
            aircraft: {lat: start.lat, lon: start.lon, altitudeFt: 3000, groundspeedKt: GS, trackTrue: course},
        });
        await loadApproachByPanel(flight.unit, world.krac, 1);
        await flight.panel.directTo('RACIA');
        // The precondition: the Direct To flies the approach's copy, onto which the conversion moved the hold's reminder
        const active = flight.props.memory.nav.activeWaypoint;
        expect(active.getActiveFplIdx()).toBe(0);
        expect(active.getActiveLeg()!.askObs).toBe(true);
        return {flight, world};
    }

    it('lists between 4.0 and 3.8 NM before the IAF in Leg mode, as the trainer posted it on a Direct To to the IAF', async () => {
        const {flight, world} = await racFlight();
        expect(approachMessages(flight)).not.toContain(SELECT_OBS);
        await flight.flyUntil(() => approachMessages(flight).includes(SELECT_OBS), {timeout: 300, description: SELECT_OBS});
        const at = distanceNm(flight.aircraft, world.racia);
        expect(at).toBeLessThanOrEqual(4);
        expect(at).toBeGreaterThan(3.8);
        expect(mode(flight)).toBe(NavMode.ARM_LEG);
    });

    it('is not listed in OBS mode (B-3)', async () => {
        const {flight, world} = await racFlight();
        flight.unit.panel.obs();
        await flight.fly(1);
        expect(mode(flight)).toBe(NavMode.ARM_OBS);
        flight.monitor('no OBS reminder in OBS mode', f => !approachMessages(f).includes(SELECT_OBS) || `listed at ${distanceNm(f.aircraft, world.racia).toFixed(2)} NM`);
        await flight.flyUntil(() => distanceNm(flight.aircraft, world.racia) <= 2, {timeout: 300, description: '2 NM before RACIA'});
        expect(mode(flight)).toBe(NavMode.ARM_OBS);
        expect(approachMessages(flight)).not.toContain(SELECT_OBS);
    });
});

describe('the cancels of the approach modes (5-3, 5-4, 5-9, 3-35)', () => {
    it('the switch in ARM disarms to en route with 5.0, Arm GPS Approach comes within 3 NM of the FAF, the switch arms again, and in ACTV past the FAF it returns to ARM with the ramp to 1.0 (5-3, B-1)', async () => {
        const {flight, world} = await loadedMkeFlight(6);
        expect(mode(flight)).toBe(NavMode.ARM_LEG);
        // Each press is checked at once and again after a calculation, which would arm an approach en route again
        flight.unit.panel.apprArm();
        expect(mode(flight)).toBe(NavMode.ENR_LEG);
        const pressedAt = flight.nav.xtkScale; // Less than a second into the ramp of the arming, which moves ten times a second (#643)
        expect(pressedAt).toBeGreaterThan(5 - 4 / 30);
        await flight.fly(1);
        expect(mode(flight)).toBe(NavMode.ENR_LEG);
        expect(flight.nav.xtkScale).toBeGreaterThan(pressedAt);
        expect(lamps()).toEqual([0, 0]);
        expect(approachMessages(flight)).not.toContain(ARM_GPS_APPROACH);

        await flight.flyUntil(() => approachMessages(flight).includes(ARM_GPS_APPROACH), {timeout: 120, description: ARM_GPS_APPROACH});
        const at = distanceNm(flight.aircraft, world.mk);
        expect(at).toBeLessThanOrEqual(3);
        expect(at).toBeGreaterThan(2.9);
        // Disarmed within 30 NM: the controller does not arm it again by itself (#139)
        expect(mode(flight)).toBe(NavMode.ENR_LEG);

        flight.unit.panel.apprArm();
        expect(mode(flight)).toBe(NavMode.ARM_LEG);
        await flight.fly(1);
        expect(mode(flight)).toBe(NavMode.ARM_LEG);
        expect(lamps()).toEqual([1, 0]);
        expect(approachMessages(flight)).not.toContain(ARM_GPS_APPROACH);

        await flyToActv(flight);
        await flyPastFaf(flight);
        flight.unit.panel.apprArm();
        expect([mode(flight), flight.nav.xtkScale]).toEqual([NavMode.ARM_LEG, 0.3]);
        // Past the FAF ACTV does not come back
        await flyRamp(flight, NavMode.ARM_LEG, 1);
        expect(lamps()).toEqual([1, 0]);
    });

    it('D-> and ENT in ACTV with the MAP active, the recentering, return to ARM with the ramp to 1.0 (3-35, 5-4)', async () => {
        const {flight} = await loadedMkeFlight(4);
        await flyToActv(flight);
        await flyPastFaf(flight);
        await flight.panel.recenter();
        expect(mode(flight)).toBe(NavMode.ARM_LEG);
        expect(flight.nav.xtkScale).toBeLessThan(0.35); // Just off 0.30: the panel's last display ticks may hold a calculation
        await flyRamp(flight, NavMode.ARM_LEG, 1);
        expect(activeIdx(flight)).toBe(MAP_IDX);
        expect(lamps()).toEqual([1, 0]);
    });

    it('OBS in ACTV returns to ARM in OBS mode with the ramp to 1.0 (5-4)', async () => {
        const {flight} = await loadedMkeFlight(4);
        await flyToActv(flight);
        await flyPastFaf(flight);
        flight.unit.panel.obs();
        expect([mode(flight), flight.nav.xtkScale]).toEqual([NavMode.ARM_OBS, 0.3]);
        await flyRamp(flight, NavMode.ARM_OBS, 1);
        expect(lamps()).toEqual([1, 0]);
    });

    it('DELETE APPR? in ARM returns to en route with the ramp to 5.0 (5-9, 5-10)', async () => {
        const {flight} = await loadedMkeFlight(6);
        await flight.fly(31);
        expect([mode(flight), flight.nav.xtkScale]).toEqual([NavMode.ARM_LEG, 1]);
        await deleteApproachByPanel(flight.unit);
        await flight.flyUntil(() => mode(flight) === NavMode.ENR_LEG, {timeout: 1, description: 'en route'});
        expect(flight.props.memory.flightplans[0].getLegs().map(l => l.wpt.icaoStruct.ident)).toEqual(['APENT', 'KMKE']);
        expect(flight.nav.xtkScale).toBeLessThan(1 + 4 / 30); // No jump: at most a second of the ramp (#643)
        await flyRamp(flight, NavMode.ENR_LEG, 5);
        expect(lamps()).toEqual([0, 0]);
    });

    it('DELETE APPR? in ACTV returns to en route with the ramp to 5.0 (5-9, 5-10)', async () => {
        const {flight} = await loadedMkeFlight(4);
        await flyToActv(flight);
        await deleteApproachByPanel(flight.unit);
        await flight.flyUntil(() => mode(flight) === NavMode.ENR_LEG, {timeout: 1, description: 'en route'});
        expect(flight.props.memory.flightplans[0].getLegs().map(l => l.wpt.icaoStruct.ident)).toEqual(['APENT', 'KMKE']);
        expect(flight.nav.xtkScale).toBeLessThan(1 + 4 / 30); // No jump: at most a second of the ramp (#643)
        await flyRamp(flight, NavMode.ENR_LEG, 5);
        expect(lamps()).toEqual([0, 0]);
    });
});

describe('the integrity of the approach (5-27 to 5-29, B-2, B-5)', () => {
    it('the gate refused by RAIM lists RAIM Not Available / APR Mode Inhibited / Predict RAIM on OTH 3 and keeps ARM (5-27, B-5)', async () => {
        const {flight, world} = await loadedMkeFlight(4);
        spySolution(flight, 6, HPL_ARM_ONLY);
        await flight.flyUntil(() => distanceNm(flight.aircraft, world.mk) <= 1.9, {timeout: 120, description: '1.9 NM before MK'});
        expect(mode(flight)).toBe(NavMode.ARM_LEG);
        expect(flight.props.memory.nav.aprIntegrityInhibit).toBe(true);
        expect(approachMessages(flight)).toEqual([SET_BARO, APR_MODE_INHIBITED]);
        expect(lamps()).toEqual([1, 0]);

        await flight.flyUntil(() => distanceNm(flight.aircraft, world.mk) <= 1, {timeout: 120, description: '1 NM before MK'});
        expect(mode(flight)).toBe(NavMode.ARM_LEG);
        expect(approachMessages(flight)).toEqual([SET_BARO, APR_MODE_INHIBITED]);
    });

    it('a refused gate checks again 10 s after its last check and activates there once RAIM is back (the core\'s APR_INTEGRITY_RETRY, a call of #453)', async () => {
        const {flight, world} = await loadedMkeFlight(4);
        const spy = spySolution(flight, 6, HPL_ARM_ONLY);
        await flight.flyUntil(() => distanceNm(flight.aircraft, world.mk) <= 1.9, {timeout: 120, description: '1.9 NM before MK'});
        expect(flight.props.memory.nav.aprIntegrityInhibit).toBe(true);
        // RAIM comes back right after a check that refused: the next check, and ACTV, come 10 s after that one
        const nav = flight.props.memory.nav;
        const refusedAt = nav.aprIntegrityCheckTime;
        await flight.flyUntil(() => nav.aprIntegrityCheckTime !== refusedAt, {timeout: 15, description: 'the next check'});
        expect(nav.aprIntegrityInhibit).toBe(true);
        spy.mockRestore();
        const took = await flight.flyUntil(() => mode(flight) === NavMode.APR_LEG, {timeout: 15, description: 'APR ACTV'});
        expect(took).toBeGreaterThan(9);
        expect(took).toBeLessThanOrEqual(10.25);
        await flight.fly(1);
        expect(approachMessages(flight)).toEqual([SET_BARO]);
    });

    it('RAIM lost in ACTV lists Bad Satellite Geometry / And RAIM Not Available, then flags the navigation with Press GPS APR for NAV, and, with RAIM within ARM\'s limit of 1 NM, the switch restores the navigation in ARM (5-29, B-2, B-5; the 10 s and 2 minutes are the core\'s RAIM_MESSAGE_DELAY and APR_RAIM_FLAG_DELAY)', async () => {
        const {flight} = await loadedMkeFlight(4);
        await flyToActv(flight);
        await flight.fly(1);
        expect(written(DEFAULT_LVARS.HSI_TF_FLAGS)).toBe(1);
        spySolution(flight, 6, HPL_ARM_ONLY);
        const t0 = flight.t;

        await flight.flyUntil(() => approachMessages(flight).includes(BAD_GEOMETRY_APPROACH), {timeout: 20, description: BAD_GEOMETRY_APPROACH});
        expect(flight.t - t0).toBeGreaterThan(10);
        expect(flight.t - t0).toBeLessThanOrEqual(12);
        expect(flight.props.memory.nav.integrityFlag).toBe(false);
        expect(approachMessages(flight)).toEqual([BAD_GEOMETRY_APPROACH, SET_BARO]);

        await flight.flyUntil(() => flight.props.memory.nav.integrityFlag, {timeout: 200, description: 'the flag'});
        expect(flight.t - t0).toBeGreaterThan(120);
        expect(flight.t - t0).toBeLessThanOrEqual(122);
        expect(mode(flight)).toBe(NavMode.APR_LEG);
        await flight.fly(1);
        expect(approachMessages(flight)).toEqual([BAD_GEOMETRY_APPROACH, SET_BARO, PRESS_GPS_APR]);
        expect(written(DEFAULT_LVARS.HSI_TF_FLAGS)).toBe(0);

        flight.unit.panel.apprArm();
        expect([mode(flight), flight.nav.xtkScale]).toEqual([NavMode.ARM_LEG, 0.3]);
        await flight.fly(1);
        expect(mode(flight)).toBe(NavMode.ARM_LEG);
        expect(flight.props.memory.nav.integrityFlag).toBe(false);
        expect(approachMessages(flight)).toEqual([SET_BARO]);
        expect(written(DEFAULT_LVARS.HSI_TF_FLAGS)).toBe(1);
        expect(lamps()).toEqual([1, 0]);
    });
});

describe('the airspace alert in ARM (3-71)', () => {
    it('a restricted area ahead lists Airspace Alert en route, not in ARM, and again once the switch disarms', async () => {
        const world = approachWorld();
        const final = courseDeg(world.mk, world.rw01l);
        const start = pointFrom(world.mk, final + 180, 15);
        // 8 to 12 NM ahead of the start on the final, 1 NM to each side, 1000 to 8000 ft; the aircraft flies at 3000 ft
        const near = pointFrom(start, final, 8);
        const far = pointFrom(start, final, 12);
        const corner = (p: LatLon, side: number): [number, number] => {
            const c = pointFrom(p, final + side, 1);
            return [c.lat, c.lon];
        };
        const area = airspace('RESTRICTED R-1', BoundaryType.Restricted, [corner(near, -90), corner(near, 90), corner(far, 90), corner(far, -90)], {minFt: 1000, maxFt: 8000});
        const m = await mkeFlight(15, [area]);
        const {flight} = m;

        await flight.flyUntil(() => airspaceAlerts(flight).length > 0, {timeout: 60, description: 'Airspace Alert en route'});
        expect(mode(flight)).toBe(NavMode.ENR_LEG);

        await loadMke(m);
        expect(mode(flight)).toBe(NavMode.ARM_LEG);
        expect(airspaceAlerts(flight)).toEqual([]);
        flight.monitor('no Airspace Alert in ARM', f => mode(f) !== NavMode.ARM_LEG || airspaceAlerts(f).length === 0 || 'listed in ARM');
        await flight.fly(60);
        expect(mode(flight)).toBe(NavMode.ARM_LEG);
        expect(airspaceAlerts(flight)).toEqual([]);

        flight.unit.panel.apprArm();
        const took = await flight.flyUntil(() => airspaceAlerts(flight).length > 0, {timeout: 60, description: 'Airspace Alert after the disarm'});
        expect(mode(flight)).toBe(NavMode.ENR_LEG);
        expect(took).toBeLessThan(30);
    });
});
