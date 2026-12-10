import {BitFlags, BoundaryAltitudeType, BoundaryFacility, BoundaryType, UnitType} from "@microsoft/msfs-sdk";
import {AirspaceArea, SectorKey} from "./AirspaceAreas";
import {hasTerminalCeiling} from "./TerminalAirspace";

/** The types the SUA pages show (KLN 89 3-29) */
export type SuaType = 'CL B' | 'CL C' | 'CTA' | 'TMA' | 'MOA' | 'REST' | 'PROH' | 'WARN' | 'ALRT' | 'DNGR' | 'TRNG';

/** Where the aircraft is against an area vertically (KLN 89 3-69) */
export type VerticalPosition = 'inside' | 'above' | 'below';

/** The boundary types of the search: Class A to E, which hold the TMA and CTA, and the seven restrictive types (spec 6.1) */
export const SUA_SEARCH_FILTER: number = BitFlags.union(
    BitFlags.createFlag(BoundaryType.ClassA),
    BitFlags.createFlag(BoundaryType.ClassB),
    BitFlags.createFlag(BoundaryType.ClassC),
    BitFlags.createFlag(BoundaryType.ClassD),
    BitFlags.createFlag(BoundaryType.ClassE),
    BitFlags.createFlag(BoundaryType.MOA),
    BitFlags.createFlag(BoundaryType.Restricted),
    BitFlags.createFlag(BoundaryType.Prohibited),
    BitFlags.createFlag(BoundaryType.Warning),
    BitFlags.createFlag(BoundaryType.Alert),
    BitFlags.createFlag(BoundaryType.Danger),
    BitFlags.createFlag(BoundaryType.Training),
);

/** A word of the name by itself: not part of CTAF or UTA */
const WORD_PATTERNS: Record<'TMA' | 'CTA', RegExp> = {
    TMA: /(^|[^A-Z0-9])TMA(?![A-Z0-9])/,
    CTA: /(^|[^A-Z0-9])CTA(?![A-Z0-9])/,
};

/** The index of the word as a whole word in the name, or -1 */
export function wordIndex(name: string, word: 'TMA' | 'CTA'): number {
    const match = WORD_PATTERNS[word].exec(name.toUpperCase());
    return match === null ? -1 : match.index + match[1].length;
}

function isClassAToE(type: BoundaryType): boolean {
    return type >= BoundaryType.ClassA && type <= BoundaryType.ClassE;
}

/** The literal word of a TMA or CTA in the name of a Class A to E, TMA first (APT 3, session 5), else null */
function terminalWord(facility: BoundaryFacility): 'TMA' | 'CTA' | null {
    if (!isClassAToE(facility.type)) {
        return null;
    }
    if (wordIndex(facility.name, 'TMA') >= 0) {
        return 'TMA';
    }
    return wordIndex(facility.name, 'CTA') >= 0 ? 'CTA' : null;
}

/** The words of the name before the word, trimmed: LONDON TMA 8 gives LONDON */
export function stemOf(name: string, word: 'TMA' | 'CTA'): string {
    return name.slice(0, wordIndex(name, word)).trim();
}

/**
 * The stem of a TMA or CTA area: the words before the word in the first of the area's name and its sectors' names that
 * holds it, or null when none does. The area's name is the shortest over its copies, which may lack the word; any
 * sector's name has it. Both units show a TMA or CTA by its stem, so that the type does not show twice (KLN 89 3-30;
 * the KLN 90B by the same rule, #582)
 */
export function areaStem(area: AirspaceArea, word: 'TMA' | 'CTA'): string | null {
    if (wordIndex(area.name, word) >= 0) {
        return stemOf(area.name, word);
    }
    for (const sector of area.sectors) {
        if (wordIndex(sector.facility.name, word) >= 0) {
            return stemOf(sector.facility.name, word);
        }
    }
    return null;
}

/** The type a boundary shows as by the table of spec 6.1, or null when it is no special use airspace (KLN 89 3-29) */
export function suaTypeOf(facility: BoundaryFacility): SuaType | null {
    switch (facility.type) {
        case BoundaryType.MOA:
            return 'MOA';
        case BoundaryType.Restricted:
            return 'REST';
        case BoundaryType.Prohibited:
            return 'PROH';
        case BoundaryType.Warning:
            return 'WARN';
        case BoundaryType.Alert:
            return 'ALRT';
        case BoundaryType.Danger:
            return 'DNGR';
        case BoundaryType.Training:
            return 'TRNG';
    }
    if (!isClassAToE(facility.type) || !hasTerminalCeiling(facility)) {
        return null;
    }
    const word = terminalWord(facility);
    if (word !== null) {
        return word;
    }
    if (facility.type === BoundaryType.ClassB) {
        return 'CL B';
    }
    return facility.type === BoundaryType.ClassC ? 'CL C' : null;
}

/**
 * The key by which the sectors of one area join (spec 6.2): the sectors of a TMA or CTA by the word and the stem, of
 * whatever class each is filed under, a Class B or C by its type and name, anything else by null
 */
export const SUA_SECTOR_KEY: SectorKey = facility => {
    const word = terminalWord(facility);
    if (word !== null) {
        const stem = stemOf(facility.name, word);
        return stem === '' ? null : `${word}|${stem}`;
    }
    if ((facility.type === BoundaryType.ClassB || facility.type === BoundaryType.ClassC) && facility.name !== '') {
        return `${facility.type}|${facility.name}`;
    }
    return null;
};

/** The type of an area: the first type any of its sectors has. An area is built from boundaries that have one */
export function suaTypeOfArea(area: AirspaceArea): SuaType {
    for (const sector of area.sectors) {
        const type = suaTypeOf(sector.facility);
        if (type !== null) {
            return type;
        }
    }
    throw new Error(`The area ${area.name} has no special use airspace type`);
}

/** Whether the type is one cylinder below its highest ceiling: a Class B or C, a CTA or a TMA */
export function isCylinderType(type: SuaType): boolean {
    return type === 'CL B' || type === 'CL C' || type === 'CTA' || type === 'TMA';
}

function feet(meters: number): number {
    return Math.round(UnitType.METER.convertTo(meters, UnitType.FOOT));
}

/**
 * The highest ceiling of the sectors in whole feet, or null when any sector's is not MSL: unlimited (KLN 89 3-39, KLN 90B
 * 3-39). Both units' texts of a cylinder's limits show it
 */
export function highestCeilingFt(area: AirspaceArea): number | null {
    let highest = -Infinity;
    for (const sector of area.sectors) {
        if (sector.facility.maxAltType !== BoundaryAltitudeType.MSL) {
            return null;
        }
        highest = Math.max(highest, feet(sector.facility.maxAlt));
    }
    return highest;
}

/**
 * The floor of a single-sector area in feet, or null for the surface: a floor stored above ground counts so, and so
 * does one stored MSL at 0 ft or below (the sim stores R-4501A as MSL 0 to 2199 ft)
 */
function floorFt(facility: BoundaryFacility): number | null {
    if (facility.minAltType !== BoundaryAltitudeType.MSL) {
        return null;
    }
    const floor = feet(facility.minAlt);
    return floor <= 0 ? null : floor;
}

/** The ceiling in feet, or null for unlimited: a ceiling stored above ground or unlimited counts so */
function ceilingFt(facility: BoundaryFacility): number | null {
    return facility.maxAltType === BoundaryAltitudeType.MSL ? feet(facility.maxAlt) : null;
}

/**
 * The limits of an area in feet (KLN 89 3-30, spec 7.1): a cylinder has no floor and its highest ceiling; any other area its
 * sector's floor, null for the surface or a floor at or below 0 ft MSL, and its ceiling, null for unlimited
 */
export function suaLimitsFt(area: AirspaceArea): { floorFt: number | null; ceilingFt: number | null } {
    if (isCylinderType(suaTypeOfArea(area))) {
        return {floorFt: null, ceilingFt: highestCeilingFt(area)};
    }
    const facility = area.sectors[0].facility;
    return {floorFt: floorFt(facility), ceilingFt: ceilingFt(facility)};
}

/**
 * Whether the aircraft is vertically inside the area, above it or below it (KLN 89 3-69, spec 6.4), for SUA 1 and for both
 * units' airspace alert (KLN 90B 3-39 to 3-41, KLN 89 3-69, 3-70). A Class B or C, a CTA and a TMA is one cylinder below
 * its highest ceiling; any other area has its floor and its ceiling. Without an altitude the aircraft is inside. The
 * buffer lowers the floor and raises the ceiling by that many feet (the airspace alert's 1000 ft, KLN 89 3-70, KLN 90B
 * 3-40); a limit that is none stays none.
 *
 * The rule of whole feet: the limits are rounded to whole feet, and a floor stored MSL at or below 0 ft is the surface.
 * The KLN 90B's alert compared the unrounded limits and read such a floor as stored, which differs only within half a
 * foot of a limit and below 0 ft MSL. This rule was taken because every earlier assertion of both units passes under it:
 * the core's tests of the rules the KLN 89's SUA pages use hold the surface below a floor of 0 ft and a cylinder at its
 * ceiling as inside, which the unrounded rule fails (a ceiling stored in meters comes back a fraction of a foot above
 * it), while every assertion of the KLN 90B passes under either rule (#582).
 */
export function verticalPosition(area: AirspaceArea, altitudeFt: number | null, bufferFt: number = 0): VerticalPosition {
    if (altitudeFt === null) {
        return 'inside';
    }
    const limits = suaLimitsFt(area);
    if (limits.floorFt !== null && altitudeFt < limits.floorFt - bufferFt) {
        return 'below';
    }
    return limits.ceilingFt !== null && altitudeFt > limits.ceilingFt + bufferFt ? 'above' : 'inside';
}
