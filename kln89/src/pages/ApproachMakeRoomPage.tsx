import {PageProps} from "./Page";
import {ProcedureMakeRoomPage} from "./ProcedureMakeRoomPage";

/**
 * The question before an approach is loaded into a full FPL 0 (design of session 18, section 7.3; the KLN 89 trainer,
 * 2026-12-10, report of session 18, section 2): `Delete n Wpts` / `to Make Room` / `in Flight Plan` / `CONTINUE?`, the
 * rows and keys of ProcedureMakeRoomPage.
 *
 * A page of its own, not shared with the en route question (FplMakeRoomPage) or a SID's or STAR's (SidStarMakeRoomPage;
 * the maintainer's rule of distinct pages per context).
 */
export class ApproachMakeRoomPage extends ProcedureMakeRoomPage {

    /**
     * @param props the services
     * @param count the number of waypoints the load deletes from the start of FPL 0, one or more
     * @param onContinue ENT: runs after the page has popped itself
     * @param onCancel CLR or CRSR: runs after the page has popped itself
     */
    constructor(props: PageProps, count: number, onContinue: () => void, onCancel: () => void) {
        super(props, count, onContinue, onCancel);
    }
}
