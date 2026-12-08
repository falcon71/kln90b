import {DefaultUserSettingManager, EventBus, FacilityClient, IcaoValue} from "@microsoft/msfs-sdk";
import {KLN90BUserFlightplansSettings, KLN90BUserFlightplansTypes} from "./KLN90BUserFlightplans";
import {Flightplan} from "@klncore/data/flightplan/Flightplan";
import {KLN90B_FLIGHTPLAN_SIZES} from "../data/flightplan/KLN90BFlightplanSizes";
import {MessageHandler} from "@klncore/data/MessageHandler";
import {Flightplanloader} from "../services/Flightplanloader";
import {UserFlightplanLoader} from "./UserFlightplanPersistor";
import {decodeFlyOverTrailer} from "@klncore/data/flightplan/FlyOverTrailer";
import {parseIcaoStringV2} from "@klncore/data/StoredIcao";


export class UserFlightplanLoaderV2 extends Flightplanloader implements UserFlightplanLoader {
    private manager: DefaultUserSettingManager<KLN90BUserFlightplansTypes>;

    constructor(bus: EventBus, facilityLoader: FacilityClient, messageHandler: MessageHandler) {
        super(bus, facilityLoader, messageHandler);
        this.manager = KLN90BUserFlightplansSettings.getManager(bus);
    }

    public restoreAllFlightplan(): Promise<Flightplan[]> {
        const promises = Array(26).fill(undefined).map((_, i) => this.restoreFlightplan.bind(this)(i));
        return Promise.all(promises);
    }

    private async restoreFlightplan(idx: number): Promise<Flightplan> {
        try {
            const setting = this.manager.getSetting(`fpl${idx}`);

            const serialized = setting.get();
            console.log(`restoring flightplan ${idx}`, serialized);

            if (serialized === "") {
                return new Flightplan(idx, [], this.bus, KLN90B_FLIGHTPLAN_SIZES);
            }

            const parsed = parsePlanSlot(serialized);
            if (parsed === null) {
                throw new Error(`Flight plan fpl${idx} does not parse: ${serialized}`);
            }
            return await this.loadIcaos(parsed.legs, idx, parsed.flyOver);
        } catch (e) {
            console.log(`Error restoring fpl ${idx}`, e);
            throw e;
        }
    }


}

/** A stored V2 ICAO string has a fixed length */
const CELL_LENGTH = 19;

/**
 * The strict parse of a stored plan (#575): whole cells of a stored V2 ICAO string each, then the fly-over trailer
 * (#77), which must decode. A V1 plan does not parse, also when its length is a multiple of 19.
 * @returns the legs and their fly-over flags, or null when the slot does not parse
 */
function parsePlanSlot(serialized: unknown): { legs: IcaoValue[], flyOver: boolean[] } | null {
    if (typeof serialized !== "string") {
        return null;
    }
    //What does not fill a cell is the trailer; its decode checks that its length fits the legs
    const legCount = Math.floor(serialized.length / CELL_LENGTH);
    const legs: IcaoValue[] = [];
    for (let i = 0; i < legCount; i++) {
        const icao = parseIcaoStringV2(serialized.substring(i * CELL_LENGTH, (i + 1) * CELL_LENGTH));
        if (icao === null) {
            return null;
        }
        legs.push(icao);
    }
    const flyOver = decodeFlyOverTrailer(serialized.substring(legCount * CELL_LENGTH), legCount);
    return flyOver === null ? null : {legs, flyOver};
}
