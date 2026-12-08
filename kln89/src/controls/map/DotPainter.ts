import {PixelGrid} from "@klncore/map/PixelGrid";
import {MapPixelPainter} from "@klncore/map/MapDrawContext";
import {DOT_DIAMETER, DOT_HEIGHT_PX, DOT_WIDTH_PX, LIT_COLOR} from "../../Screen";

/**
 * Paints NAV 4's map onto its canvas: every lit pixel of the grid is one dot of the display, 5 by 6 panel pixels, drawn
 * as the font draws a lit dot, an ellipse of `DOT_DIAMETER` of the pitch in `LIT_COLOR` (docs/font.md). The dot is drawn
 * once onto a canvas of one dot and copied for each lit pixel: in the sim this looked the same as the font's dots and
 * cost a quarter of drawing each ellipse (the probes of 2026-12-08, design of session 12, section 4). A pixel that is
 * not lit is not drawn at all: the canvas is cleared and stays transparent there, so it emits no light (kln89/CLAUDE.md,
 * the display has no backdrop).
 */
export class DotPainter implements MapPixelPainter {
    /** The dot, drawn on the first paint; null until then */
    private dot: HTMLCanvasElement | null = null;

    /**
     * @param createCanvas makes the canvas of the dot (a test passes a fake)
     */
    constructor(private readonly createCanvas: () => HTMLCanvasElement = () => document.createElement('canvas')) {
    }

    public paint(canvas: CanvasRenderingContext2D, grid: PixelGrid): void {
        canvas.clearRect(0, 0, grid.width * DOT_WIDTH_PX, grid.height * DOT_HEIGHT_PX);
        const dot = this.getDot();
        if (dot === null) {
            return;
        }
        for (let y = 0; y < grid.height; y++) {
            for (let x = 0; x < grid.width; x++) {
                if (grid.isLit(x, y)) {
                    canvas.drawImage(dot, x * DOT_WIDTH_PX, y * DOT_HEIGHT_PX);
                }
            }
        }
    }

    /** The canvas of one dot: the ellipse centered in it. Null where the canvas has no 2D context */
    private getDot(): HTMLCanvasElement | null {
        if (this.dot === null) {
            const dot = this.createCanvas();
            dot.width = DOT_WIDTH_PX;
            dot.height = DOT_HEIGHT_PX;
            const context = dot.getContext('2d');
            if (context === null) {
                return null;
            }
            context.fillStyle = LIT_COLOR;
            context.beginPath();
            context.ellipse(DOT_WIDTH_PX / 2, DOT_HEIGHT_PX / 2, DOT_WIDTH_PX * DOT_DIAMETER / 2,
                DOT_HEIGHT_PX * DOT_DIAMETER / 2, 0, 0, 2 * Math.PI);
            context.fill();
            this.dot = dot;
        }
        return this.dot;
    }
}
