import {FacilitySearchType, NdbFacility} from '@microsoft/msfs-sdk';
import {WaypointSelector} from "./WaypointSelector";
import {PageProps} from "../../pages/Page";
import {WaypointPageState} from "../../data/VolatileMemory";

/** The ident of NDB 1 and NDB 2: three cells */
export class NdbSelector extends WaypointSelector<NdbFacility> {

    constructor(props: PageProps, state: WaypointPageState, changed: (facility: NdbFacility | null, ident: string) => void) {
        super(props, 3, FacilitySearchType.Ndb, state, changed);
    }
}
