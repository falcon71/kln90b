import {NO_CHILDREN, UiElement} from "../pages/Page";
import {CHAR_HEIGHT, CHAR_HEIGHT_MAP, CHAR_WIDTH, ZOOM_FACTOR} from "../data/Constants";
import {FSComponent, GeoPoint, GeoPointInterface, MapProjection, NodeReference, UnitType, VNode} from "@microsoft/msfs-sdk";
import {Degrees, Latitude, Longitude, NauticalMiles} from "@klncore/data/Units";
import {PixelGrid} from "@klncore/map/PixelGrid";
import {MapGlyphs} from "@klncore/map/MapGlyphs";
import {CoordinateMapDrawContext, MapPixelContext, MapPixelPainter} from "@klncore/map/MapDrawContext";
import MAP_GLYPH_TABLE from "../../font/map.glyphs";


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


/** Paints each lit pixel of a map as a square of zoom canvas pixels in one color */
export class BlockPainter implements MapPixelPainter {
    constructor(private readonly zoom: number, private readonly color: string) {
    }

    public paint(canvas: CanvasRenderingContext2D, grid: PixelGrid): void {
        const zoom = this.zoom;
        canvas.clearRect(0, 0, grid.width * zoom, grid.height * zoom);
        canvas.fillStyle = this.color;
        for (let y = 0; y < grid.height; y++) {
            for (let x = 0; x < grid.width; x++) {
                if (grid.isLit(x, y)) {
                    canvas.fillRect(x * zoom, y * zoom, zoom, zoom);
                }
            }
        }
    }
}

/** How far down the map the aircraft stands in every orientation but north up, as a part of the map's height */
export const AIRCRAFT_LOW_OFFSET = 0.75;

const KLN90B_PAINTER = new BlockPainter(ZOOM_FACTOR, LIT_COLOR);

export enum CanvasSize {
    HALFPAGE,
    FULLPAGE
}

export class Canvas implements UiElement {

    readonly children = NO_CHILDREN;

    protected readonly ref: NodeReference<HTMLCanvasElement> = FSComponent.createRef<HTMLCanvasElement>();

    private projection: MapProjection | undefined;
    private pixelContext: MapPixelContext | undefined;
    /** The canvas element painted last; a new element, rendered again, is painted though the grid did not change */
    private paintedCanvas: HTMLCanvasElement | null = null;

    constructor(private readonly size: CanvasSize = CanvasSize.HALFPAGE) {
    }

    /**
     * The map will be centered at lat and lon with the given range
     * Used by NAV 5 north up
     * @param center
     * @param range
     */
    public getDrawingContextWithCenterRange(center: GeoPointInterface, range: NauticalMiles): CoordinateMapDrawContext {
        const ctx = this.getDrawingContext();

        //3-35 Range is aircraft to top of the screen
        this.projection!.set({
            target: center,
            targetProjectedOffset: this.wholePixelOffset(ctx, 0, 0),
            range: UnitType.NMILE.convertTo(range, UnitType.GA_RADIAN) * 2,
            rotation: 0,
        });


        return new CoordinateMapDrawContext(ctx, this.projection!);
    }

    /**
     * The center will offset be two thirds down the screen. Also applies the given range and rotation
     * Used by NAV 5 for everything except north up
     * @param center
     * @param range
     * @param rotation
     * @param offset How far the center point is down the screen
     */
    public getDrawingContextWithOffsetCenterRangeRotation(center: GeoPointInterface, range: NauticalMiles, rotation: Degrees, offset: number = AIRCRAFT_LOW_OFFSET): CoordinateMapDrawContext {
        const ctx = this.getDrawingContext();
        //3-35 Range is aircraft to top of the screen

        this.projection!.set({
            target: center,
            targetProjectedOffset: this.wholePixelOffset(ctx, 0, ctx.height * (1 - offset)),
            range: UnitType.NMILE.convertTo(range, UnitType.GA_RADIAN) / offset,
            rotation: -rotation * Avionics.Utils.DEG2RAD,
        });


        return new CoordinateMapDrawContext(ctx, this.projection!);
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
    public getDrawingContextWithBoundingBox(latMin: Latitude, lonMin: Longitude, latMax: Latitude, lonMax: Latitude, padding: number = 1.5): CoordinateMapDrawContext {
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

        return new CoordinateMapDrawContext(ctx, this.projection!);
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
    private wholePixelOffset(ctx: MapPixelContext, offsetX: number, offsetY: number): Float64Array {
        const offset = new Float64Array(2);
        offset[0] = Math.ceil(ctx.width / 2 + offsetX - 0.5) - ctx.width / 2;
        offset[1] = Math.ceil(ctx.height / 2 + offsetY - 0.5) - ctx.height / 2;
        return offset;
    }

    /**
     * Paints the canvas from the map's grid when the grid changed, or when the canvas is a new element: a page rendered
     * again (after a page over it closed) renders a new canvas, which is painted though the grid did not change, as the
     * KLN 89's NAV 4 does. The page calls it in its redraw, so in a display tick. happy-dom has no 2D context: the tests
     * read the grid (MAP_GRIDS) and nothing is painted
     */
    private paint(): void {
        const element = this.ref.getOrDefault();
        if (element === null) {
            return;
        }
        const pixels = this.getPixelContext();
        MAP_GRIDS.set(element, pixels.grid);
        const canvas = element.getContext("2d");
        if (canvas === null) {
            return;
        }
        const painted = pixels.paint(canvas, KLN90B_PAINTER);
        if (!painted && element !== this.paintedCanvas) {
            KLN90B_PAINTER.paint(canvas, pixels.grid);
        }
        this.paintedCanvas = element;
    }

    /** The context the maps are plotted with, made once for the canvas with its grid, which every redraw reuses */
    private getPixelContext(): MapPixelContext {
        if (this.pixelContext === undefined) {
            const grid = new PixelGrid(this.getWidth(), this.getHeight());
            this.pixelContext = new MapPixelContext(grid, KLN90B_MAP_GLYPHS, {shorten: SHORTEN_LENGTH, onFill: () => this.paint()});
        }
        return this.pixelContext;
    }

    private getDrawingContext(): MapPixelContext {
        if (this.projection === undefined) {
            this.projection = new MapProjection(this.getWidth(), this.getHeight());
        }

        const ctx = this.getPixelContext();
        ctx.reset();
        return ctx;
    }

}
