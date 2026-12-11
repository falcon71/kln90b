import {Facility, FacilitySearchType, FSComponent, NodeReference, VNode} from '@microsoft/msfs-sdk';
import {TickController} from "@klncore/TickController";
import {reportErrors} from "@klncore/ErrorEvent";
import {firstInDatabase, isInDatabase} from "@klncore/data/navdata/DatabaseVor";
import {EnterResult, Field} from "../../pages/CursorController";
import {NO_CHILDREN, PageProps} from "../../pages/Page";
import {CursorLook, showFieldLook} from "../FieldLook";
import {cellOffers, compareIdents, openingChar, stepChar, withChar} from "../IdentCells";
import {waypointTypeOfIcao} from "../../data/navdata/WaypointTypes";

/** The cells of the field */
const CELLS = 5;
const BLANK = ' '.repeat(CELLS);
/** The results a fill-in asks for, as the page ident's search */
const SEARCH_SIZE = 100;
/** The results the look-up at ENT asks for */
const LOOKUP_SIZE = 99;

export interface WaypointEditorOptions {
    /** What the closed field shows; null: the cells of `empty` */
    value: () => Facility | null;
    /**
     * The letter after the value's ident in the closed field, read at each display tick: the suffix of an approach copy
     * the Direct To page's default names (`UGf`, `RW23m`; the KLN 89 trainer, 2026-12-10). Shown only while the ident
     * and the suffix fit the five cells; none when not given
     */
    suffix?: () => string;
    /**
     * Whether the suffix stays lit while the ident flashes under the cursor: OTH 3's destination (`MA12m`, only `MA12`
     * flashing; the KLN 89 trainer, 2026-12-11). False when not given: the suffix is part of the field's text and flashes
     * with it (the Direct To page's default)
     */
    steadySuffix?: boolean;
    /**
     * The five cells of the closed field without a value; five blanks when not given (the underscores of INT 2). A
     * function is read at each display tick (CAL 1's `P.Pos` or `_____`)
     */
    empty?: string | (() => string);
    /**
     * While true, the closed field presents its value for ENT, as a default of the Direct To page (3-33; the KLN 89
     * trainer, 2026-12-06): in reverse video instead of the underline, dark as a whole on the dark tick, and
     * isEnterAccepted() is true, so that the Ent prompt flashes. The owner handles CLR and ENT on the closed field
     * itself. False when not given
     */
    presented?: () => boolean;
    /** Told when an entry opens and drops the value shown: by the first click or the first key of the PC keyboard */
    opened?: () => void;
    /** The approved or accepted waypoint */
    entered: (facility: Facility) => void;
    /**
     * Told when an entry, or the approval or the creation it waits for, ends without a waypoint: CLR, CRSR, the cursor
     * leaving the field, the approval's CLR or its outer knob, the creation's CLR, no choice on the Duplicate Waypoint
     * page. Not after `entered`. The rows of a flight plan drop their entry row here (#310)
     */
    closed?: () => void;
    /**
     * CLR while no entry is open and no approval waits: returns whether the owner handled it, and the cursor stays. CAL 1
     * and CAL 2 put `P.Pos` in and take it out (4-22; the KLN 89 trainer, 2026-12-09). Without it CLR on the closed field
     * does nothing
     */
    clearClosed?: () => boolean;
    /** True: WaypointConfirmPage before entered() */
    approval: boolean;
    /**
     * What an ident that no waypoint has does at ENT: 'creation' (the creation of a user waypoint with the ident,
     * UserWaypointCreationPage, ending in the approval), or the owner's callback
     */
    unknown: 'creation' | (() => void);
    /**
     * Chooses among the waypoints that all have the ident, nearest to the present position first; null when the pilot
     * chooses none: the Duplicate Waypoint page (MainPage.selectDuplicateWaypoint)
     */
    duplicates: (ident: string, facilities: Facility[]) => Promise<Facility | null>;
    /**
     * Asked once the ident has resolved to one waypoint (after `duplicates`), before the approval: false closes the entry
     * with the old value, as no choice on the Duplicate Waypoint page does. The Direct To page asks here how an approach
     * fix is used (ApproachWaypointUsePage; KLN 89 3-33 note; the KLN 89 trainer, 2026-12-10). Not asked for a waypoint
     * the creation of a user waypoint made. Without it the entry goes on at once
     */
    chooseUse?: (facility: Facility) => Promise<boolean>;
}

/**
 * The ident field of an entry that is not tied to a waypoint type: the ident of SET 1, `WPT:` of the Initialization
 * page, `Ref` of INT 2 (3-6, 3-19; spec of session 4, section 7; the KLN 89 trainer, 2026-12-04 and 2026-12-05). One
 * cursor stop of five cells. Not the KLN 89's Editor, whose parts have no fill-in.
 *
 * - **Closed** it shows the owner's value, or five blanks; with the cursor it is underlined as a whole, and on the dark
 *   tick the characters go dark and the underline stays (a data field, FieldLook).
 * - **Open** the cell under the cursor is in reverse video and the other four underlined; on the dark tick the
 *   cursor cell goes dark as a whole and the other four characters go dark with their underline lit, all on one clock
 *   (the trainer, 2026-12-05; the maintainer's look at it on the Initialization page and SET 1, 2026-12-05).
 * - **The first inner click** of every entry starts at the SET 5 character, clockwise the character and counter-clockwise
 *   the one before it, also when the field shows an ident: that ident is dropped (the trainer, 2026-12-05). Every click
 *   after it steps the cell under the cursor (IdentCells.ts). A page ident has another rule (WaypointSelector).
 * - **The fill-in** after every click: the first ident in alphanumeric order of all waypoint types that starts with the
 *   cells up to the cursor fills the cells after it (3-14; IdentCells.compareIdents; spec of session 4, section 11: the
 *   trainer's own cross-type order is not taken); a VOR that is not in the database is skipped, as on the KLN 90B
 *   (#489), and so is a facility the unit has no page for (a runway, a visual point; WaypointTypes). Without a match the cells after the cursor are blank, and a prefix with a blank searches nothing.
 *   A later click, ENT and the end of the entry drop the answer of an earlier one.
 * - **The outer knob** moves the cursor cell by cell and stops at the first and the last cell.
 * - **ENT** waits for a fill-in that has not answered yet, as the real unit's fill-in is immediate, and then looks the
 *   filled ident up exactly, nearest to the present position first, the VORs that are not in the database
 *   left out. One waypoint: go on with it. Several: the owner's `duplicates` chooses. None: the owner's `unknown`.
 *   An owner's `chooseUse` is asked before going on with the waypoint. Going on is the approval (WaypointConfirmPage)
 *   and then `entered`, or `entered` at once. The cursor stays on the field; the owner moves it.
 * - **CLR** closes the entry with the old value and the cursor stays; CRSR does the same and turns the cursor off. On
 *   the closed field CLR goes to the owner's `clearClosed`, when it has one.
 * - **A key of the PC keyboard** (keyboard mode) sets the cell under the cursor as a click to it would, and the cursor
 *   moves a cell right (keyboard()).
 * - **A presented value** (the option `presented`, the default of the Direct To page) shows in reverse video and goes
 *   dark as a whole, and takes ENT; its owner handles CLR and ENT on it.
 */
export class WaypointEditor implements Field {
    readonly children = NO_CHILDREN;
    public isFocused = false;
    public isReadonly = false;

    /** Whether an entry is open */
    private open = false;
    /** Whether the approval of the entry's waypoint shows */
    private awaiting = false;
    /** The cells of the open entry */
    private cells = BLANK;
    /** The cell under the cursor of the open entry */
    private cursor = 0;
    /** Counts the clicks, the ENTs and the ends of entries, so that an answer for an older one changes nothing */
    private searchCount = 0;
    /** The fill-in of the latest click while it has not answered; ENT waits for it */
    private pendingFill: Promise<void> | null = null;

    private readonly beforeRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly activeRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly afterRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    /** The steady suffix of the closed field and the cells after it (WaypointEditorOptions.steadySuffix) */
    private readonly suffixRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    constructor(private readonly props: PageProps, private readonly options: WaypointEditorOptions) {
    }

    /** An entry is open, or its waypoint waits for the approval */
    public get isEntered(): boolean {
        return this.open || this.awaiting;
    }

    /**
     * The closed field's text in two parts: the cells that flash under the cursor, and a steady suffix with the cells
     * after it (WaypointEditorOptions.steadySuffix), else an empty second part
     */
    private closedParts(): [string, string] {
        const value = this.options.value();
        if (value !== null) {
            const ident = value.icaoStruct.ident;
            const suffix = this.options.suffix?.() ?? '';
            const withSuffix = ident + suffix;
            if (withSuffix.length > CELLS) {
                //A five-letter ident keeps its cells and the suffix gives way (a call: the trainer showed no such default)
                return [ident.padEnd(CELLS, ' ').substring(0, CELLS), ''];
            }
            if (this.options.steadySuffix === true && suffix !== '') {
                return [ident, suffix.padEnd(CELLS - ident.length, ' ')];
            }
            return [withSuffix.padEnd(CELLS, ' '), ''];
        }
        const empty = this.options.empty;
        return [typeof empty === 'function' ? empty() : (empty ?? BLANK), ''];
    }

    /** Whether the closed field presents its value (WaypointEditorOptions.presented) */
    private isPresented(): boolean {
        return !this.open && !this.awaiting && (this.options.presented?.() ?? false);
    }

    public render(): VNode {
        const [main, steady] = this.closedParts();
        return (<span>
            <span ref={this.beforeRef} class={this.isPresented() ? 'inverted' : this.isFocused ? 'underlined' : ''}>{main}</span>
            <span ref={this.activeRef}></span>
            <span ref={this.afterRef}></span>
            <span ref={this.suffixRef} class={this.isFocused ? 'underlined' : ''}>{steady}</span>
        </span>);
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(this.beforeRef, this.activeRef, this.afterRef, this.suffixRef)) {
            return;
        }
        const [main, steady] = this.closedParts();
        const [before, active, after, suffix] = this.open
            ? [this.cells.substring(0, this.cursor), this.cells.charAt(this.cursor), this.cells.substring(this.cursor + 1), '']
            : [main, '', '', steady];
        WaypointEditor.show(this.beforeRef.instance, before);
        WaypointEditor.show(this.activeRef.instance, active);
        WaypointEditor.show(this.afterRef.instance, after);
        WaypointEditor.show(this.suffixRef.instance, suffix);
        //The steady suffix keeps its underline and its letter lit on the dark tick (the trainer, 2026-12-11: only MA12 flashed)
        this.suffixRef.instance.classList.toggle('underlined', this.isFocused && !this.open && suffix !== '');

        //A presented value is in reverse video and goes dark as a whole, as the approval's ident (the trainer, 2026-12-06)
        const presented = this.isPresented();
        showFieldLook(this.beforeRef.instance, this.isFocused && !presented, blink, CursorLook.UnderlineStaysLit);
        this.beforeRef.instance.classList.toggle('inverted', presented);
        if (presented) {
            this.beforeRef.instance.classList.toggle('blink', this.isFocused && blink);
        }
        showFieldLook(this.afterRef.instance, this.open, blink, CursorLook.UnderlineStaysLit);
        //The reverse cell goes dark as a whole on the dark tick, together with the other cells' characters (the trainer)
        this.activeRef.instance.classList.toggle('inverted', this.open);
        this.activeRef.instance.classList.toggle('blink', this.open && blink);
    }

    private static show(element: HTMLElement, text: string): void {
        if (element.textContent !== text) {
            element.textContent = text;
        }
    }

    public setFocused(focused: boolean): void {
        if (!focused) {
            this.close();
        }
        this.isFocused = focused;
    }

    /** Closes an open entry or a pending approval with the old value; an answer still to come changes nothing */
    public cancel(): void {
        this.close();
    }

    /**
     * Ends the entry and drops an answer still to come
     * @param withWaypoint whether the entry ends with a waypoint, which goes to `entered` next; else `closed` is told
     *                     when an entry or its approval was open
     */
    private close(withWaypoint: boolean = false): void {
        const ended = this.open || this.awaiting;
        this.searchCount++;
        this.pendingFill = null;
        this.open = false;
        this.awaiting = false;
        if (ended && !withWaypoint) {
            this.options.closed?.();
        }
    }

    /**
     * The cells of the open entry and the cell under its cursor, for an owner that draws the entry itself (the row of a
     * flight plan, FlightplanRow); null while no entry is open
     */
    public openEntryCells(): { cells: string, cursor: number } | null {
        return this.open ? {cells: this.cells, cursor: this.cursor} : null;
    }

    public innerLeft(): boolean {
        return this.click(-1);
    }

    public innerRight(): boolean {
        return this.click(1);
    }

    private click(direction: -1 | 1): boolean {
        let char: string;
        if (!this.open) {
            //Every entry starts at SET 5, and the ident shown is dropped (the trainer, 2026-12-05)
            this.openEntry();
            char = openingChar(this.props.userSettings.getSetting('defaultFirstCharacter').get(), direction);
        } else {
            char = stepChar(this.cursor, this.cells.charAt(this.cursor), direction);
        }
        this.type(char);
        return true;
    }

    /** Opens an entry on the first cell, the cells blank: the ident shown is dropped */
    private openEntry(): void {
        this.open = true;
        this.cursor = 0;
        this.cells = BLANK;
        this.options.opened?.();
    }

    /**
     * Sets the cell under the cursor to a character, with the fill-in: a click's own step and a key of the PC keyboard
     * both end here
     */
    private type(char: string): void {
        const prefix = withChar(this.cells, this.cursor, char);
        this.cells = prefix.padEnd(CELLS, ' ');
        const count = ++this.searchCount;
        this.pendingFill = null;
        if (prefix.indexOf(' ') === -1) {
            const fill = this.fillIn(prefix, count);
            this.pendingFill = fill;
            const done = () => {
                if (this.pendingFill === fill) {
                    this.pendingFill = null;
                }
            };
            fill.then(done, done);
            reportErrors(fill, this.props.bus);
        }
    }

    /**
     * Fills the cells after the cursor with the first waypoint that starts with the prefix. The search is a prefix
     * search: the sim's answers start with the prefix (klncore Scanlist relies on it too), and the loader adds only the
     * user waypoints that do, so no filter of the prefix is needed here, as in WaypointSelector
     */
    private async fillIn(prefix: string, count: number): Promise<void> {
        const icaos = (await this.props.facilityLoader.searchByIdentWithIcaoStructs(FacilitySearchType.All, prefix, SEARCH_SIZE))
            .filter(icao => waypointTypeOfIcao(icao) !== null)
            .sort(compareIdents);
        if (count !== this.searchCount) {
            return;
        }
        const first = await firstInDatabase(this.props.facilityLoader, icaos);
        if (count !== this.searchCount || first === null) {
            return;
        }
        this.cells = first.ident.padEnd(CELLS, ' ').substring(0, CELLS);
    }

    public outerLeft(): boolean {
        if (!this.open) {
            return false;
        }
        this.cursor = Math.max(0, this.cursor - 1);
        return true;
    }

    public outerRight(): boolean {
        if (!this.open) {
            return false;
        }
        this.cursor = Math.min(CELLS - 1, this.cursor + 1);
        return true;
    }

    public isEnterAccepted(): boolean {
        return this.open || this.isPresented();
    }

    public async enter(): Promise<EnterResult> {
        if (!this.open) {
            return EnterResult.Not_Handled;
        }
        if (this.pendingFill !== null) {
            //The real unit's fill-in is immediate, so ENT always sees the filled ident. A click, CLR, CRSR or a power-off
            //while it answers ends the wait with nothing. Of two ENTs during the wait, the first one to go on counts the
            //search, which ends the second one's wait with nothing: exactly one look-up
            const fillCount = this.searchCount;
            await this.pendingFill.catch(() => undefined);
            if (fillCount !== this.searchCount) {
                return EnterResult.Not_Handled;
            }
        }
        //A fill-in still to come no longer changes the ident looked up
        const count = ++this.searchCount;
        const ident = this.cells.replace(/\s+$/, ''); //Coherent GT has no trimEnd
        const facilities = await this.lookUp(ident);
        if (count !== this.searchCount) {
            return EnterResult.Not_Handled;
        }
        if (facilities.length === 0) {
            if (this.options.unknown === 'creation') {
                this.startCreation(ident);
            } else {
                this.options.unknown();
            }
            return EnterResult.Handled_Keep_Focus;
        }
        let facility: Facility | null = facilities[0];
        if (facilities.length > 1) {
            facility = await this.options.duplicates(ident, facilities);
            if (count !== this.searchCount) {
                return EnterResult.Not_Handled;
            }
            if (facility === null) {
                this.close();
                return EnterResult.Handled_Keep_Focus;
            }
        }
        if (this.options.chooseUse !== undefined) {
            const chosen = await this.options.chooseUse(facility);
            //Kept in step with the duplicates branch. No key of the panel reaches it: the use page holds the keys while it
            //waits, and every way it ends answers before a new entry can start. Only a page destroyed meanwhile (a
            //power-off, which cancels this editor) can, and then nothing more may happen
            if (count !== this.searchCount) {
                return EnterResult.Not_Handled;
            }
            if (!chosen) {
                this.close();
                return EnterResult.Handled_Keep_Focus;
            }
        }
        this.goOn(facility);
        return EnterResult.Handled_Keep_Focus;
    }

    /**
     * The waypoints with exactly this ident, nearest to the present position first, without the VORs that are not in the
     * database and the facilities the unit has no page for. The receiver's position is used also without a fix: it is the last one it had
     */
    private async lookUp(ident: string): Promise<Facility[]> {
        const position = this.props.gps.coords;
        const found = await this.props.facilityLoader.findNearestFacilitiesByIdent(FacilitySearchType.All, ident, position.lat, position.lon, LOOKUP_SIZE);
        return found.filter(facility => waypointTypeOfIcao(facility.icaoStruct) !== null && isInDatabase(facility));
    }

    /** The approval, or the waypoint to the owner at once */
    private goOn(facility: Facility): void {
        if (!this.options.approval) {
            this.close(true);
            this.options.entered(facility);
            return;
        }
        const count = this.searchCount;
        const answer = (approved: boolean) => {
            if (count !== this.searchCount) {
                return;
            }
            this.close(approved);
            if (approved) {
                this.options.entered(facility);
            }
        };
        const shown = this.props.pageManager.getMainPage()!.showWaypointConfirmation(facility, this, {
            approved: () => answer(true),
            cleared: () => answer(false),
        });
        if (shown) {
            this.open = false;
            this.awaiting = true;
        }
    }

    /**
     * The creation of a user waypoint with the ident (UserWaypointCreationPage; spec of session 6, section 7): the entry
     * waits for it as for an approval. A waypoint it creates or finds goes on to the approval; CLR on its choices closes
     * the entry with the old value
     */
    private startCreation(ident: string): void {
        const count = this.searchCount;
        this.props.pageManager.getMainPage()!.startUserWaypointCreation(ident, this, {
            created: facility => {
                if (count === this.searchCount) {
                    this.goOn(facility);
                }
            },
            cleared: () => {
                if (count === this.searchCount) {
                    this.close();
                }
            },
        });
        this.open = false;
        this.awaiting = true;
    }

    public clear(): boolean {
        if (!this.open) {
            return !this.awaiting && (this.options.clearClosed?.() ?? false);
        }
        this.close();
        return true;
    }

    public isClearAccepted(): boolean {
        return this.open || (!this.awaiting && this.options.clearClosed !== undefined);
    }

    /**
     * A key of the PC keyboard sets the cell under the cursor as a click to that character would, with the fill-in, and
     * the cursor moves one cell right, not past the last (spec of session 4, section 7). The first key of an entry
     * starts it with that key, not with the SET 5 character, and drops the ident shown, as the first click does. A key
     * the cell does not offer (a blank on the first cell) changes nothing, also on a closed field
     */
    public keyboard(key: string): boolean {
        if (this.awaiting || !cellOffers(this.open ? this.cursor : 0, key)) {
            return false;
        }
        if (!this.open) {
            this.openEntry();
        }
        this.type(key);
        this.cursor = Math.min(CELLS - 1, this.cursor + 1);
        return true;
    }
}
