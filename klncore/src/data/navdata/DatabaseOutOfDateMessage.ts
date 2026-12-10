import {Database} from "./Database";
import {Message} from "../MessageHandler";
import {CalcTickable} from "../../TickController";

/**
 * KLN 90B B-2, KLN 89 B-2: posted when the data base becomes out of date while the unit is on: a date entered on SET 2
 * or the self-test page (the KLN 89's Initialization page), the GPS correcting the date, or the end of the data base
 * passing in flight. It is the only source of this message (#175).
 */
export class DatabaseOutOfDateMessage implements Message, CalcTickable {

    public seen: boolean = false;
    private wasValid: boolean = false;
    private latched: boolean = false;

    /** The data base is given through a getter: the unit builds it late, and until then nothing is checked */
    constructor(public readonly message: string[], private readonly database: () => Database | null) {
    }

    public tick(): void {
        const database = this.database();
        if (database === null) {
            return;
        }
        const dbValidNow = database.isAiracCurrent();
        if (this.wasValid && !dbValidNow) {
            //KLN 90B 3-16, KLN 89 3-17: it stays until the pilot has read it. The change from current to expired sets a
            //latch instead of being the condition itself, which is computed in the calculation tick (#175)
            this.latched = true;
        }
        this.wasValid = dbValidNow;

        if (this.seen) {
            //Gone once read; only a new change from current to expired brings it back (KLN 89 trainer, 2026-10-18)
            this.latched = false;
        }
    }

    public isConditionValid(): boolean {
        return this.latched;
    }

    public onPowerOff(): void {
        //A date already past the end at power-up posts nothing (KLN 89 trainer, 2026-10-18), so the next power-on
        //starts as the first one did (#175)
        this.latched = false;
        this.wasValid = false;
    }
}
