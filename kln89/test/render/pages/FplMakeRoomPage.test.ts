import {describe, expect, it} from 'vitest';
import {HeadlessUnit} from '../../harness/boot';
import {flashLooks, mainPage, poweredUnit} from '../../harness/pages';
import {testDatabase} from '../../harness/navdata';
import {pageRows, showPage, testFacility} from '../../harness/waypointPages';
import {setFlightplan} from '../../harness/flightplan';
import {PageProps} from '../../../src/pages/Page';
import {FplPage} from '../../../src/pages/FplPage';
import {FplMakeRoomPage} from '../../../src/pages/FplMakeRoomPage';

// The make-room question of a full flight plan (KLN 89 4-5; design of session 10, section 7.7; the KLN 89 trainer,
// 2026-12-07, Q1 c and e, and 2026-10-23, #385). What it does to the plan is in FplPage.test.ts

const ENT_PROMPT = '\uE010\uE011';
const QUESTION = [' Delete 1 Wpt   ', ' to Make Room   ', 'in Flight Plan  ', '  Continue?     '];
/** Twenty waypoints of the test database, the most a plan holds */
const TWENTY = ['ZCD12', 'ZNAMD', 'ZNEAR', 'ZZAA', 'ZZTF', 'ZZSH', 'KLO', 'BADAN', 'TRA', 'ADAME', 'ZUE',
    'TRA', 'ZUE', 'TRA', 'ZUE', 'TRA', 'ZUE', 'TRA', 'ZUE', 'ADAME'];

/** FPL 1 full, shown, the cursor on its row 1 */
async function onFullPlan(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const {unit, props} = await poweredUnit({facilities: testDatabase()});
    setFlightplan(props, 1, TWENTY.map(ident => testFacility(ident)));
    await showPage(unit, 'FPL', 1);
    unit.panel.crsr();
    unit.panel.outer(2);
    await unit.ticks();
    return {unit, props};
}

/** The idents of FPL 1 */
function plan(props: PageProps): string[] {
    return props.memory.flightplans[1].getLegs().map(leg => leg.wpt.icaoStruct.ident);
}

describe('the make-room question (design 7.7)', () => {
    it('fills the page area, the cursor on Continue? as a prompt, the Ent prompt flashing with it, no page bar', async () => {
        const {unit} = await onFullPlan();
        unit.panel.inner(1);
        const looks = await flashLooks(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplMakeRoomPage);
        expect(looks.text.map(row => row.substring(7))).toEqual(QUESTION);
        //Continue? in cells 9 to 17: underlined, and dark as a whole, underline too, on the dark tick (Follow-up 1)
        expect(looks.lit[3].substring(7)).toBe('..UUUUUUUUU.....');
        expect(looks.dark[3].substring(7)).toBe('..BBBBBBBBB.....');
        expect(looks.lit.slice(0, 3).map(row => row.substring(7))).toEqual(['.'.repeat(16), '.'.repeat(16), '.'.repeat(16)]);
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        expect(looks.dark[2].substring(0, 2)).toBe('BB');
        expect(looks.text[3].substring(0, 6)).toBe('*CRSR*');
        expect(unit.screen.pageBarColumn()).toBeNull();
    });

    it('the outer knob either way keeps the cursor on Continue?: the question has no stop at Leg (design of session 13, section 8.2)', async () => {
        const {unit} = await onFullPlan();
        unit.panel.inner(1);
        await unit.ticks();
        for (const clicks of [-1, 1, -2]) {
            unit.panel.outer(clicks);
            const looks = await flashLooks(unit);
            expect(mainPage(unit).getPage()).toBeInstanceOf(FplMakeRoomPage);
            expect(looks.lit[3].substring(7)).toBe('..UUUUUUUUU.....');
            expect(looks.lit[2].substring(3, 6)).toBe('...');
            expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        }
        expect(unit.errors).toEqual([]);
    });

    it('ENT continues: the plan gives up waypoint 1 and the page closes', async () => {
        const {unit, props} = await onFullPlan();
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect(plan(props)).toEqual(TWENTY.slice(1));
        expect(unit.errors).toEqual([]);
    });

    it('keyboard mode: Delete cancels as CLR, Enter continues as ENT, and a letter does nothing on the prompt', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        setFlightplan(props, 1, TWENTY.map(ident => testFacility(ident)));
        await showPage(unit, 'FPL', 1);
        unit.panel.keyboard();
        await unit.ticks();
        unit.panel.key('Home');
        unit.panel.key('Home');
        await unit.ticks();
        //A letter on a waypoint row of the full plan asks first
        unit.panel.type('K');
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplMakeRoomPage);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('*KYBD*');
        unit.panel.type('B');
        await unit.ticks();
        expect(pageRows(unit)).toEqual(QUESTION);
        unit.panel.key('Delete');
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect(plan(props)).toEqual(TWENTY);

        unit.panel.type('K');
        await unit.ticks();
        unit.panel.key('Enter');
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect(plan(props)).toEqual(TWENTY.slice(1));
        //The key that asked opened the entry: K with its fill-in KAIG
        expect(pageRows(unit)[1].substring(0, 9)).toBe('  1:KAIG ');
    });
});
