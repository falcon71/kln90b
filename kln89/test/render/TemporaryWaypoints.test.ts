import {afterEach, describe, expect, it, vi} from 'vitest';
import {Facility, FacilityType, ICAO, UserFacility} from '@microsoft/msfs-sdk';
import {efbRoute, FakeRouteManager} from '@klncore/testing/efb';
import {TEMPORARY_WAYPOINT, USER_WAYPOINT} from '@klncore/data/navdata/IcaoBuilder';
import {HeadlessUnit} from '../harness/boot';
import {HOME, mainPage, powerCycleToFrame, poweredUnit} from '../harness/pages';
import {testDatabase} from '../harness/navdata';
import {pageRows, showPage} from '../harness/waypointPages';
import {addUserWaypoint} from '../harness/userWaypoints';
import {clearMessages, directTo} from '../harness/navigation';
import {setFlightplan} from '../harness/flightplan';
import {FIRST_CELL_CHARS, LATER_CELL_CHARS} from '../../src/controls/IdentCells';
import {PageProps} from '../../src/pages/Page';
import {Oth4Page} from '../../src/pages/Oth4Page';
import {Usr0Page, Usr1Page} from '../../src/pages/UsrPage';
import {RESET_TIME} from '@klncore/PowerEvent';
import {ACTIVE_ARROW} from '../../src/data/Format';

// Temporary waypoints on the KLN 89 (design of session 21, section 8): a lat/lon leg of an EFB route becomes a user
// facility of region XY. The USR pages show it and change it as a user waypoint, OTH 4 and the empty check of the USR
// pages do not count it, and a power-on deletes it when no plan uses it and it is not the active waypoint

const D = '\u00B0';
const BLANK = ' '.repeat(16);
/** OTH 4's header in cells 7 to 20 (Oth4Page.test.ts) */
const OTH4_HEADER = 'User Waypoints  ';
/** A row of OTH 4: the ident in cells 13 to 17 (Oth4Page.test.ts) */
const oth4Row = (ident: string): string => `      ${ident.padEnd(5, ' ')}     `;
/** The rows of USR 0 for the ident (Usr0Page.test.ts) */
const usr0Rows = (ident: string): string[] =>
    [` ${ident.padEnd(5, ' ')} USR at:  `, ' User Pos L/L?  ', ' User Pos R/D?  ', ' Present Pos?   '];

/** The lat/lon leg of the routes: N 47 15.00 E 8 15.00, which the import names CUST */
const CUST_AT = {lat: 47.25, lon: 8.25};
/** A stored user waypoint, N 47 10.00 E 8 20.00 */
const ZQA = {lat: 47 + 10 / 60, lon: 8 + 20 / 60};

afterEach(() => {
    vi.restoreAllMocks();
});

/** The VOR of the test database with the ident */
function vorOf(ident: string): Facility {
    return testDatabase().find(f => f.icaoStruct.type === 'V' && f.icaoStruct.ident === ident)!;
}

const KLO = vorOf('KLO');
const TRA = vorOf('TRA');

/** A powered unit at HOME on the test database with an EFB attached; FPL 0 empty, no message listed */
async function efbUnit(): Promise<{ unit: HeadlessUnit, props: PageProps, manager: FakeRouteManager }> {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const manager = new FakeRouteManager();
    const {unit, props} = await poweredUnit({facilities: testDatabase(), routeManager: manager});
    await unit.ticks(4);
    clearMessages(props);
    return {unit, props, manager};
}

/** Syncs KLO, the lat/lon leg, TRA as the EFB does and waits until the import is done: FPL 0 holds CUST */
async function importCust(unit: HeadlessUnit, props: PageProps, manager: FakeRouteManager): Promise<UserFacility> {
    manager.sync(efbRoute({enroute: [KLO, CUST_AT, TRA]}));
    await unit.ticks(2);
    expect(fpl0Idents(props)).toEqual(['KLO', 'CUST', 'TRA']);
    return temporaryWaypoint(props)!;
}

function fpl0Idents(props: PageProps): string[] {
    return props.memory.flightplans[0].getLegs().map(leg => leg.wpt.icaoStruct.ident);
}

/** The temporary waypoint CUST as the repository holds it, or null */
function temporaryWaypoint(props: PageProps): UserFacility | null {
    return (props.facilityRepository.get(ICAO.value('U', TEMPORARY_WAYPOINT, '', 'CUST')) as UserFacility | undefined) ?? null;
}

/** The idents of the repository's waypoints of the region given */
function repositoryIdents(props: PageProps, region: string): string[] {
    const found: string[] = [];
    props.facilityRepository.forEach(fac => {
        if (fac.icaoStruct.region === region) {
            found.push(fac.icaoStruct.ident);
        }
    });
    return found;
}

/** Turns the outer knob with the cursor off until a page of the type shows */
async function showType(unit: HeadlessUnit, type: string): Promise<void> {
    for (let i = 0; i < 12 && mainPage(unit).getPage().pageType !== type; i++) {
        unit.panel.outer(1);
        await unit.ticks();
    }
    expect(mainPage(unit).getPage().pageType).toBe(type);
}

/**
 * Turns the cursor on, on the first ident cell of the USR page shown, and types the ident: each cell stepped clockwise
 * from the character it shows after the fill-in of the click before
 */
async function typeUsrIdent(unit: HeadlessUnit, ident: string): Promise<void> {
    unit.panel.crsr();
    await unit.ticks();
    for (let cell = 0; cell < ident.length; cell++) {
        if (cell > 0) {
            unit.panel.outer(1);
        }
        const chars = cell === 0 ? FIRST_CELL_CHARS : LATER_CELL_CHARS;
        const shown = unit.screen.text()[0].charAt(8 + cell);
        unit.panel.inner((chars.indexOf(ident.charAt(cell)) - chars.indexOf(shown) + chars.length) % chars.length);
        await unit.ticks(2);
    }
}

/**
 * Stores the user waypoint A1, imports CUST and shows CUST on USR 1 by its ident, typed over A1, with the cursor off.
 * Without a stored user waypoint the type would show USR 0 (takeEmptyIdent); A1 is the first of the scan list, so the
 * type shows it first
 */
async function showCustOnUsr1(unit: HeadlessUnit, props: PageProps, manager: FakeRouteManager): Promise<void> {
    addUserWaypoint(props, 'A1', ZQA.lat, ZQA.lon);
    await importCust(unit, props, manager);
    await showPage(unit, 'USR', 1);
    await unit.ticks(2);
    expect(pageRows(unit)[0]).toBe(' A1             ');
    await typeUsrIdent(unit, 'CUST');
    unit.panel.crsr();
    await unit.ticks(2);
    expect(pageRows(unit)[0]).toBe(`${ACTIVE_ARROW}CUST           `);
}

/** On USR 1 of the waypoint, without the cursor: the latitude entered as N 44 with ENT; the minutes take the zero fill */
async function moveToNorth44(unit: HeadlessUnit): Promise<void> {
    unit.panel.crsr();
    unit.panel.outer(5); //from the first ident cell past the other four to the latitude
    await unit.ticks();
    unit.panel.inner(1); //N
    unit.panel.outer(1);
    unit.panel.inner(5); //4
    unit.panel.outer(1);
    unit.panel.inner(5); //4
    await unit.ticks();
    expect(pageRows(unit)[1]).toBe(`   N 44${D}__.__'  `);
    unit.panel.ent();
    await unit.ticks();
    unit.panel.crsr();
    await unit.ticks();
}

describe('temporary waypoints on the pages (design of session 21, section 8)', () => {
    it('OTH 4 does not list a temporary waypoint', async () => {
        const {unit, props, manager} = await efbUnit();
        addUserWaypoint(props, 'ZQA', ZQA.lat, ZQA.lon);
        await importCust(unit, props, manager);
        await showPage(unit, 'OTH', 4);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Oth4Page);
        expect(pageRows(unit)).toEqual([OTH4_HEADER, oth4Row('ZQA'), BLANK, BLANK]);
        expect(unit.errors).toEqual([]);
    });

    it('USR shows the ident 0 with only a temporary waypoint stored', async () => {
        const {unit, props, manager} = await efbUnit();
        await importCust(unit, props, manager);
        await showType(unit, 'USR');
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr0Page);
        expect(pageRows(unit)).toEqual(usr0Rows('0'));
        expect(unit.errors).toEqual([]);
    });

    it('the USR pages show a temporary waypoint by its ident', async () => {
        const {unit, props, manager} = await efbUnit();
        await showCustOnUsr1(unit, props, manager);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
        expect(pageRows(unit).slice(0, 3)).toEqual([`${ACTIVE_ARROW}CUST           `, `   N 47${D}15.00'  `, `   E  8${D}15.00'  `]);
        expect(unit.errors).toEqual([]);
    });

    // The controller's ruling: a temporary waypoint behaves as a stored user waypoint moved on USR 1 does. Both are
    // held by FPL 0 as the repository's own object, which USR 1 moves in place (moveUserWaypoint), so the leg follows
    it('a stored user waypoint moved on USR 1 moves FPL 0\'s leg', async () => {
        const {unit, props} = await efbUnit();
        addUserWaypoint(props, 'ZQA', ZQA.lat, ZQA.lon);
        //FPL 0 takes the waypoint as an entry on the FPL pages does, through the loader
        const zqa = await props.facilityLoader.getFacility(FacilityType.USR, ICAO.value('U', USER_WAYPOINT, '', 'ZQA'));
        setFlightplan(props, 0, [KLO, zqa, TRA]);
        await showPage(unit, 'USR', 1);
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(`${ACTIVE_ARROW}ZQA            `);
        await moveToNorth44(unit);
        const leg = props.memory.flightplans[0].getLegs()[1].wpt;
        expect([leg.icaoStruct.ident, leg.lat, leg.lon]).toEqual(['ZQA', 44, ZQA.lon]);
        expect(unit.errors).toEqual([]);
    });

    it('a temporary waypoint moved on USR 1 moves FPL 0\'s leg', async () => {
        const {unit, props, manager} = await efbUnit();
        await showCustOnUsr1(unit, props, manager);
        await moveToNorth44(unit);
        expect(temporaryWaypoint(props)!.lat).toBe(44);
        const leg = props.memory.flightplans[0].getLegs()[1].wpt;
        expect([leg.icaoStruct.region, leg.icaoStruct.ident, leg.lat, leg.lon]).toEqual([TEMPORARY_WAYPOINT, 'CUST', 44, CUST_AT.lon]);
        expect(unit.errors).toEqual([]);
    });
});

describe('the deletion of temporary waypoints at a power-on (design of session 21, section 8)', () => {
    it('a power-on deletes a temporary waypoint no plan uses', async () => {
        const {unit, props, manager} = await efbUnit();
        addUserWaypoint(props, 'ZQA', ZQA.lat, ZQA.lon);
        await importCust(unit, props, manager);
        //FPL 0 replaced by a route without it: the import keeps it until the power-on
        manager.sync(efbRoute({enroute: [KLO, TRA]}));
        await unit.ticks(2);
        expect(fpl0Idents(props)).toEqual(['KLO', 'TRA']);
        expect(repositoryIdents(props, TEMPORARY_WAYPOINT)).toEqual(['CUST']);

        await powerCycleToFrame(unit);
        expect(repositoryIdents(props, TEMPORARY_WAYPOINT)).toEqual([]);
        //A stored user waypoint is no temporary one
        expect(repositoryIdents(props, USER_WAYPOINT)).toEqual(['ZQA']);
        expect(unit.errors).toEqual([]);
    });

    it('a power-on keeps a temporary waypoint FPL 0 uses', async () => {
        const {unit, props, manager} = await efbUnit();
        await importCust(unit, props, manager);
        await powerCycleToFrame(unit);
        expect(repositoryIdents(props, TEMPORARY_WAYPOINT)).toEqual(['CUST']);
        expect(fpl0Idents(props)).toEqual(['KLO', 'CUST', 'TRA']);
        expect(unit.errors).toEqual([]);
    });

    // The deleter looks at every flight plan, FPL 1 to FPL 25 too (design of session 21, section 8, as on the KLN 90B,
    // KLN 90B 5-22): a temporary waypoint only a numbered plan holds stays
    it('a power-on keeps a temporary waypoint only FPL 1 uses', async () => {
        const {unit, props, manager} = await efbUnit();
        const cust = await importCust(unit, props, manager);
        setFlightplan(props, 1, [KLO, cust, TRA]);
        //FPL 0 replaced by a route without it
        manager.sync(efbRoute({enroute: [KLO, TRA]}));
        await unit.ticks(2);
        expect(fpl0Idents(props)).toEqual(['KLO', 'TRA']);

        await powerCycleToFrame(unit);
        expect(repositoryIdents(props, TEMPORARY_WAYPOINT)).toEqual(['CUST']);
        expect(props.memory.flightplans[1].getLegs().map(leg => leg.wpt.icaoStruct.ident)).toEqual(['KLO', 'CUST', 'TRA']);
        expect(unit.errors).toEqual([]);
    });

    it('a power-on keeps the target of a Direct To (Review Focus 4)', async () => {
        const {unit, props, manager} = await efbUnit();
        const cust = await importCust(unit, props, manager);
        directTo(props, HOME, cust);
        setFlightplan(props, 0, []);
        await unit.ticks();
        expect(props.memory.nav.activeWaypoint.getActiveWpt()?.icaoStruct.ident).toBe('CUST');

        //A short power-off keeps the Direct To (4-47), so its target stays though no plan uses it
        await powerCycleToFrame(unit);
        expect(props.memory.nav.activeWaypoint.getActiveWpt()?.icaoStruct.ident).toBe('CUST');
        expect(repositoryIdents(props, TEMPORARY_WAYPOINT)).toEqual(['CUST']);
        expect(unit.errors).toEqual([]);
    });

    it('a power-off of more than 5 minutes drops the Direct To before the deletion, which then deletes its target', async () => {
        const {unit, props, manager} = await efbUnit();
        const cust = await importCust(unit, props, manager);
        directTo(props, HOME, cust);
        setFlightplan(props, 0, []);
        await unit.ticks();

        await powerCycleToFrame(unit, RESET_TIME + 1000);
        expect(props.memory.nav.activeWaypoint.getActiveWpt()).toBeNull();
        expect(repositoryIdents(props, TEMPORARY_WAYPOINT)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('the USR pages do not come back on a temporary waypoint the power-on deleted', async () => {
        //The power-off keeps CUST, the Direct To's target; the power-on after more than 5 minutes drops the Direct To and
        //deletes CUST in the power event that follows the preload of the last waypoints (the KLN 90B's
        //VolatileMemory.afterPowerEvent)
        const {unit, props, manager} = await efbUnit();
        await showCustOnUsr1(unit, props, manager);
        expect(props.userSettings.getSetting('lastUsr').get()).toBe(ICAO.valueToStringV2(temporaryWaypoint(props)!.icaoStruct));
        directTo(props, HOME, temporaryWaypoint(props)!);
        setFlightplan(props, 0, []);
        await unit.ticks();

        await powerCycleToFrame(unit, RESET_TIME + 1000);
        expect(repositoryIdents(props, TEMPORARY_WAYPOINT)).toEqual([]);
        await showPage(unit, 'USR', 1);
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(' A1             ');
        expect(props.userSettings.getSetting('lastUsr').get()).toBe(ICAO.valueToStringV2(ICAO.value('U', USER_WAYPOINT, '', 'A1')));
        expect(unit.errors).toEqual([]);
    });
});
