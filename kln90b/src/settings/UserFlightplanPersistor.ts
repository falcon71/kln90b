import {DefaultUserSettingManager, EventBus, FacilityClient, ICAO} from "@microsoft/msfs-sdk";
import {KLN90BUserFlightplansSettings, KLN90BUserFlightplansTypes} from "./KLN90BUserFlightplans";
import {Flightplan, FlightplanEvents, KLNFlightplanLeg, KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {MessageHandler} from "@klncore/data/MessageHandler";
import {Flightplanloader} from "../services/Flightplanloader";
import {UserFlightplanLoaderV2} from "./UserFlightplanLoaderV2";
import {encodeFlyOverTrailer} from "@klncore/data/flightplan/FlyOverTrailer";


export interface UserFlightplanLoader {
    restoreAllFlightplan(): Promise<Flightplan[]>;
}

/**
 * In the real unit, FPL 0 is also persisted: https://youtu.be/S1lt2W95bLA?t=181
 */
export class UserFlightplanPersistor extends Flightplanloader {
    private manager: DefaultUserSettingManager<KLN90BUserFlightplansTypes>;

    private v2Loader: UserFlightplanLoader;


    constructor(bus: EventBus, facilityLoader: FacilityClient, messageHandler: MessageHandler) {
        super(bus, facilityLoader, messageHandler);
        bus.getSubscriber<FlightplanEvents>().on("flightplanChanged").handle(this.persistFlightplan.bind(this));
        this.manager = KLN90BUserFlightplansSettings.getManager(bus);
        this.v2Loader = new UserFlightplanLoaderV2(bus, facilityLoader, messageHandler);
    }

    /**
     * Reads the slots as V2, whatever userDataFormat says (#575). Rejects when a slot does not parse
     */
    public restoreAllFlightplan(): Promise<Flightplan[]> {
        return this.v2Loader.restoreAllFlightplan();
    }

    public persistFlightplan(fpl: Flightplan) {
        const setting = this.manager.getSetting(`fpl${fpl.idx}`);

        const userLegs = fpl.getLegs().filter(leg => leg.type === KLNLegType.USER);
        const serialized = userLegs.map(leg => this.serializeLeg(leg)).join("") + encodeFlyOverTrailer(userLegs.map(leg => leg.flyOver === true));
        console.log("persisting flightplan", fpl, serialized);
        setting.set(serialized);
    }

    private serializeLeg(leg: KLNFlightplanLeg): string {
        return ICAO.valueToStringV2(leg.wpt.icaoStruct);
    }


}