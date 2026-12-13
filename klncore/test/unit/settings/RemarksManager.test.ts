import {beforeEach, describe, expect, it} from 'vitest';
import {AirportFacility, DefaultUserSettingManager, EventBus, Facility, FacilitySearchType, ICAO, IcaoValue, UserSettingDefinition} from '@microsoft/msfs-sdk';
import {RemarkSettingsTypes, RemarksChangedEvent, RemarksManager} from '../../../src/settings/RemarksManager';
import {UserMemoryLostEvent} from '../../../src/PowerEvent';
import {ActualFacilityClient, KLNFacilityLoader} from '../../../src/data/navdata/KLNFacilityLoader';
import {KLNFacilityRepository} from '../../../src/data/navdata/KLNFacilityRepository';
import {MemoryFacilityClient} from '../../../testing/navdata/MemoryFacilityClient';
import {airport, userAirport} from '../../../testing/navdata/builders';

// Persisted user data, docs/architecture.md Core 7: an airport's remarks are stored in the slots rmk0 to rmk99. The
// setting remarkFormat names the slots' format (#562): 0, the versions before, is the ident (padded to 4 characters)
// followed by three lines of 11 characters; 2 is the waypoint's ICAO as a V2 string (19 characters) followed by the
// three lines. The page behavior (three lines of 11, at most 100 airports) is KLN 90B 3-47 (KLN 89 APT 6, 3-50, 3-51: up to 100 waypoints; the guide says lines of 14 characters, the unit passes 16 from its trainer, 2026-12-05). Users keep their remarks across
// versions, so the format is a contract (CLAUDE.md "Public contract with aircraft", persisted user data).
const bus = new EventBus();
const NUM_REMARKS = 100;
const MAX_USER_WAYPOINTS = 250;

/** The slots a unit passes in: rmk0 to rmk<count - 1> and the format of the slots, of an earlier version's default */
function buildSlots(slotBus: EventBus, count: number): DefaultUserSettingManager<RemarkSettingsTypes> {
    const defs: UserSettingDefinition<string | number>[] = [];
    for (let i = 0; i < count; i++) {
        defs.push({name: `rmk${i}`, defaultValue: ''});
    }
    defs.push({name: 'remarkFormat', defaultValue: 0});
    return new DefaultUserSettingManager(slotBus, defs) as unknown as DefaultUserSettingManager<RemarkSettingsTypes>;
}

const remarkSettings = buildSlots(bus, NUM_REMARKS);
const repo = KLNFacilityRepository.getRepository(bus, MAX_USER_WAYPOINTS);
const formatSetting = remarkSettings.getSetting('remarkFormat');

/** The ICAO of a database airport of the ident, as the ident search and the navdata builders give it: no region. A load gives the airport's own region (`K1`), sim 2026-12-13 */
const apt = (ident: string): IcaoValue => ICAO.value('A', '', '', ident);
/** The idents of the waypoints with remarks, in the manager's order */
const idents = (manager: RemarksManager): string[] => manager.getWaypointsWithRemarks().map(icao => icao.ident);
const v2 = (ident: string): string => ICAO.valueToStringV2(apt(ident));

/** A facility loader over database airports, with the repository of the user waypoints */
function loaderWith(...facilities: Facility[]): KLNFacilityLoader {
    return new KLNFacilityLoader(new MemoryFacilityClient(facilities) as unknown as ActualFacilityClient, repo);
}

/** A manager over slots of format 0, converted with a loader that finds none of the idents: each keeps its ident under a database airport's ICAO */
async function migratedManager(): Promise<RemarksManager> {
    formatSetting.set(0);
    const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});
    await manager.migrate(loaderWith());
    return manager;
}

function slot(i: number): string {
    return remarkSettings.getSetting(`rmk${i}`).get();
}

function setSlot(i: number, value: string): void {
    remarkSettings.getSetting(`rmk${i}`).set(value);
}

const EMPTY_LINES = ['           ', '           ', '           '];

// The unit stage has no teardown: the slots are shared by the tests of this file. A new store is of format 2, as a
// unit's first boot after #562 leaves it
beforeEach(() => {
    remarkSettings.getAllSettings().forEach(s => s.resetToDefault());
    formatSetting.set(2);
    const all: Facility[] = [];
    repo.forEach(f => all.push(f));
    all.forEach(f => repo.remove(f));
});

describe('remarks storage format', () => {
    it('stores the V2 ICAO and three lines of 11 characters in rmk0', async () => {
        const manager = await migratedManager(); // A store of an earlier version without remarks
        const kaaa = airport('KAAA', 47, 8);

        manager.saveRemarks(kaaa.icaoStruct, ['LINE1      ', 'LINE2      ', 'LINE3      ']);

        expect(slot(0)).toBe(ICAO.valueToStringV2(kaaa.icaoStruct) + 'LINE1      LINE2      LINE3      ');
        expect(slot(0)).toBe('A          KAAA    LINE1      LINE2      LINE3      ');
        expect(slot(1)).toBe('');
        expect(formatSetting.get()).toBe(2);
    });

    it('loads the remarks from hand-written slots of format 2 and lists the waypoints sorted by ident', () => {
        setSlot(0, 'A          KBBB    LINE ONE   LINE TWO   LINE THREE ');
        setSlot(1, 'AXX        KAAA    A          B          C          ');

        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});

        expect(manager.getRemarks(apt('KBBB'))).toEqual(['LINE ONE   ', 'LINE TWO   ', 'LINE THREE ']);
        expect(manager.getRemarks(ICAO.value('A', 'XX', '', 'KAAA'))).toEqual(['A          ', 'B          ', 'C          ']);
        expect(manager.getRemarks(apt('KAAA'))).toEqual(EMPTY_LINES);
        expect(manager.getWaypointsWithRemarks()).toEqual([ICAO.value('A', 'XX', '', 'KAAA'), apt('KBBB')]);
    });

    it('returns three blank lines for an airport without remarks', () => {
        setSlot(0, 'A          KBBB    LINE ONE   LINE TWO   LINE THREE ');

        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});

        expect(manager.getRemarks(apt('KCCC'))).toEqual(EMPTY_LINES);
    });

    it('round-trips four-character airports through a new manager', () => {
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});
        manager.saveRemarks(apt('KBBB'), ['LINE ONE   ', 'LINE TWO   ', 'LINE THREE ']);
        manager.saveRemarks(apt('KAAA'), ['FUEL 100LL ', '           ', '           ']);

        const reloaded = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});

        expect(idents(reloaded)).toEqual(['KAAA', 'KBBB']);
        expect(reloaded.getRemarks(apt('KBBB'))).toEqual(['LINE ONE   ', 'LINE TWO   ', 'LINE THREE ']);
        expect(reloaded.getRemarks(apt('KAAA'))).toEqual(['FUEL 100LL ', '           ', '           ']);
    });

    it('publishes the V2 string of the waypoint whose remarks changed', () => {
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});
        const published: string[] = [];
        const sub = bus.getSubscriber<RemarksChangedEvent>().on('changed').handle(v => published.push(v));
        published.length = 0; // The handler is called at once with the cached value of an earlier test

        manager.saveRemarks(ICAO.value('A', 'XX', '', 'UAPT'), ['X          ', '           ', '           ']);
        sub.destroy();

        expect(published).toEqual(['AXX        UAPT    ']);
    });
});

// #562: a user airport and a database airport of one ident are two waypoints, and each keeps its own remarks
describe('remarks of two airports of one ident (#562)', () => {
    it('keeps the remarks of a user airport and of the database airport of the same ident apart', () => {
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});
        const user = ICAO.value('A', 'XX', '', 'KAAA');

        manager.saveRemarks(apt('KAAA'), ['DATABASE   ', '           ', '           ']);
        manager.saveRemarks(user, ['USER       ', '           ', '           ']);
        const reloaded = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});

        expect(reloaded.getRemarks(apt('KAAA'))).toEqual(['DATABASE   ', '           ', '           ']);
        expect(reloaded.getRemarks(user)).toEqual(['USER       ', '           ', '           ']);
        expect(reloaded.getWaypointsWithRemarks()).toEqual([apt('KAAA'), user]); // One ident: sorted by the V2 string

        reloaded.deleteRemarks(user);
        expect(reloaded.getWaypointsWithRemarks()).toEqual([apt('KAAA')]);
    });
});

// #596: one database airport arrives with an empty region (ident search) and with its own (a load); the remark is one
describe('remarks of one airport in both region forms (#596)', () => {
    const k1 = ICAO.value('A', 'K1', '', 'KAAA');
    const lines: [string, string, string] = ['LINE1      ', 'LINE2      ', 'LINE3      '];
    const newManager = () => new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});

    it('finds the converted remark of a format-0 slot by the airport as the sim loads it', async () => {
        formatSetting.set(0);
        setSlot(0, 'KAAALINE1      LINE2      LINE3      ');
        const manager = newManager();

        await manager.migrate(loaderWith(airport('KAAA', 47, 8)));

        expect(manager.getRemarks(k1)).toEqual(lines);
        expect(slot(0)).toBe('A          KAAA    LINE1      LINE2      LINE3      ');
    });

    it('finds a remark saved with the region by the airport without it, and the reverse', () => {
        const manager = newManager();
        manager.saveRemarks(k1, lines);
        expect(manager.getRemarks(apt('KAAA'))).toEqual(lines);
        expect(manager.hasRemarks(apt('KAAA'))).toBe(true);
        expect(slot(0)).toBe('A          KAAA    LINE1      LINE2      LINE3      ');
        manager.deleteRemarks(apt('KAAA'));
        expect(manager.hasRemarks(k1)).toBe(false);

        manager.saveRemarks(apt('KAAA'), lines);
        expect(manager.getRemarks(k1)).toEqual(lines);
        expect(manager.hasRemarks(k1)).toBe(true);
        manager.deleteRemarks(k1);
        expect(manager.hasRemarks(apt('KAAA'))).toBe(false);
        expect(manager.getWaypointsWithRemarks()).toEqual([]);
    });

    it('finds a format-2 slot written with the region by the airport without it', () => {
        setSlot(0, ICAO.valueToStringV2(k1) + lines.join(''));

        const manager = newManager();

        expect(manager.getRemarks(apt('KAAA'))).toEqual(lines);
        expect(manager.hasRemarks(apt('KAAA'))).toBe(true);
        expect(manager.getWaypointsWithRemarks()).toEqual([apt('KAAA')]);
    });

    it('keeps the lower slot when two slots are one airport, and counts one remark', () => {
        setSlot(0, ICAO.valueToStringV2(k1) + lines.join(''));
        setSlot(1, v2('KAAA') + 'OTHER      OTHER      OTHER      ');

        const manager = newManager();

        expect(manager.getRemarks(apt('KAAA'))).toEqual(lines);
        expect(manager.getWaypointsWithRemarks()).toHaveLength(1);
    });

    it('keeps the remark of a user airport apart from that of the database airport of its ident', () => {
        const manager = newManager();
        const user = ICAO.value('A', 'XX', '', 'KAAA');
        manager.saveRemarks(user, ['USER       ', '           ', '           ']);
        manager.saveRemarks(k1, lines);

        expect(manager.getRemarks(user)).toEqual(['USER       ', '           ', '           ']);
        expect(manager.getRemarks(apt('KAAA'))).toEqual(lines);
        expect(newManager().getWaypointsWithRemarks()).toHaveLength(2);
    });
});

// #562: the slots of the versions before (remarkFormat 0) hold the ident. migrate looks each ident up with the facility
// loader and keys the remark by the first airport it finds; the slots are then written as format 2
describe('the conversion of the remarks of earlier versions (#562)', () => {
    it('migrates format-0 slots by ident to the airport the facility loader finds first', async () => {
        formatSetting.set(0);
        setSlot(0, 'KAAALINE1      LINE2      LINE3      ');
        setSlot(1, 'ABC LINE1      LINE2      LINE3      '); // #140: a three-character ident
        const kaaa = airport('KAAA', 47, 8);
        const abc = airport('ABC', 47, 9);
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});

        await manager.migrate(loaderWith(kaaa, abc));

        expect(manager.getRemarks(kaaa.icaoStruct)).toEqual(['LINE1      ', 'LINE2      ', 'LINE3      ']);
        expect(manager.getRemarks(abc.icaoStruct)).toEqual(['LINE1      ', 'LINE2      ', 'LINE3      ']);
        expect(slot(0)).toBe(ICAO.valueToStringV2(kaaa.icaoStruct) + 'LINE1      LINE2      LINE3      ');
        expect(slot(1)).toBe(ICAO.valueToStringV2(abc.icaoStruct) + 'LINE1      LINE2      LINE3      ');
        expect(slot(2)).toBe('');
        expect(formatSetting.get()).toBe(2);
        expect(idents(new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11}))).toEqual(['ABC', 'KAAA']);
    });

    it('migrates a user airport\'s remark to the user airport', async () => {
        formatSetting.set(0);
        setSlot(0, 'UAPTLINE1      LINE2      LINE3      ');
        const user = {...airport('UAPT', 47, 8, {region: 'XX'}), icaoStruct: ICAO.value('A', 'XX', '', 'UAPT')} as AirportFacility;
        repo.add(user);
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});

        await manager.migrate(loaderWith(airport('KAAA', 47, 8)));

        expect(manager.getRemarks(ICAO.value('A', 'XX', '', 'UAPT'))).toEqual(['LINE1      ', 'LINE2      ', 'LINE3      ']);
        expect(manager.getRemarks(apt('UAPT'))).toEqual(EMPTY_LINES);
        expect(slot(0)).toBe('AXX        UAPT    LINE1      LINE2      LINE3      ');
    });

    it('keeps a remark whose ident finds no airport, under the database airport\'s ICAO', async () => {
        formatSetting.set(0);
        setSlot(0, 'GONELINE1      LINE2      LINE3      ');
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});

        await manager.migrate(loaderWith(airport('KAAA', 47, 8)));

        expect(manager.getRemarks(ICAO.value('A', '', '', 'GONE'))).toEqual(['LINE1      ', 'LINE2      ', 'LINE3      ']);
        expect(slot(0)).toBe('A          GONE    LINE1      LINE2      LINE3      ');
    });

    it('does not migrate again once the format is 2', async () => {
        // Read as format 0, this slot would be the ident "AXX" with lines shifted by 15 characters
        const stored = 'AXX        KAAA    LINE1      LINE2      LINE3      ';
        setSlot(0, stored);
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});

        await manager.migrate(loaderWith(airport('KAAA', 47, 8)));

        expect(slot(0)).toBe(stored);
        expect(manager.getWaypointsWithRemarks()).toEqual([ICAO.value('A', 'XX', '', 'KAAA')]);
        expect(formatSetting.get()).toBe(2);
    });

    it('shows the remarks of format-0 slots only once migrate has run', async () => {
        formatSetting.set(0);
        setSlot(0, 'KAAALINE1      LINE2      LINE3      ');
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});
        expect(manager.getWaypointsWithRemarks()).toEqual([]);
        expect(formatSetting.get()).toBe(0);

        await manager.migrate(loaderWith());

        expect(manager.getWaypointsWithRemarks()).toEqual([apt('KAAA')]);
    });

    it('writes no slot while the format-0 slots wait for migrate, and keeps a remark saved meanwhile', async () => {
        formatSetting.set(0);
        setSlot(0, 'KAAALINE1      LINE2      LINE3      ');
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});

        manager.saveRemarks(apt('KBBB'), ['NEW        ', '           ', '           ']);
        expect(slot(0)).toBe('KAAALINE1      LINE2      LINE3      ');
        expect(slot(1)).toBe('');
        expect(formatSetting.get()).toBe(0);

        await manager.migrate(loaderWith());

        const reloaded = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});
        expect(idents(reloaded)).toEqual(['KAAA', 'KBBB']);
        expect(reloaded.getRemarks(apt('KBBB'))).toEqual(['NEW        ', '           ', '           ']);
    });

    // #562: until migrate has resolved, the old remark is the airport's remark: the page shows it and a save carries it along
    it('returns the old lines of an airport whose format-0 remark waits for migrate', () => {
        formatSetting.set(0);
        setSlot(0, 'KAAALINE1      LINE2      LINE3      ');
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});

        expect(manager.getRemarks(apt('KAAA'))).toEqual(['LINE1      ', 'LINE2      ', 'LINE3      ']);
        expect(manager.getRemarks(apt('KBBB'))).toEqual(EMPTY_LINES);
    });

    it('keeps the other two old lines when one line is saved while the remark waits for migrate', async () => {
        formatSetting.set(0);
        setSlot(0, 'KAAALINE1      LINE2      LINE3      ');
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});

        const [, line2, line3] = manager.getRemarks(apt('KAAA'));
        manager.saveRemarks(apt('KAAA'), ['CHANGED    ', line2, line3]);
        await manager.migrate(loaderWith());

        expect(manager.getRemarks(apt('KAAA'))).toEqual(['CHANGED    ', 'LINE2      ', 'LINE3      ']);
        expect(idents(manager)).toEqual(['KAAA']);
    });

    // The sim's ident search is a prefix search: ABCD answers the search for ABC, but it is not the airport ABC
    it('takes only an airport of the exact ident, not one the prefix search finds', async () => {
        formatSetting.set(0);
        setSlot(0, 'ABC LINE1      LINE2      LINE3      ');
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});

        await manager.migrate(loaderWith(airport('ABCD', 47, 8)));

        expect(manager.getRemarks(apt('ABC'))).toEqual(['LINE1      ', 'LINE2      ', 'LINE3      ']);
        expect(manager.getRemarks(apt('ABCD'))).toEqual(EMPTY_LINES);
        expect(manager.getWaypointsWithRemarks()).toEqual([apt('ABC')]);
    });

    // The loader's search puts a user waypoint of the exact ident in front of the sim's answer (KLNFacilityLoader
    // addUserWaypoints, then a stable sort by ident), so of a user airport and a database airport KAAA the user
    // airport is the first answer, and the remark goes to it
    it('takes the first airport of the loader\'s answer when a user and a database airport share the ident', async () => {
        formatSetting.set(0);
        setSlot(0, 'KAAALINE1      LINE2      LINE3      ');
        const user = {...airport('KAAA', 47.1, 8.1, {region: 'XX'}), icaoStruct: ICAO.value('A', 'XX', '', 'KAAA')} as AirportFacility;
        repo.add(user);
        const loader = loaderWith(airport('KAAA', 47, 8));
        expect((await loader.searchByIdentWithIcaoStructs(FacilitySearchType.Airport, 'KAAA')).map(i => ICAO.valueToStringV2(i)))
            .toEqual(['AXX        KAAA    ', 'A          KAAA    ']); // Precondition: the order of the answer
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});

        await manager.migrate(loader);

        expect(manager.getWaypointsWithRemarks().map(i => ICAO.valueToStringV2(i))).toEqual(['AXX        KAAA    ']);
        expect(manager.getRemarks(apt('KAAA'))).toEqual(EMPTY_LINES);
    });

    // A remark saved while the format-0 slots wait for migrate is newer than the stored one of the same airport
    it('keeps a remark saved while migrate waits over the stored remark of the same airport', async () => {
        formatSetting.set(0);
        setSlot(0, 'KAAAOLD1       OLD2       OLD3       ');
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});

        manager.saveRemarks(apt('KAAA'), ['NEW1       ', 'NEW2       ', 'NEW3       ']);
        await manager.migrate(loaderWith(airport('KAAA', 47, 8)));

        expect(manager.getRemarks(apt('KAAA'))).toEqual(['NEW1       ', 'NEW2       ', 'NEW3       ']);
        expect(slot(0)).toBe('A          KAAA    NEW1       NEW2       NEW3       ');
    });

    // OTH 4 listens to changed: a page shown while migrate finishes lists the converted remarks
    it('publishes the V2 string of every converted remark when migrate finishes', async () => {
        formatSetting.set(0);
        setSlot(0, 'KBBBLINE1      LINE2      LINE3      ');
        setSlot(1, 'KAAALINE1      LINE2      LINE3      ');
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});
        const published: string[] = [];
        const sub = bus.getSubscriber<RemarksChangedEvent>().on('changed').handle(v => published.push(v));
        published.length = 0; // The handler is called at once with the cached value of an earlier test

        await manager.migrate(loaderWith());
        sub.destroy();

        expect([...published].sort()).toEqual(['A          KAAA    ', 'A          KBBB    ']);
    });

    // #461: a loss of the user memory while migrate waits for the loader drops the format-0 remarks it was converting
    it('drops the format-0 remarks when the user memory is lost while migrate runs (#461)', async () => {
        formatSetting.set(0);
        setSlot(0, 'KAAALINE1      LINE2      LINE3      ');
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});

        const migration = manager.migrate(loaderWith());
        setSlot(0, '');
        bus.getPublisher<UserMemoryLostEvent>().pub('userMemoryLost', undefined, false, false); // Not cached, as PowerSupply publishes it
        await migration;

        expect(manager.getWaypointsWithRemarks()).toEqual([]);
        expect(slot(0)).toBe('');
        expect(formatSetting.get()).toBe(2);
    });
});

describe('remarks of a deleted airport and of many airports (#92)', () => {
    // KLN 90B 3-47: deleting an airport's remarks removes them. This sibling holds the live manager and passes today.
    it('removes a deleted airport from the manager that deleted it', () => {
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});
        manager.saveRemarks(apt('KAAA'), ['A          ', '           ', '           ']);

        manager.deleteRemarks(apt('KAAA'));

        expect(manager.getWaypointsWithRemarks()).toEqual([]);
        expect(manager.getRemarks(apt('KAAA'))).toEqual(EMPTY_LINES);
    });

    it('does not bring a deleted remark back after a reload (#92)', () => {
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});
        manager.saveRemarks(apt('KAAA'), ['A          ', '           ', '           ']);
        manager.deleteRemarks(apt('KAAA'));

        expect(new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11}).getWaypointsWithRemarks()).toEqual([]);
    });

    // Ten airports were all the slots there were before #92
    it('keeps the remarks of ten airports after a reload', () => {
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});
        for (let i = 0; i < 10; i++) {
            manager.saveRemarks(apt(`K${String.fromCharCode(65 + i)}AA`), ['X          ', '           ', '           ']);
        }

        expect(idents(new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11}))).toEqual(
            ['KAAA', 'KBAA', 'KCAA', 'KDAA', 'KEAA', 'KFAA', 'KGAA', 'KHAA', 'KIAA', 'KJAA']);
    });

    // KLN 90B 3-47: the unit holds the remarks of up to 100 airports
    it('keeps the remarks of an 11th airport after a reload (#92)', () => {
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});
        for (let i = 0; i < 11; i++) {
            manager.saveRemarks(apt(`K${String.fromCharCode(65 + i)}AA`), ['X          ', '           ', '           ']);
        }

        expect(new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11}).getWaypointsWithRemarks()).toHaveLength(11);
    });
});

describe('remarks of an airport with a three-character ident (#140)', () => {
    // KLN 90B 3-47: remarks belong to an airport. The ident-length premise is not from KLN 90B 3-47: the format-0 slots hold the ident
    // in a 4-cell field (docs/architecture.md Core 7), and real airport databases carry 3-character idents, so a shorter
    // ident has to survive the save and the load.
    it('restores the remarks of an airport with a three-character ident after a reload (#140)', () => {
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});
        manager.saveRemarks(apt('ABC'), ['LINE ONE   ', 'LINE TWO   ', 'LINE THREE ']);

        const reloaded = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});

        expect(idents(reloaded)).toEqual(['ABC']);
        expect(reloaded.getRemarks(apt('ABC'))).toEqual(['LINE ONE   ', 'LINE TWO   ', 'LINE THREE ']);
    });

    // The V2 string has a fixed length whatever the ident's, so the three lines start at character 19 (#562)
    it.each([
        ['ABC', 'A          ABC     '],
        ['AB', 'A          AB      '],
        ['A', 'A          A       '],
        ['ABCD', 'A          ABCD    '],
    ])('stores the ident %s as %j in front of the three lines (#140, #562)', (ident, stored) => {
        new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11}).saveRemarks(apt(ident), ['LINE ONE   ', 'LINE TWO   ', 'LINE THREE ']);

        expect(slot(0)).toBe(`${stored}LINE ONE   LINE TWO   LINE THREE `);
    });

    // The format-0 slots of earlier versions: the ident is padded with blanks to 4 characters
    it.each([
        ['ABC', 'ABC '],
        ['AB', 'AB  '],
        ['ABCD', 'ABCD'],
    ])('loads the ident %s from a format-0 slot that holds %j in front of the three lines (#140)', async (ident, stored) => {
        setSlot(0, `${stored}LINE ONE   LINE TWO   LINE THREE `);

        const manager = await migratedManager();

        expect(idents(manager)).toEqual([ident]);
        expect(manager.getRemarks(apt(ident))).toEqual(['LINE ONE   ', 'LINE TWO   ', 'LINE THREE ']);
    });

    // The live manager keeps the three-character airport, whatever the slots hold, so a failure of the reload tests above is not about this
    it('keeps the remarks of a three-character airport in the manager that saved them', () => {
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});

        manager.saveRemarks(apt('ABC'), ['LINE ONE   ', 'LINE TWO   ', 'LINE THREE ']);

        expect(idents(manager)).toEqual(['ABC']);
        expect(manager.getRemarks(apt('ABC'))).toEqual(['LINE ONE   ', 'LINE TWO   ', 'LINE THREE ']);
    });
});

/** A manager loaded from 100 stored slots, the airports K000 to K099, laid out by hand in format 2 */
function managerWith100Airports(): RemarksManager {
    for (let i = 0; i < 100; i++) {
        setSlot(i, `${v2(`K${String(i).padStart(3, '0')}`)}X          ${' '.repeat(22)}`);
    }
    return new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});
}

describe('remarks of a 101st airport (KLN 90B 3-47, C-2)', () => {
    // KLN 90B 3-47: the unit holds the remarks of up to 100 airports. This is the sibling of the pin below: the same manager
    it('holds the remarks of 100 airports (KLN 90B 3-47)', () => {
        const manager = managerWith100Airports();

        expect(manager.getWaypointsWithRemarks()).toHaveLength(100);
        expect(manager.getRemarks(apt('K099'))).toEqual(['X          ', '           ', '           ']);
    });

    // KLN 90B C-2: the message RMKS FULL says that the remarks of another airport do not fit. Before #92 the guard read the
    // length of an object that has none, so it never fired and the save went on to a slot that did not exist
    it('refuses the remarks of a 101st airport with RMKS FULL (KLN 90B 3-47, C-2, #92)', () => {
        const manager = managerWith100Airports();

        expect(() => manager.saveRemarks(apt('KZZA'), ['X          ', '           ', '           '])).toThrow('RMKS FULL');
        expect(manager.getWaypointsWithRemarks()).toHaveLength(100);
        expect(idents(manager)).not.toContain('KZZA');
    });

    // The format-0 slots that wait for migrate count: 100 of them leave no room for another airport (#562)
    it('refuses the remarks of a 101st airport while 100 format-0 slots wait for migrate (#562)', () => {
        formatSetting.set(0);
        for (let i = 0; i < 100; i++) {
            setSlot(i, `K${String(i).padStart(3, '0')}X          ${' '.repeat(22)}`);
        }
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});

        expect(() => manager.saveRemarks(apt('KZZA'), ['X          ', '           ', '           '])).toThrow('RMKS FULL');
    });
});

// KLN 90B 3-47 gives room for the remarks of 100 airports and KLN 90B C-2 names RMKS FULL for one more. A change or a delete of an
// airport that is listed adds no airport, so it fits a full list (the note on #92)
describe('remarks of an airport in a full list (#92)', () => {
    it('changes the remarks of an airport in a full list, and keeps the change after a reload (#92)', () => {
        const manager = managerWith100Airports();

        manager.saveRemarks(apt('K050'), ['CHANGED    ', '           ', '           ']);

        expect(new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11}).getRemarks(apt('K050'))).toEqual(['CHANGED    ', '           ', '           ']);
    });

    it('deletes the remarks of an airport in a full list, which makes room for another (#92)', () => {
        const manager = managerWith100Airports();

        manager.deleteRemarks(apt('K050'));
        manager.saveRemarks(apt('KZZA'), ['X          ', '           ', '           ']);

        const reloaded = idents(new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11}));
        expect(reloaded).toHaveLength(100);
        expect(reloaded).not.toContain('K050');
        expect(reloaded).toContain('KZZA');
    });

    // The last slot is emptied too: the airport stored in rmk99 does not come back after a reload once it is deleted
    it('empties the last slot when the airport stored in it is deleted, and does not bring it back (#92)', () => {
        const manager = managerWith100Airports();
        expect(slot(99)).toBe(`${v2('K099')}X          ${' '.repeat(22)}`);

        manager.deleteRemarks(apt('K099'));

        expect(slot(99)).toBe('');
        const reloaded = idents(new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11}));
        expect(reloaded).toHaveLength(99);
        expect(reloaded).not.toContain('K099');
    });

    // OTH 4 deletes only listed airports and APT 5 always saves its three lines, so a pilot cannot reach this; the
    // method is public, and a delete never overflows the list
    it('accepts the delete of an airport without remarks in a full list (#92)', () => {
        const manager = managerWith100Airports();

        expect(() => manager.deleteRemarks(apt('KZZA'))).not.toThrow();
        expect(manager.getWaypointsWithRemarks()).toHaveLength(100);
    });
});

describe('a unit with longer lines', () => {
    it('stores and reloads three lines of 14 characters, and an unknown waypoint has blank lines of 14', () => {
        const ownBus = new EventBus();
        const slots = buildSlots(ownBus, 100);
        const kaaa = airport('KAAA', 47, 8);
        const lines: [string, string, string] = ['ABCDEFGHIJKLMN', '01234567890123', 'abcdefghijklmn'];
        slots.getSetting('remarkFormat').set(2);
        const manager = new RemarksManager(ownBus, slots, {slotCount: 100, lineLength: 14});

        manager.saveRemarks(kaaa.icaoStruct, lines);

        expect(slots.getSetting('rmk0').get()).toBe('A          KAAA    ABCDEFGHIJKLMN01234567890123abcdefghijklmn');
        const reloaded = new RemarksManager(ownBus, slots, {slotCount: 100, lineLength: 14});
        expect(reloaded.getRemarks(kaaa.icaoStruct)).toEqual(lines);
        expect(reloaded.getRemarks(apt('KBBB'))).toEqual([' '.repeat(14), ' '.repeat(14), ' '.repeat(14)]);
    });

    it('pads the lines of a slot that is shorter than three lines to 14 cells', () => {
        const ownBus = new EventBus();
        const slots = buildSlots(ownBus, 100);
        slots.getSetting('remarkFormat').set(2);
        slots.getSetting('rmk0').set('A          KAAA    AB            ' + ' '.repeat(14) + 'XYZ');
        slots.getSetting('rmk1').set('A          KBBB    ONLY');

        const manager = new RemarksManager(ownBus, slots, {slotCount: 100, lineLength: 14});

        expect(manager.getRemarks(apt('KAAA'))).toEqual(['AB            ', '              ', 'XYZ           ']);
        expect(manager.getRemarks(apt('KBBB'))).toEqual(['ONLY          ', '              ', '              ']);
    });
});

// KLN 89 trainer, 2026-12-05 (docs/kln89-trainer-record.md): a remark whose three lines were cleared to blanks stays on the
// remarks list, with blank lines, until it is deleted there (#567)
describe('a remark cleared to blank lines (#567)', () => {
    it('stays listed with blank lines until deleteRemarks removes it', () => {
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});
        manager.saveRemarks(apt('KAAA'), ['A          ', '           ', '           ']);

        manager.saveRemarks(apt('KAAA'), ['           ', '           ', '           ']);

        expect(manager.getWaypointsWithRemarks()).toEqual([apt('KAAA')]);
        expect(manager.getRemarks(apt('KAAA'))).toEqual(EMPTY_LINES);
        manager.deleteRemarks(apt('KAAA'));
        expect(manager.getWaypointsWithRemarks()).toEqual([]);
    });

    it('has a remark by hasRemarks, which an airport without one and a deleted one have not', () => {
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});
        manager.saveRemarks(apt('KAAA'), ['           ', '           ', '           ']);
        manager.saveRemarks(apt('KDDD'), ['TEXT       ', '           ', '           ']);

        expect([manager.hasRemarks(apt('KAAA')), manager.hasRemarks(apt('KDDD')), manager.hasRemarks(apt('KBBB'))]).toEqual([true, true, false]);
        //A user airport of the same ident is another waypoint (#562)
        expect(manager.hasRemarks(ICAO.value('A', 'XX', '', 'KAAA'))).toBe(false);
        manager.deleteRemarks(apt('KAAA'));
        expect(manager.hasRemarks(apt('KAAA'))).toBe(false);
    });

    it('keeps its slot over a reload', () => {
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});
        manager.saveRemarks(apt('KBBB'), ['           ', '           ', '           ']);

        expect(slot(0)).toBe(v2('KBBB') + ' '.repeat(33));
        const reloaded = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});
        expect(idents(reloaded)).toEqual(['KBBB']);
    });

    it('stores lines of no characters as blank lines of the unit\'s length', () => {
        const manager = new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});

        manager.saveRemarks(apt('KCCC'), ['', '', '']);

        expect(idents(manager)).toEqual(['KCCC']);
        expect(manager.getRemarks(apt('KCCC'))).toEqual(EMPTY_LINES);
    });

    it('counts for RMKS FULL', () => {
        const manager = managerWith100Airports();
        manager.saveRemarks(apt('K050'), ['           ', '           ', '           ']);

        expect(manager.getWaypointsWithRemarks()).toHaveLength(100);
        expect(() => manager.saveRemarks(apt('KZZA'), ['           ', '           ', '           '])).toThrow('RMKS FULL');
    });
});

// #563: a remark goes with its waypoint. The repository publishes the removal of a user waypoint, and at the boot a remark
// whose waypoint no longer exists (a user waypoint the repository lacks, an airport the data base lacks) is dropped
// (KLN 89 3-57, 3-66; KLN 90B 3-47; KLN 89 trainer, 2026-12-05)
describe('remarks of waypoints that no longer exist (#563)', () => {
    const zqaIcao = ICAO.value('U', 'XX', '', 'ZQA');
    const userWaypoint = (icao: IcaoValue): Facility => ({icao: ICAO.valueToStringV1(icao), icaoStruct: icao, lat: 47, lon: 8, name: '', region: 'XX'}) as unknown as Facility;
    const lines: [string, string, string] = ['LINE1      ', '           ', '           '];
    const newManager = () => new RemarksManager(bus, remarkSettings, {slotCount: NUM_REMARKS, lineLength: 11});

    it('deletes the remark of a user waypoint the repository removes', () => {
        const manager = newManager();
        const zqa = userWaypoint(zqaIcao);
        manager.saveRemarks(zqaIcao, lines);
        manager.saveRemarks(apt('KAAA'), lines);
        repo.add(zqa);
        const published: string[] = [];
        const sub = bus.getSubscriber<RemarksChangedEvent>().on('changed').handle(v => published.push(v));
        published.length = 0;

        repo.remove(zqa);
        sub.destroy();

        expect(manager.hasRemarks(zqaIcao)).toBe(false);
        expect(manager.hasRemarks(apt('KAAA'))).toBe(true);
        expect(slot(0)).toBe(v2('KAAA') + lines.join(''));
        expect(slot(1)).toBe('');
        expect(published).toEqual([ICAO.valueToStringV2(zqaIcao)]);
    });

    // The KLN 90B's persistor removes the user waypoints at a loss of the user memory, from a handler it subscribed
    // before the manager existed: each removal reaches the manager before its own loss handler (#461)
    it('a loss whose removals come before its own handler leaves every slot empty', () => {
        const zqa = userWaypoint(zqaIcao);
        repo.add(zqa);
        const removal = bus.getSubscriber<UserMemoryLostEvent>().on('userMemoryLost').handle(() => {
            remarkSettings.getAllSettings().filter(s => s.definition.name !== 'remarkFormat').forEach(s => s.set('')); // The unit's wipe
            repo.remove(zqa);
        });
        const manager = newManager();
        manager.saveRemarks(apt('KAAA'), lines);
        manager.saveRemarks(zqaIcao, lines);

        bus.getPublisher<UserMemoryLostEvent>().pub('userMemoryLost', undefined, false, false);
        removal.destroy();

        expect(manager.getWaypointsWithRemarks()).toEqual([]);
        expect(slot(0)).toBe('');
        expect(slot(1)).toBe('');
        expect(newManager().getWaypointsWithRemarks()).toEqual([]);
    });

    it('keeps the remark of a waypoint replaced by one of the same ICAO', () => {
        const manager = newManager();
        manager.saveRemarks(zqaIcao, lines);

        repo.add(userWaypoint(zqaIcao));
        repo.add(userWaypoint(zqaIcao));

        expect(manager.hasRemarks(zqaIcao)).toBe(true);
    });

    it('dropMissing drops a database airport the data base no longer has', async () => {
        const manager = newManager();
        manager.saveRemarks(apt('KAAA'), lines);
        manager.saveRemarks(apt('KZZZ'), lines);
        const published: string[] = [];
        const sub = bus.getSubscriber<RemarksChangedEvent>().on('changed').handle(v => published.push(v));
        published.length = 0; // The handler is called at once with the cached value of an earlier test

        await manager.dropMissing(loaderWith(airport('KAAA', 47, 8)), repo);
        sub.destroy();

        expect(published).toEqual([v2('KZZZ')]);
        expect(idents(manager)).toEqual(['KAAA']);
        expect(slot(0)).toBe(v2('KAAA') + lines.join(''));
        expect(slot(1)).toBe('');
    });

    it('dropMissing drops the database airport of an ident whose database airport is gone, keeps the user airport (#596)', async () => {
        const manager = newManager();
        const userIcao = ICAO.value('A', 'XX', '', 'KAAA');
        manager.saveRemarks(apt('KAAA'), lines);
        manager.saveRemarks(userIcao, lines);
        repo.add(userAirport('KAAA', 47, 8));

        await manager.dropMissing(loaderWith(), repo);

        expect(manager.hasRemarks(apt('KAAA'))).toBe(false);
        expect(manager.hasRemarks(userIcao)).toBe(true);
        expect(slot(0)).toBe(ICAO.valueToStringV2(userIcao) + lines.join(''));
        expect(slot(1)).toBe('');
    });

    it("dropMissing drops a user waypoint's remark when the repository lacks it, keeps a stored one", async () => {
        const manager = newManager();
        const storedIcao = ICAO.value('U', 'XX', '', 'STO');
        manager.saveRemarks(zqaIcao, lines);
        manager.saveRemarks(storedIcao, lines);
        repo.add(userWaypoint(storedIcao));

        await manager.dropMissing(loaderWith(), repo);

        expect(manager.hasRemarks(zqaIcao)).toBe(false);
        expect(manager.hasRemarks(storedIcao)).toBe(true);
        expect(slot(0)).toBe(ICAO.valueToStringV2(storedIcao) + lines.join(''));
        expect(slot(1)).toBe('');
    });

    it('dropMissing keeps the remark of a type it cannot search', async () => {
        const manager = newManager();
        const odd = ICAO.value('R', '', '', 'ODD');
        manager.saveRemarks(odd, lines);

        await manager.dropMissing(loaderWith(), repo);

        expect(manager.hasRemarks(odd)).toBe(true);
    });

    /** A loader over a client whose search answers when the test says */
    function gatedLoader(answer: (ident: string) => Promise<IcaoValue[]>): KLNFacilityLoader {
        const client = {searchByIdentWithIcaoStructs: (_type: FacilitySearchType, ident: string) => answer(ident)};
        return new KLNFacilityLoader(client as unknown as ActualFacilityClient, repo);
    }

    it('dropMissing keeps a remark whose search rejects', async () => {
        const manager = newManager();
        manager.saveRemarks(apt('KZZZ'), lines);
        manager.saveRemarks(apt('KAAA'), lines);

        await manager.dropMissing(gatedLoader(ident => ident === 'KZZZ' ? Promise.reject(new Error('no db')) : Promise.resolve([])), repo);

        expect(manager.hasRemarks(apt('KZZZ'))).toBe(true);
        expect(manager.hasRemarks(apt('KAAA'))).toBe(false); //The answer of KAAA is empty: gone
    });

    it('dropMissing keeps a remark saved again while its search runs', async () => {
        const manager = newManager();
        manager.saveRemarks(apt('KZZZ'), lines);
        let release!: (icaos: IcaoValue[]) => void;
        const running = manager.dropMissing(gatedLoader(() => new Promise<IcaoValue[]>(resolve => release = resolve)), repo);

        const newer: [string, string, string] = ['NEWER      ', '           ', '           '];
        manager.saveRemarks(apt('KZZZ'), newer);
        release([]);
        await running;

        expect(manager.getRemarks(apt('KZZZ'))).toEqual(newer);
        expect(slot(0)).toBe(v2('KZZZ') + newer.join(''));
    });

    it('dropMissing changes nothing after the user memory was lost meanwhile', async () => {
        const manager = newManager();
        manager.saveRemarks(apt('KZZZ'), lines);
        let release!: (icaos: IcaoValue[]) => void;
        const running = manager.dropMissing(gatedLoader(() => new Promise<IcaoValue[]>(resolve => release = resolve)), repo);

        remarkSettings.getAllSettings().forEach(s => s.resetToDefault());
        formatSetting.set(2);
        bus.getPublisher<UserMemoryLostEvent>().pub('userMemoryLost', undefined, false, false);
        setSlot(0, 'A          KNEW    ' + lines.join('')); //Written after the loss, not part of the manager's lines
        release([]);
        await running;

        expect(slot(0)).toBe('A          KNEW    ' + lines.join(''));
        expect(manager.getWaypointsWithRemarks()).toEqual([]);
    });
});
