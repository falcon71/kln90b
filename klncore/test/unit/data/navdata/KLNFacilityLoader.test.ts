import {beforeEach, describe, expect, it} from 'vitest';
import {
    AirportFacility, BitFlags, EventBus, Facility, FacilitySearchType, FacilityType, ICAO, IcaoValue, NearestAirportFilteredSearchSession,
    NearestIcaoSearchSessionDataType, NearestSearchSession, RunwaySurfaceType, UnitType, UserFacility,
    UserFacilityType,
} from '@microsoft/msfs-sdk';
import {ActualFacilityClient, KLNFacilityLoader} from '../../../../src/data/navdata/KLNFacilityLoader';
import {KLNFacilityRepository} from '../../../../src/data/navdata/KLNFacilityRepository';
import {MemoryFacilityClient} from '../../../../testing/navdata/MemoryFacilityClient';
import {airport, intersection, ndb, userAirport, vor} from '../../../../testing/navdata/builders';
import {clearStatic} from '../../../../testing/sim/staticCaches';

/** The limit of user waypoints these tests pass to the repository */
const MAX_USER_WAYPOINTS = 250;

beforeEach(() => clearStatic(KLNFacilityRepository, 'INSTANCE', false));

/** A fresh repository on its own bus, and a loader over it and the given database facilities */
function setup(database: Facility[], user: Facility[] = []): { repo: KLNFacilityRepository, loader: KLNFacilityLoader } {
    const repo = KLNFacilityRepository.getRepository(new EventBus(), MAX_USER_WAYPOINTS);
    user.forEach(f => repo.add(f));
    const loader = new KLNFacilityLoader(new MemoryFacilityClient(database) as unknown as ActualFacilityClient, repo);
    return {repo, loader};
}

/** A supplemental waypoint (region XX) */
const sup = (ident: string, lat: number, lon: number): UserFacility => ({
    icao: '', icaoStruct: ICAO.value('U', 'XX', '', ident), name: '', lat, lon, region: 'XX', city: '',
    isTemporary: false, userFacilityType: UserFacilityType.LAT_LONG,
} as unknown as UserFacility);

/** "ABC V XX": ident, ICAO type letter and region, so a result list reads as what the pilot would see */
const describeIcao = (icao: IcaoValue) => `${icao.ident} ${icao.type} ${icao.region}`.trim();

describe('KLNFacilityLoader.searchByIdentWithIcaoStructs', () => {
    // KLN 90B 3-21: scanning visits the waypoints in alphanumeric order, and the scan list is built from these search results.
    // The user waypoints (region XX) come from the repository and the others from the sim database; the two lists
    // have to be merged into one sorted list. The unit's searches always use a prefix of at least one character
    // (the scan list starts with the characters 0 to Z).
    it('merges user waypoints and database facilities in ident order (e1e75d0)', async () => {
        const repo = KLNFacilityRepository.getRepository(new EventBus(), MAX_USER_WAYPOINTS);
        repo.add(vor('AAA', 47, 8, {region: 'XX'}));
        repo.add(vor('AAC', 47.1, 8, {region: 'XX'}));
        const loader = new KLNFacilityLoader(new MemoryFacilityClient([vor('AAB', 47.2, 8)]) as unknown as ActualFacilityClient, repo);

        const results = await loader.searchByIdentWithIcaoStructs(FacilitySearchType.Vor, 'A', 100);

        expect(results.map(icao => icao.ident)).toEqual(['AAA', 'AAB', 'AAC']);
        expect(results.map(icao => icao.region)).toEqual(['XX', 'K1', 'XX']);
    });

    // KLN 90B 3-21: numbers are lower in order than letters, so K98 comes before KAAF. The merged list keeps that order
    // across both sources.
    it('puts numbers before letters across user and database waypoints (KLN 90B 3-21)', async () => {
        const {loader} = setup(
            [airport('KAAB', 47, 8), airport('K99', 47, 8)],
            [userAirport('KAAF', 47, 8), userAirport('K98', 47, 8)],
        );

        const results = await loader.searchByIdentWithIcaoStructs(FacilitySearchType.Airport, 'K', 100);

        expect(results.map(describeIcao)).toEqual(['K98 A XX', 'K99 A', 'KAAB A', 'KAAF A XX']);
    });

    // KLN 90B 3-21: each waypoint type page scans its own type (step 1 selects APT, VOR, NDB, INT or SUP). The user waypoints
    // of the other types stay out of a type's list. FacilitySearchType.All is the search of the waypoint entry, which
    // takes an identifier of any type (KLN 90B 3-14).
    describe('a user waypoint of each type', () => {
        const user = () => [
            userAirport('ABA', 47, 8),
            vor('ABV', 47, 8, {region: 'XX'}),
            ndb('ABN', 47, 8, {region: 'XX'}),
            intersection('ABI', 47, 8, {region: 'XX'}),
            sup('ABS', 47, 8),
        ];

        it.each([
            ['Airport', FacilitySearchType.Airport, ['ABA']],
            ['Vor', FacilitySearchType.Vor, ['ABV']],
            ['Ndb', FacilitySearchType.Ndb, ['ABN']],
            ['Intersection', FacilitySearchType.Intersection, ['ABI']],
            ['User', FacilitySearchType.User, ['ABS']],
            ['All', FacilitySearchType.All, ['ABA', 'ABI', 'ABN', 'ABS', 'ABV']],
        ])('is found only by the search of its type: %s (KLN 90B 3-21, 3-14)', async (_name, type, idents) => {
            const {loader} = setup([], user());

            const results = await loader.searchByIdentWithIcaoStructs(type, 'AB', 100);

            expect(results.map(icao => icao.ident)).toEqual(idents);
        });
    });

    // KLN 90B 3-14, KLN 90B 3-21: the search offers the waypoints that begin with the characters entered so far
    it('finds a user waypoint by the start of its ident, not by a match inside it (KLN 90B 3-14)', async () => {
        const {loader} = setup([], [sup('XAB', 47, 8), sup('AB', 47, 8), sup('ABC', 47, 8), sup('A', 47, 8)]);

        const results = await loader.searchByIdentWithIcaoStructs(FacilitySearchType.User, 'AB', 100);

        expect(results.map(icao => icao.ident)).toEqual(['AB', 'ABC']);
    });

    // The database answers at most maxItems, the repository adds every match on top. The waypoint entry asks for one
    // result (WaypointEditor.onCharChanged) and the scan list for a block; both take what comes.
    it('returns every user waypoint match beyond maxItems (characterization)', async () => {
        const {loader} = setup([vor('ABA', 47, 8), vor('ABB', 47, 8)], [vor('ABC', 47, 8, {region: 'XX'}), vor('ABD', 47, 8, {region: 'XX'})]);

        const results = await loader.searchByIdentWithIcaoStructs(FacilitySearchType.Vor, 'AB', 1);

        expect(results.map(describeIcao)).toEqual(['ABA V K1', 'ABC V XX', 'ABD V XX']);
    });
});

describe('KLNFacilityLoader.findNearestFacilitiesByIdent', () => {
    // KLN 90B 3-15: the Duplicate Waypoint page lists every waypoint with the entered identifier, the one closest to the
    // aircraft first. A user waypoint with the identifier of a database waypoint of another type is one of them.
    // Distances from N47 E8 along the meridian: the user VOR 6 NM, the NDB 30 NM, the intersection 120 NM.
    it('lists every waypoint with exactly that ident from both sources, nearest first (KLN 90B 3-15)', async () => {
        const {loader} = setup(
            [ndb('D', 47.5, 8), intersection('D', 49, 8), vor('DA', 47.01, 8)],
            [vor('D', 47.1, 8, {region: 'XX'})],
        );

        const found = await loader.findNearestFacilitiesByIdent(FacilitySearchType.All, 'D', 47, 8, 99);

        expect(found.map(f => describeIcao(f.icaoStruct))).toEqual(['D V XX', 'D N K1', 'D W K1']);
    });

    // Same rule with the user waypoint farthest away, so that the order of the two sources cannot give the answer, and
    // with one waypoint south of the aircraft, so that the answer is the distance from the aircraft and not the
    // latitude or the distance from 0/0. Distances from N47 E8: the database intersection 12 NM north, the database VOR
    // 60 NM south, the user NDB 120 NM north.
    it('orders waypoints with the same ident by their distance from the aircraft, north or south (KLN 90B 3-15)', async () => {
        const {loader} = setup(
            [vor('D', 46, 8), intersection('D', 47.2, 8)],
            [ndb('D', 49, 8, {region: 'XX'})],
        );

        const found = await loader.findNearestFacilitiesByIdent(FacilitySearchType.All, 'D', 47, 8, 99);

        expect(found.map(f => describeIcao(f.icaoStruct))).toEqual(['D W K1', 'D V K1', 'D N XX']);
    });

    it('finds nothing for an ident that only begins another ident (KLN 90B 3-15)', async () => {
        const {loader} = setup([vor('DA', 47.01, 8)], [sup('DB', 47, 8)]);

        expect(await loader.findNearestFacilitiesByIdent(FacilitySearchType.All, 'D', 47, 8, 99)).toEqual([]);
    });
});

describe('KLNFacilityLoader.getFacility', () => {
    // A user waypoint and a database waypoint may share ident and type (a user VOR ABC and the database VOR ABC, for
    // example after a database update brings a new VOR). They are two waypoints: the region XX in the ICAO keeps them apart.
    it('gets a user waypoint and a database waypoint with the same ident and type each by its own ICAO (characterization)', async () => {
        const user = vor('ABC', 47, 8, {region: 'XX'});
        const {loader} = setup([vor('ABC', 48, 9)], [user]);

        const fromRepo = await loader.getFacility(FacilityType.VOR, ICAO.value('V', 'XX', '', 'ABC'));
        const fromDatabase = await loader.getFacility(FacilityType.VOR, ICAO.value('V', 'K1', '', 'ABC'));

        expect(fromRepo).toBe(user);
        expect([fromDatabase.lat, fromDatabase.lon]).toEqual([48, 9]);
    });

    it('answers a list of facilities of several types from both sources in the order asked (characterization)', async () => {
        const user = vor('ABC', 47, 8, {region: 'XX'});
        const known = vor('ABC', 48, 9);
        const beacon = ndb('NDB', 47, 8);
        const {loader} = setup([known, beacon], [user]);

        const result = await loader.getFacilities([beacon.icaoStruct, known.icaoStruct, user.icaoStruct]);

        expect(result).toEqual([beacon, known, user]);
    });

    it('answers a known facility from either source (characterization)', async () => {
        const user = vor('ABC', 47, 8, {region: 'XX'});
        const beacon = ndb('NDB', 47, 8);
        const {loader} = setup([beacon], [user]);

        await expect(loader.tryGetFacility(FacilityType.NDB, beacon.icaoStruct)).resolves.toEqual(beacon);
        await expect(loader.tryGetFacility(FacilityType.VOR, user.icaoStruct)).resolves.toBe(user);
    });

    it('rejects a facility that is in neither source (characterization)', async () => {
        const {loader} = setup([vor('ABC', 48, 9)]);

        await expect(loader.getFacility(FacilityType.VOR, ICAO.value('V', 'K1', '', 'NONE'))).rejects.toThrow();
    });

    // #564: the loader tells a user airport from the database airport of its ident, so the database airport's ICAO
    // is answered by the database while a user airport of the same ident exists
    it('loads the database airport by its ICAO while a user airport of the same ident exists (#564)', async () => {
        const database = airport('KAAA', 47, 8);
        const {loader} = setup([database], [userAirport('KAAA', 10, 8)]);

        const loaded = await loader.getFacility(FacilityType.Airport, database.icaoStruct);

        expect(loaded.lat).toBe(47);
    });

    // #564: a user-region ICAO is answered by the repository alone. The sim ignores the region it is asked with and
    // would answer with the database airport (sim, 2026-12-13).
    it('answers null for a user airport that the repository no longer has, not with the database airport (#564)', async () => {
        const {loader} = setup([airport('KAAA', 47, 8)]);

        await expect(loader.tryGetFacility(FacilityType.Airport, ICAO.value('A', 'XX', '', 'KAAA'))).resolves.toBeNull();
    });

    it('finds both the user airport and the database airport of one ident by the ident, nearest first (#564)', async () => {
        const {loader} = setup([airport('KAAA', 47, 8)], [userAirport('KAAA', 10, 8)]);

        const found = await loader.findNearestFacilitiesByIdent(FacilitySearchType.Airport, 'KAAA', 10, 8, 99);

        expect(found.map(f => f.lat)).toEqual([10, 47]);
    });

    // The sim's ident search returns an airport with an empty region, a load with the airport's own (K1)
    it('answers like the sim: the ident search gives the empty region, a load the airport\'s own (#564)', async () => {
        const client = new MemoryFacilityClient([airport('KAAA', 47, 8, {icaoRegion: 'K1'})]);

        const searched = await client.searchByIdentWithIcaoStructs(FacilitySearchType.Airport, 'KAAA');
        const loaded = await client.getFacility(FacilityType.Airport, searched[0]);

        expect(searched.map(i => i.region)).toEqual(['']);
        expect(loaded.icaoStruct.region).toBe('K1');
    });

    // The FacilityClient interface the SDK's FlightPathCalculator calls (WTFlightplanSync) promises null for a facility
    // that cannot be retrieved, and getFacilities a null in its place, so that one unknown fix does not fail the whole
    // batch. The siblings above answer known facilities.
    it('tryGetFacility answers null for a facility that is in neither source (#198)', async () => {
        const {loader} = setup([vor('ABC', 48, 9)]);

        await expect(loader.tryGetFacility(FacilityType.VOR, ICAO.value('V', 'K1', '', 'NONE'))).resolves.toBeNull();
    });

    it('getFacilities answers null in the place of a facility that is in neither source (#198)', async () => {
        const beacon = ndb('NDB', 47, 8);
        const {loader} = setup([beacon]);

        await expect(loader.getFacilities([beacon.icaoStruct, ICAO.value('N', 'K1', '', 'NONE')])).resolves.toEqual([beacon, null]);
    });

    it('getFacilitiesOfType answers null in the place of a facility that is in neither source (#198)', async () => {
        const beacon = ndb('NDB', 47, 8);
        const user = ndb('USR', 47, 8, {region: 'XX'});
        const {loader} = setup([beacon], [user]);

        await expect(loader.getFacilitiesOfType(FacilityType.NDB, [ICAO.value('N', 'K1', '', 'NONE'), beacon.icaoStruct, user.icaoStruct]))
            .resolves.toEqual([null, beacon, user]);
    });

    it('getFacilities keeps a facility of the user repository when another in the batch is unknown (#198)', async () => {
        const user = vor('ABC', 47, 8, {region: 'XX'});
        const {loader} = setup([], [user]);

        await expect(loader.getFacilities([ICAO.value('V', 'K1', '', 'NONE'), user.icaoStruct])).resolves.toEqual([null, user]);
    });
});

describe('KLNFacilityLoader nearest search sessions', () => {
    const RADIUS_M = UnitType.NMILE.convertTo(200, UnitType.METER);

    /** The idents added and removed by one search */
    async function search(session: NearestSearchSession<IcaoValue, IcaoValue>): Promise<{ added: string[], removed: string[] }> {
        const r = await session.searchNearest(47, 8, RADIUS_M, 10);
        return {added: r.added.map(i => i.ident).sort(), removed: r.removed.map(i => i.ident).sort()};
    }

    // KLN 90B 5-45: the nearest functions work with user-defined waypoints (the page says so for a unit without a database
    // cartridge), so a user VOR belongs in the nearest VOR list next to the database VORs.
    it('merges user waypoints into the nearest VOR list (KLN 90B 5-45)', async () => {
        const {loader} = setup([vor('DBV', 47.1, 8)], [vor('USV', 47.2, 8, {region: 'XX'})]);
        const session = await loader.startNearestSearchSessionWithIcaoStructs(FacilitySearchType.Vor);

        expect(await search(session)).toEqual({added: ['DBV', 'USV'], removed: []});
    });

    it('reports a deleted user VOR as removed (characterization)', async () => {
        const {repo, loader} = setup([], [vor('USV', 47.2, 8, {region: 'XX'})]);
        const session = await loader.startNearestSearchSessionWithIcaoStructs(FacilitySearchType.Vor);
        expect(await search(session)).toEqual({added: ['USV'], removed: []});
        expect(await search(session)).toEqual({added: [], removed: []});

        repo.remove(ICAO.value('V', 'XX', '', 'USV'));

        expect(await search(session)).toEqual({added: [], removed: ['USV']});
    });

    // KLN 89 3-33 (INT nearest list): the intersections come from the sim's database; a user intersection of the repository joins them
    it('opens a nearest intersection search over the sim', async () => {
        const {loader} = setup([intersection('NEAR', 47.1, 8), intersection('FAR', 47.3, 8)], [intersection('USI', 47.2, 8, {region: 'XX'})]);
        const session = await loader.startNearestSearchSessionWithIcaoStructs(FacilitySearchType.Intersection);

        expect((await search(session)).added).toEqual(['FAR', 'NEAR', 'USI']);
    });

    // The KLN 89's user waypoints live only in the repository: a USR facility the sim knows stays out
    it('opens a nearest user waypoint search over the repository alone', async () => {
        const {loader} = setup([sup('SIMUSR', 47.1, 8) as unknown as Facility], [sup('REPUSR', 47.2, 8)]);
        const session = await loader.startNearestSearchSessionWithIcaoStructs(FacilitySearchType.User);

        expect(await search(session)).toEqual({added: ['REPUSR'], removed: []});
    });

    // KLN 90B 3-22, KLN 90B 3-23: only airports with a runway of at least the SET 3 length qualify, and with HRD only hard runways.
    // A user airport created on APT 1 has an unknown runway (Apt1Page stores a length of -10 m). The pages do not say
    // what the nearest list does with it; the last test below records what the code does.
    // setExtendedAirportFilters takes the length in meters (the SET 3 value converted by NearestList).
    describe('the SET 3 criteria on user airports', () => {
        const hardMask = BitFlags.union(BitFlags.createFlag(RunwaySurfaceType.Asphalt), BitFlags.createFlag(RunwaySurfaceType.Concrete));
        const hardSoftMask = BitFlags.union(hardMask, BitFlags.createFlag(RunwaySurfaceType.Grass));
        const m = (ft: number) => UnitType.FOOT.convertTo(ft, UnitType.METER);
        const userAirports = () => [
            userAirport('UHRD', 47.1, 8, {runwayLengthFt: 3000, surface: RunwaySurfaceType.Asphalt}),
            userAirport('USFT', 47.2, 8, {runwayLengthFt: 3000, surface: RunwaySurfaceType.Grass}),
            userAirport('USHT', 47.3, 8, {runwayLengthFt: 1900, surface: RunwaySurfaceType.Asphalt}),
            unknownRunway('UNEW', 47.4, 8),
        ];

        /** The runway a user airport gets on APT 1 before APT 3 sets one (Apt1Page.buildAirportFacility) */
        function unknownRunway(ident: string, lat: number, lon: number): AirportFacility {
            const apt = userAirport(ident, lat, lon) as AirportFacility;
            return {...apt, runways: [{...apt.runways[0], length: -10, surface: RunwaySurfaceType.WrightFlyerTrack}]};
        }

        async function airportsFound(surfaceMask: number, minLengthFt: number): Promise<string[]> {
            const {loader} = setup([], userAirports());
            const session = await loader.startNearestSearchSessionWithIcaoStructs(FacilitySearchType.Airport) as unknown as NearestAirportFilteredSearchSession<NearestIcaoSearchSessionDataType.Struct>;
            session.setExtendedAirportFilters(surfaceMask, ~0, 3, m(minLengthFt));
            return (await search(session as unknown as NearestSearchSession<IcaoValue, IcaoValue>)).added;
        }

        it('HRD 2000 ft keeps only the hard runway of 3000 ft (KLN 90B 3-23)', async () => {
            expect(await airportsFound(hardMask, 2000)).toEqual(['UHRD']);
        });

        it('HRD SFT 2000 ft adds the soft runway of 3000 ft (KLN 90B 3-23)', async () => {
            expect(await airportsFound(hardSoftMask, 2000)).toEqual(['UHRD', 'USFT']);
        });

        it('HRD 1800 ft adds the hard runway of 1900 ft (KLN 90B 3-22)', async () => {
            expect(await airportsFound(hardMask, 1800)).toEqual(['UHRD', 'USHT']);
        });

        it('HRD SFT 1000 ft leaves out the airport with an unknown runway (characterization)', async () => {
            expect(await airportsFound(hardSoftMask, 1000)).toEqual(['UHRD', 'USFT', 'USHT']);
        });
    });
});

describe('KLNFacilityLoader airways', () => {
    const fixA = intersection('FIXAA', 47.0, 8.0);
    const fixB = intersection('FIXBB', 47.5, 8.5);
    const fixC = intersection('FIXCC', 48.0, 9.0);

    /** A loader over a sim client that knows the airway Y100 with the fixes A, B and C in this order */
    function airwayLoader(): KLNFacilityLoader {
        const client = new MemoryFacilityClient([fixA, fixB, fixC]);
        client.addAirway('Y100', [fixA, fixB, fixC]);
        return new KLNFacilityLoader(client as unknown as ActualFacilityClient, KLNFacilityRepository.getRepository(new EventBus(), MAX_USER_WAYPOINTS));
    }

    it("getAirway asks the sim's facility loader", async () => {
        const airway = await airwayLoader().getAirway('Y100', 0, fixB.icaoStruct);

        expect(airway.name).toBe('Y100');
        expect(airway.waypoints.map(w => w.icaoStruct.ident)).toEqual(['FIXAA', 'FIXBB', 'FIXCC']);
    });

    it('getAirway converts a V1 ICAO string like getFacility does', async () => {
        const airway = await airwayLoader().getAirway('Y100', 0, ICAO.valueToStringV1(fixC.icaoStruct));

        expect(airway.waypoints.map(w => w.icaoStruct.ident)).toEqual(['FIXAA', 'FIXBB', 'FIXCC']);
    });

    it('getAirway rejects when the sim has no such airway through the fix', async () => {
        await expect(airwayLoader().getAirway('Y200', 0, fixB.icaoStruct)).rejects.toThrow();
    });

    it('tryGetAirway resolves the airway, or null when the sim rejects', async () => {
        const loader = airwayLoader();

        expect((await loader.tryGetAirway('Y100', 0, fixA.icaoStruct))?.waypoints.map(w => w.icaoStruct.ident)).toEqual(['FIXAA', 'FIXBB', 'FIXCC']);
        await expect(loader.tryGetAirway('Y200', 0, fixA.icaoStruct)).resolves.toBeNull();
    });
});

// The KLN 89 trainer finds none of the coded approach fixes (CF12, MA12, FF05, RW27, D104U, D159G: terminal fixes whose
// ident has a digit) by its ident, but finds the named terminal fixes (PEENA, POBER, WAUKE) and the en-route D104G like
// any intersection (checks of 2026-11-26 and 2026-11-28). The sim's search returns them all.
describe('KLNFacilityLoader.searchByIdentWithIcaoStructs, coded terminal intersections (the KLN 89 trainer, 2026-11-28, #542)', () => {
    it('hides a terminal intersection with a digit in its ident (CF12) from the intersection search and the search of all types', async () => {
        const {loader} = setup([intersection('CF12', 47, 8, {airport: 'KPRC'}), intersection('CF13', 47.1, 8)]);
        expect((await loader.searchByIdentWithIcaoStructs(FacilitySearchType.Intersection, 'CF1')).map(describeIcao)).toEqual(['CF13 W K1']);
        expect((await loader.searchByIdentWithIcaoStructs(FacilitySearchType.All, 'CF1')).map(describeIcao)).toEqual(['CF13 W K1']);
    });

    it('finds a terminal intersection with an all-letter name (PEENA) like any intersection', async () => {
        const {loader} = setup([intersection('PEENA', 47, 8, {airport: 'KOSH'})]);
        expect((await loader.searchByIdentWithIcaoStructs(FacilitySearchType.Intersection, 'PEEN')).map(describeIcao)).toEqual(['PEENA W K1']);
    });

    it('finds an en-route intersection with digits (D104G)', async () => {
        const {loader} = setup([intersection('D104G', 47, 8)]);
        expect((await loader.searchByIdentWithIcaoStructs(FacilitySearchType.Intersection, 'D104')).map(describeIcao)).toEqual(['D104G W K1']);
    });

    // The sim gives terminal NDBs an airport too; only intersections are hidden
    it('finds a terminal NDB with a digit in its ident', async () => {
        const icaoStruct = ICAO.value('N', 'K1', 'KPRC', 'OM12');
        const terminalNdb = {...ndb('OM12', 47, 8), icaoStruct, icao: ICAO.valueToStringV1(icaoStruct)} as Facility;
        const {loader} = setup([terminalNdb]);
        expect((await loader.searchByIdentWithIcaoStructs(FacilitySearchType.Ndb, 'OM1')).map(icao => `${icao.ident} ${icao.type} ${icao.airport}`))
            .toEqual(['OM12 N KPRC']);
    });

    // The autofill of the ident entry asks for one result
    it('finds the first visible intersection behind coded terminal ones when asked for one result', async () => {
        const {loader} = setup([
            intersection('AAA1', 47, 8, {airport: 'KPRC'}), intersection('AAA2', 47, 8, {airport: 'KPRC'}), intersection('AAA3', 47, 8),
        ]);
        expect((await loader.searchByIdentWithIcaoStructs(FacilitySearchType.Intersection, 'A', 1)).map(describeIcao)).toEqual(['AAA3 W K1']);
    });

    it('fills maxItems behind a run of coded terminal ones', async () => {
        const {loader} = setup([
            ...['BA1', 'BA2', 'BA3'].map(i => intersection(i, 47, 8, {airport: 'KPRC'})),
            ...['BAD', 'BAE', 'BAF'].map(i => intersection(i, 47, 8)),
        ]);
        expect((await loader.searchByIdentWithIcaoStructs(FacilitySearchType.Intersection, 'B', 2)).map(icao => icao.ident)).toEqual(['BAD', 'BAE']);
    });

    // The longest run of coded terminal fixes between two visible idents in the navdata of AIRAC 2607 is about 1940
    // (prefix FD); the sim's search starts with them too
    it('finds the first visible intersection behind a run of 2000 coded terminal ones', async () => {
        const CH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        const facilities: Facility[] = [];
        for (let i = 0; i < 2000; i++) {
            facilities.push(intersection('FD' + CH[Math.floor(i / 1296)] + CH[Math.floor(i / 36) % 36] + CH[i % 36], 47 + i * 0.0001, 8, {airport: 'KPRC'}));
        }
        facilities.push(intersection('FDZZZ', 47, 8));
        const {loader} = setup(facilities);
        expect((await loader.searchByIdentWithIcaoStructs(FacilitySearchType.Intersection, 'FD', 1)).map(describeIcao)).toEqual(['FDZZZ W K1']);
    });

    // The widening runs only while the sim's answer was full, which a complete short answer is not
    it('asks the sim once when the answer is complete and nothing is hidden', async () => {
        const client = new MemoryFacilityClient([intersection('CAA', 47, 8), intersection('CAB', 47.1, 8)]);
        let calls = 0;
        const original = client.searchByIdentWithIcaoStructs.bind(client);
        client.searchByIdentWithIcaoStructs = (...args: Parameters<typeof original>) => {
            calls++;
            return original(...args);
        };
        const repo = KLNFacilityRepository.getRepository(new EventBus(), MAX_USER_WAYPOINTS);
        const loader = new KLNFacilityLoader(client as unknown as ActualFacilityClient, repo);
        expect((await loader.searchByIdentWithIcaoStructs(FacilitySearchType.Intersection, 'CA', 40)).map(describeIcao)).toEqual(['CAA W K1', 'CAB W K1']);
        expect(calls).toBe(1);
    });

    it('lists only the en-route intersection of an ident a coded terminal fix shares (KLN 90B 3-15)', async () => {
        const {loader} = setup([intersection('CF12', 47, 8, {airport: 'KPRC'}), intersection('CF12', 47.5, 8)]);
        const found = await loader.findNearestFacilitiesByIdent(FacilitySearchType.Intersection, 'CF12', 47, 8);
        expect(found.map(f => f.lat)).toEqual([47.5]);
    });

    // The scan list asks for the raw answer: it decides from its length whether the sim cut it
    it('leaves the unfiltered search raw', async () => {
        const {loader} = setup([intersection('CF12', 47, 8, {airport: 'KPRC'}), intersection('CF13', 47.1, 8)]);
        expect((await loader.searchByIdentWithIcaoStructsUnfiltered(FacilitySearchType.Intersection, 'CF1', 40)).map(describeIcao))
            .toEqual(['CF12 W K1', 'CF13 W K1']);
    });
});
