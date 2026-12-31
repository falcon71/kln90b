import {SimVarValueType, UserSetting} from '@microsoft/msfs-sdk';
import {CalcTickable} from '@klncore/TickController';
import {Message} from '@klncore/data/MessageHandler';
import {SustainedCondition} from '@klncore/data/SustainedCondition';
import {Interconnect} from '../Interconnect';
import {KLN89BPlaneSettings} from '../settings/KLN89BPlaneSettings';
import {FlagMessage} from './ModeMessages';

/** The lasting message of the monitor: a flag message that also forgets the monitor's delay at a power-off */
class LowBusVoltageMessage extends FlagMessage {

    constructor(private readonly monitor: BusMonitor) {
        super(['Low Bus Voltage', 'Check Charging System']);
    }

    public override onPowerOff(): void {
        this.monitor.onPowerOff();
    }
}

/**
 * The bus voltage monitor (KLN 89 3-67, 3-68, figures 3-198 and 3-199; design of session 16, section 7): a calculation
 * tickable that reads the voltage once per tick, keeps the last reading for SET 10 and raises `Low Bus Voltage` /
 * `Check Charging System` while the alert is on and the voltage has been below the alert voltage for longer than the
 * delay. The delay counts the receiver's time, so a paused sim stops it (`SustainedCondition`).
 *
 * Every number is a reading, 0 V included: the trainer shows `0.0V` and its program knows no missing voltage (2026-12-31,
 * #711; the maintainer's decision of that day, in place of the one of 2026-12-09 that 0 V is none). The unit measures 0 V
 * while its own circuit is off, because the measuring pin hangs on the same breaker (IM 2-57).
 *
 * A call of the design, not of the guide: the message goes at the tick after the voltage is at or above the alert voltage,
 * or the alert is turned off (the guide says when it comes, not when it goes).
 */
export class BusMonitor implements CalcTickable {

    public readonly message: Message & { flag: boolean };
    private reading = 0;
    private readonly timer: SustainedCondition;

    /**
     * @param settings the plane's settings: the SimVar, the alert voltage and the delay in seconds
     * @param interconnect the unit's ports
     * @param enabled whether the alert is on (SET 10)
     * @param now the receiver's time in ms
     * @param circuitOn whether the unit's circuit has power (BatteryPowerSupply)
     */
    constructor(private readonly settings: KLN89BPlaneSettings, private readonly interconnect: Interconnect,
                private readonly enabled: UserSetting<boolean>, private readonly now: () => number,
                private readonly circuitOn: () => boolean) {
        this.message = new LowBusVoltageMessage(this);
        this.timer = new SustainedCondition(settings.input.busVoltageAlertDelay * 1000);
    }

    /** The voltage of the last tick in volts, 0 before the first */
    public get voltage(): number {
        return this.reading;
    }

    /** The bus voltage now, in volts. The poll asks it while the unit is shut down and no tick runs (SimVarSync) */
    public measure(): number {
        if (!this.circuitOn()) {
            return 0;
        }
        //Real unit: the aircraft power monitor, P892-18, 0 to 33 V to a tenth, on the same breaker as the unit's power on
        //P892-19 (IM 1-2, 2-7, 2-57). Read in volts; the SimVar's name may carry an index (`:<index>`)
        const volts = Number(this.interconnect.power.read(this.settings.input.busVoltageSimVar, SimVarValueType.Volts));
        return Number.isFinite(volts) ? volts : 0;
    }

    public tick(): void {
        this.reading = this.measure();

        //Real unit: the alert voltage and its delay are the values of the configuration module's MNT 4 page (IM 2-64)
        const low = this.enabled.get() && this.reading < this.settings.input.busVoltageAlert;
        this.message.flag = this.timer.update(low, this.now());
    }

    /** A power-off forgets the flag and the delay */
    public onPowerOff(): void {
        this.message.flag = false;
        this.timer.reset();
    }
}
