import {EventBus, FacilityClient, FacilitySearchType, VorFacility} from "@microsoft/msfs-sdk";
import {WaypointSelector} from "./WaypointSelector";
import {isInDatabase} from "@klncore/data/navdata/DatabaseVor";


export class VorSelector extends WaypointSelector<VorFacility> {

    constructor(bus: EventBus, ident: string, facilityLoader: FacilityClient, changedCallback: (icao: VorFacility | string) => void) {
        super(bus, ident, facilityLoader, 3, FacilitySearchType.Vor, changedCallback);
    }


    protected override isValidResult(facility: VorFacility): boolean {
        return isInDatabase(facility);
    }
}
