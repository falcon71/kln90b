import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {EventBus, Facility, FacilityType, ICAO, UserFacility, UserFacilityType} from '@microsoft/msfs-sdk';
import {TemporaryWaypointDeleter} from '../../../src/services/TemporaryWaypointDeleter';
import {KLNFacilityRepository} from '../../../src/data/navdata/KLNFacilityRepository';
import {buildIcao, buildIcaoStruct, TEMPORARY_WAYPOINT} from '../../../src/data/navdata/IcaoBuilder';
import {Flightplan, KLNFlightplanLeg, KLNLegType} from '../../../src/data/flightplan/Flightplan';
import {PowerEvent} from '../../../src/PowerEvent';
import {fakeNav, FakeNav} from '../../../testing/nav/fakeNav';
import {clearStatic} from '../../../testing/sim/staticCaches';

const USER_WAYPOINT_REGION = 'XX';

/** A user facility of the given region, as the repository holds them */
function userWaypoint(ident: string, region: string, lat: number, lon: number): UserFacility {
    return {
        icao: buildIcao('U', region, ident),
        icaoStruct: buildIcaoStruct('U', region, ident),
        name: '', lat, lon, region, city: '', isTemporary: false,
        userFacilityType: UserFacilityType.LAT_LONG,
    };
}

const user = (wpt: Facility): KLNFlightplanLeg => ({wpt, type: KLNLegType.USER});

describe('TemporaryWaypointDeleter', () => {
    let bus: EventBus;
    let repository: KLNFacilityRepository;
    let nav: FakeNav;
    let plans: Flightplan[];

    beforeEach(() => {
        clearStatic(KLNFacilityRepository, 'INSTANCE', false);
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        nav = fakeNav({lat: 47, lon: 8, groundspeed: 0, trackTrue: 0});
        bus = nav.bus;
        repository = KLNFacilityRepository.getRepository(bus, 500);
        const fpl0 = nav.state.activeWaypoint.fpl0;
        plans = [fpl0, new Flightplan(3, [], bus, {enRouteLegs: 20, fpl0Legs: 35})];
        new TemporaryWaypointDeleter(repository, bus, plans, nav.state.activeWaypoint);
    });

    afterEach(() => {
        vi.restoreAllMocks();
        clearStatic(KLNFacilityRepository, 'INSTANCE', false);
    });

    /** The user waypoints in the repository, as "ident region", sorted */
    const held = (): string[] => {
        const names: string[] = [];
        repository.forEach(fac => names.push(`${fac.icaoStruct.ident} ${fac.icaoStruct.region}`), [FacilityType.USR]);
        return names.sort();
    };

    const powerEvent = () => bus.getPublisher<PowerEvent>().pub('powerEvent', {isPowered: true, timeSincePowerChange: 0}, false, false);

    it('deletes a temporary waypoint no plan uses', () => {
        repository.add(userWaypoint('TMPA', TEMPORARY_WAYPOINT, 47.1, 8.1));
        expect(held()).toEqual(['TMPA XY']);

        powerEvent();

        expect(held()).toEqual([]);
    });

    it('keeps one FPL 0 uses', () => {
        const tmp = userWaypoint('TMPA', TEMPORARY_WAYPOINT, 47.1, 8.1);
        repository.add(tmp);
        repository.add(userWaypoint('TMPB', TEMPORARY_WAYPOINT, 47.2, 8.2));
        nav.state.activeWaypoint.fpl0.loadLegs([user(tmp)]);

        powerEvent();

        expect(held()).toEqual(['TMPA XY']);
    });

    it('keeps one a numbered plan uses', () => {
        const tmp = userWaypoint('TMPA', TEMPORARY_WAYPOINT, 47.1, 8.1);
        repository.add(tmp);
        plans[1].loadLegs([user(tmp)]);

        powerEvent();

        expect(held()).toEqual(['TMPA XY']);
    });

    it('keeps the active waypoint of a Direct To', () => {
        const tmp = userWaypoint('TMPA', TEMPORARY_WAYPOINT, 47.1, 8.1);
        repository.add(tmp);
        repository.add(userWaypoint('TMPB', TEMPORARY_WAYPOINT, 47.2, 8.2));
        const from = userWaypoint('FROM', USER_WAYPOINT_REGION, 47, 8);
        nav.state.activeWaypoint.directTo(from, tmp);
        expect(ICAO.valueEquals(nav.state.activeWaypoint.getActiveWpt()!.icaoStruct, tmp.icaoStruct)).toBe(true); // Precondition

        powerEvent();

        expect(held()).toEqual(['TMPA XY']);
    });

    it('never deletes a user waypoint of region XX', () => {
        repository.add(userWaypoint('FARM', USER_WAYPOINT_REGION, 47.1, 8.1));

        powerEvent();

        expect(held()).toEqual(['FARM XX']);
    });
});
