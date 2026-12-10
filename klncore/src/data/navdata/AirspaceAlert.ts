import {CalcTickable, TICK_TIME_CALC} from "../../TickController";
import {
    BoundaryAltitudeType,
    BoundaryFacility,
    DefaultLodBoundaryCache,
    FacilityClient,
    FacilitySearchType,
    GeoPoint,
    NearestBoundarySearchSession,
    NearestLodBoundarySearchSession,
    UnitType,
    UserSetting,
    UserSettingManager,
} from "@microsoft/msfs-sdk";
import {CoreUserSettingsTypes} from "../../settings/CoreUserSettings";
import {GPS} from "../../gps/Gps";
import {Airdata} from "../../inputs/Airdata";
import {Message, MessageHandler} from "../MessageHandler";
import {AirspaceArea, AirspaceAreas, distanceToAreaNm, intersectsArea, isInsideArea, SectorKey} from "./AirspaceAreas";
import {Feet} from "../Units";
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

/** What differs between the units in the alert's rules */
export interface AirspaceAlertOptions {
    /** The boundary types the search asks for, as a BitFlags mask */
    filter: number;
    /** Whether a boundary the search found counts at all (#571) */
    accepts(facility: BoundaryFacility): boolean;
    /** How the sectors of one area are grouped (#523) */
    sectorKey: SectorKey;
    /** Whether the area is one cylinder below its highest ceiling (KLN 90B 3-40, #352) */
    isCylinder(area: AirspaceArea): boolean;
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

    constructor(public message: string[], private _area: AirspaceArea, public readonly key: string) {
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

    constructor(public message: string[], private _area: AirspaceArea, public readonly key: string) {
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
 * KLN 90B 3-39
 */
export class AirspaceAlert implements CalcTickable {
    private enabled: UserSetting<boolean>;
    private altBuffer: UserSetting<number>;

    private airspaceSession: NearestLodBoundarySearchSession | undefined;

    private isSearching: boolean = false;
    private readonly searchCenter = new GeoPoint(0, 0);
    //#583: the previous search of the session, from which the next one's circle grows; 0 before the session's first
    private lastRadiusNm: number = 0;
    private readonly lastSearchPosition = new GeoPoint(0, 0);
    //The wait between two searches: STEP_PERIOD_MS while the circle grows, ALERT_TICK_TIME once it is full. The first
    //tick searches
    private searchPeriodMs: number = 0;

    private readonly nearAirspaces = new AirspaceAreas(); //All boundaries near the plane, grouped into areas: copies (#410) and the sectors of a Class B or C (#523)
    //The areas the user is warned of and the areas we are inside, each with its message, live on navState, reset at power-on (#412)

    private tickTimer: number = 0;

    constructor(settings: UserSettingManager<CoreUserSettingsTypes>, private readonly gps: GPS, private readonly airdata: Airdata, private readonly navState: NavState,
                private readonly messageHandler: MessageHandler, private readonly facilityLoader: FacilityClient,
                private readonly texts: AirspaceAlertTexts, private readonly options: AirspaceAlertOptions) {
        this.enabled = settings.getSetting("airspaceAlertEnabled");
        this.altBuffer = settings.getSetting("airspaceAlertBuffer");
    }

    public async init() {
        const session = await this.facilityLoader.startNearestSearchSessionWithIcaoStructs(FacilitySearchType.Boundary) as NearestBoundarySearchSession;


        this.airspaceSession = new NearestLodBoundarySearchSession(DefaultLodBoundaryCache.getCache(), session, 0.5);
        this.airspaceSession.setFilter(this.options.filter);
    }

    public tick(): void {
        this.tickTimer += TICK_TIME_CALC;

        //KLN 90B 3-41 Inhibited during approach
        const isApproachmode = this.navState.navmode === NavMode.ARM_LEG || this.navState.navmode === NavMode.ARM_OBS || this.navState.navmode === NavMode.APR_LEG;
        if (!this.enabled.get() || isApproachmode) {
            //#412: the open messages go with their areas, and the first check after the alert is back posts them anew
            this.clearMessages();
        } else {
            this.endMessagesByPosition();
        }
        //we run this one only every 10 seconds, because it is very expensive; every 2 s while the circle grows (#583)
        if (this.tickTimer < this.searchPeriodMs || !this.gps.isValid() || !this.enabled.get() || this.isSearching || !this.airspaceSession || isApproachmode) {
            return;
        }

        this.tickTimer = 0;
        this.refreshAirspaceList();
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
        this.isSearching = true;
        const radiusNm = this.nextSearchCircle();
        const airspaces = await this.airspaceSession!.searchNearest(this.searchCenter.lat, this.searchCenter.lon, UnitType.METER.convertFrom(radiusNm, UnitType.NMILE), ALERT_SEARCH_CAP);
        for (const airspace of airspaces.added) {
            if (!this.options.accepts(airspace.facility)) {
                continue;
            }
            this.nearAirspaces.add(airspace);
        }
        for (const id of airspaces.removed) {
            this.nearAirspaces.remove(id);
        }
        this.isSearching = false;

        this.checkNearAirspaces();
    }

    /**
     * #583: the circle of the next search, in searchCenter, and its radius. It grows by STEP_RADIUS_NM per search up to
     * the full circle of alertSearchCircle (KLN 90B 3-40), from 0 at the session's first search and after a move of more
     * than JUMP_NM since the last one. This bounds every answer of the sim, also after a power-on far from the last
     * search, after the alert was off during a flight and after a sudden rise of the groundspeed. The alert decides on
     * what has been found so far.
     */
    private nextSearchCircle(): number {
        const coords = this.gps.coords;
        const movedNm = UnitType.GA_RADIAN.convertTo(this.lastSearchPosition.distance(coords.lat, coords.lon), UnitType.NMILE);
        const previousNm = movedNm > JUMP_NM ? 0 : this.lastRadiusNm;
        const step = stepSearchCircle(coords.lat, coords.lon, this.gps.trackTrue, this.gps.groundspeed, previousNm + STEP_RADIUS_NM, this.searchCenter);
        this.lastRadiusNm = step.radiusNm;
        this.lastSearchPosition.set(coords.lat, coords.lon);
        this.searchPeriodMs = step.full ? ALERT_TICK_TIME : STEP_PERIOD_MS;
        return step.radiusNm;
    }

    private checkNearAirspaces() {
        const posIn10Min = this.gps.coords.offset(this.gps.trackTrue, UnitType.NMILE.convertTo(this.gps.groundspeed / 6, UnitType.GA_RADIAN), new GeoPoint(0, 0));
        const indicatedAlt = this.airdata.getIndicatedAlt();

        const areas = this.nearAirspaces.groupedAreas(this.options.sectorKey);
        const warned = this.navState.airspaceWarned;
        const entered = this.navState.airspaceEntered;

        //#412: an area that left the search entirely is neither warned of nor entered any more; its key would keep its
        //message valid for good
        const keys = new Set<string>();
        for (const area of areas) {
            keys.add(area.key);
        }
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

        for (const area of areas) {
            const key = area.key;
            //#523: an open message tests the area as it is now, with the sectors that joined the search since it was posted
            warned.get(key)?.setArea(area);
            entered.get(key)?.setArea(area);
            const isVerticallyInside = this.isVerticallyInsideArea(area, indicatedAlt);
            //#523: laterally, an area is inside, met or near when any of its sectors is
            const isInside = isVerticallyInside && isInsideArea(area, this.gps.coords.lat, this.gps.coords.lon);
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


                //KLN 90B 3-40, B-1: the alert comes when the track of the next 10 minutes meets the area, or when the area is within 2 NM
                const warn = isVerticallyInside && (
                    intersectsArea(area, this.gps.coords.lat, this.gps.coords.lon, posIn10Min.lat, posIn10Min.lon)
                    || distanceToAreaNm(area, this.gps.coords.lat, this.gps.coords.lon) <= ALERT_DISTANCE_NM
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

    private isVerticallyInsideArea(area: AirspaceArea, indicatedAltitude: Feet | null): boolean {
        if (indicatedAltitude === null) {
            return true; //KLN 90B 3-40: NOTE: If there is no altitude input to the KLN 90B, all altitudes will be regarded as being within the boundary of the SUA area
        }

        if (this.options.isCylinder(area)) {
            //KLN 90B 3-40, #352, #523: the whole area is one cylinder below the highest ceiling of its sectors
            const ceilingFt = highestCeilingFt(area);
            return ceilingFt === null || indicatedAltitude <= ceilingFt + this.altBuffer.get();
        }

        //Any other type is a single group of copies, so it has one sector
        const airspace = area.sectors[0].facility;

        //KLN 90B 3-39 MSL is checked. AGL means is treated as GND to unlimited
        if (airspace.minAltType === BoundaryAltitudeType.MSL && indicatedAltitude < UnitType.METER.convertTo(airspace.minAlt, UnitType.FOOT) - this.altBuffer.get()) {
            return false;
        }

        // noinspection RedundantIfStatementJS
        if (airspace.maxAltType === BoundaryAltitudeType.MSL && indicatedAltitude > UnitType.METER.convertTo(airspace.maxAlt, UnitType.FOOT) + this.altBuffer.get()) {
            return false;
        }

        return true;
    }

}

/**
 * The highest ceiling of the sectors of an area in feet, or null if any sector's ceiling is not MSL (a ceiling above
 * ground is treated as unlimited, KLN 90B 3-39)
 */
export function highestCeilingFt(area: AirspaceArea): Feet | null {
    let highest = -Infinity;
    for (let i = 0; i < area.sectors.length; i++) {
        const sector = area.sectors[i].facility;
        if (sector.maxAltType !== BoundaryAltitudeType.MSL) {
            return null;
        }
        highest = Math.max(highest, UnitType.METER.convertTo(sector.maxAlt, UnitType.FOOT));
    }
    return highest;
}
