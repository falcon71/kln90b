// Run by "npm run font:sheet" through Node's type stripping: erasable syntax only.
import {type Glyph} from "../../../klncore/src/font/GlyphTable.ts";
import {readKln90bGlyphs} from "./font.mts";

/** Pixels per font pixel in the sheet */
const PIXEL = 3;
const TILE_WIDTH = 100;
const TILE_HEIGHT = 100;
const TILES_PER_ROW = 10;
const MARGIN = 12;
const HEADING_HEIGHT = 30;
/** The room left of the glyph's origin in a tile, in pixels: the widest overhang is two */
const ORIGIN_X = 3;

function escapeXml(text: string): string {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function codePointLabel(codePoint: number): string {
    return `U+${codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
}

/** One glyph: its picture with the lit pixels as squares, and below it the code point, the name and the evidence */
function tile(table: string, glyph: Glyph, x: number, y: number): string {
    const width = glyph.rows[0].length * PIXEL;
    const height = glyph.rows.length * PIXEL;
    const left = x + (ORIGIN_X + (glyph.left ?? 0)) * PIXEL;
    // A run of lit pixels is one rectangle
    let lit = '';
    glyph.rows.forEach((row, r) => {
        for (let c = 0; c < row.length; c++) {
            if (row[c] === '#') {
                let end = c;
                while (end < row.length && row[end] === '#') {
                    end++;
                }
                lit += `M${left + c * PIXEL} ${y + r * PIXEL}h${(end - c) * PIXEL}v${PIXEL}h${-(end - c) * PIXEL}z`;
                c = end;
            }
        }
    });
    const text = (line: number, content: string, cssClass: string): string =>
        `<text x="${x + TILE_WIDTH / 2}" y="${y + height + 12 + line * 11}" class="${cssClass}">${escapeXml(content)}</text>`;
    return [
        `<g id="${table}-${codePointLabel(glyph.codePoint)}">`,
        `<rect x="${left}" y="${y}" width="${width}" height="${height}" class="frame"/>`,
        ...(lit === '' ? [] : [`<path d="${lit}" class="lit"/>`]),
        text(0, codePointLabel(glyph.codePoint), 'code'),
        text(1, glyph.name, 'name'),
        '</g>',
    ].join('\n');
}

/**
 * A picture of every glyph of both tables with its code point and its name, as an SVG document. It is committed as
 * docs/font-glyphs.svg, and a test holds the committed file to what this function draws. The evidence of every glyph
 * is the same word, "font", and is not repeated in the sheet.
 */
export function glyphSheetSvg(): string {
    const sections: [string, string, Glyph[]][] = [
        ['The cells of the display (font/matrix.glyphs)', 'matrix', readKln90bGlyphs('matrix')],
        ['The labels and symbols of the map (font/map.glyphs)', 'map', readKln90bGlyphs('map')],
    ];
    const width = 2 * MARGIN + TILES_PER_ROW * TILE_WIDTH;
    const parts: string[] = [];
    let y = MARGIN;
    for (const [heading, table, glyphs] of sections) {
        parts.push(`<text x="${MARGIN}" y="${y + 18}" class="heading">${escapeXml(heading)}</text>`);
        y += HEADING_HEIGHT;
        const tileHeight = TILE_HEIGHT - (table === 'map' ? 40 : 0);
        glyphs.forEach((glyph, index) => {
            parts.push(tile(table, glyph, MARGIN + (index % TILES_PER_ROW) * TILE_WIDTH, y + Math.floor(index / TILES_PER_ROW) * tileHeight));
        });
        y += Math.ceil(glyphs.length / TILES_PER_ROW) * tileHeight + MARGIN;
    }
    return [
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${y}" viewBox="0 0 ${width} ${y}">`,
        '<style>',
        'text { font-family: Consolas, Menlo, monospace; text-anchor: middle; fill: #d8d8d8; }',
        '.heading { font-size: 15px; text-anchor: start; fill: #ffffff; }',
        '.code { font-size: 9px; }',
        '.name { font-size: 9px; fill: #7fd37f; }',
        '.frame { fill: #0c1a0c; }',
        '.lit { fill: #5cf05c; }',
        '</style>',
        `<rect width="${width}" height="${y}" fill="#101010"/>`,
        ...parts,
        '</svg>',
        '',
    ].join('\n');
}
