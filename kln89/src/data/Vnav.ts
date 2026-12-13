import {Facility, GeoPoint, UnitType, UserSetting} from "@microsoft/msfs-sdk";
import {CalcTickable} from "@klncore/TickController";
import {FROM, isObsMode, NavState} from "@klncore/data/NavState";
import {Flightplan, KLNFlightplanLeg} from "@klncore/data/flightplan/Flightplan";
import {Feet, Knots, NauticalMiles, Seconds} from "@klncore/data/Units";
import {HOURS_TO_SECONDS} from "@klncore/services/KLNNavmath";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";

export const enum VnavState {
    Inactive,
    Armed,
    Active
}

/**
 * What ALT 2's VNAV keeps until a power-on (design of session 14, section 14). The groundspeed and the entered indicated
 * altitude are kept over a power cycle instead, as the user settings vnavGroundspeed and vnavFromAltitude (the KLN 89
 * trainer, 2026-10-23 and 2026-12-09)
 */
export interface VnavMemory {
    state: VnavState;
    /** ALT 2's selected altitude in feet, 0 for none; also the altitude the alert watches (4-15 step 7) */
    selectedAltitude: Feet;
    /**
     * The FPL 0 leg chosen on ALT 2, null for the active waypoint; fixed to the target when the path is laid. A leg
     * object, so that a plan with one ident twice is told apart
     */
    waypointLeg: KLNFlightplanLeg | null;
    /** The waypoint of the laid path; null while VNAV is inactive */
    targetWaypoint: Facility | null;
    /** The target point's distance from the waypoint, -99 to +99 NM: negative before the waypoint, positive after it */
    offsetNm: number;
    /** The entered or laid rate in feet a minute, signed: negative in a descent; 0 for none */
    verticalSpeedFpm: number;
    /** The slope of the laid path in feet per NM, fixed when it is laid; null while VNAV is inactive */
    slopeFtPerNm: number | null;
    /** Whether the alert of this arming has fallen due (VnavAlert, #517) */
    alertDone: boolean;
}

/** The VNAV state of a power-on: inactive, no selected altitude, the active waypoint, no offset and no rate */
export function freshVnavMemory(): VnavMemory {
    return {
        state: VnavState.Inactive, selectedAltitude: 0, waypointLeg: null, targetWaypoint: null, offsetNm: 0,
        verticalSpeedFpm: 0, slopeFtPerNm: null, alertDone: false,
    };
}

/** The largest vertical speed the field shows, in feet a minute; a larger one is dashes (the trainer, 2026-11-27, #501) */
const MAX_VERTICAL_SPEED = 9900;
/** The largest offset in NM either way (4-18; the trainer, 2026-12-09, C2) */
const MAX_OFFSET = 99;

const CACHED_POINT = new GeoPoint(0, 0);

/**
 * The KLN 89's VNAV (4-17 to 4-21; design of session 14, section 9.3): a copy of the KLN 90B's Vnav, changed from an
 * angle to a vertical speed and an entered groundspeed by the maintainer's option A. The entered vertical speed and
 * groundspeed set the path's slope once, when it is laid; the path then stays fixed in space through the target point at
 * the selected altitude. The advisory altitude follows the distance along it, and the countdown runs on the GPS
 * groundspeed, as on the KLN 90B. A calculation tickable after the engine's NavCalculator, so that it reads this second's
 * distances. Its state lives in the volatile memory's VnavMemory and in the two kept settings; the instance holds only
 * the last tick's results, the time to the start and the advisory altitude, which every tick computes again (pages read
 * memory.state first).
 */
export class Vnav implements CalcTickable {

    private time: Seconds | null = null;
    private advisory: Feet | null = null;

    /**
     * @param memory the state, reset at every power-on
     * @param nav the engine's state: the active waypoint, the distance to it, the mode, TO/FROM
     * @param fpl0 the plan the unit flies
     * @param gps the receiver, whose groundspeed runs the countdown
     * @param fromAltitude the indicated altitude while the unit has an altitude input, else the entered one (4-17 note)
     * @param groundspeed ALT 2's entered groundspeed in knots, kept (vnavGroundspeed)
     * @param enteredFromAltitude ALT 2's entered indicated altitude in feet, kept (vnavFromAltitude)
     */
    constructor(private readonly memory: VnavMemory,
                private readonly nav: NavState,
                private readonly fpl0: Flightplan,
                private readonly gps: { groundspeed: Knots },
                private readonly fromAltitude: () => Feet,
                private readonly groundspeed: UserSetting<number>,
                private readonly enteredFromAltitude: UserSetting<number>) {
    }

    /** The time to the start of the path while armed; null otherwise and while the navigation is flagged (#514) */
    public get timeToStart(): Seconds | null {
        return this.time;
    }

    /** The altitude of the path where the aircraft is while active; null otherwise and while flagged (#514) */
    public get advisoryAltitude(): Feet | null {
        return this.advisory;
    }

    public tick(): void {
        this.time = null;
        this.advisory = null;
        if (this.memory.state === VnavState.Inactive) {
            this.dropStaleWaypoint();
            return;
        }

        const leg = this.memory.waypointLeg!;
        //C-1 of the KLN 90B, #338: the waypoint of the path must still be the active one or a later one of FPL 0. A
        //sequenced waypoint, a deleted one, a Direct To off the plan or OBS mode resets the inputs as the end of the path
        //does (the KLN 89 trainer, 2026-10-24; #73)
        if (this.targetDistance(leg, 0) === null) {
            this.resetInputs();
            return;
        }

        //#514: while the navigation is flagged the distance is unknown. The state and the path stay, the time and the
        //advisory altitude are null (dashes), and the path goes on where the position returns
        const distToActive = this.nav.distToActive;
        if (distToActive === null) {
            return;
        }
        const distToTarget = this.targetDistance(leg, distToActive)!;

        if (this.memory.state === VnavState.Armed) {
            //Option A: the start is fixed in space, the time to it runs on the GPS groundspeed
            this.time = (distToTarget - this.startDistance()) / this.gps.groundspeed * HOURS_TO_SECONDS;
            if (!(this.time > 0)) { //Also true for NaN, 0 NM at 0 kt: the path starts where the aircraft is
                this.time = null;
                this.memory.state = VnavState.Active;
            }
        }

        if (this.memory.state === VnavState.Active) {
            //The path reaches the selected altitude at the target point: the end (4-20; the trainer, 2026-10-06)
            if (!(distToTarget > 0)) {
                this.resetInputs();
                return;
            }
            this.advisory = this.pathAltitude(distToTarget);
        }
    }

    /**
     * 4-18, 9.2: the vertical speed that reaches the selected altitude at the target point when the path starts now, at
     * the entered groundspeed, rounded to the nearest 100 fpm (the trainer, 2026-12-09, C2); signed, negative in a
     * descent. Null for dashes: nothing active, the navigation flagged, the target not ahead, more than 9900 fpm (#501).
     * 0 at an entered groundspeed of 0 and with equal altitudes
     */
    public requiredVerticalSpeed(): number | null {
        const rate = this.requiredRate();
        if (rate === null) {
            return null;
        }
        const rounded = roundTo100(rate);
        return Math.abs(rounded) > MAX_VERTICAL_SPEED ? null : rounded;
    }

    /**
     * 9.2: inactive, the required vertical speed; armed or active, the path's rate at the entered groundspeed, rounded
     * to 100 fpm: the entered one, or after a new groundspeed the rescaled one (4-20; the trainer, C2). 0 at a groundspeed
     * of 0 (a call); null above 9900 fpm
     */
    public shownVerticalSpeed(): number | null {
        const rate = this.shownRate();
        return rate === null ? null : roundTo100(rate);
    }

    /**
     * The rate shownVerticalSpeed rounds, unrounded, in fpm: for a field in meters a minute, which rounds it to its own
     * step of 10 (4-18; design of session 14, section 9.1, Review Focus 2). Null where shownVerticalSpeed is
     */
    public shownRate(): number | null {
        const rate = this.memory.state === VnavState.Inactive
            ? this.requiredRate()
            : Math.sign(this.memory.verticalSpeedFpm) * this.memory.slopeFtPerNm! * this.groundspeed.get() / 60;
        return rate === null || Math.abs(roundTo100(rate)) > MAX_VERTICAL_SPEED ? null : rate;
    }

    /**
     * 4-18 figure 4-63: the cursor moved onto the vertical speed field while VNAV is inactive lays the path from the
     * present position, with the slope of the unrounded required rate, so that VNAV is active at once with the advisory
     * altitude at the from altitude (the trainer, C2). A rate of 0 or dashes starts nothing (#73, #501), and a cursor that
     * rests there starts nothing again (the KLN 90B's armVnav, #194)
     */
    public startByCursor(): void {
        if (this.memory.state !== VnavState.Inactive) {
            return;
        }
        const shown = this.requiredVerticalSpeed();
        const leg = this.shownLeg();
        if (shown === null || shown === 0 || leg === null) {
            return;
        }
        const dist = this.targetDistance(leg, this.nav.distToActive!)!;
        this.fixTarget(leg);
        this.memory.slopeFtPerNm = Math.abs(this.memory.selectedAltitude - this.fromAltitude()) / dist;
        //The field keeps showing the rounded rate, and a click steps from it
        this.memory.verticalSpeedFpm = shown;
        this.memory.state = VnavState.Active;
        this.tick();
    }

    /**
     * 4-19 step 6: a vertical speed turned on the field lays the path through the target point with the slope of the new
     * rate at the entered groundspeed. The start ahead arms VNAV, the start behind makes it active at once with the path's
     * altitude where the aircraft is (the trainer, 2026-10-24: whether VNAV was inactive, armed or active). The sign is
     * the direction of the path, - when the selected altitude is below the from altitude (the KLN 90B's rule, #515).
     * Turned to 0, VNAV becomes inactive (4-20). Nothing is laid without an active waypoint, while flagged, at a groundspeed
     * of 0 or with equal altitudes (9.1: the field then cannot be turned)
     * @param fpm the rate; its sign is ignored
     */
    public setVerticalSpeed(fpm: number): void {
        const size = Math.abs(fpm);
        if (size === 0) {
            this.memory.verticalSpeedFpm = 0;
            this.deactivate();
            return;
        }
        const leg = this.shownLeg();
        const diff = this.memory.selectedAltitude - this.fromAltitude();
        const groundspeed = this.groundspeed.get();
        if (leg === null || diff === 0 || groundspeed === 0 || this.nav.distToActive === null || this.targetDistance(leg, this.nav.distToActive) === null) {
            return;
        }
        this.fixTarget(leg);
        this.memory.verticalSpeedFpm = diff < 0 ? -size : size;
        this.memory.slopeFtPerNm = size * 60 / groundspeed;
        this.memory.state = VnavState.Armed;
        this.tick();
    }

    /** 4-20: a new groundspeed keeps the state and the path, its slope and its start, and rescales the shown rate (C2) */
    public setGroundspeed(kt: number): void {
        this.groundspeed.set(kt);
    }

    /** 4-19: a new selected altitude makes VNAV inactive, the other inputs kept */
    public setSelectedAltitude(ft: Feet): void {
        if (ft !== this.memory.selectedAltitude) {
            this.memory.selectedAltitude = ft;
            this.deactivate();
        }
    }

    /** 4-19: a new entered indicated altitude makes VNAV inactive, the other inputs kept */
    public setFromAltitude(ft: Feet): void {
        if (ft !== this.enteredFromAltitude.get()) {
            this.enteredFromAltitude.set(ft);
            this.deactivate();
        }
    }

    /**
     * 4-19: the selector over the active waypoint and the later FPL 0 waypoints, stopping at both ends (the trainer,
     * 2026-10-24 and 2026-12-09). Another waypoint makes VNAV inactive, and stepping back does not bring it back; an
     * offset above the new waypoint's cap is clamped to it (9.1)
     */
    public stepWaypoint(direction: 1 | -1): void {
        const legs = this.choosableLegs();
        if (legs.length === 0) {
            return;
        }
        const current = this.memory.waypointLeg ?? legs[0];
        let idx = legs.indexOf(current);
        if (idx === -1 && !this.isOnPlan() && sameWaypoint(current.wpt.icaoStruct, legs[0].wpt.icaoStruct)) {
            //Off the plan and in OBS mode the waypoint counts, as targetDistance compares it
            idx = 0;
        }
        //A shown waypoint missing from the list (sequenced, with a positive offset) stands before the active one: a
        //step forward gives the active one, a step back does nothing
        const nextIdx = Math.min(idx + direction, legs.length - 1);
        //By the index, not the leg object: after a Direct To again to the waypoint off the plan the shown leg is the
        //older object of the same waypoint, which stays where it is as the active one does
        if (nextIdx < 0 || nextIdx === idx) {
            return;
        }
        const next = legs[nextIdx];
        this.memory.waypointLeg = next === legs[0] ? null : next;
        this.deactivate();
        this.memory.offsetNm = Math.min(this.memory.offsetNm, this.offsetCap());
    }

    /** 4-19: a new offset makes VNAV inactive, the other inputs kept; -99 to the cap, no wrap (C2) */
    public setOffset(nm: number): void {
        const clamped = Math.min(Math.max(nm, -MAX_OFFSET), this.offsetCap());
        if (clamped !== this.memory.offsetNm) {
            this.memory.offsetNm = clamped;
            this.deactivate();
        }
    }

    /**
     * The positive end of the offset (the trainer, 2026-12-09, medium: +91 with a next leg of 92.2 NM, one leg read): the
     * whole NM of the leg after the shown waypoint less 1; 99 when it has none (the last waypoint of FPL 0, a Direct To
     * off the plan, OBS mode)
     */
    public offsetCap(): number {
        const leg = this.shownLeg();
        if (leg === null || !this.isOnPlan()) {
            return MAX_OFFSET;
        }
        const legs = this.fpl0.getLegs();
        const idx = legs.indexOf(leg);
        if (idx === -1 || idx + 1 >= legs.length) {
            return MAX_OFFSET;
        }
        return Math.min(Math.max(Math.floor(legDistance(legs[idx], legs[idx + 1])) - 1, 0), MAX_OFFSET);
    }

    /** The waypoint ALT 2 shows: the chosen or laid one, else the active one; null with nothing active */
    public shownWaypoint(): Facility | null {
        return this.shownLeg()?.wpt ?? null;
    }

    /** 9.1: the active waypoint, then the later FPL 0 waypoints; the active one alone in OBS mode and off the plan */
    public choosableWaypoints(): Facility[] {
        return this.choosableLegs().map(leg => leg.wpt);
    }

    private shownLeg(): KLNFlightplanLeg | null {
        return this.memory.waypointLeg ?? this.nav.activeWaypoint.getActiveLeg();
    }

    private choosableLegs(): KLNFlightplanLeg[] {
        const active = this.nav.activeWaypoint.getActiveLeg();
        if (active === null) {
            return [];
        }
        if (!this.isOnPlan()) {
            return [active];
        }
        return this.fpl0.getLegs().slice(this.nav.activeWaypoint.getActiveFplIdx());
    }

    /** Leg mode on FPL 0: the later waypoints of the plan count. Off the plan and in OBS mode only the active one */
    private isOnPlan(): boolean {
        return this.nav.activeWaypoint.getActiveFplIdx() !== -1 && !isObsMode(this.nav.navmode);
    }

    /**
     * While VNAV is inactive, a chosen waypoint that is no longer a later FPL 0 waypoint (sequenced to, sequenced past,
     * deleted, OBS mode, a Direct To) gives way to the active waypoint, and an offset above the active waypoint's cap is
     * clamped to it, as a step to it would
     */
    private dropStaleWaypoint(): void {
        const leg = this.memory.waypointLeg;
        if (leg === null) {
            return;
        }
        const legs = this.choosableLegs();
        if (legs.indexOf(leg) < 1) {
            this.memory.waypointLeg = null;
            this.memory.offsetNm = Math.min(this.memory.offsetNm, this.offsetCap());
        }
    }

    /** The KLN 90B's armVnav: the waypoint of the path is fixed when it is laid, so that its sequencing is seen */
    private fixTarget(leg: KLNFlightplanLeg): void {
        this.memory.waypointLeg = leg;
        this.memory.targetWaypoint = leg.wpt;
    }

    /** VNAV inactive with the inputs kept (4-19, 4-20) */
    private deactivate(): void {
        this.memory.state = VnavState.Inactive;
        this.memory.targetWaypoint = null;
        this.memory.slopeFtPerNm = null;
        this.time = null;
        this.advisory = null;
    }

    /**
     * The KLN 89 trainer (2026-10-06, 2026-10-24): at the end of the path, and when its waypoint is no longer valid, the
     * inputs reset: the entered indicated altitude becomes the selected one, the waypoint the active one, the offset and
     * the vertical speed 0; the selected altitude and the groundspeed stay (#73)
     */
    private resetInputs(): void {
        this.deactivate();
        this.memory.waypointLeg = null;
        this.memory.offsetNm = 0;
        this.memory.verticalSpeedFpm = 0;
        this.enteredFromAltitude.set(this.memory.selectedAltitude);
    }

    /** The unrounded required rate in fpm (9.2); null for dashes */
    private requiredRate(): number | null {
        const leg = this.shownLeg();
        const distToActive = this.nav.distToActive;
        if (leg === null || distToActive === null) {
            return null;
        }
        const groundspeed = this.groundspeed.get();
        const diff = this.memory.selectedAltitude - this.fromAltitude();
        if (groundspeed === 0 || diff === 0) {
            return 0;
        }
        const dist = this.targetDistance(leg, distToActive);
        if (dist === null || !(dist > 0)) {
            return null;
        }
        return diff * groundspeed / (60 * dist);
    }

    /**
     * How far the start lies before the target point: the altitude difference over the slope. Read every second, so that
     * a climb or descent of the aircraft while armed moves the start (9.3). Negative where the aircraft is beyond the
     * selected altitude in the path's direction, as the KLN 90B's calcDistWithAngle
     */
    private startDistance(): NauticalMiles {
        return (this.memory.selectedAltitude - this.fromAltitude()) / (Math.sign(this.memory.verticalSpeedFpm) * this.memory.slopeFtPerNm!);
    }

    /** The altitude of the path at a distance before the target point */
    private pathAltitude(dist: NauticalMiles): Feet {
        return this.memory.selectedAltitude - Math.sign(this.memory.verticalSpeedFpm) * this.memory.slopeFtPerNm! * dist;
    }

    /**
     * 9.3: the distance from the aircraft to the target point along the route: the distance to the waypoint (to the
     * active waypoint plus the legs of FPL 0 up to it, the KLN 90B's getDistanceToTarget) plus the offset. Null when the
     * waypoint is no longer valid for VNAV (the KLN 90B's isValidVnavWpt, C-1, #338)
     * @param leg the waypoint's leg
     * @param distToActive the distance to the active waypoint
     */
    private targetDistance(leg: KLNFlightplanLeg, distToActive: NauticalMiles): NauticalMiles | null {
        const activeWaypoint = this.nav.activeWaypoint;
        const active = activeWaypoint.getActiveLeg();
        if (active === null) {
            return null;
        }
        const offset = this.memory.offsetNm;
        const onPlan = this.isOnPlan();
        //On FPL 0 the leg object counts, so that one ident twice is told apart; off the plan and in OBS mode the
        //waypoint, as the KLN 90B compares it, so that a Direct To again to the same waypoint keeps the path
        const isActive = onPlan ? leg === active : sameWaypoint(leg.wpt.icaoStruct, active.wpt.icaoStruct);
        if (isActive) {
            if (offset !== 0 && this.nav.toFrom === FROM) {
                //Past a waypoint the unit does not sequence (OBS mode, the last waypoint of FPL 0, a Direct To off the
                //plan) a non-zero offset is measured along the track (the KLN 89 trainer, 2026-11-27)
                return offset - distToActive;
            }
            //With an offset of 0 the distance is the distance to the waypoint, so that the advisory altitude rises again
            //behind it (the KLN 89 trainer, 2026-11-27; #516)
            return distToActive + offset;
        }
        if (!onPlan) {
            return null;
        }
        const legs = this.fpl0.getLegs();
        const fplIdx = activeWaypoint.getActiveFplIdx();
        const idx = legs.indexOf(leg);
        if (idx > fplIdx) {
            let dist = distToActive + offset;
            for (let i = fplIdx + 1; i <= idx; i++) {
                dist += legDistance(legs[i - 1], legs[i]);
            }
            return dist;
        }
        if (idx === fplIdx - 1 && idx >= 0 && offset > 0) {
            //9.3: the waypoint sequenced with a positive offset, the target lies on the active leg: the offset less the
            //distance flown along the leg since the waypoint
            return offset - (legDistance(leg, legs[fplIdx]) - distToActive);
        }
        return null;
    }
}

/** The great-circle distance between the waypoints of two legs */
function legDistance(from: KLNFlightplanLeg, to: KLNFlightplanLeg): NauticalMiles {
    return UnitType.GA_RADIAN.convertTo(CACHED_POINT.set(from.wpt.lat, from.wpt.lon).distance(to.wpt), UnitType.NMILE);
}

/** Rounded to the nearest 100, halves away from 0 in both directions, and never -0 */
function roundTo100(value: number): number {
    const rounded = Math.round(Math.abs(value) / 100) * 100;
    if (rounded === 0) {
        return 0;
    }
    return value < 0 ? -rounded : rounded;
}
