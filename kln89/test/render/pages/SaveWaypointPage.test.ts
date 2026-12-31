import {describe, expect, it} from 'vitest';
import {FacilityType, ICAO, UserFacility} from '@microsoft/msfs-sdk';
import {USER_WAYPOINT} from '@klncore/data/navdata/IcaoBuilder';
import {HeadlessUnit} from '../../harness/boot';
import {flashLooks, mainPage, poweredUnit, poweredUnitWithoutFix, press, pressKeys} from '../../harness/pages';
import {pageRows, showPage} from '../../harness/waypointPages';
import {testDatabase} from '../../harness/navdata';
import {addUserWaypoint} from '../../harness/userWaypoints';
import {SET5_KEY, typeIdent} from '../../harness/identEntry';
import {CALC_TICK, moveAircraft} from '../../harness/nearest';
import {PageProps} from '../../../src/pages/Page';
import {Nav2Page} from '../../../src/pages/Nav2Page';
import {SaveWaypointPage} from '../../../src/pages/SaveWaypointPage';
import {Usr1Page} from '../../../src/pages/UsrPage';

/*
 * The Save page of the present position, pushed by ENT on NAV 2 (KLN 89 4-31; the KLN 89 trainer, 2026-12-06,
 * docs/kln89-trainer-data/2026-12-06/report-session-8b-nav.md, question 1 b to f; design of session 8b, section 8.2).
 * The page area's columns are the screen's cells less 7.
 */

const D = '\u00B0';
const ENT_PROMPT = '\uE010\uE011';
const PLAIN = '.'.repeat(16);
const TITLE = '  Save WPT at   ';
/** Row 3's mask with the cursor on the closed ident: cells 14 to 18 underlined */
const ON_IDENT = '.......UUUUU....';
/** The screen's row and first cell of the ident */
const IDENT_ROW = 3;
const IDENT_COLUMN = 14;

/** A coordinate as the screen writes it, computed here: the hemisphere, the degrees in three cells, the minutes */
function coordinate(value: number, negative: string, positive: string): string {
    const hundredths = Math.round(Math.abs(value) * 6000);
    const minutes = (hundredths % 6000) / 100;
    return `${value < 0 ? negative : positive}${String(Math.floor(hundredths / 6000)).padStart(3, ' ')}${D}${minutes.toFixed(2).padStart(5, '0')}'`;
}

interface Position {
    lat: number;
    lon: number;
}

/** Rows 1 and 2 of the page, the position from cell 10, as SET 1 and NAV 2 write it */
function positionRows(at: Position): string[] {
    return [`   ${coordinate(at.lat, 'S', 'N')}  `, `   ${coordinate(at.lon, 'W', 'E')}  `];
}

function saveRows(at: Position, row3: string): string[] {
    return [TITLE, ...positionRows(at), row3];
}

function identRow(ident: string): string {
    return `WPT Id:${ident.padEnd(5, ' ')}    `;
}

function here(props: PageProps): Position {
    return {lat: props.gps.coords.lat, lon: props.gps.coords.lon};
}

/** Cells 0 to 5 of rows 3 and 4 of the status column */
function statusRows(unit: HeadlessUnit): string[] {
    return unit.screen.text().slice(2).map(row => row.substring(0, 6));
}

function userWaypoint(props: PageProps, ident: string): UserFacility | null {
    return (props.facilityRepository.get(ICAO.value('U', USER_WAYPOINT, '', ident)) as UserFacility | undefined) ?? null;
}

function userWaypointCount(props: PageProps): number {
    return props.facilityRepository.size([FacilityType.USR]);
}

/** A powered unit with a fix at HOME and the test database, on NAV 2 with the cursor off; configure runs before */
async function nav2Unit(configure?: (props: PageProps) => void): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await poweredUnit({facilities: testDatabase(), storage: {[SET5_KEY]: 'B'}});
    configure?.(booted.props);
    await showPage(booted.unit, 'NAV', 2);
    await booted.unit.ticks(2);
    return booted;
}

/** NAV 2, then ENT with the cursor off: the Save page shows */
async function saveUnit(configure?: (props: PageProps) => void): Promise<{ unit: HeadlessUnit, props: PageProps, at: Position }> {
    const booted = await nav2Unit(configure);
    const at = here(booted.props);
    booted.unit.panel.ent();
    await booted.unit.ticks();
    expect(mainPage(booted.unit).getPage()).toBeInstanceOf(SaveWaypointPage);
    return {...booted, at};
}

/** USR 1 of the waypoint shows with the cursor off, at the position */
function expectUsr1(unit: HeadlessUnit, ident: string, at: Position): void {
    expect(mainPage(unit).getPage()).toBeInstanceOf(Usr1Page);
    const rows = pageRows(unit);
    expect(rows[0].substring(0, 6)).toBe(` ${ident.padEnd(5, ' ')}`);
    expect(rows.slice(1, 3)).toEqual(positionRows(at));
    expect(statusRows(unit)[1]).toBe('USR 1 ');
}

describe('ENT on NAV 2', () => {
    it('with the cursor off shows the Save page: the position, WPT Id:USR01 underlined, the Ent prompt, no page bar (the trainer)', async () => {
        const {unit, at} = await saveUnit();
        const looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(saveRows(at, identRow('USR01')));
        expect(looks.lit.map(row => row.substring(7))).toEqual([PLAIN, PLAIN, PLAIN, ON_IDENT]);
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        expect(looks.text[3].substring(0, 6)).toBe('*CRSR*');
        expect(unit.screen.pageBarColumn()).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it('shows the Save page from the lat/lon format too (the trainer)', async () => {
        const {unit} = await nav2Unit();
        unit.panel.crsr();
        unit.panel.clr(); //The title: the lat/lon format
        unit.panel.crsr();
        await unit.ticks();
        expect(pageRows(unit)[2]).toMatch(/^ {3}N/);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(SaveWaypointPage);
    });

    it('with the cursor on the title does nothing (the trainer)', async () => {
        const {unit} = await nav2Unit();
        unit.panel.crsr();
        await unit.ticks();
        const before = pageRows(unit);
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav2Page);
        expect(pageRows(unit)).toEqual(before);
        expect(statusRows(unit)[1]).toBe('*CRSR*');
    });

    it('without a fix does nothing (a call of the design, section 8.2)', async () => {
        const {unit} = await poweredUnitWithoutFix({facilities: testDatabase()});
        await showPage(unit, 'NAV', 2);
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav2Page);
        expect(unit.errors).toEqual([]);
    });
});

describe('the default ident of the Save page', () => {
    it('is USR02 with USR01 and USR03 stored (the trainer)', async () => {
        const {unit} = await saveUnit(props => {
            addUserWaypoint(props, 'USR01', 46, 7);
            addUserWaypoint(props, 'USR03', 46, 7.1);
        });
        expect(pageRows(unit)[3]).toBe(identRow('USR02'));
    });

    it('is blank with USR01 to USR99 taken, without the Ent prompt; ENT then does nothing (a call of the design)', async () => {
        const {unit, props} = await saveUnit(props => {
            for (let i = 1; i <= 99; i++) {
                addUserWaypoint(props, `USR${String(i).padStart(2, '0')}`, 46, 7 + i / 100);
            }
        });
        const looks = await flashLooks(unit);
        expect(looks.text[3].substring(7)).toBe(identRow(''));
        expect(looks.text[2].substring(0, 2)).toBe('  ');
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(SaveWaypointPage);
        expect(userWaypointCount(props)).toBe(99);
    });

    it('shows the Ent prompt once the first inner click puts A into the blank field (design 8.2)', async () => {
        const {unit} = await saveUnit(props => {
            for (let i = 1; i <= 99; i++) {
                addUserWaypoint(props, `USR${String(i).padStart(2, '0')}`, 46, 7 + i / 100);
            }
        });
        unit.panel.inner(1);
        const looks = await flashLooks(unit);
        expect(looks.text[3].substring(7)).toBe(identRow('A'));
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
    });
});

describe('saving on the Save page', () => {
    it('saves the position frozen at the ENT on NAV 2 (4-31, design 8.2) as USR01 and shows its USR 1 with the cursor off (the trainer)', async () => {
        const {unit, props, at} = await saveUnit();
        moveAircraft(at.lat + 0.2, at.lon + 0.3);
        await unit.ticks(CALC_TICK + 1);
        expect(here(props).lat).toBeCloseTo(at.lat + 0.2, 2);
        expect(pageRows(unit)).toEqual(saveRows(at, identRow('USR01')));
        unit.panel.ent();
        await unit.ticks();
        const saved = userWaypoint(props, 'USR01')!;
        expect(saved.lat).toBe(at.lat);
        expect(saved.lon).toBe(at.lon);
        expectUsr1(unit, 'USR01', at);
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(unit.screen.pageBarColumn()).not.toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it('starts a new ident at A on the first inner click, the rest blank, in reverse video at cell 14 (the trainer)', async () => {
        const {unit} = await saveUnit();
        unit.panel.inner(1);
        const looks = await flashLooks(unit);
        expect(looks.text[3].substring(7)).toBe(identRow('A'));
        expect(looks.lit[3].substring(7)).toBe('.......IUUUU....');
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
    });

    it('starts a new ident at 9 on the first counter-clockwise click (a call: IdentCells)', async () => {
        const {unit} = await saveUnit();
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageRows(unit)[3]).toBe(identRow('9'));
    });

    it('saves a spelled ident with no fill-in (the trainer) at the position frozen before the aircraft moved (4-31, design 8.2)', async () => {
        const {unit, props, at} = await saveUnit();
        moveAircraft(at.lat + 0.1, at.lon);
        await typeIdent(unit, 'KL', IDENT_ROW, IDENT_COLUMN);
        await unit.ticks(CALC_TICK + 1);
        //KLO is in the database: no fill-in completes it
        expect(pageRows(unit)[3]).toBe(identRow('KL'));
        unit.panel.ent();
        await unit.ticks();
        expect(userWaypoint(props, 'KL')).toMatchObject({lat: at.lat, lon: at.lon});
        expect(userWaypoint(props, 'USR01')).toBeNull();
        expectUsr1(unit, 'KL', at);
    });

    it("saves a VOR's ident as a user waypoint without a question (the trainer: BAE)", async () => {
        const {unit, props, at} = await saveUnit();
        await typeIdent(unit, 'KLO', IDENT_ROW, IDENT_COLUMN);
        unit.panel.ent();
        await unit.ticks();
        expect(userWaypoint(props, 'KLO')).toMatchObject({lat: at.lat, lon: at.lon});
        expectUsr1(unit, 'KLO', at);
    });

    it('refuses with USR DB Full in a full store, and the page stays (design 8.2, appendix C)', async () => {
        const {unit, props, at} = await saveUnit(props => {
            for (let i = 0; userWaypointCount(props) < 500; i++) {
                addUserWaypoint(props, `W${String(i).padStart(4, '0')}`, 40 + i / 100, 5);
            }
        });
        expect(pageRows(unit)[3]).toBe(identRow('USR01'));
        unit.panel.ent();
        await unit.ticks();
        expect(statusRows(unit)).toEqual(['USR DB', ' Full ']);
        expect(userWaypointCount(props)).toBe(500);
        expect(userWaypoint(props, 'USR01')).toBeNull();
        expect(mainPage(unit).getPage()).toBeInstanceOf(SaveWaypointPage);
        expect(pageRows(unit)).toEqual(saveRows(at, identRow('USR01')));
        expect(unit.errors).toEqual([]);
    });
});

describe('the overwrite question of the Save page', () => {
    const OLD = {lat: 46.5, lon: 7.5};

    async function asked(): Promise<{ unit: HeadlessUnit, props: PageProps, at: Position }> {
        const booted = await saveUnit(props => addUserWaypoint(props, 'A', OLD.lat, OLD.lon));
        await typeIdent(booted.unit, 'A', IDENT_ROW, IDENT_COLUMN);
        booted.unit.panel.ent();
        await booted.unit.ticks();
        return booted;
    }

    it("asks Overwrite:A    ? in row 3, all 16 cells underlined, with the Ent prompt (the trainer)", async () => {
        const {unit, props, at} = await asked();
        const looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(saveRows(at, 'Overwrite:A    ?'));
        expect(looks.lit.map(row => row.substring(7))).toEqual([PLAIN, PLAIN, PLAIN, 'U'.repeat(16)]);
        //The text flashes and the underline stays
        expect(looks.dark[3].substring(7)).toBe('u'.repeat(16));
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        expect(userWaypoint(props, 'A')).toMatchObject(OLD);
    });

    it('CLR returns to the ident A (the trainer)', async () => {
        const {unit, props, at} = await asked();
        unit.panel.clr();
        const looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(saveRows(at, identRow('A')));
        expect(looks.lit[3].substring(7)).toBe(ON_IDENT);
        expect(userWaypoint(props, 'A')).toMatchObject(OLD);
    });

    it('ENT moves A (the trainer) to the frozen position (4-31, design 8.2) and shows its USR 1 (the trainer)', async () => {
        const {unit, props, at} = await asked();
        moveAircraft(at.lat + 0.2, at.lon);
        await unit.ticks(CALC_TICK + 1);
        unit.panel.ent();
        await unit.ticks();
        expect(userWaypoint(props, 'A')).toMatchObject({lat: at.lat, lon: at.lon});
        expect(userWaypointCount(props)).toBe(1);
        expectUsr1(unit, 'A', at);
        expect(unit.errors).toEqual([]);
    });

    it('CRSR drops the question and turns the cursor off; CRSR again puts it on the ident A (a call)', async () => {
        const {unit, props, at} = await asked();
        unit.panel.crsr();
        let looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(saveRows(at, identRow('A')));
        expect(looks.lit[3].substring(7)).toBe(PLAIN);
        expect(looks.text[3].substring(0, 6)).toBe('SAV   ');
        unit.panel.crsr();
        looks = await flashLooks(unit);
        expect(looks.lit[3].substring(7)).toBe(ON_IDENT);
        expect(userWaypoint(props, 'A')).toMatchObject(OLD);
    });

    it('ignores both knobs on the question: the question and the cursor stay (a call)', async () => {
        const {unit, props, at} = await asked();
        unit.panel.inner(1);
        unit.panel.inner(-1);
        unit.panel.outer(1);
        unit.panel.outer(-1);
        const looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(saveRows(at, 'Overwrite:A    ?'));
        expect(looks.lit.map(row => row.substring(7))).toEqual([PLAIN, PLAIN, PLAIN, 'U'.repeat(16)]);
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        expect(mainPage(unit).getPage()).toBeInstanceOf(SaveWaypointPage);
        expect(userWaypoint(props, 'A')).toMatchObject(OLD);
    });

    it('asks again after CLR and ENT (the trainer)', async () => {
        const {unit, at} = await asked();
        unit.panel.clr();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)).toEqual(saveRows(at, 'Overwrite:A    ?'));
    });
});

describe('CLR on the Save page', () => {
    it('on the default returns to NAV 2 with the cursor off (the trainer)', async () => {
        const {unit} = await saveUnit();
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav2Page);
        expect(statusRows(unit)[1]).toBe('NAV 2 ');
    });

    it('after an edit restores the default, and the second CLR returns to NAV 2 (the trainer)', async () => {
        const {unit, at} = await saveUnit();
        await typeIdent(unit, 'XY', IDENT_ROW, IDENT_COLUMN);
        unit.panel.clr();
        const looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(saveRows(at, identRow('USR01')));
        expect(looks.lit[3].substring(7)).toBe(ON_IDENT);
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav2Page);
    });

    it('on an ident kept from the overwrite question restores the default (design 8.2)', async () => {
        const {unit, at} = await saveUnit(props => addUserWaypoint(props, 'A', 46, 7));
        await typeIdent(unit, 'A', IDENT_ROW, IDENT_COLUMN);
        unit.panel.ent();
        await unit.ticks();
        unit.panel.clr(); //The question
        await unit.ticks();
        expect(pageRows(unit)[3]).toBe(identRow('A'));
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)).toEqual(saveRows(at, identRow('USR01')));
        expect(mainPage(unit).getPage()).toBeInstanceOf(SaveWaypointPage);
    });
});

describe('CRSR on the Save page', () => {
    it('turns the cursor off and shows SAV; ENT, CLR and the inner knob then do nothing (the trainer)', async () => {
        const {unit, props, at} = await saveUnit();
        unit.panel.crsr();
        const looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(saveRows(at, identRow('USR01')));
        expect(looks.lit.map(row => row.substring(7))).toEqual([PLAIN, PLAIN, PLAIN, PLAIN]);
        expect(looks.text[3].substring(0, 6)).toBe('SAV   ');
        expect(looks.text[2].substring(0, 2)).toBe('  ');
        expect(unit.screen.pageBarColumn()).toBeNull();
        unit.panel.ent();
        unit.panel.clr();
        unit.panel.inner(1);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(SaveWaypointPage);
        expect(pageRows(unit)).toEqual(saveRows(at, identRow('USR01')));
        expect(statusRows(unit)[1]).toBe('SAV   ');
        expect(userWaypointCount(props)).toBe(0);
    });

    it('then the outer knob clockwise returns to NAV 2 and does not move the page tree (the trainer)', async () => {
        const {unit} = await saveUnit();
        unit.panel.crsr();
        unit.panel.outer(1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav2Page);
        expect(statusRows(unit)[1]).toBe('NAV 2 ');
    });

    it('then the outer knob counter-clockwise returns to NAV 2 (the trainer)', async () => {
        const {unit} = await saveUnit();
        unit.panel.crsr();
        unit.panel.outer(-1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav2Page);
        expect(statusRows(unit)[1]).toBe('NAV 2 ');
    });

    it('a second time turns the cursor on again, on the ident (the trainer)', async () => {
        const {unit} = await saveUnit();
        unit.panel.crsr();
        await unit.ticks();
        unit.panel.crsr();
        const looks = await flashLooks(unit);
        expect(looks.lit[3].substring(7)).toBe(ON_IDENT);
        expect(looks.text[3].substring(0, 6)).toBe('*CRSR*');
    });

    it("during an entry drops it with the default back (a call: the editors' CRSR rule, the trainer 2026-10-08, T3)", async () => {
        const {unit} = await saveUnit();
        unit.panel.inner(1);
        unit.panel.crsr();
        unit.panel.crsr();
        await unit.ticks();
        expect(pageRows(unit)[3]).toBe(identRow('USR01'));
    });
});

describe('the outer knob on the Save page with the cursor on', () => {
    it('counter-clockwise from the first character reaches Leg and stops, clockwise returns; the page stays (design of session 13, 8.3)', async () => {
        const {unit} = await saveUnit();
        unit.panel.outer(-1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(SaveWaypointPage);
        let looks = await flashLooks(unit);
        expect(looks.lit[3].substring(7)).toBe(PLAIN);
        expect(looks.lit[2].substring(3, 6)).toBe('UUU');
        // The Ent prompt goes off on Leg (the trainer, 2026-12-06)
        expect(looks.text[2].substring(0, 2)).toBe('  ');
        unit.panel.outer(-1);
        looks = await flashLooks(unit);
        expect(looks.lit[2].substring(3, 6)).toBe('UUU');
        expect(looks.text[2].substring(0, 2)).toBe('  ');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SaveWaypointPage);
        unit.panel.outer(1);
        looks = await flashLooks(unit);
        expect(looks.lit[3].substring(7)).toBe(ON_IDENT);
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        // An open entry stops at its first character
        unit.panel.inner(1);
        unit.panel.outer(-1);
        looks = await flashLooks(unit);
        expect(looks.lit[3].substring(7)).toBe('.......IUUUU....');
        expect(mainPage(unit).getPage()).toBeInstanceOf(SaveWaypointPage);
    });

    it('ENT on Leg, where the Ent prompt is off, saves nothing, and the cursor stays on Leg (a call of the design, section 8.2)', async () => {
        const {unit, props} = await saveUnit();
        const count = userWaypointCount(props);
        unit.panel.outer(-1);
        await unit.ticks();
        unit.panel.ent();
        const looks = await flashLooks(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(SaveWaypointPage);
        expect(userWaypointCount(props)).toBe(count);
        expect(looks.lit[2].substring(3, 6)).toBe('UUU');
        expect(pageRows(unit)[3]).toBe(identRow('USR01'));
        expect(unit.errors).toEqual([]);
    });

    it('walks the characters clockwise and stops at the last (the trainer; design 8.2)', async () => {
        const {unit} = await saveUnit();
        unit.panel.inner(1);
        unit.panel.outer(1);
        let looks = await flashLooks(unit);
        expect(looks.lit[3].substring(7)).toBe('.......UIUUU....');
        unit.panel.outer(6);
        looks = await flashLooks(unit);
        expect(looks.lit[3].substring(7)).toBe('.......UUUUI....');
    });
});

// The KLN 89 trainer, 2026-12-31 (report-overlay-pages.md, F1), #718
describe('the Save page under another page (#718)', () => {
    const OLD = {lat: 46.5, lon: 7.5};
    //Without an active waypoint the Direct To page is blank, so that one CLR leaves it; a second one acts on the Save page
    const KEEPS = [
        {name: 'MSG MSG', cover: pressKeys('msg', 'msg')},
        {name: 'D-> CLR', cover: pressKeys('directTo', 'clr')},
    ];
    const DROPS = [
        {name: 'NRST CLR', cover: pressKeys('nrst', 'clr')},
        {name: 'NRST NRST', cover: pressKeys('nrst', 'nrst')},
        {name: 'ALT ALT ALT', cover: pressKeys('alt', 'alt', 'alt')},
    ];

    /** The Save page with the user waypoint ZZA stored, the ident typed when one is given */
    async function typed(ident: string | null): Promise<{ unit: HeadlessUnit, props: PageProps, at: Position }> {
        const booted = await saveUnit(props => addUserWaypoint(props, 'ZZA', OLD.lat, OLD.lon));
        if (ident !== null) {
            await typeIdent(booted.unit, ident, IDENT_ROW, IDENT_COLUMN);
        }
        return booted;
    }

    /** The overwrite question of ZZA */
    async function question(): Promise<{ unit: HeadlessUnit, props: PageProps, at: Position }> {
        const booted = await typed('ZZA');
        await press(booted.unit, 'ent');
        expect(pageRows(booted.unit)[3]).toBe('Overwrite:ZZA  ?');
        return booted;
    }

    it.each(KEEPS)('$name keeps the page with the default ident and the cursor on it', async ({cover}) => {
        const {unit, props, at} = await typed(null);
        await cover(unit);
        const looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(saveRows(at, identRow('USR01')));
        expect(looks.lit.map(row => row.substring(7))).toEqual([PLAIN, PLAIN, PLAIN, ON_IDENT]);
        expect(userWaypointCount(props)).toBe(1);
        expect(unit.errors).toEqual([]);
    });

    it.each(KEEPS)('$name keeps the ident typed, the entry no longer open, and ENT saves it', async ({cover}) => {
        const {unit, props, at} = await typed('BA');
        expect((await flashLooks(unit)).lit[3]).toContain('I');
        await cover(unit);
        const looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(saveRows(at, identRow('BA')));
        expect(looks.lit.map(row => row.substring(7))).toEqual([PLAIN, PLAIN, PLAIN, ON_IDENT]);
        await press(unit, 'ent');
        expect(userWaypoint(props, 'BA')).toMatchObject({lat: at.lat, lon: at.lon});
        expect(userWaypointCount(props)).toBe(2);
        expectUsr1(unit, 'BA', at);
        expect(unit.errors).toEqual([]);
    });

    it.each(KEEPS)('$name: the inner knob then starts a new ident, and CLR brings the default back', async ({cover}) => {
        const {unit} = await typed('BA');
        await cover(unit);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[3]).toBe(identRow('A'));
        const cleared = await typed('BA');
        await cover(cleared.unit);
        await press(cleared.unit, 'clr');
        expect(pageRows(cleared.unit)[3]).toBe(identRow('USR01'));
        expect(mainPage(cleared.unit).getPage()).toBeInstanceOf(SaveWaypointPage);
    });

    it.each(KEEPS)('$name keeps the overwrite question, whose ENT moves the waypoint', async ({cover}) => {
        const {unit, props, at} = await question();
        await cover(unit);
        const looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(saveRows(at, 'Overwrite:ZZA  ?'));
        expect(looks.lit[3].substring(7)).toBe('U'.repeat(16));
        expect(userWaypoint(props, 'ZZA')).toMatchObject(OLD);
        await press(unit, 'ent');
        expect(userWaypoint(props, 'ZZA')).toMatchObject({lat: at.lat, lon: at.lon});
        expectUsr1(unit, 'ZZA', at);
        expect(unit.errors).toEqual([]);
    });

    it.each(KEEPS)('$name keeps the page with its cursor off', async ({cover}) => {
        const {unit, at} = await typed(null);
        await press(unit, 'crsr');
        await cover(unit);
        const looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(saveRows(at, identRow('USR01')));
        expect(looks.lit.map(row => row.substring(7))).toEqual([PLAIN, PLAIN, PLAIN, PLAIN]);
        expect(statusRows(unit)[1]).toBe('SAV   ');
    });

    it.each(DROPS)('$name drops the page: NAV 2 with the cursor off, nothing saved', async ({cover}) => {
        for (const open of [() => typed(null), () => typed('BA'), question]) {
            const {unit, props} = await open();
            await cover(unit);
            expect(mainPage(unit).getPage()).toBeInstanceOf(Nav2Page);
            expect(statusRows(unit)[1]).toBe('NAV 2 ');
            expect(userWaypointCount(props)).toBe(1);
            expect(userWaypoint(props, 'ZZA')).toMatchObject(OLD);
            expect(unit.errors).toEqual([]);
        }
    });
});

describe('WaypointPage.showWaypoint', () => {
    it('refuses a page shown for its approval (the guard of showWaypoint)', async () => {
        const {props} = await poweredUnit({facilities: testDatabase()});
        const zqa = addUserWaypoint(props, 'ZQA', 47, 8);
        const approval = new Usr1Page(props, zqa);
        expect(() => approval.showWaypoint(zqa)).toThrow(/showWaypoint/);
        approval.destroy();
    });
});
