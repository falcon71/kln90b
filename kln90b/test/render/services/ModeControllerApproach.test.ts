import {describe, expect, it, vi} from 'vitest';
import {AirportFacility, Facility, FixTypeFlags} from '@microsoft/msfs-sdk';
import {KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {pointFrom} from '@klncore/testing/flight/geo';
import {airport, intersection} from '@klncore/testing/navdata/builders';
import {approach, Leg, withProcedures} from '@klncore/testing/navdata/procedures';
import {bootUnit, HeadlessUnit, moveAircraft, settle, untilCalcTick} from '../../harness/boot';
import {approachWorld} from '../../harness/fixtures';
import {APR_ARM_SWITCH, panelXml} from '../../harness/panelXml';
import {savedFlightplan} from '../../harness/storage';
import {Screen} from '../../harness/render/screen';
import {activeIdent, fplIdents, messageLines} from '../../harness/readers';
import {NavMode} from '../../../src/data/VolatileMemory';

// The world is approachWorld(): an RNAV approach to KPRC from the north with the FAF FAFAA 5 NM and a step-down fix
// SDFAA 2.5 NM north of the MAP MAPAA (at the airport), the final course 180, and the plan ENRAA (60 NM north), KPRC.
// The step-down fix lets "no re-activation past the FAF" bite.

/** Boots `nm` NM north of KPRC and loads the approach from APT 8 */
async function approachLoaded(nm: number, extra: Facility[] = []) {
    const w = approachWorld();
    const unit = await bootUnit({
        facilities: [...w.facilities, ...extra], position: w.north(nm),
        panelXml: panelXml(APR_ARM_SWITCH),
        storage: {...savedFlightplan(0, [w.enraa, w.kprc]), turnAnticipation: false},
    });
    await settle(unit);
    await unit.panel.loadProcedure('APT 8');
    return {w, unit};
}

const nav = (unit: HeadlessUnit) => unit.props.memory.navPage;
/** The scale after `seconds` more seconds of clock */
async function scaleAfter(unit: HeadlessUnit, seconds: number): Promise<number> {
    await vi.advanceTimersByTimeAsync(seconds * 1000);
    return nav(unit).xtkScale;
}

/**
 * The scale is where a change from `from` to `to` in `duration` seconds is less than a second after its start. A change moves ten times a second
 * (the design of 2026-12-29, 4.2, #643) and starts with a calculation, up to a display tick or the wait of the test before the scale is read.
 * Until #643 it moved once a calculation, so that the test read `from` itself
 */
function expectJustStarted(unit: HeadlessUnit, from: number, to: number, duration: number): void {
    const progress = (nav(unit).xtkScale - from) / (to - from) * duration;
    expect(progress).toBeGreaterThan(-0.001);
    expect(progress).toBeLessThan(1);
}

/**
 * The ramp of the design of 2026-12-29 (docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md, 5.2; the KLN 89 trainer,
 * 2026-12-29), from the moment the mode changed on: no jump, half of the way in 15 s and the step after 30 s, where it stays. Before it, the
 * scale jumped to 1 or 5 at every way out of ARM and ACTV
 */
async function expectRamp(unit: HeadlessUnit, from: number, to: number): Promise<void> {
    expectJustStarted(unit, from, to, 30);
    const start = nav(unit).xtkScale;
    expect(await scaleAfter(unit, 15)).toBeCloseTo(start + (to - from) / 2, 3);
    expect(await scaleAfter(unit, 14)).not.toBe(to);
    expect(await scaleAfter(unit, 1)).toBe(to);
    expect(await scaleAfter(unit, 5)).toBe(to);
}

/**
 * The scale that approach active was entered with: it goes from there in a straight line of 5 s to `to`. Read over 4 s from the present on, which
 * is less than a second into the line (#643, as expectJustStarted)
 */
async function lineOfFiveSeconds(unit: HeadlessUnit, to: number): Promise<number> {
    const start = nav(unit).xtkScale;
    const after2 = await scaleAfter(unit, 2);
    const perSecond = (start - after2) / 2;
    expect(await scaleAfter(unit, 2)).toBeCloseTo(after2 - 2 * perSecond, 6);
    const entry = to + 5 * perSecond;
    expect(entry - start).toBeGreaterThan(-0.001);
    expect(entry - start).toBeLessThan(perSecond);
    return entry;
}

/**
 * ACTV left for one calculation 1.5 NM before the FAF, from the scale 0.825 of its law: up to a second of the ramp to 1 (0.831), then in 5 s to
 * the value the law has 5 s later at 120 kt (0.767). No jump to 1. The aircraft stands here, so the law then gives its 0.825 again
 */
async function expectBackToTheLaw(unit: HeadlessUnit): Promise<void> {
    const entry = await lineOfFiveSeconds(unit, 0.7667);
    expect(entry).toBeGreaterThan(0.8245);
    expect(entry).toBeLessThan(0.8313);
    expect(await scaleAfter(unit, 1)).toBeCloseTo(0.825, 3);
}

/** Runs the clock in display ticks until the mode is there, so that the calculation that set it was the last one */
async function untilMode(unit: HeadlessUnit, mode: NavMode): Promise<void> {
    for (let i = 0; nav(unit).navmode !== mode; i++) {
        if (i >= 12) throw new Error(`untilMode: the mode is still ${nav(unit).navmode}`);
        await vi.advanceTimersByTimeAsync(250);
    }
}

/** Deletes the approach on FPL 0 the way a pilot does, up to the ENT, whose change of the mode comes with the next calculation */
async function deleteApproach(unit: HeadlessUnit): Promise<void> {
    await unit.panel.selectPage('L', 'FPL 0');
    await unit.panel.cursor('L');
    await unit.panel.cursorTo('L', 'CHANGE APR?');
    await unit.panel.clr();
    expect(unit.panel.focused('L').text.trim()).toBe('DELETE APR?');
    unit.send('KLN90B_ENT_Push');
}

/**
 * 2.5 NM before the FAF (7.5 NM north of KPRC), FAFAA active, armed, the arming ramp finished. At rest the GPS track
 * is 0, away from the FAF, so the unit stays armed until it moves.
 */
async function armedBeforeFaf() {
    const {w, unit} = await approachLoaded(7.5);
    expect(await scaleAfter(unit, 31)).toBe(1);
    expect(activeIdent(unit)).toBe('FAFAA');
    expect(nav(unit).navmode).toBe(NavMode.ARM_LEG);
    return {w, unit};
}

/** Moves on the final course to `nm` NM north of KPRC, and runs one calculation tick more */
async function flyTo(w: ReturnType<typeof approachWorld>, unit: HeadlessUnit, nm: number) {
    await moveAircraft(unit, w.north(nm), {groundspeedKt: 120, trackTrue: 180});
    await vi.advanceTimersByTimeAsync(1000);
}

describe('approach arm and the CDI scale ramp to 1 NM (6-1, 6-3)', () => {
    // The sibling: beyond 30 NM the loaded approach leaves the unit in ENR at +-5
    it('stays in ENR at +-5 with the approach loaded 40 NM from the airport (6-3)', async () => {
        const {unit} = await approachLoaded(40);

        expect(nav(unit).navmode).toBe(NavMode.ENR_LEG);
        expect(await scaleAfter(unit, 10)).toBe(5);
        expect(nav(unit).navmode).toBe(NavMode.ENR_LEG);
    });

    // 6-1, 6-3 (step 2), Installation Manual AFMS (B-14, B-15): within 30 NM of the airport with an approach loaded the unit
    // arms by itself, and the scale changes from +-5 to +-1 over the next 30 seconds
    it('arms at 30 NM and ramps the scale from 5 to 1 over 30 s (6-3)', async () => {
        const {w, unit} = await approachLoaded(40);

        await moveAircraft(unit, w.north(31), {groundspeedKt: 120});
        expect(nav(unit).navmode).toBe(NavMode.ENR_LEG); // Still outside 30 NM
        expect(nav(unit).xtkScale).toBe(5);

        await moveAircraft(unit, w.north(29), {groundspeedKt: 120});
        expect(nav(unit).navmode).toBe(NavMode.ARM_LEG);
        expectJustStarted(unit, 5, 1, 30); // The tick that arms leaves the scale, and the ramp starts there

        const mid = await scaleAfter(unit, 15);
        expect(mid).toBeGreaterThan(1.5); // A ramp, not a jump
        expect(mid).toBeLessThan(4.5);
        expect(await scaleAfter(unit, 10)).toBeGreaterThan(1); // 25 s: not done yet, so not a faster ramp
        expect(await scaleAfter(unit, 6)).toBe(1); // 31 s: done, one calculation tick of slack
        expect(await scaleAfter(unit, 10)).toBe(1); // and it stays
        expect(nav(unit).navmode).toBe(NavMode.ARM_LEG);
    });

    // 6-1: armed with the switch beyond 30 NM, the unit keeps the scale until the aircraft reaches 30 NM
    it('armed by the switch at 40 NM, keeps +-5 until 30 NM, then ramps to 1 (6-1)', async () => {
        const {w, unit} = await approachLoaded(40);
        await vi.advanceTimersByTimeAsync(6000);
        await unit.panel.press('KLN90B_ApprArm_Push');

        expect(await scaleAfter(unit, 20)).toBe(5);
        expect(nav(unit).navmode).toBe(NavMode.ARM_LEG);

        await moveAircraft(unit, w.north(29), {groundspeedKt: 120});
        const mid = await scaleAfter(unit, 15);
        expect(mid).toBeGreaterThan(1.5);
        expect(mid).toBeLessThan(4.5);
        expect(await scaleAfter(unit, 16)).toBe(1);
    });

    // A NAV flag changes neither the scale nor its step (#159), and a ramp runs on behind it (the design of 2026-12-29, 5.6)
    it('the arming ramp runs on while the GPS is lost, and after it', async () => {
        const {unit} = await approachLoaded(20);
        const before = await scaleAfter(unit, 1);
        expect(before).toBeGreaterThan(4); // Precondition: early in the ramp

        unit.props.sensors.in.gps.reset();

        const during = await scaleAfter(unit, 5);
        expect(unit.props.sensors.in.gps.isValid()).toBe(false);
        expect(nav(unit).xtkToActive).toBeNull(); // The navigation is flagged
        expect(nav(unit).navmode).toBe(NavMode.ARM_LEG);
        expect(during).toBeCloseTo(before - 5 * 4 / 30, 3);
        const after = await scaleAfter(unit, 15);
        expect(unit.props.sensors.in.gps.isValid()).toBe(true);
        expect(after).toBeCloseTo(before - 20 * 4 / 30, 3);
        expect(await scaleAfter(unit, 11)).toBe(1);
    });

    // The KLN 89 trainer, 2026-12-29: armed beyond 30 NM again the scale goes back to +-5. That the mode stays ARM is ours (#700)
    it('ramps back to +-5 when the aircraft leaves the 30 NM, still armed', async () => {
        const {w, unit} = await approachLoaded(20);
        expect(await scaleAfter(unit, 31)).toBe(1);

        await moveAircraft(unit, w.north(31), {groundspeedKt: 120});

        await expectRamp(unit, 1, 5);
        expect(nav(unit).navmode).toBe(NavMode.ARM_LEG);
    });

    // 6-7: deleting the approach while armed returns the unit to ENR and the scale to +-5, over 30 s
    it('returns to ENR and ramps to +-5 when the approach is deleted (6-7)', async () => {
        const {unit} = await approachLoaded(20);
        expect(await scaleAfter(unit, 31)).toBe(1);
        expect(nav(unit).navmode).toBe(NavMode.ARM_LEG);

        await deleteApproach(unit);
        await untilMode(unit, NavMode.ENR_LEG);

        expect(fplIdents(unit)).toEqual(['ENRAA', 'KPRC']);
        await expectRamp(unit, 1, 5);
        expect(nav(unit).navmode).toBe(NavMode.ENR_LEG);
    });
});

describe('GPS APR switch while armed', () => {
    // 6-1: pressing the switch while armed disarms the approach: ENR and +-5, also inside 30 NM; the scale takes 30 s
    it('goes to ENR on the press while armed and ramps to +-5 (6-1)', async () => {
        const {unit} = await approachLoaded(20);
        expect(await scaleAfter(unit, 31)).toBe(1);
        expect(nav(unit).navmode).toBe(NavMode.ARM_LEG);

        unit.send('KLN90B_ApprArm_Push');

        expect(nav(unit).navmode).toBe(NavMode.ENR_LEG);
        await expectRamp(unit, 1, 5);
        expect(nav(unit).navmode).toBe(NavMode.ENR_LEG);
    });

    // The KLN 89 trainer, 2026-12-29: 0.3 chosen in arm is the pilot's choice and stays
    it('keeps +-0.3 chosen in ARM on the press', async () => {
        const {unit} = await approachLoaded(20);
        expect(await scaleAfter(unit, 31)).toBe(1);
        nav(unit).cdiScale.click(true); // One step tighter

        unit.send('KLN90B_ApprArm_Push');

        expect(nav(unit).navmode).toBe(NavMode.ENR_LEG);
        expect(nav(unit).xtkScale).toBe(0.3);
        expect(await scaleAfter(unit, 15)).toBe(0.3);
        expect(await scaleAfter(unit, 16)).toBe(0.3);
    });

    // A change during a ramp starts a new one of 30 s from the scale in use
    it('turns the arming ramp around on the press, from the scale it has reached', async () => {
        const {unit} = await approachLoaded(20);
        expect(await scaleAfter(unit, 31)).toBe(1);
        unit.send('KLN90B_ApprArm_Push');
        expect(await scaleAfter(unit, 15)).toBeCloseTo(3, 3);

        unit.send('KLN90B_ApprArm_Push');

        expect(nav(unit).navmode).toBe(NavMode.ARM_LEG);
        await expectRamp(unit, 3, 1);
    });

    // 6-1: the press disarms in OBS too, also inside 30 NM
    it('goes to ENR-OBS on the press while armed in OBS and stays there (6-1)', async () => {
        const {unit} = await approachLoaded(20);
        expect(await scaleAfter(unit, 31)).toBe(1);
        await unit.panel.obsMode();
        expect(nav(unit).navmode).toBe(NavMode.ARM_OBS);

        unit.send('KLN90B_ApprArm_Push');

        expect(nav(unit).navmode).toBe(NavMode.ENR_OBS);
        await expectRamp(unit, 1, 5);
        expect(nav(unit).navmode).toBe(NavMode.ENR_OBS);
    });

    // 6-1: a second press arms again; 6-1, 6-3: armed inside 30 NM, the scale changes from 5 to 1 over the next 30 s
    it('arms again at the second press inside 30 NM and ramps the scale to 1 over 30 s (6-1, 6-3)', async () => {
        const {unit} = await approachLoaded(20);
        expect(await scaleAfter(unit, 31)).toBe(1);
        await unit.panel.press('KLN90B_ApprArm_Push');
        expect(await scaleAfter(unit, 31)).toBe(5); // The ramp out of ARM done (expectRamp)
        expect(nav(unit).navmode).toBe(NavMode.ENR_LEG);

        unit.send('KLN90B_ApprArm_Push');
        expect(nav(unit).navmode).toBe(NavMode.ARM_LEG);
        await expectRamp(unit, 5, 1);
    });

    // 6-1: the second press arms again in OBS too; 6-1, 6-3: armed inside 30 NM, the scale changes from 5 to 1 over the next 30 s
    it('arms again at the second press in OBS inside 30 NM and ramps the scale to 1 over 30 s (6-1, 6-3)', async () => {
        const {unit} = await approachLoaded(20);
        expect(await scaleAfter(unit, 31)).toBe(1);
        await unit.panel.obsMode();
        expect(nav(unit).navmode).toBe(NavMode.ARM_OBS);
        await unit.panel.press('KLN90B_ApprArm_Push');
        expect(await scaleAfter(unit, 31)).toBe(5); // The ramp out of ARM done (expectRamp)
        expect(nav(unit).navmode).toBe(NavMode.ENR_OBS);

        unit.send('KLN90B_ApprArm_Push');
        expect(nav(unit).navmode).toBe(NavMode.ARM_OBS);
        await expectRamp(unit, 5, 1);
    });

    // B-1: with the approach disarmed, the unit reminds the pilot 3 NM before the FAF. The FAF FAFAA is 5 NM north of
    // KPRC, so 7.9 NM north is 2.9 NM before it
    it('shows ARM GPS APPROACH before the FAF with the approach disarmed (B-1)', async () => {
        const {w, unit} = await approachLoaded(20);
        await unit.panel.press('KLN90B_ApprArm_Push');
        await vi.advanceTimersByTimeAsync(2000);
        expect(nav(unit).navmode).toBe(NavMode.ENR_LEG);

        await moveAircraft(unit, w.north(7.9), {groundspeedKt: 120, trackTrue: 180});
        await vi.advanceTimersByTimeAsync(2000);

        expect(activeIdent(unit)).toBe('FAFAA');
        expect(nav(unit).navmode).toBe(NavMode.ENR_LEG);
        expect(messageLines(unit)).toContainEqual(['ARM GPS APPROACH']);
    });

    // B-1 gives the reminder by the distance to the FAF (3 NM), which a unit without a position does not know. With the
    // GPS lost (NAV flag) the distance is null, which must not count as inside the 3 NM (#417). The unit sequences onto
    // FAFAA at 7.9 NM north (the test above) and flies back to 20 NM north, where the reminder has gone, before the GPS
    // loses its solution
    it('does not show ARM GPS APPROACH without a position, 15 NM before the FAF (B-1)', async () => {
        const {w, unit} = await approachLoaded(20);
        await unit.panel.press('KLN90B_ApprArm_Push');
        await vi.advanceTimersByTimeAsync(2000);
        await moveAircraft(unit, w.north(7.9), {groundspeedKt: 120, trackTrue: 180});
        await vi.advanceTimersByTimeAsync(2000);
        await moveAircraft(unit, w.north(20), {groundspeedKt: 120, trackTrue: 180});
        await vi.advanceTimersByTimeAsync(3000);
        expect(activeIdent(unit)).toBe('FAFAA'); // Precondition: the FAF is active
        expect(nav(unit).navmode).toBe(NavMode.ENR_LEG); // Precondition: disarmed
        expect(messageLines(unit)).not.toContainEqual(['ARM GPS APPROACH']); // Precondition: 15 NM out, no reminder

        unit.props.sensors.in.gps.reset();
        await vi.advanceTimersByTimeAsync(2000);

        expect(unit.props.sensors.in.gps.isValid()).toBe(false); // Precondition: no position
        expect(nav(unit).distToActive).toBeNull(); // Precondition: NavCalculator flagged the distance
        expect(messageLines(unit)).not.toContainEqual(['ARM GPS APPROACH']);
    });
});

describe('approach active and the CDI scale ramp to 0.3 NM (6-3, 6-11)', () => {
    // 6-3 (steps 4 and 5), 6-11, Installation Manual AFMS (B-15): at 2 NM from the FAF the unit goes ACTV and the scale
    // changes from +-1 to +-0.3 over the 2 NM to the FAF; at the FAF it is +-0.3 and stays there
    it('ramps the scale from 1 at 2 NM to 0.3 at the FAF, and keeps 0.3 to the MAP (6-3)', async () => {
        const {w, unit} = await armedBeforeFaf();

        await flyTo(w, unit, 5 + 2.3); // Inbound, but outside 2 NM: still armed at +-1
        expect(nav(unit).navmode).toBe(NavMode.ARM_LEG);
        expect(nav(unit).xtkScale).toBe(1);

        await flyTo(w, unit, 5 + 1.95);
        expect(nav(unit).navmode).toBe(NavMode.APR_LEG);
        expect(nav(unit).xtkScale).toBeGreaterThan(0.9);
        expect(nav(unit).xtkScale).toBeLessThanOrEqual(1);
        // The first 5 s are a line to the law, 0.30 plus 0.35 for each NM to the FAF (the KLN 89 trainer, 2026-12-29)
        expect(await scaleAfter(unit, 5)).toBeCloseTo(0.3 + 0.35 * 1.95, 2);

        await flyTo(w, unit, 5 + 1);
        expect(nav(unit).xtkScale).toBeCloseTo(0.65, 2);

        await flyTo(w, unit, 5 + 0.1);
        expect(nav(unit).xtkScale).toBeCloseTo(0.335, 2);

        await flyTo(w, unit, 4); // 1 NM past the FAF: the step-down fix is active
        expect(activeIdent(unit)).toBe('SDFAA');
        expect(nav(unit).navmode).toBe(NavMode.APR_LEG);
        expect(nav(unit).xtkScale).toBe(0.3);

        await flyTo(w, unit, 0.5); // 0.5 NM before the MAP
        expect(activeIdent(unit)).toBe('MAPAA');
        expect(await scaleAfter(unit, 5)).toBe(0.3);
        expect(nav(unit).navmode).toBe(NavMode.APR_LEG);

        // 6-3 (step 6), 6-7: no sequencing past the MAP, and the approach stays active
        await flyTo(w, unit, -0.5);
        expect(activeIdent(unit)).toBe('MAPAA');
        expect(await scaleAfter(unit, 5)).toBe(0.3);
        expect(nav(unit).navmode).toBe(NavMode.APR_LEG);
    });

    /** A Direct To entered by hand up to the ENT that approves it, sent without moving the clock */
    async function directToWithoutWait(unit: HeadlessUnit, ident: string): Promise<void> {
        await unit.panel.dct();
        await unit.panel.enterIdent('L', ident);
        await unit.panel.ent();
        unit.send('KLN90B_ENT_Push');
    }

    /** 1 NM past the FAF with the step-down fix active, approach active, the 5 s of the activation over */
    async function activePastFaf() {
        const {w, unit} = await armedBeforeFaf();
        await flyTo(w, unit, 5 + 1.95);
        await flyTo(w, unit, 4);
        expect(activeIdent(unit)).toBe('SDFAA');
        expect(await scaleAfter(unit, 5)).toBe(0.3);
        expect(nav(unit).navmode).toBe(NavMode.APR_LEG);
        return {w, unit};
    }

    // 6-1, 6-3 (step 5), Installation Manual AFMS (B-13): the GPS APR switch cancels ACTV to ARM; past the FAF the unit does
    // not return to ACTV without flying back to the FAF, here not even within 2 NM of the next fix, heading toward it
    it('goes back to ARM on the GPS APR switch past the FAF, ramps to +-1 and stays there (6-1)', async () => {
        const {w, unit} = await activePastFaf();

        unit.send('KLN90B_ApprArm_Push');
        expect(nav(unit).navmode).toBe(NavMode.ARM_LEG);
        await expectRamp(unit, 0.3, 1);

        await flyTo(w, unit, 3); // 0.5 NM before SDFAA
        expect(activeIdent(unit)).toBe('SDFAA');
        expect(await scaleAfter(unit, 5)).toBe(1);
        expect(nav(unit).navmode).toBe(NavMode.ARM_LEG);
    });

    // 3-29, 6-3 (step 5): a direct-to to the active MAP (recentering the D-bar) cancels ACTV to ARM
    it('goes back to ARM on a direct-to to the MAP and ramps to +-1 (3-29)', async () => {
        const {unit} = await activePastFaf();

        await directToWithoutWait(unit, 'MAPAA');

        expect(nav(unit).activeWaypoint.isDctNavigation()).toBe(true);
        expect(activeIdent(unit)).toBe('MAPAA');
        expect(nav(unit).navmode).toBe(NavMode.ARM_LEG);
        await expectRamp(unit, 0.3, 1);
        expect(nav(unit).navmode).toBe(NavMode.ARM_LEG);
    });

    // 6-3 (step 5), 5-32: OBS cancels ACTV past the FAF too
    it('goes to ARM in OBS past the FAF and ramps to +-1 (6-3, 5-32)', async () => {
        const {unit} = await activePastFaf();
        await unit.panel.selectPage('L', 'MOD 2');

        unit.send('KLN90B_ENT_Push');

        expect(nav(unit).navmode).toBe(NavMode.ARM_OBS);
        await expectRamp(unit, 0.3, 1);
        expect(nav(unit).navmode).toBe(NavMode.ARM_OBS);
    });

    // 6-7: without the approach there is no ACTV
    it('returns to ENR and ramps to +-5 when the approach is deleted in ACTV (6-7)', async () => {
        const {unit} = await activePastFaf();

        await deleteApproach(unit);
        await untilMode(unit, NavMode.ENR_LEG);

        expect(fplIdents(unit)).toEqual(['ENRAA', 'KPRC']);
        await expectRamp(unit, 0.3, 5);
    });

    // A power-on starts at 5 NM (#159, the KLN 89 trainer, 2026-12-29). Read before its first calculation, which arms the approach again
    it('is at +-5 and settled after a power cycle of 10 s in ACTV', async () => {
        const {w, unit} = await armedBeforeFaf();
        await flyTo(w, unit, 5 + 1.5);
        expect(nav(unit).navmode).toBe(NavMode.APR_LEG);
        expect(nav(unit).xtkScale).toBeLessThan(1);
        expect(nav(unit).approachActiveLeg).not.toBeNull();

        await unit.panel.powerCycle({offSeconds: 10});

        expect(nav(unit).navmode).toBe(NavMode.ENR_LEG);
        expect(nav(unit).xtkScale).toBe(5);
        expect(nav(unit).cdiScale.settled).toBe(true);
        expect(nav(unit).approachActiveLeg).toBeNull(); // #670
    });

    // 6-1: 1.5 NM before the FAF, heading toward it, the press cancels ACTV to ARM at +-1. What follows, the return to
    // ACTV at the next calculation tick, is held by the characterization at the end of the file (#162)
    it('goes to ARM at the GPS APR press 1.5 NM before the FAF, the scale not jumping (6-1)', async () => {
        const {w, unit} = await armedBeforeFaf();
        await flyTo(w, unit, 5 + 1.5);
        expect(nav(unit).navmode).toBe(NavMode.APR_LEG);
        expect(await scaleAfter(unit, 5)).toBeCloseTo(0.825, 2); // By the law: 0.30 + 0.35 x 1.5

        // Sent without moving the clock: the state asserted below lasts only until the next calculation tick, which
        // re-activates the approach, so panel.press (250 ms) would make the test depend on the tick phase
        unit.send('KLN90B_ApprArm_Push');

        expect(nav(unit).navmode).toBe(NavMode.ARM_LEG);
        expect(nav(unit).xtkScale).toBeCloseTo(0.825, 2); // The ramp to 1 starts here (the design of 2026-12-29, 5.2)
        expect(activeIdent(unit)).toBe('FAFAA');
    });

    // 6-3: the unit goes ACTV only while the aircraft heads toward the FAF. Inside 2 NM but flying away from it the
    // unit stays armed at +-1; turning inbound then activates it. The unit starts inside 2 NM (1.5 NM from the FAF), so
    // that no inbound jump of the harness precedes the outbound track
    it('stays armed at +-1 inside 2 NM of the FAF while flying away from it (6-3)', async () => {
        const {w, unit} = await approachLoaded(5 + 1.5);
        expect(await scaleAfter(unit, 31)).toBe(1);
        expect(activeIdent(unit)).toBe('FAFAA');

        await moveAircraft(unit, w.north(5 + 1.6), {groundspeedKt: 120, trackTrue: 0});
        await vi.advanceTimersByTimeAsync(3000);
        expect(activeIdent(unit)).toBe('FAFAA');
        expect(nav(unit).navmode).toBe(NavMode.ARM_LEG);
        expect(nav(unit).xtkScale).toBe(1);

        await moveAircraft(unit, w.north(5 + 1.5), {groundspeedKt: 120, trackTrue: 180});
        expect(nav(unit).navmode).toBe(NavMode.APR_LEG);
    });

    // 6-3 (step 5): changing to OBS cancels ACTV; 5-32: APR together with OBS is not a valid mode, so the unit is armed
    // in OBS and stays there
    it('goes to ARM in OBS when OBS is selected in ACTV before the FAF, and ramps to +-1 (6-3, 5-32)', async () => {
        const {w, unit} = await armedBeforeFaf();
        await flyTo(w, unit, 5 + 1);
        expect(nav(unit).navmode).toBe(NavMode.APR_LEG);
        await unit.panel.selectPage('L', 'MOD 2');
        const before = await scaleAfter(unit, 5);
        expect(before).toBeCloseTo(0.65, 2); // By the law: 0.30 + 0.35 x 1

        unit.send('KLN90B_ENT_Push');
        expect(nav(unit).navmode).toBe(NavMode.ARM_OBS);
        await expectRamp(unit, before, 1);

        await flyTo(w, unit, 5 + 1);
        expect(await scaleAfter(unit, 3)).toBe(1);
        expect(nav(unit).navmode).toBe(NavMode.ARM_OBS);
        expect(Screen.read().status().mode).toMatch(/^arm:\d\d\d( |$)/);
    });
});

describe('approach arm ramp (characterization)', () => {
    it('ramps linearly, 4/30 a second', async () => {
        const {w, unit} = await approachLoaded(40);
        await moveAircraft(unit, w.north(29), {groundspeedKt: 120});

        expectJustStarted(unit, 5, 1, 30);
        const start = nav(unit).xtkScale;
        expect(await scaleAfter(unit, 15)).toBeCloseTo(start - 15 * 4 / 30, 6);
        expect(await scaleAfter(unit, 14)).toBeCloseTo(start - 29 * 4 / 30, 6);
    });
});

describe('the law of approach active (the KLN 89 trainer, 2026-12-29)', () => {
    // The design of 2026-12-29 (5.3; the KLN 89 trainer, 2026-12-29) replaces the narrowing over the distance left at the activation and the
    // limit at 1 of #163: the scale is 0.30 + 0.35 x the distance to the FAF, wherever the unit activated, and a scale in use that is wider
    // goes there in 5 s
    it('is 0.65 at 1 NM after activating at 1.95 NM, by the distance alone (#163)', async () => {
        const {w, unit} = await approachLoaded(7.5);
        expect(await scaleAfter(unit, 31)).toBe(1);
        for (const nm of [5 + 1.95, 5 + 1]) {
            await moveAircraft(unit, w.north(nm), {groundspeedKt: 120, trackTrue: 180});
            await vi.advanceTimersByTimeAsync(5000);
        }

        expect(nav(unit).xtkScale).toBeCloseTo(0.65, 3);
    });

    // A late switch to LEG at 1 NM and 120 kt: the unit goes ACTV at 1 NM, and the scale goes from 1 in 5 s to what the law gives 5 s
    // later, 0.833 NM before the FAF: 0.592. The aircraft stands here, so the law then gives 0.65 for its 1 NM (#163)
    it('goes from 1 to the law in 5 s after a late switch to LEG at 1 NM (#163)', async () => {
        const {w, unit} = await approachLoaded(7.5);
        expect(await scaleAfter(unit, 31)).toBe(1);
        await moveAircraft(unit, w.north(5 + 2.5), {groundspeedKt: 120, trackTrue: 180});
        unit.env.sim.set('Nav OBS:1', 'degrees', 180); // The final course, so the FAF stays on the TO side
        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(1000);
        expect(nav(unit).navmode).toBe(NavMode.ARM_OBS);
        await moveAircraft(unit, w.north(5 + 1), {groundspeedKt: 120, trackTrue: 180});
        await unit.panel.selectPage('L', 'MOD 1');
        await unit.panel.ent();
        await untilMode(unit, NavMode.APR_LEG);
        expect(await lineOfFiveSeconds(unit, 0.592)).toBeCloseTo(1, 2);
        expect(await scaleAfter(unit, 1)).toBeCloseTo(0.65, 3);
    });

    // Activated at 1.9 NM while the arming ramp is still running, the scale goes on from where it is, above 1: in 5 s to the law's
    // 0.3 + 0.35 x (1.9 - 0.167) = 0.907. The aircraft stands here, so the law then gives 0.965 for its 1.9 NM (#163)
    it('goes from the arming scale to the law in 5 s when activated before the arming ramp has finished (#163)', async () => {
        const {w, unit} = await approachLoaded(5 + 1.9);
        expect(nav(unit).navmode).toBe(NavMode.ARM_LEG); // Precondition: the spies see the activation
        const law = vi.spyOn(nav(unit).cdiScale, 'updateLaw');
        const advance = vi.spyOn(nav(unit).cdiScale, 'advance');
        await moveAircraft(unit, w.north(5 + 1.9), {groundspeedKt: 120, trackTrue: 180});
        await untilMode(unit, NavMode.APR_LEG);
        const scale = nav(unit).xtkScale;
        expect(scale).toBeGreaterThan(4);
        // The line is as old as the fast runs since the first calculation of the law, 0.1 s each (#643), and 50 of them long
        const runs = advance.mock.invocationCallOrder.filter(order => order > law.mock.invocationCallOrder[0]).length;
        expect(runs).toBeLessThan(10);

        expect(await scaleAfter(unit, 4)).toBeCloseTo(0.907 + (scale - 0.907) * (50 - runs - 40) / (50 - runs), 2);
        expect(await scaleAfter(unit, 1)).toBeCloseTo(0.965, 3);
    });

    // Moving back away from the FAF in ACTV the scale grows with the law, also above 1: 0.3 + 0.35 x 3 (the trainer read 1.23 at 2.66 NM; #163)
    it('grows above 1 when the aircraft moves back 3 NM from the FAF in ACTV (#163)', async () => {
        const {w, unit} = await armedBeforeFaf();
        await flyTo(w, unit, 5 + 1.95);
        expect(nav(unit).navmode).toBe(NavMode.APR_LEG);
        await vi.advanceTimersByTimeAsync(5000);

        await moveAircraft(unit, w.north(5 + 3), {groundspeedKt: 120, trackTrue: 0});
        await vi.advanceTimersByTimeAsync(1000);

        expect(nav(unit).navmode).toBe(NavMode.APR_LEG);
        expect(nav(unit).xtkScale).toBeCloseTo(1.35, 3);
    });

    // Case 2 of #163: a Direct To the FAF inside 2 NM in ACTV goes to ARM, and the next calculation tick activates again
    // (characterization, #163)
    it('goes ARM at a Direct To the FAF 1.5 NM before it and ACTV one tick later (characterization, #163)', async () => {
        const {w, unit} = await armedBeforeFaf();
        await flyTo(w, unit, 5 + 1.5);
        expect(await scaleAfter(unit, 5)).toBeCloseTo(0.825, 3);
        expect(nav(unit).navmode).toBe(NavMode.APR_LEG);

        // No wait after the ENT: the state asserted next lasts only until the next calculation tick. The approving ENT
        // follows a calculation tick, so that the next one cannot fall into the ENT's own display tick
        await unit.panel.dct();
        await unit.panel.enterIdent('L', 'FAFAA');
        await unit.panel.ent();
        await untilCalcTick(unit);
        await unit.panel.ent();
        expect(nav(unit).navmode).toBe(NavMode.ARM_LEG);
        expectJustStarted(unit, 0.825, 1, 30);
        await vi.advanceTimersByTimeAsync(1000);

        expect(nav(unit).navmode).toBe(NavMode.APR_LEG);
        await expectBackToTheLaw(unit);
        expect(nav(unit).navmode).toBe(NavMode.APR_LEG);
    });
});

/**
 * FPL 0 full, beginning with the approach: its 5 waypoints, KPRC, 28 more en-route ones and 11 of a STAR, 45 in all, 29 of them
 * en-route
 */
function fillBehindApproach(unit: HeadlessUnit, kprc: AirportFacility): void {
    const fpl0 = unit.props.memory.fplPage.flightplans[0];
    fpl0.deleteLeg(0);
    const star = {type: KLNLegType.STAR, procedure: {displayName: 'ARR1', procedureName: 'ARR1'}, parentFacility: kprc};
    const fix = (ident: string, i: number) => {
        const pos = pointFrom(kprc, 180, 20 + i);
        return intersection(ident + String(i).padStart(2, '0'), pos.lat, pos.lon);
    };
    fpl0.startBatchInsert();
    for (let i = 0; i < 28; i++) {
        fpl0.insertLeg(6 + i, {wpt: fix('ENR', i), type: KLNLegType.USER});
    }
    for (let i = 0; i < 11; i++) {
        fpl0.insertLeg(34 + i, {wpt: fix('STA', i), ...star});
    }
    fpl0.finishBatchInsert();
}

describe('the pilot disarm and a new approach (characterization)', () => {
    // The disarm belongs to the approach that was loaded; the same approach loaded again is a new approach, which arms by
    // itself inside 30 NM (#139); the replace question of #274 is answered with APPROVE?
    it('arms by itself again when the approach is loaded again after the disarm (characterization, #139)', async () => {
        const {unit} = await approachLoaded(20);
        await unit.panel.press('KLN90B_ApprArm_Push');
        await vi.advanceTimersByTimeAsync(3000);
        expect(nav(unit).navmode).toBe(NavMode.ENR_LEG);

        await unit.panel.loadProcedure('APT 8'); // the unit asks before it replaces the approach (#274)
        await unit.panel.cursor('R'); // loadProcedure switched the cursor off, which the page switches on by itself
        await unit.panel.ent(); // APPROVE?
        await vi.advanceTimersByTimeAsync(3000);

        expect(nav(unit).navmode).toBe(NavMode.ARM_LEG);
    });

    // #707: the disarm is remembered by the approach's first waypoint. The room took that one until #740
    it('stays disarmed when an entry makes room in a full FPL 0 that begins with the approach (6-1, #707)', async () => {
        const {w, unit} = await approachLoaded(20);
        await unit.panel.press('KLN90B_ApprArm_Push');
        await unit.panel.selectPage('L', 'NAV 1'); // FPL 0 on the screen would not show the edits made behind it
        fillBehindApproach(unit, w.kprc);
        nav(unit).activeWaypoint.directToFlightplanIndex(w.enraa, 2);
        await vi.advanceTimersByTimeAsync(3000);
        expect([nav(unit).navmode, activeIdent(unit)]).toEqual([NavMode.ENR_LEG, 'FAFAA']); // Precondition

        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'ENR00');
        await unit.panel.inner('L', 1);
        expect(unit.panel.focused('L').text).toBe('CONTINUE?');
        await unit.panel.ent();
        expect(unit.props.memory.fplPage.flightplans[0].getLegs()).toHaveLength(44);
        await vi.advanceTimersByTimeAsync(5000);

        expect(nav(unit).navmode).toBe(NavMode.ENR_LEG);
        unit.send('KLN90B_ApprArm_Push');
        expect(nav(unit).navmode).toBe(NavMode.ARM_LEG);
        expect(unit.errors).toEqual([]);
    });
});

describe('ACTV before the FAF after a cancel (characterization)', () => {
    // The maintainer's ruling on #162: the conditions of the switch still hold before the FAF, so the unit is back in ACTV
    // at the next calculation tick
    it('is back in ACTV one calculation tick after the GPS APR press 1.5 NM before the FAF (characterization, #162)', async () => {
        const {w, unit} = await armedBeforeFaf();
        await flyTo(w, unit, 5 + 1.5);
        expect(await scaleAfter(unit, 5)).toBeCloseTo(0.825, 3);
        expect(nav(unit).navmode).toBe(NavMode.APR_LEG);
        unit.send('KLN90B_ApprArm_Push');
        expect(nav(unit).navmode).toBe(NavMode.ARM_LEG);
        expect(nav(unit).xtkScale).toBeCloseTo(0.825, 3);

        await vi.advanceTimersByTimeAsync(1000);

        expect(nav(unit).navmode).toBe(NavMode.APR_LEG);
        expect(activeIdent(unit)).toBe('FAFAA');
        await expectBackToTheLaw(unit);
        expect(nav(unit).navmode).toBe(NavMode.APR_LEG);
    });
});

describe('another approach loaded over the active one (#670)', () => {
    /** KSUN `nm` NM east of KPRC with an approach from the north like KPRC's: the FAF 5 NM north of the MAP at the airport */
    function otherAirport(nm: number): Facility[] {
        const base = airport('KSUN', 47.0, 8.0);
        const at = pointFrom(base, 90, nm);
        const fix = (ident: string, north: number) => {
            const pos = pointFrom(at, 0, north);
            return intersection(ident, pos.lat, pos.lon);
        };
        const [iaf, faf, map] = [fix('SUNIA', 10), fix('SUNFA', 5), fix('SUNMA', 0)];
        const koth = withProcedures(airport('KSUN', at.lat, at.lon), {
            approaches: [approach({
                type: ApproachType.APPROACH_TYPE_RNAV, runway: '18',
                transitions: [{name: 'SUNIA', legs: [Leg.IF(iaf, FixTypeFlags.IAF)]}],
                final: [Leg.TF(faf, FixTypeFlags.FAF), Leg.TF(map, FixTypeFlags.MAP)],
            })],
        });
        return [koth, iaf, faf, map];
    }

    /** Approach active on KPRC's approach 1.5 NM before the FAF by a Direct To it (6-10), with KSUN `nm` NM east of it */
    async function directToFafBesideKsun(nm: number) {
        const {w, unit} = await approachLoaded(7.5, otherAirport(nm));
        expect(await scaleAfter(unit, 31)).toBe(1);
        await flyTo(w, unit, 5 + 1.5);
        await unit.panel.dct();
        await unit.panel.enterIdent('L', 'FAFAA');
        await unit.panel.ent();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        expect(nav(unit).activeWaypoint.isDctNavigation()).toBe(true);
        expect(nav(unit).activeWaypoint.getActiveFplIdx()).toBeGreaterThanOrEqual(0);
        expect(nav(unit).navmode).toBe(NavMode.APR_LEG); // The control: a Direct To the FAF of the approach in FPL 0 goes active
        return {w, unit};
    }

    // The Direct To stays on FAFAA, which is no longer in FPL 0, and no FAF of the new approach is active (6-10). With the airport behind the
    // approach deleted, its MAP is the last leg, and the unit was back in ACTV for the new approach
    it.each([['with its airport behind it', false], ['with the MAP as the last leg', true]])(
        'stays in ARM with a Direct To on the FAF of the replaced approach, %s', async (_name, deleteAirport) => {
            const {unit} = await directToFafBesideKsun(20);

            await replaceByKsun(unit);
            if (deleteAirport) {
                const fpl0 = unit.props.memory.fplPage.flightplans[0];
                fpl0.deleteLeg(fpl0.getLegs().length - 1);
            }

            expect(activeIdent(unit)).toBe('FAFAA');
            expect(nav(unit).activeWaypoint.getActiveFplIdx()).toBe(-1);
            for (let i = 0; i < 10; i++) {
                await vi.advanceTimersByTimeAsync(1000);
                expect(nav(unit).navmode, `calculation ${i + 1}`).toBe(NavMode.ARM_LEG);
            }
        });

    // B-1: the reminder asks for the FAF, which the Direct To still points at after the load
    it('does not show ARM GPS APPROACH for the FAF of the replaced approach', async () => {
        const {unit} = await directToFafBesideKsun(60);

        await replaceByKsun(unit);
        await vi.advanceTimersByTimeAsync(2000);

        expect([activeIdent(unit), nav(unit).navmode, nav(unit).activeWaypoint.getActiveFplIdx()]).toEqual(['FAFAA', NavMode.ENR_LEG, -1]);
        expect(nav(unit).distToActive).toBeLessThanOrEqual(3); // The precondition: near enough for the reminder
        expect(messageLines(unit)).not.toContainEqual(['ARM GPS APPROACH']);
    });

    it('shows ARM GPS APPROACH with the Direct To on the FAF that is in FPL 0', async () => {
        const {unit} = await directToFafBesideKsun(60);

        unit.send('KLN90B_ApprArm_Push'); // To ARM
        unit.send('KLN90B_ApprArm_Push'); // Disarmed
        await vi.advanceTimersByTimeAsync(2000);

        expect([nav(unit).navmode, nav(unit).activeWaypoint.isDctNavigation()]).toEqual([NavMode.ENR_LEG, true]);
        expect(messageLines(unit)).toContainEqual(['ARM GPS APPROACH']);
    });

    /** Approach active on KPRC's approach at +-0.3, 1 NM past the FAF, with KSUN `nm` NM east of it */
    async function activeBesideKsun(nm: number) {
        const {w, unit} = await approachLoaded(7.5, otherAirport(nm));
        expect(await scaleAfter(unit, 31)).toBe(1);
        await flyTo(w, unit, 5 + 1.95);
        await flyTo(w, unit, 4);
        expect(await scaleAfter(unit, 5)).toBe(0.3);
        expect(nav(unit).navmode).toBe(NavMode.APR_LEG);
        return {w, unit};
    }

    /** Loads KSUN's approach from APT 8 over KPRC's, up to the calculation that leaves approach active */
    async function replaceByKsun(unit: HeadlessUnit): Promise<void> {
        await unit.panel.loadProcedure('APT 8', {ident: 'KSUN'}); // The unit asks before it replaces the approach (#274)
        await unit.panel.cursor('R');
        expect(nav(unit).navmode).toBe(NavMode.APR_LEG);
        unit.send('KLN90B_ENT_Push'); // APPROVE?
        await untilMode(unit, NavMode.ENR_LEG);
        expect(fplIdents(unit)).toEqual(['ENRAA', 'KPRC', 'SUNIA', 'SUNFA', 'SUNMA', 'KSUN']);
    }

    // The design of 2026-12-29, section 6 (the KLN 89 trainer, 2026-12-29): en route for one calculation, the scale on its way to 5, then
    // armed again and on its way to 1
    it('goes to ENR for one calculation and then to ARM, the scale to 1, within 30 NM of the new airport', async () => {
        const {unit} = await activeBesideKsun(20);

        await replaceByKsun(unit);

        expectJustStarted(unit, 0.3, 5, 30); // No jump
        await vi.advanceTimersByTimeAsync(1000);
        expect(nav(unit).navmode).toBe(NavMode.ARM_LEG);
        const armedAt = 0.3 + (5 - 0.3) / 30; // One second of the ramp to 5
        await expectRamp(unit, armedAt, 1);
        expect(nav(unit).navmode).toBe(NavMode.ARM_LEG);
    });

    it('stays in ENR and ramps to +-5 when the new airport is 60 NM away', async () => {
        const {unit} = await activeBesideKsun(60);

        await replaceByKsun(unit);

        await expectRamp(unit, 0.3, 5);
        expect(nav(unit).navmode).toBe(NavMode.ENR_LEG);
    });

    // The approach is the same one: it only moves down in the plan
    it('stays active when an en route waypoint is inserted in front of the approach', async () => {
        const {w, unit} = await activeBesideKsun(20);
        const fpl0 = unit.props.memory.fplPage.flightplans[0];
        const pos = w.north(30);

        fpl0.insertLeg(1, {wpt: intersection('ENRBB', pos.lat, pos.lon), type: KLNLegType.USER});
        await vi.advanceTimersByTimeAsync(3000);

        expect(fplIdents(unit).slice(0, 3)).toEqual(['ENRAA', 'ENRBB', 'IAFAA']);
        expect(nav(unit).navmode).toBe(NavMode.APR_LEG);
        expect(nav(unit).xtkScale).toBe(0.3);
    });

    // The room takes the first en-route waypoint, here the airport, and the approach in front of it stays whole (#740)
    it('stays active and whole when an entry makes room in a full FPL 0 that begins with the approach (#740)', async () => {
        const {w, unit} = await activeBesideKsun(20);
        const fpl0 = unit.props.memory.fplPage.flightplans[0];
        await unit.panel.selectPage('L', 'NAV 1'); // FPL 0 on the screen would not show the edits made behind it
        fillBehindApproach(unit, w.kprc);
        await vi.advanceTimersByTimeAsync(1000);
        expect([nav(unit).navmode, activeIdent(unit), fpl0.getLegs().length]).toEqual([NavMode.APR_LEG, 'SDFAA', 45]);

        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'ENR00');
        await unit.panel.inner('L', 1);
        expect(unit.panel.focused('L').text).toBe('CONTINUE?');
        await unit.panel.ent();
        expect(fplIdents(unit).slice(0, 6)).toEqual(['IAFAA', 'IFAAA', 'FAFAA', 'SDFAA', 'MAPAA', 'ENR00']); // KPRC is gone
        for (let i = 0; i < 12; i++) {
            await vi.advanceTimersByTimeAsync(250);
            expect(nav(unit).navmode, `display tick ${i + 1}`).toBe(NavMode.APR_LEG);
        }

        expect(nav(unit).xtkScale).toBe(0.3);
        expect(unit.errors).toEqual([]);
    });
});
