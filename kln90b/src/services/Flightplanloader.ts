import {Flightplan, KLNFlightplanLeg, KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {KLN90B_FLIGHTPLAN_SIZES} from "../data/flightplan/KLN90BFlightplanSizes";
import {Message, MessageHandler, OneTimeMessage} from "@klncore/data/MessageHandler";
import {EventBus, FacilityClient, ICAO, IcaoValue} from "@microsoft/msfs-sdk";

export abstract class Flightplanloader {
    protected constructor(protected readonly bus: EventBus, protected readonly facilityLoader: FacilityClient, protected messageHandler: MessageHandler) {
    }

    /**
     * Converts the list of icaos into a KLN flightplan. It will keep the number of legs below 30 and it will ignore
     * wapoints that can no longer be found. Messages will be generated for each deleted waypoint
     * @param icaos
     * @param fplIdx
     * @param flyOver flyOver[i] belongs to icaos[i]. It travels with its leg through the drop of a missing waypoint and
     * the cut at 30 legs
     * @protected
     */
    protected async loadIcaos(icaos: IcaoValue[], fplIdx: number = 0, flyOver: boolean[] = []): Promise<Flightplan> {
        const messages: Message[] = [];

        for (let i = 30; i < icaos.length; i++) { //I'm terribly sorry, but the KLN90B flightplans can only have a maximum of 30 legs
            messages.push(new OneTimeMessage([`WAYPOINT ${icaos[i].ident} DELETED`]));
        }

        const promises = icaos.slice(0, 30).map((icao, i) => this.convertToKLNLeg(icao, flyOver[i] === true));
        const legs = await Promise.all(promises);

        messages.push(...(legs.filter(l => l instanceof OneTimeMessage) as OneTimeMessage[]));
        this.addDeletedMessages(messages);

        const fpl = new Flightplan(fplIdx, legs.filter(l => !(l instanceof OneTimeMessage)) as KLNFlightplanLeg[], this.bus, KLN90B_FLIGHTPLAN_SIZES);
        console.log("loaded flightplan", fpl);
        return fpl;
    }

    /**
     * Posts the WAYPOINT DELETED messages of a load. B-3: when more than ten waypoints are deleted, the first ten are
     * shown and then OTHER WAYPOINTS DELETED
     * @param messages
     * @protected
     */
    protected addDeletedMessages(messages: Message[]): void {
        if (messages.length > 10) {
            messages = messages.slice(0, 10);
            messages.push(new OneTimeMessage(["OTHER WAYPOINTS DELETED"]));
        }
        messages.forEach(this.messageHandler.addMessage.bind(this.messageHandler));
    }

    private async convertToKLNLeg(icao: IcaoValue, flyOver: boolean): Promise<KLNFlightplanLeg | OneTimeMessage> {
        try {
            const facility = await this.facilityLoader.getFacility(ICAO.getFacilityTypeFromValue(icao), icao);
            return flyOver ? {wpt: facility, type: KLNLegType.USER, flyOver: true} : {wpt: facility, type: KLNLegType.USER};
        } catch (e) {
            console.error(`Error converting ${icao}`, e);
            return new OneTimeMessage([`WAYPOINT ${icao.ident} DELETED`]);
        }
    }
}