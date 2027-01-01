import {afterEach, describe, expect, it, vi} from 'vitest';
import {KLNFacilityRepository} from '@klncore/data/navdata/KLNFacilityRepository';
import {ActualFacilityClient} from '@klncore/data/navdata/KLNFacilityLoader';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {airport, vor} from '@klncore/testing/navdata/builders';
import {airspace} from '@klncore/testing/navdata/airspaces';
import {PropsReadyEvent} from '../../src/KLN89BCore';
import {REMARK_LINE_LENGTH} from '../../src/settings/KLN89BUserRemarkSettings';
import {BoundaryType, Facility, ICAO} from '@microsoft/msfs-sdk';
import {PageProps} from '../../src/pages/Page';
import {bootUnit} from '../harness/boot';
import {START_UP_MS} from '../harness/pages';

afterEach(() => {
    vi.restoreAllMocks();
});

async function bootProps(facilities: Facility[] = [airport('KAAA', 0, 10)], facilityClient?: ActualFacilityClient): Promise<{ props: PageProps | undefined, unit: Awaited<ReturnType<typeof bootUnit>> }> {
    let props: PageProps | undefined;
    const unit = await bootUnit({
        facilities,
        facilityClient,
        beforeInit: core => core.bus.getSubscriber<PropsReadyEvent>().on('propsReady').handle(p => props = p),
    });
    return {props, unit};
}

describe('the services in the props', () => {
    it('creates the facility repository with the limit of user waypoints of the unit', async () => {
        const {unit} = await bootProps();
        expect(KLNFacilityRepository.getRepository(unit.core.bus, 500)).toBeDefined();
        expect(() => KLNFacilityRepository.getRepository(unit.core.bus, 250)).toThrow('limit 500');
    });

    it('has the services, which work on the fake sim and the memory navdata', async () => {
        const props = (await bootProps()).props!;
        // The receiver's clock: the sim's time with its random offset of up to 2.5 s at the construction (Gps.ts). With
        // the harness's seed 1 the receiver takes the second draw after the settings are built, -2486.3 ms
        expect(props.clock.now().getTimestamp()).toBe(Date.UTC(2026, 5, 1, 12, 0, 0) - 2487);
        expect(props.timezones.current().code).toBe('UTC');
        expect(props.unitFormat.altitudeUnit()).toBe('ft');
        expect(props.airdata.barometer).toBe(29.92);
        expect(props.indicator.obsMag).toBeNull();
        expect(props.database.expirationDateString).toBe('11 JUN 26');
        expect(props.database.isAiracCurrent()).toBe(true);
        const found = await props.referenceAirport.find(0, 11);
        expect(found!.ident).toBe('KAAA');
    });

    it('has the remark store and the nearest search of the airport pages', async () => {
        const {props: maybe, unit} = await bootProps();
        const props = maybe!;
        await unit.ticks(); //The search sessions open in the background
        expect(props.remarks.getWaypointsWithRemarks()).toEqual([]);
        expect(await props.nearestUtils.getAirspacesAt(0, 10, 10, ~0)).toEqual([]);
    });

    it('holds the remarks of 100 airports, in lines of the set length, and refuses a 101st', async () => {
        const props = (await bootProps()).props!;
        const line = 'X'.repeat(REMARK_LINE_LENGTH);
        const blank = ' '.repeat(REMARK_LINE_LENGTH);
        expect(props.remarks.getRemarks(ICAO.value('A', 'K1', '', 'NONE'))).toEqual([blank, blank, blank]);
        for (let i = 0; i < 100; i++) {
            props.remarks.saveRemarks(ICAO.value('A', 'K1', '', `A${i}`), [line, blank, blank]);
        }
        expect(() => props.remarks.saveRemarks(ICAO.value('A', 'K1', '', 'EXTRA'), [line, blank, blank])).toThrow('RMKS FULL');
        props.remarks.saveRemarks(ICAO.value('A', 'K1', '', 'A5'), [blank, line, blank]); //A change of a stored one fits
        expect(props.remarks.getRemarks(ICAO.value('A', 'K1', '', 'A5'))).toEqual([blank, line, blank]);
    });

    it('reports a search session that fails to open and still boots', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const failing = clientWith({startNearestSearchSessionWithIcaoStructs: (() => Promise.reject(new Error('nearest failed'))) as never});
        //The boot returns before the session answers; the rejection then reaches the bus and the error page, not the boot
        const {props, unit} = await bootProps(undefined, failing);
        expect(props).toBeDefined();
        await unit.ticks();
        expect(unit.errors.map(String)).toContain('Error: nearest failed');
    });

    it('finds the airspaces of the navdata through the props, by the shape of each', async () => {
        let props: PageProps | undefined;
        const unit = await bootUnit({
            airspaces: [airspace('TEST B', BoundaryType.ClassB, [[1, 9], [1, 11], [-1, 11], [-1, 9]])],
            beforeInit: core => core.bus.getSubscriber<PropsReadyEvent>().on('propsReady').handle(p => props = p),
        });
        await unit.ticks(); //The search sessions open in the background
        const inside = props!.nearestUtils.getAirspacesAt(0, 10, 10, ~0);
        await unit.ticks(8);
        expect((await inside).map(a => a.facility.name)).toEqual(['TEST B']);
        const outside = props!.nearestUtils.getAirspacesAt(5, 10, 10, ~0);
        await unit.ticks(8);
        expect(await outside).toEqual([]);
    });

    it('builds the airport scan list from the test database at a power-on', async () => {
        const {props, unit} = await bootProps([airport('KAAA', 0, 10), airport('KBBB', 1, 10), vor('VVV', 2, 10)]);
        unit.panel.power();
        await unit.advance(START_UP_MS);
        await unit.ticks(8); //The lists are built in the background
        const list = props!.scanlists.aptScanlist;
        expect(list.isEmpty()).toBe(false);
        const first = list.start()!;
        expect(first.ident).toBe('KAAA');
        expect((await list.getNext(first, 1))?.ident).toBe('KBBB');
        expect(props!.scanlists.vorScanlist.start()?.ident).toBe('VVV');
    });

    it('reads the indicator on the calculation tick, while powered', async () => {
        const {props: maybe, unit} = await bootProps();
        const props = maybe!;
        const env = coreSimEnv();
        env.sim.set('GPS DRIVES NAV1', 'bool', true);
        env.sim.set('NAV OBS:1', 'degrees', 123);
        expect(props.indicator.obsMag).toBeNull();
        await unit.ticks(8);
        expect(props.indicator.obsMag).toBeNull(); //off: nothing ticks
        unit.panel.power();
        await unit.ticks(8);
        expect(props.indicator.obsMag).toBe(123);
    });

    it('reads the gray code on the calculation tick, in steps of 100 ft', async () => {
        const {props: maybe, unit} = await bootProps();
        const props = maybe!;
        coreSimEnv().sim.set('PRESSURE ALTITUDE', 'feet', 1549);
        unit.panel.power();
        await unit.ticks(4);
        expect(props.airdata.pressureAltitude).toBe(1500);
    });
});

/** A client over the memory navdata with the given methods replaced */
function clientWith(replaced: Partial<ActualFacilityClient>): ActualFacilityClient {
    const base = new MemoryFacilityClient([airport('KAAA', 0, 10)]) as unknown as ActualFacilityClient;
    return Object.assign(Object.create(base), replaced);
}

const NEVER = () => new Promise<never>(() => undefined);

describe('a facility database that hangs', () => {
    it('does not block the boot or the power-on, and is logged once after a minute', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {props, unit} = await bootProps(undefined, clientWith({awaitInitialization: NEVER}));
        expect(props).toBeDefined();
        unit.panel.power();
        await unit.advance(START_UP_MS);
        expect(unit.core.pageManager.getMainPage()).not.toBeNull();

        await vi.advanceTimersByTimeAsync(59000 - START_UP_MS);
        expect(error).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(2000);
        expect(error).toHaveBeenCalledTimes(1);
        expect(error).toHaveBeenCalledWith('The facility database does not initialize; pending for more than 60 s');
        await vi.advanceTimersByTimeAsync(10000);
        expect(error).toHaveBeenCalledTimes(1);
    });

    it('logs a search that never returns once, also with the unit off', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {props} = await bootProps(undefined, clientWith({startNearestSearchSessionWithIcaoStructs: NEVER as never}));
        void props!.referenceAirport.find(0, 11);
        await vi.advanceTimersByTimeAsync(59000);
        expect(error).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(2000);
        //Ten calls hang: the boot's NearestUtils opens its airspace session, the four nearest lists the sim answers (airports, VORs, NDBs, intersections; the user waypoints live in the repository) theirs, the SUA list and the Center search their boundary sessions, the airspace alert and the search for the rest of its areas (AreaCompletion, #699) one each, and the reference airport search on this call
        expect(error).toHaveBeenCalledTimes(10);
        expect(error).toHaveBeenCalledWith('The call startNearestSearchSessionWithIcaoStructs(1) does not return; pending for more than 60 s');
        await vi.advanceTimersByTimeAsync(10000);
        expect(error).toHaveBeenCalledTimes(10);
    });
});
