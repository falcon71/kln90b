import {Facility, FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController, EnterResult} from "./CursorController";
import {Button} from "../controls/Button";
import type {MainPage} from "./MainPage";

type WaypointTypePageChildren = {
    enRoute: Button,
    sidStar: Button,
};

/**
 * The waypoint type page (KLN 89 4-3, figure 4-6; design of session 10, section 8): after the second ENT of an entry
 * into a flight plan, a fix that a SID or STAR flies over (the core's isSidStarFlyOver, #77) asks how it is flown.
 * Pushed on the page stack over the FPL page; the page area's cells 7 to 22, as the figure has them:
 *
 * ```
 * ZNAMD used as       the ident in cells 7 to 11, `used as` in 13 to 19
 *  2 1 En Route?      the waypoint's number right-aligned in 7 and 8, the first choice in 10 to 20
 *    2 SID/STAR?      the second choice in 10 to 20
 * ```
 *
 * - The cursor is on from the start, on the first choice; each choice is a prompt, and the Ent prompt flashes. No page
 *   bar, as on the other questions pushed over a page (a call).
 * - **The outer knob** picks the choice (4-3), and does not wrap. The inner knob, pushed or pulled, does nothing: the
 *   prompts take no knob.
 * - **ENT** pops the page and answers: true for `SID/STAR?`, which turns the turn anticipation off at that waypoint
 *   (4-3), false for `En Route?`.
 * - **CLR** pops the page and answers null: the entry drops (a call of the design: the guide does not say). **CRSR** does
 *   the same, as on the make-room question (FplMakeRoomPage); so do NRST and MSG, which press CRSR on a page with the
 *   cursor on (MainPage). A page destroyed otherwise (a power-off, a Direct To flown, which closes every pushed page)
 *   answers null too, so that no promise is left waiting.
 * - In keyboard mode Enter is ENT and Delete is CLR, as everywhere (KLN89BCore); no other key does anything here.
 *
 * The trainer cannot show the page (its demo database has no such fix). A page of its own, not shared with another
 * question (the maintainer's rule of distinct pages per context).
 */
export class WaypointTypePage extends FourLinePage {
    readonly pageType = null;
    readonly pageNumber = null;
    readonly children: UIElementChildren<WaypointTypePageChildren>;
    readonly cursorController: CursorController;

    /**
     * @param props the services
     * @param mainPage the page that shows this one
     * @param fix the waypoint entered
     * @param number the number the waypoint gets in the plan, 1 for the first
     * @param result gets the answer before the page pops itself, and null again when the page is destroyed: only its
     *               first call may count (the resolve of a promise)
     */
    constructor(props: PageProps,
                private readonly mainPage: MainPage,
                private readonly fix: Facility,
                private readonly number: number,
                private readonly result: (sidStar: boolean | null) => void) {
        super(props);
        this.children = new UIElementChildren<WaypointTypePageChildren>({
            enRoute: new Button('1 En Route?', () => undefined),
            sidStar: new Button('2 SID/STAR?', () => undefined),
        });
        this.cursorController = new CursorController(this.children);
        this.cursorController.setCursorActive(true);
    }

    /**
     * Asks how the fix is flown
     * @returns true for SID/STAR?, false for En Route?, null for CLR, CRSR or a page destroyed otherwise
     */
    public static ask(props: PageProps, mainPage: MainPage, fix: Facility, number: number): Promise<boolean | null> {
        return new Promise<boolean | null>(resolve => mainPage.pushPage(new WaypointTypePage(props, mainPage, fix, number, resolve)));
    }

    render(): VNode {
        return (<pre>
            {`${this.fix.icaoStruct.ident.padEnd(5, ' ')} used as   \n`}
            {`${String(this.number).padStart(2, ' ')} `}{this.children.get('enRoute').render()}{'  \n'}
            {'   '}{this.children.get('sidStar').render()}{'  \n'}
            {' '.repeat(16)}
        </pre>);
    }

    /** Answers, then pops the page: the answer first, so that the destroyed page's null comes late */
    private close(sidStar: boolean | null): void {
        this.result(sidStar);
        this.mainPage.popPage(this);
    }

    public enter(): Promise<EnterResult> {
        this.close(this.children.get('sidStar').isFocused);
        return Promise.resolve(EnterResult.Handled_Keep_Focus);
    }

    public clear(): boolean {
        this.close(null);
        return true;
    }

    public cursorPressed(): boolean {
        this.close(null);
        return true;
    }

    /**
     * No stop at the mode field of the frame: the outer knob picks the choice and stops at both (a call of the design of
     * session 13, section 8.2: the trainer could not show the page)
     */
    public hasModeStop(): boolean {
        return false;
    }

    public hasPageBar(): boolean {
        return false;
    }

    public destroy(): void {
        this.result(null);
        super.destroy();
    }
}
