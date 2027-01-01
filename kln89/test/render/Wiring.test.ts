import {afterEach, describe, expect, it, vi} from 'vitest';
import {FacilitySearchType, FacilityType, ICAO} from '@microsoft/msfs-sdk';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {airport, vor} from '@klncore/testing/navdata/builders';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {ActualFacilityClient} from '@klncore/data/navdata/KLNFacilityLoader';
import {bootUnit} from '../harness/boot';
import {HOME, powerCycleToFrame, poweredUnit} from '../harness/pages';
import {testDatabase} from '../harness/navdata';
import {PropsReadyEvent} from '../../src/KLN89BCore';
import {PageProps} from '../../src/pages/Page';
import {waypointType} from '../../src/data/navdata/WaypointTypes';
import {NearestList} from '@klncore/data/navdata/NearestList';
import {NearestSuaList} from '../../src/data/navdata/NearestSuaList';
import {AirspaceAlert} from '@klncore/data/navdata/AirspaceAlert';
import {AreaCompletion} from '@klncore/data/navdata/AreaCompletion';
import {NearestStateTick} from '../../src/data/navdata/NearestStates';

afterEach(() => {
    vi.restoreAllMocks();
    coreSimEnv().magvar = () => 0;
});

describe('the nearest VOR of the KLN 89B', () => {
    it('finds KLO from HOME, and never the localizer or the TACAN, which lie nearer', async () => {
        const {props} = await poweredUnit({facilities: testDatabase()});

        expect((await props.nearestVor.find(HOME.lat, HOME.lon))?.icaoStruct.ident).toBe('KLO');
        // At the localizer and at the TACAN themselves
        expect((await props.nearestVor.find(47.02, 8.01))?.icaoStruct.ident).toBe('KLO');
        expect((await props.nearestVor.find(47.01, 8.02))?.icaoStruct.ident).toBe('KLO');
        // Near TRA
        expect((await props.nearestVor.find(47.72, 8.40))?.icaoStruct.ident).toBe('TRA');
    });

    it('is null over a database without VORs', async () => {
        const {props} = await poweredUnit({facilities: [airport('KAIG', 45.15, -89.11)]});

        expect(await props.nearestVor.find(HOME.lat, HOME.lon)).toBeNull();
    });

    // The KLN 89 trainer shows the nearest VOR as the reference up to 1000 NM (2026-10-16, #207). A degree of latitude
    // is about 60 NM: MID lies 500 NM north of the equator at 0, FAR 1100 NM
    it('finds a VOR 500 NM away, and none 1100 NM away (the trainer, #207)', async () => {
        const mid = await poweredUnit({facilities: [vor('MID', 500 / 60, 0)]});
        expect((await mid.props.nearestVor.find(0, 0))?.icaoStruct.ident).toBe('MID');

        const far = await poweredUnit({facilities: [vor('FAR', 1100 / 60, 0)]});
        expect(await far.props.nearestVor.find(0, 0)).toBeNull();
    });

    it('opens one VOR session for all its searches, at the first one', async () => {
        const client = new MemoryFacilityClient(testDatabase());
        const start = vi.spyOn(client, 'startNearestSearchSessionWithIcaoStructs');
        const {props} = await poweredUnit({facilityClient: client as unknown as ActualFacilityClient});
        const vorSessions = () => start.mock.calls.filter(([type]) => type === FacilitySearchType.Vor).length;
        const atTheBoot = vorSessions(); //The boot's NearestUtils opens its own, for the airport pages' search

        expect((await props.nearestVor.find(HOME.lat, HOME.lon))?.icaoStruct.ident).toBe('KLO');
        expect((await props.nearestVor.find(47.72, 8.40))?.icaoStruct.ident).toBe('TRA');
        expect(vorSessions()).toBe(atTheBoot + 1);
    });
});

describe('the magnetic model of the KLN 89B', () => {
    // The airport lies on the equator, the position due east of it: the true radial is 090. The SDK's variation is 5 E
    // at the airport (longitude 10), 6 E at the position (longitude 11) and 3 E at HOME, where the receiver is
    it('turns the radial from the reference airport by the variation at the airport', async () => {
        coreSimEnv().magvar = (_lat, lon) => lon - 5;
        const {unit, props} = await poweredUnit({facilities: [airport('NEAR', 0, 10)]});
        await unit.ticks(8);

        const found = await props.referenceAirport.find(0, 11);
        expect(found!.ident).toBe('NEAR');
        expect(found!.radialMag).toBe(85); // 090 - 5
    });

    it('follows the receiver on the calculation tick, in the same tick', async () => {
        coreSimEnv().magvar = lat => lat - 40;
        const {unit, props} = await poweredUnit();
        await unit.ticks(8);
        expect(props.magvar.getCurrentMagvar()).toBeCloseTo(7, 6); // N 47

        coreSimEnv().sim.set('PLANE LATITUDE', 'degrees', 50);
        await unit.ticks(4); // one calculation tick
        expect(props.gps.coords.lat).toBeCloseTo(50, 6);
        expect(props.magvar.getCurrentMagvar()).toBeCloseTo(10, 6);
    });
});

describe('the scan lists of the KLN 89B', () => {
    it('builds the airport, VOR, NDB and INT lists at the power-on, and no user list', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        await unit.ticks(4);

        expect(props.scanlists.vorScanlist.start()?.ident).toBe('BAE');
        expect(props.scanlists.ndbScanlist.start()?.ident).toBe('9A');
        expect(props.scanlists.intScanlist.start()?.ident).toBe('02OBK');
        expect(props.scanlists.aptScanlist.start()?.ident).toBe('KAIG');
        expect(props.scanlists.supScanlist.isEmpty()).toBe(true);
    });

    it('builds the lists again at every power-on', async () => {
        const client = new MemoryFacilityClient(testDatabase());
        const search = vi.spyOn(client, 'searchByIdentWithIcaoStructs');
        const {unit} = await poweredUnit({facilityClient: client as unknown as ActualFacilityClient});
        await unit.ticks(4);
        const ndbSearches = () => search.mock.calls.filter(([type]) => type === FacilitySearchType.Ndb).length;
        const first = ndbSearches();
        expect(first).toBeGreaterThan(0);

        await powerCycleToFrame(unit);
        expect(ndbSearches()).toBeGreaterThan(first);
        expect(unit.errors).toEqual([]);
    });

    it('shows a list that fails to build on the error page', async () => {
        const base = new MemoryFacilityClient(testDatabase());
        const failing = Object.assign(Object.create(base), {
            searchByIdentWithIcaoStructs: () => Promise.reject(new Error('no search')),
        }) as ActualFacilityClient;
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        let props: PageProps | undefined;
        const unit = await bootUnit({
            facilityClient: failing,
            beforeInit: core => core.bus.getSubscriber<PropsReadyEvent>().on('propsReady').handle(p => props = p),
        });
        expect(props).toBeDefined();
        expect(unit.errors).toEqual([]);

        unit.panel.power();
        await unit.ticks(4);
        expect(unit.errors.map(e => e.message)).toContain('no search');
    });

    it('shows a list that fails to build at a later power-on on the error page', async () => {
        const base = new MemoryFacilityClient(testDatabase());
        let failing = false;
        const client = Object.assign(Object.create(base), {
            searchByIdentWithIcaoStructs: (...args: Parameters<MemoryFacilityClient['searchByIdentWithIcaoStructs']>) =>
                failing ? Promise.reject(new Error('no search at the second power-on')) : base.searchByIdentWithIcaoStructs(...args),
        }) as ActualFacilityClient;
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        //A rejection that nothing handles would pass the test and fail only the run: it is collected here
        const unhandled: unknown[] = [];
        const collect = (reason: unknown): void => {
            unhandled.push(reason);
        };
        process.on('unhandledRejection', collect);
        try {
            //A saved last VOR, which the power-on loads before the list's build fails (LastWaypoints)
            const {unit} = await poweredUnit({
                facilityClient: client,
                storage: {'KLN89.TEST.profile_1.lastVor': ICAO.valueToStringV2(ICAO.value('V', 'LS', '', 'KLO'))},
            });
            await unit.ticks(4);
            expect(unit.errors).toEqual([]);

            failing = true;
            unit.panel.power();
            await unit.ticks(4);
            unit.panel.power();
            await unit.ticks(4);
            expect(unit.errors.map(e => e.message)).toContain('no search at the second power-on');
            await new Promise(resolve => process.nextTick(resolve));
            await new Promise(resolve => process.nextTick(resolve));
            expect(unhandled).toEqual([]);
        } finally {
            process.off('unhandledRejection', collect);
        }
    });
});

describe('the memory of the waypoint pages', () => {
    it('forgets the waypoint pages and the bearing choices at a power-on', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        const memory = props.memory;
        const vorPage = memory.vorPage;
        const klo = await props.facilityLoader.getFacility(FacilityType.VOR, ICAO.value('V', 'LS', '', 'KLO'));
        memory.vorPage.facility = klo;
        memory.vorPage.ident = 'KLO';
        memory.vorPage.lastMatch = klo.icaoStruct;
        memory.ndbPage.ident = 'AIG';
        memory.intPage.ident = 'BADAN';
        memory.aptPage.ident = 'KAIG';
        memory.usrPage.ident = 'ZQA';
        memory.usrPage.creation = {latitude: 44, longitude: null, reference: null, radial: null, distance: null};
        memory.bearingTo.vor = false;
        memory.bearingTo.ndb = false;
        memory.bearingTo.int = false;
        memory.bearingTo.apt = false;
        memory.bearingTo.usr = false;

        // Read at the power-on itself: the power-on then starts to load each type's last waypoint (LastWaypoints)
        unit.panel.power();
        unit.panel.power();

        expect(memory.vorPage).toBe(vorPage); // reset in place
        expect(memory.vorPage).toEqual({facility: null, ident: '', lastMatch: null, nearest: false});
        expect(memory.ndbPage).toEqual({facility: null, ident: '', lastMatch: null, nearest: false});
        expect(memory.intPage).toEqual({facility: null, ident: '', lastMatch: null, nearest: false});
        expect(memory.aptPage).toEqual({facility: null, ident: '', lastMatch: null, nearest: false});
        expect(memory.usrPage).toEqual({facility: null, ident: '', lastMatch: null, nearest: false, creation: null});
        expect(memory.bearingTo).toEqual({vor: true, ndb: true, int: true, apt: true, usr: true});
    });

    it('starts with fresh pages and the bearing To', async () => {
        const {props} = await poweredUnit();

        expect(props.memory.vorPage).toEqual({facility: null, ident: '', lastMatch: null, nearest: false});
        expect(props.memory.usrPage).toEqual({facility: null, ident: '', lastMatch: null, nearest: false, creation: null});
        expect(props.memory.bearingTo).toEqual({vor: true, ndb: true, int: true, apt: true, usr: true});
    });
});

describe('the waypoint type of a facility', () => {
    it('names the page type of each kind of waypoint, and USR for a user waypoint of any kind', async () => {
        const database = testDatabase();
        const find = (ident: string, type: string) => database.find(f => f.icaoStruct.ident === ident && f.icaoStruct.type === type)!;

        expect(waypointType(find('KAIG', 'A'))).toBe('APT');
        expect(waypointType(find('KLO', 'V'))).toBe('VOR');
        expect(waypointType(find('AIG', 'N'))).toBe('NDB');
        expect(waypointType(find('BADAN', 'W'))).toBe('INT');
        const userVor = {...find('KLO', 'V'), icaoStruct: ICAO.value('V', 'XX', '', 'MYVOR')};
        expect(waypointType(userVor)).toBe('USR');
        const userWaypoint = {...find('BADAN', 'W'), icaoStruct: ICAO.value('U', 'XX', '', 'MYWPT')};
        expect(waypointType(userWaypoint)).toBe('USR');
    });
});

describe('the calculation ticks of the KLN 89B', () => {
    // #699: of the airspace searches due in one tick the alert's goes first, then the SUA list's, then a step of the completion
    it('ticks the nearest lists, then the nearest state, then the airspace alert, the SUA list and the area completion', async () => {
        const order: string[] = [];
        vi.spyOn(NearestList.prototype, 'tick').mockImplementation(async () => void order.push('list'));
        vi.spyOn(NearestSuaList.prototype, 'tick').mockImplementation(async () => void order.push('sua'));
        vi.spyOn(AirspaceAlert.prototype, 'tick').mockImplementation(() => void order.push('alert'));
        vi.spyOn(AreaCompletion.prototype, 'tick').mockImplementation(() => void order.push('completion'));
        vi.spyOn(NearestStateTick.prototype, 'tick').mockImplementation(() => void order.push('state'));
        const {unit} = await poweredUnit();
        order.length = 0;
        await unit.ticks(4);

        expect(order).toEqual(['list', 'list', 'list', 'list', 'list', 'state', 'alert', 'sua', 'completion']);
    });
});
