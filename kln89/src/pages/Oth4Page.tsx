import {Facility, FacilityType, IcaoValue, ICAO, Subscription} from "@microsoft/msfs-sdk";
import {KLNFacilityRepository} from "@klncore/data/navdata/KLNFacilityRepository";
import {buildIcaoStruct, USER_WAYPOINT} from "@klncore/data/navdata/IcaoBuilder";
import {PageProps} from "./Page";
import {deleteQuestion, identCells, WaypointListPage} from "./WaypointListPage";

/**
 * OTH 4, the user waypoints (3-65; spec of session 6, section 9; the KLN 89 trainer, 2026-12-05). The list base has the
 * rows, the cursor and the delete question (WaypointListPage). Cells of the whole screen:
 *
 * ```
 * |User Waypoints  |   header 7-20
 * |     LAKE       |   the ident 13-17
 * | Del  ZQD    ?  |   the delete question: Del 8-10, the ident 13-17, ? 20
 * ```
 *
 * - The list is every user waypoint of the repository; it follows the repository's sync topic, also a change by another
 *   instrument.
 * - ENT on the question removes the waypoint from the repository, which the persistor, the scan list and the remark
 *   store follow: its remark goes with it (#563). The USR type that shows the deleted waypoint goes to the ident `0`,
 *   with no creation, so that it shows USR 0 (spec section 6.1; the maintainer, 2026-12-05; the trainer: back on USR
 *   the page showed `0`). When a user waypoint named `0` is stored, the ident `0` has a match, and the type shows that
 *   waypoint instead (a call, since the trainer's list had no waypoint `0`).
 */
export class Oth4Page extends WaypointListPage {
    readonly pageNumber = 4;

    constructor(props: PageProps) {
        super(props, 'User Waypoints');
    }

    protected entries(): IcaoValue[] {
        const icaos: IcaoValue[] = [];
        this.props.facilityRepository.forEach((facility: Facility) => icaos.push(facility.icaoStruct), [FacilityType.USR]);
        return icaos;
    }

    protected subscribe(handler: () => void): Subscription {
        return this.props.bus.getSubscriber<any>().on(KLNFacilityRepository.SYNC_TOPIC).handle(handler);
    }

    protected rowText(icao: IcaoValue): string {
        return identCells(icao.ident);
    }

    protected questionText(icao: IcaoValue): string {
        return deleteQuestion(icao.ident);
    }

    protected delete(icao: IcaoValue): void {
        const usr = this.props.memory.usrPage;
        if (usr.facility !== null && ICAO.valueEquals(usr.facility.icaoStruct, icao)) {
            const zeroIcao = buildIcaoStruct('U', USER_WAYPOINT, '0');
            const zero = ICAO.valueEquals(zeroIcao, icao) ? undefined : this.props.facilityRepository.get(zeroIcao);
            Object.assign(usr, {facility: zero ?? null, ident: '0', lastMatch: null, nearest: false, creation: null});
        }
        this.props.facilityRepository.remove(icao);
    }
}
