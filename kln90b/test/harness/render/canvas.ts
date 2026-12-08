import {MAP_GRIDS} from '../../../src/controls/Canvas';

/**
 * The map of a canvas (NAV 5, Super NAV 5, APT 3) as rows of '#' (lit) and '.' (dark), one character per pixel of the
 * map: the grid the canvas was drawn from last (#577). happy-dom has no 2D canvas, so nothing is painted in the tests;
 * the grid is what the sim would paint, ZOOM_FACTOR canvas pixels per character.
 * @param el the canvas element of the map
 */
export function mapRows(el: HTMLCanvasElement | null): string[] {
    if (el === null) {
        throw new Error('mapRows: no canvas; is a map page shown?');
    }
    const grid = MAP_GRIDS.get(el);
    if (grid === undefined) {
        throw new Error('mapRows: the map of this canvas was never drawn');
    }
    return grid.rows();
}

/** mapRows as one text, a row per line ending in a line break: the form of a map's file snapshot */
export function mapText(el: HTMLCanvasElement | null): string {
    return mapRows(el).join('\n') + '\n';
}
