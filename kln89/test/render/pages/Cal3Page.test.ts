import {describe, expect, it} from 'vitest';
import {TimeStamp} from '@klncore/data/Time';
import {HeadlessUnit} from '../../harness/boot';
import {flashLooks, mainPage, powerCycleToFrame, poweredUnitWithoutFix} from '../../harness/pages';
import {showPage} from '../../harness/waypointPages';
import {CALC_TICK} from '../../harness/nearest';
import {cursorCells, KEY, page} from '../../harness/trip';
import {PageProps} from '../../../src/pages/Page';
import {Cal3Page} from '../../../src/pages/Cal3Page';
import {LCL_INDEX} from '../../../src/data/Timezones';

/*
 * CAL 3, the alarm and the elapsed time (4-25, 4-26, B-6; the KLN 89 trainer, 2026-12-09, report-session-15-cal.md,
 * section 4; design of session 15, sections 3a and 9). Cells are the screen's, 0 to 22; the page area is 7 to 22. The
 * unit has no fix, so that the clock is the one the test sets, stepping a second per calculation tick; the zone is EST,
 * UTC-5, so that every time shown is five hours behind the UTC the test computes.
 */

const MINUTE_MS = 60000;
/** EST in the zone list of SET 2 */
const EST = 5;
/** EDT, the zone after EST */
const EDT_CODE = 'EDT';
const MESSAGE_PROMPT = '\uE014\uE015';
const BLANK_ROW = ' '.repeat(23);

/** 2026-12-09 15:20:30 UTC: 1020 in EST */
const START = Date.UTC(2026, 11, 9, 15, 20, 30);

function texts(props: PageProps): string[] {
    return props.messageHandler.getMessages().map(m => m.message.join('/'));
}

/**
 * A unit without a fix at CAL 3, the clock at the time given, set before the first calculation tick
 * @param storage the stored settings, the zone EST when not given
 */
async function cal3Unit(clock: number = START, storage: Record<string, unknown> = {[KEY + 'timezone']: EST}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const {unit, props} = await poweredUnitWithoutFix({storage});
    props.clock.set(TimeStamp.create(clock));
    await showPage(unit, 'CAL', 3);
    await unit.ticks();
    return {unit, props};
}

/** Calculation ticks until the clock reads the time given or later */
async function runUntil(unit: HeadlessUnit, props: PageProps, utc: number): Promise<void> {
    for (let i = 0; i < 200 && props.clock.now().getTimestamp() < utc; i++) {
        await unit.ticks(CALC_TICK);
    }
    expect(props.clock.now().getTimestamp()).toBeGreaterThanOrEqual(utc);
}

/** CRSR, then the outer knob the steps given: 0 is the zone, 1 the alarm hours ... 5 Elapsed */
async function cursorTo(unit: HeadlessUnit, steps: number): Promise<void> {
    unit.panel.crsr();
    for (let i = 0; i < steps; i++) {
        unit.panel.outer(1);
    }
    await unit.ticks();
}

describe('CAL 3, the layout', () => {
    it('shows the time in the zone, no alarm and Elapsed 0:00; the page id CAL 3', async () => {
        const {unit} = await cal3Unit();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Cal3Page);
        expect(page(unit)).toEqual([
            'Time  EST  1020 ',
            'Alarm at:  ---- ',
            '      in:  -:-- ',
            'Elapsed    0:00 ',
        ]);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('CAL 3 ');
        expect(unit.errors).toEqual([]);
    });

    it('shows the alarm in the zone and the time to it', async () => {
        const {unit, props} = await cal3Unit();
        props.calTimers.stepAlarmHours(1);
        props.calTimers.stepAlarmMinutes(1);
        await unit.ticks();
        expect(page(unit).slice(1, 3)).toEqual(['Alarm at:  1121 ', '      in:  1:01 ']);
    });

    it('shows Elapsed h:mm in 18-21, from 10:00 on into cell 17, and dashes from 100 hours (a call)', async () => {
        const {unit, props} = await cal3Unit();
        const shown: string[] = [];
        for (const minutes of [39, 599, 600, 5999, 6000]) {
            props.memory.cal.elapsedMinutes = minutes;
            await unit.ticks();
            shown.push(page(unit)[3]);
        }
        expect(shown).toEqual([
            'Elapsed    0:39 ',
            'Elapsed    9:59 ',
            'Elapsed   10:00 ',
            'Elapsed   99:59 ',
            'Elapsed   --:-- ',
        ]);
    });
});

describe('CAL 3, the cursor and the knobs', () => {
    it('lands on the zone and walks Leg, the zone, the alarm hours and minutes, the in hours and minutes, Elapsed', async () => {
        const {unit} = await cal3Unit();
        unit.panel.crsr();
        const cells: string[][] = [await cursorCells(unit)];
        for (const direction of [-1, -1, 1, 1, 1, 1, 1, 1, 1]) {
            unit.panel.outer(direction);
            cells.push(await cursorCells(unit));
        }
        expect(cells).toEqual([
            ['r0 13-15'], ['r2 3-5'], ['r2 3-5'], ['r0 13-15'], ['r1 18-19'], ['r1 20-21'], ['r2 18-18'], ['r2 20-21'],
            ['r3 18-21'], ['r3 18-21'],
        ]);
    });

    it('underlines Elapsed in 17-21 from 10:00 on (a call)', async () => {
        const {unit, props} = await cal3Unit();
        props.memory.cal.elapsedMinutes = 600;
        await cursorTo(unit, 5);
        expect(await cursorCells(unit)).toEqual(['r3 17-21']);
    });

    it('steps at and in as one value, at once: the at hours and minutes, the in hours wrapping, the in minutes without carry', async () => {
        const {unit} = await cal3Unit();
        const rows = () => page(unit).slice(1, 3);
        await cursorTo(unit, 1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(rows()).toEqual(['Alarm at:  1120 ', '      in:  1:00 ']);

        unit.panel.outer(1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(rows()).toEqual(['Alarm at:  1121 ', '      in:  1:01 ']);
        unit.panel.inner(-1);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(rows()).toEqual(['Alarm at:  1119 ', '      in:  0:59 ']);

        unit.panel.outer(1);
        unit.panel.inner(-1);
        await unit.ticks();
        // 15:20 UTC and 9:59 is 01:19 UTC, 20:19 in EST
        expect(rows()).toEqual(['Alarm at:  2019 ', '      in:  9:59 ']);

        unit.panel.outer(1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(rows()).toEqual(['Alarm at:  1920 ', '      in:  9:00 ']);
        expect(unit.errors).toEqual([]);
    });

    it('wraps the alarm minutes within the hour shown in LCL +05:30: 2059 up is 2000, and back down 2059', async () => {
        // 15:20:30 UTC is 20:50 in LCL +05:30. The hour shown is 20 in LCL, which is 14:30 to 15:29 in
        // UTC: two UTC hours, so a wrap of the minutes in UTC would show 2100 after 2059
        const {unit} = await cal3Unit(START, {[KEY + 'timezone']: LCL_INDEX, [KEY + 'localTimeOffset']: 330});
        expect(page(unit)[0]).toBe('Time  LCL  2050 ');
        await cursorTo(unit, 2);
        unit.panel.inner(9);
        await unit.ticks();
        const shown: string[] = [page(unit)[1]];
        unit.panel.inner(1);
        await unit.ticks();
        shown.push(page(unit)[1]);
        unit.panel.inner(-1);
        await unit.ticks();
        shown.push(page(unit)[1]);
        expect(shown).toEqual(['Alarm at:  2059 ', 'Alarm at:  2000 ', 'Alarm at:  2059 ']);
        expect(unit.errors).toEqual([]);
    });

    it('the first click on the in hours gives 1:00, and the alarm follows', async () => {
        const {unit} = await cal3Unit();
        await cursorTo(unit, 3);
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit).slice(1, 3)).toEqual(['Alarm at:  1120 ', '      in:  1:00 ']);
    });

    it('CLR and ENT on the alarm fields change nothing, and the cursor stays', async () => {
        const {unit, props} = await cal3Unit();
        props.calTimers.stepInHours(1);
        props.calTimers.stepInMinutes(1);
        await unit.ticks();
        const before = page(unit);
        expect(before.slice(1, 3)).toEqual(['Alarm at:  1121 ', '      in:  1:01 ']);
        const cells = [['r1 18-19'], ['r1 20-21'], ['r2 18-18'], ['r2 20-21']];
        for (let field = 0; field < 4; field++) {
            await cursorTo(unit, field + 1);
            unit.panel.clr();
            await unit.ticks();
            unit.panel.ent();
            await unit.ticks();
            expect(page(unit)).toEqual(before);
            expect(await cursorCells(unit)).toEqual(cells[field]);
            unit.panel.crsr();
            await unit.ticks();
        }
        expect(props.memory.cal.alarmArmed).toBe(true);
        expect(props.memory.cal.alarmMinute).toBe(16 * 60 + 21);
    });

    it('CLR on Elapsed resets it to 0:00; the inner knob and ENT do nothing there', async () => {
        const {unit, props} = await cal3Unit();
        props.memory.cal.elapsedMinutes = 39;
        await cursorTo(unit, 5);
        unit.panel.inner(1);
        unit.panel.inner(-1);
        unit.panel.inner(-1);
        unit.panel.ent();
        await unit.ticks();
        expect(page(unit)[3]).toBe('Elapsed    0:39 ');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Cal3Page);
        expect(await cursorCells(unit)).toEqual(['r3 18-21']);
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[3]).toBe('Elapsed    0:00 ');
        expect(props.memory.cal.elapsedMinutes).toBe(0);
    });

    it('the zone on CAL 3 is the system zone: the inner knob changes it for SET 2, and the times shown follow', async () => {
        const {unit, props} = await cal3Unit();
        props.calTimers.stepAlarmHours(1);
        await cursorTo(unit, 0);
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit).slice(0, 2)).toEqual([`Time  ${EDT_CODE}  1120 `, 'Alarm at:  1220 ']);
        expect(props.userSettings.getSetting('timezone').get()).toBe(EST + 1);
        unit.panel.crsr();
        await showPage(unit, 'SET', 2);
        await unit.ticks();
        expect(page(unit)[1].substring(13)).toBe(EDT_CODE);
    });
});

describe('CAL 3, the alarm reached and the elapsed time running', () => {
    it('flashes the M, lists *Timer Expired, and shows in 0:00 for the rest of the minute, then -:-- with the alarm kept', async () => {
        const {unit, props} = await cal3Unit();
        props.calTimers.stepInMinutes(1);
        await unit.ticks();
        expect(page(unit)[2]).toBe('      in:  0:01 ');
        const alarm = Date.UTC(2026, 11, 9, 15, 21, 0);
        for (let i = 0; i < 200 && props.clock.now().getTimestamp() < alarm; i++) {
            expect(texts(props)).toEqual([]);
            await unit.ticks(CALC_TICK);
        }
        // Posted in the calculation tick that reaches the minute
        expect(props.clock.now().getTimestamp()).toBeLessThan(alarm + 2000);
        expect(texts(props)).toEqual(['Timer Expired']);

        const looks = await flashLooks(unit);
        expect(looks.text[2].substring(0, 2)).toBe(MESSAGE_PROMPT);
        expect([looks.lit[2].substring(0, 2), looks.dark[2].substring(0, 2)]).toEqual(['II', 'BB']);
        expect(page(unit).slice(1, 3)).toEqual(['Alarm at:  1021 ', '      in:  0:00 ']);

        unit.panel.msg();
        await unit.ticks();
        expect(unit.screen.text()).toEqual([`*Timer Expired${' '.repeat(9)}`, BLANK_ROW, BLANK_ROW, BLANK_ROW]);
        unit.panel.msg();
        await unit.ticks(CALC_TICK);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Cal3Page);
        expect(page(unit).slice(1, 3)).toEqual(['Alarm at:  1021 ', '      in:  0:00 ']);

        await runUntil(unit, props, alarm + MINUTE_MS);
        await unit.ticks();
        expect(page(unit).slice(1, 3)).toEqual(['Alarm at:  1021 ', '      in:  -:-- ']);
        expect(texts(props)).toEqual([]);
    });

    it('counts Elapsed with the clock\'s minute', async () => {
        const {unit, props} = await cal3Unit(Date.UTC(2026, 11, 9, 15, 20, 50));
        await runUntil(unit, props, Date.UTC(2026, 11, 9, 15, 21, 0));
        await unit.ticks();
        expect(page(unit)[3]).toBe('Elapsed    0:01 ');
        await runUntil(unit, props, Date.UTC(2026, 11, 9, 15, 21, 30));
        await unit.ticks();
        expect(page(unit)[3]).toBe('Elapsed    0:01 ');
    });

    it('a power cycle clears the alarm and restarts Elapsed, and the cleared alarm raises nothing', async () => {
        const {unit, props} = await cal3Unit(Date.UTC(2026, 11, 9, 15, 20, 0));
        props.calTimers.stepInMinutes(1);
        props.memory.cal.elapsedMinutes = 39;
        await unit.ticks();
        expect(page(unit).slice(1, 4)).toEqual(['Alarm at:  1021 ', '      in:  0:01 ', 'Elapsed    0:39 ']);

        await powerCycleToFrame(unit);
        await showPage(unit, 'CAL', 3);
        await unit.ticks();
        expect(page(unit).slice(1, 4)).toEqual(['Alarm at:  ---- ', '      in:  -:-- ', 'Elapsed    0:00 ']);

        await runUntil(unit, props, Date.UTC(2026, 11, 9, 15, 21, 10));
        expect(texts(props).filter(text => text === 'Timer Expired')).toEqual([]);
    });
});
