import {TimeStamp} from "../Time";
import {AiracCycleFormatter, FacilityLoader} from "@microsoft/msfs-sdk";


export class Database {


    public readonly expirationDateString: string;
    /** The moment the current cycle takes effect: the data base is not to be used before it (KLN 90B 2-3, KLN 89 2-3) */
    public readonly effective: TimeStamp;
    /** The moment the next cycle takes effect: the data base is current up to it */
    public readonly expiration: TimeStamp;

    /**
     * The ident of the current cycle, "YYCC" (the year and the cycle of the year), null when the cycle is unknown. The
     * SDK falls back to the calendar's current cycle for a range it cannot parse, so null needs an ident of another form
     */
    public readonly cycleIdent: string | null;

    /**
     * DATA BASE OUT OF DATE is the persistent DatabaseOutOfDateMessage alone; the data base posts no copy of its own on
     * a time update (#175)
     */
    constructor(private now: () => TimeStamp) {
        const airac = FacilityLoader.getDatabaseCycles().current;

        this.effective = TimeStamp.create(airac.effectiveTimestamp);
        this.expiration = TimeStamp.create(airac.expirationTimestamp);
        this.expirationDateString = AiracCycleFormatter.create('{expMinus({dd} {MON} {YY})}')(airac);

        this.cycleIdent = typeof airac.ident === 'string' && /^\d{4}$/.test(airac.ident) ? airac.ident : null;

        console.log("airac", airac, this.expiration);
    }

    public isAiracCurrent(time: TimeStamp = this.now()): boolean {
        return time.getTimestamp() <= this.expiration.getTimestamp();
    }

    /** Whether the time is at or after the effective date of the current cycle */
    public isEffective(time: TimeStamp = this.now()): boolean {
        return time.getTimestamp() >= this.effective.getTimestamp();
    }

}
