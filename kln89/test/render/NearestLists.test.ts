import {describe, expect, it, vi} from 'vitest';
import {Facility, FacilitySearchType, ICAO, UserFacility, UserFacilityType} from '@microsoft/msfs-sdk';
import {airport, intersection, vor} from '@klncore/testing/navdata/builders';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {ActualFacilityClient} from '@klncore/data/navdata/KLNFacilityLoader';
import {SURFACE_HRD} from '@klncore/data/navdata/NearestSurfaces';
import {HOME, poweredUnit} from '../harness/pages';
import {testDatabase} from '../harness/navdata';
import {addUserWaypoint} from '../harness/userWaypoints';
import {NearestType} from '../../src/data/navdata/NearestLists';
import {PageProps} from '../../src/pages/Page';

/** One calculation tick is four display ticks of 250 ms; the nearest lists search in it */
const CALC_TICK = 4;
const SECOND = 4;

const idents = (props: PageProps, type: NearestType) => props.nearestLists.list(type).map(w => w.facility.icaoStruct.ident.trim());

/** A degree of latitude is about 60 NM */
const NM = (nm: number) => nm / 60;

describe('the nearest lists', () => {
    // The first search comes at the first calculation tick (KLN 89 3-29: NRST right after the power-on finds the nearest)
    it('lists the nearest airports at the first calculation tick', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        await unit.ticks(CALC_TICK);

        expect(idents(props, 'APT')[0]).toBe('ZZAA');
    });

    it('leaves heliports out, although the heliport is the nearest', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        await unit.ticks(CALC_TICK);

        expect(idents(props, 'APT')).not.toContain('ZZHP');
    });

    it('leaves the 800 ft runway out with the default length of SET 6', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        await unit.ticks(CALC_TICK);

        expect(idents(props, 'APT')).not.toContain('ZZSH');
    });

    it('lists the turf field with ANY, and leaves it out at the next tick after HRD', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        await unit.ticks(CALC_TICK);
        expect(idents(props, 'APT')).toContain('ZZTF');

        props.userSettings.getSetting('nearestAptSurface').set(SURFACE_HRD);
        props.nearestLists.updateAirportFilters();
        await unit.ticks(CALC_TICK);

        expect(idents(props, 'APT')).not.toContain('ZZTF');
        expect(idents(props, 'APT')[0]).toBe('ZZAA');
    });

    // 990 ft is shorter than the stored 1000 ft, but longer than the 984 ft of the 300 m the page shows in meters
    it('filters by the length the page shows', async () => {
        const facilities = [airport('NR990', HOME.lat + NM(5), HOME.lon, {runways: [{lengthFt: 990}]})];

        const feet = await poweredUnit({facilities});
        await feet.unit.ticks(CALC_TICK);
        expect(idents(feet.props, 'APT')).toEqual([]);

        const meters = await poweredUnit({facilities});
        meters.props.userSettings.getSetting('altitudeUnit').set('m');
        await meters.unit.ticks(CALC_TICK);
        expect(idents(meters.props, 'APT')).toEqual(['NR990']);
    });

    it('lists nine at most within 200 NM, and never the VOR at 201 NM', async () => {
        const inside = Array.from({length: 10}, (_, i) => vor(`V${i}`, HOME.lat + NM(10 + i * 15), HOME.lon));
        const {unit, props} = await poweredUnit({facilities: [...inside, vor('VFAR', HOME.lat + NM(201), HOME.lon)]});
        await unit.ticks(CALC_TICK);

        expect(idents(props, 'VOR')).toEqual(['V0', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7', 'V8']);
    });

    it('leaves out the VOR at 201 NM when fewer than nine lie inside', async () => {
        const {unit, props} = await poweredUnit({
            facilities: [vor('VNEAR', HOME.lat + NM(50), HOME.lon), vor('VEDGE', HOME.lat + NM(199), HOME.lon), vor('VFAR', HOME.lat + NM(201), HOME.lon)],
        });
        await unit.ticks(CALC_TICK);

        expect(idents(props, 'VOR')).toEqual(['VNEAR', 'VEDGE']);
    });

    it('lists intersections without the coded terminal points', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        await unit.ticks(CALC_TICK);

        // ZCD12 is the nearest and coded; the named terminal fix ZNAMD is kept (the trainer, 2026-11-28)
        expect(idents(props, 'INT').slice(0, 2)).toEqual(['ZNAMD', 'ZNEAR']);
        expect(idents(props, 'INT')).not.toContain('ZCD12');
    });

    it('asks for enough intersections that nine remain beside many coded points', async () => {
        const coded: Facility[] = Array.from({length: 12}, (_, i) => intersection(`C${i + 10}`, HOME.lat + NM(1 + i), HOME.lon, {region: 'LS', airport: 'LSZH'}));
        const named: Facility[] = Array.from({length: 9}, (_, i) => intersection(`N${i}`, HOME.lat + NM(20 + i), HOME.lon, {region: 'LS'}));
        const {unit, props} = await poweredUnit({facilities: [...coded, ...named]});
        await unit.ticks(CALC_TICK);

        expect(idents(props, 'INT')).toEqual(['N0', 'N1', 'N2', 'N3', 'N4', 'N5', 'N6', 'N7', 'N8']);
    });

    it('lists user waypoints within 200 NM from the repository after the next search', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        await unit.ticks(CALC_TICK);
        expect(idents(props, 'USR')).toEqual([]);

        addUserWaypoint(props, 'MYWPT', HOME.lat + NM(5), HOME.lon);
        addUserWaypoint(props, 'FARWP', HOME.lat + NM(201), HOME.lon);
        await unit.ticks(16 * SECOND);

        expect(idents(props, 'USR')).toEqual(['MYWPT']);
    });

    it('lists the NDBs by distance', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        await unit.ticks(CALC_TICK);

        // The NDB BZ of region LS lies nearer than the one of ED
        expect(props.nearestLists.list('NDB').map(w => w.facility.icaoStruct.region.trim())).toEqual(['LS', 'ED']);
    });

    // The trainer, 2026-12-06 (medium): a new waypoint shows after 16 s
    it('searches again 16 s later, not 10 s', async () => {
        const client = new MemoryFacilityClient([vor('VOLD', HOME.lat + NM(50), HOME.lon)]);
        const {unit, props} = await poweredUnit({facilityClient: client as unknown as ActualFacilityClient});
        await unit.ticks(CALC_TICK);
        expect(idents(props, 'VOR')).toEqual(['VOLD']);

        client.add(vor('VNEW', HOME.lat + NM(5), HOME.lon));
        await unit.ticks(11 * SECOND); // 12 s since the first search
        expect(idents(props, 'VOR')).toEqual(['VOLD']);

        await unit.ticks(5 * SECOND); // 17 s
        expect(idents(props, 'VOR')).toEqual(['VNEW', 'VOLD']);
    });

    it('searches at the next tick on a request', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        await unit.ticks(CALC_TICK);
        addUserWaypoint(props, 'MYWPT', HOME.lat + NM(5), HOME.lon);
        props.nearestLists.requestSearch();
        await unit.ticks(CALC_TICK);

        expect(idents(props, 'USR')).toEqual(['MYWPT']);
    });

    // The timer would not search for 16 s, so only the request of the power-on finds the waypoint at the first tick
    it('searches at the first calculation tick after every power-on', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        await unit.ticks(CALC_TICK);
        unit.panel.power(); // off
        addUserWaypoint(props, 'MYWPT', HOME.lat + NM(5), HOME.lon);
        unit.panel.power(); // on
        await unit.ticks(CALC_TICK);

        expect(idents(props, 'USR')).toEqual(['MYWPT']);
    });

    // A deletion on OTH 4 must not leave the waypoint in the list until the next search (final review of session 7a)
    it('drops a user waypoint the repository removed at once, before any tick', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        const zqa = addUserWaypoint(props, 'ZQA', HOME.lat + NM(3), HOME.lon);
        addUserWaypoint(props, 'ZQB', HOME.lat + NM(6), HOME.lon);
        props.nearestLists.requestSearch();
        await unit.ticks(CALC_TICK);
        expect(idents(props, 'USR')).toEqual(['ZQA', 'ZQB']);

        props.facilityRepository.remove(zqa);

        expect(idents(props, 'USR')).toEqual(['ZQB']);
    });

    // A waypoint of the same ident created again is another object: the old one is gone from the repository
    it('drops the old object of a user waypoint deleted and created again until the search finds the new one', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        const old = addUserWaypoint(props, 'ZQA', HOME.lat + NM(3), HOME.lon);
        props.nearestLists.requestSearch();
        await unit.ticks(CALC_TICK);

        props.facilityRepository.remove(old);
        const created = addUserWaypoint(props, 'ZQA', HOME.lat + NM(4), HOME.lon);
        expect(idents(props, 'USR')).toEqual([]);

        await unit.ticks(CALC_TICK);
        expect(props.nearestLists.list('USR').map(w => w.facility)).toEqual([created]);
        expect(props.nearestLists.list('USR')[0].facility).toBe(created);
    });

    // The search runs at the next calculation tick, not 16 s later: the tenth waypoint moves up into the nine
    it('searches the user waypoints again at the next tick after a deletion', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        const all = Array.from({length: 10}, (_, i) => addUserWaypoint(props, `ZW${i}`, HOME.lat + NM(3 + i), HOME.lon));
        props.nearestLists.requestSearch();
        await unit.ticks(CALC_TICK);
        expect(idents(props, 'USR')).toEqual(['ZW0', 'ZW1', 'ZW2', 'ZW3', 'ZW4', 'ZW5', 'ZW6', 'ZW7', 'ZW8']);

        props.facilityRepository.remove(all[0]);
        await unit.ticks(CALC_TICK);

        expect(idents(props, 'USR')).toEqual(['ZW1', 'ZW2', 'ZW3', 'ZW4', 'ZW5', 'ZW6', 'ZW7', 'ZW8', 'ZW9']);
    });

    it('searches the user waypoints again at the next tick after an addition', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        await unit.ticks(CALC_TICK);
        expect(idents(props, 'USR')).toEqual([]);

        addUserWaypoint(props, 'ZQA', HOME.lat + NM(3), HOME.lon);
        await unit.ticks(CALC_TICK);

        expect(idents(props, 'USR')).toEqual(['ZQA']);
    });

    // USR 1 and USR 2 move a waypoint by the repository's update: the order follows at the next tick
    it('searches the user waypoints again at the next tick after a move', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        addUserWaypoint(props, 'ZQA', HOME.lat + NM(3), HOME.lon);
        const zqb = addUserWaypoint(props, 'ZQB', HOME.lat + NM(6), HOME.lon);
        props.nearestLists.requestSearch();
        await unit.ticks(CALC_TICK);

        props.facilityRepository.update(zqb, waypoint => {
            waypoint.lat = HOME.lat + NM(1);
        });
        await unit.ticks(CALC_TICK);

        expect(idents(props, 'USR')).toEqual(['ZQB', 'ZQA']);
    });

    // The other lists search on their timer alone: only the user waypoint list follows the repository
    it('leaves the timer of the other lists alone on a change of the user waypoints', async () => {
        const client = new MemoryFacilityClient([vor('VOLD', HOME.lat + NM(50), HOME.lon)]);
        const {unit, props} = await poweredUnit({facilityClient: client as unknown as ActualFacilityClient});
        await unit.ticks(CALC_TICK);
        client.add(vor('VNEW', HOME.lat + NM(5), HOME.lon));

        addUserWaypoint(props, 'ZQA', HOME.lat + NM(3), HOME.lon);
        await unit.ticks(CALC_TICK);

        expect(idents(props, 'VOR')).toEqual(['VOLD']);
        expect(idents(props, 'USR')).toEqual(['ZQA']);
    });

    // The USR pages count the region XX only (a temporary waypoint of another region is no user waypoint of the list)
    it('leaves out a user facility of another region', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        await unit.ticks(CALC_TICK);
        const icaoStruct = ICAO.value('U', 'XY', '', 'TEMPW');
        const other: UserFacility = {
            icao: ICAO.valueToStringV2(icaoStruct), icaoStruct, name: '', lat: HOME.lat + NM(5), lon: HOME.lon, region: 'XY', city: '',
            isTemporary: true, userFacilityType: UserFacilityType.LAT_LONG,
        };
        props.facilityRepository.add(other);
        addUserWaypoint(props, 'MYWPT', HOME.lat + NM(6), HOME.lon);
        props.nearestLists.requestSearch();
        await unit.ticks(CALC_TICK);

        expect(idents(props, 'USR')).toEqual(['MYWPT']);
    });

    // The KLN 89 has a nearest VOR of its own, so NearestUtils opens none of its VOR sessions: only the VOR list and
    // NearestVor (at its first search) do
    it('opens one VOR session for the list at the boot, none for NearestUtils', async () => {
        const client = new MemoryFacilityClient(testDatabase());
        const start = vi.spyOn(client, 'startNearestSearchSessionWithIcaoStructs');
        const {unit} = await poweredUnit({facilityClient: client as unknown as ActualFacilityClient});
        await unit.ticks(CALC_TICK);

        expect(start.mock.calls.filter(([type]) => type === FacilitySearchType.Vor)).toHaveLength(1);
    });
});
