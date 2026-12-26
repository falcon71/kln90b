import {AirportFacility, Facility, FacilitySearchType} from '@microsoft/msfs-sdk';
import {WaypointSelector} from "./WaypointSelector";
import {PageProps} from "../../pages/Page";
import {WaypointPageState} from "../../data/VolatileMemory";
import {WAYPOINT_KINDS} from "../../data/LastWaypoints";

/**
 * The ident of the APT pages: four cells (the KLN 89 trainer, session 4), and only the airports of the database. A
 * heliport is an airport like any other (spec of session 5, section 6a)
 */
export class AirportSelector extends WaypointSelector<AirportFacility> {

    constructor(props: PageProps, state: WaypointPageState, changed: (facility: AirportFacility | null, ident: string) => void) {
        super(props, 4, FacilitySearchType.Airport, state, changed);
    }

    protected override isValidResult(facility: Facility): boolean {
        return WAYPOINT_KINDS.apt.isValid(facility);
    }
}
