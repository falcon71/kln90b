import {Facility, GeoCircle, LatLonInterface, LegTurnDirection, VorFacility} from "@microsoft/msfs-sdk";
import {Degrees, NauticalMiles} from "../Units";

/** What the leg of an arc's start holds while the arc is entered at its published beginning */
export interface ArcPublishedStart {
    /** The published start fix, or the computed waypoint at the beginning of an arc without one */
    readonly wpt: Facility,
    /** The start fix's own, as the OBS reminder (a hold); a computed entry has neither (#603) */
    readonly flyOver: boolean,
    readonly askObs: boolean | undefined,
}

/** A DME arc of a procedure, held by the leg of its start: the published start fix or the computed entry (SidStar builds it) */
export interface ArcData {
    /**
     * The radial of `beginPoint`, true: the one of the start fix, or the published beginning radial when the arc has no start
     * fix (#365). The two differ by rounding and by the VOR's variation. An entry is computed between this radial and
     * `endRadial`, so that it always lies on the arc from `beginPoint` to `endPoint` (#603)
     */
    beginRadial: Degrees,
    /**
     * The published beginning, on the circle: the point next to the start fix, or the one on the beginning radial when the
     * arc has no start fix
     */
    beginPoint: LatLonInterface,
    /** The start the load puts back when the aircraft's radial has left the arc since the list of the waypoints showed (#666) */
    publishedStart: ArcPublishedStart,
    /** The waypoint where the aircraft enters the arc, the leg's own: the published start fix or a computed one */
    entryFacility: Facility,
    /**
     * The entry on the circle, for courses and maps: a published start fix can lie slightly off it (#603), and
     * `GeoCircle.bearingAt` throws for a point off the circle. It is the same point as `beginPoint` while the arc is entered
     * at its published beginning
     */
    entryPoint: LatLonInterface,
    /**
     * Whether MOVE ? may move the entry (KLN 90B 6-17, KLN 89 5-24): the load found the arc at the beginning of an approach or
     * a STAR. Set at the load and kept by a move; no later edit of the plan changes it (the KLN 89 trainer, 2026-12-15,
     * docs/kln89-trainer-record.md, #603)
     */
    movable: boolean,

    endRadial: Degrees, //The radial of endPoint and thus of the end fix, true, not the published one (#365, #603)
    endFacility: Facility, //The end waypoint of the arc
    endPoint: LatLonInterface, //The end fix on the circle

    turnDirection: LegTurnDirection,

    vor: VorFacility, //The VOR

    circle: GeoCircle,

    /**
     * The published distance from the VOR, which the name of a computed entry rounds (KLN 90B 6-6). Not to be taken back from
     * `circle`: that of a right-hand arc is reversed, and its radius comes back a hair short, 7.5 NM as 7.4999 (#743)
     */
    radius: NauticalMiles,

    /**
     * The ACT page shows T for the entry when true, I when false. KLN 90B 4-10, 6-16, 6-17, the KLN 89 trainer,
     * 2026-11-28: the entry takes the letter of the start fix or IAF it replaces (T after a coded terminal fix, I after an
     * en-route one), and a start fix that stays has its own; it is true for a computed start that replaces none (#542)
     */
    entryTerminal: boolean,
}
