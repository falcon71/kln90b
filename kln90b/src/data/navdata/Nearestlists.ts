import {FacilityClient, FacilitySearchType, FacilityType, UserSettingManager} from "@microsoft/msfs-sdk";
import {Sensors} from "../../Sensors";
import {KLN90BUserSettings, KLN90BUserSettingsTypes} from "../../settings/KLN90BUserSettings";
import {CoreUserSettingsTypes} from "@klncore/settings/CoreUserSettings";
import {AirportNearestList, NdbNearestList, VorNearestList} from "@klncore/data/navdata/NearestList";

export class Nearestlists {
    public readonly aptNearestList: AirportNearestList;
    public readonly vorNearestList: VorNearestList;
    public readonly ndbNearestList: NdbNearestList;


    constructor(facilityLoader: FacilityClient, sensors: Sensors, userSettings: KLN90BUserSettings) {
        //Through the interface: its type parameter is covariant, the class's is not, so only the interface widens to the core's settings
        const unitSettings: UserSettingManager<KLN90BUserSettingsTypes> = userSettings;
        const coreSettings: UserSettingManager<CoreUserSettingsTypes> = unitSettings;
        const position = () => sensors.in.gps.coords;
        this.aptNearestList = new AirportNearestList(facilityLoader, position, FacilitySearchType.Airport, FacilityType.Airport, coreSettings);
        this.vorNearestList = new VorNearestList(facilityLoader, position, FacilitySearchType.Vor, FacilityType.VOR, coreSettings);
        this.ndbNearestList = new NdbNearestList(facilityLoader, position, FacilitySearchType.Ndb, FacilityType.NDB, coreSettings);
    }

    public init() {
        return Promise.all([this.aptNearestList.init(), this.vorNearestList.init(), this.ndbNearestList.init()]);
    }
}
