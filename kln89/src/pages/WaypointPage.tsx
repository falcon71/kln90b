import {Facility, FSComponent, ICAO, IcaoValue, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {reportErrors} from "@klncore/ErrorEvent";
import {TickController} from "@klncore/TickController";
import {MAX_SCROLL_SPEED, Scanlist} from "@klncore/data/navdata/Scanlist";
import {buildIcaoStructIdentOnly} from "@klncore/data/navdata/IcaoBuilder";
import {SavedWaypoint} from "@klncore/data/SavedWaypoint";
import {PageProps} from "./Page";
import {CoverKind, FourLinePage} from "./FourLinePage";
import {WaypointPageState} from "../data/VolatileMemory";
import {WaypointSelector} from "../controls/selects/WaypointSelector";
import {NearestType} from "../data/navdata/NearestLists";
import {nearestPosition} from "../data/navdata/NearestStates";
import {RankField} from "../controls/RankField";
import {ACTIVE_ARROW} from "../data/Format";
import {isFresh, loadListEntry, restoreSavedWaypoint} from "../data/LastWaypoints";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";

type ScrollDirection = -1 | 1;

/**
 * What makes a waypoint page an ACT page (KLN 89 4-11; design of session 10, section 9): the page shows `own`, a state of
 * its own built for the ACT page, and its row 0 is the ACT row with the waypoint's number in FPL 0
 */
export interface ActContext {
    /** The state the page shows in place of the type's: the waypoint the ACT page shows */
    own: WaypointPageState;
    /** The waypoint's number in FPL 0, from 1; null for a Direct To target outside the plan */
    number: number | null;
    /**
     * The suffix of an approach waypoint after the ident (`i`, `f`, `m`, `h`; ApproachTexts.approachSuffix), empty for
     * any other waypoint and for a Direct To target outside the plan
     */
    suffix: string;
}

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

    /**
     * A step that arrives at the entry given, while no step runs: the next step starts from the entry until this one
     * has settled (the scan out of the nearest list, WaypointPage.scanNearest)
     * @returns the step's count, for isCurrent
     */
    public jump(to: IcaoValue): number {
        this.position = Promise.resolve(to);
        return this.count;
    }

    /** Whether a step runs that has not settled: the next step starts where it arrives */
    public isPending(): boolean {
        return this.position !== null;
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

/**
 * The base of the pages of one waypoint type, APT, VOR, NDB, INT and USR (3-45 to 3-57, the ident 3-13 and 3-21, the scan
 * 3-23; spec of session 4, section 8): the waypoint or the typed ident from the volatile memory, the page ident
 * (WaypointSelector), the scan over the type's scan list, and the last waypoint, kept over a power cycle.
 *
 * - **The state.** The page shows the type's WaypointPageState and changes it only through changeFacility. The state
 *   outlives the page: the type's other page and a later visit show the same waypoint.
 * - **The first waypoint after a power-on** (spec section 5; the maintainer's sim check, 2026-12-07): the power-on
 *   loads each type's last waypoint into the type's state (LastWaypoints), so that the page shows it from its first
 *   display tick. A page shown while its type's state is still fresh (that load has not answered) shows a blank ident
 *   and the dashes, and once the type's list has its first entry loads the waypoint itself by the same rule: the saved
 *   last waypoint, or the list's first entry when none is saved or the saved one no longer loads, without any input.
 *   An empty list leaves the dashes.
 * - **An ident without a match** shows the typed characters and the dashes. Leaving the page, also to the type's other
 *   page, brings back the last waypoint the page really showed (the trainer, 2026-12-05). A page put over it by MSG, NRST,
 *   D-> or ALT does the same at the key, and the page, the cursor and its cell stay (covered; the trainer, 2026-12-31, #715).
 * - **The scan** with the cursor off, or on the first ident cell (the KLN 89 trainer, 2026-12-05), steps the list from
 *   the waypoint shown, or from the last match when the ident has none (#202), and stops at its end. From the last match
 *   a step without a neighbor shows the last match itself (#642). In front of its first entry lies the type's nearest list, from the last rank
 *   down to rank 1, where it stops (scanNearest; KLN 89 3-27, 3-28; the KLN 89 trainer, 2026-12-05); with an empty
 *   list it stops at the first entry. It does nothing while the state is fresh.
 * - **The nearest state** (KLN 89 3-27, 3-29; spec of session 7a, section 8.3; the KLN 89 trainer, 2026-12-06): a
 *   waypoint reached through the type's nearest list (showNearest) shows its rank on every page of the type (RankField)
 *   while the list holds it; the rank is looked up in each display tick, never stored. Every other way to a waypoint
 *   clears the state. An ident without a match keeps it (the KLN 89 trainer, 2026-12-31, #714): the page keeps its nearest
 *   layout, dashed and without a rank, the scan goes on from the rank of the last match, and leaving or covering the page brings the
 *   last match back with its rank. A waypoint that leaves the list (the nine, or an empty list) turns the type plain, and it stays
 *   plain when it comes back into the list (a call, no source; "won't be in the list at all" of 3-29).
 * - **Late answers.** A click, a scan step and the load of the first waypoint each drop an answer that a later input, or
 *   leaving or covering the page, has made stale; a page destroyed at a power-off changes nothing any more.
 */
export abstract class WaypointPage<T extends Facility> extends FourLinePage {
    private readonly scanHandler = new ScanHandler((from, steps, prefix) => this.scanNext(from, steps, prefix));
    /** The last waypoint this page showed, which comes back when the page is left or covered on an ident without a match */
    private lastReal: T | null;
    /** Whether the cursor was on the rank stop when it went (sendVanishedCursorToIdent); followNearest reads it once */
    private rankStopWent: boolean = false;
    /** The count of the latest step out of the nearest list (ScanHandler.jump), while it may still run */
    private leaveCount: number | null = null;
    /** Counts the loads of the first waypoint, so that one this page no longer waits for changes nothing */
    private restoreCount = 0;
    /** Whether this page has started the load of the first waypoint; it tries once, and again after a page covered it */
    private restoreStarted = false;
    /** What the page drew last, so that a change of the state from an answer is drawn in the next tick */
    private drawnFacility: Facility | null | undefined = undefined;
    private drawnIdent: string | undefined = undefined;
    /** Whether the page drew its nearest layout last (isNearestShown) */
    private drawnNearest: boolean | undefined = undefined;
    /** The state of a page that shows a waypoint for its approval, outside the type's state; null on a page of the tree */
    private readonly approvalState: WaypointPageState | null;
    /** A state of the page's own in place of the type's, for a page pushed outside the tree; null on a page of the tree */
    private readonly ownState: WaypointPageState | null;
    /** What makes the page an ACT page; null on every other page */
    protected readonly act: ActContext | null;

    /**
     * @param props the services
     * @param approval the waypoint to show for its approval (WaypointConfirmPage): the page shows it without changing
     * the type's state, whose waypoint the type's own page keeps. Null for a page of the tree
     * @param own a state of the page's own, which it shows and changes in place of the type's: the creation of a user
     * waypoint pushed from an untyped ident field (spec of session 6, section 7). Null for a page of the tree
     * @param act makes the page an ACT page (KLN 89 4-11; design of session 10, section 9): the page shows the state of
     * the context, as with `own`, its ident cells take no cursor, and its row 0 is the ACT row (rowZero). Null for every
     * other page
     */
    protected constructor(props: PageProps, approval: T | null, own: WaypointPageState | null = null, act: ActContext | null = null) {
        super(props);
        this.approvalState = approval === null ? null : {facility: approval, ident: approval.icaoStruct.ident, lastMatch: null, nearest: false};
        this.ownState = act?.own ?? own;
        this.act = act;
        this.lastReal = this.state().facility as T | null;
    }

    /** The type's scan list */
    protected abstract scanlist(): Scanlist;

    /** The type's state in the volatile memory */
    protected abstract typeState(): WaypointPageState;

    /** The type's nearest list (NearestLists) */
    public abstract nearestType(): NearestType;

    /**
     * The 1-based rank of the waypoint shown in its type's nearest list while the type's state is a nearest one, else
     * null; also null while the list does not hold the waypoint. A page shown for its approval or with its own state has
     * none (spec of session 7a, section 8.3)
     */
    public rank(): number | null {
        return this.state().facility === null ? null : this.nearestPosition();
    }

    /**
     * Where the page stands in its type's nearest list, 1-based: the rank of the waypoint shown, or of the last match while
     * the ident has none (#714), else null as for rank
     */
    private nearestPosition(): number | null {
        if (this.approvalState !== null || this.ownState !== null) {
            return null;
        }
        return nearestPosition(this.props.nearestLists, this.nearestType(), this.typeState());
    }

    /**
     * Whether the page shows the waypoint as a nearest one, with its rank, or an ident without a match typed over one,
     * without a rank (#714): APT 1, APT 2, VOR 1 and NDB 1 then draw their nearest layout (spec of session 7a, section 8.4). Each redraw chooses its rows by it, and the display tick redraws
     * when it changes: also when another page cleared the type's state on the same waypoint (makeCurrent of an approval)
     */
    public isNearestShown(): boolean {
        return this.nearestPosition() !== null;
    }

    /**
     * Shows the waypoint as a nearest one, as the NRST menu, the scan into the nearest list and the continuous nearest
     * do (3-26, 3-27, 3-29): as changeFacility, saved as the type's last waypoint and the scan synced, and the state is a
     * nearest one. A click's search, a scan and the load of the first waypoint that still run are dropped. Only a page
     * of the tree shows a nearest waypoint
     * @throws Error on a page shown for its approval or with its own state
     */
    public showNearest(facility: T): void {
        if (this.approvalState !== null || this.ownState !== null) {
            throw new Error('showNearest: only a page of the tree shows a nearest waypoint, not an approval or a page of its own state');
        }
        this.showWaypoint(facility);
        this.state().nearest = true;
    }

    /**
     * Shows the waypoint as changeFacility does, saved as the type's last waypoint and the scan synced: the Save page of
     * NAV 2 shows the waypoint it saved this way (design of session 8b, section 8.2). A click's search, a scan and the
     * load of the first waypoint that still run are dropped. Only a page of the tree
     * @throws Error on a page shown for its approval or with its own state
     */
    public showWaypoint(facility: T): void {
        if (this.approvalState !== null || this.ownState !== null) {
            throw new Error('showWaypoint: only a page of the tree shows a waypoint this way, not an approval or a page of its own state');
        }
        this.selector().cancel();
        this.scanHandler.cancel();
        this.restoreCount++;
        this.changeFacility(facility, facility.icaoStruct.ident);
    }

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
        if (this.act !== null) {
            //No ident cell takes the cursor on an ACT page (the KLN 89 trainer, 2026-11-29, #546)
            selector.makeReadonly();
        }
        return selector;
    }

    /** Whether the page is an ACT page: the waypoint's own data take no cursor there (the KLN 89 trainer, 2026-11-29, #546) */
    protected isAct(): boolean {
        return this.act !== null;
    }

    /**
     * The value of the ACT row in cells 16 to 22 (KLN 89 4-11, figures 4-38 to 4-41): an airport's elevation on ACT 1,
     * a VOR's or an NDB's frequency, else the type's letter in cell 18
     */
    protected abstract actValue(facility: T): string;

    /**
     * Row 0 of the page: the page's own row, or on an ACT page the ACT row (KLN 89 4-11, figures 4-38 to 4-41; the KLN 89
     * trainer, 2026-12-07, Q6): cell 7 the active arrow while the waypoint is the active one, the waypoint's number in
     * FPL 0 right aligned in cells 8 and 9 (blank for a Direct To target outside the plan), cell 10 blank, the ident in
     * 11 to 15 and the type's value in 16 to 22 (actValue). An approach waypoint's suffix follows its ident (`2 UGi 379`,
     * `4 RW23m T`; the trainer, 2026-12-10, report follow-up B; design of session 18, section 8.3), after a five-letter
     * ident in cell 16, which every value leaves blank but an elevation of seven cells, which no approach waypoint
     * has (a call: the trainer showed no five-letter ident there). The row is drawn once: the ACT page's waypoint and
     * number never change while it shows (#491); only the arrow follows the active waypoint
     * @param plain the page's own row 0 without its line break, the arrow cell first
     */
    protected rowZero(plain: VNode): VNode {
        const act = this.act;
        if (act === null) {
            return plain;
        }
        const facility = this.facility;
        const number = act.number === null ? '  ' : String(act.number).padStart(2, ' ');
        const ident = (facility === null ? '' : facility.icaoStruct.ident + act.suffix).padEnd(5, ' ');
        const value = facility === null ? ' '.repeat(7) : this.actValue(facility);
        return <span>{this.arrowCell()}{`${number} ${ident}${value.substring(ident.length - 5)}`}</span>;
    }

    /** The setting that keeps the type's last waypoint over a power cycle, as a V2 ICAO string */
    protected abstract lastSetting(): 'lastApt' | 'lastVor' | 'lastNdb' | 'lastInt' | 'lastUsr';

    /** The page ident */
    protected abstract selector(): WaypointSelector<T>;

    /**
     * A new rank field for row 0 of a page of the type, in screen cell 14 (spec of session 7a, section 8.4). Each page
     * puts it among its children right after the ident, where its cursor stop belongs (section 8.5)
     */
    protected newRankField(): RankField {
        return new RankField(() => this.rank(), () => this.rankIsStop());
    }

    /**
     * A field of the nearest layout that disappears under the cursor (the bearing field of APT 1, VOR 1 and NDB 1, the rank
     * stop of APT 1 and APT 2) puts the cursor on the first ident cell, where CRSR lands, the cursor staying on (spec of
     * session 7a, section 8.5, a call without a source). A page with a nearest layout calls it once its cursor exists
     */
    protected sendVanishedCursorToIdent(): void {
        this.cursorController.setVanishedFieldTarget(gone => {
            this.rankStopWent = gone !== null && gone === this.followingRankField();
            return this.selector().cell(0);
        });
    }

    /**
     * Whether the rank is a cursor stop: false by default. APT 1 and APT 2 have one at rank 1 (spec of session 7a,
     * section 8.5); the cursor reads it anew at every step
     */
    protected rankIsStop(): boolean {
        return false;
    }

    /**
     * The rank field whose cursor stop makes the page follow the list's rank 1 (the continuous nearest, 3-29): the one of
     * APT 1 and APT 2, null by default
     */
    protected followingRankField(): RankField | null {
        return null;
    }

    /**
     * The continuous nearest (KLN 89 3-29; the KLN 89 trainer, 2026-12-06: the page switches about 11 to 14 s after the
     * crossing, every 16 s, the pace of the list; spec of session 7a, section 8.6): with the cursor parked on the rank
     * stop and the list's rank 1 another waypoint than the one shown, the page takes that one as a nearest waypoint, saved
     * as any waypoint shown, and the cursor stays on the rank. The list's new ranking takes the rank stop away under the
     * cursor, and the cursor has moved to the ident when the display tick sees it (the cursor notices a vanished field
     * when anything asks it, the status column every tick): rankStopWent tells that it was the rank stop, and the cursor
     * goes back to the rank at the new rank 1. It goes back only while it still stands where the vanished field sent it,
     * and only for a waypoint that is still in the list as a nearest one (a page that went plain by an ident did not go by
     * the list). An empty list changes nothing: the page keeps its waypoint, and the cursor stays on the ident
     */
    private followNearest(): void {
        const field = this.followingRankField();
        const went = this.rankStopWent;
        this.rankStopWent = false;
        if (field === null || !went || !this.typeState().nearest || this.approvalState !== null || this.ownState !== null) {
            return;
        }
        const list = this.props.nearestLists.list(this.nearestType());
        const rank = this.rank();
        if (list.length === 0 || rank === null || rank === 1) {
            return;
        }
        const ident = this.selector().cell(0);
        if (!ident.isFocused) {
            return;
        }
        this.showNearest(list[0].facility as T);
        this.cursorController.focusField(field);
    }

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

    /** Column 0 of row 0: the arrow when the waypoint shown is the active one, else blank; set in the display tick */
    private readonly arrowRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    /**
     * Column 0 of row 0, in front of the ident: a page's render() puts it there. The arrow of the active waypoint
     * (the KLN 89 trainer, 2026-12-06: VOR 1, VOR 2 and a nearest APT 1 of the active waypoint; the other pages by analogy)
     */
    protected arrowCell(): VNode {
        return <span ref={this.arrowRef}>{this.showsActiveWaypoint() ? ACTIVE_ARROW : ' '}</span>;
    }

    /**
     * Whether the waypoint shown is the active one, by ICAO: another type of the same ident is another waypoint. On an ACT
     * page also by its number: only the active copy of a waypoint FPL 0 holds twice, and a Direct To target outside the
     * plan only while the active waypoint is outside the plan (KLN 89 4-11; the KLN 89 trainer, 2026-11-27, #491)
     */
    public override showsActiveWaypoint(): boolean {
        const shown = this.facility;
        const activeWaypoint = this.props.memory.nav.activeWaypoint;
        const active = activeWaypoint.getActiveWpt();
        if (shown === null || active === null || !sameWaypoint(shown.icaoStruct, active.icaoStruct)) {
            return false;
        }
        const act = this.act;
        return act === null || activeWaypoint.getActiveFplIdx() === (act.number === null ? -1 : act.number - 1);
    }

    /** Draws the arrow, dark on the dark tick during the waypoint alert (a call of the design, section 10) */
    private tickArrow(blink: boolean): void {
        if (!TickController.checkRef(this.arrowRef)) {
            return;
        }
        const shows = this.showsActiveWaypoint();
        const text = shows ? ACTIVE_ARROW : ' ';
        const element = this.arrowRef.instance;
        if (element.textContent !== text) {
            element.textContent = text;
        }
        element.classList.toggle('blink', shows && this.props.memory.nav.waypointAlert && blink);
    }

    /** The waypoint shown, the default of the Direct To page (3-33; the KLN 89 trainer, 2026-12-06: VOR 1, APT 1) */
    public override shownWaypoint(): Facility | null {
        return this.facility;
    }

    /** The ident shown */
    protected get ident(): string {
        return this.state().ident;
    }

    /**
     * Shows a waypoint, or a typed ident without a match. A waypoint becomes the type's last waypoint, saved over a power
     * cycle; an ident without a match keeps the waypoint before it as the scan's start (#202), a nearest one as a nearest
     * one (#714)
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
            state.nearest = false;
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
            this.typeState().nearest = false;
        }
    }

    /** The selector's callback: a click's result replaces any scan that runs */
    protected selected(facility: T | null, ident: string): void {
        this.scanHandler.cancel();
        this.restoreCount++;
        this.changeFacility(facility, ident);
    }

    public override scanLeft(): boolean {
        return this.scanEvent(-1);
    }

    public override scanRight(): boolean {
        return this.scanEvent(1);
    }

    /**
     * The pulled inner knob. With the cursor off it scans the whole list (3-23). With the cursor on an ident cell it
     * scans within the idents that share the cells before the cursor (3-23, 3-24; spec of session 4, section 7): on the
     * first cell that is the whole list. An ident without a match shares the cells of the last match, where the scan starts,
     * and not the typed ones (the KLN 89 trainer, 2026-12-31, #642). With the cursor on another field it returns false, and the knob acts as the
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
        const state = this.state();
        const fromLastMatch = state.facility === null && state.lastMatch !== null;
        const ident = fromLastMatch ? state.lastMatch!.ident.padEnd(5, ' ') : this.selector().shownIdent();
        this.scan(direction, ident.substring(0, cell));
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
        if (prefix === '' && this.scanNearest(state, direction)) {
            return;
        }
        reportErrors(this.scanStep(this.scanStart(state), direction, prefix), this.props.bus);
    }

    /**
     * The scan with the cursor off through the type's nearest list, which lies in front of the scan list (KLN 89 3-27,
     * 3-28; the KLN 89 trainer, 2026-12-05; spec of session 7a, section 8.7). On a nearest waypoint of rank r the scan
     * goes counter-clockwise to rank r - 1 and stops at rank 1, clockwise to rank r + 1 and past the last rank to the scan
     * list's first entry, plain. An ident without a match starts at the rank its last match has now, and at rank 1 the
     * counter-clockwise step shows that one (the KLN 89 trainer, 2026-12-31, #714). On the scan list's first entry, or an ident without a match that starts there (#202),
     * counter-clockwise goes to the last rank. The end of the scan list does not wrap into the nearest list (3-28).
     *
     * Where the scan is comes from the waypoint shown, except while the step out of the list, or a step of the scan list
     * after it, still loads: then a clockwise click goes on in the scan list from where those steps arrive, and a
     * counter-clockwise click right after the step out goes back to the last rank, as from the first entry. One click is
     * one step in the nearest list, without the speed-up of the scan list (the builder's call, no source). A step into or
     * within the list is shown at once, from the list in memory, and drops the steps that still run (showNearest). Only a
     * page of the tree scans the nearest list: an approval and a page of its own state scan their scan list alone
     * @returns whether the step was the nearest list's, also the stop at rank 1; false when the scan list takes it
     */
    private scanNearest(state: WaypointPageState, direction: ScrollDirection): boolean {
        if (this.approvalState !== null || this.ownState !== null) {
            return false;
        }
        const list = this.props.nearestLists.list(this.nearestType());
        const rank = this.nearestPosition();
        if (rank !== null && this.scanHandler.isPending()) {
            //The step out of the list, or a step of the scan list after it, still loads
            if (direction < 0 && this.leaveCount !== null && this.scanHandler.isCurrent(this.leaveCount)) {
                this.showNearest(list[list.length - 1].facility as T);
                return true;
            }
            return false;
        }
        if (rank === null) {
            const first = this.scanlist().start();
            if (direction > 0 || list.length === 0 || first === null || !sameWaypoint(this.scanStart(state), first)) {
                return false;
            }
            this.showNearest(list[list.length - 1].facility as T);
            return true;
        }
        if (direction < 0) {
            if (rank > 1 || state.facility === null) {
                this.showNearest(list[Math.max(rank - 2, 0)].facility as T);
            }
            return true;
        }
        if (rank < list.length) {
            this.showNearest(list[rank].facility as T);
            return true;
        }
        const first = this.scanlist().start();
        if (first === null) {
            return true;
        }
        const last = list[rank - 1].facility as T;
        if (sameWaypoint(first, last.icaoStruct)) {
            //The last rank is the first entry: the same waypoint, plain
            this.scanHandler.cancel();
            this.changeFacility(last, last.icaoStruct.ident);
            return true;
        }
        const count = this.scanHandler.jump(first);
        this.leaveCount = count;
        reportErrors(this.showStep(first, count, last.icaoStruct), this.props.bus);
        return true;
    }

    private async scanStep(start: IcaoValue, direction: ScrollDirection, prefix: string): Promise<void> {
        const {icao, count} = await this.scanHandler.step(start, direction, prefix);
        await this.showStep(icao, count, start);
    }

    /**
     * Shows the entry a step of the scan arrived at, unless a later step or input dropped it, then settles the step
     * @param icao where the step arrived
     * @param count the step's count (ScanHandler.isCurrent)
     * @param start where the step started
     */
    private async showStep(icao: IcaoValue, count: number, start: IcaoValue): Promise<void> {
        try {
            if (!this.scanHandler.isCurrent(count)) {
                return;
            }
            const shown = this.facility;
            if (shown !== null && sameWaypoint(icao, shown.icaoStruct)) {
                return; //The end of the list
            }
            if (shown === null && this.state().lastMatch === null && sameWaypoint(icao, start)) {
                return; //Nothing to step to from the typed ident
            }
            //A step from the last match that finds no neighbor shows the last match (the KLN 89 trainer, 2026-12-31, #642)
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

    /** The rule of the preload (LastWaypoints), which the page shares: the saved waypoint, else the list's first entry */
    private async restore(count: number): Promise<void> {
        const accepts = (facility: Facility): boolean => this.selector().accepts(facility);
        //SavedWaypoint clears a saved waypoint that does not resolve, while this load is still the page's
        let facility = await restoreSavedWaypoint(this.savedWaypoint(), this.props.facilityLoader, accepts, () => count === this.restoreCount);
        if (facility === null && count === this.restoreCount) {
            const start = this.scanlist().start();
            facility = start === null ? null : await loadListEntry<T>(start, this.props.facilityLoader, accepts);
        }
        if (count !== this.restoreCount || !isFresh(this.state()) || facility === null) {
            return;
        }
        this.changeFacility(facility, facility.icaoStruct.ident);
    }

    override tick(blink: boolean): void {
        this.restoreIfFresh();
        const state = this.state();
        //The page is built before the page left gives its waypoint back for an ident without a match (destroy), so the
        //constructor may see no waypoint where the page then shows one: what the page shows is what it gives back
        if (state.facility !== null) {
            this.lastReal = state.facility as T;
        }
        this.followNearest();
        //A nearest waypoint that left its list turns the type plain for good (spec of session 7a, section 8.3)
        if (state.nearest && this.nearestPosition() === null) {
            state.nearest = false;
            this.requiresRedraw = true;
        }
        const nearest = this.isNearestShown();
        if (state.facility !== this.drawnFacility || state.ident !== this.drawnIdent || nearest !== this.drawnNearest) {
            this.drawnFacility = state.facility;
            this.drawnIdent = state.ident;
            this.drawnNearest = nearest;
            this.requiresRedraw = true;
        }
        super.tick(blink);
        this.tickArrow(blink);
    }

    /** The last waypoint this page showed, which it gives back when it is left or covered on an ident without a match */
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

    /** The answers of a click, a scan step and the load of the first waypoint that are still to come change nothing any more */
    protected dropAnswers(): void {
        this.selector().cancel();
        this.scanHandler.cancel();
        this.restoreCount++;
    }

    /**
     * An ident without a match gives way to the last waypoint the page showed, with its nearest state: leaving the page and
     * covering it
     * @param show puts the waypoint into the state; not called when there is nothing to give back
     */
    private giveBack(show: (facility: T) => void): void {
        const state = this.state();
        const last = this.lastReal;
        if (state.facility !== null || last === null || !this.givesBackOnLeave()) {
            return;
        }
        //The nearest state is that of the last match, which the waypoint given back is unless the page never showed it
        const nearest = state.nearest && state.lastMatch !== null && sameWaypoint(state.lastMatch, last.icaoStruct);
        show(last);
        state.nearest = nearest;
    }

    /**
     * A page put over this one ends an ident without a match as leaving does: the last waypoint matched shows again, the
     * page, the cursor and its cell stay (the KLN 89 trainer, 2026-12-31, #715: APT, VOR, NDB and INT, all four keys alike).
     * A click or a scan step whose answer is still to come is dropped (a call: the trainer answers at once); the load of the
     * first waypoint starts anew in the next display tick of the page
     */
    public override covered(by: CoverKind): void {
        this.dropAnswers();
        this.restoreStarted = false;
        this.giveBack(facility => this.changeFacility(facility, facility.icaoStruct.ident));
    }

    /**
     * Leaving the page, by a page change or a power-off: the answers that are still to come change nothing, and an ident
     * without a match gives way to the last waypoint the page showed
     */
    public override destroy(): void {
        this.dropAnswers();
        this.giveBack(facility => {
            const state = this.state();
            state.facility = facility;
            state.ident = facility.icaoStruct.ident;
            state.lastMatch = null;
        });
        super.destroy();
    }
}
