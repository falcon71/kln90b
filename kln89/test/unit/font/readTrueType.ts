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

export interface ReadBounds {
    xMin: number;
    yMin: number;
    xMax: number;
    yMax: number;
}

export interface ReadName {
    platform: number;
    encoding: number;
    language: number;
    nameId: number;
    text: string;
}

export interface ReadFont {
    /** In the order of the table directory */
    tables: ReadTable[];
    /** The fields of the table directory that a binary search of the tables uses */
    directory: { searchRange: number, entrySelector: number, rangeShift: number };
    /** The sum of all 32-bit words of the file. A valid font sums to 0xB1B0AFBA */
    fileChecksum: number;
    unitsPerEm: number;
    ascent: number;
    descent: number;
    numGlyphs: number;
    isFixedPitch: boolean;
    /** The family name of the Windows record */
    familyName: string;
    names: ReadName[];
    head: ReadBounds & { flags: number, indexToLocFormat: number, created: number, modified: number };
    hhea: { advanceWidthMax: number, minLeftSideBearing: number, minRightSideBearing: number, xMaxExtent: number, numberOfHMetrics: number };
    maxp: { maxPoints: number, maxContours: number, maxStackElements: number, maxSizeOfInstructions: number };
    os2: {
        version: number, typoAscender: number, typoDescender: number, winAscent: number, winDescent: number,
        fsSelection: number, firstChar: number, lastChar: number, breakChar: number, unicodeRange1: number, unicodeRange2: number,
    };
    postVersion: number;
    /** The character map: its encoding records, and the header of the Windows subtable */
    cmap: {
        records: { platform: number, encoding: number, offset: number }[],
        length: number, segCountX2: number, searchRange: number, entrySelector: number, rangeShift: number,
    };
    /** The offsets of the glyphs in the glyf table: one more than there are glyphs */
    loca: number[];
    /** The control program, or no bytes when the font has none */
    prep: number[];
    /** The glyph of a character, 0 when the font has none */
    glyphIndex(codePoint: number): number;
    advanceWidth(glyphIndex: number): number;
    leftSideBearing(glyphIndex: number): number;
    /** The bounding box in the header of a glyph, or null for a glyph without contours */
    bounds(glyphIndex: number): ReadBounds | null;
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
    const tableOf = (tag: string): ReadTable => {
        const found = tables.find(t => t.tag === tag);
        if (found === undefined) {
            throw new Error(`No ${tag} table`);
        }
        return found;
    };
    const table = (tag: string): number => tableOf(tag).offset;

    const head = table('head');
    const hhea = table('hhea');
    const maxp = table('maxp');
    const hmtx = table('hmtx');
    const loca = table('loca');
    const glyf = table('glyf');
    const cmap = table('cmap');
    const name = table('name');
    const post = table('post');
    const os2 = table('OS/2');
    const longLoca = view.getInt16(head + 50) === 1;
    const numGlyphs = view.getUint16(maxp + 4);
    const numberOfHMetrics = view.getUint16(hhea + 34);

    // The Windows subtable of the character map, which must be format 4
    const cmapRecords = [];
    let subtable = -1;
    for (let i = 0; i < view.getUint16(cmap + 2); i++) {
        const record = {platform: view.getUint16(cmap + 4 + i * 8), encoding: view.getUint16(cmap + 6 + i * 8), offset: view.getUint32(cmap + 8 + i * 8)};
        cmapRecords.push(record);
        if (record.platform === 3 && record.encoding === 1) {
            subtable = cmap + record.offset;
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

    const locaEntries: number[] = [];
    for (let i = 0; i < tableOf('loca').length / (longLoca ? 4 : 2); i++) {
        locaEntries.push(longLoca ? view.getUint32(loca + i * 4) : view.getUint16(loca + i * 2) * 2);
    }
    const hasOutline = (index: number): boolean => locaEntries[index] !== locaEntries[index + 1];

    const bounds = (index: number): ReadBounds | null => {
        if (!hasOutline(index)) {
            return null;
        }
        const at = glyf + locaEntries[index];
        return {xMin: view.getInt16(at + 2), yMin: view.getInt16(at + 4), xMax: view.getInt16(at + 6), yMax: view.getInt16(at + 8)};
    };

    const contours = (index: number): ReadPoint[][] => {
        if (!hasOutline(index)) {
            return [];
        }
        let at = glyf + locaEntries[index];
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

    // The names: one byte per character on the Macintosh platform, UTF-16 on Windows
    const names: ReadName[] = [];
    for (let i = 0; i < view.getUint16(name + 2); i++) {
        const record = name + 6 + i * 12;
        const platform = view.getUint16(record);
        const start = name + view.getUint16(name + 4) + view.getUint16(record + 10);
        let text = '';
        for (let c = 0; c < view.getUint16(record + 8); c += platform === 3 ? 2 : 1) {
            text += String.fromCharCode(platform === 3 ? view.getUint16(start + c) : view.getUint8(start + c));
        }
        names.push({platform, encoding: view.getUint16(record + 2), language: view.getUint16(record + 4), nameId: view.getUint16(record + 6), text});
    }

    const prepTable = tables.find(t => t.tag === 'prep');
    const prep: number[] = [];
    for (let i = 0; prepTable !== undefined && i < prepTable.length; i++) {
        prep.push(view.getUint8(prepTable.offset + i));
    }

    // A date is 64 bits; the high half is zero until the year 2040
    const date = (offset: number): number => view.getUint32(offset) * 0x100000000 + view.getUint32(offset + 4);

    return {
        tables,
        directory: {searchRange: view.getUint16(6), entrySelector: view.getUint16(8), rangeShift: view.getUint16(10)},
        fileChecksum: sumWords(view, 0, data.byteLength),
        unitsPerEm: view.getUint16(head + 18),
        ascent: view.getInt16(hhea + 4),
        descent: 0 - view.getInt16(hhea + 6),
        numGlyphs,
        isFixedPitch: view.getUint32(post + 12) !== 0,
        familyName: names.find(n => n.platform === 3 && n.nameId === 1)?.text ?? '',
        names,
        head: {
            flags: view.getUint16(head + 16), created: date(head + 20), modified: date(head + 28),
            xMin: view.getInt16(head + 36), yMin: view.getInt16(head + 38), xMax: view.getInt16(head + 40), yMax: view.getInt16(head + 42),
            indexToLocFormat: view.getInt16(head + 50),
        },
        hhea: {
            advanceWidthMax: view.getUint16(hhea + 10), minLeftSideBearing: view.getInt16(hhea + 12),
            minRightSideBearing: view.getInt16(hhea + 14), xMaxExtent: view.getInt16(hhea + 16), numberOfHMetrics,
        },
        maxp: {
            maxPoints: view.getUint16(maxp + 6), maxContours: view.getUint16(maxp + 8),
            maxStackElements: view.getUint16(maxp + 24), maxSizeOfInstructions: view.getUint16(maxp + 26),
        },
        os2: {
            version: view.getUint16(os2), unicodeRange1: view.getUint32(os2 + 42), unicodeRange2: view.getUint32(os2 + 46),
            fsSelection: view.getUint16(os2 + 62), firstChar: view.getUint16(os2 + 64), lastChar: view.getUint16(os2 + 66),
            typoAscender: view.getInt16(os2 + 68), typoDescender: view.getInt16(os2 + 70),
            winAscent: view.getUint16(os2 + 74), winDescent: view.getUint16(os2 + 76), breakChar: view.getUint16(os2 + 92),
        },
        postVersion: view.getUint32(post),
        cmap: {
            records: cmapRecords, length: view.getUint16(subtable + 2), segCountX2: view.getUint16(subtable + 6),
            searchRange: view.getUint16(subtable + 8), entrySelector: view.getUint16(subtable + 10), rangeShift: view.getUint16(subtable + 12),
        },
        loca: locaEntries,
        prep,
        glyphIndex,
        advanceWidth: index => view.getUint16(hmtx + Math.min(index, numberOfHMetrics - 1) * 4),
        leftSideBearing: index => view.getInt16(hmtx + Math.min(index, numberOfHMetrics - 1) * 4 + 2),
        bounds,
        contours,
    };
}
