import {EventBus, UserSettingManager, UserSettingSaveManager} from "@microsoft/msfs-sdk";
import {RemarkSettingsTypes} from "@klncore/settings/RemarksManager";
import {KLN89BUserSettings} from "./KLN89BUserSettings";

export class KLN89BSettingSaveManager extends UserSettingSaveManager {

    constructor(bus: EventBus, userSettings: KLN89BUserSettings, remarkSettings: UserSettingManager<RemarkSettingsTypes>) {
        super([...userSettings.getAllSettings(), ...remarkSettings.getAllSettings()], bus);
    }
}
