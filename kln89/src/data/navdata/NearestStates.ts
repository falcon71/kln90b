import {IcaoValue} from "@microsoft/msfs-sdk";
import {CalcTickable} from "@klncore/TickController";
import {NearestLists, NearestType} from "./NearestLists";
import {VolatileMemory, WaypointPageState} from "../VolatileMemory";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";

/**
 * The 1-based rank of the waypoint in the type's nearest list, by its ICAO, or null when the list does not hold it
 * @param lists the nearest lists
 * @param type the waypoint's type
 * @param icao the waypoint
 */
export function nearestRank(lists: NearestLists, type: NearestType, icao: IcaoValue): number | null {
    const list = lists.list(type);
    for (let i = 0; i < list.length; i++) {
        if (sameWaypoint(list[i].facility.icaoStruct, icao)) {
            return i + 1;
        }
    }
    return null;
}

/**
 * Where a type stands in its nearest list: the 1-based rank of the waypoint shown, or of the last match while the ident
 * has none (the KLN 89 trainer, 2026-12-31, #714). Null while the state is no nearest one, or the list does not hold the
 * waypoint
 */
export function nearestPosition(lists: NearestLists, type: NearestType, state: WaypointPageState): number | null {
    const icao = state.facility === null ? state.lastMatch : state.facility.icaoStruct;
    return state.nearest && icao !== null ? nearestRank(lists, type, icao) : null;
}

/**
 * Clears the nearest state of every waypoint type whose waypoint left its nearest list, at each calculation tick after
 * the lists' own ticks, whatever page shows (KLN 89 3-29; spec of session 7a, section 8.3): the lists search on the
 * calculation tick, so a waypoint can leave the list and come back while another page shows, and must come back plain.
 * The shown page checks the same in its display tick (WaypointPage.tick), for the answers that arrive between two
 * calculation ticks.
 */
export class NearestStateTick implements CalcTickable {
    private readonly states: [NearestType, WaypointPageState][];

    constructor(private readonly lists: NearestLists, memory: VolatileMemory) {
        this.states = [['APT', memory.aptPage], ['VOR', memory.vorPage], ['NDB', memory.ndbPage], ['INT', memory.intPage], ['USR', memory.usrPage]];
    }

    public tick(): void {
        for (const [type, state] of this.states) {
            if (state.nearest && nearestPosition(this.lists, type, state) === null) {
                state.nearest = false;
            }
        }
    }
}
