import {EventBus, FacilitySearchType, ICAO, IcaoValue, UserSettingManager} from '@microsoft/msfs-sdk';
import {UserMemoryLostEvent} from "../PowerEvent";
import {KLNFacilityLoader} from "../data/navdata/KLNFacilityLoader";
import {FacilityRepositorySyncData, FacilityRepositorySyncType, KLNFacilityRepository} from "../data/navdata/KLNFacilityRepository";
import {isUserWaypointIcao} from "../data/navdata/IcaoBuilder";
import {sameWaypoint} from "../data/navdata/WaypointIdentity";

export interface RemarksChangedEvent {
    /** The remark key of the waypoint whose remarks changed: its V2 ICAO string, with a database airport's region left empty (#596) */
    changed: string;
}

/** The value of remarkFormat whose slots start with the V2 ICAO string (#562) */
const FORMAT_ICAO_V2 = 2;
/** The V2 ICAO string has a fixed length */
const ICAO_V2_LENGTH = ICAO.EMPTY_V2.length;
/** The format-0 slots of the versions before #562: the ident, padded with blanks to 4 characters */
const FORMAT_0_IDENT_LENGTH = 4;

type RemarkLines = [string, string, string];

/**
 * The key of a remark (#596): the V2 ICAO string, with the region left empty for an airport that is not a user waypoint.
 * One database airport arrives with an empty region (the ident search) and with its own (`K1`, a load; sim, 2026-12-13),
 * which is the one waypoint of `sameWaypoint`; a user airport keeps its region and so stays another waypoint (#564).
 */
function remarkKey(icao: IcaoValue): string {
    if (icao.type === 'A' && !isUserWaypointIcao(icao)) {
        return ICAO.valueToStringV2(ICAO.value('A', '', icao.airport, icao.ident));
    }
    return ICAO.valueToStringV2(icao);
}

/**
 * The settings of the slots a unit passes in: the slots rmk0 to rmk<slotCount - 1> and the format of the slots (#562).
 * A slot holds the waypoint's V2 ICAO string (a database airport without its region, #596) followed by the three lines, or in format 0 the ident padded to 4 characters.
 */
export type RemarkSettingsTypes = {
    [slot: `rmk${number}`]: string;
    remarkFormat: number;
};

export interface RemarksOptions {
    /** The number of slots, which is the number of airports that can have remarks */
    slotCount: number;
    /** The characters of one line of a remark */
    lineLength: number;
}

/**
 * This class holds the remarks entered for airports on the remark page (KLN 90B APT 5, 3-47: three lines of 11 characters; KLN 89 APT 6, 3-50, 3-51: the guide says 14 characters, the unit passes 16 from its trainer, 2026-12-05).
 * A remark is keyed by the waypoint's ICAO (#562): a user airport and a database airport may share an ident.
 * The slots of earlier versions hold the ident; they are read by the constructor and keyed by migrate.
 */
export class RemarksManager {
    /** By the V2 ICAO string, with a database airport's region left empty; a user waypoint keeps its XX or XY (#596) */
    private remarks: {
        [icaoV2: string]: RemarkLines;
    } = {};

    /** The remarks of format-0 slots that wait for migrate, null once the slots are of format 2 */
    private pending: { ident: string, lines: RemarkLines }[] | null = null;

    private readonly slotCount: number;
    private readonly lineLength: number;

    constructor(private readonly bus: EventBus, private readonly manager: UserSettingManager<RemarkSettingsTypes>, options: RemarksOptions) {
        this.slotCount = options.slotCount;
        this.lineLength = options.lineLength;
        this.loadRemarks();
        console.log("Loaded remarks", this.remarks, this.pending);
        //#461: the remarks are part of the user memory a failed battery loses at the power-on. The unit has emptied the
        //slots, but the removals of the user waypoints of the same loss can reach the #563 handler below before this one,
        //and each of them writes the remarks still held back into the slots. The slots are emptied again, so that no
        //order of the handlers keeps a remark
        bus.getSubscriber<UserMemoryLostEvent>().on("userMemoryLost").handle(() => {
            this.remarks = {};
            if (this.pending !== null) {
                this.pending = []; //A new list, so that a running migrate drops what it read before the loss
            }
            this.saveAllRemarks();
        });
        //#563: a remark goes with its waypoint. The repository publishes every removal of a user waypoint, also of another
        //instrument's, and the remark of each ICAO it names is deleted (KLN 89 3-57, 3-66; KLN 90B 3-47; KLN 89 trainer, 2026-12-05)
        bus.getSubscriber<{ [KLNFacilityRepository.SYNC_TOPIC]: FacilityRepositorySyncData }>().on(KLNFacilityRepository.SYNC_TOPIC).handle(data => {
            if (data.type === FacilityRepositorySyncType.Remove) {
                for (const icao of data.facs) {
                    if (this.hasRemarks(icao)) {
                        this.deleteRemarks(icao);
                    }
                }
            }
        });
    }

    /**
     * Stores the three lines of the airport. A remark whose lines are all blank stays, listed and counted, until
     * deleteRemarks removes it (KLN 89 trainer, 2026-12-05; KLN 90B 3-47, KLN 89 3-50, 3-51 describe no other way out of the list).
     */
    public saveRemarks(icao: IcaoValue, remarks: RemarkLines) {
        const key = remarkKey(icao);
        //KLN 90B 3-47, C-2; KLN 89 3-50: the remarks of up to 100 airports. Only a new airport can overflow the list; a change or a delete of
        //an airport in a full list always fits (#92)
        if (!this.remarks.hasOwnProperty(key) && this.count() >= this.slotCount) {
            throw new Error("RMKS FULL");
        }
        this.remarks[key] = remarks.map(line => line.padEnd(this.lineLength, " ")) as RemarkLines;
        this.storeAndPublish(key);
    }

    /** Removes the airport's remarks from the list (KLN 90B 3-47: OTH 4; KLN 89 3-50, 3-51) */
    public deleteRemarks(icao: IcaoValue): void {
        const key = remarkKey(icao);
        delete this.remarks[key];
        this.storeAndPublish(key);
    }

    private storeAndPublish(key: string): void {
        console.log("Remarks", this.remarks);

        this.saveAllRemarks();

        this.bus.getPublisher<RemarksChangedEvent>().pub("changed", key);
    }

    public getRemarks(icao: IcaoValue): RemarkLines {
        const key = remarkKey(icao);
        if (this.remarks.hasOwnProperty(key)) {
            return this.remarks[key];
        }
        //#562: a format-0 remark that waits for migrate is keyed by ident, and the old format had only airports. Until
        //migrate has found its airport it is the remark of the airport of that ident, so that the page shows it and a save
        //carries its lines along
        if (this.pending !== null && icao.type === 'A') {
            const old = this.pending.find(p => p.ident === icao.ident);
            if (old !== undefined) {
                return old.lines;
            }
        }
        const empty = " ".repeat(this.lineLength);
        return [empty, empty, empty];
    }

    /**
     * Whether the waypoint has a remark in the list, also one whose lines are all blank (KLN 89 3-50: APT 6 shows
     * `[Remarks]` for an airport without one, and three blank lines for a blank one, the KLN 89 trainer 2026-12-05)
     */
    public hasRemarks(icao: IcaoValue): boolean {
        return this.remarks.hasOwnProperty(remarkKey(icao));
    }

    /**
     * The waypoints with remarks, sorted by ident (KLN 90B 3-47), and those of one ident by the remark key (the V2 string, with a database airport's region left empty, #596)
     */
    public getWaypointsWithRemarks(): IcaoValue[] {
        return Object.keys(this.remarks)
            .map(key => ICAO.stringV2ToValue(key))
            .sort((a, b) => a.ident.localeCompare(b.ident) || ICAO.valueToStringV2(a).localeCompare(ICAO.valueToStringV2(b)));
    }

    /**
     * #562: keys the remarks of the format-0 slots of earlier versions by the ICAO of the first airport, user or
     * database, that the facility loader finds for the ident. An ident that finds none is kept under the database
     * airport's ICAO (no region) by this method; `dropMissing`, which a unit calls next, then drops it, as it drops any remark of an airport
     * the data base lacks (#563; KLN 89 3-57, 3-66; KLN 90B 3-47). The slots are then written in format 2.
     * Does nothing once the slots are of format 2.
     */
    public async migrate(loader: KLNFacilityLoader): Promise<void> {
        const pending = this.pending;
        if (pending === null) {
            return;
        }
        const found = await Promise.all(pending.map(p => RemarksManager.findAirport(loader, p.ident)));
        if (this.pending === pending) { //Else the user memory was lost meanwhile (#461)
            pending.forEach((p, i) => {
                const key = remarkKey(found[i]);
                if (!this.remarks.hasOwnProperty(key)) { //A remark saved meanwhile is newer
                    this.remarks[key] = p.lines;
                }
            });
        }
        this.pending = null;
        this.saveAllRemarks();
        this.manager.getSetting("remarkFormat").set(FORMAT_ICAO_V2);
        console.log("Migrated remarks", this.remarks);
        for (const key of Object.keys(this.remarks)) {
            this.bus.getPublisher<RemarksChangedEvent>().pub("changed", key);
        }
    }

    /**
     * #563: drops the remarks of waypoints that no longer exist, at the boot. A user waypoint exists when the repository
     * holds it (a unit restores its user waypoints first); any other waypoint when the data base finds it by its ident. A
     * data base that has been replaced by another cycle can lack an airport (KLN 89 3-57, 3-66; KLN 90B 3-47; KLN 89 trainer,
     * 2026-12-05). A search that fails keeps the remark, since a failure does not say the waypoint is gone, and so does an ICAO
     * of a type the sim has no search for. A remark saved again or lost while the searches run is not touched: it is no longer
     * the lines the check started with.
     */
    public async dropMissing(loader: KLNFacilityLoader, repository: KLNFacilityRepository): Promise<void> {
        const start = Object.keys(this.remarks).map(key => ({key, lines: this.remarks[key], icao: ICAO.stringV2ToValue(key)}));
        const missing = await Promise.all(start.map(async entry => {
            if (isUserWaypointIcao(entry.icao)) {
                return repository.get(entry.icao) === undefined;
            }
            const type = RemarksManager.searchType(entry.icao);
            if (type === undefined) {
                return false;
            }
            try {
                const results = await loader.searchByIdentWithIcaoStructs(type, entry.icao.ident);
                return !results.some(found => sameWaypoint(found, entry.icao));
            } catch (e) {
                console.warn("Remarks: the search for", entry.key, "failed, its remark is kept", e);
                return false;
            }
        }));
        const dropped: string[] = [];
        start.forEach((entry, i) => {
            if (missing[i] && this.remarks[entry.key] === entry.lines) {
                delete this.remarks[entry.key];
                dropped.push(entry.key);
            }
        });
        if (dropped.length > 0) {
            console.log("Dropped the remarks of missing waypoints", dropped);
            this.saveAllRemarks();
            for (const key of dropped) {
                this.bus.getPublisher<RemarksChangedEvent>().pub("changed", key);
            }
        }
    }

    private static searchType(icao: IcaoValue): FacilitySearchType | undefined {
        switch (icao.type) {
            case 'A':
                return FacilitySearchType.Airport;
            case 'V':
                return FacilitySearchType.Vor;
            case 'N':
                return FacilitySearchType.Ndb;
            case 'W':
                return FacilitySearchType.Intersection;
            default:
                return undefined;
        }
    }

    private static async findAirport(loader: KLNFacilityLoader, ident: string): Promise<IcaoValue> {
        const results = await loader.searchByIdentWithIcaoStructs(FacilitySearchType.Airport, ident);
        return results.find(icao => icao.ident === ident) ?? ICAO.value('A', '', '', ident);
    }

    /** The airports with remarks, including those of the format-0 slots that wait for migrate */
    private count(): number {
        return Object.keys(this.remarks).length + (this.pending?.length ?? 0);
    }

    private loadRemarks() {
        const isV2 = this.manager.getSetting("remarkFormat").get() === FORMAT_ICAO_V2;
        if (!isV2) {
            this.pending = [];
        }
        for (let i = 0; i < this.slotCount; i++) {
            const rmk = this.manager.getSetting(`rmk${i}`).get();
            if (rmk !== "") {
                if (isV2) {
                    //#596: a slot saved with a database region is keyed without it; the lower slot keeps a key two slots share
                    const key = remarkKey(ICAO.stringV2ToValue(rmk.substring(0, ICAO_V2_LENGTH)));
                    if (!this.remarks.hasOwnProperty(key)) {
                        this.remarks[key] = this.splitLines(rmk.substring(ICAO_V2_LENGTH));
                    }
                } else {
                    const ident = rmk.substring(0, FORMAT_0_IDENT_LENGTH).trim(); //The ident is padded with blanks to 4 characters (#140)
                    this.pending!.push({ident, lines: this.splitLines(rmk.substring(FORMAT_0_IDENT_LENGTH))});
                }
            }
        }
    }

    private splitLines(text: string): RemarkLines {
        const lines: string[] = [];
        for (let i = 0; i < 3; i++) {
            lines.push(text.substring(i * this.lineLength, (i + 1) * this.lineLength).padEnd(this.lineLength, " "));
        }
        return lines as RemarkLines;
    }

    private saveAllRemarks() {
        if (this.pending !== null) {
            return; //The slots are still of format 0; migrate writes them all, with the remarks saved meanwhile
        }
        let i = 0;
        for (const key in this.remarks) {
            const joinedText = this.remarks[key].join("");
            this.manager.getSetting(`rmk${i}`).set(key + joinedText);
            i++;
        }
        //#92: the slots after the last airport are emptied, or a deleted airport's remarks come back at the next load
        for (; i < this.slotCount; i++) {
            this.manager.getSetting(`rmk${i}`).set("");
        }
    }

}
