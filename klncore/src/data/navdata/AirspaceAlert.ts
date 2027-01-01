import {CalcTickable, TICK_TIME_CALC} from "../../TickController";
import {
    FacilityClient,
    FacilitySearchType,
    GeoPoint,
    NearestBoundarySearchSession,
    UnitType,
    UserSetting,
    UserSettingManager,
} from "@microsoft/msfs-sdk";
import {CoreUserSettingsTypes} from "../../settings/CoreUserSettings";
import {GPS} from "../../gps/Gps";
import {Airdata} from "../../inputs/Airdata";
import {Message, MessageHandler} from "../MessageHandler";
import {AirspaceArea, AirspaceAreas, distanceToAreaNm, groupAreasWithBoundaries, intersectsArea, isInsideArea} from "./AirspaceAreas";
import {AreaCompletion, AreaUser, STEP_RADIUS_NM} from "./AreaCompletion";
import {buildBoundaries, nextFrame} from "./BoundaryBuilder";
import {SUA_SEARCH_FILTER, SUA_SECTOR_KEY, suaTypeOf, verticalPosition} from "./SuaRules";
import {NavMode, NavState} from "../NavState";

const ALERT_TICK_TIME = 10000;

/** KLN 90B 3-40, B-1: the alert is also given when the aircraft is this close to the area, in NM */
const ALERT_DISTANCE_NM = 2;

/** The cap of the alert's search. The sim fills a capped search in no order of distance, so the circle is small and the cap far above what it holds (#570) */
export const ALERT_SEARCH_CAP = 5000;

/**
 * The circle the alert searches (KLN 90B 3-40: the next 10 minutes and 2 NM). Writes its center, halfway along the track of the
 * next 10 minutes (groundspeed / 6 NM long), into out and returns its radius in NM: half that distance, plus the 2 NM,
 * plus the distance flown until the next search, never below 5 NM. An area outside it can be neither warned of nor
 * entered before the next search (#570).
 */
export function alertSearchCircle(lat: number, lon: number, trackTrue: number, groundspeedKt: number, out: GeoPoint): number {
    const centerNm = fullCenterDistanceNm(groundspeedKt);
    out.set(lat, lon);
    out.offset(trackTrue, UnitType.NMILE.convertTo(centerNm, UnitType.GA_RADIAN), out);
    return Math.max(5, centerNm + ALERT_DISTANCE_NM + groundspeedKt * ALERT_TICK_TIME / 3600000);
}

/** How far ahead of the aircraft the full circle is centered: halfway along the track of the next 10 minutes, in NM */
function fullCenterDistanceNm(groundspeedKt: number): number {
    return groundspeedKt / 6 / 2;
}

/** #583: the time between two searches while the circle is below its full size, in ms */
export const STEP_PERIOD_MS = 2000;

/**
 * #583: a move of more than this since the last search counts as a fresh start, whose circle grows from nothing again,
 * in NM. The KLN 89's SUA list uses the same threshold.
 */
export const JUMP_NM = 10;

/** #583, #584: the circle of a search of the alert and the moment it is built for; the alert stores it once it is answered */
interface SearchCircle {
    readonly radiusNm: number;
    /** Whether the circle is the full one of alertSearchCircle */
    readonly full: boolean;
    readonly lat: number;
    readonly lon: number;
    readonly trackTrue: number;
    readonly groundspeedKt: number;
}

/**
 * #583: the circle of one step toward the full circle of alertSearchCircle. Its radius is maxRadiusNm (the previous
 * search's radius plus STEP_RADIUS_NM), capped at the full circle's. Its center lies on the way from the aircraft to the
 * full circle's center, moved by the fraction radius / full radius, so that it always holds the aircraft and most of the
 * step before. Writes the center into out; full is true once the circle is the full one.
 */
export function stepSearchCircle(lat: number, lon: number, trackTrue: number, groundspeedKt: number, maxRadiusNm: number, out: GeoPoint): {
    radiusNm: number;
    full: boolean
} {
    const fullRadiusNm = alertSearchCircle(lat, lon, trackTrue, groundspeedKt, out);
    if (maxRadiusNm >= fullRadiusNm) {
        return {radiusNm: fullRadiusNm, full: true};
    }
    const centerNm = fullCenterDistanceNm(groundspeedKt) * maxRadiusNm / fullRadiusNm;
    out.set(lat, lon);
    out.offset(trackTrue, UnitType.NMILE.convertTo(centerNm, UnitType.GA_RADIAN), out);
    return {radiusNm: maxRadiusNm, full: false};
}

/** The texts of the two messages, which are the unit's */
export interface AirspaceAlertTexts {
    /** The lines of the message that warns of an area */
    alert(area: AirspaceArea): string[];
    /** The lines of the message that the aircraft is inside an area */
    inside(area: AirspaceArea): string[];
}

/**
 * AIRSPACE ALERT stays while the alert still warns of the area (the warned areas map its key to this message) and the
 * aircraft is not laterally inside any sector of it (#523). Reading the message does not remove it (#412). The alert
 * ends it in its own tick, when it removes or replaces the key or when the aircraft is inside the area; the message
 * only answers from that flag and reads no position. Once ended, it has left the MSG page for good and stays invalid,
 * so the next check that finds the area to warn of again posts a new one, even if the aircraft was back outside before
 * that check.
 */
export class AirspaceAlertMessage implements Message {

    public seen: boolean = false;
    private _ended: boolean = false;

    /** The area as it was when the message was posted, whose texts the alert gives the message at each check */
    public readonly postedArea: AirspaceArea;

    constructor(public message: string[], private _area: AirspaceArea, public readonly key: string) {
        this.postedArea = _area;
    }

    public get area(): AirspaceArea {
        return this._area;
    }

    public get ended(): boolean {
        return this._ended;
    }

    /** The alert hands each open message the area of its key on every check, so a sector that joined the search counts (#523) */
    public setArea(area: AirspaceArea): void {
        this._area = area;
    }

    /** Called by the alert, never by the message itself */
    public end(): void {
        this._ended = true;
    }

    public isConditionValid(): boolean {
        //TODO need to check that we are still closing in
        return !this._ended;
    }
}

/**
 * INSIDE SPC USE AIRSPACE stays while the aircraft is inside the area (the entered areas map its key to this message) and
 * laterally inside any sector of the area (#523). Reading the message does not remove it (#412). Like AIRSPACE ALERT,
 * the alert ends it in its own tick, and it stays invalid once ended, so the next check that finds the aircraft inside
 * again posts a new one.
 */
export class InsideAirspaceMessage implements Message {

    public seen: boolean = false;
    private _ended: boolean = false;

    /** The area as it was when the message was posted, whose texts the alert gives the message at each check */
    public readonly postedArea: AirspaceArea;

    constructor(public message: string[], private _area: AirspaceArea, public readonly key: string) {
        this.postedArea = _area;
    }

    public get area(): AirspaceArea {
        return this._area;
    }

    public get ended(): boolean {
        return this._ended;
    }

    /** The alert hands each open message the area of its key on every check, so a sector that joined the search counts (#523) */
    public setArea(area: AirspaceArea): void {
        this._area = area;
    }

    /** Called by the alert, never by the message itself */
    public end(): void {
        this._ended = true;
    }

    public isConditionValid(): boolean {
        return !this._ended;
    }
}

/**
 * KLN 90B 3-39, KLN 89 3-69. The alert applies the core's SUA rules (SuaRules.ts, #582) itself, for both units: the
 * search asks for SUA_SEARCH_FILTER, a boundary counts only when suaTypeOf gives it a type (which leaves out a plain
 * Class A, D or E and the en-route blocks, #571), and the sectors of one area join by SUA_SECTOR_KEY (#523). The vertical
 * rule and the texts read the area's type by suaTypeOfArea, which needs that every boundary kept has a type.
 *
 * #573: a Class B, C, TMA or CTA is one cylinder below the highest ceiling of all its sectors (KLN 90B 3-40), but the
 * alert's circle (#570) holds only the sectors near the aircraft. The rest of each such area comes from the AreaCompletion
 * (#699), whose user the alert is for as long as its circle holds the area: the area's ceiling and whether the aircraft is
 * inside or above it then do not depend on where in the area the aircraft is. Such an area is judged, and its messages
 * posted, only once it is whole, so that no message names the ceiling of a part of the area; until then its open messages
 * stay as they are. The circle's own search runs through the completion's gate, so that never two answers of the sim come
 * at once; the unit ticks the alert before the completion, so that the circle goes first.
 */
export class AirspaceAlert implements CalcTickable, AreaUser {
    /** The alert's areas are completed before those of the users that only show them (#699) */
    public readonly priority = 1;

    private enabled: UserSetting<boolean>;
    private altBuffer: UserSetting<number>;

    private airspaceSession: NearestBoundarySearchSession | undefined;

    private readonly searchCenter = new GeoPoint(0, 0);
    //#583: the previous search of the session, from which the next one's circle grows; 0 before the session's first
    private lastRadiusNm: number = 0;
    //The moment the circle of the last search was built for: its position, track and groundspeed. #574: the alert is
    //decided against it, at the circle's answer and at every answer for one of its areas until the next circle
    private readonly lastSearchPosition = new GeoPoint(0, 0);
    private lastSearchTrackTrue: number = 0;
    private lastSearchGroundspeedKt: number = 0;
    //The wait between two searches: STEP_PERIOD_MS while the circle grows, ALERT_TICK_TIME once it is full. The first
    //tick searches
    private searchPeriodMs: number = 0;

    private readonly nearAirspaces = new AirspaceAreas(); //All boundaries near the plane, grouped into areas: copies (#410) and the sectors of a Class B or C (#523)

    //The areas the user is warned of and the areas we are inside, each with its message, live on navState, reset at power-on (#412)

    private tickTimer: number = 0;

    constructor(settings: UserSettingManager<CoreUserSettingsTypes>, private readonly gps: GPS, private readonly airdata: Airdata, private readonly navState: NavState,
                private readonly messageHandler: MessageHandler, private readonly facilityLoader: FacilityClient,
                private readonly completion: AreaCompletion, private readonly texts: AirspaceAlertTexts) {
        this.enabled = settings.getSetting("airspaceAlertEnabled");
        this.altBuffer = settings.getSetting("airspaceAlertBuffer");
    }

    public async init() {
        //#583: the facility session itself, whose answers buildBoundaries builds into boundaries
        this.airspaceSession = await this.facilityLoader.startNearestSearchSessionWithIcaoStructs(FacilitySearchType.Boundary) as NearestBoundarySearchSession;
        this.airspaceSession.setBoundaryFilter(SUA_SEARCH_FILTER);
    }

    /** Returns the promise of a search it starts, so that the tick controller reports its failure (#584) */
    public tick(): Promise<void> | undefined {
        this.tickTimer += TICK_TIME_CALC;

        const inhibited = this.isInhibited();
        if (inhibited) {
            //#412: the open messages go with their areas, and the first check after the alert is back posts them anew
            this.clearMessages();
        } else {
            this.endMessagesByPosition();
        }
        //#573, #699: one search at a time over all users of the completion, so that never two answers of the sim come at once
        if (!this.isActive() || this.completion.isSearching()) {
            return undefined;
        }
        //we run this one only every 10 seconds, because it is very expensive; every 2 s while the circle grows (#583)
        if (this.tickTimer >= this.searchPeriodMs && this.airspaceSession) {
            this.tickTimer = 0;
            return this.refreshAirspaceList();
        }
        return undefined;
    }

    /** #699: the alert's areas are searched for only while the alert is on and has a position */
    public isActive(): boolean {
        return this.gps.isValid() && !this.isInhibited();
    }

    /**
     * #573: an answer for one of the alert's areas came, which may be whole now. Another user may have asked for it while the
     * alert is off, in an approach mode or without a fix (#699). The alert then judges nothing, since it would do so at the last
     * known position; its next circle judges the area once the alert is back
     */
    public onAreaProgress(): Promise<void> {
        return this.isActive() ? this.checkNearAirspaces() : Promise.resolve();
    }

    /**
     * Whether the alert is switched off (SET 8 on the KLN 90B, SET 7 on the KLN 89), or inhibited in an approach arm or
     * active mode (KLN 90B 3-41, KLN 89 3-71)
     */
    private isInhibited(): boolean {
        const mode = this.navState.navmode;
        return !this.enabled.get() || mode === NavMode.ARM_LEG || mode === NavMode.ARM_OBS || mode === NavMode.APR_LEG;
    }

    /** Ends every open message and forgets it */
    private clearMessages(): void {
        for (const message of this.navState.airspaceWarned.values()) {
            message.end();
        }
        for (const message of this.navState.airspaceEntered.values()) {
            message.end();
        }
        this.navState.airspaceWarned.clear();
        this.navState.airspaceEntered.clear();
    }

    /**
     * The messages answer from flags, so the position is tested here, in every tick and before the message handler asks:
     * an alert ends once the aircraft is laterally inside its area, an inside message once it is laterally outside.
     */
    private endMessagesByPosition(): void {
        const coords = this.gps.coords;
        for (const message of this.navState.airspaceWarned.values()) {
            if (!message.ended && isInsideArea(message.area, coords.lat, coords.lon)) {
                message.end();
            }
        }
        for (const message of this.navState.airspaceEntered.values()) {
            if (!message.ended && !isInsideArea(message.area, coords.lat, coords.lon)) {
                message.end();
            }
        }
    }

    /** Sets the lines of an open message from the text, when they differ, so that an unchanged message keeps its array */
    private refreshLines(message: AirspaceAlertMessage | InsideAirspaceMessage, text: (area: AirspaceArea) => string[]): void {
        if (message.ended) {
            return;
        }
        const lines = text(message.postedArea);
        if (lines.length !== message.message.length || lines.some((line, i) => line !== message.message[i])) {
            message.message = lines;
        }
    }

    private removeWarned(key: string): void {
        const message = this.navState.airspaceWarned.get(key);
        if (message) {
            message.end();
            this.navState.airspaceWarned.delete(key);
        }
    }

    private removeEntered(key: string): void {
        const message = this.navState.airspaceEntered.get(key);
        if (message) {
            message.end();
            this.navState.airspaceEntered.delete(key);
        }
    }

    /**
     * Reloads the list of airspaces from the simulator
     * @private
     */
    private async refreshAirspaceList(): Promise<void> {
        const circle = this.nextSearchCircle();
        let answer;
        try {
            answer = await this.completion.search(async () => {
                const {added, removed} = await this.airspaceSession!.searchNearest(this.searchCenter.lat, this.searchCenter.lon, UnitType.METER.convertFrom(circle.radiusNm, UnitType.NMILE), ALERT_SEARCH_CAP);
                //Only a boundary with a type counts (#582); the others are not built (#583), and their removal is a no-op
                return {removed, added: await buildBoundaries(added, facility => suaTypeOf(facility) !== null)};
            });
        } catch (error) {
            //#584: the next tick searches the same circle again, and the tick controller reports the error
            this.tickTimer = this.searchPeriodMs;
            throw error;
        }
        //#584: only an answered search takes its step, and its circle's moment is the one the alert is decided on (#574)
        this.lastRadiusNm = circle.radiusNm;
        this.lastSearchPosition.set(circle.lat, circle.lon);
        this.lastSearchTrackTrue = circle.trackTrue;
        this.lastSearchGroundspeedKt = circle.groundspeedKt;
        this.searchPeriodMs = circle.full ? ALERT_TICK_TIME : STEP_PERIOD_MS;
        for (const airspace of answer.added) {
            this.nearAirspaces.add(airspace);
        }
        for (const id of answer.removed) {
            this.nearAirspaces.remove(id);
        }

        await this.checkNearAirspaces();
    }

    /**
     * #583: the circle of the next search, in searchCenter, its radius and the moment it is built for. It grows by
     * STEP_RADIUS_NM per search up to the full circle of alertSearchCircle (KLN 90B 3-40), from 0 at the session's first
     * search and after a move of more than JUMP_NM since the last one. This bounds every answer of the sim, also after a
     * power-on far from the last search, after the alert was off during a flight and after a sudden rise of the
     * groundspeed. The alert decides on what has been found so far. The caller stores the circle once it is answered (#584).
     */
    private nextSearchCircle(): SearchCircle {
        const coords = this.gps.coords;
        const movedNm = UnitType.GA_RADIAN.convertTo(this.lastSearchPosition.distance(coords.lat, coords.lon), UnitType.NMILE);
        const previousNm = movedNm > JUMP_NM ? 0 : this.lastRadiusNm;
        const trackTrue = this.gps.trackTrue;
        const groundspeedKt = this.gps.groundspeed;
        const step = stepSearchCircle(coords.lat, coords.lon, trackTrue, groundspeedKt, previousNm + STEP_RADIUS_NM, this.searchCenter);
        return {radiusNm: step.radiusNm, full: step.full, lat: coords.lat, lon: coords.lon, trackTrue, groundspeedKt};
    }

    /**
     * Judges the areas the circle holds. #574: the sim answers a search some time after its circle was built, and the
     * circle covers the projection of that moment, not the aircraft's present one: a turn meanwhile can swing the present
     * projection onto an area the circle does not hold, and off one it holds. So the alert (the next 10 minutes and 2 NM)
     * is decided against the moment of the last circle search, also when an answer for one of its areas runs the check. The
     * inside message is decided by the present position, which the circle always holds; an area the aircraft is
     * laterally inside therefore gets no alert, which endMessagesByPosition would end in the next tick.
     *
     * #583: the check takes two frames, the groupings in the first and the judgement with the messages in the next, so that
     * neither stacks on the other (the benchmark of session 17, task 17b). The judgement reads the present position and
     * altitude of its own frame, as a check one frame later would; the moment of the circle is taken in the first
     * frame, since a tick between the two may start the next circle search. The messages come at most two frames later
     * than when the check ran in the frame of the answer's last boundary, within the same calculation tick.
     */
    private async checkNearAirspaces(): Promise<void> {
        const searched = new GeoPoint(this.lastSearchPosition.lat, this.lastSearchPosition.lon);
        const posIn10Min = searched.offset(this.lastSearchTrackTrue, UnitType.NMILE.convertTo(this.lastSearchGroundspeedKt / 6, UnitType.GA_RADIAN), new GeoPoint(0, 0));

        //#573: each area of the circle with every sector known, and whether those are all
        const circleAreas = groupAreasWithBoundaries(this.nearAirspaces.copies(), SUA_SECTOR_KEY);
        const completed = this.completion.request(this, circleAreas);
        //#699: the circle may hold two parts of one area whose joining sector lies outside it. Both come back with every sector,
        //so only the first one counts, or the area would have two messages
        const held = new Set<number>();
        const areas = completed.filter((_, i) => {
            const number = this.completion.heldArea(circleAreas[i].boundaries);
            if (number === null) {
                return true; //No cylinder, or a part that the completion cannot place yet and returns as not whole
            }
            const isFirst = !held.has(number);
            held.add(number);
            return isFirst;
        });
        const keys = new Set(areas.map(({area}) => area.key));

        await nextFrame();
        if (!this.isActive()) {
            //#585: the alert was switched off or an approach mode began while the search waited for its answer. The tick
            //has ended the open messages or ends them next, and the first check after the alert is back posts them anew.
            //#699: or the fix was lost, and the present position is only the last known one; the open messages stay
            return;
        }
        const coords = this.gps.coords;
        const indicatedAlt = this.airdata.getIndicatedAlt();
        const warned = this.navState.airspaceWarned;
        const entered = this.navState.airspaceEntered;

        //#412: an area that left the search entirely is neither warned of nor entered any more; its key would keep its
        //message valid for good
        for (const key of warned.keys()) {
            if (!keys.has(key)) {
                this.removeWarned(key);
            }
        }
        for (const key of entered.keys()) {
            if (!keys.has(key)) {
                this.removeEntered(key);
            }
        }

        //An open message's lines from the texts of the moment, for the area it was posted for: the KLN 89's limits follow
        //the altitude unit of its SET 8 (KLN 89 3-58), which may change while the message is listed. The name and the
        //limits stay those of the posting, so that a copy that leaves the search (#410) or a sector that joins (#523)
        //changes no line; the KLN 90B's texts depend on the area alone, so its lines never change
        for (const message of warned.values()) {
            this.refreshLines(message, this.texts.alert);
        }
        for (const message of entered.values()) {
            this.refreshLines(message, this.texts.inside);
        }

        for (const {area, isWhole} of areas) {
            const key = area.key;
            //#523: an open message tests the area as it is now, with the sectors that joined the search since it was posted
            warned.get(key)?.setArea(area);
            entered.get(key)?.setArea(area);
            if (!isWhole) {
                //#573: judged once it is whole; its open messages stay until then
                continue;
            }
            //KLN 90B 3-39 to 3-41, KLN 89 3-69, 3-70: the core's vertical rule with the buffer; a Class B or C, a TMA and a
            //CTA is one cylinder below its highest ceiling (KLN 90B 3-40, #352, #523, #582). Without an altitude input every
            //altitude is inside (KLN 90B 3-40 NOTE)
            const isVerticallyInside = verticalPosition(area, indicatedAlt, this.altBuffer.get()) === 'inside';
            //#523: laterally, an area is inside, met or near when any of its sectors is
            const isInside = isVerticallyInside && isInsideArea(area, coords.lat, coords.lon);
            //console.log("checking airspace inside", airspace, isVerticallyInside, isInside);
            if (isInside) {
                //#412: entering ends the alert of the area (AVsoftech trainer, 2026-10-22), so leaving it within 2 NM alerts again
                this.removeWarned(key);
                //#412: a message that the live position has dropped since it was posted is posted anew
                if (!entered.get(key)?.isConditionValid()) {
                    const message = new InsideAirspaceMessage(this.texts.inside(area), area, key);
                    entered.get(key)?.end();
                    entered.set(key, message);
                    this.messageHandler.addMessage(message);
                }

            } else {
                this.removeEntered(key);


                //KLN 90B 3-40, B-1: the alert comes when the track of the next 10 minutes meets the area, or when the area is
                //within 2 NM, from the moment of the circle (#574). Here the aircraft is laterally outside or vertically
                //not inside, so no alert is posted that the next tick ends
                const warn = isVerticallyInside && (
                    intersectsArea(area, searched.lat, searched.lon, posIn10Min.lat, posIn10Min.lon)
                    || distanceToAreaNm(area, searched.lat, searched.lon) <= ALERT_DISTANCE_NM
                );
                //console.log("checking airspace warning", airspace, isVerticallyInside, warn);

                if (warn) {
                    //#412: a message that the live position has dropped since it was posted is posted anew
                    if (!warned.get(key)?.isConditionValid()) {
                        const message = new AirspaceAlertMessage(this.texts.alert(area), area, key);
                        warned.get(key)?.end();
                        warned.set(key, message);
                        this.messageHandler.addMessage(message);
                    }
                } else {
                    this.removeWarned(key);
                }
            }
        }
    }

}
