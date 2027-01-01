import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps} from "./Page";
import {MakeRoomQuestionPage} from "./MakeRoomQuestionPage";
import type {MainPage} from "./MainPage";

/**
 * The make-room question of a full flight plan (KLN 89 4-5; the KLN 89 trainer, 2026-12-07, Q1, and 2026-10-23, #385;
 * design of session 10, section 7.7): the first inner-knob click on a waypoint row of a plan of 20 asks whether
 * waypoint 1 may go, on FPL 0 the first en route waypoint (the trainer, 2027-01-01, #664). Pushed on the page stack over the FPL page; the whole page area is the question, cells 7 to 22:
 *
 * ```
 *  Delete 1 Wpt       cells 8 to 19
 *  to Make Room       cells 8 to 19
 * in Flight Plan      cells 7 to 20
 *   Continue?         a prompt in cells 9 to 17, the cursor on it, the Ent prompt flashing
 * ```
 *
 * - **ENT** pops the page and runs the continuation: the plan deletes that waypoint and opens the entry row with the click
 *   that asked applied (FlightplanList).
 * - **CLR and CRSR** pop the page and cancel, the plan unchanged and the cursor of the FPL page where it was (#385).
 * - The knobs and the keys as on every make-room question (MakeRoomQuestionPage).
 *
 * A page of its own, not shared with the approach's question (ApproachMakeRoomPage; the maintainer's rule of distinct
 * pages per context).
 */
export class FplMakeRoomPage extends MakeRoomQuestionPage {

    /**
     * @param props the services
     * @param mainPage the page that shows this one
     * @param onContinue ENT: runs after the page has popped itself
     * @param onCancel CLR or CRSR: runs after the page has popped itself
     */
    constructor(props: PageProps, mainPage: MainPage, onContinue: () => void, onCancel: () => void) {
        super(props, mainPage, 'Continue?', onContinue, onCancel);
    }

    render(): VNode {
        return (<pre>
            {' Delete 1 Wpt   \n'}
            {' to Make Room   \n'}
            {'in Flight Plan  \n'}
            {'  '}{this.children.get('continue').render()}{'     '}
        </pre>);
    }
}
