import {
    Facility, FSComponent, GeoCircle, GeoPoint, ICAO, IcaoValue, LatLonInterface, MapProjection, NodeReference, UnitType, VNode,
} from "@microsoft/msfs-sdk";
import {PixelGrid} from "@klncore/map/PixelGrid";
import {KLNFixType, KLNFlightplanLeg} from "@klncore/data/flightplan/Flightplan";
import {MapGlyphs} from "@klncore/map/MapGlyphs";
import {CoordinateMapDrawContext, MapPixelContext} from "@klncore/map/MapDrawContext";
import {PageProps} from "../../pages/Page";
import {aircraftPixel, isAircraftLow, NAV4_HEIGHT, NAV4_WIDTH, nav4Projection} from "../../data/Nav4Geometry";
import type {Nav4Orientation} from "../../settings/KLN89BUserSettings";
import {DOT_HEIGHT_PX, DOT_WIDTH_PX, PAGE_AREA_COLUMN} from "../../Screen";
import {DotPainter} from "./DotPainter";
import {plotAreaOutline} from "./SuaOutline";
import MAP_GLYPH_TABLE from "../../../font/map.glyphs";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";

/**
 * The pictures of the map's symbols and labels, from font/map.glyphs, parsed once when the instrument loads. A picture
 * is 9 rows high; a label's characters light rows 3 to 7. The evidence words are those of tools/font/glyphs.mts
 * (EVIDENCE), which the shipped code cannot import.
 */
export const KLN89_MAP_GLYPHS = new MapGlyphs(MAP_GLYPH_TABLE, {
    labelTop: 3,
    labelHeight: 5,
    pictureRows: 9,
    evidence: ['photo', 'trainer', 'guide'],
});

/** The symbols of map.glyphs */
const DIAMOND = '\u25C6';
const AIRPLANE = '\u2708';
const WAYPOINT = '\u25A0';
const VOR = '\u25A1';
const AIRPORT = '+';

/** SUA is drawn at ranges up to 160 NM (KLN 89 3-43) */
export const SUA_MAX_RANGE_NM = 160;

/**
 * Every pixel of the map lies within this many ranges of the aircraft (2.98 R to a corner with it in the middle, 2.2 R with it low),
 * so the OBS line reaches this far beyond the aircraft's distance from the active waypoint on each side
 */
const MAP_REACH_RANGES = 3;
/** The longest half of the OBS line, so that a line through a far waypoint never wraps the globe (a call) */
const MAX_OBS_HALF_NM = 3000;

/**
 * A box of the map that its text darkens, in map pixels: the column and the row of its top-left pixel, its width and
 * its height
 */
export type ClearBox = readonly [number, number, number, number];

/**
 * The box of the map under cells of the shifted grid of NAV 4's text: from the first cell to the last one, both
 * included, of one shifted row (the text rows start at dot rows 4, 13, 22 and 31; the KLN 89 trainer, 2026-12-08). The
 * scan field is shiftedCellsBox(17, 22, 3): map columns 70 to 111, dot rows 31 to 39 (the trainer, section 9)
 * @param firstCell a cell of the screen, 7 to 22
 * @param lastCell a cell of the screen, 7 to 22
 * @param row the shifted row, 0 to 3
 */
export function shiftedCellsBox(firstCell: number, lastCell: number, row: number): ClearBox {
    return [(firstCell - PAGE_AREA_COLUMN) * 7, 4 + 9 * row, (lastCell - firstCell + 1) * 7, 9];
}

/** What NAV 4 draws: its page's settings and state, which the page hands to the map at each redraw */
export interface Nav4MapState {
    /** The range in NM: the setting, or the range AUTO uses */
    range: number;
    orientation: Nav4Orientation;
    /** The layers of the menu */
    vor: boolean;
    apt: boolean;
    sua: boolean;
    /** Hides the VOR, airport and SUA layers (section 8.9) */
    declutter: boolean;
    /** The boxes of the map's text, darkened after everything is drawn */
    clearBoxes: readonly ClearBox[];
    /** Draws `ARC` after the boxes, at map columns 70 to 81 and dot rows 33 to 37 (Nav4Page, the radial beside it) */
    arcLabel: boolean;
}

/**
 * `ARC` in the map's label font, its lit dots at map columns 70 to 81 and dot rows 33 to 37, in the box of cells 17 and 18
 * of shifted row 3, which the page darkens (the KLN 89 trainer, 2026-12-11, report-session-19b.md, A5: `A` at dot columns
 * 119 to 121 and `R` at 123 to 126, rows 33 to 37; its `C` at 128 to 131 is one column wider than the label font's `C`
 * of three columns, which the trainer showed in session 12, so the label font's `C` is kept). The left column of the
 * pictures, which the `A` leaves dark
 */
const ARC_LABEL = 'ARC';
const ARC_LABEL_LEFT = 69;
const ARC_LABEL_TOP = 33;

/**
 * The true track that TK up turns the map by, while the unit has one: a fix and a groundspeed at which the receiver
 * gives a track, as NAV 1's `TK` (the KLN 89 trainer, 2026-12-08, F7: `TK ---` on NAV 1 at 1 and 2 kt, and the map at
 * 10 kt). NAV 1 also dashes its TK with nothing active; the map does not ask for an active waypoint (a call)
 */
export function trackTrue(props: PageProps): number | null {
    return props.gps.isValid() ? props.gps.getTrackTrueRespectingGroundspeed() : null;
}

/**
 * Whether the unit is in OBS mode with an active waypoint. OBS pressed with nothing active is the hidden OBS mode, in which
 * the map stays that of Leg mode (the KLN 89 trainer, 2027-01-01, #738)
 */
export function isObsCourseFlown(props: PageProps): boolean {
    return props.modeController.isObsModeActive() && props.memory.nav.activeWaypoint.getActiveWpt() !== null;
}

/**
 * The true direction that points up on the map: 0 north up; DTK up the desired track of the active leg or Direct To, or
 * the OBS course; TK up the true track; HDG up the heading made true. Null while the orientation has no direction, and
 * then there is no map at all: DTK up with nothing active, in OBS mode too, TK up without a track and HDG up without a
 * heading (#626: the program of the KLN 89 trainer, 2026-12-27; it has no heading input, so HDG was written into its
 * memory. A real KLN 89B shows the empty map at rest, its orientation not seen: the video "KLN-89B Approach
 * programming", 05:22)
 */
export function upTrue(props: PageProps, orientation: Nav4Orientation): number | null {
    switch (orientation) {
        case 'N':
            return 0;
        case 'DTK':
            return props.memory.nav.activeWaypoint.getActiveWpt() === null ? null : props.modeController.getDtkOrObsTrue();
        case 'TK':
            return trackTrue(props);
        case 'HDG':
            //Real unit: the heading input, magnetic (IM 2-68), made true at the present position (a call of design 14)
            return props.indicator.isHeadingAvailable() && props.indicator.headingGyro !== null
                ? props.magvar.magToTrue(props.indicator.headingGyro) : null;
    }
}

/**
 * Whether the map draws anything: not without a fix (a call of the design of session 12, 8.3) and not while the
 * orientation has no direction (upTrue). The page shows the text that belongs to the map's drawing, the radial of `ARC`,
 * by the same condition
 */
export function isMapDrawn(props: PageProps, orientation: Nav4Orientation): boolean {
    return props.gps.isValid() && upTrue(props, orientation) !== null;
}

/**
 * For the tests: the grid each NAV 4 canvas was drawn from last, by canvas element (test/harness/render/map.ts,
 * mapRows). It holds a grid only while its canvas exists.
 */
export const NAV4_MAP_GRIDS = new WeakMap<HTMLCanvasElement, PixelGrid>();

const PAINTER = new DotPainter();

/**
 * NAV 4's map context: the KLN 89's pictures are 9 rows high, each symbol where its row in the table puts it (the
 * diamond and the airplane in rows 3 to 7, the square, the box and the plus in rows 5 to 7), so a symbol is centered on
 * its point by its lit rows: the 3 by 3 square on rows cy - 1 to cy + 1 and the diamond on cy - 2 to cy + 2, as the
 * trainer shows them (report-session-12-nav4.md, sections 1 and 3)
 */
class Nav4PixelContext extends MapPixelContext {
    constructor(grid: PixelGrid, private readonly pictures: MapGlyphs) {
        super(grid, pictures, {shorten: 0});
    }

    /**
     * A text in the label font at a fixed place, without the placement and the dark box of a label: its lit dots only
     * @param left the left column of the first picture
     * @param top the row of the label's first lit row
     */
    public drawFixedLabel(left: number, top: number, text: string): void {
        const pictures = this.pictures;
        let origin = left;
        for (let i = 0; i < text.length; i++) {
            const glyph = pictures.glyph(text[i]);
            for (let row = 0; row < pictures.labelHeight; row++) {
                const pixels = glyph.rows[pictures.labelTop + row];
                for (let column = 0; column < pixels.length; column++) {
                    if (pixels[column] === '#') {
                        this.grid.plot(origin + column, top + row);
                    }
                }
            }
            origin += glyph.width;
        }
    }

    protected override symbolTop(centerY: number, text: string): number {
        let top = Number.MAX_SAFE_INTEGER;
        let bottom = Number.MIN_SAFE_INTEGER;
        for (let i = 0; i < text.length; i++) {
            const glyph = this.pictures.glyph(text[i]);
            if (glyph.litTop !== -1) {
                top = Math.min(top, glyph.litTop);
                bottom = Math.max(bottom, glyph.litBottom);
            }
        }
        return top > bottom ? super.symbolTop(centerY, text) : centerY - Math.floor((top + bottom) / 2);
    }
}

/**
 * NAV 4's moving map (KLN 89 3-40 to 3-45; the KLN 89 trainer, 2026-12-08, report-session-12-nav4.md; design of session
 * 12, sections 8.1 to 8.5): a grid of 112 by 40 lit pixels over dot columns 49 to 160 and all 40 dot rows of the
 * display, computed by `redraw` and painted onto a canvas of 560 by 200 panel pixels by `paint` when it changed.
 *
 * What it draws, in this order, so that what comes later cuts what was drawn before with its dark outline (the
 * trainer, sections 3 and 4, F1):
 *
 * 1. The SUA outlines (at ranges up to 160 NM, 3-43) and every line: in Leg mode every leg of FPL 0, the flown ones
 *    too, up to an approach's missed approach point, a DME arc as its arc (drawLines); during a Direct To the line from
 *    where it was made to its target, and for a target in FPL 0 the legs after it up to the MAP; in OBS mode only the
 *    OBS line through the active waypoint from edge to edge, no leg of FPL 0 (drawObsLine);
 *    nothing active, no line. Lines run from center to center; the outlines cut them one pixel short. FPL 0's
 *    waypoints and the layers are the same in both modes (a call of the design of session 13, section 7.3: the
 *    trainer was read for the lines only).
 * 2. The nearest airports, then the nearest VORs, the nine of the NRST lists (F2), a waypoint of FPL 0 or the Direct
 *    To's target left out (it is drawn as the square). Before the plan: a call of the design.
 * 3. FPL 0's waypoints in plan order, a waypoint twice once, then a Direct To target off the plan: the filled square.
 * 4. The aircraft, last: the diamond north up and DTK up, the airplane TK up.
 * 5. The boxes of the map's text, dark (`Nav4MapState.clearBoxes`), and `ARC` in its box (`Nav4MapState.arcLabel`).
 *
 * Every symbol but the aircraft has its ident as a label at the corner that faces away from the aircraft. A symbol is
 * drawn when its center is on the map, else not at all; its lines run to the edge. Nothing at all is drawn without a fix
 * (a call of the design, 8.3) and while the orientation has no direction (upTrue, #626).
 */
export class Nav4Map {
    private readonly ref: NodeReference<HTMLCanvasElement> = FSComponent.createRef<HTMLCanvasElement>();
    private readonly grid = new PixelGrid(NAV4_WIDTH, NAV4_HEIGHT);
    /** The pixels of one SUA area at a time (SuaOutline.ts) */
    private readonly mask = new PixelGrid(NAV4_WIDTH, NAV4_HEIGHT);
    private readonly pixels: Nav4PixelContext;
    private readonly projection = new MapProjection(NAV4_WIDTH, NAV4_HEIGHT);
    /**
     * The lines, built anew when the projection's range changes: the context takes the distance its arcs are resampled at
     * from the projection's range when it is built (a context built before the first projection would draw an arc as its
     * chord). The projection's range follows the map's range and where the aircraft stands (`pixelsPerRange`)
     */
    private lines: CoordinateMapDrawContext;
    /** The projection's range, in great-arc radians, that `lines` was built with */
    private linesProjectionRange = -1;
    private readonly projected = new Float64Array(2);
    //Reused by the OBS line: a redraw allocates nothing for it
    private readonly obsCircle = new GeoCircle(new Float64Array(3), 0);
    private readonly obsAircraft = new GeoPoint(0, 0);
    private readonly obsBack = new GeoPoint(0, 0);
    private readonly obsAhead = new GeoPoint(0, 0);
    /** The canvas painted last; a new canvas, rendered again, is painted though the grid did not change */
    private paintedCanvas: HTMLCanvasElement | null = null;

    constructor(private readonly props: PageProps) {
        this.pixels = new Nav4PixelContext(this.grid, KLN89_MAP_GLYPHS);
        this.lines = new CoordinateMapDrawContext(this.pixels, this.projection);
    }

    /**
     * The canvas, which MainPage renders into the map layer: its width and height are its size on the panel, which
     * Coherent GT draws it at (docs/font.md), and KLN89B.scss places it inside the lit layer. No text inside it, which
     * the screen would show where a canvas is not supported
     */
    public render(): VNode {
        return <canvas ref={this.ref} class="nav4-map" width={NAV4_WIDTH * DOT_WIDTH_PX} height={NAV4_HEIGHT * DOT_HEIGHT_PX}></canvas>;
    }

    /** Computes the map into its grid. No DOM change: `paint` paints it in a display tick */
    public redraw(state: Nav4MapState): void {
        this.pixels.reset();
        this.register();
        const up = isMapDrawn(this.props, state.orientation) ? upTrue(this.props, state.orientation) : null;
        if (up === null) {
            return;
        }
        const isLow = isAircraftLow(state.orientation, isObsCourseFlown(this.props));
        nav4Projection(this.projection, this.props.gps.coords, state.range, isLow, up);
        if (this.projection.getRange() !== this.linesProjectionRange) {
            this.lines = new CoordinateMapDrawContext(this.pixels, this.projection);
            this.linesProjectionRange = this.projection.getRange();
        }
        const aircraft = aircraftPixel(isLow);
        const ax = aircraft[0];
        const ay = aircraft[1];
        const layers = !state.declutter;

        if (layers && state.sua && state.range <= SUA_MAX_RANGE_NM) {
            for (const sua of this.props.nearestSua.list()) {
                plotAreaOutline(this.pixels, sua.area, this.projection, this.mask);
            }
        }
        this.drawLines(state.range);
        if (layers && state.apt) {
            this.drawNearest('APT', AIRPORT, ax, ay);
        }
        if (layers && state.vor) {
            this.drawNearest('VOR', VOR, ax, ay);
        }
        this.drawPlan(ax, ay);
        this.pixels.drawIcon(ax, ay, state.orientation === 'TK' || state.orientation === 'HDG' ? AIRPLANE : DIAMOND);

        for (const box of state.clearBoxes) {
            for (let y = box[1]; y < box[1] + box[3]; y++) {
                for (let x = box[0]; x < box[0] + box[2]; x++) {
                    this.grid.darken(x, y);
                }
            }
        }
        if (state.arcLabel) {
            this.pixels.drawFixedLabel(ARC_LABEL_LEFT, ARC_LABEL_TOP, ARC_LABEL);
        }
    }

    /** Paints the grid onto the canvas when it changed, or onto a canvas rendered anew. In a display tick only */
    public paint(): void {
        const canvas = this.register();
        if (canvas === null) {
            return;
        }
        //happy-dom has no 2D context: the tests read the grid (NAV4_MAP_GRIDS), and nothing is painted
        const context = canvas.getContext('2d');
        if (context === null) {
            return;
        }
        const painted = this.pixels.paint(context, PAINTER);
        if (!painted && canvas !== this.paintedCanvas) {
            PAINTER.paint(context, this.grid);
        }
        this.paintedCanvas = canvas;
    }

    /** The canvas, with the grid recorded for it; null before it is rendered */
    private register(): HTMLCanvasElement | null {
        const canvas = this.ref.getOrDefault();
        if (canvas !== null) {
            NAV4_MAP_GRIDS.set(canvas, this.grid);
        }
        return canvas;
    }

    /**
     * The legs and the Direct To line (the trainer, section 3), or in OBS mode the OBS line. With an approach in FPL 0 (the
     * KLN 89 trainer, 2026-12-11, report-session-19b.md, A2, A3 and F2; design of session 19b, section 7.1): no leg from
     * the missed approach point on, before and after it is passed (5-13 to 5-20), so also none after a Direct To past
     * it; a DME arc as the arc (drawLeg). A Direct To draws its line from where it was made and, for a target in FPL 0, the
     * legs from the target up to the MAP; a Direct To to the MAP its line alone (the trainer once drew none there, perhaps
     * past the MAP: the design's call is one rule for every target)
     */
    private drawLines(rangeNm: number): void {
        const active = this.props.memory.nav.activeWaypoint;
        const target = active.getActiveWpt();
        if (target === null) {
            return;
        }
        if (this.props.modeController.isObsModeActive()) {
            this.drawObsLine(active.getFromWpt(), target, rangeNm);
            return;
        }
        const legs = this.props.memory.flightplans[0].getLegs();
        let first = 0;
        if (active.isDctNavigation()) {
            const from = active.getFromWpt();
            if (from !== null) {
                this.lines.drawLine(from, target);
            }
            first = active.getActiveFplIdx();
            if (first === -1) {
                return;
            }
        }
        for (let i = 0; i + 1 < legs.length; i++) {
            if (legs[i].fixType === KLNFixType.MAP) {
                return;
            }
            if (i >= first) {
                this.drawLeg(legs[i], legs[i + 1]);
            }
        }
    }

    /**
     * A leg of FPL 0. A DME arc (the leg from an entry with `arcData` to its end fix) is the arc, solid from the entry to the
     * end fix, and dashed from its published start to the entry when the two differ, as the KLN 90B's NAV 5 draws it; the
     * published start then has no symbol (KLN 89 5-22 to 5-24; the trainer, 2026-12-11, A2). Drawn on the arc's circle
     * (`entryPoint`), since a published start fix can lie slightly off it (#603). The dashes are the core's
     * pattern (a call of the design, 7.2: the trainer's ran 6 to 14 dots with gaps of 4 to 7, no rule found)
     */
    private drawLeg(from: KLNFlightplanLeg, to: KLNFlightplanLeg): void {
        const arc = from.arcData;
        if (arc === undefined) {
            this.lines.drawLine(from.wpt, to.wpt);
            return;
        }
        if (!GeoPoint.equals(arc.beginPoint, arc.entryPoint)) {
            this.lines.drawArc(arc.circle, arc.beginPoint, arc.entryPoint, true);
        }
        this.lines.drawArc(arc.circle, arc.entryPoint, arc.endPoint);
    }

    /**
     * The OBS line of OBS mode (KLN 89 4-35 to 4-37; the KLN 89 trainer, 2026-12-08, report-session-13-obs.md, section 6,
     * `q6-nav4-obs`, `q6-nav4-330`; design of session 13, section 7.3): the engine's leg of OBS mode, from its waypoint far back along
     * the course to the active waypoint (ModeController.setObsTrue), continued beyond the waypoint, so that one great
     * circle runs through the active waypoint at the OBS course from edge to edge of the map. It is the leg the engine
     * laid, not a line drawn from the course alone, so a course stored but not laid would show. Each half reaches the
     * aircraft's distance from the waypoint plus MAP_REACH_RANGES ranges, at most MAX_OBS_HALF_NM; the drawing clips it
     * at the map. The waypoint's square, drawn later, cuts it with its dark ring
     * @param from the engine's from waypoint, null for none
     * @param target the active waypoint
     * @param rangeNm the map's range
     */
    private drawObsLine(from: LatLonInterface | null, target: LatLonInterface, rangeNm: number): void {
        if (from === null || GeoPoint.equals(from, target)) {
            return;
        }
        const coords = this.props.gps.coords;
        const toAircraftNm = UnitType.GA_RADIAN.convertTo(this.obsAircraft.set(coords.lat, coords.lon).distance(target), UnitType.NMILE);
        const half = UnitType.NMILE.convertTo(Math.min(toAircraftNm + MAP_REACH_RANGES * rangeNm, MAX_OBS_HALF_NM), UnitType.GA_RADIAN);
        const circle = this.obsCircle.setAsGreatCircle(from, target);
        circle.offsetDistanceAlong(target, -half, this.obsBack);
        circle.offsetDistanceAlong(target, half, this.obsAhead);
        this.lines.drawLine(this.obsBack, target);
        this.lines.drawLine(target, this.obsAhead);
    }

    /**
     * The nine nearest of the type (the lists of NRST, the trainer F2). A waypoint of the plan, or the Direct To's
     * target, is left out: the plan's layer draws it as its square, once, with one label
     */
    private drawNearest(type: 'APT' | 'VOR', symbol: string, ax: number, ay: number): void {
        for (const nearest of this.props.nearestLists.list(type)) {
            const facility = nearest.facility;
            if (this.isPlanWaypoint(facility.icaoStruct)) {
                continue;
            }
            this.drawSymbol(facility, symbol, ax, ay);
        }
    }

    /** FPL 0's waypoints in plan order, each once, and a Direct To target off the plan */
    private drawPlan(ax: number, ay: number): void {
        const legs = this.props.memory.flightplans[0].getLegs();
        for (let i = 0; i < legs.length; i++) {
            if (!this.isBefore(legs[i].wpt.icaoStruct, i)) {
                this.drawSymbol(legs[i].wpt, WAYPOINT, ax, ay);
            }
        }
        const active = this.props.memory.nav.activeWaypoint;
        const target = active.getActiveWpt();
        if (target !== null && active.isDctNavigation() && active.getActiveFplIdx() === -1) {
            this.drawSymbol(target, WAYPOINT, ax, ay);
        }
    }

    /**
     * Whether the waypoint is one of FPL 0, or the target of a Direct To off it, which the plan's layer draws as its
     * square (the trainer, section 4, for a VOR of the plan; the Direct To's target and an airport of the plan are
     * calls, rulings 8 and 9 of session 12)
     */
    private isPlanWaypoint(icao: IcaoValue): boolean {
        const legs = this.props.memory.flightplans[0].getLegs();
        if (this.isBefore(icao, legs.length)) {
            return true;
        }
        const target = this.props.memory.nav.activeWaypoint.getActiveWpt();
        return target !== null && sameWaypoint(target.icaoStruct, icao);
    }

    /** Whether one of the first `count` waypoints of FPL 0 is the waypoint */
    private isBefore(icao: IcaoValue, count: number): boolean {
        const legs = this.props.memory.flightplans[0].getLegs();
        for (let i = 0; i < count; i++) {
            if (sameWaypoint(legs[i].wpt.icaoStruct, icao)) {
                return true;
            }
        }
        return false;
    }

    /** A symbol with its label, when its center is on the map */
    private drawSymbol(facility: Facility, symbol: string, ax: number, ay: number): void {
        this.projection.project(facility, this.projected);
        const x = Math.round(this.projected[0]);
        const y = Math.round(this.projected[1]);
        if (x < 0 || x >= NAV4_WIDTH || y < 0 || y >= NAV4_HEIGHT) {
            return;
        }
        this.pixels.drawIcon(x, y, symbol);
        this.pixels.drawLabel(x, y, facility.icaoStruct.ident, ax, ay, symbol);
    }
}
