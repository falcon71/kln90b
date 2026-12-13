import {
    AirportFacility, AirwayData, BoundaryFacility, Facility, FacilitySearchType, FacilityType, GeoKdTree, GeoPoint, ICAO, IcaoValue,
    IntersectionFacility, LegType, NearestSearchResults, UnitType, VorFacility,
} from '@microsoft/msfs-sdk';
import {distanceToBoxNm} from './geometry';
import {isUserWaypoint} from '../../src/data/navdata/IcaoBuilder';

const SEARCH_TYPES: Partial<Record<FacilitySearchType, FacilityType[]>> = {
    [FacilitySearchType.Airport]: [FacilityType.Airport],
    [FacilitySearchType.Vor]: [FacilityType.VOR],
    [FacilitySearchType.Ndb]: [FacilityType.NDB],
    [FacilitySearchType.Intersection]: [FacilityType.Intersection],
    [FacilitySearchType.User]: [FacilityType.USR],
};

const treeKey = (fac: Facility, out: Float64Array) => GeoPoint.sphericalToCartesian(fac, out);

/** "MAHAA (W K1)": the ident, then the facility type letter and the region if there is one */
const describeIcao = (icao: IcaoValue) => `${icao.ident.trim()} (${[icao.type, icao.region.trim()].filter(s => s !== '').join(' ')})`;

/**
 * Nearest search with the same added/removed bookkeeping as KLNNearestRepoFacilitySearchSession. The airport and VOR
 * filters are kept per session and applied inside the search, before maxItems, as the sim does: a nearer facility that
 * the filter hides never takes one of the maxItems slots. A facility hidden by a new filter is reported as removed at
 * the next search by the bookkeeping itself.
 *
 * The masks are `1 << enum value` (BitFlags.createFlag). The towered mask has bit 1 for untowered and bit 2 for towered
 * (msfssdk.d.ts, setExtendedAirportFilters). The approach type mask and showClosed are accepted and ignored.
 *
 * Source for "an airport without runways passes the extended filter": the sim developers' code, quoted to the
 * maintainer: "If there are no runways, the minimum runway size and surface types filters should not apply". Such an
 * airport (a heliport) is dropped only by the class mask of setAirportFilter, which is how the instrument hides it.
 */
class MemoryNearestSession {
    private readonly cachedResults = new Set<IcaoValue>();
    private searchId = 0;

    private airportClassMask = ~0;
    private surfaceMask = ~0;
    private toweredMask = 3;
    private minRunwayLengthM = 0;
    private vorClassMask = ~0;
    private vorTypeMask = ~0;

    constructor(private readonly tree: GeoKdTree<Facility>, public readonly sessionId: number) {
    }

    public searchNearest(lat: number, lon: number, radiusMeters: number, maxItems: number): Promise<NearestSearchResults<IcaoValue, IcaoValue>> {
        const results = this.tree.search(lat, lon, UnitType.METER.convertTo(radiusMeters, UnitType.GA_RADIAN), maxItems, [], f => this.passes(f));
        const added: IcaoValue[] = [];
        for (const fac of results) {
            if (!this.cachedResults.delete(fac.icaoStruct)) {
                added.push(fac.icaoStruct);
            }
        }
        const removed = Array.from(this.cachedResults);
        this.cachedResults.clear();
        results.forEach(f => this.cachedResults.add(f.icaoStruct));
        return Promise.resolve({sessionId: this.sessionId, searchId: this.searchId++, added, removed});
    }

    public setAirportFilter(_showClosed: boolean, classMask: number): void {
        this.airportClassMask = classMask;
    }

    public setExtendedAirportFilters(surfaceTypeMask: number, _approachTypeMask: number, toweredMask: number, minRunwayLength: number): void {
        this.surfaceMask = surfaceTypeMask;
        this.toweredMask = toweredMask;
        this.minRunwayLengthM = minRunwayLength;
    }

    public setVorFilter(classMask: number, typeMask: number): void {
        this.vorClassMask = classMask;
        this.vorTypeMask = typeMask;
    }

    public setFilter(): void {
    }

    private passes(fac: Facility): boolean {
        const flag = (v: number) => 1 << v;
        switch (ICAO.getFacilityTypeFromValue(fac.icaoStruct)) {
            case FacilityType.Airport: {
                const apt = fac as AirportFacility;
                if ((this.airportClassMask & flag(apt.airportClass)) === 0) {
                    return false;
                }
                if ((this.toweredMask & (apt.towered ? 2 : 1)) === 0) {
                    return false;
                }
                return apt.runways.length === 0
                    || apt.runways.some(r => r.length >= this.minRunwayLengthM && (this.surfaceMask & flag(r.surface)) !== 0);
            }
            case FacilityType.VOR: {
                const vor = fac as VorFacility;
                return (this.vorClassMask & flag(vor.vorClass)) !== 0 && (this.vorTypeMask & flag(vor.type)) !== 0;
            }
            default:
                return true;
        }
    }
}

/** One boundary search of a MemoryFacilityClient: its circle, its cap and the type mask of the session at that time */
export interface BoundarySearch {
    lat: number;
    lon: number;
    radiusNm: number;
    maxItems: number;
    mask: number;
}

/**
 * The raw sim boundary session (NearestBoundarySearchSession): it returns BoundaryFacility objects and reports removed
 * ones by id. The candidates are the airspaces of the type mask whose bounding box meets the search circle (inferred
 * from the comment in NearestUtils.getAirspacesAt, "searchNearest seems to only check the bounding box"). They are cut
 * at maxItems. The sim does not cut nearest-first (observed 2026-12-06, session 7b's sim check: a capped search kept 67
 * of the 100 nearest boxes). The default 'nearest' sorts by the distance to the box and keeps the nearest, which is
 * kind to a search with a cap; 'farthest' keeps the farthest, an adversarial model of the sim's order. Every search is
 * recorded in boundarySearches. The SDK's
 * NearestLodBoundarySearchSession wraps it and builds the LodBoundary objects in a throttled queue on
 * requestAnimationFrame, so a test advances the clock for a search to finish.
 */
class MemoryBoundarySession {
    private readonly cached = new Set<number>();
    private searchId = 0;
    private mask = ~0;

    constructor(private readonly airspaces: BoundaryFacility[], public readonly sessionId: number, private readonly delayMs = 0,
                private readonly searches: BoundarySearch[] = [], private readonly cut: () => 'nearest' | 'farthest' = () => 'nearest') {
    }

    public setBoundaryFilter(mask: number): void {
        this.mask = mask;
    }

    public setFilter(mask: number): void {
        this.mask = mask;
    }

    public searchNearest(lat: number, lon: number, radiusMeters: number, maxItems: number): Promise<NearestSearchResults<BoundaryFacility, number>> {
        const radiusNm = UnitType.METER.convertTo(radiusMeters, UnitType.NMILE);
        this.searches.push({lat, lon, radiusNm, maxItems, mask: this.mask});
        const candidates = this.airspaces
            .filter(a => (this.mask & (1 << a.type)) !== 0)
            .map(a => ({a, d: distanceToBoxNm(lat, lon, a)}))
            .filter(x => x.d <= radiusNm)
            .sort((x, y) => this.cut() === 'nearest' ? x.d - y.d : y.d - x.d);
        const found = candidates.slice(0, maxItems).map(x => x.a);
        const added = found.filter(a => !this.cached.delete(a.id));
        const removed = [...this.cached];
        this.cached.clear();
        found.forEach(a => this.cached.add(a.id));
        const result = {sessionId: this.sessionId, searchId: this.searchId++, added, removed};
        if (this.delayMs > 0) {
            return new Promise(resolve => setTimeout(() => resolve(result), this.delayMs));
        }
        return Promise.resolve(result);
    }
}

/**
 * In-memory replacement for the SDK FacilityLoader methods that KLNFacilityLoader uses (see ActualFacilityClient).
 */
export class MemoryFacilityClient {
    private readonly byUid = new Map<string, Facility>();
    private readonly trees = new Map<FacilityType, GeoKdTree<Facility>>();
    private readonly airspaces: BoundaryFacility[] = [];
    private readonly airways = new Map<string, Facility[]>();
    private nextSessionId = 1;

    /** Every boundary search of every boundary session, in order, with the session's filter */
    public readonly boundarySearches: BoundarySearch[] = [];

    /** Which boxes a boundary search keeps when it cuts at maxItems; 'nearest' is today's behavior, 'farthest' models the sim's order adversarially */
    public boundaryCut: 'nearest' | 'farthest' = 'nearest';

    /**
     * @param airspaceSearchDelayMs How long each boundary search takes on the fake clock, so that a test can change the
     * input while a search is running. Zero answers at once
     */
    constructor(facilities: Facility[] = [], airspaces: BoundaryFacility[] = [], private readonly airspaceSearchDelayMs = 0) {
        facilities.forEach(f => this.add(f));
        airspaces.forEach(a => this.addAirspace(a));
    }

    public add(fac: Facility): void {
        const type = ICAO.getFacilityTypeFromValue(fac.icaoStruct);
        this.byUid.set(ICAO.getUid(fac.icaoStruct), fac);
        let tree = this.trees.get(type);
        if (tree === undefined) {
            tree = new GeoKdTree(treeKey);
            this.trees.set(type, tree);
        }
        tree.insert(fac);
    }

    /** Adds an airspace (see airspaces.ts). Boundary sessions serve it, also those started before. */
    public addAirspace(airspace: BoundaryFacility): void {
        this.airspaces.push(airspace);
    }

    /**
     * Adds an airway: its fixes in order. getAirway serves it for any fix on it. The fixes are not added as facilities;
     * add them with add() as well when they are to be found otherwise. A VOR keeps its type V ICAO, as the sim gives a
     * VOR on an airway.
     */
    public addAirway(name: string, fixes: Facility[]): void {
        this.airways.set(name, fixes);
    }

    /** Removes the airspace with this id. A boundary session that had it in its last result reports the id as removed in its next search. */
    public removeAirspace(id: number): void {
        const at = this.airspaces.findIndex(a => a.id === id);
        if (at < 0) {
            throw new Error(`MemoryFacilityClient: no airspace with id ${id}`);
        }
        this.airspaces.splice(at, 1);
    }

    /**
     * Adds facilities from plain JSON (an array of facility objects). icaoStruct may be given as a V2 ICAO string.
     * @param json
     */
    public addJson(json: string | object[]): void {
        const list = (typeof json === 'string' ? JSON.parse(json) : json) as any[];
        for (const raw of list) {
            const icaoStruct = typeof raw.icaoStruct === 'string' ? ICAO.stringV2ToValue(raw.icaoStruct) : raw.icaoStruct;
            this.add({...raw, icaoStruct} as Facility);
        }
    }

    public all(): Facility[] {
        return Array.from(this.byUid.values());
    }

    /** The procedure fixes and arc navaids that are not in the navdata, as "IDENT (type region)", e.g. "MAHAA (W K1)". SidStar loads each with getFacility. */
    public missingProcedureFixes(): string[] {
        const missing = new Set<string>();
        const check = (icao: IcaoValue) => {
            if (icao.ident.trim() !== '' && !this.byUid.has(ICAO.getUid(icao))) missing.add(describeIcao(icao));
        };
        for (const fac of this.all()) {
            if (ICAO.getFacilityTypeFromValue(fac.icaoStruct) !== FacilityType.Airport) continue;
            const apt = fac as AirportFacility;
            const procs = [...apt.departures, ...apt.arrivals];
            const legs = [
                ...procs.flatMap(p => [...p.commonLegs, ...p.enRouteTransitions.flatMap(t => t.legs), ...p.runwayTransitions.flatMap(t => t.legs)]),
                ...apt.approaches.flatMap(a => [...a.finalLegs, ...a.missedLegs, ...a.transitions.flatMap(t => t.legs)]),
            ];
            for (const leg of legs) {
                check(leg.fixIcaoStruct);
                if (leg.type === LegType.AF) check(leg.originIcaoStruct);
            }
        }
        return [...missing];
    }

    public awaitInitialization(): Promise<void> {
        return Promise.resolve();
    }

    public getFacility(_type: FacilityType, icao: IcaoValue | string): Promise<Facility> {
        const value = typeof icao === 'string' ? (icao.length === 19 ? ICAO.stringV2ToValue(icao) : ICAO.stringV1ToValue(icao)) : icao;
        const fac = this.byUid.get(ICAO.getUid(value));
        return fac ? Promise.resolve(fac) : Promise.reject(new Error(`MemoryFacilityClient: no facility ${ICAO.tryValueToStringV2(value)}`));
    }

    /** Like the sim: the airway of that name through the fix, else a rejection. The type is ignored. */
    public getAirway(name: string, _type: number, icao: IcaoValue): Promise<AirwayData> {
        const fixes = this.airways.get(name);
        const uid = ICAO.getUid(icao);
        if (fixes === undefined || !fixes.some(f => ICAO.getUid(f.icaoStruct) === uid)) {
            return Promise.reject(new Error(`MemoryFacilityClient: no airway ${name} through ${ICAO.tryValueToStringV2(icao)}`));
        }
        return Promise.resolve({name, type: 0, waypoints: fixes as IntersectionFacility[]});
    }

    public searchByIdentWithIcaoStructs(filter: FacilitySearchType, ident: string, maxItems = 40): Promise<IcaoValue[]> {
        const types = SEARCH_TYPES[filter];
        return Promise.resolve(this.all()
            .filter(f => f.icaoStruct.ident.startsWith(ident))
            .filter(f => types === undefined || types.includes(ICAO.getFacilityTypeFromValue(f.icaoStruct)))
            // The sim's ident search returns an airport with an empty region, a load the airport's own (2026-12-13)
            .map(f => ICAO.getFacilityTypeFromValue(f.icaoStruct) === FacilityType.Airport && !isUserWaypoint(f)
                ? ICAO.value('A', '', f.icaoStruct.airport, f.icaoStruct.ident) : f.icaoStruct)
            .sort((a, b) => a.ident.localeCompare(b.ident))
            .slice(0, maxItems));
    }

    /**
     * Lets the scan list (ScanlistFacilityClient) run on this client without a KLNFacilityLoader: the raw search of the
     * loader is the sim's answer as it is (#542). It goes through searchByIdentWithIcaoStructs, so a test that replaces
     * or spies on that method sees the scan list's searches too
     */
    public searchByIdentWithIcaoStructsUnfiltered(filter: FacilitySearchType, ident: string, maxItems = 40): Promise<IcaoValue[]> {
        return this.searchByIdentWithIcaoStructs(filter, ident, maxItems);
    }

    public startNearestSearchSessionWithIcaoStructs(type: FacilitySearchType): Promise<any> {
        const id = this.nextSessionId++;
        if (type === FacilitySearchType.Boundary) {
            return Promise.resolve(new MemoryBoundarySession(this.airspaces, id, this.airspaceSearchDelayMs, this.boundarySearches, () => this.boundaryCut));
        }
        const facType = SEARCH_TYPES[type]?.[0];
        if (facType === undefined) {
            return Promise.reject(new Error(`MemoryFacilityClient: unsupported nearest search ${type}`));
        }
        let tree = this.trees.get(facType);
        if (tree === undefined) {
            tree = new GeoKdTree(treeKey);
            this.trees.set(facType, tree);
        }
        return Promise.resolve(new MemoryNearestSession(tree, id));
    }
}
