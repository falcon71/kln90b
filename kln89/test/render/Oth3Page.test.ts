import {afterEach, describe, expect, it, vi} from 'vitest';
import {GPSPredictionContext} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {stubSatellites} from '@klncore/testing/gps/predictionStub';
import {HeadlessUnit} from '../harness/boot';
import {COVERS, flashLooks, mainPage, poweredUnit, pageId, scratchpad} from '../harness/pages';
import {testDatabase} from '../harness/navdata';
import {pageMask, pageRows, showPage, testFacility} from '../harness/waypointPages';
import {setFlightplan} from '../harness/flightplan';
import {clearMessages, directTo, waypointAt} from '../harness/navigation';
import {destination, fromTo, Position, SIM_EARTH_NM, positionOf as at} from '../harness/geo';
import {CALC_TICK} from '../harness/nearest';
import {approachWorld, setApproach} from '../harness/approaches';
import {typeIdent} from '../harness/identEntry';
import {PageProps} from '../../src/pages/Page';
import {Oth3Page} from '../../src/pages/Oth3Page';
import {Oth4Page} from '../../src/pages/Oth4Page';
import {WaypointConfirmPage} from '../../src/pages/WaypointConfirmPage';
import {LCL_INDEX} from '../../src/data/Timezones';
import {InputsTick} from '../../src/InputsTick';

afterEach(() => {
    vi.restoreAllMocks();
    coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 0);
});

/*
 * OTH 3, the RAIM prediction (KLN 89 5-27, 5-28, figures 5-27 to 5-30; the KLN 89 trainer, 2026-12-11,
 * docs/kln89-trainer-data/2026-12-11/report-session-19b.md, section B, and 2026-11-25; design of session 19b, section
 * 8). The screen's cells: `RAIM @Dest:` 7-17 and the ident from 18; `ETA:` 8-11, the time 13-17, the zone 19-21; rows 2
 * and 3 the state or an interval, the times in 11-21. The page area's columns are the screen's cells less 7.
 */

const MINUTE_MS = 60000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const CALC = ['   RAIM Calc    ', '  In Progress   '];
const NO_ALTITUDE_INPUT = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><AltimeterInterfaced>false</AltimeterInterfaced></Input></Instrument></PlaneHTMLConfig>';
const NO_INFO = ['   RAIM Info    ', ' Not Available  '];
const AVAILABLE = '     Available  ';
const NOT_AVAILABLE = ' Not Available  ';
const BLANK = ' '.repeat(16);

/** `%2u:%02u` of a time in UTC shifted by an offset, computed here and not by the unit's zones */
function hm(utcMs: number, offsetMinutes = 0): string {
    const date = new Date(utcMs + offsetMinutes * MINUTE_MS);
    return String(date.getUTCHours()).padStart(2, ' ') + ':' + String(date.getUTCMinutes()).padStart(2, '0');
}

/** The row of an interval's times, cells 11 to 21 */
function times(from: string, to: string): string {
    return `    ${from}-${to} `;
}

function now(props: PageProps): number {
    return props.clock.now().getTimestamp();
}

function here(props: PageProps): Position {
    return {lat: props.gps.coords.lat, lon: props.gps.coords.lon};
}

/** The ETA of NAV 3, the time now plus the engine's ETE to the destination, its minute truncated */
function navEta(props: PageProps): number {
    return Math.floor((now(props) + props.memory.nav.eteToDest! * 1000) / MINUTE_MS) * MINUTE_MS;
}

/** Where the cursor is: 'dest', 'eta', 'zone', 'mode' on the frame's mode field, null with the cursor off */
async function cursorAt(unit: HeadlessUnit): Promise<string | null> {
    const lit = (await flashLooks(unit)).lit;
    const page = lit.map(row => row.substring(7));
    const status = lit[2].substring(3, 6);
    const fields: [string, number, string][] = [['dest', 0, '...........UUUUU'], ['eta', 1, '......UUUUU.....'], ['zone', 1, '............UUU.']];
    for (const [name, row, mask] of fields) {
        if (page[row] === mask) {
            return name;
        }
    }
    expect(page.join('')).not.toMatch(/U/);
    return status === 'UUU' ? 'mode' : null;
}

/**
 * A unit on the test database and the approach world, its FPL 0 the approach KAUW VOR/D 12 by D104U when `approach`, the
 * aircraft 20 NM north-east of AUW at 120 kt; the series' predictions held back, so that it runs until a test lets it go
 */
async function kauwUnit(approach = true, groundspeed = 120): Promise<{ unit: HeadlessUnit, props: PageProps, world: ReturnType<typeof approachWorld> }> {
    const world = approachWorld();
    const position = destination(at(world.auw), 45, 20);
    const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities], position});
    coreSimEnv().sim.set('GROUND VELOCITY', 'knots', groundspeed);
    if (approach) {
        await setApproach(props, world.kauw, 'VOR/D 12', 'D104U');
    }
    await unit.ticks(2 * CALC_TICK);
    clearMessages(props);
    return {unit, props, world};
}

/** Holds the series back: its ticks compute nothing, so it runs until the test lets it go */
function holdSeries(props: PageProps) {
    return vi.spyOn(props.raimSeries, 'tick').mockImplementation(() => undefined);
}

/** Shows OTH 3 by the knobs and waits a display tick */
async function showOth3(unit: HeadlessUnit): Promise<void> {
    await showPage(unit, 'OTH', 3);
    await unit.ticks();
}

/**
 * Nine satellites spread over the sky: RAIM is available for the approach's limit with them. Without any it is not
 */
const GOOD_SKY: readonly [number, number][] = [[0, 0], [45, 0], [45, 90], [45, 180], [45, 270], [70, 45], [70, 135], [70, 225], [70, 315]];

/**
 * Controls the prediction context of the receiver: a prediction for a time whose minute of the day `available` accepts
 * sees GOOD_SKY, any other none. The series' own code runs over it
 */
function controlSky(props: PageProps, available: (minuteOfDay: number) => boolean): void {
    const context: GPSPredictionContext = props.gps.raimPrediction;
    let time = 0;
    const good = stubSatellites(GOOD_SKY);
    vi.spyOn(context, 'setPosition').mockImplementation((_lat, _lon, _alt, t) => {
        time = t;
        return context;
    });
    vi.spyOn(context, 'predict').mockImplementation(() => context);
    vi.spyOn(context, 'getSatellites').mockImplementation(() => available(Math.floor(time / MINUTE_MS) % (24 * 60)) ? good : []);
}

/** Puts the cursor on the ETA and enters hours and minutes by the knobs, ENT last */
async function enterEta(unit: HeadlessUnit, hours: number, minutes: number): Promise<void> {
    if (!mainPage(unit).getPage().isCursorActive()) {
        unit.panel.crsr();
    }
    // Back to the mode field, where the knob stops, and on to the ETA, the second own field
    unit.panel.outer(-3);
    unit.panel.outer(2);
    await unit.ticks();
    // The first click opens 00, then the hours; the tens and the units of the minutes start at 0 by their first click
    unit.panel.inner(1);
    unit.panel.inner(hours);
    unit.panel.outer(1);
    unit.panel.inner(1);
    unit.panel.inner(Math.floor(minutes / 10));
    unit.panel.outer(1);
    unit.panel.inner(1);
    unit.panel.inner(minutes % 10);
    await unit.ticks();
    unit.panel.ent();
    await unit.ticks();
}

describe('OTH 3, the screen (the trainer, 2026-12-11, B1 and B3; 5-27)', () => {
    it('with the KAUW approach loaded: MA12m from cell 18, NAV 3\'s ETA in cells 13 to 17, the zone, RAIM Calc / In Progress', async () => {
        const {unit, props} = await kauwUnit();
        holdSeries(props);
        await showOth3(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Oth3Page);
        expect(pageRows(unit)).toEqual(['RAIM @Dest:MA12m', ` ETA: ${hm(navEta(props))} UTC `, ...CALC]);
        // No sub-pages while the series runs (the trainer: `OTH 3`, not `OTH+3`)
        expect(pageId(unit)).toBe('OTH 3 ');
    });

    it('a plan without an approach: its last waypoint, BAE', async () => {
        const {unit, props} = await kauwUnit(false);
        holdSeries(props);
        setFlightplan(props, 0, [testFacility('TRA', 'V'), testFacility('BAE', 'V')]);
        await unit.ticks(2 * CALC_TICK);
        await showOth3(unit);
        expect(pageRows(unit)).toEqual(['RAIM @Dest:BAE  ', ` ETA: ${hm(navEta(props))} UTC `, ...CALC]);
    });

    it('a Direct To off the plan: its target, bare, also with the approach loaded', async () => {
        const {unit, props} = await kauwUnit();
        holdSeries(props);
        directTo(props, here(props), testFacility('TRA', 'V'));
        await unit.ticks(2 * CALC_TICK);
        clearMessages(props);
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(-1);
        await showOth3(unit);
        expect(pageRows(unit)[0]).toBe('RAIM @Dest:TRA  ');
    });

    it('at 0 kt: the ETA dashed and RAIM Info / Not Available, no series', async () => {
        const {unit, props} = await kauwUnit(true, 0);
        const start = vi.spyOn(props.raimSeries, 'start');
        await showOth3(unit);
        expect(pageRows(unit)).toEqual(['RAIM @Dest:MA12m', ' ETA: --:-- UTC ', ...NO_INFO]);
        expect(start).not.toHaveBeenCalled();
        expect(props.raimSeries.isRunning()).toBe(false);
    });

    it('without a destination: a blank field and RAIM Info / Not Available', async () => {
        const {unit, props} = await kauwUnit(false);
        await showOth3(unit);
        expect(pageRows(unit)).toEqual(['RAIM @Dest:     ', ' ETA: --:-- UTC ', ...NO_INFO]);
        expect(props.raimSeries.isRunning()).toBe(false);
    });

    it('only the ident flashes, the suffix stays lit (the trainer: MA12 flashing, m steady)', async () => {
        const {unit, props} = await kauwUnit();
        holdSeries(props);
        await showOth3(unit);
        unit.panel.crsr();
        const looks = await flashLooks(unit);
        expect(looks.text[0].substring(18)).toBe('MA12m');
        expect(looks.lit[0].substring(18)).toBe('UUUUU');
        expect(looks.dark[0].substring(18)).toBe('uuuuU');
    });
});

describe('OTH 3, the results (5-28, figures 5-29 and 5-30; design 8.4)', () => {
    it('shows the first interval in rows 2 and 3 once the series is done, OTH+3, and the inner knob walks the screens to OTH 4', async () => {
        const {unit, props} = await kauwUnit();
        // Available up to and including 14:15, not from 14:20 on: figure 5-29
        controlSky(props, minute => minute < 14 * 60 + 20);
        await showOth3(unit);
        await enterEta(unit, 14, 15);
        unit.panel.crsr();
        await unit.ticks();
        expect(pageRows(unit).slice(2)).toEqual(CALC);
        await unit.ticks(8 * CALC_TICK);
        expect(pageRows(unit)).toEqual(['RAIM @Dest:MA12m', ' ETA: 14:15 UTC ', AVAILABLE, times('14:00', '14:20')]);
        expect(pageId(unit)).toBe('OTH+3 ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([NOT_AVAILABLE, times('14:20', '14:30'), BLANK, BLANK]);
        expect(pageId(unit)).toBe('OTH+3 ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Oth4Page);
    });

    it.each(COVERS)('$name brings back the second screen as it was (#754)', async ({cover}) => {
        const {unit, props} = await kauwUnit();
        controlSky(props, minute => minute < 14 * 60 + 20);
        await showOth3(unit);
        await enterEta(unit, 14, 15);
        unit.panel.crsr();
        await unit.ticks(8 * CALC_TICK);
        unit.panel.inner(1);
        await unit.ticks();
        const secondScreen = [NOT_AVAILABLE, times('14:20', '14:30'), BLANK, BLANK];
        expect(pageRows(unit)).toEqual(secondScreen); // Precondition
        await cover(unit);
        expect(pageRows(unit)).toEqual(secondScreen);
        expect(unit.errors).toEqual([]);
    });

    it('seven intervals: the first on screen 1, then two a screen, the last alone, and back by the inner knob', async () => {
        const {unit, props} = await kauwUnit();
        // Every other five minutes: 14:00 available, 14:05 not, and so on
        controlSky(props, minute => Math.floor(minute / 5) % 2 === 0);
        await showOth3(unit);
        await enterEta(unit, 14, 15);
        unit.panel.crsr();
        await unit.ticks(8 * CALC_TICK);
        expect(pageRows(unit).slice(2)).toEqual([AVAILABLE, times('14:00', '14:05')]);
        const screens: string[][] = [];
        for (let i = 0; i < 3; i++) {
            unit.panel.inner(1);
            await unit.ticks();
            screens.push(pageRows(unit));
        }
        expect(screens).toEqual([
            [NOT_AVAILABLE, times('14:05', '14:10'), AVAILABLE, times('14:10', '14:15')],
            [NOT_AVAILABLE, times('14:15', '14:20'), AVAILABLE, times('14:20', '14:25')],
            [NOT_AVAILABLE, times('14:25', '14:30'), AVAILABLE, times('14:30', '14:30')],
        ]);
        unit.panel.inner(-3);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe('RAIM @Dest:MA12m');
    });

    it('the hours of the times with a leading blank, in the zone shown', async () => {
        const {unit, props} = await kauwUnit();
        controlSky(props, () => true);
        await showOth3(unit);
        await enterEta(unit, 9, 5);
        unit.panel.crsr();
        await unit.ticks(8 * CALC_TICK);
        expect(pageRows(unit).slice(1)).toEqual([' ETA:  9:05 UTC ', AVAILABLE, times(' 8:50', ' 9:20')]);
        // GST, three hours behind: the times move with the zone
        props.timezones.setIndex(1);
        await unit.ticks();
        expect(pageRows(unit).slice(1)).toEqual([' ETA:  6:05 GST ', AVAILABLE, times(' 5:50', ' 6:20')]);
    });

    it('a later screen has only the mode field: CRSR puts the cursor on Leg', async () => {
        const {unit, props} = await kauwUnit();
        controlSky(props, minute => Math.floor(minute / 5) % 2 === 0);
        await showOth3(unit);
        await unit.ticks(8 * CALC_TICK);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('OTH+3 ');
        unit.panel.crsr();
        expect(await cursorAt(unit)).toBe('mode');
        unit.panel.outer(1);
        expect(await cursorAt(unit)).toBe('mode');
    });
});

describe('OTH 3, the fields (the trainer, 2026-12-11, B2)', () => {
    it('CRSR on the destination; the outer knob walks the ETA and the zone and stops there; counter-clockwise to Leg', async () => {
        const {unit, props} = await kauwUnit();
        holdSeries(props);
        await showOth3(unit);
        unit.panel.crsr();
        const walk = [await cursorAt(unit)];
        for (const step of [1, 1, 1, -1, -1, -1]) {
            unit.panel.outer(step);
            walk.push(await cursorAt(unit));
        }
        expect(walk).toEqual(['dest', 'eta', 'zone', 'zone', 'eta', 'dest', 'mode']);
    });

    it('CLR and ENT on the default destination, ETA and zone do nothing and start no series', async () => {
        const {unit, props} = await kauwUnit();
        holdSeries(props);
        await showOth3(unit);
        const rows = pageRows(unit);
        const start = vi.spyOn(props.raimSeries, 'start');
        unit.panel.crsr();
        for (let field = 0; field < 3; field++) {
            if (field > 0) {
                unit.panel.outer(1);
            }
            unit.panel.clr();
            unit.panel.clr();
            unit.panel.ent();
            await unit.ticks();
            expect(pageRows(unit)).toEqual(rows);
        }
        expect(await cursorAt(unit)).toBe('zone');
        expect(start).not.toHaveBeenCalled();
    });

    it('a typed AUW goes through VOR 1\'s approval, the ETA becomes the direct one, the cursor moves to the ETA, a series starts', async () => {
        const {unit, props, world} = await kauwUnit();
        holdSeries(props);
        await showOth3(unit);
        const start = vi.spyOn(props.raimSeries, 'start');
        unit.panel.crsr();
        await unit.ticks();
        await typeIdent(unit, 'AUW', 0, 18);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Oth3Page);
        // The ETA direct from the present position at 120 kt, on the sim's earth, independent of the unit's code
        const direct = now(props) + fromTo(here(props), at(world.auw), SIM_EARTH_NM).nm / 120 * HOUR_MS;
        expect(start).toHaveBeenCalledTimes(1);
        const [lat, lon, etaMs] = start.mock.calls[0];
        expect([lat, lon]).toEqual([world.auw.lat, world.auw.lon]);
        expect(Math.abs(etaMs - direct)).toBeLessThan(MINUTE_MS);
        expect(etaMs % MINUTE_MS).toBe(0);
        expect(pageRows(unit)).toEqual(['RAIM @Dest:AUW  ', ` ETA: ${hm(etaMs)} UTC `, ...CALC]);
        expect(await cursorAt(unit)).toBe('eta');
    });

    it('an ident nothing has: Invald / Ent, the default back and no series', async () => {
        const {unit, props} = await kauwUnit();
        holdSeries(props);
        await showOth3(unit);
        const start = vi.spyOn(props.raimSeries, 'start');
        unit.panel.crsr();
        await unit.ticks();
        await typeIdent(unit, 'QQ', 0, 18);
        unit.panel.ent();
        await unit.ticks();
        expect(scratchpad(unit)).toEqual(['Invald', ' Ent  ']);
        expect(pageRows(unit)[0]).toBe('RAIM @Dest:MA12m');
        expect(start).not.toHaveBeenCalled();
    });

    it('the ETA\'s first click opens 00:__, the hours one chunk; ENT accepts 0:19 with a leading blank and moves to the zone', async () => {
        const {unit, props} = await kauwUnit();
        holdSeries(props);
        await showOth3(unit);
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.inner(1);
        const open = await flashLooks(unit);
        expect(open.text[1].substring(7)).toBe(' ETA: 00:__ UTC ');
        expect(open.lit[1].substring(7)).toBe('......IIUUU.....');
        // The tens of the minutes give 0 at their first click
        unit.panel.outer(1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe(' ETA: 00:0_ UTC ');
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe(' ETA: 00:19 UTC ');
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe(' ETA:  0:19 UTC ');
        expect(await cursorAt(unit)).toBe('zone');
    });

    it('the zone is SET 2\'s system zone: the knob changes it at once, the ETA shown in it, and starts no series', async () => {
        const {unit, props} = await kauwUnit();
        holdSeries(props);
        await showOth3(unit);
        const eta = navEta(props);
        const start = vi.spyOn(props.raimSeries, 'start');
        unit.panel.crsr();
        unit.panel.outer(2);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe(` ETA: ${hm(eta, -180)} GST `);
        expect(props.timezones.current().code).toBe('GST');
        expect(start).not.toHaveBeenCalled();
    });
});

describe('OTH 3, the ETA (5-27; the trainer, 2026-11-25, #473; design 8.2)', () => {
    /** A Direct To 60 NM due north of the aircraft: 30 minutes at 120 kt */
    async function sixtyNmAhead(unit: HeadlessUnit, props: PageProps): Promise<void> {
        directTo(props, here(props), waypointAt('NORTH', destination(here(props), 0, 60)));
        await unit.ticks(2 * CALC_TICK);
        clearMessages(props);
    }

    it('the default ETA is kept while it is within 2 minutes of the current one and jumps with a new series beyond', async () => {
        const {unit, props} = await kauwUnit(false);
        holdSeries(props);
        await sixtyNmAhead(unit, props);
        await showOth3(unit);
        const start = vi.spyOn(props.raimSeries, 'start');
        const shown = pageRows(unit)[1];
        const builtAt = now(props) + props.memory.nav.eteToDest! * 1000;
        // 60 NM at 114.29 kt: about 1.5 minutes later than at 120 kt
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 60 / 31.5 * 60);
        await unit.ticks(2 * CALC_TICK);
        const off15 = now(props) + props.memory.nav.eteToDest! * 1000 - builtAt;
        expect(off15).toBeGreaterThan(80000);
        expect(off15).toBeLessThan(100000);
        expect(pageRows(unit)[1]).toBe(shown);
        expect(start).not.toHaveBeenCalled();
        // 60 NM at 110.77 kt: about 2.5 minutes later
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 60 / 32.5 * 60);
        await unit.ticks(2 * CALC_TICK);
        const off25 = now(props) + props.memory.nav.eteToDest! * 1000 - builtAt;
        expect(off25).toBeGreaterThan(140000);
        expect(off25).toBeLessThan(160000);
        expect(start).toHaveBeenCalledTimes(1);
        const refreshed = start.mock.calls[0][2];
        expect(Math.abs(refreshed - navEta(props))).toBeLessThanOrEqual(MINUTE_MS);
        expect(pageRows(unit)[1]).toBe(` ETA: ${hm(refreshed)} UTC `);
        expect(pageRows(unit)[1]).not.toBe(shown);
    });

    it('the default destination follows the engine\'s: a Direct To to another waypoint at the same ETA starts a series there', async () => {
        const {unit, props} = await kauwUnit(false);
        holdSeries(props);
        await sixtyNmAhead(unit, props);
        await showOth3(unit);
        expect(pageRows(unit)[0]).toBe('RAIM @Dest:NORTH');
        const eta = pageRows(unit)[1];
        const start = vi.spyOn(props.raimSeries, 'start');
        // 60 NM due east: the same ETE, so only the destination changes
        const east = waypointAt('EAST', destination(here(props), 90, 60));
        directTo(props, here(props), east);
        await unit.ticks(2 * CALC_TICK);
        clearMessages(props);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe('RAIM @Dest:EAST ');
        expect(pageRows(unit)[1]).toBe(eta);
        expect(start).toHaveBeenCalledTimes(1);
        expect(start.mock.calls[0].slice(0, 2)).toEqual([east.lat, east.lon]);
    });

    it('shown at 120 kt, then at 0 kt: the ETA and rows 2 and 3 stay as shown and no series starts (the trainer, 2026-12-11, B3)', async () => {
        const {unit, props} = await kauwUnit(false);
        holdSeries(props);
        await sixtyNmAhead(unit, props);
        await showOth3(unit);
        const rows = pageRows(unit);
        expect(rows[1]).not.toContain('--:--');
        const start = vi.spyOn(props.raimSeries, 'start');
        const cancel = vi.spyOn(props.raimSeries, 'cancel');
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 0);
        await unit.ticks(2 * CALC_TICK);
        expect(props.memory.nav.eteToDest).toBeNull();
        expect(pageRows(unit)).toEqual(rows);
        expect(start).not.toHaveBeenCalled();
        expect(cancel).not.toHaveBeenCalled();
    });

    it('an entered ETA is never refreshed', async () => {
        const {unit, props} = await kauwUnit(false);
        holdSeries(props);
        await sixtyNmAhead(unit, props);
        await showOth3(unit);
        await enterEta(unit, 19, 0);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 60);
        await unit.ticks(3 * CALC_TICK);
        expect(pageRows(unit)[1]).toBe(' ETA: 19:00 UTC ');
    });

    it('an entered ETA earlier than now is for the next day (5-27), at most 24 hours ahead', async () => {
        const {unit, props} = await kauwUnit();
        holdSeries(props);
        await showOth3(unit);
        // The fake clock starts at 2026-06-01 12:00 UTC
        expect(hm(now(props)).substring(0, 3)).toBe('12:');
        const start = vi.spyOn(props.raimSeries, 'start');
        await enterEta(unit, 11, 0);
        expect(pageRows(unit)[1]).toBe(' ETA: 11:00 UTC ');
        expect(start.mock.calls[0][2]).toBe(Date.UTC(2026, 5, 2, 11, 0));
        // A time later today is today
        await enterEta(unit, 13, 30);
        expect(start.mock.calls[1][2]).toBe(Date.UTC(2026, 5, 1, 13, 30));
    });

    it('an entered ETA in the current minute is today, the minute before it the next day', async () => {
        const {unit, props} = await kauwUnit();
        holdSeries(props);
        await showOth3(unit);
        // Into a minute after 12:00, with time to enter it before the minute ends
        for (let i = 0; i < 90 && (new Date(now(props)).getUTCMinutes() < 1 || new Date(now(props)).getUTCSeconds() > 45); i++) {
            await unit.ticks(CALC_TICK);
        }
        const minute = new Date(now(props)).getUTCMinutes();
        expect(new Date(now(props)).getUTCHours()).toBe(12);
        expect(minute).toBeGreaterThanOrEqual(1);
        const start = vi.spyOn(props.raimSeries, 'start');
        await enterEta(unit, 12, minute);
        expect(new Date(now(props)).getUTCMinutes()).toBe(minute);
        expect(start.mock.calls[0][2]).toBe(Date.UTC(2026, 5, 1, 12, minute));
        await enterEta(unit, 12, minute - 1);
        expect(start.mock.calls[1][2]).toBe(Date.UTC(2026, 5, 2, 12, minute - 1));
    });

    it('across midnight of the zone shown: 00:10 at 23:5x local is twenty minutes ahead, not a day back', async () => {
        const {unit, props} = await kauwUnit();
        holdSeries(props);
        // LCL at UTC+11:50: 12:0x UTC is 23:5x local
        props.timezones.setLocalOffsetMinutes(11 * 60 + 50);
        props.timezones.setIndex(LCL_INDEX);
        await showOth3(unit);
        expect(hm(now(props), 11 * 60 + 50).substring(0, 3)).toBe('23:');
        const start = vi.spyOn(props.raimSeries, 'start');
        await enterEta(unit, 0, 10);
        expect(pageRows(unit)[1]).toBe(' ETA:  0:10 LCL ');
        expect(start.mock.calls[0][2]).toBe(Date.UTC(2026, 5, 1, 12, 20));
        expect(start.mock.calls[0][2] - now(props)).toBeLessThan(DAY_MS);
    });
});

describe('OTH 3, when a prediction runs (design 8.3)', () => {
    it('at the build, for the destination at the ETA, with the altitude aiding and the approach\'s limit', async () => {
        const {unit, props, world} = await kauwUnit();
        holdSeries(props);
        const start = vi.spyOn(props.raimSeries, 'start');
        await showOth3(unit);
        expect(start).toHaveBeenCalledTimes(1);
        const ma12 = world.facilities.find(f => f.icaoStruct.ident === 'MA12')!;
        // The altitude input is interfaced by default and the receiver takes it: aided. 0.3 NM, the limit of APR ACTV
        expect(start.mock.calls[0]).toEqual([ma12.lat, ma12.lon, navEta(props), true, 0.3]);
    });

    it('without an altitude input the series starts unaided, and with the host link blocked too', async () => {
        // No altitude input: the unit has no pressure altitude, the receiver no aiding
        const world = approachWorld();
        const position = destination(at(world.auw), 45, 20);
        const bare = await poweredUnit({facilities: [...testDatabase(), ...world.facilities], position, panelXml: NO_ALTITUDE_INPUT});
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
        await setApproach(bare.props, world.kauw, 'VOR/D 12', 'D104U');
        await bare.unit.ticks(2 * CALC_TICK);
        holdSeries(bare.props);
        const unaided = vi.spyOn(bare.props.raimSeries, 'start');
        await showOth3(bare.unit);
        expect(bare.props.airdata.pressureAltitude).toBeNull();
        expect(unaided).toHaveBeenCalledTimes(1);
        expect(unaided.mock.calls[0][3]).toBe(false);

        // An altitude input, but the receiver's link to the host blocked: no aiding either
        const {unit, props} = await kauwUnit();
        holdSeries(props);
        expect(props.airdata.pressureAltitude).not.toBeNull(); // Precondition: only the blocked link takes the aiding
        vi.spyOn(props.gps.failures.receiverErrors, 'hostBlocked', 'get').mockReturnValue(true);
        const blocked = vi.spyOn(props.raimSeries, 'start');
        await showOth3(unit);
        expect(blocked).toHaveBeenCalledTimes(1);
        expect(blocked.mock.calls[0][3]).toBe(false);
    });

    it('the page left mid-series and shown again starts a fresh series and never shows the old result', async () => {
        const {unit, props} = await kauwUnit();
        controlSky(props, () => true);
        const computed = () => props.raimSeries.results().filter(r => r !== null).length;
        await showOth3(unit);
        await unit.ticks(3 * CALC_TICK);
        expect(computed()).toBeGreaterThanOrEqual(3);
        const start = vi.spyOn(props.raimSeries, 'start');
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.inner(-1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Oth3Page);
        expect(start).toHaveBeenCalledTimes(1);
        expect(pageRows(unit).slice(2)).toEqual(CALC);
        // At most the calculation tick of this display tick has computed a sample of the new series
        expect(computed()).toBeLessThanOrEqual(1);
        await unit.ticks(8 * CALC_TICK);
        expect(pageRows(unit)[2]).toBe(AVAILABLE);
    });

    it('a new series after a done one shows its own result, never the old one', async () => {
        const {unit, props} = await kauwUnit();
        controlSky(props, minute => minute < 14 * 60 + 20);
        await showOth3(unit);
        await enterEta(unit, 14, 15);
        await unit.ticks(8 * CALC_TICK);
        expect(pageRows(unit).slice(2)).toEqual([AVAILABLE, times('14:00', '14:20')]);
        expect(pageId(unit)).toBe('*CRSR*');
        await enterEta(unit, 13, 0);
        expect(pageRows(unit).slice(2)).toEqual(CALC);
        await unit.ticks(8 * CALC_TICK);
        expect(pageRows(unit).slice(1)).toEqual([' ETA: 13:00 UTC ', AVAILABLE, times('12:45', '13:15')]);
        unit.panel.crsr();
        await unit.ticks();
        // One interval: one screen
        expect(pageId(unit)).toBe('OTH 3 ');
    });

    it('a page left with its result done shows In Progress again when it is shown again', async () => {
        const {unit, props} = await kauwUnit();
        controlSky(props, () => true);
        await showOth3(unit);
        await unit.ticks(8 * CALC_TICK);
        expect(pageRows(unit)[2]).toBe(AVAILABLE);
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageRows(unit).slice(2)).toEqual(CALC);
    });

    it('leaving the page stops the series', async () => {
        const {unit, props} = await kauwUnit();
        holdSeries(props);
        await showOth3(unit);
        expect(props.raimSeries.isRunning()).toBe(true);
        unit.panel.inner(1);
        await unit.ticks();
        expect(props.raimSeries.isRunning()).toBe(false);
    });

    it('a refresh of the default ETA on a later screen starts a new series and goes back to the first screen', async () => {
        const {unit, props} = await kauwUnit(false);
        controlSky(props, minute => Math.floor(minute / 5) % 2 === 0);
        directTo(props, here(props), waypointAt('NORTH', destination(here(props), 0, 60)));
        await unit.ticks(2 * CALC_TICK);
        clearMessages(props);
        await showOth3(unit);
        await unit.ticks(8 * CALC_TICK);
        unit.panel.inner(2);
        await unit.ticks();
        expect(pageRows(unit)[0]).not.toContain('RAIM');
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 100);
        await unit.ticks(2 * CALC_TICK);
        expect(pageId(unit)).toBe('OTH 3 ');
        expect(pageRows(unit)[0]).toBe('RAIM @Dest:NORTH');
    });

    it('the series is ticked in the calculation tick right after the inputs', async () => {
        const {unit} = await kauwUnit(false);
        const calculations = (unit.core as unknown as { tickController: { calcTickables: unknown[] } }).tickController.calcTickables;
        const inputs = calculations.findIndex(t => t instanceof InputsTick);
        expect(inputs).not.toBe(-1);
        expect(calculations[inputs + 1]).toBe(unit.props().raimSeries);
    });
});
