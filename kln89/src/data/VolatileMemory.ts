import {Facility, IcaoValue} from "@microsoft/msfs-sdk";
import {isLongInterruption, PowerEventData} from "@klncore/PowerEvent";
import {isObsMode, NavState} from "@klncore/data/NavState";
import {Flightplan, KLNFlightplanLeg} from "@klncore/data/flightplan/Flightplan";
import type {FromLeg} from "@klncore/data/flightplan/ActiveWaypoint";
import {FlightTimerState, freshFlightTimer} from "./FlightTimer";
import type {FplColumnChoice} from "./flightplan/FplColumn";
import {AltAlertMemory, AltAlertState} from "@klncore/services/AltAlert";
import type {KLN89BMagvarState} from "./navdata/KLN89BMagvar";
import type {CalendarDate} from "../controls/editors/DateEditor";
import {freshVnavMemory, VnavMemory} from "./Vnav";

/** What the CAL pages forget at a power-on (design of session 15, section 8) */
export interface CalMemory {
    /** The loaded waypoints of the two trip settings */
    tripFrom: Facility | null;
    tripTo: Facility | null;
    /** The alarm's UTC minute of the day */
    alarmMinute: number | null;
    alarmArmed: boolean;
    /** CAL 3's Elapsed */
    elapsedMinutes: number;
    lastClockMinute: number | null;
    /** CAL 8's waypoint, its entry state, the date and the zone */
    cal8Wpt: Facility | null;
    cal8Entered: boolean;
    cal8Date: CalendarDate | null;
    cal8Zone: number | null;
}

function freshCalMemory(): CalMemory {
    return {
        tripFrom: null, tripTo: null, alarmMinute: null, alarmArmed: false, elapsedMinutes: 0, lastClockMinute: null,
        cal8Wpt: null, cal8Entered: false, cal8Date: null, cal8Zone: null,
    };
}

/** The choices of the flight plan pages' column: FPL 0's own, and one the numbered plans share */
export interface FplColumnChoices {
    fpl0: FplColumnChoice;
    numbered: FplColumnChoice;
}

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

/** What NAV 4 keeps until a power-on (design of session 12, sections 8.2 and 8.10) */
export interface Nav4State {
    /** The SUA layer; off at every power-on */
    sua: boolean;
    /** The declutter; off at every power-on */
    declutter: boolean;
    /** Whether the menu is open */
    menuOpen: boolean;
    /** The range AUTO uses, null until it is computed */
    autoRangeNm: number | null;
    /** Whether AUTO was shown when the cursor arrived at the range field */
    autoShownAtCursor: boolean;
    /**
     * The from leg and the active leg of the engine when AUTO was computed last: the engine makes new objects for every
     * change of the active waypoint (a sequencing, a Direct To), so another object is such a change (Nav4Page)
     */
    autoFrom: FromLeg | null;
    autoLeg: KLNFlightplanLeg | null;
}

function freshNav4(): Nav4State {
    return {
        sua: false, declutter: false, menuOpen: false, autoRangeNm: null, autoShownAtCursor: false, autoFrom: null,
        autoLeg: null,
    };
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
     * The choices of NAV 1's cyclic lines: line 2 (the indicator, Fly, the scale) and line 4 (To, Fr, Vnv Off). A
     * power-on resets them to the first (a call of the design of session 8a, section 10)
     */
    public nav1Line2: number = 0;
    public nav1Line4: number = 0;

    /**
     * The format of NAV 2: 0 the position by reference to a waypoint, 1 by latitude and longitude. Kept over a page change
     * (the KLN 89 trainer, 2026-12-06); a power-on resets it to the reference (a call of the design of session 8b,
     * section 8.1: the trainer was not power cycled in the other format)
     */
    public nav2Format: 0 | 1 = 0;

    /**
     * The state of KLN89BMagvar: the manual mode and the pilot's value (4-47), and the active waypoint while the unit is
     * in OBS mode, as the KLN 90B's adapter gives it (KLN90BCore). Its rule for a power-on is in reset()
     */
    public readonly magvar: KLN89BMagvarState = {
        userMagvar: 0,
        manual: false,
        setSincePowerOn: false,
        obsWaypoint: () => isObsMode(this.nav.navmode) ? this.nav.activeWaypoint.getActiveWpt() : null,
    };

    /**
     * Whether this power-on's self test failed: the boot hung before it was done (spec of session 8b, section 7.6). The
     * Self Test page then shows `Fail` in place of `Pass`. Set by the boot after the reset of the power-on it held up
     */
    public selfTestFailed: boolean = false;

    /**
     * Whether the data base was effective at the date of this power-on (B-5; design of session 17, section 9): set by
     * the boot after the reset of every power-on, again at the approval of the Initialization page's `Ok?`, from the
     * date it shows then, and at a start with the engine running once its forced fix has replaced the date
     * (KLN89BCore). A date or time entered on SET 2 that takes the date to the other side posts `Recycle Power to Use`
     * (`data/RecycleMessage.ts`)
     */
    public dbEffectiveAtPowerOn: boolean = true;

    /** The departure and the flight time of NAV 3, kept until the next power-on (design of session 8b, section 9) */
    public readonly flightTimer: FlightTimerState = freshFlightTimer();

    /**
     * The column's choice of FPL 0 and the one the numbered plans share (the videos), `Dis` at every power-on (4-13;
     * design of session 10, sections 7.8 and 7.9)
     */
    public readonly fplColumn: FplColumnChoices = {fpl0: 'dis', numbered: 'dis'};

    /** The progress of the altitude alert towards the selected altitude: armed, for 0, at every power-on (4-16) */
    public readonly altAlert: AltAlertMemory = {altAlertState: AltAlertState.ARMED, altAlertArmedSel: 0};

    /**
     * ALT 2's VNAV: inactive, the selected altitude 0, the active waypoint, the offset and the vertical speed 0 at every
     * power-on (the KLN 89 trainer, 2026-10-23 and 2026-12-09; design of session 14, section 14). The altitude alert reads
     * its selected altitude
     */
    public readonly vnav: VnavMemory = freshVnavMemory();

    /** NAV 4's SUA, declutter, menu and AUTO state */
    public readonly nav4: Nav4State = freshNav4();

    /** The CAL pages' loaded waypoints, the alarm, Elapsed and CAL 8, forgotten at every power-on */
    public readonly cal: CalMemory = freshCalMemory();

    /**
     * @param nav The state of the core's navigation engine: the active waypoint, the mode and the values of the active
     * leg. Created once by the boot, over FPL 0 and the unit's sensors, and reset in place at every power-on
     * @param flightplans FPL 0 to FPL 25, FPL 0 first, the one the engine flies (`nav.activeWaypoint.fpl0`). Created once
     * by the boot and never replaced; a power-on leaves them alone, because the unit keeps them over every power cycle
     * (design of session 10, section 6.3)
     */
    constructor(public readonly nav: NavState, public readonly flightplans: readonly Flightplan[]) {
    }

    /** Forgets everything, in place */
    public reset(evt: PowerEventData): void {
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
        this.nav1Line2 = 0;
        this.nav1Line4 = 0;
        this.nav2Format = 0;
        this.selfTestFailed = false;
        //A kept manual variation raises no message at the start (the KLN 89 trainer, 2026-12-09; design of session 15, 16a)
        this.magvar.setSincePowerOn = false;
        Object.assign(this.flightTimer, freshFlightTimer());
        this.fplColumn.fpl0 = 'dis';
        this.fplColumn.numbered = 'dis';
        Object.assign(this.nav4, freshNav4());
        this.altAlert.altAlertState = AltAlertState.ARMED;
        this.altAlert.altAlertArmedSel = 0;
        Object.assign(this.vnav, freshVnavMemory());
        Object.assign(this.cal, freshCalMemory());
        //The page the unit starts on is the last active waypoint's, read before a Direct To can change it (the KLN 90B's
        //VolatileMemory.reset, #422)
        this.nav.startPageWaypoint = this.nav.activeWaypoint.lastactiveWaypoint;
        //The Direct To is dropped after an interruption of more than 5 minutes only (KLN 89 4-47, as the KLN 90B 6-5; spec
        //of session 8b, section 7.6). The KLN 89 trainer models no time off, so it dropped it at every relaunch (#422)
        if (isLongInterruption(evt)) {
            //5-7: the approach is deleted after more than 5 minutes off, in the KLN 90B's order (#423; design of session 18,
            //section 9): its active leg is dropped, because the next read of the active leg after the removal would activate
            //the leg nearest the position stored at the power-off; the first calculation tick with a fix activates the
            //nearest one instead.
            //The order of these two is not observable in the end state: removeProcedures is no edit (#551), so it activates
            //nothing itself, and dropProcedureLeg after it still finds the removed leg active and drops it; the KLN 90B's
            //order is kept for the sake of the comparison
            this.nav.activeWaypoint.dropProcedureLeg();
            this.flightplans[0].removeProcedures();
            this.nav.activeWaypoint.dropDirectTo();
            //The manual variation is dropped after the same 5 minutes and Auto returns; a shorter interruption keeps it
            //(4-47, Rev 4; design of session 13, section 10.1)
            this.magvar.manual = false;
            this.magvar.userMagvar = 0;
        }
        this.nav.resetForPowerOn();
    }

}

function freshWaypointPage(): WaypointPageState {
    return {facility: null, ident: '', lastMatch: null, nearest: false};
}

function freshUsrPage(): UsrPageState {
    return {...freshWaypointPage(), creation: null};
}
