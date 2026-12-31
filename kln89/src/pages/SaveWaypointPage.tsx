import {FSComponent, NodeReference, UserFacility, VNode} from "@microsoft/msfs-sdk";
import {TickController} from "@klncore/TickController";
import {PageProps, NO_CHILDREN, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController, EnterResult, Field} from "./CursorController";
import type {MainPage} from "./MainPage";
import type {UsrPage} from "./UsrPage";
import {IdentEditor} from "../controls/editors/IdentEditor";
import {CursorLook, showFieldLook} from "../controls/FieldLook";
import {formatLatitude, formatLongitude} from "../data/Format";
import {lowestFreeUsrIdent, moveUserWaypoint, storedUserWaypoint, storeUserWaypoint} from "../data/UserWaypointCreation";
import {STATUS_COLUMNS} from "../Screen";

/** The page id in row 3 of the status column while the cursor is off (the KLN 89 trainer, 2026-12-06) */
const PAGE_ID = 'SAV'.padEnd(STATUS_COLUMNS, ' ');

/**
 * The overwrite question in row 3, cells 7 to 22: `Overwrite:`, the ident in five cells and `?`. Its look is a data
 * field's: the text flashes and the underline stays (the KLN 89 trainer, 2026-12-06). It takes ENT; the page handles ENT
 * and CLR, and the knobs do nothing on it (a call: the trainer was not turned there). It is an open question
 * (isEntered), whose outer knob the cursor controller asks first: the question takes it, so that the cursor stays on it
 * and never reaches the mode field of the frame in front of it (design of session 13, section 8.2)
 */
class OverwriteQuestion implements Field {
    readonly children = NO_CHILDREN;
    public readonly isEntered = true;
    public isFocused = false;
    public isReadonly = true;
    /** The ident the question names */
    public ident = '';
    private readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    private text(): string {
        return `Overwrite:${this.ident.padEnd(5, ' ')}?`;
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

    outerLeft(): boolean {
        return true;
    }

    outerRight(): boolean {
        return true;
    }

    innerLeft(): boolean {
        return false;
    }

    innerRight(): boolean {
        return false;
    }

    isEnterAccepted(): boolean {
        return true;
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

    keyboard(): boolean {
        return false;
    }
}

type SaveChildren = {
    ident: IdentEditor,
    overwrite: OverwriteQuestion,
};

/**
 * The Save page of the present position, `Save WPT at` (4-31; the KLN 89 trainer, 2026-12-06,
 * docs/kln89-trainer-data/2026-12-06/report-session-8b-nav.md, question 1 b to f; design of session 8b, section 8.2).
 * ENT on NAV 2 with the cursor off pushes it on the page stack, with a fix only. The page area's cells (columns from 0;
 * the screen's cell is the column plus 7):
 *
 * ```
 * row 0  |  Save WPT at   |   the title 2-12 (cells 9 to 19)
 * row 1  |   N 43o00.00'  |   the position frozen at the ENT that pushed the page
 * row 2  |   W 88o00.00'  |
 * row 3  |WPT Id:USR01    |   `WPT Id:` 0-6, the ident 7-11 (cells 14 to 18)
 * row 3  |Overwrite:A    ?|   the overwrite question 0-15 (cells 7 to 22)
 * ```
 *
 * - **The cursor** is on from the start, on the ident, all five cells underlined; no page bar. The Ent prompt shows
 *   while the ident is not blank, and on the question; not with the cursor on the mode field `Leg`, where ENT does
 *   nothing (the trainer, 2026-12-06, for the prompt).
 * - **The default ident** is the lowest free `USR01` to `USR99` (lowestFreeUsrIdent); with all of them taken the field
 *   starts blank (a call of the design).
 * - **The ident** is an IdentEditor, without the fill-in: the first inner click starts a new ident at `A`, the outer
 *   knob walks the cells and stops at the last. Counter-clockwise from the first cell it goes on to the mode field `Leg`
 *   of the frame, and clockwise back (the trainer, 2026-12-06; design of session 13, section 8.3); an open entry stops
 *   at its first cell. The overwrite question keeps the outer knob.
 * - **ENT** on an ident no user waypoint has creates one at the frozen position, also of another type's ident (the
 *   trainer: the VOR `BAE`), by the creation the USR pages use (storeUserWaypoint); a full store refuses with `USR DB`
 *   / `Full` and the page stays. On a user waypoint's ident ENT asks the overwrite question; ENT there moves that
 *   waypoint to the frozen position (moveUserWaypoint, as USR 1's position edit), CLR returns to the ident. After a
 *   save or an overwrite USR 1 of the waypoint shows, with the cursor off, and the page closes (showFirstPage).
 * - **CLR** during an entry or on an edited ident restores the default; on the default (or a blank ident) it pops the
 *   page, and NAV 2 shows with its cursor off.
 * - **CRSR** turns the cursor off, and the status column's row 3 shows `SAV`: then ENT, CLR and the inner knob do
 *   nothing, and the outer knob, either way, pops the page without acting on NAV 2. CRSR turns the cursor on again, on
 *   the ident. CRSR on the question drops it first (a call).
 * - **MSG and D->** leave the page beneath the page they open, the cursor on or off, the question too. The ident of an open
 *   entry stays as typed, the entry closed, so that ENT saves it: the one page where an open entry keeps its text. **NRST
 *   and ALT** drop the page, and nothing is saved (the KLN 89 trainer, 2026-12-31, report-overlay-pages.md, F1; #718).
 */
export class SaveWaypointPage extends FourLinePage {
    readonly pageType = null;
    readonly pageNumber = null;
    readonly children: UIElementChildren<SaveChildren>;
    readonly cursorController: CursorController;

    /** The default ident, blank with all USR01 to USR99 taken */
    private readonly defaultIdent: string;
    /** The ident the closed field shows, trailing blanks included after an entry */
    private ident: string;
    /** The user waypoint the open overwrite question names; null while none is open */
    private overwritten: UserFacility | null = null;

    private readonly identRow: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly questionRow: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    /**
     * @param props the services
     * @param mainPage the page that shows this one
     * @param lat the latitude of the present position at the ENT, in degrees
     * @param lon the longitude of the present position at the ENT, in degrees
     */
    constructor(props: PageProps, private readonly mainPage: MainPage, private readonly lat: number, private readonly lon: number) {
        super(props);
        this.defaultIdent = lowestFreeUsrIdent(props.facilityRepository) ?? '';
        this.ident = this.defaultIdent;
        this.children = new UIElementChildren<SaveChildren>({
            ident: new IdentEditor(() => this.ident, typed => {
                this.ident = typed;
                return false; //The page saves after the entry closed (enter), the cursor stays
            }),
            overwrite: new OverwriteQuestion(),
        });
        this.cursorController = new CursorController(this.children);
        this.cursorController.setCursorActive(true);
    }

    render(): VNode {
        const c = this.children;
        const asking = this.overwritten !== null;
        return (
            <pre>
                {'  Save WPT at   \n   '}
                {formatLatitude(this.lat)}{'  \n   '}
                {formatLongitude(this.lon)}{'  \n'}
                <span ref={this.identRow} class={asking ? 'd-none' : ''}>{'WPT Id:'}{c.get('ident').render()}{'    '}</span>
                <span ref={this.questionRow} class={asking ? '' : 'd-none'}>{c.get('overwrite').render()}</span>
            </pre>
        );
    }

    override tick(blink: boolean): void {
        super.tick(blink);
        if (!TickController.checkRef(this.identRow, this.questionRow)) {
            return;
        }
        const asking = this.overwritten !== null;
        this.identRow.instance.classList.toggle('d-none', asking);
        this.questionRow.instance.classList.toggle('d-none', !asking);
    }

    private editor(): IdentEditor {
        return this.children.get('ident');
    }

    /** Not with the cursor on the mode field `Leg`, where the Ent prompt goes off (the KLN 89 trainer, 2026-12-06) */
    public override isEnterAccepted(): boolean {
        if (!this.isCursorActive() || this.cursorController.hasCursorOnLeadingField()) {
            return false;
        }
        return this.overwritten !== null || this.editor().isEntered || this.ident.trim() !== '';
    }

    /**
     * ENT saves from the ident or answers the question. On the mode field, where the Ent prompt is off, it does nothing
     * (a call of the design of session 13, section 8.2: the mode field takes ENT and does nothing)
     */
    public override async enter(): Promise<EnterResult> {
        if (!this.isCursorActive() || this.cursorController.hasCursorOnLeadingField()) {
            return EnterResult.Handled_Keep_Focus;
        }
        if (this.overwritten !== null) {
            const facility = this.overwritten;
            moveUserWaypoint(this.props, facility, this.lat, this.lon);
            this.showSaved(facility);
            return EnterResult.Handled_Keep_Focus;
        }
        if (this.editor().isEntered) {
            await this.cursorController.enter(); //The editor gives the typed ident to this.ident and closes
        }
        const ident = this.ident.trim();
        if (ident === '') {
            return EnterResult.Handled_Keep_Focus;
        }
        const stored = storedUserWaypoint(this.props.facilityRepository, ident);
        if (stored !== null) {
            this.ask(stored);
            return EnterResult.Handled_Keep_Focus;
        }
        const created = storeUserWaypoint(this.props, ident, this.lat, this.lon);
        if (created !== null) {
            this.showSaved(created);
        }
        return EnterResult.Handled_Keep_Focus;
    }

    public override clear(): boolean {
        if (!this.isCursorActive()) {
            return true;
        }
        if (this.overwritten !== null) {
            this.closeQuestion();
            return true;
        }
        if (this.editor().isEntered || this.ident !== this.defaultIdent) {
            this.editor().clear();
            this.ident = this.defaultIdent;
            return true;
        }
        this.mainPage.popPage(this);
        return true;
    }

    public override cursorPressed(): boolean {
        if (this.overwritten !== null) {
            this.closeQuestion();
        }
        return super.cursorPressed();
    }

    /** The overwrite question of the stored user waypoint, which takes the cursor */
    private ask(stored: UserFacility): void {
        this.overwritten = stored;
        const question = this.children.get('overwrite');
        question.ident = stored.icaoStruct.ident;
        question.isReadonly = false;
        this.cursorController.focusField(question);
        this.editor().isReadonly = true;
    }

    /** Back to the ident, which keeps the typed ident */
    private closeQuestion(): void {
        this.overwritten = null;
        const editor = this.editor();
        editor.isReadonly = false;
        this.cursorController.focusField(editor);
        this.children.get('overwrite').isReadonly = true;
    }

    /** USR 1 of the waypoint, as page 1 of the type with the cursor off; this page and NAV 2 beneath it close */
    private showSaved(facility: UserFacility): void {
        this.mainPage.showFirstPage('USR', page => (page as UsrPage).showWaypoint(facility));
    }

    /** The text of an open entry becomes the ident, before the entry is closed (the KLN 89 trainer, 2026-12-31, #718) */
    public override covered(): void {
        this.ident = this.editor().openValue() ?? this.ident;
    }

    /** NRST and ALT drop the page: NAV 2 shows, and nothing is saved (the KLN 89 trainer, 2026-12-31, #718) */
    public override closesForNearestMenu(): boolean {
        return true;
    }

    /** With the cursor off the inner knob does nothing (the trainer) */
    public override innerLeft(): boolean {
        return true;
    }

    public override innerRight(): boolean {
        return true;
    }

    /** With the cursor off the outer knob returns to NAV 2 and does nothing there (the trainer) */
    public override outerLeft(): boolean {
        this.mainPage.popPage(this);
        return true;
    }

    public override outerRight(): boolean {
        this.mainPage.popPage(this);
        return true;
    }

    public override statusRow(): string | null {
        return this.isCursorActive() ? null : PAGE_ID;
    }
}
