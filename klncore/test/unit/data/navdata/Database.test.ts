import {beforeEach, describe, expect, it, vi} from 'vitest';
import {FacilityLoader} from '@microsoft/msfs-sdk';
import {Database} from '../../../../src/data/navdata/Database';
import {TimeStamp} from '../../../../src/data/Time';
import {DEFAULT_NAVDATA_RANGE} from '../../../../testing/sim/clock';
import {coreSimEnv} from '../../../../testing/sim/install';
import {clearStatic} from '../../../../testing/sim/staticCaches';

// AIRAC cycle 2605 is effective 14 MAY 2026; the next cycle, 2606, is effective 11 JUN 2026 (28 days later, counted
// from the SDK's datum cycle 2401 of 25 JAN 2024). The sim reports a cycle as "<effective><next effective>/<year>".
const CYCLE_2605 = 'MAY14JUN11/26';

const at = (iso: string) => TimeStamp.create(Date.parse(iso));

let now: TimeStamp;

beforeEach(() => {
    // The SDK caches the cycle of the first call for the life of the module
    clearStatic(FacilityLoader, 'databaseCycleCache', false);
    coreSimEnv().sim.reset();
    coreSimEnv().sim.gameVars.set('FLIGHT NAVDATA DATE RANGE', CYCLE_2605);
    now = at('2026-06-01T12:00:00Z');
});

describe('Database validity', () => {
    // KLN 90B 2-3: the unit uses a database up to the effective date of the next one. KLN 90B 3-7: the Database page shows EXPIRES
    // while it is current and EXPIRED after.
    it('is current from the effective date through the last day of the cycle (KLN 90B 2-3)', () => {
        const db = new Database(() => now);

        expect(db.isAiracCurrent(at('2026-05-14T00:01:00Z'))).toBe(true);
        expect(db.isAiracCurrent(at('2026-06-10T23:59:00Z'))).toBe(true);
    });

    it('is out of date from the effective date of the next cycle (KLN 90B 2-3)', () => {
        const db = new Database(() => now);

        expect(db.isAiracCurrent(at('2026-06-11T00:01:00Z'))).toBe(false);
        expect(db.isAiracCurrent(at('2027-01-01T00:00:00Z'))).toBe(false);
    });

    it('judges the GPS time when no time is given (characterization)', () => {
        const db = new Database(() => now);
        expect(db.isAiracCurrent()).toBe(true);

        now = at('2026-06-11T00:01:00Z');

        expect(db.isAiracCurrent()).toBe(false);
    });
});

describe('Database effective date', () => {
    // KLN 90B 2-3, KLN 89 2-3: a cycle is effective from its date (14 MAY 2026 for cycle 2605)
    it('is the effective date of the current cycle', () => {
        expect(new Database(() => now).effective.getTimestamp()).toBe(Date.UTC(2026, 4, 14));
    });

    it('isEffective is false before the cycle\'s effective date and true from it', () => {
        const db = new Database(() => now);

        expect(db.isEffective(at('2026-05-13T23:59:00Z'))).toBe(false);
        expect(db.isEffective(at('2026-05-14T00:00:00Z'))).toBe(true);
        expect(db.isEffective(at('2026-07-01T00:00:00Z'))).toBe(true);
    });

    it('judges the GPS time when no time is given', () => {
        const db = new Database(() => now);
        expect(db.isEffective()).toBe(true);

        now = at('2026-05-01T00:00:00Z');

        expect(db.isEffective()).toBe(false);
    });
});

describe('Database expiration date', () => {
    // KLN 90B 2-3: the old data are used up to the effective date of the next cycle, so the last valid day is the day before it
    // (10 JUN for a cycle whose successor is effective 11 JUN; that reading is our own, the guide gives no example
    // for it). KLN 90B 3-7 and figure 2-4 on 2-5 show this field on the Database page as EXPIRES, then EXPIRED once it has passed.
    it('is the last day of the cycle (KLN 90B 2-3, 3-7)', () => {
        const db = new Database(() => now);

        expect(db.expirationDateString.substring(0, 6)).toBe('10 JUN');
    });

    // KLN 90B figure 2-4 (on 2-5) and figures 3-24 and 3-25 (3-7) show a two-digit year. The test above holds the day and month.
    it('shows the expiry with a two-digit year (KLN 90B 2-5, 3-7, #199)', () => {
        const db = new Database(() => now);

        expect(db.expirationDateString).toBe('10 JUN 26');
    });

    // The year is the year of the expiry date, not that of the cycle number: cycle 2513 expires on 20 JAN 2026
    it('shows the year of the expiry date for a cycle that expires in the following year (#199)', () => {
        clearStatic(FacilityLoader, 'databaseCycleCache', false);
        coreSimEnv().sim.gameVars.set('FLIGHT NAVDATA DATE RANGE', 'DEC24JAN21/26');

        expect(new Database(() => now).expirationDateString).toBe('20 JAN 26');
    });

    it('pads the year to two digits (characterization)', () => {
        clearStatic(FacilityLoader, 'databaseCycleCache', false);
        coreSimEnv().sim.gameVars.set('FLIGHT NAVDATA DATE RANGE', 'MAY14JUN11/09');

        expect(new Database(() => now).expirationDateString).toBe('10 JUN 09');
    });
});

describe('Database expiration', () => {
    // DEFAULT_NAVDATA_RANGE is MAY15JUN12/26: the cycle effective 15 MAY 2026 whose successor is effective 12 JUN 2026.
    // The data base expires when the successor takes effect (KLN 90B 2-3), so the expiration is 2026-06-12T00:00:00Z. By hand:
    // 20454 days from 1970-01-01 to 2026-01-01 (56 years of 365 days plus 14 leap days), plus 162 days to 12 JUN (151
    // days of January to May, plus 11), makes day 20616, and 20616 * 86400 s * 1000 is the literal below.
    it('is the effective date of the next cycle, as a TimeStamp (KLN 90B 2-3)', () => {
        expect(DEFAULT_NAVDATA_RANGE).toBe('MAY15JUN12/26');
        coreSimEnv().sim.gameVars.set('FLIGHT NAVDATA DATE RANGE', DEFAULT_NAVDATA_RANGE);

        const expiration = new Database(() => now).expiration;

        expect(expiration).toBeInstanceOf(TimeStamp);
        expect(expiration.getTimestamp()).toBe(1781222400000);
    });
});

describe('Database cycle ident', () => {
    // The literal is by the AIRAC calendar: cycle 2605 takes effect 14 MAY 2026, the sim's range MAY15JUN12/26 names it
    it('is the YYCC ident of the cycle of the sim range (characterization)', () => {
        coreSimEnv().sim.gameVars.set('FLIGHT NAVDATA DATE RANGE', DEFAULT_NAVDATA_RANGE);

        expect(new Database(() => now).cycleIdent).toBe('2605');
    });

    it('is the next cycle for the next range (characterization)', () => {
        clearStatic(FacilityLoader, 'databaseCycleCache', false);
        coreSimEnv().sim.gameVars.set('FLIGHT NAVDATA DATE RANGE', 'JUN11JUL09/26');

        expect(new Database(() => now).cycleIdent).toBe('2606');
    });

    it('is null when the SDK gives no ident of four digits (a call)', () => {
        clearStatic(FacilityLoader, 'databaseCycleCache', false);
        vi.spyOn(FacilityLoader, 'getDatabaseCycles').mockReturnValue({current: {ident: undefined}} as never);

        expect(new Database(() => now).cycleIdent).toBeNull();
        vi.restoreAllMocks();
    });

    it.each(['260', '26055', '26A5', ''])('is null for the ident %j, which is not four digits (a call)', ident => {
        clearStatic(FacilityLoader, 'databaseCycleCache', false);
        vi.spyOn(FacilityLoader, 'getDatabaseCycles').mockReturnValue({current: {ident}} as never);

        expect(new Database(() => now).cycleIdent).toBeNull();
        vi.restoreAllMocks();
    });
});
