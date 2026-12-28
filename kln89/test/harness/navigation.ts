import {Facility, ICAO, UserFacilityUtils} from '@microsoft/msfs-sdk';
import {PageProps} from '../../src/pages/Page';
import {Position} from './geo';

/** A temporary waypoint at a position, as a Direct To's from (the KLN 90B's DirectToPage builds the same) */
export function temporary(at: Position): Facility {
    return UserFacilityUtils.createFromLatLon(ICAO.value('U', 'XX', '', 'd'), at.lat, at.lon, true);
}

/** A user waypoint with the ident at a position, outside the database: a Direct To's target placed where a test needs it */
export function waypointAt(ident: string, at: Position): Facility {
    return UserFacilityUtils.createFromLatLon(ICAO.value('U', '', '', ident), at.lat, at.lon, true);
}

/** A Direct To from a temporary waypoint at the position to the waypoint, set on the engine's active waypoint */
export function directTo(props: PageProps, from: Position, to: Facility): void {
    props.memory.nav.activeWaypoint.directTo(temporary(from), to);
}

/**
 * Removes every listed message at once, as reading them and the handler's next tick would: for a test of a Direct To
 * that reads the status column or the Direct To page's prompt, where the course message's prompt would show (B-3)
 */
export function clearMessages(props: PageProps): void {
    for (const message of [...props.messageHandler.getMessages()]) {
        props.messageHandler.removeMessage(message);
    }
}

/** The ident of the active waypoint, null without one */
export function activeIdent(props: PageProps): string | null {
    return props.memory.nav.activeWaypoint.getActiveWpt()?.icaoStruct.ident ?? null;
}
