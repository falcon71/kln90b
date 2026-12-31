import {SimVarValueType} from "@microsoft/msfs-sdk";
import {BatteryPowerSupply} from "./BatteryPowerSupply";
import {BusMonitor} from "./data/BusMonitor";
import {BUS_LOST_VOLTS, EmergencyBattery} from "./data/EmergencyBattery";
import {TickController} from "@klncore/TickController";
import {ELECTRICITY_INDEX, KLN89BPlaneSettings} from "./settings/KLN89BPlaneSettings";
import {Interconnect} from "./Interconnect";
import {Hardware} from "./Hardware";
import {KLN89BNavOutputs} from "./data/NavOutputs";
import {PageManager} from "./pages/PageManager";
import {WTFlightplanSync} from "@klncore/services/WTFlightplanSync";

/** The period of the poll, the KLN 90B's */
export const SYNC_TICK = 100;

/**
 * Reads SimVars from the sim and synchronizes the unit to them, as the KLN 90B's SimVarSync: so far the aircraft's power,
 * the hot-swap switch and the runtime overrides of the course source and the GPS SimVars.
 * Built at the end of the boot, so the poll starts when the boot is done (spec of session 9, section 7.1)
 */
export class SimVarSync {

    constructor(private readonly powerSupply: BatteryPowerSupply,
                private readonly settings: KLN89BPlaneSettings,
                private readonly interconnect: Interconnect,
                private readonly tickController: TickController,
                private readonly hardware: Hardware,
                private readonly outputs: KLN89BNavOutputs,
                private readonly pageManager: PageManager,
                private readonly plannerSync: WTFlightplanSync,
                private readonly busMonitor: BusMonitor,
                private readonly emergencyBattery: EmergencyBattery) {
        window.setInterval(this.tick.bind(this), SYNC_TICK);
    }

    /** The body of the poll, every SYNC_TICK ms */
    public tick(): void {
        if (this.settings.input.electricitySimVar) {
            if (ELECTRICITY_INDEX.test(this.settings.input.electricitySimVar)) {
                //Real unit: fictional, a runtime override of the index of Input.ElectricitySimVar
                const index = SimVar.GetSimVarValue(this.settings.lvars.ELECTRICITY_INDEX, SimVarValueType.Number);
                //Any other value would leave a name that ELECTRICITY_INDEX no longer matches, and the LVar would never be read again (#629)
                if (Number.isSafeInteger(index) && index >= 0) {
                    this.settings.input.electricitySimVar = this.settings.input.electricitySimVar.replace(ELECTRICITY_INDEX, `:${index}`);
                }
            }

            //Real unit: P892-19 aircraft power, 11 to 33 V DC, against the ground of P892-20 (IM 1-1, 2-7). A loss is
            //carried for the ride-through of the power supply
            const circuitOn = !!this.interconnect.power.read(this.settings.input.electricitySimVar, SimVarValueType.Bool);
            //Real unit: the same pin. The aircraft's wiring puts its emergency battery on it when the bus is lost (IM 2-63)
            const batterySimVar = this.settings.input.emergencyBattery.electricitySimVar;
            const batterySupplies = batterySimVar !== "" && !!this.interconnect.power.read(batterySimVar, SimVarValueType.Bool);
            this.powerSupply.setSources(circuitOn, batterySupplies);
            this.followEmergencyBattery();
        }

        //The only read of L:KLN90B_Disabled after the boot's own (#609): everything else reads hardware.isDisabled (the KLN 90B's #138)
        //Real unit: fictional, the unit is taken out of the aircraft for hot swapping
        this.setDisabled(!!SimVar.GetSimVarValue(this.settings.lvars.DISABLE, SimVarValueType.Bool));

        //Real unit: fictional, runtime overrides of the panel.xml keys Input.ObsSource and Output.WriteGPSSimVars. The
        //interfaces they stand for are on those keys (KLN89BPlaneSettingsParser). The settings object is the one parsed at
        //the boot: IndicatorInputs and Interconnect.gps() read it at each access (spec of session 9, section 7.3)
        this.settings.input.obsSource = SimVar.GetSimVarValue(this.settings.lvars.OBS_SOURCE, SimVarValueType.Number);
        this.setWriteGpsSimVars(!!SimVar.GetSimVarValue(this.settings.lvars.GPS_SIMVARS, SimVarValueType.Bool));

        //Real unit: fictional, a runtime override of Input.HeadingInput. The heading comes inside the air data of the RS-232
        //input (IM 2-68), so it follows the LVar only where panel.xml configured it with the air data computer
        this.settings.input.headingInput = this.settings.input.headingConfigured
            && !!SimVar.GetSimVarValue(this.settings.lvars.HEADING_INPUT, SimVarValueType.Bool);
    }

    /**
     * Shuts the unit down when its power-off prompt has run out, and starts it again when the bus is back (#711; the design of
     * 2026-12-31, section 4.1). Here and not in the calculation that counts: that one runs its whole list, whose outputs would
     * overwrite the null state of a unit that has just gone off. The calculations stand still while the unit is off, so the
     * voltage is read here then
     */
    private followEmergencyBattery(): void {
        if (this.emergencyBattery.takeShutdownRequest()) {
            this.powerSupply.shutDown();
        } else if (this.powerSupply.isShutDown && this.busMonitor.measure() > BUS_LOST_VOLTS) {
            this.powerSupply.busReturned();
        }
    }

    /**
     * Switches the GPS SimVars on or off, as the KLN 90B's SimVarSync without its failure outputs: a change claims or
     * releases the GPS and, to on, writes the null state of the GPS SimVars once, so that the next tick writes the real
     * values over what the sim's own GPS wrote, and syncs the planner kln89, which was not written while the option was
     * off (design of session 21, section 9). A disabled unit does none of it: it has released the GPS for hot swapping,
     * and setDisabled claims it again and syncs the planner on the resume
     */
    private setWriteGpsSimVars(writeGpsSimVars: boolean): void {
        if (writeGpsSimVars === this.settings.output.writeGPSSimVars) {
            return;
        }
        this.settings.output.writeGPSSimVars = writeGpsSimVars;
        if (this.hardware.isDisabled) {
            return;
        }
        //Real unit: fictional, the sim's claim that this gauge writes the GPS SimVars. Through the sim port, not gps():
        //the release must reach the sim although the option is off now
        this.interconnect.sim.write('GPS OVERRIDDEN', SimVarValueType.Bool, writeGpsSimVars);
        if (writeGpsSimVars) {
            this.outputs.writeGpsNullState();
            this.plannerSync.sync();
        }
    }

    /**
     * Takes the unit out for hot swapping or puts it back, as the KLN 90B's SimVarSync.setDisabled without its failure
     * outputs (spec of session 9, section 7.2; design of session 21, section 9). The ticks stop, which also stops the
     * receiver's tracking (InputsTick.onTicksStopped), and resume where they left off
     */
    private setDisabled(disabled: boolean): void {
        if (disabled === this.hardware.isDisabled) {
            return;
        }

        this.hardware.isDisabled = disabled;

        this.tickController.setEnabled(!disabled);
        this.pageManager.resetKeyboard();

        if (disabled) {
            //A unit that is out of the aircraft draws nothing from its battery; the first calculation after the resume says again
            //whether it does
            this.outputs.setEmergencyBatteryInUse(false);
            //Real unit: fictional, the sim's claim that this gauge writes the GPS SimVars. Released, so that the unit
            //that replaces this one can write them. Through gps(), so nothing without Output.WriteGPSSimVars
            this.interconnect.gps(this.interconnect.sim).write('GPS OVERRIDDEN', SimVarValueType.Bool, false);
        } else {
            //The claim again, and the null state of the GPS SimVars once, so that the next tick writes the real values
            //over what the other unit wrote; nothing without Output.WriteGPSSimVars
            this.outputs.claimGps();
            //The planner kln89 was not written while the unit was out (the KLN 90B's #398); nothing without
            //Output.WriteGPSSimVars, which sync() reads itself
            this.plannerSync.sync();
        }
    }
}
