// Shipped code (the units' tests and build tools read the glyph tables with it) and loaded by the build tools through
// Node's type stripping: erasable syntax only, and no import at all, not even a Node one.

/** The dot columns of a cell of the display. A normal glyph uses columns 1 to 5 */
export const CELL_COLUMNS = 7;
/** The dot rows of a cell of the display. A normal glyph uses rows 1 to 7 */
export const CELL_ROWS = 9;

/** One cell of the matrix font, or one picture of the map font. A row is a string of '#' (lit) and '.' */
export interface Glyph {
    codePoint: number;
    name: string;
    evidence: string[];
    rows: string[];
    /** Pixel columns the picture starts left of the glyph's origin (the header's left=<n>); absent: 0 */
    left?: number;
    /** The glyph's advance in pixels (the header's advance=<n>); absent: the width of the picture */
    advance?: number;
}

const HEADER = /^(U\+[0-9A-F]{4}(?:,U\+[0-9A-F]{4})*) (\S+) (\S.*)$/;
const ATTRIBUTE = /^(left|advance)=(-?\d+(?:\.\d+)?)$/;
const PICTURE_ROW = /^[#.]+$/;

/**
 * Reads a glyph table (font/matrix.glyphs explains the format).
 * @param text the table
 * @param cellColumns the width of a cell in the matrix font: a picture of several cells is cut into one glyph per
 *        cell, each with its own code point. null for the map font, where a glyph is as wide as its picture.
 * @param evidence the words a glyph's header may name as its evidence; each unit passes its own
 * @param pictureRows the number of rows of every picture: the KLN 89's cell has CELL_ROWS, a table of another unit
 *        may have its own. A header may also name attributes, left=<n> and advance=<n>, in a table without cells.
 */
export function parseGlyphs(text: string, cellColumns: number | null, evidence: readonly string[], pictureRows: number = CELL_ROWS): Glyph[] {
    const lines = text.split(/\r?\n/);
    const glyphs: Glyph[] = [];
    const usedCodePoints = new Set<number>();
    const usedNames = new Set<string>();

    let i = 0;
    while (i < lines.length) {
        const line = lines[i];
        if (line === '' || line.startsWith(';')) {
            i++;
            continue;
        }
        const headerLine = i + 1;
        const header = HEADER.exec(line);
        if (header === null) {
            throw new Error(`Line ${headerLine} is not a glyph header: ${line}`);
        }
        const codePoints = header[1].split(',').map(cp => parseInt(cp.substring(2), 16));
        const name = header[2];
        const words = header[3].split(' ');
        const glyphEvidence = words.filter(word => !word.includes('='));
        const attributes: {left?: number, advance?: number} = {};
        const fail = (problem: string): never => {
            throw new Error(`Glyph "${name}" (line ${headerLine}): ${problem}`);
        };

        const rows: string[] = [];
        for (i++; i < lines.length && lines[i] !== ''; i++) {
            if (lines[i].startsWith(';')) {
                continue;
            }
            if (!PICTURE_ROW.test(lines[i])) {
                fail(`line ${i + 1} is not a picture row: ${lines[i]}`);
            }
            rows.push(lines[i]);
        }

        for (const word of words.filter(word => word.includes('='))) {
            const attribute = ATTRIBUTE.exec(word);
            if (attribute === null) {
                fail(`unknown attribute "${word}"`);
            } else if (cellColumns !== null) {
                fail(`the attribute "${word}" is for a table without cells`);
            } else if (attribute[1] === 'left') {
                attributes.left = parseFloat(attribute[2]);
            } else {
                attributes.advance = parseFloat(attribute[2]);
            }
        }

        if (glyphEvidence.length === 0) {
            fail('the header names no evidence');
        }
        if (rows.length !== pictureRows) {
            fail(`the picture has ${rows.length} rows, not ${pictureRows}`);
        }
        const width = rows[0].length;
        if (rows.some(row => row.length !== width)) {
            fail('the rows of the picture differ in length');
        }
        const unknownEvidence = glyphEvidence.find(word => !evidence.includes(word));
        if (unknownEvidence !== undefined) {
            fail(`unknown evidence "${unknownEvidence}"`);
        }
        if (cellColumns !== null && width % cellColumns !== 0) {
            fail(`the picture is ${width} columns wide, which is no whole number of cells`);
        }
        const cells = cellColumns === null ? 1 : width / cellColumns;
        if (codePoints.length !== cells) {
            fail(`${codePoints.length} code points for ${cells} cells`);
        }
        if (usedNames.has(name)) {
            fail('the name is used twice');
        }
        usedNames.add(name);

        codePoints.forEach((codePoint, cell) => {
            if (usedCodePoints.has(codePoint)) {
                fail(`the code point U+${codePoint.toString(16).toUpperCase().padStart(4, '0')} is used twice`);
            }
            usedCodePoints.add(codePoint);
            const cellWidth = width / cells;
            glyphs.push({
                codePoint,
                name: cells === 1 ? name : `${name}.${cell + 1}`,
                evidence: glyphEvidence,
                rows: rows.map(row => row.substring(cell * cellWidth, (cell + 1) * cellWidth)),
                ...attributes,
            });
        });
    }
    return glyphs;
}
