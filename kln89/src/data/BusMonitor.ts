import {SimVarValueType, UserSetting} from '@microsoft/msfs-sdk';
import {CalcTickable} from '@klncore/TickController';
import {Message} from '@klncore/data/MessageHandler';
import {SustainedCondition} from '@klncore/data/SustainedCondition';
import {Interconnect} from '../Interconnect';
import {KLN89BPlaneSettings} from '../settings/KLN89BPlaneSettings';
import {FlagMessage} from './ModeMessages';

/** The highest voltage the page can show (`99.9V`); a reading above it is no reading (a call, design of session 16, section 7) */
const MAX_SHOWN_VOLTS = 99.9;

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
 * Calls of the design, not of the guide: a reading of 0 V or less, or above 99.9 V, is invalid (the maintainer,
 * 2026-12-09: the unit would be off at 0 V), shows dashes and restarts the delay; the message goes at the tick after the
 * voltage is at or above the alert voltage, or the alert is turned off (the guide says when it comes, not when it goes).
 */
export class BusMonitor implements CalcTickable {

    public readonly message: Message & { flag: boolean };
    private reading: number | null = null;
    private readonly timer: SustainedCondition;

    /**
     * @param settings the plane's settings: the SimVar, the alert voltage and the delay in seconds
     * @param interconnect the unit's ports
     * @param enabled whether the alert is on (SET 10)
     * @param now the receiver's time in ms
     */
    constructor(private readonly settings: KLN89BPlaneSettings, private readonly interconnect: Interconnect,
                private readonly enabled: UserSetting<boolean>, private readonly now: () => number) {
        this.message = new LowBusVoltageMessage(this);
        this.timer = new SustainedCondition(settings.input.busVoltageAlertDelay * 1000);
    }

    /** The last reading in volts, null when it was 0 or less or above 99.9 V */
    public get voltage(): number | null {
        return this.reading;
    }

    public tick(): void {
        //Real unit: the bus voltage is the aircraft power on P892-19, 11 to 33 V DC (IM 1-1, 2-7); the alert voltage and its
        //delay are the values of the configuration module's MNT 4 page (IM 2-64). Read in volts; the SimVar's name may carry
        //an index (`:<index>`)
        const volts = Number(this.interconnect.power.read(this.settings.input.busVoltageSimVar, SimVarValueType.Volts));
        const valid = Number.isFinite(volts) && volts > 0 && volts <= MAX_SHOWN_VOLTS;
        this.reading = valid ? volts : null;

        const low = this.enabled.get() && valid && volts < this.settings.input.busVoltageAlert;
        this.message.flag = this.timer.update(low, this.now());
    }

    /** A power-off forgets the flag and the delay */
    public onPowerOff(): void {
        this.message.flag = false;
        this.timer.reset();
    }
}
