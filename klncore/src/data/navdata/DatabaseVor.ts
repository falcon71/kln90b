import {Facility, FacilityClient, FacilityType, FacilityUtils, ICAO, IcaoValue, VorType} from "@microsoft/msfs-sdk";

/**
 * The numbers of waypoints loaded at once when only the first or last waypoint of the database in a list is wanted. The
 * chunks grow: the waypoint at the end searched from is usually in the database, and every load can push a waypoint out
 * of the facility cache the whole unit shares. The last size repeats
 */
const CHUNK_SIZES = [1, 4, 16, 50];

function chunkSize(chunk: number): number {
    return CHUNK_SIZES[Math.min(chunk, CHUNK_SIZES.length - 1)];
}

/**
 * KLN 90B 2-2: the database holds VORs with their DME indicator. The sim lists localizers, VOTs and TACAN-only stations as VOR
 * facilities too; the unit's database has none of them. No page of the guide shows a TACAN, which needs military
 * equipment to use. A VORTAC is a VOR (KLN 90B figures 3-151 and 3-152). A user VOR has the type Unknown (#489)
 */
export function isInDatabase(facility: Facility): boolean {
    if (!FacilityUtils.isFacilityType(facility, FacilityType.VOR)) {
        return true;
    }
    switch (facility.type) {
        case VorType.VOR:
        case VorType.VORDME:
        case VorType.VORTAC:
        case VorType.DME:
        case VorType.Unknown:
            return true;
        default:
            return false;
    }
}

/**
 * #489: the waypoints of the list that are in the database, in their order. Only a VOR needs to be loaded to tell. A VOR
 * that does not load stays, as it would without this filter
 */
export async function filterInDatabase(facilityLoader: FacilityClient, icaos: readonly IcaoValue[]): Promise<IcaoValue[]> {
    const facilities = await Promise.all(icaos.map(icao => ICAO.getFacilityTypeFromValue(icao) === FacilityType.VOR
        ? facilityLoader.getFacility(FacilityType.VOR, icao).catch(() => null)
        : Promise.resolve(null)));
    return icaos.filter((_icao, i) => {
        const facility = facilities[i];
        return facility === null || isInDatabase(facility);
    });
}

/**
 * #489: the first waypoint of the list that is in the database. The list is loaded in chunks, which stop at the first one
 */
export async function firstInDatabase(facilityLoader: FacilityClient, icaos: readonly IcaoValue[]): Promise<IcaoValue | null> {
    for (let i = 0, chunk = 0; i < icaos.length; i += chunkSize(chunk), chunk++) {
        const kept = await filterInDatabase(facilityLoader, icaos.slice(i, i + chunkSize(chunk)));
        if (kept.length > 0) {
            return kept[0];
        }
    }
    return null;
}

/**
 * #489: the last waypoint of the list that is in the database. The list is loaded in chunks from its end
 */
export async function lastInDatabase(facilityLoader: FacilityClient, icaos: readonly IcaoValue[]): Promise<IcaoValue | null> {
    for (let end = icaos.length, chunk = 0; end > 0; end -= chunkSize(chunk), chunk++) {
        const kept = await filterInDatabase(facilityLoader, icaos.slice(Math.max(0, end - chunkSize(chunk)), end));
        if (kept.length > 0) {
            return kept[kept.length - 1];
        }
    }
    return null;
}
