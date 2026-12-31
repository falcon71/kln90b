import {BitFlags, BoundaryType, FacilityClient, FacilityFrequency, LatLonInterface} from "@microsoft/msfs-sdk";
import {CalcTickable, TICK_TIME_CALC} from "@klncore/TickController";
import {centerFrequencies} from "@klncore/data/navdata/CenterFrequencies";
import {NearestUtils} from "@klncore/data/navdata/NearestUtils";
import {NEAREST_PERIOD_MS} from "./NearestLists";

/** Far above the sectors that meet at one point */
const MAX_SECTORS = 20;

/**
 * The Center (ARTCC) at the present position (3-32), kept in the background as the nearest lists: a search every 16 s,
 * and at the next calculation tick on a request, one at a time, around the receiver's position. The KLN 89 trainer
 * answers `CTR?` from its last search and changes the page shown at the pace of the searches (2026-12-31, #654).
 *
 * It has a boundary session of its own, so that APT 3's look-ups never wait behind it.
 */
export class NearestCenter implements CalcTickable {
    private readonly airspaces: NearestUtils;
    private isReady = false;
    private found: readonly FacilityFrequency[] = [];

    private tickTimer = 0;
    private searchRequested = false;
    private isSearching = false;

    constructor(loader: FacilityClient, private readonly position: () => LatLonInterface) {
        this.airspaces = new NearestUtils(loader, {vorSearches: false});
    }

    public async init(): Promise<void> {
        await this.airspaces.init();
        this.isReady = true;
    }

    /** The next calculation tick searches; a request made before the session exists is kept */
    public requestSearch(): void {
        this.searchRequested = true;
    }

    /** Returns the search's promise, so that the TickController shows a rejection on the error page (#95) */
    public async tick(): Promise<void> {
        this.tickTimer += TICK_TIME_CALC;
        if (!this.isReady || this.isSearching || (!this.searchRequested && this.tickTimer < NEAREST_PERIOD_MS)) {
            return;
        }
        this.isSearching = true;
        this.tickTimer = 0;
        this.searchRequested = false;
        try {
            const {lat, lon} = this.position();
            this.found = centerFrequencies(await this.airspaces.getAirspacesAt(lat, lon, MAX_SECTORS, BitFlags.createFlag(BoundaryType.Center)));
        } finally {
            //#95: a failed search keeps the Center and stops no later search
            this.isSearching = false;
        }
    }

    /** The frequencies of the Center, sorted and once each; empty outside every Center and before the first answer */
    public frequencies(): readonly FacilityFrequency[] {
        return this.found;
    }
}
