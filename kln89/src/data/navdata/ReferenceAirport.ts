import {AirportFacility, FacilitySearchType, FacilityType, GeoPoint, UnitType} from "@microsoft/msfs-sdk";
import {KLNFacilityLoader} from "@klncore/data/navdata/KLNFacilityLoader";
import {TEMPORARY_WAYPOINT, USER_WAYPOINT} from "@klncore/data/navdata/IcaoBuilder";
import {KLNMagvar} from "@klncore/data/navdata/KLNMagvar";

/** How far the nearest airport may be, in NM: the KLN 90B's nearest reach. An assumption for the KLN 89 (spec of session 2, section 7) */
export const REACH_NM = 200;

/** The session returns this many candidates, of which the nearest is taken */
const MAX_ITEMS = 5;

/** The nearest airport of the data base to a position (3-6) */
export interface Reference {
    /** The ident of the airport */
    ident: string;
    /** The magnetic bearing from the airport to the position in whole degrees, 1 to 360; null at the airport itself */
    radialMag: number | null;
    /** From the airport to the position in NM, not rounded */
    distanceNm: number;
}

/**
 * The reference of the Initialization page: the nearest airport of any kind (no filter on runway or surface) within
 * REACH_NM, with the radial from it and the distance (3-6). The radial is magnetic by the unit's model, with the
 * variation of a reference: the variation at the airport, or the pilot's manual one (KLN89BMagvar.referenceMagvar, 4-47).
 */
export class ReferenceAirportSearch {
    constructor(private readonly loader: KLNFacilityLoader, private readonly magvar: KLNMagvar) {
    }

    /** @returns null when no airport lies within REACH_NM */
    public async find(lat: number, lon: number): Promise<Reference | null> {
        //One session per search: the searches are rare
        const session = await this.loader.startNearestSearchSessionWithIcaoStructs(FacilitySearchType.Airport);
        const result = await session.searchNearest(lat, lon, UnitType.NMILE.convertTo(REACH_NM, UnitType.METER), MAX_ITEMS);

        const position = new GeoPoint(lat, lon);
        let best: { airport: AirportFacility, distanceNm: number } | null = null;
        for (const icao of result.added) {
            //The user waypoints of the repository are no part of the data base
            if (icao.region === USER_WAYPOINT || icao.region === TEMPORARY_WAYPOINT) {
                continue;
            }
            const facility = await this.loader.tryGetFacility(FacilityType.Airport, icao);
            if (facility === null) {
                continue;
            }
            const distanceNm = UnitType.GA_RADIAN.convertTo(position.distance(facility.lat, facility.lon), UnitType.NMILE);
            if (distanceNm <= REACH_NM && (best === null || distanceNm < best.distanceNm)) {
                best = {airport: facility, distanceNm};
            }
        }
        if (best === null) {
            return null;
        }
        const ident = best.airport.icaoStruct.ident.trim();
        if (best.distanceNm === 0) {
            return {ident, radialMag: null, distanceNm: 0};
        }

        const radialTrue = new GeoPoint(best.airport.lat, best.airport.lon).bearingTo(lat, lon);
        const radial = Math.round(this.magvar.trueToMag(radialTrue, this.magvar.referenceMagvar(best.airport)));
        return {ident, radialMag: radial % 360 === 0 ? 360 : radial, distanceNm: best.distanceNm};
    }
}
