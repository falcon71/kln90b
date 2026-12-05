import {Facility} from "@microsoft/msfs-sdk";
import {getCountry} from "@klncore/data/CountryMap";

/**
 * The regions whose country the KLN 89 abbreviates otherwise than the core's map (klncore's CountryMap, the list of the
 * KLN 90B's guide). The KLN 89's appendix D has the same list of countries as the KLN 90B's, and one entry more:
 * Macedonia, MCD (D-5). The KLN 90B's guide has no Macedonia, and the core's map names the region LW by its ISO code.
 */
const KLN89_COUNTRIES: { [region: string]: string } = {
    'LW': 'MCD',
};

/**
 * The three cells of a facility's country, as the Duplicate Waypoint page shows it (3-15, 3-16; appendix D): by the
 * region of the facility, three blanks for a region that names no country
 */
export function countryOf(facility: Facility): string {
    if (KLN89_COUNTRIES.hasOwnProperty(facility.region)) {
        return KLN89_COUNTRIES[facility.region];
    }
    return getCountry(facility);
}
