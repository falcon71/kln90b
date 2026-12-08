import {PixelGrid} from "./PixelGrid";

/** A box of lit pixels, its edges inclusive */
export interface LitBox {
    left: number;
    top: number;
    right: number;
    bottom: number;
}

/**
 * Where a label goes beside its symbol, by the rule the KLN 89 trainer showed (2026-12-08, report-session-12-nav4.md,
 * F1, dumps L5 and L6). Both units place their labels so (the maintainer, 2026-12-08, the design of session 12, 6.2).
 *
 * The corner faces away from the reference point (the aircraft, or the center of a map without one): up when the
 * symbol's center row is at least one row above the reference's, down when it is level or below; right when the
 * symbol's center column is the reference's or right of it, left otherwise. The distances are counted on lit pixels:
 * on the right the label's first lit column is the symbol's rightmost lit column + 2, on the left its last lit column is
 * the symbol's leftmost lit column - 1; above, its bottom lit row is the symbol's top lit row - 2, below, its top lit row
 * the symbol's bottom lit row + 2 (L5, L6).
 *
 * A label darkens and occupies its lit box grown by one pixel. When that box on the chosen side is not free (it would
 * cut a label, a symbol or a line drawn before) and the box on the other side horizontally is, the label goes there
 * (F1: of two waypoints both wanting up-right, the later one went up-left); else it stays and cuts what is there.
 *
 * @param cx the symbol's center column
 * @param cy the symbol's center row
 * @param symbol the lit box of the symbol; a label without a symbol takes its point as a box of one pixel
 * @param w the width of the label's lit box
 * @param h the height of the label's lit box
 * @param refX the reference point's column
 * @param refY the reference point's row
 * @param grid what was drawn before the label
 * @param out receives the top-left of the label's lit box, [column, row], and is returned, so that a redraw allocates
 *        nothing per label
 */
export function awayFromReference(cx: number, cy: number, symbol: Readonly<LitBox>, w: number, h: number, refX: number,
                                  refY: number, grid: PixelGrid, out: [number, number]): [number, number] {
    const up = cy <= refY - 1;
    const right = cx >= refX;
    const rightX = symbol.right + 2;
    const leftX = symbol.left - w;
    const y = up ? symbol.top - 1 - h : symbol.bottom + 2;

    const x = right ? rightX : leftX;
    const other = right ? leftX : rightX;
    const flip = !grid.isFree(x - 1, y - 1, w + 2, h + 2) && grid.isFree(other - 1, y - 1, w + 2, h + 2);

    out[0] = flip ? other : x;
    out[1] = y;
    return out;
}
