/**
 * The size of a dot on the panel in pixels: square, as on the real display (#620, docs/font.md). The stylesheet
 * (KLN89B.scss) and the font tool (tools/font/font.mts) have the same two values, and a test holds the three together.
 */
export const DOT_WIDTH_PX = 5;
export const DOT_HEIGHT_PX = 5;

/**
 * The diameter of a lit dot as a part of the dot pitch, and the color of a lit dot: `$dot-diameter` and `$lit` of the
 * stylesheet, and `DOT_DIAMETER` of the font tool. NAV 4's map paints its dots with them (controls/map/DotPainter.ts), so
 * that they look as the font's dots; a test holds the three together
 */
export const DOT_DIAMETER = 0.8;
export const LIT_COLOR = '#ffe45e';

/** The size of a cell on the panel in pixels: 7 dot columns by 9 dot rows (docs/font.md) */
export const CELL_WIDTH_PX = 7 * DOT_WIDTH_PX;
export const CELL_HEIGHT_PX = 9 * DOT_HEIGHT_PX;

/**
 * The top left corner of the display on the panel in pixels. KLN89B.scss centers the display on the borrowed panel and
 * rounds down to whole pixels; a test holds the two together. Keyboard mode finds the cell of a click by it
 * (PageContainer)
 */
export const SCREEN_LEFT_PX = 27;
export const SCREEN_TOP_PX = 94;

/** The cells of a text row. A cell is 7 dot columns wide (3-8 of the Pilot's Guide: the display) */
export const COLUMNS = 23;
/** The text rows of the display */
export const ROWS = 4;

/** The cells of the status column on the left (3-8). The divider is the glyph of the next cell */
export const STATUS_COLUMNS = 6;
/** The cells of the page area, right of the divider */
export const PAGE_COLUMNS = 16;
/** The first cell of the page area */
export const PAGE_AREA_COLUMN = STATUS_COLUMNS + 1;

/**
 * The glyph of the page bar, which marks the page type over its name on the bezel (3-12). The glyph has the bar in the
 * upper part of its cell; the stylesheet puts the cell below the text rows.
 */
export const PAGE_BAR = '\uE000';

/** The upper part of the airplane of the start-up logo: cells 3 and 4 of text row 1 (2 characters; KLN 89 trainer, 2026-12-05) */
export const LOGO_AIRPLANE_TOP = '\uE060\uE061';
/** The lower part of the airplane of the start-up logo: cells 3 to 7 of text row 2 (5 characters) */
export const LOGO_AIRPLANE = '\uE062\uE063\uE064\uE065\uE066';
/** The unit k/h of the speed with kilometers (SET 8, 3-58): two cells (KLN 89 trainer, 2026-12-05) */
export const UNIT_KPH = '\uE072\uE073';

/**
 * The arrow after the cross-track distance in the status column of NAV 4 (cell 5 of row 3): the way to steer toward the
 * course. XTK_LEFT shows with the aircraft right of the course, XTK_RIGHT with it left of it (KLN 89 trainer,
 * 2026-12-08, report-session-12-nav4.md, section 5 and F5)
 */
export const XTK_LEFT = '\uE022';
export const XTK_RIGHT = '\uE023';

/**
 * The up arrow after N, DTK and TK in the orientation item of NAV 4's menu, one dot column left of `arrow-up` (KLN 89
 * trainer, 2026-12-08, report-session-12-nav4.md, section 7)
 */
export const ORIENTATION_ARROW = '\uE024';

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
 * The page id in the bottom row of the status column, six cells: the type, a blank or "+", the number, left aligned
 * ("NAV 1 ", "SET 11", "APT+4 ", "ACT   "). The "+" stands when the page has more than one screen (3-11).
 * @param type the page type
 * @param number the page number, or null for a type with one page (ACT)
 * @param hasMoreScreens whether the page has more than one screen
 */
export function pageId(type: PageType, number: number | null, hasMoreScreens: boolean): string {
    const id = `${type}${hasMoreScreens ? '+' : ' '}${number === null ? '' : number}`;
    if (id.length > STATUS_COLUMNS) {
        throw new Error(`The page id "${id}" is longer than ${STATUS_COLUMNS} cells`);
    }
    return id.padEnd(STATUS_COLUMNS, ' ');
}

/**
 * The printable ASCII characters the unit has no glyph for (docs/font.md, "One character is one cell"); a test holds the
 * list against font/matrix.glyphs
 */
export const ASCII_WITHOUT_GLYPH = '#$&<\\`{}~';

/**
 * Whether a character is plain text the font draws: printable ASCII with a glyph. The special glyphs of the Private Use
 * Area and the other Unicode characters of docs/font.md are not plain text.
 * @param ch one character
 */
export function isTextCharacter(ch: string): boolean {
    const code = ch.charCodeAt(0);
    return ch.length === 1 && code >= 0x20 && code < 0x7F && !ASCII_WITHOUT_GLYPH.includes(ch);
}
