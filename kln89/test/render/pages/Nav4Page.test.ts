import {afterEach, describe, expect, it, vi} from 'vitest';
import {LegTurnDirection, VorFacility} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {Leg, sid, star, withProcedures} from '@klncore/testing/navdata/procedures';
import {HeadlessUnit} from '../../harness/boot';
import {loseFix, mainPage, powerCycleToFrame, poweredUnit, scratchpad} from '../../harness/pages';
import {EVT_SCAN_RIGHT} from '../../../src/HEvents';
import {PageProps} from '../../../src/pages/Page';
import {directTo, temporary, waypointAt} from '../../harness/navigation';
import {setFlightplan, idents} from '../../harness/flightplan';
import {destination, fromTo, Position, SIM_EARTH_NM, positionOf as at} from '../../harness/geo';
import {CALC_TICK, moveAircraft, moveUntilCalcTick} from '../../harness/nearest';
import {MAP_HOME, mapPixelPoint, mapWaypoints, testDatabase} from '../../harness/navdata';
import {mapRows, part, VOR_BOX} from '../../harness/render/map';
import {pageRows, showPage} from '../../harness/waypointPages';
import {approachWorld, setApproach} from '../../harness/approaches';
import {sidStarLegs, sidStarWorld} from '../../harness/sidStars';
import {KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {Nav4Page} from '../../../src/pages/Nav4Page';
import {Nav4Map} from '../../../src/controls/map/Nav4Map';
import {Nav3Page} from '../../../src/pages/Nav3Page';
import {Nav1Page} from '../../../src/pages/Nav1Page';

afterEach(() => {
    vi.restoreAllMocks();
    coreSimEnv().magvar = () => 0;
});

/*
 * NAV 4's text and fields: the range, `Menu?`, the menu, the declutter and the field in row 3 of the status column
 * (KLN 89 3-40 to 3-45; the KLN 89 trainer, 2026-12-08, docs/kln89-trainer-data/2026-12-08/report-session-12-nav4.md;
 * design of session 12, sections 7 and 8.2, 8.6 to 8.10). The page's text stands on the map's grid shifted 4 dot rows
 * down (Screen.mapText), cells 7 to 22.
 */

const DEGREE = '\u00B0';
const UP = '\uE024';
const XTK_LEFT = '\uE022';
const XTK_RIGHT = '\uE023';
const LABEL_DTK = '\uE016\uE017';
const ENT_PROMPT = '\uE010\uE011';
const KPH = '\uE072\uE073';
/** Seven blanks: the status column and the divider, outside the shifted grid */
const LEFT = ' '.repeat(7);

/** A shifted row: the text from cell 7, blanks to cell 22 */
function shifted(text: string): string {
    return (LEFT + text).padEnd(23, ' ');
}

/** A shifted row of the mask: the letters from cell 7 */
function shiftedMask(mask: string): string {
    return ('.'.repeat(7) + mask).padEnd(23, '.');
}

const BLANK_ROW = ' '.repeat(23);

interface Nav4Options {
    /** The range in NM, 0 for AUTO. Default 10 */
    range?: number;
    /** The choice of status row 3, which the page reads when it is built. Default 0, the groundspeed */
    row3?: 0 | 1 | 2 | 3;
    /** A panel.xml for the unit, for the heading input. Default none */
    panelXml?: string;
}

/** A powered unit at MAP_HOME with the map's waypoints, the range given, and NAV 4 shown */
async function nav4(options: Nav4Options = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await poweredUnit({position: MAP_HOME, facilities: [...testDatabase(), ...mapWaypoints()], panelXml: options.panelXml});
    booted.props.userSettings.getSetting('nav4Range').set(options.range ?? 10);
    booted.props.userSettings.getSetting('nav4Row3').set(options.row3 ?? 0);
    // NAV 1 counterclockwise to NAV 4
    booted.unit.panel.inner(-1);
    await booted.unit.ticks(2 * CALC_TICK);
    expect(mainPage(booted.unit).getPage()).toBeInstanceOf(Nav4Page);
    return booted;
}

/** Cells 0 to 5 of status row 3 */
function row3(unit: HeadlessUnit): string {
    return unit.screen.text()[3].substring(0, 6);
}

interface Looks {
    /** The text rows and the shifted rows */
    text: string[];
    map: string[];
    /** The masks of the text rows and of the shifted rows on a lit tick and on the dark tick */
    lit: string[];
    litMap: string[];
    dark: string[];
    darkMap: string[];
}

/**
 * One cycle of the flash, four display ticks, over both grids: the dark tick is the one with a dark cell or a lone
 * underline on either grid; the text must stay the same
 */
async function looks(unit: HeadlessUnit): Promise<Looks> {
    const reads: { text: string[], map: string[], mask: string[], mapMask: string[] }[] = [];
    for (let i = 0; i < 4; i++) {
        await unit.ticks();
        reads.push({text: unit.screen.text(), map: unit.screen.mapText(), mask: unit.screen.mask(), mapMask: unit.screen.mapMask()});
    }
    const isDark = (read: { mask: string[], mapMask: string[] }) => [...read.mask, ...read.mapMask].some(row => /[Bu]/.test(row));
    const dark = reads.filter(isDark);
    const lit = reads.filter(read => !isDark(read));
    if (dark.length > 1 || reads.some(read => [...read.text, ...read.map].join('|') !== [...reads[0].text, ...reads[0].map].join('|'))) {
        throw new Error(`looks: not one flash cycle: ${JSON.stringify(reads)}`);
    }
    const darkRead = dark[0] ?? lit[0];
    return {
        text: reads[0].text, map: reads[0].map, lit: lit[0].mask, litMap: lit[0].mapMask, dark: darkRead.mask,
        darkMap: darkRead.mapMask,
    };
}

/** The aircraft's position */
function here(props: PageProps): Position {
    return {lat: props.gps.coords.lat, lon: props.gps.coords.lon};
}

/**
 * A Direct To on a leg due north whose start lies `nm` west of the aircraft (east for a negative value), so that the
 * aircraft is that far right of the course (as NAV 1's tests do); the engine's cross track is checked against it
 */
async function offCourse(unit: HeadlessUnit, props: PageProps, nm: number): Promise<void> {
    const start = destination(here(props), nm >= 0 ? 270 : 90, Math.abs(nm));
    directTo(props, start, waypointAt('OFFC', destination(start, 0, 300)));
    await unit.ticks(2 * CALC_TICK);
    expect(Math.abs(props.memory.nav.xtkToActive! - nm), 'the engine\'s cross track').toBeLessThan(0.002 + Math.abs(nm) * 0.003);
}

/** A Direct To from the aircraft to a user waypoint at the true bearing and the distance, and two calculation ticks */
async function activeAt(unit: HeadlessUnit, props: PageProps, bearingTrue: number, nm: number): Promise<void> {
    directTo(props, here(props), waypointAt('TGT', destination(here(props), bearingTrue, nm)));
    await unit.ticks(2 * CALC_TICK);
}

/** The VOR V1 on (60, 8) of the map, its box or dark */
function v1(): string[] {
    return part(mapRows(), 59, 7, 61, 9);
}

const DARK_3 = ['...', '...', '...'];

describe('NAV 4: the page (the KLN 89 trainer, 2026-12-08, sections 2 and 5; design of session 12, sections 7 and 8.6)', () => {
    it('no page bar and no page id: row 3 of the status column is the field, the range left-aligned from cell 7', async () => {
        const {unit} = await nav4();
        expect(unit.screen.text()).toEqual(['--.-nm|', '------|', '   Leg|', '>  0kt|'].map(row => row.padEnd(23, ' ')));
        expect(unit.screen.mask()[3].substring(0, 6)).toBe('......');
        expect(unit.screen.pageBarColumn()).toBeNull();
        expect(unit.screen.mapText()).toEqual([BLANK_ROW, BLANK_ROW, BLANK_ROW, shifted('10')]);
    });
});

describe('NAV 4: the range (the KLN 89 trainer, 2026-12-08, section 2 and dump B)', () => {
    it('CRSR lands on the range, right-aligned and underlined', async () => {
        const {unit} = await nav4();
        unit.panel.crsr();
        const read = await looks(unit);
        expect(read.map).toEqual([BLANK_ROW, BLANK_ROW, shifted('Menu?'), shifted('  10')]);
        expect(read.litMap[3]).toBe(shiftedMask('UUUU'));
        // A data field: the underline stays lit while the characters go dark
        expect(read.darkMap[3]).toBe(shiftedMask('uuuu'));
        // No *CRSR*: row 3 is the field, not under the cursor
        expect(read.text[3].substring(0, 6)).toBe('>  0kt');

        // CRSR again: Menu? goes, the range is left-aligned
        unit.panel.crsr();
        await unit.ticks();
        expect(unit.screen.mapText()).toEqual([BLANK_ROW, BLANK_ROW, BLANK_ROW, shifted('10')]);
        expect(unit.screen.mapMask()[3]).toBe('.'.repeat(23));
    });

    it("the range steps through the trainer's list and AUTO, both ways (rng-ir3, rng-il3)", async () => {
        const {unit, props} = await nav4({range: 1});
        unit.panel.crsr();
        const list = [2, 3, 5, 7, 10, 12, 15, 17, 20, 25, 30, 40, 60, 80, 100, 120, 160, 240, 320, 500];
        for (const nm of list) {
            unit.panel.inner(1);
            await unit.ticks();
            expect(unit.screen.mapText()[3]).toBe(shifted(String(nm).padStart(4, ' ')));
            expect(props.userSettings.getSetting('nav4Range').get()).toBe(nm);
        }
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.mapText()[3]).toBe(shifted('AUTO'));
        expect(props.userSettings.getSetting('nav4Range').get()).toBe(0);
        // An AUTO the knob reached steps as its place in the list
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.mapText()[3]).toBe(shifted('   1'));
        unit.panel.inner(-1);
        await unit.ticks();
        expect(unit.screen.mapText()[3]).toBe(shifted('AUTO'));
        for (const nm of [...list].reverse()) {
            unit.panel.inner(-1);
            await unit.ticks();
            expect(unit.screen.mapText()[3]).toBe(shifted(String(nm).padStart(4, ' ')));
        }
    });

    it('leaving a shown AUTO steps to its neighbors: AUTO at 7, clockwise 10, counterclockwise 5', async () => {
        const {unit, props} = await nav4({range: 0});
        // Nothing active and at rest: AUTO keeps the range it uses (Nav4Map's AUTO tests)
        props.memory.nav4.autoRangeNm = 7;
        await unit.ticks(2 * CALC_TICK);
        // AUTO not marked as AUTO with the cursor off (the 12-04 `60`)
        expect(unit.screen.mapText()[3]).toBe(shifted('7'));
        unit.panel.crsr();
        await unit.ticks();
        expect(unit.screen.mapText()[3]).toBe(shifted('AUTO'));
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.mapText()[3]).toBe(shifted('  10'));

        unit.panel.crsr();
        props.userSettings.getSetting('nav4Range').set(0);
        unit.panel.crsr();
        unit.panel.inner(-1);
        await unit.ticks();
        expect(unit.screen.mapText()[3]).toBe(shifted('   5'));

        // On to AUTO in the same cursor session (5, 3, 2, 1, AUTO): now it steps as a list entry, also after a while
        unit.panel.inner(-4);
        await unit.ticks(6 * CALC_TICK);
        expect(unit.screen.mapText()[3]).toBe(shifted('AUTO'));
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.mapText()[3]).toBe(shifted('   1'));
    });

    it('km labels keep the NM scale: SET 8 switched with the range under the cursor (section 2; Review Focus 5)', async () => {
        const {unit, props} = await nav4();
        // EB 10 NM due east: at 10 NM its square is on column 76
        setFlightplan(props, 0, mapWaypoints().filter(facility => facility.icaoStruct.ident === 'EB'));
        unit.panel.crsr();
        await unit.ticks(2 * CALC_TICK);
        const before = mapRows();
        expect(part(before, 75, 19, 77, 21)).toEqual(['###', '###', '###']);

        props.userSettings.getSetting('distanceUnit').set('km');
        await unit.ticks();
        expect(unit.screen.mapText()[3]).toBe(shifted('  18'));
        await unit.ticks(2 * CALC_TICK);
        expect(mapRows()).toEqual(before);

        // The knob steps the same list: 12 NM is labeled 22
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.mapText()[3]).toBe(shifted('  22'));
        expect(props.userSettings.getSetting('nav4Range').get()).toBe(12);
        unit.panel.crsr();
        await unit.ticks();
        expect(unit.screen.mapText()[3]).toBe(shifted('22'));
    });
});

describe('NAV 4: Menu? and the menu (the KLN 89 trainer, 2026-12-08, sections 6 and 7, F6)', () => {
    it('Menu? with the Ent prompt opens the menu', async () => {
        const {unit} = await nav4();
        unit.panel.crsr();
        unit.panel.outer(-1);
        const prompt = await looks(unit);
        expect(prompt.map[2]).toBe(shifted('Menu?'));
        expect(prompt.litMap[2]).toBe(shiftedMask('UUUUU'));
        // A prompt: dark as a whole on the dark tick, and the Ent prompt in status row 2 with it (F6)
        expect(prompt.darkMap[2]).toBe(shiftedMask('BBBBB'));
        expect(prompt.text[2].substring(0, 6)).toBe(`${ENT_PROMPT} Leg`);
        expect(prompt.lit[2].substring(0, 2)).toBe('..');
        expect(prompt.dark[2].substring(0, 2)).toBe('BB');
        // The range off the cursor: left-aligned
        expect(prompt.map[3]).toBe(shifted('10'));

        unit.panel.ent();
        const menu = await looks(unit);
        expect(menu.map).toEqual([shifted('SUA:off'), shifted('VOR:off'), shifted('APT:off'), shifted(`N${UP}  `)]);
        // The cursor on SUA's value, cells 11 to 13 (menu-open-first-0)
        expect(menu.litMap).toEqual([shiftedMask('....UUU'), shiftedMask(''), shiftedMask(''), shiftedMask('')]);
        // No prompt: the items take no ENT
        expect(menu.text[2].substring(0, 2)).toBe('  ');
    });

    it("the menu's items, knobs and closing keys", async () => {
        const {unit, props} = await nav4();
        const memory = props.memory.nav4;
        const settings = props.userSettings;
        unit.panel.crsr();
        unit.panel.outer(-1);
        unit.panel.ent();
        await unit.ticks();

        // SUA: the inner knob toggles both ways; the outer knob does not go before it, also not to Leg, the mode field
        // of the frame, which is no stop while the menu is open (the trainer, report-session-12-nav4.md, section 7)
        unit.panel.inner(1);
        unit.panel.outer(-1);
        expect((await looks(unit)).lit[2].substring(3, 6)).toBe('...');
        expect(unit.screen.mapText()[0]).toBe(shifted('SUA:on '));
        expect(memory.sua).toBe(true);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(unit.screen.mapText()[0]).toBe(shifted('SUA:off'));
        expect(memory.sua).toBe(false);

        // VOR, APT
        unit.panel.outer(1);
        unit.panel.inner(-1);
        let read = await looks(unit);
        expect(read.map[1]).toBe(shifted('VOR:on '));
        expect(read.litMap[1]).toBe(shiftedMask('....UUU'));
        expect(settings.getSetting('nav4Vor').get()).toBe(true);
        unit.panel.outer(1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.mapText()[2]).toBe(shifted('APT:on '));
        expect(settings.getSetting('nav4Apt').get()).toBe(true);

        // The orientation: N up, DTK up, TK up and back clockwise, the reverse counterclockwise; underlined cells 7 to 10
        unit.panel.outer(1);
        read = await looks(unit);
        expect(read.map[3]).toBe(shifted(`N${UP}  `));
        expect(read.litMap[3]).toBe(shiftedMask('UUUU'));
        const steps: [number, string, string][] = [
            [1, `DTK${UP}`, 'DTK'], [1, `TK${UP} `, 'TK'], [1, `N${UP}  `, 'N'], [-1, `TK${UP} `, 'TK'], [-1, `DTK${UP}`, 'DTK'],
        ];
        for (const [dir, text, orientation] of steps) {
            unit.panel.inner(dir);
            await unit.ticks();
            expect(unit.screen.mapText()[3]).toBe(shifted(text));
            expect(settings.getSetting('nav4Orientation').get()).toBe(orientation);
        }
        // The outer knob past the last item, and ENT, do nothing
        unit.panel.outer(1);
        unit.panel.ent();
        read = await looks(unit);
        expect(read.litMap[3]).toBe(shiftedMask('UUUU'));
        expect(memory.menuOpen).toBe(true);

        // CLR closes it to Menu?, the cursor on it, and toggles the declutter
        unit.panel.clr();
        read = await looks(unit);
        expect(read.map).toEqual([BLANK_ROW, BLANK_ROW, shifted('Menu?'), shifted('10')]);
        expect(read.litMap[2]).toBe(shiftedMask('UUUUU'));
        expect(memory.declutter).toBe(true);

        // CRSR in the menu closes it and turns the cursor off
        unit.panel.ent();
        await unit.ticks();
        expect(unit.screen.mapText()[0]).toBe(shifted('SUA:off'));
        unit.panel.crsr();
        await unit.ticks();
        expect(unit.screen.mapText()).toEqual([BLANK_ROW, BLANK_ROW, BLANK_ROW, shifted('10')]);
        expect(unit.screen.mapMask().join('')).not.toMatch(/[UuB]/);
        expect(memory.menuOpen).toBe(false);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        // The choices stay
        expect([settings.getSetting('nav4Vor').get(), settings.getSetting('nav4Apt').get(), settings.getSetting('nav4Orientation').get()])
            .toEqual([true, true, 'DTK']);
        expect(unit.errors).toEqual([]);
    });

    it('a choice of the menu or the range changes the map in the next display tick, not at the next redraw (design 8.5)', async () => {
        const {unit, props} = await nav4();
        // EB 10 NM due east, its square on column 76 at 10 NM
        setFlightplan(props, 0, mapWaypoints().filter(facility => facility.icaoStruct.ident === 'EB'));
        await unit.ticks(2 * CALC_TICK);
        unit.panel.crsr();
        unit.panel.outer(-1);
        unit.panel.ent();
        // The menu's opening redraws the map at once: the next redraw of its own is three display ticks away
        await unit.ticks();
        expect(v1()).toEqual(DARK_3);
        unit.panel.outer(1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(v1()).toEqual(VOR_BOX);

        // The range: CRSR closes the menu and CRSR again lands on the range, each a redraw at once
        unit.panel.crsr();
        unit.panel.crsr();
        await unit.ticks();
        unit.panel.inner(-1);
        await unit.ticks();
        // 7 NM: EB is 10 NM east, 28.6 columns right of the aircraft
        expect(part(mapRows(), 84, 19, 86, 21)).toEqual(['###', '###', '###']);
    });

    it('the orientation item shows the value off the cursor: the magnetic DTK or track, dashes without (dumps D4, D5; F7)', async () => {
        coreSimEnv().magvar = () => 5;
        const {unit, props} = await nav4();
        const settings = props.userSettings;
        unit.panel.crsr();
        unit.panel.outer(-1);
        unit.panel.ent();
        await unit.ticks();
        // North up: N and the arrow, the cursor on SUA
        expect(unit.screen.mapText()[3]).toBe(shifted(`N${UP}  `));

        // DTK up with nothing active: dashes (the KLN 89 trainer, 2026-12-27)
        settings.getSetting('nav4Orientation').set('DTK');
        await unit.ticks();
        expect(unit.screen.mapText()[3]).toBe(shifted(`---${DEGREE}`));
        // A Direct To due east: the true course 090 is 085 magnetic, three digits with a leading zero (dtk-value-0: `095`)
        directTo(props, MAP_HOME, mapWaypoints().find(facility => facility.icaoStruct.ident === 'EB')!);
        await unit.ticks(2 * CALC_TICK);
        expect(unit.screen.mapText()[3]).toBe(shifted(`085${DEGREE}`));

        // TK up at GS 0: dashes (menu-ol4-0)
        settings.getSetting('nav4Orientation').set('TK');
        await unit.ticks();
        expect(unit.screen.mapText()[3]).toBe(shifted(`---${DEGREE}`));
        // Flying east: the magnetic track
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 60);
        for (let i = 1; i <= 4; i++) {
            moveAircraft(MAP_HOME.lat, MAP_HOME.lon + i * 0.01 / 60 / Math.cos(MAP_HOME.lat * Math.PI / 180));
            await unit.ticks(CALC_TICK);
        }
        const value = unit.screen.mapText()[3].substring(7, 11);
        expect(value).toMatch(new RegExp(`^\\d{3}${DEGREE}$`));
        expect(Math.abs(Number(value.substring(0, 3)) - 85)).toBeLessThanOrEqual(1);

        // Without a fix no track, though the groundspeed holds: dashes, as the map has none (ruling 7, a call)
        loseFix(props);
        await unit.ticks();
        expect(props.gps.groundspeed).toBeGreaterThan(2);
        expect(unit.screen.mapText()[3]).toBe(shifted(`---${DEGREE}`));
    });

    it('CLR in the menu puts the cursor on Menu? at once, also while the M prompt shows (a call: the column then asks the cursor nothing)', async () => {
        const {unit, props} = await nav4();
        // A Direct To posts the course message: the M prompt in status row 2
        directTo(props, MAP_HOME, mapWaypoints().find(facility => facility.icaoStruct.ident === 'EB')!);
        await unit.ticks(2 * CALC_TICK);
        expect(unit.screen.text()[2].charCodeAt(0)).toBe(0xE014);
        unit.panel.crsr();
        unit.panel.outer(-1);
        unit.panel.ent();
        await unit.ticks();
        unit.panel.clr();
        const read = await looks(unit);
        expect(read.litMap[2]).toBe(shiftedMask('UUUUU'));
    });

    it('a NAV 4 built anew has the menu closed: the menu open, a Direct To flown from ALT 1, NAV 1, back to NAV 4 (a call of the design, 8.7)', async () => {
        const {unit, props} = await nav4();
        directTo(props, MAP_HOME, mapWaypoints().find(facility => facility.icaoStruct.ident === 'EB')!);
        await unit.ticks(2 * CALC_TICK);
        unit.panel.crsr();
        unit.panel.outer(-1);
        unit.panel.ent();
        await unit.ticks();
        expect(unit.screen.mapText()[0]).toBe(shifted('SUA:off'));
        // D-> over ALT 1 over NAV 4, ENT on its default, the active EB: the Direct To flown shows NAV 1 (the trainer,
        // 2026-12-31, #728; D-> on NAV 4 itself comes back to it with the menu open, DirectToPage.test.ts)
        unit.panel.alt();
        await unit.ticks();
        unit.panel.directTo();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav1Page);
        expect(props.memory.nav4.menuOpen).toBe(true);

        unit.panel.inner(-1);
        await unit.ticks(2 * CALC_TICK);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav4Page);
        expect(props.memory.nav4.menuOpen).toBe(false);
        expect(unit.screen.mapText()).toEqual([BLANK_ROW, BLANK_ROW, BLANK_ROW, shifted('10')]);
        unit.panel.crsr();
        const read = await looks(unit);
        expect(read.map).toEqual([BLANK_ROW, BLANK_ROW, shifted('Menu?'), shifted('  10')]);
        expect(read.litMap[3]).toBe(shiftedMask('UUUU'));
    });

    it('AUTO is computed again when the menu changes the orientation, at rest (ruling 10: a call of the design, 8.2)', async () => {
        const {unit, props} = await nav4({range: 0});
        // EB 10 NM due east: north up 5; DTK up it stands 10 NM straight up, so 12 (the trainer's rule, 2027-01-01, #662)
        directTo(props, MAP_HOME, mapWaypoints().find(facility => facility.icaoStruct.ident === 'EB')!);
        await unit.ticks(2 * CALC_TICK);
        expect(props.memory.nav4.autoRangeNm).toBe(5);
        unit.panel.crsr();
        unit.panel.outer(-1);
        unit.panel.ent();
        unit.panel.outer(3);
        unit.panel.inner(1);
        await unit.ticks();
        expect(props.userSettings.getSetting('nav4Orientation').get()).toBe('DTK');
        expect(props.memory.nav4.autoRangeNm).toBe(12);
        // Back north up: 5 again
        unit.panel.inner(-1);
        await unit.ticks();
        expect(props.memory.nav4.autoRangeNm).toBe(5);
    });
});

describe('NAV 4: CRSR on the message page over the open menu', () => {
    it('closes the menu, as CRSR pressed on NAV 4 does (#668)', async () => {
        const {unit} = await nav4();
        await openMenu(unit);
        expect(unit.screen.mapText()[0]).toBe(shifted('SUA:off'));
        unit.panel.msg();
        await unit.ticks();
        unit.panel.crsr();
        await unit.ticks();
        expect(mainPage(unit).getOverlayPage()).toBeNull();
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect((await looks(unit)).map[0]).not.toBe(shifted('SUA:off'));
        unit.panel.crsr(); //The cursor comes on at the range, the menu closed
        expect((await looks(unit)).map[2]).toBe(shifted('Menu?'));
        expect(unit.errors).toEqual([]);
    });
});

describe('NAV 4: the declutter (the KLN 89 trainer, 2026-12-08, section 10)', () => {
    it('CLR declutters from every stop and the menu ends it', async () => {
        const {unit, props} = await nav4();
        const memory = props.memory.nav4;
        props.userSettings.getSetting('nav4Vor').set(true);
        await unit.ticks(2 * CALC_TICK);
        expect(v1()).toEqual(VOR_BOX);

        // Cursor off
        unit.panel.clr();
        await unit.ticks();
        expect(memory.declutter).toBe(true);
        expect(v1()).toEqual(DARK_3);
        unit.panel.clr();
        await unit.ticks();
        expect(v1()).toEqual(VOR_BOX);

        // On the range
        unit.panel.crsr();
        unit.panel.clr();
        await unit.ticks();
        expect(memory.declutter).toBe(true);
        expect(v1()).toEqual(DARK_3);
        // Nothing on the screen shows it but the map
        expect(unit.screen.mapText()[3]).toBe(shifted('  10'));

        // On Menu?
        unit.panel.outer(-1);
        unit.panel.clr();
        await unit.ticks();
        expect(memory.declutter).toBe(false);
        expect(v1()).toEqual(VOR_BOX);
        unit.panel.clr();
        await unit.ticks();
        expect(memory.declutter).toBe(true);

        // Opening the menu ends it
        unit.panel.ent();
        await unit.ticks();
        expect(memory.declutter).toBe(false);
        expect(v1()).toEqual(VOR_BOX);
        // CLR in the menu closes it and declutters
        unit.panel.clr();
        await unit.ticks();
        expect(memory.declutter).toBe(true);
        expect(v1()).toEqual(DARK_3);

        // CLR on row 3 cycles its field and leaves the declutter alone
        unit.panel.outer(-1);
        unit.panel.clr();
        await unit.ticks();
        expect(memory.declutter).toBe(true);
        expect(row3(unit)).toBe('>--:--');
    });

    it('leaving NAV 4 ends the declutter; the range, the choices and row 3 stay (section 12)', async () => {
        const {unit, props} = await nav4();
        props.userSettings.getSetting('nav4Vor').set(true);
        unit.panel.clr();
        unit.panel.crsr();
        unit.panel.outer(-2);
        unit.panel.clr();
        unit.panel.crsr();
        await unit.ticks(2 * CALC_TICK);
        expect(props.memory.nav4.declutter).toBe(true);
        expect(v1()).toEqual(DARK_3);

        unit.panel.inner(-1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav3Page);
        unit.panel.inner(1);
        await unit.ticks(2 * CALC_TICK);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav4Page);
        expect(props.memory.nav4.declutter).toBe(false);
        expect(v1()).toEqual(VOR_BOX);
        expect(unit.screen.mapText()[3]).toBe(shifted('10'));
        expect(row3(unit)).toBe('>--:--');
    });
});

describe('NAV 4: status row 3 (the KLN 89 trainer, 2026-12-08, section 5, F5, dumps K and FD10)', () => {
    /** The cursor on row 3: CRSR on the range, then counterclockwise past Menu? */
    async function onRow3(unit: HeadlessUnit): Promise<void> {
        unit.panel.crsr();
        unit.panel.outer(-2);
        await unit.ticks();
    }

    it('row 3 cycles by CLR in its formats: groundspeed, ETE, cross-track, DTK (the dashes with nothing active of the cross-track and the DTK: calls of the design, 8.6)', async () => {
        const {unit, props} = await nav4();
        await onRow3(unit);
        let read = await looks(unit);
        expect(read.text[3].substring(0, 6)).toBe('>  0kt');
        // The underline over cells 1 to 5, not the marker; a data field's flash
        expect(read.lit[3].substring(0, 6)).toBe('.UUUUU');
        expect(read.dark[3].substring(0, 6)).toBe('.uuuuu');
        // The inner knob and ENT do nothing
        unit.panel.inner(1);
        unit.panel.inner(-1);
        unit.panel.ent();
        await unit.ticks();
        expect(row3(unit)).toBe('>  0kt');
        expect(props.userSettings.getSetting('nav4Row3').get()).toBe(0);

        // The order is the trainer's; `--:--` at GS 0 the trainer's (row3-clr1-0); the cross-track's and the DTK's dashes
        // with nothing active are calls of the design (8.6)
        const cycle: [string, number][] = [['>--:--', 1], [`>--.- `, 2], [`>${LABEL_DTK}---`, 3], ['>  0kt', 0]];
        for (const [text, choice] of cycle) {
            unit.panel.clr();
            await unit.ticks();
            expect(row3(unit)).toBe(text);
            expect(props.userSettings.getSetting('nav4Row3').get()).toBe(choice);
        }
        read = await looks(unit);
        expect(read.lit[3].substring(0, 6)).toBe('.UUUUU');
    });

    it('the groundspeed as NAV 1 shows it, in the unit of SET 8 (a call of the design, 8.6: the trainer showed `  0kt` only)', async () => {
        const {unit, props} = await nav4();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 60);
        await unit.ticks(2 * CALC_TICK);
        expect(row3(unit)).toBe('> 60kt');
        // 60 kt are 111 km/h
        props.userSettings.getSetting('distanceUnit').set('km');
        await unit.ticks();
        expect(row3(unit)).toBe(`>111${KPH}`);
    });

    it('the ETE: seconds below a minute, hours and minutes, dashes at GS 0 (row3-clr1-0, fly3-00, fly3-03, fu-ete-2h-0)', async () => {
        const {unit, props} = await nav4({row3: 1});
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 60);
        // 1.0 NM at 60 kt is 60 s
        await activeAt(unit, props, 0, 1.0);
        expect(row3(unit)).toBe('> 0:01');
        // 0.97 NM is 58.2 s: the seconds truncated, as NAV 1's
        await activeAt(unit, props, 0, 0.97);
        expect(row3(unit)).toBe('>  :58');
        // 132 NM is 2:12
        await activeAt(unit, props, 0, 132);
        expect(row3(unit)).toBe('> 2:12');
        // Where NAV 1 dashes its ETE
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 0);
        await unit.ticks(2 * CALC_TICK);
        expect(row3(unit)).toBe('>--:--');
    });

    it('the ETE is the active waypoint\'s on a leg of FPL 0, not the destination\'s (NAV 1\'s ETE, design 8.6)', async () => {
        const {unit, props} = await nav4({row3: 1});
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 60);
        // KBGR 10 NM south, KAUG 1.0 NM north, KPIH 131 NM beyond: the leg KBGR - KAUG active, KAUG 60 s ahead, the
        // destination 2:12
        const start = here(props);
        const kaug = destination(start, 0, 1.0);
        setFlightplan(props, 0, [
            waypointAt('KBGR', destination(start, 180, 10)), waypointAt('KAUG', kaug), waypointAt('KPIH', destination(kaug, 0, 131)),
        ]);
        props.memory.nav.activeWaypoint.activateFpl0();
        await unit.ticks(2 * CALC_TICK);
        expect(props.memory.nav.activeWaypoint.isDctNavigation()).toBe(false);
        expect(props.memory.nav.activeWaypoint.getActiveWpt()?.icaoStruct.ident).toBe('KAUG');
        expect(row3(unit)).toBe('> 0:01');
    });

    it('the cross-track: two decimals below 1, one from 1, the arrow the way to steer (F5)', async () => {
        const {unit, props} = await nav4({row3: 2});
        // Right of the course: the left arrow
        const right: [number, string][] = [[0.15, '0.15'], [0.6, '0.60'], [1.5, ' 1.5'], [14.4, '14.4']];
        for (const [nm, text] of right) {
            await offCourse(unit, props, nm);
            expect(row3(unit)).toBe(`>${text}${XTK_LEFT}`);
        }
        // Left of it: the right arrow
        const left: [number, string][] = [[-0.3, '0.30'], [-0.75, '0.75'], [-2.1, ' 2.1'], [-14.9, '14.9']];
        for (const [nm, text] of left) {
            await offCourse(unit, props, nm);
            expect(row3(unit)).toBe(`>${text}${XTK_RIGHT}`);
        }
    });

    // The trainer, 2026-12-29: this field changes once a second, as every other text, while NAV 1's bar and `Fly` move ten times a second (#643)
    it('the cross-track of the calculation until the next one', async () => {
        const {unit, props} = await nav4({row3: 2});
        await offCourse(unit, props, 0.15);
        await moveUntilCalcTick(unit, props, here(props), 360, 45);
        await unit.ticks();
        const carried = props.memory.nav.xtkCarried!;
        expect(row3(unit)).toBe(`>0.15${XTK_LEFT}`);
        await unit.ticks();

        expect(row3(unit)).toBe(`>0.15${XTK_LEFT}`);
        expect(props.memory.nav.xtkCarried! - carried).toBeGreaterThan(0.01); // Precondition: it would show in the hundredths
    });

    it('the cross-track in the unit of SET 8, as NAV 1\'s Fly (a call of the design, 8.6: the field shows no unit)', async () => {
        const {unit, props} = await nav4({row3: 2});
        props.userSettings.getSetting('distanceUnit').set('km');
        // 2 NM are 3.704 km
        await offCourse(unit, props, 2);
        expect(row3(unit)).toBe(`> 3.7${XTK_LEFT}`);
    });

    it('a stored choice outside the four shows the groundspeed (a call)', async () => {
        const {unit} = await nav4({row3: 7 as 0});
        expect(row3(unit)).toBe('>  0kt');
        expect(unit.errors).toEqual([]);
    });

    it('the cross-track on the course has the right arrow (section 5: `0.00`), and from 99.95 NM it is clamped at 99.9 (a call of the design, 8.6)', async () => {
        const {unit, props} = await nav4({row3: 2});
        await offCourse(unit, props, 0);
        expect(props.memory.nav.xtkToActive).toBe(0);
        expect(row3(unit)).toBe(`>0.00${XTK_RIGHT}`);
        await offCourse(unit, props, 150);
        expect(row3(unit)).toBe(`>99.9${XTK_LEFT}`);
        await offCourse(unit, props, -150);
        expect(row3(unit)).toBe(`>99.9${XTK_RIGHT}`);
    });

    it('the DTK: the narrow DTK and three digits, magnetic, no degree sign (row3-clr3-0: `086`; the dashes with nothing active a call of the design, 8.6)', async () => {
        coreSimEnv().magvar = () => 4;
        const {unit, props} = await nav4({row3: 3});
        // Nothing active: dashes, as NAV 1's DTK (a call)
        expect(row3(unit)).toBe(`>${LABEL_DTK}---`);
        // Due east: 090 true, 086 magnetic
        directTo(props, MAP_HOME, mapWaypoints().find(facility => facility.icaoStruct.ident === 'EB')!);
        await unit.ticks(2 * CALC_TICK);
        expect(row3(unit)).toBe(`>${LABEL_DTK}086`);
    });
});

describe('NAV 4: the cursor (the KLN 89 trainer, 2026-12-08, section 6)', () => {
    it("the outer knob's stops: Leg, row 3, Menu?, range, no wrap", async () => {
        const {unit} = await nav4();
        unit.panel.crsr();
        // Clockwise the range is the end
        unit.panel.outer(1);
        let read = await looks(unit);
        expect(read.litMap[3]).toBe(shiftedMask('UUUU'));
        unit.panel.outer(-1);
        read = await looks(unit);
        expect([read.litMap[2], read.litMap[3], read.lit[3].substring(0, 6)]).toEqual([shiftedMask('UUUUU'), shiftedMask(''), '......']);
        unit.panel.outer(-1);
        read = await looks(unit);
        expect([read.litMap[2], read.litMap[3], read.lit[3].substring(0, 6)]).toEqual([shiftedMask(''), shiftedMask(''), '.UUUUU']);
        // Counterclockwise before row 3 Leg, the mode field of the frame, is the end (design of session 13, section 8.3)
        for (let i = 0; i < 2; i++) {
            unit.panel.outer(-1);
            read = await looks(unit);
            expect([read.lit[2].substring(3, 6), read.lit[3].substring(0, 6)]).toEqual(['UUU', '......']);
        }
        unit.panel.outer(3);
        read = await looks(unit);
        expect([read.litMap[2], read.litMap[3], read.lit[3].substring(0, 6)]).toEqual([shiftedMask(''), shiftedMask('UUUU'), '......']);
    });
});

/** OBS pressed and two calculation ticks, so that the engine has laid the course and the page has its values */
async function obsPressed(unit: HeadlessUnit): Promise<void> {
    unit.panel.obs();
    await unit.ticks(2 * CALC_TICK);
}

/** A Direct To due north to a waypoint 20 NM ahead, from a start `nm` west of the aircraft: the aircraft that far right of its line */
async function rightOfLine(unit: HeadlessUnit, props: PageProps, nm: number): Promise<void> {
    const start = destination(here(props), 270, nm);
    directTo(props, start, waypointAt('OFFC', destination(start, 0, 20)));
    await unit.ticks(2 * CALC_TICK);
}

describe('NAV 4 in OBS mode (design of session 13, section 7.3; the trainer, 2026-12-08, report-session-13-obs.md, section 6)', () => {
    it('row 3 cycles groundspeed, ETE and cross-track, skipping the DTK; back in Leg mode the DTK is a choice again', async () => {
        const {unit, props} = await nav4();
        await rightOfLine(unit, props, 0.6);
        await obsPressed(unit);
        expect(props.modeController.isObsModeActive()).toBe(true);
        // OBS put the cursor on the course; clockwise to row 3
        unit.panel.outer(1);
        await unit.ticks();
        expect(row3(unit)).toBe('>  0kt');
        const cycle = async (presses: number): Promise<[string, number][]> => {
            const shown: [string, number][] = [];
            for (let i = 0; i < presses; i++) {
                unit.panel.clr();
                await unit.ticks();
                shown.push([row3(unit), props.userSettings.getSetting('nav4Row3').get()]);
            }
            return shown;
        };
        // The OBS line through the start: the aircraft 0.6 NM right of it, the left arrow (q6-nav4-clr1..7: two cycles)
        const xtk = `>0.60${XTK_LEFT}`;
        expect(await cycle(6)).toEqual([['>--:--', 1], [xtk, 2], ['>  0kt', 0], ['>--:--', 1], [xtk, 2], ['>  0kt', 0]]);

        await obsPressed(unit);
        expect(props.modeController.isObsModeActive()).toBe(false);
        // The cursor on row 3 stays there back in Leg mode (the trainer, section 2)
        expect((await cycle(4)).map(([text, choice]) => [text.substring(0, 3), choice])).toEqual([
            ['>--', 1], ['>0.', 2], [`>${LABEL_DTK}`, 3], ['>  ', 0],
        ]);
        expect(unit.errors).toEqual([]);
    });

    it('a row 3 on the DTK shows the groundspeed when OBS mode comes, and the setting nav4Row3 with it; Leg mode leaves it there', async () => {
        const {unit, props} = await nav4({row3: 3});
        await activeAt(unit, props, 0, 5);
        expect(row3(unit)).toBe(`>${LABEL_DTK}000`);
        await obsPressed(unit);
        expect(row3(unit)).toBe('>  0kt');
        expect(props.userSettings.getSetting('nav4Row3').get()).toBe(0);
        await obsPressed(unit);
        expect(props.modeController.isObsModeActive()).toBe(false);
        expect(row3(unit)).toBe('>  0kt');
        expect(props.userSettings.getSetting('nav4Row3').get()).toBe(0);
    });

    it('a NAV 4 built in OBS mode with row 3 on the DTK shows the groundspeed (OBS pressed on NAV 3)', async () => {
        const {unit, props} = await nav4({row3: 3});
        await activeAt(unit, props, 0, 5);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav3Page);
        await obsPressed(unit);
        expect(props.userSettings.getSetting('nav4Row3').get()).toBe(3);
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks(2 * CALC_TICK);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav4Page);
        expect(row3(unit)).toBe('>  0kt');
        expect(props.userSettings.getSetting('nav4Row3').get()).toBe(0);
        expect(unit.errors).toEqual([]);
    });

    it('CRSR lands on the course, then the outer knob goes to row 3, Menu? and the range, and stops at both ends (section 3)', async () => {
        const {unit, props} = await nav4();
        await activeAt(unit, props, 0, 5);
        await obsPressed(unit);
        // OBS put the cursor on the course; CRSR turns it off, and on again on the course
        unit.panel.crsr();
        await unit.ticks();
        expect(mainPage(unit).getPage().cursorController.cursorActive).toBe(false);
        unit.panel.crsr();
        let read = await looks(unit);
        expect(read.text[2].substring(3, 6)).toBe('000');
        const stops = () => [read.lit[2].substring(3, 6), read.lit[3].substring(0, 6), read.litMap[2], read.litMap[3]];
        const onCourse = ['UUU', '......', shiftedMask(''), shiftedMask('')];
        expect(stops()).toEqual(onCourse);
        // Counterclockwise from the course the cursor stops
        unit.panel.outer(-1);
        read = await looks(unit);
        expect(stops()).toEqual(onCourse);
        unit.panel.outer(1);
        read = await looks(unit);
        expect(stops()).toEqual(['...', '.UUUUU', shiftedMask(''), shiftedMask('')]);
        unit.panel.outer(1);
        read = await looks(unit);
        expect(stops()).toEqual(['...', '......', shiftedMask('UUUUU'), shiftedMask('')]);
        for (let i = 0; i < 2; i++) {
            unit.panel.outer(1);
            read = await looks(unit);
            expect(stops()).toEqual(['...', '......', shiftedMask(''), shiftedMask('UUUU')]);
        }
        expect(unit.errors).toEqual([]);
    });
});

/** Status row 3's dark tick with the DTK flashing: its three digits, cells 3 to 5; the marker and the narrow DTK lit */
const ROW3_DTK_DARK = '...BBB';
const ROW3_NOTHING_DARK = '......';

/** The course on the indicator, read: the GPS displayed, and two calculation ticks */
async function readCourse(unit: HeadlessUnit, course: number): Promise<void> {
    const sim = coreSimEnv().sim;
    sim.set('GPS DRIVES NAV1', 'bool', true);
    sim.set('NAV OBS:1', 'degrees', ((course % 360) + 360) % 360);
    await unit.ticks(2 * CALC_TICK);
}

describe("NAV 4, row 3's flashing DTK (5-12; design of session 13, section 11)", () => {
    afterEach(() => {
        coreSimEnv().sim.set('GPS DRIVES NAV1', 'bool', false);
    });

    it('its digits flash while the read course is more than 10 degrees off the DTK, on either side, not at 10', async () => {
        const {unit, props} = await nav4({row3: 3});
        await activeAt(unit, props, 180, 5);
        // The DTK as the engine holds it, unrounded, so that the read course is set off it by exact amounts
        const dtk = props.modeController.getDtkOrObsMagnetic()!;
        expect(row3(unit)).toBe(`>${LABEL_DTK}180`);
        const darkAt = async (offset: number): Promise<string> => {
            await readCourse(unit, dtk + offset);
            const read = await looks(unit);
            expect(read.text[3].substring(0, 6)).toBe(`>${LABEL_DTK}180`);
            expect(read.lit[3].substring(0, 6)).toBe(ROW3_NOTHING_DARK);
            return read.dark[3].substring(0, 6);
        };
        expect(await darkAt(10.5)).toBe(ROW3_DTK_DARK);
        expect(await darkAt(-10.5)).toBe(ROW3_DTK_DARK);
        expect(await darkAt(10)).toBe(ROW3_NOTHING_DARK);
        expect(await darkAt(-10)).toBe(ROW3_NOTHING_DARK);
        expect(await darkAt(3)).toBe(ROW3_NOTHING_DARK);
    });

    it('with the cursor on row 3 the field keeps the look of a data field: the underline lit on the dark tick', async () => {
        const {unit, props} = await nav4({row3: 3});
        await activeAt(unit, props, 180, 5);
        const dtk = props.modeController.getDtkOrObsMagnetic()!;
        await readCourse(unit, dtk + 90);
        // CRSR on the range, counterclockwise past Menu? to row 3
        unit.panel.crsr();
        unit.panel.outer(-2);
        const read = await looks(unit);
        expect(read.text[3].substring(0, 6)).toBe(`>${LABEL_DTK}180`);
        expect(read.lit[3].substring(0, 6)).toBe('.UUUUU');
        expect(read.dark[3].substring(0, 6)).toBe('.uuuuu');
    });

    it('does not flash while the course is not read, nor on another choice of row 3', async () => {
        const {unit, props} = await nav4({row3: 3});
        await activeAt(unit, props, 180, 5);
        const dtk = props.modeController.getDtkOrObsMagnetic()!;
        await readCourse(unit, dtk + 90);
        expect((await looks(unit)).dark[3].substring(0, 6)).toBe(ROW3_DTK_DARK);
        // The groundspeed, the course still off
        unit.panel.crsr();
        unit.panel.outer(-2);
        unit.panel.clr();
        unit.panel.crsr();
        await unit.ticks();
        expect(row3(unit)).toBe('>  0kt');
        expect((await looks(unit)).dark[3].substring(0, 6)).toBe(ROW3_NOTHING_DARK);
        // Back on the DTK, the course no longer read
        for (let i = 0; i < 3; i++) {
            unit.panel.crsr();
            unit.panel.outer(-2);
            unit.panel.clr();
            unit.panel.crsr();
        }
        coreSimEnv().sim.set('GPS DRIVES NAV1', 'bool', false);
        await unit.ticks(2 * CALC_TICK);
        expect(row3(unit)).toBe(`>${LABEL_DTK}180`);
        expect((await looks(unit)).dark[3].substring(0, 6)).toBe(ROW3_NOTHING_DARK);
    });
});

describe('NAV 4: the text darkens the map under it (the KLN 89 trainer, 2026-12-08, F4, dumps FD7 to FD9)', () => {
    /** A Direct To whose line runs along the map's row, from column 0 to a target on column 100 */
    async function lineOnRow(unit: HeadlessUnit, props: PageProps, row: number): Promise<void> {
        directTo(props, mapPixelPoint(0, row), waypointAt('ROW', mapPixelPoint(100, row)));
        await unit.ticks(2 * CALC_TICK);
    }

    /** The map's row from column 0 to 97, which the line crosses: the cells up to `dark` dark, the rest lit */
    function expectRow(row: number, dark: number): void {
        expect(mapRows()[row].substring(0, 98)).toBe('.'.repeat(dark) + '#'.repeat(98 - dark));
    }

    it('the range: with the cursor off the cells of its text, with the cursor on it cells 7 to 10; the open menu cells 7 to 13', async () => {
        const {unit, props} = await nav4();
        await lineOnRow(unit, props, 35);
        // `10`: cells 7 and 8, map columns 0 to 13 (fu-erase-off)
        expectRow(35, 14);

        unit.panel.crsr();
        await unit.ticks(2 * CALC_TICK);
        // fu-erase-on: cells 7 to 10
        expectRow(35, 28);

        // Also in the dark phase of the flash: the map computed in the dark tick. Find the dark tick's phase, then make
        // the map compute in it by an input that changes the map (the range there and back)
        const redraw = vi.spyOn(Nav4Map.prototype, 'redraw');
        const isDark = () => /u/.test(unit.screen.mapMask()[3]);
        let darkIndex = -1;
        for (let i = 0; i < 4; i++) {
            await unit.ticks();
            if (isDark()) {
                darkIndex = i;
            }
        }
        expect(darkIndex).not.toBe(-1);
        // The next tick has the index 0 again: on to the tick before the dark one
        await unit.ticks(darkIndex);
        unit.panel.inner(1);
        unit.panel.inner(-1);
        const before = redraw.mock.calls.length;
        await unit.ticks();
        expect(isDark()).toBe(true);
        expect(redraw.mock.calls.length).toBe(before + 1);
        expectRow(35, 28);

        // The cursor on Menu? or row 3: the range off the cursor, only the cells of its text, at the next display tick.
        // CRSR twice first, so that the map has just been computed and its next own redraw is three ticks away
        unit.panel.crsr();
        unit.panel.crsr();
        await unit.ticks();
        expectRow(35, 28);
        unit.panel.outer(-1);
        await unit.ticks();
        expectRow(35, 14);
        unit.panel.outer(-1);
        await unit.ticks();
        expectRow(35, 14);
        unit.panel.outer(2);
        await unit.ticks();
        expectRow(35, 28);

        unit.panel.outer(-1);
        unit.panel.ent();
        await unit.ticks(2 * CALC_TICK);
        // fu-erase-menu: cells 7 to 13
        expectRow(35, 49);

        unit.panel.crsr();
        await unit.ticks(2 * CALC_TICK);
        expectRow(35, 14);
    });

    it('Menu?: cells 7 to 11 of shifted row 2 while it shows', async () => {
        const {unit, props} = await nav4();
        await lineOnRow(unit, props, 26);
        expectRow(26, 0);
        unit.panel.crsr();
        await unit.ticks(2 * CALC_TICK);
        expectRow(26, 35);
        unit.panel.crsr();
        await unit.ticks(2 * CALC_TICK);
        expectRow(26, 0);
    });
});

describe('NAV 4: over a power cycle (the KLN 89 trainer, 2026-12-08, section 12; Review Focus 4)', () => {
    it('keeps the range, the orientation, VOR, APT and row 3; SUA, the declutter and the menu start anew', async () => {
        const {unit, props} = await nav4({range: 25});
        const settings = props.userSettings;
        const memory = props.memory.nav4;
        unit.panel.clr(); // row 3 is not under the cursor: this declutters
        unit.panel.crsr();
        unit.panel.outer(-2);
        unit.panel.clr(); // row 3: ETE
        unit.panel.outer(1);
        unit.panel.ent(); // the menu
        unit.panel.inner(1); // SUA on
        unit.panel.outer(1);
        unit.panel.inner(1); // VOR on
        unit.panel.outer(1);
        unit.panel.inner(1); // APT on
        unit.panel.outer(1);
        unit.panel.inner(1); // DTK up
        await unit.ticks();
        // Opening the menu ended the declutter: on again, for the power-on to end it
        memory.declutter = true;
        expect([memory.sua, memory.menuOpen]).toEqual([true, true]);

        await powerCycleToFrame(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav1Page);
        expect([memory.sua, memory.declutter, memory.menuOpen]).toEqual([false, false, false]);
        unit.panel.inner(-1);
        await unit.ticks(2 * CALC_TICK);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav4Page);
        expect(unit.screen.mapText()).toEqual([BLANK_ROW, BLANK_ROW, BLANK_ROW, shifted('25')]);
        expect(row3(unit)).toBe('>--:--');
        expect([settings.getSetting('nav4Range').get(), settings.getSetting('nav4Orientation').get(),
            settings.getSetting('nav4Vor').get(), settings.getSetting('nav4Apt').get(), settings.getSetting('nav4Row3').get()])
            .toEqual([25, 'DTK', true, true, 1]);

        unit.panel.crsr();
        unit.panel.outer(-1);
        unit.panel.ent();
        await unit.ticks();
        // DTK up with nothing active after the power-on: dashes
        expect(unit.screen.mapText()).toEqual([shifted('SUA:off'), shifted('VOR:on '), shifted('APT:on '), shifted(`---${DEGREE}`)]);
    });
});

describe('NAV 4: no keyboard mode, its row 3 field hides *CRSR* and *KYBD* (#636)', () => {
    /** The mode is off, and the sim has its input devices back */
    function expectKeyboardOff(unit: HeadlessUnit): void {
        expect(unit.core.pageManager.isKeyboardActive()).toBe(false);
        expect(document.activeElement).not.toBe(document.querySelector('input.keyboard'));
    }

    it.each(['the H event', 'the click'])('%s does nothing, with the cursor off and on', async by => {
        const {unit} = await nav4();
        const start = () => by === 'the click' ? unit.panel.clickCell(3, 2) : unit.panel.keyboard();
        start();
        await unit.ticks();
        expectKeyboardOff(unit);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);

        unit.panel.crsr();
        await unit.ticks();
        const focused = mainPage(unit).getPage().cursorController.getCurrentFocusedField();
        expect(focused).not.toBeNull();
        start();
        await unit.ticks();
        expectKeyboardOff(unit);
        expect(mainPage(unit).getPage().cursorController.getCurrentFocusedField()).toBe(focused);
        expect(row3(unit)).toBe('>  0kt');
        expect(unit.errors).toEqual([]);
    });

    it.each(['Delete', 'Enter'] as const)('ends when %s on the Direct To page returns to NAV 4, and stays off', async key => {
        const {unit} = await nav4();
        unit.panel.crsr();
        unit.panel.directTo();
        await unit.ticks();
        unit.panel.keyboard();
        await unit.ticks();
        expect(row3(unit)).toBe('*KYBD*'); // Precondition
        unit.panel.key(key);
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav4Page);
        expectKeyboardOff(unit);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(true);

        unit.panel.directTo();
        await unit.ticks();
        expect(row3(unit)).toBe('*CRSR*');
        expectKeyboardOff(unit);
        expect(unit.errors).toEqual([]);
    });

    it('ends when ALT on the ALT 2 page returns to NAV 4', async () => {
        const {unit} = await nav4();
        unit.panel.crsr();
        unit.panel.alt();
        await unit.ticks();
        unit.panel.keyboard();
        unit.panel.alt();
        await unit.ticks();
        expect(row3(unit)).toBe('*KYBD*'); // Precondition: ALT 2
        unit.panel.alt();
        await unit.ticks(2);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav4Page);
        expectKeyboardOff(unit);
    });
});

describe('NAV 4: scan (the KLN 89 trainer, 2026-12-08, section 9 and dump H; design of session 12, section 8.8)', () => {
    /** The map's waypoint by its ident */
    const wpt = (ident: string) => mapWaypoints().find(facility => facility.icaoStruct.ident === ident)!;
    /** The trainer's shape, BAE A KENW BAE with BADAN off the plan: LA twice, FS in the scan field's box */
    const PLAN = ['LA', 'LB', 'FS', 'LA'];

    /** NAV 4 with FPL 0 PLAN and a Direct To to FA off the plan */
    async function scanUnit(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const {unit, props} = await nav4();
        setFlightplan(props, 0, PLAN.map(wpt));
        await unit.ticks(CALC_TICK);
        directTo(props, MAP_HOME, wpt('FA'));
        await unit.ticks(2 * CALC_TICK);
        const active = props.memory.nav.activeWaypoint;
        expect(active.getActiveWpt()?.icaoStruct.ident).toBe('FA');
        expect(active.getActiveFplIdx()).toBe(-1);
        return {unit, props};
    }

    /** Cells 17 to 22 of shifted row 3: the scan field */
    function field(unit: HeadlessUnit): string {
        return unit.screen.mapText()[3].substring(17);
    }

    function fieldMask(unit: HeadlessUnit): string {
        return unit.screen.mapMask()[3].substring(17);
    }

    /** The ident and the plan index NAV 4 hands to the Direct To page */
    function shown(unit: HeadlessUnit): [string | null, number | null] {
        const page = mainPage(unit).getPage();
        expect(page).toBeInstanceOf(Nav4Page);
        return [page.shownWaypoint()?.icaoStruct.ident ?? null, page.shownFplIdx()];
    }

    /** The map's rows with the scan field's box, map columns 70 to 111 of dot rows 31 to 39, blanked */
    function outsideBox(rows: string[]): string[] {
        return rows.map((row, y) => y < 31 ? row : row.substring(0, 70) + ' '.repeat(42));
    }

    it('the pull shows the active waypoint', async () => {
        const {unit} = await scanUnit();
        const before = mapRows();
        // Not a no-op: FS's square lies in the box
        expect(part(before, 95, 35, 97, 37)).toEqual(['###', '###', '###']);
        expect(field(unit)).toBe('      ');

        unit.panel.pullScan();
        await unit.ticks();
        // The trainer's BADAN: the ident from cell 17, underlined over cells 17 to 22; the range stays
        expect(unit.screen.mapText()[3]).toBe(shifted('10        FA    '));
        expect(fieldMask(unit)).toBe('UUUUUU');
        expect(shown(unit)).toEqual(['FA', null]);
        // The map does not change but for the field's box, which is dark
        const pulled = mapRows();
        expect(part(pulled, 70, 31, 111, 39)).toEqual(Array(9).fill('.'.repeat(42)));
        expect(outsideBox(pulled)).toEqual(outsideBox(before));
        // The ident flashes, its characters dark on the dark tick, the underline lit (the maintainer in the trainer,
        // 2026-12-09)
        const read = await looks(unit);
        expect(read.map[3].substring(17)).toBe('FA    ');
        expect(read.litMap[3].substring(17)).toBe('UUUUUU');
        expect(read.darkMap[3].substring(17)).toBe('uuuuuu');

        // Pushed in: the field goes and the map comes back in its box
        unit.panel.pushScan();
        await unit.ticks();
        expect(unit.screen.mapText()[3]).toBe(shifted('10'));
        expect(fieldMask(unit)).toBe('......');
        expect(mapRows()).toEqual(before);
        // Every pull starts on the active waypoint
        unit.panel.pullScan();
        unit.panel.inner(2);
        unit.panel.pushScan();
        unit.panel.pullScan();
        await unit.ticks();
        expect(field(unit)).toBe('FA    ');
        expect(unit.errors).toEqual([]);
    });

    it('the knob scans FPL 0 and wraps through the Direct To target', async () => {
        const {unit} = await scanUnit();
        unit.panel.pullScan();
        await unit.ticks();
        // Clockwise as the trainer: BADAN BAE A KENW BAE BADAN BAE
        const clockwise: [string, number | null][] = [['LA', 0], ['LB', 1], ['FS', 2], ['LA', 3], ['FA', null], ['LA', 0]];
        for (const [ident, idx] of clockwise) {
            unit.panel.inner(1);
            await unit.ticks();
            expect(field(unit)).toBe(ident.padEnd(6));
            expect(shown(unit)).toEqual([ident, idx]);
        }
        // Counterclockwise the same steps backwards (a call of the design: the trainer turned clockwise)
        const counterclockwise: [string, number | null][] = [['FA', null], ['LA', 3], ['FS', 2], ['LB', 1], ['LA', 0], ['FA', null]];
        for (const [ident, idx] of counterclockwise) {
            unit.panel.inner(-1);
            await unit.ticks();
            expect(field(unit)).toBe(ident.padEnd(6));
            expect(shown(unit)).toEqual([ident, idx]);
        }
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav4Page);
        expect(unit.errors).toEqual([]);
    });

    it('the knob wraps from the last waypoint to the first without a Direct To target off the plan (a call of the design, 8.8)', async () => {
        const {unit, props} = await nav4();
        setFlightplan(props, 0, PLAN.map(wpt));
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(MAP_HOME), 1);
        await unit.ticks(2 * CALC_TICK);
        unit.panel.pullScan();
        await unit.ticks();
        expect(shown(unit)).toEqual(['LB', 1]);
        unit.panel.inner(3);
        await unit.ticks();
        expect(field(unit)).toBe('LA    ');
        expect(shown(unit)).toEqual(['LA', 0]);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(shown(unit)).toEqual(['LA', 3]);
        // The knob pushed in: NAV 4 names no waypoint, and D-> offers the active one by its own rule (#653)
        unit.panel.pushScan();
        await unit.ticks();
        expect(shown(unit)).toEqual([null, null]);
        unit.panel.directTo();
        await unit.ticks();
        expect(pageRows(unit)[2]).toBe('    LB          ');
    });

    it('D-> takes the scanned copy of FPL 0 (#493)', async () => {
        const {unit, props} = await scanUnit();
        unit.panel.pullScan();
        // The second LA, waypoint 4
        unit.panel.inner(4);
        await unit.ticks();
        expect(shown(unit)).toEqual(['LA', 3]);
        unit.panel.directTo();
        await unit.ticks();
        expect(pageRows(unit)[2]).toBe('    LA          ');
        unit.panel.ent();
        await unit.ticks();
        const active = props.memory.nav.activeWaypoint;
        expect(active.getActiveFplIdx()).toBe(3);
        expect(active.isDctNavigation()).toBe(true);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav4Page);
        expect(unit.errors).toEqual([]);
    });

    // The KLN 89 trainer, 2026-12-31, two runs
    it('CRSR does nothing while the knob is pulled, and turns the cursor on once it is pushed in (#731)', async () => {
        const {unit, props} = await scanUnit();
        const range = props.userSettings.getSetting('nav4Range').get();
        unit.panel.pullScan();
        unit.panel.crsr();
        await unit.ticks();
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        unit.panel.inner(1);
        await unit.ticks();
        expect(field(unit)).toBe('LA    ');
        expect(props.userSettings.getSetting('nav4Range').get()).toBe(range);

        unit.panel.pushScan();
        unit.panel.crsr();
        await unit.ticks();
        expect(mainPage(unit).getPage().isCursorActive()).toBe(true);
        expect(field(unit)).toBe('      ');
        expect(unit.errors).toEqual([]);
    });

    // The trainer, that day: `230` in the mode field without its underline, and CRSR does not put the cursor there either
    it('OBS lays the course without a cursor on it while the knob is pulled (#731)', async () => {
        const {unit, props} = await scanUnit();
        unit.panel.pullScan();
        unit.panel.obs();
        await unit.ticks(2 * CALC_TICK);
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        unit.panel.pushScan();
        unit.panel.obs();
        await unit.ticks();
        unit.panel.obs();
        await unit.ticks(2 * CALC_TICK);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(true);
    });

    // The pull answers the power-off prompt over the message page and is told to no page (#711); the click that follows closes
    // the message page and must scan, not turn the range the cursor was on
    it('scans with the first click after a pull it was not told of, under the message page (#721)', async () => {
        const {unit, props} = await scanUnit();
        const range = props.userSettings.getSetting('nav4Range').get();
        unit.panel.crsr();
        unit.panel.msg();
        await unit.ticks();
        props.hardware.setScanPulled(true);
        mainPage(unit).onInteractionEvent(EVT_SCAN_RIGHT);
        await unit.ticks();
        expect(mainPage(unit).getOverlayPage()).toBe(null);
        expect(field(unit)).toBe('LA    ');
        expect(props.userSettings.getSetting('nav4Range').get()).toBe(range);
    });

    // A knob event that answers the power-off prompt over the message page is told to no page (#711)
    it('follows a knob whose pull and push it was not told of in its display tick', async () => {
        const {unit, props} = await scanUnit();
        unit.panel.crsr();
        await unit.ticks();
        props.hardware.setScanPulled(true);
        await unit.ticks();
        expect(field(unit)).toBe('FA    ');
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        props.hardware.setScanPulled(false);
        await unit.ticks();
        expect(field(unit)).toBe('      ');
        expect(unit.errors).toEqual([]);
    });

    it('after the Direct To page closes the field is back on the active waypoint', async () => {
        const {unit} = await scanUnit();
        unit.panel.pullScan();
        unit.panel.inner(2);
        await unit.ticks();
        expect(field(unit)).toBe('LB    ');
        // D->, CLR, CLR: the trainer's way back, the knob still pulled
        unit.panel.directTo();
        await unit.ticks();
        expect(pageRows(unit)[2]).toBe('    LB          ');
        unit.panel.clr();
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav4Page);
        expect(field(unit)).toBe('FA    ');
        expect((await looks(unit)).litMap[3].substring(17)).toBe('UUUUUU');
        expect(shown(unit)).toEqual(['FA', null]);

        // The pulled knob that closes the Direct To page with its cursor off steps NAV 4's field from the active
        // waypoint, which NAV 4 shows again (a call: the trainer closed the page by CLR)
        unit.panel.inner(2);
        unit.panel.directTo();
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav4Page);
        expect(field(unit)).toBe('LA    ');
        expect(shown(unit)).toEqual(['LA', 0]);
        expect(unit.errors).toEqual([]);
    });

    it('the pull closes the menu', async () => {
        const {unit, props} = await scanUnit();
        unit.panel.crsr();
        unit.panel.outer(-1);
        unit.panel.ent();
        await unit.ticks();
        expect(unit.screen.mapText()[0]).toBe(shifted('SUA:off'));

        unit.panel.pullScan();
        await unit.ticks();
        expect(props.memory.nav4.menuOpen).toBe(false);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(unit.screen.mapText()).toEqual([BLANK_ROW, BLANK_ROW, BLANK_ROW, shifted('10        FA    ')]);
        // The knob scans: the cursor is off
        unit.panel.inner(1);
        await unit.ticks();
        expect(field(unit)).toBe('LA    ');

        // With the cursor on and the menu closed the pull turns the cursor off too (design 8.8)
        unit.panel.pushScan();
        unit.panel.crsr();
        await unit.ticks();
        expect(mainPage(unit).getPage().isCursorActive()).toBe(true);
        unit.panel.pullScan();
        await unit.ticks();
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(unit.screen.mapText()[2]).toBe(BLANK_ROW);
        expect(field(unit)).toBe('FA    ');
        expect(unit.errors).toEqual([]);
    });

    it('the scan survives an edit of FPL 0 (Review Focus 3: the field falls back to the active waypoint, never a stale index; a call of the design)', async () => {
        const {unit, props} = await scanUnit();
        const active = props.memory.nav.activeWaypoint;
        unit.panel.pullScan();
        // FS, waypoint 3
        unit.panel.inner(3);
        await unit.ticks();
        expect(shown(unit)).toEqual(['FS', 2]);

        // FS deleted: index 2 now holds LA, which the field never scanned there. At once, before a display tick
        setFlightplan(props, 0, ['LA', 'LB', 'LA'].map(wpt));
        expect(shown(unit)).toEqual(['FA', null]);
        await unit.ticks(CALC_TICK);
        expect(active.getActiveWpt()?.icaoStruct.ident).toBe('FA');
        expect(field(unit)).toBe('FA    ');

        // The second LA, index 2, then the plan shortened under it: the index is gone
        unit.panel.inner(-1);
        await unit.ticks();
        expect(shown(unit)).toEqual(['LA', 2]);
        setFlightplan(props, 0, ['LA', 'LB'].map(wpt));
        expect(shown(unit)).toEqual(['FA', null]);
        await unit.ticks();
        expect(field(unit)).toBe('FA    ');

        // The plan emptied and the Direct To cancelled: nothing active, the field blank but underlined, and no default
        unit.panel.inner(1);
        await unit.ticks();
        expect(shown(unit)).toEqual(['LA', 0]);
        setFlightplan(props, 0, []);
        active.cancelDirectTo();
        await unit.ticks(CALC_TICK);
        expect(active.getActiveWpt()).toBe(null);
        expect(field(unit)).toBe('      ');
        expect(fieldMask(unit)).toBe('UUUUUU');
        expect(shown(unit)).toEqual([null, null]);
        // The knob finds nothing to scan
        unit.panel.inner(1);
        await unit.ticks();
        expect(field(unit)).toBe('      ');
        unit.panel.directTo();
        await unit.ticks();
        expect(pageRows(unit)[2]).toBe('    _____       ');
        // Something active again: the blank field shows it (a call, as on the ACT pages)
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav4Page);
        directTo(props, MAP_HOME, wpt('FA'));
        expect(shown(unit)).toEqual(['FA', null]);
        await unit.ticks();
        expect(field(unit)).toBe('FA    ');
        // A Direct To to another waypoint off the plan: FA is no longer a step, the field falls back to EB
        directTo(props, MAP_HOME, wpt('EB'));
        expect(shown(unit)).toEqual(['EB', null]);
        await unit.ticks();
        expect(field(unit)).toBe('EB    ');
        expect(unit.errors).toEqual([]);
    });

    it('the off-plan target that becomes a plan waypoint takes its plan index (a call of the design, 8.8)', async () => {
        const {unit, props} = await nav4();
        const active = props.memory.nav.activeWaypoint;
        setFlightplan(props, 0, ['LA', 'LB'].map(wpt));
        await unit.ticks(CALC_TICK);
        directTo(props, MAP_HOME, wpt('FA'));
        await unit.ticks(CALC_TICK);
        unit.panel.pullScan();
        await unit.ticks();
        expect(shown(unit)).toEqual(['FA', null]);
        // FA put into FPL 0 and the Direct To flown to that copy: the field's waypoint is no longer the off-plan target
        setFlightplan(props, 0, ['LA', 'FA', 'LB'].map(wpt));
        active.directToFlightplanIndex(temporary(MAP_HOME), 1);
        expect(active.getActiveFplIdx()).toBe(1);
        expect(shown(unit)).toEqual(['FA', 1]);
        // The next step is the plan's next waypoint, not the first
        unit.panel.inner(1);
        await unit.ticks();
        expect(shown(unit)).toEqual(['LB', 2]);
        expect(unit.errors).toEqual([]);
    });

    it('a blank field steps into FPL 0 from either end (a call of the design, 8.8)', async () => {
        const {unit, props} = await nav4();
        const active = props.memory.nav.activeWaypoint;
        // Reachable: FPL 0 of one waypoint has no leg, so nothing is active; both ends are that waypoint
        setFlightplan(props, 0, [wpt('LA')]);
        await unit.ticks(2 * CALC_TICK);
        expect(active.getActiveWpt()).toBe(null);
        unit.panel.pullScan();
        await unit.ticks();
        expect(field(unit)).toBe('      ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(shown(unit)).toEqual(['LA', 0]);
        unit.panel.pushScan();
        unit.panel.pullScan();
        unit.panel.inner(-1);
        await unit.ticks();
        expect(shown(unit)).toEqual(['LA', 0]);

        // With more waypoints the engine activates the nearest leg after every edit (#551), and a cancel returns to a leg,
        // so nothing active beside a plan of two or more is built here: the active waypoint stubbed away
        unit.panel.pushScan();
        setFlightplan(props, 0, PLAN.map(wpt));
        await unit.ticks(CALC_TICK);
        expect(active.getActiveWpt()).not.toBe(null);
        vi.spyOn(active, 'getActiveWpt').mockReturnValue(null);
        vi.spyOn(active, 'getActiveFplIdx').mockReturnValue(-1);
        unit.panel.pullScan();
        expect(shown(unit)).toEqual([null, null]);
        unit.panel.inner(1);
        expect(shown(unit)).toEqual(['LA', 0]);
        unit.panel.pushScan();
        unit.panel.pullScan();
        expect(shown(unit)).toEqual([null, null]);
        unit.panel.inner(-1);
        expect(shown(unit)).toEqual(['LA', 3]);
    });

    it('the knob pulled or pushed on the message page shows or removes the field (#721)', async () => {
        const {unit, props} = await scanUnit();
        // Pulled on the message page: it closes, and NAV 4 shows the field
        unit.panel.msg();
        await unit.ticks();
        expect(mainPage(unit).getOverlayPage()).not.toBe(null);
        unit.panel.pullScan();
        await unit.ticks();
        for (let i = 0; i < 5 && mainPage(unit).getOverlayPage() !== null; i++) {
            unit.panel.msg();
            await unit.ticks();
        }
        expect(mainPage(unit).getOverlayPage()).toBe(null);
        await unit.ticks();
        expect(field(unit)).toBe('FA    ');
        expect(part(mapRows(), 70, 31, 111, 39)).toEqual(Array(9).fill('.'.repeat(42)));
        // And pushed in there: the field goes
        unit.panel.msg();
        await unit.ticks();
        unit.panel.pushScan();
        for (let i = 0; i < 5 && mainPage(unit).getOverlayPage() !== null; i++) {
            unit.panel.msg();
            await unit.ticks();
        }
        await unit.ticks();
        expect(field(unit)).toBe('      ');
        expect(fieldMask(unit)).toBe('......');
        expect(unit.errors).toEqual([]);
    });
});

/** A panel.xml with the air data computer and, when asked, the heading input */
function headingPanel(heading: boolean): string {
    return '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><Airdata><IsInterfaced>true</IsInterfaced></Airdata>'
        + (heading ? '<HeadingInput>true</HeadingInput>' : '') + '</Input></Instrument></PlaneHTMLConfig>';
}

/** The menu open with the cursor on SUA; the outer knob steps to the orientation */
async function openMenu(unit: HeadlessUnit): Promise<void> {
    unit.panel.crsr();
    unit.panel.outer(-1);
    unit.panel.ent();
    await unit.ticks();
}

async function toOrientation(unit: HeadlessUnit): Promise<void> {
    for (let i = 0; i < 3; i++) {
        unit.panel.outer(1);
    }
    await unit.ticks();
}

describe("NAV 4's orientation menu with a heading input (design of session 16, section 14)", () => {
    it('the inner knob steps N, DTK, TK, HDG and back to N while a heading is provided (3-43: HDG offered with a heading; the order and the item text are calls of design 14)', async () => {
        const {unit, props} = await nav4({panelXml: headingPanel(true)});
        coreSimEnv().sim.set('PLANE HEADING DEGREES GYRO', 'degrees', 90);
        await unit.ticks(4);
        expect(props.indicator.isHeadingAvailable()).toBe(true);
        await openMenu(unit);
        await toOrientation(unit);
        const seen: string[] = [];
        for (let i = 0; i < 4; i++) {
            unit.panel.inner(1);
            await unit.ticks();
            seen.push(props.userSettings.getSetting('nav4Orientation').get());
        }
        expect(seen).toEqual(['DTK', 'TK', 'HDG', 'N']);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(props.userSettings.getSetting('nav4Orientation').get()).toBe('HDG');
        expect(unit.screen.mapText()[3]).toBe(shifted(`HDG${UP}`));
    });

    it('the inner knob skips HDG without a heading input (3-43: offered only with a heading)', async () => {
        const {unit, props} = await nav4({panelXml: headingPanel(false)});
        expect(props.indicator.isHeadingAvailable()).toBe(false);
        await openMenu(unit);
        await toOrientation(unit);
        const seen: string[] = [];
        for (let i = 0; i < 3; i++) {
            unit.panel.inner(1);
            await unit.ticks();
            seen.push(props.userSettings.getSetting('nav4Orientation').get());
        }
        expect(seen).toEqual(['DTK', 'TK', 'N']);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(props.userSettings.getSetting('nav4Orientation').get()).toBe('TK');
    });

    it('the item shows the heading, magnetic, with the degree sign while the cursor is elsewhere (3-43)', async () => {
        coreSimEnv().magvar = () => 5;
        const {unit, props} = await nav4({panelXml: headingPanel(true)});
        coreSimEnv().sim.set('PLANE HEADING DEGREES GYRO', 'degrees', 87);
        await unit.ticks(4);
        props.userSettings.getSetting('nav4Orientation').set('HDG');
        await openMenu(unit);
        expect(unit.screen.mapText()[3]).toBe(shifted(`087${DEGREE}`));
        await toOrientation(unit);
        expect(unit.screen.mapText()[3]).toBe(shifted(`HDG${UP}`));
    });

    it('a HDG the lost heading no longer backs steps to N clockwise and back to TK counterclockwise (a call of design 14)', async () => {
        const {unit, props} = await nav4({panelXml: headingPanel(true)});
        const sim = coreSimEnv().sim;
        sim.set('PLANE HEADING DEGREES GYRO', 'degrees', 87);
        await unit.ticks(4);
        sim.set('L:KLN90B_HeadingInput', 'bool', false);
        await unit.advance(100);
        await unit.ticks(2 * CALC_TICK);
        expect(props.indicator.isHeadingAvailable()).toBe(false);
        const setting = props.userSettings.getSetting('nav4Orientation');
        setting.set('HDG');
        await openMenu(unit);
        await toOrientation(unit);
        unit.panel.inner(1);
        await unit.ticks();
        expect(setting.get()).toBe('N');
        setting.set('HDG');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(setting.get()).toBe('TK');
    });

    it('AUTO is computed again at rest when the heading is lost, as north up, and when it returns (calls)', async () => {
        const {unit, props} = await nav4({range: 0, panelXml: headingPanel(true)});
        const sim = coreSimEnv().sim;
        // EB 10 NM due east: east up it stands 10 NM straight up, so 12; 5 as north up while the heading is lost
        directTo(props, MAP_HOME, mapWaypoints().find(facility => facility.icaoStruct.ident === 'EB')!);
        sim.set('PLANE HEADING DEGREES GYRO', 'degrees', 90);
        await unit.ticks(4);
        props.userSettings.getSetting('nav4Orientation').set('HDG');
        await unit.ticks(2 * CALC_TICK);
        expect(props.memory.nav4.autoRangeNm).toBe(12);
        sim.set('L:KLN90B_HeadingInput', 'bool', false);
        await unit.advance(100);
        await unit.ticks(2 * CALC_TICK);
        expect(props.indicator.isHeadingAvailable()).toBe(false);
        expect(props.memory.nav4.autoRangeNm).toBe(5);
        sim.set('L:KLN90B_HeadingInput', 'bool', true);
        await unit.advance(100);
        await unit.ticks(2 * CALC_TICK);
        expect(props.indicator.isHeadingAvailable()).toBe(true);
        expect(props.memory.nav4.autoRangeNm).toBe(12);
    });

    it('a lost heading with HDG chosen: the setting stays, the item shows dashes (a call of design 14)', async () => {
        const {unit, props} = await nav4({panelXml: headingPanel(true)});
        const sim = coreSimEnv().sim;
        sim.set('PLANE HEADING DEGREES GYRO', 'degrees', 87);
        await unit.ticks(4);
        props.userSettings.getSetting('nav4Orientation').set('HDG');
        sim.set('L:KLN90B_HeadingInput', 'bool', false);
        await unit.advance(100);
        await unit.ticks(2 * CALC_TICK);
        expect(props.indicator.isHeadingAvailable()).toBe(false);
        expect(props.userSettings.getSetting('nav4Orientation').get()).toBe('HDG');
        await openMenu(unit);
        expect(unit.screen.mapText()[3]).toBe(shifted(`---${DEGREE}`));
        expect(unit.errors).toEqual([]);
    });
});

describe('NAV 4: MOVE? on the arc entry in the scan field (KLN 89 5-24, 5-25; the trainer, 2026-12-11; design of session 19b, 6.2)', () => {
    afterEach(() => {
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 0);
    });

    /** 30 NM out on the 20 radial of AUW, where the load makes the entry D020Ui, and the 340 radial it moves from */
    const radial20 = () => destination(at(approachWorld().auw), 20, 45);
    const radial340 = () => destination(at(approachWorld().auw), 340, 45);
    const LOADED = 'D020Ui';

    /**
     * KAUW VOR/D 12 via D104U in FPL 0, the Direct To KLO off the plan, the aircraft 0.5 NM on at 120 knots from the 340
     * radial toward the VOR (or away), NAV 4 shown with the knob pulled on the arc entry
     */
    async function scanUnit(toward: boolean = true) {
        const world = approachWorld();
        const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities, ...mapWaypoints()], position: radial20()});
        await setApproach(props, world.kauw, 'VOR/D 12', 'D104U');
        await unit.ticks(CALC_TICK);
        directTo(props, radial20(), mapWaypoints()[0]);
        await unit.ticks(CALC_TICK);
        const start = radial340();
        moveAircraft(start.lat, start.lon);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
        await unit.ticks(CALC_TICK);
        const bearing = fromTo(start, at(world.auw), SIM_EARTH_NM).bearing;
        const next = destination(start, toward ? bearing : bearing + 180, 0.5);
        moveAircraft(next.lat, next.lon);
        await unit.ticks(CALC_TICK);
        props.userSettings.getSetting('nav4Range').set(10);
        await showPage(unit, 'NAV', 4);
        unit.panel.pullScan();
        await unit.ticks();
        await scanTo(unit, 0);
        props.messageHandler.clear();
        await unit.ticks();
        return {unit, props, world};
    }

    /** Steps the pulled knob until the field shows the plan's waypoint of the index */
    async function scanTo(unit: HeadlessUnit, idx: number): Promise<void> {
        const page = mainPage(unit).getPage() as Nav4Page;
        for (let i = 0; i < 12 && page.shownFplIdx() !== idx; i++) {
            unit.panel.inner(1);
            await unit.ticks();
        }
        expect(page.shownFplIdx()).toBe(idx);
    }

    const field = (unit: HeadlessUnit) => unit.screen.mapText()[3].substring(17);
    const shapes = (props: PageProps) => props.memory.flightplans[0].getLegs().map(leg => leg.wpt.icaoStruct.ident);

    it('shows the arc entry with its suffix in the scan field', async () => {
        const {unit, props} = await scanUnit();
        expect(props.memory.flightplans[0].getLegs()[0].arcData).toBeDefined();
        expect(field(unit)).toBe(LOADED);
        expect(unit.screen.mapMask()[3].substring(17)).toBe('UUUUUU');
        expect(unit.errors).toEqual([]);
    });

    it('asks  MOVE? on CLR while moving: the text flashes, the underline stays lit, the Ent prompt shows', async () => {
        const {unit, props} = await scanUnit();
        const before = shapes(props);
        unit.panel.clr();
        const read = await looks(unit);
        expect(read.map[3].substring(17)).toBe(' MOVE?');
        expect(read.litMap[3].substring(17)).toBe('UUUUUU');
        expect(read.darkMap[3].substring(17)).toBe('uuuuuu');
        expect(read.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        expect(shapes(props)).toEqual(before);
        expect(props.memory.nav4.declutter).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it('moves the entry on ENT: the field shows the new ident with its suffix', async () => {
        const {unit, props, world} = await scanUnit();
        const entry = props.memory.flightplans[0].getLegs()[0];
        unit.panel.clr();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        const radial = fromTo(at(world.auw), radial340(), SIM_EARTH_NM).bearing;
        const expected = `D${String(Math.round(radial)).padStart(3, '0')}Ui`;
        expect(expected).toBe('D340Ui');
        expect(field(unit)).toBe(expected);
        expect(props.memory.flightplans[0].getLegs()[0]).toBe(entry);
        expect(entry.wpt.icaoStruct.ident + 'i').toBe(expected);
        expect(unit.screen.text()[2].substring(0, 2)).not.toBe(ENT_PROMPT);
        expect(unit.errors).toEqual([]);
    });

    it('answers No / Intcpt on ENT when the track misses the arc, and the question ends', async () => {
        const {unit, props} = await scanUnit(false);
        const before = shapes(props);
        unit.panel.clr();
        await unit.ticks();
        expect(field(unit)).toBe(' MOVE?');
        unit.panel.ent();
        await unit.ticks();
        expect(scratchpad(unit)).toEqual(['  No  ', 'Intcpt']);
        expect(field(unit)).toBe(LOADED);
        expect(shapes(props)).toEqual(before);
        expect(unit.screen.text()[2].substring(0, 2)).not.toBe(ENT_PROMPT);
    });

    it('answers No / Intcpt at once without a track, and asks nothing', async () => {
        const {unit, props} = await scanUnit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 0);
        await unit.ticks(CALC_TICK);
        props.messageHandler.clear();
        const before = shapes(props);
        unit.panel.clr();
        await unit.ticks();
        expect(scratchpad(unit)).toEqual(['  No  ', 'Intcpt']);
        expect(field(unit)).toBe(LOADED);
        expect(unit.screen.text()[2].substring(0, 2)).not.toBe(ENT_PROMPT);
        unit.panel.ent();
        await unit.ticks();
        expect(shapes(props)).toEqual(before);
        expect(field(unit)).toBe(LOADED);
    });

    it('withdraws it on a second CLR, an inner click and the knob pushed in', async () => {
        const {unit, props} = await scanUnit();
        const before = shapes(props);
        // A second CLR
        unit.panel.clr();
        await unit.ticks();
        unit.panel.clr();
        await unit.ticks();
        expect(field(unit)).toBe(LOADED);
        expect(unit.screen.text()[2].substring(0, 2)).not.toBe(ENT_PROMPT);
        expect(props.memory.nav4.declutter).toBe(false);
        // An inner click ends it and steps nothing
        unit.panel.clr();
        await unit.ticks();
        expect(field(unit)).toBe(' MOVE?');
        unit.panel.inner(1);
        await unit.ticks();
        expect(field(unit)).toBe(LOADED);
        expect(unit.screen.text()[2].substring(0, 2)).not.toBe(ENT_PROMPT);
        // The knob pushed in, and pulled again onto the entry
        unit.panel.clr();
        await unit.ticks();
        unit.panel.pushScan();
        await unit.ticks();
        unit.panel.pullScan();
        await unit.ticks();
        await scanTo(unit, 0);
        expect(field(unit)).toBe(LOADED);
        expect(unit.screen.text()[2].substring(0, 2)).not.toBe(ENT_PROMPT);
        unit.panel.ent();
        await unit.ticks();
        expect(field(unit)).toBe(LOADED);
        expect(shapes(props)).toEqual(before);
        expect(unit.errors).toEqual([]);
    });

    // The KLN 89 trainer, 2026-12-31, two runs (#731)
    it('CRSR leaves it: the field still asks, and CLR withdraws it', async () => {
        const {unit} = await scanUnit();
        unit.panel.clr();
        unit.panel.crsr();
        await unit.ticks();
        expect(field(unit)).toBe(' MOVE?');
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        unit.panel.clr();
        await unit.ticks();
        expect(field(unit)).toBe(LOADED);
        expect(unit.errors).toEqual([]);
    });

    it('ends it when the scanned waypoint goes', async () => {
        const {unit, props, world} = await scanUnit();
        unit.panel.clr();
        await unit.ticks();
        expect(field(unit)).toBe(' MOVE?');
        props.memory.flightplans[0].removeProcedure(KLNLegType.APP);
        await unit.ticks(CALC_TICK);
        expect(field(unit)).not.toBe(' MOVE?');
        expect(unit.screen.text()[2].substring(0, 2)).not.toBe(ENT_PROMPT);
        // A new load puts an arc entry at index 0 again: it is another leg, and nothing asks
        await setApproach(props, world.kauw, 'VOR/D 12', 'D104U');
        await unit.ticks(CALC_TICK);
        await scanTo(unit, 0);
        const loaded = props.memory.flightplans[0].getLegs()[0];
        const ident = shapes(props)[0];
        expect(loaded.arcData).toBeDefined();
        expect(field(unit)).not.toBe(' MOVE?');
        unit.panel.ent();
        await unit.ticks();
        expect(props.memory.flightplans[0].getLegs()[0]).toBe(loaded);
        expect(shapes(props)[0]).toBe(ident);
        expect(unit.errors).toEqual([]);
    });

    it('ends it when FPL 0 replaces the entry\'s leg at the same index, with no tick or field read in between', async () => {
        const {unit, props, world} = await scanUnit();
        unit.panel.clr();
        await unit.ticks();
        expect(field(unit)).toBe(' MOVE?');
        // A load of FPL 0 (an EFB route) puts another leg object with the same fix at the same index: only the identity of
        // the leg tells it from the one that was asked about; the ident does not
        const legs = props.memory.flightplans[0].getLegs();
        const old = legs[0];
        const loaded = Object.assign(Object.create(Object.getPrototypeOf(old)), old);
        legs[0] = loaded;
        expect(loaded).not.toBe(old);
        expect(loaded.arcData).toBeDefined();
        expect(shapes(props)[0]).toBe('D020U');
        await unit.ticks();
        expect(field(unit)).not.toBe(' MOVE?');
        expect(unit.screen.text()[2].substring(0, 2)).not.toBe(ENT_PROMPT);
        const ident = shapes(props)[0];
        unit.panel.ent();
        await unit.ticks();
        expect(props.memory.flightplans[0].getLegs()[0]).toBe(loaded);
        expect(shapes(props)[0]).toBe(ident);
        expect(unit.errors).toEqual([]);
    });

    it('does what it did before on CLR on CF12: the declutter toggles, nothing asks', async () => {
        const {unit, props} = await scanUnit();
        await scanTo(unit, 1);
        expect(field(unit)).toBe('CF12  ');
        expect(props.memory.nav4.declutter).toBe(false);
        unit.panel.clr();
        await unit.ticks();
        expect(props.memory.nav4.declutter).toBe(true);
        expect(field(unit)).toBe('CF12  ');
        expect(scratchpad(unit)).not.toContainEqual('Intcpt');
        expect(unit.screen.text()[2].substring(0, 2)).not.toBe(ENT_PROMPT);
    });
});

describe('NAV 4: CLR in the scan field on the fixes of a STAR\'s or a SID\'s DME arc (#509, #603; the trainer, 2026-12-15)', () => {
    afterEach(() => {
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 0);
    });

    const field = (unit: HeadlessUnit) => unit.screen.mapText()[3].substring(17);

    /**
     * FPL 0 of the arc of 20 NM from the 090 (RBELL) to the 150 radial (D150K) of BAE, RYDER and KMKE, loaded 30 NM out on
     * the 120 radial, inside the arc's radials; then half a mile toward BAE at the groundspeed, a Direct To off the plan,
     * and NAV 4 with the knob pulled on the leg `idx`
     * @param lead KEEPR in front of RBELL, so that the arc does not begin the procedure
     */
    async function scanUnit(speed: number, idx: number, o: { lead?: boolean, type?: KLNLegType.SID | KLNLegType.STAR } = {}) {
        const world = sidStarWorld();
        const start = destination(at(world.bae), 120, 30);
        const transitions = [{
            name: 'RBELL', legs: [
                ...(o.lead ? [Leg.IF(world.keepr), Leg.TF(world.rbellFix)] : [Leg.IF(world.rbellFix)]),
                Leg.AF(world.arcEndFix, world.bae as VorFacility, {radiusNm: 20, fromRadial: 90, toRadial: 150, turn: LegTurnDirection.Right}),
                Leg.TF(world.ryder),
            ],
        }];
        const type = o.type ?? KLNLegType.STAR;
        const kmke = withProcedures(world.kmke, type === KLNLegType.SID
            ? {departures: [sid('RYDER4', {transitions})]} : {arrivals: [star('RYDER4', {transitions})]});
        const {unit, props} = await poweredUnit({
            facilities: [...testDatabase(), ...world.facilities.filter(f => f !== world.kmke), kmke, ...mapWaypoints()], position: start,
        });
        setFlightplan(props, 0, [kmke]);
        const fpl = props.memory.flightplans[0];
        const legs = await sidStarLegs(props, kmke, 'RYDER4', type, null, 'RBELL');
        fpl.startBatchInsert();
        legs.forEach((leg, i) => fpl.insertLeg(i, leg));
        fpl.finishBatchInsert();
        await unit.ticks(CALC_TICK);
        directTo(props, start, mapWaypoints()[0]);
        await unit.ticks(CALC_TICK);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', speed);
        await unit.ticks(CALC_TICK);
        const next = destination(start, fromTo(start, at(world.bae), SIM_EARTH_NM).bearing, 0.5);
        moveAircraft(next.lat, next.lon);
        await unit.ticks(CALC_TICK);
        props.userSettings.getSetting('nav4Range').set(10);
        await showPage(unit, 'NAV', 4);
        unit.panel.pullScan();
        await unit.ticks();
        const page = mainPage(unit).getPage() as Nav4Page;
        for (let i = 0; i < 12 && page.shownFplIdx() !== idx; i++) {
            unit.panel.inner(1);
            await unit.ticks();
        }
        expect(page.shownFplIdx()).toBe(idx);
        props.messageHandler.clear();
        await unit.ticks();
        return {unit, props, world};
    }

    it('asks  MOVE? at 31 kt on the entry of the arc that begins the STAR, and ENT moves the entry onto the track', async () => {
        const {unit, props, world} = await scanUnit(31, 0);
        const entry = props.memory.flightplans[0].getLegs()[0];
        expect(entry.arcData).toBeDefined();
        expect(field(unit)).toBe(entry.wpt.icaoStruct.ident.padEnd(6, ' '));
        unit.panel.clr();
        await unit.ticks();
        expect(field(unit)).toBe(' MOVE?');
        expect(unit.screen.text()[2].substring(0, 2)).toBe(ENT_PROMPT);
        const old = entry.wpt;
        unit.panel.ent();
        await unit.ticks();
        expect(props.memory.flightplans[0].getLegs()[0]).toBe(entry);
        expect(entry.wpt).not.toBe(old);
        expect(fromTo(at(world.bae), at(entry.wpt), SIM_EARTH_NM).bearing).toBeCloseTo(120, 0);
        expect(field(unit)).toBe(entry.wpt.icaoStruct.ident.padEnd(6, ' '));
        expect(unit.errors).toEqual([]);
    });

    it('answers No / Intcpt at once at 30 kt, and neither asks nor declutters', async () => {
        const {unit, props} = await scanUnit(30, 0);
        const before = idents(props, 0);
        unit.panel.clr();
        await unit.ticks();
        expect(scratchpad(unit)).toEqual(['  No  ', 'Intcpt']);
        expect(field(unit)).toBe(before[0].padEnd(6, ' '));
        expect(props.memory.nav4.declutter).toBe(false);
        unit.panel.ent();
        await unit.ticks();
        expect(idents(props, 0)).toEqual(before);
    });

    it('withdraws  MOVE? on a second CLR when the aircraft has slowed down to 20 kt, without a message and without the declutter', async () => {
        const {unit, props} = await scanUnit(120, 0);
        const before = idents(props, 0);
        unit.panel.clr();
        await unit.ticks();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 20);
        await unit.ticks(2 * CALC_TICK);
        expect(field(unit)).toBe(' MOVE?'); // The question is still open
        unit.panel.clr();
        await unit.ticks();
        expect(field(unit)).toBe(before[0].padEnd(6, ' '));
        expect(scratchpad(unit)).not.toContain('Intcpt');
        expect(props.memory.nav4.declutter).toBe(false);
        unit.panel.ent();
        await unit.ticks();
        expect(idents(props, 0)).toEqual(before);
        expect(unit.errors).toEqual([]);
    });

    it.each([
        ['the start of the STAR\'s later arc', {lead: true}, 1, ['KEEPR', 'RBELL', 'D150K', 'RYDER', 'KMKE']],
        ['the start of the SID\'s arc', {type: KLNLegType.SID}, 0, ['RBELL', 'D150K', 'RYDER', 'KMKE']],
        ['the end fix of the STAR\'s arc', {}, 1, ['D118T', 'D150K', 'RYDER', 'KMKE']],
    ] as const)('declutters on CLR on %s as on any waypoint, and asks nothing', async (_name, options, idx, plan) => {
        const {unit, props} = await scanUnit(120, idx, options);
        expect(idents(props, 0)).toEqual(plan);
        unit.panel.clr();
        await unit.ticks();
        expect(props.memory.nav4.declutter).toBe(true);
        expect(field(unit)).toBe(plan[idx].padEnd(6, ' '));
        expect(scratchpad(unit)).not.toContainEqual('Intcpt');
        unit.panel.ent();
        await unit.ticks();
        expect(idents(props, 0)).toEqual(plan);
        expect(unit.errors).toEqual([]);
    });
});

describe('NAV 4: ARC and the forced DTK of a DME arc (KLN 89 5-25, 5-26; the trainer, 2026-12-11, report-session-19b.md, A4, A5, F2; design of session 19b, 7.4)', () => {
    afterEach(() => {
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 0);
    });

    /** AUW's published variation in this test: 6 degrees east, which the sim stores west positive */
    const EAST = 6;
    const fromAuw = (radialTrue: number, nm: number): Position => destination(at(approachWorld().auw), radialTrue, nm);
    /** `A` of the map's labels, as the trainer showed it (render/map.ts) */
    const LABEL_A = ['.#.', '#.#', '#.#', '###', '#.#'];

    /**
     * The approach world with AUW's published variation 6 degrees east, a model variation of 3 degrees west elsewhere, KAUW
     * VOR/D 12 via D104U loaded 45 NM out on AUW's true 020 radial, where the load puts the entry and activates the arc
     * leg to CF12, and NAV 4 shown north up at 10 NM, row 3 on the groundspeed
     */
    async function arcUnit(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const world = approachWorld();
        const auw = {...world.auw, magneticVariation: -EAST};
        const facilities = world.facilities.map(facility => facility === world.auw ? auw : facility);
        coreSimEnv().magvar = () => -3;
        const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...facilities], position: fromAuw(20, 45)});
        props.userSettings.getSetting('nav4Range').set(10);
        props.userSettings.getSetting('nav4Orientation').set('N');
        props.userSettings.getSetting('nav4Row3').set(0);
        await setApproach(props, world.kauw, 'VOR/D 12', 'D104U');
        await unit.ticks(2 * CALC_TICK);
        expect(props.memory.flightplans[0].getLegs().map(leg => leg.wpt.icaoStruct.ident)).toEqual(['D014U', 'CF12', 'HENNI', 'MA12', 'AUW']);
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(1);
        await showPage(unit, 'NAV', 4);
        await unit.ticks(2 * CALC_TICK);
        return {unit, props};
    }

    /** The radial of the aircraft from AUW, magnetic by AUW's variation, as the trainer's three digits and the degree sign */
    function expectedRadial(props: PageProps): string {
        const magnetic = (fromTo(at(approachWorld().auw), here(props), SIM_EARTH_NM).bearing - EAST + 360) % 360;
        return String(Math.round(magnetic) % 360).padStart(3, '0') + DEGREE;
    }

    /** Cells 17 to 22 of shifted row 3 */
    const corner = (unit: HeadlessUnit) => unit.screen.mapText()[3].substring(17);
    /** The map under cells 17 to 22 of shifted row 3: `ARC` alone, its lit box and its `A` */
    function arcLabelShown(): boolean {
        const rows = mapRows();
        const box = part(rows, 70, 31, 111, 39);
        const lit = box.flatMap((row, y) => [...row].map((dot, x) => dot === '#' ? [x + 70, y + 31] : null).filter(dot => dot !== null));
        const xs = lit.map(dot => dot![0]);
        const ys = lit.map(dot => dot![1]);
        return lit.length > 0 && Math.min(...xs) === 70 && Math.max(...xs) === 81 && Math.min(...ys) === 33 && Math.max(...ys) === 37
            && part(rows, 70, 33, 72, 37).join('|') === LABEL_A.join('|');
    }
    const boxDark = () => part(mapRows(), 70, 31, 111, 39).every(row => row === '.'.repeat(42));

    async function moveTo(unit: HeadlessUnit, position: Position): Promise<void> {
        moveAircraft(position.lat, position.lon);
        await unit.ticks(2 * CALC_TICK);
    }

    it('shows ARC and the live radial while the arc leg is active, by the VOR\'s published variation (A5)', async () => {
        const {unit, props} = await arcUnit();
        expect(expectedRadial(props)).toBe(`014${DEGREE}`);
        expect(corner(unit)).toBe(`  014${DEGREE}`);
        expect(arcLabelShown()).toBe(true);
        // Live: on the true 030 radial 25 NM out
        await moveTo(unit, fromAuw(30, 25));
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(1);
        expect(expectedRadial(props)).toBe(`024${DEGREE}`);
        expect(corner(unit)).toBe(`  024${DEGREE}`);
        expect(arcLabelShown()).toBe(true);
        expect(unit.errors).toEqual([]);
    });

    it('shows it on the leg after the arc and not after the FAF; by a Direct To to CF12 or HENNI, not to MA12 (A4, A5, F2)', async () => {
        const {unit, props} = await arcUnit();
        const active = props.memory.nav.activeWaypoint;
        active.sequenceToNextWaypoint();
        await unit.ticks(2 * CALC_TICK);
        expect(active.getActiveWpt()!.icaoStruct.ident).toBe('HENNI');
        expect(corner(unit)).toBe(`  014${DEGREE}`);
        expect(arcLabelShown()).toBe(true);
        // The FAF sequenced: MA12 active
        active.sequenceToNextWaypoint();
        await unit.ticks(2 * CALC_TICK);
        expect(active.getActiveWpt()!.icaoStruct.ident).toBe('MA12');
        expect(corner(unit)).toBe(' '.repeat(6));
        expect(boxDark()).toBe(true);

        for (const [idx, shown] of [[1, true], [2, true], [3, false]] as const) {
            active.directToFlightplanIndex(temporary(here(props)), idx);
            await unit.ticks(2 * CALC_TICK);
            expect(corner(unit), `a Direct To to ${idx}`).toBe(shown ? `  014${DEGREE}` : ' '.repeat(6));
            expect(arcLabelShown(), `a Direct To to ${idx}`).toBe(shown);
        }
        expect(unit.errors).toEqual([]);
    });

    it('shows it with the entry active within 30 NM of the arc, not beyond (5-25; a call of the design, 7.4)', async () => {
        const {unit, props} = await arcUnit();
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(here(props)), 0);
        // 24 NM outside the arc
        await unit.ticks(2 * CALC_TICK);
        expect(corner(unit)).toBe(`  014${DEGREE}`);
        // 29 NM outside and 31 NM outside
        await moveTo(unit, fromAuw(20, 50));
        expect(corner(unit)).toBe(`  014${DEGREE}`);
        await moveTo(unit, fromAuw(20, 52));
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(0);
        expect(corner(unit)).toBe(' '.repeat(6));
        expect(boxDark()).toBe(true);
        expect(unit.errors).toEqual([]);
    });

    it('shows 000 at north, as the entry names and every bearing of the unit, never 360 or -01 (Review Focus 5; #263)', async () => {
        const {unit, props} = await arcUnit();
        // True 5.6 is magnetic 359.6, true 6.4 magnetic 0.4, true 4.4 magnetic 358.4
        for (const [radialTrue, shown] of [[5.6, '000'], [6.4, '000'], [4.4, '358']] as const) {
            await moveTo(unit, fromAuw(radialTrue, 25));
            expect(expectedRadial(props), `true ${radialTrue}`).toBe(shown + DEGREE);
            expect(corner(unit), `true ${radialTrue}`).toBe(`  ${shown}${DEGREE}`);
        }
        expect(unit.errors).toEqual([]);
    });

    it('gives way to the scan field, and comes back when the knob is pushed in (A5)', async () => {
        const {unit} = await arcUnit();
        unit.panel.pullScan();
        await unit.ticks();
        expect(corner(unit)).toBe('CF12  ');
        await unit.ticks(2 * CALC_TICK);
        expect(corner(unit)).toBe('CF12  ');
        expect(boxDark()).toBe(true);
        unit.panel.pushScan();
        await unit.ticks();
        expect(corner(unit)).toBe(`  014${DEGREE}`);
        await unit.ticks(2 * CALC_TICK);
        expect(arcLabelShown()).toBe(true);
        expect(unit.errors).toEqual([]);
    });

    it('shows no radial while the map draws nothing: without a fix, and in TK up without a track; the scan field as before', async () => {
        const {unit, props} = await arcUnit();
        expect(corner(unit)).toBe(`  014${DEGREE}`);
        // TK up at rest: no track, no map (the trainer, F7)
        props.userSettings.getSetting('nav4Orientation').set('TK');
        await unit.ticks(2 * CALC_TICK);
        expect(mapRows().every(row => row === '.'.repeat(112))).toBe(true);
        expect(corner(unit)).toBe(' '.repeat(6));
        props.userSettings.getSetting('nav4Orientation').set('N');
        await unit.ticks(2 * CALC_TICK);
        expect(corner(unit)).toBe(`  014${DEGREE}`);
        // Without a fix
        loseFix(props);
        await unit.ticks(2 * CALC_TICK);
        expect(props.gps.isValid()).toBe(false);
        expect(mapRows().every(row => row === '.'.repeat(112))).toBe(true);
        expect(corner(unit)).toBe(' '.repeat(6));
        // The scan field shows and goes as before
        unit.panel.pullScan();
        await unit.ticks();
        expect(corner(unit)).toBe('CF12  ');
        unit.panel.pushScan();
        await unit.ticks();
        expect(corner(unit)).toBe(' '.repeat(6));
        expect(unit.errors).toEqual([]);
    });

    it('shows nothing in OBS mode, and row 3 is not forced there', async () => {
        const {unit, props} = await arcUnit();
        unit.panel.obs();
        await unit.ticks(2 * CALC_TICK);
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(corner(unit)).toBe(' '.repeat(6));
        expect(row3(unit)).toBe('>  0kt');
        expect(unit.errors).toEqual([]);
    });

    it('forces DTK while ARC shows, the setting with it; CLR and the inner knob do nothing (A4)', async () => {
        const {unit, props} = await arcUnit();
        expect(row3(unit).substring(0, 3)).toBe(`>${LABEL_DTK}`);
        expect(props.userSettings.getSetting('nav4Row3').get()).toBe(3);
        unit.panel.crsr();
        unit.panel.outer(-2);
        await unit.ticks();
        const dtk = row3(unit);
        for (let i = 0; i < 3; i++) {
            unit.panel.clr();
            await unit.ticks();
            expect(row3(unit)).toBe(dtk);
        }
        unit.panel.inner(1);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(row3(unit)).toBe(dtk);
        expect(props.userSettings.getSetting('nav4Row3').get()).toBe(3);
        expect(props.memory.nav4.declutter).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it('stays on DTK afterwards, and CLR cycles again (A4, medium)', async () => {
        const {unit, props} = await arcUnit();
        const active = props.memory.nav.activeWaypoint;
        active.sequenceToNextWaypoint();
        active.sequenceToNextWaypoint();
        await unit.ticks(2 * CALC_TICK);
        expect(corner(unit)).toBe(' '.repeat(6));
        expect(row3(unit).substring(0, 3)).toBe(`>${LABEL_DTK}`);
        unit.panel.crsr();
        unit.panel.outer(-2);
        await unit.ticks();
        unit.panel.clr();
        await unit.ticks();
        expect(row3(unit)).toBe('>  0kt');
        expect(props.userSettings.getSetting('nav4Row3').get()).toBe(0);
        expect(unit.errors).toEqual([]);
    });
});
