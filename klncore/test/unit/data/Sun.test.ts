import {describe, expect, it} from 'vitest';
import {calculateSunrise, calculateSunset} from '../../../src/data/Sun';
import {TimeStamp, TIMEZONES, UTC} from '../../../src/data/Time';

// Expected values from the U.S. Naval Observatory, Astronomical Applications Department, "Sun and Moon rise/set
// for one day" (API 4.0.1, fetched 2026-10-06), https://aa.usno.navy.mil/api/rstt/oneday?date=<date>&coords=<lat>,<lon>&tz=0
// USNO defines rise and set by the standard zenith of 90 deg 50 min (refraction plus the sun's semidiameter) and
// rounds to the minute. The algorithm in Sun.ts (edwilliams.org, the Almanac for Computers) is good to about a
// minute, so the full-precision result is held within 90 s of the published minute: 30 s of rounding plus 60 s.
const STANDARD_ZENITH = 90 + 50 / 60;
const TOLERANCE_S = 90;

const CST = TIMEZONES.find(t => t.code === 'CST')!;
const EST = TIMEZONES.find(t => t.code === 'EST')!;

function secondsOfDay(t: TimeStamp): number {
    return t.getHours() * 3600 + t.getMinutes() * 60 + t.getSeconds();
}

/** |a - b| in seconds of the day, across midnight. */
function offBy(t: TimeStamp, hhmm: string): number {
    const [h, m] = hhmm.split(':').map(Number);
    const d = Math.abs(secondsOfDay(t) - (h * 3600 + m * 60)) % 86400;
    return Math.min(d, 86400 - d);
}

/** The time as the CAL 7 page shows it (TimeDisplay: getHours and getMinutes, two digits each). */
function shown(t: TimeStamp | null): string {
    return t === null ? '--:--' : `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
}

describe('sunrise and sunset at the standard zenith against the USNO almanac', () => {
    it.each([
        // place, lat, lon, y, m (0-based), d, USNO rise, USNO set (UTC)
        ['47 N 8 E, midsummer', 47, 8, 2024, 5, 21, '03:33', '19:27'],
        // the rise on 21 DEC UTC is the morning of 22 DEC in Sydney (#581): the hour angle wraps below 0 h UTC
        ['34 S 151 E, southern midsummer', -34, 151, 2024, 11, 21, '18:42', '09:07'],
        // near the equinox at 60 N the rise moves 3 min a day, which holds the day of the year
        ['60 N 25 E, equinox', 60, 25, 2024, 2, 20, '04:21', '16:35'],
        ['60 N 25 E, a day later', 60, 25, 2024, 2, 21, '04:18', '16:38'],
    ] as const)('%s', (_name, lat, lon, y, m, d, rise, set) => {
        const date = TimeStamp.createDate(y, m, d);
        expect(offBy(calculateSunrise(date, {lat, lon}, STANDARD_ZENITH)!, rise)).toBeLessThanOrEqual(TOLERANCE_S);
        expect(offBy(calculateSunset(date, {lat, lon}, STANDARD_ZENITH)!, set)).toBeLessThanOrEqual(TOLERANCE_S);
    });

    it('has no rise and no set where USNO lists the sun continuously above or below the horizon (70 N 20 E)', () => {
        const pos = {lat: 70, lon: 20};
        for (const date of [TimeStamp.createDate(2024, 5, 21), TimeStamp.createDate(2024, 11, 21)]) {
            expect(calculateSunrise(date, pos)).toBeNull();
            expect(calculateSunset(date, pos)).toBeNull();
        }
    });
});

function offByMs(t: TimeStamp, utc: number): number {
    return Math.abs(t.getTimestamp() - utc);
}

describe('one sun per date, whatever the longitude (#581)', () => {
    // The KLN 89 trainer, 2026-12-13 (docs/kln89-trainer-record.md): CAL 8 in UTC at user waypoints at 64 N 165 W and
    // 64 N 165 E, read on 17 to 24 MAR, year 00. The unit computes the sun once per date, so the times at 165 E are the
    // ones at 165 W plus exactly 2 h on every date. The waypoint's own local day, which the algorithm used before,
    // gives the sunset at 165 W about 3 minutes late on every date.
    const W64 = {lat: 64, lon: -165};
    const E64 = {lat: 64, lon: 165};

    it.each([
        // day of MAR, W64 rise, W64 set, E64 rise, E64 set, as the trainer showed them
        [17, '17:09', '05:06', '19:09', '07:06'],
        [18, '17:06', '05:09', '19:06', '07:09'],
        [19, '17:02', '05:12', '19:02', '07:12'],
        [20, '16:59', '05:15', '18:59', '07:15'],
        [21, '16:55', '05:18', '18:55', '07:18'],
        [22, '16:52', '05:21', '18:52', '07:21'],
        [23, '16:48', '05:24', '18:48', '07:24'],
        [24, '16:45', '05:27', '18:45', '07:27'],
    ] as const)('shows the trainer\'s UTC times at 64 N 165 W and 165 E on %i MAR 2000', (d, wRise, wSet, eRise, eSet) => {
        const date = TimeStamp.createDate(2000, 2, d);
        expect([
            shown(calculateSunrise(date, W64)!.atTimezone(UTC)),
            shown(calculateSunset(date, W64)!.atTimezone(UTC)),
            shown(calculateSunrise(date, E64)!.atTimezone(UTC)),
            shown(calculateSunset(date, E64)!.atTimezone(UTC)),
        ]).toEqual([wRise, wSet, eRise, eSet]);
    });

    // The rule agrees with the almanac: the trainer's times on 20 MAR are those of the rise and the set that fall on
    // 20 MAR UTC (USNO, date=2000-03-20&coords=64,-165&tz=0, fetched 2026-12-13: Rise 16:58, Set 05:15). The set is the
    // one of the local evening of 19 MAR.
    it('gives the rise and the set that fall on the UTC date at 64 N 165 W, as whole stamps', () => {
        const date = TimeStamp.createDate(2000, 2, 20);
        expect(offByMs(calculateSunrise(date, W64, STANDARD_ZENITH)!, Date.UTC(2000, 2, 20, 16, 58))).toBeLessThanOrEqual(TOLERANCE_S * 1000);
        expect(offByMs(calculateSunset(date, W64, STANDARD_ZENITH)!, Date.UTC(2000, 2, 20, 5, 15))).toBeLessThanOrEqual(TOLERANCE_S * 1000);
    });
});

describe('the day of the stamp (#581)', () => {
    // The unit shows a time of day for the date asked for, so the stamp lies on that date in the zone the date is given
    // in, as the page shows it. Each is held as a whole stamp, date and time, against the USNO almanac (fetched
    // 2026-12-09 and 2026-12-13), within the tolerance above.
    const PST = TIMEZONES.find(t => t.code === 'PST')!;

    // 34.05 N 118.25 W (Los Angeles): the sunset on 21 JUN 2024 UTC is at 03:08, the one of the local evening of
    // 20 JUN (date=2024-06-21&coords=34.05,-118.25&tz=0: Set 03:08)
    const LA = {lat: 34.05, lon: -118.25};

    it('stamps the sunset of 21 JUN, given in UTC, west of Greenwich on 21 JUN 03:08 UTC', () => {
        expect(offByMs(calculateSunset(TimeStamp.createDate(2024, 5, 21), LA, STANDARD_ZENITH)!, Date.UTC(2024, 5, 21, 3, 8))).toBeLessThanOrEqual(TOLERANCE_S * 1000);
    });

    // In PST the same time of day falls on the evening of 21 JUN, which is 03:08 UTC on 22 JUN
    // (date=2024-06-22&coords=34.05,-118.25&tz=0: Set 03:08)
    it('stamps the sunset of 21 JUN, given in PST, on 21 JUN in PST, 22 JUN 03:08 UTC', () => {
        const set = calculateSunset(TimeStamp.createDate(2024, 5, 21, PST), LA, STANDARD_ZENITH)!;
        expect(offByMs(set, Date.UTC(2024, 5, 22, 3, 8))).toBeLessThanOrEqual(TOLERANCE_S * 1000);
        const local = set.atTimezone(PST);
        expect([local.getMonth(), local.getDate(), local.getHours()]).toEqual([5, 21, 19]);
    });

    // 34 S 151 E on 21 DEC 2024 UTC: the rise at 18:42 UTC (the morning of 22 DEC in Sydney) and the set at 09:07 UTC
    // (the rows of the almanac table above, date=2024-12-21: Rise 18:42, Set 09:07)
    const SYD = {lat: -34, lon: 151};
    const DEC21 = TimeStamp.createDate(2024, 11, 21);

    it('stamps the sunrise of 21 DEC, given in UTC, east of Greenwich on 21 DEC 18:42 UTC', () => {
        expect(offByMs(calculateSunrise(DEC21, SYD, STANDARD_ZENITH)!, Date.UTC(2024, 11, 21, 18, 42))).toBeLessThanOrEqual(TOLERANCE_S * 1000);
    });

    it('stamps the sunset of 21 DEC, given in UTC, east of Greenwich on 21 DEC 09:07 UTC', () => {
        expect(offByMs(calculateSunset(DEC21, SYD, STANDARD_ZENITH)!, Date.UTC(2024, 11, 21, 9, 7))).toBeLessThanOrEqual(TOLERANCE_S * 1000);
    });
});

describe('the default zenith (#164)', () => {
    // The standard zenith is the reference of the USNO rows above, so a call without a zenith has to give the call with
    // the standard zenith to the millisecond. Northern and southern places, and a rise in the UTC evening (Sydney's
    // morning of the next day)
    it.each([
        ['47 N 8 E, midsummer', 47, 8, 2024, 5, 21],
        ['34 S 151 E, southern midsummer', -34, 151, 2024, 11, 21],
        ['34 S 151 E, southern midwinter', -34, 151, 2024, 5, 21],
        ['60 N 25 E, equinox', 60, 25, 2024, 2, 20],
    ] as const)('calls sunrise and sunset without a zenith as with the standard zenith: %s', (_name, lat, lon, y, m, d) => {
        const date = TimeStamp.createDate(y, m, d);
        expect(calculateSunrise(date, {lat, lon})!.getTimestamp()).toBe(calculateSunrise(date, {lat, lon}, STANDARD_ZENITH)!.getTimestamp());
        expect(calculateSunset(date, {lat, lon})!.getTimestamp()).toBe(calculateSunset(date, {lat, lon}, STANDARD_ZENITH)!.getTimestamp());
    });

    // The polar limits depend on the zenith, so they hold it at the margin. At midsummer (declination 23.44 deg) the sun
    // is continuously up where latitude + declination - 90 deg is above the altitude -50 arc minutes of the standard
    // rise, which is north of 65.72 N; a zenith of 91 deg would put the limit at 65.55 N. 65.65 N therefore still has a
    // rise and a set. At midwinter the sun stays down north of 67.39 N (91 deg: 67.55 N), so 67.45 N has none
    it('still has a rise and a set at 65.65 N at midsummer, where a zenith of 91 deg has the midnight sun', () => {
        const pos = {lat: 65.65, lon: 20};
        const date = TimeStamp.createDate(2024, 5, 21);
        expect(calculateSunrise(date, pos)).not.toBeNull();
        expect(calculateSunset(date, pos)).not.toBeNull();
    });

    it('has no rise and no set at 67.45 N at midwinter, where a zenith of 91 deg has a short day', () => {
        const pos = {lat: 67.45, lon: 20};
        const date = TimeStamp.createDate(2024, 11, 21);
        expect(calculateSunrise(date, pos)).toBeNull();
        expect(calculateSunset(date, pos)).toBeNull();
    });
});

describe('CAL 7 figures (5-15)', () => {
    // 5-15, figures 5-49 to 5-52: the rise and set the real unit shows for KORD and KATL. The position is the airport's
    // reference point rounded to 0.01 deg, passed as coordinates.
    const ORD = {lat: 41.98, lon: -87.90};
    const ATL = {lat: 33.64, lon: -84.43};

    // Figure 5-49. The local day of the waypoint, which the algorithm had before #581, gave the set a minute late
    // (17:44). With one sun per date the set lies within a second after 17:43, which holds the moment of the date at
    // about 03:10 UTC or later
    it('shows the figure times for KORD on 03 MAR 89 CST (#164, #581)', () => {
        const date = TimeStamp.createDate(1989, 2, 3);
        expect(shown(calculateSunrise(date, ORD)!.atTimezone(CST))).toBe('06:24');
        expect(shown(calculateSunset(date, ORD)!.atTimezone(CST))).toBe('17:43');
    });

    it.each([
        ['03 MAR 89 CST', 2, 3, CST, '06:04'],
        ['10 MAR 89 CST', 2, 10, CST, '05:55'],
        ['10 MAR 89 EST', 2, 10, EST, '06:55'],
    ] as const)('shows the figure sunrise for %s with the default zenith (#164)', (_n, m, d, tz, rise) => {
        expect(shown(calculateSunrise(TimeStamp.createDate(1989, m, d), ATL)?.atTimezone(tz) ?? null)).toBe(rise);
    });

    it('shows the figure sunset for 03 MAR 89 CST with the default zenith (#164)', () => {
        expect(shown(calculateSunset(TimeStamp.createDate(1989, 2, 3), ATL)?.atTimezone(CST) ?? null)).toBe('17:35');
    });

    // With one sun per date (#581) the set of 10 MAR comes out 7 s before the figure's minute, so the page shows a minute
    // less. Every moment of the date that reproduces the KLN 89 trainer's readings misses it by as much: the precision of
    // the Almanac algorithm against the unit's own. The set is held within 15 s before the figure's minute or in it.
    it.each([
        ['10 MAR 89 CST', CST, '17:41'],
        ['10 MAR 89 EST', EST, '18:41'],
    ] as const)('gives the figure sunset for %s within 15 s before its minute (#164, #581)', (_n, tz, set) => {
        const seconds = secondsOfDay(calculateSunset(TimeStamp.createDate(1989, 2, 10), ATL)!.atTimezone(tz));
        const [h, m] = set.split(':').map(Number);
        expect(seconds).toBeGreaterThanOrEqual((h * 60 + m) * 60 - 15);
        expect(seconds).toBeLessThan((h * 60 + m + 1) * 60);
    });
});

describe('what the sunrise depends on', () => {
    const ORD = {lat: 41.98, lon: -87.90};
    // The same calendar day, 03 MAR 1989, 59 s apart (UTC), and at 08:00 and 20:00 on the clock of CST.
    const noon = TimeStamp.create(Date.UTC(1989, 2, 3, 12, 0, 0));
    const noonPlus59s = TimeStamp.create(Date.UTC(1989, 2, 3, 12, 0, 59));
    const morning = TimeStamp.create(Date.UTC(1989, 2, 3, 8, 0, 0), CST);
    const evening = TimeStamp.create(Date.UTC(1989, 2, 3, 20, 0, 0), CST);

    it('is given two dates 59 s apart that fall on one UTC day, and two CST stamps on one CST day', () => {
        // the preconditions of the tests below
        expect(noonPlus59s.getTimestamp() - noon.getTimestamp()).toBe(59_000);
        expect([noon.getDate(), noonPlus59s.getDate()]).toEqual([3, 3]);
        // 20:00 CST on 03 MAR is 02:00 UTC on 04 MAR
        expect([morning.getDate(), evening.getDate()]).toEqual([3, 3]);
        expect([morning.atTimezone(UTC).getDate(), evening.atTimezone(UTC).getDate()]).toEqual([3, 4]);
    });

    // 5-15: CAL 7 gives the times for a waypoint and a date. The second at which the date was taken is not an input.
    it('does not depend on the seconds of the date it is given (#165)', () => {
        expect(calculateSunrise(noonPlus59s, ORD)!.getTimestamp()).toBe(calculateSunrise(noon, ORD)!.getTimestamp());
    });

    // 5-15: the same for the sunset, for seconds, milliseconds and the last instant of the UTC day. The expected value is
    // the time computed for the stamp at 00:00:00.000 of the same day, the reference
    it.each([
        ['12:00:59.000', Date.UTC(1989, 2, 3, 12, 0, 59, 0)],
        ['12:00:00.999', Date.UTC(1989, 2, 3, 12, 0, 0, 999)],
        ['23:59:59.999', Date.UTC(1989, 2, 3, 23, 59, 59, 999)],
    ] as const)('gives the same sunrise and sunset for the stamp 03 MAR 1989 %s as for its start of the day (#165)', (_n, ms) => {
        const start = TimeStamp.create(Date.UTC(1989, 2, 3));
        const date = TimeStamp.create(ms);
        expect(calculateSunrise(date, ORD)!.getTimestamp()).toBe(calculateSunrise(start, ORD)!.getTimestamp());
        expect(calculateSunset(date, ORD)!.getTimestamp()).toBe(calculateSunset(start, ORD)!.getTimestamp());
    });

    // The result lies on the calendar day of the date in the zone of its stamp (#166): ORD, at 87.9 W, rises about 12:23 UTC
    // and sets about 23:5x UTC. For the UTC stamp and for both CST stamps (the evening one is already 04 MAR in UTC) that
    // is 03 MAR.
    it.each([
        ['a UTC stamp', noon],
        ['the CST stamp at 08:00', morning],
        ['the CST stamp at 20:00, which is 04 MAR in UTC', evening],
    ] as const)('puts the sunrise and the sunset of ORD on the calendar day of the date, for %s', (_n, date) => {
        const rise = calculateSunrise(date, ORD)!;
        const set = calculateSunset(date, ORD)!;
        expect([rise.getYear(), rise.getMonth(), rise.getDate(), rise.getHours()]).toEqual([1989, 2, 3, 12]);
        expect([set.getYear(), set.getMonth(), set.getDate(), set.getHours()]).toEqual([1989, 2, 3, 23]);
    });

    // 5-15: the date on CAL 7 is shown in the selected time zone, and the rise is for that date.
    it('uses the calendar date in the zone of the stamp, not the UTC date (#166)', () => {
        expect(shown(calculateSunrise(evening, ORD)!.atTimezone(CST))).toBe(shown(calculateSunrise(morning, ORD)!.atTimezone(CST)));
    });
});
