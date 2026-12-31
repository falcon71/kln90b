import {FSComponent, NodeReference, UserFacility, VNode} from "@microsoft/msfs-sdk";
import {TickController} from "@klncore/TickController";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController, EnterResult} from "./CursorController";
import {Usr0Page, Usr1Page, Usr2Page, Usr3Page, UsrPage, UsrPageClass, UsrPageHost} from "./UsrPage";
import {UsrPageState} from "../data/VolatileMemory";
import {ApprovalEntry} from "./WaypointConfirmPage";
import type {MainPage} from "./MainPage";
import {ModeField} from "../controls/ModeField";

/** What the creation tells the field whose entry started it */
export interface CreationResult {
    /** A waypoint was created, or the ident typed on the page is one a user waypoint already has: its approval follows */
    created(facility: UserFacility): void;

    /** CLR on the creation choices: the field keeps its old value */
    cleared(): void;
}

/** The USR pages a creation's forms walk with the cursor off, USR 1 first; never USR 0 */
const FORMS: readonly (new (props: PageProps, approval: UserFacility | null, own: UsrPageState | null) => UsrPage)[] = [Usr1Page, Usr2Page, Usr3Page];

/**
 * The creation of a user waypoint for an ident no waypoint has, entered in an untyped ident field: the ident of SET 1 and
 * `Ref` of INT 2 (4-30 note; spec of session 6, sections 7 and 11; the KLN 89 trainer, 2026-12-05, and the maintainer's
 * checks of that day). Pushed on the page stack over the field's page, it is a page of the USR type: the page bar stands
 * under USR, and the page id is the one of the USR page it shows. It shows USR 0 with the ident, then the L/L template of
 * USR 1 or the R/D form of USR 2 and USR 3, each built over a state of this page's own, never the type's: the USR type
 * keeps the waypoint it showed (the maintainer, 2026-12-05). The pages shown swap through this page (UsrPageHost), as
 * WaypointConfirmPage shows its pages.
 *
 * - The cursor starts on `User Pos L/L?`; the outer knob back reaches the ident cells. The fields keep the USR pages'
 *   rules.
 * - **A waypoint** the page shown would show ends the creation, and the field shows its approval: the waypoint that
 *   `Present Pos?` or the completed form created, or one the ident cells found, which a user waypoint already has (a
 *   call, spec section 11). A full data base refuses the creation with `USR DB` / `Full` as on the USR type.
 * - **CLR** on the creation choices (USR 0) ends the creation: the field keeps its old value and the cursor, and nothing
 *   is created. On a form CLR is the field's.
 * - **CRSR** turns the cursor off and on, and the page stays. With the cursor off the inner knob does nothing on USR 0,
 *   and walks USR 1, 2, 3 and around once a choice is made, as on the USR type's own creation (a call, spec section 11);
 *   the outer knob ends the creation and the field's entry and shows the next page type counted from USR, INT or ACT
 *   (the maintainer, 2026-12-05). Nothing is created then.
 * - **NRST, MSG, ALT and D->** end the field's entry and make the USR page shown the type's own, before they act (endEntry;
 *   the KLN 89 trainer, 2026-12-31, #718). OBS leaves the creation as it is.
 * - The pulled inner knob scans within the typed prefix with the cursor on an ident cell; with the cursor off it does
 *   nothing, as on the approval.
 */
export class UserWaypointCreationPage extends FourLinePage implements UsrPageHost {
    readonly pageType = 'USR';
    /** The state of the pages shown, never the type's */
    private readonly own: UsrPageState;
    private view: UsrPage;
    /** Whether the next display tick draws a page that a swap chose */
    private rerender = false;
    /** The frame's mode field, which MainPage handed over and every page shown gets; null before */
    private modeField: ModeField | null = null;
    private readonly containerRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();

    /**
     * @param props the services
     * @param mainPage the page that shows this one
     * @param ident the ident to create, the one the field's entry did not find
     * @param editor the field's entry, which the outer knob closes
     * @param result told when a waypoint was found or created, or CLR ends the creation, after the page has popped itself
     */
    constructor(props: PageProps,
                private readonly mainPage: MainPage,
                ident: string,
                private readonly editor: ApprovalEntry,
                private readonly result: CreationResult) {
        super(props);
        this.own = {facility: null, ident, lastMatch: null, nearest: false, creation: null};
        const choices = new Usr0Page(props, Usr1Page, this.own);
        choices.host = this;
        choices.cursorController.setCursorActive(true);
        choices.cursorController.focusField(choices.children.get('latLon'));
        this.view = choices;
    }

    get pageNumber(): number | null {
        return this.view.pageNumber;
    }

    /** The elements of the page shown, which MainPage ticks */
    get children(): UIElementChildren<any> {
        return this.view.children;
    }

    /** The cursor of the page shown, which MainPage gives the knobs while it is on */
    get cursorController(): CursorController {
        return this.view.cursorController;
    }

    /** The cursor is the page's shown, so each page shown gets the mode field (design of session 13, section 8.2) */
    public override setModeField(field: ModeField): void {
        this.modeField = field;
        this.view.setModeField(field);
    }

    /**
     * The USR page of the form shown, on which the type comes back; none for the choices of USR 0 (the trainer, 2026-12-29,
     * #692; USR 3 by the same rule, not read)
     */
    public override viewedPage(): FourLinePage | null {
        return this.view instanceof Usr0Page ? null : this.view;
    }

    /** The tree's slot of the USR type, from which the outer knob counts */
    public override slotClass(): new (props: PageProps) => FourLinePage {
        return Usr1Page;
    }

    render(): VNode {
        return (<div ref={this.containerRef}>{this.view.render()}</div>);
    }

    override tick(blink: boolean): void {
        if (this.rerender && TickController.checkRef(this.containerRef)) {
            this.containerRef.instance.innerHTML = '';
            FSComponent.render(this.view.render(), this.containerRef.instance);
            this.rerender = false;
        }
        this.view.tick(blink);
    }

    public swap(page: UsrPage): void {
        const old = this.view;
        page.host = this;
        if (this.modeField !== null) {
            page.setModeField(this.modeField);
        }
        this.view = page;
        old.destroy();
        this.rerender = true;
        this.mainPage.pageViewed();
    }

    /** The waypoint goes to the field for its approval */
    public found(facility: UserFacility): void {
        this.mainPage.popPage(this);
        this.result.created(facility);
    }

    public override isEnterAccepted(): boolean {
        return this.view.isEnterAccepted();
    }

    public override enter(): Promise<EnterResult> {
        return this.view.enter();
    }

    public override clear(): boolean {
        if (this.view.clear()) {
            return true;
        }
        if (this.view instanceof Usr0Page) {
            this.mainPage.popPage(this);
            this.result.cleared();
            return true;
        }
        return false;
    }

    public override innerLeft(): boolean {
        return this.walk(-1);
    }

    public override innerRight(): boolean {
        return this.walk(1);
    }

    /** The other forms of a creation, from the next display tick; nothing on USR 0 */
    private walk(direction: -1 | 1): boolean {
        const index = FORMS.findIndex(form => this.view instanceof form);
        if (index !== -1 && this.view.innerKnobWalksPages()) {
            const next = FORMS[(index + direction + FORMS.length) % FORMS.length];
            this.swap(new next(this.props, null, this.own));
        }
        return true;
    }

    public override outerLeft(): boolean {
        return this.leaveType(-1);
    }

    public override outerRight(): boolean {
        return this.leaveType(1);
    }

    /**
     * The entry of the field ends, and the USR page shown becomes the page of the tree over the type's state, with what was
     * entered so far and the cursor on its field: the waypoint can still be created there, and then USR shows it, without
     * an approval (the KLN 89 trainer, 2026-12-31, report-overlay-pages.md, 1.2 and F2; #718). An entry open in the page
     * and an answer still to come go with the old page
     */
    public override endEntry(): void {
        const cursor = this.view.cursorController;
        //Asked first: a field that vanished under the cursor moves it
        const focused = cursor.getCurrentFocusedField() === null ? null : cursor.cursorField;
        this.editor.cancel();
        const page = this.view.becomeTypePage(this.mainPage.slotOf('USR') as UsrPageClass);
        //Closes this page, and the page it was pushed over. It hands the page the mode field, which the cursor may be on
        this.mainPage.setPage(page);
        if (focused !== null) {
            page.cursorController.setCursorActive(true);
            page.cursorController.focusIndex(focused);
        }
    }

    /** Ends the creation and the entry, and shows the next page type counted from USR */
    private leaveType(direction: -1 | 1): boolean {
        this.editor.cancel();
        //Closes this page, and the page it was pushed over
        this.mainPage.movePageTypeFrom(this, direction);
        return true;
    }

    public override scanLeft(): boolean {
        return !this.isCursorActive() || this.view.scanLeft();
    }

    public override scanRight(): boolean {
        return !this.isCursorActive() || this.view.scanRight();
    }

    public override destroy(): void {
        this.view.destroy();
        super.destroy();
    }
}
