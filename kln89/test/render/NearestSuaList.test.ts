import {afterEach, describe, expect, it, vi} from 'vitest';
import {BoundaryFacility, BoundaryType, DefaultLodBoundaryCache, FacilitySearchType} from '@microsoft/msfs-sdk';
import {airspace, circularAirspace} from '@klncore/testing/navdata/airspaces';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {ActualFacilityClient} from '@klncore/data/navdata/KLNFacilityLoader';
import {BootOptions, HeadlessUnit} from '../harness/boot';
import {HOME, powerCycleToFrame, poweredUnit as poweredUnitWithAlert} from '../harness/pages';
import {CALC_TICK, failingBoundaryClient, moveAircraft, NM} from '../harness/nearest';
import {SUA_SEARCH_FILTER} from '@klncore/data/navdata/SuaRules';
import {PageProps} from '../../src/pages/Page';

afterEach(() => {
    vi.restoreAllMocks();
});

/**
 * A powered unit with the airspace alert off: the alert searches with the list's filter too (the core's
 * SUA_SEARCH_FILTER), so with it off every search with that filter is the list's
 */
function poweredUnit(options: BootOptions = {}) {
    return poweredUnitWithAlert({...options, storage: {'KLN89.TEST.profile_1.airspaceAlertEnabled': false, ...options.storage}});
}

/** One second in display ticks */
const SECOND = 4;

/** Degrees of longitude for a distance in NM at the latitude */
const EAST_NM = (nm: number, lat: number) => nm / (60 * Math.cos(lat * Math.PI / 180));

/**
 * A square 1 NM deep and about 1.6 NM wide whose near edge lies d NM north (or south, d negative: its far edge then lies
 * at -d) of the point: the edge distance from the point is |d| NM
 */
function square(name: string, d: number, at: { lat: number, lon: number } = HOME, type: BoundaryType = BoundaryType.Restricted,
                o: { minFt?: number, maxFt?: number } = {}): BoundaryFacility {
    const near = at.lat + NM(d);
    const far = at.lat + NM(d >= 0 ? d + 1 : d - 1);
    return airspace(name, type, [[near, at.lon - 0.02], [near, at.lon + 0.02], [far, at.lon + 0.02], [far, at.lon - 0.02]], o);
}

/** A box between the offsets from HOME, in NM east and north */
function box(name: string, west: number, east: number, south: number, north: number, type: BoundaryType = BoundaryType.ClassB): BoundaryFacility {
    const at = (e: number, n: number): [number, number] => [HOME.lat + NM(n), HOME.lon + EAST_NM(e, HOME.lat)];
    return airspace(name, type, [at(west, south), at(east, south), at(east, north), at(west, north)]);
}

const names = (props: PageProps) => props.nearestSua.list().map(sua => sua.area.name);

/** The searches of the SUA list: those with its filter, every other boundary search of the unit has its own */
const suaSearches = (unit: HeadlessUnit) => unit.navdata.boundarySearches.filter(s => s.mask === SUA_SEARCH_FILTER);
const radii = (unit: HeadlessUnit) => suaSearches(unit).map(s => Math.round(s.radiusNm));

/** The sectors of each area of the list, by rank */
const sectorCounts = (props: PageProps) => props.nearestSua.list().map(sua => sua.area.sectors.length);

/** Restricted areas south of HOME, one sector each, which with one more area keep the radius at 25 NM */
const SOUTH = (...distances: number[]) => distances.map(d => square(`R${d}`, -d));

/** Five areas north of HOME at 30 to 150 NM: the radius grows to 200 NM over four calculation ticks */
const FAR = () => [30, 60, 90, 120, 150].map(d => square(`FAR${d}`, d));

/** A client whose searches of the SUA list reject while `fail(true)` holds */
const failingClient = (airspaces: BoundaryFacility[]) => failingBoundaryClient(airspaces, SUA_SEARCH_FILTER, 'the boundary search failed');

/** The boundary searches of one session: the type mask of the last one, and how many there were */
interface SessionSearches {
    mask: number;
    count: number;
}

/**
 * A client over the memory navdata that counts the boundary searches that wait for their answer, over all sessions but the
 * Center's, whose searches are not those of the airspaces
 */
function countingClient(airspaces: BoundaryFacility[], delayMs: number) {
    const base = new MemoryFacilityClient([], airspaces, delayMs);
    const sessions: SessionSearches[] = [];
    let waiting = 0;
    let most = 0;
    const client = Object.assign(Object.create(base), {
        startNearestSearchSessionWithIcaoStructs: async (type: FacilitySearchType) => {
            const session = await base.startNearestSearchSessionWithIcaoStructs(type) as any;
            if (type === FacilitySearchType.Boundary) {
                const search = session.searchNearest.bind(session);
                const searches: SessionSearches = {mask: 0, count: 0};
                sessions.push(searches);
                session.searchNearest = async (...args: unknown[]) => {
                    const answer = search(...args);
                    searches.mask = base.boundarySearches[base.boundarySearches.length - 1].mask;
                    searches.count++;
                    if (searches.mask === 1 << BoundaryType.Center) {
                        return answer;
                    }
                    most = Math.max(most, ++waiting);
                    try {
                        return await answer;
                    } finally {
                        waiting--;
                    }
                };
            }
            return session;
        },
    }) as ActualFacilityClient;
    return {client, sessions, most: () => most};
}

describe('the nearest special use airspaces of the KLN 89', () => {
    it('lists the five nearest areas by their edge, nearest first', async () => {
        const {unit, props} = await poweredUnit({airspaces: [12, 2, 10, 4, 8, 6].map(d => square(`R${d}`, d))});
        await unit.ticks(CALC_TICK);

        expect(names(props)).toEqual(['R2', 'R4', 'R6', 'R8', 'R10']);
        const list = props.nearestSua.list();
        [2, 4, 6, 8, 10].forEach((d, i) => {
            expect(Math.abs(list[i].distanceNm - d)).toBeLessThan(0.05);
            expect(list[i].bearingTrue).toBeCloseTo(0, 0); //The nearest edge point lies due north
        });
        expect(props.nearestSua.rankOf(list[0].area.key)).toBe(1);
        expect(props.nearestSua.rankOf(list[4].area.key)).toBe(5);
        expect(props.nearestSua.rankOf('no such area')).toBeNull();
    });

    it('counts an area the aircraft is inside at 0 NM with no bearing', async () => {
        const around = airspace('AROUND', BoundaryType.Restricted, [
            [HOME.lat - 0.1, HOME.lon - 0.1], [HOME.lat - 0.1, HOME.lon + 0.1], [HOME.lat + 0.1, HOME.lon + 0.1], [HOME.lat + 0.1, HOME.lon - 0.1],
        ]);
        const {unit, props} = await poweredUnit({airspaces: [square('R3', 3), around]});
        await unit.ticks(CALC_TICK);

        expect(names(props)).toEqual(['AROUND', 'R3']);
        expect(props.nearestSua.list()[0].distanceNm).toBe(0);
        expect(props.nearestSua.list()[0].bearingTrue).toBeNull();
        expect(props.nearestSua.list()[1].bearingTrue).not.toBeNull();
    });

    // Spec 6.1: an area whose ceiling lies above FL195 is an en-route block
    it('leaves out the en-route blocks and keeps the terminal ones', async () => {
        const block = circularAirspace('UPPER', BoundaryType.ClassC, [HOME.lat, HOME.lon], 30, {minFt: 10000, maxFt: 66000});
        const terminal = square('TERMINAL', 5, HOME, BoundaryType.ClassC, {minFt: 0, maxFt: 4000});
        const {unit, props} = await poweredUnit({airspaces: [block, terminal]});
        await unit.ticks(CALC_TICK);

        expect(names(props)).toEqual(['TERMINAL']);
    });

    it('starts at 25 NM and doubles while fewer than five lie within it', async () => {
        const {unit, props} = await poweredUnit({airspaces: FAR()});

        await unit.ticks(CALC_TICK);
        expect(radii(unit)).toEqual([25]);
        expect(names(props)).toEqual([]);
        await unit.ticks(CALC_TICK);
        expect(radii(unit)).toEqual([25, 50]);
        expect(names(props)).toEqual(['FAR30']);
        await unit.ticks(CALC_TICK);
        expect(radii(unit)).toEqual([25, 50, 100]);
        expect(names(props)).toEqual(['FAR30', 'FAR60', 'FAR90']);
        await unit.ticks(CALC_TICK);
        expect(radii(unit)).toEqual([25, 50, 100, 200]);
        expect(names(props)).toEqual(['FAR30', 'FAR60', 'FAR90', 'FAR120', 'FAR150']);
        expect(props.nearestSua.radiusNm()).toBe(200);
    });

    it('stays at 200 NM with fewer than five, and searches again only after 16 s', async () => {
        const {unit, props} = await poweredUnit({airspaces: [square('ONLY', 150)]});
        await unit.ticks(4 * CALC_TICK);
        expect(radii(unit)).toEqual([25, 50, 100, 200]);
        expect(names(props)).toEqual(['ONLY']);

        await unit.ticks(14 * SECOND);
        expect(radii(unit)).toEqual([25, 50, 100, 200]);
        await unit.ticks(3 * SECOND);
        expect(radii(unit)).toEqual([25, 50, 100, 200, 200]);
    });

    it('halves the radius when the fifth lies within half of it', async () => {
        const {unit, props} = await poweredUnit({airspaces: FAR()});
        await unit.ticks(4 * CALC_TICK);
        expect(props.nearestSua.radiusNm()).toBe(200);
        //Five areas within 10 NM south come into the navdata, and the aircraft moves 1 NM toward them
        [2, 4, 6, 8, 10].forEach(d => unit.navdata.addAirspace(square(`NEAR${d}`, -d)));
        moveAircraft(HOME.lat - NM(1), HOME.lon);
        const before = suaSearches(unit).length;

        //The periodic searches, 16 s apart
        await unit.ticks(14 * SECOND);
        expect(suaSearches(unit).length).toBe(before);
        await unit.ticks(3 * SECOND);
        expect(radii(unit).slice(before)).toEqual([200]);
        expect(names(props)).toEqual(['NEAR2', 'NEAR4', 'NEAR6', 'NEAR8', 'NEAR10']);
        expect(props.nearestSua.radiusNm()).toBe(100);
        await unit.ticks(14 * SECOND);
        expect(radii(unit).slice(before)).toEqual([200]); //The halving waits for the period
        await unit.ticks(2 * SECOND);
        expect(radii(unit).slice(before)).toEqual([200, 100]);
        await unit.ticks(16 * SECOND);
        expect(radii(unit).slice(before)).toEqual([200, 100, 50]);
        await unit.ticks(16 * SECOND);
        expect(radii(unit).slice(before)).toEqual([200, 100, 50, 25]);
        expect(props.nearestSua.radiusNm()).toBe(25);
        await unit.ticks(16 * SECOND);
        expect(radii(unit).slice(before)).toEqual([200, 100, 50, 25, 25]); //Never below 25 NM
    });

    // Review Focus 1: a jump into a dense region never hands over a 200 NM answer
    it('resets the radius to 25 NM after a jump of more than 10 NM', async () => {
        const {unit, props} = await poweredUnit({airspaces: FAR()});
        await unit.ticks(4 * CALC_TICK);
        expect(props.nearestSua.radiusNm()).toBe(200);
        const destination = {lat: HOME.lat, lon: HOME.lon + EAST_NM(100, HOME.lat)};
        [14, 16, 18, 20, 22].forEach(d => unit.navdata.addAirspace(square(`DEST${d}`, d, destination)));
        const before = suaSearches(unit).length;

        moveAircraft(destination.lat, destination.lon);
        await unit.ticks(CALC_TICK);

        //At the next calculation tick, not after 16 s
        const searches = suaSearches(unit).slice(before);
        expect(searches.map(s => Math.round(s.radiusNm))).toEqual([25]);
        expect(searches[0].lon).toBeCloseTo(destination.lon, 3);
        expect(props.nearestSua.radiusNm()).toBe(25);
        expect(names(props)).toEqual(['DEST14', 'DEST16', 'DEST18', 'DEST20', 'DEST22']);
    });

    it('resets the radius after a jump of 11 NM', async () => {
        const {unit, props} = await poweredUnit({airspaces: FAR()});
        await unit.ticks(4 * CALC_TICK);
        const before = suaSearches(unit).length;

        moveAircraft(HOME.lat, HOME.lon + EAST_NM(11, HOME.lat));
        await unit.ticks(CALC_TICK);
        expect(radii(unit).slice(before)).toEqual([25]);
    });

    // The jump is measured from the last search's center, not from the first: a flight that moves less than 10 NM between
    // two searches never jumps
    it('keeps the radius over moves of less than 10 NM between searches that add up to more', async () => {
        const {unit, props} = await poweredUnit({airspaces: FAR()});
        await unit.ticks(4 * CALC_TICK);
        const before = suaSearches(unit).length;

        moveAircraft(HOME.lat + NM(8), HOME.lon);
        await unit.ticks(17 * SECOND); //A periodic search 8 NM north of HOME
        moveAircraft(HOME.lat + NM(16), HOME.lon);
        await unit.ticks(CALC_TICK);
        expect(radii(unit).slice(before)).toEqual([200]);
        expect(props.nearestSua.radiusNm()).toBe(200);
    });

    // One search at a time: the request of a power-on while a search runs waits for its answer
    it('starts no search while one runs', async () => {
        const {unit} = await poweredUnit({airspaces: FAR(), airspaceSearchDelayMs: 2500});
        await unit.ticks(CALC_TICK);
        expect(radii(unit)).toEqual([25]);

        unit.panel.power();
        unit.panel.power();
        await unit.ticks(CALC_TICK);
        expect(radii(unit)).toEqual([25]);
        await unit.ticks(3 * CALC_TICK); //The answer came 2.5 s after the search
        expect(radii(unit).slice(0, 2)).toEqual([25, 25]);
    });

    // A rejected search counts as a search for the jump rule: the next one waits for the period, as after any rejection,
    // and no error is posted at every tick
    it('waits for the period after the search of a jump rejected', async () => {
        const {base, client, fail} = failingClient(FAR());
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {unit, props} = await poweredUnit({facilityClient: client});
        await unit.ticks(4 * CALC_TICK);
        const destination = {lat: HOME.lat, lon: HOME.lon + EAST_NM(100, HOME.lat)};
        [14, 16, 18, 20, 22].forEach(d => base.addAirspace(square(`DEST${d}`, d, destination)));
        const searches = () => base.boundarySearches.filter(s => s.mask === SUA_SEARCH_FILTER).length;

        fail(true);
        moveAircraft(destination.lat, destination.lon);
        await unit.ticks(CALC_TICK);
        expect(unit.errors.map(e => e.message)).toEqual(['the boundary search failed']);
        const afterJump = searches();
        await unit.ticks(5 * CALC_TICK);
        expect(searches()).toBe(afterJump);
        expect(unit.errors).toHaveLength(1);

        fail(false);
        await unit.ticks(9 * CALC_TICK); //15 s after the rejected search
        expect(searches()).toBe(afterJump);
        expect(names(props)).toEqual(['FAR30', 'FAR60', 'FAR90', 'FAR120', 'FAR150']);
        await unit.ticks(2 * CALC_TICK);
        expect(searches()).toBe(afterJump + 1);
        expect(base.boundarySearches.filter(s => s.mask === SUA_SEARCH_FILTER)[afterJump].radiusNm).toBeCloseTo(25, 6);
        expect(names(props)).toEqual(['DEST14', 'DEST16', 'DEST18', 'DEST20', 'DEST22']);
    });

    it('keeps the radius after a move of less than 10 NM', async () => {
        const {unit, props} = await poweredUnit({airspaces: FAR()});
        await unit.ticks(4 * CALC_TICK);
        const before = suaSearches(unit).length;

        moveAircraft(HOME.lat + NM(9), HOME.lon);
        await unit.ticks(CALC_TICK);
        expect(suaSearches(unit).length).toBe(before);
        expect(props.nearestSua.radiusNm()).toBe(200);
    });

    // Spec 6.3: an area beyond the radius may be nearer than one the search missed. The triangle's box reaches within
    // 20 NM of HOME, which the search finds by, while its edge lies 35 NM away
    it('counts an area only within the searched radius', async () => {
        const triangle = airspace('TRIANGLE', BoundaryType.Restricted, [
            [HOME.lat + NM(20), HOME.lon + EAST_NM(30, HOME.lat)], [HOME.lat + NM(50), HOME.lon + EAST_NM(30, HOME.lat)], [HOME.lat + NM(50), HOME.lon],
        ]);
        const {unit, props} = await poweredUnit({airspaces: [triangle, ...[2, 4, 6, 8].map(d => square(`R${d}`, d))]});
        await unit.ticks(CALC_TICK);
        expect(names(props)).toEqual(['R2', 'R4', 'R6', 'R8']);

        await unit.ticks(CALC_TICK);
        expect(radii(unit)).toEqual([25, 50]);
        expect(names(props)).toEqual(['R2', 'R4', 'R6', 'R8', 'TRIANGLE']);
        expect(props.nearestSua.list()[4].distanceNm).toBeCloseTo(50 / Math.SQRT2, 0);
    });

    // A power-on while a search runs: its answer does not double the radius the power-on reset
    it('starts at 25 NM after a power-on that came while a search ran', async () => {
        const {unit} = await poweredUnit({airspaces: FAR(), airspaceSearchDelayMs: 1500});
        await unit.ticks(CALC_TICK);
        expect(radii(unit)).toEqual([25]); //Its answer comes 1.5 s later

        unit.panel.power();
        unit.panel.power();
        await unit.ticks(4 * CALC_TICK);
        expect(radii(unit).slice(0, 2)).toEqual([25, 25]);
    });

    it('drops an area at the search after it left the navdata', async () => {
        const gone = square('GONE', 3);
        const {unit, props} = await poweredUnit({airspaces: [gone, ...[2, 4, 6, 8, 10].map(d => square(`R${d}`, d))]});
        await unit.ticks(CALC_TICK);
        expect(names(props)).toEqual(['R2', 'GONE', 'R4', 'R6', 'R8']);

        unit.navdata.removeAirspace(gone.id);
        await unit.ticks(17 * SECOND);
        expect(names(props)).toEqual(['R2', 'R4', 'R6', 'R8', 'R10']);
    });

    it('searches with the cap of 5000', async () => {
        const {unit} = await poweredUnit({airspaces: FAR()});
        await unit.ticks(4 * CALC_TICK);

        expect(suaSearches(unit).length).toBe(4);
        expect(suaSearches(unit).every(s => s.maxItems === 5000)).toBe(true);
    });

    it('refreshes the distance every calculation tick but keeps the order until the next search', async () => {
        const {unit, props} = await poweredUnit({airspaces: [square('NORTH', 4), square('SOUTH', -6)]});
        await unit.ticks(4 * CALC_TICK); //The radius grows to 200 NM, the last search 3 s after the first
        expect(names(props)).toEqual(['NORTH', 'SOUTH']);
        const [north, south] = props.nearestSua.list();

        moveAircraft(HOME.lat - NM(3), HOME.lon);
        await unit.ticks(CALC_TICK);
        expect(props.nearestSua.list()).toEqual([north, south]);
        expect(props.nearestSua.list()[0]).toBe(north);
        expect(north.distanceNm).toBeCloseTo(7, 1);
        expect(north.bearingTrue).toBeCloseTo(0, 0);
        expect(south.distanceNm).toBeCloseTo(3, 1);
        expect(south.bearingTrue).toBeCloseTo(180, 0);
        expect(props.nearestSua.rankOf(north.area.key)).toBe(1);

        await unit.ticks(15 * SECOND); //The periodic search
        expect(names(props)).toEqual(['SOUTH', 'NORTH']);
        expect(props.nearestSua.rankOf(north.area.key)).toBe(2);
    });

    it('keeps the list when a search rejects and shows the error page', async () => {
        const {base, client, fail} = failingClient(FAR());
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {unit, props} = await poweredUnit({facilityClient: client});
        await unit.ticks(4 * CALC_TICK);
        expect(names(props)).toEqual(['FAR30', 'FAR60', 'FAR90', 'FAR120', 'FAR150']);
        const list = props.nearestSua.list();
        expect(unit.errors).toEqual([]);

        fail(true);
        await unit.ticks(17 * SECOND);
        expect(unit.errors.map(e => e.message)).toEqual(['the boundary search failed']);
        expect(document.querySelector('.errorpage')!.classList.contains('d-none')).toBe(false);
        expect(props.nearestSua.list()).toBe(list);
        expect(names(props)).toEqual(['FAR30', 'FAR60', 'FAR90', 'FAR120', 'FAR150']);

        //The next search runs again
        fail(false);
        base.addAirspace(square('NEW', 1));
        await unit.ticks(17 * SECOND);
        expect(names(props)[0]).toBe('NEW');
    });

    it('resets to 25 NM at a power cycle', async () => {
        const {unit, props} = await poweredUnit({airspaces: FAR()});
        await unit.ticks(4 * CALC_TICK);
        expect(props.nearestSua.radiusNm()).toBe(200);
        const before = suaSearches(unit).length;

        await powerCycleToFrame(unit);

        expect(radii(unit).slice(before, before + 4)).toEqual([25, 50, 100, 200]);
        expect(names(props)).toEqual(['FAR30', 'FAR60', 'FAR90', 'FAR120', 'FAR150']);
    });
});

// KLN 89 3-44: a Class B, C, TMA or CTA is one area, whose sectors may lie far beyond the circle the list searches
describe('the sectors of the nearest areas beyond the circle of the list (#699)', () => {
    /** One Class B of sectors 8 NM apart north of HOME: the circle of 25 NM holds the first two */
    const BRAVO = (...distances: number[]) => distances.map(d => square('BRAVO', d, HOME, BoundaryType.ClassB));

    it.each<[string, () => BoundaryFacility[], string]>([
        ['a Class B whose sectors lie beyond the circle, with five areas within 25 NM', () => BRAVO(10, 19, 28, 37), 'BRAVO'],
        ['a TMA filed under several classes', () => [10, 19, 28, 37].map((d, i) =>
            square(`BRAVO TMA ${i + 1}`, d, HOME, i % 2 === 0 ? BoundaryType.ClassC : BoundaryType.ClassA)), 'BRAVO TMA 1'],
    ])('completes %s (#699)', async (_, bravo, name) => {
        const {unit, props} = await poweredUnit({airspaces: [...bravo(), ...SOUTH(2, 4, 6, 8)]});
        await unit.ticks(CALC_TICK);
        expect(names(props)).toEqual(['R2', 'R4', 'R6', 'R8', name]);
        expect(sectorCounts(props)).toEqual([1, 1, 1, 1, 2]);
        const key = props.nearestSua.list()[4].area.key;

        await unit.ticks(20 * CALC_TICK);
        expect(names(props)).toEqual(['R2', 'R4', 'R6', 'R8', name]);
        expect(sectorCounts(props)).toEqual([1, 1, 1, 1, 4]);
        expect(props.nearestSua.rankOf(key)).toBe(5);
        expect(props.nearestSua.areaOf(key)).toBe(props.nearestSua.list()[4].area);
        expect(radii(unit)).toEqual([25, 25]); //One period has passed; the list's own circle did not grow
        expect(unit.errors).toEqual([]);
    });

    it('gives no area for a key that is not in the list', async () => {
        const {unit, props} = await poweredUnit({airspaces: SOUTH(2, 4)});
        await unit.ticks(CALC_TICK);
        expect(props.nearestSua.areaOf('no such area')).toBeNull();
    });

    it('takes distance and bearing from a sector that came in (#699)', async () => {
        //The nearest corner of the second sector is 25.3 NM from HOME, outside the circle
        const {unit, props} = await poweredUnit({
            airspaces: [box('BRAVO', 0, 11, 20, 21), box('BRAVO', 20, 22, 15.5, 16.5), ...SOUTH(2, 4, 6, 8)],
        });
        await unit.ticks(CALC_TICK);
        const bravo = props.nearestSua.list()[4];
        expect(sectorCounts(props)).toEqual([1, 1, 1, 1, 1]);
        await unit.ticks(6 * CALC_TICK);
        expect(sectorCounts(props)).toEqual([1, 1, 1, 1, 2]);

        //9.5 NM east, no jump: 20.0 NM due north to the first sector, 10.5 NM east and 15.5 NM north to the second
        moveAircraft(HOME.lat, HOME.lon + EAST_NM(9.5, HOME.lat));
        await unit.ticks(CALC_TICK);
        expect(radii(unit)).toEqual([25]); //Before the next search
        expect(props.nearestSua.list()[4]).toBe(bravo);
        expect(Math.abs(bravo.distanceNm - 18.7)).toBeLessThan(0.1);
        expect(Math.abs(bravo.bearingTrue! - 34.1)).toBeLessThan(0.5);
    });

    // The sector counts from the answer that brought it, not from the next calculation tick
    it('refreshes distance and bearing as soon as a sector comes in (#699)', async () => {
        const {unit, props} = await poweredUnit({
            airspaces: [box('BRAVO', 0, 11, 20, 21), box('BRAVO', 20, 22, 15.5, 16.5), ...SOUTH(2, 4, 6, 8)],
        });
        await unit.ticks(CALC_TICK);
        moveAircraft(HOME.lat, HOME.lon + EAST_NM(9.5, HOME.lat));
        const bravo = props.nearestSua.list()[4];
        let before = NaN;
        for (let i = 0; i < 8 * CALC_TICK && bravo.area.sectors.length === 1; i++) {
            before = bravo.distanceNm;
            await unit.ticks();
        }
        expect(bravo.area.sectors).toHaveLength(2);
        expect(Math.abs(before - 20)).toBeLessThan(0.1);
        expect(Math.abs(bravo.distanceNm - 18.7)).toBeLessThan(0.1);
        expect(Math.abs(bravo.bearingTrue! - 34.1)).toBeLessThan(0.5);
    });

    it('lists an area once when two of its parts are in the circle (#699)', async () => {
        //The third box joins the two others and lies outside the circle
        const {unit, props} = await poweredUnit({
            airspaces: [box('ALPHA', -11, -9, 21.5, 22.5), box('ALPHA', 9, 11, 21.5, 22.5), box('ALPHA', -1, 1, 25.5, 26.5), ...SOUTH(2, 4, 6, 24)],
        });
        await unit.ticks(CALC_TICK);
        expect(names(props)).toEqual(['R2', 'R4', 'R6', 'ALPHA', 'ALPHA']);
        expect(sectorCounts(props)).toEqual([1, 1, 1, 1, 1]);

        //The order changes only with a search
        await unit.ticks(15 * CALC_TICK);
        expect(radii(unit)).toEqual([25]);
        expect(names(props)).toEqual(['R2', 'R4', 'R6', 'ALPHA', 'ALPHA']);

        await unit.ticks(CALC_TICK);
        expect(radii(unit)).toEqual([25, 25]);
        expect(names(props)).toEqual(['R2', 'R4', 'R6', 'ALPHA', 'R24']);
        expect(sectorCounts(props)).toEqual([1, 1, 1, 3, 1]);
        expect(props.nearestSua.isComplete()).toBe(true);
    });

    // The completion knows the two parts as one area at the next periodic search, which then finds only four areas
    it('grows its radius when two parts of one area leave it with four areas (#699)', async () => {
        const {unit, props} = await poweredUnit({
            airspaces: [box('ALPHA', -11, -9, 21.5, 22.5), box('ALPHA', 9, 11, 21.5, 22.5), box('ALPHA', -1, 1, 25.5, 26.5), ...SOUTH(2, 4, 6, 40)],
        });
        await unit.ticks(16 * CALC_TICK);
        expect(names(props)).toEqual(['R2', 'R4', 'R6', 'ALPHA', 'ALPHA']);
        expect(radii(unit)).toEqual([25]);

        await unit.ticks(CALC_TICK);
        expect(names(props)).toEqual(['R2', 'R4', 'R6', 'ALPHA']);
        expect(props.nearestSua.isComplete()).toBe(false);

        await unit.ticks(CALC_TICK);
        expect(radii(unit)).toEqual([25, 25, 50]);
        expect(names(props)).toEqual(['R2', 'R4', 'R6', 'ALPHA', 'R40']);
        expect(props.nearestSua.isComplete()).toBe(true);
    });

    // SUA 1 holds its area by the key
    it('keeps the nearer of two parts of one area, with its key (#699)', async () => {
        //The parts are 21.1 and 23.3 NM away
        const {unit, props} = await poweredUnit({
            airspaces: [box('ALPHA', 9, 11, 21.5, 22.5), box('ALPHA', -10, -8, 19.5, 20.5), box('ALPHA', -1, 1, 25.5, 26.5), ...SOUTH(2, 4, 6, 24)],
        });
        await unit.ticks(CALC_TICK);
        expect(names(props)).toEqual(['R2', 'R4', 'R6', 'ALPHA', 'ALPHA']);
        const [nearer, farther] = props.nearestSua.list().slice(3);
        expect(Math.abs(nearer.distanceNm - 21.1)).toBeLessThan(0.1);
        expect(Math.abs(farther.distanceNm - 23.3)).toBeLessThan(0.1);
        expect(nearer.area.key).not.toBe(farther.area.key);

        await unit.ticks(16 * CALC_TICK);
        expect(names(props)).toEqual(['R2', 'R4', 'R6', 'ALPHA', 'R24']);
        expect(props.nearestSua.rankOf(nearer.area.key)).toBe(4);
        expect(props.nearestSua.rankOf(farther.area.key)).toBeNull();
    });

    // Each step hands over the boundaries of the class around, so an area that no page shows is not searched
    it('completes only the five areas of the list (#699)', async () => {
        const {unit, props} = await poweredUnit({airspaces: [...BRAVO(12, 21, 30), ...SOUTH(2, 4, 6, 8, 10)]});
        await unit.ticks(20 * CALC_TICK);
        expect(names(props)).toEqual(['R2', 'R4', 'R6', 'R8', 'R10']);
        expect(radii(unit)).toEqual([25, 25]); //BRAVO lies in both circles, at rank 6
        expect(unit.navdata.boundarySearches.filter(s => s.mask === 1 << BoundaryType.ClassB)).toEqual([]);
    });

    // Spec, "Which area is searched": the order of the completion is the list's
    it('completes the nearer of its areas first (#699)', async () => {
        //Both areas have a sector beyond the circle; the farther one is the first one in the navdata
        const row = (name: string, type: BoundaryType, ...distances: number[]) => distances.map(d => square(name, d, HOME, type));
        const {unit, props} = await poweredUnit({airspaces: [
            ...row('FAR', BoundaryType.ClassB, 20, 29), ...row('NEAR', BoundaryType.ClassC, -17, -26), ...SOUTH(2, 4, 6),
        ]});
        await unit.ticks(15 * CALC_TICK);

        expect(names(props)).toEqual(['R2', 'R4', 'R6', 'NEAR', 'FAR']);
        expect(sectorCounts(props)).toEqual([1, 1, 1, 2, 2]);
        const masks = unit.navdata.boundarySearches.map(s => s.mask).filter(mask => [1 << BoundaryType.ClassB, 1 << BoundaryType.ClassC].includes(mask));
        expect(masks.filter((mask, i) => mask !== masks[i - 1])).toEqual([1 << BoundaryType.ClassC, 1 << BoundaryType.ClassB]);
    });

    // After a search the completion is asked for the areas of the new list, not for those of an older one
    it('puts the sectors that come in into the present list after a jump to another region (#699)', async () => {
        const destination = {lat: HOME.lat, lon: HOME.lon + EAST_NM(120, HOME.lat)};
        const region = (prefix: string, at: { lat: number, lon: number }) => [
            ...[3, 5, 7, 9].map(d => square(`${prefix}-R${d}`, -d, at)), ...[12, 21, 30].map(d => square(`${prefix}-B`, d, at, BoundaryType.ClassB)),
        ];
        const {unit, props} = await poweredUnit({airspaces: [...region('OLD', HOME), ...region('NEW', destination)]});
        await unit.ticks(2 * CALC_TICK);
        expect(names(props)).toEqual(['OLD-R3', 'OLD-R5', 'OLD-R7', 'OLD-R9', 'OLD-B']);
        expect(sectorCounts(props)).toEqual([1, 1, 1, 1, 2]); // Precondition: the search for the rest still runs

        moveAircraft(destination.lat, destination.lon);
        await unit.ticks(15 * CALC_TICK);

        expect(names(props)).toEqual(['NEW-R3', 'NEW-R5', 'NEW-R7', 'NEW-R9', 'NEW-B']);
        expect(sectorCounts(props)).toEqual([1, 1, 1, 1, 3]);
        expect(radii(unit)).toEqual([25, 25]); // Precondition: no search of the list but the jump's has replaced the list
    });

    // #699: the list's search runs inside the gate it shares with the alert and the completion. A boundary that cannot be built
    // in a later frame, inside requestAnimationFrame, must reject the search, or the gate stays closed and no warning comes
    it('reports a boundary that cannot be built, after which the alert and the list search on (#699)', async () => {
        const destination = {lat: HOME.lat + NM(60), lon: HOME.lon};
        //The bad one is the last of the answer. Nothing lies within the circle of the alert, 5 NM at rest
        const {unit, props} = await poweredUnitWithAlert({airspaces: [
            ...SOUTH(10, 12, 14, 16), square('BAD', -20),
            box('AROUND', -1, 1, 59, 61, BoundaryType.Restricted), ...[10, 12, 14, 16].map(d => square(`DEST${d}`, d, destination)),
        ]});
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        //Each boundary takes the whole budget of a frame, so that the bad one is built in a later frame than the first
        let now = 0;
        vi.spyOn(performance, 'now').mockImplementation(() => now);
        const cache = DefaultLodBoundaryCache.getCache();
        const get = cache.get.bind(cache);
        let thrown = 0;
        vi.spyOn(cache, 'get').mockImplementation(facility => {
            now += 1;
            if (facility.name === 'BAD' && thrown === 0) {
                thrown++;
                throw new Error('BAD cannot be built');
            }
            return get(facility);
        });
        await unit.ticks(3 * CALC_TICK);
        expect(thrown).toBe(1);
        expect(unit.errors.map(e => e.message)).toEqual(['BAD cannot be built']);

        moveAircraft(destination.lat, destination.lon);
        await unit.ticks(20 * CALC_TICK);

        expect(props.messageHandler.getMessages().map(m => m.message.slice(0, 2).join('/'))).toContain(`Inside SUA/${'AROUND'.padEnd(16, ' ')} REST`);
        expect(names(props)).toEqual(['AROUND', 'DEST10', 'DEST12', 'DEST14', 'DEST16']);
        expect(unit.errors).toHaveLength(1);
    });

    // The sim hands an answer over in one piece and stalls the frame, so two must never come at once
    it('never lets two searches of the alert, the list and the completion wait at the same time (#699)', async () => {
        const row = (name: string, type: BoundaryType, east: number, south: boolean) => [3, 12, 21, 30, 39, 48].map(d =>
            south ? box(name, east, east + 2, -d - 1, -d, type) : box(name, east, east + 2, d, d + 1, type));
        const {client, sessions, most} = countingClient([
            ...row('ALPHA', BoundaryType.ClassB, -1, false), ...row('BRAVO', BoundaryType.ClassC, 4, false),
            ...row('CHARLIE', BoundaryType.ClassC, -1, true), ...SOUTH(5, 7, 9),
        ], 1500);
        //With the alert on: both it and the list want the areas
        const {unit, props} = await poweredUnitWithAlert({facilityClient: client});
        await unit.ticks(120 * SECOND);

        expect(most()).toBe(1);
        //The alert and the list each search by the filter of the airspaces, on a session of their own
        expect(sessions.filter(s => s.mask === SUA_SEARCH_FILTER && s.count > 2)).toHaveLength(2);
        expect(sessions.filter(s => [1 << BoundaryType.ClassB, 1 << BoundaryType.ClassC].includes(s.mask) && s.count > 10)).toHaveLength(1);
        expect(sectorCounts(props).filter(count => count === 6)).toHaveLength(3);
        expect(unit.errors).toEqual([]);
    });

    // Review Focus 3
    it('completes its areas again after a power cycle (#699)', async () => {
        const {unit, props} = await poweredUnit({airspaces: [...BRAVO(10, 19, 28, 37), ...SOUTH(2, 4, 6, 8)]});
        await unit.ticks(3 * CALC_TICK);
        expect(sectorCounts(props)).toEqual([1, 1, 1, 1, 2]);
        const before = suaSearches(unit).length;

        await powerCycleToFrame(unit);
        await unit.ticks(25 * CALC_TICK);

        expect(radii(unit)[before]).toBe(25);
        expect(names(props)).toEqual(['R2', 'R4', 'R6', 'R8', 'BRAVO']);
        expect(sectorCounts(props)).toEqual([1, 1, 1, 1, 4]);
        expect(unit.errors).toEqual([]);
    });

    // Review Focus 4
    it('goes on completing after a failed search of the list (#699)', async () => {
        //Ten sectors: the search for them takes more steps than the seconds between two searches of the list
        const {client, fail} = failingClient([...BRAVO(10, 19, 28, 37, 46, 55, 64, 73, 82, 91), ...SOUTH(2, 4, 6, 8)]);
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {unit, props} = await poweredUnit({facilityClient: client});
        await unit.ticks(CALC_TICK);
        const list = props.nearestSua.list();
        expect(names(props)).toEqual(['R2', 'R4', 'R6', 'R8', 'BRAVO']);

        fail(true);
        await unit.ticks(16 * CALC_TICK);
        expect(unit.errors.map(e => e.message)).toEqual(['the boundary search failed']);
        const atFailure = sectorCounts(props)[4];
        expect(atFailure).toBeGreaterThan(2);
        expect(atFailure).toBeLessThan(10);
        expect(props.nearestSua.list()).toBe(list);

        //Before the next search of the list, 16 s after the failed one
        await unit.ticks(10 * CALC_TICK);
        expect(props.nearestSua.list()).toBe(list);
        expect(sectorCounts(props)).toEqual([1, 1, 1, 1, 10]);
        expect(unit.errors).toHaveLength(1);
    });
});
