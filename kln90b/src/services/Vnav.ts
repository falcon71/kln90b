import {isObsMode, NavPageState} from "../data/VolatileMemory";
import {Sensors} from "../Sensors";
import {CalcTickable} from "@klncore/TickController";
import {Flightplan} from "@klncore/data/flightplan/Flightplan";
import {Degrees, Feet, NauticalMiles, Seconds} from "@klncore/data/Units";
import {Facility, GeoPoint, UnitType} from "@microsoft/msfs-sdk";
import {HOURS_TO_SECONDS} from "@klncore/services/KLNNavmath";
import {padInt} from "@klncore/data/NumberFormat";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";

export const enum VnavState {
    Inactive,
    Armed,
    Active
}

export class Vnav implements CalcTickable {

    public state: VnavState = VnavState.Inactive;
    public timeToVnav: Seconds | null = null;
    public advisoryAltitude: Feet | null = null;

    constructor(private readonly navState: NavPageState, private readonly sensors: Sensors, private readonly fpl0: Flightplan) {
    }

    public tick(): void {
        this.advisoryAltitude = null;
        this.timeToVnav = null;
        if (this.navState.nav4VnavWpt === null) {
            this.state = VnavState.Inactive;
            return;
        }
        if (!this.isValidVnavWpt(this.navState.nav4VnavWpt)) {
            //KLN 89 trainer: a sequenced VNAV waypoint resets the inputs as the end of the path does (#73)
            this.state = VnavState.Inactive;
            this.resetInputs();
            return;
        }

        //#514: while the navigation is flagged (a lost fix, or the integrity flag of the approach) the distance is
        //unknown. The state and the inputs stay, the time and the advisory altitude are null (dashes) and the path goes
        //on where the position returns. The KLN 89 trainer cannot lose its position; it counted an active VNAV down to
        //its original start again after a position jump back, so it also keeps the path.
        const distToTarget = this.getDistanceToTarget(this.navState.nav4VnavWpt);
        if (distToTarget === null) {
            return;
        }

        if (this.state === VnavState.Armed) {
            const distToVnav = distToTarget - this.calcDistWithAngle();
            this.timeToVnav = distToVnav / this.sensors.in.gps.groundspeed * HOURS_TO_SECONDS;
            if (!(this.timeToVnav > 0)) { //Also true for NaN, 0 NM at 0 kt: the descent starts where the aircraft is
                this.state = VnavState.Active;
            }
        }

        if (this.state === VnavState.Active) {
            this.advisoryAltitude = this.calcAltitude(distToTarget);
            if ((this.navState.nav4VnavAngle! > 0 && this.advisoryAltitude >= this.navState.nav4SelectedAltitude) //climb
                || (this.navState.nav4VnavAngle! < 0 && this.advisoryAltitude <= this.navState.nav4SelectedAltitude)//descend
            ) {
                this.state = VnavState.Inactive;
                this.resetInputs();
                return;
            }
        }

    }

    public getVnavWaypoint(): Facility | null {
        return this.navState.nav4VnavWpt ?? this.navState.activeWaypoint.getActiveWpt();
    }

    /**
     * The programmed angle, else the computed one; null for a computed angle while the distance is unknown (#514)
     */
    public getAngle(): Degrees | null {
        const altFrom = this.fromAltitude();

        if (this.navState.nav4VnavAngle === null) {
            const vnavWpt = this.getVnavWaypoint();
            if (vnavWpt === null) {
                return 0;
            }

            const dist = this.getDistanceToTarget(vnavWpt);
            if (dist === null) {
                return null;
            }

            return this.calculateAngle(altFrom, this.navState.nav4SelectedAltitude, dist);
        } else {
            return this.navState.nav4VnavAngle;
        }
    }

    public armVnav(): void {
        const angle = this.getAngle();
        //5-8: the cursor over ANGLE starts VNAV; an active VNAV keeps its path while the cursor stays there (#194).
        //An angle that shows 0.0 starts nothing, as the 89 with its VS at 0 (#73). The field shows dashes for an angle
        //of 10 or more and for NaN (#314), and the cursor on the dashes starts nothing: the 89 had no angle limit on its
        //VS field and started nothing on its dashes (trainer 2026-11-27, #501). Only 0.1 to 9.9 as shown starts.
        //No computed angle while the navigation is flagged (null): nothing starts either (#514).
        const tenths = angle === null ? NaN : Math.round(Math.abs(angle) * 10);
        if (angle !== null && this.state === VnavState.Inactive && tenths >= 1 && tenths <= 99) {
            this.navState.nav4VnavAngle = angle;
            this.navState.nav4VnavWpt = this.getVnavWaypoint();
            this.state = VnavState.Armed;
            this.tick();
        }
    }

    /**
     * 5-8 step 5: an angle entered on ANGLE starts VNAV again at that angle, also when the cursor had already started
     * it at the displayed angle (#418).
     * 5-7: VNAV programs an ascent or a descent. The pilot enters only the digits; the sign follows from the altitude
     * difference: - when SEL is below IND (or FR), + when above (AVsoftech KLN 90B trainer, unreliable, the maintainer
     * 2026-11-29, #515). Equal altitudes give +, our choice to match the trainer's +0.0. The sign is set here only: a
     * programmed angle keeps it when the aircraft later crosses SEL (same trainer check).
     * @param size the entered angle; its sign is ignored
     */
    public setAngle(size: Degrees): void {
        const magnitude = Math.abs(size);
        this.navState.nav4VnavAngle = this.navState.nav4SelectedAltitude < this.fromAltitude() ? -magnitude : magnitude;
        this.state = VnavState.Inactive;
        this.armVnav();
    }

    public disarmVnav(): void {
        this.navState.nav4VnavAngle = null;
        this.state = VnavState.Inactive;
    }

    /**
     * C-1: Checks if the waypoint is valid for VNAV
     * @param wpt
     */
    public isValidVnavWpt(wpt: Facility): boolean {
        const fplIdx = this.navState.activeWaypoint.getActiveFplIdx();
        const active = this.navState.activeWaypoint.getActiveWpt();
        if (active === null) {
            return false;
        }
        if (fplIdx === -1 || isObsMode(this.navState.navmode)) { //Direct to or OBS, wpt must be the active waypoint
            return sameWaypoint(wpt.icaoStruct, active.icaoStruct)
        } else {
            const isFutureWpt = this.fpl0.getLegs().filter((_, idx) => idx >= fplIdx).some(l => sameWaypoint(l.wpt.icaoStruct, wpt.icaoStruct));
            if (!isFutureWpt) {
                return false;
            }
        }
        return true;
    }

    public formatDuration(duration: Seconds | null): string {
        if (duration === null) {
            return "--:--";
        }

        //Round to whole seconds before splitting, 539.6 s would show 8:60 otherwise
        const totalSeconds = Math.round(duration);
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;

        if (minutes === 0) {
            return `  :${padInt(seconds, 2)}`;
        } else {
            return `${minutes.toString().padStart(2, " ")}:${padInt(seconds, 2)}`;
        }
    }

    /**
     * KLN 89 trainer: at the end of the path the inputs reset: the from altitude becomes the selected one, the offset
     * and the VS 0, the waypoint the active one; the selected altitude stays. Here the programmed angle goes, so ANGLE
     * shows the computed angle again (#73)
     * @private
     */
    private resetInputs(): void {
        this.navState.nav4VnavAngle = null;
        this.navState.nav4VnavDist = 0;
        this.navState.nav4VnavWpt = null;
        this.navState.nav4FromAlt = this.navState.nav4SelectedAltitude;
    }

    /**
     * 5-7 NOTE: the indicated altitude, or the FR altitude entered on NAV 4 without an altitude input
     * @private
     */
    private fromAltitude(): Feet {
        return this.sensors.in.airdata.getIndicatedAlt() ?? this.navState.nav4FromAlt;
    }

    /**
     * Returns the distance, the descent needs with the required angle
     * @private
     */
    private calcDistWithAngle() {
        const altFrom = this.fromAltitude();
        const distHeight: NauticalMiles = UnitType.FOOT.convertTo(this.navState.nav4SelectedAltitude - altFrom, UnitType.NMILE);
        return 1 / ((Math.tan(this.navState.nav4VnavAngle! * Avionics.Utils.DEG2RAD) / distHeight));
    }

    /**
     * Returns the advisory altitude at the given distance
     * @param dist
     * @private
     */
    private calcAltitude(dist: NauticalMiles): Feet {
        return this.navState.nav4SelectedAltitude - Math.tan(this.navState.nav4VnavAngle! * Avionics.Utils.DEG2RAD) * UnitType.NMILE.convertTo(dist, UnitType.FOOT);
    }

    /**
     * Calculates the angle to descend in the given distance
     * @param altFrom
     * @param altTo
     * @param distance
     * @private
     */
    private calculateAngle(altFrom: Feet, altTo: Feet, distance: NauticalMiles): Degrees {
        const distHeight: NauticalMiles = UnitType.FOOT.convertTo(altTo - altFrom, UnitType.NMILE);
        return Math.atan(distHeight / distance) * Avionics.Utils.RAD2DEG;
    }

    /**
     * Returns the distance from the current position to the given waypoint.
     * This function assumes, that the WPT is either the active waypoint or it is a future WPT in the FPL.
     * Null while the navigation is flagged and the distance to the active waypoint is unknown (#514).
     * @param target
     * @private
     */
    private getDistanceToTarget(target: Facility): NauticalMiles | null {
        console.assert(this.isValidVnavWpt(target), "VNAV Wpt is not valid", target);
        if (this.navState.distToActive === null) {
            return null;
        }
        const activeWpt = this.navState.activeWaypoint.getActiveWpt()!;
        if (sameWaypoint(activeWpt.icaoStruct, target.icaoStruct)) {
            return this.navState.distToActive - this.navState.nav4VnavDist;
        } else {
            let dist = this.navState.distToActive - this.navState.nav4VnavDist;
            const legs = this.fpl0.getLegs();
            const fplIdx = this.navState.activeWaypoint.getActiveFplIdx();
            for (let i = fplIdx + 1; i < legs.length; i++) {
                const prev = legs[i - 1];
                const next = legs[i];
                dist += UnitType.GA_RADIAN.convertTo(new GeoPoint(prev.wpt.lat, prev.wpt.lon).distance(next.wpt), UnitType.NMILE);
                if (sameWaypoint(next.wpt.icaoStruct, target.icaoStruct)) {
                    return dist;
                }
            }
            throw new Error(`VNAV Wpt is not valid${target.icaoStruct}`);
        }
    }
}