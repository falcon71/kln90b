// @vitest-environment happy-dom
import {afterEach, describe, expect, it, vi} from 'vitest';
import {EventBus} from '@microsoft/msfs-sdk';
import {startFakeClock, DEFAULT_START} from '@klncore/testing/sim/clock';
import {TimeStamp} from '@klncore/data/Time';
import {BatteryClock} from '../../../src/data/BatteryClock';
import {LCL_INDEX, Timezones, ZONES} from '../../../src/data/Timezones';
import {KLN89BUserSettings} from '../../../src/settings/KLN89BUserSettings';

afterEach(() => {
    vi.useRealTimers();
});

function clockOver(settings: KLN89BUserSettings): BatteryClock {
    return new BatteryClock(settings.getSetting('clockOffset'));
}

describe('BatteryClock', () => {
    it('is the sim time with an offset of 0', () => {
        startFakeClock();
        const clock = clockOver(new KLN89BUserSettings(new EventBus()));
        expect(clock.now().getTimestamp()).toBe(Date.UTC(2026, 5, 1, 12, 0, 0));
        expect(clock.now().getTimestamp()).toBe(DEFAULT_START.getTime());
    });

    it('is the time that was set, and runs on with the sim', () => {
        startFakeClock();
        const clock = clockOver(new KLN89BUserSettings(new EventBus()));
        clock.set(TimeStamp.create(Date.UTC(2031, 0, 15, 8, 30, 0)));
        expect(clock.now().getTimestamp()).toBe(Date.UTC(2031, 0, 15, 8, 30, 0));
        vi.advanceTimersByTime(90000);
        expect(clock.now().getTimestamp()).toBe(Date.UTC(2031, 0, 15, 8, 31, 30));
    });

    it('keeps the offset in the setting, so that a new instance continues', () => {
        startFakeClock();
        const settings = new KLN89BUserSettings(new EventBus());
        clockOver(settings).set(TimeStamp.create(Date.UTC(2031, 0, 15, 8, 30, 0)));
        expect(settings.getSetting('clockOffset').get()).toBe(Date.UTC(2031, 0, 15, 8, 30, 0) - DEFAULT_START.getTime());
        expect(clockOver(settings).now().getTimestamp()).toBe(Date.UTC(2031, 0, 15, 8, 30, 0));
    });
});

describe('the zone list', () => {
    it('has the codes, offsets and name lines of the knob, in its order', () => {
        expect(ZONES.map(z => [z.code, z.offsetMinutes, z.name])).toEqual([
            ['UTC', 0, 'Cord Univers/Z  '],
            ['GST', -180, 'Greenland Std   '],
            ['GDT', -120, 'Greenland Day   '],
            ['ATS', -240, ' Atlantic Std   '],
            ['ATD', -180, ' Atlantic Day   '],
            ['EST', -300, ' Eastern Std    '],
            ['EDT', -240, ' Eastern Day    '],
            ['CST', -360, ' Central Std    '],
            ['CDT', -300, ' Central Day    '],
            ['MST', -420, ' Mountain Std   '],
            ['MDT', -360, ' Mountain Day   '],
            ['PST', -480, ' Pacific Std    '],
            ['PDT', -420, ' Pacific Day    '],
            ['AKS', -540, '  Alaska Std    '],
            ['AKD', -480, '  Alaska Day    '],
            ['HAS', -600, '  Hawaii Std    '],
            ['HAD', -540, '  Hawaii Day    '],
            ['SST', -660, '  Samoa Std     '],
            ['SDT', -600, '  Samoa Day     '],
            ['LCL', 0, 'Local=UTC+00:00 '],
        ]);
        expect(LCL_INDEX).toBe(19);
        for (const zone of ZONES) {
            expect(zone.name).toHaveLength(16);
        }
    });
});

describe('Timezones', () => {
    function zones(): { zones: Timezones, settings: KLN89BUserSettings } {
        const settings = new KLN89BUserSettings(new EventBus());
        return {zones: new Timezones(settings), settings};
    }

    it('converts UTC to EST', () => {
        const {zones: tz, settings} = zones();
        tz.setIndex(5);
        expect(settings.getSetting('timezone').get()).toBe(5);
        const local = tz.toZone(TimeStamp.create(Date.UTC(2026, 11, 4, 14, 15)));
        expect(local.getHours()).toBe(9);
        expect(local.getMinutes()).toBe(15);
        expect(local.getDate()).toBe(4);
    });

    it('converts UTC across a leap day at LCL +12:00 and back', () => {
        const {zones: tz} = zones();
        tz.setLocalOffsetMinutes(720);
        tz.setIndex(LCL_INDEX);
        const utc = TimeStamp.create(Date.UTC(2000, 1, 29, 22, 55));
        const local = tz.toZone(utc);
        expect([local.getYear(), local.getMonth(), local.getDate(), local.getHours(), local.getMinutes()]).toEqual([2000, 2, 1, 10, 55]);
        expect(tz.fromZone(local).getTimestamp()).toBe(Date.UTC(2000, 1, 29, 22, 55));
    });

    it('takes an entered date in the zone and keeps the zone time of day, at LCL +12:00 on the UTC day before', () => {
        const {zones: tz} = zones();
        tz.setLocalOffsetMinutes(720);
        tz.setIndex(LCL_INDEX);
        // 2026-06-01 22:55 UTC is 02 JUN 10:55 in the zone
        const after = tz.withZoneDate(TimeStamp.create(Date.UTC(2026, 5, 1, 22, 55, 17)), 2026, 5, 5);
        expect(after.getTimestamp()).toBe(Date.UTC(2026, 5, 4, 22, 55, 17));
    });

    it('takes an entered time in the zone, keeps the zone date and starts at the full minute', () => {
        const {zones: tz} = zones();
        tz.setIndex(5);
        // 2026-06-02 02:30:41 UTC is 01 JUN 21:30 EST: the zone's date is the day before
        const after = tz.withZoneTime(TimeStamp.create(Date.UTC(2026, 5, 2, 2, 30, 41, 500)), 23, 10);
        expect(after.getTimestamp()).toBe(Date.UTC(2026, 5, 2, 4, 10, 0));
    });

    it('converts a half-hour offset', () => {
        const {zones: tz} = zones();
        tz.setLocalOffsetMinutes(-210);
        tz.setIndex(LCL_INDEX);
        const local = tz.toZone(TimeStamp.create(Date.UTC(2026, 5, 1, 12, 0)));
        expect([local.getHours(), local.getMinutes()]).toEqual([8, 30]);
    });

    it('formats the name line of LCL', () => {
        const {zones: tz} = zones();
        expect(tz.lclNameLine()).toBe('Local=UTC+00:00 ');
        tz.setLocalOffsetMinutes(-210);
        expect(tz.lclNameLine()).toBe('Local=UTC-03:30 ');
        tz.setLocalOffsetMinutes(720);
        expect(tz.lclNameLine()).toBe('Local=UTC+12:00 ');
        tz.setIndex(LCL_INDEX);
        expect(tz.current().name).toBe('Local=UTC+12:00 ');
        expect(tz.current().code).toBe('LCL');
        expect(tz.current().offsetMinutes()).toBe(720);
    });

    it('clamps the local offset to plus and minus 12 hours and keeps it when another zone is selected', () => {
        const {zones: tz, settings} = zones();
        tz.setLocalOffsetMinutes(900);
        expect(settings.getSetting('localTimeOffset').get()).toBe(720);
        tz.setLocalOffsetMinutes(-900);
        expect(settings.getSetting('localTimeOffset').get()).toBe(-720);
        tz.setLocalOffsetMinutes(-90);
        tz.setIndex(LCL_INDEX);
        tz.setIndex(2);
        expect(tz.localOffsetMinutes()).toBe(-90);
        expect(tz.current().code).toBe('GDT');
        expect(tz.current().offsetMinutes()).toBe(-120);
    });

    it('reads a stored zone outside the list as UTC and does not write it back', () => {
        const {zones: tz, settings} = zones();
        settings.getSetting('timezone').set(99);
        expect(tz.index()).toBe(0);
        expect(tz.current().code).toBe('UTC');
        expect(tz.toZone(TimeStamp.create(Date.UTC(2026, 5, 1, 12, 0))).getHours()).toBe(12);
        expect(settings.getSetting('timezone').get()).toBe(99);
        settings.getSetting('timezone').set(-1);
        expect(tz.index()).toBe(0);
    });

    it('clamps a stored local offset on read, which the setter did not write', () => {
        const {zones: tz, settings} = zones();
        settings.getSetting('localTimeOffset').set(900);
        tz.setIndex(LCL_INDEX);
        expect(tz.localOffsetMinutes()).toBe(720);
        expect(tz.current().name).toBe('Local=UTC+12:00 ');
        expect(settings.getSetting('localTimeOffset').get()).toBe(900);
    });

    it('refuses to select a zone outside the list', () => {
        const {zones: tz} = zones();
        expect(() => tz.setIndex(20)).toThrow(RangeError);
    });
});
