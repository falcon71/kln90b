import {CalcTickable, TICK_TIME_CALC} from "@klncore/TickController";
import {
    BitFlags,
    BoundaryAltitudeType,
    BoundaryType,
    DefaultLodBoundaryCache,
    FacilityClient,
    FacilitySearchType,
    GeoPoint,
    NearestBoundarySearchSession,
    NearestLodBoundarySearchSession,
    UnitType,
    UserSetting,
} from "@microsoft/msfs-sdk";
import {KLN90BUserSettings} from "../../settings/KLN90BUserSettings";
import {Sensors} from "../../Sensors";
import {MessageHandler} from "@klncore/data/MessageHandler";
import {AirspaceAlertMessage, InsideAirspaceMessage} from "../StatusMessages";
import {AirspaceArea, AirspaceAreas, distanceToAreaNm, intersectsArea, isInsideArea} from "@klncore/data/navdata/AirspaceAreas";
import {isEnRouteBlock} from "@klncore/data/navdata/TerminalAirspace";
import {Feet} from "@klncore/data/Units";
import {NavMode, NavPageState} from "../VolatileMemory";

const ALERT_TICK_TIME = 10000;

/** 3-40, B-1: the alert is also given when the aircraft is this close to the area, in NM */
const ALERT_DISTANCE_NM = 2;

/** The cap of the alert's search. The sim fills a capped search in no order of distance, so the circle is small and the cap far above what it holds (#570) */
export const ALERT_SEARCH_CAP = 5000;

/**
 * The circle the alert searches (3-40: the next 10 minutes and 2 NM). Writes its center, halfway along the track of the
 * next 10 minutes (groundspeed / 6 NM long), into out and returns its radius in NM: half that distance, plus the 2 NM,
 * plus the distance flown until the next search, never below 5 NM. An area outside it can be neither warned of nor
 * entered before the next search (#570).
 */
export function alertSearchCircle(lat: number, lon: number, trackTrue: number, groundspeedKt: number, out: GeoPoint): number {
    const tenMinNm = groundspeedKt / 6;
    out.set(lat, lon);
    out.offset(trackTrue, UnitType.NMILE.convertTo(tenMinNm / 2, UnitType.GA_RADIAN), out);
    return Math.max(5, tenMinNm / 2 + ALERT_DISTANCE_NM + groundspeedKt * ALERT_TICK_TIME / 3600000);
}

export const SPECIAL_USE_AIRSPACE_FILTER: number = BitFlags.union(
    BitFlags.createFlag(BoundaryType.ClassB),
    BitFlags.createFlag(BoundaryType.ClassC),
    BitFlags.createFlag(BoundaryType.Alert),
    BitFlags.createFlag(BoundaryType.Danger),
    BitFlags.createFlag(BoundaryType.MOA),
    BitFlags.createFlag(BoundaryType.Prohibited),
    BitFlags.createFlag(BoundaryType.Restricted),
    BitFlags.createFlag(BoundaryType.Training),
    BitFlags.createFlag(BoundaryType.Warning),
    //TODO are missing CTA, TMA and caut
);

/**
 * 3-39
 */
export class AirspaceAlert implements CalcTickable {
    private enabled: UserSetting<boolean>;
    private altBuffer: UserSetting<number>;

    private airspaceSession: NearestLodBoundarySearchSession | undefined;

    private isSearching: boolean = false;
    private readonly searchCenter = new GeoPoint(0, 0);

    private readonly nearAirspaces = new AirspaceAreas(); //All boundaries near the plane, grouped into areas: copies (#410) and the sectors of a Class B or C (#523)
    //The areas the user is warned of and the areas we are inside, each with its message, live on navState, reset at power-on (#412)

    private tickTimer: number = 0;

    constructor(userSettings: KLN90BUserSettings, private sensors: Sensors, private messageHandler: MessageHandler, private readonly facilityLoader: FacilityClient, private readonly navState: NavPageState) {
        this.enabled = userSettings.getSetting("airspaceAlertEnabled");
        this.altBuffer = userSettings.getSetting("airspaceAlertBuffer");
    }

    public async init() {
        const session = await this.facilityLoader.startNearestSearchSessionWithIcaoStructs(FacilitySearchType.Boundary) as NearestBoundarySearchSession;


        this.airspaceSession = new NearestLodBoundarySearchSession(DefaultLodBoundaryCache.getCache(), session, 0.5);
        this.airspaceSession.setFilter(
            SPECIAL_USE_AIRSPACE_FILTER,
        );
    }

    public tick(): void {
        this.tickTimer += TICK_TIME_CALC;

        //3-41 Inhibited during approach
        const isApproachmode = this.navState.navmode === NavMode.ARM_LEG || this.navState.navmode === NavMode.ARM_OBS || this.navState.navmode === NavMode.APR_LEG;
        if (!this.enabled.get() || isApproachmode) {
            //#412: the open messages go with their areas, and the first check after the alert is back posts them anew
            this.clearMessages();
        } else {
            this.endMessagesByPosition();
        }
        //we run this one only every 10 seconds, because it is very expensive
        if (this.tickTimer < ALERT_TICK_TIME || !this.sensors.in.gps.isValid() || !this.enabled.get() || this.isSearching || !this.airspaceSession || isApproachmode) {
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
        const coords = this.sensors.in.gps.coords;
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
        const gps = this.sensors.in.gps;
        const radiusNm = alertSearchCircle(gps.coords.lat, gps.coords.lon, gps.trackTrue, gps.groundspeed, this.searchCenter);
        const airspaces = await this.airspaceSession!.searchNearest(this.searchCenter.lat, this.searchCenter.lon, UnitType.METER.convertFrom(radiusNm, UnitType.NMILE), ALERT_SEARCH_CAP);
        for (const airspace of airspaces.added) {
            if (isEnRouteBlock(airspace.facility)) { //#571: Europe's en-route Class C blocks are no special use airspace (3-39)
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

    private checkNearAirspaces() {
        const posIn10Min = this.sensors.in.gps.coords.offset(this.sensors.in.gps.trackTrue, UnitType.NMILE.convertTo(this.sensors.in.gps.groundspeed / 6, UnitType.GA_RADIAN), new GeoPoint(0, 0));
        const indicatedAlt = this.sensors.in.airdata.getIndicatedAlt();

        const areas = this.nearAirspaces.groupedAreas();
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
            const isInside = isVerticallyInside && isInsideArea(area, this.sensors.in.gps.coords.lat, this.sensors.in.gps.coords.lon);
            //console.log("checking airspace inside", airspace, isVerticallyInside, isInside);
            if (isInside) {
                //#412: entering ends the alert of the area (AVsoftech trainer, 2026-10-22), so leaving it within 2 NM alerts again
                this.removeWarned(key);
                //#412: a message that the live position has dropped since it was posted is posted anew
                if (!entered.get(key)?.isConditionValid()) {
                    const message = new InsideAirspaceMessage(["INSIDE SPC USE AIRSPACE", ...this.formatAirspaceAlertMessage(area)], area, key);
                    entered.get(key)?.end();
                    entered.set(key, message);
                    this.messageHandler.addMessage(message);
                }

            } else {
                this.removeEntered(key);


                //3-40, B-1: the alert comes when the track of the next 10 minutes meets the area, or when the area is within 2 NM
                const warn = isVerticallyInside && (
                    intersectsArea(area, this.sensors.in.gps.coords.lat, this.sensors.in.gps.coords.lon, posIn10Min.lat, posIn10Min.lon)
                    || distanceToAreaNm(area, this.sensors.in.gps.coords.lat, this.sensors.in.gps.coords.lon) <= ALERT_DISTANCE_NM
                );
                //console.log("checking airspace warning", airspace, isVerticallyInside, warn);

                if (warn) {
                    //#412: a message that the live position has dropped since it was posted is posted anew
                    if (!warned.get(key)?.isConditionValid()) {
                        const message = new AirspaceAlertMessage(["AIRSPACE ALERT:", ...this.formatAirspaceAlertMessage(area)], area, key);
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
            return true; //3-40: NOTE: If there is no altitude input to the KLN 90B, all altitudes will be regarded as being within the boundary of the SUA area
        }

        if (isCylinderType(area.type)) {
            //3-40, #352, #523: the whole area is one cylinder below the highest ceiling of its sectors
            const ceilingFt = highestCeilingFt(area);
            return ceilingFt === null || indicatedAltitude <= ceilingFt + this.altBuffer.get();
        }

        //Any other type is a single group of copies, so it has one sector
        const airspace = area.sectors[0].facility;

        //3-39 MSL is checked. AGL means is treated as GND to unlimited
        if (airspace.minAltType === BoundaryAltitudeType.MSL && indicatedAltitude < UnitType.METER.convertTo(airspace.minAlt, UnitType.FOOT) - this.altBuffer.get()) {
            return false;
        }

        // noinspection RedundantIfStatementJS
        if (airspace.maxAltType === BoundaryAltitudeType.MSL && indicatedAltitude > UnitType.METER.convertTo(airspace.maxAlt, UnitType.FOOT) + this.altBuffer.get()) {
            return false;
        }

        return true;
    }

    private formatAirspaceAlertMessage(area: AirspaceArea): string[] {
        const type = formatAirspaceTypeName(area.type);
        const maxStringlength = 22 - type.length; //Messages are intended
        const name = area.name.substring(0, maxStringlength - 1).padEnd(maxStringlength) + type;

        let lowLimit: number | null;
        let highLimit: number | null;
        if (isCylinderType(area.type)) {
            //#352, figure 3-126: a cylinder shows its upper limit only; #523: the highest one of its sectors
            const ceilingFt = highestCeilingFt(area);
            lowLimit = null;
            highLimit = ceilingFt === null ? null : Math.round(ceilingFt);
        } else {
            const airspace = area.sectors[0].facility;
            lowLimit = airspace.minAltType === BoundaryAltitudeType.MSL ? Math.round(UnitType.METER.convertTo(airspace.minAlt, UnitType.FOOT)) : null;
            highLimit = airspace.maxAltType === BoundaryAltitudeType.MSL ? Math.round(UnitType.METER.convertTo(airspace.maxAlt, UnitType.FOOT)) : null;
        }

        let altString = "";
        if (lowLimit !== null && highLimit !== null) {
            altString = `${lowLimit.toString()}ft to ${highLimit.toString()}ft`;
        } else if (lowLimit !== null) {
            altString = `ABOVE ${lowLimit.toString()}ft`;
        } else if (highLimit !== null) {
            altString = `BELOW ${highLimit.toString()}ft`;
        }

        return altString === "" ? [name] : [name, altString];
    }

}

/**
 * 3-40: Class B and C are stored by their outer lateral boundary as a cylinder, so every altitude below the upper
 * limit counts as inside (#352)
 */
function isCylinderType(type: BoundaryType): boolean {
    return type === BoundaryType.ClassB || type === BoundaryType.ClassC;
}

/**
 * The highest ceiling of the sectors of an area in feet, or null if any sector's ceiling is not MSL (a ceiling above
 * ground is treated as unlimited, 3-39)
 */
function highestCeilingFt(area: AirspaceArea): Feet | null {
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

export function formatAirspaceTypeName(type: BoundaryType): string {
    switch (type) {
        case BoundaryType.ClassB:
            return "CL B";
        case BoundaryType.ClassC:
            return "CL C";
        case BoundaryType.Alert:
            return "ALRT";
        case BoundaryType.Danger:
            return "DNGR";
        case BoundaryType.MOA:
            return "MOA";
        case BoundaryType.Prohibited:
            return "PROH";
        case BoundaryType.Restricted:
            return "REST";
        case BoundaryType.Training:
            return "TRNG";
        case BoundaryType.Warning:
            return "WARN";
        default:
            return "";
    }
}