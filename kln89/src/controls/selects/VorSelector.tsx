import {Facility, FacilitySearchType, VorFacility} from '@microsoft/msfs-sdk';
import {WaypointSelector} from "./WaypointSelector";
import {PageProps} from "../../pages/Page";
import {WaypointPageState} from "../../data/VolatileMemory";
import {WAYPOINT_KINDS} from "../../data/LastWaypoints";

/** The ident of VOR 1 and VOR 2: three cells, and only the VORs of the database (no localizer, no TACAN, #489) */
export class VorSelector extends WaypointSelector<VorFacility> {

    constructor(props: PageProps, state: WaypointPageState, changed: (facility: VorFacility | null, ident: string) => void) {
        super(props, 3, FacilitySearchType.Vor, state, changed);
    }

    protected override isValidResult(facility: Facility): boolean {
        return WAYPOINT_KINDS.vor.isValid(facility);
    }
}
