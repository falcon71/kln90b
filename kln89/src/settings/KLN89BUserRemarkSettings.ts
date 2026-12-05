import {DefaultUserSettingManager, EventBus, UserSettingDefinition} from '@microsoft/msfs-sdk';
import {RemarkSettingsTypes} from '@klncore/settings/RemarksManager';

/**
 * The characters of one remark line: 16, cells 7 to 22 of APT 6. The guide says 14 (3-50); the trainer edits, shows and
 * stores 16 (docs/kln89-trainer-record.md, 2026-12-05), and the trainer wins (the maintainer, 2026-12-05). This
 * constant is the only place that names the number.
 */
export const REMARK_LINE_LENGTH = 16;

/** 3-50: the remarks of up to 100 airports, one slot each */
export const REMARK_SLOT_COUNT = 100;

/** The format of the slots from the start: the waypoint's ICAO as a V2 string, then the three lines (RemarksManager). The KLN 89 never had another */
const REMARK_FORMAT = 2;

type Def = UserSettingDefinition<RemarkSettingsTypes[keyof RemarkSettingsTypes]>;

/**
 * The airport remarks, in settings of their own beside KLN89BUserSettings. The unit saves them under the same
 * `KLN89B.<ATC MODEL>.profile_1` key prefix (KLN89BSettingSaveManager), so they never meet the KLN 90B's slots.
 */
export class KLN89BUserRemarkSettings {
    /** One manager per unit: a boot builds its own, so that no state outlives the unit */
    public static create(bus: EventBus): DefaultUserSettingManager<RemarkSettingsTypes> {
        const defs: Def[] = [];
        for (let i = 0; i < REMARK_SLOT_COUNT; i++) {
            defs.push({name: `rmk${i}`, defaultValue: ''});
        }
        defs.push({name: 'remarkFormat', defaultValue: REMARK_FORMAT});
        return new DefaultUserSettingManager(bus, defs) as DefaultUserSettingManager<RemarkSettingsTypes>;
    }
}
