import {describe, expect, it, onTestFinished, vi} from 'vitest';
import {Facility, FacilityType, ICAO} from '@microsoft/msfs-sdk';
import {KLNFacilityRepository} from '@klncore/data/navdata/KLNFacilityRepository';
import {bootUnit, HeadlessUnit, settle} from '../harness/boot';
import {airport, intersection, ndb, vor} from '@klncore/testing/navdata/builders';
import {Screen} from '../harness/render/screen';
import {fplIdents, messages, userWaypoints} from '../harness/readers';
import {savedFlightplan, savedUserWaypoints, storedSetting} from '../harness/storage';
import {MAX_USER_WAYPOINTS} from '../../src/settings/KLN90BUserWaypoints';

/** The file of version 1: no userDataFormat, FPL 1 in fpl0 and 12 character ICAOs */
const V1_FILE = {wpt0: 'WXX    USRA +4730.00-00815.50', fpl0: 'A      KAAA VK1    ABC  '};
const KAAA = airport('KAAA', 47, 8);
const ABC = vor('ABC', 47.2, 8, {region: 'K1'});
const PLAN_SLOTS = Array(26).fill(null).map((_, i) => `fpl${i}`);

async function bootStorage(storage: Record<string, unknown>, facilities: Facility[] = [KAAA, ABC]): Promise<HeadlessUnit> {
    const unit = await bootUnit({facilities, storage});
    await vi.advanceTimersByTimeAsync(1000); // the settings are saved some time after they changed
    return unit;
}

/**
 * A wiped store: the message, no user waypoint, the slots empty and the format 2. A plan slot that was never stored
 * stays unwritten, because its empty value is the default
 */
function expectWiped(unit: HeadlessUnit, waypointSlots: string[]): void {
    expect(messages(unit)).toContain('USER DATA LOST');
    expect(userWaypoints(unit)).toEqual([]);
    expect(waypointSlots.map(slot => storedSetting(unit, slot))).toEqual(waypointSlots.map(() => ''));
    expect(PLAN_SLOTS.map(slot => storedSetting(unit, slot) ?? '')).toEqual(PLAN_SLOTS.map(() => ''));
    expect(storedSetting(unit, 'userDataFormat')).toBe(2);
}

// #575: the V1 format is gone. Stored data that does not parse as V2, whatever userDataFormat says, takes the existing
// path of a failed restore (Core 7): the store is wiped once and USER DATA LOST is posted, the message of a lost user
// memory (#461)
describe('stored user data that does not parse as V2 (#575)', () => {
    it('wipes a V1 file of user waypoints and plans and posts USER DATA LOST (#575)', async () => {
        const unit = await bootStorage(V1_FILE);
        expectWiped(unit, ['wpt0']);
    });

    it('wipes the V1 file of every waypoint kind (#575)', async () => {
        const unit = await bootStorage({
            wpt0: 'AXX    UAPT +4700.00-00830.00+01400+03200H',
            wpt1: 'VXX    UVOR +4730.00+00854.00+114.30-02',
            wpt2: 'NXX    UNDB +4800.00-00915.00+0345.0',
            wpt3: 'WXX    UINT +4730.00-00815.50',
            wpt4: 'UXX    MYWPT+4730.00+00815.00',
            fpl24: 'A      KAAA ' + 'UXX    MYWPT' + 'NK2    XY   ',
        }, [KAAA, ABC, ndb('XY', 47.3, 8.1, {region: 'K2'})]);
        expectWiped(unit, ['wpt0', 'wpt1', 'wpt2', 'wpt3', 'wpt4']);
    });

    // Cut into cells of 19, the V1 string names no V2 ICAO: the parse fails instead of loading nonsense waypoints
    it('wipes a V1 plan of 19 waypoints, whose length is a multiple of 19 (#575)', async () => {
        const v1Plan = Array(19).fill(null).map((_, i) => i % 2 === 0 ? 'A      KAAA ' : 'VK1    ABC  ').join('');
        expect(v1Plan.length).toBe(228); // the precondition: a multiple of 19

        const unit = await bootStorage({fpl3: v1Plan});

        expect(messages(unit)).toContain('USER DATA LOST');
        expect(messages(unit).filter(m => m.includes('DELETED'))).toEqual([]);
        expect(fplIdents(unit, 3)).toEqual([]);
        expect(storedSetting(unit, 'fpl3')).toBe('');
    });

    it('keeps the user waypoints when only a plan slot is V1: the existing path of a failed plan restore', async () => {
        const storage: Record<string, unknown> = {...savedUserWaypoints([{kind: 'int', ident: 'GOOD', lat: 47, lon: 8}]), fpl1: V1_FILE.fpl0};
        const unit = await bootStorage(storage);

        expect(messages(unit)).toContain('USER DATA LOST');
        expect(userWaypoints(unit).map(w => w.icaoStruct.ident)).toEqual(['GOOD']);
        expect(storedSetting(unit, 'wpt0')).toBe(storage.wpt0);
        expect(PLAN_SLOTS.map(slot => storedSetting(unit, slot) ?? '')).toEqual(PLAN_SLOTS.map(() => ''));
        expect(PLAN_SLOTS.map((_, i) => fplIdents(unit, i))).toEqual(PLAN_SLOTS.map(() => []));
    });

    it('reads a V2 store with format 2 and posts nothing', async () => {
        const storage = {...savedFlightplan(2, [KAAA, ABC]), ...savedUserWaypoints([{kind: 'int', ident: 'GOOD', lat: 47, lon: 8}])};
        const unit = await bootStorage(storage);

        expect(fplIdents(unit, 2)).toEqual(['KAAA', 'ABC']);
        expect(userWaypoints(unit).map(w => w.icaoStruct.ident)).toEqual(['GOOD']);
        expect(messages(unit)).not.toContain('USER DATA LOST');
        expect(storedSetting(unit, 'userDataFormat')).toBe(2);
    });

    // An older version reads a missing userDataFormat as 0 and runs its V1 loaders, so the boot writes the format of a
    // store that has V2 slots without the key
    it('writes the format 2 of a V2 store that lacks the key', async () => {
        const {userDataFormat: _, ...storage} = savedUserWaypoints([{kind: 'int', ident: 'GOOD', lat: 47, lon: 8}]);
        const unit = await bootStorage(storage);

        expect(userWaypoints(unit).map(w => w.icaoStruct.ident)).toEqual(['GOOD']);
        expect(messages(unit)).not.toContain('USER DATA LOST');
        expect(storedSetting(unit, 'userDataFormat')).toBe(2);
    });

    it('posts nothing on a fresh install, and the format is 2 by default', async () => {
        const unit = await bootStorage({});

        expect(messages(unit)).not.toContain('USER DATA LOST');
        expect(storedSetting(unit, 'userDataFormat')).toBe(2); // on disk, for an older version that reads a missing key as 0
        const slots = ['wpt0', 'wpt249', ...PLAN_SLOTS];
        expect(slots.map(slot => storedSetting(unit, slot))).toEqual(slots.map(() => undefined)); // no slot written
    });

    // B-4: a waypoint the database no longer has is reported, and is no failure to parse
    it('drops a waypoint the database lacks with WAYPOINT x DELETED, no parse failure', async () => {
        const gone = vor('GONE', 47.4, 8, {region: 'K1'});

        const unit = await bootStorage(savedFlightplan(2, [KAAA, gone, ABC]));

        expect(fplIdents(unit, 2)).toEqual(['KAAA', 'ABC']);
        expect(messages(unit)).toContain('WAYPOINT GONE DELETED');
        expect(messages(unit)).not.toContain('USER DATA LOST');
    });

    it('wipes a V2 plan whose trailer does not decode', async () => {
        const unit = await bootStorage({userDataFormat: 2, fpl2: ICAO.valueToStringV2(KAAA.icaoStruct) + '01!'});

        expect(messages(unit)).toContain('USER DATA LOST');
        expect(fplIdents(unit, 2)).toEqual([]);
        expect(storedSetting(unit, 'fpl2')).toBe('');
    });

    // D5.1 of the session 10 design: migrate finds the airport of a format-0 remark by its ident through the loader, so
    // it needs no V1 waypoint and works after the wipe
    it('migrates a format-0 remark of a database airport after a wiped V1 file (#562)', async () => {
        const lines = 'FUEL 24H   ' + ' '.repeat(22);
        const unit = await bootStorage({...V1_FILE, rmk0: 'KAAA' + lines});
        await settle(unit);

        expect(messages(unit)).toContain('USER DATA LOST'); // the precondition: the V1 file was wiped
        expect(storedSetting(unit, 'rmk0')).toBe('A          KAAA    ' + lines);
        expect(storedSetting(unit, 'remarkFormat')).toBe(2);
    });
});

// Core 7: the last active waypoint is saved as an ICAO V2 string, and a V1 string of an older version still restores
describe('the stored last active waypoint is an ICAO string', () => {
    const abc = vor('ABC', 47.2, 8, {region: 'K1'});

    it('restores a last active waypoint saved as ICAO V2 and opens its page at boot (#415)', async () => {
        const unit = await bootUnit({facilities: [abc], storage: {activeWaypoint: ICAO.valueToStringV2(abc.icaoStruct)}});

        expect(unit.props.memory.navPage.activeWaypoint.lastactiveWaypoint?.icaoStruct.ident).toBe('ABC');
        expect(Screen.read().rightName()).toBe('VOR  ');
        // The D marks a VOR with DME, which the builder's VOR is
        expect(Screen.read().rows('R')[0]).toBe(' ABC D     ');
        expect(unit.consoleErrors).toEqual([]);
    });

    it('still restores a last active waypoint saved as ICAO V1 by an older version (#415)', async () => {
        const unit = await bootUnit({facilities: [abc], storage: {activeWaypoint: 'VK1    ABC  '}});

        expect(unit.props.memory.navPage.activeWaypoint.lastactiveWaypoint?.icaoStruct.ident).toBe('ABC');
        expect(Screen.read().rightName()).toBe('VOR  ');
        expect(Screen.read().rows('R')[0]).toBe(' ABC D     ');
        expect(unit.consoleErrors).toEqual([]);
    });

    // The boot leaves the string as it is; the first calculations with a position then find nothing active and forget the
    // waypoint, whatever its format, while its page stays on the screen (#641)
    it.each([['V1', 'VK1    ABC  '], ['V2', 'VK1        ABC     ']])('does not rewrite a stored %s value at boot (#415), and forgets it once nothing is active (#641)', async (_, stored) => {
        const unit = await bootUnit({facilities: [abc], storage: {activeWaypoint: stored}});
        expect(storedSetting(unit, 'activeWaypoint')).toBe(stored);

        await settle(unit);

        expect(storedSetting(unit, 'activeWaypoint')).toBe('');
        expect(Screen.read().rightName()).toBe('VOR  ');
        expect(Screen.read().rows('R')[0]).toBe(' ABC D     ');
    });

    // The type letter Q is no facility type, so the string is well formed but names nothing the unit can load
    it('boots without a last active waypoint when the stored value is malformed (#415)', async () => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        onTestFinished(() => spy.mockRestore());
        const malformed = 'QK1        ABC     ';

        const unit = await bootUnit({facilities: [abc], storage: {activeWaypoint: malformed}});

        expect(unit.consoleErrors.map(args => args[0])).toEqual([`Last active waypoint not found: ${malformed}`]);
        expect(unit.props.memory.navPage.activeWaypoint.lastactiveWaypoint).toBeNull();
    });

    // B-4: a waypoint that is no longer in the database is reported as WAYPOINT ___ DELETED. That includes the active one
    it('reports a last active waypoint that is no longer in the database as WAYPOINT xxx DELETED (#421)', async () => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        onTestFinished(() => spy.mockRestore());

        const unit = await bootUnit({facilities: [], storage: {activeWaypoint: ICAO.valueToStringV2(abc.icaoStruct)}});

        expect(messages(unit).filter(m => m.includes('DELETED'))).toEqual(['WAYPOINT ABC DELETED']);
        expect(unit.props.memory.navPage.activeWaypoint.lastactiveWaypoint).toBeNull();
    });

    it('reports a last active waypoint saved as ICAO V1 that is no longer in the database (#421)', async () => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        onTestFinished(() => spy.mockRestore());

        const unit = await bootUnit({facilities: [], storage: {activeWaypoint: 'VK1    ABC  '}});

        expect(messages(unit).filter(m => m.includes('DELETED'))).toEqual(['WAYPOINT ABC DELETED']);
    });

    // 6-5: a terminal waypoint lives only in a procedure; a generated DME arc entry is in no database at all
    it('posts no WAYPOINT DELETED for a last active DME arc entry, which no database holds (B-4, #542)', async () => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        onTestFinished(() => spy.mockRestore());

        const unit = await bootUnit({facilities: [], storage: {activeWaypoint: ICAO.valueToStringV2(ICAO.value('W', 'K1', 'KPRC', 'D225J'))}});

        expect(messages(unit).filter(m => m.includes('DELETED'))).toEqual([]);
        expect(unit.props.memory.navPage.activeWaypoint.lastactiveWaypoint).toBeNull();
    });

    it('still posts WAYPOINT DELETED for a missing en-route intersection, which has no airport (B-4, #542)', async () => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        onTestFinished(() => spy.mockRestore());

        const unit = await bootUnit({facilities: [], storage: {activeWaypoint: ICAO.valueToStringV2(ICAO.value('W', 'K1', '', 'ENRTE'))}});

        expect(messages(unit).filter(m => m.includes('DELETED'))).toEqual(['WAYPOINT ENRTE DELETED']);
    });

    // The KLN 89 trainer, 2026-11-28: a named terminal fix is an ordinary INT, which B-4 reports
    it('still posts WAYPOINT DELETED for a missing named terminal intersection, which is an ordinary INT (B-4, #542)', async () => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        onTestFinished(() => spy.mockRestore());

        const unit = await bootUnit({facilities: [], storage: {activeWaypoint: ICAO.valueToStringV2(ICAO.value('W', 'K1', 'KPRC', 'NAMED'))}});

        expect(messages(unit).filter(m => m.includes('DELETED'))).toEqual(['WAYPOINT NAMED DELETED']);
    });

    it('posts no message when the last active waypoint is restored (#421)', async () => {
        const unit = await bootUnit({facilities: [abc], storage: {activeWaypoint: ICAO.valueToStringV2(abc.icaoStruct)}});

        expect(messages(unit).filter(m => m.includes('DELETED'))).toEqual([]);
    });

    it('saves the active waypoint as ICAO V2 (#415)', async () => {
        const kaaa = airport('KAAA', 47, 8);
        const unit = await bootUnit({facilities: [kaaa, abc], position: {lat: 47.1, lon: 8}, storage: savedFlightplan(0, [kaaa, abc])});
        await settle(unit);

        // Type V, region K1, eight blanks for the airport, the ident padded to eight
        expect(storedSetting(unit, 'activeWaypoint')).toBe('VK1        ABC     ');
    });

    // The V1 string holds four characters of airport, so the save used to throw for a terminal waypoint of a longer ident
    it('saves an active waypoint that the V1 format cannot hold (#415)', async () => {
        const kaaa = airport('KAAA', 47, 8);
        const terminal = longAirportIntersection();
        const unit = await bootUnit({facilities: [kaaa, terminal], position: {lat: 47.1, lon: 8}, storage: savedFlightplan(0, [kaaa, terminal])});
        await settle(unit);

        expect(unit.errors).toEqual([]);
        expect(storedSetting(unit, 'activeWaypoint')).toBe('WK1LONGAPT TERM    ');
    });

    it('restores an active waypoint that the V1 format cannot hold (#415)', async () => {
        const terminal = longAirportIntersection();
        const unit = await bootUnit({facilities: [terminal], storage: {activeWaypoint: 'WK1LONGAPT TERM    '}});

        expect(unit.props.memory.navPage.activeWaypoint.lastactiveWaypoint?.icaoStruct).toEqual(terminal.icaoStruct);
        expect(unit.consoleErrors).toEqual([]);
    });
});

/** A terminal intersection of an airport with a seven character ident */
function longAirportIntersection() {
    return {...intersection('TERM', 47.2, 8, {region: 'K1'}), icaoStruct: ICAO.value('W', 'K1', 'LONGAPT', 'TERM')};
}

// Core 7: a failed restore replaces the plans by empty ones and posts USER DATA LOST. The maintainer ruled that the
// corrupt data is then wiped once from the saved data, as the V1 conversion does (#144).
describe('a failed V2 restore of the user data', () => {
    // Written by hand: savedFlightplan sets userDataFormat 2 as well, but its strings come from the SDK. The type letter Q
    // is no facility type, so the V2 waypoint loader throws "Unsupported facility type".
    const storage = {userDataFormat: 2, wpt0: 'QXX        BAD     +4700.00+00800.00', fpl1: 'A          KAAA    '};

    async function bootCorruptFile(): Promise<HeadlessUnit> {
        const unit = await bootUnit({facilities: [airport('KAAA', 47, 8)], storage});
        await vi.advanceTimersByTimeAsync(1000);
        return unit;
    }

    it('reports USER DATA LOST on the MSG page and logs no console error', async () => {
        const unit = await bootCorruptFile();
        await unit.panel.msg();

        expect(Screen.read().text().split('\n').map(row => row.trimEnd())).toContain('USER DATA LOST');
        expect(unit.consoleErrors).toEqual([]);
    });

    it('restores the same file without the corrupt record and reports nothing lost', async () => {
        const unit = await bootUnit({
            facilities: [airport('KAAA', 47, 8)],
            storage: {userDataFormat: 2, wpt0: 'WXX        GOOD    +4700.00+00800.00', fpl1: 'A          KAAA    '},
        });
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.msg();

        expect(Screen.read().text().split('\n').map(row => row.trimEnd())).not.toContain('USER DATA LOST');
        // The restore ran: the waypoint is in the repository and FPL 1 holds its leg
        const good = KLNFacilityRepository.getRepository(unit.props.bus, MAX_USER_WAYPOINTS).get(ICAO.value('W', 'XX', '', 'GOOD'));
        expect(good?.icaoStruct.ident).toBe('GOOD');
        expect(fplIdents(unit, 1)).toEqual(['KAAA']);
        expect(storedSetting(unit, 'fpl1')).toBe('A          KAAA    ');
    });

    it('wipes the corrupt waypoint and the plan from the saved data (#144)', async () => {
        const unit = await bootCorruptFile();

        expect(storedSetting(unit, 'wpt0')).toBe('');
        expect(storedSetting(unit, 'fpl1')).toBe('');
        expect(storedSetting(unit, 'userDataFormat')).toBe(2);
    });

    // A plan that cannot be read (a number where the V2 format has a string) fails the restore of the plans, and the
    // waypoints that were restored stay: only the plans are written over
    it('wipes an unreadable plan, and keeps the waypoints that were restored (#144)', async () => {
        const good = 'WXX        GOOD    +4700.00+00800.00';
        const unit = await bootUnit({
            facilities: [airport('KAAA', 47, 8)],
            storage: {userDataFormat: 2, wpt0: good, fpl1: 'A          KAAA    ', fpl3: 5},
        });
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.msg();
        expect(Screen.read().text().split('\n').map(row => row.trimEnd())).toContain('USER DATA LOST'); // the precondition

        expect(storedSetting(unit, 'wpt0')).toBe(good);
        expect(userWaypoints(unit, FacilityType.Intersection).map(w => w.icaoStruct.ident)).toEqual(['GOOD']);
        expect(storedSetting(unit, 'fpl1')).toBe('');
        expect(storedSetting(unit, 'fpl3')).toBe('');
    });

    // The wipe empties every slot, not only the ones that held something
    it('empties every stored slot, the last ones included (#144)', async () => {
        const unit = await bootUnit({
            facilities: [airport('KAAA', 47, 8)],
            storage: {userDataFormat: 2, wpt0: 'QXX        BAD     +4700.00+00800.00', wpt1: 'WXX        TWO     +4700.00+00800.00', fpl25: 'A          KAAA    '},
        });
        await vi.advanceTimersByTimeAsync(1000);

        expect(storedSetting(unit, 'wpt1')).toBe('');
        expect(storedSetting(unit, 'fpl25')).toBe('');
        expect(userWaypoints(unit)).toEqual([]);
    });

    // A restore that works leaves the data as it is, a plan included (the unit loses nothing by starting)
    it('leaves valid data alone and reports nothing lost (#144)', async () => {
        const stored = {userDataFormat: 2, wpt0: 'WXX        GOOD    +4700.00+00800.00', fpl2: 'A          KAAA    '};
        const unit = await bootUnit({facilities: [airport('KAAA', 47, 8)], storage: stored});
        await vi.advanceTimersByTimeAsync(1000);

        expect(storedSetting(unit, 'wpt0')).toBe(stored.wpt0);
        expect(storedSetting(unit, 'fpl2')).toBe(stored.fpl2);
        expect(messages(unit)).not.toContain('USER DATA LOST');
    });
});
