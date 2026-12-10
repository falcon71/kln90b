import {afterEach, describe, expect, it, vi} from 'vitest';
import {BoundaryFacility, BoundaryType, FacilitySearchType} from '@microsoft/msfs-sdk';
import {airspace, circularAirspace} from '@klncore/testing/navdata/airspaces';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {ActualFacilityClient} from '@klncore/data/navdata/KLNFacilityLoader';
import {BootOptions, HeadlessUnit} from '../harness/boot';
import {HOME, powerCycleToFrame, poweredUnit as poweredUnitWithAlert} from '../harness/pages';
import {CALC_TICK, moveAircraft, NM} from '../harness/nearest';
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

const names = (props: PageProps) => props.nearestSua.list().map(sua => sua.area.name);

/** The searches of the SUA list: those with its filter, every other boundary search of the unit has its own */
const suaSearches = (unit: HeadlessUnit) => unit.navdata.boundarySearches.filter(s => s.mask === SUA_SEARCH_FILTER);
const radii = (unit: HeadlessUnit) => suaSearches(unit).map(s => Math.round(s.radiusNm));

/** Five areas north of HOME at 30 to 150 NM: the radius grows to 200 NM over four calculation ticks */
const FAR = () => [30, 60, 90, 120, 150].map(d => square(`FAR${d}`, d));

/** A client over the memory navdata whose boundary searches reject while `failing` is true */
function failingClient(airspaces: BoundaryFacility[]): { base: MemoryFacilityClient, client: ActualFacilityClient, fail: (on: boolean) => void } {
    const base = new MemoryFacilityClient([], airspaces);
    let failing = false;
    const client = Object.assign(Object.create(base), {
        startNearestSearchSessionWithIcaoStructs: async (type: FacilitySearchType) => {
            const session = await base.startNearestSearchSessionWithIcaoStructs(type);
            if (type === FacilitySearchType.Boundary) {
                const search = (session as any).searchNearest.bind(session);
                (session as any).searchNearest = (...args: unknown[]) => failing ? Promise.reject(new Error('the boundary search failed')) : search(...args);
            }
            return session;
        },
    }) as ActualFacilityClient;
    return {base, client, fail: on => failing = on};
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
