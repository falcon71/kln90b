import {CalcTickable} from '@klncore/TickController';
import {Message} from '@klncore/data/MessageHandler';
import {PowerSources} from '../BatteryPowerSupply';
import {FlagMessage} from './ModeMessages';

/** The bus is lost at this voltage and below: 3.0 V keeps the prompt, 3.1 V ends it (the KLN 89 trainer, 2026-12-31) */
export const BUS_LOST_VOLTS = 3.0;
/** The first number of the power-off prompt (the KLN 89 trainer, 2026-12-31) */
export const PROMPT_SECONDS = 30;

/** The lasting message, which also carries the power-off to the battery's own state */
class UsingEmergencyBatteryMessage extends FlagMessage {

    constructor(private readonly battery: EmergencyBattery) {
        super(['Using Emergency', 'Battery']); //One cell too long for the message page's row (the trainer, 2026-12-31)
    }

    public override onPowerOff(): void {
        this.battery.reset();
    }
}

/**
 * What the unit does on the aircraft's emergency battery (#711; the design of 2026-12-31, sections 3 and 4): a calculation
 * tickable right after the bus monitor.
 *
 * - **On the battery:** the battery can supply, and the unit's circuit is off or the bus is below the voltage of MNT 1 (IM
 *   2-63). `Using Emergency Battery` is then listed, a text of the unit's program.
 * - **The bus is lost** (3.0 V or less, which a circuit that is off always gives): the prompt counts down from 30, and the
 *   unit then switches itself off, to save the battery. A button answers it, and it stays away until the bus was back.
 *
 * Seen in the KLN 89 trainer (2026-12-31, its start forced): the prompt, its count of one step per calculation, the 3.0 V
 * that end it, and the answer. The trainer's program has no caller for the message or the prompt, as for no other message of
 * the power hardware, so **when the two start is inferred**, and so is that the prompt comes back only after the bus was back.
 * That the unit shuts down on the battery is documented for its successor (KLN 94 Maintenance Manual, 4-24).
 *
 * At 0 it only asks for the shutdown, which the poll carries out (SimVarSync): the calculation runs its whole list without
 * looking at the power, and a power-off in the middle would let the navigation write over the outputs' null state.
 */
export class EmergencyBattery implements CalcTickable {

    public readonly message: Message & { flag: boolean };
    private seconds: number | null = null;
    private answered = false;
    private shutdownRequested = false;

    /**
     * @param useBelowVoltage the bus voltage below which the battery is used, in volts (MNT 1)
     * @param sources what supplies the unit
     * @param volts the bus voltage the unit measures, of this calculation (BusMonitor)
     * @param canPrompt whether a page can show the prompt: from the first start-up page on, not on the Power-On page (the
     * trainer, 2026-12-31: it waits there without counting)
     * @param onInUse told in every calculation whether the unit runs on the battery
     */
    constructor(private readonly useBelowVoltage: number, private readonly sources: PowerSources, private readonly volts: () => number,
                private readonly canPrompt: () => boolean, private readonly onInUse: (inUse: boolean) => void) {
        this.message = new UsingEmergencyBatteryMessage(this);
    }

    /** The number on the power-off prompt, 30 to 0, or null while there is none */
    public get promptSeconds(): number | null {
        return this.seconds;
    }

    public tick(): void {
        const volts = this.volts();
        const onBattery = this.sources.batterySupplies && (!this.sources.circuitOn || volts < this.useBelowVoltage);
        this.message.flag = onBattery;
        this.onInUse(onBattery);

        if (volts > BUS_LOST_VOLTS) {
            this.seconds = null;
            this.answered = false;
            return;
        }
        if (!onBattery || this.answered || !this.canPrompt()) {
            this.seconds = null;
            return;
        }
        this.seconds = this.seconds === null ? PROMPT_SECONDS : Math.max(0, this.seconds - 1);
        if (this.seconds === 0) {
            this.shutdownRequested = true;
        }
    }

    /** A button or a knob while the prompt shows: the unit stays on. Too late once the prompt has reached 0 */
    public answer(): void {
        if (this.seconds !== null && !this.shutdownRequested) {
            this.seconds = null;
            this.answered = true;
        }
    }

    /** Whether the unit wants to be shut down; a request is given out once */
    public takeShutdownRequest(): boolean {
        const requested = this.shutdownRequested;
        this.shutdownRequested = false;
        return requested;
    }

    /** A power-off forgets everything: the next power-on with a lost bus prompts again (inferred) */
    public reset(): void {
        this.message.flag = false;
        this.seconds = null;
        this.answered = false;
        this.shutdownRequested = false;
    }
}
