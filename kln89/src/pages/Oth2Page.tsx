import {FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {receiverRows, SatelliteRow} from "@klncore/gps/ReceiverStatus";
import {ACQUIRED_STATES} from "@klncore/gps/GpsSearch";
import {TickController} from "@klncore/TickController";
import {NO_CHILDREN, PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController, EnterResult, Field} from "./CursorController";
import {TextDisplay} from "../controls/displays/TextDisplay";
import {CursorLook, showFieldLook} from "../controls/FieldLook";
import {signalDigit} from "../data/SignalDigit";
import {GPS} from "@klncore/gps/Gps";

/** The rows of satellites under the header of each sub-page */
const ROWS_PER_SUBPAGE = 3;
/** The most satellites the page lists (3-63) */
const MAX_ROWS = 8;
/** The header on row 1 (3-63) */
const HEADER = 'SV Hlt Sg El  Az';
/** The cells after the SV number of an empty row of the first sub-page: a star and dashes (the video of a real unit) */
const EMPTY_FIRST = '* --  - -- ---';
/** The cells after the SV number of an empty row of a later sub-page: blank (figure 3-186) */
const EMPTY_LATER = ' '.repeat(EMPTY_FIRST.length);

const byPrn = (a: SatelliteRow, b: SatelliteRow): number => a.prn - b.prn;

/**
 * The SV number of a row, the field of the deselection (3-64): with the cursor on it, an inner step in either direction
 * deselects the satellite or selects it again at once, without ENT and without a prompt. Readonly while its row has no
 * satellite. Its look with the cursor is the data field's (spec of session 3, section 8).
 */
class SatelliteField implements Field {
    readonly children = NO_CHILDREN;
    public readonly isEntered = false;
    public isFocused = false;
    public isReadonly = true;
    /** The satellite of the row, set by the page in its display tick; null for a row without one */
    public prn: number | null = null;
    private readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    constructor(private readonly gps: GPS) {
    }

    /** The SV number with a leading zero, or two blanks */
    private text(): string {
        return this.prn === null ? '  ' : String(this.prn).padStart(2, '0');
    }

    public render(): VNode {
        return (<span ref={this.ref} class={this.isFocused ? 'underlined' : ''}>{this.text()}</span>);
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(this.ref)) {
            return;
        }
        const text = this.text();
        if (this.ref.instance.textContent !== text) {
            this.ref.instance.textContent = text;
        }
        showFieldLook(this.ref.instance, this.isFocused, blink, CursorLook.UnderlineStaysLit);
    }

    public setFocused(focused: boolean): void {
        this.isFocused = focused;
    }

    /** 3-64: either direction of the knob toggles; the receiver drops or takes the satellite at its next tick */
    private toggle(): boolean {
        if (this.prn === null) {
            return false;
        }
        if (this.gps.isDeselected(this.prn)) {
            this.gps.reselect(this.prn);
        } else {
            this.gps.deselect(this.prn);
        }
        return true;
    }

    innerLeft(): boolean {
        return this.toggle();
    }

    innerRight(): boolean {
        return this.toggle();
    }

    outerLeft(): boolean {
        return false;
    }

    outerRight(): boolean {
        return false;
    }

    isEnterAccepted(): boolean {
        return false;
    }

    enter(): Promise<EnterResult> {
        return Promise.resolve(EnterResult.Not_Handled);
    }

    clear(): boolean {
        return false;
    }

    isClearAccepted(): boolean {
        return false;
    }

    /**
     * A digit of the PC keyboard acts as one step of the inner knob: it toggles the satellite (spec of session 4, section
     * 7: the field takes the keys of its value, the digits). The number itself is the row's and cannot be typed
     */
    public keyboard(key: string): boolean {
        return /^[0-9]$/.test(key) && this.toggle();
    }
}

type Oth2Children = {
    //The three fields first, in row order: the cursor finds the fields in the order they are declared
    sv0: SatelliteField,
    sv1: SatelliteField,
    sv2: SatelliteField,
    rest0: TextDisplay,
    rest1: TextDisplay,
    rest2: TextDisplay,
};

/**
 * OTH 2, the satellites of the receiver (3-63, 3-64; spec of session 3, section 8). The page area's cells (columns from
 * 1):
 *
 * ```
 * row 1    SV Hlt Sg El  Az
 * row 2-4  01  Gd  7 70   6    the SV number in 1-2, * in 3, the health in 5-6, the signal digit in 9, the elevation
 *          05* Gd  2 17  62    in 11-12 blank-padded, the azimuth (true) right-aligned in 14-16
 *            * --  - -- ---    an empty row of the first sub-page; an empty row of a later one is blank
 * ```
 *
 * - **The rows** are the receiver's (`receiverRows`, read once per display tick: it allocates), sorted by SV number, at
 *   most eight, three to a sub-page. The `*` marks a satellite the receiver does not track now: its state is none of
 *   the acquired ones, or its signal is lost (the same reading as the KLN 90B's STA 1 and the receiver's own
 *   searchesLostSatellite), or the receiver has not tracked it since the power-on. A spoofer's fake satellite would be
 *   read the same way, but the KLN 89B has no failure system yet.
 * - **A blind search lists its channels** (a call). A receiver that searches the sky with no position and no almanac
 *   lists the satellites in its channels with their numbers, each starred with dashes for the health and the signal, as
 *   the KLN 90B's STA 1 does. The docked real unit of the Interface video shows three rows of a `*` and dashes without
 *   numbers, but it has no antenna and runs in take-home mode, so it does not show what a searching receiver lists.
 * - **A satellite the receiver has not tracked since the power-on** (a predicted one during the acquisition) shows
 *   dashes for the health and the signal (a call of the spec). One it tracked and lost keeps both, with the `*`.
 * - **The health** is the satellite's transmitted health (the maintainer, 2026-12-05). Every satellite of the
 *   simulation is healthy, because the ephemeris build rejects unhealthy data, so the code is `Gd`, or `Ds` for a
 *   satellite the pilot deselected; `Ds` also wins over the dashes of a satellite never tracked, a call, so that the
 *   pilot sees what the knob did. `Wk`, `Bd` and `Fd` (3-64) are not produced until something can make a satellite
 *   unhealthy.
 * - **The signal** is the SNR as one digit (SignalDigit.ts).
 * - **Sub-pages: a number that changes while the page shows.** The page sets `numPages` from its rows in each display
 *   tick (and when it is built, so that the knob already counts them before the first tick), at least one. The page
 *   tree controller reads `numPages` and `currentPage` at every step of the inner knob, so it walks OTH 1, the sub-pages
 *   in order and OTH 3, and back; entered from OTH 3 the page shows its last sub-page (showLastPage), entered otherwise
 *   its first: the sub-page is not remembered across a page change (a call). The page id has the `+` only with more
 *   than one sub-page (3-10, the video's `OTH 2`), because the status column reads `numPages` each tick. When the rows
 *   become fewer than the sub-page shown needs, the page falls back to the last sub-page that has one.
 * - **The deselection** (3-64): with the cursor on, the SV numbers of the sub-page shown are the fields
 *   (SatelliteField). While the cursor is on, the rows keep their order: a satellite that leaves takes its row out, the
 *   others move up, and one that comes is added at the end; they are sorted again when the cursor goes off. The page
 *   keeps its sub-page unless it empties. When the satellite under the cursor leaves, the cursor keeps its row and so
 *   sits over the satellite that moved up into it, a call: nothing says what the real unit does. A field whose row
 *   empties turns readonly in the display tick, and the page asks the cursor controller for its field in the same
 *   tick, so that the cursor moves to a field that exists or goes off at once, not only at the next knob.
 */
export class Oth2Page extends FourLinePage {
    readonly pageType = 'OTH';
    readonly pageNumber = 2;
    readonly children: UIElementChildren<Oth2Children>;
    readonly cursorController: CursorController;
    /** The rows as shown, in the order shown */
    private rows: SatelliteRow[] = [];

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren<Oth2Children>({
            sv0: new SatelliteField(props.gps),
            sv1: new SatelliteField(props.gps),
            sv2: new SatelliteField(props.gps),
            rest0: new TextDisplay(EMPTY_FIRST),
            rest1: new TextDisplay(EMPTY_FIRST),
            rest2: new TextDisplay(EMPTY_FIRST),
        });
        this.cursorController = new CursorController(this.children);
        this.refreshRows();
        this.layoutRows();
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {`${HEADER}\n`}
                {c.get('sv0').render()}{c.get('rest0').render()}{'\n'}
                {c.get('sv1').render()}{c.get('rest1').render()}{'\n'}
                {c.get('sv2').render()}{c.get('rest2').render()}
            </pre>
        );
    }

    override tick(blink: boolean): void {
        super.tick(blink);
        this.refreshRows();
        this.layoutRows();
        if (this.cursorController.cursorActive) {
            //Moves the cursor off a field that turned readonly, or turns it off when no field is left
            this.cursorController.getCurrentFocusedField();
        }
    }

    public override setCurrentPage(page: number): void {
        super.setCurrentPage(page);
        this.layoutRows();
    }

    /** Reads the receiver's rows, keeps their order while the cursor is on, and sets the number of sub-pages */
    private refreshRows(): void {
        const fresh = receiverRows(this.props.gps).slice(0, MAX_ROWS);
        if (this.cursorController.cursorActive) {
            const kept: SatelliteRow[] = [];
            for (const row of this.rows) {
                const now = fresh.find(r => r.prn === row.prn);
                if (now !== undefined) {
                    kept.push(now);
                }
            }
            const added = fresh.filter(r => !this.rows.some(row => row.prn === r.prn)).sort(byPrn);
            this.rows = kept.concat(added);
        } else {
            this.rows = fresh.slice().sort(byPrn);
        }
        this.numPages = Math.max(1, Math.ceil(this.rows.length / ROWS_PER_SUBPAGE));
        if (this.currentPage >= this.numPages) {
            //The sub-page shown has no row left: the last one that has
            this.currentPage = this.numPages - 1;
        }
    }

    /** Gives the fields and the texts the rows of the sub-page shown */
    private layoutRows(): void {
        for (let i = 0; i < ROWS_PER_SUBPAGE; i++) {
            const row = this.rows[this.currentPage * ROWS_PER_SUBPAGE + i];
            const field = this.children.get(`sv${i}` as 'sv0');
            field.prn = row === undefined ? null : row.prn;
            field.isReadonly = row === undefined;
            this.children.get(`rest${i}` as 'rest0').text = row === undefined
                ? (this.currentPage === 0 ? EMPTY_FIRST : EMPTY_LATER)
                : this.rowText(row);
        }
    }

    /** The cells of a row after the SV number: columns 3 to 16 */
    private rowText(row: SatelliteRow): string {
        const heard = row.trackedSincePowerOn;
        //Not implied by the state: the receiver marks what it acquires right after the SDK's update (GPS.markTracked), but
        //a spoofer's fake satellite can be in use and is never marked (SatelliteRow.trackedSincePowerOn)
        const trackedNow = heard && ACQUIRED_STATES.has(row.state) && !this.props.gps.signals.isLost(row.prn);
        const star = trackedNow ? ' ' : '*';
        const health = row.deselected ? 'Ds' : heard ? 'Gd' : '--';
        const signal = heard ? String(signalDigit(row.snr)) : '-';
        //The receiver's elevation is 90 at most (ReceiverStatus.toElevation), so the rounded value fits the two cells
        const elevation = row.elevationDeg === null ? '--' : String(Math.round(row.elevationDeg)).padStart(2, ' ');
        const azimuth = row.azimuthDeg === null ? '---' : String(Math.round(row.azimuthDeg) % 360).padStart(3, ' ');
        return `${star} ${health}  ${signal} ${elevation} ${azimuth}`;
    }
}
