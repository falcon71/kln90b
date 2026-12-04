/**
 * The size of a dot on the panel in pixels. The stylesheet (KLN89B.scss) and the font tool (tools/font/font.mts) have
 * the same two values, and a test holds the three together.
 */
export const DOT_WIDTH_PX = 5;
export const DOT_HEIGHT_PX = 6;

/** The cells of a text row. A cell is 7 dot columns wide (3-8 of the Pilot's Guide: the display) */
export const COLUMNS = 23;
/** The text rows of the display */
export const ROWS = 4;

/**
 * The glyph of the page bar, which marks the page type over its name on the bezel (3-12). The glyph has the bar in the
 * upper part of its cell; the stylesheet puts the cell below the text rows.
 */
export const PAGE_BAR = '\uE000';

/** The page types, in the order of their names on the bezel below the display (3-12) */
export const PAGE_TYPES = ['APT', 'VOR', 'NDB', 'INT', 'USR', 'ACT', 'NAV', 'FPL', 'CAL', 'SET', 'OTH'] as const;
export type PageType = typeof PAGE_TYPES[number];

/**
 * The dot column where the page bar of a page type starts, counted from the left edge of the display. The bars are 15
 * dot columns apart and so do not lie on the cells (KLN 89 trainer, 2026-12-04; the bar over SET is the same in the
 * reference photo of a real unit).
 * @param pageType the page type whose name the bar marks
 */
export function pageBarColumn(pageType: PageType): number {
    return 1 + 15 * PAGE_TYPES.indexOf(pageType);
}

/**
 * The display as an element: the text rows and the page bar, in the classes that KLN89B.scss styles.
 * @param doc the document to create the elements in
 * @param rows the text rows, one character per cell
 * @param pageBarColumn the dot column where the page bar starts, counted from the left edge of the display, or null
 *        for a page without a bar
 */
export function buildScreen(doc: Document, rows: readonly string[], pageBarColumn: number | null): HTMLElement {
    if (rows.length !== ROWS) {
        throw new Error(`The display has ${ROWS} text rows, not ${rows.length}`);
    }

    const glow = doc.createElement('div');
    glow.className = 'glow';
    for (const text of rows) {
        // By code points: a character of the font can be one that JavaScript stores in two units
        if (Array.from(text).length !== COLUMNS) {
            throw new Error(`A text row has ${COLUMNS} cells: "${text}"`);
        }
        const row = doc.createElement('pre');
        row.className = 'row';
        row.textContent = text;
        glow.appendChild(row);
    }
    if (pageBarColumn !== null) {
        const bar = doc.createElement('pre');
        bar.className = 'page-bar';
        bar.textContent = PAGE_BAR;
        bar.style.left = `${pageBarColumn * DOT_WIDTH_PX}px`;
        glow.appendChild(bar);
    }

    const screen = doc.createElement('div');
    screen.className = 'screen';
    screen.appendChild(glow);
    const root = doc.createElement('div');
    root.className = 'kln89b';
    root.appendChild(screen);
    return root;
}
