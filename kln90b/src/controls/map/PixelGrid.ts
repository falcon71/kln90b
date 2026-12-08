/**
 * The pixels of a map: which are lit, and which are occupied by what was drawn. The maps are drawn into a grid and the
 * canvas is painted from it (#577, the design of session 12, 6.2 and 6.3). Lit is what the pilot sees; occupied is what
 * a later label must not overlap: the lit pixels of the lines and the whole boxes of the symbols and labels drawn
 * before it, so that the dark gaps inside an earlier label do not count as free. Both arrays are kept and reused, never
 * allocated by a redraw.
 */
export class PixelGrid {
    private readonly lit: Uint8Array;
    private readonly occupied: Uint8Array;

    constructor(public readonly width: number, public readonly height: number) {
        this.lit = new Uint8Array(width * height);
        this.occupied = new Uint8Array(width * height);
    }

    /** All dark, nothing occupied */
    public reset(): void {
        this.lit.fill(0);
        this.occupied.fill(0);
    }

    /** Lights a pixel and occupies it. A pixel outside the grid is not drawn */
    public plot(x: number, y: number): void {
        if (this.inside(x, y)) {
            const idx = y * this.width + x;
            this.lit[idx] = 1;
            this.occupied[idx] = 1;
        }
    }

    /** Darkens a pixel; whether it is occupied stays */
    public darken(x: number, y: number): void {
        if (this.inside(x, y)) {
            this.lit[y * this.width + x] = 0;
        }
    }

    /** Occupies the pixels of a box that lie inside the grid */
    public occupy(x: number, y: number, w: number, h: number): void {
        const x0 = Math.max(x, 0), x1 = Math.min(x + w, this.width);
        const y0 = Math.max(y, 0), y1 = Math.min(y + h, this.height);
        for (let yy = y0; yy < y1; yy++) {
            this.occupied.fill(1, yy * this.width + x0, yy * this.width + Math.max(x1, x0));
        }
    }

    public isLit(x: number, y: number): boolean {
        return this.inside(x, y) && this.lit[y * this.width + x] === 1;
    }

    /**
     * Whether no pixel of a box is occupied. Only the pixels inside the grid are judged: the part of a box outside the
     * map is free (the KLN 89 trainer, 2026-12-08, dump J: a label outside the map stays there, clipped)
     */
    public isFree(x: number, y: number, w: number, h: number): boolean {
        const x0 = Math.max(x, 0), x1 = Math.min(x + w, this.width);
        const y0 = Math.max(y, 0), y1 = Math.min(y + h, this.height);
        for (let yy = y0; yy < y1; yy++) {
            for (let xx = x0; xx < x1; xx++) {
                if (this.occupied[yy * this.width + xx] === 1) {
                    return false;
                }
            }
        }
        return true;
    }

    /** The pixels of a box that lie inside the grid and are not occupied */
    public freeCount(x: number, y: number, w: number, h: number): number {
        const x0 = Math.max(x, 0), x1 = Math.min(x + w, this.width);
        const y0 = Math.max(y, 0), y1 = Math.min(y + h, this.height);
        let free = 0;
        for (let yy = y0; yy < y1; yy++) {
            for (let xx = x0; xx < x1; xx++) {
                if (this.occupied[yy * this.width + xx] === 0) {
                    free++;
                }
            }
        }
        return free;
    }

    /** Whether both grids have the same size and the same lit pixels: what would be painted is the same */
    public sameAs(other: PixelGrid): boolean {
        if (other.width !== this.width || other.height !== this.height) {
            return false;
        }
        for (let i = 0; i < this.lit.length; i++) {
            if (this.lit[i] !== other.lit[i]) {
                return false;
            }
        }
        return true;
    }

    /** Takes the lit and occupied pixels of a grid of the same size */
    public copyFrom(other: PixelGrid): void {
        if (other.width !== this.width || other.height !== this.height) {
            throw new Error(`PixelGrid.copyFrom: ${other.width} x ${other.height} into ${this.width} x ${this.height}`);
        }
        this.lit.set(other.lit);
        this.occupied.set(other.occupied);
    }

    /** The grid as rows of '#' (lit) and '.' (dark), for tests */
    public rows(): string[] {
        const rows: string[] = [];
        for (let y = 0; y < this.height; y++) {
            let row = '';
            for (let x = 0; x < this.width; x++) {
                row += this.lit[y * this.width + x] === 1 ? '#' : '.';
            }
            rows.push(row);
        }
        return rows;
    }

    private inside(x: number, y: number): boolean {
        return x >= 0 && x < this.width && y >= 0 && y < this.height;
    }
}
