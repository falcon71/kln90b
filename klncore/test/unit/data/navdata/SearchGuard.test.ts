import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {EventBus, FacilitySearchType, NearestSearchResults} from '@microsoft/msfs-sdk';
import {ActualFacilityClient, KLNFacilityLoader} from '../../../../src/data/navdata/KLNFacilityLoader';
import {KLNFacilityRepository} from '../../../../src/data/navdata/KLNFacilityRepository';
import {isUsablePosition} from '../../../../src/data/navdata/SearchGuard';
import {MemoryFacilityClient} from '../../../../testing/navdata/MemoryFacilityClient';
import {airport, intersection, ndb, vor} from '../../../../testing/navdata/builders';
import {spyOnSearches} from '../../../../testing/navdata/searchSpy';
import {clearStatic} from '../../../../testing/sim/staticCaches';

/*
 * #708: the sim's main thread loops forever in a nearest search with a NaN position, and the whole sim freezes (seen in the sim, 2026-12-30:
 * the VOR search with NaN, 0.5 s after the same search with a good position was answered). So no search may reach the sim with one.
 */

const RADIUS_M = 370400;
const TYPES: [string, FacilitySearchType][] = [
    ['airport', FacilitySearchType.Airport], ['VOR', FacilitySearchType.Vor], ['NDB', FacilitySearchType.Ndb],
    ['intersection', FacilitySearchType.Intersection], ['airspace', FacilitySearchType.Boundary],
];
/** lat, lon, radius, maximum of a search the sim must not see */
const INVALID: [string, unknown[]][] = [
    ['a NaN position', [NaN, NaN, RADIUS_M, 9]],
    ['a NaN latitude', [NaN, 8, RADIUS_M, 9]],
    ['a NaN longitude', [47, NaN, RADIUS_M, 9]],
    ['an undefined position', [undefined, undefined, RADIUS_M, 9]],
    ['a null position', [null, null, RADIUS_M, 9]],
    ['an infinite longitude', [47, -Infinity, RADIUS_M, 9]],
    ['a longitude of -1e300, which adding 360 does not change', [47, -1e300, RADIUS_M, 9]],
    ['a latitude beyond the pole', [91, 8, RADIUS_M, 9]],
    ['a NaN radius', [47, 8, NaN, 9]],
    ['a negative radius', [47, 8, -1, 9]],
    ['a NaN maximum', [47, 8, RADIUS_M, NaN]],
];

type AnySession = { searchNearest(...args: unknown[]): Promise<NearestSearchResults<unknown, unknown>> };

beforeEach(() => {
    clearStatic(KLNFacilityRepository, 'INSTANCE', false);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
    vi.restoreAllMocks();
});

describe.each(TYPES)('the nearest %s search (#708)', (_name, type) => {
    async function start() {
        const spy = spyOnSearches();
        const client = new MemoryFacilityClient([airport('KAAA', 47, 8), vor('AAA', 47, 8), ndb('BBB', 47, 8), intersection('CCCCC', 47, 8)]);
        const loader = new KLNFacilityLoader(client as unknown as ActualFacilityClient, KLNFacilityRepository.getRepository(new EventBus(), 250));
        return {spy, session: await loader.startNearestSearchSessionWithIcaoStructs(type as FacilitySearchType.Airport) as unknown as AnySession};
    }

    it.each(INVALID)('with %s never reaches the sim and finds nothing', async (_what, args) => {
        const {spy, session} = await start();

        const result = await session.searchNearest(...args);

        expect(spy.count).toBe(0);
        expect(result.added).toEqual([]);
        expect(result.removed).toEqual([]);
    });

    it('with a good position reaches the sim, also right after an invalid one, which leaves the results of the session alone', async () => {
        const {spy, session} = await start();
        const first = await session.searchNearest(47, 8, RADIUS_M, 9);
        expect(first.added.length).toBe(type === FacilitySearchType.Boundary ? 0 : 1);

        await session.searchNearest(NaN, NaN, RADIUS_M, 9);
        const again = await session.searchNearest(47, 8, RADIUS_M, 9);

        expect(spy.count).toBe(2);
        expect(again.added).toEqual([]);
        expect(again.removed).toEqual([]);
    });
});

it('an invalid search leaves the results of the unit\'s own waypoints alone too (#708)', async () => {
    const repo = KLNFacilityRepository.getRepository(new EventBus(), 250);
    repo.add(vor('USR', 47, 8, {region: 'XX'}));
    const loader = new KLNFacilityLoader(new MemoryFacilityClient([]) as unknown as ActualFacilityClient, repo);
    const session = await loader.startNearestSearchSessionWithIcaoStructs(FacilitySearchType.Vor) as unknown as AnySession;
    expect((await session.searchNearest(47, 8, RADIUS_M, 9)).added.length).toBe(1);

    const invalid = await session.searchNearest(NaN, NaN, RADIUS_M, 9);
    const again = await session.searchNearest(47, 8, RADIUS_M, 9);

    expect(invalid.removed).toEqual([]);
    expect(again.added).toEqual([]);
});

describe('isUsablePosition', () => {
    it.each([[0, 0], [90, 180], [-90, -180], [47.5, 190], [28.6, -80.7]])('takes %d, %d', (lat, lon) => {
        expect(isUsablePosition(lat, lon)).toBe(true);
    });

    it.each([[90.001, 0], [-90.001, 0], [0, 360.001], [0, -360.001], [NaN, 0], [0, NaN], ['47', 8], [47, null], [undefined, 8]])('refuses %s, %s', (lat, lon) => {
        expect(isUsablePosition(lat, lon)).toBe(false);
    });
});
