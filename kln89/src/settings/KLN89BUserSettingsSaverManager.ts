import {EventBus, UserSettingManager, UserSettingSaveManager} from "@microsoft/msfs-sdk";
import {RemarkSettingsTypes} from "@klncore/settings/RemarksManager";
import {KLN89BUserSettings} from "./KLN89BUserSettings";
import {KLN89BUserWaypointSettingsTypes} from "./KLN89BUserWaypoints";

export class KLN89BSettingSaveManager extends UserSettingSaveManager {

    constructor(bus: EventBus, userSettings: KLN89BUserSettings, remarkSettings: UserSettingManager<RemarkSettingsTypes>,
                waypointSettings: UserSettingManager<KLN89BUserWaypointSettingsTypes>) {
        super([...userSettings.getAllSettings(), ...remarkSettings.getAllSettings(), ...waypointSettings.getAllSettings()], bus);
    }
}
