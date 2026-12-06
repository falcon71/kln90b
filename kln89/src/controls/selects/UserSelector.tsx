import {FacilitySearchType, UserFacility} from '@microsoft/msfs-sdk';
import {WaypointSelector} from "./WaypointSelector";
import {PageProps} from "../../pages/Page";
import {WaypointPageState} from "../../data/VolatileMemory";

/**
 * The ident of USR 1 to USR 3: five cells, which search only the user waypoints (3-56; spec of session 6, section 6; the
 * KLN 89 trainer, 2026-12-05: an airport's ident finds nothing on USR)
 */
export class UserSelector extends WaypointSelector<UserFacility> {

    constructor(props: PageProps, state: WaypointPageState, changed: (facility: UserFacility | null, ident: string) => void) {
        super(props, 5, FacilitySearchType.User, state, changed);
    }
}
