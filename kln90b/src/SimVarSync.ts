import {SimVarValueType} from "@microsoft/msfs-sdk";
import {PowerSupply} from "@klncore/PowerSupply";
import {ELECTRICITY_INDEX, KLN90PlaneSettings} from "./settings/KLN90BPlaneSettings";
import {TickController} from "@klncore/TickController";
import {ModeController} from "@klncore/services/ModeController";
import {PageManager} from "./pages/PageManager";
import {BrightnessManager} from "./BrightnessManager";
import {WTFlightplanSync} from "@klncore/services/WTFlightplanSync";
import {Hardware} from "./Hardware";
import {Interconnect} from "./Interconnect";
import {FailureOutputs} from "./failures/FailureOutputs";

const SYNC_TICK = 100;

/**
 * Reads SimVars from the sim and synchronizes internal settings to them
 */
export class SimVarSync {

    constructor(private readonly powerSupply: PowerSupply, private readonly settings: KLN90PlaneSettings, private readonly interconnect: Interconnect, private readonly tickController: TickController, private readonly modeController: ModeController, private readonly pageManager: PageManager, private readonly brightnessManager: BrightnessManager, private readonly wtFlightplanSync: WTFlightplanSync, private readonly hardware: Hardware, private readonly failureOutputs: FailureOutputs) {
        window.setInterval(this.tick.bind(this), SYNC_TICK);
    }

    private tick(): void {
        if (this.settings.input.electricitySimVar) {
            if (ELECTRICITY_INDEX.test(this.settings.input.electricitySimVar)) {
                //Real unit: fictional, a runtime override of the index of Input.ElectricitySimVar
                const index = SimVar.GetSimVarValue(this.settings.lvars.ELECTRICITY_INDEX, SimVarValueType.Number);
                //Any other value would leave a name that ELECTRICITY_INDEX no longer matches, and the LVar would never be read again (#629)
                if (Number.isSafeInteger(index) && index >= 0) {
                    this.settings.input.electricitySimVar = this.settings.input.electricitySimVar.replace(ELECTRICITY_INDEX, `:${index}`);
                }
            }

            //Real unit: P901 pin 40 A/C POWER, 11 to 33 VDC, with pin 27 A/C GROUND (Installation manual 1-5, 2-6, 2-7)
            this.powerSupply.setElectricityAvailable(!!this.interconnect.power.read(this.settings.input.electricitySimVar, SimVarValueType.Bool));
        }

        //The only read of L:KLN90B_Disabled after the boot's own (#609): everything else reads hardware.isDisabled (#138)
        //Real unit: fictional, the unit is taken out of the aircraft for hot swapping
        this.setDisabled(!!SimVar.GetSimVarValue(this.settings.lvars.DISABLE, SimVarValueType.Bool));

        if (this.settings.input.externalSwitches.legObsSwitchInstalled && !this.hardware.isDisabled) {
            //SensorsIn would be a better place for this, but this would create a circle reference between sensors and modecontroller
            //Real unit: P901 pin 33 LEG/OBS CONTROL from the GPS CRS switch. The switch is alternate action (latching), so
            //pin 33 is a held level: grounded in OBS, open in LEG (Installation manual 2-6, figure 2-17 sheet 8 on 2-57).
            //GPS OBS ACTIVE is that switch position. The OBS and LEG lamps are lit by the switch's other contacts, not by
            //the KLN (Installation manual 2-69)
            this.modeController.setExternalObsMode(!!this.interconnect.legObsControl.read('GPS OBS ACTIVE', SimVarValueType.Bool));
        }

        //Real unit: fictional, runtime overrides of the panel.xml keys Input.ObsSource, Output.ObsTarget,
        //Input.HeadingInput and Output.WriteGPSSimVars. The interfaces they stand for are on those keys
        //(KLN90BPlaneSettingsParser)
        this.settings.input.obsSource = SimVar.GetSimVarValue(this.settings.lvars.OBS_SOURCE, SimVarValueType.Number);
        this.settings.output.obsTarget = SimVar.GetSimVarValue(this.settings.lvars.OBS_TARGET, SimVarValueType.Number);
        this.settings.input.headingInput = !!SimVar.GetSimVarValue(this.settings.lvars.HEADING_INPUT, SimVarValueType.Bool);

        const writeGpsSimvars = !!SimVar.GetSimVarValue(this.settings.lvars.GPS_SIMVARS, SimVarValueType.Bool);
        if (writeGpsSimvars !== this.settings.output.writeGPSSimVars) {
            this.settings.output.writeGPSSimVars = writeGpsSimvars;
            if (!this.hardware.isDisabled) { //A disabled unit has released the GPS for hot swapping, setDisabled claims it again
                //Real unit: fictional, the sim's claim that this gauge writes the GPS SimVars
                this.interconnect.sim.write('GPS OVERRIDDEN', SimVarValueType.Bool, writeGpsSimvars);
            }
            if (writeGpsSimvars) {
                this.wtFlightplanSync.sync(); //The planner has not been written while the option was off
                if (!this.hardware.isDisabled) { //The resume does it for a disabled unit
                    //#458, #610: the GPS SimVars hold what the sim's own GPS wrote while the option was off
                    this.failureOutputs.writeNullStatesAtClaim(this.powerSupply.isPoweredOn());
                }
            }
        }
        //Real unit: fictional, the front-panel brightness knob's position (see BrightnessManager)
        this.brightnessManager.setBrightnessExternal(SimVar.GetSimVarValue(this.settings.lvars.BRIGHTNESS, SimVarValueType.Number));

    }

    private setDisabled(disabled: boolean): void {
        if (disabled === this.hardware.isDisabled) {
            return;
        }

        this.hardware.isDisabled = disabled;

        this.tickController.setEnabled(!disabled);
        this.pageManager.resetKeyboard();

        if (this.settings.output.writeGPSSimVars) {
            //Real unit: fictional, the sim's claim that this gauge writes the GPS SimVars
            this.interconnect.sim.write('GPS OVERRIDDEN', SimVarValueType.Bool, !disabled); //Allows other devices to write GPS vars
            if (!disabled) {
                //#458, #610: the GPS SimVars hold what the unit that replaced this one wrote
                this.failureOutputs.writeNullStatesAtClaim(this.powerSupply.isPoweredOn());
                this.wtFlightplanSync.sync(); //#398: the planner was not written while the unit was disabled
            }
        }

    }


}