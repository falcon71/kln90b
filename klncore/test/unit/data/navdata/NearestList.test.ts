import {describe, expect, it} from 'vitest';
import {FacilityClient, FacilitySearchType, FacilityType, IcaoValue, LatLonInterface, UserSettingManager, VorFacility} from '@microsoft/msfs-sdk';
import {AirportNearestList, NearestListOptions, VorNearestList} from '../../../../src/data/navdata/NearestList';
import {CoreUserSettingsTypes} from '../../../../src/settings/CoreUserSettings';
import {MemoryFacilityClient} from '../../../../testing/navdata/MemoryFacilityClient';
import {airport, vor} from '../../../../testing/navdata/builders';

// Each 0.1 degrees of latitude is 6 NM
const pos: LatLonInterface = {lat: 47.0, lon: 8.0};

function settings(minRunwayFt = 0): UserSettingManager<CoreUserSettingsTypes> {
    const values: Record<string, unknown> = {nearestAptSurface: true, nearestAptMinRunwayLength: minRunwayFt};
    return {getSetting: (name: string) => ({get: () => values[name]})} as unknown as UserSettingManager<CoreUserSettingsTypes>;
}

/** The client with the tryGetFacility that the nearest list calls; `loaded` records every ident it was asked for */
function withTryGet(client: MemoryFacilityClient, loaded: string[] = []): FacilityClient {
    (client as any).tryGetFacility = async (type: FacilityType, icao: IcaoValue) => {
        loaded.push(icao.ident.trim());
        return client.getFacility(type, icao).catch(() => null);
    };
    return client as unknown as FacilityClient;
}

class TestVorList extends VorNearestList {
    constructor(client: MemoryFacilityClient, position: () => LatLonInterface, options?: NearestListOptions,
                private readonly size = 9, private readonly refused: string[] = [], loaded: string[] = []) {
        super(withTryGet(client, loaded), position, FacilitySearchType.Vor, FacilityType.VOR, settings(), options);
    }

    protected override searchSize(): number {
        return this.size;
    }

    protected override keeps(icao: IcaoValue): boolean {
        return !this.refused.includes(icao.ident.trim());
    }
}

class TestAirportList extends AirportNearestList {
    protected override minRunwayLengthFt(): number {
        return 3000;
    }
}

const idents = (list: { getNearestList(): { facility: { icaoStruct: IcaoValue } }[] }) => list.getNearestList().map(w => w.facility.icaoStruct.ident.trim());

async function ticks(list: { tick(): Promise<void> }, n: number): Promise<void> {
    for (let i = 0; i < n; i++) await list.tick();
}

const threeVors = () => new MemoryFacilityClient([vor('AAA', 47.1, 8.0), vor('BBB', 47.2, 8.0), vor('CCC', 47.3, 8.0)]);

describe('NearestList options and hooks', () => {
    it('searches first after one period by default', async () => {
        const list = new TestVorList(threeVors(), () => pos);
        await list.init();

        await ticks(list, 9);
        expect(idents(list)).toEqual([]);

        await ticks(list, 1);
        expect(idents(list)).toEqual(['AAA', 'BBB', 'CCC']);
    });

    it('searches at the first tick after a request, and then once per period', async () => {
        let position = pos;
        // Two results only: CCC is outside of the first search
        const list = new TestVorList(threeVors(), () => position, {periodMs: 16000, resortEachTick: true}, 2);
        list.requestSearch();
        await list.init();

        await ticks(list, 1);
        expect(idents(list)).toEqual(['AAA', 'BBB']);

        position = {lat: 47.3, lon: 8.0};
        await ticks(list, 10); // 10 s after the first search
        expect(idents(list)).toEqual(['BBB', 'AAA']); // refreshed order, no new search
        await ticks(list, 5); // 15 s
        expect(idents(list)).toEqual(['BBB', 'AAA']);

        await ticks(list, 1); // 16 s
        expect(idents(list)).toEqual(['CCC', 'BBB']);
    });

    // A page that shows the list, or closes when it is empty, never sees one half exchanged (#654)
    it('keeps the old waypoints until the new ones of a search have loaded', async () => {
        let position = pos;
        const client = new MemoryFacilityClient([vor('AAA', 47.1, 8.0), vor('FAR', 57.1, 8.0)]);
        const list = new TestVorList(client, () => position, {periodMs: 16000, resortEachTick: false});
        list.requestSearch();
        await list.init();
        await ticks(list, 1);
        expect(idents(list)).toEqual(['AAA']);

        let answer: () => void = () => undefined;
        const load = (client as any).tryGetFacility;
        (client as any).tryGetFacility = (...args: unknown[]) => new Promise(resolve => answer = () => resolve(load(...args)));
        position = {lat: 57.0, lon: 8.0};
        list.requestSearch();
        const searching = list.tick();
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(idents(list)).toEqual(['AAA']);
        answer();
        await searching;
        expect(idents(list)).toEqual(['FAR']);
    });

    it('re-sorts at every tick by default', async () => {
        let position = pos;
        const list = new TestVorList(threeVors(), () => position);
        list.requestSearch();
        await list.init();
        await ticks(list, 1);
        expect(idents(list)).toEqual(['AAA', 'BBB', 'CCC']);

        position = {lat: 47.3, lon: 8.0};
        await ticks(list, 1);
        expect(idents(list)).toEqual(['CCC', 'BBB', 'AAA']);
        expect(list.getNearestList().map(w => w.index)).toEqual([0, 1, 2]);
    });

    it('keeps its order between searches without resortEachTick, and sets it at the next search', async () => {
        let position = pos;
        const list = new TestVorList(threeVors(), () => position, {periodMs: 16000, resortEachTick: false});
        list.requestSearch();
        await list.init();
        await ticks(list, 1);
        expect(idents(list)).toEqual(['AAA', 'BBB', 'CCC']);

        position = {lat: 47.3, lon: 8.0};
        await ticks(list, 10); // 11 s after the start: no search yet
        const kept = list.getNearestList();
        expect(kept.map(w => w.facility.icaoStruct.ident.trim())).toEqual(['AAA', 'BBB', 'CCC']);
        expect(kept.map(w => w.index)).toEqual([0, 1, 2]);
        expect(kept.map(w => Math.round(w.distance))).toEqual([12, 6, 0]); // the distances are current

        await ticks(list, 6); // 17 ticks in all: the search at 16 s
        expect(idents(list)).toEqual(['CCC', 'BBB', 'AAA']);
        expect(list.getNearestList().map(w => w.index)).toEqual([0, 1, 2]);
    });

    it('searches at the next tick after requestSearch', async () => {
        const client = threeVors();
        const list = new TestVorList(client, () => pos);
        await list.init();
        await ticks(list, 10);
        expect(idents(list)).toEqual(['AAA', 'BBB', 'CCC']); // precondition

        client.add(vor('DDD', 47.05, 8.0));
        await ticks(list, 2);
        expect(idents(list)).toEqual(['AAA', 'BBB', 'CCC']); // precondition: the timer has not run out

        list.requestSearch();
        await ticks(list, 1);
        expect(idents(list)).toEqual(['DDD', 'AAA', 'BBB', 'CCC']);

        client.add(vor('EEE', 47.06, 8.0));
        await ticks(list, 1);
        expect(idents(list)).toEqual(['DDD', 'AAA', 'BBB', 'CCC']); // the request is used up
    });

    it('does not lose a request made before init resolved', async () => {
        const list = new TestVorList(threeVors(), () => pos);
        list.requestSearch();
        await list.init();

        await ticks(list, 1);

        expect(idents(list)).toEqual(['AAA', 'BBB', 'CCC']);
    });

    /** A client whose session is handed out only when `release` is called */
    function deferredSession(client: MemoryFacilityClient): () => void {
        const start = client.startNearestSearchSessionWithIcaoStructs.bind(client);
        let release!: () => void;
        const gate = new Promise<void>(resolve => release = resolve);
        (client as any).startNearestSearchSessionWithIcaoStructs = (type: FacilitySearchType) => gate.then(() => start(type));
        return release;
    }

    it('keeps a request through a tick that runs before the session exists (#424)', async () => {
        const client = threeVors();
        const release = deferredSession(client);
        const list = new TestVorList(client, () => pos);
        list.requestSearch();
        const init = list.init();

        await list.tick(); // no session yet
        release();
        await init;
        await ticks(list, 1);

        expect(idents(list)).toEqual(['AAA', 'BBB', 'CCC']);
    });

    it('keeps a request made before init through a tick that runs before the session exists (#424)', async () => {
        const client = threeVors();
        const release = deferredSession(client);
        const list = new TestVorList(client, () => pos, {periodMs: 10000, resortEachTick: true});
        list.requestSearch();
        const init = list.init();

        await list.tick(); // no session yet
        release();
        await init;
        await ticks(list, 1);

        expect(idents(list)).toEqual(['AAA', 'BBB', 'CCC']);
    });

    it('asks the session for searchSize results and drops what keeps refuses', async () => {
        const vors: VorFacility[] = [];
        for (let i = 0; i < 12; i++) vors.push(vor('V' + String(i).padStart(2, '0'), 47.1 + i * 0.1, 8.0));
        const list = new TestVorList(new MemoryFacilityClient(vors), () => pos, undefined, 30, ['V02']);
        await list.init();

        await ticks(list, 10);

        expect(idents(list)).toEqual(['V00', 'V01', 'V03', 'V04', 'V05', 'V06', 'V07', 'V08', 'V09']);
    });

    it('does not load a facility that keeps refuses', async () => {
        const client = threeVors();
        const requested: string[] = [];
        const list = new TestVorList(client, () => pos, undefined, 9, ['BBB'], requested);
        await list.init();

        await ticks(list, 10);

        expect(requested.sort()).toEqual(['AAA', 'CCC']);
    });

    it('filters by minRunwayLengthFt', async () => {
        const client = new MemoryFacilityClient([
            airport('SHRT', 47.1, 8.0, {runwayLengthFt: 2500}),
            airport('LONG', 47.2, 8.0, {runwayLengthFt: 3500}),
        ]);
        const list = new TestAirportList(withTryGet(client), () => pos, FacilitySearchType.Airport, FacilityType.Airport, settings(0));
        await list.init();

        await ticks(list, 10);

        expect(idents(list)).toEqual(['LONG']);
    });
});
