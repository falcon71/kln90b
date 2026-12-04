/**
 * A reader for the TrueType files of the tests. It shares no code with the writer in tools/font/truetype.mts, so that
 * what it reads is what a font engine would read, by the OpenType specification
 * (https://learn.microsoft.com/typography/opentype/spec/).
 */

export interface ReadPoint {
    x: number;
    y: number;
    onCurve: boolean;
}

export interface ReadTable {
    tag: string;
    offset: number;
    length: number;
    /** The checksum the table directory states */
    checksum: number;
    /** The checksum of the table's bytes, with the adjustment field of the head table taken as zero */
    computedChecksum: number;
}

export interface ReadFont {
    /** In the order of the table directory */
    tables: ReadTable[];
    /** The sum of all 32-bit words of the file. A valid font sums to 0xB1B0AFBA */
    fileChecksum: number;
    unitsPerEm: number;
    ascent: number;
    descent: number;
    numGlyphs: number;
    isFixedPitch: boolean;
    familyName: string;
    /** The glyph of a character, 0 when the font has none */
    glyphIndex(codePoint: number): number;
    advanceWidth(glyphIndex: number): number;
    contours(glyphIndex: number): ReadPoint[][];
}

function sumWords(view: DataView, offset: number, length: number): number {
    let sum = 0;
    for (let i = 0; i < length; i += 4) {
        let word = 0;
        for (let j = 0; j < 4; j++) {
            word = word * 256 + (i + j < length ? view.getUint8(offset + i + j) : 0);
        }
        sum = (sum + word) % 0x100000000;
    }
    return sum;
}

export function readTrueType(data: Uint8Array): ReadFont {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    if (view.getUint32(0) !== 0x00010000) {
        throw new Error('Not a TrueType file');
    }
    const tables: ReadTable[] = [];
    for (let i = 0; i < view.getUint16(4); i++) {
        const record = 12 + i * 16;
        const tag = String.fromCharCode(view.getUint8(record), view.getUint8(record + 1), view.getUint8(record + 2), view.getUint8(record + 3));
        const offset = view.getUint32(record + 8);
        const length = view.getUint32(record + 12);
        let computedChecksum = sumWords(view, offset, length);
        if (tag === 'head') {
            computedChecksum = (computedChecksum - view.getUint32(offset + 8) + 0x100000000) % 0x100000000;
        }
        tables.push({tag, offset, length, checksum: view.getUint32(record + 4), computedChecksum});
    }
    const table = (tag: string): number => {
        const found = tables.find(t => t.tag === tag);
        if (found === undefined) {
            throw new Error(`No ${tag} table`);
        }
        return found.offset;
    };

    const head = table('head');
    const hhea = table('hhea');
    const maxp = table('maxp');
    const hmtx = table('hmtx');
    const loca = table('loca');
    const glyf = table('glyf');
    const cmap = table('cmap');
    const name = table('name');
    const post = table('post');
    const longLoca = view.getInt16(head + 50) === 1;
    const numGlyphs = view.getUint16(maxp + 4);

    // The Windows subtable of the character map, which must be format 4
    let subtable = -1;
    for (let i = 0; i < view.getUint16(cmap + 2); i++) {
        if (view.getUint16(cmap + 4 + i * 8) === 3 && view.getUint16(cmap + 6 + i * 8) === 1) {
            subtable = cmap + view.getUint32(cmap + 8 + i * 8);
        }
    }
    if (subtable < 0 || view.getUint16(subtable) !== 4) {
        throw new Error('No Windows Unicode character map of format 4');
    }
    const segments = view.getUint16(subtable + 6) / 2;
    const glyphIndex = (codePoint: number): number => {
        for (let s = 0; s < segments; s++) {
            const end = view.getUint16(subtable + 14 + s * 2);
            const start = view.getUint16(subtable + 16 + segments * 2 + s * 2);
            if (codePoint >= start && codePoint <= end) {
                if (view.getUint16(subtable + 16 + segments * 6 + s * 2) !== 0) {
                    throw new Error('A segment with a glyph index array, which this reader does not read');
                }
                return (codePoint + view.getUint16(subtable + 16 + segments * 4 + s * 2)) % 0x10000;
            }
        }
        return 0;
    };

    const glyphOffset = (index: number): number => longLoca ? view.getUint32(loca + index * 4) : view.getUint16(loca + index * 2) * 2;

    const contours = (index: number): ReadPoint[][] => {
        if (glyphOffset(index) === glyphOffset(index + 1)) {
            return [];
        }
        let at = glyf + glyphOffset(index);
        const count = view.getInt16(at);
        if (count < 0) {
            throw new Error('A composite glyph, which this reader does not read');
        }
        at += 10;
        const ends: number[] = [];
        for (let c = 0; c < count; c++, at += 2) {
            ends.push(view.getUint16(at));
        }
        at += 2 + view.getUint16(at); // The instructions
        const pointCount = ends[ends.length - 1] + 1;
        const flags: number[] = [];
        while (flags.length < pointCount) {
            const flag = view.getUint8(at++);
            flags.push(flag);
            if (flag & 0x08) {
                for (let repeat = view.getUint8(at++); repeat > 0; repeat--) {
                    flags.push(flag);
                }
            }
        }
        const coordinates = (shortFlag: number, sameOrPositiveFlag: number): number[] => {
            const values: number[] = [];
            let value = 0;
            for (const flag of flags) {
                if (flag & shortFlag) {
                    value += (flag & sameOrPositiveFlag) ? view.getUint8(at) : -view.getUint8(at);
                    at += 1;
                } else if (!(flag & sameOrPositiveFlag)) {
                    value += view.getInt16(at);
                    at += 2;
                }
                values.push(value);
            }
            return values;
        };
        const xs = coordinates(0x02, 0x10);
        const ys = coordinates(0x04, 0x20);
        const result: ReadPoint[][] = [];
        let first = 0;
        for (const end of ends) {
            const contour: ReadPoint[] = [];
            for (let p = first; p <= end; p++) {
                contour.push({x: xs[p], y: ys[p], onCurve: (flags[p] & 0x01) !== 0});
            }
            result.push(contour);
            first = end + 1;
        }
        return result;
    };

    // The family name in the Windows record, which is UTF-16
    let familyName = '';
    for (let i = 0; i < view.getUint16(name + 2); i++) {
        const record = name + 6 + i * 12;
        if (view.getUint16(record) === 3 && view.getUint16(record + 6) === 1) {
            const start = name + view.getUint16(name + 4) + view.getUint16(record + 10);
            for (let c = 0; c < view.getUint16(record + 8); c += 2) {
                familyName += String.fromCharCode(view.getUint16(start + c));
            }
        }
    }

    return {
        tables,
        fileChecksum: sumWords(view, 0, data.byteLength),
        unitsPerEm: view.getUint16(head + 18),
        ascent: view.getInt16(hhea + 4),
        descent: 0 - view.getInt16(hhea + 6),
        numGlyphs,
        isFixedPitch: view.getUint32(post + 12) !== 0,
        familyName,
        glyphIndex,
        advanceWidth: index => view.getUint16(hmtx + Math.min(index, view.getUint16(hhea + 34) - 1) * 4),
        contours,
    };
}
