import {beforeAll, beforeEach, describe, expect, it, onTestFinished, vi} from 'vitest';
import {EventBus, Facility, ICAO, UserFacility, UserFacilityType} from '@microsoft/msfs-sdk';
import {KLNFacilityRepository} from '@klncore/data/navdata/KLNFacilityRepository';
import {KLN90BUserWaypointsSettings} from '../../../src/settings/KLN90BUserWaypoints';
import {KLN90BUserSettings} from '../../../src/settings/KLN90BUserSettings';
import {KLN90BSettingSaveManager} from '../../../src/settings/KLN90BUserSettingsSaverManager';
import {UserWaypointPersistor} from '../../../src/settings/UserWaypointPersistor';
import {simEnv} from '../../harness/sim/install';
import {MAX_USER_WAYPOINTS} from '../../../src/settings/KLN90BUserWaypoints';

const K = 'persistent-setting.KLN TEST.profile_1.';

// The settings manager and the repository are singletons bound to the first bus, so every test of the file shares one
const bus = new EventBus();

describe('user waypoint persistor restore', () => {
    const repo = KLNFacilityRepository.getRepository(bus, MAX_USER_WAYPOINTS);
    // One persistor for the describe: it stays subscribed to the repository for the rest of the file, so a second one
    // built by the second test would be a persistor that does not ignore the sync
    let setup: { saveManager: KLN90BSettingSaveManager, persistor: UserWaypointPersistor } | undefined;
    const userWaypointCount = () => {
        let count = 0;
        repo.forEach(() => count++);
        return count;
    };

    beforeEach(() => {
        const all: Facility[] = [];
        repo.forEach(f => all.push(f));
        all.forEach(f => repo.remove(f));
        // The settings and the save manager write what they hold; the storage is cleared after them, before the test
        // writes its own slots
        simEnv().storage.reset();
    });

    /**
     * Stores a user VOR in wpt0 and a supplementary waypoint in wpt1, builds the save manager with load and autosave and
     * the persistor, and restores. Returns the spy on SetStoredData that was installed just before the restore, so it
     * counts only the writes of the restore.
     */
    function restoreFromStorage(userDataFormat?: number) {
        const data = simEnv().storage.data;
        if (userDataFormat !== undefined) {
            data.set(K + 'userDataFormat', String(userDataFormat));
        }
        data.set(K + 'wpt0', JSON.stringify('VXX        ABC     +4730.00+00854.00+114.30+02'));
        data.set(K + 'wpt1', JSON.stringify('WXX        USRA    +4730.00-00815.50'));

        if (setup === undefined) {
            const userSettings = new KLN90BUserSettings(bus);
            setup = {
                saveManager: new KLN90BSettingSaveManager(bus, userSettings),
                persistor: new UserWaypointPersistor(bus, repo),
            };
        }
        setup.saveManager.load('KLN TEST.profile_1');
        setup.saveManager.startAutoSave('KLN TEST.profile_1');

        const spy = vi.spyOn(globalThis as any, 'SetStoredData');
        onTestFinished(() => spy.mockRestore());
        setup.persistor.restoreWaypoints();
        return spy;
    }

    // docs/architecture.md Core 7: the user waypoints stored in wpt0 to wpt249 are restored into the repository. This is
    // the setup of the pin below, asserting what works today: both slots arrive in the repository
    it('restores the stored waypoints into the repository', () => {
        restoreFromStorage(2);

        const vor = repo.get(ICAO.value('V', 'XX', '', 'ABC'))!;
        expect(vor.lat).toBeCloseTo(47.5, 6);
        expect(vor.lon).toBeCloseTo(8.9, 6);
        const usra = repo.get(ICAO.value('W', 'XX', '', 'USRA'))!;
        expect(usra.icaoStruct.ident).toBe('USRA');
        expect(usra.lat).toBeCloseTo(47.5, 6);
        expect(usra.lon).toBeCloseTo(-(8 + 15.5 / 60), 6);
    });

    // 1781156 ("Do not write user waypoints while importing them"): the sync that adding a restored waypoint fires must
    // not rewrite all slots in the saved data, because a crash during a restore would lose waypoints (#103)
    it('does not write storage while restoring (1781156) (#103)', () => {
        const spy = restoreFromStorage(2);

        expect(spy).not.toHaveBeenCalled();
        expect(repo.get(ICAO.value('V', 'XX', '', 'ABC'))).toBeDefined(); // the restore itself ran
    });

    // #575: the slots are read as V2 whatever the format says, a store without the setting included (the default is 2)
    it('reads V2 slots whatever userDataFormat says (#575)', () => {
        restoreFromStorage(0);
        expect(repo.get(ICAO.value('V', 'XX', '', 'ABC'))).toBeDefined();
        expect(repo.get(ICAO.value('W', 'XX', '', 'USRA'))).toBeDefined();
    });

    it('reads V2 slots of a store without userDataFormat (#575)', () => {
        restoreFromStorage();
        expect(repo.get(ICAO.value('V', 'XX', '', 'ABC'))).toBeDefined();
        expect(repo.get(ICAO.value('W', 'XX', '', 'USRA'))).toBeDefined();
    });

    // #575: a V1 slot does not parse, and the restore throws before it adds any waypoint
    it('throws on a V1 slot and adds no waypoint (#575)', () => {
        restoreFromStorage(2);
        const all: Facility[] = [];
        repo.forEach(f => all.push(f));
        all.forEach(f => repo.remove(f));
        simEnv().storage.data.set(K + 'wpt2', JSON.stringify('WXX    USRB +4730.00-00815.50'));
        setup!.saveManager.load('KLN TEST.profile_1');
        // A load does not empty a setting whose key the storage lacks, so the slot is emptied for the tests after this one
        onTestFinished(() => KLN90BUserWaypointsSettings.getManager(bus).getSetting('wpt2').set(''));

        expect(() => setup!.persistor.restoreWaypoints()).toThrow('wpt2');
        expect(userWaypointCount()).toBe(0);
    });

    // The restore only suspends the sync: the first change after it persists as before, so the slots are written
    // whole from the repository
    it('writes the slots again for a change after the restore (#103)', () => {
        restoreFromStorage(2);
        const slot = (i: number) => KLN90BUserWaypointsSettings.getManager(bus).getSetting(`wpt${i}`).get();

        repo.add({
            icao: '', icaoStruct: ICAO.value('U', 'XX', '', 'NEWWP'), name: '', lat: 47, lon: 8, region: 'XX', city: '',
            isTemporary: false, userFacilityType: UserFacilityType.LAT_LONG,
        } as unknown as UserFacility);

        expect([slot(0), slot(1), slot(2)]).toEqual([
            'VXX        ABC     +4730.00+00854.00+114.30+02',
            'WXX        USRA    +4730.00-00815.50',
            'UXX        NEWWP   +4700.00+00800.00',
        ]);
    });

    // A restore that throws must not leave the sync suspended for good (the try/finally of the persistor)
    it('writes the slots again for a change after a restore that failed (#103)', () => {
        restoreFromStorage(2);
        simEnv().storage.data.set(K + 'wpt2', JSON.stringify('QXX        BAD     +4700.00+00800.00'));
        setup!.saveManager.load('KLN TEST.profile_1');
        expect(() => setup!.persistor.restoreWaypoints()).toThrow();

        const slot1 = KLN90BUserWaypointsSettings.getManager(bus).getSetting('wpt1');
        expect(slot1.get()).toBe('WXX        USRA    +4730.00-00815.50'); // the precondition: the slot still holds USRA
        repo.remove(ICAO.value('W', 'XX', '', 'USRA'));

        expect(slot1.get()).toBe('');
    });
});

// Contract source: docs/architecture.md Core 7: waypoints persist on every repository change, all slots wpt0 to wpt249
// are rewritten, and the stored format is `ICAO V2 + coordinates`.
describe('user waypoint persistor slots', () => {
    const wptSettings = KLN90BUserWaypointsSettings.getManager(bus);
    const slot = (i: number) => wptSettings.getSetting(`wpt${i}`).get();
    const sup = (ident: string, lat: number, lon: number) => ({
        icao: '', icaoStruct: ICAO.value('U', 'XX', '', ident), name: '', lat, lon, region: 'XX', city: '',
        isTemporary: false, userFacilityType: UserFacilityType.LAT_LONG,
    } as unknown as UserFacility);
    const repo = KLNFacilityRepository.getRepository(bus, MAX_USER_WAYPOINTS);

    beforeAll(() => {
        new UserWaypointPersistor(bus, repo);
    });

    beforeEach(() => {
        const all: Facility[] = [];
        repo.forEach(f => all.push(f));
        all.forEach(f => repo.remove(f));
        wptSettings.getAllSettings().forEach(s => s.set(''));
    });

    it('clears the slot that a removed waypoint leaves behind', () => {
        repo.add(sup('ONE', 47, 8));
        repo.add(sup('TWO', 47, 9));
        expect(slot(0)).toBe('UXX        ONE     +4700.00+00800.00');
        expect(slot(1)).toBe('UXX        TWO     +4700.00+00900.00');

        repo.remove(ICAO.value('U', 'XX', '', 'TWO'));

        expect(slot(0)).toBe('UXX        ONE     +4700.00+00800.00');
        expect(slot(1)).toBe('');
    });

    it('keeps the 250th waypoint in wpt249', () => {
        for (let i = 0; i < 250; i++) {
            repo.add(sup(`W${i}`, 47, 8));
        }

        expect(slot(248)).toBe('UXX        W248    +4700.00+00800.00');
        expect(slot(249)).toBe('UXX        W249    +4700.00+00800.00');
    });
});
