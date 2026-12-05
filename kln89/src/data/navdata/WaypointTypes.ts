import {Facility, FacilityType, ICAO, IcaoValue} from "@microsoft/msfs-sdk";
import {isUserWaypoint} from "@klncore/data/navdata/IcaoBuilder";

/** The type of a waypoint as the unit names it: the page type that shows it */
export type WaypointType = 'APT' | 'VOR' | 'NDB' | 'INT' | 'USR';

/** The facility types the unit has pages for, by the type of their ICAO */
const WAYPOINT_TYPES: Partial<Record<FacilityType, WaypointType>> = {
    [FacilityType.Airport]: 'APT',
    [FacilityType.VOR]: 'VOR',
    [FacilityType.NDB]: 'NDB',
    [FacilityType.Intersection]: 'INT',
    [FacilityType.USR]: 'USR',
};

/**
 * The type of the waypoint with this ICAO, or null for a kind the unit has no page for (a runway, a visual point). A
 * user waypoint is USR whatever kind of waypoint it was made as: the unit keeps its user waypoints on the USR pages
 * (3-56, 3-57). The one place that says which facilities are waypoints of the unit
 */
export function waypointTypeOfIcao(icao: IcaoValue): WaypointType | null {
    if (isUserWaypoint({icaoStruct: icao} as Facility)) {
        return 'USR';
    }
    return WAYPOINT_TYPES[ICAO.getFacilityTypeFromValue(icao)] ?? null;
}

/**
 * The type of a facility, as waypointTypeOfIcao
 * @throws Error for a facility of a kind the unit has no page for (a runway, a visual point)
 */
export function waypointType(facility: Facility): WaypointType {
    const type = waypointTypeOfIcao(facility.icaoStruct);
    if (type === null) {
        throw new Error(`No waypoint type for the facility type ${ICAO.getFacilityTypeFromValue(facility.icaoStruct)}`);
    }
    return type;
}
