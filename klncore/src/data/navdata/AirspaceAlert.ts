import {CalcTickable, TICK_TIME_CALC} from "../../TickController";
import {
    ArrayTaskQueue,
    BitFlags,
    BoundaryFacility,
    BoundaryType,
    DefaultLodBoundaryCache,
    FacilityClient,
    FacilitySearchType,
    GeoPoint,
    LodBoundary,
    NearestBoundarySearchSession,
    ThrottledTaskQueueProcess,
    UnitType,
    UserSetting,
    UserSettingManager,
} from "@microsoft/msfs-sdk";
import {CoreUserSettingsTypes} from "../../settings/CoreUserSettings";
import {GPS} from "../../gps/Gps";
import {Airdata} from "../../inputs/Airdata";
import {Message, MessageHandler} from "../MessageHandler";
import {
    AirspaceArea,
    AirspaceAreas,
    cachedAreaKey,
    distanceToAreaNm,
    groupAirspaceAreas,
    intersectsArea,
    isInsideArea,
    SECTOR_JOIN_DISTANCE_NM,
} from "./AirspaceAreas";
import {isCylinderType, SUA_SEARCH_FILTER, SUA_SECTOR_KEY, SuaType, suaTypeOf, suaTypeOfArea, verticalPosition} from "./SuaRules";
import {NavMode, NavState} from "../NavState";
import {BoundaryUtils} from "./BoundaryUtils";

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

/**
 * #583: a search's radius grows by at most this much over the previous search's, in NM. The sim hands a search's answer
 * to the instrument in one piece and the frame stalls in proportion to its size; only the first answer after a fresh
 * start is large, since later ones return what changed.
 */
export const STEP_RADIUS_NM = 5;

/** #583: the time between two searches while the circle is below its full size, in ms */
export const STEP_PERIOD_MS = 2000;

/**
 * #583: a move of more than this since the last search counts as a fresh start, whose circle grows from nothing again,
 * in NM. The KLN 89's SUA list uses the same threshold.
 */
export const JUMP_NM = 10;

/**
 * #573: the search for the rest of a cylinder area covers this much more than SECTOR_JOIN_DISTANCE_NM around the boxes
 * of its sectors, in NM, for the flat approximation by which the grouping measures the distance between two boxes
 */
const AREA_SEARCH_MARGIN_NM = 1;

/** #573: the classes the search for the rest of a cylinder area asks for: those its sectors may be filed under */
const CLASS_A_TO_E = BitFlags.union(
    BitFlags.createFlag(BoundaryType.ClassA),
    BitFlags.createFlag(BoundaryType.ClassB),
    BitFlags.createFlag(BoundaryType.ClassC),
    BitFlags.createFlag(BoundaryType.ClassD),
    BitFlags.createFlag(BoundaryType.ClassE),
);

function areaSearchMask(type: SuaType): number {
    switch (type) {
        case 'CL B':
            return BitFlags.createFlag(BoundaryType.ClassB);
        case 'CL C':
            return BitFlags.createFlag(BoundaryType.ClassC);
        default:
            //A TMA's or CTA's sectors join by their stem, whatever class each is filed under (#582)
            return CLASS_A_TO_E;
    }
}

/**
 * #573: the search for the rest of one cylinder area of the alert's circle, kept while the circle holds the area (by its
 * key). Its circle stays centered on the box of the sectors the area had when it was first found and grows until it
 * holds every box within SECTOR_JOIN_DISTANCE_NM of any sector found so far, which is every sector that can join them.
 */
interface AreaSearch {
    readonly key: string;
    readonly mask: number;
    readonly center: GeoPoint;
    /** The radius the search must reach, in NM; set by every check of the alert */
    targetNm: number;
    /** The largest radius searched so far, in NM */
    searchedNm: number;
    /** The cylinder boundaries the search found, by id: the area's own and those of its neighbors, which the grouping tells apart */
    readonly found: Map<number, LodBoundary>;
}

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

/** #573: whether the boundary is a cylinder one, which may be a sector of a cylinder area */
function isCylinderFacility(facility: BoundaryFacility): boolean {
    const type = suaTypeOf(facility);
    return type !== null && isCylinderType(type);
}

/** #573: the center of the box of a boundary, a box across the date line included; the center of an area search */
export function boxCenter(facility: BoundaryFacility, out: GeoPoint): GeoPoint {
    const west = facility.topLeft.long;
    let east = facility.bottomRight.long;
    if (east - west > 180) {
        //As in BoundaryUtils.isInside: a box wider than 180 degrees is one that crosses the date line
        east -= 360;
    }
    return out.set((facility.topLeft.lat + facility.bottomRight.lat) / 2, (west + east) / 2);
}

/** The distance from the point to the farthest corner of any sector's box, in NM */
function farthestCornerNm(area: AirspaceArea, center: GeoPoint): number {
    let farthest = 0;
    for (let i = 0; i < area.sectors.length; i++) {
        const facility = area.sectors[i].facility;
        const top = facility.topLeft.lat;
        const bottom = facility.bottomRight.lat;
        const left = facility.topLeft.long;
        const right = facility.bottomRight.long;
        farthest = Math.max(farthest, center.distance(top, left), center.distance(top, right), center.distance(bottom, left), center.distance(bottom, right));
    }
    return UnitType.GA_RADIAN.convertTo(farthest, UnitType.NMILE);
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

/** #583: the time of one frame that the boundaries of an answer may take, in ms, as in the SDK's NearestLodBoundarySearchSession */
const FRAME_BUDGET_MS = 0.5;

/**
 * #583: the boundaries of the facilities of an answer that `keep` accepts, in the answer's order, from the SDK's LOD
 * boundary cache, which the KLN 89's SUA list and NAV 4 share. The SDK's NearestLodBoundarySearchSession builds the LOD
 * boundary of every facility of an answer, which with the sim's LODs takes about 1 ms for a Class E of 6200 vectors that
 * the alert drops (the benchmark of session 17, task 17, 2026-12-10): a facility that keep drops is never built here. Each kept
 * boundary takes three tasks of the frame budget, its LOD boundary, its area key (cachedAreaKey) and its rings
 * (BoundaryUtils.rings), so that the alert's check after the answer finds them built and costs a fraction of what
 * building them would (two toFixed per vector for the key). The promise resolves in the frame after the last task,
 * so that the check does not run in the frame of a task; that is at most a frame later than the SDK's session. A task
 * that throws aborts the queue and rejects the promise: in a later frame it runs inside requestAnimationFrame, where
 * its error would otherwise reach no one and the promise would never settle, leaving the search waiting for good.
 */
function buildBoundaries(facilities: readonly BoundaryFacility[], keep: (facility: BoundaryFacility) => boolean): Promise<LodBoundary[]> {
    const cache = DefaultLodBoundaryCache.getCache();
    const boundaries: LodBoundary[] = [];
    const tasks: (() => void)[] = [];
    for (let i = 0; i < facilities.length; i++) {
        const facility = facilities[i];
        if (!keep(facility)) {
            continue;
        }
        const index = boundaries.length;
        boundaries.push(undefined as unknown as LodBoundary);
        tasks.push(
            () => {
                boundaries[index] = cache.get(facility);
            },
            //The cache answers by id, so its boundary may hold an earlier facility object of the same id: the key is the one
            //of the facility that the grouping reads
            () => cachedAreaKey(boundaries[index].facility),
            () => BoundaryUtils.rings(boundaries[index]),
        );
    }
    return new Promise<LodBoundary[]>((resolve, reject) => {
        const guarded = tasks.map(task => () => {
            try {
                task();
            } catch (error) {
                queue.abort();
                reject(error);
            }
        });
        const queue = new ThrottledTaskQueueProcess(new ArrayTaskQueue(guarded), {
            onStarted: () => undefined,
            canContinue: (_frames: number, _dispatched: number, elapsedMs: number) => elapsedMs < FRAME_BUDGET_MS,
            onPaused: () => undefined,
            onFinished: () => {
                nextFrame().then(() => resolve(boundaries));
            },
            onAborted: () => undefined,
        });
        queue.start();
    });
}

/** #583: resolves in the next frame */
function nextFrame(): Promise<void> {
    return new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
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
 * alert's circle (#570) holds only the sectors near the aircraft. Of the issue's ways, the alert takes a second search
 * around each cylinder area its circle finds, on a session of its own, kept while the circle holds the area: the
 * area's ceiling and whether the aircraft is inside or above it then do not depend on where in the area the aircraft
 * is. Keeping the sectors of the areas once seen was not taken: an aircraft that starts in a low sector never sees the
 * high one. The search grows its circle as the alert's own does (#583), by STEP_RADIUS_NM per search from that much,
 * one search per calculation tick in which no search of the alert waits for its answer (the circle's goes first), and
 * a failed one is reported through the tick and searched again in the next tick, as a failed search of the circle is
 * (#584); it asks only for the classes the area's
 * sectors may be filed under (Class B, Class C, or Class A to E for a TMA or CTA), so that every answer of the sim is
 * a narrow ring of one class or few. It stops once its circle holds SECTOR_JOIN_DISTANCE_NM around every sector found,
 * and searches again only when a sector joins. A cylinder area is judged, and its messages posted, only once its search
 * is done, so that no message names the ceiling of a part of the area; until then its open messages stay as they are.
 * A Class B or C area in the US is done after a few searches, a large TMA after ten or more. Its cost: in the sim, the
 * last 5 NM ring of a 40 NM circle holds about a quarter of the circle's answer, at most 1.5 MB (some 18 ms of stall on
 * the maintainer's PC) around London by the measurement of the session 17 design (section 13, whose wide filter also
 * holds the restrictive types), and far less for Class B or C alone; in the alert's
 * check, for each cylinder area one grouping of its boundaries with all those its search found (each a cylinder
 * boundary of the area's classes, its neighbors' too) and the corners of its sectors' boxes: 0.8 ms in Node for five
 * areas with 250 boundaries each (a throwaway benchmark, 2026-12-10), which the check runs after every search.
 */
export class AirspaceAlert implements CalcTickable {
    private enabled: UserSetting<boolean>;
    private altBuffer: UserSetting<number>;

    private airspaceSession: NearestBoundarySearchSession | undefined;

    private isSearching: boolean = false;
    private readonly searchCenter = new GeoPoint(0, 0);
    //#583: the previous search of the session, from which the next one's circle grows; 0 before the session's first
    private lastRadiusNm: number = 0;
    //The moment the circle of the last search was built for: its position, track and groundspeed. #574: the alert is
    //decided against it, at the circle's answer and at every area search's until the next circle
    private readonly lastSearchPosition = new GeoPoint(0, 0);
    private lastSearchTrackTrue: number = 0;
    private lastSearchGroundspeedKt: number = 0;
    //The wait between two searches: STEP_PERIOD_MS while the circle grows, ALERT_TICK_TIME once it is full. The first
    //tick searches
    private searchPeriodMs: number = 0;

    private readonly nearAirspaces = new AirspaceAreas(); //All boundaries near the plane, grouped into areas: copies (#410) and the sectors of a Class B or C (#523)

    //#573: the search for the rest of each cylinder area the circle holds, by the area's key, and its session
    private areaSession: NearestBoundarySearchSession | undefined;
    private readonly areaSearches = new Map<string, AreaSearch>();
    private isAreaSearching: boolean = false;
    //The area search the session's last circle was for, and that circle's radius: a search for another area starts again
    //at STEP_RADIUS_NM, so that its first answer is small too (#583)
    private sessionSearch: AreaSearch | null = null;
    private sessionRadiusNm: number = 0;
    //The cylinder boundaries the session's last answer holds, by id; it drops the others before they are built (#583). The
    //session reports only what changed since its previous answer, so a boundary that an earlier search, for another area
    //or for this one before it left the circle, has found and that is still in the circle is not reported again
    private readonly sessionHeld = new Map<number, LodBoundary>();
    //The areas the user is warned of and the areas we are inside, each with its message, live on navState, reset at power-on (#412)

    private tickTimer: number = 0;

    constructor(settings: UserSettingManager<CoreUserSettingsTypes>, private readonly gps: GPS, private readonly airdata: Airdata, private readonly navState: NavState,
                private readonly messageHandler: MessageHandler, private readonly facilityLoader: FacilityClient,
                private readonly texts: AirspaceAlertTexts) {
        this.enabled = settings.getSetting("airspaceAlertEnabled");
        this.altBuffer = settings.getSetting("airspaceAlertBuffer");
    }

    public async init() {
        //#583: the facility sessions themselves, whose answers buildBoundaries builds into boundaries
        this.airspaceSession = await this.facilityLoader.startNearestSearchSessionWithIcaoStructs(FacilitySearchType.Boundary) as NearestBoundarySearchSession;
        this.airspaceSession.setBoundaryFilter(SUA_SEARCH_FILTER);

        this.areaSession = await this.facilityLoader.startNearestSearchSessionWithIcaoStructs(FacilitySearchType.Boundary) as NearestBoundarySearchSession;
    }

    /** Returns the promise of an area search it starts, so that the tick controller reports its failure */
    public tick(): Promise<void> | undefined {
        this.tickTimer += TICK_TIME_CALC;

        const inhibited = this.isInhibited();
        if (inhibited) {
            //#412: the open messages go with their areas, and the first check after the alert is back posts them anew
            this.clearMessages();
        } else {
            this.endMessagesByPosition();
        }
        //#573: one search at a time, the circle's or an area's, so that never two answers of the sim come at once; the
        //circle's goes first
        if (!this.gps.isValid() || inhibited || this.isSearching || this.isAreaSearching) {
            return undefined;
        }
        //we run this one only every 10 seconds, because it is very expensive; every 2 s while the circle grows (#583)
        if (this.tickTimer >= this.searchPeriodMs && this.airspaceSession) {
            this.tickTimer = 0;
            //#584: returned, so that the tick controller reports a failed search
            return this.refreshAirspaceList();
        }
        const next = this.areaSession ? this.nextAreaSearch() : null;
        return next === null ? undefined : this.searchArea(next);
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
        this.isSearching = true;
        let airspaces;
        let added;
        try {
            airspaces = await this.airspaceSession!.searchNearest(this.searchCenter.lat, this.searchCenter.lon, UnitType.METER.convertFrom(circle.radiusNm, UnitType.NMILE), ALERT_SEARCH_CAP);
            //Only a boundary with a type counts (#582); the others are not built (#583), and their removal is a no-op
            added = await buildBoundaries(airspaces.added, facility => suaTypeOf(facility) !== null);
        } catch (error) {
            //#584: the next tick searches the same circle again, and the tick controller reports the error
            this.tickTimer = this.searchPeriodMs;
            throw error;
        } finally {
            this.isSearching = false;
        }
        //#584: only an answered search takes its step, and its circle's moment is the one the alert is decided on (#574)
        this.lastRadiusNm = circle.radiusNm;
        this.lastSearchPosition.set(circle.lat, circle.lon);
        this.lastSearchTrackTrue = circle.trackTrue;
        this.lastSearchGroundspeedKt = circle.groundspeedKt;
        this.searchPeriodMs = circle.full ? ALERT_TICK_TIME : STEP_PERIOD_MS;
        for (const airspace of added) {
            this.nearAirspaces.add(airspace);
        }
        for (const id of airspaces.removed) {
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

    /** #573: the first area search, in the order the areas were found, whose circle has not reached its target yet */
    private nextAreaSearch(): AreaSearch | null {
        for (const search of this.areaSearches.values()) {
            if (search.searchedNm < search.targetNm) {
                return search;
            }
        }
        return null;
    }

    /** #573: one step of an area search, then a check of the areas with what it found */
    private async searchArea(search: AreaSearch): Promise<void> {
        const session = this.areaSession!;
        if (this.sessionSearch !== search) {
            this.sessionSearch = search;
            this.sessionRadiusNm = 0;
            session.setBoundaryFilter(search.mask);
        }
        const radiusNm = Math.min(this.sessionRadiusNm + STEP_RADIUS_NM, search.targetNm);
        this.isAreaSearching = true;
        let result;
        let added;
        try {
            result = await session.searchNearest(search.center.lat, search.center.lon, UnitType.METER.convertFrom(radiusNm, UnitType.NMILE), ALERT_SEARCH_CAP);
            //Only a cylinder boundary can be a sector of the area; the others are not built (#583)
            added = await buildBoundaries(result.added, isCylinderFacility);
        } finally {
            this.isAreaSearching = false;
        }
        //A failed search has thrown above: the next tick searches the same circle again
        this.sessionRadiusNm = radiusNm;
        for (const id of result.removed) {
            this.sessionHeld.delete(id);
        }
        for (const boundary of added) {
            this.sessionHeld.set(boundary.facility.id, boundary);
        }
        if (this.areaSearches.get(search.key) !== search) {
            return; //The circle no longer holds the area
        }
        //Every cylinder boundary the circle of this search holds. A boundary that left an earlier circle of the search is
        //still a sector of the area and stays in found
        for (const boundary of this.sessionHeld.values()) {
            search.found.set(boundary.facility.id, boundary);
        }
        search.searchedNm = Math.max(search.searchedNm, radiusNm);
        await this.checkNearAirspaces();
    }

    /**
     * #573: the area as the alert judges it: a cylinder area with every sector its area search found, which joins the
     * area's boundaries by the grouping's rules; any other area as it is. Starts the area search of a cylinder area the
     * circle has just found, and sets the target of its search
     * @param area The area of the alert's circle
     * @param boundaries Every boundary of the alert's circle that belongs to the area, every copy included
     * @param held The ids of every boundary of the alert's circle
     */
    private wholeArea(area: AirspaceArea, boundaries: LodBoundary[], held: Set<number>): AirspaceArea {
        const type = suaTypeOfArea(area);
        if (!isCylinderType(type)) {
            return area;
        }
        let search = this.areaSearches.get(area.key);
        if (search === undefined) {
            search = {
                key: area.key, mask: areaSearchMask(type), center: boxCenter(area.sectors[0].facility, new GeoPoint(0, 0)),
                targetNm: 0, searchedNm: 0, found: new Map(),
            };
            this.areaSearches.set(area.key, search);
        }
        let whole = area;
        if (search.found.size > 0) {
            const joined = boundaries.slice();
            for (const boundary of search.found.values()) {
                if (!held.has(boundary.facility.id)) {
                    joined.push(boundary);
                }
            }
            const areaOf: AirspaceArea[] = [];
            groupAirspaceAreas(joined, areaOf, SUA_SECTOR_KEY);
            //The area's boundaries are one area of the joined ones, which keeps the key, the name and the type of the circle's
            whole = {key: area.key, name: area.name, type: area.type, sectors: areaOf[0].sectors};
        }
        search.targetNm = farthestCornerNm(whole, search.center) + SECTOR_JOIN_DISTANCE_NM + AREA_SEARCH_MARGIN_NM;
        return whole;
    }

    /** #573: whether the area search of a cylinder area has reached its target; any other area needs none */
    private isWhole(area: AirspaceArea): boolean {
        const search = this.areaSearches.get(area.key);
        return search === undefined || search.searchedNm >= search.targetNm;
    }

    /**
     * Judges the areas the circle holds. #574: the sim answers a search some time after its circle was built, and the
     * circle covers the projection of that moment, not the aircraft's present one: a turn meanwhile can swing the present
     * projection onto an area the circle does not hold, and off one it holds. So the alert (the next 10 minutes and 2 NM)
     * is decided against the moment of the last circle search, also when an area search's answer runs the check. The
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

        const boundaries = this.nearAirspaces.copies();
        const areaOf: AirspaceArea[] = [];
        const circleAreas = groupAirspaceAreas(boundaries, areaOf, SUA_SECTOR_KEY);
        const boundariesOf = new Map<AirspaceArea, LodBoundary[]>();
        const held = new Set<number>();
        for (let i = 0; i < boundaries.length; i++) {
            held.add(boundaries[i].facility.id);
            const list = boundariesOf.get(areaOf[i]);
            if (list === undefined) {
                boundariesOf.set(areaOf[i], [boundaries[i]]);
            } else {
                list.push(boundaries[i]);
            }
        }
        const keys = new Set<string>();
        for (const area of circleAreas) {
            keys.add(area.key);
        }
        //#573: a cylinder area with all its sectors; the searches of the areas the circle no longer holds end
        const areas = circleAreas.map(area => this.wholeArea(area, boundariesOf.get(area)!, held));
        for (const [key, search] of this.areaSearches) {
            if (!keys.has(key)) {
                this.areaSearches.delete(key);
                if (this.sessionSearch === search) {
                    this.sessionSearch = null;
                }
            }
        }

        await nextFrame();
        if (this.isInhibited()) {
            //#585: the alert was switched off or an approach mode began while the search waited for its answer. The tick
            //has ended the open messages or ends them next, and the first check after the alert is back posts them anew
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

        for (const area of areas) {
            const key = area.key;
            //#523: an open message tests the area as it is now, with the sectors that joined the search since it was posted
            warned.get(key)?.setArea(area);
            entered.get(key)?.setArea(area);
            if (!this.isWhole(area)) {
                //#573: judged once its area search is done; its open messages stay until then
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
