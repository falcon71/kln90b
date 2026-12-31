import {Facility, ICAO, IcaoValue, UserSettingManager} from "@microsoft/msfs-sdk";
import {CoreUserSettingsTypes} from "../../settings/CoreUserSettings";
import {KLNFacilityLoader} from "../navdata/KLNFacilityLoader";

/**
 * Restores the waypoint remembered from the power-off (ActiveWaypoint.rememberActive) from the setting `activeWaypoint`,
 * which holds its ICAO string (KLN 90B 3-8, KLN 89 3-7). Versions before #415 saved a V1 string (12 characters), later ones a V2 string; a stored V1
 * value stays as it is until a waypoint is remembered the next time, which is always V2, or none is.
 *
 * Posts no text: a unit that wants to tell the pilot of a waypoint that is gone does it in `onMissing`, which also
 * decides whether the case is worth a message at all.
 *
 * @param settings The unit's settings
 * @param loader The facility loader
 * @param onMissing Called, once, with the ICAO value of a waypoint that did not load (no longer in the database)
 * @returns The facility, or null for an empty setting and for a waypoint that did not load. Any stored string goes to
 * the facility loader, and one that does not load (a string that is no waypoint at all included) calls onMissing and
 * gives null
 */
export async function restoreLastActiveWaypoint(settings: UserSettingManager<CoreUserSettingsTypes>, loader: KLNFacilityLoader, onMissing: (icao: IcaoValue) => void): Promise<Facility | null> {
    const lastActiveIcao: string = settings.getSetting("activeWaypoint").get();
    if (lastActiveIcao === "") {
        return null;
    }
    const lastActiveValue: IcaoValue = lastActiveIcao.length === ICAO.EMPTY_V1.length ? ICAO.stringV1ToValue(lastActiveIcao) : ICAO.stringV2ToValue(lastActiveIcao);
    try {
        return await loader.getFacility(ICAO.getFacilityTypeFromValue(lastActiveValue), lastActiveValue);
    } catch (e) {
        console.error(`Last active waypoint not found: ${lastActiveIcao}`, e);
        onMissing(lastActiveValue);
        return null;
    }
}
