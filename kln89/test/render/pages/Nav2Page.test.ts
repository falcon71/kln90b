import {afterEach, describe, expect, it} from 'vitest';
import {Facility, VorFacility} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {HeadlessUnit} from '../../harness/boot';
import {loseFix, mainPage, powerCycleToFrame, poweredUnit, poweredUnitWithoutFix, START_UP_MS} from '../../harness/pages';
import {PageProps} from '../../../src/pages/Page';
import {pageMask, pageRows, showPage, testFacility} from '../../harness/waypointPages';
import {duplicateWaypoints, testDatabase} from '../../harness/navdata';
import {fromTo, heldReferenceSearches, Position, Reference, SIM_EARTH_NM} from '../../harness/geo';
import {CALC_TICK, moveAircraft} from '../../harness/nearest';
import {SET5_KEY, typeIdent} from '../../harness/identEntry';
import {GatedFacilityClient} from '../../harness/GatedFacilityClient';
import {clearMessages, directTo, waypointAt} from '../../harness/navigation';
import {WaypointConfirmPage} from '../../../src/pages/WaypointConfirmPage';
import {Nav2Page} from '../../../src/pages/Nav2Page';
import {UserWaypointCreationPage} from '../../../src/pages/UserWaypointCreationPage';
import {DuplicateWaypointPage} from '../../../src/pages/DuplicateWaypointPage';

/*
 * NAV 2, the present position (KLN 89 3-39; the KLN 89 trainer, 2026-12-06,
 * docs/kln89-trainer-data/2026-12-06/report-session-8b-nav.md, question 1 a and g; design of session 8b, section 8.1).
 * The page area's columns are the screen's cells less 7.
 */

afterEach(() => {
    coreSimEnv().magvar = () => 0;
});

const D = '\u00B0';
const KEY = 'KLN89B.TEST.profile_1.';
const TITLE = ' >PRESENT POSN  ';
const BLANK = ' '.repeat(16);
/** Row 2 of the Ref format: the ident from cell 15 */
const REF_ROW = 2;
const REF_COLUMN = 15;

/** KLO as navdata.ts gives it: N 47 27.42 E 8 32.73, the variation 3 E; the nearest VOR to HOME */
const KLO: Reference = {lat: 47 + 27.42 / 60, lon: 8 + 32.73 / 60, eastVariation: 3};
/** TRA: N 47 41.37 E 8 26.22, the variation 2 W */
const TRA: Reference = {lat: 47 + 41.37 / 60, lon: 8 + 26.22 / 60, eastVariation: -2};
/** ZUE: N 47.59 E 8.82, no variation stored */
const ZUE: Reference = {lat: 47.59, lon: 8.82, eastVariation: 0};

const DASHED_REF_ROW3 = ` ---${D}Fr ----nm  `;

/** The aircraft's position as the receiver has it */
function here(props: PageProps): Position {
    return {lat: props.gps.coords.lat, lon: props.gps.coords.lon};
}

/**
 * Rows 2 and 3 of the Ref format, computed here and not by the unit: the ident from cell 15, the radial from the
 * reference to the aircraft in whole degrees by the reference's variation, `Fr`, the distance in four cells and its unit
 */
function refRows(reference: Reference, ident: string, at: Position, unit = 'nm'): string[] {
    const {bearing, nm} = fromTo(reference, at, SIM_EARTH_NM);
    const radial = Math.round((((bearing - reference.eastVariation) % 360) + 360) % 360) % 360;
    const distance = unit === 'km' ? nm * 1.852 : nm;
    //One decimal below 100, none from 100 on (3-17)
    const distanceText = distance < 99.95 ? distance.toFixed(1) : String(Math.round(distance));
    return [
        ` Ref:   ${ident.padEnd(5, ' ')}   `,
        ` ${String(radial).padStart(3, ' ')}${D}Fr ${distanceText.padStart(4, ' ')}${unit}  `,
    ];
}

/** A coordinate as the screen writes it, computed here: the hemisphere, the degrees in three cells, the minutes */
function coordinate(value: number, negative: string, positive: string): string {
    const hundredths = Math.round(Math.abs(value) * 6000);
    const minutes = (hundredths % 6000) / 100;
    return `${value < 0 ? negative : positive}${String(Math.floor(hundredths / 6000)).padStart(3, ' ')}${D}${minutes.toFixed(2).padStart(5, '0')}'`;
}

/** Rows 2 and 3 of the lat/lon format, the hemisphere letter in cell 10 */
function latLonRows(at: Position): string[] {
    return [`   ${coordinate(at.lat, 'S', 'N')}  `, `   ${coordinate(at.lon, 'W', 'E')}  `];
}

function pageId(unit: HeadlessUnit): string {
    return unit.screen.text()[3].substring(0, 6);
}

async function nav2Unit(storage: Record<string, string> = {}, facilities: Facility[] = testDatabase()): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await poweredUnit({facilities, storage: {[SET5_KEY]: 'A', ...storage}});
    await showPage(booted.unit, 'NAV', 2);
    await booted.unit.ticks(2);
    return booted;
}

describe('NAV 2 in the Ref format', () => {
    it('shows the title, the nearest VOR and the radial and distance from it (the trainer, 2026-12-06)', async () => {
        const {unit, props} = await nav2Unit();
        expect(pageRows(unit)).toEqual([TITLE, BLANK, ...refRows(KLO, 'KLO', here(props))]);
        expect(pageId(unit)).toBe('NAV 2 ');
        expect(unit.errors).toEqual([]);
    });

    it('shows the distance in kilometers with the distance unit km', async () => {
        const {unit, props} = await nav2Unit({[KEY + 'distanceUnit']: 'km'});
        expect(pageRows(unit).slice(2)).toEqual(refRows(KLO, 'KLO', here(props), 'km'));
        expect(pageRows(unit)[3]).toMatch(new RegExp(`^ [ \\d]{3}${D}Fr [ \\d.]{4}km  $`));
    });

    it('follows the aircraft with the radial and the distance from the same VOR', async () => {
        const {unit, props} = await nav2Unit();
        moveAircraft(47.2, 8.1);
        await unit.ticks(CALC_TICK + 1);
        expect(here(props).lat).toBeCloseTo(47.2, 2);
        expect(pageRows(unit).slice(2)).toEqual(refRows(KLO, 'KLO', here(props)));
    });

    it('looks the nearest VOR up again after 10 s, when the aircraft moved nearer to another', async () => {
        const {unit, props} = await nav2Unit();
        moveAircraft(TRA.lat - 0.05, TRA.lon);
        await unit.ticks(CALC_TICK + 1);
        //Within the 10 s: KLO still, from the new position
        expect(pageRows(unit).slice(2)).toEqual(refRows(KLO, 'KLO', here(props)));
        await unit.ticks(40);
        expect(pageRows(unit).slice(2)).toEqual(refRows(TRA, 'TRA', here(props)));
    });

    it('lands the cursor on the title, cells 9 to 20, and the outer knob reaches Ref, cells 15 to 19 (the trainer)', async () => {
        const {unit} = await nav2Unit();
        unit.panel.crsr();
        await unit.ticks();
        expect(pageMask(unit)).toEqual(['..UUUUUUUUUUUU..', '.'.repeat(16), '.'.repeat(16), '.'.repeat(16)]);
        expect(pageId(unit)).toBe('*CRSR*');
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)).toEqual(['.'.repeat(16), '.'.repeat(16), '........UUUUU...', '.'.repeat(16)]);
        unit.panel.outer(-1);
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('..UUUUUUUUUUUU..');
    });

    it('does nothing at ENT on the title', async () => {
        const {unit, props} = await nav2Unit();
        unit.panel.crsr();
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav2Page);
        expect(pageRows(unit)).toEqual([TITLE, BLANK, ...refRows(KLO, 'KLO', here(props))]);
        expect(pageMask(unit)[0]).toBe('..UUUUUUUUUUUU..');
    });

    it('dashes the radial and the distance while an entry of Ref is open (the trainer)', async () => {
        const {unit} = await nav2Unit();
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(pageRows(unit)[3]).toBe(DASHED_REF_ROW3);
        expect(pageMask(unit)[2]).toBe('........IUUUU...');
    });
});

describe('the Ref of NAV 2 as a field', () => {
    /** NAV 2 with the cursor on Ref, the ident typed and ENT pressed */
    async function enterRef(ident: string, facilities: Facility[] = testDatabase()): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const booted = await nav2Unit({}, facilities);
        booted.unit.panel.crsr();
        booted.unit.panel.outer(1);
        await booted.unit.ticks();
        await typeIdent(booted.unit, ident, REF_ROW, REF_COLUMN);
        booted.unit.panel.ent();
        await booted.unit.ticks();
        return booted;
    }

    it('approves an entered VOR on its page; the second ENT returns with the cursor on Ref and its radial (the trainer)', async () => {
        const {unit, props} = await enterRef('ZUE');
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        expect(pageId(unit)).toBe('VOR 1 ');
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav2Page);
        expect(pageRows(unit).slice(2)).toEqual(refRows(ZUE, 'ZUE', here(props)));
        expect(pageMask(unit)[2]).toBe('........UUUUU...');
        expect(pageId(unit)).toBe('*CRSR*');
        expect(unit.errors).toEqual([]);
    });

    it('keeps the entered Ref with the cursor off and past the next look-up of the nearest VOR', async () => {
        const {unit, props} = await enterRef('ZUE');
        unit.panel.ent();
        await unit.ticks();
        unit.panel.crsr();
        await unit.ticks(45);
        expect(pageRows(unit).slice(2)).toEqual(refRows(ZUE, 'ZUE', here(props)));
    });

    it('shows the nearest VOR again after NAV 1 and back (the trainer)', async () => {
        const {unit, props} = await enterRef('ZUE');
        unit.panel.ent();
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageId(unit)).toBe('NAV 1 ');
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(pageId(unit)).toBe('NAV 2 ');
        expect(pageRows(unit).slice(2)).toEqual(refRows(KLO, 'KLO', here(props)));
    });

    it('keeps the old Ref after CLR on the approval', async () => {
        const {unit, props} = await enterRef('TRA');
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav2Page);
        expect(pageRows(unit).slice(2)).toEqual(refRows(KLO, 'KLO', here(props)));
    });

    it('keeps the ident of an entered Ref without a fix, and dashes row 3 (a call)', async () => {
        const {unit, props} = await enterRef('ZUE');
        unit.panel.ent();
        await unit.ticks();
        unit.panel.crsr();
        loseFix(props);
        await unit.ticks(CALC_TICK + 1);
        expect(pageRows(unit).slice(2)).toEqual([' Ref:   ZUE     ', DASHED_REF_ROW3]);
    });

    it('offers the creation of a user waypoint for an unknown ident; the waypoint created becomes the Ref (design 8.1)', async () => {
        const {unit} = await enterRef('ZQE');
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(UserWaypointCreationPage);
        expect(pageRows(unit)[0]).toBe(' ZQE   USR at:  ');
        unit.panel.outer(2); //Present Pos?
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        expect(pageId(unit)).toBe('USR 1 ');
        unit.panel.ent();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav2Page);
        expect(pageRows(unit)[2]).toBe(' Ref:   ZQE     ');
        //The aircraft stands on the waypoint created at its position
        expect(pageRows(unit)[3].substring(4)).toBe(`${D}Fr  0.0nm  `);
        expect(pageMask(unit)[2]).toBe('........UUUUU...');
        expect(unit.errors).toEqual([]);
    });

    it('lets the pilot choose among the waypoints of a duplicate ident on the Duplicate Waypoint page', async () => {
        const {unit, props} = await enterRef('DUP', [...testDatabase(), ...duplicateWaypoints()]);
        expect(mainPage(unit).getPage()).toBeInstanceOf(DuplicateWaypointPage);
        unit.panel.outer(1); //The VOR, the second nearest
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        expect(pageId(unit)).toBe('VOR 1 ');
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav2Page);
        expect(pageRows(unit).slice(2)).toEqual(refRows({lat: 50.5, lon: 8, eastVariation: 0}, 'DUP', here(props)));
    });

    it('takes the Ref by its own variation: TRA, 2 W', async () => {
        const {unit, props} = await enterRef('TRA');
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit).slice(2)).toEqual(refRows(TRA, 'TRA', here(props)));
    });
});

describe('the lat/lon format of NAV 2', () => {
    it('switches by CLR on the title and back (the trainer)', async () => {
        const {unit, props} = await nav2Unit();
        unit.panel.crsr();
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([TITLE, BLANK, ...latLonRows(here(props))]);
        expect(pageMask(unit)).toEqual(['..UUUUUUUUUUUU..', '.'.repeat(16), '.'.repeat(16), '.'.repeat(16)]);
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([TITLE, BLANK, ...refRows(KLO, 'KLO', here(props))]);
        expect(unit.errors).toEqual([]);
    });

    it('has no cursor stop at Ref', async () => {
        const {unit} = await nav2Unit();
        unit.panel.crsr();
        unit.panel.clr();
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)).toEqual(['..UUUUUUUUUUUU..', '.'.repeat(16), '.'.repeat(16), '.'.repeat(16)]);
    });

    it('is kept after NAV 1 and back (the trainer)', async () => {
        const {unit, props} = await nav2Unit();
        unit.panel.crsr();
        unit.panel.clr();
        unit.panel.crsr();
        unit.panel.inner(-1);
        await unit.ticks();
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(pageId(unit)).toBe('NAV 2 ');
        expect(pageRows(unit).slice(2)).toEqual(latLonRows(here(props)));
        //A NAV 2 built in the lat/lon format has no cursor stop at the hidden Ref either
        unit.panel.crsr();
        unit.panel.outer(1);
        await unit.ticks();
        expect(pageMask(unit)).toEqual(['..UUUUUUUUUUUU..', '.'.repeat(16), '.'.repeat(16), '.'.repeat(16)]);
    });

    it('goes back to the Ref format at a power cycle (a call of the design, section 8.1)', async () => {
        const {unit, props} = await nav2Unit();
        unit.panel.crsr();
        unit.panel.clr();
        unit.panel.crsr();
        await unit.ticks();
        await powerCycleToFrame(unit);
        await showPage(unit, 'NAV', 2);
        await unit.ticks(2);
        expect(props.memory.nav2Format).toBe(0);
        expect(pageRows(unit)[2]).toMatch(/^ Ref:   /);
    });
});

describe('NAV 2 without a fix', () => {
    it('blanks the Ref and dashes the radial and the distance (the trainer, at N 0 E 0)', async () => {
        const {unit} = await poweredUnitWithoutFix({facilities: testDatabase()});
        await showPage(unit, 'NAV', 2);
        await unit.ticks(2);
        expect(pageRows(unit)).toEqual([TITLE, BLANK, ' Ref:           ', DASHED_REF_ROW3]);
        expect(unit.errors).toEqual([]);
    });

    it('dashes the position in the lat/lon format', async () => {
        const {unit} = await poweredUnitWithoutFix({facilities: testDatabase()});
        await showPage(unit, 'NAV', 2);
        unit.panel.crsr();
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit).slice(2)).toEqual([`   - --${D}--.--'  `, `   ----${D}--.--'  `]);
    });
});

describe('the search for the nearest VOR of NAV 2', () => {
    it('looks up again exactly 40 display ticks (10 s) after the page was built', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        const calls = heldReferenceSearches(props);
        await showPage(unit, 'NAV', 2);
        expect(calls.length).toBe(1);
        await unit.ticks(38);
        expect(calls.length).toBe(1);
        await unit.ticks(1);
        expect(calls.length).toBe(2);
    });

    it('keeps the answer of the newer look-up when the older one answers after it', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        const calls = heldReferenceSearches(props);
        await showPage(unit, 'NAV', 2);
        await unit.ticks(41);
        expect(calls.length).toBe(2);
        calls[1].answer(testFacility('TRA') as VorFacility);
        await unit.ticks();
        expect(pageRows(unit).slice(2)).toEqual(refRows(TRA, 'TRA', here(props)));
        calls[0].answer(testFacility('KLO') as VorFacility);
        await unit.ticks(2);
        expect(pageRows(unit).slice(2)).toEqual(refRows(TRA, 'TRA', here(props)));
    });

    it('drops a look-up of Ref at ENT that answers after a power cycle', async () => {
        const gate = new GatedFacilityClient(new MemoryFacilityClient(testDatabase()));
        const {unit} = await poweredUnit({facilities: testDatabase(), facilityClient: gate.asClient(), storage: {[SET5_KEY]: 'A'}});
        await showPage(unit, 'NAV', 2);
        await unit.ticks(2);
        unit.panel.crsr();
        unit.panel.outer(1);
        await typeIdent(unit, 'TRA', REF_ROW, REF_COLUMN);
        gate.close();
        unit.panel.ent();
        await unit.ticks();
        expect(gate.descriptions()).toEqual(['search TRA']);
        unit.panel.power();
        unit.panel.power();
        gate.open();
        await unit.advance(START_UP_MS);
        for (let page = 0; page < 3; page++) {
            unit.panel.ent();
            await unit.ticks();
        }
        await unit.ticks();
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(WaypointConfirmPage);
        expect(pageId(unit)).toBe('NAV 1 ');
        expect(unit.errors).toEqual([]);
    });

    it('changes nothing and raises no error when it answers after the page was left', async () => {
        const gate = new GatedFacilityClient(new MemoryFacilityClient(testDatabase()));
        const {unit} = await poweredUnit({facilities: testDatabase(), facilityClient: gate.asClient()});
        gate.close();
        await showPage(unit, 'NAV', 2);
        await unit.ticks(2);
        expect(gate.descriptions()).toContain('get KLO');
        expect(pageRows(unit)[2]).toBe(' Ref:           ');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageId(unit)).toBe('NAV 1 ');
        await gate.drain(() => unit.ticks(0));
        await unit.ticks(2);
        expect(pageId(unit)).toBe('NAV 1 ');
        expect(unit.errors).toEqual([]);
    });
});

describe('CLR on NAV 2 with the cursor off', () => {
    it('does nothing: the format stays (a call)', async () => {
        const {unit, props} = await nav2Unit();
        unit.panel.clr();
        await unit.ticks();
        expect(props.memory.nav2Format).toBe(0);
        expect(pageRows(unit)).toEqual([TITLE, BLANK, ...refRows(KLO, 'KLO', here(props))]);
        expect(pageId(unit)).toBe('NAV 2 ');
    });
});

describe('the status column over NAV 2', () => {
    it('shows the active ident in row 1 (the trainer, 2026-12-06)', async () => {
        const {unit, props} = await nav2Unit();
        directTo(props, here(props), waypointAt('NAVWP', {lat: 47.5, lon: 8}));
        clearMessages(props);
        await unit.ticks(CALC_TICK);
        expect(unit.screen.text()[1].substring(0, 6)).toBe('NAVWP ');
    });
});
