import {Facility, GeoPoint, IcaoValue, LatLonInterface, MagVar, UserSetting, UserSettingManager} from "@microsoft/msfs-sdk";
import {CalcTickable} from "@klncore/TickController";
import {Feet, NauticalMiles, Seconds} from "@klncore/data/Units";
import {Flightplan} from "@klncore/data/flightplan/Flightplan";
import {SavedWaypoint} from "@klncore/data/SavedWaypoint";
import {isUserWaypoint} from "@klncore/data/navdata/IcaoBuilder";
import {KLNFacilityLoader} from "@klncore/data/navdata/KLNFacilityLoader";
import {MSA} from "@klncore/services/MSA";
import {KLN89BUserSettingsTypes} from "../settings/KLN89BUserSettings";
import {CalMemory} from "./VolatileMemory";
import {KLN89BMagvar} from "./navdata/KLN89BMagvar";
import {speedFieldKt, UnitFormat} from "./UnitFormat";
import {EMPTY_IDENT} from "./CalFormat";
/** A plan's missing first or last waypoint in Fpl mode (the trainer, section 1.3) */
export const NO_PLAN_IDENT = '-----';
/** The present position in Fr or To (4-22) */
export const PPOS_IDENT = 'P.Pos';

/** How many calculation ticks after a page's last look the trip is still computed: 2 s, as AltitudeMinimums */
const ASKED_TICKS = 2;
/** The highest plan number, FPL 25 (4-23) */
const LAST_PLAN = 25;

/** The repository of the user waypoints as the CAL pages ask it */
export interface UserWaypointHolder {
    get(icao: IcaoValue): Facility | undefined;
}

/**
 * A waypoint an entry of a CAL page holds, as the repository of the user waypoints holds it now: a user waypoint the
 * repository no longer holds is null (deleted on OTH 4), one it holds as another object is that object (moved on USR 1),
 * and any other waypoint stays as it is (CAL 1, CAL 2 and CAL 8; #487, #543 of the KLN 90B)
 */
export function heldUserWaypoint(facility: Facility, userWaypoints: UserWaypointHolder): Facility | null {
    if (!isUserWaypoint(facility)) {
        return facility;
    }
    return userWaypoints.get(facility.icaoStruct) ?? null;
}

/** The two ends of a trip in Wpt mode */
export type TripEnd = 'from' | 'to';

/** What CAL 1 and CAL 2 show of the trip, apart from the inputs they show themselves */
export interface TripValues {
    /** The shown idents: the waypoint's, `P.Pos` or `_____` in Wpt mode; the plan's first and last or `-----` in Fpl mode */
    from: string;
    to: string;
    /** Wpt mode only: the initial bearing, magnetic; null for dashes */
    bearingMag: number | null;
    /** The distance, null for dashes */
    distanceNm: number | null;
    /** The ESA, null for dashes */
    esa: Feet | null;
}

/** The ETE of a distance at a groundspeed; null without a distance and at a groundspeed of 0 (4-22) */
export function tripEteSeconds(distanceNm: number | null, gsKt: number): Seconds | null {
    if (distanceNm === null || !(gsKt > 0)) {
        return null;
    }
    return distanceNm / gsKt * 3600;
}

/**
 * The fuel a trip needs: the ETE in exact hours times the flow, plus the reserve; null without a distance and at a
 * groundspeed of 0 (4-24; the KLN 89 trainer, 2026-12-09, section 3: 140.259 NM at 20 kt and 999 an hour show `7006`, where
 * the ETE in whole minutes would give 7010)
 */
export function fuelRequired(distanceNm: number | null, gsKt: number, flow: number, reserve: number): number | null {
    if (distanceNm === null || !(gsKt > 0)) {
        return null;
    }
    return distanceNm / gsKt * flow + reserve;
}

/** The trip's groundspeed in knots as CAL 1 and CAL 2 show it, which their values are computed from (design, section 13) */
export function gsUsedKt(settings: { getSetting(name: 'calTripGs'): { get(): number } }, unitFormat: UnitFormat): number {
    return speedFieldKt(settings.getSetting('calTripGs').get(), unitFormat);
}

/** The settings of one end of the trip */
interface EndSettings {
    icao: UserSetting<string>;
    ppos: UserSetting<boolean>;
}

/**
 * The trip CAL 1 and CAL 2 share (4-21 to 4-25; design of session 15, sections 8.1 and 8.2; the KLN 89 trainer,
 * 2026-12-09, sections 1 to 3): the mode (Wpt or Fpl), the plan, the two ends and the groundspeed are kept settings, the
 * loaded waypoints of the ends `CalMemory`. The class owns the rules of the inputs it computes from and the values; the
 * pages own the groundspeed, the fuel flow and the reserve, which change no value here.
 *
 * - **Wpt mode:** the two waypoints, `P.Pos` the receiver's position while it has a fix. Without a fix only a trip with
 *   `P.Pos` is dashed (4-22 note); a pair of waypoints computes, the pages serve planning on the ground. The bearing is
 *   the initial true bearing shown by the variation at the From point (the pilot's manual value, else the model), the
 *   distance the function the waypoint pages use, the ESA the core's `getMSAFromTo`. Two equal points: no bearing, the
 *   distance 0, no ESA (the trainer, 2026-10-26, which the core does not give for a point).
 * - **Fpl mode:** the plan's waypoints in order, taken whole from the first, also FPL 0 during a Direct To (the trainer,
 *   section 1.3); the sum of the legs and the core's `getMSAForRoute`. A plan of fewer than two waypoints gives nothing.
 * - **A user waypoint that goes away** (OTH 4) empties its end, also behind `P.Pos`, and its setting; one that moved
 *   (USR 1) is followed: each look and each computation asks the repository for it.
 * - **When:** at once after an input changed (the page calls compute()), and in the calculation ticks while a page looks
 *   (values()), until ASKED_TICKS after its last look; a look after that computes at once. The ESA of a plan of 35 legs
 *   is about 0.2 ms (design, section 8.2).
 * - **The power-on** loads the saved waypoints again in the background (restore); a field shows `_____` until its
 *   waypoint is loaded, and a waypoint that does not load leaves it empty, with no message (design, section 14).
 */
export class Trip implements CalcTickable {
    private loaded = false;
    private ticks = 0;
    private askedAt = -Infinity;
    /** Counts the restores, so that an answer of an earlier power-on changes nothing */
    private generation = 0;
    private readonly current: TripValues = {from: EMPTY_IDENT, to: EMPTY_IDENT, bearingMag: null, distanceNm: null, esa: null};
    /** Reused, so that a computation allocates nothing */
    private readonly route: LatLonInterface[] = [];
    private readonly fromPoint = new GeoPoint(0, 0);
    private readonly ends: Readonly<Record<TripEnd, EndSettings>>;

    /**
     * @param settings the kept inputs, passed as the SDK's manager of the unit's settings type (kln89/CLAUDE.md, Settings)
     * @param memory the loaded waypoints of the ends
     * @param gps the receiver: its position and whether it has a fix
     * @param magvar the variation at a point: the pilot's manual value, else the model
     * @param grid the core's MSA grid
     * @param flightplans FPL 0 to FPL 25
     * @param distanceNm the distance the waypoint pages show (ReferenceMeasure.greatCircleNm), so that CAL 1 agrees with them
     * @param userWaypoints the repository of the user waypoints, which tells a waypoint that went or moved
     */
    constructor(private readonly settings: UserSettingManager<KLN89BUserSettingsTypes>,
                private readonly memory: CalMemory,
                private readonly gps: { readonly coords: LatLonInterface, isValid(): boolean },
                private readonly magvar: Pick<KLN89BMagvar, 'getMagvarForCoordinates'>,
                private readonly grid: MSA,
                private readonly flightplans: readonly Flightplan[],
                private readonly distanceNm: (a: LatLonInterface, b: LatLonInterface) => NauticalMiles,
                private readonly userWaypoints: UserWaypointHolder) {
        this.ends = {
            from: {icao: settings.getSetting('calTripFrom'), ppos: settings.getSetting('calTripFromPPos')},
            to: {icao: settings.getSetting('calTripTo'), ppos: settings.getSetting('calTripToPPos')},
        };
    }

    /** The grid has loaded (MSA.init): until then the ESA is dashed, because a lookup without it throws */
    public onMsaLoaded(): void {
        this.loaded = true;
        this.compute();
    }

    /** The waypoint of an end, also the one behind `P.Pos`; null for none */
    public waypoint(end: TripEnd): Facility | null {
        return end === 'from' ? this.memory.tripFrom : this.memory.tripTo;
    }

    /** Whether an end is the present position */
    public isPresentPosition(end: TripEnd): boolean {
        return this.ends[end].ppos.get();
    }

    /** An approved waypoint for an end: it replaces `P.Pos` (4-22) */
    public setWaypoint(end: TripEnd, facility: Facility): void {
        this.setMemory(end, facility);
        new SavedWaypoint<Facility>(this.ends[end].icao).save(facility);
        this.ends[end].ppos.set(false);
        this.compute();
    }

    /**
     * CLR on a closed Fr or To: `P.Pos` in, the waypoint kept behind it, or out, the waypoint back (the trainer, 2026-12-09,
     * section 1.2)
     */
    public togglePresentPosition(end: TripEnd): void {
        const ppos = this.ends[end].ppos;
        ppos.set(!ppos.get());
        this.compute();
    }

    /** CLR on `Wpt`/`Fpl` (the trainer, section 1.2) */
    public toggleMode(): void {
        const fpl = this.settings.getSetting('calTripFpl');
        fpl.set(!fpl.get());
        this.compute();
    }

    /** One click of the plan number, 0 to 25, wrapping both ways (the trainer, section 1.2) */
    public stepPlan(direction: 1 | -1): void {
        const plan = this.settings.getSetting('calTripPlan');
        plan.set((this.planIndex() + direction + LAST_PLAN + 1) % (LAST_PLAN + 1));
        this.compute();
    }

    /** The page's display tick: the values of the last computation; asks for the next ones (ASKED_TICKS) */
    public values(): TripValues {
        const stale = this.ticks - this.askedAt > ASKED_TICKS;
        this.askedAt = this.ticks;
        if (this.followUserWaypoints() || stale) {
            this.compute();
        }
        return this.current;
    }

    public tick(): void {
        this.ticks++;
        if (this.ticks - this.askedAt <= ASKED_TICKS) {
            this.compute();
        }
    }

    /** Computes the values at once, after an input of CAL 1 or CAL 2 changed */
    public compute(): void {
        this.followUserWaypoints();
        const values = this.current;
        values.bearingMag = null;
        values.distanceNm = null;
        values.esa = null;
        if (this.settings.getSetting('calTripFpl').get()) {
            this.computePlan(values);
        } else {
            this.computePair(values);
        }
    }

    /**
     * Loads the saved waypoints of the ends at a power-on, in the background, into the memory a power-on has reset. An
     * answer counts only while this is the latest restore and the end's setting still holds the saved ICAO: an entry of
     * the pilot meanwhile saves another one (setWaypoint), and a deleted user waypoint clears it; a
     * saved waypoint that does not resolve clears its setting then (SavedWaypoint). Never rejects
     */
    public async restore(loader: KLNFacilityLoader): Promise<void> {
        const generation = ++this.generation;
        await Promise.all([this.restoreEnd('from', loader, generation), this.restoreEnd('to', loader, generation)]);
        if (generation === this.generation) {
            this.compute();
        }
    }

    private async restoreEnd(end: TripEnd, loader: KLNFacilityLoader, generation: number): Promise<void> {
        const setting = this.ends[end].icao;
        const icao = setting.get();
        const isCurrent = () => generation === this.generation && setting.get() === icao;
        const facility = await new SavedWaypoint<Facility>(setting).restore(loader, isCurrent);
        if (facility !== null && isCurrent()) {
            this.setMemory(end, facility);
        }
    }

    private setMemory(end: TripEnd, facility: Facility | null): void {
        if (end === 'from') {
            this.memory.tripFrom = facility;
        } else {
            this.memory.tripTo = facility;
        }
    }

    /**
     * Asks the repository for the user waypoints of the ends: one it no longer holds empties its end and its setting, one
     * it holds as another object (moved) replaces it
     * @returns whether an end changed
     */
    private followUserWaypoints(): boolean {
        const from = this.followUserWaypoint('from');
        const to = this.followUserWaypoint('to');
        return from || to;
    }

    private followUserWaypoint(end: TripEnd): boolean {
        const facility = this.waypoint(end);
        if (facility === null) {
            return false;
        }
        const held = heldUserWaypoint(facility, this.userWaypoints);
        if (held === facility) {
            return false;
        }
        this.setMemory(end, held);
        if (held === null) {
            this.ends[end].icao.set('');
        }
        return true;
    }

    private planIndex(): number {
        const plan = Math.round(this.settings.getSetting('calTripPlan').get());
        return plan >= 0 && plan <= LAST_PLAN ? plan : 0;
    }

    /** Wpt mode: an end's point, null for none: an empty field, or `P.Pos` without a fix */
    private point(end: TripEnd): LatLonInterface | null {
        if (this.ends[end].ppos.get()) {
            return this.gps.isValid() ? this.gps.coords : null;
        }
        return this.waypoint(end);
    }

    private identOf(end: TripEnd): string {
        if (this.ends[end].ppos.get()) {
            return PPOS_IDENT;
        }
        const facility = this.waypoint(end);
        return facility === null ? EMPTY_IDENT : facility.icaoStruct.ident;
    }

    private computePair(values: TripValues): void {
        values.from = this.identOf('from');
        values.to = this.identOf('to');
        const from = this.point('from');
        const to = this.point('to');
        if (from === null || to === null) {
            return;
        }
        if (from.lat === to.lat && from.lon === to.lon) {
            values.distanceNm = 0;
            return;
        }
        values.distanceNm = this.distanceNm(from, to);
        const bearingTrue = this.fromPoint.set(from.lat, from.lon).bearingTo(to.lat, to.lon);
        values.bearingMag = Number.isFinite(bearingTrue)
            ? MagVar.trueToMagnetic(bearingTrue, this.magvar.getMagvarForCoordinates(from))
            : null;
        values.esa = this.loaded ? this.grid.getMSAFromTo(from, to) : null;
    }

    private computePlan(values: TripValues): void {
        const legs = this.flightplans[this.planIndex()]?.getLegs() ?? [];
        values.from = legs.length > 0 ? legs[0].wpt.icaoStruct.ident : NO_PLAN_IDENT;
        values.to = legs.length > 1 ? legs[legs.length - 1].wpt.icaoStruct.ident : NO_PLAN_IDENT;
        if (legs.length < 2) {
            return;
        }
        const route = this.route;
        route.length = 0;
        let distance = 0;
        for (let i = 0; i < legs.length; i++) {
            const wpt = legs[i].wpt;
            if (i > 0) {
                distance += this.distanceNm(route[route.length - 1], wpt);
            }
            route.push(wpt);
        }
        values.distanceNm = distance;
        values.esa = this.loaded ? this.grid.getMSAForRoute(route) : null;
    }
}
