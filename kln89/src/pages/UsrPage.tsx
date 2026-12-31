import {
    Facility,
    FacilityType,
    FSComponent,
    GeoPoint,
    MagVar,
    UnitType,
    UserFacility,
    VNode,
} from "@microsoft/msfs-sdk";
import {reportErrors} from "@klncore/ErrorEvent";
import {Scanlist} from "@klncore/data/navdata/Scanlist";
import {PageProps, UIElementChildren} from "./Page";
import {CursorController, Field} from "./CursorController";
import {ActContext, WaypointPage} from "./WaypointPage";
import {RankField} from "../controls/RankField";
import {NearestType} from "../data/navdata/NearestLists";
import {CoverKind, FourLinePage} from "./FourLinePage";
import {UserWaypointCreation, UsrPageState, WaypointPageState} from "../data/VolatileMemory";
import {isFresh} from "../data/LastWaypoints";
import {Button} from "../controls/Button";
import {UserSelector} from "../controls/selects/UserSelector";
import {LatitudeEditor} from "../controls/editors/LatitudeEditor";
import {LongitudeEditor} from "../controls/editors/LongitudeEditor";
import {BearingField} from "../controls/BearingField";
import {RemarkEditor} from "../controls/editors/RemarkEditor";
import {RemarkRows} from "./RemarkRows";
import {WaypointEditor} from "../controls/editors/WaypointEditor";
import {RadialEditor} from "../controls/editors/RadialEditor";
import {DistanceEditor} from "../controls/editors/DistanceEditor";
import {measureFromReference} from "../data/ReferenceMeasure";
import {moveUserWaypoint, storeUserWaypoint} from "../data/UserWaypointCreation";
import {USER_WAYPOINT} from "@klncore/data/navdata/IcaoBuilder";
import {ScratchpadMessage, showScratchpad} from "../controls/StatusColumn";

/** The glyph of a cell that is not entered: the underscore of the editors */
const NOT_ENTERED = '_';
/** The refusal of an ident no waypoint has in Ref of USR 2 (C-2; the KLN 89 trainer, 2026-12-27) */
const NO_SUCH_WPT: ScratchpadMessage = ['NoSuch', 'Wpt'];

/** A USR page class, which a swap builds over the same state */
export type UsrPageClass = new (props: PageProps, approval?: UserFacility | null, own?: UsrPageState | null) => UsrPage;


/**
 * The newest USR page built over each state. The tree controller and a swap build the new page before the page it
 * replaces is destroyed, so a page that is no longer the newest has been replaced by another USR page over its state:
 * leaving it is no leaving of the type, and the state stays as it is
 */
const newestPage = new WeakMap<WaypointPageState, UsrPage>();

/**
 * The page that shows USR pages outside the page tree for a creation pushed from an untyped ident field
 * (UserWaypointCreationPage; spec of session 6, section 7): a hosted page swaps through it, and a waypoint it would show
 * goes to it in place of the page
 */
export interface UsrPageHost {
    /** Shows the page in place of the hosted page shown, from the next display tick */
    swap(page: UsrPage): void;

    /** A waypoint the hosted page would show: one it created, or one its ident or a scan found */
    found(facility: UserFacility): void;
}

/** A creation with nothing entered yet */
function newCreation(): UserWaypointCreation {
    return {latitude: null, longitude: null, reference: null, radial: null, distance: null};
}

/**
 * The base of USR 0 to USR 3 (3-56, 3-57; spec of session 6, section 6), as IntPage is of the INT pages: the type `USR`,
 * the user waypoint scan list, `memory.usrPage`, the setting `lastUsr`, and the ident `UserSelector`, which searches
 * only the user waypoints. Row 0 of every page: cell 7 holds the active arrow (`WaypointPage.arrowCell`),
 * the ident in cells 8 to 12.
 *
 * - **The swap** (spec sections 6.1 and 6.6): an ident without a match shows USR 0 in place of USR 1, 2 or 3 while no
 *   creation runs, and USR 0 gives way to the page it replaced once the ident matches again. The page whose state
 *   changed swaps itself (follow) by `MainPage.setPage`, in the input handler or the answer that changed the state; the
 *   new page is drawn by the next display tick. The cursor stays on the ident cell it was on.
 * - **The creation** in progress is the state's `creation`: set by ENT on a choice of USR 0, cleared by a creation, by a
 *   click on the ident and by leaving the type. Both forms belong to one creation, so the L/L template of USR 1 and the
 *   R/D form of USR 2 each create the waypoint, whichever choice started it (the KLN 89 trainer, 2026-12-05).
 * - **Leaving the type** forgets the typed ident and the creation, and the type comes back on the last waypoint the page
 *   really showed (WaypointPage.destroy), or on the ident `0` when there is none. A page that another USR page has
 *   replaced (the inner knob during a creation, a swap) passes that waypoint on and leaves the state as it is.
 * - **Under another page** (covered; the KLN 89 trainer, 2026-12-31, #715) the ident and the creation stay or go by the key
 *   and by whether a user waypoint is stored.
 * - **No user waypoint at all** (the maintainer, 2026-12-05): a fresh state takes the ident `0`, and the type shows USR
 *   0 with the creation choices, without a message.
 */
export abstract class UsrPage extends WaypointPage<UserFacility> {
    readonly pageType = 'USR';
    /** The page that shows this one outside the page tree; null on a page of the tree and on an approval */
    public host: UsrPageHost | null = null;

    /**
     * @param props the services
     * @param approval the waypoint to show for its approval, outside the type's state (WaypointConfirmPage)
     * @param own a state of the page's own in place of the type's (WaypointPage)
     * @param act makes the page an ACT page (ActPage); its state is the page's own, without a creation
     */
    protected constructor(props: PageProps, approval: UserFacility | null, protected readonly own: UsrPageState | null,
                          act: ActContext | null = null) {
        super(props, approval, own, act);
        if (!this.isApproval()) {
            const replaced = newestPage.get(this.state());
            if (replaced !== undefined && this.facility === null) {
                this.lastShown = replaced.lastShown;
            }
            newestPage.set(this.state(), this);
        }
    }

    protected newSelector(): UserSelector {
        return this.withLook(new UserSelector(this.props, this.state(), (facility, ident) => this.selected(facility, ident)));
    }

    protected scanlist(): Scanlist {
        return this.props.scanlists.supScanlist;
    }

    protected typeState(): UsrPageState {
        return this.props.memory.usrPage;
    }

    protected lastSetting(): 'lastUsr' {
        return 'lastUsr';
    }

    public nearestType(): NearestType {
        return 'USR';
    }

    /** `U` in cell 18 of the ACT row (KLN 89 4-11) */
    protected actValue(facility: UserFacility): string {
        return '  U    ';
    }

    /** The creation in progress, null while none runs; always null on a page shown for its approval */
    protected get creation(): UserWaypointCreation | null {
        return this.isApproval() ? null : (this.state() as UsrPageState).creation;
    }

    protected set creation(creation: UserWaypointCreation | null) {
        if (!this.isApproval()) {
            (this.state() as UsrPageState).creation = creation;
        }
    }

    /** Whether the page shows a creation: an ident without a match, and a creation in progress */
    protected inCreation(): boolean {
        return this.facility === null && this.creation !== null;
    }

    /** A click on the ident ends the creation, whatever it finds (the maintainer, 2026-12-05) */
    protected override selected(facility: UserFacility | null, ident: string): void {
        this.creation = null;
        super.selected(facility, ident);
    }

    /**
     * A waypoint shown ends the creation; the page then swaps when its state asks for another page. A hosted page shows
     * no waypoint: its host takes it (UsrPageHost.found)
     */
    protected override changeFacility(facility: UserFacility | null, ident: string): void {
        if (facility !== null && this.host !== null) {
            this.host.found(facility);
            return;
        }
        if (facility !== null) {
            this.creation = null;
        }
        super.changeFacility(facility, ident);
        this.follow();
    }

    /**
     * Swaps to the page the state asks for (asksForUsr0). The page the tree builds asks before it shows (standIn)
     */
    protected follow(): void {
        if (this.asksForUsr0()) {
            this.replaceBy(new Usr0Page(this.props, this.slotClass() as UsrPageClass, this.own));
        }
    }

    /**
     * Whether the state asks USR 1 to USR 3 for USR 0: an ident without a match while no creation runs. Not while the state
     * is fresh (nothing loaded yet), and never on a page shown for its approval
     */
    protected asksForUsr0(): boolean {
        const state = this.state();
        return !this.isApproval() && state.facility === null && this.creation === null && state.ident !== '';
    }

    /**
     * The page the tree shows for this one: USR 0 when the state asks for it, the empty state included, so that this page
     * never shows first; this page is then destroyed unshown
     */
    public override standIn(): FourLinePage {
        this.takeEmptyIdent();
        if (!this.asksForUsr0()) {
            return this;
        }
        const usr0 = new Usr0Page(this.props, this.slotClass() as UsrPageClass, this.own);
        this.destroy();
        return usr0;
    }

    /**
     * The empty state: a fresh state while no user waypoint is stored takes the ident `0`, which shows USR 0 (the
     * maintainer, 2026-12-05). Read from the repository and not from the scan list, which is empty until it is built at
     * a power-on. A temporary waypoint of an EFB route is none of the pilot's stored user waypoints and does not count
     * (design of session 21, section 8)
     */
    private takeEmptyIdent(): void {
        const state = this.state();
        if (!this.isApproval() && state.facility === null && state.ident === '' && state.lastMatch === null
            && !this.anyUserWaypointStored()) {
            state.ident = '0';
        }
    }

    /** Whether the repository holds a user waypoint of region USER_WAYPOINT; the repository's size counts by type only */
    private anyUserWaypointStored(): boolean {
        let stored = false;
        this.props.facilityRepository.forEach(facility => {
            if (facility.icaoStruct.region === USER_WAYPOINT) {
                stored = true;
            }
        }, [FacilityType.USR]);
        return stored;
    }

    /**
     * Shows another USR page over the same state in place of this one, as the page of the tree, from the next display
     * tick. A hosted page swaps through its host instead (spec section 7)
     * @param page the new page, built over this page's state
     * @param focus the field of the new page that gets the cursor; null turns the cursor off; left out, the cursor stays
     * on the ident cell it is on, or goes to the first one, when it is on
     */
    protected replaceBy(page: UsrPage, focus?: Field | null): void {
        if (focus === undefined && this.isCursorActive()) {
            focus = page.selector().cell(this.selector().focusedCell() ?? 0);
        }
        if (focus !== undefined && focus !== null) {
            page.cursorController.setCursorActive(true);
            page.cursorController.focusField(focus);
        }
        if (this.host !== null) {
            this.host.swap(page);
            return;
        }
        this.props.pageManager.getMainPage()!.setPage(page);
    }

    /**
     * This page of a creation pushed from an ident field, built anew over the type's state, which gets the ident and the
     * creation so far: the page is the type's own from then on (UserWaypointCreationPage.endEntry). The waypoint the type
     * showed becomes its last match, a nearest one as a nearest one, and what the page gives back when it is left. The
     * caller shows the page
     * @param slot the page the type was left on, which the choices of USR 0 stand in for
     */
    public becomeTypePage(slot: UsrPageClass): UsrPage {
        const own = this.state() as UsrPageState;
        const type = this.typeState();
        const shown = type.facility as UserFacility | null;
        if (shown !== null) {
            type.lastMatch = shown.icaoStruct;
        }
        type.facility = null;
        type.ident = own.ident;
        type.creation = own.creation;
        const page = this.onTypeState(slot);
        if (shown !== null) {
            page.lastShown = shown;
        }
        return page;
    }

    /** A page like this one over the type's state; USR 0 stands in for the slot */
    protected onTypeState(slot: UsrPageClass): UsrPage {
        return new (this.constructor as UsrPageClass)(this.props);
    }

    /**
     * Creates the user waypoint of the ident shown at the position (storeUserWaypoint, which the Save page of NAV 2
     * shares): in a full data base nothing is created and the scratchpad shows `USR DB` / `Full`, and a waypoint of the
     * ident stored already is returned as it is
     * @param lat the latitude in degrees, north positive
     * @param lon the longitude in degrees, east positive
     * @returns the waypoint, or null when the data base is full
     */
    public createWaypoint(lat: number, lon: number): UserFacility | null {
        return storeUserWaypoint(this.props, this.ident, lat, lon);
    }

    /**
     * Shows a waypoint this page created, with the cursor off (the KLN 89 trainer, 2026-12-05: after Present Pos? and
     * after the ENT that completes a form)
     */
    protected showCreated(created: UserFacility): void {
        this.cursorController.setCursorActive(false);
        this.changeFacility(created, created.icaoStruct.ident);
    }

    /**
     * What a page put over this one leaves of an ident without a match (the KLN 89 trainer, 2026-12-31,
     * report-overlay-pages.md, 1.2, #715):
     *
     * - **A user waypoint is stored:** MSG leaves the ident, the choices and the forms with what was entered, and the
     *   creation goes on. NRST, D-> and ALT end the creation and show the last user waypoint matched, from the choices
     *   with a cursor that is on on the first ident cell, from a form on the field it is on.
     * - **None is stored:** by every key the choices stay with the ident `0`, the cursor too, and a form stays with what was
     *   entered. The trainer erases a latitude entered there, taken for a defect of it (docs/decisions.md).
     *
     * Calls, not read in the trainer: a temporary waypoint of an EFB route does not count as stored, but the choices give way
     * to one the type showed last, by every key, as leaving the type does. Where the ident stays under MSG, a click whose
     * answer is still to come counts as typed. From the choices a cursor on `Leg` or on the OBS course goes to the first ident
     * cell too; the trainer was read with it on the ident and on a choice. With a user waypoint stored but none to give back, because the type has shown
     * none yet or the one shown was deleted on OTH 4, NRST, D-> and ALT let the type take its first one, as leaving it does
     */
    public override covered(by: CoverKind): void {
        const stored = this.anyUserWaypointStored();
        if (stored && by === 'message') {
            return;
        }
        const state = this.state();
        if (state.facility !== null || isFresh(state)) {
            super.covered(by);
            return;
        }
        const onChoices = this.creation === null;
        if (!stored && (!onChoices || this.lastShown === null)) {
            this.dropAnswers();
            if (onChoices) {
                this.changeFacility(null, '0');
            }
            return;
        }
        if (onChoices && this.isCursorActive()) {
            this.cursorController.focusField(this.selector().cell(0));
        }
        if (this.lastShown === null) {
            this.creation = null;
            this.forgetIdent();
        }
        //The waypoint shown ends the creation (changeFacility)
        super.covered(by);
    }

    /** The state is fresh again: the type then loads its first waypoint (WaypointPage.restoreIfFresh) */
    private forgetIdent(): void {
        const state = this.state();
        state.ident = '';
        state.lastMatch = null;
    }

    /** A page another USR page has replaced over its state passes it on unchanged */
    protected override givesBackOnLeave(): boolean {
        return this.isApproval() || newestPage.get(this.state()) === this;
    }

    /**
     * Leaving the page. Leaving the type (no other USR page replaced this one) forgets the creation; an ident without a
     * match with no waypoint to give back is forgotten too, and the state is fresh again
     */
    public override destroy(): void {
        const leavesType = !this.isApproval() && newestPage.get(this.state()) === this;
        super.destroy();
        if (leavesType) {
            const state = this.state() as UsrPageState;
            newestPage.delete(state);
            state.creation = null;
            if (state.facility === null) {
                this.forgetIdent();
            }
        }
    }
}

type Usr1Children = {
    ident: UserSelector,
    rank: RankField,
    latitude: LatitudeEditor,
    longitude: LongitudeEditor,
    bearing: BearingField,
};

/**
 * USR 1 of a stored user waypoint (3-56; 4-32; spec of session 6, section 6.3; the KLN 89 trainer, 2026-12-05). Cells of
 * the whole screen:
 *
 * ```
 * | ZQA            |   ident 8-12
 * |   N 44<deg>00.00'  |   10-20
 * |   W 88<deg>30.00'  |   10-20
 * |>355<deg>To 53.8nm  |   the bearing line (BearingField), cells 7-20
 * ```
 *
 * - The cursor stops on the ident's cells, the latitude, the longitude and the bearing line, which is the end.
 * - The latitude and the longitude are the editors of SET 1. ENT on a changed latitude moves the waypoint in the
 *   repository, which saves it, and the cursor to the longitude; ENT on a changed longitude moves it and the cursor to
 *   the bearing line, which keeps the cursor on (the trainer, 2026-10-11 and 2026-12-05). CLR during an entry brings
 *   the old value back.
 * - An open entry is dropped, unsaved, when the waypoint changes under it (a late answer of a click or a scan step).
 * - **The L/L template** of a creation (spec section 6.3; the trainer, 2026-12-05): the latitude `_ __<deg>__.__'` and
 *   the longitude `____<deg>__.__'` underscored, the bearing line dashed. The cursor stops on the ident cells, the
 *   latitude and the longitude; the bearing line is no stop. ENT on the latitude moves the cursor to the longitude and
 *   creates nothing; the ENT that completes both coordinates creates the waypoint, the longitude's or, when the
 *   longitude came first, the latitude's (a call, spec section 11). USR 1 then shows it with the cursor off. The values
 *   are the creation's, so they stay while the knob visits USR 2 and USR 3. A full data base refuses the creation, and
 *   the cursor stays on the field.
 */
export class Usr1Page extends UsrPage {
    readonly pageNumber = 1;
    readonly children: UIElementChildren<Usr1Children>;
    readonly cursorController: CursorController;

    /**
     * @param props the services
     * @param approval the waypoint to show for its approval, outside the type's state (WaypointConfirmPage)
     * @param own a state of the page's own in place of the type's (WaypointPage)
     * @param act makes the page an ACT page (ActPage)
     */
    constructor(props: PageProps, approval: UserFacility | null = null, own: UsrPageState | null = null, act: ActContext | null = null) {
        super(props, approval, own, act);
        const bearingTo = props.memory.bearingTo;
        this.children = new UIElementChildren<Usr1Children>({
            ident: this.newSelector(),
            rank: this.newRankField(),
            latitude: new LatitudeEditor(() => this.facility?.lat ?? this.creation?.latitude ?? null, lat => this.enterLatitude(lat)),
            longitude: new LongitudeEditor(() => this.facility?.lon ?? this.creation?.longitude ?? null, lon => this.enterLongitude(lon)),
            bearing: new BearingField(props, {get: () => bearingTo.usr, set: to => bearingTo.usr = to}, () => this.facility),
        });
        this.cursorController = new CursorController(this.children);
        this.redraw();
    }

    protected selector(): UserSelector {
        return this.children.get('ident');
    }

    /** A latitude: moves the waypoint shown, or is the creation's */
    private enterLatitude(lat: number): boolean {
        const creation = this.creation;
        if (this.facility === null && creation !== null) {
            creation.latitude = lat;
            return this.createIfComplete(creation);
        }
        this.move(lat, this.facility?.lon);
        return true;
    }

    /** A longitude: moves the waypoint shown, or is the creation's */
    private enterLongitude(lon: number): boolean {
        const creation = this.creation;
        if (this.facility === null && creation !== null) {
            creation.longitude = lon;
            return this.createIfComplete(creation);
        }
        this.move(this.facility?.lat, lon);
        return true;
    }

    /**
     * Creates the waypoint once both coordinates are entered, and shows it with the cursor off
     * @returns false when the data base is full: the field keeps the cursor
     */
    private createIfComplete(creation: UserWaypointCreation): boolean {
        if (creation.latitude === null || creation.longitude === null) {
            return true;
        }
        const created = this.createWaypoint(creation.latitude, creation.longitude);
        if (created === null) {
            return false;
        }
        this.showCreated(created);
        return true;
    }

    /** Moves the waypoint shown in the repository, which publishes the change: the persistor saves it */
    private move(lat: number | undefined, lon: number | undefined): void {
        const facility = this.facility;
        if (facility === null || lat === undefined || lon === undefined) {
            return;
        }
        moveUserWaypoint(this.props, facility, lat, lon);
    }

    protected override changeFacility(facility: UserFacility | null, ident: string): void {
        this.children.get('latitude').clear();
        this.children.get('longitude').clear();
        super.changeFacility(facility, ident);
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {this.rowZero(<span>{this.arrowCell()}{c.get('ident').render()}{' '}{c.get('rank').render()}{' '.repeat(8)}</span>)}{'\n   '}
                {c.get('latitude').render()}{'  \n   '}
                {c.get('longitude').render()}{'  \n'}
                {c.get('bearing').render()}{'  '}
            </pre>
        );
    }

    /**
     * The editors and the bearing line draw themselves. Without a waypoint the bearing line is no cursor stop, and the
     * coordinates are stops only in a creation
     */
    protected override redraw(): void {
        //No coordinate takes the cursor on ACT 1 (the KLN 89 trainer, 2026-11-29, #546)
        const readonly = (this.facility === null && this.creation === null) || this.isAct();
        this.children.get('latitude').isReadonly = readonly;
        this.children.get('longitude').isReadonly = readonly;
        this.children.get('bearing').isReadonly = this.facility === null;
    }
}

type Usr2Children = {
    ident: UserSelector,
    rank: RankField,
    reference: WaypointEditor,
    radial: RadialEditor,
    distance: DistanceEditor,
};

/** What USR 2 shows: the reference, the magnetic radial from it and the distance in NM, each null when there is none */
interface ReferenceValues {
    reference: Facility | null;
    radial: number | null;
    distance: number | null;
}

/**
 * USR 2 of a stored user waypoint (3-56, 3-57; 4-33, 4-34; spec of session 6, section 6.4; the KLN 89 trainer,
 * 2026-11-26, and its checks of 2026-10-07 and 2026-10-12, #207, #286, #288). Cells of the whole screen, those of INT 2:
 *
 * ```
 * | ZQA            |   ident 8-12
 * | Ref:    KLO    |   the reference's ident from cell 16 (WaypointEditor)
 * | Rad:   313.3<deg>  |   the radial right aligned to 19, the degree sign in 20 (RadialEditor)
 * | Dis:   19.5nm  |   the distance right aligned to 18, the unit of SET 8 in 19 and 20 (DistanceEditor)
 * ```
 *
 * - **The reference** is the nearest VOR (`props.nearestVor`), with the radial from it, magnetic by its own variation
 *   (KLNMagvar.referenceMagvar), and the distance. It is searched when the page is built and whenever the waypoint
 *   moves or changes, never while the page stays for another reason: the trainer kept entered values for 31 s. Until
 *   the search answers, and without a VOR within 1000 NM (#207), the three values are dashed and the cursor still
 *   reaches all three.
 * - **Ref** is the untyped ident field of INT 2, with the approval and any waypoint type. A new Ref keeps the position
 *   and recomputes Rad and Dis from it; the cursor goes to Rad. While Ref is typed, Rad and Dis keep their numbers
 *   (unlike INT 2, which dashes them). An ident no waypoint has is refused with `NoSuch` / `Wpt`, and Ref shows what it
 *   showed before, the cursor on it, also in the R/D form: an exception to the note on 4-30, by which such an ident starts
 *   a creation, as INT 2's Ref does (the trainer, 2026-12-27; the maintainer takes the note for an error; #635).
 * - **Rad**: a new radial moves the waypoint along it, at the distance shown, and the cursor goes to Dis. **Dis**: a new
 *   distance moves it along the radial shown, and the cursor stays on Dis. The radial entered is magnetic by the
 *   reference's variation; it is turned true and the waypoint placed on the great circle from the reference.
 * - Without a reference (dashed values) a typed Rad or Dis is taken and shown, the cursor moves on, and the waypoint
 *   does not move (#286).
 * - CLR without an open entry does nothing, during one it brings the old value back; ENT on a closed field does
 *   nothing (the fields' own rules).
 * - **The values entered stay while the page stays,** also with the cursor off, and a later answer of the nearest VOR
 *   search does not replace them; a new page (USR 1 and back, another type) searches the nearest VOR again.
 * - **The R/D form** of a creation (spec section 6.4; the trainer, the second check of 2026-11-26 and 2026-12-05):
 *   Ref, Rad and Dis underscored, the values the creation's. The approval of a Ref blanks Rad and Dis and puts the
 *   cursor on Rad, whatever was entered before; Rad and Dis never blank each other; the ENT that fills the last of the
 *   three creates the waypoint, at the radial (magnetic by the reference's variation, turned true) and the distance
 *   from the reference. Then the cursor turns off and the page shows the entered Ref, Rad and Dis while it stays. A
 *   full data base refuses the creation, and the cursor stays on the field.
 * - Without a waypoint and without a creation (the moment before USR 0 replaces the page) Ref, Rad and Dis are no
 *   cursor stops, and the values are dashed.
 */
export class Usr2Page extends UsrPage {
    readonly pageNumber = 2;
    readonly children: UIElementChildren<Usr2Children>;
    readonly cursorController: CursorController;
    private values: ReferenceValues = {reference: null, radial: null, distance: null};
    /** Whether the pilot entered a value since the last search: an answer of the search then changes nothing */
    private entered = false;
    /** Counts the searches, so that an answer for a former waypoint or position is dropped */
    private referenceSearch = 0;
    /** The waypoint and the position the values belong to, so that a move found in the display tick searches again */
    private searchedFacility: Facility | null = null;
    private searchedLat = NaN;
    private searchedLon = NaN;

    /**
     * @param props the services
     * @param approval the waypoint to show for its approval, outside the type's state (WaypointConfirmPage)
     * @param own a state of the page's own in place of the type's (WaypointPage)
     * @param act makes the page an ACT page (ActPage)
     */
    constructor(props: PageProps, approval: UserFacility | null = null, own: UsrPageState | null = null, act: ActContext | null = null) {
        super(props, approval, own, act);
        this.children = new UIElementChildren<Usr2Children>({
            ident: this.newSelector(),
            rank: this.newRankField(),
            reference: new WaypointEditor(props, {
                value: () => this.shown().reference,
                empty: NOT_ENTERED.repeat(5),
                entered: facility => this.enterReference(facility),
                approval: true,
                unknown: () => this.refuseReference(),
                duplicates: (ident, facilities) => props.pageManager.getMainPage()!.selectDuplicateWaypoint(ident, facilities),
            }),
            radial: new RadialEditor(() => this.shown().radial, radial => this.enterRadial(radial), () => !this.inCreation()),
            distance: new DistanceEditor(props, () => this.shown().distance, distance => this.enterDistance(distance), () => !this.inCreation()),
        });
        this.cursorController = new CursorController(this.children);
        this.searchReference();
        this.redraw();
    }

    protected selector(): UserSelector {
        return this.children.get('ident');
    }

    protected override changeFacility(facility: UserFacility | null, ident: string): void {
        this.children.get('reference').cancel();
        this.children.get('radial').clear();
        this.children.get('distance').clear();
        super.changeFacility(facility, ident);
        this.searchReference();
    }

    /** The values shown: the creation's in the R/D form, else the page's */
    private shown(): ReferenceValues {
        const creation = this.creation;
        return this.facility === null && creation !== null ? creation : this.values;
    }

    /**
     * An approved Ref: the position stays, Rad and Dis are computed from it, and the cursor goes to Rad. In the R/D form
     * it blanks Rad and Dis
     */
    private enterReference(reference: Facility): void {
        const facility = this.facility;
        const creation = this.creation;
        if (facility === null && creation !== null) {
            creation.reference = reference;
            creation.radial = null;
            creation.distance = null;
            this.cursorController.focusField(this.children.get('radial'));
            return;
        }
        this.entered = true;
        this.values = facility === null ? {reference, radial: null, distance: null} : this.measure(reference, facility);
        this.cursorController.focusField(this.children.get('radial'));
    }

    /**
     * A new radial, magnetic: the waypoint moves along it at the distance shown. In the R/D form it may complete the three
     * @returns false when the data base refuses the creation: the field keeps the cursor
     */
    private enterRadial(radial: number): boolean {
        const creation = this.creation;
        if (this.facility === null && creation !== null) {
            creation.radial = radial;
            return this.createIfComplete(creation);
        }
        this.entered = true;
        this.values.radial = radial;
        this.place();
        return true;
    }

    /**
     * A new distance in NM: the waypoint moves along the radial shown. In the R/D form it may complete the three
     * @returns false when the data base refuses the creation: the field keeps the cursor
     */
    private enterDistance(distance: number): boolean {
        const creation = this.creation;
        if (this.facility === null && creation !== null) {
            creation.distance = distance;
            return this.createIfComplete(creation);
        }
        this.entered = true;
        this.values.distance = distance;
        this.place();
        return true;
    }

    /** An ident no waypoint has in Ref: the entry ends with the old value, and no creation starts (#635) */
    private refuseReference(): void {
        this.children.get('reference').cancel();
        showScratchpad(this.props.bus, NO_SUCH_WPT);
    }

    /**
     * Creates the waypoint once Ref, Rad and Dis are entered, and shows it with the cursor off and the values entered,
     * which stay while the page stays: the search for the nearest VOR the new waypoint starts changes nothing
     * @returns false when the data base is full
     */
    private createIfComplete(creation: UserWaypointCreation): boolean {
        const {reference, radial, distance} = creation;
        if (reference === null || radial === null || distance === null) {
            return true;
        }
        const placed = this.placeAt(reference, radial, distance);
        if (placed === null) {
            return true;
        }
        const created = this.createWaypoint(placed.lat, placed.lon);
        if (created === null) {
            return false;
        }
        this.showCreated(created);
        this.values = {reference, radial, distance};
        this.entered = true;
        return true;
    }

    /**
     * The position at the radial, magnetic by the reference's variation (a manual one for any reference but a VOR, 4-47;
     * the KLN 89 trainer, 2026-12-08), and the distance in NM from the reference, on the great circle; null for a value
     * that is no number
     */
    private placeAt(reference: Facility, radial: number, distance: number): GeoPoint | null {
        const radialTrue = MagVar.magneticToTrue(radial, this.props.magvar.referenceMagvar(reference));
        if (!Number.isFinite(radialTrue) || !Number.isFinite(distance)) {
            return null;
        }
        return new GeoPoint(reference.lat, reference.lon).offset(radialTrue, UnitType.NMILE.convertTo(distance, UnitType.GA_RADIAN), new GeoPoint(0, 0));
    }

    /**
     * Places the waypoint at the radial and the distance from the reference, when all three are known (#286: nothing
     * moves without a reference). A distance entered on a waypoint that lies on its reference, whose radial is dashed,
     * is shown and moves nothing either: a call, after #286, since the trainer was not checked for it. The repository
     * publishes the move, and the persistor saves it
     */
    private place(): void {
        const facility = this.facility;
        const {reference, radial, distance} = this.values;
        if (facility === null || reference === null || radial === null || distance === null) {
            return;
        }
        const placed = this.placeAt(reference, radial, distance);
        if (placed === null) {
            return;
        }
        moveUserWaypoint(this.props, facility, placed.lat, placed.lon);
        //The page's own move searches nothing: the values it placed the waypoint by stay
        this.searchedLat = facility.lat;
        this.searchedLon = facility.lon;
    }

    /**
     * The radial from the reference, magnetic by its variation, and the distance in NM. A waypoint on its reference has
     * no radial: the trainer showed `---.-\u00B0` and `0.0nm` for a user waypoint at the position of the VOR BAE
     * (2026-12-05, Q12)
     */
    private measure(reference: Facility, facility: Facility): ReferenceValues {
        const {radial, distance} = measureFromReference(this.props.magvar, reference, facility.lat, facility.lon);
        return {reference, radial, distance};
    }

    /** Searches the nearest VOR of the waypoint shown; the values of the former waypoint or position are dropped */
    private searchReference(): void {
        const facility = this.facility;
        const search = ++this.referenceSearch;
        this.values = {reference: null, radial: null, distance: null};
        this.entered = false;
        this.searchedFacility = facility;
        this.searchedLat = facility?.lat ?? NaN;
        this.searchedLon = facility?.lon ?? NaN;
        if (facility !== null) {
            reportErrors(this.findReference(facility, search), this.props.bus);
        }
    }

    private async findReference(facility: Facility, search: number): Promise<void> {
        const found = await this.props.nearestVor.find(facility.lat, facility.lon);
        if (search !== this.referenceSearch || this.entered || found === null) {
            return;
        }
        this.values = this.measure(found, facility);
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {this.rowZero(<span>{this.arrowCell()}{c.get('ident').render()}{' '}{c.get('rank').render()}{' '.repeat(8)}</span>)}{'\n Ref:    '}
                {c.get('reference').render()}{'  \n Rad:   '}
                {c.get('radial').render()}{'  \n Dis:  '}
                {c.get('distance').render()}{'  '}
            </pre>
        );
    }

    /**
     * A waypoint that moved or changed under the page, without a click or a scan of its own (an approval's USR 1 over
     * this page, the waypoint given back when the page before was left on an ident without a match): searched again
     */
    override tick(blink: boolean): void {
        const facility = this.facility;
        if (facility !== this.searchedFacility || (facility !== null && (facility.lat !== this.searchedLat || facility.lon !== this.searchedLon))) {
            this.searchReference();
        }
        super.tick(blink);
    }

    /** The fields draw themselves; without a waypoint Ref, Rad and Dis are cursor stops only in the R/D form */
    protected override redraw(): void {
        //Ref, Rad and Dis take no cursor on ACT 2 (the KLN 89 trainer, 2026-11-29, #546)
        const readonly = (this.facility === null && this.creation === null) || this.isAct();
        this.children.get('reference').isReadonly = readonly;
        this.children.get('radial').isReadonly = readonly;
        this.children.get('distance').isReadonly = readonly;
    }

    /**
     * Leaving the page or a power-off: an answer still to come for the reference changes nothing. A page left is not
     * shown again (a new visit builds a new page), so the increment is defensive
     */
    public override destroy(): void {
        this.referenceSearch++;
        this.children.get('reference').cancel();
        super.destroy();
    }
}

type Usr3Children = {
    ident: UserSelector,
    rank: RankField,
    line1: RemarkEditor,
    line2: RemarkEditor,
    line3: RemarkEditor,
};

/**
 * USR 3 (3-57; spec of session 6, section 6.5; the KLN 89 trainer, 2026-12-05). Cells of the whole screen:
 *
 * ```
 * | WPTX           |   ident 8-12
 * |  [Remarks]     |   without a remark: [Remarks] 9-17; with one, its three lines of 16 cells, 7-22
 * |                |
 * |                |
 * ```
 *
 * The remark lines are APT 6's (RemarkRows), keyed by the user waypoint's ICAO, in the same store and its 100 slots. The
 * trainer freezes after ENT on a USR 3 line and never shows USR 3 with a remark, so the lines are built as on APT 6,
 * whose lines the trainer showed (spec section 3).
 *
 * - The cursor stops on the ident's cells, then on each line as one field; the outer knob stops at line 3.
 * - An open line is dropped, unsaved, when the waypoint changes under it; an ident without a match puts the cursor of a
 *   line on the first ident cell, as on APT 6.
 * - Without a waypoint, also during a creation, the page shows `No Matching` / `Waypoint`, and the lines are no cursor
 *   stops: the cursor stops only on the ident cells (spec section 6.5; the trainer, 2026-12-05).
 */
export class Usr3Page extends UsrPage {
    readonly pageNumber = 3;
    readonly children: UIElementChildren<Usr3Children>;
    readonly cursorController: CursorController;
    private readonly remarkRows: RemarkRows;

    /**
     * @param props the services
     * @param approval the waypoint to show for its approval, outside the type's state (WaypointConfirmPage)
     * @param own a state of the page's own in place of the type's (WaypointPage)
     * @param act makes the page an ACT page (ActPage)
     */
    constructor(props: PageProps, approval: UserFacility | null = null, own: UsrPageState | null = null, act: ActContext | null = null) {
        super(props, approval, own, act);
        this.remarkRows = new RemarkRows(props, () => this.facility);
        const [line1, line2, line3] = this.remarkRows.lines();
        this.children = new UIElementChildren<Usr3Children>({
            ident: this.newSelector(),
            rank: this.newRankField(),
            line1,
            line2,
            line3,
        });
        this.cursorController = new CursorController(this.children);
        this.redraw();
    }

    protected selector(): UserSelector {
        return this.children.get('ident');
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {this.rowZero(<span>{this.arrowCell()}{c.get('ident').render()}{' '}{c.get('rank').render()}{' '.repeat(8)}</span>)}{'\n'}
                {c.get('line1').render()}{'\n'}
                {c.get('line2').render()}{'\n'}
                {c.get('line3').render()}
            </pre>
        );
    }

    protected override changeFacility(facility: UserFacility | null, ident: string): void {
        this.remarkRows.dropOpenLines();
        if (facility === null && this.remarkRows.lines().some(line => line.isFocused)) {
            this.cursorController.focusField(this.selector().cell(0));
        }
        super.changeFacility(facility, ident);
    }

    protected override redraw(): void {
        this.remarkRows.setReadonly(this.facility === null);
    }
}

type Usr0Children = {
    ident: UserSelector,
    latLon: Button,
    radDis: Button,
    presentPos: Button,
};

/**
 * USR 0, the creation choices for an ident no user waypoint has (3-56; 4-30 to 4-35; spec of session 6, section 6.2; the
 * KLN 89 trainer, 2026-12-05). Cells of the whole screen:
 *
 * ```
 * | 9C    USR at:  |   ident 8-12, `USR at:` 14-20
 * | User Pos L/L?  |   8-20
 * | User Pos R/D?  |   8-20
 * | Present Pos?   |   8-19
 * ```
 *
 * - No slot of the page tree: it stands in the slot of the USR page it replaced (slotClass), so the type keeps that
 *   page number, and the ident that matches again shows the waypoint there.
 * - The ident cells keep the page ident's rules; a click blanks the cells after it while there is no match (the
 *   selector's fill-in finds nothing).
 * - The cursor stops on the ident cells, then on the three prompts; `Present Pos?` is the end. The inner knob does
 *   nothing with the cursor off (innerKnobWalksPages); the pulled one scans from the last match, as on every waypoint
 *   page (#202).
 * - ENT on `User Pos L/L?`: USR 1 with the L/L template, the cursor on the latitude. ENT on `User Pos R/D?`: USR 2 with
 *   the R/D form, the cursor on Ref. ENT on `Present Pos?`: the waypoint is created at the receiver's position, without
 *   a fix its last one (the maintainer, 2026-12-05), and USR 1 shows it with the cursor off. A full data base refuses
 *   it with `USR DB` / `Full`, and the page and the cursor stay.
 */
export class Usr0Page extends UsrPage {
    readonly pageNumber = 0;
    readonly children: UIElementChildren<Usr0Children>;
    readonly cursorController: CursorController;

    /**
     * @param props the services
     * @param replaced the class of the USR page this page replaced, whose slot it stands in
     * @param own a state of the page's own in place of the type's (WaypointPage)
     */
    constructor(props: PageProps, private replaced: UsrPageClass = Usr1Page, own: UsrPageState | null = null) {
        super(props, null, own);
        this.children = new UIElementChildren<Usr0Children>({
            ident: this.newSelector(),
            latLon: new Button('User Pos L/L?', () => this.startLatLon()),
            radDis: new Button('User Pos R/D?', () => this.startRadDis()),
            presentPos: new Button('Present Pos?', () => this.createAtPresentPosition()),
        });
        this.cursorController = new CursorController(this.children);
    }

    protected selector(): UserSelector {
        return this.children.get('ident');
    }

    public override slotClass(): new (props: PageProps) => FourLinePage {
        return this.replaced;
    }

    /** The inner knob does nothing on USR 0 (the trainer, 2026-12-05: four clicks both ways) */
    public override innerKnobWalksPages(): boolean {
        return false;
    }

    protected override onTypeState(slot: UsrPageClass): UsrPage {
        return new Usr0Page(this.props, slot);
    }

    /** USR 0 is the page an ident without a match asks for */
    protected override asksForUsr0(): boolean {
        return false;
    }

    /** A waypoint shown, by a click or a scan: the page USR 0 replaced shows it */
    protected override follow(): void {
        if (this.facility !== null) {
            this.replaceBy(new this.replaced(this.props, null, this.own));
        }
    }

    /** `User Pos L/L?`: USR 1 with the L/L template, the cursor on the latitude */
    private startLatLon(): void {
        this.creation = newCreation();
        const page = new Usr1Page(this.props, null, this.own);
        this.replaceBy(page, page.children.get('latitude'));
    }

    /** `User Pos R/D?`: USR 2 with the R/D form, the cursor on Ref */
    private startRadDis(): void {
        this.creation = newCreation();
        const page = new Usr2Page(this.props, null, this.own);
        this.replaceBy(page, page.children.get('reference'));
    }

    /** `Present Pos?`: the waypoint at the receiver's position, shown on USR 1 with the cursor off */
    private createAtPresentPosition(): void {
        const position = this.props.gps.coords;
        const created = this.createWaypoint(position.lat, position.lon);
        if (created === null) {
            return;
        }
        this.replaced = Usr1Page;
        this.showCreated(created);
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {this.rowZero(<span>{this.arrowCell()}{c.get('ident').render()}{' USR at:  '}</span>)}{'\n '}
                {c.get('latLon').render()}{'  \n '}
                {c.get('radDis').render()}{'  \n '}
                {c.get('presentPos').render()}{'   '}
            </pre>
        );
    }
}
