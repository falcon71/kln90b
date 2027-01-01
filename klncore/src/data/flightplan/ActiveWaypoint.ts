import {
    EventBus,
    Facility,
    GeoCircle,
    GeoPoint,
    ICAO,
    LatLonInterface,
    Publisher,
    UnitType,
    UserSetting,
    UserSettingManager,
} from "@microsoft/msfs-sdk";
import {Flightplan, KLNFixType, KLNFlightplanLeg, KLNLegType} from "./Flightplan";
import {CoreUserSettingsTypes} from "../../settings/CoreUserSettings";
import {NavSensors} from "../navdata/NavSensors";
import {segmentDistanceToNearerEnd} from "../navdata/SequencingGeometry";
import {Degrees} from "../Units";
import {sameWaypoint} from "../navdata/WaypointIdentity";


export interface FromLeg {
    wpt: Facility,
    path: GeoCircle,
}

const CACHED_CIRCLE = new GeoCircle(new Float64Array(3), 0);
/**
 * #551, #553: how much nearer a later leg must be than an earlier one to win the search for the nearest leg; within it
 * the two tie and the earlier leg wins. About 6 ft, far above float noise and far below any difference the pilot could
 * see (the design's call)
 */
const TIE_TOLERANCE_NM = 0.001;

export class TurnStackEntry {
    /**
     * Roll steering steers on pathForDtk instead of the turn circle: set once the aircraft was farther from the circle
     * than its radius, and kept until the entry pops (NavCalculator, the roll steering design,
     * docs/superpowers/specs/2026-10-19-roll-steering-design.md, section 4A)
     */
    public steerOnPathForDtk = false;

    constructor(public path: GeoCircle, //The path of the turn itself
                public switchPoint: GeoPoint, //The part when to switch to the next TurnStackEntry or the next leg if the stack is empty
                public pathForDtk: GeoCircle, //The DTK calculation does not follow a curved path, so we save the great circle of the normal legs for the DTK calculation
                /**
                 * Set on the turn circle itself, which ends once the aircraft is past the bisector of the turn and past
                 * switchPoint along pathForDtk (#404). Absent on the stretch of the inbound leg before it, the roll-in,
                 * which ends at switchPoint, and on the abeam turn
                 */
                public readonly turnBisector?: TurnBisector,
                /**
                 * Non-null marks the abeam turn, a turn of no size at the waypoint (the design,
                 * docs/superpowers/specs/2026-10-20-waypoint-sequencing-design.md, section 3.3): XTK is abeamTurnSign times
                 * the distance to the waypoint, -1 for a right turn and +1 for a left turn. It stays on the stack when the
                 * waypoint is sequenced, as its run-out (abeamTurn)
                 */
                public readonly abeamTurnSign: number | null = null,
                /**
                 * #605: the DTK of the whole turn onto a DME arc, the arc's tangent where the turn ends; null: the DTK of
                 * pathForDtk next to the aircraft (checked in the KLN 89 trainer, 2026-12-26)
                 */
                public readonly fixedDtk: Degrees | null = null) {
    }

    /**
     * The abeam turn at the waypoint: a circle of no size there, whose XTK is the distance to the waypoint with the sign
     * of the side the turn goes to and whose DTK is the next leg's (abeamTurnSign). Roll steering steers on the next leg from the
     * start (steerOnPathForDtk). Once the waypoint is sequenced it runs out on the new leg: it lasts until the aircraft is past the
     * abeam line of the waypoint on that leg, the far end of a turn of no size (NavCalculator.isPastEndOfRunOut), and keeps the
     * alert on (#406, #156; checked in the KLN 89 trainer, 2026-10-27: the 2026-10-20 runs R2 and R6 re-read, 53 s and 41 s
     * after the sequencing, and run a8). Its XTK stays the distance to the waypoint, which at that line is the XTK of the new leg
     * (#624; checked in the KLN 89 trainer, 2026-11-30 and 2026-12-26)
     * @param wpt the waypoint
     * @param nextPath the path of the next leg
     * @param turnDirection the direction of the turn at the waypoint
     */
    public static abeamTurn(wpt: LatLonInterface, nextPath: GeoCircle, turnDirection: "left" | "right"): TurnStackEntry {
        const point = new GeoPoint(wpt.lat, wpt.lon);
        const turn = new TurnStackEntry(GeoCircle.createFromPoint(point, 0), point, nextPath, undefined, turnDirection === "left" ? 1 : -1);
        turn.steerOnPathForDtk = true;
        return turn;
    }
}

/**
 * The bisector of a turn at a waypoint: the line through the waypoint between the inbound and the next course
 * (SequencingGeometry.bisectorSide)
 */
export interface TurnBisector {
    /** The point the line goes through: the waypoint, or the corner of the circle of a turn at a DME arc (ArcTurn.corner, #605) */
    readonly wpt: GeoPoint,
    readonly inboundDtk: Degrees,
    readonly nextDtk: Degrees,
}

/**
 * Where the anticipated turn of the active waypoint starts (the design,
 * docs/superpowers/specs/2026-10-20-waypoint-sequencing-design.md, section 3.3). NavCalculator decides it by the on-course state and
 * the ground speed (NavCalculator.updateTurnPlan, #614, the design, docs/superpowers/specs/2026-12-26-614-on-course-design.md, section 3.2)
 */
export enum TurnPlan {
    /** At the lead plus the roll-in before the waypoint; at a DME arc at the start of the turn's own circle (#605) */
    AT_LEAD,
    /** Where the aircraft crosses the abeam line of the waypoint */
    AT_ABEAM,
}

export interface ActiveWaypointChangedEvents {
    activeWaypointChanged: number;
}


export class ActiveWaypoint {

    private setting: UserSetting<string>;

    private from: FromLeg | null = null;
    private to: KLNFlightplanLeg | null = null;
    /**
     * #440: the leg of FPL 0 the from waypoint was made from (setFplData), compared by instance in assertToMatchesFplIdx
     * to tell an edit in front of the from waypoint from one that removed it. Null when the from waypoint is not a plan
     * leg: a Direct To flies from its own origin, and without an active leg there is none
     */
    private fromPlanLeg: KLNFlightplanLeg | null = null;
    private isDirectTo: boolean = false;

    private fplIdx: number = -1; //The index of the active waypoint (to) in the flightplan
    /**
     * #408: the leg after the active waypoint that the turn state was made for, compared by instance in
     * assertToMatchesFplIdx (onFollowingLegChanged). A reference only, which every setActiveIdx sets again, and not reset
     * at a power-on: NavState.resetForPowerOn clears the turn state, so a difference found after it changes nothing
     */
    private followingLeg: KLNFlightplanLeg | null = null;
    /**
     * #551: the editCount of FPL 0 that assertToMatchesFplIdx last saw. A higher count means FPL 0 was edited since, and
     * with a plan leg active the leg nearest the aircraft becomes active
     */
    private seenEditCount: number;

    public turnStack: TurnStackEntry[] = []; //This is a stack, because for each turn, we keep two entries: One before the start of the turn (to account for the bank angle change) and the turn itself up to the end of the turn
    /**
     * #375: the active waypoint's own anticipated turn has been pushed onto the turn stack. It arms the sequencing at the
     * bisector, and the turn is not started again once it has ended while the waypoint is still active
     */
    public ownTurnStarted: boolean = false;
    /**
     * The turn plan of the active waypoint, null while it is open: on a new leg, after an edit of FPL 0 and at the end of a turn. NavCalculator
     * decides it in the next calculation (#614)
     */
    public turnPlan: TurnPlan | null = null;
    private publisher: Publisher<ActiveWaypointChangedEvents>;

    /**
     * @param bus the event bus
     * @param userSettings the unit's settings
     * @param sensors the unit's sensors
     * @param fpl0 the flight plan the unit flies
     * @param lastactiveWaypoint the waypoint remembered for the first page after the next power-on (rememberActive): at the
     * start the restored one, null for none
     */
    constructor(bus: EventBus, userSettings: UserSettingManager<CoreUserSettingsTypes>, private readonly sensors: NavSensors, public readonly fpl0: Flightplan, public lastactiveWaypoint: Facility | null) {
        this.setting = userSettings.getSetting("activeWaypoint");
        this.seenEditCount = fpl0.editCount;
        this.publisher = bus.getPublisher<ActiveWaypointChangedEvents>();
    }

    public directToFlightplanIndex(from: Facility, fplIdx: number) {
        this.from = {
            wpt: from,
            path: CACHED_CIRCLE,
        };
        const legs = this.fpl0.getLegs();
        this.to = legs[fplIdx]; //We need to keep the meta information like the suffix
        CACHED_CIRCLE.setAsGreatCircle(from, this.to.wpt);
        this.fromPlanLeg = null;

        this.isDirectTo = true;
        this.setActiveIdx(fplIdx);
        this.saveLastActiveWaypoint();
        this.clearTurnStack();
        this.publisher.pub("activeWaypointChanged", this.fplIdx);
    }

    public directTo(from: Facility, to: Facility) {
        CACHED_CIRCLE.setAsGreatCircle(from, to);
        this.from = {
            wpt: from,
            path: CACHED_CIRCLE,
        };
        const legs = this.fpl0.getLegs();
        const fplIdx = legs.findIndex(leg => sameWaypoint(leg.wpt.icaoStruct, to.icaoStruct));
        if (fplIdx > -1) {
            this.to = legs[fplIdx]; //We need to keep the meta information like the suffix
        } else {
            this.to = {wpt: to, type: KLNLegType.USER};
        }
        this.fromPlanLeg = null;
        this.isDirectTo = true;
        this.setActiveIdx(fplIdx);
        this.saveLastActiveWaypoint();
        this.clearTurnStack();
        this.publisher.pub("activeWaypointChanged", this.fplIdx);
    }

    public cancelDirectTo() {
        //Yes, it does not keep the last waypoint, but always recalculates the closest leg
        this.isDirectTo = false;
        this.activateFpl0();
        this.saveLastActiveWaypoint();
    }

    /**
     * #422: a power-on after more than 5 minutes off (KLN 90B 6-5) drops a Direct To and leaves no active leg; the first calculation
     * tick then activates the closest FPL 0 leg, as after a sim restart. The waypoint for the first page stays remembered until that
     * tick, so a second power cycle before the fix still finds it (#641)
     */
    public dropDirectTo() {
        if (this.isDirectTo) {
            this.deactivate();
        }
    }

    /**
     * #423: a power-on after more than 5 minutes off removes the procedures of FPL 0 (KLN 90B 6-5). An active plan leg of a
     * procedure goes with them, and the unit would at once activate the leg closest to the position stored at the
     * power-off, before the GPS has a fix. Called before the removal, this leaves no active leg instead, and the first
     * calculation tick with a valid GPS activates the closest FPL 0 leg, as for a dropped Direct To (#422). A Direct To is
     * left to dropDirectTo. The waypoint for the first page stays remembered, as in dropDirectTo
     */
    public dropProcedureLeg() {
        if (!this.isDirectTo && this.to !== null && this.to.type !== KLNLegType.USER) {
            this.deactivate();
        }
    }

    /**
     * #461: the user memory was lost at the power-on: the Direct To and the procedure leg are dropped, there is no active
     * leg, and no last active waypoint (the stored one is already reset, UserMemory.wipeStorage)
     */
    public forgetAll(): void {
        this.flag();
        this.clearTurnStack();
    }

    /**
     * If FPL 0 is valid, then this activates the closest leg
     */
    public activateFpl0(): KLNFlightplanLeg | null {
        this.clearTurnStack();
        const legs = this.fpl0.getLegs();
        if (legs.length >= 2) {
            this.setActiveIdx(this.findClosestLegIdx(legs));
            if (this.fplIdx === -1) {
                //Two legs, but both are the same waypoint...
                return this.flag();
            }
            const to = this.setFplData(this.fplIdx);
            this.publisher.pub("activeWaypointChanged", this.fplIdx);
            return to;
        } else {
            return this.flag();
        }
    }

    public sequenceToNextWaypoint() {
        if (this.fplIdx === -1) {
            return;
        }
        const legs = this.fpl0.getLegs();
        if (this.fplIdx + 1 < legs.length) {
            this.setActiveIdx(this.fplIdx + 1);
            this.setFplData(this.fplIdx);
            this.publisher.pub("activeWaypointChanged", this.fplIdx);
        }
    }

    public getFromWpt(): Facility | null {
        return this.from?.wpt ?? null;
    }

    public getFromLeg(): FromLeg | null {
        return this.from;
    }

    public getActiveWpt(): Facility | null {
        this.assertToMatchesFplIdx();
        if (this.to === null) {
            return null;
        }

        return this.to.wpt;
    }

    /**
     * KLN 90B 6-20, returns all future legs including the current active waypoint up to the MAP or the destination
     */
    public getFutureLegs(): KLNFlightplanLeg[] {
        if (this.fplIdx === -1) {
            const active = this.getActiveLeg();
            return active === null ? [] : [active];
        }
        const wpts: KLNFlightplanLeg[] = [];

        const futureLegs = this.fpl0.getLegs().slice(this.fplIdx);
        for (const leg of futureLegs) {
            wpts.push(leg);
            if (leg.fixType === KLNFixType.MAP) {
                return wpts;
            }
        }
        return wpts;
    }

    /**
     * KLN 90B 6-20, either MAP or the last waypoint
     */
    public getDestination(): Facility | null {
        const futureWpts = this.getFutureLegs();
        if (futureWpts.length === 0) {
            return null
        }
        return futureWpts[futureWpts.length - 1].wpt;
    }

    private setActiveIdx(activeIdx: number) {
        //#408: on every call, also when the index stays: the turn state below is the one of this following leg
        this.followingLeg = activeIdx >= 0 ? this.fpl0.getLegs()[activeIdx + 1] ?? null : null;
        if (this.fplIdx !== activeIdx) {
            this.fplIdx = activeIdx;
            //The waypoint's own turn is still flown onto the next leg, also an abeam turn (TurnStackEntry.abeamTurn). A turn left over from
            //the waypoint before stands for the leg that was active until now, so it goes, where it would show the old leg's DTK
            //and XTK (the design's call, not flown in the trainer). A Direct To, an activation and a power-on clear the
            //stack anyway (clearTurnStack)
            if (!this.ownTurnStarted) {
                this.turnStack = [];
            }
            this.clearTurnState();
        }
    }

    /**
     * Gets the leg after the active waypoint. It does not run assertToMatchesFplIdx, which notices an edit of this leg
     * (#408): NavCalculator.tick reads getActiveLeg first in every calculation
     */
    public getFollowingLeg(): KLNFlightplanLeg | null {
        const legs = this.fpl0.getLegs();
        if (this.fplIdx === -1) {
            return null;
        }
        if (this.fplIdx + 1 < legs.length) {
            return legs[this.fplIdx + 1];
        } else {
            return null;
        }
    }

    /**
     * Are we performing a direct to, either to a random WPT or an FPL leg?
     */
    public isDctNavigation(): boolean {
        return this.isDirectTo;
    }

    public getActiveLeg(): KLNFlightplanLeg | null {
        this.assertToMatchesFplIdx();
        return this.to;
    }

    /**
     * KLN 90B 6-3, 6-10: the FAF leg while the FAF is the active waypoint, also when the active leg is the IAF copy of a fix that
     * is IAF and FAF at once (the next leg is the same fix typed FAF, #129). Null otherwise, also while a Direct To stays on the
     * FAF of an approach that FPL 0 no longer holds (#670)
     */
    public getActiveFafLeg(): KLNFlightplanLeg | null {
        const active = this.getActiveLeg();
        if (active === null || this.fplIdx === -1) {
            return null;
        }
        if (active.fixType === KLNFixType.FAF) {
            return active;
        }
        const next = this.getFollowingLeg();
        if (active.fixType === KLNFixType.IAF && next?.fixType === KLNFixType.FAF && sameWaypoint(next.wpt.icaoStruct, active.wpt.icaoStruct)) {
            return next;
        }
        return null;
    }

    /**
     * Gets the index of the current active waypoint in the fpl
     * -1 if there is no active waypoint or a direct to outside of the flp is occuring.
     */
    public getActiveFplIdx(): number {
        this.assertToMatchesFplIdx();
        return this.fplIdx;
    }

    /**
     * The index of the active waypoint for the flight plan pages, -1 where they mark none. #633: with a single waypoint in
     * FPL 0, a Direct To to it is drawn as one outside the plan: no arrow and no values. The Direct To belongs to the plan
     * all the same, and every other page asks getActiveFplIdx: the ACT pages keep the arrow and the number (checked in the
     * KLN 89 trainer, 2026-12-27, docs/kln89-trainer-record.md; for the KLN 90B by analogy, its guide has no such case).
     * The trainer marked the waypoint again 2 to 3 s after a second one was entered, which is not modeled
     */
    public getFplPageActiveIdx(): number {
        const idx = this.getActiveFplIdx();
        return this.fpl0.getLegs().length > 1 ? idx : -1;
    }

    /**
     * When moving the intercept point of an arc, the pilot may change the current leg. In this case, the path must
     * be recalculated
     */
    public recalculatePath() {
        //A new object, as for every other change of the active leg
        this.from = {
            wpt: this.from!.wpt,
            path: CACHED_CIRCLE.setAsGreatCircle(this.from!.wpt, this.to!.wpt),
        };
    }

    /**
     * KLN 90B 6-17: MOVE ? has moved the entry of the DME arc at `idx` in FPL 0 (ArcEntryMove.moveArcEntry). The leg changed
     * in place (Flightplan.setArcEntry), so neither instance check of assertToMatchesFplIdx sees it, and what depends on
     * the entry is updated here (the design, docs/superpowers/specs/2026-10-28-arc-entry-move-design.md):
     * - the active waypoint (#442): its path is calculated again, and its turn by the same rule as below. That rule was
     *   checked in the KLN 89 trainer for an edit of the next leg; applying it to a moved active waypoint is the design's
     *   call (the trainer does offer MOVE ?, checks of 2026-11-26, 2026-12-11 and 2026-12-15). Unlike there, a turn left
     *   over from the previous waypoint, such as the run-out of its abeam turn, goes too, because it was made onto the old
     *   active leg (the maintainer, 2026-10-28);
     * - the leg after the active waypoint (#441): the turn is computed again by the rule of an edit of the next leg
     *   (onFollowingLegChanged, #408);
     * - the leg before the active waypoint, the entry of the active arc (#420): the from waypoint, a copy made at the
     *   activation, is made again, so the pages, the map and the previous-waypoint outputs show the moved entry. The arc
     *   keeps its circle, so the path does not change. The turn circle left over from the old entry stays, but an abeam turn there
     *   goes: it would measure the XTK to a point that is no longer in the plan (#624; the design's call). A Direct To flies from its own
     *   origin and keeps it.
     * A move of any other entry changes nothing here
     * @param idx the index of the moved leg in FPL 0
     */
    public onArcEntryMoved(idx: number): void {
        const activeIdx = this.getActiveFplIdx();
        if (activeIdx === -1) {
            return;
        }
        if (idx === activeIdx - 1) {
            if (!this.isDirectTo) {
                const legs = this.fpl0.getLegs();
                this.from = this.fromLegOf(legs[idx], legs[activeIdx]);
                if (!this.ownTurnStarted) {
                    this.turnStack = this.turnStack.filter(entry => entry.abeamTurnSign === null);
                }
            }
        } else if (idx === activeIdx) {
            this.recalculatePath();
            this.onFollowingLegChanged();
            this.turnStack = [];
        } else if (idx === activeIdx + 1) {
            this.onFollowingLegChanged();
        }
    }

    /** Deactivates (flags) navigation. With nothing active there is no waypoint to remember for the next power-on (rememberActive) */
    private flag(): null {
        this.deactivate();
        this.rememberActive(null);
        return null;
    }

    /**
     * Leaves no active leg. #593: activeWaypointChanged only when something was active. NavCalculator asks
     * activateFpl0 in every calculation while nothing is active, and an FPL 0 that has no leg to activate flags each time;
     * the event would rewrite the SDK planner once a second
     */
    private deactivate(): void {
        const wasFlagged = this.fplIdx === -1 && this.to === null && !this.isDirectTo;
        this.setActiveIdx(-1);
        this.from = null;
        this.fromPlanLeg = null;
        this.to = null;
        this.isDirectTo = false;
        if (!wasFlagged) {
            this.publisher.pub("activeWaypointChanged", this.fplIdx);
        }
    }

    private setFplData(idx: number): KLNFlightplanLeg {
        const legs = this.fpl0.getLegs();
        this.fromPlanLeg = legs[idx - 1];
        this.from = this.fromLegOf(this.fromPlanLeg, legs[idx]);
        this.to = legs[idx];
        this.isDirectTo = false;
        this.saveLastActiveWaypoint();
        return this.to;
    }

    /**
     * The from leg of the plan leg `from` to `to`: an arc is flown on its circle, any other leg on the great circle
     */
    private fromLegOf(from: KLNFlightplanLeg, to: KLNFlightplanLeg): FromLeg {
        if (from.arcData === undefined) {
            return {
                wpt: from.wpt,
                path: CACHED_CIRCLE.setAsGreatCircle(from.wpt, to.wpt),
            };
        } else {
            return {
                wpt: from.wpt,
                path: from.arcData.circle,
            };
        }
    }

    private saveLastActiveWaypoint() {
        this.rememberActive(this.getActiveLeg());
    }

    /**
     * Remembers and saves the waypoint for the first page after the next power-on (KLN 90B 3-8, KLN 89 3-7): the active one,
     * for a waypoint of an approach the airport of the approach in FPL 0 (none when that approach was deleted under a Direct
     * To), and none when nothing is active. After a landing out of an approach the unit so comes up with the frequencies of
     * the airport it stands on (checked in the KLN 89 trainer, 2026-12-31, #641; for the KLN 90B, whose guide names none of
     * these cases, the maintainer's ruling of the same day)
     */
    private rememberActive(active: KLNFlightplanLeg | null): void {
        let waypoint = active?.wpt ?? null;
        if (active?.type === KLNLegType.APP) {
            waypoint = this.fpl0.getLegs().find(leg => leg.type === KLNLegType.APP)?.parentFacility ?? null;
        }
        if (waypoint === null) {
            if (this.lastactiveWaypoint !== null) { //Nothing is active in every calculation while there is no plan (flag)
                this.lastactiveWaypoint = null;
                this.setting.set("");
            }
            return;
        }
        this.lastactiveWaypoint = waypoint;
        //V2: V1 cannot hold an airport field of more than four characters (#415)
        this.setting.set(ICAO.valueToStringV2(waypoint.icaoStruct));
    }

    /**
     * Returns the leg, that is closest to the current plane location, each leg measured to its nearer end where the foot
     * of the perpendicular lies outside it (segmentDistanceToNearerEnd). #554: past the last waypoint the unit activated
     * the last leg with the FROM flag, where the distance to its from waypoint would have picked a middle leg 8 to 31 NM
     * away, and in the abeam window at a waypoint it took the leg into the waypoint, the second leg of the plan, so not
     * the first leg (checked in the KLN 89 trainer, 2026-11-30, 7 runs past the last waypoint, 2 in the window).
     * #553: a tie within TIE_TOLERANCE_NM goes to the earlier leg in plan order, whatever leg was active and whatever the
     * heading. On an out-and-back plan the return leg lies on the outbound one, and the unit activated the outbound leg
     * at every position on and beside the common track, also with the return leg active before (checked in the KLN 89
     * trainer, 2026-11-30, 12 positions, Use? 10 runs, jump 8, edit 2); without the tolerance float noise decided.
     * If the flightplan contains at least two waypoints, then a solution will always be found (checked in the KLN 89 trainer)
     * @param legs
     * @private
     */
    private findClosestLegIdx(legs: KLNFlightplanLeg[]): number {
        let distMin = Infinity;
        let closestIdx = -1;
        for (let i = 1; i < legs.length; i++) {
            const from = legs[i - 1];
            const to = legs[i].wpt;
            const dist = segmentDistanceToNearerEnd(from.wpt, to, from.arcData?.circle, this.sensors.in.gps.coords);

            if (dist < distMin - TIE_TOLERANCE_NM) {
                distMin = dist;
                closestIdx = i;
            }
        }

        return closestIdx;
    }

    /**
     * Whether an edit of FPL 0 keeps the leg into `idx` (#551, #553): where it is the leg findClosestLegIdx picks (the
     * nearest, measured to its nearer end outside the leg, the earlier leg on a tie), or where it ties with that leg at
     * its own from waypoint.
     * - A tie along the leg goes to the earlier leg: with the return leg of an out-and-back plan active, an append and a
     *   delete turned the unit to the outbound leg (checked in the KLN 89 trainer, 2026-11-30, 2 runs).
     * - A tie at the from waypoint keeps the active leg and its turn: right after the sequencing at the bisector of an
     *   abeam turn, while the inbound and the active leg are both nearest at the waypoint just sequenced, edits left the
     *   active waypoint, the DTK and the run-out on line 2 as they were (checked in the KLN 89 trainer, 2026-11-30, 3
     *   runs).
     * - In the abeam window, past the active waypoint's abeam line on the outside of the turn, the inbound and the next
     *   leg tie at the waypoint, and the active leg, the earlier one, stays (checked in the KLN 89 trainer, 2026-11-29, a
     *   far edit 4 runs, an insert after the waypoint 2 runs)
     * @param legs the legs of FPL 0
     * @param idx the index of the leg's TO waypoint
     */
    private isClosestLeg(legs: KLNFlightplanLeg[], idx: number): boolean {
        const closest = this.findClosestLegIdx(legs);
        if (closest === idx) {
            return true;
        }
        const pos = this.sensors.in.gps.coords;
        const from = legs[idx - 1];
        const own = segmentDistanceToNearerEnd(from.wpt, legs[idx].wpt, from.arcData?.circle, pos);
        const toFrom = UnitType.GA_RADIAN.convertTo(pos.distance(from.wpt), UnitType.NMILE);
        const best = segmentDistanceToNearerEnd(legs[closest - 1].wpt, legs[closest].wpt, legs[closest - 1].arcData?.circle, pos);
        return Math.abs(own - toFrom) <= TIE_TOLERANCE_NM && own - best <= TIE_TOLERANCE_NM;
    }

    /**
     * Follows an edit of FPL 0. #551: in Leg mode with a plan leg active, every edit of FPL 0 makes the leg nearest the
     * aircraft active: an append, an insert or a delete, behind the active waypoint, in front of the from waypoint or at
     * the far start of the plan, with the TO or the FROM flag alike, and also when the edit made no nearer leg but an
     * existing one is nearer (checked in the KLN 89 trainer, 2026-11-29, cases 1 to 7, docs/kln89-trainer-record.md).
     * Where the active leg is still the leg that activateFpl0 would pick (the nearest, the earlier leg on a tie, #553)
     * it stays, with the handling below, which the trainer checked for that geometry (#440, #408). The edit is noticed by the editCount of FPL 0, since an edit further down the plan changes
     * none of the legs compared here. A Direct To keeps its waypoint through any edit (case 8), and so does OBS mode,
     * which is a Direct To here (case 9). #555: a Direct To outside FPL 0, in Leg or OBS mode, is linked to the first
     * copy of its target that an edit adds, with its from point and path kept (linkDirectToAddedTarget)
     */
    private assertToMatchesFplIdx(): void {
        const edited = this.fpl0.editCount !== this.seenEditCount;
        this.seenEditCount = this.fpl0.editCount;
        if (edited && !this.ownTurnStarted) {
            //#614: any edit decides the lead again, with the on-course state carried over (the KLN 89 trainer, 2026-12-26)
            this.turnPlan = null;
        }
        if (this.fplIdx === -1 && edited && this.isDirectTo && this.to !== null) {
            this.linkDirectToAddedTarget(this.to);
            return;
        }
        if (this.fplIdx === -1 || this.to === null) {
            return;
        }


        const legs = this.fpl0.getLegs();
        //Yes, we really need to check the instance here. For example the user may remove the enroute waypoint with the same
        //icao as the IAF. #445: the leg the from waypoint was made from is compared by instance too: a SID or STAR replaced
        //by one of the same length in one batch leaves the active waypoint at its index, and only the leg in front of it
        //shows the edit. A Direct To never passes (fromPlanLeg is null) and goes to its branch below, which finds the
        //target where it was
        if (this.fplIdx < legs.length && this.to === legs[this.fplIdx] && legs[this.fplIdx - 1] === this.fromPlanLeg) {
            if (edited && !this.isClosestLeg(legs, this.fplIdx)) {
                //#551: an edit behind the active waypoint, or far from the aircraft, and another leg is nearer, or as near
                //and earlier (#553)
                this.activateFpl0();
                return;
            }
            this.assertFollowingLegUnchanged(legs);
            return;
        }
        if (this.isDirectTo) {
            //The target moved when a leg was inserted or deleted in front of it, and becomes a random DTO when it is deleted from the plan (#67)
            this.fplIdx = legs.indexOf(this.to);
            if (this.fplIdx === -1) {
                //#544: where another copy of the deleted target remains, the Direct To moves to it, with the same from point
                //and path (checked in the KLN 89 trainer, 2026-11-27). The first of several copies is the design's call
                const to = this.to;
                this.fplIdx = legs.findIndex(leg => sameWaypoint(leg.wpt.icaoStruct, to.wpt.icaoStruct));
                if (this.fplIdx !== -1) {
                    this.to = legs[this.fplIdx];
                }
                if (edited) { //Not for the power-on, which removes the procedures before it drops the Direct To (removeProcedures)
                    this.rememberActive(this.to);
                }
            }
            this.assertFollowingLegUnchanged(legs);
            return;
        }

        //#440: an edit in front of the active waypoint (the design,
        //docs/superpowers/specs/2026-10-29-turn-plan-decision-design.md, section 3.3). An insert into a full FPL 0 deletes
        //an en route waypoint first (#148, #740), and both edits go through the same rule, by analogy (the design's call, not
        //flown in the trainer); legsToMakeRoom never deletes the from waypoint
        const idx = legs.indexOf(this.to);
        if (idx >= 1 && legs[idx - 1] === this.fromPlanLeg && this.isClosestLeg(legs, idx)) {
            //The from and the active waypoint are still neighbors, the edit was in front of them, and their leg is still
            //the nearest: the leg is kept. The trainer runs of 2026-10-28 that saw this (3a'' to 3d, an insert in front of
            //the FROM) all had the aircraft on the active leg; an edit in front that made a nearer leg activated it (#551,
            //case 6)
            this.followActiveLeg(legs, idx);
            return;
        }

        //Every other edit activates the nearest leg (#551). This covers 3e (deleting the from waypoint activated the
        //closest leg, checked in the KLN 89 trainer, 2026-10-28, before and during a turn), the active waypoint deleted,
        //and a waypoint inserted between the from and the active waypoint (3f: the inserted waypoint became active from the
        //from waypoint, 138 NM away, because its leg 8T - 8Q was the nearest, about 1.5 NM from the aircraft against
        //about 26 NM for 8Q - 8S). activateFpl0 clears the plan and the whole turn stack, run-out included
        this.activateFpl0();
    }

    /**
     * #555: FPL 0 was edited during a Direct To outside the plan. Where the plan now holds the target, the Direct To goes
     * on to that copy, which takes the arrow and the number, and the plan resumes after it (KLN 90B 4-10, 4-11). Checked in the
     * KLN 89 trainer, 2026-11-30 (docs/kln89-trainer-record.md): a STAR load that added the airport, and hand inserts and
     * appends of the target anywhere in the plan, in Leg and in OBS mode, the OBS course kept; an insert of another
     * waypoint linked nothing. The 89 showed the link 3 to 9 s after the edit, which is not modeled. The design's calls,
     * not flown: the first copy where one edit adds the target twice (as #544), the from point kept (the trainer at GS 0
     * cannot tell), and the approach load that adds the airport (#536, the 89 adds none) and USE? in OBS mode (#503)
     * linking by the same rule. It neither publishes nor changes what is remembered for the next power-on: after an approach load
     * that holds the target, the trainer remembered the target itself, not the approach's airport (2026-12-31, #641)
     * @param to the target of the Direct To
     */
    private linkDirectToAddedTarget(to: KLNFlightplanLeg): void {
        const legs = this.fpl0.getLegs();
        const idx = legs.findIndex(leg => sameWaypoint(leg.wpt.icaoStruct, to.wpt.icaoStruct));
        if (idx === -1) {
            return;
        }
        this.fplIdx = idx;
        this.to = legs[idx];
        this.assertFollowingLegUnchanged(legs);
    }

    /**
     * #440: the active leg moved to `idx` by an edit in front of the from waypoint, and the unit goes on with it (checked in
     * the KLN 89 trainer, 2026-10-28, docs/kln89-trainer-record.md):
     * - the waypoint's own started turn is kept (3a'', one pass, medium). While ownTurnStarted the stack holds only that turn
     *   (startOwnTurn). The plan of a turn not started is decided again with the on-course state carried over, which kept the
     *   abeam plan of 3c at 1.5 NM (#614);
     * - a turn left over from the waypoint just sequenced goes: its alert stopped at once, and line 2 was the cross track
     *   to the leg (3b, 3b'), so the DTK and XTK follow the active leg again;
     * - the run-out of an abeam turn (#406) stays, and its alert with it (3d, one pass, medium; there the alert ended
     *   later than without the edit, which one pass cannot explain and which is not modeled).
     * Only while the active leg is still the nearest (#551, assertToMatchesFplIdx). The index is set directly, as in the
     * Direct To branch: setActiveIdx would clear the turn state. The #408 check of the leg
     * after the active waypoint follows, as there
     * @param legs the legs of FPL 0
     * @param idx the new index of the active leg
     */
    private followActiveLeg(legs: KLNFlightplanLeg[], idx: number): void {
        this.fplIdx = idx;
        if (!this.ownTurnStarted) {
            this.turnStack = this.turnStack.filter(entry => entry.abeamTurnSign !== null);
        }
        this.publisher.pub("activeWaypointChanged", this.fplIdx);
        this.assertFollowingLegUnchanged(legs);
    }

    /**
     * #408: the leg after the active waypoint is compared by instance, as the active leg is: an insert after the active
     * waypoint, a delete of the next waypoint and a procedure load that replaces the next leg all change it, an edit
     * further down the plan does not (the design, docs/superpowers/specs/2026-10-27-sequencing-406-407-408-design.md,
     * section 3). A Direct To to a waypoint of FPL 0 is checked the same way, after its target index has followed the
     * edit (the design's call, not flown in the trainer), and so is an active leg that followed an edit in front of it
     * (#440, followActiveLeg)
     * @param legs the legs of FPL 0
     */
    private assertFollowingLegUnchanged(legs: KLNFlightplanLeg[]): void {
        const followingLeg = this.fplIdx >= 0 ? legs[this.fplIdx + 1] ?? null : null;
        if (followingLeg !== this.followingLeg) {
            this.followingLeg = followingLeg;
            this.onFollowingLegChanged();
        }
    }

    /**
     * #408: the leg after the active waypoint changed while the active leg stayed: the turn is computed again for the new
     * geometry, by the maintainer's rule (c) of 2026-10-27 (the design, section 2.3). Checked in the KLN 89 trainer,
     * 2026-10-27 (docs/kln89-trainer-record.md):
     * - the waypoint's own turn that has started is dropped, and the DTK goes back to the active leg (runs a2, a5). While
     *   ownTurnStarted the stack holds only that turn, because startOwnTurn replaced it. NavCalculator starts the new turn
     *   at its own lead, at once when the aircraft is already inside it, and sequences at its bisector (a2, a6, a11).
     *   When the active waypoint is now the last one there is no turn, and it gets the alert of a waypoint without one
     *   (a9);
     * - the plan is decided again in the next calculation, with the on-course state carried over (#614). So the old lead does
     *   nothing, and the alert, timed to the new turn point, pauses when that is still too far away (a3, a4). Off course it stays
     *   without a lead (a8, a16): there was no turn at the new lead with the aircraft inside it and only 1.0 to 1.7 NM off. An
     *   abeam turn that had started is dropped with the rest of the own turn and starts again onto the new next leg, the
     *   aircraft being past the abeam line. The KLN 89 trainer did so
     *   (2026-11-29, abeam check, 2 runs): the DTK turned to the new next leg in the first frame, the turn stayed one of
     *   no size with the alert flashing, and the waypoint was sequenced at the new turn's bisector;
     * - what is left on the stack of the previous waypoint's turn, such as the run-out of its abeam turn (#406), is not
     *   the active waypoint's and stays (the design's call, not flown in the trainer)
     */
    private onFollowingLegChanged(): void {
        if (this.ownTurnStarted) {
            this.turnStack = [];
            this.ownTurnStarted = false;
        }
        this.turnPlan = null;
    }

    /**
     * Whenever we perform a direct to or modify the flight plan in a way that affects the active waypoint,
     * then the saved turn information is no longer relevant
     */
    public clearTurnStack(): void {
        this.turnStack = [];
        this.clearTurnState();
    }

    /**
     * Starts the active waypoint's own anticipated turn: the entries, bottom first, replace the stack and ownTurnStarted
     * is set. The stack is empty here, or holds what is left of the previous waypoint's turn, which the own turn
     * supersedes (NavCalculator)
     */
    public startOwnTurn(...entries: TurnStackEntry[]): void {
        this.turnStack = entries;
        this.ownTurnStarted = true;
    }

    /**
     * #614: the turn on the stack ends before its end, because of its cross track or because turn anticipation was switched off
     * (NavCalculator.endTurnAtLimit): the waypoint is sequenced when the turn is its own, and the active leg is flown
     */
    public endTurn(): void {
        if (this.ownTurnStarted) {
            this.sequenceToNextWaypoint();
        }
        this.turnStack = [];
        this.onTurnEnded();
    }

    /** #614: no turn is flown any more: the lead of the active waypoint is decided again */
    public onTurnEnded(): void {
        if (!this.ownTurnStarted) {
            this.turnPlan = null;
        }
    }

    /**
     * The turn state that belongs to the active waypoint. The turn stack is kept when the waypoint is sequenced, because
     * the turn onto the next leg is still being flown
     */
    private clearTurnState(): void {
        this.ownTurnStarted = false;
        this.turnPlan = null;
    }

}