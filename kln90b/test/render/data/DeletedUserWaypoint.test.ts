import {describe, expect, it, vi} from 'vitest';
import {Facility, FacilityType, ICAO} from '@microsoft/msfs-sdk';
import {bootUnit, HeadlessUnit, settle} from '../../harness/boot';
import {airport} from '@klncore/testing/navdata/builders';
import {Screen} from '../../harness/render/screen';
import {unpackFacility} from '@klncore/data/navdata/NearestList';
import {savedFlightplan, savedIcao, SavedUserWaypoint, savedUserWaypoints, storedSetting} from '../../harness/storage';

// #487: a user waypoint removed from the repository leaves every page state that held it, which then shows its empty
// state. Checked in the KLN 89 trainer, 2026-11-26: the USR page went to 0 when the waypoint it showed was deleted on
// OTH, also with other user waypoints left, and CAL 8 kept an empty field. APT, VOR, NDB, INT and TRI follow by analogy

const KAAA = airport('KAAA', 47.0, 8.0);
const KBBB = airport('KBBB', 47.5, 8.5);
const KCCC = airport('KCCC', 48.0, 9.0);

const HOME: SavedUserWaypoint = {kind: 'sup', ident: 'HOME', lat: 47.2, lon: 8.2};
const AAA: SavedUserWaypoint = {kind: 'sup', ident: 'AAA', lat: 47.3, lon: 8.3};
const UAPT: SavedUserWaypoint = {kind: 'apt', ident: 'UAPT', lat: 47.4, lon: 8.4};
const HOME_ICAO = savedIcao('U', 'XX', 'HOME');

async function boot(storage: Record<string, unknown>, wpts: SavedUserWaypoint[] = [HOME, AAA]): Promise<HeadlessUnit> {
    const unit = await bootUnit({
        facilities: [KAAA, KBBB, KCCC], position: {lat: 47.0, lon: 8.0},
        storage: {...savedUserWaypoints(wpts), ...storage},
    });
    await settle(unit);
    return unit;
}

/** 5-20: OTH 3, the cursor on the waypoint, CLR, ENT */
async function deleteOnOth3(unit: HeadlessUnit, ident: string): Promise<void> {
    await unit.panel.selectPage('L', 'OTH 3');
    await unit.panel.cursor('L');
    for (let i = 0; unit.panel.focused('L').text.trim().split(/\s+/)[0] !== ident; i++) {
        if (i > 20) throw new Error(`no row ${ident} on OTH 3\n${Screen.read().dump()}`);
        await unit.panel.outer('L', 1);
    }
    await unit.panel.clr();
    expect(Screen.read().half('L')).toContain(`DEL ${ident}`); // Precondition
    await unit.panel.ent();
    await unit.panel.cursor('L');
}

const loadHome = (unit: HeadlessUnit): Promise<Facility> =>
    unit.props.facilityLoader.getFacility(FacilityType.USR, ICAO.value('U', 'XX', '', 'HOME'));

describe('a deleted user waypoint leaves the waypoint page states (KLN 89 trainer 2026-11-26, #487)', () => {
    it('clears the SUP page state holding a deleted waypoint, also with another user waypoint left (KLN 89 trainer 2026-11-26, #487)', async () => {
        const unit = await boot({supPageWpt: HOME_ICAO});
        await unit.panel.selectPage('R', 'NAV 1');
        expect(unpackFacility<Facility>(unit.props.memory.supPage.facility)?.icaoStruct.ident).toBe('HOME'); // Precondition

        await deleteOnOth3(unit, 'HOME');
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.props.memory.supPage.facility).toBeNull();
        expect(unit.props.memory.supPage.ident).toBe('0    ');
        expect(storedSetting(unit, 'supPageWpt')).not.toBe(HOME_ICAO);
    });

    it('clears the APT page state holding a deleted user airport (#487)', async () => {
        const uapt = savedIcao('A', 'XX', 'UAPT');
        const unit = await boot({aptPageWpt: uapt}, [UAPT, AAA]);
        expect(unpackFacility<Facility>(unit.props.memory.aptPage.facility)?.icaoStruct.ident).toBe('UAPT'); // Precondition

        await deleteOnOth3(unit, 'UAPT');

        expect(unit.props.memory.aptPage.facility).toBeNull();
        expect(unit.props.memory.aptPage.ident).toBe('0   ');
    });

    it.each([
        {name: 'VOR', key: 'vorPageWpt', memory: 'vorPage' as const, wpt: {kind: 'vor', ident: 'UVOR', lat: 47.4, lon: 8.4, freqMHz: 113.1, magvar: 0} as SavedUserWaypoint, type: 'V', empty: '0  '},
        {name: 'NDB', key: 'ndbPageWpt', memory: 'ndbPage' as const, wpt: {kind: 'ndb', ident: 'UND', lat: 47.4, lon: 8.4, freqKHz: 350} as SavedUserWaypoint, type: 'N', empty: '0  '},
        {name: 'INT', key: 'intPageWpt', memory: 'intPage' as const, wpt: {kind: 'int', ident: 'UINT', lat: 47.4, lon: 8.4} as SavedUserWaypoint, type: 'W', empty: '0    '},
    ])('clears the $name page state holding a deleted user waypoint (#487)', async (c) => {
        const unit = await boot({[c.key]: savedIcao(c.type, 'XX', c.wpt.ident)}, [c.wpt, AAA]);
        expect(unpackFacility<Facility>(unit.props.memory[c.memory].facility)?.icaoStruct.ident).toBe(c.wpt.ident); // Precondition

        await deleteOnOth3(unit, c.wpt.ident);

        expect(unit.props.memory[c.memory].facility).toBeNull();
        expect(unit.props.memory[c.memory].ident).toBe(c.empty);
    });

    it('forgets a deleted waypoint as the last ident match (#487)', async () => {
        const unit = await boot({});
        unit.props.memory.supPage.lastMatch = await loadHome(unit) as any;

        await deleteOnOth3(unit, 'HOME');

        expect(unit.props.memory.supPage.lastMatch).toBeNull();
    });

    it('forgets a deleted waypoint as the last ident match also as an entry of the nearest list (#714)', async () => {
        const unit = await boot({aptPageWpt: savedIcao('A', 'XX', 'UAPT')}, [UAPT, AAA]);
        const facility = unpackFacility(unit.props.memory.aptPage.facility)!;
        expect(facility.icaoStruct.ident).toBe('UAPT'); // Precondition
        unit.props.memory.aptPage.lastMatch = {facility, bearingToTrue: 0, distance: 1, index: 0};

        await deleteOnOth3(unit, 'UAPT');

        expect(unit.props.memory.aptPage.lastMatch).toBeNull();
    });

    it('clears the states also for a removal outside OTH 3 (#487)', async () => {
        const unit = await boot({supPageWpt: HOME_ICAO});

        unit.props.facilityRepository.remove(await loadHome(unit));

        expect(unit.props.memory.supPage.facility).toBeNull();
    });

    it('leaves the states alone when another waypoint is removed (#487)', async () => {
        const unit = await boot({supPageWpt: HOME_ICAO, tri1To: HOME_ICAO});
        const set = vi.spyOn(unit.props.userSettings.getSetting('supPageWpt'), 'set');

        await deleteOnOth3(unit, 'AAA');

        expect(unpackFacility<Facility>(unit.props.memory.supPage.facility)?.icaoStruct.ident).toBe('HOME');
        expect(unit.props.memory.triPage.tri1To?.icaoStruct.ident).toBe('HOME');
        expect(set).not.toHaveBeenCalled();
    });
});

// #720: a page left on an ident without a match comes back on the last waypoint matched. What a deletion does to that is our own decision:
// the page has nothing to give back, as it shows its empty state with other user waypoints left (#487)
describe('a deleted user waypoint is not the one a SUP page left on an ident without a match comes back on (#720)', () => {
    const sup = () => Screen.read().rows('R')[0];

    async function leaveAndReturn(unit: HeadlessUnit): Promise<void> {
        await unit.panel.outer('R', -1);
        await unit.panel.outer('R', 1);
        expect(Screen.read().status().right).toBe('SUP'); // Precondition
    }

    /** SUP on HOME with an ident without a match typed over it, the cursor on */
    async function typedOverHome(): Promise<HeadlessUnit> {
        const unit = await boot({supPageWpt: HOME_ICAO});
        await unit.panel.selectPage('R', 'SUP  ');
        expect(sup()).toBe(' HOME      '); // Precondition
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'QQ');
        expect(sup()).toBe(' QQ        '); // Precondition
        return unit;
    }

    it('comes back on the empty ident after the last waypoint matched was deleted', async () => {
        const unit = await typedOverHome();
        await unit.panel.cursor('R');
        await deleteOnOth3(unit, 'HOME');
        expect(sup()).toBe(' QQ        ');

        await leaveAndReturn(unit);

        expect(sup()).toBe(' 0         ');
    });

    it('stays on the empty ident after the waypoint created from the typed ident was deleted', async () => {
        const unit = await typedOverHome();
        await unit.panel.cursorTo('R', 'PRES POS?');
        await unit.panel.ent();
        expect(sup()).toBe(' QQ        ');
        expect(unpackFacility<Facility>(unit.props.memory.supPage.facility)?.icaoStruct.ident).toBe('QQ'); // Precondition
        await deleteOnOth3(unit, 'QQ');
        await vi.advanceTimersByTimeAsync(1000);
        expect(sup()).toBe(' 0         ');

        await leaveAndReturn(unit);

        expect(sup()).toBe(' 0         ');
    });
});

describe('a deleted user waypoint leaves the TRI pages (#487)', () => {
    it('empties TRI 1, TRI 3 from and TRI 3 to when their waypoint is deleted (#487)', async () => {
        const unit = await boot({tri1To: HOME_ICAO, tri3From: HOME_ICAO, tri3To: HOME_ICAO});
        await unit.panel.selectPage('L', 'TRI 1');
        expect(Screen.read().rows('L')[0]).toContain('HOME'); // Precondition

        await deleteOnOth3(unit, 'HOME');

        expect(unit.props.memory.triPage.tri1To).toBeNull();
        expect(unit.props.memory.triPage.tri3From).toBeNull();
        expect(unit.props.memory.triPage.tri3To).toBeNull();
        await unit.panel.selectPage('L', 'TRI 1');
        expect(Screen.read().rows('L')[0].slice(6).trim()).toBe('');
    });
});

/** FPL 0 KAAA KBBB KCCC; KCCC is the destination */
const ROUTE = savedFlightplan(0, [KAAA, KBBB, KCCC]);

/** 5-15: cursor on the waypoint field, the ident, ENT to view the waypoint page, ENT to approve it, cursor off */
async function enterOnCal7(unit: HeadlessUnit, ident: string): Promise<void> {
    await unit.panel.selectPage('L', 'CAL 7');
    await unit.panel.cursor('L');
    await unit.panel.type('L', ident);
    await unit.panel.ent();
    await unit.panel.ent();
    await unit.panel.cursor('L');
    expect(Screen.read().rows('L')[1].trim()).toBe(ident); // Precondition
}

/** The destination of FPL 0 becomes KBBB: KCCC is removed from the plan */
async function dropKccc(unit: HeadlessUnit): Promise<void> {
    const fpl = unit.props.memory.fplPage.flightplans[0];
    fpl.deleteLeg(fpl.getLegs().length - 1);
}

describe('CAL 7 waypoint (KLN 89 trainer 2026-11-26, #487)', () => {
    it('follows a changed destination until a waypoint is entered (KLN 89 trainer 2026-11-26, #487)', async () => {
        const unit = await boot(ROUTE);
        await unit.panel.selectPage('L', 'CAL 7');
        expect(Screen.read().rows('L')[1].trim()).toBe('KCCC'); // Precondition

        await dropKccc(unit);
        await unit.panel.selectPage('L', 'CAL 6');
        await unit.panel.selectPage('L', 'CAL 7');

        expect(Screen.read().rows('L')[1].trim()).toBe('KBBB');
    });

    it('keeps an entered waypoint when the destination changes (KLN 89 trainer 2026-11-26, #487)', async () => {
        const unit = await boot(ROUTE);
        await enterOnCal7(unit, 'KAAA');

        await dropKccc(unit);
        await unit.panel.selectPage('L', 'CAL 6');
        await unit.panel.selectPage('L', 'CAL 7');

        expect(Screen.read().rows('L')[1].trim()).toBe('KAAA');
    });

    it('shows the destination again after a power cycle (KLN 89 trainer 2026-11-26, #487)', async () => {
        const unit = await boot(ROUTE);
        await enterOnCal7(unit, 'KAAA');

        await unit.panel.powerCycle({offSeconds: 6 * 60});
        await unit.panel.approveSelfTest();
        await vi.advanceTimersByTimeAsync(2000);
        await unit.panel.selectPage('L', 'CAL 7');

        expect(Screen.read().rows('L')[1].trim()).toBe('KCCC');
    });

    it('empties CAL 7 when its entered waypoint is deleted and keeps it empty with a new destination (KLN 89 trainer 2026-11-26, #487)', async () => {
        const unit = await boot(ROUTE);
        await enterOnCal7(unit, 'HOME');
        const date = Screen.read().rows('L')[2];

        await deleteOnOth3(unit, 'HOME');
        await unit.panel.selectPage('L', 'CAL 7');

        expect(Screen.read().rows('L').slice(1)).toEqual(['           ', date, '        UTC', 'RISE  NEVER', 'SET   NEVER']);

        await dropKccc(unit);
        await unit.panel.selectPage('L', 'CAL 6');
        await unit.panel.selectPage('L', 'CAL 7');

        expect(Screen.read().rows('L')[1].trim()).toBe('');
    });
});

describe('a deleted user waypoint leaves the waypoint page on the right (KLN 89 trainer 2026-11-26, #487)', () => {
    /** The empty SUP page, as a unit without user waypoints shows it after the power-up (read from the unit, 2026-11-26) */
    const EMPTY_SUP = [' 0         ', '           ', 'CREATE NEW ', 'WPT AT:    ', 'USER POS?  ', 'PRES POS?  '];

    async function supShowingHome(): Promise<HeadlessUnit> {
        const unit = await boot({supPageWpt: HOME_ICAO});
        await unit.panel.selectPage('R', 'SUP');
        expect(Screen.read().rows('R')[0]).toContain('HOME'); // Precondition
        return unit;
    }

    it('shows the empty SUP page on the right once its waypoint is deleted on OTH 3 (KLN 89 trainer 2026-11-26, #487)', async () => {
        const unit = await supShowingHome();

        await deleteOnOth3(unit, 'HOME');

        expect(unit.errors).toEqual([]);
        expect(Screen.read().status().right).toBe('SUP');
        expect(Screen.read().rows('R')).toEqual(EMPTY_SUP);
    });

    // 3-27 rule 3 takes the waypoint the right page shows; with nothing shown and no active waypoint, rule 5 leaves it blank
    it('does not prefill a deleted waypoint on the DIRECT TO page (#487)', async () => {
        const unit = await supShowingHome();
        await deleteOnOth3(unit, 'HOME');

        await unit.panel.dct();

        expect(Screen.read().rows('L')[0]).toBe('DIRECT TO: ');
        expect(Screen.read().rows('L')[2]).toBe('           ');
    });

    // The confirmation page OTH 3 pushes on the right during the deletion shows the waypoint, not the memory
    it("keeps a confirmation page's waypoint (#487)", async () => {
        const unit = await supShowingHome();
        await unit.panel.selectPage('L', 'OTH 3');
        await unit.panel.cursor('L');
        for (let i = 0; unit.panel.focused('L').text.trim().split(/\s+/)[0] !== 'HOME'; i++) {
            if (i > 20) throw new Error(Screen.read().dump());
            await unit.panel.outer('L', 1);
        }
        unit.props.memory.supPage.facility = null; // As if the memory was cleared while the question is open

        await unit.panel.clr();

        expect(unit.errors).toEqual([]); // The confirmation page has no memory to follow
        expect(Screen.read().rows('R')[0]).toContain('HOME');
    });
});
