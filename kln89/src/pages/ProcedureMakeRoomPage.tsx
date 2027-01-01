import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps} from "./Page";
import {MakeRoomQuestionPage} from "./MakeRoomQuestionPage";
import type {MainPage} from "./MainPage";
import {showScratchpad} from "../controls/StatusColumn";
import {FPL_FULL} from "../data/ProcedureLoad";

/**
 * The rows of the question before a procedure is loaded into a full FPL 0, which the approach's question
 * (ApproachMakeRoomPage; design of session 18, section 7.3; the KLN 89 trainer, 2026-12-10, report of session 18, section
 * 2) and a SID's or STAR's (SidStarMakeRoomPage; design of session 20, section 6.5: the approach's texts and cells, the
 * program has no other) share: FPL 0 holds 35 waypoints in all, and the load deletes as many en route ones as the
 * procedure needs, after this question, which names their count. Pushed on the page stack by the steps of the selection;
 * the whole page area is the question, cells 7 to 22:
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
 * Each kind of procedure has a page class of its own over this base (the maintainer's rule of distinct pages per context).
 */
export abstract class ProcedureMakeRoomPage extends MakeRoomQuestionPage {

    private readonly countRow: string;

    /**
     * @param props the services
     * @param count the number of waypoints the load deletes from FPL 0 (roomForLoad), one or more
     * @param onContinue ENT: runs after the page has popped itself
     * @param onCancel CLR or CRSR: runs after the page has popped itself
     */
    protected constructor(props: PageProps, count: number, onContinue: () => void, onCancel: () => void) {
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

/**
 * Loads a procedure after the room question when the load needs room, which the approach's load (design of session 18,
 * sections 6.5 and 7.3) and a SID's or STAR's (design of session 20, sections 6.5 and 7.4) share. Planned on the plan of
 * the moment: a load that cannot make room shows `Fpl Is` / ` Full ` and changes nothing, the page shown staying (the
 * trainer, 2026-12-10, run 2). A load that needs room asks first, and the question's ENT plans again on the plan of that
 * moment, which may have changed while the question showed (#222 of the KLN 90B): a plan that now cannot make room shows
 * `Fpl Is Full`; one that needs another number of waypoints loads nothing and asks again with the new count, so that no
 * more waypoints go than the question named (the controller's ruling R7 of session 18), and one that needs none any more
 * loads (a call: nothing goes that the question did not name). Its CLR shows FPL 0 with nothing loaded (the trainer, run
 * 3). The caller's `load` shows FPL 0
 * @param props the services
 * @param plan plans the load on FPL 0 as it is now; null when room cannot be made
 * @param load loads as planned
 * @param question the room question's page of the procedure's kind, for the count
 */
export function loadOrAskRoom<P extends { room: readonly unknown[] }>(props: PageProps, mainPage: MainPage, plan: () => P | null,
                                                                 load: (planned: P) => void,
                                                                 question: (count: number, onContinue: () => void, onCancel: () => void) => ProcedureMakeRoomPage): void {
    const planned = plan();
    if (planned === null) {
        showScratchpad(props.bus, FPL_FULL);
        return;
    }
    if (planned.room.length === 0) {
        load(planned);
        return;
    }
    const ask = (count: number): void => mainPage.pushPage(question(count, () => {
        const now = plan();
        if (now === null) {
            showScratchpad(props.bus, FPL_FULL);
        } else if (now.room.length !== count && now.room.length > 0) {
            ask(now.room.length);
        } else {
            load(now);
        }
    }, () => mainPage.showFirstPage('FPL')));
    ask(planned.room.length);
}
