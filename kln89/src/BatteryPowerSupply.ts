import {PowerSupply} from "@klncore/PowerSupply";

/** What supplies the unit, as the last poll of the aircraft read it (SimVarSync) */
export interface PowerSources {
    /** Whether the unit's own circuit has power (Input.ElectricitySimVar) */
    readonly circuitOn: boolean;
    /** Whether an emergency battery of the aircraft can supply the unit (Input.EmergencyBattery); false without one */
    readonly batterySupplies: boolean;
}

/**
 * The core's power supply with the aircraft's emergency battery as a second source (#711; the design of 2026-12-31,
 * section 4.1). The unit runs on either, and the change from one to the other is no interruption.
 *
 * It can also be shut down: the unit is then off although its knob is on, so that it does not drain the battery
 * (EmergencyBattery asks for it after the power-off prompt). The KLN 89's sources only have the prompt. What ends the
 * shut-down state is the KLN 94's, the successor's (KLN 94 Maintenance Manual, 4-24): the bus is back, or the knob is
 * turned off and on.
 */
export class BatteryPowerSupply extends PowerSupply implements PowerSources {

    private circuit = true;
    private battery = false;
    private shutDownByUnit = false;

    /** True until the first reading, as the core's supply takes it */
    public get circuitOn(): boolean {
        return this.circuit;
    }

    public get batterySupplies(): boolean {
        return this.battery;
    }

    /** Whether the unit has switched itself off and its knob is still on */
    public get isShutDown(): boolean {
        return this.shutDownByUnit;
    }

    /** Takes the reading of both sources. With both gone the core's ride-through runs */
    public setSources(circuitOn: boolean, batterySupplies: boolean): void {
        this.circuit = circuitOn;
        this.battery = batterySupplies;
        this.setElectricityAvailable(circuitOn || batterySupplies);
    }

    /** Switches the unit off at once, as a power-off by the knob, but the knob stays on */
    public shutDown(): void {
        this.shutDownByUnit = true;
        this.refreshPowerState();
    }

    /** The aircraft's bus is back: a unit that was shut down starts again. Nothing for any other unit */
    public busReturned(): void {
        if (this.shutDownByUnit) {
            this.shutDownByUnit = false;
            this.refreshPowerState();
        }
    }

    public override setPowerSwitch(powerSwitchOn: boolean): void {
        super.setPowerSwitch(powerSwitchOn);
        if (!powerSwitchOn) {
            this.shutDownByUnit = false; //The unit is off by its knob now
        }
    }

    protected override shouldBePowered(): boolean {
        return !this.shutDownByUnit && super.shouldBePowered();
    }
}
