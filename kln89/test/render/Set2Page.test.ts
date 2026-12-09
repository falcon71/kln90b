import {afterEach, describe, expect, it, vi} from 'vitest';
import {TimeStamp} from '@klncore/data/Time';
import {flashLooks, loseFix, mainPage, powerCycleToFrame, poweredUnit, poweredUnitWithoutFix} from '../harness/pages';
import {HeadlessUnit} from '../harness/boot';
import {PageProps} from '../../src/pages/Page';
import {Set2Page} from '../../src/pages/Set2Page';
import {Subscription} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {clearMessages, directTo, waypointAt} from '../harness/navigation';
import {destination, fromTo, Position} from '../harness/geo';
import {CALC_TICK} from '../harness/nearest';

afterEach(() => {
    vi.restoreAllMocks();
});

const KEY = 'KLN89.TEST.profile_1.';
/** The clock reads 04 DEC 26 22:33:14 UTC from the boot to the first calculation tick */
const CLOCK = Date.UTC(2026, 11, 4, 22, 33, 14);
const ENT_PROMPT = '\uE010\uE011';
const DOTS = '.'.repeat(23);
/** The dot column of the page bar over SET */
const SET_BAR = 136;

/**
 * Boots a powered unit at NAV 1 whose receiver has no fix, sets the clock to the given time and turns the knobs as a
 * pilot does to SET 2: the outer knob three types on to SET, the inner knob one page on. 500 ms have passed since the
 * boot when it returns. The clock is set before the first calculation tick, which comes 1 s after the boot and steps it
 * by a second, as every later one does: the time shown is the given time and the whole seconds since the boot
 */
async function set2Unit(storage: Record<string, unknown> = {}, clock: number = CLOCK): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const {unit, props} = await poweredUnitWithoutFix({storage});
    props.clock.set(TimeStamp.create(clock));
    await toSet2(unit);
    return {unit, props};
}

/** From the frame at NAV 1 to SET 2, and one display tick */
async function toSet2(unit: HeadlessUnit): Promise<void> {
    unit.panel.outer(3);
    unit.panel.inner(1);
    await unit.ticks();
}

/** The page area's rows */
function page(unit: HeadlessUnit): string[] {
    return unit.screen.text().map(row => row.substring(7));
}

/**
 * The cells the cursor underlines, read on a lit tick of the next four: `r<row> <first>-<last>`, one entry per run. The
 * seconds may change in these ticks, so flashLooks, which wants one text, does not fit
 */
async function cursorCells(unit: HeadlessUnit): Promise<string[]> {
    let lit: string[] | null = null;
    for (let i = 0; i < 4; i++) {
        await unit.ticks();
        const mask = unit.screen.mask();
        if (lit === null && !/[uB]/.test(mask.join(''))) {
            lit = mask;
        }
    }
    const runs: string[] = [];
    lit!.forEach((row, index) => {
        for (const match of row.matchAll(/U+/g)) {
            runs.push(`r${index} ${match.index}-${match.index! + match[0].length - 1}`);
        }
    });
    return runs;
}

/** The cursor's cells after each click of the outer knob in the given direction */
async function walk(unit: HeadlessUnit, direction: number, clicks: number): Promise<string[][]> {
    const cells: string[][] = [];
    for (let i = 0; i < clicks; i++) {
        unit.panel.outer(direction);
        cells.push(await cursorCells(unit));
    }
    return cells;
}

describe('SET 2', () => {
    it('shows the date, the time with its seconds, the zone, its name line and the magnetic variation', async () => {
        const {unit} = await set2Unit();
        expect(unit.screen.text()).toEqual([
            '--.-nm|DATE 04 DEC 26  ',
            '------|TIME 2233:14 UTC',
            '   Leg|Cord Univers/Z  ',
            'SET 2 |Mag Var: >Auto  ',
        ]);
        expect(unit.screen.mask()).toEqual([DOTS, DOTS, DOTS, DOTS]);
        expect(unit.screen.pageBarColumn()).toBe(SET_BAR);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set2Page);
        expect(unit.errors).toEqual([]);
    });

    it('runs the seconds', async () => {
        const {unit} = await set2Unit();
        await unit.advance(1000);
        expect(page(unit)[1]).toBe('TIME 2233:15 UTC');
        await unit.advance(60000);
        expect(page(unit)[1]).toBe('TIME 2234:15 UTC');
    });

    it('shows the name line of the zone', async () => {
        const lines: string[][] = [];
        for (const zone of [3, 13, 18]) {
            const {unit} = await set2Unit({[KEY + 'timezone']: zone});
            lines.push(page(unit).slice(0, 3));
        }
        expect(lines).toEqual([
            ['DATE 04 DEC 26  ', 'TIME 1833:14 ATS', ' Atlantic Std   '],
            ['DATE 04 DEC 26  ', 'TIME 1333:14 AKS', '  Alaska Std    '],
            ['DATE 04 DEC 26  ', 'TIME 1233:14 SDT', '  Samoa Day     '],
        ]);
    });

    it('shows LCL with its offset in the name line, and the date of the zone', async () => {
        const {unit} = await set2Unit({[KEY + 'timezone']: 19, [KEY + 'localTimeOffset']: 330});
        expect(page(unit).slice(0, 3)).toEqual(['DATE 05 DEC 26  ', 'TIME 0403:14 LCL', 'Local=UTC+05:30 ']);
    });

    it('changes the time, the date and the name line at once with the zone, and wraps from UTC to LCL', async () => {
        const {unit} = await set2Unit({[KEY + 'localTimeOffset']: -630});
        unit.panel.crsr();
        unit.panel.outer(2);
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit).slice(0, 3)).toEqual(['DATE 04 DEC 26  ', 'TIME 1933:14 GST', 'Greenland Std   ']);
        unit.panel.inner(-2);
        await unit.ticks();
        expect(page(unit).slice(0, 3)).toEqual(['DATE 04 DEC 26  ', 'TIME 1203:15 LCL', 'Local=UTC-10:30 ']);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(page(unit).slice(0, 3)).toEqual(['DATE 04 DEC 26  ', 'TIME 1233:15 SDT', '  Samoa Day     ']);
    });

    it('puts the cursor on the date and walks Leg, date, time, zone and Mag Var, stopping at both ends', async () => {
        const {unit} = await set2Unit();
        unit.panel.crsr();
        expect(await cursorCells(unit)).toEqual(['r0 12-20']);
        expect(unit.screen.text()[3]).toBe('*CRSR*|Mag Var: >Auto  ');
        expect(await walk(unit, 1, 4)).toEqual([['r1 12-15'], ['r1 20-22'], ['r3 17-20'], ['r3 17-20']]);
        // Counter-clockwise past the date to Leg, the mode field of the frame (design of session 13, section 8.3)
        expect(await walk(unit, -1, 5)).toEqual([['r1 20-22'], ['r1 12-15'], ['r0 12-20'], ['r2 3-5'], ['r2 3-5']]);
        unit.panel.crsr();
        expect(await cursorCells(unit)).toEqual([]);
        expect(unit.screen.text()[3]).toBe('SET 2 |Mag Var: >Auto  ');
    });

    it('has the offset as a field after the zone with LCL, and finds it at once after the zone turned to LCL', async () => {
        const {unit} = await set2Unit();
        unit.panel.crsr();
        unit.panel.outer(2);
        unit.panel.inner(-1);
        unit.panel.outer(1);
        expect(await cursorCells(unit)).toEqual(['r2 16-21']);
        // Mag Var after the offset, the last field (design of session 13, section 10.3)
        expect(await walk(unit, 1, 2)).toEqual([['r3 17-20'], ['r3 17-20']]);
        expect(await walk(unit, -1, 2)).toEqual([['r2 16-21'], ['r1 20-22']]);
        unit.panel.inner(1);
        // Without LCL the offset is no field: from the zone straight to Mag Var
        expect(await walk(unit, 1, 1)).toEqual([['r3 17-20']]);
        expect(page(unit)[2]).toBe('Cord Univers/Z  ');
    });

    it('sets the offset of LCL, which changes the time at once and moves the cursor on to Mag Var', async () => {
        const {unit, props} = await set2Unit({[KEY + 'timezone']: 19});
        unit.panel.crsr();
        unit.panel.outer(3);
        // -10:30
        unit.panel.inner(2);
        unit.panel.outer(1);
        unit.panel.inner(11);
        unit.panel.outer(1);
        unit.panel.inner(2);
        await unit.ticks();
        expect(page(unit)[2]).toBe('Local=UTC-10:30 ');
        unit.panel.ent();
        await unit.ticks();
        expect(page(unit).slice(1, 3)).toEqual(['TIME 1203:15 LCL', 'Local=UTC-10:30 ']);
        expect(props.timezones.localOffsetMinutes()).toBe(-630);
        expect(await cursorCells(unit)).toEqual(['r3 17-20']);
    });

    it('opens a time entry with 00__:00, the seconds standing, and starts the clock at hh:mm:00 with ENT', async () => {
        const {unit, props} = await set2Unit();
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.inner(1);
        const looks = await flashLooks(unit);
        expect(looks.text[1]).toBe('------|TIME 00__:00 UTC');
        expect(looks.lit[1]).toBe('............IIUU.......');
        expect(looks.dark[1]).toBe('............BBuu.......');
        await unit.advance(5000);
        expect(page(unit)[1]).toBe('TIME 00__:00 UTC');
        // 07:30
        unit.panel.inner(7);
        unit.panel.outer(1);
        unit.panel.inner(4);
        unit.panel.ent();
        await unit.ticks();
        expect(page(unit)[1]).toBe('TIME 0730:00 UTC');
        const now = props.clock.now();
        expect([now.getYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes(), now.getSeconds()]).toEqual([2026, 11, 4, 7, 30, 0]);
        expect(await cursorCells(unit)).toEqual(['r1 20-22']);
        await unit.advance(1000);
        expect(page(unit)[1]).toBe('TIME 0730:02 UTC');
    });

    it('takes an entered time in the zone', async () => {
        const {unit, props} = await set2Unit({[KEY + 'timezone']: 5});
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.inner(-1);
        unit.panel.ent();
        await unit.ticks();
        expect(page(unit).slice(0, 2)).toEqual(['DATE 04 DEC 26  ', 'TIME 2300:00 EST']);
        const now = props.clock.now();
        expect([now.getDate(), now.getHours(), now.getMinutes(), now.getSeconds()]).toEqual([5, 4, 0, 0]);
    });

    it('freezes the date and the time shown while the cursor is on the date or the time, and runs them on the zone', async () => {
        const {unit} = await set2Unit();
        unit.panel.crsr();
        await unit.ticks();
        await unit.advance(60000);
        expect(page(unit).slice(0, 2)).toEqual(['DATE 04 DEC 26  ', 'TIME 2233:14 UTC']);
        unit.panel.outer(1);
        await unit.ticks();
        await unit.advance(10000);
        expect(page(unit).slice(0, 2)).toEqual(['DATE 04 DEC 26  ', 'TIME 2233:14 UTC']);
        // 500 ms to the page, 250 + 60000 + 250 + 10000 on the date and the time, 250 to the tick on the zone
        unit.panel.outer(1);
        await unit.ticks();
        expect(page(unit)[1]).toBe('TIME 2234:25 UTC');
        await unit.advance(1000);
        expect(page(unit)[1]).toBe('TIME 2234:26 UTC');
    });

    it('freezes the date over midnight and shows the clock again when the cursor is turned off', async () => {
        const {unit} = await set2Unit({}, Date.UTC(2026, 11, 4, 23, 59, 50));
        unit.panel.crsr();
        await unit.ticks();
        await unit.advance(20000);
        expect(page(unit).slice(0, 2)).toEqual(['DATE 04 DEC 26  ', 'TIME 2359:50 UTC']);
        // 500 + 250 + 20000 + 250
        unit.panel.crsr();
        await unit.ticks();
        expect(page(unit).slice(0, 2)).toEqual(['DATE 05 DEC 26  ', 'TIME 0000:11 UTC']);
    });

    it('shows an entered date at once, frozen again on the time where the cursor goes', async () => {
        const {unit, props} = await set2Unit();
        unit.panel.crsr();
        await unit.ticks();
        await unit.advance(30000);
        // 07 JAN 26
        unit.panel.inner(7);
        unit.panel.outer(1);
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(3);
        unit.panel.outer(1);
        unit.panel.inner(7);
        unit.panel.ent();
        await unit.ticks();
        // 500 + 250 + 30000 + 250
        expect(page(unit).slice(0, 2)).toEqual(['DATE 07 JAN 26  ', 'TIME 2233:45 UTC']);
        const now = props.clock.now();
        expect([now.getYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes()]).toEqual([2026, 0, 7, 22, 33]);
        expect(await cursorCells(unit)).toEqual(['r1 12-15']);
        await unit.advance(5000);
        expect(page(unit)[1]).toBe('TIME 2233:45 UTC');
    });

    it('keeps the old date after ENT on a date that does not exist and shows Invald / Ent in the scratchpad', async () => {
        const {unit, props} = await set2Unit();
        unit.panel.crsr();
        // 31 FEB 00
        unit.panel.inner(-1);
        unit.panel.outer(1);
        unit.panel.inner(2);
        await unit.ticks();
        expect(page(unit)[0]).toBe('DATE 31 FEB __  ');
        unit.panel.ent();
        await unit.ticks();
        expect(unit.screen.text().slice(0, 2)).toEqual(['--.-nm|DATE 04 DEC 26  ', '------|TIME 2233:14 UTC']);
        expect(unit.screen.text().slice(2).map(row => row.substring(0, 6))).toEqual(['Invald', ' Ent  ']);
        expect(unit.screen.mask().slice(2).map(row => row.substring(0, 6))).toEqual(['IIIIII', 'IIIIII']);
        const now = props.clock.now();
        expect([now.getYear(), now.getMonth(), now.getDate()]).toEqual([2026, 11, 4]);
        expect(await cursorCells(unit)).toEqual(['r0 12-20']);
        expect(unit.errors).toEqual([]);
    });

    it('flashes the ENT prompt while an entry is open, and not on the closed date', async () => {
        const {unit} = await set2Unit();
        unit.panel.crsr();
        const closed = await flashLooks(unit);
        expect(closed.text[2]).toBe('   Leg|Cord Univers/Z  ');
        unit.panel.inner(1);
        const open = await flashLooks(unit);
        expect(open.text[0]).toBe('--.-nm|DATE 01 ___ __  ');
        expect(open.text[2]).toBe(`${ENT_PROMPT} Leg|Cord Univers/Z  `);
        expect(open.lit[2].substring(0, 6)).toBe('......');
        expect(open.dark[2].substring(0, 6)).toBe('BB....');
    });

    it('keeps the date, the zone and the offset over a power cycle, and the clock runs on', async () => {
        const {unit} = await set2Unit({[KEY + 'localTimeOffset']: 60});
        unit.panel.crsr();
        // 07 JAN 26
        unit.panel.inner(7);
        unit.panel.outer(1);
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(3);
        unit.panel.outer(1);
        unit.panel.inner(7);
        unit.panel.ent();
        await unit.ticks();
        // The zone LCL, the offset +01:30
        unit.panel.outer(1);
        unit.panel.inner(-1);
        unit.panel.outer(1);
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(2);
        unit.panel.outer(1);
        unit.panel.inner(2);
        unit.panel.ent();
        await unit.ticks();
        // 500 + 250 + 250 ms: 22:33:15 UTC is 00:03:15 of 08 JAN in LCL
        expect(page(unit).slice(0, 3)).toEqual(['DATE 08 JAN 26  ', 'TIME 0003:15 LCL', 'Local=UTC+01:30 ']);

        await powerCycleToFrame(unit);
        await toSet2(unit);
        // The start-up takes 24340 ms, the three start-up pages 750 ms and the way to SET 2 250 ms
        expect(page(unit).slice(0, 3)).toEqual(['DATE 08 JAN 26  ', 'TIME 0003:40 LCL', 'Local=UTC+01:30 ']);
        expect(unit.storage()[KEY + 'timezone']).toBe(19);
        expect(unit.storage()[KEY + 'localTimeOffset']).toBe(90);
    });
});

describe('SET 2, fix round 1', () => {
    it('ends its subscription to the zone setting each time the page is left', async () => {
        const {unit, props} = await poweredUnit();
        const setting = props.userSettings.getSetting('timezone');
        const original = setting.sub.bind(setting);
        const subscriptions: Subscription[] = [];
        vi.spyOn(setting, 'sub').mockImplementation(((...args: Parameters<typeof setting.sub>) => {
            const subscription = original(...args);
            subscriptions.push(subscription);
            return subscription;
        }) as typeof setting.sub);
        await toSet2(unit);
        // Three more visits by the inner knob, SET 3 and back, and away to OTH 1
        for (let i = 0; i < 3; i++) {
            unit.panel.inner(1);
            await unit.ticks();
            unit.panel.inner(-1);
            await unit.ticks();
        }
        expect(subscriptions.map(s => s.isAlive)).toEqual([false, false, false, true]);
        unit.panel.outer(1);
        await unit.ticks();
        expect(unit.screen.text()[3].substring(0, 6)).toBe('OTH 1 ');
        expect(subscriptions.map(s => s.isAlive)).toEqual([false, false, false, false]);
    });

    it('takes an entered date in the zone: with LCL at +12:00 the UTC date is the day before', async () => {
        const {unit, props} = await set2Unit({[KEY + 'timezone']: 19, [KEY + 'localTimeOffset']: 720}, Date.UTC(2026, 11, 4, 22, 55, 0));
        expect(page(unit).slice(0, 3)).toEqual(['DATE 05 DEC 26  ', 'TIME 1055:00 LCL', 'Local=UTC+12:00 ']);
        unit.panel.crsr();
        // 07 JAN 26
        unit.panel.inner(7);
        unit.panel.outer(1);
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(3);
        unit.panel.outer(1);
        unit.panel.inner(7);
        unit.panel.ent();
        await unit.ticks();
        expect(page(unit).slice(0, 3)).toEqual(['DATE 07 JAN 26  ', 'TIME 1055:00 LCL', 'Local=UTC+12:00 ']);
        const now = props.clock.now();
        expect([now.getYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes(), now.getSeconds()]).toEqual([2026, 0, 6, 22, 55, 0]);
    });

    it('flashes the ENT prompt while a time entry is open, and not after CLR', async () => {
        const {unit} = await set2Unit();
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.inner(1);
        expect(await promptCycle(unit)).toEqual({texts: [ENT_PROMPT], darkTicks: 1});
        unit.panel.clr();
        expect(await promptCycle(unit)).toEqual({texts: ['  '], darkTicks: 0});
    });

    it('flashes the ENT prompt while an offset entry is open, and not after ENT', async () => {
        const {unit} = await set2Unit({[KEY + 'timezone']: 19});
        unit.panel.crsr();
        unit.panel.outer(3);
        expect(await promptCycle(unit)).toEqual({texts: ['  '], darkTicks: 0});
        unit.panel.inner(1);
        expect(await promptCycle(unit)).toEqual({texts: [ENT_PROMPT], darkTicks: 1});
        unit.panel.ent();
        expect(await promptCycle(unit)).toEqual({texts: ['  '], darkTicks: 0});
    });
});

describe('SET 2, the lock of the date and the time while the receiver has a fix (3-60)', () => {
    it('puts the cursor on the zone with a fix, and never on the date or the time', async () => {
        const {unit, props} = await poweredUnit();
        await toSet2(unit);
        expect(props.gps.isValid()).toBe(true);
        unit.panel.crsr();
        expect(await cursorCells(unit)).toEqual(['r1 20-22']);
        // Counter-clockwise from the zone to Leg, the mode field of the frame (design of session 13, section 8.3)
        expect(await walk(unit, -1, 2)).toEqual([['r2 3-5'], ['r2 3-5']]);
        expect(await walk(unit, 1, 1)).toEqual([['r1 20-22']]);
        unit.panel.crsr();
        unit.panel.crsr();
        expect(await cursorCells(unit)).toEqual(['r1 20-22']);
        expect(unit.errors).toEqual([]);
    });

    it('unlocks the date and the time when the fix is lost while the page shows', async () => {
        const {unit, props} = await poweredUnit();
        await toSet2(unit);
        unit.panel.crsr();
        expect(await cursorCells(unit)).toEqual(['r1 20-22']);
        loseFix(props);
        // The lock is read in the display tick
        await unit.ticks();
        expect(await walk(unit, -1, 2)).toEqual([['r1 12-15'], ['r0 12-20']]);
        unit.panel.crsr();
        unit.panel.crsr();
        expect(await cursorCells(unit)).toEqual(['r0 12-20']);
        expect(unit.errors).toEqual([]);
    });

    it('leaves the date under the cursor when the fix comes and takes its entry, but locks the time at once and the date once the cursor has left it', async () => {
        const {unit, props} = await set2Unit();
        unit.panel.crsr();
        expect(await cursorCells(unit)).toEqual(['r0 12-20']);
        props.gps.gpsSatComputer.acquireAndUseSatellites();
        expect(props.gps.isValid()).toBe(true);
        expect(await cursorCells(unit)).toEqual(['r0 12-20']);
        const setClock = vi.spyOn(props.gps, 'setClock');
        // 07 JAN 26
        unit.panel.inner(7);
        unit.panel.outer(1);
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(3);
        unit.panel.outer(1);
        unit.panel.inner(7);
        unit.panel.ent();
        expect(setClock).toHaveBeenCalledTimes(1);
        const set = setClock.mock.calls[0][0];
        expect([set.getYear(), set.getMonth(), set.getDate()]).toEqual([2026, 0, 7]);
        // The time was locked while the cursor was on the date, so ENT moves the cursor on to the zone; the date is
        // locked behind it
        expect(await cursorCells(unit)).toEqual(['r1 20-22']);
        expect(await walk(unit, -1, 2)).toEqual([['r2 3-5'], ['r2 3-5']]);
        expect(unit.errors).toEqual([]);
    });
});

/**
 * The prompt cells of the status column over four display ticks, one flash cycle: the texts it showed, and on how many
 * ticks its cells were dark. The seconds may run meanwhile, so flashLooks, which wants one text, does not fit
 */
async function promptCycle(unit: HeadlessUnit): Promise<{ texts: string[], darkTicks: number }> {
    const texts = new Set<string>();
    let darkTicks = 0;
    for (let i = 0; i < 4; i++) {
        await unit.ticks();
        texts.add(unit.screen.text()[2].substring(0, 2));
        if (unit.screen.mask()[2].substring(0, 2) === 'BB') {
            darkTicks++;
        }
    }
    return {texts: [...texts], darkTicks};
}

/*
 * SET 2's `Mag Var` field (KLN 89 4-47, ORS 02; design of session 13, sections 10.1, 10.3 and 3a; the KLN 89 trainer,
 * 2026-12-08, report-session-13-obs.md, section 8): `>` in page cell 9, the field in 10 to 13. The model is 5 W
 * everywhere; every expected course is computed here from the variation given, never by the unit's code
 */
describe('SET 2, Mag Var', () => {
    const D = '\u00B0';
    /** The model's variation, east positive */
    const MODEL = -5;
    /** Row 3 of the screen: the cursor under the field's four cells, `>` in cell 16 not */
    const FIELD_UNDERLINED = `${'.'.repeat(17)}UUUU..`;

    afterEach(() => {
        coreSimEnv().magvar = () => 0;
    });

    /** The great circle's true course at the target of a Direct To from `from`, as the unit lays it */
    function trueCourse(from: Position, target: Position): number {
        return (fromTo(target, from).bearing + 180) % 360;
    }

    /** A true course as the mode field shows it: magnetic by the variation given, three digits zero padded */
    function course3(trueDeg: number, eastVariation: number): string {
        return String(Math.round((((trueDeg - eastVariation) % 360) + 360) % 360) % 360).padStart(3, '0');
    }

    /** Cells 3 to 5 of status row 2: the mode field */
    function mode(unit: HeadlessUnit): string {
        return unit.screen.text()[2].substring(3, 6);
    }

    /**
     * A powered unit with a fix and the model at 5 W, a Direct To to a waypoint 30 NM away in bearing 9 true, at SET 2.
     * Returns the true course of the Direct To at its target
     */
    async function activeSet2(): Promise<{ unit: HeadlessUnit, props: PageProps, trueDeg: number }> {
        coreSimEnv().magvar = () => MODEL;
        const {unit, props} = await poweredUnit();
        const here = {lat: props.gps.coords.lat, lon: props.gps.coords.lon};
        const target = destination(here, 9, 30);
        directTo(props, here, waypointAt('OBSWP', target));
        await unit.ticks(2 * CALC_TICK);
        clearMessages(props);
        await toSet2(unit);
        return {unit, props, trueDeg: trueCourse(here, target)};
    }

    /** activeSet2 in OBS mode, the cursor on Mag Var: OBS puts it on the course, the outer knob on to the zone and Mag Var */
    async function obsOnMagvar(): Promise<{ unit: HeadlessUnit, props: PageProps, trueDeg: number }> {
        const active = await activeSet2();
        active.unit.panel.obs();
        await active.unit.ticks();
        clearMessages(active.props);
        expect(active.props.modeController.isObsModeActive()).toBe(true);
        active.unit.panel.outer(2);
        await active.unit.ticks();
        return active;
    }

    /**
     * Row 3 of the screen over one flash cycle of four display ticks: its text, which must not change, its look on a lit
     * tick and on the dark tick. flashLooks wants the whole screen steady, and the seconds run
     */
    async function row3Looks(unit: HeadlessUnit): Promise<{ text: string, lit: string, dark: string }> {
        const reads: { text: string, mask: string }[] = [];
        for (let i = 0; i < 4; i++) {
            await unit.ticks();
            reads.push({text: unit.screen.text()[3], mask: unit.screen.mask()[3]});
        }
        expect(new Set(reads.map(read => read.text)).size).toBe(1);
        const dark = reads.filter(read => /[Bu]/.test(read.mask));
        const lit = reads.filter(read => !/[Bu]/.test(read.mask));
        expect(dark.length).toBeLessThanOrEqual(1);
        expect(new Set(lit.map(read => read.mask)).size).toBe(1);
        return {text: reads[0].text, lit: lit[0].mask, dark: (dark[0] ?? lit[0]).mask};
    }

    /** The page's row 3 */
    const magvarRow = (unit: HeadlessUnit) => page(unit)[3];

    it('is the last field, after the zone: Auto underlined under the cursor, > not', async () => {
        const {unit, props} = await poweredUnit();
        await toSet2(unit);
        expect(props.gps.isValid()).toBe(true);
        unit.panel.crsr();
        expect(await cursorCells(unit)).toEqual(['r1 20-22']);
        expect(await walk(unit, 1, 2)).toEqual([['r3 17-20'], ['r3 17-20']]);
        const looks = await row3Looks(unit);
        expect(looks.text).toBe('*CRSR*|Mag Var: >Auto  ');
        expect(looks.lit).toBe(FIELD_UNDERLINED);
        expect(looks.dark).toBe(`${'.'.repeat(17)}uuuu..`);
        expect(await walk(unit, -1, 1)).toEqual([['r1 20-22']]);
        expect(unit.errors).toEqual([]);
    });

    it('is the last field after the offset with LCL', async () => {
        const {unit} = await poweredUnit({storage: {[KEY + 'timezone']: 19}});
        await toSet2(unit);
        unit.panel.crsr();
        expect(await cursorCells(unit)).toEqual(['r1 20-22']);
        expect(await walk(unit, 1, 3)).toEqual([['r2 16-21'], ['r3 17-20'], ['r3 17-20']]);
    });

    it('toggles Auto and manual with CLR, and the OBS course follows at once; manual starts at 0 E', async () => {
        const {unit, props, trueDeg} = await obsOnMagvar();
        expect(magvarRow(unit)).toBe('Mag Var: >Auto  ');
        expect(mode(unit)).toBe(course3(trueDeg, MODEL));
        expect(course3(trueDeg, MODEL)).not.toBe(course3(trueDeg, 0));

        unit.panel.clr();
        await unit.ticks();
        expect(magvarRow(unit)).toBe(`Mag Var: > 0${D}E  `);
        expect(props.magvar.isManual()).toBe(true);
        expect(mode(unit)).toBe(course3(trueDeg, 0));
        expect(await cursorCells(unit)).toEqual(['r3 17-20']);

        unit.panel.clr();
        await unit.ticks();
        expect(magvarRow(unit)).toBe('Mag Var: >Auto  ');
        expect(props.magvar.isManual()).toBe(false);
        expect(mode(unit)).toBe(course3(trueDeg, MODEL));
        expect(await cursorCells(unit)).toEqual(['r3 17-20']);
        expect(unit.errors).toEqual([]);
    });

    it('opens a digit entry >0_\u00B0_ with the tens in reverse video, and the tens wrap from 9 to 0', async () => {
        const {unit} = await obsOnMagvar();
        unit.panel.inner(1);
        const looks = await row3Looks(unit);
        expect(looks.text).toBe(`*CRSR*|Mag Var: >0_${D}_  `);
        expect(looks.lit).toBe(`${'.'.repeat(17)}IUUU..`);
        expect(looks.dark).toBe(`${'.'.repeat(17)}Buuu..`);
        unit.panel.inner(9);
        await unit.ticks();
        expect(magvarRow(unit)).toBe(`Mag Var: >9_${D}_  `);
        unit.panel.inner(1);
        await unit.ticks();
        expect(magvarRow(unit)).toBe(`Mag Var: >0_${D}_  `);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(magvarRow(unit)).toBe(`Mag Var: >9_${D}_  `);
    });

    it('takes 12 W at ENT and not during the entry: the ones from 0, E/W from E, the cursor staying on the field', async () => {
        const {unit, props, trueDeg} = await obsOnMagvar();
        const auto = course3(trueDeg, MODEL);
        unit.panel.inner(2);
        await unit.ticks();
        expect(magvarRow(unit)).toBe(`Mag Var: >1_${D}_  `);
        unit.panel.outer(1);
        const ones = await row3Looks(unit);
        expect(ones.text).toBe(`*CRSR*|Mag Var: >1_${D}_  `);
        expect(ones.lit).toBe(`${'.'.repeat(17)}UIUU..`);
        unit.panel.inner(1);
        await unit.ticks();
        expect(magvarRow(unit)).toBe(`Mag Var: >10${D}_  `);
        unit.panel.inner(2);
        unit.panel.outer(1);
        const side = await row3Looks(unit);
        expect(side.text).toBe(`*CRSR*|Mag Var: >12${D}_  `);
        expect(side.lit).toBe(`${'.'.repeat(17)}UUUI..`);
        unit.panel.inner(1);
        await unit.ticks();
        expect(magvarRow(unit)).toBe(`Mag Var: >12${D}E  `);
        unit.panel.inner(1);
        await unit.ticks();
        expect(magvarRow(unit)).toBe(`Mag Var: >12${D}W  `);
        // Counter-clockwise back to the ones, which kept their digit
        unit.panel.outer(-1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(magvarRow(unit)).toBe(`Mag Var: >13${D}W  `);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(magvarRow(unit)).toBe(`Mag Var: >12${D}W  `);
        // Nothing applies during the entry, also over a calculation tick
        await unit.ticks(CALC_TICK);
        expect(mode(unit)).toBe(auto);
        expect(props.magvar.isManual()).toBe(false);

        unit.panel.ent();
        await unit.ticks();
        expect(magvarRow(unit)).toBe(`Mag Var: >12${D}W  `);
        expect(props.magvar.isManual()).toBe(true);
        expect(props.magvar.getCurrentMagvar()).toBe(-12);
        expect(mode(unit)).toBe(course3(trueDeg, -12));
        expect(course3(trueDeg, -12)).not.toBe(auto);
        const closed = await row3Looks(unit);
        expect(closed.lit).toBe(FIELD_UNDERLINED);
        expect(unit.errors).toEqual([]);
    });

    it('drops an entry at CLR, which does not toggle then', async () => {
        const {unit, props, trueDeg} = await obsOnMagvar();
        unit.panel.inner(4);
        await unit.ticks();
        expect(magvarRow(unit)).toBe(`Mag Var: >3_${D}_  `);
        unit.panel.clr();
        await unit.ticks();
        expect(magvarRow(unit)).toBe('Mag Var: >Auto  ');
        expect(props.magvar.isManual()).toBe(false);
        expect(mode(unit)).toBe(course3(trueDeg, MODEL));
        expect(await cursorCells(unit)).toEqual(['r3 17-20']);
        // The field is closed: CLR toggles again
        unit.panel.clr();
        await unit.ticks();
        expect(magvarRow(unit)).toBe(`Mag Var: > 0${D}E  `);
    });

    it('starts manual at the last manual value, kept while Auto is on', async () => {
        const {unit, props, trueDeg} = await obsOnMagvar();
        // 07 W
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(8);
        unit.panel.outer(1);
        unit.panel.inner(2);
        unit.panel.ent();
        await unit.ticks();
        expect(magvarRow(unit)).toBe(`Mag Var: > 7${D}W  `);
        unit.panel.clr();
        await unit.ticks();
        expect(magvarRow(unit)).toBe('Mag Var: >Auto  ');
        expect(mode(unit)).toBe(course3(trueDeg, MODEL));
        unit.panel.clr();
        await unit.ticks();
        expect(magvarRow(unit)).toBe(`Mag Var: > 7${D}W  `);
        expect(props.magvar.isManual()).toBe(true);
        expect(mode(unit)).toBe(course3(trueDeg, -7));
    });

    it('takes an entry of 0 W as 0 E, and 99 E', async () => {
        const {unit, props} = await obsOnMagvar();
        // 00 W
        unit.panel.inner(1);
        unit.panel.outer(2);
        unit.panel.inner(2);
        await unit.ticks();
        expect(magvarRow(unit)).toBe(`Mag Var: >0_${D}W  `);
        unit.panel.ent();
        await unit.ticks();
        expect(magvarRow(unit)).toBe(`Mag Var: > 0${D}E  `);
        expect(props.magvar.isManual()).toBe(true);
        expect(props.magvar.getCurrentMagvar()).toBe(0);
        // 99 E: the tens wrap counter-clockwise from 0, the ones' first click counter-clockwise gives 9
        unit.panel.inner(1);
        unit.panel.inner(-1);
        unit.panel.outer(1);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(magvarRow(unit)).toBe(`Mag Var: >99${D}_  `);
        unit.panel.ent();
        await unit.ticks();
        expect(magvarRow(unit)).toBe(`Mag Var: >99${D}E  `);
        expect(props.magvar.getCurrentMagvar()).toBe(99);
    });

    it('changes the DTK of NAV 1 in Leg mode at ENT, not during the entry', async () => {
        const {unit, props, trueDeg} = await activeSet2();
        expect(props.modeController.isObsModeActive()).toBe(false);
        // The DTK of a Direct To is the course from its start; it differs from the course at the target by the
        // convergence of the meridians over 30 NM, well under a degree
        const dtk = () => props.modeController.getDtkOrObsMagnetic()!;
        const before = dtk();
        expect(Math.abs(before - (trueDeg - MODEL))).toBeLessThan(1);
        unit.panel.crsr();
        unit.panel.outer(1);
        // 20 E
        unit.panel.inner(3);
        unit.panel.outer(2);
        unit.panel.inner(1);
        await unit.ticks(CALC_TICK);
        expect(magvarRow(unit)).toBe(`Mag Var: >2_${D}E  `);
        expect(dtk()).toBe(before);
        unit.panel.ent();
        await unit.ticks();
        expect(dtk()).toBeCloseTo((before + MODEL - 20 + 360) % 360, 6);
    });

    it('takes digits and E or W in keyboard mode', async () => {
        const {unit, props} = await obsOnMagvar();
        unit.panel.keyboard();
        await unit.ticks();
        expect(unit.screen.text()[3].substring(0, 6)).toBe('*KYBD*');
        unit.panel.type('1');
        await unit.ticks();
        expect(magvarRow(unit)).toBe(`Mag Var: >1_${D}_  `);
        unit.panel.type('5w');
        await unit.ticks();
        expect(magvarRow(unit)).toBe(`Mag Var: >15${D}W  `);
        unit.panel.type('e');
        await unit.ticks();
        expect(magvarRow(unit)).toBe(`Mag Var: >15${D}E  `);
        unit.panel.ent();
        await unit.ticks();
        expect(props.magvar.getCurrentMagvar()).toBe(15);
        expect(unit.errors).toEqual([]);
    });
});
