import {FlightplanSizes} from "@klncore/data/flightplan/Flightplan";

/**
 * The sizes of the KLN 90B's flight plans. En-route: the most en-route waypoints a flight plan holds (4-1, 4-4); a
 * numbered plan holds only en-route waypoints, so this is its whole size. FPL 0 (#221): the most legs it holds with its
 * SID, STAR and approach legs, which come on top of the en-route limit (the KLN 89 does the same with 20 and 35, checked
 * in its trainer on 2026-10-15). The 90B gives no total; 45 keeps the 89's room of 15 for procedures (maintainer ruling)
 */
export const KLN90B_FLIGHTPLAN_SIZES: FlightplanSizes = {enRouteLegs: 30, fpl0Legs: 45};
