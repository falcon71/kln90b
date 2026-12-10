import {convertTextToKLNCharset} from "@klncore/data/Text";
import {AirspaceArea} from "@klncore/data/navdata/AirspaceAreas";
import {stemOf, SuaType, suaLimitsFt, suaTypeOfArea, wordIndex} from "@klncore/data/navdata/SuaRules";
import {UnitFormat} from "../UnitFormat";

/** The cells of the name on SUA 1 (3-30) */
const NAME_CELLS = 16;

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

/**
 * The limits SUA 1 shows in row 2 (3-30, figure 3-93, spec 7.1), the numbers in the altitude unit of SET 8: `Below
 * 8000ft` for a cylinder or a floor at the surface, `Above 7000ft` for an unlimited ceiling, `1000ft-17999ft` for both
 * limits (the builder's call, to fit 16 cells), and blank from the surface to unlimited.
 */
export function suaLimits(area: AirspaceArea, unitFormat: UnitFormat): string {
    const text = (ft: number) => `${Math.round(unitFormat.altitude(ft))}${unitFormat.altitudeUnit()}`;
    const {floorFt, ceilingFt} = suaLimitsFt(area);
    if (floorFt !== null && ceilingFt !== null) {
        return `${text(floorFt)}-${text(ceilingFt)}`;
    }
    if (ceilingFt !== null) {
        return `Below ${text(ceilingFt)}`;
    }
    return floorFt !== null ? `Above ${text(floorFt)}` : '';
}
