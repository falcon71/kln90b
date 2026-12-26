import {Facility, FacilityType, IcaoValue, Subscription} from "@microsoft/msfs-sdk";
import {KLNFacilityRepository} from "@klncore/data/navdata/KLNFacilityRepository";
import {buildIcaoStruct, USER_WAYPOINT} from "@klncore/data/navdata/IcaoBuilder";
import {PageProps} from "./Page";
import {deleteQuestion, identCells, WaypointListPage} from "./WaypointListPage";
import {ScratchpadMessage} from "../controls/StatusColumn";
import {ACTIVE_ARROW} from "../data/Format";
import {findUsageInFlightplans} from "@klncore/data/flightplan/FlightplanEdit";
import {FlightplanEvents} from "@klncore/data/flightplan/Flightplan";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";

/** The refusal to delete the active waypoint (the trainer, 2026-12-06): the scratchpad centers the short second line */
const ACTIVE_WPT_REFUSAL: ScratchpadMessage = ['Active', 'Wpt'];
/** The refusal to delete a waypoint a flight plan holds (3-65, C-1) */
const USED_WPT_REFUSAL: ScratchpadMessage = ['Used', 'In Fpl'];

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
 * - The active waypoint has the arrow in cell 19 of its row, and CLR on it shows `Active` / `Wpt` and asks nothing, so
 *   that it stays (the trainer, 2026-12-06; design of session 8b, section 10).
 * - **The plan number** stands in cell 19 of a row whose waypoint a flight plan holds: the lowest plan that holds it,
 *   `0` for FPL 0 (the trainer, #253). The active arrow wins the cell. CLR on such a waypoint shows `Used` / `In Fpl` and
 *   asks nothing (3-65, C-1), for the scratchpad's 5 s; `Active` / `Wpt` comes first for the active waypoint. The rows
 *   follow an edit of a plan while the page shows.
 * - The list is every user waypoint of the repository, without the temporary waypoints of an EFB route (design of
 *   session 21, section 8); it follows the repository's sync topic, also a change by another instrument.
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
        //A temporary waypoint of an EFB route (region TEMPORARY_WAYPOINT) is reachable as a waypoint, but is none of the
        //pilot's stored user waypoints (design of session 21, section 8)
        this.props.facilityRepository.forEach((facility: Facility) => {
            if (facility.icaoStruct.region === USER_WAYPOINT) {
                icaos.push(facility.icaoStruct);
            }
        }, [FacilityType.USR]);
        return icaos;
    }

    protected subscribe(handler: () => void): Subscription[] {
        return [
            this.props.bus.getSubscriber<any>().on(KLNFacilityRepository.SYNC_TOPIC).handle(handler),
            this.props.bus.getSubscriber<FlightplanEvents>().on('flightplanChanged').handle(handler),
        ];
    }

    protected rowText(icao: IcaoValue): string {
        if (this.isActive(icao)) {
            return identCells(icao.ident, ` ${ACTIVE_ARROW}`);
        }
        const plan = findUsageInFlightplans(icao, this.props.memory.flightplans);
        return identCells(icao.ident, plan === null ? '' : ` ${plan}`);
    }

    protected override refusal(icao: IcaoValue): ScratchpadMessage | null {
        if (this.isActive(icao)) {
            return ACTIVE_WPT_REFUSAL;
        }
        return findUsageInFlightplans(icao, this.props.memory.flightplans) === null ? null : USED_WPT_REFUSAL;
    }

    /** Whether the waypoint is the active one, read at each call (the display tick) */
    private isActive(icao: IcaoValue): boolean {
        const active = this.props.memory.nav.activeWaypoint.getActiveWpt();
        return active !== null && sameWaypoint(active.icaoStruct, icao);
    }

    protected questionText(icao: IcaoValue): string {
        return deleteQuestion(icao.ident);
    }

    protected delete(icao: IcaoValue): void {
        const usr = this.props.memory.usrPage;
        if (usr.facility !== null && sameWaypoint(usr.facility.icaoStruct, icao)) {
            const zeroIcao = buildIcaoStruct('U', USER_WAYPOINT, '0');
            const zero = sameWaypoint(zeroIcao, icao) ? undefined : this.props.facilityRepository.get(zeroIcao);
            Object.assign(usr, {facility: zero ?? null, ident: '0', lastMatch: null, nearest: false, creation: null});
        }
        this.props.facilityRepository.remove(icao);
    }
}
