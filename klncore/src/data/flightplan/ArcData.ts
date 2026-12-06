import {Facility, GeoCircle, LatLonInterface, LegTurnDirection, VorFacility} from "@microsoft/msfs-sdk";
import {Degrees} from "../Units";

/** A DME arc of a procedure, held by the leg of its entry (the KLN 90B builds it in SidStar) */
export interface ArcData {
    beginRadial: Degrees, //The published beginning radial, true (#365)
    beginPoint: LatLonInterface, //Published Coordinates of the beginning
    entryFacility: Facility, //The point where the aircraft will enter the arc. Somewhere between begin and end

    endRadial: Degrees, //True (#365)
    endFacility: Facility, //The end waypoint of the arc
    endPoint: LatLonInterface,

    turnDirection: LegTurnDirection,

    vor: VorFacility, //The VOR

    circle: GeoCircle,

    /**
     * The ACT page shows T for the entry when true, I when false. KLN 90B 4-10, 6-16, 6-17, the KLN 89 trainer,
     * 2026-11-28: the entry takes the letter of the start fix or IAF it replaces (T after a coded terminal fix, I after an
     * en-route one); it is true when it replaces none, as for an arc after an arc (#542)
     */
    entryTerminal: boolean,
}
