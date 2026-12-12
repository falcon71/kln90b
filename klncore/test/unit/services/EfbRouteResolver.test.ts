import {afterEach, beforeEach, describe, expect, it, Mock, vi} from 'vitest';
import {EventBus, Facility, FixTypeFlags, FlightPlanRoute, GeoPoint, ICAO, UserFacility, UserFacilityType} from '@microsoft/msfs-sdk';
import {EfbRouteResolver} from '../../../src/services/EfbRouteResolver';
import {KLNFacilityRepository} from '../../../src/data/navdata/KLNFacilityRepository';
import {SidStar} from '../../../src/data/navdata/SidStar';
import {buildIcao, buildIcaoStruct, TEMPORARY_WAYPOINT} from '../../../src/data/navdata/IcaoBuilder';
import {efbRoute} from '../../../testing/efb';
import {airport, intersection} from '../../../testing/navdata/builders';
import {approach, Leg, withProcedures} from '../../../testing/navdata/procedures';
import {MemoryFacilityClient} from '../../../testing/navdata/MemoryFacilityClient';
import {clearStatic} from '../../../testing/sim/staticCaches';

/** Names that no unit uses, so that no test of the resolver asserts a unit's text */
const TEST_NAMES = {
    approachName: (app: { name: string }) => 'APP ' + app.name,
    procedureName: (proc: { name: string }) => 'PROC ' + proc.name,
};

const kaaa = airport('KAAA', 47.0, 8.0);
const iaf = intersection('IAFAA', 47.35, 7.75);
const faf = intersection('FAFAA', 47.4, 8.15);
const map = intersection('MAPAA', 47.4, 8.05);
const mahp = intersection('MAHPA', 47.4, 7.9);
const kbbb = withProcedures(airport('KBBB', 47.4, 8.0), {
    approaches: [approach({
        type: ApproachType.APPROACH_TYPE_RNAV, runway: '27',
        transitions: [{name: 'IAFAA', legs: [Leg.IF(iaf, FixTypeFlags.IAF)]}],
        final: [Leg.TF(faf, FixTypeFlags.FAF), Leg.TF(map, FixTypeFlags.MAP)],
        missed: [Leg.HM(mahp, 270)],
    })],
});

/** A user facility of region XY, as the resolver makes and the repository holds them */
function userWaypoint(ident: string, lat: number, lon: number): UserFacility {
    return {
        icao: buildIcao('U', TEMPORARY_WAYPOINT, ident),
        icaoStruct: buildIcaoStruct('U', TEMPORARY_WAYPOINT, ident),
        name: '', lat, lon, region: TEMPORARY_WAYPOINT, city: '', isTemporary: false,
        userFacilityType: UserFacilityType.LAT_LONG,
    };
}

describe('EfbRouteResolver', () => {
    const facilities: Facility[] = [kaaa, kbbb, iaf, faf, map, mahp];
    let bus: EventBus;
    let onFull: Mock<() => void>;

    beforeEach(() => {
        clearStatic(KLNFacilityRepository, 'INSTANCE', false);
        bus = new EventBus();
        onFull = vi.fn<() => void>();
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        vi.restoreAllMocks();
        clearStatic(KLNFacilityRepository, 'INSTANCE', false);
    });

    const resolver = (repository: KLNFacilityRepository, approachesInstalled = true) => {
        const client = new MemoryFacilityClient(facilities) as any;
        return new EfbRouteResolver(client, repository, new SidStar(client, {coords: new GeoPoint(48, 9)} as any, TEST_NAMES),
                                    approachesInstalled, onFull);
    };

    const latLonRoute = (name?: string): FlightPlanRoute => {
        const route = efbRoute({enroute: [{lat: 47.1, lon: 8.1}]});
        if (name !== undefined) {
            route.enroute[0].fixIcao = {...route.enroute[0].fixIcao, ident: name};
        }
        return route;
    };

    it('a lat/lon leg becomes a temporary waypoint of region XY', async () => {
        const repository = KLNFacilityRepository.getRepository(bus, 500);

        const result = await resolver(repository).resolve(latLonRoute('FARMS'));

        expect(result.createdWaypoints.map(f => [f.icaoStruct.ident, f.icaoStruct.region, f.icaoStruct.type, f.region, f.lat, f.lon]))
            .toEqual([['FARM', 'XY', 'U', 'XY', 47.1, 8.1]]);
        expect(result.segments).toHaveLength(1);
        expect(result.segments[0]).toMatchObject({kind: 'user'});
        expect((result.segments[0] as { legs: { wpt: Facility }[] }).legs.map(l => l.wpt)).toEqual(result.createdWaypoints);
        expect(onFull).not.toHaveBeenCalled();
    });

    it('a lat/lon leg names a held waypoint', async () => {
        const repository = KLNFacilityRepository.getRepository(bus, 500);
        const held = userWaypoint('CUST', 46.5, 7.5);
        repository.add(held);
        const route = efbRoute({enroute: [{lat: 47.1, lon: 8.1}]});
        route.enroute[0].fixIcao = ICAO.value('U', 'XY', '', 'CUST');

        const result = await resolver(repository).resolve(route);

        expect(result.createdWaypoints).toEqual([]);
        expect(result.segments).toHaveLength(1);
        const segment = result.segments[0];
        expect(segment.kind).toBe('user');
        const wpt = (segment as { legs: { wpt: Facility }[] }).legs[0].wpt;
        expect(wpt).toBe(held);
        expect([wpt.lat, wpt.lon]).toEqual([46.5, 7.5]);
    });

    it('a full store calls the callback and reports the leg missing', async () => {
        const repository = KLNFacilityRepository.getRepository(bus, 1);
        repository.add(userWaypoint('FULL', 46.5, 7.5));

        const result = await resolver(repository).resolve(latLonRoute());

        expect(onFull).toHaveBeenCalledTimes(1);
        expect(result.segments).toEqual([{kind: 'missing', ident: 'CUST'}]);
        expect(result.createdWaypoints).toEqual([]);
    });

    describe('an approach in the route', () => {
        const route = () => efbRoute({
            destination: kbbb, approach: {type: ApproachType.APPROACH_TYPE_RNAV, runway: '27'}, approachTransition: 'IAFAA',
        });

        it('is invalid without approaches installed', async () => {
            const repository = KLNFacilityRepository.getRepository(bus, 500);

            const without = await resolver(repository, false).resolve(route());
            const withApproaches = await resolver(repository, true).resolve(route());

            expect(withApproaches.segments.map(s => s.kind)).toEqual(['procedure']);
            expect(without.segments).toEqual([{kind: 'invalid', idents: ['IAFAA', 'FAFAA', 'MAPAA', 'MAHPA']}]);
        });
    });
});
