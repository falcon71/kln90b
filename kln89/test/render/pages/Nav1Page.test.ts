import {afterEach, describe, expect, it, vi} from 'vitest';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {FROM, TO} from '@klncore/data/NavState';
import {HeadlessUnit} from '../../harness/boot';
import {flashLooks, loseFix, powerCycleToFrame, poweredUnit} from '../../harness/pages';
import {PageProps} from '../../../src/pages/Page';
import {directTo, temporary, waypointAt} from '../../harness/navigation';
import {setFlightplan} from '../../harness/flightplan';
import {destination, fromTo, Position} from '../../harness/geo';
import {CALC_TICK, moveAircraft} from '../../harness/nearest';
import {deviationText} from '../../../src/controls/displays/DeviationIndicator';
import {decodeDeviation} from '../../harness/render/deviation';
import {testDatabase} from '../../harness/navdata';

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
    it('the cursor lands on line 2 and the outer knob reaches line 4 and stops', async () => {
        const {unit, props} = await poweredUnit();
        await activeAt(unit, props, 352.3, 14.7);
        const line2 = ['................', '.UUUUUUUUUUUUUUU', '................', '................'];
        const line4 = ['................', '................', '................', '.UUUUUUUUU......'];

        unit.panel.crsr();
        expect(pageMask((await flashLooks(unit)).lit)).toEqual(line2);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('*CRSR*');
        unit.panel.outer(1);
        expect(pageMask((await flashLooks(unit)).lit)).toEqual(line4);
        unit.panel.outer(1);
        expect(pageMask((await flashLooks(unit)).lit)).toEqual(line4);
        unit.panel.outer(-1);
        expect(pageMask((await flashLooks(unit)).lit)).toEqual(line2);
        unit.panel.outer(-1);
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
