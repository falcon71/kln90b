// @vitest-environment happy-dom
import {beforeEach, describe, expect, it} from 'vitest';
import {EventBus, Facility, ICAO} from '@microsoft/msfs-sdk';
import {ActualFacilityClient, KLNFacilityLoader} from '@klncore/data/navdata/KLNFacilityLoader';
import {KLNFacilityRepository} from '@klncore/data/navdata/KLNFacilityRepository';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {airport} from '@klncore/testing/navdata/builders';
import {clearStatic} from '@klncore/testing/sim/staticCaches';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {KLNMagvar} from '@klncore/data/navdata/KLNMagvar';
import {ReferenceAirportSearch} from '../../../src/data/navdata/ReferenceAirport';
import {KLN89BMagvar} from '../../../src/data/navdata/KLN89BMagvar';
import {MAX_USER_WAYPOINTS} from '../../../src/settings/KLN89BUserWaypoints';

/** The unit's model, never ticked: its own variation is 0, so only the variation at the airport turns the radial */
function autoMagvar(): KLNMagvar {
    return new KLNMagvar(() => ({lat: 0, lon: 0}), {userMagvar: 0, obsWaypoint: () => null});
}

beforeEach(() => {
    clearStatic(KLNFacilityRepository, 'INSTANCE', false);
    coreSimEnv().magvar = () => 0;
});

function searchOver(database: Facility[], user: Facility[] = [], magvar: KLNMagvar = autoMagvar()): ReferenceAirportSearch {
    const repo = KLNFacilityRepository.getRepository(new EventBus(), MAX_USER_WAYPOINTS);
    user.forEach(f => repo.add(f));
    return new ReferenceAirportSearch(new KLNFacilityLoader(new MemoryFacilityClient(database) as unknown as ActualFacilityClient, repo), magvar);
}

// The airports lie on the equator, where a degree of longitude is 60.107 NM (the SDK's earth radius, 6378100 m) and the bearing between two of them is 90 or 270.
describe('ReferenceAirportSearch', () => {
    it('takes the nearer of two airports; the position due east gives the radial 090 minus the east variation at the airport', async () => {
        //East: magnetic = true - variation. The variation depends on the place: 5 at the airport (longitude 10), 6 at the position
        coreSimEnv().magvar = (_lat, lon) => lon - 5;
        const found = await searchOver([airport('NEAR', 0, 10), airport('FARR', 0, 8)]).find(0, 11);
        expect(found!.ident).toBe('NEAR');
        expect(found!.radialMag).toBe(85);
        expect(found!.distanceNm).toBeCloseTo(60.107368, 5);
    });

    it('takes a manual variation for the airport: the radial 090 true is 070 magnetic with 20 E (4-47; design of session 13, section 3b)', async () => {
        coreSimEnv().magvar = () => -7;
        const manual = new KLN89BMagvar(() => ({lat: 0, lon: 0}), {userMagvar: 20, manual: true, setSincePowerOn: true, obsWaypoint: () => null}, () => null);
        const found = await searchOver([airport('NEAR', 0, 10)], [], manual).find(0, 11);
        expect(found!.radialMag).toBe(70);
    });

    it('adds a west variation: the radial 090 true is 097 magnetic', async () => {
        coreSimEnv().magvar = () => -7;
        const found = await searchOver([airport('NEAR', 0, 10)]).find(0, 11);
        expect(found!.radialMag).toBe(97);
    });

    it('rounds the magnetic radial to the nearest degree: 84.6 is 85, 84.4 is 84', async () => {
        coreSimEnv().magvar = () => 5.4; //090 - 5.4 = 84.6
        expect((await searchOver([airport('NEAR', 0, 10)]).find(0, 11))!.radialMag).toBe(85);
        coreSimEnv().magvar = () => 5.6; //090 - 5.6 = 84.4
        expect((await searchOver([airport('NEAR', 0, 10)]).find(0, 11))!.radialMag).toBe(84);
    });

    it('reads 360 for north and wraps below 1', async () => {
        coreSimEnv().magvar = () => 0;
        const found = await searchOver([airport('SOUT', 0, 10)]).find(1, 10);
        expect(found!.radialMag).toBe(360);
        coreSimEnv().magvar = () => 90; //090 true - 90 = 0 -> 360
        const east = await searchOver([airport('SOUT', 0, 10)]).find(0, 11);
        expect(east!.radialMag).toBe(360);
    });

    it('is null without an airport within 200 NM', async () => {
        // 4 degrees of longitude are 240.4 NM
        expect(await searchOver([airport('AWAY', 0, 10)]).find(0, 14)).toBeNull();
    });

    it('finds an airport 3 degrees of longitude (180.3 NM) away', async () => {
        const found = await searchOver([airport('EDGE', 0, 10)]).find(0, 13);
        expect(found!.ident).toBe('EDGE');
        expect(found!.distanceNm).toBeCloseTo(180.322103, 5);
    });

    it('leaves out a user airport of the repository, though it is nearer', async () => {
        const icaoStruct = ICAO.value('A', 'XX', '', 'USRA');
        const user = {...airport('USRA', 0, 10.5), icaoStruct, icao: ICAO.valueToStringV1(icaoStruct), region: 'XX'};
        const found = await searchOver([airport('DBAS', 0, 10)], [user]).find(0, 11);
        expect(found!.ident).toBe('DBAS');
        expect(found!.distanceNm).toBeCloseTo(60.107368, 5);
    });

    it('has no radial at the airport itself', async () => {
        const found = await searchOver([airport('HERE', 12, 34)]).find(12, 34);
        expect(found).toEqual({ident: 'HERE', radialMag: null, distanceNm: 0});
    });
});
