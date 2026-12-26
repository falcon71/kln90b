import {afterEach, beforeEach, describe, expect, it, Mock, vi} from 'vitest';
import {Facility, FacilityType, GeoPoint, IcaoValue} from '@microsoft/msfs-sdk';
import {EfbLoaderOptions, KlnEfbLoader} from '../../../src/services/KlnEfbLoader';
import {KLNFacilityLoader} from '../../../src/data/navdata/KLNFacilityLoader';
import {KLNFacilityRepository} from '../../../src/data/navdata/KLNFacilityRepository';
import {SidStar} from '../../../src/data/navdata/SidStar';
import {MessageHandler, OneTimeMessage} from '../../../src/data/MessageHandler';
import {FlightplanSizes} from '../../../src/data/flightplan/Flightplan';
import {DeletedWaypointMessages} from '../../../src/data/flightplan/FlightplanStore';
import {efbRoute, FakeRouteManager} from '../../../testing/efb';
import {fakeNav, FakeNav} from '../../../testing/nav/fakeNav';
import {airport, intersection} from '../../../testing/navdata/builders';
import {MemoryFacilityClient} from '../../../testing/navdata/MemoryFacilityClient';
import {clearStatic} from '../../../testing/sim/staticCaches';

/** The sizes of a unit that has fewer en route waypoints than FPL 0 holds with its procedures */
const SIZES: FlightplanSizes = {enRouteLegs: 20, fpl0Legs: 35};

/** Texts that no unit uses */
const MESSAGES: DeletedWaypointMessages = {
    deleted: ident => new OneTimeMessage([`DEL ${ident}`]),
    others: () => new OneTimeMessage(['OTHER DEL']),
};

const kaaa = airport('KAAA', 47.0, 8.0);
const kbbb = airport('KBBB', 47.4, 8.0);
const kccc = airport('KCCC', 47.8, 8.0);
const ghost = intersection('GHOST', 47.2, 8.2);

/** A facility client whose lookup of one ident waits until the test releases it */
class SlowFacilityClient extends MemoryFacilityClient {
    public gate: { ident: string; promise: Promise<void> } | null = null;

    public override async getFacility(type: FacilityType, icao: IcaoValue | string): Promise<Facility> {
        const ident = typeof icao === 'string' ? icao : icao.ident;
        if (this.gate !== null && ident.trim() === this.gate.ident) {
            await this.gate.promise;
        }
        return super.getFacility(type, icao);
    }
}

describe('KlnEfbLoader', () => {
    let nav: FakeNav;
    let manager: FakeRouteManager;
    let client: SlowFacilityClient;
    let repository: KLNFacilityRepository;
    let messages: MessageHandler;
    let accepts: boolean;
    let showFpl0: Mock<() => void>;

    const idents = () => nav.state.activeWaypoint.fpl0.getLegs().map(l => l.wpt.icaoStruct.ident);
    const messageTexts = () => messages.getMessages().map(m => m.message.join(' '));
    const settle = () => new Promise<void>(resolve => setTimeout(resolve, 0));

    beforeEach(() => {
        clearStatic(KLNFacilityRepository, 'INSTANCE', false);
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        nav = fakeNav({lat: 47, lon: 8, groundspeed: 0, trackTrue: 0, sizes: SIZES});
        manager = new FakeRouteManager();
        client = new SlowFacilityClient([kaaa, kbbb, kccc]);
        repository = KLNFacilityRepository.getRepository(nav.bus, 500);
        messages = new MessageHandler();
        accepts = true;
        showFpl0 = vi.fn<() => void>();
        const options: EfbLoaderOptions = {
            bus: nav.bus,
            facilityLoader: new KLNFacilityLoader(client as any, repository) as any, //As both units build it
            messageHandler: messages,
            routeManager: manager as any,
            flightplans: [nav.state.activeWaypoint.fpl0],
            facilityRepository: repository,
            sidstar: new SidStar(client as any, {coords: new GeoPoint(48, 9)} as any, {
                approachName: (app: { name: string }) => 'APP ' + app.name,
                procedureName: (proc: { name: string }) => 'PROC ' + proc.name,
            }),
            modeController: nav.modeController,
            sizes: SIZES,
            deletedMessages: MESSAGES,
            approachesInstalled: true,
            accepts: () => accepts,
            showFpl0,
            onUserDatabaseFull: () => undefined,
        };
        new KlnEfbLoader(options);
    });

    afterEach(() => {
        vi.restoreAllMocks();
        clearStatic(KLNFacilityRepository, 'INSTANCE', false);
    });

    it('loads the route into FPL 0 and calls showFpl0 once', async () => {
        manager.sync(efbRoute({departure: kaaa, destination: kbbb}));
        await settle();

        expect(idents()).toEqual(['KAAA', 'KBBB']);
        expect(showFpl0).toHaveBeenCalledTimes(1);
    });

    it('drops a route while accepts() is false', async () => {
        accepts = false;

        manager.sync(efbRoute({departure: kaaa, destination: kbbb}));
        await settle();

        expect(idents()).toEqual([]);
        expect(showFpl0).not.toHaveBeenCalled();
    });

    it('an overtaken route loads nothing and posts nothing', async () => {
        let release!: () => void;
        client.gate = {ident: 'KAAA', promise: new Promise<void>(resolve => release = resolve)};

        //The first route would post DEL GHOST, but waits for KAAA
        manager.sync(efbRoute({departure: kaaa, destination: kbbb, enroute: [ghost]}));
        await settle();
        manager.sync(efbRoute({departure: kbbb, destination: kccc}));
        await settle();
        release();
        await settle();

        expect(idents()).toEqual(['KBBB', 'KCCC']);
        expect(messageTexts()).toEqual([]);
        expect(showFpl0).toHaveBeenCalledTimes(1);
    });

    it('reports a waypoint the data base lacks, as a control of the overtaken test', async () => {
        manager.sync(efbRoute({departure: kaaa, destination: kbbb, enroute: [ghost]}));
        await settle();

        expect(idents()).toEqual(['KAAA', 'KBBB']);
        expect(messageTexts()).toEqual(['DEL GHOST']);
    });

    it('removes the temporary waypoint of a cut leg', async () => {
        const points = Array.from({length: 25}, (_, i) => ({lat: 47.0 + i * 0.01, lon: 8.3}));

        manager.sync(efbRoute({departure: kaaa, destination: kbbb, enroute: points}));
        await settle();

        //Room for 20 en route waypoints: the departure, 18 temporary waypoints and the destination, which keeps its place
        const loaded = idents();
        expect(loaded).toHaveLength(20);
        expect(loaded[0]).toBe('KAAA');
        expect(loaded[19]).toBe('KBBB');
        const held: string[] = [];
        repository.forEach(fac => held.push(fac.icaoStruct.ident));
        expect(held.sort()).toEqual(loaded.slice(1, 19).sort());
        expect(messageTexts()).toHaveLength(7);
    });

    it('a cleared route empties FPL 0 and keeps a Direct To', async () => {
        manager.sync(efbRoute({departure: kaaa, destination: kbbb}));
        await settle();
        const fpl0 = nav.state.activeWaypoint.fpl0;
        nav.state.activeWaypoint.directTo(kaaa, kbbb);
        showFpl0.mockClear();

        manager.sync(null);
        await settle();

        expect(fpl0.getLegs()).toEqual([]);
        expect(nav.state.activeWaypoint.isDctNavigation()).toBe(true);
        expect(nav.state.activeWaypoint.getActiveWpt()?.icaoStruct.ident).toBe('KBBB');
        expect(showFpl0).toHaveBeenCalledTimes(1);
    });

    it('a route that replaces FPL 0 ends a Direct To', async () => {
        manager.sync(efbRoute({departure: kaaa, destination: kbbb}));
        await settle();
        nav.state.activeWaypoint.directTo(kaaa, kbbb);

        manager.sync(efbRoute({departure: kbbb, destination: kccc}));
        await settle();

        expect(nav.state.activeWaypoint.isDctNavigation()).toBe(false);
    });
});
