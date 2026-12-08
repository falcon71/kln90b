import {EventBus, FacilityClient, ICAO, IcaoValue, UserSettingManager} from "@microsoft/msfs-sdk";
import {Flightplan, FlightplanEvents, FlightplanSizes, KLNFlightplanLeg, KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {Message, MessageHandler} from "@klncore/data/MessageHandler";
import {decodeFlyOverTrailer, encodeFlyOverTrailer} from "@klncore/data/flightplan/FlyOverTrailer";
import {parseIcaoStringV2} from "@klncore/data/StoredIcao";

/**
 * The settings of the slots a unit passes in: fpl0 to fpl<count - 1>. A slot holds the plan's USER legs as V2 ICAO
 * strings of 19 characters each, then the fly-over trailer (#77)
 */
export type FlightplanSlotSettingsTypes = { [slot: `fpl${number}`]: string };

/** The unit's texts of the messages of waypoints a load deletes */
export interface DeletedWaypointMessages {
    /** KLN 90B B-4: WAYPOINT x DELETED */
    deleted(ident: string): Message;

    /** KLN 90B B-3: OTHER WAYPOINTS DELETED */
    others(): Message;
}

export interface FlightplanStoreOptions {
    /** The number of plans, FPL 0 included */
    count: number;
    sizes: FlightplanSizes;
    messages: DeletedWaypointMessages;
}

/** What the slots hold, read but not yet taken: no plan is built and no message posted */
export interface StoredFlightplans {
    /** Per plan, FPL 0 first: the USER legs with their flyOver flag */
    legs: KLNFlightplanLeg[][];
    /** Per plan: the idents cut past sizes.enRouteLegs first, then the ones the database no longer has, in plan order */
    deleted: string[][];
}

/** The most waypoints named one by one before OTHER WAYPOINTS DELETED (KLN 90B B-3) */
const MAX_NAMED_DELETED = 10;

/**
 * Posts the messages of the waypoints a load deleted. KLN 90B B-3: when more than ten waypoints are deleted, the first
 * ten are named and then the message of the others follows
 */
export function postDeletedMessages(handler: MessageHandler, idents: readonly string[], messages: DeletedWaypointMessages): void {
    for (let i = 0; i < idents.length && i < MAX_NAMED_DELETED; i++) {
        handler.addMessage(messages.deleted(idents[i]));
    }
    if (idents.length > MAX_NAMED_DELETED) {
        handler.addMessage(messages.others());
    }
}

/** A stored V2 ICAO string has a fixed length */
const CELL_LENGTH = 19;

/**
 * The flight plans in the unit's storage. In the real unit, FPL 0 is also persisted: https://youtu.be/S1lt2W95bLA?t=181
 *
 * Reading the slots changes nothing: the unit decides whether it takes what was read (createPlans) and posts the
 * messages of the deleted waypoints (postDeleted). Every plan that publishes a change is written to its slot.
 */
export class FlightplanStore {
    private readonly count: number;
    private readonly sizes: FlightplanSizes;
    private readonly messages: DeletedWaypointMessages;

    constructor(private readonly bus: EventBus,
                private readonly facilityLoader: FacilityClient,
                private readonly handler: MessageHandler,
                private readonly settings: UserSettingManager<FlightplanSlotSettingsTypes>,
                options: FlightplanStoreOptions) {
        this.count = options.count;
        this.sizes = options.sizes;
        this.messages = options.messages;
        bus.getSubscriber<FlightplanEvents>().on("flightplanChanged").handle(this.persist.bind(this));
    }

    /**
     * Reads every slot as V2 (#575). Posts nothing
     * @returns rejects when a slot does not parse
     */
    public read(): Promise<StoredFlightplans> {
        const plans: Promise<{ legs: KLNFlightplanLeg[], deleted: string[] }>[] = [];
        for (let idx = 0; idx < this.count; idx++) {
            plans.push(this.readPlan(idx));
        }
        return Promise.all(plans).then(read => ({
            legs: read.map(plan => plan.legs),
            deleted: read.map(plan => plan.deleted),
        }));
    }

    /**
     * @param stored what read gave, or null for empty plans
     * @returns the plans, FPL 0 first. Publishes nothing
     */
    public createPlans(stored: StoredFlightplans | null): Flightplan[] {
        const plans: Flightplan[] = [];
        for (let idx = 0; idx < this.count; idx++) {
            plans.push(new Flightplan(idx, stored === null ? [] : stored.legs[idx].slice(), this.bus, this.sizes));
        }
        return plans;
    }

    /** Posts the messages of the waypoints the read deleted, plan by plan */
    public postDeleted(stored: StoredFlightplans): void {
        for (const idents of stored.deleted) {
            postDeletedMessages(this.handler, idents, this.messages);
        }
    }

    /** Writes the plan's USER legs to its slot */
    public persist(fpl: Flightplan): void {
        const userLegs = fpl.getLegs().filter(leg => leg.type === KLNLegType.USER);
        const serialized = userLegs.map(leg => ICAO.valueToStringV2(leg.wpt.icaoStruct)).join("")
            + encodeFlyOverTrailer(userLegs.map(leg => leg.flyOver === true));
        this.settings.getSetting(`fpl${fpl.idx}`).set(serialized);
    }

    private async readPlan(idx: number): Promise<{ legs: KLNFlightplanLeg[], deleted: string[] }> {
        const serialized = this.settings.getSetting(`fpl${idx}`).get();
        if (serialized === "") {
            return {legs: [], deleted: []};
        }

        const parsed = parsePlanSlot(serialized);
        if (parsed === null) {
            throw new Error(`Flight plan fpl${idx} does not parse: ${serialized}`);
        }
        return this.loadIcaos(parsed.legs, parsed.flyOver);
    }

    /**
     * Converts the icaos into legs. It keeps at most sizes.enRouteLegs of them (KLN 90B 4-1) and drops the waypoints the
     * database no longer has
     * @param flyOver flyOver[i] belongs to icaos[i]. It travels with its leg through the drop of a missing waypoint and
     * the cut
     */
    private async loadIcaos(icaos: IcaoValue[], flyOver: boolean[]): Promise<{ legs: KLNFlightplanLeg[], deleted: string[] }> {
        const deleted = icaos.slice(this.sizes.enRouteLegs).map(icao => icao.ident);
        const kept = icaos.slice(0, this.sizes.enRouteLegs);
        const converted = await Promise.all(kept.map((icao, i) => this.convertToKLNLeg(icao, flyOver[i] === true)));

        const legs: KLNFlightplanLeg[] = [];
        converted.forEach((leg, i) => {
            if (leg === null) {
                deleted.push(kept[i].ident);
            } else {
                legs.push(leg);
            }
        });
        return {legs, deleted};
    }

    private async convertToKLNLeg(icao: IcaoValue, flyOver: boolean): Promise<KLNFlightplanLeg | null> {
        try {
            const facility = await this.facilityLoader.getFacility(ICAO.getFacilityTypeFromValue(icao), icao);
            return flyOver ? {wpt: facility, type: KLNLegType.USER, flyOver: true} : {wpt: facility, type: KLNLegType.USER};
        } catch (e) {
            console.error(`Error converting ${icao}`, e);
            return null;
        }
    }
}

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
