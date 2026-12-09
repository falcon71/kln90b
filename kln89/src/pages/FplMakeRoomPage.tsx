import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController, EnterResult} from "./CursorController";
import {Button} from "../controls/Button";
import type {MainPage} from "./MainPage";

type FplMakeRoomPageChildren = {
    continue: Button,
};

/**
 * The make-room question of a full flight plan (KLN 89 4-5; the KLN 89 trainer, 2026-12-07, Q1, and 2026-10-23, #385;
 * design of session 10, section 7.7): the first inner-knob click on a waypoint row of a plan of 20 asks whether
 * waypoint 1 may go. Pushed on the page stack over the FPL page; the whole page area is the question, cells 7 to 22:
 *
 * ```
 *  Delete 1 Wpt       cells 8 to 19
 *  to Make Room       cells 8 to 19
 * in Flight Plan      cells 7 to 20
 *   Continue?         a prompt in cells 9 to 17, the cursor on it, the Ent prompt flashing
 * ```
 *
 * - **ENT** pops the page and runs the continuation: the plan deletes waypoint 1 and opens the entry row with the click
 *   that asked applied (FlightplanList).
 * - **CLR and CRSR** pop the page and cancel, the plan unchanged and the cursor of the FPL page where it was (#385).
 * - **The knobs** do nothing, and the page stays: its cursor is on, so MainPage gives them to the prompt, which takes
 *   none and never pops the page. The pulled inner knob does nothing either.
 * - No timeout (#385). In keyboard mode Enter is ENT and Delete is CLR, as everywhere (KLN89BCore); no other key does
 *   anything on the prompt.
 *
 * A page of its own, not shared with a later procedure's question (the maintainer's rule of distinct pages per context).
 */
export class FplMakeRoomPage extends FourLinePage {
    readonly pageType = null;
    readonly pageNumber = null;
    readonly children: UIElementChildren<FplMakeRoomPageChildren>;
    readonly cursorController: CursorController;

    /**
     * @param props the services
     * @param mainPage the page that shows this one
     * @param onContinue ENT: runs after the page has popped itself
     * @param onCancel CLR or CRSR: runs after the page has popped itself
     */
    constructor(props: PageProps,
                private readonly mainPage: MainPage,
                private readonly onContinue: () => void,
                private readonly onCancel: () => void) {
        super(props);
        this.children = new UIElementChildren<FplMakeRoomPageChildren>({
            continue: new Button('Continue?', () => undefined),
        });
        this.cursorController = new CursorController(this.children);
        this.cursorController.setCursorActive(true);
    }

    render(): VNode {
        return (<pre>
            {' Delete 1 Wpt   \n'}
            {' to Make Room   \n'}
            {'in Flight Plan  \n'}
            {'  '}{this.children.get('continue').render()}{'     '}
        </pre>);
    }

    public enter(): Promise<EnterResult> {
        this.mainPage.popPage(this);
        this.onContinue();
        return Promise.resolve(EnterResult.Handled_Keep_Focus);
    }

    public clear(): boolean {
        this.cancel();
        return true;
    }

    public cursorPressed(): boolean {
        this.cancel();
        return true;
    }

    /**
     * No stop at the mode field of the frame: the knobs do nothing on the question (a call of the design of session 13,
     * section 8.2: the trainer showed the knobs doing nothing)
     */
    public hasModeStop(): boolean {
        return false;
    }

    private cancel(): void {
        this.mainPage.popPage(this);
        this.onCancel();
    }

    /** The knobs do nothing and keep the page (#385), also should its cursor ever be off */
    public innerLeft(): boolean {
        return true;
    }

    public innerRight(): boolean {
        return true;
    }

    public outerLeft(): boolean {
        return true;
    }

    public outerRight(): boolean {
        return true;
    }

    /** The pulled inner knob does nothing, and does not reach the prompt as the pushed one */
    public scanLeft(): boolean {
        return true;
    }

    public scanRight(): boolean {
        return true;
    }

    public hasPageBar(): boolean {
        return false;
    }
}
