import {EventBus, FacilityClient, FacilitySearchType, ICAO, IcaoValue} from "@microsoft/msfs-sdk";
import {KLNFacilityRepository} from "./KLNFacilityRepository";
import {filterInDatabase, firstInDatabase, lastInDatabase} from "./DatabaseVor";
import type {KLNFacilityLoader} from "./KLNFacilityLoader";
import {isCodedTerminalIntersection} from "./IcaoBuilder";
import {compareWaypointsOfOneIdent, sameWaypoint, waypointKey} from "./WaypointIdentity";

const TARGET_CACHE_SIZE = 1000;
const MAXIMUM_CACHE_SIZE = TARGET_CACHE_SIZE * 1.5;

const CHARSET = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z'];

export const MAX_SCROLL_SPEED = TARGET_CACHE_SIZE / 4;

//No ident is longer. A prefix of this length cannot be divided into longer prefixes
const MAX_IDENT_LENGTH = 5;
//The results asked for when the index looks for a first or last waypoint
const INDEX_SEARCH_SIZE = 1000;
//The number of results asked for in each search that fills the cache. Whether the sim honors maxItems is not known: a
//search that returns this many or more may have been cut, so its prefix is not taken as complete (#201)
const SEARCH_SIZE = TARGET_CACHE_SIZE / 2 + 100;

/**
 * #542: the scan list asks for the sim's answer as it is. It decides from the length of that answer whether the sim cut
 * it, and only then hides the coded terminal intersections
 */
export type ScanlistFacilityClient = FacilityClient & Pick<KLNFacilityLoader, 'searchByIdentWithIcaoStructsUnfiltered'>;

/** The waypoint types that have a scan list: airports, VORs, NDBs, intersections and user waypoints */
export type ScanlistType = 'apt' | 'vor' | 'ndb' | 'int' | 'sup';

const ALL_SCANLIST_TYPES: readonly ScanlistType[] = ['apt', 'vor', 'ndb', 'int', 'sup'];

export class Scanlists {
    public readonly aptScanlist: Scanlist;
    public readonly vorScanlist: Scanlist;
    public readonly ndbScanlist: Scanlist;
    public readonly intScanlist: Scanlist;
    public readonly supScanlist: Scanlist;


    /**
     * @param types The lists to build, default all. A list not built is empty and never searches, for a unit that has
     * no page of its type yet
     */
    constructor(facilityLoader: ScanlistFacilityClient, bus: EventBus, types: readonly ScanlistType[] = ALL_SCANLIST_TYPES) {
        const build = (type: ScanlistType, create: () => Scanlist): Scanlist => types.includes(type) ? create() : EMPTY_SCANLIST;
        this.aptScanlist = build('apt', () => new FacilityLoaderScanlist(FacilitySearchType.Airport, facilityLoader, bus));
        //#489: the VOR search of the sim finds localizers, VOTs and TACANs too
        this.vorScanlist = build('vor', () => new FacilityLoaderScanlist(FacilitySearchType.Vor, facilityLoader, bus, true));
        this.ndbScanlist = build('ndb', () => new FacilityLoaderScanlist(FacilitySearchType.Ndb, facilityLoader, bus));
        this.intScanlist = build('int', () => new FacilityLoaderScanlist(FacilitySearchType.Intersection, facilityLoader, bus));
        this.supScanlist = build('sup', () => new FacilityLoaderScanlist(FacilitySearchType.User, facilityLoader, bus));
    }

}

export interface Scanlist {
    /**
     * Whether the list has no waypoint at all (C-2)
     */
    isEmpty(): boolean;

    /**
     * Initialized the cache and returns the first waypoint
     */
    init(): Promise<IcaoValue | null>;

    /**
     * Gets the first waypoint in the list. null if no waypoints exists (should only occur for SUP)
     */
    start(): IcaoValue | null;

    /**
     * Gets the next waypoint from the list in the specified direction
     * @param icao
     * @param direction -1 or 1 for the previous or next waypoint. 10 would select the tenths next waypoint
     */
    getNext(icao: IcaoValue, direction: number): Promise<IcaoValue | null>;

    /**
     * The next ident in the direction that starts with the prefix, or null at the end of the prefix's group. A step of
     * one never leaves the group: at its border it gives the group's first or last entry when the start lies outside
     * the list, and null otherwise (the prefix scan with the cursor on, KLN 89 3-23 and 3-24)
     * @param icao Where the step starts; it need not be in the list (a typed ident without a match)
     * @param direction -1 or 1
     * @param prefix The empty prefix steps as getNext does
     */
    getNextWithPrefix(icao: IcaoValue, direction: -1 | 1, prefix: string): Promise<IcaoValue | null>;

    /**
     * Makes sure that the backing cache is up to date for this icao
     * @param icao
     */
    sync(icao: IcaoValue): void;
}

/**
 * The list of a type the unit does not build: it has no waypoint and searches nothing
 */
const EMPTY_SCANLIST: Scanlist = {
    isEmpty: () => true,
    init: () => Promise.resolve(null),
    start: () => null,
    getNext: () => Promise.resolve(null),
    getNextWithPrefix: () => Promise.resolve(null),
    sync: () => undefined,
};

/**
 * KLN 90B 3-21
 * THE KLN can select a waypoint by scanning. Normalliy, this would be simple, since you could just keep an array of
 * ICAOs and an Index
 *
 * We however do not want to keep every single ICAO code in memory. Therefore we use a cache as a window and selectively
 * query searchByIdent.
 * We never know our absolute waypoint index, however, we can move forward and backwards within our window.
 */
export class FacilityLoaderScanlist implements Scanlist {

    //Contains the first waypoint for each letter of the alhpabet
    private index: IcaoValue[] = [];

    //A moving window of continous ICAO codes that are chached
    private icaoListCache: IcaoValue[] = [];

    private listManangerJob: Promise<void> | null = null;
    private lastManangerJobId = 0;
    //#428: the last fill that ran to its end. A fill is running while this is not the last one started
    private finishedManagerJobId = 0;

    //#416: the newest build of the index. A build that is no longer the newest (the build of an earlier power-on that
    //answers late, or one a waypoint change overtook) does not change the list (spec 4.3)
    private buildGeneration = 0;
    //#416: the newest build of the index, which a superseded init waits for
    private latestBuild: Promise<void> = Promise.resolve();

    //The last icao the pilot viewed. This should be the center of the moving cache window
    private lastIcao: IcaoValue = ICAO.emptyValue();

    //#201: the first ident the cache encompasses; every ident from it up to the current waypoint is cached. null: nothing.
    //Might be smaller than the first value. We may have checked '0', but the first used icao can be '1'
    private cacheValidFromIdent: string | null = null;
    //#201: every ident below this one, down to cacheValidFromIdent, is in the cache. null: up to the end of the list
    private cacheValidBelowIdent: string | null = "0";

    private readonly loggingEnabled: boolean = false;


    /**
     * @param databaseOnly #489: the list holds only the waypoints of the database. Each one found is loaded to tell
     */
    constructor(private readonly facilitySearchType: FacilitySearchType, private readonly facilityLoader: ScanlistFacilityClient, bus: EventBus,
                private readonly databaseOnly = false) {
        bus.getSubscriber<any>().on(KLNFacilityRepository.SYNC_TOPIC).handle(this.waypointsChanged.bind(this));
    }

    /**
     * Builds the index and starts filling the cache. A later init or waypoint change wins over a build that is still
     * running; this one then leaves the list alone and answers from the build that won. A build that rejects leaves the
     * list empty and rejects (#416, spec 4.1a and 4.3)
     */
    public async init(): Promise<IcaoValue | null> {
        const generation = ++this.buildGeneration;
        const build = this.rebuildIndex(generation);
        this.latestBuild = build;
        try {
            await build;
        } catch (e) {
            if (generation === this.buildGeneration) {
                this.index = [];
                ++this.lastManangerJobId; //A fill still running from before stops at its next search
                this.listManangerJob = null;
                this.invalidateCache();
                throw e;
            }
            //Superseded: the build that won decides, also when this one failed
        }
        if (generation !== this.buildGeneration) {
            return this.startOfLatestBuild();
        }
        if (this.index.length > 0) {
            this.lastIcao = this.index[0];
        }
        this.listManangerJob = this.startListManager();
        return this.start();
    }

    /**
     * #416: the first waypoint once the newest build has ended, for an init a later build superseded. A build that is
     * superseded in turn is followed to the next one. When the build that won fails, the answer comes from the index the
     * list then holds (empty after a failed init)
     */
    private async startOfLatestBuild(): Promise<IcaoValue | null> {
        let build: Promise<void>;
        do {
            build = this.latestBuild;
            try {
                await build;
            } catch {
                //Handled by the init or the waypoint change that started it
            }
        } while (build !== this.latestBuild);
        return this.start();
    }

    /**
     * Gets the first waypoint in the list. null if no waypoints exists (should only occur for SUP)
     */
    public start(): IcaoValue | null {
        return this.index.length > 0 ? this.index[0] : null;
    }

    /**
     * Gets the next waypoint from the list in the specified direction
     * @param icao
     * @param direction -1 or 1 for the previous or next waypoint. 10 would select the tenths next waypoint
     */
    public async getNext(icao: IcaoValue, direction: number): Promise<IcaoValue | null> {
        this.lastIcao = icao;

        if (direction === 0) {
            throw new Error("Direction must not be 0");
        }
        if (Math.abs(direction) > MAX_SCROLL_SPEED) {
            throw new Error(`direction${direction} is to large. Max: ${TARGET_CACHE_SIZE / 2}`);
        } else if (Math.abs(direction) === MAX_SCROLL_SPEED) {
            //maximum speed. Rebuilding the cache is to0 slow for this, so we simply jump to the next full ident Letter from the index
            const nextIcao = this.getNextFromIndex(icao, direction);
            if (nextIcao !== null) {
                this.lastIcao = nextIcao;
            }
            //We do not wait for the previos job to finish, because we need to be fast here
            //There is a comparison in the job, that detects when a newer job has been started
            this.listManangerJob = this.startListManager();
            return nextIcao;
        }

        if (this.isEmpty()) {
            return null;
        }

        //At this point, the cache must be up to date, otherwise we risk not finding our entry. If the job is not yet done, then we wait
        if (this.listManangerJob !== null) {
            await this.listManangerJob;
        }
        if (this.icaoListCache.length === 0) {
            return null;
        }

        let listIndex = this.indexOfIcaoInCache(icao);
        if (listIndex === -1) {
            listIndex = this.findClosest(icao, direction);
        }

        const nextIndex = Utils.Clamp(listIndex + direction, 0, this.icaoListCache.length - 1);
        if (nextIndex === listIndex) {
            return null; //Start or end of the list
        }

        this.lastIcao = this.icaoListCache[nextIndex];
        this.listManangerJob = this.startListManager();
        return this.lastIcao;
    }

    /**
     * A step of one, which never takes the index jump of the top scroll speed: the step from inside the group reaches
     * at most its neighbor, so the group's border is where the neighbor no longer starts with the prefix
     */
    public async getNextWithPrefix(icao: IcaoValue, direction: -1 | 1, prefix: string): Promise<IcaoValue | null> {
        const next = await this.getNext(icao, direction);
        //A step that lands outside the group has already moved the list's position there; the next call sets it again
        return next !== null && next.ident.startsWith(prefix) ? next : null;
    }

    /**
     * We can't use the normal js indexOf function, because IcaoValues may change with a __cachedUid field and are no longer considered equal
     * Since our array is already sorted, we can use a simple binary search which should actually be faster than indexOf
     * @param icao
     * @private
     */
    private indexOfIcaoInCache(icao: IcaoValue): number {
        const uidToSearch = waypointKey(icao);

        let start = 0;
        let end = this.icaoListCache.length - 1;

        while (start <= end) {
            const mid = Math.floor((start + end) / 2);
            const midIcao = this.icaoListCache[mid];
            const midUid = waypointKey(midIcao);

            if (midUid === uidToSearch) {
                return mid;
            }

            if (this.listSortFunction(icao, midIcao) < 0) {
                end = mid - 1;
            } else {
                start = mid + 1;
            }
        }
        return -1;
    }

    /**
     * #428: answered from the index, which holds the first waypoint of the list once it is built. The cache is emptied
     * whenever a sync jumps outside it or a waypoint changes, and stays empty until its refill ends. After a waypoint
     * change the index is rebuilt, which takes longer than the refill: a refill that found nothing (the last user
     * waypoint was deleted) tells first, and also when that rebuild fails
     */
    public isEmpty(): boolean {
        const fillRunning = this.finishedManagerJobId !== this.lastManangerJobId;
        return this.index.length === 0 || (this.icaoListCache.length === 0 && !fillRunning);
    }

    public sync(icao: IcaoValue): void {
        this.lastIcao = icao;
        this.listManangerJob = this.startListManager();
    }

    /**
     * This function intends to keep the cache centered around the last waypoint the pilot viewed.
     * If the pilots scrolls further through the list, we extend the cache towards that direction and purge the other direction
     * This function is intended to be called AFTER we moved through the scan list. We can never jumpf further than the
     * cache size and this allows the pilot to view the next entry immediatly, while we refresh our cache in the background
     *
     * @private
     */
    private async startListManager(): Promise<void> {
        const jobId = ++this.lastManangerJobId;
        //getNext sets lastIcao while this job still runs. Both halves of the fill must start from the same position, or
        //the stretch between the old and the new position is never searched
        const lastIcao = this.lastIcao;
        let sizeBeforeCurrent = 0;
        let sizeAfterCurrent = 0;

        const listIndex = this.indexOfIcaoInCache(lastIcao);
        this.log(`${this.facilitySearchType}: Cache size: ${this.icaoListCache.length} ${this.cacheValidFromIdent}-${this.cacheValidBelowIdent}, lastIcao: ${lastIcao}, index: ${listIndex}`);

        if (listIndex == -1) {
            //Happens with sync. We jumped to a random waypoint not in our list, now we need to throw everything away
            this.invalidateCache();
        } else {
            sizeBeforeCurrent = listIndex;
            sizeAfterCurrent = this.icaoListCache.length - listIndex;
        }

        //A little larger, because otherwise we would refresh the cache for every single scan operation
        const targetSizeForExtension = TARGET_CACHE_SIZE / 2 + 100;

        if (sizeBeforeCurrent < TARGET_CACHE_SIZE / 2) {
            this.log(`${this.facilitySearchType}: Size towards beginning: ${sizeBeforeCurrent}, extending cache towards beginning`);
            let ident: string | null = lastIcao.ident;
            let exact = false;
            while (sizeBeforeCurrent < targetSizeForExtension) {
                if (ident === null || ident === "") { //End of the list
                    break;
                }
                if (this.cacheValidFromIdent !== null && this.cacheValidFromIdent.localeCompare(ident) <= 0) {
                    [ident, exact] = this.getPreviousSearch(ident);
                    continue;
                }
                this.log(`${this.facilitySearchType} : Searching for ${ident}`);
                const results = await this.search(ident, SEARCH_SIZE);
                if (jobId !== this.lastManangerJobId) {
                    //Happens, when we use the index, that one does not wait for this job to finish
                    this.log(`${this.facilitySearchType}: filling of list canceled`);
                    return;
                }
                //An exact ident is not divided any further. Its search is a prefix search too: when the sim cuts it, the
                //waypoints of the exact ident stay, since the sim keeps the first idents in list order (the shorter
                //ident sorts first; sim check of 2026-11-28, #542)
                if (!exact && this.mayBeCut(results, ident)) {
                    //#201: the scan needs the last idents of this prefix. Search its longer prefixes, from the last one
                    ident = ident + CHARSET[CHARSET.length - 1];
                    continue;
                }
                const exactIdent: string = ident;
                let found = this.shown(exact ? results.filter(icao => icao.ident === exactIdent) : results);
                if (this.databaseOnly) {
                    found = await filterInDatabase(this.facilityLoader, found);
                    if (jobId !== this.lastManangerJobId) {
                        this.log(`${this.facilitySearchType}: filling of list canceled`);
                        return;
                    }
                }
                this.cacheValidFromIdent = ident;
                this.icaoListCache = this.addResultToCache(found);
                //#201: only the waypoints before the current one count. The search of the current ident's own prefix
                //finds the longer idents after it too, and so do all of its longer prefixes when that search was cut
                sizeBeforeCurrent = this.countBefore(lastIcao);
                [ident, exact] = this.getPreviousSearch(ident);
            }

        } else if (sizeBeforeCurrent > MAXIMUM_CACHE_SIZE / 2) {
            this.log(`${this.facilitySearchType}: Size towards beginning: ${sizeBeforeCurrent}, Pruning beginning of cache`);
            //#201: the cut falls between two idents, so that every waypoint of the first ident kept stays. The last entry
            //stays too. With more waypoints of one ident before the current one than half the cache holds, the cut falls
            //inside that ident at the current waypoint (not covered; no ident is that common)
            let start = sizeBeforeCurrent - MAXIMUM_CACHE_SIZE / 2;
            while (start < listIndex && this.icaoListCache[start].ident === this.icaoListCache[start - 1].ident) {
                start++;
            }
            this.icaoListCache = this.icaoListCache.slice(start);
            this.cacheValidFromIdent = this.icaoListCache[0].ident;
        }

        if (sizeAfterCurrent < TARGET_CACHE_SIZE / 2) {
            this.log(`${this.facilitySearchType}: Size towards end: ${sizeAfterCurrent}, extending cache towards end`);
            //#201: the walk starts with the prefix of the current ident itself, whose longer idents may be missing after a prune
            let ident: string | null = lastIcao.ident;
            while (sizeAfterCurrent < targetSizeForExtension) {
                if (ident === null) { //End of the list
                    break;
                }
                const upperIdent: string | null = this.getNextIdentForSearch(ident, 1);
                if (this.cacheValidBelowIdent === null || (upperIdent !== null && upperIdent.localeCompare(this.cacheValidBelowIdent) <= 0)) {
                    ident = upperIdent;
                    continue;
                }
                this.log(`${this.facilitySearchType} : Searching for ${ident}`);
                const sizeBefore = this.icaoListCache.length;
                const results = await this.search(ident, SEARCH_SIZE);
                if (jobId !== this.lastManangerJobId) {
                    //Happens, when we use the index, that one does not wait for this job to finish
                    this.log(`${this.facilitySearchType}: filling of list canceled`);
                    return;
                }
                if (this.mayBeCut(results, ident)) {
                    //#201: take this ident itself, then search its longer prefixes, from the first one. The ident sorts
                    //first in its prefix, and the sim keeps the first idents in list order (sim check of 2026-11-28, #542)
                    const prefix: string = ident;
                    let found = this.shown(results.filter(icao => icao.ident === prefix));
                    if (this.databaseOnly) {
                        found = await filterInDatabase(this.facilityLoader, found);
                        if (jobId !== this.lastManangerJobId) {
                            this.log(`${this.facilitySearchType}: filling of list canceled`);
                            return;
                        }
                    }
                    this.icaoListCache = this.addResultToCache(found);
                    sizeAfterCurrent += this.icaoListCache.length - sizeBefore;
                    //The bound stays: it lies below this prefix or inside it, and is true either way. Lowering it to the
                    //first longer prefix would search cached idents again
                    ident = prefix + CHARSET[0];
                    continue;
                }
                let found = this.shown(results);
                if (this.databaseOnly) {
                    found = await filterInDatabase(this.facilityLoader, found);
                    if (jobId !== this.lastManangerJobId) {
                        this.log(`${this.facilitySearchType}: filling of list canceled`);
                        return;
                    }
                }
                this.icaoListCache = this.addResultToCache(found);
                sizeAfterCurrent += this.icaoListCache.length - sizeBefore;
                this.cacheValidBelowIdent = upperIdent;
                ident = upperIdent;
            }
        } else if (sizeAfterCurrent > MAXIMUM_CACHE_SIZE / 2) {
            this.log(`${this.facilitySearchType}: Size towards end: ${sizeAfterCurrent}, pruning end of cache`);
            //#201: the bound is the first ident dropped, and it excludes that ident. When the cut falls inside the
            //waypoints of one ident, the ident is not taken as cached, and the next refill searches it again.
            //The half towards the beginning may have moved the current waypoint (a prune drops entries before it, an
            //extension adds some), so its position is read again. Nothing after it was dropped, so more than half the cache
            //still follows it and the first entry dropped exists
            const end = this.countBefore(lastIcao) + MAXIMUM_CACHE_SIZE / 2;
            this.cacheValidBelowIdent = this.icaoListCache[end].ident;
            this.icaoListCache = this.icaoListCache.slice(0, end);
        }
        this.log(`${this.facilitySearchType}: "Listmanager done ${this.cacheValidFromIdent}-${this.cacheValidBelowIdent}`, this.icaoListCache);
        this.listManangerJob = null;
        this.finishedManagerJobId = jobId;
    }

    private invalidateCache() {
        //Happens with sync. We jumped to a random waypoint not in our list, now we need to throw everything away
        this.cacheValidFromIdent = null;
        this.cacheValidBelowIdent = "0";
        this.icaoListCache = [];
    }

    /**
     * #201: the number of cached waypoints that come before the waypoint in list order, whether it is cached or not
     */
    private countBefore(icao: IcaoValue): number {
        let start = 0;
        let end = this.icaoListCache.length;
        while (start < end) {
            const mid = Math.floor((start + end) / 2);
            if (this.listSortFunction(this.icaoListCache[mid], icao) < 0) {
                start = mid + 1;
            } else {
                end = mid;
            }
        }
        return start;
    }

    /**
     * Happens, when the user has selected an ident, that does not exist. Returns the position in the cache from which a
     * step in the given direction reaches the next closest entry: clockwise the first entry after the ident,
     * counterclockwise the last one before it (KLN 90B 3-21, #202)
     * @param icao
     * @param direction
     * @private
     */
    private findClosest(icao: IcaoValue, direction: number): number {
        let firstAfter = this.icaoListCache.findIndex(testIcao => testIcao.ident.localeCompare(icao.ident) > 0);
        if (firstAfter === -1) {
            firstAfter = this.icaoListCache.length;
        }
        return direction > 0 ? firstAfter - 1 : firstAfter;
    }

    /**
     * The first entry for all first letters are permanently stored in the index, we can simply query it here
     * @param icao
     * @param direction
     * @private
     */
    private getNextFromIndex(icao: IcaoValue, direction: number): IcaoValue | null {
        const signOfDirection = Math.sign(direction);
        let index = this.index;
        if (direction < 0) {
            index = index.slice().reverse();
        }

        for (const indexElement of index) {
            if (indexElement.ident.localeCompare(icao.ident) === signOfDirection) {
                return indexElement;
            }
        }
        return null;
    }

    private waypointsChanged(): void {
        //#416: a build of its own, which wins over a build still running. Nothing awaits it, so a rejection is only logged
        const build = this.rebuildIndex(++this.buildGeneration);
        this.latestBuild = build;
        build.catch(e => console.warn(`The ${this.facilitySearchType} scan list could not be rebuilt`, e));
        this.invalidateCache();
        this.listManangerJob = this.startListManager();
    }

    private addResultToCache(result: IcaoValue[]): IcaoValue[] {
        const cache = this.icaoListCache.concat(result);
        return this.cleanupCache(cache);
    }

    /**
     * #201: a search that returned SEARCH_SIZE results or more may have been cut at maxItems, unless its prefix cannot be
     * divided any further. #542: judged from the sim's answer before the coded terminal intersections are hidden
     */
    private mayBeCut(results: IcaoValue[], prefix: string): boolean {
        return results.length >= SEARCH_SIZE && prefix.length < MAX_IDENT_LENGTH;
    }

    private cleanupCache(cache: IcaoValue[]): IcaoValue[] {
        //#201: a prefix may be searched again. The sim returns new objects each time, so equal ICAOs are found by their uid
        const byUid = new Map<string, IcaoValue>();
        for (const icao of cache) {
            byUid.set(waypointKey(icao), icao);
        }
        const unique: IcaoValue[] = [];
        byUid.forEach(icao => unique.push(icao));
        return unique.sort(this.listSortFunction);
    }

    private listSortFunction(aIcao: IcaoValue, bIcao: IcaoValue): number {
        if (aIcao.ident === bIcao.ident) {
            //#430: the order agrees with the key the cache is searched by. The sim's search gives an airport no region, the
            //loaded facility gives it one; both are the same airport. #564: a user airport is another waypoint than the
            //database airport of its ident and sorts after it (KLN 90B 3-15, KLN 89 3-15..3-16)
            return compareWaypointsOfOneIdent(aIcao, bIcao);
        }

        return aIcao.ident.localeCompare(bIcao.ident);
    }

    /**
     * Builds the index. It is built aside and becomes the list's index only while its build is the newest one (#416).
     * #489: a build of the database-only list that is no longer the newest stops early (superseded)
     * @param generation The build's number from buildGeneration
     */
    private async rebuildIndex(generation: number): Promise<void> {
        const index: IcaoValue[] = [];
        for (let i = 0; i < CHARSET.length; i++) {
            let res = await this.search(CHARSET[i], this.databaseOnly ? INDEX_SEARCH_SIZE : 1);
            if (this.superseded(generation)) {
                return;
            }
            //#542: the one result is the first ident (sim check of 2026-11-28). When it is a coded terminal intersection,
            //the first one shown is looked for as in the database-only list
            const firstHidden = !this.databaseOnly && res.length > 0 && isCodedTerminalIntersection(res[0]);
            if (firstHidden) {
                res = await this.search(CHARSET[i], INDEX_SEARCH_SIZE);
            }
            if (this.databaseOnly || firstHidden) {
                const first = await this.findFirstInDatabase(CHARSET[i], res, generation);
                if (this.superseded(generation)) {
                    return;
                }
                if (first !== null) {
                    index.push(first);
                }
                continue;
            }
            if (res.length > 0) {
                //#105: with duplicate idents the search may return any of them. The index holds the first in list order
                const sameIdent = await this.searchExactIdent(res[0].ident);
                if (this.superseded(generation)) {
                    return;
                }
                index.push(sameIdent.length > 0 ? sameIdent[0] : res[0]);
            }
        }

        //Now we just need to find the very last navaid
        if (index.length > 0) {
            const lastResult = index[index.length - 1];
            const lastEntry = await this.findLastInListOrder(lastResult.ident.substring(0, 1), generation);
            if (this.superseded(generation)) {
                return;
            }
            if (lastEntry !== null && !sameWaypoint(lastEntry, lastResult)) {
                index.push(lastEntry);
            }
        }

        this.log("index", index);
        if (generation === this.buildGeneration) {
            this.index = index;
        }
    }

    /**
     * #489: whether a build of the database-only list is no longer the newest. Such a build stops at its next search or
     * load: each one loads many waypoints, and a burst of waypoint changes would otherwise run every build to its end.
     * The builds of the other lists run to their end as before (#416)
     */
    private superseded(generation: number): boolean {
        return this.databaseOnly && generation !== this.buildGeneration;
    }

    /**
     * The waypoints with exactly this ident, in list order
     */
    private async searchExactIdent(ident: string): Promise<IcaoValue[]> {
        const results = await this.search(ident, INDEX_SEARCH_SIZE);
        return this.shown(results.filter(icao => icao.ident === ident)).sort(this.listSortFunction);
    }

    /**
     * #105: the last waypoint in list order whose ident starts with the prefix. A search that returns INDEX_SEARCH_SIZE
     * results may have been cut (whether the sim honors maxItems is not known), so the longest group is searched then,
     * from the last character down.
     */
    private async findLastInListOrder(prefix: string, generation: number): Promise<IcaoValue | null> {
        const results = await this.search(prefix, INDEX_SEARCH_SIZE);
        if (this.superseded(generation)) {
            return null; //#489: superseded, the build stops
        }
        if (results.length < INDEX_SEARCH_SIZE || prefix.length >= MAX_IDENT_LENGTH) {
            const sorted = this.shown(results).sort(this.listSortFunction);
            if (this.databaseOnly) {
                return lastInDatabase(this.facilityLoader, sorted);
            }
            return sorted.length > 0 ? sorted[sorted.length - 1] : null;
        }
        for (let i = CHARSET.length - 1; i >= 0; i--) {
            const last = await this.findLastInListOrder(prefix + CHARSET[i], generation);
            if (last !== null || this.superseded(generation)) {
                return last;
            }
        }
        //No longer ident exists: the prefix is an ident of its own
        const sameIdent = await this.searchExactIdent(prefix);
        if (this.databaseOnly && !this.superseded(generation)) {
            return lastInDatabase(this.facilityLoader, sameIdent);
        }
        return sameIdent.length > 0 ? sameIdent[sameIdent.length - 1] : null;
    }

    /**
     * #489: the first waypoint of the database in list order whose ident starts with the prefix, from the results of its
     * search with INDEX_SEARCH_SIZE. As with the last one, a search that may have been cut is searched again by its
     * longer prefixes, from the first character, but only when the part returned holds no waypoint of the database. The
     * prefix as an ident of its own sorts first in its search, so it is in the part returned.
     * #542: the coded terminal intersections are not shown, so the first one shown is looked for the same way in every
     * list, and only the database-only list loads waypoints to tell
     */
    private async findFirstInDatabase(prefix: string, results: IcaoValue[], generation: number): Promise<IcaoValue | null> {
        const sorted = this.shown(results).sort(this.listSortFunction);
        const first = this.databaseOnly ? await firstInDatabase(this.facilityLoader, sorted) : (sorted.length > 0 ? sorted[0] : null);
        if (first !== null || results.length < INDEX_SEARCH_SIZE || prefix.length >= MAX_IDENT_LENGTH || this.superseded(generation)) {
            return first;
        }
        for (const char of CHARSET) {
            const longerPrefix = prefix + char;
            const longerResults = await this.search(longerPrefix, INDEX_SEARCH_SIZE);
            if (this.superseded(generation)) {
                return null; //#489: superseded, the build stops
            }
            const longer = await this.findFirstInDatabase(longerPrefix, longerResults, generation);
            if (longer !== null || this.superseded(generation)) {
                return longer;
            }
        }
        return null;
    }

    /**
     * If we have searched for an ident and our cache is not yet full, then this method returns the next viable icao
     * code to search for.
     *
     * For example given AY, this would return AZ and afterwards B
     *
     * todo: should we keep the lengt? (return B0 in the example above?) If we search backwards, then C would come after
     * B and that would have more than 1000 results for intersections
     *
     * @param ident
     * @param direction
     * @private
     */
    private getNextIdentForSearch(ident: string, direction: number): string | null {
        let signOfDirection = Math.sign(direction);
        if (signOfDirection === 0) {
            signOfDirection = 1;
        }
        const prevString = ident.substring(0, ident.length - 1);
        const lastChar = ident.substring(ident.length - 1);
        const nextCharIdx = CHARSET.indexOf(lastChar) + signOfDirection;
        if (nextCharIdx < CHARSET.length && nextCharIdx >= 0) {
            return prevString + CHARSET[nextCharIdx];
        } else {
            if (prevString.length === 0) {
                return null;
            }
            return this.getNextIdentForSearch(prevString, signOfDirection);
        }
    }

    /**
     * #203: the search that comes before the prefix (or the exact ident) going towards the beginning of the list. Before
     * the prefix AB0 comes the ident AB itself, which sorts before every longer ident, and only then the prefix AA.
     * Returns the ident to search and whether only that exact ident is wanted.
     */
    private getPreviousSearch(ident: string): [string | null, boolean] {
        if (ident.endsWith(CHARSET[0])) {
            return [ident.substring(0, ident.length - 1), true];
        }
        return [this.getNextIdentForSearch(ident, -1), false];
    }

    /**
     * #542: the sim's answer as it is, with the user waypoints. Whether it was cut is judged from its length
     */
    private search(ident: string, maxItems: number): Promise<IcaoValue[]> {
        return this.facilityLoader.searchByIdentWithIcaoStructsUnfiltered(this.facilitySearchType, ident, maxItems);
    }

    /**
     * #542: the waypoints the list shows, in their order. The KLN 89 trainer shows no coded terminal intersection on the
     * INT page (checks of 2026-11-26 and 2026-11-28); KLN 90B 3-50 has the INT pages hold the named intersections
     */
    private shown(icaos: readonly IcaoValue[]): IcaoValue[] {
        return icaos.filter(icao => !isCodedTerminalIntersection(icao));
    }

    private log(message?: any, ...optionalParams: any[]): void {
        if (this.loggingEnabled) {
            console.log(message, optionalParams);
        }
    }
}
