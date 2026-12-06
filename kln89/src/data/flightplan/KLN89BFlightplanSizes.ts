import {FlightplanSizes} from "@klncore/data/flightplan/Flightplan";

/**
 * The sizes of the KLN 89B's flight plans: FPL 0 holds 20 en-route waypoints and 35 legs in all with its procedures,
 * each limit on its own (the KLN 89 trainer, 2026-10-15, docs/kln89-trainer-record.md; #221)
 */
export const KLN89B_FLIGHTPLAN_SIZES: FlightplanSizes = {enRouteLegs: 20, fpl0Legs: 35};
