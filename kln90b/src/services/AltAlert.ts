import {CalcTickable} from "@klncore/TickController";
import {AltAlertState, VolatileMemory} from "../data/VolatileMemory";
import {KLN90PlaneSettings} from "../settings/KLN90BPlaneSettings";
import {Sensors} from "../Sensors";
import {Feet} from "@klncore/data/Units";
import {KLN90BUserSettings} from "../settings/KLN90BUserSettings";

/**
 * 3-56. The state is kept in memory.navPage, so that a power-on resets it (#518)
 */
export class AltAlert implements CalcTickable {

    constructor(private memory: VolatileMemory, private settings: KLN90PlaneSettings, private sensors: Sensors, private readonly userSettings: KLN90BUserSettings) {
    }

    public tick(): void {
        if (!this.settings.output.altitudeAlertEnabled) {
            return;
        }
        const nav = this.memory.navPage;
        //#519: ALERT OFF forgets the progress, so switching it on again starts armed, as a new SEL does
        if (!this.userSettings.getSetting("altAlertEnabled").get()) {
            nav.altAlertState = AltAlertState.ARMED;
            return;
        }
        //#519: a lost altitude input keeps the progress, so a deviation during the loss sounds when the input returns
        const indicatedAlt = this.sensors.in.airdata.getIndicatedAlt();
        if (indicatedAlt === null) {
            return;
        }

        const roundetAlt = Math.round(indicatedAlt / 100) * 100;
        if (nav.nav4SelectedAltitude !== nav.altAlertArmedSel) {
            nav.altAlertState = AltAlertState.ARMED;
            nav.altAlertArmedSel = nav.nav4SelectedAltitude;
        }
        //#518: a selected altitude of 0 means none. The power-on resets it (#192) while ALERT ON is kept (#259)
        if (nav.altAlertArmedSel === 0) {
            return;
        }
        const selectedAltitude = nav.altAlertArmedSel;

        switch (nav.altAlertState) {
            case AltAlertState.ARMED:
                if (roundetAlt === selectedAltitude) {
                    nav.altAlertState = AltAlertState.REACHED;
                    this.sensors.out.audioGenerator.shortBeeps(2);
                } else if (this.isAltWithinWindow(roundetAlt, selectedAltitude, 1000)) {
                    nav.altAlertState = AltAlertState.REACHING;
                    this.sensors.out.audioGenerator.shortBeeps(3);
                }
                return;
            case AltAlertState.REACHING:
                if (roundetAlt === selectedAltitude) {
                    nav.altAlertState = AltAlertState.REACHED;
                    this.sensors.out.audioGenerator.shortBeeps(2);
                } else if (!this.isAltWithinWindow(roundetAlt, selectedAltitude, 1000)) {
                    nav.altAlertState = AltAlertState.ARMED;
                }
                return;
            case AltAlertState.REACHED:
                if (!this.isAltWithinWindow(roundetAlt, selectedAltitude, this.userSettings.getSetting("altAlertWarn").get())) {
                    nav.altAlertState = AltAlertState.REACHING;
                    this.sensors.out.audioGenerator.shortBeeps(4);
                }
                return;
        }

    }

    private isAltWithinWindow(indicatedAlt: Feet, selectedAlt: Feet, window: Feet) {
        return indicatedAlt >= selectedAlt - window && indicatedAlt <= selectedAlt + window;
    }

}
