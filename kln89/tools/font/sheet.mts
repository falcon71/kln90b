// Run by "npm run font:sheet" through Node's type stripping: erasable syntax only, no project imports.
import {type Glyph, readGlyphs} from "./glyphs.mts";
import {deviationGlyphs} from "./deviation.mts";

/** Pixels per dot in the sheet */
const DOT = 6;
const TILE_WIDTH = 100;
const TILE_HEIGHT = 98;
const TILES_PER_ROW = 10;
const MARGIN = 12;
const HEADING_HEIGHT = 30;

function escapeXml(text: string): string {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function codePointLabel(codePoint: number): string {
    return `U+${codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
}

/** One glyph: its cell with the lit dots, and below it the code point, the name and the evidence */
function tile(table: string, glyph: Glyph, x: number, y: number): string {
    const width = glyph.rows[0].length * DOT;
    const height = glyph.rows.length * DOT;
    const left = x + (TILE_WIDTH - width) / 2;
    // A lit dot is a line of no length with round ends
    let dots = '';
    glyph.rows.forEach((row, r) => {
        for (let c = 0; c < row.length; c++) {
            if (row[c] === '#') {
                dots += `M${left + c * DOT + DOT / 2} ${y + r * DOT + DOT / 2}h0`;
            }
        }
    });
    const text = (line: number, content: string, cssClass: string): string =>
        `<text x="${x + TILE_WIDTH / 2}" y="${y + height + 12 + line * 11}" class="${cssClass}">${escapeXml(content)}</text>`;
    return [
        `<g id="${table}-${codePointLabel(glyph.codePoint)}">`,
        `<rect x="${left}" y="${y}" width="${width}" height="${height}" class="cell"/>`,
        ...(dots === '' ? [] : [`<path d="${dots}" class="lit"/>`]),
        text(0, codePointLabel(glyph.codePoint), 'code'),
        text(1, glyph.name, 'name'),
        text(2, glyph.evidence.join(' '), 'evidence'),
        '</g>',
    ].join('\n');
}

/**
 * A picture of every glyph of both tables and of the composed glyphs of the deviation indicator, with its code point,
 * its name and its evidence, as an SVG document. It is committed as docs/font-glyphs.svg, and a test holds the
 * committed file to what this function draws.
 */
export function glyphSheetSvg(): string {
    const sections: [string, string, Glyph[]][] = [
        ['The cells of the display (font/matrix.glyphs)', 'matrix', readGlyphs('matrix')],
        ['The labels and symbols of the NAV 4 map (font/map.glyphs)', 'map', readGlyphs('map')],
        ['The cells of the deviation indicator, composed by tools/font/deviation.mts', 'deviation', deviationGlyphs(readGlyphs('matrix'))],
    ];
    const width = 2 * MARGIN + TILES_PER_ROW * TILE_WIDTH;
    const parts: string[] = [];
    let y = MARGIN;
    for (const [heading, table, glyphs] of sections) {
        parts.push(`<text x="${MARGIN}" y="${y + 18}" class="heading">${escapeXml(heading)}</text>`);
        y += HEADING_HEIGHT;
        glyphs.forEach((glyph, index) => {
            parts.push(tile(table, glyph, MARGIN + (index % TILES_PER_ROW) * TILE_WIDTH, y + Math.floor(index / TILES_PER_ROW) * TILE_HEIGHT));
        });
        y += Math.ceil(glyphs.length / TILES_PER_ROW) * TILE_HEIGHT + MARGIN;
    }
    return [
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${y}" viewBox="0 0 ${width} ${y}">`,
        '<style>',
        'text { font-family: Consolas, Menlo, monospace; text-anchor: middle; fill: #d8d8d8; }',
        '.heading { font-size: 15px; text-anchor: start; fill: #ffffff; }',
        '.code { font-size: 9px; }',
        '.name { font-size: 9px; fill: #ffb060; }',
        '.evidence { font-size: 8px; fill: #909090; }',
        '.cell { fill: #220906; }',
        `.lit { stroke: #ff9a2e; stroke-width: ${DOT * 0.8}; stroke-linecap: round; fill: none; }`,
        '</style>',
        `<rect width="${width}" height="${y}" fill="#101010"/>`,
        ...parts,
        '</svg>',
        '',
    ].join('\n');
}
