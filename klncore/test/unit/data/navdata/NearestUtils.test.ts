import {beforeEach, describe, expect, it, vi} from 'vitest';
import {BitFlags, BoundaryType, EventBus, FacilitySearchType, FacilityType, VorClass, VorType} from '@microsoft/msfs-sdk';
import {ActualFacilityClient, KLNFacilityLoader} from '../../../../src/data/navdata/KLNFacilityLoader';
import {KLNFacilityRepository} from '../../../../src/data/navdata/KLNFacilityRepository';
import {NearestUtils} from '../../../../src/data/navdata/NearestUtils';
import {MemoryFacilityClient} from '../../../../testing/navdata/MemoryFacilityClient';
import {vor} from '../../../../testing/navdata/builders';
import {airspace, circularAirspace} from '../../../../testing/navdata/airspaces';
import {startFakeClock} from '../../../../testing/sim/clock';
import {clearStatic} from '../../../../testing/sim/staticCaches';
const MAX_USER_WAYPOINTS = 250;

beforeEach(() => clearStatic(KLNFacilityRepository, 'INSTANCE', false));

/** Lets every promise chain that can run without a timer or the gate run to its end */
async function flush(): Promise<void> {
    for (let i = 0; i < 50; i++) await Promise.resolve();
}

// KLN 90B 3-8, 3-32: NAV 2 shows the nearest low or high altitude VOR. The session merges the nearest database VOR with the
// nearest repository VOR that its masks take (#128). That is a VOR of low altitude class and VOR type in region XX here;
// no loader creates one, because a real user VOR has the class Unknown and never reaches NAV 2. The answer is the nearer
// of the two, not the one the session reported last (code contract, characterization, #204)
describe('NearestUtils.getNearestLowHighVor, the nearer of a database and a repository VOR (characterization, #204)', () => {
    async function setup(dbvLat: number) {
        const repo = KLNFacilityRepository.getRepository(new EventBus(), MAX_USER_WAYPOINTS);
        const loader = new KLNFacilityLoader(new MemoryFacilityClient([vor('DBV', dbvLat, 8.0)]) as unknown as ActualFacilityClient, repo);
        const utils = new NearestUtils(loader);
        await utils.init();
        return {repo, utils};
    }

    // QQV is 0.2 degrees (12 NM) north of the aircraft at 47.0 N 8.0 E
    const qqv = () => vor('QQV', 47.2, 8.0, {region: 'XX', vorClass: VorClass.LowAlt, type: VorType.VOR});

    it('answers a nearer database VOR over a repository VOR added later', async () => {
        const {repo, utils} = await setup(47.1);
        expect((await utils.getNearestLowHighVor(47.0, 8.0))?.icaoStruct.ident).toBe('DBV'); // precondition
        repo.add(qqv());

        expect((await utils.getNearestLowHighVor(47.0, 8.0))?.icaoStruct.ident).toBe('DBV');
    });

    // The sibling of the test above: the same steps, the repository VOR the nearer one
    it('answers a nearer repository VOR over a database VOR found earlier', async () => {
        const {repo, utils} = await setup(47.3);
        expect((await utils.getNearestLowHighVor(47.0, 8.0))?.icaoStruct.ident).toBe('DBV'); // precondition
        repo.add(qqv());

        expect((await utils.getNearestLowHighVor(47.0, 8.0))?.icaoStruct.ident).toBe('QQV');
    });
});

describe('NearestUtils without VOR searches', () => {
    async function setup() {
        const repo = KLNFacilityRepository.getRepository(new EventBus(), MAX_USER_WAYPOINTS);
        const client = new MemoryFacilityClient([vor('DBV', 47.1, 8.0)]);
        const opened: unknown[] = [];
        const start = client.startNearestSearchSessionWithIcaoStructs.bind(client);
        client.startNearestSearchSessionWithIcaoStructs = ((type: unknown) => {
            opened.push(type);
            return start(type as never);
        }) as typeof client.startNearestSearchSessionWithIcaoStructs;
        const loader = new KLNFacilityLoader(client as unknown as ActualFacilityClient, repo);
        return {loader, opened};
    }

    it('opens no VOR session without VOR searches', async () => {
        const {loader, opened} = await setup();
        const utils = new NearestUtils(loader, {vorSearches: false});
        await utils.init();

        expect(opened).toEqual([FacilitySearchType.Boundary]);
        //A Promise-returning call rejects, never throws at the call
        let vor: Promise<unknown> | undefined;
        let lowHighVor: Promise<unknown> | undefined;
        expect(() => vor = utils.getNearestVor(47, 8)).not.toThrow();
        expect(() => lowHighVor = utils.getNearestLowHighVor(47, 8)).not.toThrow();
        await expect(vor).rejects.toThrow('NearestUtils: VOR searches are off');
        await expect(lowHighVor).rejects.toThrow('NearestUtils: VOR searches are off');
    });

    it('opens both VOR sessions by default', async () => {
        const {loader, opened} = await setup();
        await new NearestUtils(loader).init();

        expect(opened).toEqual([FacilitySearchType.Vor, FacilitySearchType.Vor, FacilitySearchType.Boundary]);
    });
});

// Code contract (characterization, #206): the nearest VOR session reports only what was added to and removed from its
// result, so the answers of getNearestVor are built from the diffs in the order the searches were made. Concurrent
// calls (two pages computing a reference, the Center waypoints of CTR 1) must not apply their diffs out of order.
describe('NearestUtils.getNearestVor with concurrent calls (characterization, #206)', () => {
    // QQV is a user VOR 6 NM north of the first position, DBV a database VOR 600 NM away
    const qqv = () => vor('QQV', 47.1, 8.0, {region: 'XX', vorClass: VorClass.Unknown, type: VorType.Unknown});

    async function setup() {
        const repo = KLNFacilityRepository.getRepository(new EventBus(), MAX_USER_WAYPOINTS);
        const loader = new KLNFacilityLoader(new MemoryFacilityClient([vor('DBV', 57.0, 8.0)]) as unknown as ActualFacilityClient, repo);

        // The load of QQV is read at once, but its answer waits for the gate: the sim database answers when it likes
        let openGate = () => {};
        const gate = new Promise<void>(resolve => openGate = resolve);
        const tryGetFacility = loader.tryGetFacility.bind(loader);
        loader.tryGetFacility = (async (type: FacilityType, icao: any) => {
            const facility = await tryGetFacility(type, icao);
            if (icao.ident === 'QQV') await gate;
            return facility;
        }) as typeof loader.tryGetFacility;

        const utils = new NearestUtils(loader);
        await utils.init();
        return {repo, loader, utils, openGate};
    }

    it('answers each call with the nearest VOR of its position and keeps no VOR that was removed meanwhile', async () => {
        const {repo, utils, openGate} = await setup();
        repo.add(qqv());

        const first = utils.getNearestVor(47.0, 8.0); // finds QQV, whose load waits for the gate
        await flush(); // the first search reaches the load of QQV
        repo.remove(qqv().icaoStruct); // the user deletes QQV
        const second = utils.getNearestVor(47.0, 8.0); // the session reports QQV as removed
        await flush(); // the second search is done, or queued behind the first
        openGate();

        expect((await first)?.icaoStruct.ident).toBe('QQV'); // it was there when the first search ran
        expect((await second)?.icaoStruct.ident).toBe('DBV');
        // QQV is gone for good: a later search must not bring it back from the results the calls left behind
        expect((await utils.getNearestVor(47.0, 8.0))?.icaoStruct.ident).toBe('DBV');
    });

    // The database can fail to load a VOR its search found (KLNFacilityLoader answers null for it): the others still count
    it('skips a VOR that cannot be loaded', async () => {
        const {utils, repo, loader, openGate} = await setup();
        openGate();
        repo.add(qqv());
        const tryGetFacility = loader.tryGetFacility.bind(loader);
        loader.tryGetFacility = (async (type: FacilityType, icao: any) => icao.ident === 'QQV' ? null : tryGetFacility(type, icao)) as typeof loader.tryGetFacility;

        expect((await utils.getNearestVor(47.0, 8.0))?.icaoStruct.ident).toBe('DBV');
    });

    // A search that rejects (the sim's facility database failed) rejects its caller, but it must not stop the searches
    // queued behind it
    it('rejects the call of a failed search and answers the next call', async () => {
        const {utils, openGate} = await setup();
        openGate();
        const session = (utils as any).vorSession;
        const searchNearest = session.searchNearest.bind(session);
        let failures = 0;
        session.searchNearest = (...args: unknown[]) => failures++ === 0 ? Promise.reject(new Error('nearest search failed')) : searchNearest(...args);

        await expect(utils.getNearestVor(47.0, 8.0)).rejects.toThrow('nearest search failed');
        expect((await utils.getNearestVor(47.0, 8.0))?.icaoStruct.ident).toBe('DBV');
    });
});

// The search returns every airspace whose bounding box meets the point, and getAirspacesAt keeps those whose shape holds it
describe('NearestUtils.getAirspacesAt tests the shape, not the bounding box', () => {
    // An L: the box is 46 to 48 N, 7 to 9 E, the upper right quarter is not part of it
    const L_SHAPE: [number, number][] = [[46, 7], [48, 7], [48, 8], [47, 8], [47, 9], [46, 9]];
    const FLAGS = BitFlags.union(BitFlags.createFlag(BoundaryType.ClassB), BitFlags.createFlag(BoundaryType.Center));

    async function search(lat: number, lon: number): Promise<string[]> {
        startFakeClock(); //The boundaries are built in a queue on requestAnimationFrame
        const repo = KLNFacilityRepository.getRepository(new EventBus(), MAX_USER_WAYPOINTS);
        const client = new MemoryFacilityClient([], [
            airspace('L', BoundaryType.ClassB, L_SHAPE),
            circularAirspace('ROUND', BoundaryType.Center, [47, 8], 20),
        ]);
        const utils = new NearestUtils(new KLNFacilityLoader(client as unknown as ActualFacilityClient, repo));
        await utils.init();
        const found = utils.getAirspacesAt(lat, lon, 10, FLAGS);
        await vi.advanceTimersByTimeAsync(2000);
        return (await found).map(a => a.facility.name).sort();
    }

    it('returns the airspaces that hold the point', async () => {
        expect(await search(46.5, 8.5)).toEqual(['L']); // in the lower arm of the L, 30 NM from the circle's center
        expect(await search(47.0, 8.0)).toEqual(['L', 'ROUND']); // inside both
    });

    it('leaves out an L-shaped airspace whose box holds the point but whose shape does not', async () => {
        expect(await search(47.5, 8.5)).toEqual([]); // in the box of the L, in the notch, and 36 NM from the circle's center
    });

    it('leaves out a circular airspace whose box holds the point but whose circle does not', async () => {
        // The circle of 20 NM around 47 N 8 E has the box 46.67 to 47.33 N, 7.51 to 8.49 E. The point is in the corner of
        // that box, 25 NM from the center, and in the arm of the L
        expect(await search(46.7, 8.45)).toEqual(['L']);
    });
});
