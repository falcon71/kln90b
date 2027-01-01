import {MapProjection} from "@microsoft/msfs-sdk";
import {AirspaceArea} from "@klncore/data/navdata/AirspaceAreas";
import {BoundaryUtils} from "@klncore/data/navdata/BoundaryUtils";
import {PixelGrid} from "@klncore/map/PixelGrid";
import {MapPixelContext} from "@klncore/map/MapDrawContext";

// Reused by every outline: a redraw allocates nothing once they have grown to the largest area
let xs = new Float64Array(256);
let ys = new Float64Array(256);
const projected = new Float64Array(2);
/** How many edges of the sector being filled cross each row of the map, and where: ascending, from row * rowCapacity on */
let crossingCounts = new Int32Array(0);
let crossings = new Float64Array(0);
let rowCapacity = 16;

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

/**
 * Fills the pixels whose centers lie inside the rings, by the even-odd rule, into the mask. Each edge visits only the rows
 * it crosses, because an area can have thousands of edges that are short on the map (#699)
 */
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

    clearCrossings(mask.height);
    let start = 0;
    for (let r = 0; r < rings.length; r++) {
        const length = rings[r].length;
        //A ring is closed: its last point is its first
        for (let a = start; a < start + length - 1; a++) {
            const y0 = ys[a];
            const y1 = ys[a + 1];
            //The edge crosses a row from its upper end on to just before its lower one, so that two edges that meet on a row
            //cross it once together, or twice or never where the ring turns back there; a horizontal edge crosses none
            const last = Math.min(mask.height, Math.ceil(Math.max(y0, y1))) - 1;
            for (let y = Math.max(0, Math.ceil(Math.min(y0, y1))); y <= last; y++) {
                addCrossing(y, xs[a] + (y - y0) * (xs[a + 1] - xs[a]) / (y1 - y0));
            }
        }
        start += length;
    }

    for (let y = 0; y < mask.height; y++) {
        const first = y * rowCapacity;
        for (let k = first; k + 1 < first + crossingCounts[y]; k += 2) {
            const from = Math.max(0, Math.ceil(crossings[k]));
            const to = Math.min(mask.width - 1, Math.floor(crossings[k + 1]));
            for (let x = from; x <= to; x++) {
                mask.plot(x, y);
            }
        }
    }
}

/** No crossing on any of the rows */
function clearCrossings(rows: number): void {
    if (rows > crossingCounts.length) {
        crossingCounts = new Int32Array(rows);
        crossings = new Float64Array(rows * rowCapacity);
    }
    crossingCounts.fill(0);
}

/** Adds a crossing to its row, in ascending order: a row has few of them */
function addCrossing(row: number, x: number): void {
    if (crossingCounts[row] === rowCapacity) {
        doubleRowCapacity();
    }
    const first = row * rowCapacity;
    let i = first + crossingCounts[row]++;
    while (i > first && crossings[i - 1] > x) {
        crossings[i] = crossings[i - 1];
        i--;
    }
    crossings[i] = x;
}

function doubleRowCapacity(): void {
    const grown = new Float64Array(crossings.length * 2);
    for (let row = 0; row < crossingCounts.length; row++) {
        const first = row * rowCapacity;
        grown.set(crossings.subarray(first, first + crossingCounts[row]), first * 2);
    }
    crossings = grown;
    rowCapacity *= 2;
}
