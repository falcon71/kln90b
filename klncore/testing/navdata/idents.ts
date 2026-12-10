import {KLNFlightplanLeg} from '../../src/data/flightplan/Flightplan';

/** The idents of the waypoints of the legs, in order */
export const identsOf = (legs: readonly KLNFlightplanLeg[]): string[] => legs.map(l => l.wpt.icaoStruct.ident);
