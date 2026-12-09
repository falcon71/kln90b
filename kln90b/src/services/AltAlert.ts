import {CalcTickable} from "@klncore/TickController";
import {Feet} from "@klncore/data/Units";
import {Airdata} from "@klncore/inputs/Airdata";
import {AudioGenerator} from "@klncore/services/AudioGenerator";
import {UserSettingManager} from "@microsoft/msfs-sdk";

/**
 * 3-56: the progress of the altitude alert towards the selected altitude. REACHED arms the deviation alert
 */
export enum AltAlertState {
    ARMED,
    REACHING,
    REACHED,
}

/** The state of the alert, which the unit keeps in its volatile memory so that a power-on resets it (#518) */
export interface AltAlertMemory {
    altAlertState: AltAlertState;
    altAlertArmedSel: Feet;
}

/** The user settings the alert reads: ALERT ON/OFF and WARN of the ALT page */
export type AltAlertSettingsTypes = {
    altAlertEnabled: boolean;
    altAlertWarn: number;
};

/**
 * 3-56. The state is kept in the memory the unit passes in, so that a power-on resets it (#518)
 */
export class AltAlert implements CalcTickable {

    constructor(private readonly memory: AltAlertMemory, private readonly selectedAltitude: () => Feet, private readonly alertingInstalled: boolean,
                private readonly airdata: Airdata, private readonly audio: AudioGenerator, private readonly userSettings: UserSettingManager<AltAlertSettingsTypes>) {
    }

    public tick(): void {
        if (!this.alertingInstalled) {
            return;
        }
        const nav = this.memory;
        const sel = this.selectedAltitude();
        //#519: ALERT OFF forgets the progress, so switching it on again starts armed, as a new SEL does
        if (!this.userSettings.getSetting("altAlertEnabled").get()) {
            nav.altAlertState = AltAlertState.ARMED;
            return;
        }
        //#519: a lost altitude input keeps the progress, so a deviation during the loss sounds when the input returns
        const indicatedAlt = this.airdata.getIndicatedAlt();
        if (indicatedAlt === null) {
            return;
        }

        const roundetAlt = Math.round(indicatedAlt / 100) * 100;
        if (sel !== nav.altAlertArmedSel) {
            nav.altAlertState = AltAlertState.ARMED;
            nav.altAlertArmedSel = sel;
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
                    this.audio.shortBeeps(2);
                } else if (this.isAltWithinWindow(roundetAlt, selectedAltitude, 1000)) {
                    nav.altAlertState = AltAlertState.REACHING;
                    this.audio.shortBeeps(3);
                }
                return;
            case AltAlertState.REACHING:
                if (roundetAlt === selectedAltitude) {
                    nav.altAlertState = AltAlertState.REACHED;
                    this.audio.shortBeeps(2);
                } else if (!this.isAltWithinWindow(roundetAlt, selectedAltitude, 1000)) {
                    nav.altAlertState = AltAlertState.ARMED;
                }
                return;
            case AltAlertState.REACHED:
                if (!this.isAltWithinWindow(roundetAlt, selectedAltitude, this.userSettings.getSetting("altAlertWarn").get())) {
                    nav.altAlertState = AltAlertState.REACHING;
                    this.audio.shortBeeps(4);
                }
                return;
        }

    }

    private isAltWithinWindow(indicatedAlt: Feet, selectedAlt: Feet, window: Feet) {
        return indicatedAlt >= selectedAlt - window && indicatedAlt <= selectedAlt + window;
    }

}
