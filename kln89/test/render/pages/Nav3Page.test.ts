import {afterEach, describe, expect, it} from 'vitest';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {HeadlessUnit} from '../../harness/boot';
import {flashLooks, mainPage, powerCycleToFrame, poweredUnit} from '../../harness/pages';
import {PageProps} from '../../../src/pages/Page';
import {pageMask, pageRows, showPage} from '../../harness/waypointPages';
import {clearMessages, directTo, temporary, waypointAt} from '../../harness/navigation';
import {setFlightplan} from '../../harness/flightplan';
import {destination, Position} from '../../harness/geo';
import {CALC_TICK} from '../../harness/nearest';
import {LCL_INDEX} from '../../../src/data/Timezones';
import {Nav3Page} from '../../../src/pages/Nav3Page';

afterEach(() => {
    coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 0);
});

/*
 * NAV 3, the times (KLN 89 3-40; the KLN 89 trainer, 2026-12-06, docs/kln89-trainer-data/2026-12-06/report-session-8b-nav.md,
 * question 2; design of session 8b, sections 3 and 9). The page area's columns are the screen's cells less 7: `Time` 0-3,
 * the zone 6-8, the times 11-14, the ident 4-9, `Flight`'s H:MM 10-14.
 */

const MINUTE_MS = 60000;

/** HHMM of a time in UTC shifted by an offset, computed here and not by the unit's zones */
function hhmm(utcMs: number, offsetMinutes = 0): string {
    const date = new Date(utcMs + offsetMinutes * MINUTE_MS);
    return String(date.getUTCHours()).padStart(2, '0') + String(date.getUTCMinutes()).padStart(2, '0');
}

function now(props: PageProps): number {
    return props.clock.now().getTimestamp();
}

function here(props: PageProps): Position {
    return {lat: props.gps.coords.lat, lon: props.gps.coords.lon};
}

/** A unit with a fix at NAV 3, at 0 kt */
async function nav3Unit(start?: Date): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await poweredUnit({start});
    coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 0);
    await showPage(booted.unit, 'NAV', 3);
    await booted.unit.ticks(2 * CALC_TICK);
    return booted;
}

/** Calculation ticks until the flight timer has counted the seconds */
async function flyUntil(unit: HeadlessUnit, props: PageProps, seconds: number): Promise<void> {
    for (let i = 0; i < 1000 && props.memory.flightTimer.flightSeconds < seconds; i++) {
        await unit.ticks(CALC_TICK);
    }
    expect(props.memory.flightTimer.flightSeconds).toBe(seconds);
}

/**
 * A Direct To to a waypoint due north whose ETE at 120 kt ends 40 s into a minute some ten minutes ahead, so that the
 * ETA's minute differs between a truncation and a rounding, and a few seconds of ticks change neither
 */
async function directToAhead(unit: HeadlessUnit, props: PageProps, ident: string): Promise<void> {
    const start = now(props);
    const arrival = Math.floor(start / MINUTE_MS) * MINUTE_MS + 10 * MINUTE_MS + 40000;
    const nm = (arrival - start) / 3600000 * 120;
    directTo(props, here(props), waypointAt(ident, destination(here(props), 0, nm)));
    await unit.ticks(2 * CALC_TICK);
    clearMessages(props);
    await unit.ticks();
}

/** The arrival at 120 kt over the engine's distance, in UTC */
function arrivalMs(props: PageProps): number {
    return now(props) + props.memory.nav.distToActive! / 120 * 3600000;
}

describe('NAV 3, the cells (the trainer, 2026-12-06)', () => {
    it('nothing active at 0 kt: the time, dashed departure, ETA and flight time', async () => {
        const {unit, props} = await nav3Unit();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav3Page);
        expect(pageRows(unit)).toEqual([
            `Time  UTC  ${hhmm(now(props))} `,
            'Depart     ---- ',
            'ETA ------ ---- ',
            'Flight    --:-- ',
        ]);
    });

    it('a Direct To at 0 kt names the waypoint and dashes its ETA (the trainer: `----` at a groundspeed of 0)', async () => {
        const {unit, props} = await nav3Unit();
        await directToAhead(unit, props, 'OBK');
        expect(pageRows(unit)[2]).toBe('ETA OBK    ---- ');
        await directToAhead(unit, props, 'LAIKE');
        expect(pageRows(unit)[2]).toBe('ETA LAIKE  ---- ');
    });

    it('the ETA is the time now plus NAV 1\'s ETE, its minute truncated (a call: a clock\'s minute), dashed again at 0 kt', async () => {
        const {unit, props} = await nav3Unit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
        await directToAhead(unit, props, 'OBK');
        const eta = hhmm(arrivalMs(props));
        // About 40 s into the minute: a rounding would show the next minute
        expect(hhmm(arrivalMs(props) + 30000)).not.toBe(eta);
        expect(pageRows(unit)[2]).toBe(`ETA OBK    ${eta} `);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 0);
        await unit.ticks(2 * CALC_TICK);
        expect(pageRows(unit)[2]).toBe('ETA OBK    ---- ');
    });

    // The page shows a time of day; the KLN 90B's SimVar GPS ETA, which is not wrapped, is another matter (#599)
    it('the ETA after midnight UTC is the time of the next day', async () => {
        const {unit, props} = await nav3Unit(new Date('2026-06-01T23:55:00Z'));
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
        await directToAhead(unit, props, 'OBK');
        expect(pageRows(unit)[0]).toBe('Time  UTC  2355 '); // Precondition: it is still before midnight
        // directToAhead's arrival, 10 minutes and 40 seconds after the full minute
        expect(pageRows(unit)[2]).toBe('ETA OBK    0005 ');
    });

    it('the ETA is dashed where NAV 1\'s ETE is: from 100 hours on (a call: the KLN 90B\'s rule)', async () => {
        const {unit, props} = await nav3Unit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 5);
        // 600 NM at 5 kt are 120 h
        directTo(props, here(props), waypointAt('FAR', destination(here(props), 0, 600)));
        await unit.ticks(2 * CALC_TICK);
        expect(props.memory.nav.eteToActive).not.toBeNull();
        expect(pageRows(unit)[2]).toBe('ETA FAR    ---- ');
    });

    it('moving at 120 kt: the departure at once, the flight time in hours and truncated minutes', async () => {
        const {unit, props} = await nav3Unit();
        const before = now(props);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
        await flyUntil(unit, props, 1);
        await unit.ticks();
        // The departure is the time of the first tick above 30 kt (3-40)
        const departure = props.memory.flightTimer.departure!.getTimestamp();
        expect(departure).toBeGreaterThanOrEqual(before);
        expect(departure).toBeLessThanOrEqual(before + 2000);
        // The trainer showed `Depart` and `Flight 0:00` at once
        expect(pageRows(unit)[1]).toBe(`Depart     ${hhmm(departure)} `);
        expect(pageRows(unit)[3]).toBe('Flight     0:00 ');
        await flyUntil(unit, props, 59);
        await unit.ticks();
        expect(pageRows(unit)[3]).toBe('Flight     0:00 ');
        await flyUntil(unit, props, 60);
        await unit.ticks();
        expect(pageRows(unit)[3]).toBe('Flight     0:01 ');
        await flyUntil(unit, props, 119);
        await unit.ticks();
        expect(pageRows(unit)[3]).toBe('Flight     0:01 ');
        await flyUntil(unit, props, 120);
        await unit.ticks();
        expect(pageRows(unit)[3]).toBe('Flight     0:02 ');
        expect(pageRows(unit)[1]).toBe(`Depart     ${hhmm(departure)} `);
    });

    it('the flight time of ten hours and more fills the five cells (a call)', async () => {
        const {unit, props} = await nav3Unit();
        props.memory.flightTimer.departure = props.clock.now();
        props.memory.flightTimer.flightSeconds = 10 * 3600 + 5 * 60 + 59;
        await unit.ticks();
        expect(pageRows(unit)[3]).toBe('Flight    10:05 ');
    });
});

/**
 * FPL 0 of three waypoints PA, PB and PC on a line due north, the last 40 s into a minute some ten minutes ahead at
 * 120 kt (as directToAhead), and the leg at `active` flown from the aircraft's position. Returns the whole distance.
 */
async function planAhead(unit: HeadlessUnit, props: PageProps, active: number): Promise<number> {
    const start = now(props);
    const arrival = Math.floor(start / MINUTE_MS) * MINUTE_MS + 10 * MINUTE_MS + 40000;
    const nm = (arrival - start) / 3600000 * 120;
    const legs = [1 / 3, 2 / 3, 1].map((part, i) => waypointAt(`P${'ABC'[i]}`, destination(here(props), 0, nm * part)));
    setFlightplan(props, 0, legs);
    props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(here(props)), active);
    await unit.ticks(2 * CALC_TICK);
    clearMessages(props);
    await unit.ticks();
    return nm;
}

describe('NAV 3, the destination of FPL 0 (the trainer; design of session 10, section 12)', () => {
    it('names the last waypoint of FPL 0 while a plan leg is active', async () => {
        const {unit, props} = await nav3Unit();
        await planAhead(unit, props, 0);
        expect(props.memory.nav.activeWaypoint.getActiveWpt()?.icaoStruct.ident).toBe('PA');
        expect(pageRows(unit)[2]).toBe('ETA PC     ---- ');
    });

    it('also during a Direct To to a waypoint of the plan', async () => {
        const {unit, props} = await nav3Unit();
        await planAhead(unit, props, 1);
        expect(props.memory.nav.activeWaypoint.getActiveWpt()?.icaoStruct.ident).toBe('PB');
        expect(pageRows(unit)[2]).toBe('ETA PC     ---- ');
    });

    it('names the target of a Direct To off the plan', async () => {
        const {unit, props} = await nav3Unit();
        await planAhead(unit, props, 0);
        await directToAhead(unit, props, 'OBK');
        expect(pageRows(unit)[2]).toBe('ETA OBK    ---- ');
    });

    it('the ETA is the time at the destination: along the legs at the groundspeed, not at the active waypoint', async () => {
        const {unit, props} = await nav3Unit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
        const nm = await planAhead(unit, props, 0);
        const eta = hhmm(now(props) + nm / 120 * 3600000);
        // About 40 s into the minute, and the active waypoint is a third of the way: its time is minutes earlier
        expect(hhmm(now(props) + nm / 120 * 3600000 + 30000)).not.toBe(eta);
        expect(pageRows(unit)[2]).toBe(`ETA PC     ${eta} `);
        expect(eta).not.toBe(hhmm(arrivalMs(props)));
    });
});

describe('NAV 3, the zone (the trainer, 2026-12-06)', () => {
    it('CRSR lands on the zone, the only field: the outer knob stays on it', async () => {
        const {unit} = await nav3Unit();
        unit.panel.crsr();
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('......UUU.......');
        expect(pageMask(unit).slice(1).join('')).not.toMatch(/[UuIB]/);
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('......UUU.......');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav3Page);
    });

    it('counter-clockwise from the zone the outer knob reaches Leg and stops; clockwise returns to the zone (the trainer, 2026-12-08)', async () => {
        const {unit} = await nav3Unit();
        unit.panel.crsr();
        unit.panel.outer(-1);
        let looks = await flashLooks(unit);
        expect(looks.lit.map(row => row.substring(7))).toEqual(Array(4).fill('.'.repeat(16)));
        expect(looks.text[2].substring(3, 6)).toBe('Leg');
        expect(looks.lit[2].substring(3, 6)).toBe('UUU');
        unit.panel.outer(-1);
        looks = await flashLooks(unit);
        expect(looks.lit[2].substring(3, 6)).toBe('UUU');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav3Page);
        unit.panel.outer(1);
        looks = await flashLooks(unit);
        expect(looks.lit[2].substring(3, 6)).toBe('...');
        expect(looks.lit[0].substring(7)).toBe('......UUU.......');
    });

    it('the inner knob changes the zone at once: the time, the departure and the ETA follow, and SET 2 shows it', async () => {
        const {unit, props} = await nav3Unit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
        await directToAhead(unit, props, 'OBK');
        const departure = props.memory.flightTimer.departure!.getTimestamp();
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        // GST is UTC-3 (the trainer: `Time  GST  1930`, `Depart     1924`, `ETA OBK    2016`), with no ENT
        expect(pageRows(unit)[0]).toBe(`Time  GST  ${hhmm(now(props), -180)} `);
        expect(pageRows(unit)[1]).toBe(`Depart     ${hhmm(departure, -180)} `);
        expect(pageRows(unit)[2]).toBe(`ETA OBK    ${hhmm(arrivalMs(props), -180)} `);

        unit.panel.crsr();
        await showPage(unit, 'SET', 2);
        expect(pageRows(unit)[1].substring(13)).toBe('GST');
    });

    it('a local zone with a half hour shifts the time, the departure and the ETA', async () => {
        const {unit, props} = await nav3Unit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
        await directToAhead(unit, props, 'OBK');
        const departure = props.memory.flightTimer.departure!.getTimestamp();
        props.timezones.setLocalOffsetMinutes(330);
        props.timezones.setIndex(LCL_INDEX);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(`Time  LCL  ${hhmm(now(props), 330)} `);
        expect(pageRows(unit)[1]).toBe(`Depart     ${hhmm(departure, 330)} `);
        expect(pageRows(unit)[2]).toBe(`ETA OBK    ${hhmm(arrivalMs(props), 330)} `);
    });
});

describe('the status column over NAV 3', () => {
    it('shows the active ident in row 1, dashes with nothing active (the trainer, 2026-12-06)', async () => {
        const {unit, props} = await nav3Unit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
        await unit.ticks(2 * CALC_TICK);
        expect(unit.screen.text()[1].substring(0, 6)).toBe('------');
        directTo(props, here(props), waypointAt('NAVWP', destination(here(props), 0, 30)));
        clearMessages(props);
        await unit.ticks(CALC_TICK);
        expect(unit.screen.text()[1].substring(0, 6)).toBe('NAVWP ');
    });
});

describe('NAV 3 over a power cycle (design of session 8b, section 9)', () => {
    it('a power-on dashes the departure and the flight time', async () => {
        const {unit, props} = await nav3Unit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
        await flyUntil(unit, props, 3);
        await unit.ticks();
        expect(pageRows(unit)[3]).toBe('Flight     0:00 ');
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 0);
        await unit.ticks(2 * CALC_TICK);
        await powerCycleToFrame(unit);
        await showPage(unit, 'NAV', 3);
        await unit.ticks(2 * CALC_TICK);
        expect(pageRows(unit)[1]).toBe('Depart     ---- ');
        expect(pageRows(unit)[3]).toBe('Flight    --:-- ');
    });
});
