import {afterEach, describe, expect, it, vi} from 'vitest';
import {TimeStamp} from '@klncore/data/Time';
import {DEFAULT_START} from '@klncore/testing/sim/clock';
import {BootOptions, HeadlessUnit} from '../harness/boot';
import {loseFix, mainPage, poweredUnit, poweredUnitWithoutFix, powerCycleToFrame, START_UP_MS, startedUnit} from '../harness/pages';
import {CALC_TICK} from '../harness/nearest';
import {PageProps} from '../../src/pages/Page';

/*
 * The data base messages of appendix B (design of session 17, section 9), with the texts of the KLN 89 trainer's
 * program. The navdata's cycle is the harness's DEFAULT_NAVDATA_RANGE, MAY15JUN12/26: the data base is effective from
 * 15 MAY 26 and expired after 12 JUN 26; the boot's clock reads 01 JUN 26 (DEFAULT_START).
 *
 * `Recycle Power to Use` (B-5): a date or time entered on SET 2 that takes the date to the other side of the effective
 * date than the date of the power-on, in both directions; not one back to the side of the power-on, and not the
 * receiver's date. `Data base Outdated` (B-2; #175's rule, the KLN 90B's): posted when the data base expires while the
 * unit is on, gone once read, and nothing at a power-on with the data base already expired.
 */

afterEach(() => {
    vi.restoreAllMocks();
});

const KEY = 'KLN89.TEST.profile_1.';
const RECYCLE = 'Recycle Power to Use/Valid Data Base Data';
const OUTDATED = 'Data base Outdated/All Data Must Be/Confirmed Before Use';

/** The stored clock offset that makes the receiver's clock read the given UTC time at the boot */
const clockAt = (utc: number) => ({[KEY + 'clockOffset']: utc - DEFAULT_START.getTime()});

function texts(props: PageProps): string[] {
    return props.messageHandler.getMessages().map(m => m.message.join('/'));
}

/** From the frame at NAV 1 to SET 2, with the cursor on the date */
async function toSet2Date(unit: HeadlessUnit): Promise<void> {
    unit.panel.outer(3);
    unit.panel.inner(1);
    await unit.ticks();
    unit.panel.crsr();
    await unit.ticks();
}

/**
 * Enters a date into the date field under the cursor, as Set2Page.test.ts does, and ENT: the day, the month (1 for
 * JAN) and the two digits of the year
 */
async function enterDate(unit: HeadlessUnit, day: number, month: number, year: [number, number]): Promise<void> {
    unit.panel.inner(day);
    unit.panel.outer(1);
    unit.panel.inner(month);
    unit.panel.outer(1);
    unit.panel.inner(year[0] + 1);
    unit.panel.outer(1);
    unit.panel.inner(year[1] + 1);
    unit.panel.ent();
    await unit.ticks();
}

/**
 * A date entered on SET 2 from a unit at SET 2 with the cursor anywhere on its page, or off: CRSR off, if it is on, and
 * on again puts it on the date
 */
async function set2Date(unit: HeadlessUnit, day: number, month: number, year: [number, number]): Promise<void> {
    if (mainPage(unit).getPage().cursorController.cursorActive) {
        unit.panel.crsr();
        await unit.ticks();
    }
    unit.panel.crsr();
    await unit.ticks();
    await enterDate(unit, day, month, year);
}

/**
 * A powered unit at NAV 1 without a fix (poweredUnitWithoutFix), after its first calculation tick: the messages have
 * seen the date of the power-on, 01 JUN 26, current and effective
 */
async function unitWithoutFix(options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await poweredUnitWithoutFix(options);
    await booted.unit.ticks(CALC_TICK);
    return booted;
}

/** The date the clock reads, as [year, month (0 for January), day] */
function clockDate(props: PageProps): number[] {
    const now = props.clock.now();
    return [now.getYear(), now.getMonth(), now.getDate()];
}

/** MSG twice: the message page, then back; the messages shown are read */
async function readMessages(unit: HeadlessUnit): Promise<void> {
    unit.panel.msg();
    await unit.ticks();
    unit.panel.msg();
    await unit.ticks(CALC_TICK);
}

/** A unit at the frame, powered on by the knob without a fix, the start-up pages closed with ENT */
async function startedToFrame(storage: Record<string, unknown> = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await startedUnit({fastGps: false, almanac: false, storage});
    // Self Test, Initialization, Data Base
    for (let page = 0; page < 3; page++) {
        booted.unit.panel.ent();
        await booted.unit.ticks();
    }
    return booted;
}

describe('Recycle Power to Use (B-5)', () => {
    it('posts Recycle Power to Use when SET 2\'s date crosses the effective date', async () => {
        const {unit, props} = await unitWithoutFix();
        await toSet2Date(unit);
        await enterDate(unit, 1, 5, [2, 6]);
        expect(clockDate(props)).toEqual([2026, 4, 1]); // Precondition: 01 MAY 26, before the effective date
        await unit.ticks(CALC_TICK);

        expect(texts(props)).toEqual([RECYCLE]);
        expect(props.messageHandler.hasUnreadMessages()).toBe(true);
    });

    it('posts it in the other direction, from a power-on before the effective date', async () => {
        // A start by the knob with the clock at 01 MAY 26, no fix: the side of the power-on is before the effective date
        const {unit, props} = await startedToFrame(clockAt(Date.UTC(2026, 4, 1, 12)));
        expect(clockDate(props)).toEqual([2026, 4, 1]); // Precondition
        await toSet2Date(unit);
        await enterDate(unit, 1, 6, [2, 6]);
        expect(clockDate(props)).toEqual([2026, 5, 1]); // Precondition: 01 JUN 26
        await unit.ticks(CALC_TICK);

        expect(texts(props)).toEqual([RECYCLE]);
    });

    it('takes the side of the date approved on the Initialization page', async () => {
        // The power-on lies after the effective date; the pilot enters 01 MAY 26 on the Initialization page and approves it
        const {unit, props} = await startedUnit({fastGps: false, almanac: false});
        unit.panel.ent();
        await unit.ticks();
        unit.panel.outer(-6);
        await enterDate(unit, 1, 5, [2, 6]);
        expect(clockDate(props)).toEqual([2026, 4, 1]); // Precondition
        unit.panel.outer(10);
        unit.panel.ent(); // Ok?
        await unit.ticks();
        unit.panel.ent(); // Data Base
        await unit.ticks();
        await toSet2Date(unit);
        await enterDate(unit, 1, 6, [2, 6]);
        await unit.ticks(CALC_TICK);

        expect(texts(props)).toEqual([RECYCLE]);
    });

    it('posts it for a time entry that crosses the effective date', async () => {
        // EST: 15 MAY 26 03:00 UTC is 14 MAY 22:00 EST; 18:00 EST that day is 14 MAY 23:00 UTC, before the effective date
        const {unit, props} = await poweredUnitWithoutFix({storage: {[KEY + 'timezone']: 5}});
        props.clock.set(TimeStamp.create(Date.UTC(2026, 4, 15, 3, 0, 0)));
        await toSet2Date(unit);
        expect(texts(props)).toEqual([]); // Precondition: the clock set by the test posts nothing
        unit.panel.outer(1);
        unit.panel.inner(19); // The first click opens the entry at 00
        unit.panel.ent();
        await unit.ticks(CALC_TICK);
        const now = props.clock.now();
        expect([now.getDate(), now.getHours()]).toEqual([14, 23]); // Precondition

        expect(texts(props)).toEqual([RECYCLE]);
    });

    it('does not post it when SET 2\'s date crosses back to the side of the power-on', async () => {
        const {unit, props} = await unitWithoutFix();
        await toSet2Date(unit);
        await enterDate(unit, 1, 5, [2, 6]);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([RECYCLE]); // Precondition: posted going over
        await readMessages(unit);
        expect(texts(props)).toEqual([]); // Precondition: read and gone

        await set2Date(unit, 1, 6, [2, 6]);
        expect(clockDate(props)).toEqual([2026, 5, 1]); // Precondition: back on the side of the power-on
        await unit.ticks(CALC_TICK);

        expect(texts(props)).toEqual([]);
    });

    it('lists it once while it is unread, and posts it again after it was read', async () => {
        const {unit, props} = await unitWithoutFix();
        await toSet2Date(unit);
        await enterDate(unit, 1, 5, [2, 6]);
        await set2Date(unit, 1, 6, [2, 6]);
        await set2Date(unit, 1, 5, [2, 6]);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([RECYCLE]); // Over, back and over again unread: one copy
        await readMessages(unit);
        expect(texts(props)).toEqual([]); // Precondition: read and gone

        await set2Date(unit, 1, 6, [2, 6]);
        await set2Date(unit, 1, 5, [2, 6]);
        await unit.ticks(CALC_TICK);

        expect(texts(props)).toEqual([RECYCLE]);
    });

    it('does not post it for an entry that stays on the side it is on', async () => {
        const {unit, props} = await unitWithoutFix();
        await toSet2Date(unit);
        await enterDate(unit, 20, 5, [2, 6]);
        expect(clockDate(props)).toEqual([2026, 4, 20]); // Precondition: still effective
        await unit.ticks(CALC_TICK);

        expect(texts(props)).toEqual([]);
    });

    it('does not post it again for a later entry on the far side once read', async () => {
        const {unit, props} = await unitWithoutFix();
        await toSet2Date(unit);
        await enterDate(unit, 1, 5, [2, 6]);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([RECYCLE]); // Precondition: posted going over
        await readMessages(unit);
        expect(texts(props)).toEqual([]); // Precondition: read and gone

        await set2Date(unit, 2, 5, [2, 6]);
        expect(clockDate(props)).toEqual([2026, 4, 2]); // Precondition: still before the effective date
        await unit.ticks(CALC_TICK);

        expect(texts(props)).toEqual([]);
    });

    it('is not posted by the receiver\'s date', async () => {
        // A start by the knob with the clock at 01 MAY 26: the side of the power-on lies before the effective date, and the
        // receiver's fix takes the date to 01 JUN 26, after it. With the clock a month off the sky the search takes
        // minutes, so the test waits for the fix by the second, up to 30 minutes
        const {unit, props} = await startedUnit({fastGps: false, storage: clockAt(Date.UTC(2026, 4, 1, 12))});
        for (let page = 0; page < 3; page++) {
            unit.panel.ent();
            await unit.ticks();
        }
        expect(props.memory.dbEffectiveAtPowerOn).toBe(false); // Precondition: the side of the power-on
        for (let s = 0; s < 1800 && !props.gps.isValid(); s++) {
            await unit.advance(1000);
        }
        expect(props.gps.isValid()).toBe(true); // Precondition: the fix
        await unit.ticks(CALC_TICK * 2);
        expect(clockDate(props)).toEqual([2026, 5, 1]); // Precondition: the receiver's date is effective
        expect(props.memory.dbEffectiveAtPowerOn).toBe(false); // Precondition: the fix of a start by the knob keeps the side

        expect(texts(props)).toEqual([]);
    });

    it('takes the side of the forced fix\'s date at a start with the engine running', async () => {
        // The stored clock reads 01 MAY 26 at the boot; the forced fix takes it to 01 JUN 26, the side the unit runs on.
        // A SET 2 date before the effective date is the other side and posts it
        const {unit, props} = await poweredUnit({storage: clockAt(Date.UTC(2026, 4, 1, 12))});
        await unit.ticks(CALC_TICK);
        expect(clockDate(props)).toEqual([2026, 5, 1]); // Precondition: the forced fix's date
        expect(texts(props)).toEqual([]); // Precondition
        loseFix(props);
        await toSet2Date(unit);
        await enterDate(unit, 1, 5, [2, 6]);
        expect(clockDate(props)).toEqual([2026, 4, 1]); // Precondition
        await unit.ticks(CALC_TICK);

        expect(texts(props)).toEqual([RECYCLE]);
    });

    it('posts nothing for a SET 2 entry on the side of the forced fix\'s date after a start with the engine running', async () => {
        const {unit, props} = await poweredUnit({storage: clockAt(Date.UTC(2026, 4, 1, 12))});
        await unit.ticks(CALC_TICK);
        loseFix(props);
        await toSet2Date(unit);
        await enterDate(unit, 20, 5, [2, 6]);
        expect(clockDate(props)).toEqual([2026, 4, 20]); // Precondition: effective, as the fix's date
        await unit.ticks(CALC_TICK);

        expect(texts(props)).toEqual([]);
    });
});

describe('Data base Outdated (B-2)', () => {
    it('posts Data base Outdated when SET 2\'s date passes the expiration', async () => {
        const {unit, props} = await unitWithoutFix();
        await toSet2Date(unit);
        await enterDate(unit, 1, 1, [2, 7]);
        expect(clockDate(props)).toEqual([2027, 0, 1]); // Precondition: 01 JAN 27, expired and effective
        await unit.ticks(CALC_TICK);

        expect(texts(props)).toEqual([OUTDATED]);
        expect(props.messageHandler.hasUnreadMessages()).toBe(true);
        await unit.ticks(CALC_TICK * 5);
        expect(texts(props)).toEqual([OUTDATED]);
    });

    it('is gone once read, and the data base is still expired', async () => {
        const {unit, props} = await unitWithoutFix();
        await toSet2Date(unit);
        await enterDate(unit, 1, 1, [2, 7]);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([OUTDATED]); // Precondition
        await readMessages(unit);
        await unit.ticks(CALC_TICK * 3);

        expect(texts(props)).toEqual([]);
        expect(props.database.isAiracCurrent()).toBe(false);
    });

    it('comes back with a new change from current to expired', async () => {
        const {unit, props} = await unitWithoutFix();
        await toSet2Date(unit);
        await enterDate(unit, 1, 1, [2, 7]);
        await unit.ticks(CALC_TICK);
        await readMessages(unit);
        expect(texts(props)).toEqual([]); // Precondition: read and gone
        await set2Date(unit, 1, 6, [2, 6]);
        await unit.ticks(CALC_TICK);
        expect(texts(props)).toEqual([]); // Precondition: current again
        await set2Date(unit, 1, 1, [2, 7]);
        await unit.ticks(CALC_TICK);

        expect(texts(props)).toEqual([OUTDATED]);
    });

    it('is not posted at a power-on already expired', async () => {
        const {unit, props} = await startedToFrame(clockAt(Date.UTC(2026, 11, 4, 22, 52)));
        expect(props.database.isAiracCurrent()).toBe(false); // Precondition
        await unit.ticks(CALC_TICK * 5);

        expect(texts(props)).toEqual([]);
    });

    it('is not posted at a power-on after the data base expired while the unit was off', async () => {
        // Current at the start, 11 JUN 26 23:58; three minutes off take the clock past the end, 12 JUN 26 00:00
        const {unit, props} = await startedToFrame(clockAt(Date.UTC(2026, 5, 11, 23, 58) - START_UP_MS));
        await unit.ticks(CALC_TICK);
        expect(props.database.isAiracCurrent()).toBe(true); // Precondition
        expect(texts(props)).toEqual([]); // Precondition
        await powerCycleToFrame(unit, 3 * 60_000);
        expect(props.database.isAiracCurrent()).toBe(false); // Precondition: expired while off
        await unit.ticks(CALC_TICK * 5);

        expect(texts(props)).toEqual([]);
    });
});
