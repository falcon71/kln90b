// Plain DOM code: no imports, no Node APIs, nothing newer than ES2017, so that it can one day run in the sim's
// Coherent GT page as the KLN 90B's reader does (the sim-debugger skill).

const ROWS = 4;
const COLUMNS = 23;
/** The first cell of the page area: the shifted grid of the map lies in cells 7 to 22 */
const MAP_FIRST_COLUMN = 7;
/** The value of `data-grid` that marks an element of the shifted grid */
const MAP_GRID = 'map';
/**
 * The width of a dot in pixels, for the dot column of the page bar. The same value as in KLN89B.scss, src/Screen.ts and
 * tools/font/font.mts; the test of the stylesheet holds them together
 */
export const DOT_WIDTH_PX = 5;

/** The look of a cell, by the classes of KLN89B.scss */
type Look = '.' | 'U' | 'u' | 'I' | 'B';

/** The classes that choose the font of a cell. The nearest element that has one decides, as with CSS's font-family */
const FONT_CLASSES: [string, Look][] = [['underlined', 'U'], ['underline-only', 'u'], ['inverted', 'I']];

interface Cell {
    ch: string;
    look: Look;
    /** The positioned element that wrote the cell; null for a cell nothing was drawn in */
    owner: Element | null;
}

/**
 * The display of the KLN 89B as the pilot sees it: four text rows of 23 cells and the page bar below them.
 *
 * It reads positions, not the order of the elements. Every piece of text is in an element with `data-row` and
 * `data-column` of its first cell (the stylesheet places the element from the same two attributes), a `<br>` or a
 * newline starts the next row at that column, and a `.d-none` subtree is not read.
 *
 * Two visible elements never share a cell: text has no background, so both glyphs would light up in it, and a blank
 * over a glyph draws nothing. Whoever wants to show something else in a cell hides what is there (`d-none`); nothing
 * covers. A cell written twice throws.
 *
 * It reads the element it gets, the display (`.kln89b > .glow > .screen`), and nothing beside it: the two error pages are plain
 * HTML next to the display and no part of the dot matrix, so they are never read (src/controls/PageContainer.tsx).
 *
 * The mask gives each cell the letter of its font class: `underlined` U, `underline-only` u, and `inverted` I; "."
 * without one, and B for a cell the class `blink` makes dark.
 *
 * **The shifted grid of the map** (NAV 4; design of session 12, section 7): an element with `data-grid="map"` stands on
 * four text rows shifted 4 dot rows down, in the cells of the page area, 7 to 22. `mapText()` and `mapMask()` read it,
 * `text()` and `mask()` do not. Its rules are the screen's: two shifted elements never share a cell, and a shifted cell
 * lies over the lower part of the text row of its number and the upper part of the next one, so a drawn cell of
 * either text row under it is a cell drawn twice as well.
 *
 * It throws as well on what the stylesheet cannot place or the reader cannot see: an element with two font classes, a
 * positioned element without both attributes or with a position off the screen, a positioned element inside another
 * (the stylesheet would place it from the outer one, not from the screen), text past the last row or column, and text
 * hidden by any other means than `d-none` (an inline `display: none`, the `hidden` attribute).
 */
export class Screen {

    constructor(private readonly root: Element) {
    }

    /** The four text rows, 23 characters each, as the pilot sees them; blanks where nothing is drawn */
    public text(): string[] {
        return this.read().text.map(row => row.map(cell => cell.ch).join(''));
    }

    /** The same shape: "." normal, "U" underlined, "u" the underline alone, "I" reverse video, "B" dark */
    public mask(): string[] {
        return this.read().text.map(row => row.map(cell => cell.look).join(''));
    }

    /**
     * The four rows of the shifted grid of the map, 23 characters each; blanks outside the page area and where nothing
     * is drawn
     */
    public mapText(): string[] {
        return this.read().map.map(row => row.map(cell => cell.ch).join(''));
    }

    /** The mask of the shifted grid, in the letters of mask() */
    public mapMask(): string[] {
        return this.read().map.map(row => row.map(cell => cell.look).join(''));
    }

    /** The dot column where the page bar starts, or null without a bar */
    public pageBarColumn(): number | null {
        const bars = Array.prototype.filter.call(this.root.querySelectorAll('.page-bar'),
            (bar: Element) => !Screen.isHidden(bar, this.root)) as HTMLElement[];
        if (bars.length === 0) {
            return null;
        }
        if (bars.length > 1) {
            throw new Error(`Screen: ${bars.length} page bars`);
        }
        const match = /^(\d+)px$/.exec(bars[0].style.left);
        if (match === null || Number(match[1]) % DOT_WIDTH_PX !== 0) {
            throw new Error(`Screen: the page bar's left edge "${bars[0].style.left}" is not on a dot column`);
        }
        return Number(match[1]) / DOT_WIDTH_PX;
    }

    private static isHidden(el: Element, root: Element): boolean {
        for (let e: Element | null = el; e !== null && e !== root; e = e.parentElement) {
            Screen.refuseOtherHiding(e);
            if (e.classList.contains('d-none')) {
                return true;
            }
        }
        return false;
    }

    /** Text is hidden with d-none only, so that the reader sees what the pilot does not */
    private static refuseOtherHiding(el: Element): void {
        if (el.hasAttribute('hidden') || ((el as HTMLElement).style !== undefined && (el as HTMLElement).style.display === 'none')) {
            throw new Error(`Screen: an element is hidden by other means than d-none: <${el.tagName.toLowerCase()}>${el.textContent}`);
        }
    }

    /** The value of a position attribute: an integer from 0 to below the limit */
    private static position(el: Element, name: string, limit: number): number {
        const value = el.getAttribute(name);
        if (value === null || !/^\d+$/.test(value) || Number(value) >= limit) {
            throw new Error(`Screen: ${name} "${value}" is not a cell of the screen: <${el.tagName.toLowerCase()}>${el.textContent}`);
        }
        return Number(value);
    }

    private static blankGrid(): Cell[][] {
        const grid: Cell[][] = [];
        for (let r = 0; r < ROWS; r++) {
            const row: Cell[] = [];
            for (let c = 0; c < COLUMNS; c++) {
                row.push({ch: ' ', look: '.', owner: null});
            }
            grid.push(row);
        }
        return grid;
    }

    /** The text rows and the shifted grid of the map */
    private read(): { text: Cell[][], map: Cell[][] } {
        const text = Screen.blankGrid();
        const map = Screen.blankGrid();

        /**
         * Where the next character goes, the positioned element it belongs to, and whether it stands on the shifted
         * grid; null outside a positioned element
         */
        let at: { row: number, column: number, firstColumn: number, owner: Element, shifted: boolean } | null = null;

        const put = (ch: string, look: Look) => {
            const shifted = at!.shifted ? 'shifted ' : '';
            if (at!.row >= ROWS) {
                throw new Error(`Screen: "${ch}" lies below the last ${shifted}row`);
            }
            if (at!.column >= COLUMNS) {
                throw new Error(`Screen: "${ch}" in ${shifted}row ${at!.row} lies right of the last column`);
            }
            const grid = at!.shifted ? map : text;
            const cell = grid[at!.row][at!.column];
            if (cell.owner !== null) {
                throw new Error(`Screen: ${shifted}row ${at!.row}, column ${at!.column} is drawn twice, by "${cell.owner.textContent}" and by "${at!.owner.textContent}"`);
            }
            grid[at!.row][at!.column] = {ch, look, owner: at!.owner};
            at!.column++;
        };

        const walk = (node: Node, font: Look, blink: boolean) => {
            if (node.nodeType === 3) {
                const content = node.textContent ?? '';
                if (at === null) {
                    if (content.trim() !== '') {
                        throw new Error(`Screen: text "${content}" outside an element with data-row`);
                    }
                    return;
                }
                // By code points: a character of the font can be one that JavaScript stores in two units
                for (const ch of Array.from(content)) {
                    if (ch === '\n') {
                        at.row++;
                        at.column = at.firstColumn;
                    } else {
                        put(ch === '\u00A0' ? ' ' : ch, blink ? 'B' : font);
                    }
                }
                return;
            }
            if (node.nodeType !== 1) {
                return;
            }
            const el = node as Element;
            Screen.refuseOtherHiding(el);
            if (el.classList.contains('d-none') || el.classList.contains('page-bar')) {
                return;
            }
            if (el.tagName === 'BR') {
                if (at !== null) {
                    at.row++;
                    at.column = at.firstColumn;
                }
                return;
            }
            // One element carries one font class: with two, the stylesheet and the reader would each pick one by the
            // order of their own lists, and they could disagree
            const fonts = FONT_CLASSES.filter(([cls]) => el.classList.contains(cls));
            if (fonts.length > 1) {
                throw new Error(`Screen: an element has the font classes ${fonts.map(([cls]) => cls).join(' and ')}: <${el.tagName.toLowerCase()}>${el.textContent}`);
            }
            if (fonts.length === 1) {
                font = fonts[0][1];
            }
            blink = blink || el.classList.contains('blink');

            const outer = at;
            if (el.hasAttribute('data-row') || el.hasAttribute('data-column') || el.hasAttribute('data-grid')) {
                if (outer !== null) {
                    throw new Error('Screen: an element with data-row inside another');
                }
                const grid = el.getAttribute('data-grid');
                if (grid !== null && grid !== MAP_GRID) {
                    throw new Error(`Screen: data-grid "${grid}" is no grid of the screen: <${el.tagName.toLowerCase()}>${el.textContent}`);
                }
                const row = Screen.position(el, 'data-row', ROWS);
                const column = Screen.position(el, 'data-column', COLUMNS);
                const shifted = grid !== null;
                if (shifted && column < MAP_FIRST_COLUMN) {
                    throw new Error(`Screen: a shifted element starts in column ${column}, outside cells ${MAP_FIRST_COLUMN} to ${COLUMNS - 1}: <${el.tagName.toLowerCase()}>${el.textContent}`);
                }
                at = {row, column, firstColumn: column, owner: el, shifted};
            }
            el.childNodes.forEach(child => walk(child, font, blink));
            at = outer;
        };

        this.root.childNodes.forEach(child => walk(child, '.', false));

        // A shifted row lies over the lower part of the text row of its number and the upper part of the next one
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLUMNS; c++) {
                if (map[r][c].owner === null) {
                    continue;
                }
                for (const under of [r, r + 1]) {
                    const owner = under < ROWS ? text[under][c].owner : null;
                    if (owner !== null) {
                        throw new Error(`Screen: shifted row ${r}, column ${c} lies over row ${under}, drawn by "${owner.textContent}"`);
                    }
                }
            }
        }
        return {text, map};
    }
}
