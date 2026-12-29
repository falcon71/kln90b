import {afterEach, describe, expect, it, vi} from 'vitest';
import {establishOnCourse} from '@klncore/testing/nav/onCourse';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {FROM, NavMode, TO} from '@klncore/data/NavState';
import {HeadlessUnit} from '../../harness/boot';
import {flashLooks, HOME, loseFix, powerCycleToFrame, poweredUnit} from '../../harness/pages';
import {showPage} from '../../harness/waypointPages';
import {PageProps} from '../../../src/pages/Page';
import {directTo, temporary, waypointAt} from '../../harness/navigation';
import {setFlightplan} from '../../harness/flightplan';
import {destination, fromTo, Position} from '../../harness/geo';
import {CALC_TICK, moveAircraft, moveUntilCalcTick} from '../../harness/nearest';
import {deviationText} from '../../../src/controls/displays/DeviationIndicator';
import {decodeDeviation} from '../../harness/render/deviation';
import {testDatabase} from '../../harness/navdata';
import {VnavState} from '../../../src/data/Vnav';
import {approachWorld, deleteApproachByPanel, setApproach} from '../../harness/approaches';

afterEach(() => {
    vi.restoreAllMocks();
    coreSimEnv().magvar = () => 0;
});

/*
 * NAV 1 (KLN 89 3-36 to 3-38; the KLN 89 trainer, 2026-12-06, docs/kln89-trainer-data/2026-12-06/report-direct-to.md,
 * sections 5 and 6). The page area's columns are the screen's cells less 7.
 */

const DEGREE = '\u00B0';
const DIRECT_TO = '\u0110';
const ACTIVE_ARROW = '\u25B6';
const BLANK_ROW = ' '.repeat(16);
/** The indicator with nothing active: FLAG over the scale */
const FLAG = deviationText(null, null, 5);

/** The four rows of the page area */
function page(unit: HeadlessUnit): string[] {
    return unit.screen.text().map(row => row.substring(7));
}

function pageMask(mask: string[]): string[] {
    return mask.map(row => row.substring(7));
}

/** The aircraft's position */
function here(props: PageProps): Position {
    return {lat: props.gps.coords.lat, lon: props.gps.coords.lon};
}

/** A bearing in three cells, rounded, computed here and not by the unit */
function bearing3(degrees: number): string {
    return String(Math.round(((degrees % 360) + 360) % 360) % 360).padStart(3, ' ');
}

/**
 * A Direct To from `from` to a user waypoint with the ident at the true bearing and the distance from the aircraft, and
 * two calculation ticks, so that the engine and the page have its values
 */
async function activeAt(unit: HeadlessUnit, props: PageProps, bearingTrue: number, nm: number, ident = 'KHXF',
                        from: Position = here(props)): Promise<Position> {
    const at = destination(here(props), bearingTrue, nm);
    directTo(props, from, waypointAt(ident, at));
    await unit.ticks(2 * CALC_TICK);
    return at;
}

/**
 * A Direct To on a leg due north whose start lies `nm` west of the aircraft (east for a negative value), so that the
 * aircraft is that far right of the course; the engine's cross track distance is checked against it
 */
async function offCourse(unit: HeadlessUnit, props: PageProps, nm: number): Promise<void> {
    const start = destination(here(props), nm >= 0 ? 270 : 90, Math.abs(nm));
    directTo(props, start, waypointAt('OFFC', destination(start, 0, 300)));
    await unit.ticks(2 * CALC_TICK);
    expect(Math.abs(props.memory.nav.xtkToActive! - nm), 'the engine\'s cross track').toBeLessThan(0.002 + Math.abs(nm) * 0.003);
}

describe('NAV 1, line 1 (the trainer, 2026-12-06)', () => {
    it('line 1 shows the Direct To symbol and the ident', async () => {
        const {unit, props} = await poweredUnit();
        expect(page(unit)[0]).toBe(BLANK_ROW);
        await activeAt(unit, props, 352.3, 14.7, 'KHXF');
        expect(page(unit)[0]).toBe(`       ${DIRECT_TO}${ACTIVE_ARROW} KHXF  `);
        await activeAt(unit, props, 352.3, 14.7, 'ADAME');
        expect(page(unit)[0]).toBe(`       ${DIRECT_TO}${ACTIVE_ARROW} ADAME `);
        props.memory.nav.activeWaypoint.cancelDirectTo();
        await unit.ticks(2 * CALC_TICK);
        expect(page(unit)[0]).toBe(BLANK_ROW);
    });

    it('the status column shows the groundspeed on NAV 1, also with nothing active', async () => {
        const {unit, props} = await poweredUnit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 177);
        await unit.ticks(2 * CALC_TICK);
        expect(unit.screen.text()[1].substring(0, 6)).toBe(' 177kt');
        await activeAt(unit, props, 352.3, 14.7);
        expect(unit.screen.text()[1].substring(0, 6)).toBe(' 177kt');
    });
});

/**
 * FPL 0 of three waypoints along a line due north of the aircraft: KBGR 10 NM south, KAUG `toNm` north, KPIH 30 NM
 * beyond KAUG at the true course `turnTo`; the leg KBGR - KAUG active by the activation of FPL 0, and two calculation
 * ticks
 */
async function planLeg(unit: HeadlessUnit, props: PageProps, toNm = 20, turnTo = 90): Promise<void> {
    establishOnCourse(props.memory.nav);
    const start = here(props);
    const kaug = destination(start, 0, toNm);
    setFlightplan(props, 0, [
        waypointAt('KBGR', destination(start, 180, 10)),
        waypointAt('KAUG', kaug),
        waypointAt('KPIH', destination(kaug, turnTo, 30)),
    ]);
    props.memory.nav.activeWaypoint.activateFpl0();
    await unit.ticks(2 * CALC_TICK);
    expect(props.memory.nav.activeWaypoint.isDctNavigation()).toBe(false);
    expect(props.memory.nav.activeWaypoint.getActiveWpt()?.icaoStruct.ident).toBe('KAUG');
}

describe('NAV 1, line 1 with FPL 0 (KLN 89 3-36, figure 3-111; the trainer, 2026-11-25 and 2026-11-29)', () => {
    it('shows the from ident, the leg symbol and the to ident for a plan leg', async () => {
        const {unit, props} = await poweredUnit();
        await planLeg(unit, props);
        //The from ident in cells 1 to 5, cells 6 and 7 blank, the arrow in cell 8 and the to ident from cell 10, as the
        //trainer's screen logs read ` 8T     @ 8S    ` (docs/kln89-trainer-data/2026-10-20/q2b.csv)
        expect(page(unit)[0]).toBe(` KBGR   ${ACTIVE_ARROW} KAUG  `);
        props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
        await unit.ticks(2 * CALC_TICK);
        expect(page(unit)[0]).toBe(` KAUG   ${ACTIVE_ARROW} KPIH  `);
        expect(unit.errors).toEqual([]);
    });

    it('shows the Direct To symbol for a Direct To to a plan waypoint', async () => {
        const {unit, props} = await poweredUnit();
        await planLeg(unit, props);
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(here(props)), 2);
        await unit.ticks(2 * CALC_TICK);
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(2);
        expect(page(unit)[0]).toBe(`       ${DIRECT_TO}${ACTIVE_ARROW} KPIH  `);
        //The cancel returns to the plan's leg, and its from ident
        props.memory.nav.activeWaypoint.cancelDirectTo();
        await unit.ticks(2 * CALC_TICK);
        expect(page(unit)[0]).toBe(` KBGR   ${ACTIVE_ARROW} KAUG  `);
        expect(unit.errors).toEqual([]);
    });

    it('the arrow flashes during the alert before a turn; the from ident and the to ident stay lit', async () => {
        const {unit, props} = await poweredUnit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 180);
        //1.5 NM before a turn of 90 degrees at 180 kt: within the alert, before the turn starts
        await planLeg(unit, props, 1.5);
        expect(props.memory.nav.waypointAlert).toBe(true);
        expect(props.memory.nav.activeWaypoint.getActiveWpt()?.icaoStruct.ident).toBe('KAUG');
        const looks = await flashLooks(unit);
        expect(pageMask(looks.dark)[0]).toBe('........B.......');
        expect(pageMask(looks.lit)[0]).toBe('................');
        expect(page(unit)[0]).toBe(` KBGR   ${ACTIVE_ARROW} KAUG  `);
        expect(unit.errors).toEqual([]);
    });
});

describe('NAV 1, line 1 with an approach waypoint active (design of session 18, section 8.3; the trainer, 2026-12-10, report follow-up A)', () => {
    /**
     * FPL 0 `BAE [UGi UGf RW23m UGh] KUGN` (KUGN NDB 23 by the UG transition), the aircraft halfway from BAE to UG: the
     * leg BAE - UGi is the nearest and active
     */
    async function onApproachLeg(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const world = approachWorld();
        const halfway = destination(world.bae, fromTo(world.bae, world.ug).bearing, fromTo(world.bae, world.ug).nm / 2);
        const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities], position: halfway});
        setFlightplan(props, 0, [world.bae, world.kugn]);
        await setApproach(props, world.kugn, 'NDB 23', 'UG', 1);
        await unit.ticks(2 * CALC_TICK);
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(1);
        return {unit, props};
    }

    it('shows the to ident of a plan leg with its suffix, the from ident of an en route waypoint without', async () => {
        const {unit} = await onApproachLeg();
        //The trainer: the from ident col 8, the arrow col 15, `UGi` col 17 (page cells 1, 8 and 10)
        expect(page(unit)[0]).toBe(` BAE    ${ACTIVE_ARROW} UGi   `);
        expect(unit.errors).toEqual([]);
    });

    it('shows the suffix after the Direct To symbol for a Direct To to an approach waypoint', async () => {
        const {unit, props} = await onApproachLeg();
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(here(props)), 3);
        await unit.ticks(2 * CALC_TICK);
        //The trainer: the Direct To symbol col 14, the arrow col 15, the ident with its suffix col 17
        expect(page(unit)[0]).toBe(`       ${DIRECT_TO}${ACTIVE_ARROW} RW23m `);
    });

    it('shows no suffix once DELETE APPR? has deleted the approach under a Direct To to its FAF, which stays off the plan', async () => {
        const {unit, props} = await onApproachLeg();
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(here(props)), 2);
        await unit.ticks(2 * CALC_TICK);
        expect(page(unit)[0]).toBe(`       ${DIRECT_TO}${ACTIVE_ARROW} UGf   `);
        await deleteApproachByPanel(unit);
        await unit.ticks(2 * CALC_TICK);
        //Core #67 keeps the Direct To off the plan; the suffix names a place in FPL 0's approach (5-8), which is gone (a
        //call of session 18's final review, as ACT row 0 shows a target off the plan; no trainer reading)
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(-1);
        await showPage(unit, 'NAV', 1);
        expect(page(unit)[0]).toBe(`       ${DIRECT_TO}${ACTIVE_ARROW} UG    `);
        expect(unit.errors).toEqual([]);
    });
});

// The rules are those of the design of 2026-12-29 (docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md, 5.4 and 5.5; the
// trainer, 2026-12-29): the field shows the scale in use, and the knob leaves a change and goes back to it (#660). They replace session 19a's
// list of the scales of a mode, whose field showed the step of a ramp (#160)
describe('NAV 1, the CDI scale in the approach modes (4-40, 4-41; #660)', () => {
    /**
     * NAV 1 of a unit with FPL 0 `BAE [UGi UGf RW23m UGh] KUGN`, the aircraft `nm` south of `of`, by default KUGN, the FAF UGf active by a
     * Direct To and a calculation tick for the controller, the cursor on line 2 and line 2 on the CDI scale
     */
    async function scaleUnit(nm: number, of: 'kugn' | 'ug' = 'kugn'): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const world = approachWorld();
        const at = destination(world[of], 180, nm);
        const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities], position: at});
        setFlightplan(props, 0, [world.bae, world.kugn]);
        await setApproach(props, world.kugn, 'NDB 23', 'UG', 1);
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(at), 2);
        await unit.ticks(CALC_TICK);
        unit.panel.crsr();
        unit.panel.clr();
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[1]).toMatch(/^>CDI Scale:/);
        return {unit, props};
    }

    /** ACTV `nm` before the FAF, set by the test (the controller keeps it), at rest, and the 5 s to the law over */
    async function active(nm: number): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const {unit, props} = await scaleUnit(nm, 'ug');
        props.memory.nav.navmode = NavMode.APR_LEG;
        await unit.ticks(7 * CALC_TICK);
        expect(props.memory.nav.navmode).toBe(NavMode.APR_LEG);
        return {unit, props};
    }

    /** ACTV with the leg to the MAP active, past the FAF */
    async function activePastFaf(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const {unit, props} = await active(1.6);
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(here(props)), 3);
        await unit.ticks(CALC_TICK);
        expect(props.memory.nav.navmode).toBe(NavMode.APR_LEG);
        expect([props.memory.nav.xtkScale, props.memory.nav.cdiScale.settled]).toEqual([0.3, true]);
        return {unit, props};
    }

    /** The inner knob's clicks on the CDI scale, line 2 after each */
    async function clicks(unit: HeadlessUnit, steps: (1 | -1)[]): Promise<string[]> {
        const shown: string[] = [];
        for (const step of steps) {
            unit.panel.inner(step);
            await unit.ticks();
            shown.push(page(unit)[1]);
        }
        return shown;
    }

    // Before the design 5.0 was gone once the pilot had left it (#160); the trainer's program allows 5 NM in ARM beyond 30 NM
    it('armed by the switch beyond 30 NM it keeps 5.0, which the knob can choose again', async () => {
        const {unit, props} = await scaleUnit(40);
        unit.panel.apprArm();
        await unit.ticks(CALC_TICK);
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
        expect(page(unit)[1]).toBe('>CDI Scale:5.0nm');
        expect(await clicks(unit, [1, 1, 1, -1, -1])).toEqual([
            '>CDI Scale:1.0nm', '>CDI Scale:.30nm', '>CDI Scale:5.0nm', '>CDI Scale:.30nm', '>CDI Scale:1.0nm',
        ]);
        expect(props.memory.nav.xtkScale).toBe(1);
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
    });

    it('armed within 30 NM it shows the ramp to 1.0, a new value once a second', async () => {
        const {unit, props} = await scaleUnit(20);
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
        const shown: { line: string, ticks: number }[] = [];
        for (let i = 0; i < 6 * CALC_TICK; i++) {
            await unit.ticks();
            const line = page(unit)[1];
            if (shown.length > 0 && shown[shown.length - 1].line === line) {
                shown[shown.length - 1].ticks++;
            } else {
                shown.push({line, ticks: 1});
            }
        }
        const from = shown.findIndex(s => s.line === '>CDI Scale:4.7nm');
        // 2, 3 and 4 s into the ramp of 4 NM in 30 s: 4.73, 4.60, 4.47
        expect(shown.slice(from, from + 3)).toEqual([
            {line: '>CDI Scale:4.7nm', ticks: CALC_TICK}, {line: '>CDI Scale:4.6nm', ticks: CALC_TICK}, {line: '>CDI Scale:4.5nm', ticks: CALC_TICK},
        ]);
    });

    // Once a second, whatever moves the scale between two calculations (5.5)
    it('shows the scale of the last calculation while the scale runs on', async () => {
        const {unit, props} = await scaleUnit(20);
        const before = page(unit)[1];
        for (let i = 0; i < 2 * CALC_TICK && page(unit)[1] === before; i++) {
            await unit.ticks();
        }
        const line = page(unit)[1];
        expect(line).not.toBe(before); // The precondition: a calculation was made with this drawing

        props.memory.nav.cdiScale.advance(0.9);
        await unit.ticks();

        expect(page(unit)[1]).toBe(line);
    });

    it('in the ramp to 1.0 a click clockwise sets 1.0, and one counter-clockwise goes back to the ramp', async () => {
        const {unit, props} = await scaleUnit(20);
        for (let i = 0; i < 6 * CALC_TICK && page(unit)[1] !== '>CDI Scale:4.6nm'; i++) {
            await unit.ticks();
        }
        expect(page(unit)[1]).toBe('>CDI Scale:4.6nm'); // 3 s into the ramp
        expect(await clicks(unit, [1])).toEqual(['>CDI Scale:1.0nm']);
        await unit.ticks(5 * CALC_TICK);
        expect(page(unit)[1]).toBe('>CDI Scale:1.0nm');
        expect(props.memory.nav.xtkScale).toBe(1);
        expect(await clicks(unit, [-1])).toEqual(['>CDI Scale:3.9nm']); // 8 s into it: 5 - 4 x 8 / 30
        expect(await clicks(unit, [-1])).toEqual(['>CDI Scale:.30nm']); // The colon stays outside ACTV
        await unit.ticks(30 * CALC_TICK);
        expect(await clicks(unit, [1, 1, -1, -1])).toEqual([
            '>CDI Scale:1.0nm', '>CDI Scale:.30nm', '>CDI Scale:1.0nm', '>CDI Scale:1.0nm', // Settled: nothing wider than 1.0 (4-41)
        ]);
    });

    it.each([
        [1.6, '>CDI Scale:.86nm'], // 0.30 + 0.35 x 1.6
        [1.914, '>CDI Scale:.97nm'], // The trainer's reading of 0.97
        [2, '>CDI Scale:1.0nm'],
        [0.01, '>CDI Scale:.30nm'], // 0.3035: not settled yet, so with the colon
    ])('active %d NM before the FAF it shows the scale of the distance, below 1 with two decimals', async (nm, line) => {
        const {unit} = await active(nm);
        expect(page(unit)[1]).toBe(line);
    });

    // The format changes at 1.0 of the unit shown, taken on two decimals: the design gives one decimal from 1.0 on (5.5)
    it.each([
        [0.97, '>CDI Scale:1.8km'], // 1.796 km: 1.0 or not is decided in km, not in NM
        [0.53, '>CDI Scale:.98km'], // 0.982 km, which one decimal would round to 1.0
        [0.5385, '>CDI Scale:1.0km'], // 0.997 km, which two decimals round to 1.00
    ])('in km a scale of %d NM in ACTV reads by its value in km', async (scale, line) => {
        const {unit, props} = await active((scale - 0.3) / 0.35);
        expect(props.memory.nav.xtkScale).toBeCloseTo(scale, 4); // The precondition
        props.userSettings.getSetting('distanceUnit').set('km');
        await unit.ticks();
        expect(page(unit)[1]).toBe(line);
    });

    it('active before the FAF a click clockwise gives .30 without the colon, and the next click the scale of the distance', async () => {
        const {unit, props} = await active(1.6);
        const LAW = '>CDI Scale:.86nm';
        const HELD = '>CDI Scale .30nm';
        expect(await clicks(unit, [1])).toEqual([HELD]);
        await unit.ticks(10 * CALC_TICK);
        expect(page(unit)[1]).toBe(HELD); // Until the next click
        expect(props.memory.nav.xtkScale).toBe(0.3);
        expect(await clicks(unit, [-1, 1, 1, -1])).toEqual([LAW, HELD, LAW, LAW]);
        expect(props.memory.nav.xtkScale).toBeCloseTo(0.86, 3);
        expect(unit.errors).toEqual([]);
    });

    it('active past the FAF it shows .30 without the colon, and the knob keeps .30 (4-41)', async () => {
        const {unit, props} = await activePastFaf();
        const line = '>CDI Scale .30nm';
        expect(page(unit)[1]).toBe(line);
        expect(await clicks(unit, [1, 1, -1, -1])).toEqual([line, line, line, line]);
        expect(props.memory.nav.xtkScale).toBe(0.3);
        props.userSettings.getSetting('distanceUnit').set('km');
        await unit.ticks();
        expect(page(unit)[1]).toBe('>CDI Scale .56km');
        expect(unit.errors).toEqual([]);
    });

    it('back in ARM by the switch it shows the ramp to 1.0 from the next calculation on, with the colon', async () => {
        const {unit, props} = await scaleUnit(20);
        props.memory.nav.navmode = NavMode.APR_LEG;
        await unit.ticks(CALC_TICK);
        expect(await clicks(unit, [1])).toEqual(['>CDI Scale .30nm']);
        unit.panel.apprArm();
        await unit.ticks(3 * CALC_TICK);
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
        //0.30 + 0.70 x 2.3 / 30: the ramp runs from the switch on, ten times a second (#643, the design of 2026-12-29, 4.2), and the field shows the
        //last calculation's scale
        expect(page(unit)[1]).toBe('>CDI Scale:.35nm');
    });

    // The mode changes with a key or a calculation, and the page is drawn with the next display tick
    it('a click right after a mode change sets nothing wider than the new mode allows', async () => {
        for (const step of [1, -1]) {
            const {unit, props} = await scaleUnit(20);
            const nav = props.memory.nav;
            unit.panel.apprArm(); // Disarmed: the ramp to 5.0
            unit.panel.inner(1);
            await unit.ticks(31 * CALC_TICK);
            expect([nav.navmode, nav.xtkScale, nav.cdiScale.settled]).toEqual([NavMode.ENR_LEG, 1, true]); // 1.0 chosen en route

            unit.panel.apprArm();
            unit.panel.inner(step);

            expect(nav.navmode).toBe(NavMode.ARM_LEG);
            expect(nav.xtkScale).toBe(step === 1 ? 0.3 : 1);
            await unit.ticks(2 * CALC_TICK);
            expect(nav.xtkScale).toBe(step === 1 ? 0.3 : 1);
            expect(unit.errors).toEqual([]);
        }
    });

    it('a click between the calculation that activates past the FAF and the next drawing leaves .30', async () => {
        for (const step of [1, -1]) {
            const {unit, props} = await scaleUnit(20);
            const nav = props.memory.nav;
            await unit.ticks(31 * CALC_TICK);
            expect(page(unit)[1]).toBe('>CDI Scale:1.0nm');
            nav.activeWaypoint.directToFlightplanIndex(temporary(here(props)), 3);
            nav.navmode = NavMode.APR_LEG;
            props.modeController.tick();

            unit.panel.inner(step);

            expect(nav.cdiScale.chosenStep).toBe(0.3);
            await unit.ticks(6 * CALC_TICK);
            expect([nav.navmode, nav.xtkScale]).toEqual([NavMode.APR_LEG, 0.3]);
            expect(page(unit)[1]).toBe('>CDI Scale .30nm');
        }
    });
});

// The trainer, 2026-12-29 (docs/kln89-trainer-data/2026-12-29/report-643-rates.md): the bar and `Fly` move ten times a second, by the speed of the
// cross track of the last calculation. At 360 kt and 45 degrees off the course north it changes by 0.07 NM a second (#643)
describe('NAV 1, line 2 between two calculations (the trainer, 2026-12-29; #643)', () => {
    const line = (unit: HeadlessUnit) => page(unit)[1];
    const bar = (unit: HeadlessUnit) => decodeDeviation(Array.from(line(unit)).slice(3, 14).join('')).barColumn;

    /** `nm` right of a course north, flying 45 degrees to the right of it, on the 0.3 NM scale; a calculation has just run */
    async function crossing(nm: number, shownByClr = 0): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const {unit, props} = await poweredUnit();
        await offCourse(unit, props, nm);
        if (shownByClr > 0) {
            unit.panel.crsr();
        }
        for (let i = 0; i < shownByClr; i++) {
            unit.panel.clr();
        }
        props.memory.nav.cdiScale.click(true);
        props.memory.nav.cdiScale.click(true);
        await moveUntilCalcTick(unit, props, here(props), 360, 45);
        expect(props.memory.nav.xtkScale).toBe(0.3); // Preconditions
        expect(props.memory.nav.xtkToActive).toBeCloseTo(nm, 2);
        return {unit, props};
    }

    it('the bar moves with every display tick', async () => {
        const {unit, props} = await crossing(0);
        const calculated = props.memory.nav.xtkToActive;
        await unit.ticks();
        const first = bar(unit)!;
        await unit.ticks();

        expect(props.memory.nav.xtkToActive).toBe(calculated); // Precondition: no calculation between the two
        // 0.25 s are 0.018 NM and two dots of 35 for 0.3 NM. Right of the course and flying away: the bar goes left
        expect(first - bar(unit)!).toBeGreaterThanOrEqual(1);
        expect(first - bar(unit)!).toBeLessThanOrEqual(3);
        expect(first).toBeLessThan(0);
    });

    it('Fly counts with every display tick, and changes its letter on the course', async () => {
        const {unit} = await crossing(-0.03, 1);
        const shown: string[] = [];
        for (let i = 0; i < 3; i++) {
            await unit.ticks();
            shown.push(line(unit));
        }
        // From 0.03 NM left of the course on by 0.018 NM a display tick, up to 0.3 s after the calculation
        expect(shown[0]).toMatch(/^> Fly R  0\.0[01]nm $/);
        expect(shown[2]).toMatch(/^> Fly L  0\.0[2-4]nm $/);
        expect(new Set(shown).size).toBe(3);
    });

    // The receiver holds the position in a paused sim and keeps the ground speed
    it('stands still in a paused sim', async () => {
        const {unit} = await crossing(0.05);
        await unit.ticks(2 * CALC_TICK);
        const shown = new Set<string>();
        for (let i = 0; i < 3 * CALC_TICK; i++) {
            await unit.ticks();
            shown.add(line(unit));
        }
        expect(shown.size).toBe(1);
        expect(decodeDeviation(Array.from([...shown][0]).slice(3, 14).join('')).barColumn).toBeLessThan(0);
    });

    // #407: 1 NM left of the leg the aircraft passes KAUG's abeam line, where the leg to KPIH begins, right on the line of that leg
    it('at a sequencing the new leg and its cross track show in the same display tick', async () => {
        const {unit, props} = await poweredUnit();
        props.userSettings.getSetting('turnAnticipation').set(false);
        await planLeg(unit, props);
        const kaug = destination(HOME, 0, 20);
        const beside = destination(kaug, 270, 1);
        const at = (north: number) => destination(beside, north >= 0 ? 0 : 180, Math.abs(north));
        await moveUntilCalcTick(unit, props, at(-0.08), 360, 0);
        moveAircraft(at(0.02).lat, at(0.02).lon);

        const shown: [string, number | null][] = [];
        for (let i = 0; i < 2 * CALC_TICK; i++) {
            await unit.ticks();
            shown.push([page(unit)[0].trim(), bar(unit)]);
        }

        // 1 NM of the 5 NM scale are 7 dots
        expect(shown[0]).toEqual([`KBGR   ${ACTIVE_ARROW} KAUG`, 7]);
        expect(shown[shown.length - 1]).toEqual([`KAUG   ${ACTIVE_ARROW} KPIH`, 0]);
        for (const [leg, column] of shown) {
            expect(Math.abs(column! - (leg.startsWith('KBGR') ? 7 : 0)), leg).toBeLessThanOrEqual(1);
        }
    });
});

describe('NAV 1, line 2 (the trainer, 2026-12-06)', () => {
    it('line 2 cycles indicator, Fly, CDI Scale by CLR with the cursor on it', async () => {
        const {unit, props} = await poweredUnit();
        await offCourse(unit, props, 0.004);
        const indicator = page(unit)[1];
        expect(indicator).toBe(`>  ${deviationText(props.memory.nav.xtkToActive, TO, 5)}  `);
        // Right of the course: the bar on the center, round(35 x 0.004 / 5) = 0 dots
        expect(decodeDeviation(Array.from(indicator).slice(3, 14).join(''))).toEqual({barColumn: 0, triangle: 'to', flag: false});

        unit.panel.crsr();
        unit.panel.clr();
        await unit.ticks();
        // The letter stays at zero (the trainer: `Fly L  0.00`)
        expect(page(unit)[1]).toBe('> Fly L  0.00nm ');
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[1]).toBe('>CDI Scale:5.0nm');
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[1]).toBe(indicator);
    });

    it('CLR with the cursor off does nothing: lines 2 and 4 stay (the trainer, 2026-12-06)', async () => {
        const {unit, props} = await poweredUnit();
        await offCourse(unit, props, 0.004);
        const before = page(unit);
        for (let i = 0; i < 2; i++) {// two, since three would cycle line 2 back
            unit.panel.clr();
            await unit.ticks();
        }
        expect(page(unit)[1]).toBe(before[1]);
        expect(page(unit)[3]).toBe(before[3]);
    });

    it('Fly: two decimals at 0.01, one at 26.2, the letter the way to the course', async () => {
        const {unit, props} = await poweredUnit();
        unit.panel.crsr();
        unit.panel.clr();
        await offCourse(unit, props, -0.01);
        expect(page(unit)[1]).toBe('> Fly R  0.01nm ');
        await offCourse(unit, props, 26.2);
        expect(page(unit)[1]).toBe('> Fly L  26.2nm ');
    });

    it('Fly: two decimals below 10, one from 10, whole numbers from 100 (a call of the design, section 10)', async () => {
        const {unit, props} = await poweredUnit();
        unit.panel.crsr();
        unit.panel.clr();
        await offCourse(unit, props, 9.99);
        expect(page(unit)[1]).toBe('> Fly L  9.99nm ');
        await offCourse(unit, props, 10.2);
        expect(page(unit)[1]).toBe('> Fly L  10.2nm ');
        await offCourse(unit, props, 150);
        expect(page(unit)[1]).toBe('> Fly L   150nm ');
    });

    it('Fly in kilometers after SET 8 chose km (3-58; the thresholds in the unit shown, a call)', async () => {
        const {unit, props} = await poweredUnit();
        props.userSettings.getSetting('distanceUnit').set('km');
        unit.panel.crsr();
        unit.panel.clr();
        // 2 NM are 3.704 km
        await offCourse(unit, props, 2);
        expect(page(unit)[1]).toBe('> Fly L  3.70km ');
    });

    it('nothing active: the indicator\'s FLAG, then `Fly -  --.-nm`, then the scale', async () => {
        const {unit} = await poweredUnit();
        expect(page(unit)[1]).toBe(`>  ${FLAG}  `);
        unit.panel.crsr();
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[1]).toBe('> Fly -  --.-nm ');
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[1]).toBe('>CDI Scale:5.0nm');
    });

    it('the bar shows the way to the course: 0.29 NM right of it puts the bar 2 dots left of center', async () => {
        // round(35 x 0.29 / 5) = 2 dots (the trainer's reading of 2026-12-04, report-display-font.md, section 6: 0.29 NM
        // at the scale 5.0 gave 2 dots), on the side of the course: the aircraft right of it, the bar left
        const {unit, props} = await poweredUnit();
        await offCourse(unit, props, 0.29);
        const indicator = Array.from(page(unit)[1]).slice(3, 14).join('');
        expect(decodeDeviation(indicator)).toEqual({barColumn: -2, triangle: 'to', flag: false});
        await offCourse(unit, props, -0.29);
        expect(decodeDeviation(Array.from(page(unit)[1]).slice(3, 14).join('')).barColumn).toBe(2);
    });

    it('26.2 NM right of the course pegs the bar at the left end (the left peg of the indicator, a call)', async () => {
        const {unit, props} = await poweredUnit();
        await offCourse(unit, props, 26.2);
        expect(decodeDeviation(Array.from(page(unit)[1]).slice(3, 14).join('')).barColumn).toBe(-37);
    });

    it('the indicator shows FROM past the waypoint', async () => {
        const {unit, props} = await poweredUnit();
        // The waypoint behind the aircraft on a leg from 5 NM south of it
        const start = destination(here(props), 180, 5);
        directTo(props, start, waypointAt('PAST', destination(start, 0, 2)));
        await unit.ticks(2 * CALC_TICK);
        expect(props.memory.nav.toFrom).toBe(FROM);
        expect(decodeDeviation(Array.from(page(unit)[1]).slice(3, 14).join('')).triangle).toBe('from');
    });
});

describe('NAV 1, the choices of the cyclic lines', () => {
    it('the choices survive a page change and reset at a power-on (a call of the design, section 10)', async () => {
        const {unit, props} = await poweredUnit();
        await activeAt(unit, props, 352.3, 14.7);
        unit.panel.crsr();
        unit.panel.clr();
        unit.panel.outer(1);
        unit.panel.clr();
        unit.panel.crsr();
        await unit.ticks();
        expect(page(unit)[1]).toMatch(/^> Fly /);
        expect(page(unit)[3]).toMatch(/^>...\u00B0Fr/);

        // To NAV 2 and back
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[3].substring(0, 6)).toBe('NAV 2 ');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(unit.screen.text()[3].substring(0, 6)).toBe('NAV 1 ');
        expect(page(unit)[1]).toMatch(/^> Fly /);
        expect(page(unit)[3]).toMatch(/^>...\u00B0Fr/);

        await powerCycleToFrame(unit, 6 * 60 * 1000); // long enough to drop the test's Direct To
        expect(page(unit)[1]).toBe(`>  ${FLAG}  `);
        expect(page(unit)[3]).toBe(`>---${DEGREE}To    --:--`);
    });
});

describe('NAV 1, line 3 (the trainer, 2026-12-06)', () => {
    it('line 3 shows DTK and TK, magnetic', async () => {
        // The variation 5 east everywhere: a magnetic course is the true one less 5
        coreSimEnv().magvar = () => 5;
        const {unit, props} = await poweredUnit();
        const start = here(props);
        const wpt = await activeAt(unit, props, 352.3, 14.7);
        const dtk = bearing3(fromTo(start, wpt).bearing - 5);
        expect(dtk).toBe('347');
        // GS 0: no track
        expect(page(unit)[2]).toBe(`DTK ${dtk}${DEGREE} TK ---${DEGREE}`);

        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 179);
        const east = destination(start, 90, 0.5);
        moveAircraft(east.lat, east.lon);
        await unit.ticks(2 * CALC_TICK);
        // The track is the bearing of the move, 90 true; the bearing is blank padded, as on the waypoint pages
        expect(page(unit)[2].substring(8)).toBe(` TK  85${DEGREE}`);
    });

    it('TK is dashed with nothing active, also when the aircraft moves; DTK is dashed', async () => {
        const {unit, props} = await poweredUnit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 177);
        const east = destination(here(props), 90, 0.5);
        moveAircraft(east.lat, east.lon);
        await unit.ticks(2 * CALC_TICK);
        expect(props.gps.getTrackTrueRespectingGroundspeed()).not.toBeNull();
        expect(page(unit)[2]).toBe(`DTK ---${DEGREE} TK ---${DEGREE}`);
    });
});

describe('NAV 1, line 4 (the trainer, 2026-12-06)', () => {
    it('line 4 cycles To, Fr, Vnv Off with the ETE', async () => {
        coreSimEnv().magvar = () => 5;
        const {unit, props} = await poweredUnit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 179);
        const start = here(props);
        const wpt = await activeAt(unit, props, 352.3, 14.7);
        const to = bearing3(fromTo(start, wpt).bearing - 5);
        const fr = bearing3(fromTo(wpt, start).bearing - 5);
        expect([to, fr]).toEqual(['347', '167']);
        // 14.7 NM at 179 kt are 4.93 min: the minutes truncated
        expect(page(unit)[3]).toBe(`>${to}${DEGREE}To     0:04`);

        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[3]).toBe(`>${fr}${DEGREE}Fr     0:04`);
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[3]).toBe('>Vnv Off    0:04');
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[3]).toBe(`>${to}${DEGREE}To     0:04`);
    });

    it('the ETE below a minute in seconds, truncated, and dashed at GS 0', async () => {
        const {unit, props} = await poweredUnit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 179);
        // 2.94 NM at 179 kt are 59.1 s, and 2.925 NM 58.8 s, which a rounding would show as :59 (the trainer showed `:59`
        // at a shown 2.9 NM)
        await activeAt(unit, props, 0, 2.94);
        expect(page(unit)[3].substring(10)).toBe('   :59');
        await activeAt(unit, props, 0, 2.925);
        expect(page(unit)[3].substring(10)).toBe('   :58');
        // 3.0 NM are 60.3 s: one minute (the trainer: `0:01` held down to 3.0 NM)
        await activeAt(unit, props, 0, 3.0);
        expect(page(unit)[3].substring(10)).toBe('  0:01');
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 0);
        await unit.ticks(2 * CALC_TICK);
        expect(page(unit)[3].substring(10)).toBe(' --:--');
    });

    it('the ETE of ten hours and more, and dashes from 100 hours (a call: the KLN 90B\'s rule)', async () => {
        const {unit, props} = await poweredUnit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 50);
        // 600 NM at 50 kt are 12 h
        await activeAt(unit, props, 0, 600);
        expect(page(unit)[3].substring(10)).toBe(' 12:00');
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 5);
        await unit.ticks(2 * CALC_TICK);
        expect(page(unit)[3].substring(10)).toBe(' --:--');
    });

    it('nothing active: dashed bearing and radial, dashed ETE', async () => {
        const {unit} = await poweredUnit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 179);
        await unit.ticks(2 * CALC_TICK);
        expect(page(unit)[3]).toBe(`>---${DEGREE}To    --:--`);
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[3]).toBe(`>---${DEGREE}Fr    --:--`);
    });
});

describe('NAV 1, the cursor (the trainer, 2026-12-06)', () => {
    it('the cursor lands on line 2 and the outer knob reaches line 4 and stops; counter-clockwise Leg and stops', async () => {
        const {unit, props} = await poweredUnit();
        await activeAt(unit, props, 352.3, 14.7);
        const line2 = ['................', '.UUUUUUUUUUUUUUU', '................', '................'];
        const line4 = ['................', '................', '................', '.UUUUUUUUU......'];
        const none = Array(4).fill('.'.repeat(16));
        /** Whether Leg, cells 3 to 5 of status row 2, is underlined (design of session 13, section 8.3) */
        const legLit = (lit: string[]) => lit[2].substring(3, 6) === 'UUU';

        unit.panel.crsr();
        expect(pageMask((await flashLooks(unit)).lit)).toEqual(line2);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('*CRSR*');
        unit.panel.outer(1);
        expect(pageMask((await flashLooks(unit)).lit)).toEqual(line4);
        unit.panel.outer(1);
        expect(pageMask((await flashLooks(unit)).lit)).toEqual(line4);
        unit.panel.outer(-1);
        expect(pageMask((await flashLooks(unit)).lit)).toEqual(line2);
        for (let i = 0; i < 2; i++) {
            unit.panel.outer(-1);
            const looks = await flashLooks(unit);
            expect(pageMask(looks.lit)).toEqual(none);
            expect(legLit(looks.lit)).toBe(true);
        }
        unit.panel.outer(1);
        expect(pageMask((await flashLooks(unit)).lit)).toEqual(line2);
        // The page type stayed
        unit.panel.crsr();
        await unit.ticks();
        expect(unit.screen.text()[3].substring(0, 6)).toBe('NAV 1 ');
    });
});

describe('NAV 1, the waypoint alert (the trainer, 2026-12-06)', () => {
    it('the arrow flashes during the alert: column 8 dark on the dark tick, the symbol and the ident lit', async () => {
        const {unit, props} = await poweredUnit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 180);
        // 0.5 NM at 180 kt: 10 s to go, within the alert
        await activeAt(unit, props, 0, 0.5, 'ALRT');
        expect(props.memory.nav.waypointAlert).toBe(true);
        const looks = await flashLooks(unit);
        expect(pageMask(looks.dark)[0]).toBe('........B.......');
        expect(pageMask(looks.lit)[0]).toBe('................');
        expect(page(unit)[0]).toBe(`       ${DIRECT_TO}${ACTIVE_ARROW} ALRT  `);
    });

    it('the arrow is lit on every tick without the alert', async () => {
        const {unit, props} = await poweredUnit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 180);
        await activeAt(unit, props, 0, 14.7, 'ALRT');
        expect(props.memory.nav.waypointAlert).toBe(false);
        const looks = await flashLooks(unit);
        expect(pageMask(looks.dark)[0]).toBe('................');
    });
});

describe('NAV 1 without a fix (a call of the design, section 10)', () => {
    it('without a fix: FLAG, dashes, no flashing', async () => {
        const {unit, props} = await poweredUnit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 180);
        await activeAt(unit, props, 0, 0.5, 'ALRT');
        expect(props.memory.nav.waypointAlert).toBe(true);
        loseFix(props);
        await unit.ticks(2 * CALC_TICK);
        const looks = await flashLooks(unit);
        // The waypoint stays active: its ident stays
        expect(page(unit)).toEqual([
            `       ${DIRECT_TO}${ACTIVE_ARROW} ALRT  `,
            `>  ${FLAG}  `,
            `DTK ---${DEGREE} TK ---${DEGREE}`,
            `>---${DEGREE}To    --:--`,
        ]);
        expect(pageMask(looks.dark)).toEqual(pageMask(looks.lit));
        unit.panel.crsr();
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[1]).toBe('> Fly -  --.-nm ');
    });
});

describe('NAV 1, characterizations of the page\'s own rules', () => {
    it('CLR with the cursor on line 4 steps line 4 and leaves line 2', async () => {
        const {unit, props} = await poweredUnit();
        await activeAt(unit, props, 352.3, 14.7);
        const line2 = page(unit)[1];
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[1]).toBe(line2);
        expect(page(unit)[3]).toMatch(/^>...\u00B0Fr/);
    });

    it('nothing flashes in line 1 when the alert is set with nothing active', async () => {
        // The engine clears the alert with nothing active; the page holds its own guard. The alert is pinned on here,
        // past the engine's clearing
        const {unit, props} = await poweredUnit();
        Object.defineProperty(props.memory.nav, 'waypointAlert', {get: () => true, set: () => undefined, configurable: true});
        const looks = await flashLooks(unit);
        expect(page(unit)[0]).toBe(BLANK_ROW);
        expect(pageMask(looks.dark)[0]).toBe('................');
    });
});

describe('NAV 1, the radial Fr of a VOR (a call: the waypoint\'s own variation, as BearingField measures Fr)', () => {
    it('Fr of TRA is measured by its published variation, 2 west, not by the variation at the aircraft, 5 east', async () => {
        coreSimEnv().magvar = () => 5;
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        const tra = testDatabase().find(f => f.icaoStruct.ident === 'TRA' && f.icaoStruct.type === 'V')!;
        const start = here(props);
        directTo(props, start, tra);
        await unit.ticks(2 * CALC_TICK);
        // 2 west is -2 east: the magnetic radial is the true one plus 2
        const fr = bearing3(fromTo(tra, start).bearing + 2);
        const byAircraft = bearing3(fromTo(tra, start).bearing - 5);
        expect(fr).not.toBe(byAircraft);
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[3].substring(0, 7)).toBe(`>${fr}${DEGREE}Fr`);
    });
});

/** OBS pressed and two calculation ticks, so that the engine has laid the course and the page has its values */
async function obsPressed(unit: HeadlessUnit): Promise<void> {
    unit.panel.obs();
    await unit.ticks(2 * CALC_TICK);
}

/** D-> with the active waypoint as the Direct To page's default, and ENT, which flies it */
async function directToActive(unit: HeadlessUnit): Promise<void> {
    unit.panel.directTo();
    await unit.ticks();
    unit.panel.ent();
    await unit.ticks(2 * CALC_TICK);
}

describe('NAV 1 in OBS mode (design of session 13, section 7.3; the trainer, 2026-12-08, report-session-13-obs.md, section 6)', () => {
    it('line 1 is the arrow and the ident without the Direct To symbol, also after OBS back to Leg on the TO side', async () => {
        const {unit, props} = await poweredUnit();
        await activeAt(unit, props, 352.3, 14.7, 'OBSWP');
        expect(page(unit)[0]).toBe(`       ${DIRECT_TO}${ACTIVE_ARROW} OBSWP `);

        await obsPressed(unit);
        expect(props.modeController.isObsModeActive()).toBe(true);
        // Cell 7 blank, the arrow in cell 8 (screen cells 14 and 15)
        expect(page(unit)[0]).toBe(`        ${ACTIVE_ARROW} OBSWP `);

        await obsPressed(unit);
        expect(props.modeController.isObsModeActive()).toBe(false);
        expect(props.memory.nav.toFrom).toBe(TO);
        // The engine flies a Direct To from a point of its own, which is no Direct To of the pilot (#495)
        expect(props.memory.nav.activeWaypoint.isDctNavigation()).toBe(true);
        expect(page(unit)[0]).toBe(`        ${ACTIVE_ARROW} OBSWP `);
        expect(unit.errors).toEqual([]);
    });

    it('a Direct To of the pilot in Leg mode, through the Direct To page, brings the symbol back', async () => {
        const {unit, props} = await poweredUnit();
        await activeAt(unit, props, 352.3, 14.7, 'OBSWP');
        await obsPressed(unit);
        await obsPressed(unit);
        expect(page(unit)[0]).toBe(`        ${ACTIVE_ARROW} OBSWP `);
        await directToActive(unit);
        expect(page(unit)[0]).toBe(`       ${DIRECT_TO}${ACTIVE_ARROW} OBSWP `);
        expect(unit.errors).toEqual([]);
    });

    it('a Direct To of the pilot in OBS mode shows no symbol either', async () => {
        const {unit, props} = await poweredUnit();
        await activeAt(unit, props, 352.3, 14.7, 'OBSWP');
        await obsPressed(unit);
        await directToActive(unit);
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(page(unit)[0]).toBe(`        ${ACTIVE_ARROW} OBSWP `);
        expect(unit.errors).toEqual([]);
    });

    it('line 3: cells 0 to 8 blank and only TK with its value; DTK again in Leg mode', async () => {
        const {unit, props} = await poweredUnit();
        const start = here(props);
        const wpt = await activeAt(unit, props, 352.3, 14.7, 'OBSWP');
        const dtk = bearing3(fromTo(start, wpt).bearing);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 179);
        const east = destination(start, 90, 0.5);
        moveAircraft(east.lat, east.lon);
        await unit.ticks(2 * CALC_TICK);
        expect(page(unit)[2]).toBe(`DTK ${dtk}${DEGREE} TK  90${DEGREE}`);

        await obsPressed(unit);
        expect(page(unit)[2]).toBe(`         TK  90${DEGREE}`);
        await obsPressed(unit);
        expect(page(unit)[2]).toMatch(/^DTK [ \d]{3}\u00B0 TK  90\u00B0$/);
    });

    it('line 3 in OBS mode with nothing active: blank but TK', async () => {
        // The hidden OBS mode (#537): no waypoint, the mode switched all the same
        const {unit, props} = await poweredUnit();
        await obsPressed(unit);
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(page(unit)[2]).toBe(`         TK ---${DEGREE}`);
    });
});

/** The scale's choice of line 2, `CDI Scale:` and the value in its unit */
function scaleLine(value: string): string {
    return `>CDI Scale:${value}`;
}

/** The cursor on line 2, and CLR to the scale's choice from the indicator */
async function toScale(unit: HeadlessUnit): Promise<void> {
    unit.panel.crsr();
    unit.panel.clr();
    unit.panel.clr();
    await unit.ticks();
}

/** The eleven cells of the indicator in line 2, decoded: the bar's left dot column */
function bar(unit: HeadlessUnit): number | null {
    return decodeDeviation(Array.from(page(unit)[1]).slice(3, 14).join('')).barColumn;
}

/**
 * A bar place of the trainer at 0.14 NM left of the course (report-session-13-obs.md, section 10), in the decoder's
 * count: the trainer counted the bar's left dot column from screen cell 7's first dot; the indicator starts at page
 * cell 3, 21 dot columns in, and the decoder counts from the indicator's dot column 37
 */
function trainerBar(column: number): number {
    return column - 21 - 37;
}

describe('NAV 1, the CDI scale (4-41; design of session 13, section 9; the trainer, 2026-12-08, section 10)', () => {
    it('the inner knob steps 5.0, 1.0, .30 clockwise and back counter-clockwise, wrapping', async () => {
        const {unit, props} = await poweredUnit();
        await activeAt(unit, props, 352.3, 14.7);
        await toScale(unit);
        expect(page(unit)[1]).toBe(scaleLine('5.0nm'));
        const clockwise: string[] = [];
        for (let i = 0; i < 3; i++) {
            unit.panel.inner(1);
            await unit.ticks();
            clockwise.push(page(unit)[1]);
        }
        expect(clockwise).toEqual([scaleLine('1.0nm'), scaleLine('.30nm'), scaleLine('5.0nm')]);
        const counter: string[] = [];
        for (let i = 0; i < 3; i++) {
            unit.panel.inner(-1);
            await unit.ticks();
            counter.push(page(unit)[1]);
        }
        expect(counter).toEqual([scaleLine('.30nm'), scaleLine('1.0nm'), scaleLine('5.0nm')]);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('*CRSR*');
        expect(unit.errors).toEqual([]);
    });

    it('the pulled inner knob steps the scale too (a call)', async () => {
        const {unit, props} = await poweredUnit();
        await activeAt(unit, props, 352.3, 14.7);
        await toScale(unit);
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)[1]).toBe(scaleLine('1.0nm'));
        unit.panel.inner(-1);
        await unit.ticks();
        expect(page(unit)[1]).toBe(scaleLine('5.0nm'));
        unit.panel.pushScan();
    });

    it('the bar at 0.14 NM left of the course stands where the trainer read it at each scale; Fly does not change', async () => {
        const {unit, props} = await poweredUnit();
        await offCourse(unit, props, -0.14);
        expect(bar(unit)).toBe(trainerBar(59));
        unit.panel.crsr();
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[1]).toBe('> Fly R  0.14nm ');
        unit.panel.clr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)[1]).toBe(scaleLine('1.0nm'));
        expect(props.memory.nav.xtkScale).toBe(1);
        unit.panel.clr();
        await unit.ticks();
        expect(bar(unit)).toBe(trainerBar(63));
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[1]).toBe('> Fly R  0.14nm ');
        unit.panel.clr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)[1]).toBe(scaleLine('.30nm'));
        expect(props.memory.nav.xtkScale).toBe(0.3);
        unit.panel.clr();
        await unit.ticks();
        expect(bar(unit)).toBe(trainerBar(74));
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[1]).toBe('> Fly R  0.14nm ');
    });

    it('in km with SET 8: 9.3km, 1.9km, .56km', async () => {
        const {unit, props} = await poweredUnit();
        props.userSettings.getSetting('distanceUnit').set('km');
        await activeAt(unit, props, 352.3, 14.7);
        await toScale(unit);
        const shown = [page(unit)[1]];
        for (let i = 0; i < 2; i++) {
            unit.panel.inner(1);
            await unit.ticks();
            shown.push(page(unit)[1]);
        }
        expect(shown).toEqual([scaleLine('9.3km'), scaleLine('1.9km'), scaleLine('.56km')]);
    });

    it('the inner knob does nothing on the indicator and on Fly', async () => {
        const {unit, props} = await poweredUnit();
        await activeAt(unit, props, 352.3, 14.7);
        unit.panel.crsr();
        await unit.ticks();
        const indicator = page(unit)[1];
        unit.panel.inner(1);
        unit.panel.inner(-1);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(page(unit)[1]).toBe(indicator);
        expect(props.memory.nav.xtkScale).toBe(5);
        unit.panel.clr();
        await unit.ticks();
        const fly = page(unit)[1];
        expect(fly).toMatch(/^> Fly /);
        unit.panel.inner(1);
        unit.panel.inner(-1);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(page(unit)[1]).toBe(fly);
        expect(props.memory.nav.xtkScale).toBe(5);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('*CRSR*');
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[1]).toBe(scaleLine('5.0nm'));
    });

    it('the scale is kept over OBS on and off, a Direct To and a page change, and is 5.0 after a power cycle', async () => {
        const {unit, props} = await poweredUnit();
        await activeAt(unit, props, 352.3, 14.7, 'OBSWP');
        await toScale(unit);
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)[1]).toBe(scaleLine('1.0nm'));

        await obsPressed(unit);
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(page(unit)[1]).toBe(scaleLine('1.0nm'));
        await obsPressed(unit);
        expect(props.modeController.isObsModeActive()).toBe(false);
        expect(page(unit)[1]).toBe(scaleLine('1.0nm'));

        await directToActive(unit);
        expect(page(unit)[0]).toBe(`       ${DIRECT_TO}${ACTIVE_ARROW} OBSWP `);
        expect(page(unit)[1]).toBe(scaleLine('1.0nm'));

        // The page change: the Direct To left the cursor off, and the inner knob goes to NAV 2 and back
        expect(unit.screen.text()[3].substring(0, 6)).toBe('NAV 1 ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[3].substring(0, 6)).toBe('NAV 2 ');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(page(unit)[1]).toBe(scaleLine('1.0nm'));
        expect(props.memory.nav.xtkScale).toBe(1);

        // A short power-off keeps the Direct To (5 minutes), and the scale starts at 5 NM all the same
        await powerCycleToFrame(unit, 60 * 1000);
        expect(props.memory.nav.activeWaypoint.getActiveWpt()?.icaoStruct.ident).toBe('OBSWP');
        await toScale(unit);
        expect(page(unit)[1]).toBe(scaleLine('5.0nm'));
        expect(props.memory.nav.xtkScale).toBe(5);
    });
});

/** Line 3's dark tick with the DTK flashing: its value and its degree sign, cells 4 to 7 */
const DTK_DARK = '....BBBB........';
const NOTHING_DARK = '.'.repeat(16);

/** The course on the indicator, read: the GPS displayed, and two calculation ticks */
async function readCourse(unit: HeadlessUnit, course: number): Promise<void> {
    const sim = coreSimEnv().sim;
    sim.set('GPS DRIVES NAV1', 'bool', true);
    sim.set('NAV OBS:1', 'degrees', ((course % 360) + 360) % 360);
    await unit.ticks(2 * CALC_TICK);
}

describe('NAV 1, the flashing DTK (5-12; design of session 13, section 11)', () => {
    afterEach(() => {
        coreSimEnv().sim.set('GPS DRIVES NAV1', 'bool', false);
    });

    it('flashes while the read course is more than 10 degrees off the DTK, on either side, not at 10', async () => {
        const {unit, props} = await poweredUnit();
        await activeAt(unit, props, 352.3, 14.7);
        // The DTK as the engine holds it, unrounded, so that the read course is set off it by exact amounts
        const dtk = props.modeController.getDtkOrObsMagnetic()!;
        const line3 = page(unit)[2];

        const darkAt = async (offset: number): Promise<string> => {
            await readCourse(unit, dtk + offset);
            const looks = await flashLooks(unit);
            expect(page(unit)[2]).toBe(line3);
            expect(pageMask(looks.lit)[2]).toBe(NOTHING_DARK);
            return pageMask(looks.dark)[2];
        };
        expect(await darkAt(10.5)).toBe(DTK_DARK);
        expect(await darkAt(-10.5)).toBe(DTK_DARK);
        expect(await darkAt(10)).toBe(NOTHING_DARK);
        expect(await darkAt(-10)).toBe(NOTHING_DARK);
        expect(await darkAt(3)).toBe(NOTHING_DARK);
        // Across north: about 347 and the course 20 more, about 7
        expect(await darkAt(20)).toBe(DTK_DARK);
    });

    it('does not flash while the course is not read', async () => {
        const {unit, props} = await poweredUnit();
        // The DTK far from north: a course not read must not count as a read course of 0
        await activeAt(unit, props, 180, 14.7);
        expect(page(unit)[2].substring(0, 8)).toBe(`DTK 180${DEGREE}`);
        const dtk = props.modeController.getDtkOrObsMagnetic()!;
        await readCourse(unit, dtk + 90);
        expect(pageMask((await flashLooks(unit)).dark)[2]).toBe(DTK_DARK);
        coreSimEnv().sim.set('GPS DRIVES NAV1', 'bool', false);
        await unit.ticks(2 * CALC_TICK);
        expect(pageMask((await flashLooks(unit)).dark)[2]).toBe(NOTHING_DARK);
    });
});

describe('NAV 1, the VNAV line (4-20, 4-21; design of session 14, section 10; the trainer, section D)', () => {
    const KEY = 'KLN89.TEST.profile_1.';
    const NO_ALTIMETER = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><AltimeterInterfaced>false</AltimeterInterfaced></Input></Instrument></PlaneHTMLConfig>';

    /** A Direct To nm ahead, 2000 ft selected, the entered altitude given, offset 0, 120 kt entered and flown, line 4 on VNAV */
    async function vnavUnit(nm: number, entered = 8000, storage: Record<string, unknown> = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const booted = await poweredUnit({
            panelXml: NO_ALTIMETER,
            storage: {[KEY + 'vnavGroundspeed']: 120, [KEY + 'vnavFromAltitude']: entered, ...storage},
        });
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
        directTo(booted.props, here(booted.props), waypointAt('KDBQ', destination(here(booted.props), 0, nm)));
        booted.props.memory.vnav.selectedAltitude = 2000;
        booted.props.memory.vnav.offsetNm = 0;
        await booted.unit.ticks(2 * CALC_TICK);
        //The cursor to line 4 and CLR twice: To, Fr, VNAV
        booted.unit.panel.crsr();
        booted.unit.panel.outer(1);
        booted.unit.panel.clr();
        booted.unit.panel.clr();
        await booted.unit.ticks();
        return booted;
    }

    function vnavCells(unit: HeadlessUnit): string {
        return page(unit)[3].substring(0, 10);
    }

    it('shows Vnv Off, then the countdown with the minutes blank padded', async () => {
        const {unit, props} = await vnavUnit(30.5666667);
        expect(vnavCells(unit)).toBe('>Vnv Off  ');
        // 500 ft/NM, the start 12 NM before the target point: 18.5667 NM at 120 kt are 557 s
        props.vnav.setVerticalSpeed(1000);
        await unit.ticks(CALC_TICK);
        expect(vnavCells(unit)).toBe('>Vnv  9:17');
    });

    it('shows 59:55 at the limit and Vnv Armed above it', async () => {
        const far = await vnavUnit(131.8333333);
        far.props.vnav.setVerticalSpeed(1000);
        await far.unit.ticks(CALC_TICK);
        expect(vnavCells(far.unit)).toBe('>Vnv 59:55');
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 119.8);
        await far.unit.ticks(CALC_TICK);
        expect(vnavCells(far.unit)).toBe('>Vnv Armed');
    });

    it('shows the advisory altitude right-aligned without a unit, in four and five digits', async () => {
        const {unit, props} = await vnavUnit(5);
        props.vnav.setVerticalSpeed(1000);
        await unit.ticks(CALC_TICK);
        expect(props.memory.vnav.state).toBe(VnavState.Active);
        expect(vnavCells(unit)).toBe('>Vnv  4500');

        // 17 NM at 500 ft/NM above 2000 ft; the start 20 NM before the target point lies behind
        const high = await vnavUnit(17, 12000);
        high.props.vnav.setVerticalSpeed(1000);
        await high.unit.ticks(CALC_TICK);
        expect(high.props.memory.vnav.state).toBe(VnavState.Active);
        expect(vnavCells(high.unit)).toBe('>Vnv 10500');
    });

    it('shows the advisory altitude in meters to 10 with SET 8 in meters', async () => {
        // 4500 ft are 1371.6 m, rounded to the nearest 10: 1370
        const {unit, props} = await vnavUnit(5, 8000, {[KEY + 'altitudeUnit']: 'm'});
        props.vnav.setVerticalSpeed(1000);
        await unit.ticks(CALC_TICK);
        expect(props.memory.vnav.state).toBe(VnavState.Active);
        expect(vnavCells(unit)).toBe('>Vnv  1370');
    });

    it('shows dashes while the navigation is flagged', async () => {
        const armed = await vnavUnit(30.5666667);
        armed.props.vnav.setVerticalSpeed(1000);
        await armed.unit.ticks(CALC_TICK);
        loseFix(armed.props);
        await armed.unit.ticks(2 * CALC_TICK);
        expect(armed.props.memory.vnav.state).toBe(VnavState.Armed);
        expect(vnavCells(armed.unit)).toBe('>Vnv --:--');

        const active = await vnavUnit(5);
        active.props.vnav.setVerticalSpeed(1000);
        await active.unit.ticks(CALC_TICK);
        loseFix(active.props);
        await active.unit.ticks(2 * CALC_TICK);
        expect(active.props.memory.vnav.state).toBe(VnavState.Active);
        expect(vnavCells(active.unit)).toBe('>Vnv -----');
    });
});
