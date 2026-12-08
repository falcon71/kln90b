import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {EventBus, Facility, ICAO, UserFacility, UserFacilityType} from '@microsoft/msfs-sdk';
import {KLNFacilityRepository} from '@klncore/data/navdata/KLNFacilityRepository';
import {clearStatic} from '@klncore/testing/sim/staticCaches';
import {USER_WAYPOINT} from '@klncore/data/navdata/IcaoBuilder';
import {KLN89BUserWaypointSettings, MAX_USER_WAYPOINTS} from '../../../src/settings/KLN89BUserWaypoints';
import {UserWaypointPersistor} from '../../../src/settings/UserWaypointPersistor';

function userFacility(ident: string, lat: number, lon: number): UserFacility {
    const icaoStruct = ICAO.value('U', USER_WAYPOINT, '', ident);
    return {
        icao: ICAO.valueToStringV2(icaoStruct), icaoStruct, name: '', lat, lon, region: USER_WAYPOINT, city: '',
        isTemporary: false, userFacilityType: UserFacilityType.LAT_LONG,
    };
}

/** A slot as the unit writes it (format 1) */
function slot(fac: Facility): string {
    return `${ICAO.valueToStringV2(fac.icaoStruct)};${fac.lat.toFixed(7)};${fac.lon.toFixed(7)}`;
}

describe('UserWaypointPersistor', () => {
    let bus: EventBus;
    let repo: KLNFacilityRepository;
    let manager: ReturnType<typeof KLN89BUserWaypointSettings.getManager>;
    let persistor: UserWaypointPersistor;

    beforeEach(() => {
        clearStatic(KLNFacilityRepository, 'INSTANCE', false);
        bus = new EventBus();
        repo = KLNFacilityRepository.getRepository(bus, MAX_USER_WAYPOINTS);
        manager = KLN89BUserWaypointSettings.getManager(bus);
        persistor = new UserWaypointPersistor(bus, repo, manager);
    });

    afterEach(() => {
        vi.restoreAllMocks();
        clearStatic(KLNFacilityRepository, 'INSTANCE', false);
    });

    const slotOf = (i: number) => manager.getSetting(`usr${i}`).get();

    it('restores every slot into the repository', () => {
        const a = userFacility('AAA', 47.1234567, -122.7654321);
        const b = userFacility('BBB', -33.5, 151.25);
        manager.getSetting('usr0').set(slot(a));
        manager.getSetting('usr3').set(slot(b));
        const set = vi.spyOn(manager.getSetting('usr0'), 'set');

        persistor.restore();

        const gotA = repo.get(a.icaoStruct)!;
        const gotB = repo.get(b.icaoStruct)!;
        expect(gotA.lat).toBeCloseTo(47.1234567, 7);
        expect(gotA.lon).toBeCloseTo(-122.7654321, 7);
        expect(gotB.lat).toBeCloseTo(-33.5, 7);
        expect(gotB.lon).toBeCloseTo(151.25, 7);
        expect((gotA as UserFacility).userFacilityType).toBe(UserFacilityType.LAT_LONG);
        expect(gotA.region).toBe(USER_WAYPOINT);
        expect((gotA as UserFacility).isTemporary).toBe(false);
        expect(repo.size()).toBe(2);
        expect(set).not.toHaveBeenCalled();
        expect(slotOf(0)).toBe(slot(a));
        expect(slotOf(3)).toBe(slot(b));
        expect(slotOf(1)).toBe('');
    });

    it('restores every one of the 500 slots, each to its own slot', () => {
        const ident = (i: number) => `W${String(i).padStart(4, '0')}`;
        const facs: UserFacility[] = [];
        for (let i = 0; i < MAX_USER_WAYPOINTS; i++) {
            facs.push(userFacility(ident(i), 40 + i / 100, 5));
            manager.getSetting(`usr${i}`).set(slot(facs[i]));
        }

        persistor.restore();

        expect(repo.size()).toBe(500);
        for (let i = 0; i < MAX_USER_WAYPOINTS; i++) {
            expect(repo.get(facs[i].icaoStruct)!.lat, ident(i)).toBeCloseTo(40 + i / 100, 7);
        }
        //Each waypoint knows its slot: a removal empties that slot and no other
        for (const i of [0, 1, 255, 256, 498, 499]) {
            repo.remove(repo.get(facs[i].icaoStruct)!);
            expect(slotOf(i), ident(i)).toBe('');
        }
        expect(slotOf(2)).toBe(slot(facs[2]));
        expect(slotOf(497)).toBe(slot(facs[497]));
    });

    it('empties a second slot of the same waypoint, so that a deleted waypoint does not come back', () => {
        const a = userFacility('AAA', 10, 20);
        const moved = userFacility('AAA', 11, 21);
        manager.getSetting('usr2').set(slot(a));
        manager.getSetting('usr5').set(slot(moved));
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

        persistor.restore();

        expect(repo.size()).toBe(1);
        expect([slotOf(2), slotOf(5)].filter(s => s !== '').length).toBe(1);
        expect(warn).toHaveBeenCalledTimes(1);
        //The deletion empties the slot left, and nothing of the waypoint is restored at the next start
        repo.remove(repo.get(a.icaoStruct)!);
        expect(slotOf(2)).toBe('');
        expect(slotOf(5)).toBe('');
        persistor.restore();
        expect(repo.size()).toBe(0);
    });

    it('writes a new waypoint to the first free slot and only that slot', () => {
        const a = userFacility('AAA', 10, 20);
        const c = userFacility('CCC', 12, 22);
        manager.getSetting('usr0').set(slot(a));
        manager.getSetting('usr2').set(slot(c));
        persistor.restore();
        const spies = [0, 1, 2, 3].map(i => vi.spyOn(manager.getSetting(`usr${i}`), 'set'));

        const b = userFacility('BBB', 11, 21);
        repo.add(b);

        expect(slotOf(1)).toBe(slot(b));
        expect(slotOf(0)).toBe(slot(a));
        expect(slotOf(2)).toBe(slot(c));
        expect(spies.map(s => s.mock.calls.length)).toEqual([0, 1, 0, 0]);
    });

    it('rewrites the slot of a moved waypoint', () => {
        const a = userFacility('AAA', 10, 20);
        const b = userFacility('BBB', 11, 21);
        repo.add(a);
        repo.add(b);
        const spies = [0, 1].map(i => vi.spyOn(manager.getSetting(`usr${i}`), 'set'));

        const fac = repo.get(b.icaoStruct)!;
        repo.update(fac, w => w.lat = 44);

        expect(slotOf(1)).toBe(`${ICAO.valueToStringV2(b.icaoStruct)};44.0000000;21.0000000`);
        expect(slotOf(0)).toBe(slot(a));
        expect(spies.map(s => s.mock.calls.length)).toEqual([0, 1]);
    });

    it('empties the slot of a removed waypoint', () => {
        const a = userFacility('AAA', 10, 20);
        const b = userFacility('BBB', 11, 21);
        repo.add(a);
        repo.add(b);

        repo.remove(a);

        expect(slotOf(0)).toBe('');
        expect(slotOf(1)).toBe(slot(b));
        //The freed slot is the first free one again
        repo.add(userFacility('CCC', 1, 2));
        expect(slotOf(0)).toContain('CCC');
    });

    it('adds nothing and returns false when one slot does not parse', () => {
        const a = userFacility('AAA', 10, 20);
        const c = userFacility('CCC', 12, 22);
        manager.getSetting('usr0').set(slot(a));
        manager.getSetting('usr1').set('garbage');
        manager.getSetting('usr2').set(slot(c));
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

        expect(persistor.restore()).toBe(false);

        expect(repo.size()).toBe(0);
        expect(warn).toHaveBeenCalledTimes(1);
        //The restore writes nothing: the wipe is the caller's
        expect(slotOf(0)).toBe(slot(a));
        expect(slotOf(1)).toBe('garbage');
    });

    it('returns true for good slots and for no slots at all', () => {
        expect(persistor.restore()).toBe(true);
        manager.getSetting('usr4').set(slot(userFacility('AAA', 10, 20)));
        expect(persistor.restore()).toBe(true);
        expect(repo.size()).toBe(1);
    });

    it('wipe removes every user waypoint and empties every slot, the temporary waypoints kept', () => {
        const a = userFacility('AAA', 10, 20);
        manager.getSetting('usr0').set(slot(a));
        persistor.restore();
        repo.add(userFacility('BBB', 11, 21));
        const temp = {...userFacility('TMP', 1, 2), region: 'XY', icaoStruct: ICAO.value('U', 'XY', '', 'TMP')};
        repo.add(temp);
        manager.getSetting('usr7').set('garbage');
        expect(slotOf(1)).not.toBe('');

        persistor.wipe();

        expect(repo.get(a.icaoStruct)).toBeUndefined();
        expect(repo.size()).toBe(1);
        expect(repo.get(temp.icaoStruct)).toBeDefined();
        for (let i = 0; i < MAX_USER_WAYPOINTS; i++) {
            expect(slotOf(i), `usr${i}`).toBe('');
        }
        //The slots are free again: the next waypoint takes the first
        repo.add(userFacility('CCC', 3, 4));
        expect(slotOf(0)).toContain('CCC');
    });

    it('ignores the temporary waypoints and the facilities of the sim database', () => {
        const temp = {...userFacility('TMP', 1, 2), region: 'XY', icaoStruct: ICAO.value('U', 'XY', '', 'TMP')};
        repo.add(temp);
        for (let i = 0; i < 3; i++) {
            expect(slotOf(i)).toBe('');
        }
    });
    it.each([
        ['a latitude out of range', (v2: string) => v2 + ';91.0000000;0.0000000'],
        ['a longitude out of range', (v2: string) => v2 + ';0.0000000;181.0000000'],
        ['empty coordinates', (v2: string) => v2 + ';;'],
        ['a coordinate that is no number', (v2: string) => v2 + ';north;0'],
        ['a missing part', (v2: string) => v2 + ';10'],
        ['a region that is no user waypoint', () => ICAO.valueToStringV2(ICAO.value('V', 'K1', '', 'ABC')) + ';10.0000000;20.0000000'],
        ['coordinates without their seven decimals', (v2: string) => v2 + ';10;20'],
        ['a coordinate in another notation', (v2: string) => v2 + ';1.0000000e1;20.0000000'],
        ['an ICAO that is no stored V2 string', () => 'U XX    GOOD;10.0000000;20.0000000'],
    ])('fails the restore on a slot with %s', (_name, build) => {
        const good = userFacility('GOOD', 1, 2);
        //The good slot is read first (RESTORE_ORDER): the restore adds nothing even so
        manager.getSetting('usr0').set(slot(good));
        manager.getSetting('usr1').set(build(ICAO.valueToStringV2(ICAO.value('U', USER_WAYPOINT, '', 'BAD'))));
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        expect(persistor.restore()).toBe(false);
        expect(repo.size()).toBe(0);
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it('the repository refuses the 501st user waypoint and stores nothing for it (2-3, 2-8)', () => {
        const ident = (i: number) => `W${String(i).padStart(4, '0')}`;
        for (let i = 0; i < 500; i++) {
            repo.add(userFacility(ident(i), 40 + i / 100, 5));
        }

        //The refusal the USR pages turn into USR DB / Full (Usr0Page.test.ts, "the store full")
        expect(() => repo.add(userFacility('W0500', 46, 6))).toThrow('Repository is full');

        expect(repo.size()).toBe(500);
        expect(repo.get(ICAO.value('U', USER_WAYPOINT, '', 'W0500'))).toBeUndefined();
        for (let i = 0; i < 500; i++) {
            expect(slotOf(i)).toBe(`${ICAO.valueToStringV2(ICAO.value('U', USER_WAYPOINT, '', ident(i)))};${(40 + i / 100).toFixed(7)};5.0000000`);
        }
        //The unit has no slot beyond usr499
        expect(() => manager.getSetting('usr500' as 'usr0')).toThrow();
    });
});
