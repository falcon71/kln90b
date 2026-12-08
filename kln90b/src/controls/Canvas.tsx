import {NO_CHILDREN, UiElement} from "../pages/Page";
import {CHAR_HEIGHT, CHAR_HEIGHT_MAP, CHAR_WIDTH, ZOOM_FACTOR} from "../data/Constants";
import {
    FSComponent,
    GeoCircle,
    GeoCircleResampler,
    GeoCircleResamplerVector,
    GeoPoint,
    GeoPointInterface,
    LatLonInterface,
    MapProjection,
    NodeReference,
    UnitType,
    VNode,
} from "@microsoft/msfs-sdk";
import {Degrees, Latitude, Longitude, NauticalMiles} from "@klncore/data/Units";
import {PixelGrid} from "./map/PixelGrid";
import {MapGlyphs} from "./map/MapGlyphs";
import {awayFromReference, LitBox} from "./map/LabelPlacement";
import MAP_GLYPH_TABLE from "../../font/map.glyphs";


const ARROWLENGTH = 5; //The length of the arms of the arrow in pixels
const DASH_LENGTH = 3;
const SHORTEN_LENGTH = 4; //Gap between flightplan lines and the icons

/** The color of a lit pixel of the maps, the green of the display ($green in KLN90B.scss) */
const LIT_COLOR = "#00D109";

/**
 * The pictures of the map's symbols and labels, from font/map.glyphs, parsed once when the instrument loads. A label's
 * characters use all 7 rows of their pictures. The evidence word is the one of tools/font/font.mts (EVIDENCE).
 */
export const KLN90B_MAP_GLYPHS = new MapGlyphs(MAP_GLYPH_TABLE, {
    labelTop: 0,
    labelHeight: CHAR_HEIGHT_MAP,
    pictureRows: CHAR_HEIGHT_MAP,
    evidence: ['font'],
});

/**
 * For the tests: the grid each map canvas was drawn from last, by canvas element (test/harness/render/canvas.ts,
 * mapRows). It holds a grid only while its canvas exists.
 */
export const MAP_GRIDS = new WeakMap<HTMLCanvasElement, PixelGrid>();

/**
 * The canvas works with x and y coordinates in pixels, but we use it in a map drawing context, where the coordinate
 * systems uses latitude and longitude and maybe even rotation. This wrapper class takes care of the conversion between both systems.
 */
export class CoordinateCanvasDrawContext {
    private start = new Float64Array(2);
    private end = new Float64Array(2);
    private readonly circle = GeoCircle.createGreatCircle(this.start, this.end);

    private readonly lineResampler: GeoCircleResampler = new GeoCircleResampler(UnitType.NMILE.convertTo(10, UnitType.GA_RADIAN), 0.25, 8); //Only great circles here, does not need to be that accurate
    private readonly arcResampler: GeoCircleResampler;

    private readonly resamplerHandler: ResamplerHandler;

    /** The pixel the labels face away from; the middle pixel of the map until setLabelReference */
    private labelRefX: number;
    private labelRefY: number;


    public constructor(private readonly ctx: CanvasDrawContext, private readonly projection: MapProjection) {
        this.resamplerHandler = new ResamplerHandler(ctx);

        const arcResampleDistance = projection.getRange() / 20; //Eyeballed this until it looked "nice"
        this.arcResampler = new GeoCircleResampler(arcResampleDistance, 0.25, 8);
        this.labelRefX = Math.floor(ctx.width / 2);
        this.labelRefY = Math.floor(ctx.height / 2);
    }


    /**
     * Draws a simple line
     * @param from
     * @param to
     */
    public drawLine(from: LatLonInterface, to: LatLonInterface) {
        if (GeoPoint.equals(from, to)) {
            return;
        }

        this.projection.project(from, this.start);
        this.projection.project(to, this.end);
        if (!this.resamplerHandler.isLineVisible(Math.round(this.start[0]), Math.round(this.start[1]), Math.round(this.end[0]), Math.round(this.end[1]))) {
            return;
        }

        this.circle.setAsGreatCircle(from, to);
        this.resamplerHandler.initDraw(this.start, this.end, false, 0);
        this.lineResampler.resample(this.projection.getGeoProjection(), this.circle, from, to, this.resamplerHandler.handle.bind(this.resamplerHandler));
    }

    /**
     * Draws a line for a flightplanleg. The line will be shortened
     * @param from
     * @param to
     */
    public drawFlightplanLine(from: LatLonInterface, to: LatLonInterface) {
        if (GeoPoint.equals(from, to)) {
            return;
        }

        this.projection.project(from, this.start);
        this.projection.project(to, this.end);
        if (!this.resamplerHandler.isLineVisible(Math.round(this.start[0]), Math.round(this.start[1]), Math.round(this.end[0]), Math.round(this.end[1]))) {
            return;
        }

        this.circle.setAsGreatCircle(from, to);

        this.resamplerHandler.initDraw(this.start, this.end, false, SHORTEN_LENGTH);
        this.lineResampler.resample(this.projection.getGeoProjection(), this.circle, from, to, this.resamplerHandler.handle.bind(this.resamplerHandler));
    }

    /**
     * Draws an arrow for a flightplanleg. The arrow will be shortened
     * @param from
     * @param to
     */
    public drawFlightplanArrow(from: LatLonInterface, to: LatLonInterface) {
        if (GeoPoint.equals(from, to)) {
            return;
        }

        this.projection.project(from, this.start);
        this.projection.project(to, this.end);
        if (!this.resamplerHandler.isLineVisible(Math.round(this.start[0]), Math.round(this.start[1]), Math.round(this.end[0]), Math.round(this.end[1]))) {
            return;
        }

        this.circle.setAsGreatCircle(from, to);

        this.resamplerHandler.initDraw(this.start, this.end, false, SHORTEN_LENGTH);
        this.lineResampler.resample(this.projection.getGeoProjection(), this.circle, from, to, this.resamplerHandler.handle.bind(this.resamplerHandler));
        this.resamplerHandler.drawArrow();
    }

    public drawArc(circle: GeoCircle, from: LatLonInterface, to: LatLonInterface, dashed: boolean = false) {
        if (GeoPoint.equals(from, to)) {
            return;
        }

        this.projection.project(from, this.start);
        this.projection.project(to, this.end);

        this.resamplerHandler.initDraw(this.start, this.end, dashed, SHORTEN_LENGTH);
        this.arcResampler.resample(this.projection.getGeoProjection(), circle, from, to, this.resamplerHandler.handle.bind(this.resamplerHandler));

    }

    public drawArcWithArrow(circle: GeoCircle, from: LatLonInterface, to: LatLonInterface) {
        if (GeoPoint.equals(from, to)) {
            return;
        }

        this.projection.project(from, this.start);
        this.projection.project(to, this.end);

        this.resamplerHandler.initDraw(this.start, this.end, false, SHORTEN_LENGTH);
        this.arcResampler.resample(this.projection.getGeoProjection(), circle, from, to, this.resamplerHandler.handle.bind(this.resamplerHandler));
        this.resamplerHandler.drawArrow();
    }

    /**
     * The point the labels face away from (CanvasDrawContext.drawLabel): the aircraft on Super NAV 5. Until it is set,
     * the middle pixel of the map, which APT 3, a map without an aircraft, keeps (a call of the design of session 12,
     * 6.2)
     * @param coord
     */
    public setLabelReference(coord: LatLonInterface) {
        this.projection.project(coord, this.start);
        this.labelRefX = Math.round(this.start[0]);
        this.labelRefY = Math.round(this.start[1]);
    }

    /**
     * Draws a label beside its symbol, at the corner that faces away from the reference point (setLabelReference)
     * @param coord
     * @param text
     * @param symbol the symbol drawn at coord with drawIcon; null for a point without a symbol (a runway's end)
     */
    public drawLabel(coord: LatLonInterface, text: string, symbol: string | null = null) {
        this.projection.project(coord, this.start);
        this.ctx.drawLabel(Math.round(this.start[0]), Math.round(this.start[1]), text, this.labelRefX, this.labelRefY, symbol);
    }

    /**
     * Draws an icon with the center at the coordinates
     * @param coord
     * @param text
     */
    public drawIcon(coord: LatLonInterface, text: string) {
        this.projection.project(coord, this.start);
        this.ctx.drawIcon(Math.round(this.start[0]), Math.round(this.start[1]), text);
    }

    /** The page has drawn the whole map: the canvas is painted from it, if it changed */
    public fill() {
        this.ctx.fill();
    }
}

/**
 * Draws a GC line after being process by the GeoCircleResampler
 */
class ResamplerHandler {

    private start: Int32Array = new Int32Array(2); //Start point of the whole GC line. Used when the line is shortened at the start and end
    private end: Int32Array = new Int32Array(2); //End point of the whole GC line. Used when the line is shortened at the start and end
    private dashed: boolean = false;
    private shorten: number = 0; //The KLN does not draw the flight plan lines right up to the waypoints, but leaves a few pixels of space

    private from: Int32Array | null = null; //The waypoint from the last section

    //Points that were last drawn, used to draw the arrow
    private lastDrawnFrom: Int32Array | null = null;
    private lastDrawnTo: Int32Array | null = null;

    constructor(private readonly ctx: CanvasDrawContext) {
    }

    public initDraw(start: Float64Array, end: Float64Array, dashed: boolean = false, shorten: number = 0): void {
        this.start.set([Math.round(start[0]), Math.round(start[1])]);
        this.end.set([Math.round(end[0]), Math.round(end[1])]);
        this.dashed = dashed;
        this.shorten = shorten;
        this.from = null;
        this.lastDrawnFrom = null;
        this.lastDrawnTo = null;
    }

    public handle(vector: Readonly<GeoCircleResamplerVector>): void {
        const from = this.from;
        const to = new Int32Array([Math.round(vector.projected[0]), Math.round(vector.projected[1])]);
        if (from === null || from == to) {
            this.from = to;
            return;
        }

        if (!this.isLineVisible(from[0], from[1], to[0], to[1])) {
            this.lastDrawnFrom = from; //We pretend we have drawn it, because the arrow would otherwise always be at the edge of the screen
            this.lastDrawnTo = to;
            this.from = to;
            return;
        }

        if (this.shorten == 0) {
            //The easy part, draw the line as it is
            this.drawLine(from, to);
            this.from = to;
            return;
        }

        //Now it gets hairy, we need to check if we need to shorten this line

        if (Math.abs(this.end[0] - this.start[0]) <= 2 * this.shorten && Math.abs(this.end[1] - this.start[1]) <= 2 * this.shorten) {
            this.from = to;
            return; //Line too short, we can't see anything. Also sanity check
        }

        const dx = to[0] - from[0];
        const dy = to[1] - from[1];

        //We only need to check one direction since we know dx and dy
        const startFromXDiff = (from[0] - this.start[0]) * Math.sign(dx);
        const startToXDiff = (to[0] - this.start[0]) * Math.sign(dx);

        const startFromYDiff = (from[1] - this.start[1]) * Math.sign(dy);
        const startToYDiff = (to[1] - this.start[1]) * Math.sign(dy);

        const endFromXDiff = (this.end[0] - from[0]) * Math.sign(dx);
        const endToXDiff = (this.end[0] - to[0]) * Math.sign(dx);

        const endFromYDiff = (this.end[1] - from[1]) * Math.sign(dy);
        const endToYDiff = (this.end[1] - to[1]) * Math.sign(dy);

        let shortenedFrom = from;
        let shortenedTo = to;

        if ((startToXDiff <= this.shorten && startToYDiff <= this.shorten) || (endFromXDiff <= this.shorten && endFromYDiff <= this.shorten)) {
            //Do nothing, whole segment in the no fly zone
            this.from = to;
            return;
        } else {
            //check start
            if (startFromXDiff > this.shorten || startFromYDiff > this.shorten) {
                //ok, draw like this
            } else {
                //Shorten start
                if (Math.abs(dx) > Math.abs(dy)) {
                    //X is more critical
                    const newX = this.start[0] + this.shorten * Math.sign(dx);
                    const newY = from[1] + dy * (newX - from[0]) / dx;

                    shortenedFrom = new Int32Array([newX, newY]);
                } else {
                    //Y is more critical
                    const newY = this.start[1] + this.shorten * Math.sign(dy);
                    const newX = from[0] + dx * (newY - from[1]) / dy;

                    shortenedFrom = new Int32Array([newX, newY]);
                }
            }

            //check end
            if (endToXDiff > this.shorten || endToYDiff > this.shorten) {
                //ok, draw like this
            } else {
                //We are near the end, shorten the end point and add it
                if (Math.abs(dx) > Math.abs(dy)) {
                    //X is more critical
                    const newX = this.end[0] - this.shorten * Math.sign(dx);
                    const newY = from[1] + dy * (newX - from[0]) / dx;

                    shortenedTo = new Int32Array([newX, newY]);
                } else {
                    //Y is more critical
                    const newY = this.end[1] - this.shorten * Math.sign(dy);
                    const newX = from[0] + dx * (newY - from[1]) / dy;

                    shortenedTo = new Int32Array([newX, newY]);
                }
            }
        }

        this.drawLine(shortenedFrom, shortenedTo);
        this.from = to;
    };

    public drawArrow() {
        if (this.lastDrawnFrom === null || this.lastDrawnTo === null) {
            return;
        }
        this.ctx.drawArrow(this.lastDrawnFrom[0], this.lastDrawnFrom[1], this.lastDrawnTo[0], this.lastDrawnTo[1]);
    }

    public isLineVisible(x0: number, y0: number, x1: number, y1: number): boolean {
        return (x0 >= 0 || x1 >= 0) &&
            (x0 <= this.ctx.width || x1 <= this.ctx.width) &&
            (y0 >= 0 || y1 >= 0) &&
            (y0 <= this.ctx.height || y1 <= this.ctx.height);
    }

    private drawLine(from: Int32Array, to: Int32Array) {
        this.ctx.drawLine(from[0], from[1], to[0], to[1], this.dashed);
        this.lastDrawnFrom = from;
        this.lastDrawnTo = to;
    }

}

/**
 * The maps' pixels: lines, arrows, symbols and labels are plotted into a grid of lit pixels (#577), and the canvas is
 * painted from it. Coordinates are map pixels, ZOOM_FACTOR canvas pixels each.
 *
 * What is drawn later cuts what was drawn before: a symbol darkens its lit pixels grown by one pixel in all eight
 * directions, so that a dark ring follows its shape, and a label darkens its box grown by one pixel. The real units have
 * this one-pixel dark outline around the symbols and labels of their maps (the KLN 89 trainer, 2026-12-08,
 * report-session-12-nav4.md, sections 3 and 4). So the pages draw all lines first, then the symbols and labels, the
 * aircraft last (the design of session 12, 6.2).
 */
export class CanvasDrawContext {

    private dash: number = 0;
    /** The grid the canvas was painted from last */
    private readonly painted: PixelGrid;
    private readonly symbolBox: LitBox = {left: 0, top: 0, right: 0, bottom: 0};
    private readonly labelPlace: [number, number] = [0, 0];

    /**
     * @param grid the grid the map is plotted into
     * @param glyphs the pictures of the map's symbols and labels
     * @param onFill called when the page has drawn the whole map (fill)
     */
    constructor(public readonly grid: PixelGrid, private readonly glyphs: MapGlyphs = KLN90B_MAP_GLYPHS,
                private readonly onFill: () => void = () => {
                }) {
        this.painted = new PixelGrid(grid.width, grid.height);
    }

    public get width(): number {
        return this.grid.width;
    }

    public get height(): number {
        return this.grid.height;
    }

    /** Starts a new map: all dark, nothing occupied */
    public reset(): void {
        this.grid.reset();
        this.dash = 0;
    }

    /**
     * Before you start cursing, listen:
     * The normal drawline function is antialiased and way too pretty for the KLN90B.
     * Things I tried to get rid of antialiasing:
     * - Setting image-rendering: pixelated; in the css and trying different sizes together with ctx.scale (No Effect).
     * - Drawing to a smaller buffer canvas and copying it scaled up with ctx.imageSmoothingEnabled = false; (Creates huge round blobs).
     * Since the KLN Display has very few pixels, and we only need to render simple lines, I'm willing to draw them manually.
     *
     * https://en.wikipedia.org/wiki/Bresenham%27s_line_algorithm
     * @param x0
     * @param y0
     * @param x1
     * @param y1
     * @param dash If true, the line will be dashed. Only works when all dashed calles are consecutively
     */
    public drawLine(x0: number, y0: number, x1: number, y1: number, dash: boolean = false) {
        if (Math.abs(y1 - y0) < Math.abs(x1 - x0)) {
            if (x0 > x1) {
                this.plotLineLow(x1, y1, x0, y0, dash);
            } else {
                this.plotLineLow(x0, y0, x1, y1, dash);
            }
        } else {
            if (y0 > y1) {
                this.plotLineHigh(x1, y1, x0, y0, dash)

            } else {
                this.plotLineHigh(x0, y0, x1, y1, dash)
            }
        }
    }

    /**
     * Draws only the arrow head, you will still need to call drawLine
     * @param x0
     * @param y0
     * @param x1
     * @param y1
     */
    public drawArrow(x0: number, y0: number, x1: number, y1: number) {
        //Calculate the angle of the line when viewed as a right triangle
        const a = x0 - x1;
        const b = y0 - y1;
        const beta = Math.atan2(a, b);

        //Now we create two new right triangles with a 45° offset
        const newA = ARROWLENGTH * Math.cos(beta + (225 * Avionics.Utils.DEG2RAD));
        const newB = ARROWLENGTH * Math.cos(beta + (135 * Avionics.Utils.DEG2RAD));

        const roundedA = Math.round(newA);
        const roundedB = Math.round(newB);

        this.drawLine(x1, y1, x1 + roundedA, y1 - roundedB);
        this.drawLine(x1, y1, x1 - roundedB, y1 - roundedA);

    }

    /**
     * Draws the label of a symbol, or of a point without a symbol, at the corner that faces away from the reference
     * point, as the KLN 89 trainer shows (awayFromReference). The label darkens its lit box grown by one pixel, so that
     * it cuts what was drawn before, and occupies that box.
     * @param x the column of the symbol's center
     * @param y the row of the symbol's center
     * @param text the label
     * @param refX the column of the reference point: the aircraft, or the middle of a map without one
     * @param refY the row of the reference point
     * @param symbol the symbol drawn at (x, y) with drawIcon, whose lit pixels the label keeps its distance to; null
     *        for a point without a symbol, which is then a box of one pixel (a call of the design of session 12)
     */
    public drawLabel(x: number, y: number, text: string, refX: number, refY: number, symbol: string | null = null) {
        const box = this.symbolBox;
        if (symbol === null) {
            box.left = box.right = x;
            box.top = box.bottom = y;
        } else {
            this.symbolLitBox(x, y, symbol, box);
        }

        //The lit columns of the label, counted from the origin of its first character
        let first = -1;
        let last = -1;
        let advance = 0;
        for (let i = 0; i < text.length; i++) {
            const glyph = this.glyphs.glyph(text[i]);
            const origin = Math.floor(advance);
            if (glyph.labelLitLeft !== -1) {
                if (first === -1) {
                    first = origin + glyph.labelLitLeft;
                }
                last = Math.max(last, origin + glyph.labelLitRight);
            }
            advance += glyph.width;
        }
        if (first === -1) {
            return;
        }

        const w = last - first + 1;
        const h = this.glyphs.labelHeight;
        const place = awayFromReference(x, y, box, w, h, refX, refY, this.grid, this.labelPlace);
        const left = place[0];
        const top = place[1];

        for (let yy = top - 1; yy <= top + h; yy++) {
            for (let xx = left - 1; xx <= left + w; xx++) {
                this.grid.darken(xx, yy);
            }
        }
        this.stamp(text, left - first, top - this.glyphs.labelTop, this.glyphs.labelTop, h, false);
        this.grid.occupy(left - 1, top - 1, w + 2, h + 2);
    }

    /**
     * Draws a symbol of one or more map glyphs centered on a point: it darkens its lit pixels grown by one pixel in all
     * eight directions, so that a dark ring follows its shape, plots them, and occupies their bounding box. The ring is
     * not occupied.
     * @param centerX
     * @param centerY
     * @param text
     */
    public drawIcon(centerX: number, centerY: number, text: string) {
        const left = this.symbolLeft(centerX, text);
        const top = this.symbolTop(centerY);
        this.stamp(text, left, top, 0, this.glyphs.pictureRows, true);
        this.stamp(text, left, top, 0, this.glyphs.pictureRows, false);
        const box = this.symbolLitBox(centerX, centerY, text, this.symbolBox);
        if (box.left <= box.right) {
            this.grid.occupy(box.left, box.top, box.right - box.left + 1, box.bottom - box.top + 1);
        }
    }

    /** The page has drawn the whole map */
    public fill() {
        this.onFill();
    }

    /**
     * Paints the grid onto the canvas, only when it differs from the grid painted last: an idle map costs neither the
     * painting nor the glow filter (the design of session 12, 6.3). Each lit pixel is a square of ZOOM_FACTOR canvas
     * pixels.
     * @param canvas
     * @returns whether it painted
     */
    public paint(canvas: CanvasRenderingContext2D): boolean {
        if (this.grid.sameAs(this.painted)) {
            return false;
        }
        canvas.clearRect(0, 0, this.width * ZOOM_FACTOR, this.height * ZOOM_FACTOR);
        canvas.fillStyle = LIT_COLOR;
        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                if (this.grid.isLit(x, y)) {
                    canvas.fillRect(x * ZOOM_FACTOR, y * ZOOM_FACTOR, ZOOM_FACTOR, ZOOM_FACTOR);
                }
            }
        }
        this.painted.copyFrom(this.grid);
        return true;
    }

    /**
     * The first column of a symbol's pictures. A glyph fills columns 0 to 4 of its picture; the sixth is the spacing to
     * the next one and is left out of the centering (#446). The NDB ( is 4 pixels wide and the aircraft # 4 pixels
     * high, so those two cannot sit exactly on the center
     */
    private symbolLeft(centerX: number, text: string): number {
        return Math.floor(centerX - this.glyphs.textWidth(text) / 2) + 1;
    }

    /** The first row of a symbol's pictures: their middle row goes on the center, so that they stay on whole pixels */
    private symbolTop(centerY: number): number {
        return centerY - Math.floor(this.glyphs.pictureRows / 2);
    }

    /** The box of the lit pixels of a symbol drawn at (centerX, centerY); left > right when it has none */
    private symbolLitBox(centerX: number, centerY: number, text: string, box: LitBox): LitBox {
        const left = this.symbolLeft(centerX, text);
        const top = this.symbolTop(centerY);
        box.left = Number.MAX_SAFE_INTEGER;
        box.right = Number.MIN_SAFE_INTEGER;
        box.top = Number.MAX_SAFE_INTEGER;
        box.bottom = Number.MIN_SAFE_INTEGER;
        let advance = 0;
        for (let i = 0; i < text.length; i++) {
            const glyph = this.glyphs.glyph(text[i]);
            const origin = left + Math.floor(advance);
            if (glyph.litLeft !== -1) {
                box.left = Math.min(box.left, origin + glyph.litLeft);
                box.right = Math.max(box.right, origin + glyph.litRight);
                box.top = Math.min(box.top, top + glyph.litTop);
                box.bottom = Math.max(box.bottom, top + glyph.litBottom);
            }
            advance += glyph.width;
        }
        return box;
    }

    /**
     * Plots the lit pixels of the rows [fromRow, fromRow + rowCount) of a text's pictures, the first picture's top-left
     * at (left, top), or, with ring, darkens them grown by one pixel in all eight directions
     */
    private stamp(text: string, left: number, top: number, fromRow: number, rowCount: number, ring: boolean): void {
        let advance = 0;
        for (let i = 0; i < text.length; i++) {
            const glyph = this.glyphs.glyph(text[i]);
            const origin = left + Math.floor(advance);
            for (let row = fromRow; row < fromRow + rowCount; row++) {
                const pixels = glyph.rows[row];
                for (let column = 0; column < pixels.length; column++) {
                    if (pixels[column] !== '#') {
                        continue;
                    }
                    const x = origin + column;
                    const y = top + row;
                    if (ring) {
                        for (let dy = -1; dy <= 1; dy++) {
                            for (let dx = -1; dx <= 1; dx++) {
                                this.grid.darken(x + dx, y + dy);
                            }
                        }
                    } else {
                        this.grid.plot(x, y);
                    }
                }
            }
            advance += glyph.width;
        }
    }

    /**
     * The pixels left of the map are skipped rather than walked, and the walk ends at its right edge: a line to a point
     * far off the map costs no more than one across it. The skip puts the walk where the step-by-step walk would be:
     * after k steps the walk has stepped floor((2 dy k + dx - 1) / (2 dx)) rows.
     */
    private plotLineLow(x0: number, y0: number, x1: number, y1: number, dash: boolean) {
        const dx = x1 - x0;
        let dy = y1 - y0;
        let yi = 1;
        if (dy < 0) {
            yi = -1;
            dy = -dy;
        }
        let D = (2 * dy) - dx;
        let y = y0;
        let x = x0;

        if (x0 < 0 && dx > 0) {
            const skip = Math.min(-x0, dx);
            const steps = Math.floor((2 * dy * skip + dx - 1) / (2 * dx));
            x = x0 + skip;
            y = y0 + yi * steps;
            D = 2 * dy * (skip + 1) - dx - 2 * dx * steps;
            if (dash) {
                this.dash = (this.dash + skip) % (DASH_LENGTH * 2);
            }
        }

        for (; x < x1 && x < this.width; x++) {
            if (dash) {
                this.dash = (this.dash + 1) % (DASH_LENGTH * 2);
                if (this.dash <= DASH_LENGTH) {
                    this.grid.plot(x, y);
                }
            } else {
                this.grid.plot(x, y);
            }
            if (D > 0) {
                y = y + yi;
                D = D + (2 * (dy - dx));
            } else {
                D = D + 2 * dy;
            }
        }
        if (dash && x < x1) {
            //The dashes of the next dashed line go on as if the walk had gone to the end
            this.dash = (this.dash + x1 - x) % (DASH_LENGTH * 2);
        }
    }

    /** As plotLineLow, with the rows above the map skipped and the walk ending at its bottom edge */
    private plotLineHigh(x0: number, y0: number, x1: number, y1: number, dash: boolean) {
        let dx = x1 - x0;
        const dy = y1 - y0;
        let xi = 1;
        if (dx < 0) {
            xi = -1;
            dx = -dx;
        }
        let D = (2 * dx) - dy;
        let x = x0;
        let y = y0;

        if (y0 < 0 && dy > 0) {
            const skip = Math.min(-y0, dy);
            const steps = Math.floor((2 * dx * skip + dy - 1) / (2 * dy));
            y = y0 + skip;
            x = x0 + xi * steps;
            D = 2 * dx * (skip + 1) - dy - 2 * dy * steps;
            if (dash) {
                this.dash = (this.dash + skip) % (DASH_LENGTH * 2);
            }
        }

        for (; y < y1 && y < this.height; y++) {
            if (dash) {
                this.dash = (this.dash + 1) % (DASH_LENGTH * 2);
                if (this.dash <= DASH_LENGTH) {
                    this.grid.plot(x, y);
                }
            } else {
                this.grid.plot(x, y);
            }
            if (D > 0) {
                x = x + xi;
                D = D + (2 * (dx - dy));
            } else {
                D = D + 2 * dx;
            }
        }
        if (dash && y < y1) {
            this.dash = (this.dash + y1 - y) % (DASH_LENGTH * 2);
        }
    }

}

export enum CanvasSize {
    HALFPAGE,
    FULLPAGE
}

export class Canvas implements UiElement {

    readonly children = NO_CHILDREN;

    protected readonly ref: NodeReference<HTMLCanvasElement> = FSComponent.createRef<HTMLCanvasElement>();

    private projection: MapProjection | undefined;
    private pixelContext: CanvasDrawContext | undefined;

    constructor(private readonly size: CanvasSize = CanvasSize.HALFPAGE) {
    }

    /**
     * The map will be centered at lat and lon with the given range
     * Used by NAV 5 north up
     * @param center
     * @param range
     */
    public getDrawingContextWithCenterRange(center: GeoPointInterface, range: NauticalMiles): CoordinateCanvasDrawContext {
        const ctx = this.getDrawingContext();

        //3-35 Range is aircraft to top of the screen
        this.projection!.set({
            target: center,
            targetProjectedOffset: this.wholePixelOffset(ctx, 0, 0),
            range: UnitType.NMILE.convertTo(range, UnitType.GA_RADIAN) * 2,
            rotation: 0,
        });


        return new CoordinateCanvasDrawContext(ctx, this.projection!);
    }

    /**
     * The center will offset be two thirds down the screen. Also applies the given range and rotation
     * Used by NAV 5 for everything except north up
     * @param center
     * @param range
     * @param rotation
     * @param offset How far the center point is down the screen
     */
    public getDrawingContextWithOffsetCenterRangeRotation(center: GeoPointInterface, range: NauticalMiles, rotation: Degrees, offset: number = 0.75): CoordinateCanvasDrawContext {
        const ctx = this.getDrawingContext();
        //3-35 Range is aircraft to top of the screen

        this.projection!.set({
            target: center,
            targetProjectedOffset: this.wholePixelOffset(ctx, 0, ctx.height * (1 - offset)),
            range: UnitType.NMILE.convertTo(range, UnitType.GA_RADIAN) / offset,
            rotation: -rotation * Avionics.Utils.DEG2RAD,
        });


        return new CoordinateCanvasDrawContext(ctx, this.projection!);
    }

    /**
     * The map will be drawn, so that all coordinates fit into the screen, together with a bit of padding for labels.
     * Used by APT 3
     * @param latMin
     * @param lonMin
     * @param latMax
     * @param lonMax
     * @param padding This factor expands the area to make space for labels around the map. A factor of two means, that only half of the screen will be drawn on.
     */
    public getDrawingContextWithBoundingBox(latMin: Latitude, lonMin: Longitude, latMax: Latitude, lonMax: Latitude, padding: number = 1.5): CoordinateCanvasDrawContext {
        const ctx = this.getDrawingContext();

        //If we want to do this exact, then we need to calculate the x range and the y range and take the larger one. This will do for now though
        const dist = new GeoPoint(latMin, lonMin).distance(new GeoPoint(latMax, lonMax));
        const latCenter = latMin + (latMax - latMin) / 2;
        const lonCenter = lonMin + (lonMax - lonMin) / 2;

        this.projection!.set({
            target: new GeoPoint(latCenter, lonCenter),
            range: dist * padding,
            rotation: 0,
        });

        return new CoordinateCanvasDrawContext(ctx, this.projection!);
    }

    public getWidth(): number {
        return this.ref.instance.width / ZOOM_FACTOR;
    }

    public getHeight(): number {
        return this.ref.instance.height / ZOOM_FACTOR;
    }

    /** Empties the map */
    public clear(): void {
        this.getPixelContext().reset();
        this.paint();
    }

    public render(): VNode {
        return (<canvas ref={this.ref} class={this.size === CanvasSize.FULLPAGE ? "canvas-fullpage" : "canvas-halfpage"}
                        width={(this.size === CanvasSize.FULLPAGE ? CHAR_WIDTH * 17 - 5 : CHAR_WIDTH * 11) * ZOOM_FACTOR}
                        height={CHAR_HEIGHT * (this.size === CanvasSize.FULLPAGE ? 7 : 6) * ZOOM_FACTOR}>ERROR</canvas>);
    }

    tick(blink: boolean): void {
    }

    /**
     * The offset of the target from the center of the map, rounded onto a whole pixel. The target could land on a half
     * pixel (the middle of an odd width, or three quarters down the 78 pixels of NAV 5), where the aircraft of a parked,
     * shaking airplane projects a hair to either side and is rounded one pixel back and forth (#431). It is rounded to the
     * nearest pixel and a half pixel toward the top left, which puts the aircraft of NAV 5 on column 49 of 99 and that of
     * Super NAV 5 north up on row 45 of 91: the middle pixels, with as many pixels on either side (#446).
     * @param ctx
     * @param offsetX
     * @param offsetY
     * @private
     */
    private wholePixelOffset(ctx: CanvasDrawContext, offsetX: number, offsetY: number): Float64Array {
        const offset = new Float64Array(2);
        offset[0] = Math.ceil(ctx.width / 2 + offsetX - 0.5) - ctx.width / 2;
        offset[1] = Math.ceil(ctx.height / 2 + offsetY - 0.5) - ctx.height / 2;
        return offset;
    }

    /**
     * Paints the canvas from the map's grid when the grid changed. happy-dom has no 2D context: the tests read the grid
     * (MAP_GRIDS) and nothing is painted
     */
    private paint(): void {
        const canvas = this.ref.instance.getContext("2d");
        if (canvas !== null) {
            this.getPixelContext().paint(canvas);
        }
    }

    /** The context the maps are plotted with, made once for the canvas with its grid, which every redraw reuses */
    private getPixelContext(): CanvasDrawContext {
        if (this.pixelContext === undefined) {
            const grid = new PixelGrid(this.getWidth(), this.getHeight());
            this.pixelContext = new CanvasDrawContext(grid, KLN90B_MAP_GLYPHS, () => this.paint());
            MAP_GRIDS.set(this.ref.instance, grid);
        }
        return this.pixelContext;
    }

    private getDrawingContext(): CanvasDrawContext {
        if (this.projection === undefined) {
            this.projection = new MapProjection(this.getWidth(), this.getHeight());
        }

        const ctx = this.getPixelContext();
        ctx.reset();
        return ctx;
    }

}
