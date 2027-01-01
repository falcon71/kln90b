import {AirportFacility, Facility, FSComponent, NodeReference, VNode} from '@microsoft/msfs-sdk';
import {NO_CHILDREN, PageProps, UiElement, UIElementChildren} from '../pages/Page';
import {Flightplan, KLNFixType, KLNFlightplanLeg, KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {List} from "./List";
import {FlightplanListItem} from "./FlightplanListItem";
import {Button} from "./Button";
import {CursorController, EnterResult} from "../pages/CursorController";
import {ListItem} from "./ListItem";
import {SixLineHalfPage} from "../pages/FiveSegmentPage";
import {ActiveWaypoint} from "@klncore/data/flightplan/ActiveWaypoint";
import {StatusLineMessageEvents} from "./StatusLine";
import {reportErrors} from "@klncore/ErrorEvent";
import {TextDisplay} from "./displays/TextDisplay";
import {TickController} from "@klncore/TickController";
import {FlightplanArrow} from "./displays/FlightplanArrow";
import {NavPageState} from "../data/VolatileMemory";
import type {MainPage} from "../pages/MainPage";
import {deleteLegs, insertLegIntoFpl, isArcEnd, isArcFix, legsToMakeRoom} from "@klncore/data/flightplan/FlightplanEdit";
import {moveArcEntry} from "@klncore/data/flightplan/ArcEntryMove";
import {FplInsertMakeRoomPage} from "../pages/left/FplInsertMakeRoomPage";
import {MakeRoomPage} from "../pages/left/MakeRoomPage";
import {RefMakeRoomPage} from "../pages/left/RefMakeRoomPage";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";
import {automaticTop, keptTop, PlanWindow, positionInRow, scrollToCursor} from "@klncore/data/flightplan/PlanWindow";

export const enum FplWptEnterMode {
    ROTATE_LEFT, //Rotate inner cursor
    ROTATE_RIGHT, //Rotate inner cursor
    ENTER, //Press enter (inserts WPT)
    CONFIRM, //ref page. Value is entered, must be confirmed
    KEYBOARD, //The user pressed a keyboard key
}

interface EditableFlightplanLeg {
    wpt: Facility | null,
    leg?: KLNFlightplanLeg,
    origIdx: number, //The actual index of this leg in the flightplan. -1 when it is a new waypoint not yet in the fpl
    enterMe?: FplWptEnterMode, //Causes the leg to be entered after creation
    enterKeyboardKey?: string,
    focusMe?: boolean,
}

type UseInvertButtonTypes = {
    use: Button,
    useInverted: Button,
}

export interface FlightPlanWaypint {
    wpt: Facility,
    index: number,
}

export function isFlightPlanWaypint(wapoint: any): wapoint is FlightPlanWaypint {
    return wapoint && "wpt" in wapoint;
}

/**
 * This one is tricky, because use and invert are both marked, when the cursor is over invert.
 * We do this by drawing the use buton with negative margin on top of the useInvert button.
 * The use button is then made invisible, when useInvert is focused, otherwise use would appear completely green.
 */
class UseInvertButton implements UiElement {
    public readonly children: UIElementChildren<UseInvertButtonTypes>;

    public isVisible = true;

    constructor(useFpl: () => void,
                useInvertedFpl: () => void) {

        this.children = new UIElementChildren<UseInvertButtonTypes>({
            use: new Button("USE?", useFpl),
            useInverted: new Button("USE? INVRT?", useInvertedFpl),
        })
    }

    public render(): VNode | null {
        return (<span>{this.children.get("useInverted").render()}<span
            class="use-invert">{this.children.get("use").render()}</span></span>);
    }

    public tick(blink: boolean): void {
        if (this.children.get("useInverted").isFocused) {
            this.children.get("use").isVisible = false; //A little dirty hack
        } else {
            this.children.get("use").isVisible = this.isVisible;
        }
    }

    public setVisible(visible: boolean) {
        this.isVisible = visible;
        this.children.get("use").setVisible(visible);
        this.children.get("useInverted").setVisible(visible);
    }

    public isItemFocused(): Boolean {
        return this.children.get("use").isFocused ||
            this.children.get("useInverted").isFocused;
    }
}


/**
 * DELETE FPL? (4-5). As the DEL question of a waypoint (#317), the question is withdrawn when the cursor leaves it, by
 * the outer knob or by going off (#505)
 */
class DeleteFplButton extends Button {
    constructor(deleteFpl: () => void, cancel: () => void, private readonly withdraw: () => void) {
        super("DELETE FPL?", deleteFpl, cancel);
    }

    public override setFocused(focused: boolean) {
        const lostFocus = this.isFocused && !focused;
        super.setFocused(focused);
        if (lostFocus && this.isVisible) {
            this.withdraw();
        }
    }
}

type FPLFirstLineTypes = {
    useInverted: UseInvertButton,
    del: DeleteFplButton,
    load0: Button,
}

class FPLFirstLine implements ListItem {
    public readonly children: UIElementChildren<FPLFirstLineTypes>;

    constructor(private cursorController: CursorController,
                private flightplan: Flightplan,
                loadFpl0: () => void,
                useFpl: () => void,
                useInvertedFpl: () => void,
                deleteFpl: () => void,
    ) {
        this.children = new UIElementChildren<FPLFirstLineTypes>({
            useInverted: new UseInvertButton(useFpl, useInvertedFpl),
            del: new DeleteFplButton(deleteFpl, this.cancelDeleteAll.bind(this), this.refreshButtons.bind(this)),
            load0: new Button("LOAD FPL 0?", loadFpl0),
        });
        //Popping in looks better than popping out
        this.children.get("useInverted").setVisible(false);
        this.children.get("del").setVisible(false);
        this.children.get("load0").setVisible(false);
    }

    public render(): VNode | null {
        return (
            <span>{this.children.get("del").render()}{this.children.get("load0").render()}{this.children.get("useInverted").render()}</span>);
    }

    /**
     * Returns the number of active buttons
     */
    public refreshButtons(): number {
        if (this.flightplan.idx === 0) {
            this.children.get("useInverted").setVisible(false);
            this.children.get("del").setVisible(false);
            this.children.get("load0").setVisible(false);
            return 0;
        } else if (this.flightplan.getLegs().length === 0) {
            this.children.get("useInverted").setVisible(false);
            this.children.get("del").setVisible(false);
            this.children.get("load0").setVisible(true);
            return 1;
        } else {
            this.children.get("useInverted").setVisible(true);
            this.children.get("del").setVisible(false);
            this.children.get("load0").setVisible(false);
            return 2; //#242 USE? and USE? INVRT? are two fields
        }
    }

    public askDeleteAll() {
        this.children.get("useInverted").setVisible(false);
        this.children.get("del").setVisible(true);
        this.children.get("load0").setVisible(false);
    }

    public isDeleteFocused(): boolean {
        return this.children.get("del").isFocused;
    }

    public cancelDeleteAll() {
        this.refreshButtons();
        this.cursorController.setCursorActive(false);
    }

    public tick(blink: boolean): void {
    }


    public isItemFocused(): Boolean {
        return this.children.get("useInverted").isItemFocused() ||
            this.children.get("del").isFocused ||
            this.children.get("load0").isFocused;
    }
}

type ChangeProcedureListItemTypes = {
    arrow: FlightplanArrow
}

class ChangeProcedureListItem implements ListItem {
    readonly children: UIElementChildren<ChangeProcedureListItemTypes>;
    public isEntered = false;
    public isFocused = false;
    public isReadonly = false;
    protected readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    protected readonly innerRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    constructor(cursorController: CursorController,
                private readonly wptIdx: number,
                private readonly facility: AirportFacility,
                private readonly type: KLNLegType,
                navState: NavPageState,
                private readonly procedureDisplayName: string,
                private readonly removeProcedure: (type: KLNLegType) => void,
                private readonly changeProcedure: (facility: AirportFacility, type: KLNLegType) => void,
                private readonly onCreate: (idx: number, mode: FplWptEnterMode, keyboardKey?: string) => void,
    ) {
        this.children = new UIElementChildren<ChangeProcedureListItemTypes>({
            arrow: new FlightplanArrow(wptIdx, navState, cursorController),
        });

    }

    public render(): VNode {
        return (
            <span ref={this.ref}>{this.children.get("arrow").render()}<span
                ref={this.innerRef}>{this.procedureDisplayName}</span></span>);
    }


    public setFocused(focused: boolean) {
        this.isEntered = false;
        this.isFocused = focused;
        this.children.get("arrow").isVisible = !this.isFocused;
    }


    outerLeft(): boolean {
        return false;
    }

    outerRight(): boolean {
        return false;
    }

    //confirmed in KLN-89 trainer, inserts a new waypoint before
    innerLeft(): boolean {
        this.onCreate(this.wptIdx, FplWptEnterMode.ROTATE_LEFT);
        return true;
    }

    //confirmed in KLN-89 trainer, inserts a new waypoint before
    innerRight(): boolean {
        this.onCreate(this.wptIdx, FplWptEnterMode.ROTATE_RIGHT);
        return true;
    }


    isEnterAccepted(): boolean {
        return true;
    }

    isClearAccepted(): boolean {
        return true;
    }


    enter(): Promise<EnterResult> {
        if (this.isEntered) {
            this.removeProcedure(this.type);
        } else {
            this.changeProcedure(this.facility, this.type);
        }
        return Promise.resolve(EnterResult.Handled_Keep_Focus);
    }

    tick(blink: boolean): void {
        if (!TickController.checkRef(this.ref)) {
            return;
        }

        if (this.isEntered) {
            this.children.get("arrow").isVisible = false;
            this.innerRef.instance.textContent = `DELETE ${this.getTypeString()}?`;
            this.ref.instance.classList.add("inverted");
            if (blink) {
                this.ref.instance.classList.add("inverted-blink");
            } else {
                this.ref.instance.classList.remove("inverted-blink");
            }
        } else if (this.isFocused) {
            this.children.get("arrow").isVisible = false;
            this.ref.instance.classList.add("inverted");
            this.innerRef.instance.textContent = `CHANGE ${this.getTypeString()}?`;
            if (this.isEnterAccepted()) {
                if (blink) {
                    this.ref.instance.classList.add("inverted-blink");
                } else {
                    this.ref.instance.classList.remove("inverted-blink");
                }
            }
        } else {
            this.children.get("arrow").isVisible = true;
            this.innerRef.instance.textContent = this.procedureDisplayName;
            this.ref.instance.classList.remove("inverted", "inverted-blink");
        }
    }

    clear(): boolean {
        if (this.isEntered) { //4-5 delete can be cancelled by pressing clear again
            this.isEntered = false;
            return true;
        }

        this.isEntered = true;
        return true;
    }

    public isItemFocused(): Boolean {
        return this.isFocused;
    }

    private getTypeString(): String {
        switch (this.type) {
            case KLNLegType.APP:
                return "APR";
            case KLNLegType.SID:
                return "SID";
            case KLNLegType.STAR:
                return "Æ";
            default:
                throw new Error(`Unexpected type:${this.type}`);

        }
    }
}

/**
 * The blank position behind the one a waypoint is appended on, while that entry is open (figures 4-4 to 4-6; the KLN 89
 * trainer, 2026-12-28; #646). A row for the display only: no field of the cursor and no list item
 */
class NextBlankRow implements UiElement {
    public readonly children = NO_CHILDREN;
    private readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly text: string;

    /**
     * @param blankRow the blank row at the end of the plan, where the append is entered
     * @param number the number of the position behind it
     */
    constructor(private readonly blankRow: FlightplanListItem, number: number) {
        this.text = ` ${number.toString().padStart(2, " ")}:`; //The cells of a FlightplanListItem: symbol, number, colon
    }

    public isShown(): boolean {
        return this.blankRow.isAppendOpen();
    }

    public render(): VNode {
        return (<span ref={this.ref}>{this.shownText()}</span>);
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(this.ref)) {
            return;
        }
        const text = this.shownText();
        if (this.ref.instance.textContent !== text) {
            this.ref.instance.textContent = text;
        }
    }

    private shownText(): string {
        return this.isShown() ? this.text : "";
    }
}


class EditableFlightplan {

    public legs: EditableFlightplanLeg[] = [];
    public listParent: FlightplanList | undefined;
    public firstLine: FPLFirstLine;
    public hasTrailingBlank = true;


    constructor(private cursorController: CursorController,
                public flightplan: Flightplan,
                private props: PageProps,
                private parent: SixLineHalfPage,
                loadFpl0: () => void,
                useFpl: () => void,
                useInvertedFpl: () => void,
    ) {
        this.firstLine = new FPLFirstLine(cursorController, flightplan, loadFpl0, useFpl, useInvertedFpl, this.deleteFpl.bind(this));
        this.syncLegsFromFlightplan();
    }

    public deleteLeg(idx: number) {
        this.flightplan.deleteLeg(idx);
        this.syncLegsFromFlightplan();
        this.legs[idx].focusMe = true;
        this.buildList();
    }

    /**
     * 6-17: ENT on MOVE ? moves the entry of the DME arc to the intercept of the present track. The rebuilt list shows the
     * new entry name, and the cursor stays on the row.
     */
    public moveArcEntry(idx: number) {
        const leg = this.legs[idx];
        if (moveArcEntry(this.flightplan, leg.origIdx, this.props.memory.navPage.activeWaypoint, this.props.sensors.in.gps) === 'noIntercept') {
            this.props.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "NO INTRCEPT");
        }
        this.syncLegsFromFlightplan();
        this.legs[idx].focusMe = true;
        this.buildList();
    }

    /**
     * @return false when the insert was refused with FPL FULL, true otherwise (#240)
     */
    public insertLeg(idx: number, wpt: Facility | null, leg: KLNFlightplanLeg | null): boolean {
        const wasRefEntry = this.findRefRow(row => row.isRefEntry()) !== undefined; //#291 before the rebuild
        if (wpt === null) {
            //The user aborted the insert by turning the cursor off
            this.syncLegsFromFlightplan();
            this.buildList();
            this.endRefApproval(wasRefEntry);
            return true;
        }

        try {
            const moveCursorIndex = this.flightplan.idx > 0 && this.flightplan.getLegs().length == 0;
            if (leg === null) {
                leg = {wpt: wpt, type: KLNLegType.USER}
            } else {
                leg = {
                    ...leg,
                    wpt: wpt, //Was empty in createLeg
                };
            }

            insertLegIntoFpl(this.flightplan, this.props.memory.navPage.activeWaypoint, idx, leg);
            this.syncLegsFromFlightplan();

            if (moveCursorIndex) {
                this.cursorController.cursorField = 2 //We inserted one more field at the top, so we must now correct the focused index
            }

            this.buildList();
            this.endRefApproval(wasRefEntry);
            return true;
        } catch (e) {
            this.props.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "FPL FULL");
            console.error(e);
            //4-4, C-1: nothing is added, the page shows the plan as stored (#240)
            this.syncLegsFromFlightplan();
            this.buildList();
            this.endRefApproval(wasRefEntry);
            return false;
        }
    }

    /**
     * #291: the left cursor goes off once the reference waypoint is approved or rejected, not when its page appears
     */
    private endRefApproval(wasRefEntry: boolean): void {
        if (wasRefEntry) {
            this.cursorController.setCursorActive(false);
        }
    }

    private findRefRow(predicate: (row: FlightplanListItem) => boolean): FlightplanListItem | undefined {
        return this.listParent?.children.getall()
            .find(c => c instanceof FlightplanListItem && predicate(c)) as FlightplanListItem | undefined;
    }

    /** #291: whether the reference waypoint of the REF page waits for its approval, on whichever row */
    public isRefApprovalWaiting(): boolean {
        return this.findRefRow(row => row.isAwaitingRefApproval()) !== undefined;
    }

    /**
     * #291: CLR while the reference waypoint waits for its approval rejects it. The waiting row is not in the plan, so
     * it has no DEL, and the focused row is not necessarily the waiting one.
     * @return true when a reference waypoint was waiting
     */
    public rejectRefApproval(): boolean {
        const waiting = this.findRefRow(row => row.isAwaitingRefApproval());
        if (waiting === undefined) {
            return false; //an ordinary entry, CLR works as on any entry
        }
        waiting.setFocused(false); //cancels the confirmation and ends the insert (onInsertDone with null)
        return true;
    }

    public createLeg(idx: number, enter: FplWptEnterMode, keyboardKey: string | undefined, wpt: Facility | null = null): void {
        let leg: KLNFlightplanLeg | undefined;
        if (Number.isInteger(idx)) {
            const prev = this.legs[idx];
            if (prev?.leg) { //Happens when a SID or STAR is edited. We need to copy this metadata
                leg = {
                    wpt: wpt as any, //We will fill leg once we are done in insertLeg
                    type: prev.leg.type,
                    procedure: prev.leg.procedure,
                    parentFacility: prev.leg.parentFacility,
                }
            }
        } else {
            //We are inserting a waypoint right before a procedure, we don't want to copy the procedure metadata
            idx = idx + 0.5;
        }


        this.legs.splice(idx, 0, {wpt: wpt, leg: leg, origIdx: -1, enterMe: enter, enterKeyboardKey: keyboardKey});
        if (this.hasTrailingBlank && !this.takesWaypointAfter(this.flightplan.getLegs().length + 1)) {
            //The open entry fills the plan (#646). The end of the entry syncs the rows with the plan, the blank one too
            this.legs.pop();
            this.hasTrailingBlank = false;
        }
        this.buildList();
    }

    /**
     * #380: an addition to a full FPL 0 asks before it deletes a waypoint (checked in the KLN 89 trainer, 2026-10-15): the
     * first en-route one, which the question names, never one of a SID, STAR or approach (#740; legsToMakeRoom). `idx` is
     * the row the insert row would open at: in front of a waypoint, or the blank position at the end. ENT deletes the waypoint, puts the cursor back on the row the insert goes in front of and calls
     * `retry`, which asks again while that is not enough, or opens the entry. CLR or CRSR cancels: the plan is shown as
     * stored and the cursor stays on, at the row where the insert was tried (checked in the KLN 89 trainer, 2026-10-23,
     * #385). When room cannot be made (C-1) nothing is asked: the entry opens and its ENT answers FPL FULL (insertLeg).
     * @param type the type of the leg to add; by default, as createLeg, an insert in front of a SID or STAR waypoint is a
     * leg of that procedure (#221)
     * @param question the page that asks, one per context (maintainer)
     * @return true when the question is shown
     */
    private askRoom(idx: number, retry: () => void,
                   type: KLNLegType = this.legs[idx]?.leg?.type ?? KLNLegType.USER,
                   question: (waypointNumber: number, deleteAndContinue: () => void, cancel: () => void) => MakeRoomPage =
                       (waypointNumber, deleteAndContinue, cancel) => new FplInsertMakeRoomPage(this.props, waypointNumber, deleteAndContinue, cancel)): boolean {
        if (this.flightplan.idx !== 0) {
            return false;
        }
        const going = this.roomLegs(type);
        if (going === null || going.length === 0) {
            return false;
        }
        const waypoint = going[0];
        //The waypoint of the plan the insert goes in front of; null for the blank position at the end. An insert row
        //that is open and not entered yet goes in front of the plan row that follows it
        const before = this.legs.slice(idx).find(l => l.origIdx !== -1)?.leg ?? null;
        const beforeIdx = before === null ? -1 : this.flightplan.getLegs().indexOf(before);
        //A row that is not in the plan yet asks, before the blank position at the end: a row a procedure header or an ENT
        //created. The rebuild drops it, so it is made again as it was: a header's row stays an en-route leg in front of
        //the procedure, where a click on the procedure's first waypoint would copy its type (createLeg)
        const pending = this.legs[idx];
        const remake = pending !== undefined && pending.origIdx === -1 && before !== null;

        const deleteAndContinue = () => {
            //The plan may have changed while the question was shown. Only the waypoint it named goes; `retry` asks for another
            if (this.roomLegs(type)?.[0] === waypoint) {
                deleteLegs(this.flightplan, [waypoint]);
            }
            this.syncLegsFromFlightplan();
            //#148: when the waypoint the insert went in front of was deleted, it goes in front of the one that moved up
            const moved = before === null ? this.legs.length - 1 : this.flightplan.getLegs().indexOf(before);
            const at = moved !== -1 ? moved : Math.min(beforeIdx, this.legs.length - 1);
            if (remake) {
                //#386: a row copied from a SID or STAR that left the plan while the question was shown is remade as an
                //en-route row (6-23). The room itself takes no procedure's waypoint (#740).
                //Compared by name and airport rather than by object, so that a reload of the same procedure, which
                //builds new objects, counts as the same
                const procedureStays = pending.leg === undefined || this.flightplan.getLegs().some(l =>
                    l.procedure?.displayName === pending.leg!.procedure?.displayName
                    && l.parentFacility !== undefined && pending.leg!.parentFacility !== undefined
                    && sameWaypoint(l.parentFacility.icaoStruct, pending.leg!.parentFacility.icaoStruct));
                const leg = procedureStays ? pending.leg : undefined;
                this.legs.splice(at, 0, {wpt: null, leg: leg, origIdx: -1, focusMe: true});
            } else if (moved === -1 && type === KLNLegType.USER) {
                //The waypoint the insert went in front of is the one that went. A click on the one that moved up would copy its
                //type, and an approach's would refuse it: the insert stays en-route, in front of the procedure (the KLN 89
                //trainer, 2027-01-01, #740)
                this.legs.splice(at, 0, {wpt: null, leg: undefined, origIdx: -1, focusMe: true});
            } else {
                this.legs[at].focusMe = true;
            }
            this.cursorController.setCursorActive(true); //It stays on under the question; focusMe needs it on
            this.buildList();
            retry();
        };
        const cancel = () => {
            //A row a header or an ENT created goes; the plan is shown as stored. #385: the cursor stays on the row where
            //the insert was tried. It stays on under the question, and the rebuilt list keeps its index, so the waypoint,
            //header or blank end a removed pending row stood in front of takes the row's place under the cursor
            this.refreshFpl();
        };

        const mainPage = this.props.pageManager.getCurrentPage() as MainPage;
        mainPage.pushLeftPage(question(this.flightplan.getLegs().indexOf(waypoint) + 1, deleteAndContinue, cancel), null);
        return true;
    }

    /** #507: askRoom for the reference waypoint of the REF page (FlightplanList.askRefRoom) */
    public askRefRoom(idx: number, retry: () => void, type: KLNLegType): boolean {
        return this.askRoom(idx, retry, type, (waypointNumber, deleteAndContinue, cancel) =>
            new RefMakeRoomPage(this.props, waypointNumber, deleteAndContinue, cancel));
    }

    /** The legs that go for one more leg of the type (legsToMakeRoom): none or one, as an en-route one counts toward both limits */
    private roomLegs(type: KLNLegType): KLNFlightplanLeg[] | null {
        const enRoute = type === KLNLegType.USER ? 1 : 0;
        return legsToMakeRoom(this.flightplan.getLegs(), this.props.memory.navPage.activeWaypoint, enRoute, 1 - enRoute);
    }

    public askDeleteAll(): void {
        this.firstLine.askDeleteAll();
        this.cursorController.setCursorActive(true);
        if (!this.firstLine.isDeleteFocused()) {
            //Not when it is focused already: focusIndex takes the focus away first, which withdraws the question (#505)
            this.cursorController.focusIndex(0);
        }
    }

    public load(fpl: Flightplan): void {
        this.flightplan.load(fpl);
        this.refreshFpl();
        this.cursorController.setCursorActive(false);
    }

    public refreshFpl(): void {
        this.syncLegsFromFlightplan();
        this.buildList();
    }

    public buildList(): UIElementChildren<any> {
        const listItems: UiElement[] = [];
        let focusIdx = -1;

        let numActiveFields = this.firstLine.refreshButtons();
        listItems.push(this.firstLine);
        //4-2, 4-6: an empty numbered plan starts on its blank first waypoint, after LOAD FPL 0?, a filled one on USE? (4-3).
        //Taken from the plan as it is now, it changes on the page (#356)
        this.cursorController.setDefaultCursorField(this.flightplan.idx > 0 && this.flightplan.getLegs().length === 0 ? 1 : 0);

        let enterMethod = () => {
        };
        let lastRow: FlightplanListItem | undefined;

        for (let i = 0; i < this.legs.length; i++) {
            const leg = this.legs[i];
            if (leg.leg !== undefined && leg.leg.procedure?.displayName !== undefined && (i === 0 || leg.leg.procedure.displayName !== this.legs[i - 1].leg?.procedure?.displayName)) {
                numActiveFields++;
                listItems.push(new ChangeProcedureListItem(
                    this.cursorController,
                    i - 0.5, //Between the two
                    leg.leg.parentFacility!,
                    leg.leg.type,
                    this.props.memory.navPage,
                    leg.leg.procedure.displayName,
                    this.removeProcedure.bind(this),
                    this.changeProcedure.bind(this),
                    this.createLeg.bind(this),
                ));
            }


            const listItem = new FlightplanListItem({
                ...this.props,
                parent: this.parent,
                fplIdx: this.flightplan.idx,
                origWptIdx: leg.origIdx,
                leg: leg.leg ?? null,
                wptIdx: i,
                wpt: leg.wpt,
                onCreate: this.createLeg.bind(this),
                onInsertDone: this.insertLeg.bind(this),
                onDelete: this.deleteLeg.bind(this),
                onMoveArc: this.moveArcEntry.bind(this),
                onBeforeDelete: () => null,
                arcEnd: leg.origIdx !== -1 && isArcEnd(this.flightplan.getLegs(), leg.origIdx),
                arcFix: leg.origIdx !== -1 && isArcFix(this.flightplan.getLegs(), leg.origIdx),
                askRoom: this.askRoom.bind(this),
                cursorController: this.cursorController,
            });


            numActiveFields++;
            listItems.push(listItem);
            lastRow = listItem;

            if (leg.enterMe !== undefined) {
                focusIdx = numActiveFields - 1;
                const mode = leg.enterMe;
                leg.enterMe = undefined; //#291 the pending entry runs once
                //This can only be done, after the cursorController is up-to-date.
                enterMethod = () => {
                    switch (mode) {
                        case FplWptEnterMode.ROTATE_LEFT:
                            listItem.innerLeft();
                            break;
                        case FplWptEnterMode.ROTATE_RIGHT:
                            listItem.innerRight();
                            break;
                        case FplWptEnterMode.ENTER:
                            //we can't use the cursorcontroller for enter here, because that would result in an infinte loop of creating waypoint
                            reportErrors(listItem.enter().then(result => {
                                    //oh, the hacks get worse and worse...
                                    if (result === EnterResult.Handled_Move_Focus) {
                                        this.cursorController.outerRight();
                                    }
                                },
                            ), this.props.bus);
                            break;
                        case FplWptEnterMode.KEYBOARD:
                            listItem.innerRight();
                            listItem.keyboard(leg.enterKeyboardKey!);
                            break;
                        case FplWptEnterMode.CONFIRM:
                            reportErrors(listItem.confirmCurrentValue(), this.props.bus);
                            break;
                    }
                };
            } else if (leg.focusMe) {
                focusIdx = numActiveFields - 1;
                leg.focusMe = false;
            }

            if (leg.leg?.fixType === KLNFixType.MAP) {
                listItems.push(new TextDisplay("*NO WPT SEQ"));
            }


        }
        if (this.hasTrailingBlank && this.takesWaypointAfter(this.flightplan.getLegs().length + 1)) {
            listItems.push(new NextBlankRow(lastRow!, this.legs.length + 1));
        }
        const children = UIElementChildren.forList(listItems);
        this.listParent?.refresh(children); //Not pretty...
        this.cursorController.refreshChildren(children);
        if (focusIdx !== -1) {
            this.cursorController.focusIndex(focusIdx);
            enterMethod();
        }
        return children;
    }

    private syncLegsFromFlightplan() {
        this.legs = this.flightplan.getLegs().map((l, idx) => ({wpt: l.wpt, origIdx: idx, leg: l}));
        this.hasTrailingBlank = this.takesWaypointAfter(this.legs.length);
        if (this.hasTrailingBlank) {
            this.legs.push({wpt: null, origIdx: -1});
        }
    }

    /**
     * Whether a blank position stands behind the plan with this many waypoints. 4-4: only a plan of fewer than 30
     * waypoints takes another one, so a full numbered plan has no blank position (#241). FPL 0 keeps it: an addition to a
     * full FPL 0 can make room by dropping a waypoint (C-1, #740)
     */
    private takesWaypointAfter(numWaypoints: number): boolean {
        return this.flightplan.idx === 0 || numWaypoints < this.flightplan.sizes.enRouteLegs;
    }

    /**
     *
     * @private
     */
    private deleteFpl(): void {
        this.flightplan.delete();
        this.refreshFpl();
        this.cursorController.setCursorActive(false);
    }

    private removeProcedure(type: KLNLegType): void {
        this.flightplan.removeProcedure(type);
        this.refreshFpl();
    }

    private changeProcedure(facility: AirportFacility, type: KLNLegType): void {
        const mainPage = this.props.pageManager.getCurrentPage() as MainPage;
        this.cursorController.setCursorActive(false);
        mainPage.openProcedurePage(facility, type);
    }

}

export class FlightplanList extends List {

    /** The top row changed outside of a display tick, the next one draws the rows */
    private isRedrawPending = false;

    private constructor(private editPlan: EditableFlightplan, private cursorController: CursorController, private activeWaypoint: ActiveWaypoint) {
        super(editPlan.buildList(), 6);
        this.editPlan.listParent = this;
    }

    public static build(cursorController: CursorController,
                        parent: SixLineHalfPage,
                        flightplan: Flightplan,
                        props: PageProps,
                        loadFpl0: () => void,
                        useFpl: () => void,
                        useInvertedFpl: () => void,
    ): FlightplanList {
        const editPlan = new EditableFlightplan(cursorController, flightplan, props, parent, loadFpl0, useFpl, useInvertedFpl);

        return new FlightplanList(editPlan, cursorController, props.memory.navPage.activeWaypoint);
    }

    public askDeleteAll() {
        this.editPlan.askDeleteAll();
    }

    public rejectRefApproval(): boolean {
        return this.editPlan.rejectRefApproval();
    }

    public isRefApprovalWaiting(): boolean {
        return this.editPlan.isRefApprovalWaiting();
    }

    public load(fpl: Flightplan) {
        this.editPlan.load(fpl);
    }

    /**
     * A rebuild keeps the top row where it was: after an insertion (4-4, #319), after an entry given up with CRSR or with
     * CLR on the creation page, and after a deletion, which may leave empty rows behind the blank row (the KLN 89 trainer
     * and the maintainer, 2026-12-28; #647). An emptied plan shows from its start, with LOAD FPL 0? on the page (a call)
     */
    public override refresh(children: UIElementChildren<any>): void {
        const scrollIdx = this.scrollIdx;
        super.refresh(children);
        const window = this.planWindow();
        if (this.children === children && scrollIdx > 0 && window.last !== -1) {
            this.scrollIdx = keptTop(scrollIdx, window);
            this.redraw();
        }
    }

    public getSelectedWaypoint(): FlightPlanWaypint | null {
        const focused: FlightplanListItem | null = this.children.getall().filter(c => c instanceof FlightplanListItem).find(x => (x as FlightplanListItem).isFocused) as any;
        if (!focused || !focused.wpt) {
            return null;
        }
        return {
            wpt: focused.wpt,
            index: focused.origWptIdx,
        };
    }

    /**
     * Scrolls back to the first row (FplPage.shownAgain, #674). Not while the page follows the active leg, where the next
     * display tick sets the view
     */
    public showFromStart(): void {
        if (this.scrollIdx !== 0 && this.followedLegIdx() === -1) {
            this.scrollIdx = 0;
            this.isRedrawPending = true;
        }
    }

    /** 4-8: the active waypoint of FPL 0, which the page keeps in view while its cursor is off; -1 when there is none */
    private followedLegIdx(): number {
        return this.editPlan.flightplan.idx === 0 && !this.cursorController.cursorActive ? this.activeWaypoint.getActiveFplIdx() : -1;
    }

    public override tick(blink: boolean): void {
        if (this.isRedrawPending) {
            this.isRedrawPending = false;
            this.redraw();
        }

        const actIdx = this.followedLegIdx();
        if (actIdx !== -1) {
            //4-8 the active waypoint will always be visible

            const childList = this.children.getall();
            for (let i = 0; i < childList.length; i++) {
                const child = childList[i];
                if (child instanceof FlightplanListItem && child.origWptIdx === actIdx) {
                    //4-7, 4-8, figure 6-43: the from waypoint stays on the page, also with a procedure header between it
                    //and the active waypoint (#239). A Direct To has no from waypoint in the plan, and it is the only way
                    //the active index is 0
                    const fromIdx = actIdx > 0 && !this.activeWaypoint.isDctNavigation()
                        ? childList.findIndex(c => c instanceof FlightplanListItem && c.origWptIdx === actIdx - 1) : -1;
                    const anchor = fromIdx !== -1 ? fromIdx : i - 1;
                    const requiredScrollIdx = automaticTop(anchor, this.planWindow());
                    if (requiredScrollIdx !== this.scrollIdx) {
                        this.scrollIdx = requiredScrollIdx;
                        this.redraw();
                    }
                }
            }
        }

        super.tick(blink);
    }

    /**
     * Returns the indices of the currently visible legs.
     * This is used by the D/T page
     */
    public getVisibleLegsIndices(): [number, number, number, number, number, number] {

        return [this.getLegIdx(0), this.getLegIdx(1), this.getLegIdx(2), this.getLegIdx(3), this.getLegIdx(4), this.getLegIdx(5)];
    }

    public insertRefWpt(wpt: Facility, idx: number) {
        this.cursorController.setCursorActive(true);
        //#377: in front of the first waypoint of an approach the reference waypoint is an en-route leg, as an inner click on
        //the approach header makes it (6-7). An integer index would copy the approach type of that waypoint and answer
        //INVALID ADD. A SID or STAR waypoint keeps its copy (6-23)
        this.editPlan.createLeg(this.isApproachFirst(idx) ? idx - 0.5 : idx, FplWptEnterMode.CONFIRM, undefined, wpt);
    }

    /**
     * #507: the reference waypoint for the leg into `idx` asks before it deletes a waypoint of a full FPL 0, as
     * every other addition does (#380). ENT deletes one waypoint and calls `retry`, which works out the reference
     * waypoint again on the shorter plan and asks again while there is not enough room. CLR or CRSR cancels: the plan
     * stays as it is then. The left cursor stays off on the first question; a waypoint deleted by an earlier ENT stays
     * deleted and the cursor stays on, as on the FPL page
     * @return true when the question is shown
     */
    public askRefRoom(idx: number, retry: () => void): boolean {
        const type = this.isApproachFirst(idx) ? KLNLegType.USER : this.editPlan.legs[idx]?.leg?.type ?? KLNLegType.USER;
        return this.editPlan.askRefRoom(idx, retry, type);
    }

    private isApproachFirst(idx: number): boolean {
        return this.editPlan.legs[idx]?.leg?.type === KLNLegType.APP;
    }

    public refreshFpl() {
        this.editPlan.refreshFpl();
    }

    protected override getRowChild(row: number): UiElement | null {
        const positions = this.children.getall();
        //Every child gets its row, the hidden next blank row too, so that it can appear in its tick without a redraw
        const position = positionInRow(row, this.scrollIdx, this.planWindow(positions, positions.length));
        return position === null ? null : positions[position];
    }

    /** The list as the core's scroll rule sees it: one position per child, the next blank row only while it shows */
    private planWindow(positions: UiElement[] = this.children.getall(), length: number = this.shownLength(positions)): PlanWindow {
        return {rows: this.height, length: length, last: this.lastWaypointChildIdx(positions)};
    }

    private shownLength(positions: UiElement[]): number {
        const end = positions[positions.length - 1];
        return positions.length - (end instanceof NextBlankRow && !end.isShown() ? 1 : 0);
    }

    /**
     * The index of the child the bottom row holds while it lies further down: the plan's last waypoint (4-8), or the open
     * entry right in front of it, which is drawn there with the last waypoint out of view (the KLN 89 trainer, 2026-12-28;
     * #646). Not the reference waypoint of the REF page: the pilot types it on the right, its row opens anywhere in the
     * plan and mostly off the page, and with the last waypoint kept under it it stays on the page over its approval. -1
     * without a waypoint. The fence behind a MAP that ends the plan is no waypoint (#652), nor is the blank row
     */
    private lastWaypointChildIdx(positions: UiElement[]): number {
        for (let i = positions.length - 1; i >= 0; i--) {
            const child = positions[i];
            if (child instanceof FlightplanListItem && child.origWptIdx !== -1) {
                const before = positions[i - 1];
                return before instanceof FlightplanListItem && before.origWptIdx === -1 && !before.isRefEntry() ? i - 1 : i;
            }
        }
        return -1;
    }

    protected override calculateRequiredScrollIdx(focusedIdx: number) {
        return scrollToCursor(this.scrollIdx, focusedIdx, this.planWindow());
    }

    private getLegIdx(row: number): number {
        const child = this.getRowChild(row);
        if (child instanceof FlightplanListItem) {
            return child.origWptIdx;
        } else {
            return -1;
        }
    }
}