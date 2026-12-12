import {describe, expect, it, vi} from 'vitest';
import {EventBus, FlightPlanRouteManager, UserFacility, UserFacilityType} from '@microsoft/msfs-sdk';
import {KlnEfbSaver} from '../../../src/services/KlnEfbSaver';
import {Flightplan, KLNFlightplanLeg, KLNLegType} from '../../../src/data/flightplan/Flightplan';
import {buildIcao, buildIcaoStruct, TEMPORARY_WAYPOINT} from '../../../src/data/navdata/IcaoBuilder';
import {FakeRouteManager} from '../../../testing/efb';
import {airport, intersection} from '../../../testing/navdata/builders';

const kaaa = airport('KAAA', 47.0, 8.0);
const kbbb = airport('KBBB', 47.4, 8.0);
const fix = intersection('ABCDE', 47.2, 8.1);

const temporary: UserFacility = {
    icao: buildIcao('U', TEMPORARY_WAYPOINT, 'CUSTA'),
    icaoStruct: buildIcaoStruct('U', TEMPORARY_WAYPOINT, 'CUSTA'),
    name: '', lat: 47.5, lon: 8.5, region: TEMPORARY_WAYPOINT, city: '', isTemporary: false,
    userFacilityType: UserFacilityType.LAT_LONG,
};

function plan(...wpts: KLNFlightplanLeg['wpt'][]): Flightplan {
    const legs: KLNFlightplanLeg[] = wpts.map(wpt => ({wpt, type: KLNLegType.USER}));
    return new Flightplan(0, legs, new EventBus(), {enRouteLegs: 20, fpl0Legs: 35});
}

// KlnEfbSaver answers the EFB's route request with FPL 0 when the unit says it answers. The source is the SDK's
// FlightPlanRouteManager contract (the EFB route sync), not a manual page.
describe('KlnEfbSaver', () => {
    it('answers with the airports, the en route fixes and a temporary waypoint as a lat/lon leg of region XY', () => {
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        const manager = new FakeRouteManager();
        new KlnEfbSaver(manager as unknown as FlightPlanRouteManager, plan(kaaa, fix, temporary, kbbb), () => true);

        const id = manager.request();

        expect(manager.replies.map(r => r.requestId)).toEqual([id]);
        const route = manager.replies[0].route;
        expect(route.departureAirport.ident).toBe('KAAA');
        expect(route.destinationAirport.ident).toBe('KBBB');
        expect(route.enroute.length).toBe(2);
        expect(route.enroute[0].hasLatLon).toBe(false);
        expect(route.enroute[0].fixIcao.ident).toBe('ABCDE');
        const sent = route.enroute[1];
        expect(sent.hasLatLon).toBe(true);
        expect(sent.lat).toBe(47.5);
        expect(sent.lon).toBe(8.5);
        expect(sent.fixIcao.type).toBe('U');
        expect(sent.fixIcao.region).toBe('XY');
        expect(sent.fixIcao.ident).toBe('CUSTA');
        vi.restoreAllMocks();
    });

    it('does not answer while answers() is false', () => {
        const manager = new FakeRouteManager();
        let answering = false;
        new KlnEfbSaver(manager as unknown as FlightPlanRouteManager, plan(kaaa, fix, kbbb), () => answering);

        manager.request();
        expect(manager.replies).toEqual([]);

        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        answering = true;
        manager.request();
        expect(manager.replies.length).toBe(1);
        vi.restoreAllMocks();
    });
});
