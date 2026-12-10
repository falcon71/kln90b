import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps} from "./Page";
import {MakeRoomQuestionPage} from "./MakeRoomQuestionPage";

/**
 * The question before an approach is loaded into a full FPL 0 (design of session 18, section 7.3; the KLN 89 trainer,
 * 2026-12-10, report of session 18, section 2): FPL 0 holds 35 waypoints in all, and the load deletes as many from its
 * start as the approach needs, after this question, which names their count. Pushed on the page stack by the steps of
 * the selection; the whole page area is the question, cells 7 to 22:
 *
 * ```
 *  Delete 1 Wpt       `Delete` in cell 8, the count in 15, `Wpt` from 17
 * Delete 2 Wpts       the same cells, `Wpts` from 17 when more than one goes
 *  to Make Room       from cell 8
 * in Flight Plan      from cell 7
 *    CONTINUE?        a prompt in cells 10 to 18, the cursor on it, the Ent prompt flashing
 * ```
 *
 * The program's texts are ` Delete 1 Wpt`, `Delete n Wpts`, `to Make Room`, `in Flight Plan` and `CONTINUE?`. ENT pops
 * the page and loads, CLR and CRSR pop it and load nothing (the trainer, run 3); the knobs and the keys as on every
 * make-room question (MakeRoomQuestionPage). No message names the deleted waypoints (the trainer).
 *
 * A page of its own, not shared with the en route question (FplMakeRoomPage; the maintainer's rule of distinct pages per
 * context).
 */
export class ApproachMakeRoomPage extends MakeRoomQuestionPage {

    private readonly countRow: string;

    /**
     * @param props the services
     * @param count the number of waypoints the load deletes from the start of FPL 0, one or more
     * @param onContinue ENT: runs after the page has popped itself
     * @param onCancel CLR or CRSR: runs after the page has popped itself
     */
    constructor(props: PageProps, count: number, onContinue: () => void, onCancel: () => void) {
        super(props, props.pageManager.getMainPage()!, 'CONTINUE?', onContinue, onCancel);
        this.countRow = (count === 1 ? ' Delete 1 Wpt' : ` Delete ${count} Wpts`).padEnd(16, ' ');
    }

    render(): VNode {
        return (<pre>
            {`${this.countRow}\n`}
            {' to Make Room   \n'}
            {'in Flight Plan  \n'}
            {'   '}{this.children.get('continue').render()}{'    '}
        </pre>);
    }
}
