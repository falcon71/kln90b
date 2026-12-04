import {EventBus, UserSettingSaveManager} from "@microsoft/msfs-sdk";
import {KLN89BUserSettings} from "./KLN89BUserSettings";

export class KLN89BSettingSaveManager extends UserSettingSaveManager {

    constructor(bus: EventBus, userSettings: KLN89BUserSettings) {
        super(userSettings.getAllSettings(), bus);
    }
}
