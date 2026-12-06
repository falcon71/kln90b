import {FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {NO_CHILDREN, UiElement} from "../../pages/Page";
import {TickController} from "@klncore/TickController";
import {TO, ToFrom} from "@klncore/data/NavState";
import {NauticalMiles} from "@klncore/data/Units";

/*
 * The course deviation indicator (KLN 89 3-3, 3-36; docs/font.md): eleven cells drawn on the dot grid by the composed
 * glyphs of tools/font/deviation.mts. The code points follow its rule: U+E100 + 16 x kind + slot, slot 0 the kind
 * without the bar, slots 1 to 8 the bar's left dot column at -1 to 6 of the cell. The tests read the characters back
 * through the glyphs' dots, so a difference between this rule and the tool's shows there.
 */

const CELL_COLUMNS = 7;
const CELLS = 11;
/** The left one of the two dot columns in the middle of the indicator; the scale's center lies right of it */
const CENTER_COLUMN = 37;
/** The bar moves this many dot columns for the full scale (the trainer, 2026-12-04) */
const FULL_SCALE_COLUMNS = 35;
/** Beyond the full scale the trainer pegs the bar 38 dot columns right of center (2026-12-04) */
const PEG_RIGHT = 38;
/**
 * The left peg, a call: the trainer showed only the right one, and the mirror of it would put the bar's left dot column
 * one column outside the eleven cells, so the bar stops at the first dot column of the indicator
 */
const PEG_LEFT = -CENTER_COLUMN;

const BLOCK_START = 0xE100;
const DOT_LEFT = '\uE030';
const DOT_RIGHT = '\uE031';

/** The kinds of cells, as tools/font/deviation.mts numbers them */
const enum Kind {
    DotLeft,
    DotRight,
    Blank,
    ToLeft,
    ToMiddle,
    ToRight,
    FromLeft,
    FromMiddle,
    FromRight,
}

/** With no active waypoint: `FLAG` over the scale, F in cell 2, L 4, A 6, G 8 (the trainer, 2026-12-06) */
const FLAG_TEXT = `${DOT_LEFT}${DOT_LEFT}F${DOT_LEFT}L A${DOT_RIGHT}G${DOT_RIGHT}${DOT_RIGHT}`;

function kindOf(cell: number, toFrom: ToFrom | null): Kind {
    if (cell < 4) {
        return Kind.DotLeft;
    } else if (cell > 6) {
        return Kind.DotRight;
    }
    const side = cell - 4; // 0 left, 1 middle, 2 right
    if (toFrom === null) {
        return [Kind.DotLeft, Kind.Blank, Kind.DotRight][side];
    }
    return (toFrom === TO ? Kind.ToLeft : Kind.FromLeft) + side;
}

/** Rounds half away from zero, so that the bar moves the same either way */
function roundSymmetric(value: number): number {
    return Math.sign(value) * Math.round(Math.abs(value));
}

/**
 * The eleven characters of the indicator.
 * @param deviation the cross track distance, positive right of the course; null shows `FLAG`
 * @param toFrom the triangle, or none
 * @param fullScale the deviation of the full scale, the end of the dots
 */
export function deviationText(deviation: NauticalMiles | null, toFrom: ToFrom | null, fullScale: NauticalMiles): string {
    if (deviation === null) {
        return FLAG_TEXT;
    }
    // The bar shows where the course is: a deviation right of the course puts it left (the KLN 90B's DeviationBar).
    // round(35 x deviation / scale) dots, pegged (the trainer, 2026-12-04)
    const offset = Math.min(PEG_RIGHT, Math.max(PEG_LEFT, roundSymmetric(-FULL_SCALE_COLUMNS * deviation / fullScale)));
    const barLeft = CENTER_COLUMN + offset;
    let text = '';
    for (let cell = 0; cell < CELLS; cell++) {
        const kind = kindOf(cell, toFrom);
        const barOffset = barLeft - cell * CELL_COLUMNS;
        const touches = barOffset >= -1 && barOffset < CELL_COLUMNS;
        if (!touches && kind === Kind.DotLeft) {
            text += DOT_LEFT;
        } else if (!touches && kind === Kind.DotRight) {
            text += DOT_RIGHT;
        } else if (!touches && kind === Kind.Blank) {
            text += ' ';
        } else {
            text += String.fromCharCode(BLOCK_START + 16 * kind + (touches ? barOffset + 2 : 0));
        }
    }
    return text;
}

/**
 * The deviation indicator: eleven cells that the owner sets by its public values, drawn in the display tick.
 */
export class DeviationIndicator implements UiElement {
    readonly children = NO_CHILDREN;
    private readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    /**
     * @param deviation the cross track distance, positive right of the course; null shows `FLAG`
     * @param toFrom the triangle, or none
     * @param fullScale the deviation of the full scale
     */
    constructor(public deviation: NauticalMiles | null, public toFrom: ToFrom | null, public fullScale: NauticalMiles) {
    }

    render(): VNode {
        return (<span ref={this.ref}>{deviationText(this.deviation, this.toFrom, this.fullScale)}</span>);
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(this.ref)) {
            return;
        }
        const text = deviationText(this.deviation, this.toFrom, this.fullScale);
        if (this.ref.instance.textContent !== text) {
            this.ref.instance.textContent = text;
        }
    }
}
