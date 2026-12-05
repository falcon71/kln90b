import {SimVarValueType, UserSetting, UserSettingManager} from "@microsoft/msfs-sdk";
import {pressureAlt2IndicatedAlt} from "../data/Conversions";
import {Celsius, Feet, Inhg, Knots} from "../data/Units";
import {CoreUserSettingsTypes} from "../settings/CoreUserSettings";
import {CalcTickable} from "../TickController";
import {AircraftInputPorts} from "./InputPort";
import {InputSettings} from "./InputSettings";

export class Airdata implements CalcTickable {
    public barometer: Inhg = 29.92;
    //Null while a failed input leaves the value missing (#458)
    public tas: Knots | null = 0;
    public mach: number | null = 0;
    public sat: Celsius | null = 0;
    public tat: Celsius | null = 0;
    public pressureAltitude: Feet | null = null;

    private barometersetting: UserSetting<number>;

    constructor(userSettings: UserSettingManager<CoreUserSettingsTypes>, private readonly options: InputSettings, private readonly ports: AircraftInputPorts) {
        this.barometersetting = userSettings.getSetting("barosetting");
        this.barometer = this.barometersetting.get();
    }

    public tick(): void {
        this.barometersetting.set(this.barometer); //Not expensive, when the value doesn't change

        if (!this.options.input.airdata.isInterfaced) {
            if (this.options.input.altimeterInterfaced) {
                //Gray Code. Not very precise
                //Real unit: gray code pressure altitude in 100 ft steps on P901 pins 41-50 = D4, A1, A2, A4, B1, B2, B4,
                //C1, C2, C4 (KLN 90B Installation manual 1-6, 2-7, figure 2-17 sheet 3 on 2-47)
                //A failed encoder leaves the altitude missing, and the receiver without its aiding (#458)
                this.pressureAltitude = this.ports.grayCode.isReceiving ?
                    Math.round(this.ports.grayCode.read('PRESSURE ALTITUDE', SimVarValueType.Feet) / 100) * 100 : null;
            }
            return;
        }
        //Real unit: RS-232 IN, format D, bytes 108-112 barometric setting in hundredths of inHg (KLN 90B Installation manual A-13).
        //No ARINC 429 input: the air data receiver takes no baro label (KLN 90B Installation manual 1-2), and GAMA 11 defines none
        //A failed RS-232 input is as if no baro were transmitted: the barometer keeps its value (#458)
        if (this.ports.rs232In.isReceiving) {
            switch (this.options.input.airdata.baroSource) {
                case 1:
                    this.barometer = this.ports.rs232In.read('KOHLSMAN SETTING HG:1', SimVarValueType.InHG);
                    break;
                case 2:
                    this.barometer = this.ports.rs232In.read('KOHLSMAN SETTING HG:2', SimVarValueType.InHG);
                    break;
            }
        }

        //A failed air data input leaves every value missing (#458)
        if (!this.ports.airdata.isReceiving) {
            this.pressureAltitude = null;
            this.tas = null;
            this.mach = null;
            this.sat = null;
            this.tat = null;
            return;
        }


        //Real unit: pressure altitude, one of
        //- ARINC 429 air data receiver, label 203 altitude (1013.25 mb) (KLN 90B Installation manual 1-2). GAMA 11 gives no
        //  layout for 203; it only lists the label and refers to ARINC 429 itself for it (GAMA 11 page 4-2)
        //- ARINC 429 air data receiver, label 204 baro-corrected altitude instead: BNR, bits 12-28 feet with 1 ft LSB, bit
        //  29 = 1 below sea level (GAMA 11 page 15). The ALT page then needs no baro (KLN 90B Installation manual 2-68)
        //- RS-232 IN, format C or D, bytes 64-69 pressure altitude in feet with a sign (KLN 90B Installation manual A-12), or
        //  format D bytes 114-119 baro-corrected altitude (KLN 90B Installation manual A-13). The 429 value wins when both send it
        //  (KLN 90B Installation manual A-11)
        //- without an air data computer: the gray code above
        this.pressureAltitude = this.ports.airdata.read('PRESSURE ALTITUDE', SimVarValueType.Feet);

        //Real unit: true airspeed, either
        //- ARINC 429 air data receiver, label 210: BNR, bits 14-28 knots with a 0.0625 kt LSB, bit 29 always 0 (GAMA 11
        //  page 16)
        //- RS-232 IN, format C or D, bytes 56-58 TAS in knots (KLN 90B Installation manual A-12)
        this.tas = this.ports.airdata.read('AIRSPEED TRUE', SimVarValueType.Knots);
        //Real unit: Mach, either
        //- ARINC 429 air data receiver, label 205 (KLN 90B Installation manual 1-2). GAMA 11 gives no layout for 205 and refers to
        //  ARINC 429 itself for it (GAMA 11 page 4-2)
        //- RS-232 IN, format C or D, bytes 60-62 Mach in thousandths (KLN 90B Installation manual A-12)
        this.mach = this.ports.airdata.read('AIRSPEED MACH', SimVarValueType.Mach);
        //Real unit: static air temperature, either
        //- ARINC 429 air data receiver, label 213: BNR, bits 18-28 deg C with a 0.25 deg LSB, bit 29 = 1 below zero (GAMA
        //  11 page 16)
        //- RS-232 IN, format C or D, bytes 104-106 SAT in deg C with a sign (KLN 90B Installation manual A-13)
        this.sat = this.ports.airdata.read('AMBIENT TEMPERATURE', SimVarValueType.Celsius);
        //Real unit: total air temperature, either
        //- ARINC 429 air data receiver, label 211 (KLN 90B Installation manual 1-2). GAMA 11 gives no layout for 211 and refers to
        //  ARINC 429 itself for it (GAMA 11 page 4-2)
        //- RS-232 IN, format C or D, bytes 78-80 TAT in deg C with a sign (KLN 90B Installation manual A-12)
        this.tat = this.ports.airdata.read('TOTAL AIR TEMPERATURE', SimVarValueType.Celsius);
    }

    public getIndicatedAlt(): Feet | null {
        if (this.pressureAltitude === null) {
            return null;
        }

        return pressureAlt2IndicatedAlt(this.pressureAltitude, this.barometer);
    }
}
