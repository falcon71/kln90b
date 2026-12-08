import {IcaoValue, Subscription} from "@microsoft/msfs-sdk";
import {RemarksChangedEvent} from "@klncore/settings/RemarksManager";
import {PageProps} from "./Page";
import {deleteQuestion, identCells, WaypointListPage} from "./WaypointListPage";
import {waypointTypeOfIcao} from "../data/navdata/WaypointTypes";

/**
 * OTH 5, the waypoints with remarks (3-66; spec of session 6, section 9; the KLN 89 trainer, 2026-12-05). The list base
 * has the rows, the cursor and the delete question (WaypointListPage). Cells of the whole screen:
 *
 * ```
 * |Wpts w/Remarks  |   header 7-20
 * |     FARM U     |   the ident 13-17, A for an airport or U for a user waypoint in 19
 * | Del  ZQC   U?  |   the delete question: Del 8-10, the ident 13-17, the letter 19, ? 20
 * ```
 *
 * - The list is every waypoint of the remark store, also a remark cleared to blank lines, which only this deletion
 *   removes (#567); it follows the store's `changed` event.
 * - ENT on the question deletes the remark (RemarksManager.deleteRemarks); the waypoint stays, and its APT 6 or USR 3
 *   shows `[Remarks]` again (the trainer).
 */
export class Oth5Page extends WaypointListPage {
    readonly pageNumber = 5;

    constructor(props: PageProps) {
        super(props, 'Wpts w/Remarks');
    }

    protected entries(): IcaoValue[] {
        return this.props.remarks.getWaypointsWithRemarks();
    }

    protected subscribe(handler: () => void): Subscription[] {
        return [this.props.bus.getSubscriber<RemarksChangedEvent>().on('changed').handle(handler)];
    }

    protected rowText(icao: IcaoValue): string {
        return identCells(icao.ident, ` ${Oth5Page.letter(icao)}`);
    }

    protected questionText(icao: IcaoValue): string {
        return deleteQuestion(icao.ident, ` ${Oth5Page.letter(icao)}`);
    }

    protected delete(icao: IcaoValue): void {
        this.props.remarks.deleteRemarks(icao);
    }

    /** `U` for a user waypoint, `A` for an airport, the only waypoints with remarks */
    private static letter(icao: IcaoValue): string {
        return waypointTypeOfIcao(icao) === 'USR' ? 'U' : 'A';
    }
}
