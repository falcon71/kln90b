import {LVarNames} from "../LVars";
import {EventBus, Facility, LatLonInterface, MagVar, NavMath, SimVarValueType, UnitType} from "@microsoft/msfs-sdk";
import {NavOutputs} from "@klncore/data/navdata/NavSensors";
import {NavMode} from "@klncore/data/NavState";
import {Degrees, Knots, NauticalMiles, Seconds} from "@klncore/data/Units";
import {SignalOutputFilter} from "@klncore/services/SignalOutputFilter";
import {FilteredOutputs} from "@klncore/services/SignalOutputFillterTick";
import {PowerEvent, PowerEventData} from "@klncore/PowerEvent";
import {Interconnect, OutputPort} from "../Interconnect";
import {Hardware} from "../Hardware";
import {toFromOutput} from "./ToFromOutput";

//"Real unit:" comments say how a real KLN 89 puts out each value. Pins and RS-232 items are those of the KLN 89's
//installation manual (IM): the signals in 1-2 to 1-4, the pins in 2-4 to 2-8, the RS-232 output in appendix A, A-8 to
//A-13. The KLN 89 has no ARINC 429 (spec of session 9, section 2), so where the KLN 90B's SensorsOut names a label, a
//value here has its RS-232 item, its analog pin, or is fictional.

/**
 * What the navigation engine writes, the KLN 89's counterpart of the KLN 90B's SensorsOut (kln90b/src/Sensors.ts): the
 * sim's GPS SimVars, with the names, units and value rules of SensorsOut, each through the port of the interface the
 * real unit uses for it (Interconnect, spec of session 9, section 4), and through Interconnect.gps(), which drops them
 * without Output.WriteGPSSimVars.
 *
 * GPS WP CROSS TRK is the D-bar output: the core's SignalOutputFilter, written by the 16 Hz tick
 * (setFilteredOutputs) with the exact output, as the KLN 90B without a failed EEPROM (spec of session 8a, section 6.2).
 */
export class KLN89BNavOutputs implements NavOutputs, FilteredOutputs {

    /** The course last handed over by the engine, magnetic; the KLN 89 drives no course pointer, but the engine reads it */
    public obsOut: number | null = null;

    /** The engine's TO/FROM of this calculation, kept for the band of the TO/FROM output (setWpBearing) */
    private toFrom: boolean | null = null;
    /** Whether the desired course of this calculation is the tangent of a DME arc, kept for the TO/FROM output (setWpBearing) */
    private onArc = false;
    /** The desired course of this calculation, true, kept for the band of the TO/FROM output (setWpBearing) */
    private dtkTrue: Degrees | null = null;

    private readonly xtkFilter = new SignalOutputFilter();
    /** The scale last written to GPS CDI SCALING, NM (setCarriedXtk) */
    private writtenScaling: NauticalMiles | null = null;

    /** Whether the tone generator's pattern sounds; one part of the altitude alert output (setAltitudeAlert) */
    private alertPatternActive = false;
    /** Whether the self test lights the lamp; the other part of the output (setAltitudeAlertSelfTest) */
    private alertSelfTestLamp = false;
    /** The value last written to L:KLN90B_EmergencyBatteryInUse, null before the boot's */
    private emergencyBatteryInUse: boolean | null = null;

    constructor(bus: EventBus, private readonly interconnect: Interconnect, private readonly hardware: Hardware, private readonly lvars: LVarNames) {
        bus.getSubscriber<PowerEvent>().on("powerEvent").handle(evt => this.onPowerChange(evt));
        //The boot claims the GPS SimVars and writes their null state, as the KLN 90B's SensorsOut constructor, so that a
        //GPS-coupled autopilot does not follow another unit's values until the first power change (spec of session 9,
        //section 7.4)
        this.claimGps();
        this.setRs232Transmitting(false);
        this.setEmergencyBatteryInUse(false);
    }

    /** Tells the aircraft whether the unit runs on its emergency battery; written at the boot and at a change */
    public setEmergencyBatteryInUse(inUse: boolean): void {
        if (inUse !== this.emergencyBatteryInUse) {
            this.emergencyBatteryInUse = inUse;
            //Real unit: fictional, the unit has no such output. It stands for the current the aircraft's battery then delivers
            this.interconnect.sim.write(this.lvars.EMERGENCY_BATTERY_IN_USE, SimVarValueType.Bool, inUse);
        }
    }

    /**
     * Says whether the RS-232 output transmits: false at the construction and at every power change, true when the boot
     * ends (PageManager.startMainPage). The RS-232 output always carries the navigation data on the KLN 89, so no routing
     * condition applies (the KLN 90B's TransmitterStatus)
     */
    public setRs232Transmitting(on: boolean): void {
        //Real unit: fictional, no pin says whether a transmitter sends. Through the sim port, which never fails, and not
        //through gps(): the LVar is no GPS SimVar, so it is written without Output.WriteGPSSimVars too
        this.interconnect.sim.write(this.lvars.RS232_OUTPUT_TRANSMITTED, SimVarValueType.Bool, on);
    }

    /** Lights or darkens the MSG annunciator; the status column's display tick calls it, which knows the flash phase */
    public setMessageLight(lightOn: boolean): void {
        //Real unit: the MSG annunciator, P891-16, pulled low (sinks up to 250 mA) to light a remote lamp, open when off
        //(IM 1-3, 2-5). It is on whenever the M prompt is on (3-66): flashing with an unread message, steady with only read
        //ones, and steady during the self test (the sample flight manual supplement of IM appendix B)
        this.interconnect.msgAnnunciator.write(this.lvars.MSG_LIGHT, SimVarValueType.Bool, lightOn);
    }

    /** Lights or darkens the WPT annunciator; the status column's display tick calls it, which knows the flash phase */
    public setWptAlertLight(lightOn: boolean): void {
        //Real unit: the WPT annunciator, P891-15, pulled low (sinks up to 250 mA) to light a remote lamp, open when off
        //(IM 1-3, 2-5). It flashes during the waypoint alert before a turn, is steady from the start of the turn, and
        //steady while the alert is on during the self test, which the engine sets (3-66, the sample flight manual supplement of IM appendix B)
        this.interconnect.wptAnnunciator.write(this.lvars.WPT_LIGHT, SimVarValueType.Bool, lightOn);
    }

    /** Writes the SET 9 volume of the altitude alert's tone, 0 to 99; the tone generator calls it at its construction and at each change */
    public setAlertVolume(volume: number): void {
        //Real unit: the level of the tone on P892-15 and P892-16 ALT ALERT AUDIO, which the volume of SET 9 sets (IM 1-3,
        //1-4, 2-6). The sim gauge cannot set the loudness of a sound, so the aircraft reads the setting from the LVar
        this.interconnect.altitudeAlertAudio.write(this.lvars.ALERT_VOLUME, SimVarValueType.Number, volume);
    }

    /**
     * Says whether a pattern of the altitude alert's tones sounds; the tone generator's alert sink calls it. The output
     * is lit while a pattern sounds or the self test lights the lamp, written in one place
     */
    public setAltitudeAlert(active: boolean): void {
        this.alertPatternActive = active;
        this.writeAltitudeAlert();
    }

    /**
     * Says whether the self test lights the altitude alert annunciator; the status column's display tick calls it with the
     * rule of the other two lamps, and with whether alerting is installed. A change only writes
     */
    public setAltitudeAlertSelfTest(lightOn: boolean): void {
        if (lightOn === this.alertSelfTestLamp) {
            return;
        }
        this.alertSelfTestLamp = lightOn;
        this.writeAltitudeAlert();
    }

    private writeAltitudeAlert(): void {
        //Real unit: the altitude alert annunciator, P891-19 ALT ALERT, pulled low to sound a Sonalert or light a remote lamp,
        //unless the pin is strapped to ground (IM 1-3, 2-5, 2-7, 2-62). Active while the tones sound and during the self
        //test (the sample flight manual supplement of IM appendix B)
        this.interconnect.altitudeAlertAnnunciator.write(this.lvars.ALT_ALERT, SimVarValueType.Bool, this.alertSelfTestLamp || this.alertPatternActive);
    }

    public setGpsOverriden(): void {
        //Real unit: fictional, the sim's claim that this gauge writes the GPS SimVars
        this.interconnect.gps(this.interconnect.sim).write('GPS OVERRIDDEN', SimVarValueType.Bool, true);
    }

    public setXTK(xtk: NauticalMiles | null, scaling: number): void {
        this.setFilterInput(xtk, scaling);
        this.writeGpsXtk(xtk, scaling);
    }

    /**
     * #643: the cross track between two calculations: the D-bar's input ten times a second, and the scale only when it changed. The rest of
     * writeGpsXtk belongs to the calculation
     */
    public setCarriedXtk(xtk: NauticalMiles | null, scaling: NauticalMiles): void {
        this.setFilterInput(xtk, scaling);
        if (scaling !== this.writtenScaling) {
            this.writeGpsScaling(scaling);
        }
    }

    private setFilterInput(xtk: NauticalMiles | null, scaling: NauticalMiles): void {
        this.xtkFilter.setValue(xtk === null ? 0 : -xtk, scaling);
    }

    private writeGpsScaling(scaling: NauticalMiles): void {
        //Real unit: the scale of the lateral deviation, P892-11 +L against P892-12 +R (IM 1-3, 2-6). No pin and no RS-232
        //item sends the scale as a value: it is how far off course the D-bar's full deflection stands
        this.writtenScaling = scaling;
        this.interconnect.gps(this.interconnect.analogNav).write('GPS CDI SCALING', SimVarValueType.Meters, UnitType.NMILE.convertTo(scaling, UnitType.METER));
    }

    private writeGpsXtk(xtk: NauticalMiles | null, scaling: number): void {
        this.writeGpsScaling(scaling);
        //Real unit: the lateral superflag, P892-9: near the bus voltage while the deviation is valid, 3.5 V or less when
        //it is not (IM 1-3, 2-6). Both SimVars stand for it, as the KLN 90B's SensorsOut writes both
        const superflag = this.interconnect.gps(this.interconnect.superflag);
        superflag.write('GPS IS ACTIVE FLIGHT PLAN', SimVarValueType.Bool, xtk !== null);
        superflag.write('GPS IS ACTIVE WAY POINT', SimVarValueType.Bool, xtk !== null);

        //Real unit: fictional, written as constants. The vertical deviation, its flag and its superflag have pins (P891-12
        //and -13, P892-10, -13 and -14), but they are reserved for future use (IM 1-3, 2-5 to 2-7)
        const sim = this.interconnect.gps(this.interconnect.sim);
        sim.write('GPS GSI SCALING', SimVarValueType.Meters, 0);
        sim.write('GPS VERTICAL ANGLE', SimVarValueType.Degree, 0);
        sim.write('GPS VERTICAL ANGLE ERROR', SimVarValueType.Degree, 0);
        sim.write('GPS VERTICAL ERROR', SimVarValueType.Meters, 0);
        sim.write('GPS HAS GLIDEPATH', SimVarValueType.Bool, false);
    }

    /**
     * The D-bar output, filtered by its circuit (SignalOutputFilter), so written more often than once per second
     */
    public setFilteredOutputs(): void {
        //Real unit: the lateral deviation, P892-11 +L against P892-12 +R, a differential pair of +/-300 mV range (IM 1-3,
        //2-6). The digital cross track is RS-232 OUT item G, R or L and nm x 100 (IM A-10), which the sim has no SimVar
        //for apart from this one
        this.interconnect.gps(this.interconnect.analogNav).write('GPS WP CROSS TRK', SimVarValueType.Meters, UnitType.NMILE.convertTo(this.xtkFilter.getCurrentValue(), UnitType.METER));
    }

    /**
     * Only keeps the engine's values: the TO/FROM output needs the course and the bearing too, which the engine hands
     * over later in the same calculation, so setWpBearing writes it
     */
    public setToFrom(toFrom: boolean | null, onArc: boolean): void {
        this.toFrom = toFrom;
        this.onArc = onArc;
    }

    /**
     * GPS OBS VALUE is the course, magnetic, 0 without one. The KLN 89 drives no course pointer, so nothing else is
     * written: the KLN 90B's K:VOR1_SET stands for an ARINC 429 label, and the KLN 89 has no ARINC 429
     */
    public setObs(obsMag: number | null): void {
        this.obsOut = obsMag;
        //Real unit: RS-232 OUT item I desired track, which in OBS mode is the selected course, magnetic, in tenths of a
        //degree (IM A-10)
        this.interconnect.gps(this.interconnect.rs232Out).write('GPS OBS VALUE', SimVarValueType.Degree, obsMag === null ? 0 : obsMag);
    }

    /**
     * GPS WP DESIRED TRACK is the DTK, magnetic with the variation of the navigation (KLN89BMagvar.getNavigationMagvar:
     * the variation at the aircraft, or an approach's while its waypoint is active), and GPS WP TRACK ANGLE ERROR that
     * course less the track, computed in true (the KLN 90B's SensorsOut.setDesiredTrack)
     */
    public setDesiredTrack(dtkTrue: Degrees | null, actualTrack: Degrees | null, magvar: Degrees): void {
        this.dtkTrue = dtkTrue;
        const rs232 = this.interconnect.gps(this.interconnect.rs232Out);
        //Real unit: GPS WP TRACK ANGLE ERROR is fictional. No item carries it; a receiver can subtract item C magnetic
        //track from item I desired track (IM A-9, A-10)
        //Real unit: GPS WP DESIRED TRACK is RS-232 OUT item I desired track, magnetic, in tenths of a degree, the selected
        //course in OBS mode, dashed while the nav flag is set (IM A-10)
        if (dtkTrue === null) {
            rs232.write('GPS WP TRACK ANGLE ERROR', SimVarValueType.Radians, 0);
            rs232.write('GPS WP DESIRED TRACK', SimVarValueType.Radians, 0);
        } else {
            if (actualTrack === null) {
                rs232.write('GPS WP TRACK ANGLE ERROR', SimVarValueType.Radians, 0);
            } else {
                rs232.write('GPS WP TRACK ANGLE ERROR', SimVarValueType.Radians, UnitType.DEGREE.convertTo(NavMath.diffAngle(actualTrack, dtkTrue), UnitType.RADIAN));
            }
            rs232.write('GPS WP DESIRED TRACK', SimVarValueType.Radians, UnitType.DEGREE.convertTo(MagVar.trueToMagnetic(dtkTrue, magvar), UnitType.RADIAN));
        }
    }

    /**
     * The TO/FROM output, the RMI's bearing and the autopilot's bearing. NavCalculator.setOutput calls this after
     * setToFrom and setDesiredTrack, the last of the three, so the TO/FROM output is written here, once per calculation,
     * with the course and the bearing of the same calculation
     * @param bearingForAP the bearing for the autopilot, true; on a DME arc the DTK
     * @param bearingToActive the bearing to the active waypoint, true
     * @param magvar the variation of the navigation: at the aircraft, or an approach's while its waypoint is active
     */
    public setWpBearing(bearingForAP: Degrees | null, bearingToActive: Degrees | null, magvar: Degrees): void {
        //The L:KLN90B_* outputs stand for pins of the unit, so they are written whatever Output.WriteGPSSimVars says
        //Real unit: the TO/FROM pair, P892-32 +TO against P892-33 +FROM, 100 to 900 mV positive for TO and negative for
        //FROM, TO within 85 degrees of the bearing, FROM within 85 degrees of its reciprocal (IM 1-4, 2-8). Its 0 is the
        //lateral flag, P891-10 against P891-11 (IM 1-3, 2-5), so it goes out on the superflag port, with the superflag
        //P892-9 (IM 1-3, 2-6). -1 is the band between, in which the pair shows neither, and which a DME arc does not have
        //(data/ToFromOutput.ts)
        this.interconnect.superflag.write(this.lvars.HSI_TF_FLAGS, SimVarValueType.Enum, toFromOutput(this.toFrom, this.dtkTrue, bearingToActive, this.onArc));
        //Real unit: the OBI bus, P891-7 sync, P891-8 clock, P891-9 data: the bearing to the active waypoint, serial, for
        //the manufacturer's RMIs, or as sine and cosine through a KDA 692 (IM 1-2, 2-4, 2-5). Magnetic, as RS-232 item L
        this.interconnect.obiBus.write(this.lvars.GPS_WP_BEARING, SimVarValueType.Radians, bearingToActive === null ? 0 : UnitType.DEGREE.convertTo(MagVar.trueToMagnetic(bearingToActive, magvar), UnitType.RADIAN));
        this.writeGpsWpBearing(bearingForAP, magvar);
    }

    private writeGpsWpBearing(bearingForAP: Degrees | null, magvar: Degrees): void {
        const rs232 = this.interconnect.gps(this.interconnect.rs232Out);
        //Real unit: GPS WP BEARING is RS-232 OUT item L bearing to the active waypoint, magnetic, in tenths of a degree,
        //dashed while the position flag is set (IM A-10). GPS WP TRUE BEARING is fictional, its true form: no item is
        //true
        if (bearingForAP === null) {
            rs232.write('GPS WP BEARING', SimVarValueType.Radians, 0);
            rs232.write('GPS WP TRUE BEARING', SimVarValueType.Radians, 0);
        } else {
            rs232.write('GPS WP BEARING', SimVarValueType.Radians, UnitType.DEGREE.convertTo(MagVar.trueToMagnetic(bearingForAP, magvar), UnitType.RADIAN));
            rs232.write('GPS WP TRUE BEARING', SimVarValueType.Radians, UnitType.DEGREE.convertTo(bearingForAP, UnitType.RADIAN));
        }
    }

    public setDistance(distance: NauticalMiles | null): void {
        //Real unit: RS-232 OUT item E distance to the active waypoint, nm x 10, dashed while the nav flag is set (IM A-10)
        this.interconnect.gps(this.interconnect.rs232Out).write('GPS WP DISTANCE', SimVarValueType.Meters, distance === null ? 0 : UnitType.NMILE.convertTo(distance, UnitType.METER));
    }

    public setWPTETE(_ete: Seconds | null, _eta: Seconds | null): void {
        //Real unit: nothing. No pin and no RS-232 item of the KLN 89 carries a time to go or an arrival time (IM A-9 to
        //A-12), and an autopilot does not need one, so GPS WP ETE and GPS WP ETA are not written (spec of session 9,
        //section 2)
    }

    public setDestETE(_ete: Seconds | null, _eta: Seconds | null): void {
        //Real unit: nothing, as setWPTETE: RS-232 OUT item l is only the distance to the destination (IM A-11), so GPS
        //ETE and GPS ETA are not written (spec of session 9, section 2)
    }

    /**
     * The position, ground speed and track. The integrity warning is not written: the RS-232 output has a warnings item,
     * a flag when the estimated position error exceeds 3.8 nm (IM A-10), but the sim has no SimVar for it, and the
     * parameter, the RAIM integrity of the KLN 90B's ARINC 429 bit, is not that item. So it stays unused
     */
    public setPos(pos: LatLonInterface | null, speed: Knots | null, track: Degrees | null, magvar: Degrees, _integrityWarning: boolean): void {
        const rs232 = this.interconnect.gps(this.interconnect.rs232Out);
        //Real unit: RS-232 OUT item Q magnetic variation, E or W and tenths of a degree, dashed while the position flag is
        //set (IM A-10)
        rs232.write('GPS MAGVAR', SimVarValueType.Radians, UnitType.DEGREE.convertTo(magvar, UnitType.RADIAN));
        //Real unit: RS-232 OUT items A latitude and B longitude: N/S or E/W, degrees, minutes, hundredths of minutes,
        //dashed while the position flag is set (IM A-9)
        rs232.write('GPS POSITION LAT', SimVarValueType.Degree, pos === null ? 0 : pos.lat);
        rs232.write('GPS POSITION LON', SimVarValueType.Degree, pos === null ? 0 : pos.lon);
        //Real unit: RS-232 OUT item D ground speed in knots, dashed while the position flag is set (IM A-10)
        rs232.write('GPS GROUND SPEED', SimVarValueType.MetersPerSecond, speed === null ? 0 : UnitType.KNOT.convertTo(speed, UnitType.MPS));
        //Real unit: GPS GROUND MAGNETIC TRACK is RS-232 OUT item C magnetic track in degrees, dashed at a low ground speed
        //(IM A-9). GPS GROUND TRUE TRACK is fictional, its true form: no item is true
        if (track === null) {
            rs232.write('GPS GROUND TRUE TRACK', SimVarValueType.Radians, 0);
            rs232.write('GPS GROUND MAGNETIC TRACK', SimVarValueType.Radians, 0);
        } else {
            rs232.write('GPS GROUND TRUE TRACK', SimVarValueType.Radians, UnitType.DEGREE.convertTo(track, UnitType.RADIAN));
            rs232.write('GPS GROUND MAGNETIC TRACK', SimVarValueType.Radians, UnitType.DEGREE.convertTo(MagVar.trueToMagnetic(track, magvar), UnitType.RADIAN));
        }
    }

    /**
     * GPS FLIGHT PLAN WP INDEX is 1-based and never exceeds the count: an index above 0 with a count of 0 crashes MSFS 2024
     * in a hot swap (#462, the KLN 90B's SensorsOut.setWPIndex)
     * @param index the index of the active waypoint in FPL 0, -1 without one
     * @param countTotal the number of FPL 0 legs
     */
    public setWPIndex(index: number, countTotal: number): void {
        const rs232 = this.interconnect.gps(this.interconnect.rs232Out);
        //Real unit: RS-232 OUT item w flight plan waypoint data, one item per waypoint of the active flight plan and at
        //most 25: a waypoint number, a sequence byte with a bit for the last and one for the active waypoint, then the
        //identifier, the packed position and the variation at the waypoint (IM A-11, A-12, A-13). The count is the number
        //of w items, the index the one whose active bit is set
        rs232.write('GPS FLIGHT PLAN WP COUNT', SimVarValueType.Number, countTotal);
        rs232.write('GPS FLIGHT PLAN WP INDEX', SimVarValueType.Number, Math.max(0, Math.min(index + 1, countTotal)));
    }

    public setNextWpt(wpt: Facility | null): void {
        const rs232 = this.interconnect.gps(this.interconnect.rs232Out);
        //Real unit: the active waypoint, either
        //- RS-232 OUT item K active waypoint identifier, five characters (IM A-10)
        //- RS-232 OUT, the item w record whose sequence byte has the active bit: its identifier and packed position (IM
        //  A-11, A-12)
        rs232.write('GPS WP NEXT ID', SimVarValueType.String, wpt === null ? '' : wpt.icaoStruct.ident);
        rs232.write('GPS WP NEXT LAT', SimVarValueType.Degree, wpt === null ? 0 : wpt.lat);
        rs232.write('GPS WP NEXT LON', SimVarValueType.Degree, wpt === null ? 0 : wpt.lon);
    }

    public setPrevWpt(wpt: Facility | null): void {
        const rs232 = this.interconnect.gps(this.interconnect.rs232Out);
        //Real unit: the from waypoint is the RS-232 OUT item w record before the active one (IM A-11, A-12); it has no flag
        //of its own, so GPS WP PREV VALID is whether there is such a record
        rs232.write('GPS WP PREV VALID', SimVarValueType.Bool, wpt !== null);
        rs232.write('GPS WP PREV ID', SimVarValueType.String, wpt === null ? '' : wpt.icaoStruct.ident);
        rs232.write('GPS WP PREV LAT', SimVarValueType.Degree, wpt === null ? 0 : wpt.lat);
        rs232.write('GPS WP PREV LON', SimVarValueType.Degree, wpt === null ? 0 : wpt.lon);
    }

    /**
     * The mode, written as the KLN 90B's SensorsOut.setMode writes it. The core's ModeController arms and activates an
     * approach in FPL 0 since session 18 of the roadmap, and the GPS APR switch (MainPage.approachArmPressed) switches it
     * since session 19a
     * @param isSelfTestActive GPS APPROACH MODE is 3 during the self test, both approach lamps on, and FCS LOC ENG off
     * @param writeObs false while an external LEG/OBS switch sets the sim's OBS state
     * @param chosenScale the step of the CDI scale the mode or the pilot has chosen: FCS LOC ENG is on while it is 0.3
     */
    public setMode(mode: NavMode, isSelfTestActive: boolean, writeObs: boolean, chosenScale: NauticalMiles): void {
        const rs232 = this.interconnect.gps(this.interconnect.rs232Out);
        const approachLamps = this.interconnect.gps(this.interconnect.approachLamps);
        //Real unit: K:GPS_OBS_ON / K:GPS_OBS_OFF is RS-232 OUT item t GPS discretes, character d: leg, Direct To, OBS, or
        //the change from OBS to leg (IM A-12). The KLN 89 has no input for a LEG/OBS switch: OBS is its own button
        //Real unit: GPS IS APPROACH ACTIVE is RS-232 OUT item t GPS discretes, character c: en route, terminal, approach
        //arm or approach active (IM A-12)
        //Real unit: GPS APPROACH MODE (0 en route, 1 armed, 2 active, 3 self test) stands for the approach arm lamp output
        //P891-17 and the approach active lamp output P891-18, each pulled low to light its lamp (IM 1-3, 2-5); 3, both on,
        //is the self test
        let obsActive: boolean;
        let approachActive: boolean;
        let approachMode: number;
        switch (mode) {
            case NavMode.ENR_LEG:
                obsActive = false;
                approachActive = false;
                approachMode = 0;
                break;
            case NavMode.ENR_OBS:
                obsActive = true;
                approachActive = false;
                approachMode = 0;
                break;
            case NavMode.ARM_LEG:
                obsActive = false;
                approachActive = true;
                approachMode = 1;
                break;
            case NavMode.ARM_OBS:
                obsActive = true;
                approachActive = true;
                approachMode = 1;
                break;
            case NavMode.APR_LEG:
                obsActive = false;
                approachActive = true;
                approachMode = 2;
                break;
            default:
                return;
        }
        if (writeObs) {
            //GPS OBS ACTIVE is marked writable in the docs, but appears to be readonly (the KLN 90B's SensorsOut)
            rs232.write(obsActive ? 'K:GPS_OBS_ON' : 'K:GPS_OBS_OFF', SimVarValueType.Bool, true);
        }
        rs232.write('GPS IS APPROACH ACTIVE', SimVarValueType.Bool, approachActive);
        approachLamps.write('GPS APPROACH MODE', SimVarValueType.Enum, isSelfTestActive ? 3 : approachMode);
        //Real unit: FCS LOC ENG, P892-17, active while the CDI scale is 0.3 NM and already during its change from 1.0
        //(IM 2-7). The trainer has it on while 0.3 is the chosen step (2026-12-29): from the first moment of approach active,
        //also when the pilot chose 0.3 in another mode, and off when the ramp out begins. A
        //pin, not a GPS SimVar, so written whatever Output.WriteGPSSimVars says. 0 during the self test is a call of the
        //design (session 19a, section 6): no source names a self-test value for it
        this.interconnect.fcsLocEng.write(this.lvars.FCS_LOC_ENG, SimVarValueType.Bool, !isSelfTestActive && chosenScale === 0.3);
    }

    public setAnnunTest(_lightOn: boolean): void {
        //Real unit: nothing. The KLN 89 has no signal of its own for a lamp test: on the self test its lamp outputs light
        //every lamp themselves (GPS APPROACH MODE 3 in setMode, the WPT and MSG lamps by the status column)
    }

    /**
     * At every power change, as the KLN 90B's SensorsOut.reset(): claims the GPS and writes the null state of the GPS
     * SimVars, so that a switched-off unit does not leave a GPS-coupled autopilot a frozen DTK and deviation (#462). The
     * ticks write the real values from the next one on. The D-bar's capacitor discharges while the unit is off, either
     * way (the KLN 90B's setPoweredOff)
     */
    private onPowerChange(evt: PowerEventData): void {
        //The L:KLN90B_* outputs stand for pins of the unit, not for GPS SimVars, so their null state is written whatever
        //Output.WriteGPSSimVars says, as the KLN 90B's setPoweredOff
        this.toFrom = null;
        this.dtkTrue = null;
        this.interconnect.superflag.write(this.lvars.HSI_TF_FLAGS, SimVarValueType.Enum, 0);
        this.interconnect.obiBus.write(this.lvars.GPS_WP_BEARING, SimVarValueType.Radians, 0);
        this.interconnect.fcsLocEng.write(this.lvars.FCS_LOC_ENG, SimVarValueType.Bool, false);
        this.setMessageLight(false);
        this.setWptAlertLight(false);
        this.alertPatternActive = false;
        this.alertSelfTestLamp = false;
        this.writeAltitudeAlert();
        this.setRs232Transmitting(false);
        this.setEmergencyBatteryInUse(false);
        this.claimGps();
        if (!evt.isPowered) {
            this.xtkFilter.reset();
        }
    }

    /**
     * Claims the GPS and writes the null state of the GPS SimVars: at the boot, at a power change and at the resume from
     * hot swapping (SimVarSync.setDisabled). Without Output.WriteGPSSimVars nothing of this happens, as the KLN 90B's
     * reset() returns early. Nor while the unit is disabled for hot swapping: it has released the GPS to the unit that
     * replaced it, so neither the boot of a unit that is disabled at the load (the KLN 90B's #609) nor a power change (the
     * KLN 90B's #350) claims it
     */
    public claimGps(): void {
        if (!this.interconnect.writesGpsSimVars || this.hardware.isDisabled) {
            return;
        }
        this.setGpsOverriden();
        //No deviation for the D-bar filter to settle to, and no OBS course
        this.xtkFilter.setValue(0, 5);
        this.obsOut = null;
        this.writeGpsNullState();
    }

    /**
     * Writes the null state of the GPS SimVars, through gps(), so nothing without Output.WriteGPSSimVars: by claimGps,
     * and by SimVarSync when the runtime override switches the GPS SimVars on
     */
    public writeGpsNullState(): void {
        this.writeGpsXtk(null, 5);
        //The D-bar pin drops to 0 V at once without power (a guess of the KLN 90B's); only the 16 Hz tick writes the
        //deviation, and it stops with the power
        this.interconnect.gps(this.interconnect.analogNav).write('GPS WP CROSS TRK', SimVarValueType.Meters, 0);
        this.setDesiredTrack(null, null, 0);
        this.writeGpsWpBearing(null, 0);
        this.setDistance(null);
        this.setPos(null, null, null, 0, false);
        this.setWPIndex(-1, 0);
        this.setPrevWpt(null);
        this.setNextWpt(null);
        this.setObs(null);
        //Not setMode, which writes FCS LOC ENG too, a pin and no GPS SimVar. The null state ends the sim's OBS mode
        //(#632), as the KLN 90B's without an external LEG/OBS switch: the KLN 89 has no input for such a switch, so OBS mode
        //is a state of the unit, which a unit that is off does not have and which a power-on returns to leg
        this.interconnect.gps(this.interconnect.rs232Out).write('K:GPS_OBS_OFF', SimVarValueType.Bool, true);
        this.interconnect.gps(this.interconnect.rs232Out).write('GPS IS APPROACH ACTIVE', SimVarValueType.Bool, false);
        this.interconnect.gps(this.interconnect.approachLamps).write('GPS APPROACH MODE', SimVarValueType.Enum, 0);
    }
}
