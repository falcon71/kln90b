import {afterEach, describe, expect, it, vi} from 'vitest';
import {KLNFacilityRepository} from '@klncore/data/navdata/KLNFacilityRepository';
import {ActualFacilityClient} from '@klncore/data/navdata/KLNFacilityLoader';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {airport} from '@klncore/testing/navdata/builders';
import {PropsReadyEvent} from '../../src/KLN89BCore';
import {PageProps} from '../../src/pages/Page';
import {bootUnit} from '../harness/boot';
import {START_UP_MS} from '../harness/pages';

afterEach(() => {
    vi.restoreAllMocks();
});

async function bootProps(facilities = [airport('KAAA', 0, 10)], facilityClient?: ActualFacilityClient): Promise<{ props: PageProps | undefined, unit: Awaited<ReturnType<typeof bootUnit>> }> {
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
        expect(error).toHaveBeenCalledTimes(1);
        expect(error).toHaveBeenCalledWith('The call startNearestSearchSessionWithIcaoStructs(1) does not return; pending for more than 60 s');
        await vi.advanceTimersByTimeAsync(10000);
        expect(error).toHaveBeenCalledTimes(1);
    });
});
