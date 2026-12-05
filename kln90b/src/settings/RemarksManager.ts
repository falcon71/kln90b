import {DefaultUserSettingManager, EventBus, FacilitySearchType, ICAO, IcaoValue} from '@microsoft/msfs-sdk';
import {KLN90BUserSettings} from "./KLN90BUserSettings";
import {KLN90BUserRemarkSettings, KLN90BUserRemarkTypes, NUM_REMARKS} from "./KLN90BUserRemarkSettings";
import {UserMemoryLostEvent} from "@klncore/PowerEvent";
import {KLNFacilityLoader} from "@klncore/data/navdata/KLNFacilityLoader";

export interface RemarksChangedEvent {
    /** The V2 ICAO string of the waypoint whose remarks changed */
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
 * This class holds the remarks entered for airports on the apt 5 page (3-47).
 * A remark is keyed by the waypoint's ICAO (#562): a user airport and a database airport may share an ident.
 * The slots of earlier versions hold the ident; they are read by the constructor and keyed by migrate.
 */
export class RemarksManager {
    /** By the V2 ICAO string */
    private remarks: {
        [icaoV2: string]: RemarkLines;
    } = {};

    /** The remarks of format-0 slots that wait for migrate, null once the slots are of format 2 */
    private pending: { ident: string, lines: RemarkLines }[] | null = null;

    private manager: DefaultUserSettingManager<KLN90BUserRemarkTypes>;

    constructor(private readonly bus: EventBus, readonly userSettings: KLN90BUserSettings) {
        this.manager = KLN90BUserRemarkSettings.getManager(bus);
        this.loadRemarks();
        console.log("Loaded remarks", this.remarks, this.pending);
        //#461: the remarks are part of the user memory a failed battery loses at the power-on; the slots are already empty
        bus.getSubscriber<UserMemoryLostEvent>().on("userMemoryLost").handle(() => {
            this.remarks = {};
            if (this.pending !== null) {
                this.pending = []; //A new list, so that a running migrate drops what it read before the loss
            }
        });
    }

    public saveRemarks(icao: IcaoValue, remarks: RemarkLines) {
        const key = ICAO.valueToStringV2(icao);
        const hasRemarks = remarks[0] || remarks[1] || remarks[2];
        //3-47, C-2: the remarks of up to 100 airports. Only a new airport can overflow the list; a change or a delete of
        //an airport in a full list always fits (#92)
        if (hasRemarks && !this.remarks.hasOwnProperty(key) && this.count() >= NUM_REMARKS) {
            throw new Error("RMKS FULL");
        }
        if (hasRemarks) {
            this.remarks[key] = remarks;
        } else {
            delete this.remarks[key];
        }
        console.log("Remarks", this.remarks);


        this.saveAllRemarks();

        this.bus.getPublisher<RemarksChangedEvent>().pub("changed", key);
    }

    public deleteRemarks(icao: IcaoValue): void {
        this.saveRemarks(icao, ["", "", ""]);
    }

    public getRemarks(icao: IcaoValue): RemarkLines {
        const key = ICAO.valueToStringV2(icao);
        if (this.remarks.hasOwnProperty(key)) {
            return this.remarks[key];
        }
        return ["           ", "           ", "           "];
    }

    /**
     * The waypoints with remarks, sorted by ident (3-47), and those of one ident by the V2 string
     */
    public getWaypointsWithRemarks(): IcaoValue[] {
        return Object.keys(this.remarks)
            .map(key => ICAO.stringV2ToValue(key))
            .sort((a, b) => a.ident.localeCompare(b.ident) || ICAO.valueToStringV2(a).localeCompare(ICAO.valueToStringV2(b)));
    }

    /**
     * #562: keys the remarks of the format-0 slots of earlier versions by the ICAO of the first airport, user or
     * database, that the facility loader finds for the ident. An ident that finds none is kept under the database
     * airport's ICAO (no region), so that nothing is lost. The slots are then written in format 2.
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
                const key = ICAO.valueToStringV2(found[i]);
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
        for (let i = 0; i < NUM_REMARKS; i++) {
            const rmk = this.manager.getSetting(`rmk${i}`).get();
            if (rmk !== "") {
                if (isV2) {
                    this.remarks[rmk.substring(0, ICAO_V2_LENGTH)] = RemarksManager.splitLines(rmk.substring(ICAO_V2_LENGTH));
                } else {
                    const ident = rmk.substring(0, FORMAT_0_IDENT_LENGTH).trim(); //The ident is padded with blanks to 4 characters (#140)
                    this.pending!.push({ident, lines: RemarksManager.splitLines(rmk.substring(FORMAT_0_IDENT_LENGTH))});
                }
            }
        }
    }

    private static splitLines(text: string): RemarkLines {
        const lines = text.match(/.{1,11}/g) ?? [];
        return [0, 1, 2].map(i => (lines[i] ?? "").padEnd(11, " ")) as RemarkLines;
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
        for (; i < NUM_REMARKS; i++) {
            this.manager.getSetting(`rmk${i}`).set("");
        }
    }

}
