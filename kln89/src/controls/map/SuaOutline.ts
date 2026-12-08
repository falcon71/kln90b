import {MapProjection} from "@microsoft/msfs-sdk";
import {AirspaceArea} from "@klncore/data/navdata/AirspaceAreas";
import {BoundaryUtils} from "@klncore/data/navdata/BoundaryUtils";
import {PixelGrid} from "@klncore/map/PixelGrid";
import {MapPixelContext} from "@klncore/map/MapDrawContext";

// Reused by every outline: a redraw allocates nothing once they have grown to the largest area
let xs = new Float64Array(256);
let ys = new Float64Array(256);
const projected = new Float64Array(2);
const crossings: number[] = [];
const byValue = (a: number, b: number) => a - b;

/**
 * Plots the outline of an airspace area on NAV 4's map: one solid line of pixels around the whole area, and none between
 * its sectors (KLN 89 3-44: Class B, Class C, CTA and TMA show only their outer lateral boundary; the solid line is a call
 * of the design of session 12, section 8.4, as the trainer's data base has no SUA). Every sector is filled into the
 * mask, and the mask's pixels that have a dark neighbor above, below, left or right inside the map are plotted: the
 * borders between two sectors lie inside the mask, and the map's edges draw nothing. An area of one boundary is drawn the
 * same way.
 *
 * The geometry is the sectors' boundaries at their finest level of detail, arcs cut into chords (the core's
 * BoundaryUtils.rings, cached per boundary); a pixel is filled when its center lies inside, by the even-odd rule over all
 * rings of the sector.
 * @param ctx the map, which the outline is plotted into
 * @param area the area
 * @param projection the map's projection
 * @param mask a grid of the map's size, which this overwrites
 */
export function plotAreaOutline(ctx: MapPixelContext, area: AirspaceArea, projection: MapProjection, mask: PixelGrid): void {
    mask.reset();
    for (const sector of area.sectors) {
        fillRings(BoundaryUtils.rings(sector), projection, mask);
    }
    const width = mask.width;
    const height = mask.height;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (mask.isLit(x, y) && (
                (x > 0 && !mask.isLit(x - 1, y)) || (x < width - 1 && !mask.isLit(x + 1, y)) ||
                (y > 0 && !mask.isLit(x, y - 1)) || (y < height - 1 && !mask.isLit(x, y + 1)))) {
                ctx.grid.plot(x, y);
            }
        }
    }
}

/** Fills the pixels whose centers lie inside the rings, by the even-odd rule, into the mask */
function fillRings(rings: readonly (readonly { lat: number, lon: number }[])[], projection: MapProjection, mask: PixelGrid): void {
    let count = 0;
    for (const ring of rings) {
        count += ring.length;
    }
    if (count > xs.length) {
        xs = new Float64Array(count * 2);
        ys = new Float64Array(count * 2);
    }
    let i = 0;
    for (const ring of rings) {
        for (const point of ring) {
            projection.project(point, projected);
            xs[i] = projected[0];
            ys[i] = projected[1];
            i++;
        }
    }

    for (let y = 0; y < mask.height; y++) {
        crossings.length = 0;
        let start = 0;
        for (let r = 0; r < rings.length; r++) {
            const length = rings[r].length;
            //A ring is closed: its last point is its first
            for (let a = start; a < start + length - 1; a++) {
                const y0 = ys[a];
                const y1 = ys[a + 1];
                if ((y0 <= y) !== (y1 <= y)) {
                    crossings.push(xs[a] + (y - y0) * (xs[a + 1] - xs[a]) / (y1 - y0));
                }
            }
            start += length;
        }
        crossings.sort(byValue);
        for (let k = 0; k + 1 < crossings.length; k += 2) {
            const from = Math.max(0, Math.ceil(crossings[k]));
            const to = Math.min(mask.width - 1, Math.floor(crossings[k + 1]));
            for (let x = from; x <= to; x++) {
                mask.plot(x, y);
            }
        }
    }
}
