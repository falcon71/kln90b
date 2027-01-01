import {DisplayComponent, FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UiElement, UIElementChildren} from "./Page";
import {CursorController, EnterResult} from "./CursorController";

/**
 * A page over the whole screen, 23 cells by 4 rows: while it shows, MainPage hides the status column, the divider, the
 * page area and the page bar (spec of session 1, section 6). SixLinePage on the KLN 90B. MainPage keeps these pages on
 * its overlay stack (MainPage.pushOverlayPage).
 *
 * The page renders its cells from the top left cell of the screen.
 */
export abstract class FullScreenPage extends DisplayComponent<PageProps> implements UiElement {
    abstract readonly children: UIElementChildren<any>;
    /** The cursor over the page's fields; NO_CURSOR_CONTROLLER for a page without one */
    abstract readonly cursorController: CursorController;
    protected requiresRedraw: boolean = true;

    /** A <pre> of four rows of 23 cells */
    abstract override render(): VNode;

    tick(blink: boolean): void {
        if (this.requiresRedraw) {
            this.redraw();
            this.requiresRedraw = false;
        }
    }

    /** Draws the page into the container in place of what is there, and redraws it in the next tick, as FourLinePage.renderInto */
    public renderInto(container: HTMLElement): void {
        container.innerHTML = "";
        FSComponent.render(this.render(), container);
        this.requiresRedraw = true;
    }

    /** CRSR: turns the cursor on or off. Returns false on a page without a field, where nothing happens */
    public cursorPressed(): boolean {
        return this.cursorController.toggleCursor();
    }

    /** CLR, to the field under the cursor */
    public clear(): boolean {
        return this.cursorController.clear();
    }

    /** ENT, to the field under the cursor */
    public enter(): Promise<EnterResult> {
        return this.cursorController.enter();
    }

    /** Whether the field under the cursor takes ENT */
    public isEnterAccepted(): boolean {
        return this.cursorController.isEnterAccepted();
    }

    public isCursorActive(): boolean {
        return this.cursorController.cursorActive;
    }

    /** The inner knob turned while it is pulled out (scan), with the cursor off. The default does nothing */
    public scanLeft(): boolean {
        return false;
    }

    public scanRight(): boolean {
        return false;
    }

    /**
     * Called by MainPage before it gives the page the input of any of the unit's own controls but the power knob: a knob,
     * the pull or push of the inner knob, CRSR or any button, also one that then does nothing on the page; not an event
     * of another instrument, nor keyboard mode's (MainPage, CONTROL_EVENTS). The default does nothing; the
     * Initialization page ends its message there
     */
    public beforeControl(): void {
    }

    /**
     * Whether MainPage keeps the page bar of the page beneath while this page shows. False by default: the frame's page
     * bar is hidden under a full-screen page; the message page keeps it while it lists messages (MessagePage)
     */
    public keepsPageBar(): boolean {
        return false;
    }

    /** The DOM changes only here, in a display tick */
    protected redraw(): void {
    }
}
