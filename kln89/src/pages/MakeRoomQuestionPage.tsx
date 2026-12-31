import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController, EnterResult} from "./CursorController";
import {Button} from "../controls/Button";
import type {MainPage} from "./MainPage";

type MakeRoomQuestionChildren = {
    continue: Button,
};

/**
 * The keys of a question whether waypoints may go from the front of a full flight plan, which the questions of an en
 * route waypoint (FplMakeRoomPage) and of a procedure's load (ProcedureMakeRoomPage: ApproachMakeRoomPage,
 * SidStarMakeRoomPage) share. Each is a page of its own with its own
 * rows (the maintainer's rule of distinct pages per context); this base has only what they do alike. Pushed on the page
 * stack; the whole page area is the question, its prompt the one field, with the cursor on it:
 *
 * - **ENT** pops the page and runs the continuation.
 * - **CLR and CRSR** pop the page and cancel.
 * - **The knobs** do nothing, and the page stays: its cursor is on, so MainPage gives them to the prompt, which takes
 *   none and never pops the page. The pulled inner knob does nothing either.
 * - **NRST, MSG, ALT and D->** leave the question live beneath what they show (a call, by analogy with the procedure
 *   steps, which the KLN 89 trainer keeps, 2026-12-31, #668; the question itself was not raised there).
 * - No timeout (#385). In keyboard mode Enter is ENT and Delete is CLR, as everywhere (KLN89BCore); no other key does
 *   anything on the prompt.
 */
export abstract class MakeRoomQuestionPage extends FourLinePage {
    readonly pageType = null;
    readonly pageNumber = null;
    readonly children: UIElementChildren<MakeRoomQuestionChildren>;
    readonly cursorController: CursorController;

    /**
     * @param props the services
     * @param mainPage the page that shows this one
     * @param prompt the text of the prompt
     * @param onContinue ENT: runs after the page has popped itself
     * @param onCancel CLR or CRSR: runs after the page has popped itself
     */
    protected constructor(props: PageProps,
                          private readonly mainPage: MainPage,
                          prompt: string,
                          private readonly onContinue: () => void,
                          private readonly onCancel: () => void) {
        super(props);
        this.children = new UIElementChildren<MakeRoomQuestionChildren>({
            continue: new Button(prompt, () => undefined),
        });
        this.cursorController = new CursorController(this.children);
        this.cursorController.setCursorActive(true);
    }

    public override enter(): Promise<EnterResult> {
        this.mainPage.popPage(this);
        this.onContinue();
        return Promise.resolve(EnterResult.Handled_Keep_Focus);
    }

    public override clear(): boolean {
        this.cancel();
        return true;
    }

    public override cursorPressed(): boolean {
        this.cancel();
        return true;
    }

    /**
     * No stop at the mode field of the frame: the knobs do nothing on the question (a call of the design of session 13,
     * section 8.2: the trainer showed the knobs doing nothing)
     */
    public override hasModeStop(): boolean {
        return false;
    }

    private cancel(): void {
        this.mainPage.popPage(this);
        this.onCancel();
    }

    /** The knobs do nothing and keep the page (#385), also should its cursor ever be off */
    public override innerLeft(): boolean {
        return true;
    }

    public override innerRight(): boolean {
        return true;
    }

    public override outerLeft(): boolean {
        return true;
    }

    public override outerRight(): boolean {
        return true;
    }

    /** The pulled inner knob does nothing, and does not reach the prompt as the pushed one */
    public override scanLeft(): boolean {
        return true;
    }

    public override scanRight(): boolean {
        return true;
    }

    public override hasPageBar(): boolean {
        return false;
    }
}
