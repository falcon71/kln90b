import {describe, expect, it} from 'vitest';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {HeadlessUnit} from '../../harness/boot';
import {HOME, poweredUnit} from '../../harness/pages';
import {testDatabase} from '../../harness/navdata';
import {pageRows, testFacility} from '../../harness/waypointPages';
import {flightplanCursor, idents, insertLegs, setFlightplan, showFpl} from '../../harness/flightplan';
import {directTo} from '../../harness/navigation';
import {sidStarLegs, sidStarWorld} from '../../harness/sidStars';
import {PageProps} from '../../../src/pages/Page';

// The OBS key over a flight plan page (4-35 to 4-37): what it does to the cursor, to the rows and to what is open there. The
// KLN 89 trainer, 2026-12-28 and 2027-01-01 (docs/kln89-trainer-record.md). Two things decide: whether the unit reads the
// course from the indicator, and what the cursor is on

/** One calculation tick, in display ticks */
const CALCULATION = 4;
/** Seven waypoints of the test database north of HOME */
const SEVEN = ['ZCD12', 'ZNAMD', 'ZNEAR', 'ZZAA', 'ZZTF', 'ZZSH', 'KLO'];
const PLANS = [{plan: 0}, {plan: 1}];
const COURSES = [{course: 'set on the unit', read: false}, {course: 'read from the indicator', read: true}];

type Unit = { unit: HeadlessUnit, props: PageProps };

/**
 * A header under the cursor, as the cells it underlines read: on the top row `Use?`, `Use? Inverted?` or `Delete FPL?`, and a
 * procedure's `CHANGE STAR?` on any row. A waypoint row's question `Del XXXXX ?` reads as `Del`
 */
const {cursorAt, walkTo} = flightplanCursor((row, mask, line) => {
    if (/^\.[UB]{15}$/.test(mask)) {
        return row.substring(1).trim();
    }
    const head = /^[UB]+/.exec(mask);
    if (head === null || /[UB]/.test(mask.substring(head[0].length))) {
        return null;
    }
    const text = row.substring(0, head[0].length);
    return text.startsWith('Del ') ? 'Del' : line === 0 ? text : null;
});

/** The numbers of the rows that show a waypoint or the blank end, top first; '' for another row */
function numbers(unit: HeadlessUnit): string[] {
    return pageRows(unit).map(row => /^.[ \d]\d[:.]/.test(row) ? row.substring(1, 3).trim() : '');
}

const at = (unit: HeadlessUnit): unknown[] => [cursorAt(unit), numbers(unit)];

async function crsr(unit: HeadlessUnit): Promise<void> {
    unit.panel.crsr();
    await unit.ticks();
}

async function clr(unit: HeadlessUnit): Promise<void> {
    unit.panel.clr();
    await unit.ticks();
}

async function ent(unit: HeadlessUnit): Promise<void> {
    unit.panel.ent();
    await unit.ticks();
}

/** The OBS key, and the mode it is expected to lead to */
async function pressObs({unit, props}: Unit, mode: 'OBS' | 'Leg'): Promise<void> {
    unit.panel.obs();
    await unit.ticks(CALCULATION);
    expect(props.modeController.isObsModeActive()).toBe(mode === 'OBS');
}

/** The indicator, which stands on 300, can be read by the unit, or no longer can */
async function setCourseRead({unit, props}: Unit, read: boolean): Promise<void> {
    coreSimEnv().sim.set('GPS DRIVES NAV1', 'bool', read);
    coreSimEnv().sim.set('NAV OBS:1', 'degrees', 300);
    await unit.ticks(2 * CALCULATION);
    expect(props.modeController.isObsReadFromIndicator()).toBe(read);
}

/** FPL `plan` shown with seven waypoints, FPL 0 with the same ones and a Direct To to its waypoint 2, the cursor off */
async function planShown(plan: number, mode: 'OBS' | 'Leg', read: boolean): Promise<Unit> {
    const {unit, props} = await poweredUnit({facilities: testDatabase()});
    const legs = SEVEN.map(ident => testFacility(ident));
    setFlightplan(props, 0, legs);
    setFlightplan(props, 1, legs);
    await unit.ticks(CALCULATION);
    directTo(props, HOME, legs[1]);
    if (mode === 'OBS') {
        props.modeController.switchToEnrObsMode();
    }
    await setCourseRead({unit, props}, read);
    await showFpl(unit, plan);
    expect(cursorAt(unit)).toBeNull();
    return {unit, props};
}

/** FPL 0 `ADAME BAE [TRUDO1] KMKE` of the SID/STAR world, a Direct To to ADAME, the cursor on the STAR's header */
async function starHeader(mode: 'OBS' | 'Leg', read: boolean): Promise<Unit> {
    const world = sidStarWorld();
    const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities]});
    setFlightplan(props, 0, [testFacility('ADAME'), world.bae, world.kmke]);
    insertLegs(props, 2, await sidStarLegs(props, world.kmke, 'TRUDO1', KLNLegType.STAR, '01L', null));
    await unit.ticks(CALCULATION);
    directTo(props, HOME, testFacility('ADAME'));
    if (mode === 'OBS') {
        props.modeController.switchToEnrObsMode();
    }
    await setCourseRead({unit, props}, read);
    await showFpl(unit, 0);
    await crsr(unit);
    await walkTo(unit, 'CHANGE STAR?');
    return {unit, props};
}

/** The cursor on waypoint 5 of a scrolled page, and the rows there: FPL 0 has four, a numbered plan three under its header */
async function onRow5(u: Unit, plan: number): Promise<string[]> {
    await crsr(u.unit);
    await walkTo(u.unit, '8');
    await walkTo(u.unit, '5', -1);
    const rows = plan === 0 ? ['5', '6', '7', '8'] : ['', '5', '6', '7'];
    expect(at(u.unit)).toEqual(['5', rows]);
    return rows;
}

describe('OBS back to Leg with the course read from the indicator: the cursor and the rows stay (#669)', () => {
    it.each(PLANS)('on a waypoint of the scrolled FPL $plan', async ({plan}) => {
        const u = await planShown(plan, 'OBS', true);
        const rows = await onRow5(u, plan);
        await pressObs(u, 'Leg');
        expect(at(u.unit)).toEqual(['5', rows]);
        await u.unit.ticks(2 * CALCULATION);
        expect(at(u.unit)).toEqual(['5', rows]);
        expect(u.unit.errors).toEqual([]);
    });

    //"OBS OBS, and Delete FPL? under the Direct To page": 6 runs, from the state OBS mode leaves behind, so that nothing differs
    //afterwards
    it('OBS and OBS under the cursor leave no trace: a scrolled FPL 0 keeps its rows when the cursor goes off', async () => {
        const u = await planShown(0, 'OBS', true);
        await pressObs(u, 'Leg');
        const rows = await onRow5(u, 0);
        await pressObs(u, 'OBS');
        await pressObs(u, 'Leg');
        expect(at(u.unit)).toEqual(['5', rows]);
        await crsr(u.unit);
        await u.unit.ticks(2 * CALCULATION);
        expect(at(u.unit)).toEqual([null, rows]);
    });

    it.each([
        {plan: 0, stop: 'label'}, {plan: 0, stop: '1'},
        {plan: 1, stop: 'Use?'}, {plan: 1, stop: 'Use? Inverted?'}, {plan: 1, stop: '1'}, {plan: 1, stop: 'label'},
    ])('on $stop of FPL $plan', async ({plan, stop}) => {
        const u = await planShown(plan, 'OBS', true);
        await crsr(u.unit);
        await walkTo(u.unit, stop, stop === '1' && plan === 0 ? -1 : 1);
        const before = at(u.unit);
        await pressObs(u, 'Leg');
        expect(at(u.unit)).toEqual(before);
    });

    //The course is no field of the page: the cursor that stayed on it when the course became readable (#661) goes off, as before
    it.each(PLANS)('but the cursor on the course goes off, over FPL $plan', async ({plan}) => {
        const u = await planShown(plan, 'Leg', false);
        await pressObs(u, 'OBS');
        expect(cursorAt(u.unit)).toBe('mode');
        await setCourseRead(u, true);
        expect(cursorAt(u.unit)).toBe('mode');
        await pressObs(u, 'Leg');
        expect(cursorAt(u.unit)).toBeNull();
    });

    it('the cursor going off from the course sets a scrolled FPL 0 on the active leg', async () => {
        const u = await planShown(0, 'OBS', false);
        await crsr(u.unit);
        await walkTo(u.unit, '8');
        await crsr(u.unit);
        await crsr(u.unit);
        expect(at(u.unit)).toEqual(['mode', ['5', '6', '7', '8']]);
        await setCourseRead(u, true);
        await pressObs(u, 'Leg');
        expect(at(u.unit)).toEqual([null, ['1', '2', '3', '7']]);
    });

    it.each(PLANS)('a half-typed waypoint of FPL $plan stays open', async ({plan}) => {
        const u = await planShown(plan, 'OBS', true);
        await onRow5(u, plan);
        u.unit.panel.inner(1);
        await u.unit.ticks();
        const line = plan === 0 ? 0 : 1;
        const ident = pageRows(u.unit)[line].substring(0, 9);
        expect(ident).not.toContain('ZZTF');
        await pressObs(u, 'Leg');
        expect(pageRows(u.unit)[line].substring(0, 9)).toBe(ident);
        expect(numbers(u.unit)[line + 1]).toBe('6');
        expect(pageRows(u.unit)[line + 1]).toContain('ZZTF');
        await clr(u.unit); //The entry is live: CLR closes it, and only then would ask Del
        expect(pageRows(u.unit)[line]).toContain('5:ZZTF');
        expect(cursorAt(u.unit)).toBe('5');
    });

    it.each(PLANS)('Del XXXXX ? of FPL $plan goes, with the cursor on its row; ENT then deletes nothing', async ({plan}) => {
        const u = await planShown(plan, 'OBS', true);
        const rows = await onRow5(u, plan);
        await clr(u.unit);
        expect(cursorAt(u.unit)).toBe('Del');
        await pressObs(u, 'Leg');
        expect(at(u.unit)).toEqual(['5', rows]);
        await ent(u.unit);
        expect(idents(u.props, plan)).toEqual(SEVEN);
    });

    it('DELETE STAR? is CHANGE STAR? again', async () => {
        const u = await starHeader('OBS', true);
        await clr(u.unit);
        expect(cursorAt(u.unit)).toBe('DELETE STAR?');
        await pressObs(u, 'Leg');
        expect(cursorAt(u.unit)).toBe('CHANGE STAR?');
    });
});

describe('OBS back to Leg with the course set on the unit: the cursor goes off', () => {
    it.each(PLANS)('from a waypoint of FPL $plan, and a half-typed waypoint and Del XXXXX ? are closed', async ({plan}) => {
        for (const open of ['nothing', 'entry', 'question']) {
            const u = await planShown(plan, 'OBS', false);
            await crsr(u.unit);
            await walkTo(u.unit, '5');
            if (open === 'entry') {
                u.unit.panel.inner(1);
            } else if (open === 'question') {
                u.unit.panel.clr();
            }
            await u.unit.ticks();
            await pressObs(u, 'Leg');
            expect(cursorAt(u.unit), open).toBeNull();
            expect(pageRows(u.unit).join('|'), open).not.toMatch(/Del /);
            expect(idents(u.props, plan), open).toEqual(SEVEN);
        }
    });

    it('from CHANGE STAR? and DELETE STAR?', async () => {
        for (const presses of [0, 1]) {
            const u = await starHeader('OBS', false);
            for (let i = 0; i < presses; i++) {
                await clr(u.unit);
            }
            expect(cursorAt(u.unit)).toBe(presses === 0 ? 'CHANGE STAR?' : 'DELETE STAR?');
            await pressObs(u, 'Leg');
            expect(cursorAt(u.unit)).toBeNull();
        }
    });
});

describe('Delete FPL? stays at OBS back to Leg, wherever the course comes from (#744)', () => {
    describe.each(COURSES)('the course $course', ({read}) => {
        it.each(PLANS)('FPL $plan: the question keeps the cursor, and ENT empties the plan', async ({plan}) => {
            const u = await planShown(plan, 'OBS', read);
            await clr(u.unit);
            expect(cursorAt(u.unit)).toBe('Delete FPL?');
            await pressObs(u, 'Leg');
            expect(at(u.unit)).toEqual(['Delete FPL?', ['', '1', '2', '7']]);
            await ent(u.unit);
            expect(cursorAt(u.unit)).toBeNull();
            expect(idents(u.props, plan)).toEqual([]);
            expect(idents(u.props, 1 - plan)).toEqual(SEVEN);
        });
    });

    it('CLR then drops it, and a page that was scrolled before shows the active leg', async () => {
        const u = await planShown(0, 'OBS', false);
        await crsr(u.unit);
        await walkTo(u.unit, '8');
        await crsr(u.unit);
        expect(at(u.unit)).toEqual([null, ['5', '6', '7', '8']]);
        await clr(u.unit);
        await pressObs(u, 'Leg');
        expect(cursorAt(u.unit)).toBe('Delete FPL?');
        await clr(u.unit);
        expect(at(u.unit)).toEqual([null, ['1', '2', '3', '7']]);
        expect(idents(u.props, 0)).toEqual(SEVEN);
    });
});

describe('OBS into OBS mode with the course read from the indicator: the cursor stays, and a question of its row goes (#745)', () => {
    it.each(PLANS)('Del XXXXX ? of FPL $plan; ENT then deletes nothing', async ({plan}) => {
        const u = await planShown(plan, 'Leg', true);
        const rows = await onRow5(u, plan);
        await clr(u.unit);
        expect(cursorAt(u.unit)).toBe('Del');
        await pressObs(u, 'OBS');
        expect(at(u.unit)).toEqual(['5', rows]);
        await ent(u.unit);
        expect(idents(u.props, plan)).toEqual(SEVEN);
    });

    it('DELETE STAR? is CHANGE STAR? again', async () => {
        const u = await starHeader('Leg', true);
        await clr(u.unit);
        expect(cursorAt(u.unit)).toBe('DELETE STAR?');
        await pressObs(u, 'OBS');
        expect(cursorAt(u.unit)).toBe('CHANGE STAR?');
    });

    it.each(PLANS)('a half-typed waypoint of FPL $plan stays open', async ({plan}) => {
        const u = await planShown(plan, 'Leg', true);
        await onRow5(u, plan);
        u.unit.panel.inner(1);
        await u.unit.ticks();
        const line = plan === 0 ? 0 : 1;
        const ident = pageRows(u.unit)[line].substring(0, 9);
        expect(ident).not.toContain('ZZTF');
        await pressObs(u, 'OBS');
        expect(pageRows(u.unit)[line].substring(0, 9)).toBe(ident);
        expect(pageRows(u.unit)[line + 1]).toContain('ZZTF');
    });

    it.each(PLANS)('Delete FPL? of FPL $plan stays', async ({plan}) => {
        const u = await planShown(plan, 'Leg', true);
        await clr(u.unit);
        await pressObs(u, 'OBS');
        expect(cursorAt(u.unit)).toBe('Delete FPL?');
        expect(idents(u.props, plan)).toEqual(SEVEN);
    });
});

describe('OBS with no active waypoint: the cursor stays too, and the question of its row goes (#745)', () => {
    /** FPL 1 with seven waypoints on an empty FPL 0, so that nothing is active, in the mode given; the cursor on waypoint 5 */
    async function nothingActive(mode: 'OBS' | 'Leg', read: boolean): Promise<Unit> {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        setFlightplan(props, 1, SEVEN.map(ident => testFacility(ident)));
        await setCourseRead({unit, props}, read);
        expect(props.memory.nav.activeWaypoint.getActiveWpt()).toBeNull();
        await showFpl(unit, 1);
        if (mode === 'OBS') {
            await pressObs({unit, props}, 'OBS');
        }
        await onRow5({unit, props}, 1);
        return {unit, props};
    }

    describe.each(COURSES)('the course $course', ({read}) => {
        it.each([{from: 'Leg', to: 'OBS'}, {from: 'OBS', to: 'Leg'}] as const)('Del XXXXX ? from $from to $to', async ({from, to}) => {
            const u = await nothingActive(from, read);
            await clr(u.unit);
            expect(cursorAt(u.unit)).toBe('Del');
            await pressObs(u, to);
            expect(at(u.unit)).toEqual(['5', ['', '5', '6', '7']]);
            await ent(u.unit);
            expect(idents(u.props, 1)).toEqual(SEVEN);
        });

        it.each([{from: 'Leg', to: 'OBS'}, {from: 'OBS', to: 'Leg'}] as const)('a half-typed waypoint and Delete FPL? stay from $from to $to', async ({from, to}) => {
            const u = await nothingActive(from, read);
            u.unit.panel.inner(1);
            await u.unit.ticks();
            const ident = pageRows(u.unit)[1].substring(0, 9);
            expect(ident).not.toContain('ZZTF');
            await pressObs(u, to);
            expect(pageRows(u.unit)[1].substring(0, 9)).toBe(ident);
            await pressObs(u, from);
            await crsr(u.unit);
            await clr(u.unit);
            await pressObs(u, to);
            expect(cursorAt(u.unit)).toBe('Delete FPL?');
        });
    });
});
