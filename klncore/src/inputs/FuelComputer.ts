import {FuelComputerOptions, FuelComputerSettings, FuelType, FuelUnit} from "./FuelComputerSettings";
import {AircraftInputPorts} from "./InputPort";
import {CoreUserSettingsTypes} from "../settings/CoreUserSettings";
import {SimpleUnit, SimVarValueType, Unit, UnitFamily, UnitType, UserSettingManager} from "@microsoft/msfs-sdk";
import {PowerEventData} from "../PowerEvent";
import {CalcTickable} from "../TickController";

//"Real unit:" comments name the RS-232 IN format, the bytes and the Installation manual page. The KLN 90B's pages are
//those of its Installation manual 006-10521-0005 Rev 5 (appendix A, "KLN 90B Installation manual"). The KLN 89's
//counterpart is its Installation manual, appendix A, A-1 to A-8: formats A to D of the general RS-232 input, with fuel
//remaining and fuel flow in format A, the per-engine flow and the fuel used from format B on, and the air data from
//format C on. The index does not pin each field to a page, so a "KLN 89 Installation manual" reference names the range.

export class FuelComputer implements CalcTickable {

    public readonly numberOfEngines: null | 1 | 2 = null; //The KLN only knows 1 or 2
    /**
     * Null while a failed RS-232 input leaves the transmitted value missing (#458). A FOB the pilot entered stays a number
     */
    public fob: number | null = 0;
    /**
     * Null while a failed RS-232 input leaves it missing (#458)
     */
    public fuelFlow1: number | null = 0;
    /**
     * Null while a failed RS-232 input leaves it missing (#458). A single engine has none and keeps 0
     */
    public fuelFlow2: number | null = 0;
    public fuelUsed1: number | null = null;
    public fuelUsed2: number | null = null;
    private readonly realNumberOfEngines: number = 0;
    /**
     * #530: the total fuel used of the last tick that had one, null before the first. An entered fuel on board is counted
     * down by its rises
     */
    private fuelUsedSample: number | null = null;
    /**
     * The whole units of the fuel on board last written to the user settings, and the ticks since that write. Settings are
     * saved and synced on every write, so the countdown writes only when the displayed value has changed, and at most once
     * a minute, like the timers. The fuel on board and the sample are written together, so an older pair counts on to the
     * same value (#530)
     */
    private storedFobUnits: number = 0;
    private ticksSinceStore: number = 0;


    private static readonly STORE_INTERVAL_TICKS = 60;

    public static readonly GALLON_FUEL_JETB = new SimpleUnit(UnitFamily.Weight, 'gallon', 2.9484);
    public static readonly IMP_GALLON_FUEL_JETB = new SimpleUnit(UnitFamily.Weight, 'imperial gallon', 3.5408);
    private static readonly LITER_FUEL_JETB = new SimpleUnit(UnitFamily.Weight, 'liter', 0.7789);

    constructor(private readonly options: FuelComputerSettings, private readonly ports: AircraftInputPorts,
                private readonly userSettings: UserSettingManager<CoreUserSettingsTypes>, private readonly fuelOptions: FuelComputerOptions) {
        this.restoreEnteredFob();
        if (this.options.input.fuelComputer.isInterfaced) {
            //Real unit: RS-232 IN, fuel/air data formats B, C and D. A single-engine aircraft sends asterisks in all
            //engine one and engine two fields (KLN 90B Installation manual A-11). Format A has no engine fields at all
            this.realNumberOfEngines = this.ports.rs232In.read('NUMBER OF ENGINES', SimVarValueType.Number);
            this.numberOfEngines = this.realNumberOfEngines === 2 ? 2 : 1;
        }
    }

    public tick(): void {
        if (!this.options.input.fuelComputer.isInterfaced) {
            return;
        }

        //Once per tick, not per SimVar (#458)
        const isReceiving = this.ports.rs232In.isReceiving;
        const targetUnit = this.getTargetUnit();

        //Real unit: RS-232 IN, fuel remaining: format A bytes 3-6, formats B, C and D bytes 3-8 (KLN 90B Installation manual A-10; KLN 89 Installation manual A-1 to A-8).
        //No ARINC 429 label carries fuel
        //A failed input leaves it missing, and a FOB the pilot entered is not a received value (#458)
        if (this.options.input.fuelComputer.fobTransmitted) {
            this.fob = isReceiving ? UnitType.POUND.convertTo(this.ports.rs232In.read('FUEL TOTAL QUANTITY WEIGHT EX1', SimVarValueType.Pounds), targetUnit) : null;
        }

        if (!isReceiving) {
            this.fuelFlow1 = null;
            this.fuelFlow2 = this.realNumberOfEngines === 2 ? null : 0;
            if (this.options.input.fuelComputer.fuelUsedTransmitted) {
                this.fuelUsed1 = null;
                this.fuelUsed2 = null;
            }
            return; //The fuel used is missing: an entered fuel on board keeps its sample until the input returns (#530)
        }

        if (this.realNumberOfEngines === 2) {
            //Real unit: RS-232 IN, formats B, C and D: engine one fuel flow bytes 17-22, engine two bytes 24-29
            //(KLN 90B Installation manual A-11)
            this.fuelFlow1 = UnitType.POUND.convertTo(this.ports.rs232In.read('ENG FUEL FLOW PPH:1', SimVarValueType.PPH), targetUnit);
            this.fuelFlow2 = UnitType.POUND.convertTo(this.ports.rs232In.read('ENG FUEL FLOW PPH:2', SimVarValueType.PPH), targetUnit);

            //Real unit: RS-232 IN, formats B, C and D: engine one fuel used bytes 38-43, engine two bytes 45-50
            //(KLN 90B Installation manual A-11)
            if (this.options.input.fuelComputer.fuelUsedTransmitted) {
                this.fuelUsed1 = UnitType.POUND.convertTo(this.ports.rs232In.read('GENERAL ENG FUEL USED SINCE START:1', SimVarValueType.Pounds), targetUnit);
                this.fuelUsed2 = UnitType.POUND.convertTo(this.ports.rs232In.read('GENERAL ENG FUEL USED SINCE START:2', SimVarValueType.Pounds), targetUnit);
            }
        } else {
            //Real unit: RS-232 IN, total fuel flow: format A bytes 8-11, formats B, C and D bytes 10-15 (KLN 90B Installation
            //manual A-10)
            this.fuelFlow1 = 0;
            for (let i = 1; i <= this.realNumberOfEngines; i++) {
                this.fuelFlow1 += UnitType.POUND.convertTo(this.ports.rs232In.read(`ENG FUEL FLOW PPH:${i}`, SimVarValueType.PPH), targetUnit);
            }

            //Real unit: RS-232 IN, formats B, C and D, total fuel used bytes 31-36 (KLN 90B Installation manual A-11)
            if (this.options.input.fuelComputer.fuelUsedTransmitted) {
                this.fuelUsed1 = 0;
                for (let i = 1; i <= this.realNumberOfEngines; i++) {
                    this.fuelUsed1 += UnitType.POUND.convertTo(this.ports.rs232In.read(`GENERAL ENG FUEL USED SINCE START:${i}`, SimVarValueType.Pounds), targetUnit);
                }
            }
        }

        this.countDownEnteredFob();
    }

    /**
     * The unit the fuel computer reports in, over the type of the fuel for a volume
     */
    private getTargetUnit(): Unit<UnitFamily.Weight> {
        let targetUnit: Unit<UnitFamily.Weight>;

        switch (this.options.input.fuelComputer.unit) {
            case FuelUnit.GAL:
                switch (this.options.input.fuelComputer.type) {
                    case FuelType.AVGAS:
                        targetUnit = UnitType.GALLON_AUTOGAS_FUEL;
                        break;
                    case FuelType.JET_A1:
                        targetUnit = UnitType.GALLON_JET_A_FUEL;
                        break;
                    case FuelType.JET_B:
                        targetUnit = FuelComputer.GALLON_FUEL_JETB;
                        break;
                }
                break;
            case FuelUnit.IMP:
                switch (this.options.input.fuelComputer.type) {
                    case FuelType.AVGAS:
                        targetUnit = UnitType.IMP_GALLON_AUTOGAS_FUEL;
                        break;
                    case FuelType.JET_A1:
                        targetUnit = UnitType.IMP_GALLON_JET_A_FUEL;
                        break;
                    case FuelType.JET_B:
                        targetUnit = FuelComputer.IMP_GALLON_FUEL_JETB;
                        break;
                }
                break;
            case FuelUnit.KG:
                targetUnit = UnitType.KILOGRAM;
                break;
            case FuelUnit.L:
                switch (this.options.input.fuelComputer.type) {
                    case FuelType.AVGAS:
                        targetUnit = UnitType.LITER_AUTOGAS_FUEL;
                        break;
                    case FuelType.JET_A1:
                        targetUnit = UnitType.LITER_JET_A_FUEL;
                        break;
                    case FuelType.JET_B:
                        targetUnit = FuelComputer.LITER_FUEL_JETB;
                        break;
                }
                break;
            case FuelUnit.LB:
                targetUnit = UnitType.POUND;
                break;
        }

        return targetUnit;
    }

    /**
     * Pounds, as the sim reports fuel, in the unit of the fuel computer (a volume by the type of the fuel)
     */
    public convertFromPounds(pounds: number): number {
        return UnitType.POUND.convertTo(pounds, this.getTargetUnit());
    }

    /**
     * #530: the pilot enters the fuel on board on OTH 5 (KLN 90B 5-40), and nothing but the unit knows it: the fuel computer sends
     * asterisks instead (format D, KLN 90B Installation manual A-13), a Shadin computer without a fuel flow display has no fuel
     * remaining to send (Shadin ADC 2000 installation manual 2.5.1), and the unit's RS-232 output carries no fuel item
     * (KLN 90B Installation manual A-4 to A-9). The fuel pages work from the fuel presently on board (KLN 90B 5-39), so the unit counts it
     * down by the fuel used the fuel computer sends (format D bytes 31-36, A-11); the KLN 900 ties the two together, as
     * setting its fuel on board to full zeroes its fuel used (KLN 900 Pilot's Guide 5-42). The fuel used can fall at any
     * moment (an engine start, a reset by the pilot on the fuel computer), so the unit takes each rise over the last
     * sample, and a fall only moves the sample. OTH 8 still shows the received value
     */
    private countDownEnteredFob(): void {
        const fuelComputer = this.options.input.fuelComputer;
        if (fuelComputer.fobTransmitted || !fuelComputer.fuelUsedTransmitted) {
            return;
        }
        const used = this.getTotalFuelUsed();
        if (used === null) {
            return;
        }
        this.ticksSinceStore++;
        const last = this.fuelUsedSample;
        this.fuelUsedSample = used;
        if (last === null || used < last) {
            this.storeEnteredFob(); //Rare; a later power cycle then counts from the new value
            return;
        }
        this.fob = Math.max((this.fob ?? 0) - (used - last), 0);
        if (Math.floor(this.fob) !== this.storedFobUnits && this.ticksSinceStore >= FuelComputer.STORE_INTERVAL_TICKS) {
            this.storeEnteredFob();
        }
    }

    /**
     * The pilot's entry on OTH 5, 0 to 99999 (KLN 90B 5-40, #531). Kept over a power cycle (#530)
     */
    public enterFob(fob: number): void {
        this.fob = Math.max(Math.min(fob, this.fuelOptions.maxFob), 0);
        this.storeEnteredFob();
    }

    /**
     * The fuel on board of a start with the engine running: the aircraft's fuel as an entry, and the sample of fuel used
     * of an earlier flight cleared, so that the first reading only sets the sample and cannot count down from it
     */
    public enterFobAtEngineStart(fob: number): void {
        this.fuelUsedSample = null;
        this.enterFob(fob);
    }

    private storeEnteredFob(): void {
        const fob = this.fob ?? 0;
        this.storedFobUnits = Math.floor(fob);
        this.ticksSinceStore = 0;
        this.userSettings.getSetting('fuelOnBoard').set(fob);
        this.userSettings.getSetting('fuelUsedSample').set(this.fuelUsedSample ?? -1);
    }

    private restoreEnteredFob(): void {
        if (this.options.input.fuelComputer.fobTransmitted) {
            return;
        }
        this.fob = this.userSettings.getSetting('fuelOnBoard').get();
        this.storedFobUnits = Math.floor(this.fob);
        const sample = this.userSettings.getSetting('fuelUsedSample').get();
        this.fuelUsedSample = sample < 0 ? null : sample;
    }


    /**
     * The fuel flow of all engines, null while a value is missing (#458)
     */
    public getTotalFuelFlow(): number | null {
        if (this.fuelFlow1 === null || this.fuelFlow2 === null) {
            return null;
        }
        return this.fuelFlow1 + this.fuelFlow2;
    }

    /**
     * The fuel used by all engines, null while a value is missing (#458)
     */
    public getTotalFuelUsed(): number | null {
        if (this.fuelUsed1 === null || (this.numberOfEngines === 2 && this.fuelUsed2 === null)) {
            return null;
        }
        return this.fuelUsed1 + (this.numberOfEngines === 2 ? this.fuelUsed2! : 0);
    }

    /**
     * An entered fuel on board is stored at power-off and read back at power-on, which also brings back the defaults after
     * a lost user memory (#461, #530). A transmitted one is read again at the next tick
     */
    public reset(evt: PowerEventData) {
        if (this.options.input.fuelComputer.fobTransmitted) {
            this.fob = 0;
        } else if (evt.isPowered) {
            this.restoreEnteredFob();
        } else {
            this.storeEnteredFob();
        }
    }
}
