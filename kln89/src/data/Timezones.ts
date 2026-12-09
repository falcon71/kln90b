import {UserSettingManager} from "@microsoft/msfs-sdk";
import {Timezone, TimeStamp, UTC} from "@klncore/data/Time";
import {KLN89BUserSettingsTypes} from "../settings/KLN89BUserSettings";

/** One entry of the zone list */
export interface ZoneDefinition {
    /** The abbreviation, as the unit shows it in the zone field */
    code: string;
    /** The offset to UTC in minutes. LCL has the pilot's offset (a user setting) instead; its 0 here is unused */
    offsetMinutes: number;
    /** The name line of SET 2, 16 cells (the KLN 89 trainer; the names agree with the guide's figures, 3-60) */
    name: string;
}

/** A zone as the unit has it now: LCL with the offset the pilot set */
export interface Zone {
    code: string;
    /** The name line of SET 2, 16 cells */
    name: string;

    offsetMinutes(): number;
}

/** In the order of the knob (spec of session 2, section 9) */
export const ZONES: readonly ZoneDefinition[] = [
    {code: 'UTC', offsetMinutes: 0, name: 'Cord Univers/Z  '},
    {code: 'GST', offsetMinutes: -180, name: 'Greenland Std   '},
    {code: 'GDT', offsetMinutes: -120, name: 'Greenland Day   '},
    {code: 'ATS', offsetMinutes: -240, name: ' Atlantic Std   '},
    {code: 'ATD', offsetMinutes: -180, name: ' Atlantic Day   '},
    {code: 'EST', offsetMinutes: -300, name: ' Eastern Std    '},
    {code: 'EDT', offsetMinutes: -240, name: ' Eastern Day    '},
    {code: 'CST', offsetMinutes: -360, name: ' Central Std    '},
    {code: 'CDT', offsetMinutes: -300, name: ' Central Day    '},
    {code: 'MST', offsetMinutes: -420, name: ' Mountain Std   '},
    {code: 'MDT', offsetMinutes: -360, name: ' Mountain Day   '},
    {code: 'PST', offsetMinutes: -480, name: ' Pacific Std    '},
    {code: 'PDT', offsetMinutes: -420, name: ' Pacific Day    '},
    {code: 'AKS', offsetMinutes: -540, name: '  Alaska Std    '},
    {code: 'AKD', offsetMinutes: -480, name: '  Alaska Day    '},
    {code: 'HAS', offsetMinutes: -600, name: '  Hawaii Std    '},
    {code: 'HAD', offsetMinutes: -540, name: '  Hawaii Day    '},
    {code: 'SST', offsetMinutes: -660, name: '  Samoa Std     '},
    {code: 'SDT', offsetMinutes: -600, name: '  Samoa Day     '},
    {code: 'LCL', offsetMinutes: 0, name: 'Local=UTC+00:00 '},
];

export const LCL_INDEX = ZONES.length - 1;

/** The offset of LCL goes from -12:00 to +12:00 (spec of session 2, section 9) */
const MAX_LOCAL_OFFSET_MINUTES = 720;

const MINUTE_MS = 60000;

/**
 * An offset to UTC, six cells: the sign, always shown, hours and minutes, `+05:30`, `-03:30`, `+00:00` (the KLN 89
 * trainer, SET 2)
 * @param minutes the offset in minutes, east of UTC positive
 */
export function formatOffset(minutes: number): string {
    const abs = Math.abs(minutes);
    return `${minutes < 0 ? '-' : '+'}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
}

/** The zone of SET 2 and the conversion between UTC and the zone, over the user settings `timezone` and `localTimeOffset` */
export class Timezones {

    /** @param userSettings passed as the SDK's manager of the unit's settings type (kln89/CLAUDE.md, Settings) */
    constructor(private readonly userSettings: UserSettingManager<KLN89BUserSettingsTypes>) {
    }

    /** The index of the zone; a stored value outside the list reads as 0 (UTC) and is not written back */
    public index(): number {
        const stored = this.userSettings.getSetting('timezone').get();
        return Number.isInteger(stored) && stored >= 0 && stored < ZONES.length ? stored : 0;
    }

    /** @throws RangeError for an index outside the list */
    public setIndex(index: number): void {
        if (!Number.isInteger(index) || index < 0 || index >= ZONES.length) {
            throw new RangeError(`The zone index ${index} is not in the list`);
        }
        this.userSettings.getSetting('timezone').set(index);
    }

    public current(): Zone {
        return this.zoneAt(this.index());
    }

    /**
     * The zone of an index of the list, LCL with the pilot's offset: CAL 8's zone of its own (4-29)
     * @throws RangeError for an index outside the list
     */
    public zoneAt(index: number): Zone {
        if (!Number.isInteger(index) || index < 0 || index >= ZONES.length) {
            throw new RangeError(`The zone index ${index} is not in the list`);
        }
        const definition = ZONES[index];
        return {
            code: definition.code,
            name: index === LCL_INDEX ? this.lclNameLine() : definition.name,
            offsetMinutes: () => index === LCL_INDEX ? this.localOffsetMinutes() : definition.offsetMinutes,
        };
    }

    /** The offset of LCL in minutes; a stored value that is not a number reads as 0 */
    public localOffsetMinutes(): number {
        const stored = this.userSettings.getSetting('localTimeOffset').get();
        return Number.isFinite(stored) ? Math.max(-MAX_LOCAL_OFFSET_MINUTES, Math.min(MAX_LOCAL_OFFSET_MINUTES, stored)) : 0;
    }

    /** Kept when another zone is selected; clamped to -12:00 to +12:00 */
    public setLocalOffsetMinutes(minutes: number): void {
        this.userSettings.getSetting('localTimeOffset').set(Math.max(-MAX_LOCAL_OFFSET_MINUTES, Math.min(MAX_LOCAL_OFFSET_MINUTES, minutes)));
    }

    /** The name line of LCL, 16 cells: `Local=UTC+hh:mm `, with the sign always shown */
    public lclNameLine(): string {
        return `Local=UTC${formatOffset(this.localOffsetMinutes())} `;
    }

    /** UTC to the current zone */
    public toZone(utc: TimeStamp): TimeStamp {
        return TimeStamp.create(utc.getTimestamp(), UTC).atTimezone(this.timezone());
    }

    /** The current zone to UTC, for a date or a time the pilot entered in the zone */
    public fromZone(local: TimeStamp): TimeStamp {
        return TimeStamp.create(local.getTimestamp(), this.timezone()).atTimezone(UTC);
    }

    /**
     * The time after the pilot entered a date in the current zone: the zone shows the entered date, and its time of day
     * is unchanged (the KLN 89 trainer, 2026-12-05: a date typed in is taken in the selected zone)
     * @param utc the time before the entry
     * @param month 0 for January
     */
    public withZoneDate(utc: TimeStamp, year: number, month: number, day: number): TimeStamp {
        return this.fromZone(this.toZone(utc).withDate(year, month, day));
    }

    /**
     * The time after the pilot entered a time of day in the current zone: the zone's date is unchanged, and the clock
     * starts at the entered hour and minute with the seconds at zero (3-5; the KLN 89 trainer)
     * @param utc the time before the entry
     */
    public withZoneTime(utc: TimeStamp, hours: number, minutes: number): TimeStamp {
        return this.fromZone(this.toZone(utc).withEnteredTime(hours, minutes));
    }

    /** The core's zone type for the current zone; its offset is in hours */
    private timezone(): Timezone {
        const zone = this.current();
        return new Timezone(zone.code, zone.offsetMinutes() * MINUTE_MS / 3600000, zone.name);
    }
}
