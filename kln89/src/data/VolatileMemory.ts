import {Facility, IcaoValue} from "@microsoft/msfs-sdk";
import {PowerEventData} from "@klncore/PowerEvent";
import {MagvarState} from "@klncore/data/navdata/KLNMagvar";

/** What a waypoint page (APT, VOR, NDB, INT, USR) shows, kept over a page change */
export interface WaypointPageState {
    /** null: no match, or nothing loaded yet */
    facility: Facility | null;
    /** What the ident cells show */
    ident: string;
    /** The scan's start when facility is null (#202) */
    lastMatch: IcaoValue | null;
    /**
     * Whether the waypoint was reached through the type's nearest list, so that its pages show its rank (KLN 89 3-27,
     * 3-29; spec of session 7a, section 8.3). Not saved: a power cycle brings the type back plain (the KLN 89 trainer,
     * 2026-12-06)
     */
    nearest: boolean;
}

/**
 * The values of a user waypoint's creation entered so far (spec of session 6, section 6.1): each null until entered.
 * Both forms, L/L on USR 1 and R/D on USR 2, belong to one creation
 */
export interface UserWaypointCreation {
    latitude: number | null;
    longitude: number | null;
    reference: Facility | null;
    radial: number | null;
    distance: number | null;
}

/** What the USR pages show: a waypoint page's state and the creation in progress, null while none runs */
export interface UsrPageState extends WaypointPageState {
    creation: UserWaypointCreation | null;
}

/** The bearing line's choice of each page that has one: true for To, false for Fr */
export interface BearingChoices {
    vor: boolean;
    ndb: boolean;
    int: boolean;
    apt: boolean;
    usr: boolean;
}

/**
 * State that survives a page change but not a power cycle. Pages are recreated on every knob step, so what must
 * outlive a page lives here. A power-on resets it in place, so that every holder of a reference sees the reset.
 *
 * The pattern for the state of an engine class (a class of the core that does the unit's calculations): the engine
 * declares the state it keeps as a type of its own, together with the rule for what a power-on does to it, and takes
 * that state object in its constructor, so that it keeps no state itself. The unit's VolatileMemory holds these state
 * objects beside the state of its pages and resets all of them at a power-on. So an engine never imports a unit's
 * memory, and this class stays the one place that holds everything a power-on forgets. State the unit keeps over a
 * power cycle is a user setting instead.
 */
export class VolatileMemory {

    /** The choice of each placeholder page's cyclic field, by its page id */
    public readonly placeholderChoice: Map<string, number> = new Map();

    public readonly vorPage: WaypointPageState = freshWaypointPage();
    public readonly ndbPage: WaypointPageState = freshWaypointPage();
    public readonly intPage: WaypointPageState = freshWaypointPage();
    public readonly aptPage: WaypointPageState = freshWaypointPage();
    public readonly usrPage: UsrPageState = freshUsrPage();

    public readonly bearingTo: BearingChoices = {vor: true, ndb: true, int: true, apt: true, usr: true};

    /**
     * The state of KLNMagvar. The KLN 89 has no variation of the pilot's and no OBS mode yet, so nothing in it changes:
     * the variation is the model's wherever it is valid, and true north elsewhere
     */
    public readonly magvar: MagvarState = {userMagvar: 0, obsWaypoint: () => null};

    /** Forgets everything, in place */
    public reset(_evt: PowerEventData): void {
        this.placeholderChoice.clear();
        Object.assign(this.vorPage, freshWaypointPage());
        Object.assign(this.ndbPage, freshWaypointPage());
        Object.assign(this.intPage, freshWaypointPage());
        Object.assign(this.aptPage, freshWaypointPage());
        Object.assign(this.usrPage, freshUsrPage());
        this.bearingTo.vor = true;
        this.bearingTo.ndb = true;
        this.bearingTo.int = true;
        this.bearingTo.apt = true;
        this.bearingTo.usr = true;
        this.magvar.userMagvar = 0;
    }

}

function freshWaypointPage(): WaypointPageState {
    return {facility: null, ident: '', lastMatch: null, nearest: false};
}

function freshUsrPage(): UsrPageState {
    return {...freshWaypointPage(), creation: null};
}
