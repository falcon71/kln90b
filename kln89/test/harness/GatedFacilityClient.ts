import {Facility, FacilitySearchType, FacilityType, ICAO, IcaoValue} from '@microsoft/msfs-sdk';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {ActualFacilityClient} from '@klncore/data/navdata/KLNFacilityLoader';

/** A call the gate holds: what it asks for, and how to let it answer */
export interface GatedCall {
    /** `search <ident>` for an ident search, `get <ident>` for a facility load */
    readonly description: string;
    /** Lets the call answer from the memory client, as the memory client answers now */
    release(): void;
    /** Lets the call fail, as a load of a waypoint the database does not have (or no longer has) fails */
    fail(): void;
}

/**
 * A facility client over MemoryFacilityClient whose answers a test releases by hand, in the order it chooses: for the
 * late answers of the review focus of session 4 (a click or a scan step whose answer comes after a later one's, a
 * search pending at a power-off). It holds the ident searches and the facility loads while it is closed; the nearest
 * sessions and the initialization pass through. It is open at first, so that a unit boots on it as on the memory
 * client; {@link close} starts holding.
 *
 * Pass it as `facilityClient` of the boot options (`client.asClient()`).
 */
export class GatedFacilityClient {
    private readonly held: GatedCall[] = [];
    private closed = false;

    constructor(public readonly memory: MemoryFacilityClient) {
    }

    /** From now on every ident search and facility load waits until the test releases it */
    public close(): void {
        this.closed = true;
    }

    /** Releases every call held and answers the later ones at once */
    public open(): void {
        this.closed = false;
        this.releaseAll();
    }

    /** The calls held, oldest first */
    public pending(): readonly GatedCall[] {
        return this.held.slice();
    }

    /** The descriptions of the calls held, oldest first */
    public descriptions(): string[] {
        return this.held.map(call => call.description);
    }

    /**
     * Releases the call held with this description; the oldest one when several have it
     * @throws Error if none is held
     */
    public release(description: string): void {
        const call = this.held.find(c => c.description === description);
        if (call === undefined) {
            throw new Error(`GatedFacilityClient: no call "${description}" is held; held: ${this.descriptions().join(', ')}`);
        }
        call.release();
    }

    /** Releases the calls held now. Their answers may start new calls, which the gate holds while it is closed */
    public releaseAll(): void {
        this.pending().forEach(call => call.release());
    }

    /**
     * Releases calls until none is held, also the ones the answers start
     * @param flush lets the answers run, between two rounds: the fake clock's `unit.ticks(0)`
     */
    public async drain(flush: () => Promise<void>): Promise<void> {
        await flush();
        for (let round = 0; this.held.length > 0; round++) {
            if (round > 2000) {
                throw new Error(`GatedFacilityClient: the calls do not end: ${this.descriptions().join(', ')}`);
            }
            this.releaseAll();
            await flush();
        }
    }

    /** The client, typed as the unit's platform takes it */
    public asClient(): ActualFacilityClient {
        return this as unknown as ActualFacilityClient;
    }

    public awaitInitialization(): Promise<void> {
        return this.memory.awaitInitialization();
    }

    public startNearestSearchSessionWithIcaoStructs(type: FacilitySearchType): Promise<any> {
        return this.memory.startNearestSearchSessionWithIcaoStructs(type);
    }

    public getAirway(name: string, type: number, icao: IcaoValue): Promise<any> {
        return this.memory.getAirway(name, type, icao);
    }

    public getFacility(type: FacilityType, icao: IcaoValue | string): Promise<Facility> {
        const ident = typeof icao === 'string' ? icao.trim() : icao.ident;
        return this.gate(`get ${ident}`, () => this.memory.getFacility(type, icao));
    }

    public searchByIdentWithIcaoStructs(filter: FacilitySearchType, ident: string, maxItems = 40): Promise<IcaoValue[]> {
        return this.gate(`search ${ident}`, () => this.memory.searchByIdentWithIcaoStructs(filter, ident, maxItems));
    }

    /** Takes the call out of the calls held */
    private take(call: GatedCall): void {
        const at = this.held.indexOf(call);
        if (at === -1) {
            throw new Error(`GatedFacilityClient: "${call.description}" was released already`);
        }
        this.held.splice(at, 1);
    }

    private gate<T>(description: string, answer: () => Promise<T>): Promise<T> {
        if (!this.closed) {
            return answer();
        }
        return new Promise<T>((resolve, reject) => {
            const call: GatedCall = {
                description,
                release: () => {
                    this.take(call);
                    answer().then(resolve, reject);
                },
                fail: () => {
                    this.take(call);
                    reject(new Error(`GatedFacilityClient: "${description}" failed by the test`));
                },
            };
            this.held.push(call);
        });
    }
}

/** The V2 string of a facility's ICAO, as the unit saves a waypoint (lastVor) */
export function icaoV2(facility: Facility): string {
    return ICAO.valueToStringV2(facility.icaoStruct);
}
