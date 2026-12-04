// Loaded by the unit's rollup config through Node's type stripping: erasable syntax only, no project imports.

/**
 * A minimal TrueType writer: simple glyphs, a Unicode character map for the Basic Multilingual Plane, and no hinting
 * beyond a control program that keeps a font engine from hinting on its own.
 * It writes what the KLN 89B's dot fonts need and nothing else. The tables and their fields follow the OpenType
 * specification (https://learn.microsoft.com/typography/opentype/spec/), which names every field written here.
 */

/** A point of a contour in font units. Between two points on the curve, one point off it bends a quadratic curve */
export interface Point {
    x: number;
    y: number;
    onCurve: boolean;
}

/** A glyph: the characters it stands for, its advance and its closed contours. Outer contours run clockwise */
export interface TrueTypeGlyph {
    codePoints: number[];
    advanceWidth: number;
    contours: Point[][];
}

export interface TrueTypeFont {
    familyName: string;
    unitsPerEm: number;
    /** Font units above the baseline */
    ascent: number;
    /** Font units below the baseline, as a positive number */
    descent: number;
    /** glyphs[0] is the glyph for a missing character and has no code point */
    glyphs: TrueTypeGlyph[];
}

/** Bytes in big-endian order, as every number in a font file is stored */
class Bytes {
    readonly data: number[] = [];

    u8(value: number): this {
        this.data.push(value & 0xFF);
        return this;
    }

    u16(value: number): this {
        this.data.push((value >>> 8) & 0xFF, value & 0xFF);
        return this;
    }

    /** A signed 16-bit number has the same bits as the unsigned one */
    i16(value: number): this {
        return this.u16(value & 0xFFFF);
    }

    u32(value: number): this {
        this.data.push((value >>> 24) & 0xFF, (value >>> 16) & 0xFF, (value >>> 8) & 0xFF, value & 0xFF);
        return this;
    }

    text(value: string): this {
        for (let i = 0; i < value.length; i++) {
            this.u8(value.charCodeAt(i));
        }
        return this;
    }

    utf16(value: string): this {
        for (let i = 0; i < value.length; i++) {
            this.u16(value.charCodeAt(i));
        }
        return this;
    }

    append(other: Bytes): this {
        for (const byte of other.data) {
            this.data.push(byte);
        }
        return this;
    }

    /** Zeros up to the next multiple of four bytes */
    pad(): this {
        while (this.data.length % 4 !== 0) {
            this.data.push(0);
        }
        return this;
    }
}

/** The sum of the 32-bit words of a table, which is how a font file checks itself */
function checksum(data: readonly number[]): number {
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) {
        const word = ((data[i] ?? 0) * 0x1000000) + ((data[i + 1] ?? 0) << 16) + ((data[i + 2] ?? 0) << 8) + (data[i + 3] ?? 0);
        sum = (sum + word) % 0x100000000;
    }
    return sum;
}

interface Bounds {
    xMin: number;
    yMin: number;
    xMax: number;
    yMax: number;
}

function boundsOf(points: readonly Point[]): Bounds {
    if (points.length === 0) {
        return {xMin: 0, yMin: 0, xMax: 0, yMax: 0};
    }
    return {
        xMin: Math.min(...points.map(p => p.x)),
        yMin: Math.min(...points.map(p => p.y)),
        xMax: Math.max(...points.map(p => p.x)),
        yMax: Math.max(...points.map(p => p.y)),
    };
}

const ON_CURVE = 0x01;
const X_SHORT = 0x02;
const Y_SHORT = 0x04;
const X_SAME_OR_POSITIVE = 0x10;
const Y_SAME_OR_POSITIVE = 0x20;

/**
 * One coordinate of a point as the glyph table stores it: the step from the point before, in one byte with its sign
 * in the flag when it fits, in two bytes otherwise, and in no byte when the coordinate did not change.
 */
function encodeStep(step: number, shortFlag: number, sameOrPositiveFlag: number, coordinates: Bytes): number {
    if (step === 0) {
        return sameOrPositiveFlag;
    }
    if (Math.abs(step) <= 0xFF) {
        coordinates.u8(Math.abs(step));
        return shortFlag | (step > 0 ? sameOrPositiveFlag : 0);
    }
    if (Math.abs(step) > 0x7FFF) {
        throw new Error(`Two points that follow each other are ${Math.abs(step)} units apart, more than a glyph can store`);
    }
    coordinates.i16(step);
    return 0;
}

/** The record of a glyph in the glyf table. A glyph without contours has no record */
function glyphRecord(glyph: TrueTypeGlyph): Bytes {
    const record = new Bytes();
    if (glyph.contours.length === 0) {
        return record;
    }
    const points = glyph.contours.reduce((all, contour) => all.concat(contour), [] as Point[]);
    const bounds = boundsOf(points);
    record.i16(glyph.contours.length).i16(bounds.xMin).i16(bounds.yMin).i16(bounds.xMax).i16(bounds.yMax);

    let lastPoint = -1;
    for (const contour of glyph.contours) {
        lastPoint += contour.length;
        record.u16(lastPoint);
    }
    record.u16(0); // No instructions: nothing moves the points of a glyph

    const flags = new Bytes();
    const xs = new Bytes();
    const ys = new Bytes();
    let x = 0;
    let y = 0;
    for (const point of points) {
        flags.u8((point.onCurve ? ON_CURVE : 0)
            | encodeStep(point.x - x, X_SHORT, X_SAME_OR_POSITIVE, xs)
            | encodeStep(point.y - y, Y_SHORT, Y_SAME_OR_POSITIVE, ys));
        x = point.x;
        y = point.y;
    }
    return record.append(flags).append(xs).append(ys).pad();
}

/**
 * The format 4 subtable of the character map: runs of characters whose glyphs follow each other, each stored as a
 * first character, a last character and the difference to the glyph index.
 */
function characterMap(glyphOfCodePoint: Map<number, number>): Bytes {
    const codePoints = [...glyphOfCodePoint.keys()].sort((a, b) => a - b);
    const segments: { start: number, end: number, delta: number }[] = [];
    for (const codePoint of codePoints) {
        const glyphIndex = glyphOfCodePoint.get(codePoint)!;
        const last = segments[segments.length - 1];
        if (last !== undefined && codePoint === last.end + 1 && glyphIndex - codePoint === last.delta) {
            last.end = codePoint;
        } else {
            segments.push({start: codePoint, end: codePoint, delta: glyphIndex - codePoint});
        }
    }
    segments.push({start: 0xFFFF, end: 0xFFFF, delta: 1}); // The table ends with this segment, which maps to no glyph

    const count = segments.length;
    const entrySelector = Math.floor(Math.log2(count));
    const searchRange = 2 * (2 ** entrySelector);
    const subtable = new Bytes();
    subtable.u16(4).u16(16 + count * 8).u16(0).u16(count * 2).u16(searchRange).u16(entrySelector).u16(count * 2 - searchRange);
    segments.forEach(segment => subtable.u16(segment.end));
    subtable.u16(0);
    segments.forEach(segment => subtable.u16(segment.start));
    segments.forEach(segment => subtable.i16(segment.delta));
    segments.forEach(() => subtable.u16(0));

    // The same subtable for the Unicode platform and for Windows
    return new Bytes().u16(0).u16(2).u16(0).u16(3).u32(20).u16(3).u16(1).u32(20).append(subtable);
}

function nameTable(familyName: string): Bytes {
    const postScriptName = familyName.replace(/[^A-Za-z0-9]/g, '');
    const names: [number, string][] = [
        [1, familyName], [2, 'Regular'], [3, `${familyName} Regular`], [4, familyName], [5, 'Version 1.0'], [6, postScriptName],
    ];
    const records = new Bytes();
    const strings = new Bytes();
    // Platform 1 is the Macintosh with one byte per character, platform 3 is Windows with UTF-16 and US English
    const platforms: [number, number, number, (text: string) => Bytes][] = [
        [1, 0, 0, text => new Bytes().text(text)],
        [3, 1, 0x409, text => new Bytes().utf16(text)],
    ];
    for (const [platform, encoding, language, encode] of platforms) {
        for (const [nameId, text] of names) {
            const encoded = encode(text);
            records.u16(platform).u16(encoding).u16(language).u16(nameId).u16(encoded.data.length).u16(strings.data.length);
            strings.append(encoded);
        }
    }
    const count = platforms.length * names.length;
    return new Bytes().u16(0).u16(count).u16(6 + count * 12).append(records).append(strings);
}

function requireInteger(value: number, min: number, max: number, what: string): void {
    if (!Number.isInteger(value) || value < min || value > max) {
        throw new Error(`${what} is ${value}, not a whole number from ${min} to ${max}`);
    }
}

/**
 * The control program of the font. It turns on dropout control and does nothing else; the two pushes that are popped
 * again only make it longer. FreeType takes a font whose control program has seven bytes or fewer as a font without
 * hinting and runs its auto-hinter on it, which moves the outlines by parts of a pixel: the dots of the KLN 89B's
 * fonts then come out uneven. With a longer program the outlines are drawn where they are.
 */
const CONTROL_PROGRAM = [
    0xB8, 0x01, 0xFF,   // PUSHW 511
    0x85,               // SCANCTRL: dropout control at every size
    0xB0, 0x04,         // PUSHB 4
    0x8D,               // SCANTYPE: the smart dropout rule
    0xB0, 0x00, 0x21,   // PUSHB 0, POP
    0xB0, 0x00, 0x21,   // PUSHB 0, POP
];
/** The control program never has more than this many values on its stack */
const CONTROL_PROGRAM_STACK = 1;

/** Seconds from 1904-01-01, where a font's dates start, to 2026-12-04: a fixed date, so that a build is repeatable */
const FONT_DATE = (Date.UTC(2026, 11, 4) - Date.UTC(1904, 0, 1)) / 1000;

/**
 * Writes a font as a TrueType file.
 * @param font the glyphs and the metrics; all coordinates are whole font units
 * @returns the bytes of the .ttf file
 */
export function buildTrueType(font: TrueTypeFont): Uint8Array {
    const glyphs = font.glyphs;
    if (glyphs.length === 0 || glyphs[0].codePoints.length !== 0) {
        throw new Error('The first glyph is the one for a missing character and has no code point');
    }
    requireInteger(font.unitsPerEm, 16, 16384, 'unitsPerEm');
    requireInteger(font.ascent, 0, 0x7FFF, 'ascent');
    requireInteger(font.descent, 0, 0x7FFF, 'descent');

    const glyphOfCodePoint = new Map<number, number>();
    glyphs.forEach((glyph, index) => {
        requireInteger(glyph.advanceWidth, 0, 0xFFFF, `The advance of glyph ${index}`);
        for (const codePoint of glyph.codePoints) {
            // 0xFFFF ends the character map and is no character
            requireInteger(codePoint, 0, 0xFFFE, `A code point of glyph ${index}`);
            if (glyphOfCodePoint.has(codePoint)) {
                throw new Error(`The code point ${codePoint} has two glyphs`);
            }
            glyphOfCodePoint.set(codePoint, index);
        }
        for (const contour of glyph.contours) {
            if (contour.length < 3) {
                throw new Error(`A contour of glyph ${index} has fewer than three points`);
            }
            for (const point of contour) {
                requireInteger(point.x, -0x8000, 0x7FFF, `An x coordinate of glyph ${index}`);
                requireInteger(point.y, -0x8000, 0x7FFF, `A y coordinate of glyph ${index}`);
            }
        }
    });

    const glyphPoints = glyphs.map(glyph => glyph.contours.reduce((all, contour) => all.concat(contour), [] as Point[]));
    const glyphBounds = glyphPoints.map(boundsOf);
    const inked = glyphBounds.filter((_, index) => glyphPoints[index].length > 0);
    // Of the glyphs that have contours; a font of empty glyphs has a box of zeros
    const fontBounds = inked.length === 0 ? boundsOf([]) : {
        xMin: Math.min(...inked.map(b => b.xMin)),
        yMin: Math.min(...inked.map(b => b.yMin)),
        xMax: Math.max(...inked.map(b => b.xMax)),
        yMax: Math.max(...inked.map(b => b.yMax)),
    };
    const rightSideBearings = glyphs
        .map((glyph, index) => glyph.advanceWidth - glyphBounds[index].xMax)
        .filter((_, index) => glyphPoints[index].length > 0);
    const advances = glyphs.map(glyph => glyph.advanceWidth);
    const maxAdvance = Math.max(...advances);
    const codePoints = [...glyphOfCodePoint.keys()];

    const glyf = new Bytes();
    const loca = new Bytes();
    for (const glyph of glyphs) {
        loca.u32(glyf.data.length);
        glyf.append(glyphRecord(glyph));
    }
    loca.u32(glyf.data.length);

    const head = new Bytes()
        .u16(1).u16(0)                      // version 1.0
        .u32(0x00010000)                    // font revision 1.0
        .u32(0)                             // checkSumAdjustment, set once the file is complete
        .u32(0x5F0F3CF5)                    // magic number
        .u16(0x000B)                        // baseline at y = 0, left side bearing at x = 0, whole pixel sizes
        .u16(font.unitsPerEm)
        .u32(0).u32(FONT_DATE)              // created
        .u32(0).u32(FONT_DATE)              // modified
        .i16(fontBounds.xMin).i16(fontBounds.yMin).i16(fontBounds.xMax).i16(fontBounds.yMax)
        .u16(0)                             // regular style
        .u16(8)                             // smallest readable size in pixels
        .i16(2)                             // left to right
        .i16(1)                             // loca holds 32-bit offsets
        .i16(0);
    const CHECKSUM_ADJUSTMENT_OFFSET = 8;

    const hhea = new Bytes()
        .u32(0x00010000)
        .i16(font.ascent).i16(-font.descent).i16(0)
        .u16(maxAdvance)
        .i16(fontBounds.xMin)                                                   // smallest left side bearing
        .i16(rightSideBearings.length === 0 ? 0 : Math.min(...rightSideBearings)) // smallest right side bearing
        .i16(fontBounds.xMax)                                                   // largest extent
        .i16(1).i16(0).i16(0)                                                                        // upright caret
        .i16(0).i16(0).i16(0).i16(0)
        .i16(0)
        .u16(glyphs.length);

    const maxp = new Bytes()
        .u32(0x00010000)
        .u16(glyphs.length)
        .u16(Math.max(...glyphPoints.map(points => points.length)))
        .u16(Math.max(...glyphs.map(glyph => glyph.contours.length)))
        .u16(0).u16(0)                      // no composite glyphs
        .u16(2).u16(0).u16(0)               // two zones, no twilight points, no storage
        .u16(0).u16(0)                      // no functions
        .u16(CONTROL_PROGRAM_STACK)
        .u16(0)                             // no glyph has instructions
        .u16(0).u16(0);

    const hmtx = new Bytes();
    glyphs.forEach((glyph, index) => hmtx.u16(glyph.advanceWidth).i16(glyphBounds[index].xMin));

    const average = Math.round(advances.reduce((sum, advance) => sum + advance, 0) / advances.length);
    const half = Math.round(font.unitsPerEm / 2);
    const os2 = new Bytes()
        .u16(4)
        .i16(average)
        .u16(400).u16(5)                    // regular weight, normal width
        .u16(0)                             // may be embedded
        .i16(half).i16(half).i16(0).i16(0)  // subscript
        .i16(half).i16(half).i16(0).i16(half) // superscript
        .i16(Math.round(font.unitsPerEm / 20)).i16(Math.round(font.ascent / 2)) // strikeout
        .i16(0);                            // no family class
    for (let i = 0; i < 10; i++) {
        os2.u8(0);                          // no PANOSE classification
    }
    // The Unicode ranges are a hint for font pickers; two are named: Basic Latin and the Private Use Area
    os2.u32(codePoints.some(codePoint => codePoint <= 0x7F) ? 0x00000001 : 0)
        .u32(codePoints.some(codePoint => codePoint >= 0xE000 && codePoint <= 0xF8FF) ? 0x10000000 : 0)
        .u32(0).u32(0)
        .text('NONE')
        .u16(0x00C0)                        // regular, and line spacing from the typographic metrics
        .u16(Math.min(...codePoints, 0xFFFF)).u16(Math.max(...codePoints, 0))
        .i16(font.ascent).i16(-font.descent).i16(0)
        .u16(font.ascent).u16(font.descent)
        .u32(0x00000001).u32(0)             // code page Latin 1
        .i16(half).i16(font.ascent)         // x height and cap height
        .u16(0).u16(glyphOfCodePoint.has(0x20) ? 0x20 : 0).u16(0); // the break character is the space, if there is one

    const post = new Bytes()
        .u32(0x00030000)                    // version 3: no glyph names
        .u32(0)                             // upright
        .i16(-Math.round(font.unitsPerEm / 10)).i16(Math.round(font.unitsPerEm / 20))
        .u32(advances.every(advance => advance === advances[0]) ? 1 : 0)
        .u32(0).u32(0).u32(0).u32(0);

    const prep = new Bytes();
    CONTROL_PROGRAM.forEach(byte => prep.u8(byte));

    // In the order of their tags, as the table directory lists them
    const tables: [string, Bytes][] = [
        ['OS/2', os2], ['cmap', characterMap(glyphOfCodePoint)], ['glyf', glyf], ['head', head], ['hhea', hhea],
        ['hmtx', hmtx], ['loca', loca], ['maxp', maxp], ['name', nameTable(font.familyName)], ['post', post],
        ['prep', prep],
    ];

    const entrySelector = Math.floor(Math.log2(tables.length));
    const searchRange = 16 * (2 ** entrySelector);
    const file = new Bytes().u32(0x00010000).u16(tables.length).u16(searchRange).u16(entrySelector).u16(tables.length * 16 - searchRange);
    let offset = 12 + tables.length * 16;
    let headOffset = 0;
    for (const [tag, table] of tables) {
        if (tag === 'head') {
            headOffset = offset;
        }
        file.text(tag).u32(checksum(table.data)).u32(offset).u32(table.data.length);
        offset += Math.ceil(table.data.length / 4) * 4;
    }
    for (const [, table] of tables) {
        file.append(table).pad();
    }

    // The whole file must sum to this number
    const adjustment = (0xB1B0AFBA - checksum(file.data) + 0x100000000) % 0x100000000;
    const bytes = Uint8Array.from(file.data);
    new DataView(bytes.buffer).setUint32(headOffset + CHECKSUM_ADJUSTMENT_OFFSET, adjustment);
    return bytes;
}
