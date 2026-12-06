import {Facility} from "@microsoft/msfs-sdk";
import {convertTextToKLNCharset} from "@klncore/data/Text";
import {TextDisplay} from "../controls/displays/TextDisplay";
import {formatLatitude, formatLongitude} from "../data/Format";

/** The cells of the name on VOR 1 and NDB 1 */
export const NAME_CELLS = 14;

/** The name row of VOR 1 and NDB 1: the name in the KLN charset, blank padded to the cells; dashes without a waypoint */
export function formatName(facility: Facility | null): string {
    return facility === null
        ? '-'.repeat(NAME_CELLS)
        : convertTextToKLNCharset(Utils.Translate(facility.name)).substring(0, NAME_CELLS).padEnd(NAME_CELLS, ' ');
}

/** Shows the waypoint's position in the two displays; dashes without a waypoint */
export function showPosition(latitude: TextDisplay, longitude: TextDisplay, facility: Facility | null): void {
    latitude.text = formatLatitude(facility?.lat ?? null);
    longitude.text = formatLongitude(facility?.lon ?? null);
}

/** A blank row of the page area, cells 7 to 22 */
export const BLANK_ROW = ' '.repeat(16);

/**
 * Rows 1 and 2 of APT 4 to 6 for an ident without a match (the KLN 89 trainer, 2026-12-05: cells 9 to 19, 10 to 17), and
 * of USR 3 during a creation (spec of session 6, section 6.5)
 */
export const NO_MATCH_ROWS: readonly string[] = ['  No Matching   ', '   Waypoint     '];
