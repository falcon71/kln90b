import {parseGlyphs} from "@klncore/font/GlyphTable";

export interface MapGlyphOptions {
    /** The first row of a picture that a label's characters light */
    labelTop: number;
    /** The rows a label's characters light, from labelTop */
    labelHeight: number;
    /** The rows of every picture of the table */
    pictureRows: number;
    /** The words a glyph's header may name as its evidence (the unit's own, as its font tool has them) */
    evidence: readonly string[];
}

export interface MapGlyph {
    rows: readonly string[];
    width: number;
    /** The columns of the picture's first and last lit pixel in any row; -1 for a blank picture */
    litLeft: number;
    litRight: number;
    /** The rows of the picture's first and last lit pixel; -1 for a blank picture */
    litTop: number;
    litBottom: number;
    /** The columns of the first and last lit pixel in the label's rows; -1 when they are blank */
    labelLitLeft: number;
    labelLitRight: number;
}

/**
 * The pictures of a unit's map glyphs (its font/map.glyphs), parsed once, from which the maps plot their symbols and
 * labels pixel by pixel (#577). A character the table lacks is blank and as wide as most glyphs of the table.
 */
export class MapGlyphs {
    public readonly labelTop: number;
    public readonly labelHeight: number;
    public readonly pictureRows: number;
    private readonly glyphs = new Map<string, MapGlyph>();
    private readonly missing: MapGlyph;

    constructor(table: string, opts: MapGlyphOptions) {
        this.labelTop = opts.labelTop;
        this.labelHeight = opts.labelHeight;
        this.pictureRows = opts.pictureRows;
        const widths = new Map<number, number>();
        for (const glyph of parseGlyphs(table, null, opts.evidence, opts.pictureRows)) {
            const width = glyph.advance ?? glyph.rows[0].length;
            this.glyphs.set(String.fromCharCode(glyph.codePoint), this.measure(glyph.rows, width));
            widths.set(glyph.rows[0].length, (widths.get(glyph.rows[0].length) ?? 0) + 1);
        }
        let usual = 0;
        widths.forEach((count, width) => {
            if (count > (widths.get(usual) ?? 0)) {
                usual = width;
            }
        });
        const blank: string[] = [];
        for (let row = 0; row < opts.pictureRows; row++) {
            blank.push('.'.repeat(usual));
        }
        this.missing = this.measure(blank, usual);
    }

    public picture(ch: string): readonly string[] {
        return this.glyph(ch).rows;
    }

    /** The advance of a character in pixels */
    public width(ch: string): number {
        return this.glyph(ch).width;
    }

    /** The advance of a text in pixels: the sum of its characters' */
    public textWidth(text: string): number {
        let width = 0;
        for (let i = 0; i < text.length; i++) {
            width += this.width(text[i]);
        }
        return width;
    }

    /** @internal for the drawing context: the glyph with its lit extents */
    public glyph(ch: string): Readonly<MapGlyph> {
        return this.glyphs.get(ch) ?? this.missing;
    }

    private measure(rows: readonly string[], width: number): MapGlyph {
        const glyph: MapGlyph = {
            rows, width, litLeft: -1, litRight: -1, litTop: -1, litBottom: -1, labelLitLeft: -1, labelLitRight: -1,
        };
        rows.forEach((row, y) => {
            for (let x = 0; x < row.length; x++) {
                if (row[x] !== '#') {
                    continue;
                }
                glyph.litLeft = glyph.litLeft === -1 ? x : Math.min(glyph.litLeft, x);
                glyph.litRight = Math.max(glyph.litRight, x);
                glyph.litTop = glyph.litTop === -1 ? y : glyph.litTop;
                glyph.litBottom = y;
                if (y >= this.labelTop && y < this.labelTop + this.labelHeight) {
                    glyph.labelLitLeft = glyph.labelLitLeft === -1 ? x : Math.min(glyph.labelLitLeft, x);
                    glyph.labelLitRight = Math.max(glyph.labelLitRight, x);
                }
            }
        });
        return glyph;
    }
}
