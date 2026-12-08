import {ICAO, IcaoValue} from "@microsoft/msfs-sdk";

/** The length of a V2 ICAO string: type (1), region (2), airport (8), ident (8) */
const ICAO_V2_LENGTH = 19;
/** The ident is the last field of a V2 ICAO string */
const IDENT_START = 11;
/** The waypoint types a unit stores: airport, intersection, VOR, NDB and supplementary waypoint */
const STORED_TYPES = ["A", "W", "V", "N", "U"];

/**
 * Reads a stored V2 ICAO string, as the units write it into their user waypoint and flight plan slots (#575). The
 * string must have the form the SDK writes: 19 characters, a stored waypoint type, an ident that is not blank, and
 * every field left-aligned and padded with blanks. Anything else is not a stored V2 ICAO, a V1 string among it: a
 * V1 cell read as V2 would name a waypoint that does not exist.
 * @param cell the 19 characters of one stored ICAO
 * @returns the ICAO, or null when the cell is not a stored V2 ICAO string
 */
export function parseIcaoStringV2(cell: string): IcaoValue | null {
    if (cell.length !== ICAO_V2_LENGTH
        || STORED_TYPES.indexOf(cell[0]) < 0
        || cell.substring(IDENT_START).trim() === "") {
        return null;
    }
    const value = ICAO.stringV2ToValue(cell);
    return ICAO.valueToStringV2(value) === cell ? value : null;
}
