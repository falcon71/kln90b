import {BitFlags, BoundaryAltitudeType, BoundaryFacility, BoundaryType, UnitType} from "@microsoft/msfs-sdk";
import {convertTextToKLNCharset} from "@klncore/data/Text";
import {AirspaceArea, SectorKey} from "@klncore/data/navdata/AirspaceAreas";
import {hasTerminalCeiling} from "@klncore/data/navdata/TerminalAirspace";
import {UnitFormat} from "../UnitFormat";

/** The types the SUA pages show (3-29) */
export type SuaType = 'CL B' | 'CL C' | 'CTA' | 'TMA' | 'MOA' | 'REST' | 'PROH' | 'WARN' | 'ALRT' | 'DNGR' | 'TRNG';

/** Where the aircraft is against an area vertically (3-69) */
export type VerticalPosition = 'inside' | 'above' | 'below';

/** The cells of the name on SUA 1 (3-30) */
const NAME_CELLS = 16;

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

function wordIndex(name: string, word: 'TMA' | 'CTA'): number {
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
function stemOf(name: string, word: 'TMA' | 'CTA'): string {
    return name.slice(0, wordIndex(name, word)).trim();
}

/** The type a boundary shows as by the table of spec 6.1, or null when it is no special use airspace (3-29) */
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

function isCylinder(type: SuaType): boolean {
    return type === 'CL B' || type === 'CL C' || type === 'CTA' || type === 'TMA';
}

/** The words that repeat a type at the end of a name */
const TYPE_WORDS: Record<SuaType, string[]> = {
    'CL B': [], 'CL C': [], 'CTA': ['CTA'], 'TMA': ['TMA'], 'MOA': ['MOA'], 'REST': ['RESTRICTED'], 'PROH': ['PROHIBITED'],
    'WARN': ['WARNING'], 'ALRT': ['ALERT'], 'DNGR': ['DANGER'], 'TRNG': ['TRAINING'],
};

/**
 * The name SUA 1 shows (3-30): at most 16 cells in the unit's character set. A TMA or CTA shows the stem, so that the
 * type is not shown twice; any other area its name without a trailing word that repeats its type (TRUMAN A MOA).
 */
export function suaName(area: AirspaceArea): string {
    const type = suaTypeOfArea(area);
    let name = convertTextToKLNCharset(area.name).trim();
    if (type === 'TMA' || type === 'CTA') {
        //The area's name is the shortest over its copies; any sector's name has the word
        const candidates = [area.name, ...area.sectors.map(sector => sector.facility.name)];
        for (const candidate of candidates) {
            if (wordIndex(candidate, type) >= 0) {
                const stem = convertTextToKLNCharset(stemOf(candidate, type)).trim();
                if (stem !== '') {
                    name = stem;
                }
                break;
            }
        }
    } else {
        const words = name.split(' ');
        if (words.length > 1 && TYPE_WORDS[type].includes(words[words.length - 1])) {
            name = words.slice(0, -1).join(' ').trim();
        }
    }
    return name.slice(0, NAME_CELLS);
}

function feet(meters: number): number {
    return Math.round(UnitType.METER.convertTo(meters, UnitType.FOOT));
}

/** The highest ceiling of the sectors in feet, or null when any sector's is not MSL: unlimited (3-39) */
function highestCeilingFt(area: AirspaceArea): number | null {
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
 * Whether the aircraft is vertically inside the area, above it or below it (3-69, spec 6.4). A Class B or C, a CTA and
 * a TMA is one cylinder below its highest ceiling; any other area has its floor and its ceiling. Without an altitude
 * the aircraft is inside.
 */
export function verticalPosition(area: AirspaceArea, altitudeFt: number | null): VerticalPosition {
    if (altitudeFt === null) {
        return 'inside';
    }
    if (isCylinder(suaTypeOfArea(area))) {
        const ceiling = highestCeilingFt(area);
        return ceiling !== null && altitudeFt > ceiling ? 'above' : 'inside';
    }
    const facility = area.sectors[0].facility;
    const floor = floorFt(facility);
    if (floor !== null && altitudeFt < floor) {
        return 'below';
    }
    const ceiling = ceilingFt(facility);
    return ceiling !== null && altitudeFt > ceiling ? 'above' : 'inside';
}

/**
 * The limits SUA 1 shows in row 2 (3-30, figure 3-93, spec 7.1), the numbers in the altitude unit of SET 8: `Below
 * 8000ft` for a cylinder or a floor at the surface, `Above 7000ft` for an unlimited ceiling, `1000ft-17999ft` for both
 * limits (the builder's call, to fit 16 cells), and blank from the surface to unlimited.
 */
export function suaLimits(area: AirspaceArea, unitFormat: UnitFormat): string {
    const text = (ft: number) => `${Math.round(unitFormat.altitude(ft))}${unitFormat.altitudeUnit()}`;
    let floor: number | null;
    let ceiling: number | null;
    if (isCylinder(suaTypeOfArea(area))) {
        floor = null;
        ceiling = highestCeilingFt(area);
    } else {
        const facility = area.sectors[0].facility;
        floor = floorFt(facility);
        ceiling = ceilingFt(facility);
    }
    if (floor !== null && ceiling !== null) {
        return `${text(floor)}-${text(ceiling)}`;
    }
    if (ceiling !== null) {
        return `Below ${text(ceiling)}`;
    }
    return floor !== null ? `Above ${text(floor)}` : '';
}
