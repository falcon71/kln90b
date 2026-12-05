import {TimeStamp} from "../Time";
import {AiracCycleFormatter, FacilityLoader} from "@microsoft/msfs-sdk";


export class Database {


    public readonly expirationDateString: string;
    /** The moment the next cycle takes effect: the data base is current up to it */
    public readonly expiration: TimeStamp;

    /**
     * DATA BASE OUT OF DATE is the persistent DatabaseOutOfDateMessage alone; the data base posts no copy of its own on
     * a time update (#175)
     */
    constructor(private now: () => TimeStamp) {
        const airac = FacilityLoader.getDatabaseCycles().current;

        this.expiration = TimeStamp.create(airac.expirationTimestamp);
        this.expirationDateString = AiracCycleFormatter.create('{expMinus({dd} {MON} {YY})}')(airac);

        console.log("airac", airac, this.expiration);
    }

    public isAiracCurrent(time: TimeStamp = this.now()): boolean {
        return time.getTimestamp() <= this.expiration.getTimestamp();
    }


}
