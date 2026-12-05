import {FacilitySearchType, IntersectionFacility} from '@microsoft/msfs-sdk';
import {WaypointSelector} from "./WaypointSelector";
import {PageProps} from "../../pages/Page";
import {WaypointPageState} from "../../data/VolatileMemory";

/** The ident of INT 1 and INT 2: five cells */
export class IntersectionSelector extends WaypointSelector<IntersectionFacility> {

    constructor(props: PageProps, state: WaypointPageState, changed: (facility: IntersectionFacility | null, ident: string) => void) {
        super(props, 5, FacilitySearchType.Intersection, state, changed);
    }
}
