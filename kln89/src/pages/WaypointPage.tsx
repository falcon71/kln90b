import {Facility, ICAO, IcaoValue} from "@microsoft/msfs-sdk";
import {reportErrors} from "@klncore/ErrorEvent";
import {MAX_SCROLL_SPEED, Scanlist} from "@klncore/data/navdata/Scanlist";
import {buildIcaoStructIdentOnly} from "@klncore/data/navdata/IcaoBuilder";
import {SavedWaypoint} from "@klncore/data/SavedWaypoint";
import {PageProps} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {WaypointPageState} from "../data/VolatileMemory";
import {WaypointSelector} from "../controls/selects/WaypointSelector";

type ScrollDirection = -1 | 1;

/** Events closer than this, in ms, in the same direction speed the scan up */
const SPEEDSTEP = 350;
/** The factor of the speed-up per event */
const SPEEDSTEP_SIZE = 1.5;

/**
 * The scan with the pulled inner knob and the cursor off (3-23): the KLN 90B's ScanHandler (kln90b/src/pages/right/
 * WaypointPage.tsx), with its speed-up. The faster the knob turns, the faster the scan: only single events arrive, so
 * the speed grows by 1.5 with each event in the same direction within 350 ms.
 *
 * The KLN 90B drops an event while a step runs. This one takes every event: a step starts where the step before it
 * arrived, so two quick clicks are two steps, and only the latest step's waypoint is shown; a counter drops the answers
 * of the older ones. A step that reaches the end of the list arrives where it started. Once the latest step has settled
 * (its waypoint shown, or nothing to show), the next one starts from the page's waypoint again.
 *
 * How a step moves through the list is the page's (WaypointPage.scanNext), so that the scan within a prefix with the
 * cursor on uses the same handler. Each step carries its prefix, taken when its event came.
 */
class ScanHandler {
    private count = 0;
    /** Where the latest step arrives, while it has not settled; null when the page's waypoint is the start */
    private position: Promise<IcaoValue> | null = null;
    private lastScrollTime: number = 0;
    private lastScrollSpeed: number = 1;
    private lastScrollDirection: ScrollDirection = 1;

    /**
     * @param next the entry the given number of entries from the start, negative backwards, within the idents that
     * start with the prefix, or null when there is none
     */
    constructor(private readonly next: (from: IcaoValue, steps: number, prefix: string) => Promise<IcaoValue | null>) {
    }

    /**
     * Steps the list
     * @param start where the step starts unless a step before it has not been shown yet
     * @param direction 1 clockwise, -1 counter-clockwise
     * @param prefix the step stays within the idents that start with it; empty for the whole list
     * @returns where the step arrives and its count, for isCurrent
     */
    public async step(start: IcaoValue, direction: ScrollDirection, prefix: string): Promise<{ icao: IcaoValue, count: number }> {
        const speed = this.getScrollSpeed(direction);
        const count = ++this.count;
        const from = this.position ?? Promise.resolve(start);
        const arrives = from.then(async icao => (await this.next(icao, speed, prefix)) ?? icao);
        //A step whose list fails starts the next one where this one started
        this.position = arrives.catch(() => from);
        return {icao: await arrives, count};
    }

    /** Whether no step started after the one with the count, and none was canceled */
    public isCurrent(count: number): boolean {
        return count === this.count;
    }

    /**
     * The page has shown the waypoint of the step with the count, or has nothing to show for it. After the latest step,
     * the next one starts from the page's waypoint
     */
    public settled(count: number): void {
        if (count === this.count) {
            this.position = null;
        }
    }

    /** Drops the steps that run, and starts the next one from the page's waypoint: the waypoint changed otherwise */
    public cancel(): void {
        this.count++;
        this.position = null;
    }

    private getScrollSpeed(direction: ScrollDirection): number {
        let speed: number = 1;
        const now = Date.now();
        if (this.lastScrollDirection === direction && now - this.lastScrollTime <= SPEEDSTEP) {
            speed = this.lastScrollSpeed * SPEEDSTEP_SIZE;
        }
        this.lastScrollDirection = direction;
        this.lastScrollTime = now;
        this.lastScrollSpeed = Math.min(speed, MAX_SCROLL_SPEED);
        return Math.min(Math.floor(speed), MAX_SCROLL_SPEED) * direction;
    }
}

/** A state that nothing has filled yet: no waypoint, no typed ident, nothing matched before */
function isFresh(state: WaypointPageState): boolean {
    return state.facility === null && state.ident === '' && state.lastMatch === null;
}

/**
 * The base of the pages of one waypoint type, APT, VOR, NDB, INT and USR (3-45 to 3-57, the ident 3-13 and 3-21, the scan
 * 3-23; spec of session 4, section 8): the waypoint or the typed ident from the volatile memory, the page ident
 * (WaypointSelector), the scan over the type's scan list, and the last waypoint, kept over a power cycle.
 *
 * - **The state.** The page shows the type's WaypointPageState and changes it only through changeFacility. The state
 *   outlives the page: the type's other page and a later visit show the same waypoint.
 * - **Before the list answered** (spec section 5): the scan lists are built at every power-on in the background. Until
 *   the type's list has its first entry and the page has loaded its waypoint, the page shows a blank ident and the
 *   dashes. Then the page takes the saved last waypoint, or the list's first entry when none is saved or the saved one
 *   no longer loads, without any input. An empty list leaves the dashes.
 * - **An ident without a match** shows the typed characters and the dashes. Leaving the page, also to the type's other
 *   page, brings back the last waypoint the page really showed (the trainer, 2026-12-05).
 * - **The scan** with the cursor off steps the list from the waypoint shown, or from the last match when the ident has
 *   none (#202), and stops at both ends. It does nothing while the state is fresh.
 * - **Late answers.** A click, a scan step and the load of the first waypoint each drop an answer that a later input, or
 *   leaving the page, has made stale; a page destroyed at a power-off changes nothing any more.
 */
export abstract class WaypointPage<T extends Facility> extends FourLinePage {
    private readonly scanHandler = new ScanHandler((from, steps, prefix) => this.scanNext(from, steps, prefix));
    /** The last waypoint this page showed, which comes back when the page is left on an ident without a match */
    private lastReal: T | null;
    /** Counts the loads of the first waypoint, so that one this page no longer waits for changes nothing */
    private restoreCount = 0;
    /** Whether this page has started the load of the first waypoint; it tries once */
    private restoreStarted = false;
    /** What the page drew last, so that a change of the state from an answer is drawn in the next tick */
    private drawnFacility: Facility | null | undefined = undefined;
    private drawnIdent: string | undefined = undefined;
    /** The state of a page that shows a waypoint for its approval, outside the type's state; null on a page of the tree */
    private readonly approvalState: WaypointPageState | null;
    /** A state of the page's own in place of the type's, for a page pushed outside the tree; null on a page of the tree */
    private readonly ownState: WaypointPageState | null;

    /**
     * @param props the services
     * @param approval the waypoint to show for its approval (WaypointConfirmPage): the page shows it without changing
     * the type's state, whose waypoint the type's own page keeps. Null for a page of the tree
     * @param own a state of the page's own, which it shows and changes in place of the type's: the creation of a user
     * waypoint pushed from an untyped ident field (spec of session 6, section 7). Null for a page of the tree
     */
    protected constructor(props: PageProps, approval: T | null, own: WaypointPageState | null = null) {
        super(props);
        this.approvalState = approval === null ? null : {facility: approval, ident: approval.icaoStruct.ident, lastMatch: null};
        this.ownState = own;
        this.lastReal = this.state().facility as T | null;
    }

    /** The type's scan list */
    protected abstract scanlist(): Scanlist;

    /** The type's state in the volatile memory */
    protected abstract typeState(): WaypointPageState;

    /** The state the page shows: the approval's, else the page's own, else the type's */
    protected state(): WaypointPageState {
        return this.approvalState ?? this.ownState ?? this.typeState();
    }

    /** Whether the page shows a waypoint for its approval (WaypointConfirmPage) */
    public isApproval(): boolean {
        return this.approvalState !== null;
    }

    /**
     * Gives a selector of this page the look of the approval when the page shows one, and the page's cursor, which a key
     * typed into a cell moves to the next cell (IdentCell.keyboard)
     */
    protected withLook<S extends WaypointSelector<T>>(selector: S): S {
        selector.approval = this.isApproval();
        selector.focusCell = cell => this.cursorController.focusField(cell);
        return selector;
    }

    /** The setting that keeps the type's last waypoint over a power cycle, as a V2 ICAO string */
    protected abstract lastSetting(): 'lastApt' | 'lastVor' | 'lastNdb' | 'lastInt' | 'lastUsr';

    /** The page ident */
    protected abstract selector(): WaypointSelector<T>;

    /**
     * One step of the scan: the entry of the list the given number of entries from the start, negative backwards, or
     * null at the end of the list. Within a prefix the step goes entry by entry and stops at the last entry of the
     * prefix's group (Scanlist.getNextWithPrefix); null when it cannot move at all
     * @param from where the step starts; it need not be in the list (a typed ident without a match)
     * @param steps the number of entries, from the speed-up
     * @param prefix the idents the step stays within; empty for the whole list
     */
    protected async scanNext(from: IcaoValue, steps: number, prefix: string): Promise<IcaoValue | null> {
        if (prefix === '') {
            return this.scanlist().getNext(from, steps);
        }
        const direction = steps < 0 ? -1 : 1;
        let at: IcaoValue | null = null;
        for (let i = 0; i < Math.abs(steps); i++) {
            const next: IcaoValue | null = await this.scanlist().getNextWithPrefix(at ?? from, direction, prefix);
            if (next === null) {
                break;
            }
            at = next;
        }
        return at;
    }

    /** The type's last waypoint in its setting */
    private savedWaypoint(): SavedWaypoint<T> {
        return new SavedWaypoint<T>(this.props.userSettings.getSetting(this.lastSetting()), [this.selector().facilityType]);
    }

    /** The waypoint shown, null for an ident without a match or before the first waypoint is loaded */
    protected get facility(): T | null {
        return this.state().facility as T | null;
    }

    /** The ident shown */
    protected get ident(): string {
        return this.state().ident;
    }

    /**
     * Shows a waypoint, or a typed ident without a match. A waypoint becomes the type's last waypoint, saved over a power
     * cycle; an ident without a match keeps the waypoint before it as the scan's start (#202)
     * @param facility the waypoint, or null
     * @param ident the ident the cells show; a waypoint's own ident when it is given
     */
    protected changeFacility(facility: T | null, ident: string): void {
        const state = this.state();
        if (facility === null) {
            if (state.facility !== null) {
                state.lastMatch = state.facility.icaoStruct;
            }
            state.facility = null;
            state.ident = ident;
        } else {
            this.lastReal = facility;
            this.take(state, facility);
        }
        this.requiresRedraw = true;
    }

    /** The waypoint becomes the one of the state, the scan's position and the type's last waypoint */
    private take(state: WaypointPageState, facility: T): void {
        state.facility = facility;
        state.ident = facility.icaoStruct.ident;
        state.lastMatch = null;
        this.scanlist().sync(facility.icaoStruct);
        this.savedWaypoint().save(facility);
    }

    /**
     * Makes the waypoint shown the current one of its type, as a click that found it would: the outer knob and CRSR end
     * an approval this way (spec of session 4, section 7; the KLN 89 trainer, 2026-12-05). Nothing without a waypoint
     */
    public makeCurrent(): void {
        const facility = this.facility;
        if (facility !== null) {
            this.take(this.typeState(), facility);
        }
    }

    /** The selector's callback: a click's result replaces any scan that runs */
    protected selected(facility: T | null, ident: string): void {
        this.scanHandler.cancel();
        this.restoreCount++;
        this.changeFacility(facility, ident);
    }

    public scanLeft(): boolean {
        return this.scanEvent(-1);
    }

    public scanRight(): boolean {
        return this.scanEvent(1);
    }

    /**
     * The pulled inner knob. With the cursor off it scans the whole list (3-23). With the cursor on an ident cell it
     * scans within the idents that share the cells before the cursor (3-23, 3-24; spec of session 4, section 7): on the
     * first cell that is the whole list. With the cursor on another field it returns false, and the knob acts as the
     * pushed one (MainPage)
     */
    private scanEvent(direction: -1 | 1): boolean {
        if (!this.isCursorActive()) {
            this.scan(direction);
            return true;
        }
        const cell = this.selector().focusedCell();
        if (cell === null) {
            return false;
        }
        this.scan(direction, this.selector().shownIdent().substring(0, cell));
        return true;
    }

    /**
     * A step of the scan in the direction, from the waypoint shown or the scan's start (#202). Nothing while the state is
     * fresh. A click's search that runs and the load of the first waypoint are dropped
     * @param direction 1 clockwise, -1 counter-clockwise
     * @param prefix the step stays within the idents that start with it; empty for the whole list
     */
    protected scan(direction: -1 | 1, prefix: string = ''): void {
        const state = this.state();
        if (isFresh(state)) {
            return; //Nothing loaded yet (spec section 5)
        }
        //The scan replaces the waypoint of a click whose search still runs
        this.selector().cancel();
        this.restoreCount++;
        reportErrors(this.scanStep(this.scanStart(state), direction, prefix), this.props.bus);
    }

    private async scanStep(start: IcaoValue, direction: ScrollDirection, prefix: string): Promise<void> {
        const {icao, count} = await this.scanHandler.step(start, direction, prefix);
        try {
            if (!this.scanHandler.isCurrent(count)) {
                return;
            }
            const shown = this.facility;
            if (shown !== null && ICAO.valueEquals(icao, shown.icaoStruct)) {
                return; //The end of the list
            }
            if (shown === null && ICAO.valueEquals(icao, start)) {
                return; //Nothing to step to from the typed ident
            }
            const facility = await this.props.facilityLoader.tryGetFacility(ICAO.getFacilityTypeFromValue(icao), icao);
            if (!this.scanHandler.isCurrent(count) || facility === null || !this.selector().accepts(facility)) {
                return;
            }
            this.changeFacility(facility, facility.icaoStruct.ident);
        } finally {
            this.scanHandler.settled(count);
        }
    }

    /**
     * The waypoint a scan starts from: the one shown, else the last one the ident entry matched (#202, 3-23, the KLN 89
     * trainer 2026-10-07), else the typed ident
     */
    private scanStart(state: WaypointPageState): IcaoValue {
        if (state.facility !== null) {
            return state.facility.icaoStruct;
        }
        return state.lastMatch ?? buildIcaoStructIdentOnly(state.ident.trim().padEnd(5, ' '));
    }

    /**
     * Starts the load of the type's first waypoint when the state is fresh and the list has its first entry. A page tries
     * once: when neither the saved waypoint nor the first entry loads, the dashes stay until the pilot enters an ident
     */
    private restoreIfFresh(): void {
        if (this.restoreStarted || !isFresh(this.state()) || this.scanlist().start() === null) {
            return;
        }
        this.restoreStarted = true;
        reportErrors(this.restore(++this.restoreCount), this.props.bus);
    }

    private async restore(count: number): Promise<void> {
        //SavedWaypoint clears a saved waypoint that does not resolve, while this load is still the page's
        const saved = await this.savedWaypoint().restore(this.props.facilityLoader, () => count === this.restoreCount);
        let facility = saved !== null && this.selector().accepts(saved) ? saved : null;
        if (facility === null && count === this.restoreCount) {
            const start = this.scanlist().start();
            facility = start === null ? null : await this.load(start);
        }
        if (count !== this.restoreCount || !isFresh(this.state()) || facility === null) {
            return;
        }
        this.changeFacility(facility, facility.icaoStruct.ident);
    }

    /** The list's entry as one of the page's waypoints, or null when it does not load as one */
    private async load(icao: IcaoValue): Promise<T | null> {
        const facility = await this.props.facilityLoader.tryGetFacility(ICAO.getFacilityTypeFromValue(icao), icao);
        return facility !== null && this.selector().accepts(facility) ? facility : null;
    }

    tick(blink: boolean): void {
        this.restoreIfFresh();
        const state = this.state();
        //The page is built before the page left gives its waypoint back for an ident without a match (destroy), so the
        //constructor may see no waypoint where the page then shows one: what the page shows is what it gives back
        if (state.facility !== null) {
            this.lastReal = state.facility as T;
        }
        if (state.facility !== this.drawnFacility || state.ident !== this.drawnIdent) {
            this.drawnFacility = state.facility;
            this.drawnIdent = state.ident;
            this.requiresRedraw = true;
        }
        super.tick(blink);
    }

    /** The last waypoint this page showed, which it gives back when it is left on an ident without a match */
    protected get lastShown(): T | null {
        return this.lastReal;
    }

    /**
     * Takes over the last waypoint shown from the page this page replaces over the same state, while the state shows no
     * waypoint: the page then gives that one back when it is left (UsrPage, whose pages replace each other on an ident
     * without a match)
     */
    protected set lastShown(facility: T | null) {
        this.lastReal = facility;
    }

    /**
     * Whether leaving the page gives the last waypoint shown back for an ident without a match. A page whose state
     * another page has taken over says no (UsrPage)
     */
    protected givesBackOnLeave(): boolean {
        return true;
    }

    /**
     * Leaving the page, by a page change or a power-off: the answers that are still to come change nothing, and an ident
     * without a match gives way to the last waypoint the page showed
     */
    public destroy(): void {
        this.selector().cancel();
        this.scanHandler.cancel();
        this.restoreCount++;
        const state = this.state();
        if (state.facility === null && this.lastReal !== null && this.givesBackOnLeave()) {
            state.facility = this.lastReal;
            state.ident = this.lastReal.icaoStruct.ident;
            state.lastMatch = null;
        }
        super.destroy();
    }
}
