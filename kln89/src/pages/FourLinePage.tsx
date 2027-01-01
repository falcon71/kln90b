import {DisplayComponent, Facility, FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UiElement, UIElementChildren} from "./Page";
import {PageType} from "../Screen";
import {CursorController, EnterResult, Field} from "./CursorController";
import {ModeField} from "../controls/ModeField";

/**
 * The kind of key that covers a page (FourLinePage.covered): `message` for MSG, `page` for NRST, D-> and ALT, which leave
 * a page alike but not as MSG does (the KLN 89 trainer, 2026-12-31, report-overlay-pages.md)
 */
export type CoverKind = 'message' | 'page';

/**
 * A page of the page area: 16 cells by 4 rows, right of the status column (3-8). SixLineHalfPage on the KLN 90B, whose
 * screen has two half pages where the KLN 89B has one page area.
 *
 * MainPage places the page; a page renders only its own cells, from the top left cell of the page area.
 */
export abstract class FourLinePage extends DisplayComponent<PageProps> implements UiElement {
    /** The page type on the bezel; null for a page outside the page types */
    abstract readonly pageType: PageType | null;
    /** The number in the page id; null for a type with one page (ACT) */
    abstract readonly pageNumber: number | null;
    abstract readonly children: UIElementChildren<any>;
    /**
     * The cursor over the page's fields. A page that takes the mode stop (hasModeStop) has one of its own, also without a
     * field of its own, where the mode field is its one stop (none while the unit reads the course from the indicator, ModeField.isReadonly); NO_CURSOR_CONTROLLER, the shared one, only on a page
     * without the stop (design of session 13, section 8.2)
     */
    abstract readonly cursorController: CursorController;
    /**
     * The screens of this page; with more than one the page id shows a "+" (3-11). A page may change it while it shows,
     * in its display tick (OTH 2, whose screens follow the satellites): the page tree controller and the status column
     * read it anew at every step, and a page that changes it keeps `currentPage` below it
     */
    numPages = 1;
    currentPage = 0;
    protected requiresRedraw: boolean = true;

    /** A <pre> of four rows of 16 cells */
    abstract override render(): VNode;

    tick(blink: boolean): void {
        if (this.requiresRedraw) {
            this.redraw();
            this.requiresRedraw = false;
        }
    }

    /**
     * Draws the page into the container in place of what is there, for the first time or anew (#754). render() builds the
     * elements as it writes them, not as the page last changed them, so the page is redrawn in the next tick. Whoever shows a
     * page that may have been shown before does it by this, never by render(): MainPage, and a page with an inner page
     */
    public renderInto(container: HTMLElement): void {
        container.innerHTML = "";
        FSComponent.render(this.render(), container);
        this.requiresRedraw = true;
    }

    /**
     * Whether the page takes the frame's mode field as a cursor stop in front of its own fields (design of session 13,
     * section 8.2; the KLN 89 trainer, 2026-12-08, section 3a): `Leg` in Leg mode, the OBS course in OBS mode. True by
     * default; a page the trainer showed without it says no
     */
    public hasModeStop(): boolean {
        return true;
    }

    /**
     * Whether the mode field is a stop now, on a page that takes it (hasModeStop): always by default. NAV 4 says no
     * while its menu is open, whose outer knob has no further stop at either end (the KLN 89 trainer, 2026-12-08,
     * report-session-12-nav4.md, section 7)
     */
    public modeStopNow(): boolean {
        return true;
    }

    /**
     * Whether OBS pressed into OBS mode puts the cursor on the course (4-37, ORS 02; design of session 13, section
     * 7.1): by default the pages that take the mode stop. The Direct To page and the NRST menu keep their cursor (the
     * trainer, 2026-12-08)
     */
    public obsMovesCursor(): boolean {
        return this.hasModeStop();
    }

    /**
     * OBS switched back to Leg mode from an OBS mode whose course the mode field showed (MainPage.obsPressed; design of
     * session 13, section 7.1; the KLN 89 trainer, 2026-12-08, section 2): a cursor on the course goes off, as by CRSR;
     * a cursor on a page field stays. The FPL pages turn it off from anywhere while the course is set on the unit (#669)
     */
    public obsToLeg(): void {
        if (this.cursorController.hasCursorOnLeadingField()) {
            this.cursorPressed();
        }
    }

    /**
     * OBS switched the mode and left the page's cursor where it was (MainPage.obsPressed): into OBS mode without putting it
     * on the course, or out of the hidden OBS mode. Nothing by default; the FPL pages close a delete question of its row (#745)
     */
    public obsLeftCursor(): void {
    }

    /**
     * MainPage hands the frame's mode field to the page when the page enters the page area, as the base page or pushed
     * (design of session 13, section 8.2): a page that takes the stop makes it the leading field of its cursor, in front
     * of its own fields, where the cursor starts in OBS mode while the course is a stop. A page whose cursor controller
     * changes while it shows passes the field on to the new one (ActPage). A page without a field of its own has the
     * field as its one stop: CRSR puts the cursor on it (the KLN 89 trainer, 2026-12-06 and 2026-12-08: FSS, CTR,
     * OTH 1, ACT 2), and CRSR does nothing there while the unit reads the course from the indicator (the maintainer,
     * 2026-12-13); a cursor already on it stays (#661). The shared NO_CURSOR_CONTROLLER takes no field and throws
     */
    public setModeField(field: ModeField): void {
        if (this.hasModeStop()) {
            this.cursorController.setLeadingField(field, () => field.showsCourse(), () => this.modeStopNow());
        }
    }

    /** CRSR: turns the cursor on or off. Returns false on a page without a field, where nothing happens */
    public cursorPressed(): boolean {
        return this.cursorController.toggleCursor();
    }

    /** CLR, to the field under the cursor. Returns whether it was handled; with the cursor off nothing handles it yet */
    public clear(): boolean {
        return this.cursorController.clear();
    }

    /** ENT, to the field under the cursor */
    public enter(): Promise<EnterResult> {
        return this.cursorController.enter();
    }

    /** Whether the field under the cursor takes ENT: the status column then flashes the ENT prompt */
    public isEnterAccepted(): boolean {
        return this.cursorController.isEnterAccepted();
    }

    public isCursorActive(): boolean {
        return this.cursorController.cursorActive;
    }

    /**
     * Whether the page continues an entry of the page beneath it while its own cursor is off, as the approval of a
     * waypoint does (WaypointConfirmPage): keyboard mode that is on stays on over it, so that ENT by the keyboard can
     * approve. The mode cannot start there: the page has no cursor
     */
    public continuesEntry(): boolean {
        return false;
    }

    public setCurrentPage(page: number): void {
        this.currentPage = Math.min(Math.max(page, 0), this.numPages - 1);
        this.requiresRedraw = true;
    }

    /**
     * Shows the last screen, when the page is entered from the page after it by turning the knob back. A page that
     * cannot tell its number of screens yet overrides it.
     */
    public showLastPage(): void {
        this.setCurrentPage(this.numPages - 1);
    }

    /**
     * The inner knob with the cursor off, on a page pushed over the page tree. Returns whether the page handled it; a
     * pushed page that does not is popped, and the knob acts on the page beneath (MainPage.onInteractionEvent). The
     * default does nothing. A base page never gets it: there the knob selects the page
     */
    public innerLeft(): boolean {
        return false;
    }

    public innerRight(): boolean {
        return false;
    }

    /**
     * The outer knob with the cursor off, on a page pushed over the page tree, as innerLeft. The default does nothing, and
     * the page is popped (MainPage.onInteractionEvent)
     */
    public outerLeft(): boolean {
        return false;
    }

    public outerRight(): boolean {
        return false;
    }

    /**
     * The inner knob turned while it is pulled out (scan), with the cursor off or on. Returns whether the page handled
     * it; the default does nothing. With the cursor on, a page that returns false gets the turn as the pushed inner knob
     * (MainPage)
     */
    public scanLeft(): boolean {
        return false;
    }

    public scanRight(): boolean {
        return false;
    }

    /**
     * The slot of the page tree the page stands in, which the tree controller looks the page up by: its own class by
     * default. A page outside the tree that stands in for a page of the tree names that page's class, so that the type
     * keeps that page number (USR 0, which replaces the USR page shown; spec of session 6, section 6.6)
     */
    public slotClass(): new (props: PageProps) => FourLinePage {
        return this.constructor as new (props: PageProps) => FourLinePage;
    }

    /**
     * The page of a type that is viewed while this page shows, on which the type then comes back (3-12;
     * MainPage.pageViewed): this page by default. A pushed page that shows the pages of a type answers the one it shows
     * (the approval of a waypoint, the creation of a user waypoint), or null while none counts
     */
    public viewedPage(): FourLinePage | null {
        return this;
    }

    /**
     * The page the page tree shows when it selects this page: this page by default. A page whose state asks for another
     * page at once returns that one, built over the same state, and is not shown (Usr1Page to Usr3Page return USR 0 when
     * the type has no user waypoint), so that no display tick shows it first
     */
    public standIn(): FourLinePage {
        return this;
    }

    /**
     * Whether the inner knob with the cursor off walks the pages of the type while the page is the base page. USR 0 says
     * no: there the knob does nothing (spec of session 6, section 6.2; the KLN 89 trainer, 2026-12-05)
     */
    public innerKnobWalksPages(): boolean {
        return true;
    }

    /** Whether MainPage shows the page bar over the page type. The pages without one are listed in docs/font.md */
    public hasPageBar(): boolean {
        return this.pageType !== null;
    }

    /**
     * NRST, MSG, ALT or D-> was pressed on the page, before MainPage acts on it: a pushed page of an entry that waits for
     * the pilot ends the entry and leaves another page in its place, on which the key then acts (the approval of a
     * waypoint, the Duplicate Waypoint page, the use page of the Direct To; the KLN 89 trainer, 2026-12-29, #694; the
     * creation of a user waypoint, the trainer, 2026-12-31, #718; and the fly-over question, a call, UsedAsPage.endEntry).
     * The page it leaves is asked too. The default does nothing
     */
    public endEntry(): void {
    }

    /**
     * A key puts a page over this one, which stays beneath it: told at the key, before an open entry is closed
     * (MainPage.coverPage), because a key on the message page already acts on the page as it comes back (the KLN 89
     * trainer, 2026-12-31). The page puts itself in order for it, and may give way to another page of the tree
     * (MainPage.setPage), which is then the one covered. A page the key drops is not told. A page can be told
     * `'page'` twice in a row and must bear it: ALT drops the NRST menu, a page it opened (SUA, FSS, CTR) or the Direct To
     * page over it and then covers it itself (MainPage.altPressed). After MSG drops the Direct To page, the page beneath,
     * told `'page'` before, is told `'message'`. The default does nothing
     * @param by the kind of key
     */
    public covered(by: CoverKind): void {
    }

    /**
     * Whether NRST drops the page before it opens the NRST menu in its place, so that CLR on the menu returns to the page
     * before the first NRST (MainPage.nearestPressed). ALT drops such a page too (MainPage.altPressed). Both also drop the
     * page when the Direct To page lies over it (MainPage.dropPages; the trainer, 2026-12-31, #718). The pages the menu
     * opened (NearestResultPage), the Direct To page, the NRST menu itself, the Save page of NAV 2 and the ALT pages say yes
     */
    public closesForNearestMenu(): boolean {
        return false;
    }

    /**
     * Whether MSG drops the page before it opens the message page (MainPage.messagePressed), so that the second MSG returns
     * to the page beneath it: only the Direct To page (the KLN 89 trainer, 2026-12-06). Every other page stays beneath the
     * message page, whose second MSG returns to it: the ALT pages (the trainer, 2026-12-09, report-session-14-alt.md,
     * section A5), the NRST menu, its pages and the Save page of NAV 2 (the trainer, 2026-12-31, #718)
     */
    public closesForMessagePage(): boolean {
        return false;
    }

    /**
     * Whether the page shows the active waypoint's ident: NAV 1, and a waypoint page whose waypoint is the active one.
     * Row 1 of the status column then shows the groundspeed in place of the ident (the KLN 89 trainer, 2026-12-06)
     */
    public showsActiveWaypoint(): boolean {
        return false;
    }

    /**
     * The waypoint the page shows, which the Direct To page offers as its default (3-33, rules 1 and 3): the waypoint
     * under the cursor on FPL 0 (Fpl0Page), a waypoint page's (WaypointPage). Null by default and for a page that shows no
     * waypoint
     */
    public shownWaypoint(): Facility | null {
        return null;
    }

    /**
     * The index in FPL 0 of the copy of the waypoint the page shows (#493): FPL 0's and an ACT page's (Fpl0Page,
     * ActPage). Null by default, for a page that shows no plan waypoint, and for a Direct To target outside the plan
     */
    public shownFplIdx(): number | null {
        return null;
    }

    /**
     * Whether the page id shows the "+" of a page with more than one screen (3-11): by numPages by default. An ACT page
     * answers for the waypoint page it shows (ActPage)
     */
    public hasMoreScreens(): boolean {
        return this.numPages > 1;
    }

    /** Six cells that stand in the bottom row of the status column in place of the page id and *CRSR*; null for none */
    public statusRow(): string | null {
        return null;
    }

    /**
     * A field the status column shows in its row 3, cells 0 to 5, in place of the page id, `*CRSR*` and `*KYBD*`, and
     * hides while a scratchpad message shows (NAV 4's choice of groundspeed, ETE, cross-track and DTK; design of session
     * 12, section 8.6). The status column renders it; the page lists it among its children, so that it is one of the
     * page's cursor stops and the page's display tick ticks it, which gives it the cursor's looks of its kind. Null by
     * default: the column then shows its own row 3
     */
    public statusRowField(): Field | null {
        return null;
    }

    /**
     * The inner knob was pulled out (scan), and `props.hardware.isScanPulled` is already true; scanPushed: pushed in, and
     * it is false. MainPage tells only the page in the page area, and not while a full-screen page shows: a page that is
     * shown again after another one reads the knob's position from the hardware. The default does nothing (NAV 4 shows
     * and removes its scan field; design of session 12, section 8.8)
     */
    public scanPulled(): void {
    }

    public scanPushed(): void {
    }

    /**
     * A page pushed over this one closed, and this one shows again (MainPage.popPage): told before the next event acts on
     * it (a knob that closes a pushed page acts on this one after this call) or in the display tick that draws it,
     * whichever comes first. Not told when another page was pushed over it or replaced it in the meantime (NRST and MSG
     * drop a pushed page and push another at once), nor under a full-screen page. The default does nothing (NAV 4 puts
     * its scan field back on the active waypoint; the KLN 89 trainer, 2026-12-08, section 9)
     */
    public shownAgain(): void {
    }

    /**
     * This page shows again after another one covered it, a page pushed over it (told before shownAgain) or a full-screen
     * page (the message page): told at the moments of shownAgain, by its rules. The default does nothing (the flight plan
     * pages show as newly opened with the cursor off, #665; an ACT page that NRST, D-> or ALT covered shows ACT 1 of the
     * active waypoint, #719)
     */
    public uncovered(): void {
    }

    /**
     * The page's elements outside the page area, which MainPage renders beside the page area whenever it renders the
     * page, and hides with it: text on the shifted grid of the map, each element with `data-grid="map"`, `data-row` and
     * a `data-column` of 7 to 22, placed from the screen (KLN89B.scss), and NAV 4's canvas. The page area itself is a
     * placed element, so nothing placed can stand inside it. Its text lies over the cells of the text rows of the page
     * area, which the page then leaves undrawn (the screen reader of the tests refuses both in one cell). Null by
     * default: nothing
     */
    public renderMapLayer(): VNode | null {
        return null;
    }

    /**
     * The unit refreshes slowly. The DOM changes only here, in a display tick, never when the state changes or the pilot
     * interacts with the unit.
     */
    protected redraw(): void {
    }

}
