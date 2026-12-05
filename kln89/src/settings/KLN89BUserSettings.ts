import {DefaultUserSettingManager, EventBus} from "@microsoft/msfs-sdk";
import {CoreUserSettingsTypes} from "@klncore/settings/CoreUserSettings";

/** The settings of the core; every session that gives the unit a setting adds its key here */
export type KLN89BUserSettingsTypes = CoreUserSettingsTypes;

export class KLN89BUserSettings extends DefaultUserSettingManager<KLN89BUserSettingsTypes> {

    constructor(bus: EventBus) {
        super(bus, [
            {
                name: "powercycles",
                defaultValue: 0,
            },
            {
                name: "barosetting",
                defaultValue: 29.92,
            },
        ]);
    }

}

/**
 * The storage key of a profile. Every key of the KLN 89B starts with "KLN89B.", so that it never reads or overwrites
 * what the KLN 90B stored for the same aircraft.
 * @param atcModel The ATC MODEL SimVar of the aircraft
 */
export function saveKey(atcModel: string): string {
    return `KLN89B.${atcModel}.profile_1`;
}
