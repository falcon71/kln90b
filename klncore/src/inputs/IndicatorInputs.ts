import {SimVarValueType} from "@microsoft/msfs-sdk";
import {Degrees} from "../data/Units";
import {AircraftInputPorts} from "./InputPort";
import {InputSettings} from "./InputSettings";

/**
 * What the indicator and the heading source give the unit: the selected course, the heading and whether the GPS is
 * displayed
 */
export class IndicatorInputs {

    public obsMag: number | null = null;
    public headingGyro: Degrees | null = null; //Depends on how the user sets the gyro, but likely magnetic
    public gpsIsNavSource: boolean = false;
    private headingAvailable: boolean = false;

    constructor(private readonly options: InputSettings, private readonly ports: AircraftInputPorts) {
        //Pages and selectors built before the first tick (a force-ready start) see the heading input already (#458)
        this.readHeading();
    }

    /**
     * Reads "the GPS is displayed" and the selected course
     */
    public readIndicator(): void {
        //Real unit: P901 pin 1 GPS DISPLAYED. Open = an indicator's resolver is connected to the KLN, grounded = not
        //displayed. The NAV/GPS relay grounds it in the NAV position (KLN 90B Installation manual 1-6, 2-4, figure 2-17 sheets 4
        //to 6 on 2-49 to 2-53)
        this.gpsIsNavSource = this.ports.gpsDisplayed.read('GPS DRIVES NAV1', SimVarValueType.Bool);

        //Real unit: the selected course, either
        //- the OBS resolver of the CDI/HSI: P901 pin 26 sine in and pin 37 cosine in, excited by the 450 Hz of pin 31 OBS
        //  RESOLVER OUT (KLN 90B Installation manual 1-6, 1-7, 2-6)
        //- ARINC 429 EFIS receiver, label 100 selected course, from an EFIS or a KA 90 (KLN 90B Installation manual 1-2): BNR,
        //  bits 17-28 with a 180/4096 deg LSB, bit 29 = 1 for 180-360 deg (GAMA 11 page 10)
        //A failed resolver leaves the course missing: it is set on the unit, as with ObsSource 0 (#458)
        if (this.gpsIsNavSource) {
            const obsReceiving = this.ports.obs.isReceiving;
            switch (this.options.input.obsSource) {
                case 1:
                    this.obsMag = obsReceiving ? this.ports.obs.read('Nav OBS:1', SimVarValueType.Degree) : null;
                    break;
                case 2:
                    this.obsMag = obsReceiving ? this.ports.obs.read('Nav OBS:2', SimVarValueType.Degree) : null;
                    break;
                default: //0 ignores the external course, also after a unit's runtime override of the course source switched to it
                    this.obsMag = null;
                    break;
            }
        } else {
            //The manual implies, that this can only be read, when the GPS is the nav source
            this.obsMag = null;
        }
    }

    /**
     * Reads the heading into headingGyro, null without one, and returns (and keeps, for isHeadingAvailable) whether one
     * arrives
     *
     * Real unit: the heading (KLN 90B Installation manual 2-69), either
     * - ARINC 429 EFIS receiver, label 320 magnetic heading or label 314 true heading (KLN 90B Installation manual 1-2), from
     *   an EFIS 40/50 or a KA 90: BNR, bits 14-28 with a 180/32768 deg LSB, bit 29 = 1 for 180-360 deg (GAMA 11 pages 23,
     *   24)
     * - RS-232 IN, format C or D, bytes 100-102 magnetic heading (KLN 90B Installation manual A-13)
     * The KLN 89 has no ARINC 429: its heading comes only over RS-232 IN, inside the fuel/air data format C or D (KLN 89
     * Installation manual 2-68, A-1 to A-7)
     * A failed RS-232 input leaves the heading missing, as without a heading input (#458)
     */
    public readHeading(): boolean {
        if (this.options.input.headingInput && this.ports.heading.isReceiving) {
            this.headingGyro = this.ports.heading.read(this.options.input.headingSimVar, SimVarValueType.Degree); //PLANE HEADING DEGREES GYRO unless the aircraft names its own (#405)
            this.headingAvailable = true;
            return true;
        }
        this.headingGyro = null; //The input can be switched off at runtime (#368)
        this.headingAvailable = false;
        return false;
    }

    /**
     * Whether a heading arrives: the input is installed and its port receives, as of the last tick (or of the construction
     * before the first one). A failed RS-232 heading (#458) behaves as without a heading input (docs/failures.md, "RS-232
     * input"), so every consumer that keys on the presence of the heading asks this, not Input.HeadingInput
     */
    public isHeadingAvailable(): boolean {
        return this.headingAvailable;
    }
}
