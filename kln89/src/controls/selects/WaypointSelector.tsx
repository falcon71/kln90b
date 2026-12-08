import {
    Facility,
    FacilitySearchType,
    FacilitySearchTypeLatLon,
    FacilityType,
    FSComponent,
    ICAO,
    IcaoValue,
    NodeReference,
    VNode,
} from '@microsoft/msfs-sdk';
import {EnterResult, Field} from "../../pages/CursorController";
import {NO_CHILDREN, PageProps, UiElement, UIElementChildren} from "../../pages/Page";
import {WaypointPageState} from "../../data/VolatileMemory";
import {TickController} from "@klncore/TickController";
import {reportErrors} from "@klncore/ErrorEvent";
import {CursorLook, showFieldLook} from "../FieldLook";
import {cellOffers, compareIdents, openingChar, stepChar, withChar} from "../IdentCells";
import {ScratchpadMessage, showScratchpad} from "../StatusColumn";

/** The results asked for by a click's search, as on the KLN 90B */
const SEARCH_SIZE = 100;
/** The scratchpad message for an ident that more than one waypoint of the type has (C-1) */
const DUP_IDENT: ScratchpadMessage = ['Dup', 'Ident'];

/**
 * One cell of the page ident: a cursor stop of its own, underlined as one cell, of which only the character flashes
 * (the KLN 89 trainer, 2026-12-05). The inner knob gives the click to the selector.
 */
export class IdentCell implements Field {
    readonly children = NO_CHILDREN;
    public isEntered = false;
    public isFocused = false;
    public isReadonly = false;
    private readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    /**
     * @param selector the ident the cell belongs to
     * @param index the cell's index in the ident, 0 for the first
     */
    constructor(private readonly selector: WaypointSelector<any>, public readonly index: number) {
    }

    /** The character the cell shows */
    public get char(): string {
        return this.selector.shownIdent().charAt(this.index);
    }

    public render(): VNode {
        const look = this.selector.approval ? 'inverted' : this.isFocused ? 'underlined' : '';
        return (<span ref={this.ref} class={look}>{this.char}</span>);
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(this.ref)) {
            return;
        }
        const char = this.char;
        if (this.ref.instance.textContent !== char) {
            this.ref.instance.textContent = char;
        }
        if (this.selector.approval) {
            //The ident of a waypoint shown for its approval: reverse video over the whole field, flashing as a block (the
            //KLN 89 trainer, 2026-12-05)
            this.ref.instance.classList.add('inverted');
            this.ref.instance.classList.toggle('blink', blink);
            return;
        }
        //With the knob pulled, the cells from the cursor to the end flash as one block, in the look of a data field
        const block = this.selector.scanBlockStart();
        const inBlock = block !== null && this.index >= block;
        showFieldLook(this.ref.instance, this.isFocused || inBlock, blink, CursorLook.UnderlineStaysLit);
    }

    public setFocused(focused: boolean): void {
        this.isFocused = focused;
    }

    public innerLeft(): boolean {
        this.selector.click(this.index, -1);
        return true;
    }

    public innerRight(): boolean {
        this.selector.click(this.index, 1);
        return true;
    }

    public outerLeft(): boolean {
        return false;
    }

    public outerRight(): boolean {
        return false;
    }

    /** No Ent prompt, and ENT does nothing on a waypoint page's ident (#354, the trainer) */
    public isEnterAccepted(): boolean {
        return false;
    }

    public enter(): Promise<EnterResult> {
        return Promise.resolve(EnterResult.Not_Handled);
    }

    public isClearAccepted(): boolean {
        return false;
    }

    public clear(): boolean {
        return false;
    }

    /**
     * A key of the PC keyboard sets the cell as a click to that character would, and the cursor moves to the next cell,
     * not past the last one: the cells are cursor stops of their own (spec of session 4, sections 7 and 9). A key the
     * cell does not offer (a blank on the first cell) changes nothing
     */
    public keyboard(key: string): boolean {
        if (!cellOffers(this.index, key)) {
            return false;
        }
        this.selector.type(this.index, key);
        if (this.index < this.selector.length - 1) {
            this.selector.focusCell(this.selector.cell(this.index + 1));
        }
        return true;
    }
}

/** The facility type a search type finds */
function facilityTypeOf(searchType: FacilitySearchType): FacilityType {
    switch (searchType) {
        case FacilitySearchType.Airport:
            return FacilityType.Airport;
        case FacilitySearchType.Vor:
            return FacilityType.VOR;
        case FacilitySearchType.Ndb:
            return FacilityType.NDB;
        case FacilitySearchType.Intersection:
            return FacilityType.Intersection;
        case FacilitySearchType.User:
            return FacilityType.USR;
        default:
            throw new Error(`No waypoint page searches the type ${searchType}`);
    }
}

/**
 * The ident of a waypoint page, APT, VOR, NDB and INT (3-13, 3-14, 3-21; spec of session 4, section 7): one cell per
 * character, each a cursor stop. The inner knob on a cell steps its character (IdentCells.ts) and searches the first
 * waypoint of the page's type whose ident starts with the cells up to the cursor; the waypoint fills the cells after
 * the cursor. Without a match the cells after the cursor are blank. Every result goes to the page at once, without
 * ENT: a waypoint, or the typed ident when nothing matches. A prefix with a blank searches nothing.
 *
 * The ident shown is the page's (WaypointPageState.ident); while a click's search runs the cells show the prefix
 * clicked, and the page keeps its waypoint until the answer. A later click, a scan or leaving the page makes the answer
 * of an earlier click stale: a counter drops it, as InitializationPage.searchCount does.
 *
 * The first click on the blank first cell of an empty ident starts at the SET 5 character (openingChar); on an ident
 * shown it steps from the character there (the trainer, 2026-12-05: SET 5 has no effect on a waypoint page that shows
 * an ident). A click on a later cell while an earlier one is blank (the cursor moved right on an empty ident) steps that
 * cell from its blank, A clockwise and 9 counter-clockwise, and shows what was typed with the dashes: a prefix with a
 * blank searches nothing (a call; no source shows it). The untyped ident field (WaypointEditor) has another rule, so it
 * is a class of its own.
 *
 * When more waypoints of the type have the ident a click found, the page gets the one nearest to the present position
 * and the scratchpad shows `Dup` / `Ident` (C-1), once per click; the others are reached by the scan (spec of session 4,
 * sections 7 and 11). A scan that arrives at such an ident shows no message: the spec puts the message on the
 * selector's change, and it would cost a look-up per scan step (a call).
 *
 * With the inner knob pulled and the cursor on a cell, the cells from the cursor to the end flash as one block, and the
 * page scans within the idents that share the cells before it (WaypointPage.scanEvent).
 */
export abstract class WaypointSelector<T extends Facility> implements UiElement {
    readonly children: UIElementChildren<Record<string, IdentCell>>;
    /** The facility type of the page's waypoints */
    public readonly facilityType: FacilityType;
    /**
     * Whether the page shows a waypoint for its approval (WaypointConfirmPage): the cells are in reverse video and flash
     * as a block. The page sets it once, when it builds the selector
     */
    public approval = false;
    /**
     * Puts the page's cursor on a cell, after a key typed into the cell before it. The page sets it when it builds the
     * selector (WaypointPage.withLook); a selector of a page without a cursor (the approval) never gets a key
     */
    public focusCell: (cell: IdentCell) => void = () => undefined;
    /** The prefix of the click whose search runs; null while none runs */
    private pending: string | null = null;
    /** Counts the clicks and the cancels, so that the answer of an older click than the latest is dropped */
    private searchCount = 0;

    /**
     * @param props the services: the facility loader, SET 5, the bus for errors
     * @param length the cells of the ident: 3 for a VOR or an NDB, 4 for an airport, 5 for an intersection
     * @param searchType the type the page shows
     * @param state the page's state, whose ident the cells show
     * @param changed called with the waypoint a click found and its ident, or with null and the typed ident
     */
    protected constructor(protected readonly props: PageProps,
                          public readonly length: 3 | 4 | 5,
                          private readonly searchType: FacilitySearchType,
                          private readonly state: WaypointPageState,
                          private readonly changed: (facility: T | null, ident: string) => void) {
        this.facilityType = facilityTypeOf(searchType);
        const cells: Record<string, IdentCell> = {};
        for (let i = 0; i < length; i++) {
            cells[`ident${i}`] = new IdentCell(this, i);
        }
        this.children = new UIElementChildren<Record<string, IdentCell>>(cells);
    }

    /** The cells as they show: the prefix of a search that runs, else the page's ident, blank padded */
    public shownIdent(): string {
        return (this.pending ?? this.state.ident).padEnd(this.length, ' ').substring(0, this.length);
    }

    /** Takes every cell out of the cursor's stops, for good: the ident of an ACT page (KLN 89 4-11; #546) */
    public makeReadonly(): void {
        for (let i = 0; i < this.length; i++) {
            this.cell(i).isReadonly = true;
        }
    }

    /** The cell at the index */
    public cell(index: number): IdentCell {
        return this.children.get(`ident${index}`);
    }

    /** The index of the cell with the cursor, or null */
    public focusedCell(): number | null {
        for (let i = 0; i < this.length; i++) {
            if (this.cell(i).isFocused) {
                return i;
            }
        }
        return null;
    }

    /**
     * The first cell of the block the scan within a prefix shows while the inner knob is pulled: the cell with the cursor
     * (3-23, 3-24; spec of session 4, section 7). Null while the knob is pushed in or the cursor is not on the ident
     */
    public scanBlockStart(): number | null {
        return this.props.hardware.isScanPulled ? this.focusedCell() : null;
    }

    /** Whether a click's search runs */
    public isSearching(): boolean {
        return this.pending !== null;
    }

    /**
     * Drops the answer of the click whose search runs, for a scan that changes the waypoint, and for a page that is left
     * or destroyed at a power-off
     */
    public cancel(): void {
        this.searchCount++;
        this.pending = null;
    }

    /** Whether the facility is one of the page's: its type, and what the selector accepts */
    public accepts(facility: Facility): facility is T {
        return ICAO.getFacilityTypeFromValue(facility.icaoStruct) === this.facilityType && this.isValidResult(facility);
    }

    /**
     * A click of the inner knob on a cell
     * @param cell the cell's index
     * @param direction 1 clockwise, -1 counter-clockwise
     */
    public click(cell: number, direction: -1 | 1): void {
        const shown = this.shownIdent();
        //A blank first cell opens at SET 5; a later cell steps from its blank as every later cell does
        const char = cell === 0 && shown.charAt(0) === ' '
            ? openingChar(this.props.userSettings.getSetting('defaultFirstCharacter').get(), direction)
            : stepChar(cell, shown.charAt(cell), direction);
        this.type(cell, char);
    }

    /**
     * Sets a cell to a character, with the search and the fill-in of a click: a click's own step and a key of the PC
     * keyboard both end here
     * @param cell the cell's index
     * @param char the character, one the cell offers
     */
    public type(cell: number, char: string): void {
        const shown = this.shownIdent();
        const prefix = withChar(shown, cell, char);
        const count = ++this.searchCount;
        if (prefix.indexOf(' ') !== -1) {
            //A blank cell searches nothing (the trainer, 2026-12-05)
            this.pending = null;
            this.changed(null, prefix);
            return;
        }
        this.pending = prefix;
        reportErrors(this.search(prefix, count), this.props.bus);
    }

    private async search(prefix: string, count: number): Promise<void> {
        try {
            const icaos = (await this.props.facilityLoader.searchByIdentWithIcaoStructs(this.searchType, prefix, SEARCH_SIZE)).sort(compareIdents);
            for (const icao of icaos) {
                if (count !== this.searchCount) {
                    return;
                }
                const facility = await this.props.facilityLoader.tryGetFacility(ICAO.getFacilityTypeFromValue(icao), icao);
                if (count !== this.searchCount) {
                    return;
                }
                if (facility !== null && this.accepts(facility)) {
                    const duplicates = await this.duplicates(facility.icaoStruct.ident);
                    if (count !== this.searchCount) {
                        return;
                    }
                    const shown = duplicates.length > 1 ? duplicates[0] : facility;
                    this.pending = null;
                    this.changed(shown, shown.icaoStruct.ident);
                    if (duplicates.length > 1) {
                        showScratchpad(this.props.bus, DUP_IDENT);
                    }
                    return;
                }
            }
            if (count === this.searchCount) {
                this.pending = null;
                this.changed(null, prefix);
            }
        } catch (e) {
            if (count === this.searchCount) {
                this.pending = null;
            }
            throw e;
        }
    }

    /**
     * The waypoints of the page's type with exactly this ident, the nearest to the present position first (the KLN 90B's
     * WaypointEditor looks up an ident the same way). The receiver's position is used also without a fix: it is the last
     * one it had
     */
    private async duplicates(ident: string): Promise<T[]> {
        const position = this.props.gps.coords;
        const found = await this.props.facilityLoader.findNearestFacilitiesByIdent(this.searchType as FacilitySearchTypeLatLon, ident, position.lat, position.lon, SEARCH_SIZE);
        return found.filter((facility: Facility): facility is T => this.accepts(facility));
    }

    /** Whether a waypoint the search found may show; a VOR selector takes only the VORs of the database */
    protected isValidResult(facility: Facility): boolean {
        return true;
    }

    public render(): VNode {
        return (<span>{...this.children.getall().map(c => c.render())}</span>);
    }

    public tick(blink: boolean): void {
    }
}
