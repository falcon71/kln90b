import {describe, expect, it, vi} from 'vitest';
import {EventBus, Facility, FacilitySearchType, ICAO, IcaoValue, UserFacilityType, VorType} from '@microsoft/msfs-sdk';
import {FacilityLoaderScanlist, MAX_SCROLL_SPEED, ScanlistFacilityClient, Scanlists} from '../../../../src/data/navdata/Scanlist';
import {ActualFacilityClient, KLNFacilityLoader} from '../../../../src/data/navdata/KLNFacilityLoader';
import {KLNFacilityRepository} from '../../../../src/data/navdata/KLNFacilityRepository';
import {MemoryFacilityClient} from '../../../../testing/navdata/MemoryFacilityClient';
import {airport, intersection, ndb, userAirport, vor} from '../../../../testing/navdata/builders';
import {clearStatic} from '../../../../testing/sim/staticCaches';

// The user waypoint limit of the KLN 90B (250), the unit this test data and these expectations were written for
const MAX_USER_WAYPOINTS = 250;

/**
 * The scan list's private job: the cache is filled in the background and an error there is only a rejection.
 * Reaches the private listManangerJob (misspelled in Scanlist.ts) of FacilityLoaderScanlist: no public seam hands out the
 * job's promise to wait for or to see its rejection; a rename there, or fixing the spelling, breaks this test.
 */
function managerJob(list: FacilityLoaderScanlist): Promise<void> | null {
    return (list as unknown as { listManangerJob: Promise<void> | null }).listManangerJob;
}

/**
 * Sets the window the list keeps: the fields the background fill maintains, as a fill that was cancelled part way leaves
 * them. The state is set by hand; this is a characterization of that state, not a path the list takes by itself.
 * validFrom: the first ident cached (null: nothing); validBelow: every ident below it is cached (null: to the end).
 */
function setCacheWindow(list: FacilityLoaderScanlist, validFrom: string | null, validBelow: string | null, icaos: IcaoValue[]): void {
    const state = list as unknown as { cacheValidFromIdent: string | null; cacheValidBelowIdent: string | null; icaoListCache: IcaoValue[] };
    state.cacheValidFromIdent = validFrom;
    state.cacheValidBelowIdent = validBelow;
    state.icaoListCache = icaos;
}

/**
 * A memory client whose search results are new objects on every call, as the sim's are (Coherent.call crosses the
 * bridge). A cache dedupes by object identity, so with such results a waypoint found twice is kept twice.
 */
function copyingClient(facilities: Facility[]): ScanlistFacilityClient {
    const client = new MemoryFacilityClient(facilities);
    const search = client.searchByIdentWithIcaoStructs.bind(client);
    client.searchByIdentWithIcaoStructs = async (filter, ident, maxItems) =>
        (await search(filter, ident, maxItems)).map(icao => ICAO.value(icao.type, icao.region, icao.airport, icao.ident));
    return client as unknown as ScanlistFacilityClient;
}

const airports = () => new MemoryFacilityClient([airport('KAAA', 47, 8), airport('KAAB', 47.1, 8), airport('KAAC', 47.2, 8)]);

/** Initializes the list and waits until its background job has filled the cache, as a user scanning later would find it. */
async function airportScanlist(client: MemoryFacilityClient): Promise<FacilityLoaderScanlist> {
    const list = new FacilityLoaderScanlist(FacilitySearchType.Airport, client as unknown as ScanlistFacilityClient, new EventBus());
    await list.init();
    await managerJob(list);
    return list;
}

// KLN 90B 3-21: the scan knob steps through the waypoints of a type in alphanumeric order.
describe('FacilityLoaderScanlist scanning (6a6c634)', () => {
    it('scans forward and backward from an ICAO that is a structural copy, not the cached object', async () => {
        const list = await airportScanlist(airports());
        // ICAO.value builds a new object: a lookup by reference would not find it in the cache
        const next = await list.getNext(ICAO.value('A', '', '', 'KAAB'), 1);
        expect(next?.ident).toBe('KAAC');
        const previous = await list.getNext(ICAO.value('A', '', '', 'KAAB'), -1);
        expect(previous?.ident).toBe('KAAA');
    });

    it('stops at the end of the list', async () => {
        const list = await airportScanlist(airports());
        expect(await list.getNext(ICAO.value('A', '', '', 'KAAC'), 1)).toBeNull();
        expect(await list.getNext(ICAO.value('A', '', '', 'KAAA'), -1)).toBeNull();
    });

    it('starts at the first waypoint', async () => {
        const list = await airportScanlist(airports());
        expect(list.start()?.ident).toBe('KAAA');
    });

    // sync is called when a page shows a waypoint it did not get from the list. With a lookup by reference the copy is
    // not found, the cache is thrown away at once and a scan right after the sync finds an empty list.
    it('scans right after a sync to a copy of a cached waypoint', async () => {
        const list = await airportScanlist(airports());
        list.sync(ICAO.value('A', '', '', 'KAAB'));
        expect(list.isEmpty()).toBe(false);
        expect((await list.getNext(ICAO.value('A', '', '', 'KAAB'), 1))?.ident).toBe('KAAC');
    });

    it('has no start and finds nothing with an empty list, without an error in the background job', async () => {
        const list = new FacilityLoaderScanlist(FacilitySearchType.Airport, new MemoryFacilityClient([]) as unknown as ScanlistFacilityClient, new EventBus());
        await expect(list.init()).resolves.toBeNull();
        // An error in the private job is a rejection nobody awaits: awaiting it makes it a failure of this test
        await managerJob(list);
        expect(list.start()).toBeNull();
        expect(list.isEmpty()).toBe(true);
    });

    // The two halves of the fill start from the position the job started with, also when a scan from another waypoint
    // sets lastIcao while the first fill still runs (in the sim: a scan from an ident-only ICAO, a typed ident,
    // WaypointPage.tsx:156). Otherwise the stretch between the two positions is never searched, and KAAB is lost.
    it('keeps every waypoint when a scan starts during the first fill (#108)', async () => {
        const list = new FacilityLoaderScanlist(FacilitySearchType.Airport, airports() as unknown as ScanlistFacilityClient, new EventBus());
        await list.init();
        await list.getNext(ICAO.value('A', '', '', 'KAAB'), 1);
        await managerJob(list);
        expect((await list.getNext(ICAO.value('A', '', '', 'KAAA'), 1))?.ident).toBe('KAAB');
    });

    // The same with the scan from a waypoint further on, so that more than one waypoint lies between the two positions
    it('keeps every waypoint when a scan starts from a later waypoint during the first fill (#108)', async () => {
        const client = new MemoryFacilityClient([airport('KAAA', 47, 8), airport('KAAB', 47.1, 8), airport('KAAC', 47.2, 8), airport('KAAD', 47.3, 8)]);
        const list = new FacilityLoaderScanlist(FacilitySearchType.Airport, client as unknown as ScanlistFacilityClient, new EventBus());
        await list.init();
        await list.getNext(ICAO.value('A', '', '', 'KAAC'), 1);
        await managerJob(list);

        const forward = [
            (await list.getNext(ICAO.value('A', '', '', 'KAAA'), 1))?.ident,
            (await list.getNext(ICAO.value('A', '', '', 'KAAB'), 1))?.ident,
            (await list.getNext(ICAO.value('A', '', '', 'KAAC'), 1))?.ident,
        ];
        const backward = [
            (await list.getNext(ICAO.value('A', '', '', 'KAAD'), -1))?.ident,
            (await list.getNext(ICAO.value('A', '', '', 'KAAC'), -1))?.ident,
            (await list.getNext(ICAO.value('A', '', '', 'KAAB'), -1))?.ident,
        ];

        expect([forward, backward]).toEqual([['KAAB', 'KAAC', 'KAAD'], ['KAAC', 'KAAB', 'KAAA']]);
    });
});

/** A client whose searches wait to be released one by one once the gate is closed, so that a test decides when a job goes on */
class GatedClient extends MemoryFacilityClient {
    public gateClosed = false;
    public readonly searched: string[] = [];
    public readonly waiting: (() => void)[] = [];

    public override searchByIdentWithIcaoStructs(filter: FacilitySearchType, ident: string, maxItems?: number): Promise<IcaoValue[]> {
        this.searched.push(ident);
        const result = super.searchByIdentWithIcaoStructs(filter, ident, maxItems);
        if (!this.gateClosed) {
            return result;
        }
        return new Promise(resolve => this.waiting.push(() => resolve(result)));
    }

    /** Lets the oldest waiting search answer and the job behind it run up to its next search */
    public async release(): Promise<void> {
        this.waiting.shift()!();
        for (let i = 0; i < 20; i++) {
            await Promise.resolve();
        }
    }
}

// The job that fills the cache is cancelled by the next job: it compares its id with the id of the newest job after each
// search. The scan list does not wait for a job when it starts the next one (a sync, a jump at the top speed).
describe('FacilityLoaderScanlist background jobs', () => {
    async function filledList(client: GatedClient): Promise<FacilityLoaderScanlist> {
        const list = new FacilityLoaderScanlist(FacilitySearchType.Airport, client as unknown as ScanlistFacilityClient, new EventBus());
        await list.init();
        await managerJob(list);
        return list;
    }

    // Two jobs that overlap. The first search of the first job is answered after the second job has started: the first job
    // must stop there and not search any further. A random id would give both jobs the same id once in ten thousand times;
    // the stub makes it happen every time. The list is longer than one refill, and both jobs start from cached waypoints
    // near the end of the window: the half towards the beginning has nothing to search, so the jobs wait in the half
    // towards the end.
    it.each([
        ['a job id that is a fresh number each time', undefined],
        ['the random generator returning the same number twice', 0.5],
    ])('a job stops when a newer job has started, with %s (#117)', async (_name, random) => {
        if (random !== undefined) {
            vi.spyOn(Math, 'random').mockReturnValue(random);
        }
        try {
            const all = idents('A', 700);
            const client = new GatedClient(all.map((ident, i) => airport(ident, 47 + i * 0.0001, 8)));
            const list = await filledList(client);
            client.gateClosed = true;
            client.searched.length = 0;

            list.sync(ICAO.value('A', '', '', all[200]));
            expect(client.waiting).toHaveLength(1); // The first job waits for its first search
            list.sync(ICAO.value('A', '', '', all[201]));
            expect(client.waiting).toHaveLength(2); // The second job waits for its first search
            const searchedByBoth = client.searched.length;

            await client.release(); // The answer to the first job

            expect(client.searched).toHaveLength(searchedByBoth); // The first job searched no further
            expect(client.waiting).toHaveLength(1);
        } finally {
            vi.restoreAllMocks();
        }
    });

    // The same for the half of the fill towards the beginning of the list. A sync to an ICAO that is not in the cache
    // throws the cache away, so this half searches first and the job waits there.
    it('a job that waits in the half towards the beginning stops when a newer job has started (#117)', async () => {
        const client = new GatedClient([airport('KAAA', 47, 8), airport('KAAB', 47.1, 8), airport('KAAC', 47.2, 8)]);
        const list = await filledList(client);
        client.gateClosed = true;
        client.searched.length = 0;

        list.sync(ICAO.value('A', '', '', 'KAAD'));
        expect(client.searched).toEqual(['KAAD']); // The first job waits for its first search, in the half towards the beginning
        list.sync(ICAO.value('A', '', '', 'KAAE'));
        expect(client.searched).toEqual(['KAAD', 'KAAE']);

        await client.release(); // The answer to the first job

        expect(client.searched).toEqual(['KAAD', 'KAAE']); // The first job searched no further
        expect(client.waiting).toHaveLength(1);
    });

    // The cancellation is not lost by the counter: the newest job, alone, runs to its end
    it('the newest job runs to its end when an older job was cancelled (#117)', async () => {
        const client = new GatedClient([airport('KAAA', 47, 8), airport('KAAB', 47.1, 8), airport('KAAC', 47.2, 8)]);
        const list = await filledList(client);
        client.gateClosed = true;
        // KAAD and KAAE are not cached: both jobs throw the cache away and search
        list.sync(ICAO.value('A', '', '', 'KAAD'));
        list.sync(ICAO.value('A', '', '', 'KAAE'));
        const newest = managerJob(list)!;

        client.gateClosed = false;
        while (client.waiting.length > 0) {
            await client.release();
        }
        await newest;

        expect(managerJob(list)).toBeNull();
        expect((await list.getNext(ICAO.value('A', '', '', 'KAAA'), 1))?.ident).toBe('KAAB');
        expect((await list.getNext(ICAO.value('A', '', '', 'KAAB'), 1))?.ident).toBe('KAAC');
    });
});

// The scan list is built at every power-on. A build that fails leaves nothing of the list behind, and a build of an
// earlier power-on that answers late does not replace the list of the current one (#416, spec 4.1a and 4.3 of
// docs/superpowers/specs/2026-10-25-startup-self-test-design.md)
describe('FacilityLoaderScanlist builds that fail or overlap (#416)', () => {
    it('a rejected init leaves the list empty and rethrows', async () => {
        const client = airports();
        const list = await airportScanlist(client);
        expect(list.isEmpty()).toBe(false); // Precondition: the list of an earlier build
        client.searchByIdentWithIcaoStructs = () => Promise.reject(new Error('the search failed'));

        await expect(list.init()).rejects.toThrow('the search failed');

        expect(list.isEmpty()).toBe(true);
        expect(list.start()).toBeNull();
        expect(await list.getNext(ICAO.value('A', '', '', 'KAAA'), 1)).toBeNull();
    });

    // A fill of the cache that still runs from before the failed init would fill the list again
    it('a rejected init stops a fill of the cache that is still running', async () => {
        const client = new GatedClient([airport('KAAA', 47, 8), airport('KAAB', 47.1, 8), airport('KAAC', 47.2, 8)]);
        const list = new FacilityLoaderScanlist(FacilitySearchType.Airport, client as unknown as ScanlistFacilityClient, new EventBus());
        await list.init();
        await managerJob(list);
        client.gateClosed = true;
        list.sync(ICAO.value('A', '', '', 'KAAD')); // Not cached: the fill throws the cache away and searches again
        expect(client.waiting).toHaveLength(1); // Precondition: the fill waits for its first search
        const gated = client.searchByIdentWithIcaoStructs.bind(client);
        let failNext = true;
        client.searchByIdentWithIcaoStructs = (filter, ident, maxItems) => {
            if (failNext) {
                failNext = false;
                return Promise.reject(new Error('the search failed'));
            }
            return gated(filter, ident, maxItems);
        };

        await expect(list.init()).rejects.toThrow('the search failed');
        client.gateClosed = false;
        while (client.waiting.length > 0) {
            await client.release();
        }

        expect(list.isEmpty()).toBe(true);
    });

    it('a later init wins over an earlier build that finishes last', async () => {
        const client = new GatedClient([airport('KAAA', 47, 8), airport('KAAB', 47.1, 8)]);
        const list = new FacilityLoaderScanlist(FacilitySearchType.Airport, client as unknown as ScanlistFacilityClient, new EventBus());
        client.gateClosed = true;
        const first = list.init();
        expect(client.waiting).toHaveLength(1); // Precondition: the first build waits for its first search
        client.gateClosed = false;
        await list.init();
        expect(list.start()?.ident).toBe('KAAA'); // Precondition: the second build is done

        // The first build's search answers with other waypoints, as after a database change
        const waiting = client.waiting.shift()!;
        client.searchByIdentWithIcaoStructs = async () => [ICAO.value('A', '', '', '0XYZ')];
        waiting();
        await first;

        expect(list.start()?.ident).toBe('KAAA');
        // The index jump reads the whole index: nothing of the first build is in it
        expect(await list.getNext(ICAO.value('A', '', '', 'KAAA'), -MAX_SCROLL_SPEED)).toBeNull();
    });

    // A repository sync can come during the power-on (the temporary waypoints are deleted in the same power event). The
    // init it overtakes answers from the sync's build, which holds the waypoints as they are now, and not from the index
    // of an earlier build (KAAB) or with none. The init's own build ends first here, while the sync's still waits
    it('an init whose build is superseded by a waypoint sync answers from the sync\'s build', async () => {
        const client = new GatedClient([airport('KAAB', 47.1, 8), airport('KAAC', 47.2, 8)]);
        const bus = new EventBus();
        const list = new FacilityLoaderScanlist(FacilitySearchType.Airport, client as unknown as ScanlistFacilityClient, bus);
        await list.init();
        await managerJob(list);
        expect(list.start()?.ident).toBe('KAAB'); // Precondition: the index of an earlier build

        client.gateClosed = true;
        let answered = false;
        const answer = list.init().then(icao => {
            answered = true;
            return icao;
        });
        expect(client.waiting).toHaveLength(1); // Precondition: the init's build waits for its first search
        client.add(airport('KAAA', 47, 8));
        bus.getPublisher<any>().pub(KLNFacilityRepository.SYNC_TOPIC, {}, false, false);
        client.gateClosed = false;
        await client.release(); // The init's search answers, and its build runs to its end
        for (let i = 0; i < 1000; i++) {
            await Promise.resolve();
        }
        expect(answered).toBe(false); // It waits for the sync's build

        while (client.waiting.length > 0) {
            await client.release();
        }

        expect((await answer)?.ident).toBe('KAAA');
    });

    // The sync that overtook the init is overtaken in turn by a second sync while the init waits: the second one decides.
    // 0AAA sorts first and exists only for the second sync's searches
    it('an init superseded twice answers from the last build', async () => {
        const client = new GatedClient([airport('KAAB', 47.1, 8), airport('KAAC', 47.2, 8)]);
        const bus = new EventBus();
        const list = new FacilityLoaderScanlist(FacilitySearchType.Airport, client as unknown as ScanlistFacilityClient, bus);
        await list.init();
        await managerJob(list);
        const sync = () => bus.getPublisher<any>().pub(KLNFacilityRepository.SYNC_TOPIC, {}, false, false);

        client.gateClosed = true;
        const answer = list.init();
        client.add(airport('KAAA', 47, 8));
        sync();
        client.gateClosed = false;
        const searchesOfZ = () => client.searched.filter(ident => ident === 'Z').length;
        const before = searchesOfZ();
        await client.release(); // The init's build runs to its end; the first sync's build still waits
        for (let i = 0; i < 1000; i++) {
            await Promise.resolve();
        }
        expect(searchesOfZ()).toBe(before + 1); // Precondition: the init's build got to its last character
        client.gateClosed = true;
        client.add(airport('0AAA', 47.3, 8));
        sync();
        client.gateClosed = false;
        while (client.waiting.length > 0) {
            await client.release();
        }

        expect((await answer)?.ident).toBe('0AAA');
    });

    // An overtaken init does not fail with its own build: the newest build decides (here it succeeds). Otherwise a stale
    // build of an earlier power-on could fail the self-test of a power-on whose own build worked
    // The overtaken build fails while the newest one still waits, so the overtaken init has to wait for it
    it('an overtaken init whose own build fails answers from the newest build', async () => {
        const client = new GatedClient([airport('KAAA', 47, 8)]);
        const list = new FacilityLoaderScanlist(FacilitySearchType.Airport, client as unknown as ScanlistFacilityClient, new EventBus());
        client.gateClosed = true;
        let answered = false;
        const first = list.init().then(icao => ({icao}), (e: unknown) => ({rejected: e})).finally(() => answered = true);
        const second = list.init();
        expect(client.waiting).toHaveLength(2); // Precondition: both builds wait for their first search
        // The next search, the first build's second one, rejects; the ones after it are gated again
        let failNext = true;
        const gated = client.searchByIdentWithIcaoStructs.bind(client);
        client.searchByIdentWithIcaoStructs = (filter, ident, maxItems) => {
            if (failNext) {
                failNext = false;
                return Promise.reject(new Error('the search failed'));
            }
            return gated(filter, ident, maxItems);
        };

        await client.release(); // The first build's search answers; its next one rejects
        expect(failNext).toBe(false); // Precondition: the first build has failed
        expect(answered).toBe(false); // It waits for the newest build

        client.gateClosed = false;
        await client.release(); // The newest build runs to its end
        expect((await second)?.ident).toBe('KAAA');
        expect(await first).toEqual({icao: expect.objectContaining({ident: 'KAAA'})});
    });

    // When the newest build fails as well, the overtaken init answers from what the list then holds: nothing, as the
    // failed init emptied it. Only the newest init rejects
    it('an overtaken init whose newest build fails answers with nothing', async () => {
        const client = new GatedClient([airport('KAAA', 47, 8)]);
        const list = new FacilityLoaderScanlist(FacilitySearchType.Airport, client as unknown as ScanlistFacilityClient, new EventBus());
        client.gateClosed = true;
        const first = list.init().then(icao => ({icao}), (e: unknown) => ({rejected: e}));
        const second = list.init().then(icao => ({icao}), (e: unknown) => ({rejected: e}));
        expect(client.waiting).toHaveLength(2); // Precondition: both builds wait for their first search
        const failure = new Error('the search failed');
        client.searchByIdentWithIcaoStructs = () => Promise.reject(failure);

        await client.release(); // The first build's search answers; its next one rejects
        await client.release(); // The same for the newest build

        expect(await second).toEqual({rejected: failure});
        expect(await first).toEqual({icao: null});
        expect(list.isEmpty()).toBe(true);
    });

    // Nothing awaits the build of a waypoint change, so its rejection is logged and not left unhandled. Only the index
    // searches (one result each) reject, so that the fill of the cache the change starts as well runs
    it('logs a build after a waypoint change that rejects', async () => {
        const client = airports();
        const bus = new EventBus();
        const list = new FacilityLoaderScanlist(FacilitySearchType.Airport, client as unknown as ScanlistFacilityClient, bus);
        await list.init();
        await managerJob(list);
        const failure = new Error('the search failed');
        const search = client.searchByIdentWithIcaoStructs.bind(client);
        client.searchByIdentWithIcaoStructs = (filter, ident, maxItems) => maxItems === 1 ? Promise.reject(failure) : search(filter, ident, maxItems);
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        try {
            bus.getPublisher<any>().pub(KLNFacilityRepository.SYNC_TOPIC, {}, false, false);
            await managerJob(list);
            for (let i = 0; i < 20; i++) {
                await Promise.resolve();
            }

            expect(warn.mock.calls.map(call => call[1])).toEqual([failure]);
        } finally {
            warn.mockRestore();
        }
    });
});

// The user (SUP) scan list is built at every boot, and most boots have no user waypoints, so a failure here stopped
// the whole unit in its self-test. The null contract is the one of the Scanlist interface: no waypoint, no start.
describe('FacilityLoaderScanlist with no user waypoints (characterization, #42 07873c0, e1e75d0)', () => {
    function userScanlist(userWaypoints: Facility[]): FacilityLoaderScanlist {
        clearStatic(KLNFacilityRepository, 'INSTANCE', false);
        const bus = new EventBus();
        const repo = KLNFacilityRepository.getRepository(bus, MAX_USER_WAYPOINTS);
        userWaypoints.forEach(f => repo.add(f));
        const loader = new KLNFacilityLoader(new MemoryFacilityClient([]) as unknown as ActualFacilityClient, repo);
        return new FacilityLoaderScanlist(FacilitySearchType.User, loader, bus);
    }

    it('initializes to null and has no start', async () => {
        const list = userScanlist([]);
        await expect(list.init()).resolves.toBeNull();
        await managerJob(list);
        expect(list.start()).toBeNull();
        expect(list.isEmpty()).toBe(true);
    });

    it('finds nothing to scan to', async () => {
        const list = userScanlist([]);
        await list.init();
        await managerJob(list);
        expect(await list.getNext(ICAO.value('U', 'XX', '', 'USRA'), 1)).toBeNull();
    });

    it('starts at the first user waypoint when there is one', async () => {
        const user = (ident: string, lat: number) => ({
            icao: '', icaoStruct: ICAO.value('U', 'XX', '', ident), name: '', lat, lon: 8, region: 'XX', city: '',
            isTemporary: false, userFacilityType: UserFacilityType.LAT_LONG,
        }) as unknown as Facility;
        const list = userScanlist([user('USRB', 47.1), user('USRA', 47)]);
        const first = await list.init();
        expect(first?.ident).toBe('USRA');
        expect(list.start()?.ident).toBe('USRA');
    });
});

// KLN 90B 3-21: scanning visits every waypoint of the type. Two VORs can share an ident in different regions, and neither may be
// skipped. The order among them (region K1 before K2) is the code's own: the list sorts by ident, then by full ICAO.
describe('FacilityLoaderScanlist with duplicate idents (d3228dd)', () => {
    const duplicates = () => new MemoryFacilityClient([
        vor('ABC', 47, 8, {region: 'K1'}),
        vor('ABC', 40, -100, {region: 'K2'}),
        vor('ABD', 47.1, 8.1),
    ]);

    async function vorScanlist(): Promise<FacilityLoaderScanlist> {
        const list = new FacilityLoaderScanlist(FacilitySearchType.Vor, duplicates() as unknown as ScanlistFacilityClient, new EventBus());
        await list.init();
        await managerJob(list);
        return list;
    }

    it('scans forward through both waypoints with the same ident', async () => {
        const list = await vorScanlist();
        const second = await list.getNext(ICAO.value('V', 'K1', '', 'ABC'), 1);
        expect([second?.ident, second?.region]).toEqual(['ABC', 'K2']);
        const third = await list.getNext(ICAO.value('V', 'K2', '', 'ABC'), 1);
        expect([third?.ident, third?.region]).toEqual(['ABD', 'K1']);
    });

    it('scans backward through both waypoints with the same ident', async () => {
        const list = await vorScanlist();
        const second = await list.getNext(ICAO.value('V', 'K1', '', 'ABD'), -1);
        expect([second?.ident, second?.region]).toEqual(['ABC', 'K2']);
        const first = await list.getNext(ICAO.value('V', 'K2', '', 'ABC'), -1);
        expect([first?.ident, first?.region]).toEqual(['ABC', 'K1']);
    });

    // The index takes the first of the waypoints with the same ident in list order (the cache sorts by ident and then by
    // full ICAO). The test database returns equal idents in insertion order, here the K2 VOR first; what the sim
    // returns for equal idents is not known, which is why the index must not depend on it.
    it('starts at the first of two VORs with the same ident in list order (#105)', async () => {
        const client = new MemoryFacilityClient([vor('ABC', 40, -100, {region: 'K2'}), vor('ABC', 47, 8, {region: 'K1'})]);
        const list = new FacilityLoaderScanlist(FacilitySearchType.Vor, client as unknown as ScanlistFacilityClient, new EventBus());
        const first = await list.init();
        expect([first?.ident, first?.region]).toEqual(['ABC', 'K1']);
    });
});

async function scanlist(type: FacilitySearchType, facilities: Facility[], bus = new EventBus()): Promise<FacilityLoaderScanlist> {
    const list = new FacilityLoaderScanlist(type, new MemoryFacilityClient(facilities) as unknown as ScanlistFacilityClient, bus);
    await list.init();
    await managerJob(list);
    return list;
}

describe('FacilityLoaderScanlist index (#105)', () => {
    // The top-speed jump goes to the index entries: the first waypoint of each character and the very last waypoint.
    // With more waypoints of the last character than one search returns, the last one must still be found (#105).
    it('jumps at top speed to the last waypoint of a character with more waypoints than one search returns (#105)', async () => {
        const CH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        const facilities: Facility[] = [];
        for (let i = 0; i < 1100; i++) {
            // ZA000 to ZA0UJ: 1100 idents that sort before ZZZZZ
            const ident = 'ZA' + CH[Math.floor(i / 1296) % 36] + CH[Math.floor(i / 36) % 36] + CH[i % 36];
            facilities.push(intersection(ident, 47 + i * 0.0001, 8));
        }
        facilities.push(intersection('ZZZZZ', 46.9, 8));
        const list = await scanlist(FacilitySearchType.Intersection, facilities);

        const last = await list.getNext(ICAO.value('W', 'K1', '', 'ZA000'), MAX_SCROLL_SPEED);

        expect(last?.ident).toBe('ZZZZZ');
    });

    // Characterizations of the index code (code contract, not a page of the Pilot's Guide).
    /** The index entries as the list holds them. Reaches the private index: nothing public hands it out */
    function indexOf(list: FacilityLoaderScanlist): string[] {
        return (list as unknown as { index: IcaoValue[] }).index.map(icao => `${icao.ident}/${icao.region}`);
    }

    /** A client that answers every search with the given function and records the searches that ask for a full result */
    function stubClient(answer: (ident: string, maxItems: number) => IcaoValue[]) {
        const indexSearches: string[] = [];
        const client = {
            searchByIdentWithIcaoStructsUnfiltered: (_type: FacilitySearchType, ident: string, maxItems = 40): Promise<IcaoValue[]> => {
                if (maxItems === 1000) indexSearches.push(ident);
                return Promise.resolve(answer(ident, maxItems));
            },
        };
        return {client: client as unknown as ScanlistFacilityClient, indexSearches};
    }

    it('holds the first and the last of two VORs with the same last ident in list order', async () => {
        // K2 is inserted before K1, so neither the first nor the last in insertion order is the answer
        const list = await scanlist(FacilitySearchType.Vor, [
            vor('ABC', 47, 8), vor('ZZZ', 40, -100, {region: 'K2'}), vor('ZZZ', 47, 8, {region: 'K1'}),
        ]);

        expect(indexOf(list)).toEqual(['ABC/K1', 'ZZZ/K1', 'ZZZ/K2']);
    });

    // A search that returned fewer results than asked for was not cut: no need to search the longer prefixes
    it('finds the last waypoint with one search when that search was not cut', async () => {
        const client = new MemoryFacilityClient([intersection('ZAAAA', 47, 8), intersection('ZBBBB', 47.1, 8), intersection('ZZZZZ', 47.2, 8)]);
        const spy = vi.spyOn(client, 'searchByIdentWithIcaoStructs');

        const list = new FacilityLoaderScanlist(FacilitySearchType.Intersection, client as unknown as ScanlistFacilityClient, new EventBus());
        await list.init();

        const full = spy.mock.calls.filter(call => call[2] === 1000).map(call => call[1]);
        expect(full).toEqual(['ZAAAA', 'Z']);
        expect(indexOf(list)).toEqual(['ZAAAA/K1', 'ZZZZZ/K1']);
    });

    // More waypoints share one ident than one search returns: the search for the full ident cannot be divided further
    it('stops dividing at the longest ident and takes the last of the results', async () => {
        const CH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        const facilities: Facility[] = [];
        for (let i = 0; i < 1100; i++) {
            facilities.push(intersection('ZZZZZ', 47 + i * 0.0001, 8, {region: CH[Math.floor(i / 36) % 36] + CH[i % 36]}));
        }
        const client = new MemoryFacilityClient(facilities);
        const spy = vi.spyOn(client, 'searchByIdentWithIcaoStructs');

        const list = new FacilityLoaderScanlist(FacilitySearchType.Intersection, client as unknown as ScanlistFacilityClient, new EventBus());
        await list.init();

        const full = spy.mock.calls.filter(call => call[2] === 1000).map(call => call[1]);
        expect(full).toEqual(['ZZZZZ', 'Z', 'ZZ', 'ZZZ', 'ZZZZ', 'ZZZZZ']);
        // The test database cuts the 1100 equal idents to the first 1000 inserted (regions 00 to RR); the last of those
        expect(indexOf(list)[0]).toBe('ZZZZZ/00');
        expect(indexOf(list)[1]).toBe('ZZZZZ/RR');
    });

    // The ident of the prefix itself is the last waypoint when no longer ident exists, even with a full search of them
    it('finds the last of as many waypoints as one search returns that all have a one-character ident', async () => {
        const CH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        const facilities: Facility[] = [];
        for (let i = 0; i < 1000; i++) {
            facilities.push(intersection('Z', 47 + i * 0.0001, 8, {region: CH[Math.floor(i / 36) % 36] + CH[i % 36]}));
        }

        const list = await scanlist(FacilitySearchType.Intersection, facilities);

        expect(indexOf(list)).toEqual(['Z/00', 'Z/RR']);
    });

    it('takes the first result when the search for its exact ident finds nothing, and adds no last entry when the last search is empty', async () => {
        const first = ICAO.value('W', 'K1', '', 'ZAAAA');
        const {client} = stubClient((ident, maxItems) => (maxItems === 1 && ident === 'Z' ? [first] : []));
        const list = new FacilityLoaderScanlist(FacilitySearchType.Intersection, client, new EventBus());

        await list.init();

        expect(indexOf(list)).toEqual(['ZAAAA/K1']);
        expect(await list.getNext(first, MAX_SCROLL_SPEED)).toBeNull();
    });

    it('ignores waypoints with a longer ident in the search for an exact ident', async () => {
        const abc = ICAO.value('W', 'K1', '', 'ABC');
        const abcd = ICAO.value('W', 'K1', '', 'ABCD');
        const {client} = stubClient((ident, maxItems) => {
            if (maxItems === 1 && ident === 'A') return [abc];
            if (maxItems === 1000 && ident === 'ABC') return [abcd];
            return [];
        });
        const list = new FacilityLoaderScanlist(FacilitySearchType.Intersection, client, new EventBus());

        await list.init();

        expect(indexOf(list)).toEqual(['ABC/K1']);
    });

    it('adds no last entry when no waypoint of a divided search exists, not even one with the ident of the prefix', async () => {
        const first = ICAO.value('W', 'K1', '', 'ZAAAA');
        const cut: IcaoValue[] = [];
        for (let i = 0; i < 1000; i++) cut.push(ICAO.value('W', 'K1', '', 'ZA' + String(100 + i)));
        const {client} = stubClient((ident, maxItems) => {
            if (maxItems === 1 && ident === 'Z') return [first];
            if (maxItems === 1000 && ident === 'Z') return cut;
            return [];
        });
        const list = new FacilityLoaderScanlist(FacilitySearchType.Intersection, client, new EventBus());

        await list.init();

        expect(indexOf(list)).toEqual(['ZAAAA/K1']);
    });
});

/**
 * One slow knob step as WaypointPage does it: getNext, then the page shows the waypoint and changeFacility syncs the
 * list to it (WaypointPage.changeFacility).
 */
async function step(list: FacilityLoaderScanlist, from: IcaoValue, direction: number): Promise<IcaoValue | null> {
    const next = await list.getNext(from, direction);
    if (next !== null) list.sync(next);
    return next;
}

/** Shows the waypoint (sync, as a page does) and scans one way until the list ends; returns the idents shown */
async function scanToEnd(list: FacilityLoaderScanlist, from: IcaoValue, direction: number, max: number): Promise<string[]> {
    list.sync(from);
    await managerJob(list);
    const shown: string[] = [];
    let current: IcaoValue | null = from;
    while (current !== null && shown.length < max) {
        shown.push(current.ident);
        current = await step(list, current, direction);
    }
    return shown;
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * n invented five-letter intersection idents that start with the letter, in alphabetical order by construction: the
 * counter i is written in base 26 into characters 2 to 4 (AAAAA, AAABA, ..., AAAZA, AABAA, ...).
 */
function idents(letter: string, n: number): string[] {
    return Array.from({length: n}, (_, i) => letter + LETTERS[Math.floor(i / 676) % 26] + LETTERS[Math.floor(i / 26) % 26] + LETTERS[i % 26] + 'A');
}

// KLN 90B 3-21: clockwise scanning goes through the waypoints in alphabetical order, and numbers come before letters; the
// guide's own example is the airport K98 before KAAF.
describe('FacilityLoaderScanlist order (KLN 90B 3-21)', () => {
    it('scans from K98 to KAAF and back: numbers are lower than letters', async () => {
        const list = await scanlist(FacilitySearchType.Airport, [airport('KAAF', 47.1, 8), airport('K98', 47, 8), airport('KBBB', 47.2, 8)]);

        const shown = [
            (await list.getNext(ICAO.value('A', '', '', 'K98'), 1))?.ident,
            (await list.getNext(ICAO.value('A', '', '', 'KAAF'), -1))?.ident,
        ];

        expect(shown).toEqual(['KAAF', 'K98']);
    });
});

// KLN 90B 3-21: scanning is alphabetical. A scan from an ident that is not in the list goes on from where the ident would be
// (#202): clockwise to the first waypoint after it, counterclockwise to the last one before it
describe('FacilityLoaderScanlist from an ident that is not in the list (KLN 90B 3-21, #202)', () => {
    const intersections = () => [intersection('AAA', 47, 8), intersection('BBB', 47.1, 8), intersection('CCC', 47.2, 8)];

    it('scans clockwise from BBC to CCC', async () => {
        const list = await scanlist(FacilitySearchType.Intersection, intersections());

        expect((await list.getNext(ICAO.value('W', 'K1', '', 'BBC'), 1))?.ident).toBe('CCC');
    });

    it('scans counterclockwise from BBC to BBB', async () => {
        const list = await scanlist(FacilitySearchType.Intersection, intersections());

        expect((await list.getNext(ICAO.value('W', 'K1', '', 'BBC'), -1))?.ident).toBe('BBB');
    });

    // The ends, as the clamp of a scan from a listed waypoint has them
    it('scans clockwise from before the first waypoint to it and counterclockwise to nothing', async () => {
        const list = await scanlist(FacilitySearchType.Intersection, intersections());

        expect(await list.getNext(ICAO.value('W', 'K1', '', 'AA'), -1)).toBeNull();
        expect((await list.getNext(ICAO.value('W', 'K1', '', 'AA'), 1))?.ident).toBe('AAA');
    });

    it('scans counterclockwise from after the last waypoint to it, and clockwise to nothing', async () => {
        const list = await scanlist(FacilitySearchType.Intersection, intersections());

        expect((await list.getNext(ICAO.value('W', 'K1', '', 'CCD'), -1))?.ident).toBe('CCC');
        expect(await list.getNext(ICAO.value('W', 'K1', '', 'CCD'), 1)).toBeNull();
    });
});

// KLN 90B 3-21: scanning slowly steps through the waypoints one at a time. The list keeps a window of about 1000 ICAOs and
// refills it with ident searches as the pilot scans (#40, 8abd5f7); these lists are longer than one refill.
describe('FacilityLoaderScanlist across the edge of its cache window (#40 8abd5f7)', () => {
    // 650 intersections AAAAA to AAYZA, then 10 BAAAA to BAAJA: 660 in all, in this order
    const world = () => [...idents('A', 650), ...idents('B', 10)];
    const facilities = (list: string[]) => list.map((ident, i) => intersection(ident, 47 + i * 0.0001, 8));

    it('shows every intersection once scanning clockwise from the first (#201)', async () => {
        const all = world();
        const list = await scanlist(FacilitySearchType.Intersection, facilities(all));

        const shown = await scanToEnd(list, ICAO.value('W', 'K1', '', all[0]), 1, 1000);

        expect(shown).toEqual(all);
    });

    it('shows every intersection once scanning counterclockwise from the last (#201)', async () => {
        const all = world();
        const list = await scanlist(FacilitySearchType.Intersection, facilities(all));

        const shown = await scanToEnd(list, ICAO.value('W', 'K1', '', all[all.length - 1]), -1, 1000);

        expect(shown).toEqual(all.slice().reverse());
    });

    // The tests above are about the window: a list that fits one refill (600 idents, two groups of 300) scans completely
    it('shows every intersection of a list that fits one refill, in both directions', async () => {
        const all = [...idents('A', 300), ...idents('B', 300)];
        const list = await scanlist(FacilitySearchType.Intersection, facilities(all));

        const clockwise = await scanToEnd(list, ICAO.value('W', 'K1', '', all[0]), 1, 1000);
        const counterclockwise = await scanToEnd(list, ICAO.value('W', 'K1', '', all[all.length - 1]), -1, 1000);

        expect([clockwise, counterclockwise]).toEqual([all, all.slice().reverse()]);
    });
});

// In the sim an airport found by the scan list's search carries no region, while the same airport loaded as a facility
// does (KTTS: region "" from SEARCH_BY_IDENT_WITH_STRUCT, "K7" in its icaoStruct, checked in the sim 2026-10-25). The
// SDK takes both as the same airport. A page that shows the nearest airport (KLN 90B 3-23) syncs the list to the loaded one.
describe('FacilityLoaderScanlist synced to an airport loaded with its region (#430)', () => {
    // 3000 airports KAAAA to KELJA, in this order
    const world = () => idents('K', 3000);
    const facilities = (list: string[]) => list.map((ident, i) => airport(ident, 47 + i * 0.0001, 8));

    // The page shows KCNKA, then the nearest airport KCHQA, 150 airports earlier and inside the cache window. More than
    // half the window follows it, so the first sync prunes the end of the cache. Taking the cached KCHQA (no region) as
    // before the loaded one (K7) kept one airport too many, and the second sync read past the end of the cache: the
    // sim's "undefined is not an object (evaluating 'this.icaoListCache[end].ident')" after MSG, ENT and ENT again.
    // The scan then goes past the edge of the window to the last airport, which a cache that took the end of its window
    // for the end of the list would not reach
    it('syncs twice to the nearest airport inside its cache window and scans from it to the last airport', async () => {
        const all = world();
        const list = await scanlist(FacilitySearchType.Airport, facilities(all));
        list.sync(ICAO.value('A', '', '', all[1700]));
        await managerJob(list);
        const nearest = ICAO.value('A', 'K7', '', all[1550]);

        list.sync(nearest);
        await managerJob(list);
        list.sync(nearest);
        await managerJob(list);

        const shown: string[] = [];
        let current: IcaoValue | null = nearest;
        while (current !== null && shown.length < 2000) {
            shown.push(current.ident);
            current = await step(list, current, 1);
        }

        expect(shown).toEqual(all.slice(1550));
    });
});

// KLN 90B 3-21: scanning slowly shows the waypoints one at a time in alphabetical order. Here more idents start with AB than
// one search of the scan list asks for, so the search for the prefix AB may have been cut (whether the sim honors
// maxItems is not known; the test database honors it and keeps the first idents). The list is the KLN 90B 3-21 order; the cut
// is a characterization of the database (#201).
describe('FacilityLoaderScanlist with a prefix whose search may be cut (#201)', () => {
    const CH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    // AA, AAZZZ, the ident AB itself, then AB00 to ABJ7 (700 idents), ABZ0 to ABZ9 under the last longer prefix, then AC:
    // in this order
    const all = () => ['AA', 'AAZZZ', 'AB', ...Array.from({length: 700}, (_, i) => 'AB' + CH[Math.floor(i / 36)] + CH[i % 36]),
        ...Array.from({length: 10}, (_, i) => 'ABZ' + CH[i]), 'AC'];
    const facilities = (list: string[]) => list.map((ident, i) => intersection(ident, 47 + i * 0.0001, 8));

    // After a change the refill starts at AB, and its own search for the prefix AB is cut: the refill searches the
    // longer prefixes ABZ down to AB0, which all come after AB. They do not count as waypoints before AB, so the refill
    // goes on to AB itself and to AA.
    it('steps counterclockwise from AB to AAZZZ after a user waypoint change', async () => {
        const bus = new EventBus();
        const list = await scanlist(FacilitySearchType.Intersection, facilities(all()), bus);
        const ab = ICAO.value('W', 'K1', '', 'AB');
        list.sync(ab);
        await managerJob(list);
        bus.getPublisher<any>().pub(KLNFacilityRepository.SYNC_TOPIC, undefined); // what the repository publishes on a change
        await managerJob(list);

        const first = await step(list, ab, -1);
        const second = first === null ? null : await step(list, first, -1);
        expect([first?.ident, second?.ident]).toEqual(['AAZZZ', 'AA']);
    });

    // Going towards the end, the cut search for AB keeps the ident AB itself, then the longer prefixes are searched
    it('shows every intersection once scanning clockwise from the first', async () => {
        const list = await scanlist(FacilitySearchType.Intersection, facilities(all()));

        expect(await scanToEnd(list, ICAO.value('W', 'K1', '', 'AA'), 1, 1000)).toEqual(all());
    });

    // Going towards the beginning from AC, the cut search for AB is followed by its longer prefixes from the last one,
    // ABZ, down to AB0: the scan needs the last idents of AB first
    it('shows every intersection once scanning counterclockwise from the last', async () => {
        const list = await scanlist(FacilitySearchType.Intersection, facilities(all()));

        expect(await scanToEnd(list, ICAO.value('W', 'K1', '', 'AC'), -1, 1000)).toEqual(all().reverse());
    });
});

// KLN 90B 3-21: every waypoint is shown, two waypoints with the same ident included (d3228dd). The cache drops the waypoints
// furthest away from the one shown, half the cache (750) away; the cut must not part two waypoints with one ident. The
// two here have the short ident AB (or AC) ahead of 760 longer idents AB000 to AB0L3: the refill searches AB (or AC) as
// one of its steps, and a bound that says AB is cached would keep the dropped one away. The scans stop right after the
// step whose refill drops the first of the two: one step more, and the cache drops the second one too. The order of the
// two (K1 before K2) is the code's own, as in the duplicate idents tests above. The last test starts from the state a
// drop leaves inside the longer idents of the waypoint shown, set by hand.
describe('FacilityLoaderScanlist dropping a part of its cache (#201)', () => {
    const CH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const longer = Array.from({length: 760}, (_, i) => 'AB0' + CH[Math.floor(i / 36)] + CH[i % 36]);
    const facilities = (list: string[]) => list.map((ident, i) => intersection(ident, 47 + i * 0.0001, 8));
    const second = (ident: string) => intersection(ident, 40, -100, {region: 'K2'});

    // The list is AB (K1), AB (K2), then the longer idents. 751 steps clockwise end on longer[749], with 751 waypoints
    // before it in the cache. Then all the way back to the start
    it('shows both waypoints with the first ident after scanning clockwise far and back', async () => {
        const list = await scanlist(FacilitySearchType.Intersection, [...facilities(['AB', ...longer]), second('AB')]);

        const clockwise = await scanToEnd(list, ICAO.value('W', 'K1', '', 'AB'), 1, 751);
        const back = await scanToEnd(list, ICAO.value('W', 'K1', '', longer[749]), -1, 1000);

        expect(clockwise.slice(0, 3)).toEqual(['AB', 'AB', longer[0]]);
        expect(back).toEqual([longer[749], ...clockwise.slice().reverse()]);
    });

    // The list is the longer idents, then AC (K1), AC (K2). 750 steps counterclockwise end on longer[11], with 751
    // waypoints from it to the end in the cache. Then all the way forward to the end
    it('shows both waypoints with the last ident after scanning counterclockwise far and back', async () => {
        const list = await scanlist(FacilitySearchType.Intersection, [...facilities([...longer, 'AC']), second('AC')]);

        const counterclockwise = await scanToEnd(list, ICAO.value('W', 'K2', '', 'AC'), -1, 750);
        const forward = await scanToEnd(list, ICAO.value('W', 'K1', '', longer[11]), 1, 1000);

        expect(counterclockwise.slice(0, 3)).toEqual(['AC', 'AC', longer[longer.length - 1]]);
        expect(forward).toEqual([longer[11], ...counterclockwise.slice().reverse()]);
    });

    // The cache dropped its end inside the longer idents of the waypoint shown, AB: AB10 to AB13 are gone, and the bound
    // says every ident below AB10 is cached. The refill towards the end starts with the prefix AB itself. The state is
    // the one the drop leaves, set by hand (characterization); the list shows every waypoint (KLN 90B 3-21).
    it('shows the longer idents of the waypoint shown that the cache dropped', async () => {
        const all = ['AA', 'AB', ...Array.from({length: 40}, (_, i) => 'AB' + CH[Math.floor(i / 36)] + CH[i % 36]), 'AC'];
        const list = await scanlist(FacilitySearchType.Intersection, facilities(all));
        setCacheWindow(list, 'AA', 'AB10', all.slice(0, all.indexOf('AB10')).map(ident => ICAO.value('W', 'K1', '', ident)));

        expect(await scanToEnd(list, ICAO.value('W', 'K1', '', 'AB'), 1, 1000)).toEqual(all.slice(1));
    });
});

// KLN 90B 3-21: scanning slowly shows the next waypoint in alphabetical order. One job of the cache may both extend it towards the
// beginning (or drop waypoints there) and drop waypoints towards the end, half the cache (750) after the waypoint shown.
// Both changes towards the beginning move the waypoint shown in the cache, and the drop towards the end must count from
// where it is then. The sizes in the comments are what the test database gives (characterization); the tests assert the
// order only.
describe('FacilityLoaderScanlist changing both ends of its cache in one job (#201)', () => {
    const CH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const group = (prefix: string, n: number) => Array.from({length: n}, (_, i) => prefix + CH[Math.floor(i / 1296) % 36] + CH[Math.floor(i / 36) % 36] + CH[i % 36]);
    const facilities = (list: string[]) => list.map((ident, i) => intersection(ident, 47 + i * 0.0001, 8));

    // One refill can overshoot its size by up to one search: the refill after the sync to M0000 leaves 1100 waypoints
    // before it and 1001 after it. The next job drops waypoints at both ends
    it('keeps scanning when one job drops waypoints at both ends of the cache', async () => {
        const all = ['AAAAA', ...group('LY', 550), ...group('LZ', 550), 'M0000', ...group('M1', 500), ...group('M2', 500), 'ZZZZZ'];
        const list = await scanlist(FacilitySearchType.Intersection, facilities(all));
        const m0000 = ICAO.value('W', 'K1', '', 'M0000');
        list.sync(m0000);
        await managerJob(list);

        const first = await list.getNext(m0000, 1);
        const second = first === null ? null : await list.getNext(first, 1);
        await managerJob(list);

        expect([first?.ident, second?.ident]).toEqual(['M1000', 'M1001']);
    });

    // The top-speed jump goes to M0000, the index entry of M, 30 waypoints into a cache of 1255 around m1[590]. Its job
    // extends the cache towards the beginning by 1060 waypoints and drops waypoints towards the end in the same run
    it('steps clockwise from a top-speed jump whose job extends the cache towards the beginning and drops its end', async () => {
        const m1 = group('M1', 1300);
        const all = ['AAAAA', ...group('LX', 500), ...group('LY', 560), ...group('LZ', 30), 'M0000', ...m1, 'ZZZZZ'];
        const list = await scanlist(FacilitySearchType.Intersection, facilities(all));
        const from = ICAO.value('W', 'K1', '', m1[590]);
        list.sync(from);
        await managerJob(list);

        const jump = await list.getNext(from, -MAX_SCROLL_SPEED);
        await managerJob(list);
        const next = jump === null ? null : await list.getNext(jump, 1);

        expect([jump?.ident, next?.ident]).toEqual(['M0000', 'M1000']);
    });
});

// Characterizations of the searches that fill the cache (code contract, not a page of the Pilot's Guide)
describe('FacilityLoaderScanlist searches (characterization, #201)', () => {
    // The whole list is cached once a fill has reached its end: a job for a cached waypoint searches nothing
    it('searches nothing for a cached waypoint once the whole list is cached', async () => {
        const client = new GatedClient([airport('KAAA', 47, 8), airport('KAAB', 47.1, 8), airport('KAAC', 47.2, 8)]);
        const list = new FacilityLoaderScanlist(FacilitySearchType.Airport, client as unknown as ScanlistFacilityClient, new EventBus());
        await list.init();
        await managerJob(list);
        client.searched.length = 0;

        list.sync(ICAO.value('A', '', '', 'KAAB'));
        await managerJob(list);

        expect(client.searched).toEqual([]);
    });

    // A five-character ident cannot be divided: a full search for it is not taken as cut. Here 600 intersections share
    // one ident, as many as a search of the scan list asks for. The first fill searches AAAAA in both halves
    it('divides no search of a five-character ident', async () => {
        const CH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        const facilities: Facility[] = [];
        for (let i = 0; i < 600; i++) {
            facilities.push(intersection('AAAAA', 47 + i * 0.0001, 8, {region: CH[Math.floor(i / 36)] + CH[i % 36]}));
        }
        facilities.push(intersection('AAAAB', 46, 8));
        const client = new GatedClient(facilities);
        const list = new FacilityLoaderScanlist(FacilitySearchType.Intersection, client as unknown as ScanlistFacilityClient, new EventBus());
        await list.init();
        await managerJob(list);

        expect(client.searched.filter(ident => ident.length > 5)).toEqual([]);
        // The last of the 600 in list order: region GN (G = 16, N = 23; 16 * 36 + 23 = 599)
        expect((await list.getNext(ICAO.value('W', 'K1', '', 'AAAAB'), -1))?.region).toBe('GN');
    });
});

// KLN 90B 3-21: scanning visits every waypoint. When a user waypoint is added or deleted, the list throws its cache away and
// refills it around the waypoint shown (waypointsChanged). NDB idents of different length share prefixes (AB, ABC).
describe('FacilityLoaderScanlist after a user waypoint change', () => {
    // #203: the refill going towards the beginning must search the shorter ident AB itself. It sorts before ABA, ABB and
    // ABC, and it is not a prefix search result of any longer ident's search, so only its own search finds it.
    it('scans counterclockwise from ABC to AB (#203)', async () => {
        const bus = new EventBus();
        const list = await scanlist(FacilitySearchType.Ndb, [ndb('AA', 47, 8), ndb('AB', 47, 8.1), ndb('ABC', 47, 8.2), ndb('ABD', 47, 8.3)], bus);
        const abc = ICAO.value('N', 'K1', '', 'ABC');
        list.sync(abc);
        await managerJob(list);
        bus.getPublisher<any>().pub(KLNFacilityRepository.SYNC_TOPIC, undefined); // what the repository publishes on a change
        await managerJob(list);

        expect((await step(list, abc, -1))?.ident).toBe('AB');
    });

    // #203, with the shorter ident a prefix of the next ones: A0 and A1 have a 0 and a 1 after A. Counterclockwise from A1
    // the list shows A0, then the shorter ident A itself.
    it('scans counterclockwise from A1 to A0 and then A after a user waypoint change (#203)', async () => {
        const bus = new EventBus();
        const list = await scanlist(FacilitySearchType.Ndb, [ndb('A', 47, 8), ndb('A0', 47, 8.1), ndb('A1', 47, 8.2)], bus);
        const a1 = ICAO.value('N', 'K1', '', 'A1');
        list.sync(a1);
        await managerJob(list);
        bus.getPublisher<any>().pub(KLNFacilityRepository.SYNC_TOPIC, undefined); // what the repository publishes on a change
        await managerJob(list);

        const first = await step(list, a1, -1);
        const second = first === null ? null : await step(list, first, -1);
        expect([first?.ident, second?.ident]).toEqual(['A0', 'A']);
    });

    // #203, with the copies: the sim returns a new object for every search result (Coherent.call crosses the bridge), so
    // the cache dedupes nothing by object. The exact search for AB must not bring ABC and ABD back a second time. The
    // copies are a characterization of the sim; the list shows each waypoint once (KLN 90B 3-21).
    it('shows each waypoint once scanning counterclockwise from ABD after a user waypoint change (#203)', async () => {
        const bus = new EventBus();
        const list = new FacilityLoaderScanlist(FacilitySearchType.Ndb, copyingClient([ndb('AA', 47, 8), ndb('AB', 47, 8.1), ndb('ABC', 47, 8.2), ndb('ABD', 47, 8.3)]), bus);
        await list.init();
        await managerJob(list);
        const abd = ICAO.value('N', 'K1', '', 'ABD');
        list.sync(abd);
        await managerJob(list);
        bus.getPublisher<any>().pub(KLNFacilityRepository.SYNC_TOPIC, undefined); // what the repository publishes on a change
        await managerJob(list);

        expect(await scanToEnd(list, abd, -1, 10)).toEqual(['ABD', 'ABC', 'AB', 'AA']);
    });

    // #203, the refill that meets the shorter ident after a longer prefix: the state is the one a refill leaves when it is
    // canceled right after its search for AB0 (valid from AB0 and below ABE, the search after ABD, with AB0, ABC and
    // ABD cached). The refill then passes
    // ABC and AB0 on its way down, and reaches the exact AB. The search for AB must not bring ABC, ABD and AB0 back a
    // second time. The state is set by hand (characterization); the list shows each waypoint once (KLN 90B 3-21).
    it('shows each waypoint once when the refill from AB0 reaches the shorter ident AB (#203)', async () => {
        const bus = new EventBus();
        const list = new FacilityLoaderScanlist(FacilitySearchType.Ndb, copyingClient([ndb('AA', 47, 8), ndb('AB', 47, 8.1), ndb('AB0', 47, 8.2), ndb('ABC', 47, 8.3), ndb('ABD', 47, 8.4)]), bus);
        await list.init();
        await managerJob(list);
        setCacheWindow(list, 'AB0', 'ABE', [ICAO.value('N', 'K1', '', 'AB0'), ICAO.value('N', 'K1', '', 'ABC'), ICAO.value('N', 'K1', '', 'ABD')]);
        const abd = ICAO.value('N', 'K1', '', 'ABD');
        list.sync(abd);
        await managerJob(list);

        expect(await scanToEnd(list, abd, -1, 10)).toEqual(['ABD', 'ABC', 'AB0', 'AB', 'AA']);
    });

    // A scan that starts at AB (no cache) must list the longer idents ABC and ABD too: the start ident's own prefix search
    // is not an exact search. The window is set to the one invalidateCache leaves (characterization).
    it('lists the longer idents after AB when a scan starts at AB (#203)', async () => {
        const bus = new EventBus();
        const list = new FacilityLoaderScanlist(FacilitySearchType.Ndb, copyingClient([ndb('AA', 47, 8), ndb('AB', 47, 8.1), ndb('ABC', 47, 8.2), ndb('ABD', 47, 8.3)]), bus);
        await list.init();
        await managerJob(list);
        setCacheWindow(list, null, '0', []);
        const ab = ICAO.value('N', 'K1', '', 'AB');

        expect(await scanToEnd(list, ab, 1, 10)).toEqual(['AB', 'ABC', 'ABD']);
    });

    // The same list scans correctly before the change: the test above is about the refill, not the order
    it('scans counterclockwise from ABC to AB before any change', async () => {
        const list = await scanlist(FacilitySearchType.Ndb, [ndb('AA', 47, 8), ndb('AB', 47, 8.1), ndb('ABC', 47, 8.2), ndb('ABD', 47, 8.3)]);
        const abc = ICAO.value('N', 'K1', '', 'ABC');
        list.sync(abc);
        await managerJob(list);

        expect((await step(list, abc, -1))?.ident).toBe('AB');
    });
});

// KLN 90B 3-21: scanning visits every waypoint, also those with idents from ZZZZ on. After a user waypoint change the list
// throws its cache away and refills it around the waypoint shown; the emptied cache must not claim any ident as
// cached (#201: the old "ZZZZ" sentinel did, and the refill skipped every ident from ZZZZ on).
describe('FacilityLoaderScanlist idents after ZZZZ (#201)', () => {
    it('steps counterclockwise from ZZZZB to ZZZZA after a user waypoint change', async () => {
        const bus = new EventBus();
        const list = await scanlist(FacilitySearchType.Intersection, [intersection('AAAAA', 47, 8), intersection('ZZZZA', 47.1, 8), intersection('ZZZZB', 47.2, 8)], bus);
        const zzzzb = ICAO.value('W', 'K1', '', 'ZZZZB');
        list.sync(zzzzb);
        await managerJob(list);
        bus.getPublisher<any>().pub(KLNFacilityRepository.SYNC_TOPIC, undefined); // what the repository publishes on a change
        await managerJob(list);

        expect((await list.getNext(zzzzb, -1))?.ident).toBe('ZZZZA');
    });
});

// C-2: a page posts NO APT WPTS, NO VOR WPTS and so on only for a list without any waypoint. The cache is thrown away
// when a page syncs to a waypoint outside it (the restored waypoint of a page, #192) and at every waypoint change; the
// list is not empty while it refills (#428)
describe('FacilityLoaderScanlist while its cache refills (#428)', () => {
    it('is not empty right after a sync to a waypoint outside its cache, and scans from there', async () => {
        const list = await airportScanlist(airports());
        setCacheWindow(list, 'KAAA', 'KAAB', [ICAO.value('A', '', '', 'KAAA')]); // A window that holds only KAAA
        const kaac = ICAO.value('A', '', '', 'KAAC');

        list.sync(kaac);

        expect(list.isEmpty()).toBe(false);
        expect((await list.getNext(kaac, -1))?.ident).toBe('KAAB');
    });

    // Two syncs outside the cache in a row (a page left and shown again before the refill ends): the first fill is
    // cancelled at its next search, while the second one still runs
    it('is not empty when a cancelled fill stops while the newer one still runs', async () => {
        const client = new GatedClient([airport('KAAA', 47, 8), airport('KAAB', 47.1, 8), airport('KAAC', 47.2, 8)]);
        const list = new FacilityLoaderScanlist(FacilitySearchType.Airport, client as unknown as ScanlistFacilityClient, new EventBus());
        await list.init();
        await managerJob(list);
        setCacheWindow(list, 'KAAA', 'KAAB', [ICAO.value('A', '', '', 'KAAA')]); // A window that holds only KAAA
        client.gateClosed = true;
        list.sync(ICAO.value('A', '', '', 'KAAC'));
        list.sync(ICAO.value('A', '', '', 'KAAB'));
        expect(client.waiting).toHaveLength(2); // Precondition: both fills wait for their first search

        await client.release(); // The first fill gets its answer and stops

        expect(list.isEmpty()).toBe(false);
        client.gateClosed = false;
        while (client.waiting.length > 0) {
            await client.release();
        }
        await managerJob(list);
        expect(list.isEmpty()).toBe(false);
    });

    it('is not empty right after a waypoint change', async () => {
        const bus = new EventBus();
        const list = await scanlist(FacilitySearchType.Airport, [airport('KAAA', 47, 8), airport('KAAB', 47.1, 8)], bus);

        bus.getPublisher<any>().pub(KLNFacilityRepository.SYNC_TOPIC, undefined); // what the repository publishes on a change

        expect(list.isEmpty()).toBe(false);
        await managerJob(list);
    });

    /** The SUP list with the one user waypoint USRA, built; the loader is returned to change its searches */
    async function oneUserWaypoint() {
        clearStatic(KLNFacilityRepository, 'INSTANCE', false);
        const bus = new EventBus();
        const repo = KLNFacilityRepository.getRepository(bus, MAX_USER_WAYPOINTS);
        const usra = {
            icao: '', icaoStruct: ICAO.value('U', 'XX', '', 'USRA'), name: '', lat: 47, lon: 8, region: 'XX', city: '',
            isTemporary: false, userFacilityType: UserFacilityType.LAT_LONG,
        } as unknown as Facility;
        repo.add(usra);
        const loader = new KLNFacilityLoader(new MemoryFacilityClient([]) as unknown as ActualFacilityClient, repo);
        const list = new FacilityLoaderScanlist(FacilitySearchType.User, loader, bus);
        await list.init();
        await managerJob(list);
        return {repo, usra, loader, list};
    }

    // The refill after the last user waypoint is deleted finds nothing, while the index of the list before the change is
    // still being rebuilt: a scan in either direction then finds nothing either
    it('finds nothing to scan to when the refill after a change finds no waypoint', async () => {
        const {repo, usra, list} = await oneUserWaypoint();

        repo.remove(usra);
        expect(list.isEmpty()).toBe(false); // Precondition: the index of the list before the change, the refill running

        expect(await list.getNext(usra.icaoStruct, -1)).toBeNull();
        expect(await list.getNext(usra.icaoStruct, 1)).toBeNull();
    });

    // C-2: NO SUP WPTS once the last user waypoint is deleted. The refill tells before the rebuild of the index ends,
    // and also when that rebuild fails. Only the index searches (one result each) wait or reject, so the refill runs
    it.each([
        ['still running', () => new Promise<IcaoValue[]>(() => undefined)],
        ['failed', () => Promise.reject(new Error('the search failed'))],
    ])('is empty once the refill after deleting the last user waypoint found nothing, with the rebuild of the index %s', async (_, indexSearch) => {
        const {repo, usra, loader, list} = await oneUserWaypoint();
        const search = loader.searchByIdentWithIcaoStructsUnfiltered.bind(loader);
        loader.searchByIdentWithIcaoStructsUnfiltered = (filter, ident, maxItems) => maxItems === 1 ? indexSearch() : search(filter, ident, maxItems);
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        try {
            repo.remove(usra);
            await managerJob(list);
            for (let i = 0; i < 20; i++) {
                await Promise.resolve(); // The failed rebuild is logged
            }

            expect(list.isEmpty()).toBe(true);
            expect(list.start()?.ident).toBe('USRA'); // Precondition: the index is still the one from before the change
        } finally {
            warn.mockRestore();
        }
    });
});

// KLN 90B 3-21 (SUP is one of the scanned types): a user waypoint made after the start is in the SUP scan list
describe('FacilityLoaderScanlist of the user waypoints', () => {
    const user = (ident: string, lat: number) => ({
        icao: '', icaoStruct: ICAO.value('U', 'XX', '', ident), name: '', lat, lon: 8, region: 'XX', city: '',
        isTemporary: false, userFacilityType: UserFacilityType.LAT_LONG,
    }) as unknown as Facility;

    it('scans to a user waypoint added after the list was built', async () => {
        clearStatic(KLNFacilityRepository, 'INSTANCE', false);
        const bus = new EventBus();
        const repo = KLNFacilityRepository.getRepository(bus, MAX_USER_WAYPOINTS);
        repo.add(user('USRA', 47));
        const loader = new KLNFacilityLoader(new MemoryFacilityClient([]) as unknown as ActualFacilityClient, repo);
        const list = new FacilityLoaderScanlist(FacilitySearchType.User, loader, bus);
        await list.init();
        await managerJob(list);

        repo.add(user('USRB', 47.1));
        await managerJob(list);

        expect((await list.getNext(ICAO.value('U', 'XX', '', 'USRA'), 1))?.ident).toBe('USRB');
    });
});

// #564: KLN 90B 3-15 and KLN 89 3-15..3-16: a user airport and a database airport of one ident are two waypoints, so the APT
// scan list steps from one to the other. A database airport is still one waypoint in its load and search forms (#430).
describe('a user airport and a database airport of one ident (#564)', () => {
    async function aptList(withUser: boolean) {
        clearStatic(KLNFacilityRepository, 'INSTANCE', false);
        const bus = new EventBus();
        const repo = KLNFacilityRepository.getRepository(bus, MAX_USER_WAYPOINTS);
        if (withUser) {
            repo.add(userAirport('KAAA', 47, 8));
        }
        const client = new MemoryFacilityClient([airport('KAAA', 47, 8, {icaoRegion: 'K1'}), airport('KAAB', 47.1, 8)]);
        const loader = new KLNFacilityLoader(client as unknown as ActualFacilityClient, repo);
        const list = new FacilityLoaderScanlist(FacilitySearchType.Airport, loader, bus);
        await list.init();
        await managerJob(list);
        return list;
    }
    const databaseKaaa = () => ICAO.value('A', 'K1', '', 'KAAA');
    const searchKaaa = () => ICAO.value('A', '', '', 'KAAA');
    const userKaaa = () => ICAO.value('A', 'XX', '', 'KAAA');

    it('scans forward from the database airport to the user airport and on to the next ident', async () => {
        const list = await aptList(true);
        const user = await list.getNext(databaseKaaa(), 1);
        expect([user?.ident, user?.region]).toEqual(['KAAA', 'XX']);
        expect((await list.getNext(userKaaa(), 1))?.ident).toBe('KAAB');
    });

    it('scans backward from the next ident to the user airport and on to the database airport', async () => {
        const list = await aptList(true);
        const user = await list.getNext(ICAO.value('A', '', '', 'KAAB'), -1);
        expect([user?.ident, user?.region]).toEqual(['KAAA', 'XX']);
        const database = await list.getNext(userKaaa(), -1);
        expect(database?.ident).toBe('KAAA');
        expect(database?.region).not.toBe('XX');
    });

    it('scans forward from the database airport in its search form to the user airport', async () => {
        const list = await aptList(true);
        expect((await list.getNext(searchKaaa(), 1))?.region).toBe('XX');
    });

    it('still takes the database airport in its load form and its search form as one waypoint without a user airport (#430)', async () => {
        const list = await aptList(false);
        expect((await list.getNext(databaseKaaa(), 1))?.ident).toBe('KAAB');
        expect((await list.getNext(searchKaaa(), 1))?.ident).toBe('KAAB');
    });
});

// The guide says only that a faster turn gives larger steps. At the top speed the list jumps to the first waypoint of the
// next (or, counterclockwise, the current or previous) first letter: the code's own rule (getNextFromIndex).
describe('FacilityLoaderScanlist at the top scan speed (characterization)', () => {
    const world = () => [airport('KAAA', 47, 8), airport('KAAB', 47.1, 8), airport('LAAA', 47.2, 8), airport('LBBB', 47.3, 8), airport('MAAA', 47.4, 8)];

    it('jumps clockwise to the first waypoint of the next letter', async () => {
        const list = await scanlist(FacilitySearchType.Airport, world());

        expect((await list.getNext(ICAO.value('A', '', '', 'KAAA'), MAX_SCROLL_SPEED))?.ident).toBe('LAAA');
    });

    it('jumps counterclockwise to the first waypoint of the letter', async () => {
        const list = await scanlist(FacilitySearchType.Airport, world());

        expect((await list.getNext(ICAO.value('A', '', '', 'LBBB'), -MAX_SCROLL_SPEED))?.ident).toBe('LAAA');
    });
});

// KLN 90B 2-2: the database holds VORs; the sim's VOR search finds localizers, VOTs and TACAN-only stations too, which the unit's
// database has none of. The VOR scan list is built with databaseOnly (Scanlists), and holds only the VORs (#489)
/** The localizers <prefix>000 to <prefix>0RS: more than one search returns (#489) */
function localizers(prefix: string): Facility[] {
    const ch = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    return Array.from({length: 1001}, (_, i) => vor(prefix + '0' + ch[Math.floor(i / 36)] + ch[i % 36], 47, 8, {type: VorType.ILS}));
}

describe('FacilityLoaderScanlist of the database only (#489)', () => {

    async function vorScanlist(facilities: Facility[]): Promise<FacilityLoaderScanlist> {
        const list = new FacilityLoaderScanlist(FacilitySearchType.Vor, new MemoryFacilityClient(facilities) as unknown as ScanlistFacilityClient,
            new EventBus(), true);
        await list.init();
        await managerJob(list);
        return list;
    }

    function indexIdents(list: FacilityLoaderScanlist): string[] {
        return (list as unknown as { index: IcaoValue[] }).index.map(icao => icao.ident);
    }

    it('scans over localizers, VOTs and TACANs, and keeps VORTACs, DMEs and user VORs', async () => {
        const list = await vorScanlist([
            vor('AAA', 47, 8, {type: VorType.ILS}), vor('ABA', 47, 8), vor('ABB', 47, 8, {type: VorType.VOT}),
            vor('ABC', 47, 8, {type: VorType.TACAN}), vor('ABD', 47, 8, {type: VorType.VORTAC}),
            vor('ABE', 47, 8, {type: VorType.DME}), vor('ABF', 47, 8, {type: VorType.Unknown}),
            vor('ZAA', 47, 8), vor('ZZZ', 47, 8, {type: VorType.ILS}),
        ]);
        const seen: string[] = [];
        let icao: IcaoValue | null = list.start();
        while (icao !== null) {
            seen.push(icao.ident);
            icao = await list.getNext(icao, 1);
        }

        expect(seen).toEqual(['ABA', 'ABD', 'ABE', 'ABF', 'ZAA']);
        expect(await list.getNext(ICAO.value('V', 'K1', '', 'ABA'), -1)).toBeNull(); // Not the localizer AAA before it
        expect(indexIdents(list)).toEqual(['ABA', 'ZAA']); // Neither the localizer AAA first nor ZZZ last
        expect(await list.getNext(ICAO.value('V', 'K1', '', 'ZAA'), MAX_SCROLL_SPEED)).toBeNull();
    });

    // The first VOR of a character lies beyond more localizers than one search returns. The longer prefixes are searched
    // from the first character: IAB comes before IAH
    it('finds the first VOR of a character after more localizers than one search returns', async () => {
        const list = await vorScanlist([
            vor('ABC', 47, 8), ...localizers('IA'), vor('IAH', 47, 8, {type: VorType.VORTAC}), vor('IAB', 47, 8),
        ]);

        expect(indexIdents(list)).toEqual(['ABC', 'IAB', 'IAH']); // IAH is the last VOR of the list
    });

    // The last VOR of the list lies before more localizers than one search returns
    it('finds the last VOR of the list before more localizers than one search returns', async () => {
        const list = await vorScanlist([vor('ABC', 47, 8), vor('ZA', 47, 8), ...localizers('ZZ')]);

        expect(indexIdents(list)).toEqual(['ABC', 'ZA']);
        expect(await list.getNext(ICAO.value('V', 'K1', '', 'ZA'), MAX_SCROLL_SPEED)).toBeNull();
    });

    // The fill searches a prefix whose search may have been cut by its longer prefixes, and takes the prefix as an ident
    // of its own first (#201): the localizer IA is not taken
    it('scans over a localizer whose ident is a prefix with more localizers than one search returns', async () => {
        const list = await vorScanlist([vor('ABC', 47, 8), vor('IA', 47, 8, {type: VorType.ILS}), ...localizers('IA'), vor('IAH', 47, 8)]);

        expect((await list.getNext(ICAO.value('V', 'K1', '', 'ABC'), 1))?.ident).toBe('IAH');
    });

    // The last VOR shares its ident with a localizer of another region that sorts after it (#105: equal idents sort by
    // region), and the longer idents after both are localizers
    it('finds the last VOR of the list when a localizer of its ident follows it', async () => {
        const list = await vorScanlist([
            vor('ABC', 47, 8), vor('ZZ', 47, 8, {region: 'K1'}), vor('ZZ', 47, 8, {region: 'K2', type: VorType.ILS}), ...localizers('ZZ'),
        ]);
        const index = (list as unknown as { index: IcaoValue[] }).index;

        expect(index.map(icao => `${icao.ident}/${icao.region}`)).toEqual(['ABC/K1', 'ZZ/K1']);
    });
});

/** A client whose loads of the waypoints with one ident wait to be released one by one, once the gate is closed */
class LoadGatedClient extends MemoryFacilityClient {
    public gatedIdent: string | null = null;
    public readonly searched: string[] = [];
    public readonly waiting: (() => void)[] = [];

    public override searchByIdentWithIcaoStructs(filter: FacilitySearchType, ident: string, maxItems?: number): Promise<IcaoValue[]> {
        this.searched.push(ident);
        return super.searchByIdentWithIcaoStructs(filter, ident, maxItems);
    }

    public override getFacility(type: any, icao: any): Promise<any> {
        const result = super.getFacility(type, icao);
        if (this.gatedIdent === null || (typeof icao === 'string' ? ICAO.stringV1ToValue(icao) : icao).ident !== this.gatedIdent) {
            return result;
        }
        return new Promise(resolve => this.waiting.push(() => resolve(result)));
    }

    /** Lets the oldest waiting load answer and the job behind it run up to its next wait */
    public async release(): Promise<void> {
        this.waiting.shift()!();
        for (let i = 0; i < 20; i++) {
            await Promise.resolve();
        }
    }
}

// #489: the VOR list loads the waypoints it finds, which a newer job can overtake as it can overtake a search (#117).
// The job stops then and searches no further
describe('FacilityLoaderScanlist of the database only, jobs overtaken while they load (#489)', () => {
    async function filledList(client: LoadGatedClient): Promise<FacilityLoaderScanlist> {
        const list = new FacilityLoaderScanlist(FacilitySearchType.Vor, client as unknown as ScanlistFacilityClient, new EventBus(), true);
        await list.init();
        await managerJob(list);
        return list;
    }

    // A sync to an ICAO that is not cached throws the cache away. With the loads of AAB held, the job waits in the half
    // towards the beginning, which searches AAB first. With the loads of AAC held, it waits in the half towards the end:
    // the half towards the beginning searches only idents before AAC. With the loads of IA held, it waits in the half
    // towards the end, where the search of IA may have been cut and the localizer IA is taken as an ident of its own
    it.each([['the beginning', 'AAB'], ['the end', 'AAC'], ['the end, at a search that may have been cut', 'IA']])(
        'a job that waits for a load in the half towards %s stops when a newer job has started', async (_half, gated) => {
            const client = new LoadGatedClient([
                vor('AAA', 47, 8), vor('AAB', 47, 8), vor('AAC', 47, 8), vor('AAD', 47, 8), vor('IA', 47, 8, {type: VorType.ILS}), ...localizers('IA'),
            ]);
            const list = await filledList(client);
            client.gatedIdent = gated;

            list.sync(ICAO.value('V', 'K9', '', 'AAB'));
            await vi.waitFor(() => expect(client.waiting).toHaveLength(1)); // The first job waits for its load
            list.sync(ICAO.value('V', 'K8', '', 'AAB'));
            await vi.waitFor(() => expect(client.waiting).toHaveLength(2)); // The second job waits for its load
            const searchedByBoth = client.searched.length;

            await client.release(); // The load of the first job

            expect(client.searched).toHaveLength(searchedByBoth); // The first job searched no further
            expect(client.waiting).toHaveLength(1);
        });
});

// #489: each build of the VOR list's index loads waypoints. A build that a newer one overtook stops at its next search,
// so that a burst of waypoint changes (the user waypoints restored one by one at the start) does not run every build
// to its end. The builds of the other lists still run to their end (#416, held by the tests of overlapping builds)
describe('FacilityLoaderScanlist of the database only, builds overtaken (#489)', () => {
    it('a build that a newer one overtook searches no further', async () => {
        const client = new GatedClient([vor('ABC', 47, 8), vor('KAA', 47, 8)]);
        const bus = new EventBus();
        const list = new FacilityLoaderScanlist(FacilitySearchType.Vor, client as unknown as ScanlistFacilityClient, bus, true);
        await list.init();
        await managerJob(list);
        const sync = () => bus.getPublisher<any>().pub(KLNFacilityRepository.SYNC_TOPIC, {}, false, false);
        client.gateClosed = true;
        client.searched.length = 0;

        sync();
        expect(client.searched[0]).toBe('0'); // Precondition: the first build waits for its first index search
        sync();
        const searchedByBoth = client.searched.length;

        await client.release(); // The first build's search answers

        expect(client.searched).toHaveLength(searchedByBoth);

        client.gateClosed = false;
        while (client.waiting.length > 0) {
            await client.release();
        }
        expect(list.start()?.ident).toBe('ABC'); // The newest build makes the index
    });
});

// KLN 90B 3-21 and 3-50: the INT pages hold the named intersections. The KLN 89 trainer shows none of the coded approach fixes
// (CF12, MA12, D104U: terminal fixes whose ident has a digit) on the INT page (checks of 2026-11-26 and 2026-11-28), but
// the sim's search returns them. The scan list judges from the raw answer whether the sim cut it, and hides them after
describe('FacilityLoaderScanlist, coded terminal intersections (#542)', () => {
    const CH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

    /**
     * Refills the cache towards the beginning from the end of the list: a sync to an ident that is not cached throws the
     * cache away. The list is small, so the fill of the build holds it all, and a scan back would search nothing
     */
    async function refillFrom(list: FacilityLoaderScanlist, ident: string): Promise<void> {
        list.sync(ICAO.value('W', 'K1', '', ident));
        await managerJob(list);
    }

    it('scans across a run of coded terminal intersections longer than one search between two visible ones (#542)', async () => {
        const facilities: Facility[] = [intersection('FC', 47, 8), intersection('FE', 47.2, 8)];
        for (let i = 0; i < 700; i++) {
            // FD000 to FD0JG: more than one search of the cache returns
            facilities.push(intersection('FD' + CH[Math.floor(i / 1296)] + CH[Math.floor(i / 36) % 36] + CH[i % 36], 47.1 + i * 0.0001, 8, {airport: 'KPRC'}));
        }
        const list = await scanlist(FacilitySearchType.Intersection, facilities);

        const next = await step(list, ICAO.value('W', 'K1', '', 'FC'), 1);
        expect(next?.ident).toBe('FE');
        const back = await step(list, ICAO.value('W', 'K1', '', 'FE'), -1);
        expect(back?.ident).toBe('FC');
    });

    // Review of #542: the sim's answer is cut before the coded ones are hidden, so a short visible part says nothing about
    // whether the prefix is complete
    it('scans to a visible intersection behind a run of coded terminal ones longer than one search in the same prefix (#542)', async () => {
        const facilities: Facility[] = [
            intersection('FC', 47, 8), intersection('FD0', 47.05, 9, {airport: 'KPRC'}), intersection('FDZZZ', 47.15, 9), intersection('FE', 47.2, 8),
        ];
        for (let i = 0; i < 700; i++) {
            // FD000 to FD0JG
            facilities.push(intersection('FD' + CH[Math.floor(i / 1296)] + CH[Math.floor(i / 36) % 36] + CH[i % 36], 47.1 + i * 0.0001, 8, {airport: 'KPRC'}));
        }
        const list = await scanlist(FacilitySearchType.Intersection, facilities);

        expect(await scanToEnd(list, ICAO.value('W', 'K1', '', 'FC'), 1, 10)).toEqual(['FC', 'FDZZZ', 'FE']);
        await refillFrom(list, 'FF');
        expect(await scanToEnd(list, ICAO.value('W', 'K1', '', 'FE'), -1, 10)).toEqual(['FE', 'FDZZZ', 'FC']);
    });

    it('starts the index of a character at its first visible intersection behind more coded terminal ones than one index search returns (#542)', async () => {
        const facilities: Facility[] = [intersection('AAAAA', 47, 8), intersection('FDZZZ', 47.2, 9)];
        for (let i = 0; i < 1100; i++) {
            // FD000 to FD0UJ
            facilities.push(intersection('FD' + CH[Math.floor(i / 1296)] + CH[Math.floor(i / 36) % 36] + CH[i % 36], 47.1 + i * 0.0001, 8, {airport: 'KPRC'}));
        }
        const list = await scanlist(FacilitySearchType.Intersection, facilities);

        // The top-speed jump goes to the first waypoint of the next character in the index
        expect((await list.getNext(ICAO.value('W', 'K1', '', 'AAAAA'), MAX_SCROLL_SPEED))?.ident).toBe('FDZZZ');
    });

    it('starts the index of a character at its first visible intersection when coded terminal ones come first (#542)', async () => {
        const list = await scanlist(FacilitySearchType.Intersection, [
            intersection('AA1', 47, 8, {airport: 'KPRC'}), intersection('AA2', 47, 8, {airport: 'KPRC'}),
            intersection('AAB', 47.1, 8), intersection('AAC', 47.2, 8),
            intersection('ZZZ', 47.3, 8), intersection('ZZZ9', 47.4, 8, {airport: 'KPRC'}),
        ]);

        expect(list.start()?.ident).toBe('AAB');
        // The top-speed jumps go to the entries of the index: the first of Z, and no last entry after it (ZZZ9 is hidden)
        expect((await list.getNext(ICAO.value('W', 'K1', '', 'AAB'), MAX_SCROLL_SPEED))?.ident).toBe('ZZZ');
        expect(await list.getNext(ICAO.value('W', 'K1', '', 'ZZZ'), MAX_SCROLL_SPEED)).toBeNull();
    });

    // The last entry of the index: the search of Z is cut at 1000 by the coded ZC fixes, of which it shows only ZB. The
    // shown part is short, but the raw answer was full, so the longer prefixes are searched and ZZZZZ is found
    it('ends the index at the last visible intersection behind more coded terminal ones than one index search returns (#542)', async () => {
        const facilities: Facility[] = [intersection('AAAAA', 47, 8), intersection('ZB', 47.05, 9), intersection('ZZZZZ', 47.3, 9)];
        for (let i = 0; i < 1100; i++) {
            // ZC000 to ZC0UJ
            facilities.push(intersection('ZC' + CH[Math.floor(i / 1296)] + CH[Math.floor(i / 36) % 36] + CH[i % 36], 47.1 + i * 0.0001, 8, {airport: 'KPRC'}));
        }
        const list = await scanlist(FacilitySearchType.Intersection, facilities);

        // The top-speed jump from the first entry of Z goes to the last entry of the index
        expect((await list.getNext(ICAO.value('W', 'K1', '', 'ZB'), MAX_SCROLL_SPEED))?.ident).toBe('ZZZZZ');
    });

    // #105: the index holds the first waypoint of an ident in list order; the coded terminal CF12 (region K0) sorts first
    it('starts the index at the visible one of an ident a coded terminal intersection shares (#105, #542)', async () => {
        const list = await scanlist(FacilitySearchType.Intersection, [
            intersection('CF12', 47, 8), intersection('CF12', 47.1, 8, {region: 'K0', airport: 'KPRC'}),
        ]);

        expect([list.start()?.ident, list.start()?.region, list.start()?.airport]).toEqual(['CF12', 'K1', '']);
    });

    it('never shows a coded terminal intersection while scanning (#542)', async () => {
        const list = await scanlist(FacilitySearchType.Intersection, [
            intersection('CF10', 47, 8), intersection('CF12', 47.1, 8, {airport: 'KPRC'}), intersection('CF13', 47.2, 8),
            intersection('CF14', 47.3, 8, {airport: 'KPRC'}), intersection('CF15', 47.4, 8),
        ]);

        expect(await scanToEnd(list, ICAO.value('W', 'K1', '', 'CF10'), 1, 10)).toEqual(['CF10', 'CF13', 'CF15']);
        await refillFrom(list, 'CF16');
        expect(await scanToEnd(list, ICAO.value('W', 'K1', '', 'CF15'), -1, 10)).toEqual(['CF15', 'CF13', 'CF10']);
    });
});

// The KLN 89's waypoint pages step within the idents that start with what the pilot typed (KLN 89 3-23): the step ends
// at the border of the prefix's group
describe('FacilityLoaderScanlist within a prefix', () => {
    const groups = () => [intersection('BADAN', 47, 8), intersection('BURNT', 47.1, 8), intersection('BV1', 47.2, 8), intersection('CANNE', 47.3, 8)];
    const at = (ident: string) => ICAO.value('W', 'K1', '', ident);

    it('steps to the next ident of the prefix and stops at both borders of its group', async () => {
        const list = await scanlist(FacilitySearchType.Intersection, groups());

        expect((await list.getNextWithPrefix(at('BADAN'), 1, 'B'))?.ident).toBe('BURNT');
        expect((await list.getNextWithPrefix(at('BURNT'), 1, 'B'))?.ident).toBe('BV1');
        expect((await list.getNextWithPrefix(at('BV1'), -1, 'B'))?.ident).toBe('BURNT');
        // CANNE follows, but it does not start with B
        expect(await list.getNextWithPrefix(at('BV1'), 1, 'B')).toBeNull();
        expect(await list.getNextWithPrefix(at('BADAN'), -1, 'B')).toBeNull();
    });

    it('stops in both directions in a group of one', async () => {
        const list = await scanlist(FacilitySearchType.Intersection, groups());

        expect(await list.getNextWithPrefix(at('BURNT'), 1, 'BU')).toBeNull();
        expect(await list.getNextWithPrefix(at('BURNT'), -1, 'BU')).toBeNull();
    });

    it('lands on the first or last entry of the group from an ident that is not in the list', async () => {
        const list = await scanlist(FacilitySearchType.Intersection, groups());

        expect((await list.getNextWithPrefix(at('BZZ'), -1, 'B'))?.ident).toBe('BV1');
        expect(await list.getNextWithPrefix(at('BZZ'), 1, 'B')).toBeNull();
        expect((await list.getNextWithPrefix(at('B'), 1, 'B'))?.ident).toBe('BADAN');
    });

    // The neighbors outside the group hold the prefix after their first character: only an ident that starts with it
    // belongs to the group
    it('stops at a neighbor that holds the prefix later in its ident', async () => {
        const list = await scanlist(FacilitySearchType.Intersection, [
            intersection('ABU', 47, 8), intersection('BUNNY', 47.1, 8), intersection('BURNT', 47.2, 8), intersection('CBU', 47.3, 8),
        ]);

        expect((await list.getNextWithPrefix(at('BUNNY'), 1, 'BU'))?.ident).toBe('BURNT');
        expect(await list.getNextWithPrefix(at('BURNT'), 1, 'BU')).toBeNull();
        expect(await list.getNextWithPrefix(at('BUNNY'), -1, 'BU')).toBeNull();
    });

    it('steps as getNext with the empty prefix', async () => {
        const list = await scanlist(FacilitySearchType.Intersection, groups());

        for (const ident of ['BADAN', 'BURNT', 'BV1', 'CANNE']) {
            for (const direction of [-1, 1] as const) {
                expect((await list.getNextWithPrefix(at(ident), direction, ''))?.ident).toBe((await list.getNext(at(ident), direction))?.ident);
            }
        }
        expect((await list.getNextWithPrefix(at('BV1'), 1, ''))?.ident).toBe('CANNE');
        expect(await list.getNextWithPrefix(at('CANNE'), 1, '')).toBeNull();
    });
});

// The KLN 89 builds the VOR, NDB and INT lists only, until its sessions 5 and 6 add the other two
describe('Scanlists with a choice of types', () => {
    const facilities = () => [vor('KLO', 47.457, 8.5455), ndb('AIG', 45.1, -89.1), intersection('BADAN', 47, 8), airport('KAAA', 47, 8)];

    it('builds every list without a choice, the user waypoints included', async () => {
        const userWaypoint = {
            icao: '', icaoStruct: ICAO.value('U', 'XX', '', 'USRA'), name: '', lat: 47, lon: 8, region: 'XX', city: '',
            isTemporary: false, userFacilityType: UserFacilityType.LAT_LONG,
        } as unknown as Facility;
        const lists = new Scanlists(new MemoryFacilityClient([...facilities(), userWaypoint]) as unknown as ScanlistFacilityClient, new EventBus());

        expect((await lists.aptScanlist.init())?.ident).toBe('KAAA');
        expect((await lists.vorScanlist.init())?.ident).toBe('KLO');
        expect((await lists.ndbScanlist.init())?.ident).toBe('AIG');
        expect((await lists.intScanlist.init())?.ident).toBe('BADAN');
        expect((await lists.supScanlist.init())?.ident).toBe('USRA');
    });

    it('leaves a list it does not build empty, and never searches its type', async () => {
        const client = new MemoryFacilityClient(facilities());
        const search = vi.spyOn(client, 'searchByIdentWithIcaoStructs');
        const bus = new EventBus();
        const lists = new Scanlists(client as unknown as ScanlistFacilityClient, bus, ['vor']);

        expect((await lists.vorScanlist.init())?.ident).toBe('KLO');
        expect(await lists.ndbScanlist.init()).toBeNull();
        expect(await lists.aptScanlist.init()).toBeNull();
        // A change of the user waypoints rebuilds only the lists that are built; a rebuild starts its first search at once
        const before = search.mock.calls.length;
        bus.getPublisher<any>().pub(KLNFacilityRepository.SYNC_TOPIC, undefined);
        expect(search.mock.calls.length).toBeGreaterThan(before);
        await lists.vorScanlist.init();

        expect(lists.ndbScanlist.isEmpty()).toBe(true);
        expect(lists.ndbScanlist.start()).toBeNull();
        expect(await lists.ndbScanlist.getNext(ICAO.value('N', 'K1', '', 'AIG'), 1)).toBeNull();
        expect(await lists.ndbScanlist.getNextWithPrefix(ICAO.value('N', 'K1', '', 'AIG'), 1, '')).toBeNull();
        const filters = new Set(search.mock.calls.map(call => call[0]));
        expect([...filters]).toEqual([FacilitySearchType.Vor]);
    });
});
