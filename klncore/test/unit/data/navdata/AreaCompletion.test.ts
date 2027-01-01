import {describe, expect, it, vi} from 'vitest';
import {BitFlags, BoundaryFacility, BoundaryType, FacilityClient, FacilitySearchType, GeoPoint, LodBoundary} from '@microsoft/msfs-sdk';
import {AREA_SEARCH_CAP, AreaCompletion, AreaUser, boxCenter, CompletedArea, MAX_AREA_RADIUS_NM, STEP_RADIUS_NM} from '../../../../src/data/navdata/AreaCompletion';
import {AreaWithBoundaries, groupAreasWithBoundaries} from '../../../../src/data/navdata/AirspaceAreas';
import {SUA_SECTOR_KEY} from '../../../../src/data/navdata/SuaRules';
import {airspace, AirspaceOptions} from '../../../../testing/navdata/airspaces';
import {MemoryFacilityClient} from '../../../../testing/navdata/MemoryFacilityClient';
import {distanceNm} from '../../../../testing/navdata/geometry';
import {startFakeClock} from '../../../../testing/sim/clock';

// #573, #699: a Class B, C, TMA or CTA is one area of many sectors (KLN 90B 3-40, KLN 89 3-44), of which a circle around
// the aircraft holds only the near ones. AreaCompletion searches the rest for everyone who needs it. The sectors are invented
const NM_LAT = 1 / 60;
const NM_LON = 1 / (60 * Math.cos(47 * Math.PI / 180));
const CLASS_B = BitFlags.createFlag(BoundaryType.ClassB);

const box = (south: number, north: number, west: number, east: number): [number, number][] => [[north, west], [north, east], [south, east], [south, west]];

interface ChainOptions extends AirspaceOptions {
    /** Default Class B */
    type?: BoundaryType;
    /** Default 47 */
    lat?: number;
}

/** A sector of 1 NM by 1 NM for each offset in NM north of 47 N 8 E, its center there */
const chain = (name: string, offsetsNm: number[], o: ChainOptions = {}): BoundaryFacility[] => offsetsNm.map(offset => {
    const lat = (o.lat ?? 47) + offset * NM_LAT;
    return airspace(name, o.type ?? BoundaryType.ClassB, box(lat - NM_LAT / 2, lat + NM_LAT / 2, 8 - NM_LON / 2, 8 + NM_LON / 2), o);
});

/** Four sectors with gaps of 8 NM: each joins the next one (SECTOR_JOIN_DISTANCE_NM), and no other */
const alphaChain = () => chain('ALPHA', [0, 9, 18, 27]);

/** The areas of the boundaries, as a user finds them in an answer of its own */
const wanted = (...facilities: BoundaryFacility[]): AreaWithBoundaries[] =>
    groupAreasWithBoundaries(facilities.map(f => new LodBoundary(f)), SUA_SECTOR_KEY);

const sectorIds = (completed: CompletedArea) => completed.area.sectors.map(s => s.facility.id).sort((a, b) => a - b);
const ids = (facilities: BoundaryFacility[]) => facilities.map(f => f.id);

/** A user that asks again for the same areas at every progress, as the interface demands */
class TestUser implements AreaUser {
    public active = true;
    public results: CompletedArea[] = [];
    public progress = 0;
    public onProgress: () => void | Promise<void> = () => undefined;
    private areas: AreaWithBoundaries[] = [];

    constructor(private readonly completion: AreaCompletion, public readonly priority: number) {
    }

    public want(areas: AreaWithBoundaries[]): CompletedArea[] {
        this.areas = areas;
        this.results = this.completion.request(this, areas);
        return this.results;
    }

    public isActive(): boolean {
        return this.active;
    }

    public onAreaProgress(): void | Promise<void> {
        this.progress++;
        this.want(this.areas);
        return this.onProgress();
    }
}

interface SetupOptions {
    searchDelayMs?: number;
    /** The attempts of the searches, counted from 1, that the sim refuses */
    refused?: number[];
}

async function setup(airspaces: BoundaryFacility[], o: SetupOptions = {}) {
    startFakeClock(); //The boundaries are built in a queue on requestAnimationFrame
    const client = new MemoryFacilityClient([], airspaces, o.searchDelayMs ?? 0);
    let attempts = 0;
    const refusing = {
        startNearestSearchSessionWithIcaoStructs: async (type: FacilitySearchType) => {
            const session = await client.startNearestSearchSessionWithIcaoStructs(type);
            const search = session.searchNearest.bind(session);
            session.searchNearest = (...args: unknown[]) =>
                o.refused?.includes(++attempts) ? Promise.reject(new Error('the sim refused the search')) : search(...args);
            return session;
        },
    };
    const completion = new AreaCompletion(refusing as unknown as FacilityClient);
    await completion.init();
    /** The errors of the promises the ticks returned, as the tick controller reports them */
    const errors: unknown[] = [];
    return {
        completion, client, errors,
        user: (priority = 1) => new TestUser(completion, priority),
        /** Ticks once a second, as the calculation tick does */
        async run(seconds: number) {
            for (let i = 0; i < seconds; i++) {
                completion.tick()?.catch(e => errors.push(e));
                await vi.advanceTimersByTimeAsync(1000);
            }
        },
        searches: () => client.boundarySearches,
        /** The radii of the searches in NM, to 0.1 */
        radii: (from = 0) => client.boundarySearches.slice(from).map(s => Math.round(s.radiusNm * 10) / 10),
        /** How far north of 47 N the searches were centered, in whole NM */
        centers: (from = 0) => client.boundarySearches.slice(from).map(s => Math.round((s.lat - 47) * 60)),
    };
}

describe('the rest of an area (KLN 90B 3-40, KLN 89 3-44, #573, #699)', () => {
    it('returns an area with every sector of a chain the request does not hold', async () => {
        const alpha = alphaChain();
        // A copy of the first sector with a shorter name, which the request does not hold: it would rename the area
        const shorter = chain('ALF', [0]);
        const t = await setup([...alpha, ...shorter]);
        const user = t.user();
        const request = wanted(alpha[0]);

        const [before] = user.want(request);
        expect(sectorIds(before)).toEqual([alpha[0].id]);
        expect(before.isWhole).toBe(false);

        await t.run(20);

        const [after] = user.want(request);
        expect(sectorIds(after)).toEqual(ids(alpha));
        expect(after.isWhole).toBe(true);
        expect({key: after.area.key, name: after.area.name, type: after.area.type})
            .toEqual({key: request[0].area.key, name: 'ALPHA', type: BoundaryType.ClassB});
    });

    // #583: the sim hands an answer over in one piece and stalls the frame in proportion to its size
    it('grows by 5 NM from 5 NM, for the class of the area only', async () => {
        const alpha = alphaChain();
        const t = await setup([...alpha, ...chain('CHARLIE', [3], {type: BoundaryType.ClassC})]);
        t.user().want(wanted(alpha[0]));

        await t.run(20);

        const radii = t.searches().map(s => s.radiusNm);
        expect(t.radii().slice(0, 3)).toEqual([5, 10, 15]);
        for (let i = 1; i < radii.length; i++) {
            expect(radii[i] - radii[i - 1]).toBeGreaterThan(0);
            expect(radii[i] - radii[i - 1]).toBeLessThanOrEqual(5 + 1e-9);
        }
        expect(t.searches().map(s => s.mask)).toEqual(radii.map(() => CLASS_B));
        expect(t.searches().map(s => s.maxItems)).toEqual(radii.map(() => 5000));
        // The circle stays on the first sector and ends 10 NM and a margin of 1 NM beyond the farthest corner of the last one
        for (const search of t.searches()) {
            expect(distanceNm({lat: search.lat, lon: search.lon}, {lat: 47, lon: 8})).toBeLessThan(1e-6);
        }
        const corner = {lat: 47 + 27.5 * NM_LAT, lon: 8 + NM_LON / 2};
        expect(radii[radii.length - 1]).toBeCloseTo(distanceNm({lat: 47, lon: 8}, corner) + 11, 3);

        await t.run(30);
        expect(t.searches()).toHaveLength(radii.length);
    });

    it('has the constants of the design', () => {
        expect(STEP_RADIUS_NM).toBe(5);
        expect(AREA_SEARCH_CAP).toBe(5000);
        expect(MAX_AREA_RADIUS_NM).toBe(200);
    });

    // The sim holds MADRID CTA as one sector over all of Spain (read in the sim, 2027-01-01)
    it('searches no farther than 200 NM and takes the area for whole there', async () => {
        const madrid = airspace('MADRID CTA', BoundaryType.ClassC, box(38, 42, -8, 4));
        const t = await setup([madrid]);
        const user = t.user();
        user.want(wanted(madrid));

        await t.run(39);
        expect(t.radii().slice(-1)).toEqual([195]);
        expect(user.results[0].isWhole).toBe(false);

        await t.run(1);
        expect(t.searches()).toHaveLength(40);
        expect(t.searches()[39].radiusNm).toBeCloseTo(200, 6);
        expect(user.results[0].isWhole).toBe(true);

        await t.run(10);
        expect(t.searches()).toHaveLength(40);
    });

    // The stem joins the sectors, of whatever class each is filed under (#582). A sector above FL195 is an en-route block
    // and a plain Class D no special use airspace (#571): neither is part of the area
    it('finds the sectors of a TMA filed under other classes', async () => {
        const [first] = chain('ALPHA TMA 1', [0], {type: BoundaryType.ClassC});
        const [second] = chain('ALPHA TMA 2', [9], {type: BoundaryType.ClassA});
        const [enRoute] = chain('ALPHA TMA 3', [-3], {type: BoundaryType.ClassA, maxFt: 24500});
        const [classD] = chain('ALPHA', [3], {type: BoundaryType.ClassD});
        const t = await setup([first, second, enRoute, classD]);
        const user = t.user();
        user.want(wanted(first));

        await t.run(20);

        expect(sectorIds(user.results[0])).toEqual([first.id, second.id]);
        expect(user.results[0].isWhole).toBe(true);
        const classAToE = BitFlags.union(...[BoundaryType.ClassA, BoundaryType.ClassB, BoundaryType.ClassC, BoundaryType.ClassD, BoundaryType.ClassE]
            .map(type => BitFlags.createFlag(type)));
        expect(t.searches().map(s => s.mask)).toEqual(t.searches().map(() => classAToE));
    });

    it('returns an area that is no cylinder as it is', async () => {
        const [restricted] = chain('R-1', [0], {type: BoundaryType.Restricted});
        const t = await setup([restricted]);
        const user = t.user();
        const request = wanted(restricted);

        const results = user.want(request);

        expect(results).toHaveLength(1);
        expect(results[0].area).toBe(request[0].area);
        expect(results[0].isWhole).toBe(true);
        expect(t.completion.heldArea(request[0].boundaries)).toBeNull();
        await t.run(5);
        expect(t.searches()).toEqual([]);
    });

    it('completes an area across the date line', async () => {
        const west = airspace('ALPHA', BoundaryType.ClassB, box(50.9, 51.1, 179.6, 179.9));
        // Stored from its smallest to its largest longitude, wider than 180 degrees
        const east = airspace('ALPHA', BoundaryType.ClassB, box(50.9, 51.1, -179.8, 179.9));
        const t = await setup([west, east]);
        const user = t.user();
        user.want(wanted(west));

        await t.run(20);

        expect(sectorIds(user.results[0])).toEqual([west.id, east.id]);
        expect(user.results[0].isWhole).toBe(true);
        const last = t.searches()[t.searches().length - 1];
        expect(last.radiusNm).toBeCloseTo(distanceNm({lat: 51, lon: 179.75}, {lat: 50.9, lon: -179.8}) + 11, 3);
    });

    it('centers the search on the middle of a sector across the date line', async () => {
        const east = airspace('ALPHA', BoundaryType.ClassB, box(50.9, 51.1, -179.8, 179.9));
        const t = await setup([east]);
        t.user().want(wanted(east));

        await t.run(1);

        const [first] = t.searches();
        expect(distanceNm({lat: first.lat, lon: first.lon}, {lat: 51, lon: -179.95})).toBeLessThan(1e-3);
    });

    // #708: a nearest search at NaN hangs the sim for good
    it('searches nothing for an area without a position, and goes on with the next one', async () => {
        const [broken] = chain('BROKEN', [0]);
        broken.topLeft.long = NaN;
        const [bravo] = chain('BRAVO', [60]);
        const t = await setup([bravo]);
        const user = t.user();

        user.want(wanted(broken, bravo));
        await t.run(10);

        expect(t.radii()).toEqual([5, 10, 11.7]);
        expect(t.centers()).toEqual([60, 60, 60]);
        expect(user.results.map(r => r.isWhole)).toEqual([true, true]);
    });
});

describe('one search for every user of an area (#699)', () => {
    it('searches an area once for two users', async () => {
        const alpha = alphaChain();
        const alone = await setup(alpha);
        alone.user(1).want(wanted(alpha[0]));
        await alone.run(20);

        const t = await setup(alpha);
        const first = t.user(1);
        const second = t.user(2);
        first.want(wanted(alpha[0]));
        await t.run(3); // The search has found the second sector, and is not done
        expect(first.results[0].isWhole).toBe(false);
        second.want(wanted(alpha[1]));
        await t.run(20);

        expect(sectorIds(first.results[0])).toEqual(ids(alpha));
        expect(sectorIds(second.results[0])).toEqual(ids(alpha));
        expect(second.results[0].isWhole).toBe(true);
        expect(t.radii()).toEqual(alone.radii());
    });

    it('serves the user with the lower priority number first', async () => {
        const alpha = alphaChain();
        const [bravo] = chain('BRAVO', [-60]);
        const t = await setup([...alpha, bravo]);
        const second = t.user(2);
        const first = t.user(1);
        second.want(wanted(alpha[0]));
        await t.run(3);

        first.want(wanted(bravo));
        await t.run(20);

        expect(t.centers()).toEqual([0, 0, 0, -60, -60, -60, 0, 0, 0, 0, 0, 0, 0, 0]);
        expect(t.radii(3).slice(0, 4)).toEqual([5, 10, 11.7, 5]);
        expect(first.results[0].isWhole).toBe(true);
        expect(second.results[0].isWhole).toBe(true);
        expect(sectorIds(second.results[0])).toEqual(ids(alpha));
    });

    it('asks for the class of each area when it goes from one to another', async () => {
        const alpha = chain('ALPHA', [0, 9]);
        const charlie = chain('CHARLIE', [-60, -69], {type: BoundaryType.ClassC});
        const t = await setup([...alpha, ...charlie]);
        const user = t.user();
        user.want(wanted(alpha[0], charlie[0]));

        await t.run(20);

        expect(user.results.map(sectorIds)).toEqual([ids(alpha), ids(charlie)]);
        expect(user.results.map(r => r.isWhole)).toEqual([true, true]);
        const classC = BitFlags.createFlag(BoundaryType.ClassC);
        expect(t.searches().map(s => s.mask)).toEqual(t.centers().map(center => center === 0 ? CLASS_B : classC));
    });

    it('goes on with an area when its user changes the order', async () => {
        const alpha = alphaChain();
        const [bravo] = chain('BRAVO', [-60]);
        const t = await setup([...alpha, bravo]);
        const user = t.user();
        expect(user.want(wanted(alpha[0], bravo)).map(r => r.area.name)).toEqual(['ALPHA', 'BRAVO']);
        await t.run(3);
        expect(t.centers()).toEqual([0, 0, 0]);

        expect(user.want(wanted(bravo, alpha[0])).map(r => r.area.name)).toEqual(['BRAVO', 'ALPHA']);
        await t.run(1);

        expect(t.centers(3)).toEqual([0]);
        expect(t.radii(3)).toEqual([20]);
    });

    it('does not leave an area for one of another user of the same priority', async () => {
        const alpha = alphaChain();
        const [bravo] = chain('BRAVO', [-60]);
        const t = await setup([...alpha, bravo]);
        const first = t.user(1);
        first.want(wanted(bravo));
        first.active = false;
        t.user(1).want(wanted(alpha[0]));
        await t.run(3);
        expect(t.centers()).toEqual([0, 0, 0]); // Precondition

        first.active = true;
        await t.run(6);

        expect(t.centers(3)).toEqual([0, 0, 0, 0, 0, -60]);
    });

    it('keeps the area of an inactive user without searching', async () => {
        const alpha = alphaChain();
        const t = await setup(alpha);
        const user = t.user();
        user.want(wanted(alpha[0]));
        await t.run(3);

        user.active = false;
        await t.run(10);
        expect(t.radii()).toEqual([5, 10, 15]);

        user.active = true;
        await t.run(1);
        expect(t.radii(3)).toEqual([20]);
    });

    it('completes an area an inactive user shares with an active one', async () => {
        const alpha = alphaChain();
        const t = await setup(alpha);
        const inactive = t.user(1);
        const active = t.user(2);
        inactive.active = false;
        inactive.want(wanted(alpha[0]));
        active.want(wanted(alpha[0]));

        await t.run(20);

        expect(sectorIds(inactive.results[0])).toEqual(ids(alpha));
        expect(sectorIds(active.results[0])).toEqual(ids(alpha));
    });

    it('forgets an area no user wants', async () => {
        // The second sector is in the first circle of 5 NM, where the session still holds it: it is not reported again
        const alpha = chain('ALPHA', [0, 4, 13]);
        const t = await setup(alpha);
        const user = t.user();
        const request = wanted(alpha[0]);
        user.want(request);
        await t.run(20);
        expect(user.results[0].isWhole).toBe(true);
        const before = t.searches().length;

        expect(user.want([])).toEqual([]);
        expect(t.completion.heldArea(request[0].boundaries)).toBeNull();
        const [again] = user.want(request);
        expect(again.isWhole).toBe(false);
        expect(sectorIds(again)).toEqual([alpha[0].id]);
        await t.run(20);

        expect(t.radii(before)[0]).toBe(5);
        expect(sectorIds(user.results[0])).toEqual(ids(alpha));
    });

    it('does not bring back a sector that the sim reported as removed (#573)', async () => {
        const alpha = chain('ALPHA', [0, 4]);
        const t = await setup(alpha);
        const user = t.user();
        user.want(wanted(alpha[0]));
        await t.run(20);
        expect(sectorIds(user.results[0])).toEqual(ids(alpha)); // Precondition

        user.want([]);
        t.client.removeAirspace(alpha[1].id);
        user.want(wanted(alpha[0]));
        await t.run(20);

        expect(sectorIds(user.results[0])).toEqual([alpha[0].id]);
        expect(user.results[0].isWhole).toBe(true);
    });

    it('keeps an area while one of two users wants it', async () => {
        const alpha = alphaChain();
        const t = await setup(alpha);
        const leaving = t.user(1);
        const staying = t.user(2);
        leaving.want(wanted(alpha[0]));
        staying.want(wanted(alpha[0]));
        await t.run(20);
        const before = t.searches().length;
        const sectors = staying.results[0].area.sectors;

        leaving.want([]);
        const [kept] = staying.want(wanted(alpha[0]));
        await t.run(10);

        expect(sectorIds(kept)).toEqual(ids(alpha));
        expect(kept.isWhole).toBe(true);
        expect(t.searches()).toHaveLength(before);
        // Nothing changed, so the area was not computed again
        expect(kept.area.sectors).toBe(sectors);
    });

    it('searches on when a user brings a sector the area did not have', async () => {
        const [near] = chain('ALPHA', [0]);
        const [far] = chain('ALPHA', [9]);
        const t = await setup([near]);
        const user = t.user();
        user.want(wanted(near));
        await t.run(20);
        expect(t.radii()).toEqual([5, 10, 11.7]);

        t.client.addAirspace(far);
        const [grown] = user.want(wanted(near, far));
        expect(sectorIds(grown)).toEqual([near.id, far.id]);
        expect(grown.isWhole).toBe(false);
        await t.run(20);

        expect(t.radii(3)).toEqual([16.7, 20.5]);
        expect(user.results[0].isWhole).toBe(true);
    });

    // The circle starts again at 5 NM after the session was away at BRAVO, which takes nothing from what was searched
    it('keeps the radius it has searched while its circle starts again', async () => {
        const [near] = chain('ALPHA', [0]);
        const [far] = chain('ALPHA', [9]);
        const [bravo] = chain('BRAVO', [-60]);
        const t = await setup([near, bravo]);
        const user = t.user();
        user.want(wanted(near));
        await t.run(3);
        user.want(wanted(near, bravo));
        await t.run(3);
        user.want(wanted(near, far));
        await t.run(1);
        expect(t.radii()).toEqual([5, 10, 11.7, 5, 10, 11.7, 5]); // Precondition
        expect(user.results[0].isWhole).toBe(false); // Precondition

        expect(user.want(wanted(near))[0].isWhole).toBe(true);
    });
});

describe('which area a request means (#699)', () => {
    it('follows a request whose sectors change, around the center it began with', async () => {
        const alpha = alphaChain();
        const t = await setup(alpha);
        const user = t.user();
        user.want(wanted(alpha[0], alpha[1]));
        const number = t.completion.heldArea(wanted(alpha[1])[0].boundaries);

        const [moved] = user.want(wanted(alpha[1], alpha[2]));

        expect(sectorIds(moved)).toEqual([alpha[1].id, alpha[2].id]);
        expect(t.completion.heldArea(wanted(alpha[2])[0].boundaries)).toBe(number);
        expect(t.completion.heldArea(wanted(alpha[0])[0].boundaries)).toBeNull();
        await t.run(3);
        expect(t.centers()).toEqual([0, 0, 0]);
    });

    it('keeps two areas of one name at different places apart', async () => {
        const south = chain('AIRSPACE CLASS C', [0, 9], {type: BoundaryType.ClassC});
        const north = chain('AIRSPACE CLASS C', [0, 9], {type: BoundaryType.ClassC, lat: 48});
        const t = await setup([...south, ...north]);
        const first = t.user(1);
        const second = t.user(2);
        first.want(wanted(south[0]));
        second.want(wanted(north[0]));
        expect(first.results[0].area.key).toBe(second.results[0].area.key); // Precondition: the key does not tell them apart

        await t.run(30);

        expect(sectorIds(first.results[0])).toEqual(ids(south));
        expect(sectorIds(second.results[0])).toEqual(ids(north));
        const southNumber = t.completion.heldArea(wanted(south[0])[0].boundaries);
        const northNumber = t.completion.heldArea(wanted(north[0])[0].boundaries);
        expect(southNumber).not.toBeNull();
        expect(northNumber).not.toBeNull();
        expect(southNumber).not.toBe(northNumber);
    });

    // BRAVO lies 5 NM from ALPHA, so ALPHA's circle finds it
    it('does not take a neighbor the search of an area found for a part of it', async () => {
        const [alpha] = chain('ALPHA', [0]);
        const [bravo] = chain('BRAVO', [5]);
        const t = await setup([alpha, bravo]);
        const first = t.user(1);
        first.want(wanted(alpha));
        await t.run(10);
        expect(first.results[0].isWhole).toBe(true);
        expect(sectorIds(first.results[0])).toEqual([alpha.id]);

        expect(t.completion.heldArea(wanted(bravo)[0].boundaries)).toBeNull();
        const [result] = t.user(2).want(wanted(bravo));

        expect(result.area.name).toBe('BRAVO');
        expect(sectorIds(result)).toEqual([bravo.id]);
        expect(result.isWhole).toBe(false);
    });

    // BRAVO's search has found ALPHA too and the session holds BRAVO first, so the boundaries found for ALPHA begin with BRAVO
    it('takes the area of the request, not that of a neighbor found before it', async () => {
        const alpha = chain('ALPHA', [0, -9]);
        const [bravo] = chain('BRAVO', [3]);
        const t = await setup([...alpha, bravo]);
        const user = t.user();
        user.want([...wanted(bravo), ...wanted(alpha[0])]);

        await t.run(20);

        expect(user.results.map(sectorIds)).toEqual([[bravo.id], ids(alpha)]);
        expect(user.results.map(r => r.isWhole)).toEqual([true, true]);
    });

    // The sim holds most airspaces more than once (#410); an area's sectors hold one copy of each
    it('knows an area by every copy of its sectors', async () => {
        const [shown] = chain('ALPHA', [0]);
        const [copy] = chain('ALPHA', [0]);
        const t = await setup([shown, copy]);
        const first = t.user(1);
        first.want(wanted(shown));
        await t.run(5);
        expect(sectorIds(first.results[0])).toEqual([shown.id]); // Precondition: the other copy is not among the sectors
        expect(first.results[0].isWhole).toBe(true);
        const searches = t.searches().length;

        const [result] = t.user(2).want(wanted(copy));
        await t.run(5);

        expect(sectorIds(result)).toEqual([shown.id]);
        expect(result.isWhole).toBe(true);
        expect(t.searches()).toHaveLength(searches);
    });

    // The middle sector joins the two others. Without it, and before the search has found it, they are two areas
    it('gives each request its own sectors while the one that joins them is not found yet', async () => {
        const alpha = chain('ALPHA', [0, 9, 18]);
        const t = await setup(alpha);
        const user = t.user();
        user.want(wanted(...alpha));

        const parts = user.want([...wanted(alpha[0]), ...wanted(alpha[2])]);

        expect(parts.map(sectorIds)).toEqual([[alpha[0].id], [alpha[2].id]]);
        expect(parts.map(r => r.isWhole)).toEqual([false, false]);

        await t.run(20);

        expect(user.results.map(sectorIds)).toEqual([ids(alpha), ids(alpha)]);
        expect(user.results.map(r => r.isWhole)).toEqual([true, true]);
    });

    it('gives two users their own sectors while the one that joins them is not found yet', async () => {
        const alpha = chain('ALPHA', [0, 9, 18]);
        const t = await setup(alpha);
        const first = t.user(1);
        const second = t.user(2);
        first.want(wanted(...alpha));
        second.want(wanted(...alpha));

        second.want(wanted(alpha[2]));
        const [ofFirst] = first.want(wanted(alpha[0]));
        const [ofSecond] = second.want(wanted(alpha[2]));
        expect([ofFirst, ofSecond].map(sectorIds)).toEqual([[alpha[0].id], [alpha[2].id]]);
        expect([ofFirst, ofSecond].map(r => r.isWhole)).toEqual([false, false]);

        await t.run(20);

        expect(sectorIds(first.results[0])).toEqual(ids(alpha));
        expect(sectorIds(second.results[0])).toEqual(ids(alpha));
    });

    it('gives two parts of one area the same number', async () => {
        const alpha = alphaChain();
        const t = await setup(alpha);
        const user = t.user();
        const [first] = wanted(alpha[0]);
        const [last] = wanted(alpha[3]);
        user.want([first, last]);
        expect(t.completion.heldArea(first.boundaries)).not.toBeNull();
        expect(t.completion.heldArea(last.boundaries)).not.toBeNull();
        expect(t.completion.heldArea(first.boundaries)).not.toBe(t.completion.heldArea(last.boundaries));

        await t.run(20);

        expect(t.completion.heldArea(first.boundaries)).not.toBeNull();
        expect(t.completion.heldArea(first.boundaries)).toBe(t.completion.heldArea(last.boundaries));
        expect(user.results.map(sectorIds)).toEqual([ids(alpha), ids(alpha)]);
    });

    it('joins two parts of one area with every sector of both', async () => {
        const alpha = alphaChain();
        const t = await setup(alpha);
        const user = t.user();
        user.want([...wanted(alpha[0]), ...wanted(alpha[2], alpha[3])]);

        await t.run(4); // The circle of 20 NM around the first sector holds the third one, and not the fourth

        expect(t.radii()).toEqual([5, 10, 15, 20]); // Precondition
        expect(user.results.map(sectorIds)).toEqual([ids(alpha), ids(alpha)]);
    });

    // The older one is found first and is not whole, the one of the user with the lower priority number is
    it('takes the whole one of two searches that hold the area', async () => {
        const alpha = alphaChain();
        const t = await setup(alpha);
        const older = t.user(2);
        const first = t.user(1);
        const [request] = wanted(alpha[0]);
        older.want([request]);
        const olderNumber = t.completion.heldArea(request.boundaries);
        first.want(wanted(alpha[3]));
        const wholeNumber = t.completion.heldArea(wanted(alpha[3])[0].boundaries);
        expect(wholeNumber).not.toBe(olderNumber); // Precondition
        await t.run(8); // The steps to 38.5 NM
        expect(first.results[0].isWhole).toBe(true); // Precondition
        const searches = t.searches().length;
        expect(older.results[0].isWhole).toBe(false); // Precondition

        expect(t.completion.heldArea(request.boundaries)).toBe(wholeNumber);
        const [result] = older.want([request]);
        await t.run(10);

        expect(result.isWhole).toBe(true);
        expect(sectorIds(result)).toEqual(ids(alpha));
        expect(t.searches()).toHaveLength(searches);
    });

    it('takes the older one of two searches that are not done', async () => {
        const alpha = alphaChain();
        const t = await setup(alpha);
        const first = t.user(1);
        const second = t.user(2);
        first.want(wanted(alpha[0]));
        second.want(wanted(alpha[1]));
        const older = t.completion.heldArea(wanted(alpha[0])[0].boundaries);
        expect(t.completion.heldArea(wanted(alpha[1])[0].boundaries)).not.toBe(older); // Precondition

        await t.run(2); // The circle of 10 NM holds the second sector

        expect(first.results[0].isWhole).toBe(false); // Precondition
        expect(t.completion.heldArea(wanted(alpha[1])[0].boundaries)).toBe(older);
    });
});

describe('one search at a time (#583, #699)', () => {
    it('searches nothing before it has its session', async () => {
        startFakeClock();
        const [alpha] = chain('ALPHA', [0]);
        const client = new MemoryFacilityClient([], [alpha]);
        const completion = new AreaCompletion(client as unknown as FacilityClient);
        new TestUser(completion, 1).want(wanted(alpha));

        expect(completion.tick()).toBeUndefined();
        expect(completion.isSearching()).toBe(false);

        await completion.init();
        await Promise.all([completion.tick(), vi.advanceTimersByTimeAsync(1000)]);
        expect(client.boundarySearches).toHaveLength(1);
    });

    it.each(['resolves', 'rejects'])('starts no step while a search of a user runs, until it %s', async how => {
        const alpha = alphaChain();
        const t = await setup(alpha);
        t.user().want(wanted(alpha[0]));
        let settle: () => void = () => undefined;
        const answer = new Promise<string>((resolve, reject) => {
            settle = () => how === 'resolves' ? resolve('the answer') : reject(new Error('the sim refused the search'));
        });

        const search = t.completion.search(() => answer).catch((e: Error) => e.message);
        expect(t.completion.isSearching()).toBe(true);
        await t.run(3);
        expect(t.searches()).toEqual([]);

        const second = vi.fn(() => Promise.resolve());
        await expect(t.completion.search(second)).rejects.toThrow();
        expect(second).not.toHaveBeenCalled();
        expect(t.completion.isSearching()).toBe(true); // The refused one does not open the gate

        settle();
        expect(await search).toBe(how === 'resolves' ? 'the answer' : 'the sim refused the search');
        expect(t.completion.isSearching()).toBe(false);
        await t.run(1);
        expect(t.radii()).toEqual([5]);
    });

    it('opens the gate after a search that throws before it has a promise', async () => {
        const t = await setup([]);

        await expect(t.completion.search(() => {
            throw new Error('no session');
        })).rejects.toThrow('no session');

        expect(t.completion.isSearching()).toBe(false);
    });

    it('keeps the gate closed while a step waits for its answer', async () => {
        const alpha = alphaChain();
        const t = await setup(alpha, {searchDelayMs: 2500});
        t.user().want(wanted(alpha[0]));

        await t.run(2);
        expect(t.completion.isSearching()).toBe(true);
        expect(t.radii()).toEqual([5]);
        await expect(t.completion.search(() => Promise.resolve())).rejects.toThrow();

        await t.run(2);
        expect(t.radii()).toEqual([5, 10]);
    });

    it('keeps the gate closed until the boundaries of the answer are built', async () => {
        const alpha = alphaChain();
        const t = await setup(alpha);
        const user = t.user();
        user.want(wanted(alpha[0]));

        void t.completion.tick();
        await vi.advanceTimersByTimeAsync(0); // The sim has answered, and no frame has run
        expect(t.radii()).toEqual([5]);
        expect(t.completion.isSearching()).toBe(true);

        await vi.advanceTimersByTimeAsync(1000);
        expect(t.completion.isSearching()).toBe(false);
        expect(user.progress).toBe(1);
    });

    it.each(['throws', 'rejects'])('tells the other users of the area when one %s, and reports the first error', async how => {
        const alpha = alphaChain();
        const t = await setup(alpha);
        const users = [t.user(1), t.user(2), t.user(3)];
        users.forEach(user => user.want(wanted(alpha[0])));
        const fail = (message: string) => {
            if (how === 'throws') {
                throw new Error(message);
            }
            return Promise.reject(new Error(message));
        };
        users[0].onProgress = () => fail('the first error');
        users[1].onProgress = () => fail('the second error');

        await t.run(1);
        expect(users.map(user => user.progress)).toEqual([1, 1, 1]);
        expect(t.errors.map(e => (e as Error).message)).toEqual(['the first error']);

        await t.run(20);
        expect(sectorIds(users[2].results[0])).toEqual(ids(alpha));
        expect(users[2].results[0].isWhole).toBe(true);
    });

    it('tells the users of the area only, by priority', async () => {
        const alpha = alphaChain();
        const [bravo] = chain('BRAVO', [-60]);
        const t = await setup([...alpha, bravo]);
        const calls: string[] = [];
        const second = t.user(2);
        const first = t.user(1);
        const other = t.user(3);
        second.onProgress = () => {
            calls.push('second');
        };
        first.onProgress = async () => {
            calls.push('first');
            await new Promise(resolve => setTimeout(resolve, 100));
            calls.push('first is done');
        };
        other.onProgress = () => {
            calls.push('other');
        };
        second.want(wanted(alpha[0]));
        first.want(wanted(alpha[0]));
        other.want(wanted(bravo));

        await t.run(1);

        expect(calls).toEqual(['first', 'first is done', 'second']);
    });

    it('does not tell a user that gave the area up while the one before it was told', async () => {
        const alpha = alphaChain();
        const t = await setup(alpha);
        const first = t.user(1);
        const second = t.user(2);
        first.want(wanted(alpha[0]));
        second.want(wanted(alpha[0]));
        first.onProgress = () => {
            second.want([]);
        };

        await t.run(1);

        expect(first.progress).toBe(1);
        expect(second.progress).toBe(0);
    });

    it('opens the gate before it tells the users', async () => {
        const alpha = alphaChain();
        const t = await setup(alpha);
        const user = t.user();
        const searching: boolean[] = [];
        user.onProgress = () => {
            searching.push(t.completion.isSearching());
        };
        user.want(wanted(alpha[0]));

        await t.run(1);

        expect(searching).toEqual([false]);
    });

    it('repeats a failed step and reports it', async () => {
        const alpha = alphaChain();
        // The first and the fourth attempt, a repeat and two steps later
        const t = await setup(alpha, {refused: [1, 4]});
        const user = t.user();
        user.want(wanted(alpha[0]));

        await expect(t.completion.tick()).rejects.toThrow('the sim refused the search');
        expect(t.completion.isSearching()).toBe(false);
        expect(user.progress).toBe(0);

        await t.run(20);

        // A refused search reaches no session, so the recorded ones are those that were answered
        expect(t.radii().slice(0, 4)).toEqual([5, 10, 15, 20]);
        expect(t.errors.map(e => (e as Error).message)).toEqual(['the sim refused the search']);
        expect(sectorIds(user.results[0])).toEqual(ids(alpha));
        expect(user.results[0].isWhole).toBe(true);
    });

    // The second sector is in the circle of 5 NM whose answer nobody wants, and the session does not report it again
    it('keeps the sectors of a dropped answer for the next search', async () => {
        const alpha = chain('ALPHA', [0, 4]);
        const t = await setup(alpha, {searchDelayMs: 2500});
        const user = t.user();
        user.want(wanted(alpha[0]));
        await t.run(1);

        user.want([]);
        user.want(wanted(alpha[0]));
        await t.run(2);
        expect(t.completion.isSearching()).toBe(false); // Precondition: the first step is answered
        expect(user.progress).toBe(0); // Precondition: and its answer was dropped
        await t.run(20);

        expect(sectorIds(user.results[0])).toEqual(ids(alpha));
        expect(user.results[0].isWhole).toBe(true);
    });

    it.each(['with sectors', 'without any'])('drops the answer %s for an area that is no longer wanted', async answer => {
        const alpha = alphaChain();
        const [bravo] = chain('BRAVO', [-60]);
        const t = await setup(answer === 'with sectors' ? [...alpha, bravo] : [bravo], {searchDelayMs: 2500});
        const user = t.user();
        user.want(wanted(alpha[0]));
        await t.run(1);
        expect(t.centers()).toEqual([0]); // Precondition: the step waits for its answer

        user.want(wanted(bravo));
        await t.run(2);
        expect(t.completion.isSearching()).toBe(false); // Precondition: it is answered
        expect(user.progress).toBe(0);

        await t.run(20);

        expect(t.errors).toEqual([]);
        expect(t.centers(1)).toEqual([-60, -60, -60]);
        expect(t.radii(1)).toEqual([5, 10, 11.7]);
        expect(user.results.map(r => [r.area.name, r.isWhole])).toEqual([['BRAVO', true]]);
    });
});

describe("the center of an area search (#573)", () => {
    it('is the center of the box', () => {
        const center = boxCenter(airspace('X', BoundaryType.ClassB, [[47.1, 7.9], [47.1, 8.1], [46.9, 8.1], [46.9, 7.9]]), new GeoPoint(0, 0));

        expect(center.lat).toBeCloseTo(47, 9);
        expect(center.lon).toBeCloseTo(8, 9);
    });

    // A box across the date line is stored from its smallest to its largest longitude, wider than 180 degrees
    it('is the center of a box across the date line', () => {
        const center = boxCenter(airspace('X', BoundaryType.ClassB, [[51.1, 179.8], [51.1, -179.9], [50.9, -179.9], [50.9, 179.8]]), new GeoPoint(0, 0));

        expect(center.lat).toBeCloseTo(51, 9);
        expect(distanceNm({lat: center.lat, lon: center.lon}, {lat: 51, lon: 179.95})).toBeLessThan(1e-3);
    });
});
