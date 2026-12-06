import {ICAO, UserFacility, UserFacilityType} from '@microsoft/msfs-sdk';
import {USER_WAYPOINT} from '@klncore/data/navdata/IcaoBuilder';
import {PageProps} from '../../src/pages/Page';

/**
 * Adds a user waypoint at the position to the unit's repository, as a creation on the USR pages does: the persistor
 * writes its slot, and the user waypoint scan list follows the repository's sync
 * @param props the props of a booted unit
 * @param ident the ident, at most five characters
 * @param lat the latitude in degrees, north positive
 * @param lon the longitude in degrees, east positive
 * @returns the waypoint as the repository holds it
 */
export function addUserWaypoint(props: PageProps, ident: string, lat: number, lon: number): UserFacility {
    const icaoStruct = ICAO.value('U', USER_WAYPOINT, '', ident);
    const facility: UserFacility = {
        icao: ICAO.valueToStringV2(icaoStruct), icaoStruct, name: '', lat, lon, region: USER_WAYPOINT, city: '',
        isTemporary: false, userFacilityType: UserFacilityType.LAT_LONG,
    };
    props.facilityRepository.add(facility);
    return facility;
}
