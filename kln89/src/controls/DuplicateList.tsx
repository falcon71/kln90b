import {Facility, FSComponent, NodeReference, VNode} from '@microsoft/msfs-sdk';
import {TickController} from "@klncore/TickController";
import {EnterResult, Field} from "../pages/CursorController";
import {NO_CHILDREN} from "../pages/Page";
import {CursorLook, showFieldLook} from "./FieldLook";
import {waypointType} from "../data/navdata/WaypointTypes";
import {countryOf} from "../data/Countries";

/** The rows of the list shown at a time: rows 1 to 3 of the screen */
const VISIBLE_ROWS = 3;
/** The blanks after the `?` of a row, to the end of the row (cells 21 and 22 of the screen) */
const ROW_END = '  ';
/** The area of a user waypoint, which has none (the KLN 89 trainer, 2026-12-05) */
const NO_AREA = '   ';
/** The cells of the ident in the header row, before `Typ` */
const HEADER_IDENT_CELLS = 6;

/**
 * The header row of the Duplicate Waypoint page, 16 cells: the ident, then `Typ` and `Area` over the columns of the
 * rows (`BAE   Typ Area  `; the KLN 89 trainer, 2026-12-05). The page in the page area and the full-screen one of the
 * start-up both draw it (DuplicateWaypointPage, StartupDuplicateWaypointPage)
 */
export function duplicateHeader(ident: string): string {
    return `${ident.padEnd(HEADER_IDENT_CELLS, ' ')}Typ Area  `;
}

/**
 * The rows of the Duplicate Waypoint page: the waypoints that all have one ident, one per row, with their type and
 * their area (3-15, 3-16; spec of session 4, section 7; the KLN 89 trainer, 2026-12-05). It draws rows 1 to 3 of the
 * screen from the first column given, so that the Duplicate Waypoint page in the page area and a full-screen page draw
 * it at the same cells of the screen. Cells counted from the first column (the page area's cells 7 to 22):
 *
 * ```
 *  2  1 USR    ?      the count 0-1, on the first row only; the row number 3-4; the type 6-8; the area 10-12; ? 13
 *     2 VOR USA?
 * ```
 *
 * - The rows keep the order given: the look-up gives them nearest to the present position first.
 * - The area is the country of appendix D (data/Countries.ts); a user waypoint has none.
 * - One cursor stop. The cursor covers the row number to the `?` of one row and flashes as a prompt does
 *   (CursorLook.AllDark, the trainer). The outer knob moves it row by row and stops at the first and the last row; with
 *   more than three waypoints the list scrolls under it at the last and the first row shown (3-16; where the trainer
 *   could not show it, a call). The count stays on the first row shown. The inner knob does nothing.
 * - ENT gives the waypoint of the cursor's row to the owner.
 */
export class DuplicateList implements Field {
    readonly children = NO_CHILDREN;
    public isFocused = false;
    /** The list holds the knobs while it has the cursor */
    public readonly isEntered = true;
    public readonly isReadonly = false;
    /** The index of the waypoint under the cursor, and of the waypoint on the first row shown */
    private cursor = 0;
    private top = 0;
    private readonly countRefs: NodeReference<HTMLSpanElement>[] = [];
    private readonly rowRefs: NodeReference<HTMLSpanElement>[] = [];

    /**
     * @param column the cell of the screen row where the list's rows start, from the left edge of the element it is
     *               rendered into: 0 in the page area, 7 on a full-screen page
     * @param facilities the waypoints, in the order of the rows
     * @param chosen gets the waypoint of the cursor's row at ENT
     */
    constructor(private readonly column: number,
                private readonly facilities: readonly Facility[],
                private readonly chosen: (facility: Facility) => void) {
        for (let row = 0; row < VISIBLE_ROWS; row++) {
            this.countRefs.push(FSComponent.createRef<HTMLSpanElement>());
            this.rowRefs.push(FSComponent.createRef<HTMLSpanElement>());
        }
    }

    /** The three rows, each ending in a line break but the last */
    public render(): VNode {
        const lead = ' '.repeat(this.column);
        return (<span>
            {this.rowRefs.map((rowRef, row) => (<span>
                {lead}
                <span ref={this.countRefs[row]}>{this.countText(row)}</span>
                <span ref={rowRef}>{this.rowText(row)}</span>
                {ROW_END + (row < VISIBLE_ROWS - 1 ? '\n' : '')}
            </span>))}
        </span>);
    }

    /** The count right aligned in two cells and a blank on the first row; three blanks on the others */
    private countText(row: number): string {
        return row === 0 ? `${String(this.facilities.length).padStart(2, ' ')} ` : '   ';
    }

    /** The cells under the cursor: the row number, the type, the area and `?`; blanks below the last waypoint */
    private rowText(row: number): string {
        const index = this.top + row;
        if (index >= this.facilities.length) {
            return ' '.repeat(11);
        }
        const facility = this.facilities[index];
        const type = waypointType(facility);
        const area = type === 'USR' ? NO_AREA : countryOf(facility);
        return `${String(index + 1).padStart(2, ' ')} ${type} ${area}?`;
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(...this.countRefs, ...this.rowRefs)) {
            return;
        }
        for (let row = 0; row < VISIBLE_ROWS; row++) {
            const element = this.rowRefs[row].instance;
            const text = this.rowText(row);
            if (element.textContent !== text) {
                element.textContent = text;
            }
            showFieldLook(element, this.isFocused && this.top + row === this.cursor, blink, CursorLook.AllDark);
        }
    }

    public setFocused(focused: boolean): void {
        this.isFocused = focused;
    }

    public outerLeft(): boolean {
        this.cursor = Math.max(0, this.cursor - 1);
        this.top = Math.min(this.top, this.cursor);
        return true;
    }

    public outerRight(): boolean {
        this.cursor = Math.max(0, Math.min(this.facilities.length - 1, this.cursor + 1));
        this.top = Math.max(this.top, this.cursor - VISIBLE_ROWS + 1);
        return true;
    }

    public innerLeft(): boolean {
        return true;
    }

    public innerRight(): boolean {
        return true;
    }

    /** Not on an empty list, which has no waypoint to give */
    public isEnterAccepted(): boolean {
        return this.facilities.length > 0;
    }

    public enter(): Promise<EnterResult> {
        if (this.facilities.length === 0) {
            return Promise.resolve(EnterResult.Not_Handled);
        }
        this.chosen(this.facilities[this.cursor]);
        return Promise.resolve(EnterResult.Handled_Keep_Focus);
    }

    /** CLR is the page's */
    public clear(): boolean {
        return false;
    }

    public isClearAccepted(): boolean {
        return false;
    }

    public keyboard(key: string): boolean {
        return false;
    }
}
