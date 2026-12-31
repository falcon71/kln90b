import {EventBus, HEvent, Publisher, SimVarValueType, UserSetting, UserSettingManager} from "@microsoft/msfs-sdk";
import {PowerEvent, PowerEventData, UserMemoryLostEvent} from "./PowerEvent";
import {CoreUserSettingsTypes} from "./settings/CoreUserSettings";

export interface PowerSupplyOptions {
    bus: EventBus;
    /** The settings manager of the unit; the core reads the settings of CoreUserSettingsTypes */
    userSettings: UserSettingManager<CoreUserSettingsTypes>;
    /** The H events of the power knob, without the "H:" prefix */
    events: { toggle: string; on: string; off: string };
    /** The LVar that holds the position of the power knob */
    powerLVar: string;
    /** Whether the battery has failed, asked at every power-on. The failure hook of the battery (#461) */
    batteryFailed: () => boolean;
    /** Called at a power-on, after the memory loss event and the power cycle count, before the power event */
    onPowerOn: (evt: Readonly<PowerEventData>) => void;
    /** Called at a power-off, before the power event */
    onPowerOff: (evt: Readonly<PowerEventData>) => void;
}

/**
 * How long the unit's battery module carries a loss of the aircraft power, in milliseconds. The maintenance manual
 * of the KLN 90B guarantees about 1 s of carry (PDF 53, 54, 107) and describes the switch-over circuit that gives up
 * after about 1.5 s (PDF 79). That value is nominal, so it is taken as it is: no tolerance, no randomness.
 */
export const RIDE_THROUGH_TIME = 1500;

/**
 * Models the unit's power path: the ON/OFF of the BRT/PUSH ON knob, the aircraft power and the battery module
 * (maintenance manual of the KLN 90B, PDF 53, 54). The knob's brightness turns are handled by the unit itself.
 */
export class PowerSupply {


    private powerSwitchOn: boolean = false; //State of the knob
    private electricityAvailable: boolean = true; //State of the electrical system / circuit braker, as applied: a loss waits for the ride-through
    private hasElectricityReading: boolean = false; //Set by the first call of setElectricityAvailable
    private rideThrough: number | null = null; //Timer of a running ride-through
    private isPowered: boolean = false; //If the device is actually on or off

    private readonly isPoweredPublisher: Publisher<PowerEvent>;
    private readonly powerCyclesSettings: UserSetting<NonNullable<CoreUserSettingsTypes["powercycles"]>>;
    private lastPowerChangeTime: number = Date.now() - 3600 * 1000;


    constructor(private readonly options: PowerSupplyOptions) {

        const hEvent = this.options.bus.getSubscriber<HEvent>();
        hEvent.on('hEvent').handle((e: string) => {
            switch (e) {
                case this.options.events.toggle:
                    this.togglePowerSwitch();
                    break;
                case this.options.events.on:
                    this.setPowerOn();
                    break;
                case this.options.events.off:
                    this.setPowerOff();
                    break;
            }
        });

        this.isPoweredPublisher = this.options.bus.getPublisher<PowerEvent>();

        this.powerCyclesSettings = this.options.userSettings.getSetting("powercycles");

        //The position of the power knob, for the aircraft (the unit's powerLVar says what it is on the real unit)
        SimVar.SetSimVarValue(this.options.powerLVar, SimVarValueType.Bool, this.powerSwitchOn);
    }

    /**
     * Takes the reading of the aircraft power (the unit's supply input, from the aircraft configuration).
     *
     * A loss while the unit is running is carried by the battery module for RIDE_THROUGH_TIME (maintenance manual PDF
     * 53, 54, 79, 107): the unit goes on running, with no page change, no power event and no power cycle. Power coming
     * back in that time ends the ride-through and nothing happened. Each loss gets the full time, there is no charge
     * model.
     */
    public setElectricityAvailable(electricityAvailable: boolean): void {
        if (!this.hasElectricityReading) {
            //The first reading applies at once: a unit that loads without power must not run a ride-through for a loss
            //that did not happen
            this.hasElectricityReading = true;
            this.applyElectricityAvailable(electricityAvailable);
            return;
        }

        if (electricityAvailable) {
            this.cancelRideThrough();
            this.applyElectricityAvailable(true);
            return;
        }

        if (this.rideThrough !== null || !this.electricityAvailable) {
            return; //Already carried, or already applied
        }

        if (!this.isPowered) {
            //Nothing runs on the battery module while the knob is off: there is nothing to carry (PDF 53, 54)
            this.applyElectricityAvailable(false);
            return;
        }

        this.rideThrough = window.setTimeout(() => {
            //The switch-over gave up (PDF 79): the unit is off, and the off time counts from now
            this.rideThrough = null;
            this.applyElectricityAvailable(false);
        }, RIDE_THROUGH_TIME);
    }

    /** Whether the unit is powered right now. A subscriber that is built after a force-ready boot has seen no powerEvent */
    public isPoweredOn(): boolean {
        return this.isPowered;
    }

    private cancelRideThrough(): void {
        if (this.rideThrough !== null) {
            window.clearTimeout(this.rideThrough);
            this.rideThrough = null;
        }
    }

    private applyElectricityAvailable(electricityAvailable: boolean): void {
        if (electricityAvailable === this.electricityAvailable) {
            return;
        }

        console.log("electricityAvailable", electricityAvailable);

        this.electricityAvailable = electricityAvailable;
        this.refreshPowerState();
    }

    private togglePowerSwitch() {
        this.setPowerSwitch(!this.powerSwitchOn);
    }

    private setPowerOn() {
        this.setPowerSwitch(true);
    }

    private setPowerOff() {
        this.setPowerSwitch(false);
    }

    /**
     * When the flight is not loaded cold and dark, then this forces the device on.
     * We assume that it was startet before, as such the screen must be warm.
     * Only works if it actually receives electricity.
     */
    public forceReadyToUse() {
        this.lastPowerChangeTime = Date.now(); //Forces the screen to be warm
        this.setPowerSwitch(true);
    }

    public setPowerSwitch(powerSwitchOn: boolean): void {
        if (this.powerSwitchOn === powerSwitchOn) {
            return;
        }

        console.log("Power", powerSwitchOn);
        this.powerSwitchOn = powerSwitchOn;

        if (!powerSwitchOn && this.rideThrough !== null) {
            //The knob acts at once: the unit goes off, which ends the ride-through. The loss it was carrying is a loss
            //for good, otherwise the knob would power the unit again from a supply that is gone (PDF 53, 54)
            this.cancelRideThrough();
            this.electricityAvailable = false;
        }

        //The power knob's position (see the constructor)
        SimVar.SetSimVarValue(this.options.powerLVar, SimVarValueType.Bool, powerSwitchOn);
        this.refreshPowerState();
    }

    /**
     * Whether the unit runs, asked at every change of the knob and of the aircraft power. A unit with a reason of its own
     * to be off overrides it, and calls refreshPowerState when that reason comes or goes
     */
    protected shouldBePowered(): boolean {
        return this.powerSwitchOn && this.electricityAvailable;
    }

    /** Switches the unit on or off when shouldBePowered has changed, with everything a power-on or a power-off does */
    protected refreshPowerState(): void {
        const isPowered = this.shouldBePowered();
        if (this.isPowered === isPowered) {
            return;
        }

        this.isPowered = isPowered;

        const now = Date.now();
        const timePoweredOff = now - this.lastPowerChangeTime;
        let evt: PowerEventData;
        if (isPowered) {
            //#461: the battery-backed memory (maintenance manual PDF 58) was not held while the unit was off. Only a real
            //power-on gets here: the ride-through and the hot-swap resume are none
            const memoryLost = this.options.batteryFailed();
            if (memoryLost) {
                this.options.bus.getPublisher<UserMemoryLostEvent>().pub("userMemoryLost", undefined, false, false);
            }
            this.powerCyclesSettings.set(this.powerCyclesSettings.value + 1);
            console.log("Powercycles: ", this.powerCyclesSettings.value);
            evt = {isPowered: true, timeSincePowerChange: timePoweredOff, memoryLost: memoryLost};
            this.options.onPowerOn(evt);
        } else {
            evt = {isPowered: false, timeSincePowerChange: timePoweredOff, memoryLost: false};
            this.options.onPowerOff(evt);
        }
        this.isPoweredPublisher.pub("powerEvent", evt);
        this.lastPowerChangeTime = now;
    }
}