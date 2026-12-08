import {NAV4_MAP_GRIDS} from '../../../src/controls/map/Nav4Map';

/** The size of NAV 4's map in dots: map columns 0 to 111 are dot columns 49 to 160 of the display */
export const MAP_WIDTH = 112;
export const MAP_HEIGHT = 40;

/**
 * The 40 rows of NAV 4's map as the map computed them last, 112 characters each: `#` a lit dot, `.` a dark one. The map is
 * read from its grid, not from the canvas: happy-dom has no 2D context, so nothing is painted in the tests (the
 * KLN 90B's maps are read the same way)
 * @throws Error if no NAV 4 map is on the screen, or it has not been drawn yet
 */
export function mapRows(): string[] {
    const canvas = document.querySelector('canvas.nav4-map');
    if (canvas === null) {
        throw new Error('mapRows: no NAV 4 map on the screen');
    }
    const grid = NAV4_MAP_GRIDS.get(canvas as HTMLCanvasElement);
    if (grid === undefined) {
        throw new Error('mapRows: the map has not been drawn');
    }
    return grid.rows();
}

// The pictures an expected map is drawn from, written out here as the trainer shows them (2026-12-08,
// report-session-12-nav4.md, section 4 and its dumps), not read from font/map.glyphs: a test compares the map with them

/** The aircraft north up and DTK up, centered on its pixel */
export const DIAMOND = ['..#..', '.###.', '#####', '.###.', '..#..'];
/** The aircraft TK up, centered on its pixel (tkup-1) */
export const AIRPLANE = ['..#..', '#####', '..#..', '..#..', '.###.'];
/** A waypoint of FPL 0 and the Direct To target */
export const SQUARE = ['###', '###', '###'];
/** A VOR */
export const VOR_BOX = ['###', '#.#', '###'];
/** An airport */
export const PLUS = ['.#.', '###', '.#.'];

/**
 * The lit columns of the letters and digits of a label, as the trainer showed them ("A B D E F H J K L N U V W 5 7 8
 * match exactly", section 4); a label has one dark column between two of them
 */
const LETTERS: Record<string, readonly string[]> = {
    A: ['.#.', '#.#', '#.#', '###', '#.#'],
    B: ['##.', '#.#', '##.', '#.#', '##.'],
    D: ['###.', '#..#', '#..#', '#..#', '###.'],
    E: ['###', '#..', '##.', '#..', '###'],
    F: ['###', '#..', '##.', '#..', '#..'],
    H: ['#.#', '#.#', '###', '#.#', '#.#'],
    J: ['...#', '...#', '...#', '#..#', '.##.'],
    K: ['#..#', '#.#.', '##..', '#.#.', '#..#'],
    L: ['#..', '#..', '#..', '#..', '###'],
    N: ['#..#', '##.#', '####', '#.##', '#..#'],
    U: ['#.#', '#.#', '#.#', '#.#', '###'],
    V: ['#.#', '#.#', '#.#', '#.#', '.#.'],
    W: ['#...#', '#...#', '#...#', '#.#.#', '.#.#.'],
    5: ['###', '#..', '###', '..#', '###'],
    7: ['###', '..#', '.#.', '.#.', '.#.'],
    8: ['###', '#.#', '###', '#.#', '###'],
};

/** A map of 40 dark rows of 112 dots, which a test draws its expectation into */
export function blankMap(): string[][] {
    const map: string[][] = [];
    for (let y = 0; y < MAP_HEIGHT; y++) {
        map.push('.'.repeat(MAP_WIDTH).split(''));
    }
    return map;
}

/** Lights the `#` of a picture, its top-left at (left, top); what falls off the map is not drawn */
export function stamp(map: string[][], left: number, top: number, picture: readonly string[]): void {
    picture.forEach((row, dy) => {
        for (let dx = 0; dx < row.length; dx++) {
            const x = left + dx;
            const y = top + dy;
            if (row[dx] === '#' && x >= 0 && x < MAP_WIDTH && y >= 0 && y < MAP_HEIGHT) {
                map[y][x] = '#';
            }
        }
    });
}

/** Lights a picture of an odd size centered on the pixel (x, y) */
export function center(map: string[][], x: number, y: number, picture: readonly string[]): void {
    stamp(map, x - Math.floor(picture[0].length / 2), y - Math.floor(picture.length / 2), picture);
}

/**
 * Lights a label: its first lit column at `left`, its five rows from `top`
 * @throws Error for a character the test has no picture of
 */
export function label(map: string[][], left: number, top: number, text: string): void {
    let x = left;
    for (const ch of text) {
        const picture = LETTERS[ch];
        if (picture === undefined) {
            throw new Error(`label: no picture of "${ch}"`);
        }
        stamp(map, x, top, picture);
        x += picture[0].length + 1;
    }
}

/** Lights the pixels of a column from row `from` to row `to`, both included */
export function column(map: string[][], x: number, from: number, to: number): void {
    for (let y = from; y <= to; y++) {
        map[y][x] = '#';
    }
}

/** The map as rows, to compare with mapRows() */
export function rowsOf(map: string[][]): string[] {
    return map.map(row => row.join(''));
}

/** The box of the lit pixels of a part of the map, its edges included; null when none is lit */
export interface LitBox {
    left: number;
    top: number;
    right: number;
    bottom: number;
}

/**
 * The box of the lit pixels of the map that `outside` does not leave out
 * @param rows mapRows()
 * @param outside true for a pixel that does not count
 */
export function litBox(rows: readonly string[], outside: (x: number, y: number) => boolean): LitBox | null {
    let box: LitBox | null = null;
    rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
            if (row[x] !== '#' || outside(x, y)) {
                continue;
            }
            if (box === null) {
                box = {left: x, top: y, right: x, bottom: y};
            } else {
                box.left = Math.min(box.left, x);
                box.right = Math.max(box.right, x);
                box.top = Math.min(box.top, y);
                box.bottom = Math.max(box.bottom, y);
            }
        }
    });
    return box;
}

/** The pixels of a part of the map, rows `top` to `bottom` and columns `left` to `right`, both included, as rows */
export function part(rows: readonly string[], left: number, top: number, right: number, bottom: number): string[] {
    return rows.slice(top, bottom + 1).map(row => row.substring(left, right + 1));
}
