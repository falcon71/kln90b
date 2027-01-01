import {Facility, FSComponent, NodeReference, VNode} from '@microsoft/msfs-sdk';
import {CursorController, EnterResult, Field} from "../pages/CursorController";
import {PageProps, UIElementChildren} from '../pages/Page';
import {TickController} from "@klncore/TickController";
import {StatusLineMessage, StatusLineMessageEvents} from "./StatusLine";
import {WaypointEditor} from "./editors/WaypointEditor";
import {ListItem} from "./ListItem";
import {FlightplanArrow} from "./displays/FlightplanArrow";
import {IcaoFixedLength} from "../data/navdata/IcaoFixedLength";
import {TextDisplay} from "./displays/TextDisplay";
import {SixLineHalfPage} from "../pages/FiveSegmentPage";
import {FplWptEnterMode} from "./FlightplanList";
import {KLNFlightplanLeg, KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {canMoveArcEntry} from "@klncore/data/flightplan/ArcEntryMove";
import {getWptSuffix} from "../data/navdata/ProcedureTexts";
import {reportErrors} from "@klncore/ErrorEvent";
import {isSidStarFlyOver} from "@klncore/data/navdata/FlyOverWaypoints";
import {WaypointTypePage} from "../pages/left/WaypointTypePage";

export interface FlightplanListItemProps extends PageProps {
    fplIdx: number,
    origWptIdx: number, //The actual index of this leg in the flightplan. -1 when it is a new waypoint not yet in the fpl
    leg: KLNFlightplanLeg | null,
    wptIdx: number, //The index to display to the user
    wpt: Facility | null,
    onCreate: (idx: number, mode: FplWptEnterMode, keyboardKey?: string) => void,
    onDelete: (idx: number) => void,
    onMoveArc: (idx: number) => void, //6-17: MOVE ? on the entry of a DME arc
    onInsertDone: (idx: number, value: Facility | null, leg: KLNFlightplanLeg | null) => boolean, //false: refused with FPL FULL (#240)
    onBeforeDelete: (idx: number) => StatusLineMessage | null,
    //#380: true when the addition that is about to open asks first to make room; `retry` repeats it on the rebuilt row
    askRoom: (idx: number, retry: () => void) => boolean,
    arcEnd: boolean, //#511: the end fix of a DME arc, nothing is added in front of it
    arcFix: boolean, //#603: the start or the end fix of a DME arc
    parent: SixLineHalfPage,
    cursorController: CursorController,
}

type FlightplanListItemTypes = {
    arrow: FlightplanArrow | TextDisplay
}

export class FlightplanListItem implements Field, ListItem {
    readonly children: UIElementChildren<FlightplanListItemTypes>;
    public isEntered = false;
    public isDeleting = false;
    public isMoving = false; //6-17: the MOVE ? question on the entry of a DME arc
    public isFocused = false;
    public readonly isReadonly = false;
    public wpt: Facility | null;
    public readonly origWptIdx: number;
    protected readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    protected readonly readonlyRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    protected readonly delRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    protected readonly moveRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private waypointEditor: WaypointEditor;
    private insertRefused = false; //#240 the insert of the last confirmation was refused with FPL FULL
    private refEntry = false; //#291 the reference waypoint of the REF page, from its confirmation until the entry is left
    private typeCheckRunning = false; //#77 the airport of the waypoint waiting for its approval is being loaded
    private sidStarAnswer = false; //#77 4-3: the approval that runs now inserts the waypoint as a SID/STAR fly-over
    private readonly type: KLNLegType;
    private readonly wptIdent: string;

    public constructor(protected props: FlightplanListItemProps) {
        this.wpt = this.props.wpt;
        this.origWptIdx = this.props.origWptIdx;

        this.children = new UIElementChildren<FlightplanListItemTypes>({
            arrow: this.props.fplIdx === 0 ? new FlightplanArrow(props.origWptIdx, props.memory.navPage, props.cursorController) : new TextDisplay(" "),
        });  //The waypointeditor is not a child. We must steal all events and handle them ourself

        this.waypointEditor = new WaypointEditor({
            ...props,
            value: this.wpt,
            enterCallback: this.setFacility.bind(this),
            offerCreation: true, //#262 4-2: every flight plan page
        });

        this.type = this.props.leg?.type ?? KLNLegType.USER;

        if (this.type === KLNLegType.APP) {
            const suffix = getWptSuffix(this.props.leg?.fixType);
            this.wptIdent = (this.wpt!.icaoStruct.ident + suffix).padEnd(6, " ");
        } else {
            this.wptIdent = IcaoFixedLength.getIdentFromFacility(this.wpt);
        }

    }

    public render(): VNode {
        let colon: string;
        switch (this.type) {
            case KLNLegType.APP:
                colon = " ";
                break;
            case KLNLegType.SID:
            case KLNLegType.STAR:
                colon = this.props.arcFix ? " " : "."; //#603, the KLN 89 trainer, 2026-12-15: a blank on the fixes of an arc
                break;
            case KLNLegType.USER:
                colon = ":";
                break;
        }
        const wptEditor = this.type === KLNLegType.APP ? (
            <span ref={this.readonlyRef}>{this.wptIdent}</span>) : this.waypointEditor.render();


        //The manual is wrong for delete, the questionmark is at the very end: https://youtu.be/S1lt2W95bLA?t=189
        return (<span>
            <span ref={this.ref}>
                {this.children.get("arrow").render()}{(this.props.wptIdx + 1).toString().padStart(2, " ")}{colon}{wptEditor}
            </span>
            <span ref={this.delRef} class="d-none inverted">
                DEL {IcaoFixedLength.getIdentFromFacility(this.wpt)} ?
            </span>
            <span ref={this.moveRef} class="d-none inverted">
                MOVE      ?
            </span>
        </span>);
    }

    /**
     * MOVE ? stays open and live under the Direct To page, as it does under MSG and ALT, while DEL goes (the KLN 89 trainer,
     * 2027-01-01 and 2026-12-28; 6-17 does not describe it; #746)
     */
    public get keepsQuestionUnderPage(): boolean {
        return this.isMoving;
    }

    public isWaitingForCreation(): boolean {
        return this.waypointEditor.isWaitingForCreation();
    }

    public setFocused(focused: boolean) {
        this.isEntered = false;
        this.isDeleting = false;
        this.isMoving = false;
        this.isFocused = focused;

        if (!focused && this.waypointEditor.isEntered) {
            //The user aborted the insert by turning the cursor off
            this.props.onInsertDone(this.props.wptIdx, null, null);
        }
        if (this.type !== KLNLegType.APP) {
            this.waypointEditor.setFocused(focused);
        }
    }

    outerLeft(): boolean {
        if (this.isDeleting || this.isMoving) {
            return false; //The knob withdraws the DEL or MOVE ? question (#317)
        }
        return this.waypointEditor.outerLeft();
    }

    outerRight(): boolean {
        if (this.isDeleting || this.isMoving) {
            return false; //The knob withdraws the DEL or MOVE ? question (#317)
        }
        return this.waypointEditor.outerRight();
    }

    innerLeft(): boolean {
        this.isMoving = false; //the inner knob withdraws the MOVE ? question; the approach waypoint then refuses the add
        if (this.refusesAdd()) {
            return true;
        }

        if (this.askRoom(() => this.props.cursorController.innerLeft())) {
            return true; //#380
        }
        if (!this.waypointEditor.isEntered && this.wpt !== null) {
            //We trigger creation of a new leg, we don't enter this waypoint
            this.props.onCreate(this.props.wptIdx, FplWptEnterMode.ROTATE_LEFT);
            return true;
        }
        this.leaveRefEntry(); //#291 3-28
        const handled = this.waypointEditor.innerLeft();
        this.isEntered = this.waypointEditor.isEntered;
        return handled;
    }

    innerRight(): boolean {
        this.isMoving = false;
        if (this.refusesAdd()) {
            return true;
        }

        if (this.askRoom(() => this.props.cursorController.innerRight())) {
            return true; //#380
        }
        if (!this.waypointEditor.isEntered && this.wpt !== null) {
            //We trigger creation of a new leg, we don't enter this waypoint
            this.props.onCreate(this.props.wptIdx, FplWptEnterMode.ROTATE_RIGHT);
            return true;
        }
        this.leaveRefEntry(); //#291
        const handled = this.waypointEditor.innerRight();
        this.isEntered = this.waypointEditor.isEntered;
        return handled;
    }

    isEnterAccepted(): boolean {
        return this.isDeleting || this.isMoving || this.waypointEditor.isEnterAccepted();
    }

    isClearAccepted(): boolean {
        //4-2 step 7: a typed waypoint waiting for approval can be rejected with CLR, also on a blank position (#310)
        return this.wpt !== null || this.waypointEditor.isEntered;
    }

    async enter(): Promise<EnterResult> {
        if (this.isDeleting) {
            this.props.onDelete(this.props.wptIdx);
            this.isDeleting = false;
            this.isEntered = false;
            return EnterResult.Handled_Keep_Focus;
        } else if (this.isMoving) {
            this.props.onMoveArc(this.props.wptIdx); //6-17
            this.isMoving = false;
            this.isEntered = false;
            return EnterResult.Handled_Keep_Focus;
        } else {
            //6-7, C-1: Approach waypoints can't be added. ENT would open an entry in front of this one, like the knobs do.
            //In front of the end fix of an arc only an ENT that takes the waypoint of the right page adds one (#504)
            if (this.refusesAdd(this.waypointEditor.offersRightPageWaypoint())) {
                return EnterResult.Handled_Keep_Focus;
            }
            //#380: only an ENT that takes the waypoint of the right page adds one (3-15)
            if (this.waypointEditor.offersRightPageWaypoint()
                && this.askRoom(() => reportErrors(this.props.cursorController.enter(), this.props.bus))) {
                return EnterResult.Handled_Keep_Focus;
            }
            if (!this.waypointEditor.isEntered && this.wpt !== null) {
                //#504: ENT on a filled row only takes the waypoint of the right page (3-15). With none, it has no
                //effect, like ENT on any field with nothing to accept (#354)
                if (this.waypointEditor.offersRightPageWaypoint()) {
                    this.props.onCreate(this.props.wptIdx, FplWptEnterMode.ENTER);
                }
                return EnterResult.Handled_Keep_Focus;
            }
            const pending = this.type === KLNLegType.USER ? this.waypointEditor.pendingValue() : null;
            if (pending !== null && await this.asksWaypointType(pending)) {
                return EnterResult.Handled_Keep_Focus; //#77
            }
            const wasBlank = this.wpt === null;
            this.insertRefused = false;
            const handled = await this.waypointEditor.enter();
            this.isEntered = this.waypointEditor.isEntered;
            if (this.insertRefused) {
                //4-4, C-1: nothing was added and the list is rebuilt as stored. The cursor stays where the refused
                //entry was, on the waypoint the insert was in front of (#240)
                return EnterResult.Handled_Keep_Focus;
            }
            //The first ENT on a typed ident also leaves wpt null, but the editor still waits for the approval
            //(isEntered); only the confirmed blank ends the insert
            if (wasBlank && this.wpt === null && !this.waypointEditor.isEntered && handled === EnterResult.Handled_Move_Focus) {
                //The blank was confirmed: the insert ends and its row goes. The cursor stays at its index, which is
                //the waypoint the insert was in front of, or the blank position at the end (#310)
                return EnterResult.Handled_Keep_Focus;
            }
            return handled;
        }
    }

    /**
     * #77 4-2..4-3: the approval of a SID/STAR waypoint that is flown over asks first whether it is used en route or as
     * the SID/STAR waypoint (WaypointTypePage). Only an en route entry asks; a waypoint added inside a SID/STAR is a
     * procedure leg already. Loading the airport takes a moment, and an ENT meanwhile does nothing, so that the waypoint
     * is not inserted twice (our choice, design doc of #77)
     * @return true when this approval is handled here: the question is shown, or the airport is still loading
     */
    private async asksWaypointType(fix: Facility): Promise<boolean> {
        if (this.typeCheckRunning) {
            return true;
        }
        this.typeCheckRunning = true;
        let isFlyOver: boolean;
        try {
            isFlyOver = await isSidStarFlyOver(fix, this.props.facilityLoader);
        } finally {
            this.typeCheckRunning = false;
        }
        if (!this.isShown()) {
            return true; //The unit was turned off or the page left while the airport was loading
        }
        if (this.waypointEditor.pendingValue() !== fix) {
            return true; //CLR or the knob ended the approval while the airport was loading
        }
        if (isFlyOver) {
            reportErrors(this.askWaypointType(fix), this.props.bus);
        }
        return isFlyOver;
    }

    /**
     * #77 4-3: the answer completes the approval: EN ROUTE inserts the waypoint as any other, SID/STAR as a fly-over. CLR
     * ends the entry as CLR on the approval does (4-2 step 7)
     */
    private async askWaypointType(fix: Facility): Promise<void> {
        //The page takes every key of the left side while it is shown, so the approval is still pending when it answers
        const sidStar = await WaypointTypePage.ask({...this.props, fix: fix, parent: this.props.parent});
        if (sidStar === null) {
            this.props.parent.clear(); //The CLR of the flight plan page, as CLR on the approval itself reaches this row
            return;
        }
        this.sidStarAnswer = sidStar;
        this.insertRefused = false;
        let handled: EnterResult;
        try {
            handled = await this.waypointEditor.enter();
        } finally {
            this.sidStarAnswer = false;
        }
        this.isEntered = this.waypointEditor.isEntered;
        //CursorController.enter returned before the answer, so its cursor handling is done here
        if (this.insertRefused) {
            //4-4, C-1: the list was rebuilt as stored; the cursor stays on the waypoint the insert was in front of (#240)
            this.props.cursorController.refocus();
        } else if (handled === EnterResult.Handled_Move_Focus) {
            //The cursor moves on as after any approval
            this.props.cursorController.outerRight();
        }
    }

    /**
     * #77: this row's flight plan page is still the left page of the unit's main page. A power-off replaces the main page
     */
    private isShown(): boolean {
        const mainPage = this.props.pageManager.getMainPage();
        return mainPage !== null && mainPage.getLeftPage() === this.props.parent;
    }

    public confirmCurrentValue(): Promise<void> {
        this.refEntry = true; //#291 only the REF page confirms a waypoint this way
        return this.waypointEditor.confirmCurrentValue();
    }

    tick(blink: boolean): void {
        if (!TickController.checkRef(this.ref)) {
            return;
        }

        if (this.type === KLNLegType.APP) {
            if (this.isFocused) {
                this.readonlyRef.instance.classList.add("inverted");
            } else {
                this.readonlyRef.instance.classList.remove("inverted");
            }
        }

        if (this.isDeleting) {
            this.ref.instance.classList.add("d-none");
            this.delRef.instance.classList.remove("d-none");
            if (blink) {
                this.delRef.instance.classList.add("inverted-blink");
            } else {
                this.delRef.instance.classList.remove("inverted-blink");
            }
        } else {
            this.ref.instance.classList.remove("d-none");
            this.delRef.instance.classList.add("d-none");
        }
        if (this.isMoving) {
            this.ref.instance.classList.add("d-none");
            this.moveRef.instance.classList.remove("d-none");
            if (blink) {
                this.moveRef.instance.classList.add("inverted-blink");
            } else {
                this.moveRef.instance.classList.remove("inverted-blink");
            }
        } else {
            this.moveRef.instance.classList.add("d-none");
        }
        //children is not set, so we have to do this manually
        this.waypointEditor.tick(blink);
        this.waypointEditor.children.walk(c => c.tick(blink));

    }

    /**
     * #646: a waypoint is entered on this row, which is not in the plan: its ident is typed, or it waits for its approval.
     * CLR blanks the row again and leaves only the blank to be confirmed: that is no entry
     */
    public isAppendOpen(): boolean {
        return this.origWptIdx === -1 && !this.waypointEditor.isBlank();
    }

    /**
     * #291: this row is the reference waypoint of the REF page, whose approval is still pending
     */
    public isAwaitingRefApproval(): boolean {
        return this.refEntry && this.waypointEditor.isWaitingForConfirmation();
    }

    /**
     * #291: this row is the reference waypoint of the REF page, from its confirmation until the entry is left. It
     * stays true while the approval is carried out.
     */
    public isRefEntry(): boolean {
        return this.refEntry;
    }

    /**
     * #291 3-28: typing over the waiting reference waypoint makes the row an ordinary new entry again. It is not in the
     * plan, so it holds no waypoint and CLR must not ask DEL for it.
     */
    private leaveRefEntry(): void {
        if (this.refEntry) {
            this.refEntry = false;
            this.wpt = null;
        }
    }

    clear(): boolean {
        if (this.wpt === null) {
            if (!this.waypointEditor.isEntered) {
                return false;
            }
            const wasWaitingForCreation = this.waypointEditor.isWaitingForCreation();
            //4-2 step 7: the waypoint page goes and the position is blank again (#310)
            const handled = this.waypointEditor.clear();
            this.isEntered = this.waypointEditor.isEntered;
            if (wasWaitingForCreation && !this.waypointEditor.isWaitingForCreation()) {
                //#262, checked in the KLN 89 trainer, 2026-10-15: CLR on the creation page ends the insert. Its row
                //goes, or the blank position at the end is built again, and the cursor stays at its index
                this.props.onInsertDone(this.props.wptIdx, null, null);
            }
            return handled;
        }
        if (this.isMoving) { //4-5: a second CLR withdraws MOVE ?
            this.isMoving = false;
            this.isEntered = false;
            return true;
        }
        //6-17, #509, #603: on the start of a DME arc that begins an approach or a STAR, CLR asks MOVE ?, and answers NO INTRCEPT
        //at once at 30 kt or below or without a track (the KLN 89 trainer, 2026-12-15, docs/kln89-trainer-record.md)
        if (this.props.fplIdx === 0 && this.props.leg?.arcData?.movable === true) {
            if (canMoveArcEntry(this.props.sensors.in.gps)) {
                this.isMoving = true;
                this.isEntered = true;
            } else {
                this.props.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "NO INTRCEPT");
            }
            return true;
        }
        //#603: every other fix of a DME arc refuses the deletion as an approach waypoint does (the KLN 89 trainer, 2026-12-15)
        if (this.type === KLNLegType.APP || this.props.arcFix) {
            this.props.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "INVALID DEL");
            return true;
        }

        if (this.isDeleting) { //4-5 delete can be cancelled by pressing clear again
            this.isDeleting = false;
            this.isEntered = false;
            return true;
        }

        const res = this.props.onBeforeDelete(this.props.wptIdx);
        if (res !== null) {
            this.props.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", res);
            return true;
        }

        this.isDeleting = true;
        this.isEntered = true;
        return true;
    }

    /**
     * 6-7, C-1: nothing is added in front of an approach waypoint, nor between the two fixes of a DME arc, so not in front
     * of its end fix (#511; the KLN 89 trainer, 2026-12-15). Refused before the question for room (#380)
     * @param adds false when the key adds nothing anyway (an ENT with no waypoint to take, #504): the end fix then lets
     * it have no effect, while an approach waypoint refuses it as before
     * @return true when the addition was refused with INVALID ADD
     */
    private refusesAdd(adds: boolean = true): boolean {
        if (this.type !== KLNLegType.APP && !(this.props.arcEnd && adds)) {
            return false;
        }
        this.props.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "INVALID ADD");
        return true;
    }

    public isItemFocused(): Boolean {
        return this.isFocused;
    }

    /**
     * #380: the addition that is about to open (an insert row in front of this waypoint, or the entry of the blank
     * position) asks first when FPL 0 is full. Not while an entry is open or a waypoint waits for its approval, such as
     * the reference waypoint of the REF page, which keeps its own path
     * @return true when the question was shown
     */
    private askRoom(retry: () => void): boolean {
        if (this.waypointEditor.isEntered || this.waypointEditor.isWaitingForConfirmation()) {
            return false;
        }
        return this.props.askRoom(this.props.wptIdx, retry);
    }

    /**
     * #380: the key that brought up the question, typed again once room is made. The cursor moves on as after any typed
     * key (KeyboardService)
     */
    private retryKeyboard(key: string): void {
        if (this.props.cursorController.keyboard(key)) {
            this.props.cursorController.outerRight();
        }
    }

    private setFacility(facility: Facility | null) {
        this.wpt = facility;
        //#77 4-3: a SID/STAR answer keeps the waypoint en route and turns off the turn anticipation at it (NavCalculator)
        const leg = this.sidStarAnswer && facility !== null ? {wpt: facility, type: KLNLegType.USER, flyOver: true} : this.props.leg;
        this.insertRefused = !this.props.onInsertDone(this.props.wptIdx, facility, leg);
    }

    public keyboard(key: string): boolean {
        if (this.waypointEditor.refusesKey(key)) {
            return false; //#374 a blank for the first cell: refused before a row is inserted or an edit is opened
        }
        if (!this.isEntered && this.type !== KLNLegType.APP && !this.props.arcEnd && this.askRoom(() => this.retryKeyboard(key))) {
            //#380: handled, so KeyboardService moves this page's cursor on under the question. That is harmless: ENT
            //puts the cursor back on the row the insert goes in front of, CLR turns it off
            return true;
        }
        this.leaveRefEntry(); //#291
        if (!this.isEntered) {
            //We need the normal logic to check if we can actually enter
            if (this.refusesAdd()) {
                return true;
            }

            if (!this.waypointEditor.isEntered && this.wpt !== null) {
                //We trigger creation of a new leg, we don't enter this waypoint
                this.props.onCreate(this.props.wptIdx, FplWptEnterMode.KEYBOARD, key);
                return true;
            }
            const enterHandled = this.waypointEditor.innerRight();
            this.isEntered = this.waypointEditor.isEntered;
            if (!enterHandled) {
                return false;
            }
        }
        return this.waypointEditor.keyboard(key);
    }
}