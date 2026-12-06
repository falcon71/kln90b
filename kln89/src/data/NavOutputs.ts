import {EventBus, Facility, LatLonInterface, MagVar, NavMath, SimVarValueType, UnitType} from "@microsoft/msfs-sdk";
import {NavOutputs} from "@klncore/data/navdata/NavSensors";
import {NavMode} from "@klncore/data/NavState";
import {Degrees, Knots, NauticalMiles, Seconds} from "@klncore/data/Units";
import {SignalOutputFilter} from "@klncore/services/SignalOutputFilter";
import {FilteredOutputs} from "@klncore/services/SignalOutputFillterTick";
import {PowerEvent, PowerEventData} from "@klncore/PowerEvent";
import {NULL_OUTPUT, OutputPort} from "../Interconnect";

/**
 * What the navigation engine writes: the sim's GPS SimVars, with the names, units and value rules of the KLN 90B's
 * SensorsOut (kln90b/src/Sensors.ts), which has the real unit's interface behind each of them. All of them go out
 * through the GPS port of the Interconnect, the null port without Output.WriteGPSSimVars.
 *
 * GPS WP CROSS TRK is the D-bar output: the core's SignalOutputFilter, written by the 16 Hz tick
 * (setFilteredOutputs) with the exact output, as the KLN 90B without a failed EEPROM (spec of session 8a, section 6.2).
 *
 * The setters of the outputs the KLN 89 does not have yet (the TO/FROM flag, the OBS course, the mode, the annunciators)
 * do nothing until session 9 builds the unit's outputs.
 */
export class KLN89BNavOutputs implements NavOutputs, FilteredOutputs {

    /** The course last sent to the indicator; the unit sends none yet, but the engine reads what it was given */
    public obsOut: number | null = null;

    private readonly xtkFilter = new SignalOutputFilter();

    constructor(bus: EventBus, private readonly gps: OutputPort) {
        bus.getSubscriber<PowerEvent>().on("powerEvent").handle(evt => this.onPowerChange(evt));
    }

    public setGpsOverriden(): void {
        //Fictional, the sim's claim that this gauge writes the GPS SimVars
        this.gps.write('GPS OVERRIDDEN', SimVarValueType.Bool, true);
    }

    public setXTK(xtk: NauticalMiles | null, scaling: number): void {
        this.xtkFilter.setValue(xtk === null ? 0 : -xtk, scaling);
        this.writeGpsXtk(xtk, scaling);
    }

    private writeGpsXtk(xtk: NauticalMiles | null, scaling: number): void {
        this.gps.write('GPS CDI SCALING', SimVarValueType.Meters, UnitType.NMILE.convertTo(scaling, UnitType.METER));
        //Fictional, no output says whether there is an active waypoint (the KLN 90B's SensorsOut)
        this.gps.write('GPS IS ACTIVE FLIGHT PLAN', SimVarValueType.Bool, xtk !== null);
        this.gps.write('GPS IS ACTIVE WAY POINT', SimVarValueType.Bool, xtk !== null);

        //The unit has no vertical deviation output. Written as constants
        this.gps.write('GPS GSI SCALING', SimVarValueType.Meters, 0);
        this.gps.write('GPS VERTICAL ANGLE', SimVarValueType.Degree, 0);
        this.gps.write('GPS VERTICAL ANGLE ERROR', SimVarValueType.Degree, 0);
        this.gps.write('GPS VERTICAL ERROR', SimVarValueType.Meters, 0);
        this.gps.write('GPS HAS GLIDEPATH', SimVarValueType.Bool, false);
    }

    /**
     * The D-bar output, filtered by its circuit (SignalOutputFilter), so written more often than once per second
     */
    public setFilteredOutputs(): void {
        this.gps.write('GPS WP CROSS TRK', SimVarValueType.Meters, UnitType.NMILE.convertTo(this.xtkFilter.getCurrentValue(), UnitType.METER));
    }

    public setToFrom(_toFrom: boolean | null): void {
        //Session 9
    }

    public setObs(obsMag: number | null): void {
        //What the engine handed over; the unit writes no course until session 9
        this.obsOut = obsMag;
    }

    /**
     * GPS WP DESIRED TRACK is the DTK, magnetic with the variation at the aircraft, and GPS WP TRACK ANGLE ERROR that
     * course less the track, computed in true (the KLN 90B's SensorsOut.setDesiredTrack)
     */
    public setDesiredTrack(dtkTrue: Degrees | null, actualTrack: Degrees | null, magvar: Degrees): void {
        if (dtkTrue === null) {
            this.gps.write('GPS WP TRACK ANGLE ERROR', SimVarValueType.Radians, 0);
            this.gps.write('GPS WP DESIRED TRACK', SimVarValueType.Radians, 0);
        } else {
            if (actualTrack === null) {
                this.gps.write('GPS WP TRACK ANGLE ERROR', SimVarValueType.Radians, 0);
            } else {
                this.gps.write('GPS WP TRACK ANGLE ERROR', SimVarValueType.Radians, UnitType.DEGREE.convertTo(NavMath.diffAngle(actualTrack, dtkTrue), UnitType.RADIAN));
            }
            this.gps.write('GPS WP DESIRED TRACK', SimVarValueType.Radians, UnitType.DEGREE.convertTo(MagVar.trueToMagnetic(dtkTrue, magvar), UnitType.RADIAN));
        }
    }

    /** The bearing for the autopilot; the RMI's bearing (bearingToActive) has no output yet, session 9 */
    public setWpBearing(bearingForAP: Degrees | null, _bearingToActive: Degrees | null, magvar: Degrees): void {
        this.writeGpsWpBearing(bearingForAP, magvar);
    }

    private writeGpsWpBearing(bearingForAP: Degrees | null, magvar: Degrees): void {
        if (bearingForAP === null) {
            this.gps.write('GPS WP BEARING', SimVarValueType.Radians, 0);
            this.gps.write('GPS WP TRUE BEARING', SimVarValueType.Radians, 0);
        } else {
            this.gps.write('GPS WP BEARING', SimVarValueType.Radians, UnitType.DEGREE.convertTo(MagVar.trueToMagnetic(bearingForAP, magvar), UnitType.RADIAN));
            this.gps.write('GPS WP TRUE BEARING', SimVarValueType.Radians, UnitType.DEGREE.convertTo(bearingForAP, UnitType.RADIAN));
        }
    }

    public setDistance(distance: NauticalMiles | null): void {
        this.gps.write('GPS WP DISTANCE', SimVarValueType.Meters, distance === null ? 0 : UnitType.NMILE.convertTo(distance, UnitType.METER));
    }

    public setWPTETE(ete: Seconds | null, eta: Seconds | null): void {
        this.gps.write('GPS WP ETE', SimVarValueType.Seconds, ete ?? 0);
        this.gps.write('GPS WP ETA', SimVarValueType.Seconds, eta ?? 0);
    }

    public setDestETE(ete: Seconds | null, eta: Seconds | null): void {
        this.gps.write('GPS ETE', SimVarValueType.Seconds, ete ?? 0);
        this.gps.write('GPS ETA', SimVarValueType.Seconds, eta ?? 0);
    }

    /** The position, ground speed and track; the integrity warning has no output yet, session 9 */
    public setPos(pos: LatLonInterface | null, speed: Knots | null, track: Degrees | null, magvar: Degrees, _integrityWarning: boolean): void {
        this.gps.write('GPS MAGVAR', SimVarValueType.Radians, UnitType.DEGREE.convertTo(magvar, UnitType.RADIAN));
        this.gps.write('GPS POSITION LAT', SimVarValueType.Degree, pos === null ? 0 : pos.lat);
        this.gps.write('GPS POSITION LON', SimVarValueType.Degree, pos === null ? 0 : pos.lon);
        this.gps.write('GPS GROUND SPEED', SimVarValueType.MetersPerSecond, speed === null ? 0 : UnitType.KNOT.convertTo(speed, UnitType.MPS));
        if (track === null) {
            this.gps.write('GPS GROUND TRUE TRACK', SimVarValueType.Radians, 0);
            this.gps.write('GPS GROUND MAGNETIC TRACK', SimVarValueType.Radians, 0);
        } else {
            this.gps.write('GPS GROUND TRUE TRACK', SimVarValueType.Radians, UnitType.DEGREE.convertTo(track, UnitType.RADIAN));
            this.gps.write('GPS GROUND MAGNETIC TRACK', SimVarValueType.Radians, UnitType.DEGREE.convertTo(MagVar.trueToMagnetic(track, magvar), UnitType.RADIAN));
        }
    }

    /**
     * GPS FLIGHT PLAN WP INDEX is 1-based and never exceeds the count: an index above 0 with a count of 0 crashes MSFS 2024
     * in a hot swap (#462, the KLN 90B's SensorsOut.setWPIndex)
     * @param index the index of the active waypoint in FPL 0, -1 without one
     * @param countTotal the number of FPL 0 legs
     */
    public setWPIndex(index: number, countTotal: number): void {
        this.gps.write('GPS FLIGHT PLAN WP COUNT', SimVarValueType.Number, countTotal);
        this.gps.write('GPS FLIGHT PLAN WP INDEX', SimVarValueType.Number, Math.max(0, Math.min(index + 1, countTotal)));
    }

    public setNextWpt(wpt: Facility | null): void {
        this.gps.write('GPS WP NEXT ID', SimVarValueType.String, wpt === null ? '' : wpt.icaoStruct.ident);
        this.gps.write('GPS WP NEXT LAT', SimVarValueType.Degree, wpt === null ? 0 : wpt.lat);
        this.gps.write('GPS WP NEXT LON', SimVarValueType.Degree, wpt === null ? 0 : wpt.lon);
    }

    public setPrevWpt(wpt: Facility | null): void {
        this.gps.write('GPS WP PREV VALID', SimVarValueType.Bool, wpt !== null);
        this.gps.write('GPS WP PREV ID', SimVarValueType.String, wpt === null ? '' : wpt.icaoStruct.ident);
        this.gps.write('GPS WP PREV LAT', SimVarValueType.Degree, wpt === null ? 0 : wpt.lat);
        this.gps.write('GPS WP PREV LON', SimVarValueType.Degree, wpt === null ? 0 : wpt.lon);
    }

    public setMode(_mode: NavMode, _isSelfTestActive: boolean, _writeObs: boolean): void {
        //Session 9
    }

    public setAnnunTest(_lightOn: boolean): void {
        //Session 9
    }

    /**
     * At every power change, as the KLN 90B's SensorsOut.reset(): claims the GPS and writes the null state of the GPS
     * SimVars, so that a switched-off unit does not leave a GPS-coupled autopilot a frozen DTK and deviation (#462). The
     * ticks write the real values from the next one on. Without Output.WriteGPSSimVars nothing of this happens, as the
     * KLN 90B's reset() returns early. The D-bar's capacitor discharges while the unit is off, either way (the KLN 90B's
     * setPoweredOff)
     */
    private onPowerChange(evt: PowerEventData): void {
        if (this.gps !== NULL_OUTPUT) {
            this.setGpsOverriden();
            //No deviation for the D-bar filter to settle to, and no OBS course
            this.xtkFilter.setValue(0, 5);
            this.obsOut = null;
            this.writeGpsNullState();
        }
        if (!evt.isPowered) {
            this.xtkFilter.reset();
        }
    }

    private writeGpsNullState(): void {
        this.writeGpsXtk(null, 5);
        //The D-bar pin drops to 0 V at once without power (a guess of the KLN 90B's); only the 16 Hz tick writes the
        //deviation, and it stops with the power
        this.gps.write('GPS WP CROSS TRK', SimVarValueType.Meters, 0);
        this.setDesiredTrack(null, null, 0);
        this.writeGpsWpBearing(null, 0);
        this.setDistance(null);
        this.setWPTETE(null, null);
        this.setDestETE(null, null);
        this.setPos(null, null, null, 0, false);
        this.setWPIndex(-1, 0);
        this.setPrevWpt(null);
        this.setNextWpt(null);
    }
}
