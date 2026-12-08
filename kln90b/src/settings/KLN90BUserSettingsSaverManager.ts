import {EventBus, UserSettingSaveManager} from '@microsoft/msfs-sdk';
import {KLN90BUserSettings} from "./KLN90BUserSettings";
import {KLN90BUserWaypointsSettings} from "./KLN90BUserWaypoints";
import {KLN90BUserFlightplansSettings} from "./KLN90BUserFlightplans";
import {KLN90BUserRemarkSettings} from "./KLN90BUserRemarkSettings";
import {KLN90BFailureSettings} from "./KLN90BFailureSettings";
import {KLN90BEepromSettings} from "./KLN90BEepromSettings";


export class KLN90BSettingSaveManager extends UserSettingSaveManager {
    /** Saves userDataFormat alone (#575) */
    private readonly dataFormatSaver: UserSettingSaveManager;

    constructor(bus: EventBus, userSettings: KLN90BUserSettings) {
        const klnUserWaypoints = KLN90BUserWaypointsSettings.getManager(bus);
        const klnUserFlightplans = KLN90BUserFlightplansSettings.getManager(bus);
        const klnUserRemarks = KLN90BUserRemarkSettings.getManager(bus);
        const klnFailures = KLN90BFailureSettings.getManager(bus);
        const klnEeprom = KLN90BEepromSettings.getManager(bus);
        const settings = userSettings.getAllSettings().concat(klnUserWaypoints.getAllSettings(), klnUserFlightplans.getAllSettings(), klnUserRemarks.getAllSettings(), klnFailures.getAllSettings(), klnEeprom.getAllSettings());

        super(settings, bus);
        this.dataFormatSaver = new UserSettingSaveManager([userSettings.getSetting("userDataFormat")], bus);
    }

    /**
     * Writes userDataFormat to the storage (#575). Its default is 2, the only format, and the autosave writes a setting
     * only when it changes, so a fresh install or a store that never had the key would keep none. An older version reads
     * a missing key as 0 and runs its V1 loaders on the V2 slots; with the key written it reads them as V2.
     * @param key The key of the storage, as for load and startAutoSave
     */
    public saveDataFormat(key: string): void {
        this.dataFormatSaver.save(key);
    }
}