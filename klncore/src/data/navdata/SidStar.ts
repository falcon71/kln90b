import {
    AirportFacility,
    ApproachProcedure,
    ApproachTransition,
    ApproachUtils,
    BitFlags,
    EnrouteTransition,
    Facility,
    FacilityClient,
    FacilityType,
    FixTypeFlags,
    FlightPlanLeg,
    GeoCircle,
    GeoPoint,
    ICAO,
    IntersectionFacility,
    IntersectionType,
    LatLonInterface,
    LegTurnDirection,
    LegType,
    MagVar,
    NavMath,
    Procedure,
    RnavTypeFlags,
    RunwayTransition,
    RunwayUtils,
    UnitType,
    VorFacility,
} from "@microsoft/msfs-sdk";
import {Flightplan, KLNFixType, KLNFlightplanLeg, KLNLegType, ProcedureInformation} from "../flightplan/Flightplan";
import {Degrees, NauticalMiles} from "../Units";
import {roundBearing} from "./Bearing";
import {KLNMagvar} from "./KLNMagvar";
import {padInt} from "../NumberFormat";
import {NavGps} from "./NavSensors";
import {NavState} from "../NavState";
import {buildIcaoWithAirport, isCodedTerminalIntersection} from "./IcaoBuilder";
import {ArcData, ArcPublishedStart} from "../flightplan/ArcData";
import {sameWaypoint, waypointKey} from "./WaypointIdentity";

/** #409 KLN 90B 6-22, figure 6-35: an entry of the APT 7 runway list */
export interface RunwayChoice {
    /** "RW14B" for parallels with the same legs, "RW14L" or "RW13" for a runway on its own */
    readonly name: string;
    /** The runway transitions of the entry in the navdata's order; the first one is loaded */
    readonly members: readonly RunwayTransition[];
}

/** The names a unit gives the converted procedures; they differ between the units, so the unit passes them in. */
export interface ProcedureNames {
    /** The header of an approach, the displayName of its legs */
    approachName(app: ApproachProcedure, airport: AirportFacility): string;

    /** The header of a SID or STAR, the displayName of its legs */
    procedureName(proc: Procedure, type: KLNLegType): string;
}

/**
 * #603: how far the waypoint in front of an arc may lie from the arc's circle to be its start fix. In the navdata a leg without
 * a fix, which the units drop, often leads from that waypoint to the arc (AIRAC 2607: more than 0.3 NM off in about half the
 * arcs of SIDs, most of those of STARs and a third of those of approaches, mostly 2 to 3 NM; few between 0.3 and 1 NM)
 */
const MAX_START_FIX_OFF_ARC: NauticalMiles = 0.3;

export class SidStar {



    public constructor(private readonly facilityLoader: FacilityClient, private readonly gps: NavGps, private readonly names: ProcedureNames) {
    }

    /**
     * Returns true, if the enroute segment of the flightplan contains legs from the procedure
     * @param fplLegs
     * @param procedureLegs
     */

    public static hasDuplicates(fplLegs: KLNFlightplanLeg[], procedureLegs: KLNFlightplanLeg[]): boolean {
        for (const fplLeg of fplLegs) {
            if (procedureLegs.some(leg => sameWaypoint(leg.wpt.icaoStruct, fplLeg.wpt.icaoStruct))) {
                return true;
            }
        }
        return false;
    }

    /**
     * KLN 90B 6-17. Scan was pulled from the Super NAV 5 page to recalculate the arc entry based on the current track
     */
    public static recalculateArcEntryData(leg: KLNFlightplanLeg, gps: NavGps): ArcData | null {
        const arcData = leg.arcData!;

        const track = gps.getTrackTrueRespectingGroundspeed();
        if (track === null) {
            return null;
        }

        const to = new GeoPoint(gps.coords.lat, gps.coords.lon);
        to.offset(track, UnitType.NMILE.convertTo(1000, UnitType.GA_RADIAN));

        const aircraftPath = new GeoCircle(new Float64Array(3), 0);
        aircraftPath.setAsGreatCircle(gps.coords, to);

        const intersections: Float64Array[] = [];

        arcData.circle.intersection(aircraftPath, intersections);

        const entryPoints = intersections.map(int => {
            const p = new GeoPoint(0, 0);
            return p.setFromCartesian(int);
            })
            .filter(p => Math.abs(NavMath.diffAngle(gps.coords.bearingTo(p), track)) <= 90) //We look at the intersections of two great circles. The closest intersection may actually be behind the plane
            .sort((a, b) => a.distance(gps.coords) - b.distance(gps.coords)) //Max two, we want the closest one in front of the plane
        ;

        //getPublishedArc reverses the circle of every arc that is not a left-hand one, which turns its radius into pi minus the radius
        const arcRadius = arcData.turnDirection == LegTurnDirection.Left ? arcData.circle.radius : Math.PI - arcData.circle.radius;

        for (const entryPoint of entryPoints) {
            const vorPoint = new GeoPoint(arcData.vor.lat, arcData.vor.lon);
            const radial = vorPoint.bearingTo(entryPoint);
            const dist = UnitType.GA_RADIAN.convertTo(arcRadius, UnitType.NMILE);

            let start;
            let end;

            if (arcData.turnDirection == LegTurnDirection.Left) {
                start = arcData.endRadial;
                end = arcData.beginRadial;
            } else {
                start = arcData.beginRadial;
                end = arcData.endRadial;
            }


            if (NavMath.bearingIsBetween(radial, start, end)) {
                //KLN 90B 6-17, the KLN 89 trainer, 2026-11-28: the new intercept is a terminal waypoint like the first one, of the same
                //airport, and in no database (#542). The airport is the procedure's: the published start fix can be an en-route
                //one, which has none (#603)
                const entryFacility = SidStar.buildArcEntryFacility(arcData.vor, leg.parentFacility!.icaoStruct.ident, entryPoint, radial, dist);

                return {
                    beginRadial: arcData.beginRadial,
                    beginPoint: arcData.beginPoint,
                    publishedStart: arcData.publishedStart,
                    entryFacility: entryFacility,
                    entryPoint: entryPoint,
                    movable: arcData.movable,
                    endRadial: arcData.endRadial,
                    endFacility: arcData.endFacility,
                    endPoint: arcData.endPoint,
                    turnDirection: arcData.turnDirection,
                    vor: arcData.vor,
                    circle: arcData.circle,
                    radius: arcData.radius,
                    entryTerminal: arcData.entryTerminal, //KLN 90B 6-17: the new intercept keeps the letter of the first one
                }
            }
        }

        return null;
    }

    public static isApproachRecognized(app: ApproachProcedure): boolean {
        //We don't filter based on RNP values. The real KLN lists all approaches at 2M2 and KMBT, even though they technically require an RNP of 0.3
        //ApproachUtils.isRnpAr works fine for the KMEM 18L approaches
        if (!SidStar.appHasNoRFLegs(app) || ApproachUtils.isRnpAr(app)) {
            return false;
        }

        switch (app.approachType) {
            case ApproachType.APPROACH_TYPE_RNAV:
                //Only if LNAV without VNAV is allowed
                return BitFlags.isAny(app.rnavTypeFlags, RnavTypeFlags.LNAV);
            case ApproachType.APPROACH_TYPE_GPS:
            case ApproachType.APPROACH_TYPE_VOR:
            case ApproachType.APPROACH_TYPE_NDB:
            case ApproachType.APPROACH_TYPE_VORDME:
            case ApproachType.APPROACH_TYPE_NDBDME:
                return true;
            default:
                return false;
        }
    }

    public static isProcedureRecognized(proc: Procedure, runwayTransition: RunwayTransition | null = null, enrouteTransition: EnrouteTransition | null = null): boolean {
        //The real device does not include RNAV procedures: https://www.euroga.org/forums/maintenance-avionics/5573-rnav-retrofit
        return SidStar.procHasNoRFLegs(proc) && SidStar.hasAtLeastOneRecognizedLeg(proc, runwayTransition, enrouteTransition) && !proc.rnpAr;
    }

    /**
     * KLN 90B 3-32, 6-18
     */
    public static getVorIfWithin30NMOfArc(navState: NavState, fpl0: Flightplan): VorFacility | null {
        const fplIdx = navState.activeWaypoint.getActiveFplIdx();
        if (fplIdx === -1) {
            return null;
        }


        const from = navState.activeWaypoint.getFromLeg();
        if (from?.path.isGreatCircle() === false) {
            //Currently on an arc. -1 must exist for this to happen
            const legs = fpl0.getLegs();
            return legs[fplIdx - 1].arcData!.vor;
        }


        const futureLegs = navState.activeWaypoint.getFutureLegs();
        let dist = navState.distToActive!;


        for (let i = 0; i < futureLegs.length; i++) {
            const next = futureLegs[i];
            if (i > 0) {
                const prev = futureLegs[i - 1];
                //The manual states, distance is to the arc, not the VOR:
                dist += UnitType.GA_RADIAN.convertTo(new GeoPoint(prev.wpt.lat, prev.wpt.lon).distance(next.wpt), UnitType.NMILE);
            }

            if (dist > 30) {
                return null;
            }

            if (next.arcData !== undefined) {
                return next.arcData.vor;
            }

        }

        return null;
    }

    /**
     * KLN 90B 6-6, 6-16, 6-17, the KLN 89 trainer, 2026-11-26 and 2026-11-28 (#542): the entry of a DME arc is a terminal
     * intersection of the procedure's airport: it is no user waypoint, no ident lookup finds it, and only MOVE? changes
     * it. The nearestVor* fields carry the arc VOR, radial and distance of the entry; the page shows the nearest VOR (#490).
     * @param radialTrue the true radial from the arc VOR
     * @param distNm the radius of the arc
     */
    private static buildArcEntryFacility(vor: VorFacility, airportIdent: string, point: LatLonInterface, radialTrue: Degrees, distNm: NauticalMiles): IntersectionFacility {
        const ident = SidStar.getArcEntryName(vor.icaoStruct.ident, SidStar.magneticRadial(radialTrue, vor), distNm);
        // noinspection JSDeprecatedSymbols
        return {
            icao: buildIcaoWithAirport('W', vor.icaoStruct.region, airportIdent.padEnd(4, " "), ident),
            icaoStruct: ICAO.value('W', vor.icaoStruct.region, airportIdent, ident),
            name: "",
            lat: point.lat,
            lon: point.lon,
            region: vor.icaoStruct.region,
            city: "",
            routes: [],
            nearestVorICAO: vor.icao,
            nearestVorICAOStruct: vor.icaoStruct,
            nearestVorType: vor.type,
            nearestVorFrequencyBCD16: vor.freqBCD16,
            nearestVorFrequencyMHz: vor.freqMHz,
            nearestVorTrueRadial: radialTrue,
            nearestVorMagneticRadial: SidStar.magneticRadial(radialTrue, vor),
            nearestVorDistance: UnitType.NMILE.convertTo(distNm, UnitType.METER), //the SDK's unit for this field
            type: IntersectionType.Unnamed,
        };
    }

    /**
     * KLN 90B 6-6: the name carries the magnetic radial from the arc VOR, with the VOR's own variation (#363)
     */
    private static magneticRadial(radial: Degrees, vor: VorFacility): Degrees {
        return MagVar.trueToMagnetic(radial, KLNMagvar.getReferenceMagvar(vor));
    }

    /**
     * KLN 90B 6-6, 6-16
     * @param navaid
     * @param radial the magnetic radial from the VOR
     * @param dist
     */
    private static getArcEntryName(navaid: String, radial: Degrees, dist: NauticalMiles): string {
        const rounded = Math.round(dist);
        if (rounded <= 26) {
            const ALPHABET = [' ', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z'];

            return `D${padInt(roundBearing(radial), 3)}${ALPHABET[rounded]}`;
        } else { // KLN 90B 6-6: beyond 26 NM the first two letters of the DME ident and the radial
            return `${navaid.substring(0, 2)}${padInt(roundBearing(radial), 3)}`;
        }

    }

    private static appHasNoRFLegs(app: ApproachProcedure): boolean {
        for (const transition of app.transitions) {
            if (transition.legs.some(leg => leg.type === LegType.RF)) {
                return false;
            }
        }

        return !app.finalLegs.concat(app.missedLegs).some(leg => leg.type === LegType.RF);
    }

    private static procHasNoRFLegs(proc: Procedure): boolean {
        for (const transition of proc.enRouteTransitions) {
            if (transition.legs.some(leg => leg.type === LegType.RF)) {
                return false;
            }
        }
        for (const transition of proc.runwayTransitions) {
            if (transition.legs.some(leg => leg.type === LegType.RF)) {
                return false;
            }
        }

        return !proc.commonLegs.some(leg => leg.type === LegType.RF);
    }


    /**
     * For example KGEG GEG7 only has CA and VM, which are not recognized by the KLN,
     * which would result in an empty procedure with no legs.
     * Another interesting example is KJFK JFK 5. Only RWY 31 has a leg to CRI, the others would be empty
     * @param proc
     * @param runwayTransition If given, then only this runwaytransition will be checked, otherwise all
     * @param enrouteTransition If given, then only this enrouteTransition will be checked, otherwise all
     * @private
     */
    private static hasAtLeastOneRecognizedLeg(proc: Procedure, runwayTransition: RunwayTransition | null = null, enrouteTransition: EnrouteTransition | null = null): boolean {
        if (enrouteTransition === null) {
            for (const transition of proc.enRouteTransitions) {
                if (transition.legs.some(leg => SidStar.isLegSupported(leg))) {
                    return true;
                }
            }
        } else if (enrouteTransition.legs.some(leg => SidStar.isLegSupported(leg))) {
            return true;
        }

        if (runwayTransition === null) {
            for (const transition of proc.runwayTransitions) {
                if (transition.legs.some(leg => SidStar.isLegSupported(leg))) {
                    return true;
                }
            }
        } else if (runwayTransition.legs.some(leg => SidStar.isLegSupported(leg))) {
            return true;
        }

        return proc.commonLegs.some(leg => SidStar.isLegSupported(leg));
    }

    private static isLegSupported(leg: FlightPlanLeg): boolean {
        return leg.fixIcaoStruct.ident.trim() !== "" &&
            leg.type != LegType.RF;
    }

    /**
     * Builds the list of legs.
     * Filters out duplicates and legs that are not supported by the KLN
     * Async, because we may need the facilities for DME arcs.
     * @param facility
     * @param app
     * @param iaf
     */

    public async getKLNApproachLegList(facility: AirportFacility, app: ApproachProcedure, iaf: ApproachTransition | null): Promise<KLNFlightplanLeg[]> {
        const legs: FlightPlanLeg[] = [];

        //#376: the legs belong to the facility the SDK caches, so the conversion works on copies
        if (iaf != null) {
            legs.push(...iaf.legs.map(leg => ({...leg})));
        }

        const missedLegs = app.missedLegs.map(leg => ({...leg}));

        //#220: the sim sets no MAHP flag; the hold that ends the missed approach is the MAHP (maintainer ruling)
        const lastMissedLeg = missedLegs.filter(leg => SidStar.isLegSupported(leg)).pop();
        if (lastMissedLeg !== undefined && [LegType.HA, LegType.HF, LegType.HM].includes(lastMissedLeg.type)) {
            lastMissedLeg.fixTypeFlags |= FixTypeFlags.MAHP;
        }

        legs.push(...app.finalLegs.map(leg => ({...leg})), ...missedLegs);

        const {legs: cleaned, askObsLegs, iafArcLegs} = this.filterOutDuplicates(legs.filter(leg => SidStar.isLegSupported(leg)));
        const approachName = this.names.approachName(app, facility);
        return await this.convertToKLN(facility, {
            displayName: approachName,
            procedureName: app.name,
            approachSuffix: app.approachSuffix,
            approachType: app.approachType,
            transition: iaf?.name,
            runwayNumber: app.runwayNumber,
            runwayDesignator: app.runwayDesignator,
        }, KLNLegType.APP, cleaned, askObsLegs, iafArcLegs);
    }

    /**
     * Filters out the legs the KLN does not list.
     * Returns the kept legs, the kept legs that ask for OBS because a hold or procedure turn at the same fix was
     * dropped after them (#219), and the kept arcs that swallowed an IAF on them (#382)
     */
    private filterOutDuplicates(legs: FlightPlanLeg[]): { legs: FlightPlanLeg[], askObsLegs: Set<FlightPlanLeg>, iafArcLegs: Set<FlightPlanLeg> } {
        const filtered: FlightPlanLeg[] = [];
        const askObsLegs = new Set<FlightPlanLeg>();
        const iafArcLegs = new Set<FlightPlanLeg>();
        //A dropped hold or procedure turn whose reminder the next leg to its fix keeps (#384)
        let obsAtNextKept: FlightPlanLeg | null = null;
        let iafAtNextArc = false; //an IAF dropped on an arc whose mark the next kept arc takes (#382)

        for (let i = 0; i < legs.length; i++) {
            const leg = legs[i];
            //#382 KLN 90B 6-16, 6-17: an IAF on an arc that goes on around the same navaid and radius is dropped like a step-down;
            //the arc stays one arc, and its entry carries the IAF
            const iafOnArc = i < legs.length - 1 && SidStar.isIafOnArc(leg, legs[i + 1]);
            if (!iafOnArc && (i === legs.length - 1 || BitFlags.isAny(leg.fixTypeFlags, BitFlags.union(FixTypeFlags.IAF, FixTypeFlags.FAF, FixTypeFlags.MAP, FixTypeFlags.MAHP)))) { //We always keep IAF, FAF, MAP!
                let modifiedLeg = leg;
                if (i > 0) {
                    modifiedLeg = this.addArcInfoIfPrevIsSame(legs[i - 1], leg);
                    this.keepObsOfArcInPlaceOf(leg, modifiedLeg, askObsLegs);
                }
                this.mergeAFsIfNecessary(modifiedLeg, legs, SidStar.indexOfKeptLeg(leg, modifiedLeg, i), filtered);
                obsAtNextKept = this.keepObsOfDroppedLeg(obsAtNextKept, leg, modifiedLeg, askObsLegs);
                iafAtNextArc = SidStar.keepIafOfDroppedArcLeg(iafAtNextArc, modifiedLeg, iafArcLegs);
                filtered.push(modifiedLeg);
            } else {
                const next = legs[i + 1];
                const bothAreAF = leg.type === LegType.AF && next.type === LegType.AF && SidStar.sameArc(leg, next); //The KLN does not support step down fixes. We merge multiple arcs of one navaid and radius (#131)

                const nextIsSameWpt = sameWaypoint(next.fixIcaoStruct, leg.fixIcaoStruct);
                const isAlreadyLastInList = filtered.length > 0 && sameWaypoint(filtered[filtered.length - 1].fixIcaoStruct, leg.fixIcaoStruct);
                if (!bothAreAF && !nextIsSameWpt && !isAlreadyLastInList) { //We prefer the following WPT, because those might be holds
                    let modifiedLeg = leg;
                    if (i > 0) {
                        modifiedLeg = this.addArcInfoIfPrevIsSame(legs[i - 1], leg);
                        this.keepObsOfArcInPlaceOf(leg, modifiedLeg, askObsLegs);
                    }
                    this.mergeAFsIfNecessary(modifiedLeg, legs, SidStar.indexOfKeptLeg(leg, modifiedLeg, i), filtered);
                    obsAtNextKept = this.keepObsOfDroppedLeg(obsAtNextKept, leg, modifiedLeg, askObsLegs);
                    iafAtNextArc = SidStar.keepIafOfDroppedArcLeg(iafAtNextArc, modifiedLeg, iafArcLegs);
                    filtered.push(modifiedLeg);
                } else if (iafOnArc) {
                    iafAtNextArc = true;
                } else if (isAlreadyLastInList && this.shouldAskObs(leg.type)) {
                    //#219 KLN 90B B-2, 6-10: the dropped hold or procedure turn leaves its OBS reminder on the kept leg, which
                    //keeps its own type (an arc stays an arc)
                    askObsLegs.add(filtered[filtered.length - 1]);
                } else if (nextIsSameWpt && this.shouldAskObs(leg.type)) {
                    //#384 KLN 90B B-2, 6-10: the hold is dropped for the next leg to the same fix, which is kept and takes the
                    //reminder
                    obsAtNextKept = leg;
                }
            }
        }

        return {legs: filtered, askObsLegs: askObsLegs, iafArcLegs: iafArcLegs};
    }

    /**
     * #382 KLN 90B 6-16, 6-17: an IAF on an arc that the next arc continues around the same navaid and radius. An arc fix that
     * is also a FAF, MAP or MAHP is kept as before (the real data has none).
     * @param leg
     * @param next the leg after it
     */
    private static isIafOnArc(leg: FlightPlanLeg, next: FlightPlanLeg): boolean {
        return leg.type === LegType.AF && next.type === LegType.AF && SidStar.sameArc(leg, next)
            && BitFlags.isAll(leg.fixTypeFlags, FixTypeFlags.IAF)
            && !BitFlags.isAny(leg.fixTypeFlags, BitFlags.union(FixTypeFlags.FAF, FixTypeFlags.MAP, FixTypeFlags.MAHP));
    }

    /**
     * #382 KLN 90B 6-16, 6-17: the next kept arc takes the IAF dropped on it, and its entry carries the mark
     * @param iafAtNextArc whether an IAF dropped on an arc waits for its kept arc
     * @param modifiedLeg the leg the conversion keeps, as addArcInfoIfPrevIsSame returned it
     * @param iafArcLegs
     * @return whether the IAF still waits
     */
    private static keepIafOfDroppedArcLeg(iafAtNextArc: boolean, modifiedLeg: FlightPlanLeg, iafArcLegs: Set<FlightPlanLeg>): boolean {
        if (!iafAtNextArc || modifiedLeg.type !== LegType.AF) {
            return iafAtNextArc;
        }
        iafArcLegs.add(modifiedLeg);
        return false;
    }

    /**
     * #384 KLN 90B B-2, 6-10: the kept leg to the fix of a dropped hold or procedure turn asks for OBS in its place
     * @param obsAtNextKept the dropped leg waiting for its kept leg, or null
     * @param leg the leg the conversion keeps
     * @param modifiedLeg what addArcInfoIfPrevIsSame returned for it: the leg itself, or the arc before it (#381)
     * @param askObsLegs
     * @return what is still waiting for its kept leg
     */
    private keepObsOfDroppedLeg(obsAtNextKept: FlightPlanLeg | null, leg: FlightPlanLeg, modifiedLeg: FlightPlanLeg, askObsLegs: Set<FlightPlanLeg>): FlightPlanLeg | null {
        if (obsAtNextKept === null || !sameWaypoint(obsAtNextKept.fixIcaoStruct, leg.fixIcaoStruct)) {
            return obsAtNextKept;
        }
        askObsLegs.add(modifiedLeg);
        return null;
    }

    /**
     * #381 KLN 90B B-2, 6-10: the arc taken in place of a hold or procedure turn keeps the hold's OBS reminder
     * @param leg the leg the conversion keeps
     * @param modifiedLeg what addArcInfoIfPrevIsSame returned for it: the leg itself, or the arc before it
     * @param askObsLegs
     */
    private keepObsOfArcInPlaceOf(leg: FlightPlanLeg, modifiedLeg: FlightPlanLeg, askObsLegs: Set<FlightPlanLeg>): void {
        if (modifiedLeg !== leg && this.shouldAskObs(leg.type)) {
            askObsLegs.add(modifiedLeg);
        }
    }

    /**
     * KLN 90B 6-18: two arcs are one arc (step-downs) only around the same navaid and at the same radius (#131).
     * Arcs of another radius stay two arcs.
     */
    private static sameArc(a: FlightPlanLeg, b: FlightPlanLeg): boolean {
        return sameWaypoint(a.originIcaoStruct, b.originIcaoStruct) && Math.abs(a.rho - b.rho) <= UnitType.NMILE.convertTo(0.1, UnitType.METER);
    }

    /**
     * #413 KLN 90B 6-16, 6-18: the index of the leg the conversion keeps. When addArcInfoIfPrevIsSame returned the arc before
     * the leg (the arc's end fix is also the IF of the final), the arc is merged from there, not from the leg after it,
     * otherwise its first segment is lost.
     * @param leg the leg at index i
     * @param modifiedLeg what addArcInfoIfPrevIsSame returned for it: the leg itself, or the arc before it (#381)
     * @param i
     */
    private static indexOfKeptLeg(leg: FlightPlanLeg, modifiedLeg: FlightPlanLeg, i: number): number {
        return modifiedLeg !== leg ? i - 1 : i;
    }

    /**
     * @param leg the arc the conversion keeps
     * @param legs all legs
     * @param i the index of `leg` in `legs`
     * @param kept the legs kept so far. #603: a FAF, MAP or MAHP on the arc is kept and starts the next arc, which is merged
     * with the step-downs behind it only
     */
    private mergeAFsIfNecessary(leg: FlightPlanLeg, legs: FlightPlanLeg[], i: number, kept: readonly FlightPlanLeg[]) {
        //If this is an arc, we must check the previous waypoint if that was an arc to. If so, we merge themn
        if (leg.type === LegType.AF) {
            let iPrev = i - 1;
            while (iPrev >= 0 && legs[iPrev].type === LegType.AF && SidStar.sameArc(legs[iPrev], legs[iPrev + 1]) && !kept.includes(legs[iPrev])) {
                const prev = legs[iPrev];
                leg.course = prev.course; //Our new arc goes from the prev start to this ones theta
                iPrev--;
            }
        }
    }

    /**
     * Example PHNY: TEWVU is the last waypoint of the transition, as well as the IF.
     * In that case, we would use the IF, but the arc information from the previous wpt would be lost.
     * We merge the arc information back from the previous waypoint
     * @param prevLeg
     * @param currentLeg
     * @private
     */
    private addArcInfoIfPrevIsSame(prevLeg: FlightPlanLeg, currentLeg: FlightPlanLeg): FlightPlanLeg {
        if (!sameWaypoint(prevLeg.fixIcaoStruct, currentLeg.fixIcaoStruct) || prevLeg.type !== LegType.AF) {
            return currentLeg;
        }

        //Yes, merging is as easy as that...
        prevLeg.fixTypeFlags = currentLeg.fixTypeFlags;
        return prevLeg;
    }

    /**
     * Builds the list of legs.
     * Filters out duplicates and legs that are not supported by the KLN.
     * Async, because we may need the facilities for DME arcs.
     * @param facility
     * @param type
     * @param proc
     * @param rwy
     * @param trans
     */

    public async getKLNProcedureLegList(facility: AirportFacility, proc: Procedure, type: KLNLegType, rwy: RunwayTransition | null, trans: EnrouteTransition | null): Promise<KLNFlightplanLeg[]> {
        const legs = this.procedureLegs(proc, type, rwy, trans);
        const {legs: cleaned, askObsLegs, iafArcLegs} = this.filterOutDuplicates(legs.filter(leg => SidStar.isLegSupported(leg)));
        const procedureName = this.names.procedureName(proc, type);
        return await this.convertToKLN(facility, {
            displayName: procedureName,
            procedureName: proc.name,
            transition: trans?.name,
            runwayNumber: rwy?.runwayNumber,
            runwayDesignator: rwy?.runwayDesignation as RunwayDesignator ?? null,
        }, type, cleaned, askObsLegs, iafArcLegs);

    }

    /**
     * The legs of a SID or STAR in the order they are flown: a SID from the runway, a STAR to it
     */
    private procedureLegs(proc: Procedure, type: KLNLegType, rwy: RunwayTransition | null, trans: EnrouteTransition | null): FlightPlanLeg[] {
        const legs: FlightPlanLeg[] = [];

        //#376: the legs belong to the facility the SDK caches, so the conversion works on copies
        if (type === KLNLegType.SID) {
            if (rwy != null) {
                legs.push(...rwy.legs.map(leg => ({...leg})));
            }

            legs.push(...proc.commonLegs.map(leg => ({...leg})));

            if (trans != null) {
                legs.push(...trans.legs.map(leg => ({...leg})));
            }
        } else {

            if (trans != null) {
                legs.push(...trans.legs.map(leg => ({...leg})));
            }

            legs.push(...proc.commonLegs.map(leg => ({...leg})));

            if (rwy != null) {
                legs.push(...rwy.legs.map(leg => ({...leg})));
            }
        }
        return legs;
    }

    /**
     * #409 KLN 90B 6-22, figure 6-35: the entries of the APT 7 runway list. The unit offers only the runways it can tell apart:
     * the runway transitions of one runway number whose kept legs are the same are one entry, named RWnnB for parallels.
     * The AVsoftech KLN 90B trainer asks no runway for CHINS2 at KBFI, whose runways differ only in legs the unit drops
     * (2026-10-26): when every runway gives the same legs, the result is one entry holding all of them, and APT 7 skips
     * the runway step. Runways of different numbers stay apart otherwise, so the pilot finds the runway they use.
     * Only the runway transitions the unit can fly count (isProcedureRecognized), as on the list
     * @param proc
     * @param type
     * @param trans the en-route transition chosen, null before it is chosen (a SID asks for the runway first)
     * @return the entries in the order of their first runway in the navdata; the first runway of an entry is the one loaded
     */
    public getRunwayChoices(proc: Procedure, type: KLNLegType, trans: EnrouteTransition | null): RunwayChoice[] {
        const keyed = proc.runwayTransitions
            .filter(rwy => SidStar.isProcedureRecognized(proc, rwy, trans))
            .map(rwy => ({rwy: rwy, key: this.keptLegsKey(this.procedureLegs(proc, type, rwy, trans))}));
        if (keyed.length === 0) {
            return [];
        }
        if (keyed.every(k => k.key === keyed[0].key)) {
            const members = keyed.map(k => k.rwy);
            return [{name: SidStar.runwayChoiceName(members), members: members}];
        }

        const groups: { key: string, members: RunwayTransition[] }[] = [];
        for (const k of keyed) {
            const key = `${k.rwy.runwayNumber}|${k.key}`;
            const group = groups.find(g => g.key === key);
            if (group === undefined) {
                groups.push({key: key, members: [k.rwy]});
            } else {
                group.members.push(k.rwy);
            }
        }
        return groups.map(g => ({name: SidStar.runwayChoiceName(g.members), members: g.members}));
    }

    /**
     * #409 KLN 90B figure 6-35: B for parallels, otherwise the runway's own name. The members of an entry with more than one
     * number are never listed, so the first number names it
     */
    private static runwayChoiceName(members: RunwayTransition[]): string {
        const first = members[0];
        const parallels = members.some(rwy => rwy.runwayDesignation !== first.runwayDesignation);
        return RunwayUtils.getRunwayNameString(first.runwayNumber,
            parallels ? RunwayDesignator.RUNWAY_DESIGNATOR_B : first.runwayDesignation as RunwayDesignator, true, "RW");
    }

    /**
     * #409: what the unit makes of the legs, as convertToKLN reads them: the fixes it keeps, the arcs, the OBS reminders,
     * the fly-overs and the fix marks. Altitudes, headings and the type of a straight leg do not count
     */
    private keptLegsKey(legs: FlightPlanLeg[]): string {
        const {legs: kept, askObsLegs, iafArcLegs} = this.filterOutDuplicates(legs.filter(leg => SidStar.isLegSupported(leg)));
        return kept.map(leg => {
            const askObs = this.shouldAskObs(leg.type) || askObsLegs.has(leg);
            const arc = leg.type === LegType.AF
                ? [waypointKey(leg.originIcaoStruct), leg.rho, leg.course, leg.theta, leg.turnDirection, iafArcLegs.has(leg)].join(",")
                : "";
            return [waypointKey(leg.fixIcaoStruct), arc, askObs, leg.flyOver || askObs, this.getKLNFixType(leg)].join(";");
        }).join("/");
    }

    /**
     * Converts the FlightPlanLegs to KLNFlightplanLegs.
     * Also resolves DME Arc entries.
     * @param facility
     * @param procedureInformation
     * @param legType
     * @param legs
     * @param askObsLegs the legs that ask for OBS besides those whose own type does (#219)
     * @param iafArcLegs the arcs that swallowed an IAF on them; their start is the IAF (#382)
     * @private
     */
    private async convertToKLN(facility: AirportFacility, procedureInformation: ProcedureInformation, legType: KLNLegType, legs: FlightPlanLeg[], askObsLegs: Set<FlightPlanLeg>, iafArcLegs: Set<FlightPlanLeg>): Promise<KLNFlightplanLeg[]> {
        const promises = legs.map(leg =>
            this.facilityLoader.getFacility(ICAO.getFacilityTypeFromValue(leg.fixIcaoStruct), leg.fixIcaoStruct).then(fac => ({
                    leg: leg,
                    facility: fac,
                }),
            ));


        const enriched = await Promise.all(promises);
        const klnLegs: KLNFlightplanLeg[] = [];

        for (const enrichedLeg of enriched) {
            if (enrichedLeg.leg.type === LegType.AF) {
                //The start of the arc here, its end below
                const vor = await this.facilityLoader.getFacility(FacilityType.VOR, enrichedLeg.leg.originIcaoStruct);
                const before = klnLegs.length > 0 ? klnLegs[klnLegs.length - 1] : undefined;
                //#603, #131: the waypoint in front is the arc's start fix only on its circle, also when it is the end fix of
                //another arc; otherwise it stays a waypoint of its own, and the arc gets a computed start
                const startLeg = before !== undefined && SidStar.isOnArcCircle(before.wpt, vor, enrichedLeg.leg) ? before : undefined;
                //#603, the KLN 89 trainer, 2026-12-15 (docs/kln89-trainer-record.md); KLN 90B 6-16, 6-17, KLN 89 5-22 to 5-24:
                //MOVE ? belongs to the start of an arc that begins an approach or a STAR
                const movable = legType !== KLNLegType.SID && klnLegs.length === (startLeg === undefined ? 0 : 1);
                const arcData = this.getPublishedArc(enrichedLeg, vor, facility.icaoStruct.ident, startLeg, movable);
                //#382 KLN 90B 6-16, 6-17: the start has the mark of the start fix, which stays or is replaced, or the IAF dropped on
                //the arc
                const fixType = startLeg?.fixType ?? (iafArcLegs.has(enrichedLeg.leg) ? KLNFixType.IAF : undefined);
                if (startLeg !== undefined) {
                    klnLegs.pop();
                }
                klnLegs.push(this.enterArc({
                    ...arcData.publishedStart, //#606: with the start fix's own flag; that of the arc leg is its end fix's, below
                    type: legType,
                    parentFacility: facility,
                    procedure: procedureInformation,
                    arcData: arcData,
                    fixType: fixType,
                }));
            }


            const askObs = this.shouldAskObs(enrichedLeg.leg.type) || askObsLegs.has(enrichedLeg.leg);
            klnLegs.push({
                wpt: enrichedLeg.facility,
                type: legType,
                parentFacility: facility,
                procedure: procedureInformation,
                flyOver: enrichedLeg.leg.flyOver || askObs,
                askObs: askObs,
                fixType: this.getKLNFixType(enrichedLeg.leg),
            });
        }
        return klnLegs;

    }

    private getKLNFixType(leg: FlightPlanLeg): KLNFixType | undefined {
        if (BitFlags.isAll(leg.fixTypeFlags, FixTypeFlags.FAF)) {
            return KLNFixType.FAF; //This one is most important, we check this first
        } else if (BitFlags.isAll(leg.fixTypeFlags, FixTypeFlags.MAP)) {
            return KLNFixType.MAP;
        } else if (BitFlags.isAll(leg.fixTypeFlags, FixTypeFlags.IAF)) {
            return KLNFixType.IAF;
        } else if (BitFlags.isAll(leg.fixTypeFlags, FixTypeFlags.MAHP)) {
            return KLNFixType.MAHP;
        } else {
            return undefined;
        }
    }

    /**
     * KLN 90B B-2. KLN asks for OBS in holds and procedure turns
     * @param legType
     */

    private shouldAskObs(legType: LegType): boolean {
        switch (legType) {
            case LegType.HA:
            case LegType.HF:
            case LegType.HM:
            case LegType.PI:
                return true;
            default:
                return false;
        }
    }

    /**
     * #603: whether a waypoint lies on the circle of an arc, so that the arc can start at it
     */
    private static isOnArcCircle(wpt: Facility, vor: VorFacility, arc: FlightPlanLeg): boolean {
        const fromVor = UnitType.GA_RADIAN.convertTo(new GeoPoint(vor.lat, vor.lon).distance(wpt), UnitType.NMILE);
        return Math.abs(fromVor - UnitType.METER.convertTo(arc.rho, UnitType.NMILE)) <= MAX_START_FIX_OFF_ARC;
    }

    /**
     * KLN 90B 6-16, KLN 89 5-22 to 5-24
     * The arc as published, entered at its beginning: at its published start fix, or at a computed waypoint there when it has
     * none. enterArc enters it from the present position.
     * @param convertedLeg
     * @param vor the VOR of the arc
     * @param airportIdent the airport of the procedure: a computed entry is a terminal waypoint of it (KLN 90B 6-6, #542)
     * @param startLeg the leg of the published start fix, on the arc's circle (isOnArcCircle); undefined when the arc has none
     * @param movable the arc begins an approach or a STAR
     */
    private getPublishedArc(convertedLeg: { facility: Facility; leg: FlightPlanLeg }, vor: VorFacility, airportIdent: string, startLeg: KLNFlightplanLeg | undefined, movable: boolean): ArcData {
        const startFix = startLeg?.wpt;
        const radius = UnitType.METER.convertTo(convertedLeg.leg.rho, UnitType.NMILE);
        const vorPoint = new GeoPoint(vor.lat, vor.lon);

        //#365: the published radials are magnetic by the ARINC 424 convention unless trueDegrees is set. They are converted
        //here with the VOR's own variation, as the SDK does for course legs (getLegTrueCourse)
        const magvar = KLNMagvar.getReferenceMagvar(vor);
        const toTrue = (radial: number): number => convertedLeg.leg.trueDegrees ? radial : MagVar.magneticToTrue(radial, magvar);

        const circleCenter = new Float64Array(3);
        vorPoint.toCartesian(circleCenter);

        const circle = new GeoCircle(circleCenter, UnitType.METER.convertTo(convertedLeg.leg.rho, UnitType.GA_RADIAN));

        if (convertedLeg.leg.turnDirection !== LegTurnDirection.Left) {
            //Not sure if it is *always* correct to reverse it for right hand turns, but it seemed to work fine for all procedures as LGKO
            circle.reverse();
        }

        //The ends of the arc are its fixes, projected onto the circle: a start fix can lie slightly off it, where the arc has no
        //course (#603), and the coordinates of the end fix may not be precise enough, which causes errors in the resample of the
        //NAV 5 page. The published radials differ from those of the fixes by rounding and by the VOR's variation, so the radials of
        //the arc are the ones of these points: an entry computed between a published radial and its fix would lie outside the
        //arc, and the maps would draw nearly the whole circle (#603). Only without a start fix the published beginning counts
        const beginPoint = new GeoPoint(0, 0);
        let beginRadial: Degrees;
        if (startFix === undefined) {
            beginRadial = toTrue(convertedLeg.leg.course);
            vorPoint.offset(beginRadial, UnitType.METER.convertTo(convertedLeg.leg.rho, UnitType.GA_RADIAN), beginPoint);
        } else {
            circle.closest(startFix, beginPoint);
            beginRadial = vorPoint.bearingTo(beginPoint);
        }
        const endPoint = new GeoPoint(0, 0);
        circle.closest(convertedLeg.facility, endPoint);
        const endRadial = vorPoint.bearingTo(endPoint);

        const publishedStart: ArcPublishedStart = {
            wpt: startFix ?? SidStar.buildArcEntryFacility(vor, airportIdent, beginPoint, beginRadial, radius),
            flyOver: startLeg?.flyOver ?? false,
            askObs: startLeg?.askObs,
        };

        return {
            beginRadial: beginRadial,
            beginPoint: beginPoint,
            publishedStart: publishedStart,
            entryFacility: publishedStart.wpt,
            entryPoint: beginPoint,
            movable: movable,
            endRadial: endRadial,
            endFacility: convertedLeg.facility,
            endPoint: endPoint,
            turnDirection: convertedLeg.leg.turnDirection,

            vor: vor,
            circle: circle,
            radius: radius,
            //KLN 90B 4-10, the KLN 89 trainer (#542): T for a coded terminal fix, whether it stays or is replaced, and without one
            entryTerminal: startFix === undefined || isCodedTerminalIntersection(startFix.icaoStruct),
        }
    }

    /**
     * #666, the KLN 89 trainer, 2027-01-01 (docs/kln89-trainer-record.md): the unit computes the entry of the arc that begins an
     * approach or a STAR twice, for the list of its waypoints and again when the procedure goes into FPL 0. A unit calls this
     * with the legs of its list right before the load, after every question; the list keeps what it showed
     * @param legs the converted legs of a procedure, which stay as they are
     * @return the legs with the entry from the present position; with the published start when its radial is outside the arc
     */
    public enterArcFromPresentPosition(legs: readonly KLNFlightplanLeg[]): KLNFlightplanLeg[] {
        return legs.map(leg => this.enterArc(leg));
    }

    /**
     * KLN 90B 6-16, KLN 89 5-22 to 5-24: a movable arc is entered on the radial of the present position, at a waypoint the unit
     * computes, while that radial lies inside the arc's. Otherwise it is entered at its published start (#603, the KLN 89
     * trainer, 2026-12-15, docs/kln89-trainer-record.md)
     * @param leg any leg; one that starts no movable arc is returned itself
     */
    private enterArc(leg: KLNFlightplanLeg): KLNFlightplanLeg {
        const arc = leg.arcData;
        if (arc === undefined || !arc.movable) {
            return leg;
        }
        const presentPoint = arc.circle.closest(this.gps.coords, new GeoPoint(0, 0));
        const presentRadial = new GeoPoint(arc.vor.lat, arc.vor.lon).bearingTo(presentPoint);
        const [start, end] = arc.turnDirection === LegTurnDirection.Left ? [arc.endRadial, arc.beginRadial] : [arc.beginRadial, arc.endRadial];
        //On the radial of the beginning the entry is the beginning, and a start fix there stays: rounding would decide otherwise
        if (!NavMath.bearingIsBetween(presentRadial, start, end) || presentPoint.equals(arc.beginPoint)) {
            return {...leg, ...arc.publishedStart, arcData: {...arc, entryFacility: arc.publishedStart.wpt, entryPoint: arc.beginPoint}};
        }
        //The airport is the procedure's: the published start fix can be an en-route one, which has none (#603)
        const entryFacility = SidStar.buildArcEntryFacility(arc.vor, leg.parentFacility!.icaoStruct.ident, presentPoint, presentRadial, arc.radius);
        return {...leg, wpt: entryFacility, flyOver: false, askObs: undefined, arcData: {...arc, entryFacility: entryFacility, entryPoint: presentPoint}};
    }

}