import {APR_RAIM_FLAG_DELAY, FROM, isObsMode, NavMode, NavState} from "../data/NavState";
import {
    AirportFacility,
    EventBus,
    GeoPoint,
    ICAO,
    LatLonInterface,
    NavMath,
    UnitType,
    UserFacilityUtils,
} from "@microsoft/msfs-sdk";
import {NavPlaneSettings} from "../settings/NavPlaneSettings";
import {NavSensors} from "../data/navdata/NavSensors";
import {Flightplan, KLNFixType, KLNFlightplanLeg, KLNLegType} from "../data/flightplan/Flightplan";
import {Degrees} from "../data/Units";
import {NavEvents} from "../data/navdata/NavEvents";
import {CalcTickable, TICK_TIME_CALC} from "../TickController";
import {KLNMagvar} from "../data/navdata/KLNMagvar";
import {roundBearing} from "../data/navdata/Bearing";
import {predictRaim, Raim, raimStatus} from "../gps/GpsSolution";
import {HOURS_TO_SECONDS} from "./KLNNavmath";
import {sameWaypoint} from "../data/navdata/WaypointIdentity";
import {ScaleStep} from "../data/navdata/CdiScale";

const VEC3_CACHE = new Float64Array(3);

/**
 * Two magnetic OBS courses closer than this are the same course, for the read-back of the indicator in tick. The first
 * protection against laying an unchanged course again is the unforced guard in setObsTrue, which compares the true
 * course. This epsilon only keeps a round-trip of the indicator's magnetic course (converted to true and back, which is
 * not always the same number to the last bit) from counting as a turn of the indicator (#122, #425)
 */
const OBS_SAME_COURSE_EPSILON = 1e-6;

/** Events of the mode controller */
export interface ModeEvents {
    /**
     * #593: the unit switched between Leg and OBS mode; true for OBS. Published after the switch is done. Without an
     * active waypoint (the hidden OBS mode, #537) the switch changes no active waypoint and publishes no
     * activeWaypointChanged, so this is the one event that tells of it
     */
    obsModeChanged: boolean;
}

/**
 * The horizontal alert limit of the flight phase in NM for the RAIM check (TSO-C129 values, see the design of #453, 5.2):
 * 2 NM en route, 1 NM while the approach is armed, 0.3 NM with the approach active
 */
export function halForMode(mode: NavMode): number {
    switch (mode) {
        case NavMode.APR_LEG:
            return 0.3;
        case NavMode.ARM_LEG:
        case NavMode.ARM_OBS:
            return 1;
        default:
            return 2;
    }
}

/** #453, KLN 90B B-1: the 2 minutes before the integrity flag in APR, a low-confidence call (defined in NavState) */
export {APR_RAIM_FLAG_DELAY};

/**
 * #453, KLN 90B 6-20: while the integrity check of the ACTV gate refuses the switch, it is made again at most this often. The page says
 * only that ACTV stays inhibited for as long as the poor conditions last, with no rate for checking again; the 10 s are our
 * own call, with low confidence. A prediction costs about 0.04 ms, so the rate is not about cost alone: the predictions
 * need not run every second
 */
const APR_INTEGRITY_RETRY = 10_000;

/**
 * KLN 90B 5-36
 */
export class ModeController implements CalcTickable {


    constructor(private readonly bus: EventBus, private readonly navState: NavState, private readonly fpl0: Flightplan, private readonly planeSettings: NavPlaneSettings, private readonly sensors: NavSensors, private readonly magvar: KLNMagvar) {
    }


    public armApproachPressed() {
        let apt: AirportFacility | null;
        this.navState.approachDisarmedLeg = null; //KLN 90B 6-1: every press ends a disarm (#139)
        switch (this.navState.navmode) {
            case NavMode.ENR_LEG:
                apt = this.getApproachApt();
                if (apt === null) {
                    this.bus.getPublisher<NavEvents>().pub("navMessage", "noApproach");
                } else {
                    this.setMode(NavMode.ARM_LEG); //KLN 90B 6-1, 6-3, KLN 89 5-2: inside 30 NM the scale ramps to 1
                }
                break;
            case NavMode.ARM_LEG:
                this.setMode(NavMode.ENR_LEG);
                this.navState.approachDisarmedLeg = this.getFirstApproachLeg(); //KLN 90B 6-1: disarmed until the next press (#139)
                break;
            case NavMode.ENR_OBS:
                apt = this.getApproachApt();
                if (apt === null) {
                    this.bus.getPublisher<NavEvents>().pub("navMessage", "noApproach");
                } else {
                    this.setMode(NavMode.ARM_OBS); //KLN 90B 6-1, 6-3, KLN 89 5-2: inside 30 NM the scale ramps to 1
                }
                break;
            case NavMode.ARM_OBS:
                this.setMode(NavMode.ENR_OBS);
                this.navState.approachDisarmedLeg = this.getFirstApproachLeg(); //KLN 90B 6-1: disarmed until the next press (#139)
                break;
            case NavMode.APR_LEG:
                this.setMode(NavMode.ARM_LEG);
                break;

        }
    }

    /**
     * KLN 90B 6-3 Approach gets deactivated when performing direct to
     */
    public deactivateApproach() {
        if (this.navState.navmode !== NavMode.APR_LEG) {
            return;
        }

        this.setMode(NavMode.ARM_LEG);
    }

    /**
     * Every change of the mode goes through here: the CDI scale starts toward the new mode's step with it, also at a key
     */
    private setMode(mode: NavMode): void {
        this.navState.navmode = mode;
        //#670: approach active belongs to the approach it began for, kept only as long as the mode lasts
        this.navState.approachActiveLeg = mode === NavMode.APR_LEG ? this.getApproachMapIfAhead() : null;
        this.navState.cdiScale.setUnitStep(this.unitStep());
    }

    /**
     * The widest CDI scale the unit allows now (KLN 90B 5-38, 6-1, 6-3, KLN 89 4-41, 5-2, 5-3): 5 NM en route, 1 NM in approach arm within
     * 30 NM of the approach's airport and 5 beyond, whoever armed it (the KLN 89 trainer, 2026-12-29), 0.3 NM in approach active. The
     * self-test shows the 5 NM scale, so an approach that arms during it starts its ramp when the self-test ends
     */
    private unitStep(): ScaleStep {
        if (this.navState.isSelfTestActive) {
            return 5;
        }
        switch (this.navState.navmode) {
            case NavMode.ENR_LEG:
            case NavMode.ENR_OBS:
                return 5;
            case NavMode.ARM_LEG:
            case NavMode.ARM_OBS:
                return this.isWithinArmDistance(this.getApproachApt()) ? 1 : 5;
            case NavMode.APR_LEG:
                return 0.3;
        }
    }

    /** KLN 90B 6-1, 6-3, KLN 89 5-2: within 30 NM of the approach's airport the unit arms by itself and the scale is 1 NM */
    private isWithinArmDistance(apt: AirportFacility | null): boolean {
        return apt !== null && UnitType.GA_RADIAN.convertTo(this.sensors.in.gps.coords.distance(apt), UnitType.NMILE) <= 30;
    }

    /**
     * FPL 0 was replaced: USE? or USE? INVRT? on a numbered plan (KLN 90B 4-4), or a route synced from the EFB. In Leg mode a
     * Direct To is dropped and the leg of the new FPL 0 nearest the aircraft becomes active, whether or not the target is
     * in the new plan; in OBS mode the active waypoint, the course and the deviation stay (checked in the KLN 89 trainer,
     * 2026-11-25, three runs, #503; KLN 90B 4-3 and 4-4 say nothing about it). The EFB route counts as USE? (the maintainer,
     * 2026-11-26): every rule of USE? applies to it too, and a change to them belongs here, not in one caller. With a plan
     * leg active and no Direct To the nearest leg becomes active as well, also when the new plan has the same waypoints,
     * copied from FPL 0 or entered by hand (checked in the KLN 89 trainer, 2026-11-29, three runs, #538). It is activated
     * explicitly: a plan copied with LOAD FPL 0? shares its leg objects with FPL 0, and the edit check of ActiveWaypoint
     * (assertToMatchesFplIdx) would keep the active leg. Without an active leg nothing is activated here: the first
     * calculation tick with a valid GPS activates the nearest leg (NavCalculator), not the position stored at the
     * power-off, as for #422 and #423 (an EFB route can arrive before the power-on or the first fix)
     */
    public onFpl0Replaced(): void {
        if (this.isObsModeActive()) {
            return;
        }
        const activeWaypoint = this.navState.activeWaypoint;
        if (activeWaypoint.isDctNavigation()) {
            activeWaypoint.cancelDirectTo();
        } else if (activeWaypoint.getActiveFplIdx() !== -1) {
            activeWaypoint.activateFpl0();
        }
    }

    /**
     * KLN 90B 5-36 When the user switched to ENR-LEG via the MOD 1 page
     */
    public switchToEnrLegMode() {
        const wasObs = this.isObsModeActive();
        this.setMode(this.navState.navmode === NavMode.ARM_OBS ? NavMode.ARM_LEG : NavMode.ENR_LEG);

        const active = this.navState.activeWaypoint.getActiveWpt();
        this.navState.obsTrue = 0;
        if (active !== null) {
            if (this.navState.toFrom === FROM) {
                //KLN 90B 5-36: on the FROM side the unit re-orients on FPL 0 and the leg found by position becomes active as a plan leg (#155).
                //The same after a Direct To outside FPL 0, and with fewer than two waypoints in FPL 0 no waypoint is active
                //(checked in the KLN 89 trainer, 2026-11-27, #497)
                this.navState.activeWaypoint.activateFpl0();
            } else {
                const fromCoords: LatLonInterface = this.navState.activeWaypoint.getFromWpt()!;
                //KLN 90B 5-36 item 3: the Direct To behavior applies, but NAV 1 shows no Direct To symbol before the arrow, only
                //the arrow and the active waypoint (checked in the KLN 89 trainer, 2026-11-25, 3 times, #495)
                const from = UserFacilityUtils.createFromLatLon(ICAO.value("U", "XX", "", ""), fromCoords.lat, fromCoords.lon, true);
                const activeIdx = this.navState.activeWaypoint.getActiveFplIdx();
                if (activeIdx >= 0) {
                    const fafIdx = this.getFafCopyIdx(activeIdx);
                    //KLN 90B 5-36: the active copy stays active (#152); KLN 90B 6-11, 6-19: the FAF copy for an IAF or holding point that is the FAF
                    this.navState.activeWaypoint.directToFlightplanIndex(from, fafIdx >= 0 ? fafIdx : activeIdx);
                } else {
                    this.navState.activeWaypoint.directTo(from, active);
                }
            }
        }
        if (wasObs) {
            this.publishObsModeChanged();
        }
    }

    /**
     * KLN 90B 6-11: LEG makes the FAF active at an IAF that is also the FAF; KLN 90B 6-19: the same for a missed approach holding point
     * that is the FAF. Returns the index of the FAF copy for such a leg at idx, -1 otherwise. Which IAF copies count is
     * the maintainer's ruling for #153 (characterization): only an IAF copy directly followed by the FAF copy of the
     * same fix; where other legs lie between the two copies, or the next FAF is another fix, the IAF copy stays active
     */
    private getFafCopyIdx(idx: number): number {
        const legs = this.fpl0.getLegs();
        const leg = legs[idx];
        const next = legs[idx + 1];
        if (leg.fixType === KLNFixType.IAF && next?.fixType === KLNFixType.FAF && sameWaypoint(next.wpt.icaoStruct, leg.wpt.icaoStruct)) {
            return idx + 1;
        }
        if (leg.fixType === KLNFixType.MAHP) {
            //KLN 90B 6-19: the missed approach holding point is also the FAF, which lies earlier in the plan
            return legs.findIndex(l => l.fixType === KLNFixType.FAF && sameWaypoint(l.wpt.icaoStruct, leg.wpt.icaoStruct));
        }
        return -1;
    }

    /**
     * KLN 90B 5-36 When the user switched to ENR-LEG via the MOD 2 page
     */
    public switchToEnrObsMode() {
        const active = this.navState.activeWaypoint.getActiveWpt();
        if (active === null) {
            this.bus.getPublisher<NavEvents>().pub("navMessage", "noActiveWaypoint");
        } else {
            this.forceSwitchToEnrObsMode();
        }
    }

    /**
     * When the user switches the mode via an external switch.
     * TODO: What happens if there is no active waypoint? Is the warning screen from KLN 90B 3-7 only shown during startup or
     * also during normal operation?
     * @param isObsActive
     */
    public setExternalObsMode(isObsActive: boolean) {
        if (isObsActive === this.isObsModeActive()) {
            return;
        }

        if (isObsActive) {
            const active = this.navState.activeWaypoint.getActiveWpt();
            if (active === null) {
                //We cann tell the status line in the warning screen from KLN 90B 3-7 that the device does indeed enter OBS-LEG
                // mode without a waypoint
                this.bus.getPublisher<NavEvents>().pub("navMessage", "noActiveWaypoint")
            }
            this.forceSwitchToEnrObsMode();
        } else {
            this.switchToEnrLegMode();
        }

    }

    /**
     * Sets the OBS course, true, and lays it through the active waypoint. The unit holds the course true (checked in the
     * KLN 89 trainer, 2026-10-25, #425): a change of the variation in use changes the magnetic course shown, not the
     * line. An unchanged course is skipped unless force is set: laying the same course again would make a new direct-to
     * each time. Entering OBS, a Direct To and ACTIVATE force it, because the course must be laid even when it did not
     * change (KLN 90B 5-36, 5-37; #122, #154)
     */
    public setObsTrue(obsTrue: Degrees, force: boolean = false): void {
        if (!force && obsTrue === this.navState.obsTrue) {
            return;
        }

        this.navState.obsTrue = obsTrue;
        const active = this.navState.activeWaypoint.getActiveWpt();
        if (active === null) {
            return;
        }
        const toPoint = new GeoPoint(active.lat, active.lon);
        const bearing = obsTrue - 180;

        toPoint.offset(bearing, UnitType.NMILE.convertTo(1000, UnitType.GA_RADIAN));
        const from = UserFacilityUtils.createFromLatLon(ICAO.value("U", "XX", "", ""), toPoint.lat, toPoint.lon, true);
        const activeIdx = this.navState.activeWaypoint.getActiveFplIdx();
        if (activeIdx >= 0) {
            this.navState.activeWaypoint.directToFlightplanIndex(from, activeIdx);
        } else {
            this.navState.activeWaypoint.directTo(from, active);
        }

    }

    /**
     * Sets the OBS course from a magnetic one (the indicator, the knob), converted with the OBS variation in use now (#425)
     */
    public setObs(obsMag: Degrees, force: boolean = false): void {
        this.setObsTrue(this.magvar.magToTrue(obsMag, this.magvar.getMagvarForObs(this.navState.activeWaypoint.getActiveWpt())), force);
    }

    /**
     * A true course set on the unit: a Direct To or ACTIVATE in OBS, and the course the unit chooses on entering OBS with
     * a driven indicator. KLN 90B 5-35, 5-37: a driven indicator is slewed to it, so the output is written at once: the aircraft
     * gets the course without waiting for the next tick, and a turn of the indicator since the last output is overwritten
     * instead of being read back over the course at the next tick (#261)
     */
    public setObsTrueOnUnit(obsTrue: Degrees, force: boolean = false): void {
        this.setObsTrue(obsTrue, force);
        this.writeObsOutput();
    }

    /**
     * A magnetic course set on the unit: MOD 2, NAV 3, Super NAV 5. The output is written at once, as in setObsTrueOnUnit
     */
    public setObsOnUnit(obsMag: Degrees, force: boolean = false): void {
        this.setObs(obsMag, force);
        this.writeObsOutput();
    }

    /**
     * Writes the OBS course at once. Not during the self-test, whose fixed course NavCalculator writes (KLN 90B 3-4,
     * #604): the external switch can enter OBS mode then
     */
    private writeObsOutput(): void {
        if (!this.navState.isSelfTestActive) {
            this.sensors.out.setObs(this.getObsMag());
        }
    }

    /**
     * One click of the knob on the OBS course (MOD 2, NAV 3, Super NAV 5, KLN 90B 5-35): the course shown plus or minus one as a
     * whole magnetic degree, so a held fraction is lost (checked in the KLN 89 trainer, 2026-10-25, #425)
     */
    public stepObs(clicks: 1 | -1): void {
        this.setObsOnUnit(NavMath.normalizeHeading(roundBearing(this.getObsMag()) + clicks));
    }

    public isObsModeActive(): boolean {
        return isObsMode(this.navState.navmode);
    }

    public getDtkOrObsMagnetic(): number | null {
        if (this.isObsModeActive()) {
            return this.getObsMag();
        }
        return this.magvar.trueToMag(this.navState.desiredTrack, this.magvar.getNavigationMagvar());
    }

    public getDtkOrObsTrue(): number | null {
        if (this.isObsModeActive()) {
            return this.getObsTrue();
        }
        if (this.navState.desiredTrack === null) {
            return null;
        }

        return this.navState.desiredTrack;
    }

    /**
     * The OBS course, true, as the unit holds it (#425)
     */
    public getObsTrue(): Degrees {
        return this.navState.obsTrue;
    }

    /**
     * The OBS course, magnetic, as the unit shows it and sends it to the indicator: the true course with the OBS
     * variation in use now (getMagvarForObs), in [0, 360) (#425)
     */
    public getObsMag(): Degrees {
        return this.trueToObsMag(this.navState.obsTrue);
    }

    /**
     * A true course as the unit would show it: magnetic, with the OBS variation of the active waypoint (getMagvarForObs),
     * in [0, 360) (#425, #435)
     */
    public trueToObsMag(obsTrue: Degrees): Degrees {
        return this.magvar.trueToMag(obsTrue, this.magvar.getMagvarForObs(this.navState.activeWaypoint.getActiveWpt()));
    }

    /**
     * Whether the OBS course is the indicator's: the unit reads an indicator it cannot drive (Input.ObsSource, with
     * Output.ObsTarget 0), and the indicator is readable now. KLN 90B 5-37 and the maintainer's ruling of 2026-10-26: the indicator's
     * course is the input and the unit only reads it (#435)
     */
    public isObsReadFromIndicator(): boolean {
        return this.planeSettings.output.obsTarget === 0 && this.sensors.in.obsMag !== null;
    }

    /**
     * The bearing to the active waypoint as NAV 1 and its relatives show it, magnetic. In OBS mode it is the bearing at the
     * waypoint with the variation of the waypoint, the frame of the OBS course (the KLN 89 trainer, 2026-10-25, #371);
     * in LEG mode the bearing at the aircraft with the variation of the navigation (getNavigationMagvar: the variation
     * there, unless a unit overrides it). Null without a bearing
     */
    public getBearingToActiveMag(): Degrees | null {
        if (this.isObsModeActive()) {
            return this.magvar.trueToMag(this.navState.bearingAtActive, this.magvar.getMagvarForObs(this.navState.activeWaypoint.getActiveWpt()));
        }
        return this.magvar.trueToMag(this.navState.bearingToActive, this.magvar.getNavigationMagvar());
    }

    /**
     * The actual track as NAV 3 and its relatives show it, magnetic, null below the ground speed for a track (KLN 90B 3-32). In
     * OBS mode with the variation of the active waypoint (the KLN 89 trainer, 2026-10-25, #371), in LEG mode with the
     * variation of the navigation (getNavigationMagvar: the variation at the aircraft, unless a unit overrides it)
     */
    public getTrackMag(): Degrees | null {
        const track = this.sensors.in.gps.getTrackTrueRespectingGroundspeed();
        if (this.isObsModeActive()) {
            return this.magvar.trueToMag(track, this.magvar.getMagvarForObs(this.navState.activeWaypoint.getActiveWpt()));
        }
        return this.magvar.trueToMag(track, this.magvar.getNavigationMagvar());
    }

    private forceSwitchToEnrObsMode() {
        const wasObs = this.isObsModeActive();
        this.navState.activeWaypoint.clearTurnStack();

        //KLN 90B 6-3 Switching to OBS cancels an active approach
        const isApproach = this.navState.navmode === NavMode.APR_LEG || this.navState.navmode === NavMode.ARM_LEG;
        this.setMode(isApproach ? NavMode.ARM_OBS : NavMode.ENR_OBS);

        this.layObsCourseOnActiveLeg();
        if (!wasObs) {
            this.publishObsModeChanged();
        }
    }

    /**
     * Not cached: a subscriber made later, as at a boot, hears no switch that happened before it
     */
    private publishObsModeChanged(): void {
        this.bus.getPublisher<ModeEvents>().pub("obsModeChanged", this.isObsModeActive(), false, false);
    }

    /**
     * Chooses the OBS course for the active leg and lays it through the active waypoint: on entering OBS mode, and when
     * OBS mode without an active waypoint gets a leg of FPL 0 (#537: checked in the KLN 89 trainer, 2026-11-25, the course
     * became the leg's course at the waypoint, so the deviation is the leg's). The indicator's course where the unit reads
     * one it cannot drive (KLN 90B 5-37, #435), otherwise the course of the path at the active waypoint
     */
    public layObsCourseOnActiveLeg(): void {
        const active = this.navState.activeWaypoint.getActiveWpt();
        const obsIndicator = this.sensors.in.obsMag;
        if (obsIndicator !== null && this.isObsReadFromIndicator()) {
            this.setObs(obsIndicator, true);
        } else if (active !== null) {
            //KLN 90B 5-36: the course of the current path at the active waypoint, so that the course laid through it is the leg
            //itself and the deviation is kept on any leg length (#151). A degenerate path (TO and FROM the same
            //waypoint, #67) falls back to the DTK or the bearing, and with the aircraft on the waypoint, where there is no
            //bearing, to the course held (#426). The waypoint is taken to its closest point on the path first: the end fix
            //of a DME arc is a database fix and need not lie on the arc circle, and bearingAt throws for a point off the
            //circle (as in NavCalculator)
            const fromPath = this.navState.activeWaypoint.getFromLeg()?.path;
            const pathCourse = fromPath !== undefined && fromPath.isValid() ? fromPath.bearingAt(fromPath.closest(active, VEC3_CACHE)) : NaN;
            const obsTrue = isNaN(pathCourse) ? (this.navState.desiredTrack ?? this.navState.bearingToActive ?? this.navState.obsTrue) : pathCourse;

            this.setObsTrueOnUnit(obsTrue, true);
        }
    }

    public tick(): void {
        //The second since the last calculation moves a ramp of the scale on, before this one may start another
        this.navState.cdiScale.advance(TICK_TIME_CALC / 1000);
        //#453: a key may have left APR or ARM since the last tick (GPS APR, Direct To, OBS)
        this.clearIntegrityStateOfOtherModes();
        const apt = this.getApproachApt();
        switch (this.navState.navmode) {
            case NavMode.ENR_LEG:
                this.checkSwitchEnrToArmMode(apt);
                break;
            case NavMode.ENR_OBS:
                this.checkSwitchEnrToArmMode(apt);
                this.readObsIndicator();
                break;
            case NavMode.ARM_LEG:
                if (apt === null) {
                    this.setMode(NavMode.ENR_LEG);
                } else {
                    this.checkSwitchAprArmToActive();
                }
                break;
            case NavMode.ARM_OBS:
                if (apt === null) {
                    this.setMode(NavMode.ENR_OBS);
                } else {
                    this.readObsIndicator();
                }
                break;
            case NavMode.APR_LEG:
                if (apt === null) {
                    this.setMode(NavMode.ENR_LEG);
                } else if (this.isApproachReplaced()) {
                    //Another approach in FPL 0: en route, from where the next calculation arms it within 30 NM of its airport (the
                    //KLN 89 trainer, 2026-12-29, #670)
                    this.setMode(NavMode.ENR_LEG);
                } else if (this.getApproachMapIfAhead() === null) {
                    //This shouldn't really happen, but users are evil so better check... The scale ramps from 0.30 to 1 (#671). The KLN 89
                    //trainer has no such rule (2026-12-29): with a Direct To past the MAP that is canceled it comes to the same
                    console.warn("MAP not found, switching to arm", this.navState.activeWaypoint.getActiveFplIdx(), this.fpl0);
                    this.setMode(NavMode.ARM_LEG);
                }
                if (this.navState.navmode === NavMode.APR_LEG) {
                    this.updateIntegrityFlag();
                }
                break;
        }
        //This tick may have left APR or ARM itself
        this.clearIntegrityStateOfOtherModes();
        this.updateScale();
        this.navState.cdiScale.latchShown(); //The scale field follows once a second, with the scale of this calculation
    }

    /**
     * The CDI scale in each calculation: the step again, because the distance to the airport and the self-test change it without the mode, and
     * the law of approach active, from the calculation on in which that begins. The self-test sets 5 NM at once, whatever ran before it
     */
    private updateScale(): void {
        const cdiScale = this.navState.cdiScale;
        if (this.navState.isSelfTestActive) {
            cdiScale.resetForPowerOn();
            return;
        }
        cdiScale.setUnitStep(this.unitStep());
        if (this.navState.navmode === NavMode.APR_LEG) {
            const faf = this.navState.activeWaypoint.getActiveFafLeg();
            const gps = this.sensors.in.gps;
            const dist = faf === null ? null : UnitType.GA_RADIAN.convertTo(gps.coords.distance(faf.wpt), UnitType.NMILE);
            cdiScale.updateLaw(dist, gps.groundspeed);
        }
    }

    /**
     * #453, KLN 90B 6-20, B-1, B-3: in APR the navigation is flagged at once when the fix is lost, and when RAIM has been unavailable
     * for the approach limit (0.3 NM) for APR_RAIM_FLAG_DELAY. The flag stays until the mode leaves APR, even when the fix
     * or RAIM comes back: GPS APR brings the navigation back for the missed approach (KLN 90B 6-20). #460, #465: a bad range RAIM
     * detects for the approach limit flags it at once too, as a lost fix does (Gps.rangeErrorDetected). It is asked after
     * the count, so that the count runs on every tick it ran before
     */
    private updateIntegrityFlag(): void {
        const gps = this.sensors.in.gps;
        const hal = halForMode(NavMode.APR_LEG);
        this.navState.integrityFlag ||= !gps.isValid()
            || this.navState.aprRaimLoss.update(raimStatus(gps.solution, hal) !== Raim.Available, gps.timeZulu.getTimestamp())
            || gps.rangeErrorDetected(hal);
    }

    /** #453: the integrity flag belongs to APR and the inhibit of the ACTV gate to ARM */
    private clearIntegrityStateOfOtherModes(): void {
        if (this.navState.navmode !== NavMode.APR_LEG) {
            this.navState.integrityFlag = false;
            this.navState.aprRaimLoss.reset();
        }
        if (this.navState.navmode !== NavMode.ARM_LEG) {
            this.navState.aprIntegrityInhibit = false;
        }
    }

    /**
     * Takes the course of the indicator the unit reads (Input.ObsSource) when the pilot turned it (KLN 90B 5-35). It is a turn
     * only when it differs from the unit's magnetic course and, with an indicator the unit drives (Output.ObsTarget), also
     * from the course last sent to it: when the variation in use changes without a course set on the unit (a SET 2
     * entry, the edge of the coverage area), a driven indicator still shows the old number until the output at the end of
     * this tick slews it, and reading it back would turn the true course (#261, #425). The indicator also holds whole
     * degrees only, rounded half up, so what it shows of the course last sent is that course as a whole degree, and
     * that echo is the unit's own course as well (#427). Each calculation tick reads the indicator (Sensors) before
     * this, and NavCalculator.setOutput writes the course after it. Courses set on the unit (setObsTrueOnUnit,
     * setObsOnUnit) write the output at once
     */
    private readObsIndicator(): void {
        const obsIn = this.sensors.in.obsMag;
        if (obsIn === null || ModeController.isSameCourse(obsIn, this.getObsMag())) {
            return;
        }
        const sent = this.sensors.out.obsOut;
        //The sim keeps the course as a whole degree, rounded half up, and a course that rounds to 360 reads back as
        //000: the maintainer's sim checks, 2026-10-25 (#427). The unit only sends courses of 0 up to 360, and diffAngle
        //takes 360 and 000 as the same course
        if (this.planeSettings.output.obsTarget !== 0 && sent !== null) {
            const echo = NavMath.normalizeHeading(Math.round(sent));
            if (ModeController.isSameCourse(obsIn, sent) || ModeController.isSameCourse(obsIn, echo)) {
                return;
            }
        }
        this.setObs(obsIn);
    }

    private static isSameCourse(a: Degrees, b: Degrees): boolean {
        return Math.abs(NavMath.diffAngle(a, b)) <= OBS_SAME_COURSE_EPSILON;
    }

    private checkSwitchEnrToArmMode(apt: AirportFacility | null): void {
        const disarmed = this.navState.approachDisarmedLeg;
        if (disarmed !== null) {
            if (disarmed === this.getFirstApproachLeg()) {
                return; //KLN 90B 6-1: the pilot disarmed this approach (#139)
            }
            this.navState.approachDisarmedLeg = null; //The approach was removed, replaced or loaded again
        }
        if (this.isWithinArmDistance(apt)) {
            console.log("Moving to Arm mode");
            this.setMode(this.navState.navmode === NavMode.ENR_OBS ? NavMode.ARM_OBS : NavMode.ARM_LEG);
        }
    }

    private checkSwitchAprArmToActive(): void {
        if (this.navState.navmode !== NavMode.ARM_LEG) {
            return; //No transition for OBS
        }

        if (!this.sensors.in.gps.isValid()) {
            //#453: without a fix the position and the track are frozen and ACTV is impossible,
            //so the gate stops checking; SATELLITE COVERAGE INADEQUATE FOR NAV already says why (KLN 90B B-4)
            this.navState.aprIntegrityInhibit = false;
            return;
        }

        const faf = this.navState.activeWaypoint.getActiveFafLeg();
        if (faf === null) {
            this.navState.aprIntegrityInhibit = false; //#453: the gate stopped checking
            return; //KLN 90B 6-3: only with the FAF active, or the IAF copy of a fix that is IAF and FAF (#129)
        }

        const fafDist = UnitType.GA_RADIAN.convertTo(this.sensors.in.gps.coords.distance(faf.wpt), UnitType.NMILE);
        if (fafDist > 2) {
            this.navState.aprIntegrityInhibit = false; //#453: the gate stopped checking
            return; //Within 2 NM
        }

        const map = this.getApproachMapIfAhead();
        if (map === null) {
            //Problem with the navdata?
            return;
        }

        const fafPoint = new GeoPoint(faf.wpt.lat, faf.wpt.lon);
        const appDtk = fafPoint.bearingTo(map.wpt);

        if (Math.abs(NavMath.diffAngle(appDtk, this.sensors.in.gps.trackTrue)) > 110) {
            return; //Heading towards FAF
        }

        if (!this.checkApproachIntegrity(fafPoint, fafDist, map)) {
            return;
        }

        console.log("Moving to Apr mode");
        //If all this has passed, we switch to approach active
        this.setMode(NavMode.APR_LEG);
    }

    /**
     * #453, KLN 90B 6-3, 6-20: ACTV also needs RAIM available now for the approach limit (0.3 NM), and predicted available at the
     * FAF and at the MAP for their ETAs. A refusal sets aprIntegrityInhibit (KLN 90B B-3: RAIM NOT AVAILABLE APR MODE INHIBITED)
     * and keeps the unit in ARM; the check is made again every APR_INTEGRITY_RETRY while the gate keeps checking. Below
     * 1 kt there is no ETA, and both predictions are for the present time
     */
    private checkApproachIntegrity(fafPoint: GeoPoint, fafDist: number, map: KLNFlightplanLeg): boolean {
        const gps = this.sensors.in.gps;
        const now = gps.timeZulu.getTimestamp();
        //A clock that went back (a time entered on SET 2) does not hold the retry back
        if (this.navState.aprIntegrityInhibit && now >= this.navState.aprIntegrityCheckTime && now - this.navState.aprIntegrityCheckTime < APR_INTEGRITY_RETRY) {
            return false;
        }
        this.navState.aprIntegrityCheckTime = now;

        const hal = halForMode(NavMode.APR_LEG);
        //KLN 90B 5-29: the altitude input as a measurement, as in the live solution. #471: not while rcvrInit (KLN 90B installation manual C-4, 0400) keeps it
        //from the receiver, or the gate would pass on a forecast the receiver cannot meet at the FAF and the MAP
        const altitudeAided = this.sensors.in.airdata.pressureAltitude !== null && !gps.failures.receiverErrors.hostBlocked;
        const gs = gps.groundspeed;
        const msPerNm = gs < 1 ? 0 : HOURS_TO_SECONDS * 1000 / gs;
        const fafEta = now + fafDist * msPerNm;
        const mapEta = fafEta + UnitType.GA_RADIAN.convertTo(fafPoint.distance(map.wpt), UnitType.NMILE) * msPerNm;

        //#460, #465: a bad range RAIM detects for the approach limit is no integrity either (Gps.rangeErrorDetected)
        const available = raimStatus(gps.solution, hal) === Raim.Available
            && !gps.rangeErrorDetected(hal)
            && predictRaim(gps.raimPrediction, fafPoint.lat, fafPoint.lon, fafEta, altitudeAided, hal)
            && predictRaim(gps.raimPrediction, map.wpt.lat, map.wpt.lon, mapEta, altitudeAided, hal);
        this.navState.aprIntegrityInhibit = !available;
        return available;
    }


    /**
     * Whether FPL 0 no longer holds the approach that approach active began for, told by the leg of its MAP. A load makes new leg objects,
     * also the load of the same approach, while an edit around the approach keeps them. Not the first leg: a full FPL 0 may give that up to
     * make room once it is flown (roomSteps), and the MAP is still ahead then (#670)
     */
    private isApproachReplaced(): boolean {
        const active = this.navState.approachActiveLeg;
        return active !== null && !this.fpl0.getLegs().includes(active);
    }

    /**
     * If there is an approach in the Flightplan, then this will return the corresponding airport. Null otherwise
     */
    private getApproachApt(): AirportFacility | null {
        return this.getFirstApproachLeg()?.parentFacility ?? null;
    }

    private getFirstApproachLeg(): KLNFlightplanLeg | null {
        return this.fpl0.getLegs().find(leg => leg.type === KLNLegType.APP) ?? null;
    }

    /**
     * Returns the MAP, but only if it is still ahead of the plane: none without an active waypoint in FPL 0
     * @private
     */
    private getApproachMapIfAhead(): KLNFlightplanLeg | null {
        const activeIdx = this.navState.activeWaypoint.getActiveFplIdx();
        if (activeIdx === -1) {
            return null;
        }
        return this.fpl0.getLegs().slice(activeIdx).find(leg => leg.fixType === KLNFixType.MAP) ?? null;
    }
}