import {afterEach, describe, expect, it} from 'vitest';
import {Facility} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {HeadlessUnit} from '../../harness/boot';
import {COVERS, flashLooks, HOME, loseFix, mainPage, powerCycleToFrame, poweredUnit, pressKeys} from '../../harness/pages';
import {testDatabase} from '../../harness/navdata';
import {pageMask, pageRows, showPage, testFacility} from '../../harness/waypointPages';
import {
    flightplanCursor, blankEndRow, fplRow, savedFlightplan, setFlightplan, whole, labelRow, showFpl, idents,
    rowHeads as heads, cell7,
} from '../../harness/flightplan';
import {typeIdent} from '../../harness/identEntry';
import {clearMessages, directTo, activeIdent} from '../../harness/navigation';
import {fromTo, positionOf as position, simNm as nm} from '../../harness/geo';
import {PageProps} from '../../../src/pages/Page';
import {FplPage} from '../../../src/pages/FplPage';
import {FplMakeRoomPage} from '../../../src/pages/FplMakeRoomPage';
import {WaypointConfirmPage} from '../../../src/pages/WaypointConfirmPage';
import {UserWaypointCreationPage} from '../../../src/pages/UserWaypointCreationPage';
import {DuplicateWaypointPage} from '../../../src/pages/DuplicateWaypointPage';
import {DirectToPage} from '../../../src/pages/DirectToPage';
import {Nav1Page} from '../../../src/pages/Nav1Page';
import {addUserWaypoint} from '../../harness/userWaypoints';

afterEach(() => {
    coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 0);
    coreSimEnv().magvar = () => 0;
});

// The KLN 89's flight plan pages with the cursor off (design of session 10, sections 7.1, 7.2 and 7.8; the KLN 89
// trainer, 2026-12-07, Q4 and Q5)

const LEG_FROM = '\u250C';
const LEG_TO = '\u2514';
const ARROW = '\u25B6';
const DEGREE = '\u00B0';
const BLANK = ' '.repeat(16);
/** One calculation tick of 1 s, in display ticks */
const CALCULATION = 4;

const wpt = (ident: string): Facility => testFacility(ident);

/**
 * Twenty waypoints of the test database, north of HOME: the aircraft at HOME lies just south of the first, so the engine
 * activates leg 1 to 2 (#551). The rest repeats waypoints far from HOME, so that no later leg is nearer
 */
const TWENTY = ['ZCD12', 'ZNAMD', 'ZNEAR', 'ZZAA', 'ZZTF', 'ZZSH', 'KLO', 'BADAN', 'TRA', 'ADAME', 'ZUE',
    'TRA', 'ZUE', 'TRA', 'ZUE', 'TRA', 'ZUE', 'TRA', 'ZUE', 'ADAME'];

/** The distance along a plan from waypoint `from` (an index) to waypoint `to`, leg by leg */
function along(idents: string[], from: number, to: number): number {
    let total = 0;
    for (let i = from + 1; i <= to; i++) {
        total += nm(position(wpt(idents[i - 1])), position(wpt(idents[i])));
    }
    return total;
}

/** The distance from HOME to the active waypoint `active`, then along the plan to waypoint `to` */
function toGo(idents: string[], active: number, to: number): number {
    return nm(HOME, position(wpt(idents[active]))) + along(idents, active, to);
}

/** A unit on the test database whose plan `idx` holds the waypoints, after one calculation tick, so that #551 ran */
async function planUnit(idx: number, idents: string[]): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const {unit, props} = await poweredUnit({facilities: testDatabase()});
    setFlightplan(props, idx, idents.map(wpt));
    await unit.ticks(CALCULATION);
    return {unit, props};
}

/** The OBS button and a calculation tick */
async function pressObs(unit: HeadlessUnit): Promise<void> {
    unit.panel.obs();
    await unit.ticks(CALCULATION);
}

/**
 * The OBS button, and then the cursor on the column's label: the button's mode puts the cursor on the course (or, from the
 * cursor off, CRSR does), and the outer knob goes on from there (design of session 13, sections 8.2 and 8.3)
 */
async function obsCursorOnLabel(unit: HeadlessUnit): Promise<void> {
    await pressObs(unit);
    if (cursorAt(unit) !== 'mode') {
        unit.panel.crsr();
        await unit.ticks();
    }
    expect(cursorAt(unit)).toBe('mode');
    for (let i = 0; i < 30 && cursorAt(unit) !== 'label'; i++) {
        unit.panel.outer(1);
        await unit.ticks();
    }
    expect(cursorAt(unit)).toBe('label');
}

describe('a numbered plan with the cursor off (Q4)', () => {
    it('an empty numbered plan shows Copy FPL 0? and the blank row 1 with the label', async () => {
        const {unit} = await poweredUnit({facilities: testDatabase()});
        await showPage(unit, 'FPL', 3);
        expect(pageRows(unit)).toEqual(['Copy FPL 0?     ', '  1:_____   >Dis', BLANK, BLANK]);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('FPL 3 ');
    });

    it('a numbered plan of two shows both and the blank end', async () => {
        const idents = ['KLO', 'TRA'];
        const {unit} = await planUnit(2, idents);
        await showFpl(unit, 2);
        expect(pageRows(unit)).toEqual([
            'Use? Inverted?  ',
            labelRow(' ', 1, 'KLO'),
            fplRow(' ', 2, 'TRA', whole(along(idents, 0, 1))),
            blankEndRow(3),
        ]);
    });

    it('a numbered plan of three shows all three, no blank end', async () => {
        const idents = ['KLO', 'TRA', 'ADAME'];
        const {unit} = await planUnit(2, idents);
        await showFpl(unit, 2);
        expect(pageRows(unit)).toEqual([
            'Use? Inverted?  ',
            labelRow(' ', 1, 'KLO'),
            fplRow(' ', 2, 'TRA', whole(along(idents, 0, 1))),
            fplRow(' ', 3, 'ADAME', whole(along(idents, 0, 2))),
        ]);
    });

    it('a numbered plan of 20 shows 1, 2 and 20, with no leg symbol while FPL 0 flies the same waypoints', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        setFlightplan(props, 25, TWENTY.map(wpt));
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(1);
        await showFpl(unit, 25);
        expect(pageRows(unit)).toEqual([
            'Use? Inverted?  ',
            labelRow(' ', 1, 'ZCD12'),
            fplRow(' ', 2, 'ZNAMD', whole(along(TWENTY, 0, 1))),
            fplRow(' ', 20, 'ADAME', whole(along(TWENTY, 0, 19))),
        ]);
    });

    it('shows km on SET 8', async () => {
        const idents = ['KLO', 'TRA', 'ADAME'];
        const {unit, props} = await planUnit(4, idents);
        props.userSettings.getSetting('distanceUnit').set('km');
        await showFpl(unit, 4);
        expect(pageRows(unit)[3]).toBe(fplRow(' ', 3, 'ADAME', whole(along(idents, 0, 2) * 1.852)));
    });
});

describe('FPL 0 with the cursor off (Q4, Q5)', () => {
    it('FPL 0 with one, two and three waypoints shows the blank end under them', async () => {
        const one = await planUnit(0, ['ZCD12']);
        await showFpl(one.unit, 0);
        expect(pageRows(one.unit)).toEqual([labelRow(' ', 1, 'ZCD12'), blankEndRow(2), BLANK, BLANK]);

        const two = ['ZCD12', 'ZNAMD'];
        const second = await planUnit(0, two);
        await showFpl(second.unit, 0);
        expect(pageRows(second.unit)).toEqual([
            labelRow(LEG_FROM, 1, 'ZCD12'),
            fplRow(LEG_TO, 2, 'ZNAMD', whole(toGo(two, 1, 1))),
            blankEndRow(3),
            BLANK,
        ]);

        const three = ['ZCD12', 'ZNAMD', 'ZNEAR'];
        const third = await planUnit(0, three);
        await showFpl(third.unit, 0);
        expect(pageRows(third.unit)).toEqual([
            labelRow(LEG_FROM, 1, 'ZCD12'),
            fplRow(LEG_TO, 2, 'ZNAMD', whole(toGo(three, 1, 1))),
            fplRow(' ', 3, 'ZNEAR', whole(toGo(three, 1, 2))),
            blankEndRow(4),
        ]);
    });

    it('FPL 0 follows the active leg: the from waypoint on top with leg-from, the to waypoint under it with leg-to', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(1);
        await showFpl(unit, 0);
        expect(pageRows(unit)).toEqual([
            labelRow(LEG_FROM, 1, 'ZCD12'),
            fplRow(LEG_TO, 2, 'ZNAMD', whole(toGo(TWENTY, 1, 1))),
            fplRow(' ', 3, 'ZNEAR', whole(toGo(TWENTY, 1, 2))),
            fplRow(' ', 20, 'ADAME', whole(toGo(TWENTY, 1, 19))),
        ]);
    });

    it('FPL 0 with leg 19 to 20 shows 17 to 20', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        for (let i = 0; i < 18; i++) {
            props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
        }
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(19);
        await showFpl(unit, 0);
        expect(pageRows(unit)).toEqual([
            labelRow(' ', 17, 'ZUE'),
            fplRow(' ', 18, 'TRA', ''),
            fplRow(LEG_FROM, 19, 'ZUE', ''),
            fplRow(LEG_TO, 20, 'ADAME', whole(toGo(TWENTY, 19, 19))),
        ]);
    });

    //The report of 2026-12-28, "Cursor off and the active leg": leg 5-6 of 6 shows 3 to 6, without the blank row
    it('FPL 0 with leg 5 to 6 of six keeps the last waypoint in the bottom row (#650)', async () => {
        const {unit, props} = await planUnit(0, TWENTY.slice(0, 6));
        for (let i = 0; i < 4; i++) {
            props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
        }
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(5);
        await showFpl(unit, 0);
        expect(numbers(unit)).toEqual(['3', '4', '5', '6']);
    });

    it('FPL 0 scrolls with the sequencing', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
        await unit.ticks();
        //The idents and symbols; the values follow at the next calculation tick
        expect(pageRows(unit).map(r => r.substring(0, 9))).toEqual([
            `${LEG_FROM} 2:ZNAMD`,
            `${LEG_TO} 3:ZNEAR`,
            '  4:ZZAA ',
            ' 20:ADAME',
        ]);
        expect(pageRows(unit)[0]).toBe(labelRow(LEG_FROM, 2, 'ZNAMD'));
    });

    it('FPL 0 during a Direct To to waypoint 1: row 0 empty but the label, the arrow on waypoint 1, no leg symbols', async () => {
        const idents = ['ZCD12', 'ZNAMD', 'ZNEAR'];
        const {unit, props} = await planUnit(0, idents);
        directTo(props, HOME, wpt('ZCD12'));
        await showFpl(unit, 0);
        expect(pageRows(unit)).toEqual([
            '            >Dis',
            fplRow(ARROW, 1, 'ZCD12', whole(toGo(idents, 0, 0))),
            fplRow(' ', 2, 'ZNAMD', whole(toGo(idents, 0, 1))),
            fplRow(' ', 3, 'ZNEAR', whole(toGo(idents, 0, 2))),
        ]);
    });

    // The trainer, 2026-12-27 (docs/kln89-trainer-record.md): only the FPL 0 page leaves the active waypoint unmarked
    describe('FPL 0 with one waypoint during a Direct To to it (#633)', () => {
        it('shows the waypoint on the top row beside the label, without the arrow and without an empty row above it', async () => {
            const {unit, props} = await planUnit(0, ['ZNAMD']);
            directTo(props, HOME, wpt('ZNAMD'));
            await showFpl(unit, 0);
            expect(pageRows(unit)).toEqual([labelRow(' ', 1, 'ZNAMD'), blankEndRow(2), BLANK, BLANK]);
            expect(unit.errors).toEqual([]);
        });

        it('keeps the arrow and the number 1 on ACT 1', async () => {
            const {unit, props} = await planUnit(0, ['ZNAMD']);
            directTo(props, HOME, wpt('ZNAMD'));
            await showPage(unit, 'ACT', 1);
            await unit.ticks(CALCULATION);
            expect(pageRows(unit)[0].substring(0, 9)).toBe(`${ARROW} 1 ZNAMD`);
        });

        it('shows the arrow, the distance and the empty row once a second waypoint is appended', async () => {
            const {unit, props} = await planUnit(0, ['ZNAMD']);
            directTo(props, HOME, wpt('ZNAMD'));
            await showFpl(unit, 0);
            props.memory.flightplans[0].insertLeg(1, {wpt: wpt('ZNEAR'), type: KLNLegType.USER});
            await unit.ticks(CALCULATION);
            const idents = ['ZNAMD', 'ZNEAR'];
            expect(pageRows(unit)).toEqual([
                BLANK.substring(0, 12) + '>Dis',
                fplRow(ARROW, 1, 'ZNAMD', whole(toGo(idents, 0, 0))),
                fplRow(' ', 2, 'ZNEAR', whole(toGo(idents, 0, 1))),
                blankEndRow(3),
            ]);
        });

        it('loses the arrow and the distance when the other waypoint is deleted', async () => {
            const {unit, props} = await planUnit(0, ['ZNEAR', 'ZNAMD']);
            directTo(props, HOME, wpt('ZNAMD'));
            await showFpl(unit, 0);
            expect(pageRows(unit)[1].substring(0, 9)).toBe(`${ARROW} 2:ZNAMD`);
            props.memory.flightplans[0].deleteLeg(0);
            await unit.ticks(CALCULATION);
            expect(pageRows(unit)).toEqual([labelRow(' ', 1, 'ZNAMD'), blankEndRow(2), BLANK, BLANK]);
        });

        it('with the cursor on when the other waypoint is deleted: the empty row stays, dashes beside the waypoint, until the cursor goes off', async () => {
            const {unit, props} = await planUnit(0, ['ZNAMD', 'ZNEAR']);
            directTo(props, HOME, wpt('ZNAMD'));
            await showFpl(unit, 0);
            unit.panel.crsr();
            await unit.ticks();
            props.memory.flightplans[0].deleteLeg(1);
            await unit.ticks(CALCULATION);
            expect(pageRows(unit)).toEqual([BLANK.substring(0, 12) + '>Dis', fplRow(' ', 1, 'ZNAMD', '----'), blankEndRow(2), BLANK]);
            unit.panel.crsr();
            await unit.ticks(CALCULATION);
            expect(pageRows(unit)).toEqual([labelRow(' ', 1, 'ZNAMD'), blankEndRow(2), BLANK, BLANK]);
        });

        it('a view the cursor scrolled in a longer plan is not kept once the waypoint is the only one left', async () => {
            const idents = ['ZNAMD', 'ZNEAR', 'ZZAA', 'ZZTF', 'ZZSH'];
            const {unit, props} = await planUnit(0, idents);
            directTo(props, HOME, wpt('ZNAMD'));
            await showFpl(unit, 0);
            unit.panel.crsr();
            await unit.ticks();
            for (let i = 0; i < idents.length; i++) {
                unit.panel.outer(1);
                await unit.ticks();
            }
            unit.panel.crsr();
            await unit.ticks(CALCULATION);
            expect(pageRows(unit)[0]).not.toBe(BLANK.substring(0, 12) + '>Dis'); // Precondition: the scrolled view is held
            for (let i = idents.length - 1; i > 0; i--) {
                props.memory.flightplans[0].deleteLeg(i);
            }
            await unit.ticks(CALCULATION);
            expect(pageRows(unit)).toEqual([labelRow(' ', 1, 'ZNAMD'), blankEndRow(2), BLANK, BLANK]);
        });
    });

    // The trainer, 2026-12-27: with the target deleted FPL 0 marks no row any more, and the page went back to its start;
    // the same scrolled list without the deletion stayed
    it.each([
        {deleted: true, top: '1:ZCD12'},
        {deleted: false, top: '6:ZZSH'},
    ])('a scrolled view when the cursor goes off, the Direct To target deleted before: $deleted, starts at $top', async ({deleted, top}) => {
        const {unit, props} = await planUnit(0, TWENTY.slice(0, 11));
        directTo(props, HOME, wpt('ZNEAR'));
        await showFpl(unit, 0);
        unit.panel.crsr();
        await unit.ticks();
        if (deleted) {
            props.memory.flightplans[0].deleteLeg(2);
            await unit.ticks(CALCULATION);
        }
        for (let i = 0; i < 40 && !pageRows(unit)[0].startsWith('  6:'); i++) {
            unit.panel.outer(1);
            await unit.ticks();
        }
        expect(pageRows(unit)[0].substring(0, 4)).toBe('  6:'); // Precondition: scrolled
        unit.panel.crsr();
        await unit.ticks(CALCULATION);
        expect(pageRows(unit)[0].substring(2, 9).trimEnd()).toBe(top);
        expect(unit.errors).toEqual([]);
    });

    it('FPL 0 during a Direct To to waypoint 3: the target one row below the top, the arrow on it', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        directTo(props, HOME, wpt('ZNEAR'));
        await showFpl(unit, 0);
        expect(pageRows(unit)).toEqual([
            labelRow(' ', 2, 'ZNAMD'),
            fplRow(ARROW, 3, 'ZNEAR', whole(toGo(TWENTY, 2, 2))),
            fplRow(' ', 4, 'ZZAA', whole(toGo(TWENTY, 2, 3))),
            fplRow(' ', 20, 'ADAME', whole(toGo(TWENTY, 2, 19))),
        ]);
    });

    it('FPL 0 during a Direct To off the plan shows from waypoint 1, no symbol, and ---- in every row', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        directTo(props, HOME, wpt('BAL'));
        await showFpl(unit, 0);
        expect(pageRows(unit)).toEqual([
            labelRow(' ', 1, 'ZCD12'),
            fplRow(' ', 2, 'ZNAMD', '----'),
            fplRow(' ', 3, 'ZNEAR', '----'),
            fplRow(' ', 20, 'ADAME', '----'),
        ]);
    });

    it('no leg symbol while the navigation is flagged, and ---- from the active waypoint on', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        loseFix(props);
        await unit.ticks(CALCULATION);
        expect(props.memory.nav.distToActive).toBeNull();
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(1);
        expect(pageRows(unit)).toEqual([
            labelRow(' ', 1, 'ZCD12'),
            fplRow(' ', 2, 'ZNAMD', '----'),
            fplRow(' ', 3, 'ZNEAR', '----'),
            fplRow(' ', 20, 'ADAME', '----'),
        ]);
    });

    it('no active arrow while the navigation is flagged, and the arrow back with the fix (4-8)', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        directTo(props, HOME, wpt('ZNEAR'));
        await showFpl(unit, 0);
        expect(pageRows(unit)[1].substring(0, 9)).toBe(`${ARROW} 3:ZNEAR`);

        loseFix(props);
        await unit.ticks(CALCULATION);
        expect(props.memory.nav.distToActive).toBeNull();
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(2);
        expect(pageRows(unit)).toEqual([
            labelRow(' ', 2, 'ZNAMD'),
            fplRow(' ', 3, 'ZNEAR', '----'),
            fplRow(' ', 4, 'ZZAA', '----'),
            fplRow(' ', 20, 'ADAME', '----'),
        ]);

        props.gps.gpsSatComputer.acquireAndUseSatellites();
        await unit.ticks(2 * CALCULATION);
        expect(props.gps.isValid()).toBe(true);
        expect(pageRows(unit)[1]).toBe(fplRow(ARROW, 3, 'ZNEAR', whole(toGo(TWENTY, 2, 2))));
    });

    it('FPL 0 with no leg active: from waypoint 1, every value dashed, no symbol', async () => {
        //Without a fix the engine activates no leg again once the active waypoint is forgotten
        const {unit, props} = await planUnit(0, TWENTY);
        loseFix(props);
        props.memory.nav.activeWaypoint.forgetAll();
        await showFpl(unit, 0);
        expect(props.memory.nav.activeWaypoint.getActiveWpt()).toBeNull();
        expect(pageRows(unit)).toEqual([
            labelRow(' ', 1, 'ZCD12'),
            fplRow(' ', 2, 'ZNAMD', '----'),
            fplRow(' ', 3, 'ZNEAR', '----'),
            fplRow(' ', 20, 'ADAME', '----'),
        ]);
    });

    it('the column of FPL 0: nothing before the active waypoint, the distance to go beside it, cumulative after it', async () => {
        const three = ['ZCD12', 'ZNAMD', 'ZNEAR'];
        const {unit, props} = await planUnit(0, three);
        props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
        await showFpl(unit, 0);
        //Leg 2 to 3: the whole plan fits, so waypoint 1 keeps the top row with the label; waypoint 2, the from
        //waypoint, shows nothing
        expect(pageRows(unit)).toEqual([
            labelRow(' ', 1, 'ZCD12'),
            fplRow(LEG_FROM, 2, 'ZNAMD', ''),
            fplRow(LEG_TO, 3, 'ZNEAR', whole(toGo(three, 2, 2))),
            blankEndRow(4),
        ]);
    });

    it('in km on SET 8', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        props.userSettings.getSetting('distanceUnit').set('km');
        await showFpl(unit, 0);
        expect(pageRows(unit).slice(1)).toEqual([
            fplRow(LEG_TO, 2, 'ZNAMD', whole(toGo(TWENTY, 1, 1) * 1.852)),
            fplRow(' ', 3, 'ZNEAR', whole(toGo(TWENTY, 1, 2) * 1.852)),
            fplRow(' ', 20, 'ADAME', whole(toGo(TWENTY, 1, 19) * 1.852)),
        ]);
    });
});

describe('the list rows under Delete FPL? on FPL 0 (the trainer, Q8)', () => {
    it('FPL 0 with three rows under the question: the rows move down one, the label to row 1, and back', async () => {
        const {unit} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        const list = (mainPage(unit).getPage() as FplPage).children.get('list');
        await clr(unit);
        expect(list.getRows()).toBe(3);
        expect(pageRows(unit)).toEqual([
            'Delete FPL?     ',
            labelRow(LEG_FROM, 1, 'ZCD12'),
            fplRow(LEG_TO, 2, 'ZNAMD', whole(toGo(TWENTY, 1, 1))),
            fplRow(' ', 20, 'ADAME', whole(toGo(TWENTY, 1, 19))),
        ]);

        await clr(unit);
        expect(list.getRows()).toBe(4);
        expect(pageRows(unit)).toEqual([
            labelRow(LEG_FROM, 1, 'ZCD12'),
            fplRow(LEG_TO, 2, 'ZNAMD', whole(toGo(TWENTY, 1, 1))),
            fplRow(' ', 3, 'ZNEAR', whole(toGo(TWENTY, 1, 2))),
            fplRow(' ', 20, 'ADAME', whole(toGo(TWENTY, 1, 19))),
        ]);
    });

    //The report of 2026-12-28, D: the rows under the question start at waypoint 1, whatever leg is active (#648)
    it('FPL 0 with leg 19 to 20 shows waypoint 1 under the question, and 17 to 20 after it', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        for (let i = 0; i < 18; i++) {
            props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
        }
        await showFpl(unit, 0);
        const list = (mainPage(unit).getPage() as FplPage).children.get('list');
        await clr(unit);
        expect(pageRows(unit)).toEqual([
            'Delete FPL?     ',
            labelRow(' ', 1, 'ZCD12'),
            fplRow(' ', 2, 'ZNAMD', ''),
            fplRow(LEG_TO, 20, 'ADAME', whole(toGo(TWENTY, 19, 19))),
        ]);
        expect(list.topRowIdx()).toBe(0);

        await clr(unit);
        expect(numbers(unit)).toEqual(['17', '18', '19', '20']);
    });
});

describe('the column choices', () => {
    it('are Dis on FPL 0 and on the numbered plans after a power cycle (4-13)', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        props.memory.fplColumn.fpl0 = 'ete';
        props.memory.fplColumn.numbered = 'dtk';
        await showFpl(unit, 0);
        expect(pageRows(unit)[0].substring(12)).toBe('>ETE');

        await powerCycleToFrame(unit);
        expect(props.memory.fplColumn).toEqual({fpl0: 'dis', numbered: 'dis'});
        await showFpl(unit, 0);
        expect(pageRows(unit)[0].substring(12)).toBe('>Dis');
    });
});

describe('the FPL pages in the page tree', () => {
    it('the inner knob with the cursor off pages FPL 0 to FPL 25 and back to FPL 0', async () => {
        const {unit} = await poweredUnit({facilities: testDatabase()});
        await showPage(unit, 'FPL', 0);
        const ids: string[] = [];
        for (let i = 0; i < 26; i++) {
            unit.panel.inner(1);
            await unit.ticks();
            ids.push(unit.screen.text()[3].substring(0, 6));
            expect(mainPage(unit).getPage().pageNumber).toBe((i + 1) % 26);
        }
        expect(ids[0]).toBe('FPL 1 ');
        expect(ids[24]).toBe('FPL 25');
        expect(ids[25]).toBe('FPL 0 ');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(unit.screen.text()[3].substring(0, 6)).toBe('FPL 25');
    });
});

/** The label of the column on the page area's row: `>` and the choice's name, cells 19 to 22 */
function labelOn(unit: HeadlessUnit, row: number): string {
    return pageRows(unit)[row].substring(12);
}

/**
 * Puts the cursor on the column's label of the plan shown, from the cursor off: CRSR, and on a numbered plan with
 * waypoints, which CRSR puts on `Use?`, the outer knob past the whole header and row 1
 */
async function cursorOnLabel(unit: HeadlessUnit): Promise<void> {
    unit.panel.crsr();
    await unit.ticks();
    if (cursorAt(unit) === 'Use?') {
        unit.panel.outer(3);
        await unit.ticks();
    }
    expect(cursorAt(unit)).toBe('label');
}

/**
 * A header on the top row under the cursor, as the cells it underlines read: `Use?`, `Use? Inverted?`, `Copy FPL 0?`
 */
const {cursorAt, walk, walkTo} = flightplanCursor((row, mask, line) => {
    const header = /^[UB]+/.exec(mask);
    return line === 0 && header !== null && !/[UB]/.test(mask.substring(header[0].length)) ? row.substring(0, header[0].length) : null;
});

/** CLR, and a display tick */
async function clr(unit: HeadlessUnit, times = 1): Promise<void> {
    for (let i = 0; i < times; i++) {
        unit.panel.clr();
    }
    await unit.ticks();
}

/** A bearing as the unit shows it, three cells blank-padded and the degree sign; computed here, not by the unit */
function bearing(deg: number): string {
    return `${String(Math.round(((deg % 360) + 360) % 360) % 360).padStart(3, ' ')}${DEGREE}`;
}

/** h:mm of a time in seconds, the minutes truncated, `:ss` below a minute; computed here, not by the unit */
function hmm(seconds: number): string {
    if (seconds < 60) {
        return `:${String(Math.floor(seconds)).padStart(2, '0')}`;
    }
    const minutes = Math.floor(seconds / 60);
    return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
}

/** HHMM in UTC of a time in ms; computed here, not by the unit's zones */
function hhmm(utcMs: number): string {
    const date = new Date(utcMs);
    return String(date.getUTCHours()).padStart(2, '0') + String(date.getUTCMinutes()).padStart(2, '0');
}

describe('the column with the cursor on the label (4-4, 4-13; the trainer, Q2, Q5, Q7 and Follow-up 2)', () => {
    it('CLR on the label cycles Dis, ETE, UTC, Dtk and back on FPL 0', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        await cursorOnLabel(unit);
        const labels = [labelOn(unit, 0)];
        for (let i = 0; i < 4; i++) {
            await clr(unit);
            labels.push(labelOn(unit, 0));
        }
        expect(labels).toEqual(['>Dis', '>ETE', '>UTC', '>Dtk', '>Dis']);
        expect(props.memory.fplColumn.fpl0).toBe('dis');
        expect(mainPage(unit).getPage().isCursorActive()).toBe(true);
    });

    it('Delete in keyboard mode is CLR on the label; a letter does nothing there', async () => {
        const {unit} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        unit.panel.keyboard();
        await unit.ticks();
        expect(unit.screen.text()[3].substring(0, 6)).toBe('*KYBD*');
        expect(labelOn(unit, 0)).toBe('>Dis');
        unit.panel.key('Delete');
        await unit.ticks();
        expect(labelOn(unit, 0)).toBe('>ETE');
        unit.panel.type('A');
        await unit.ticks();
        expect(labelOn(unit, 0)).toBe('>ETE');
        expect(mainPage(unit).getPage().pageNumber).toBe(0);
    });

    it('in OBS mode the fourth choice reads OBS', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        directTo(props, HOME, wpt('ZNEAR'));
        await showFpl(unit, 0);
        await obsCursorOnLabel(unit);
        expect(props.modeController.isObsModeActive()).toBe(true);
        await clr(unit, 3);
        expect(labelOn(unit, 0)).toBe('>OBS');
        await clr(unit);
        expect(labelOn(unit, 0)).toBe('>Dis');
    });

    describe('in OBS mode, by the button (session 13, 7.3 and 3b)', () => {
        /** FPL 0 with leg 1 to 2 active at a groundspeed, the unit in OBS mode by the button, the cursor on the column's label */
        async function inObs(knots: number): Promise<{ unit: HeadlessUnit, props: PageProps }> {
            coreSimEnv().magvar = () => 0;
            const {unit, props} = await planUnit(0, TWENTY);
            coreSimEnv().sim.set('GROUND VELOCITY', 'knots', knots);
            await showFpl(unit, 0);
            await unit.ticks(2 * CALCULATION);
            expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(1);
            await obsCursorOnLabel(unit);
            expect(props.modeController.isObsModeActive()).toBe(true);
            expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(1);
            return {unit, props};
        }

        it('every choice has a value on the active row only, with the arrow in cell 7 and no FROM mark on the row before', async () => {
            const knots = 30;
            const {unit, props} = await inObs(knots);
            const active = toGo(TWENTY, 1, 1) / knots * 3600;
            expect(active % 60).toBeGreaterThan(3);
            expect(active % 60).toBeLessThan(57);
            const now = props.clock.now().getTimestamp();
            const expected: [string, string][] = [
                ['>Dis', whole(toGo(TWENTY, 1, 1))],
                ['>ETE', hmm(active)],
                ['>UTC', hhmm(now + active * 1000)],
                ['>OBS', bearing(fromTo(HOME, position(wpt('ZNAMD'))).bearing)],
            ];
            //The cursor is on the label: waypoint 1, the row before the active waypoint, is the label's row. Leg mode would
            //show LEG_FROM there, LEG_TO beside waypoint 2 and values on all rows
            for (const [label, value] of expected) {
                expect(labelOn(unit, 0)).toBe(label);
                expect(pageRows(unit)).toEqual([
                    fplRow(' ', 1, 'ZCD12', '').substring(0, 12) + label,
                    fplRow(ARROW, 2, 'ZNAMD', value),
                    fplRow(' ', 3, 'ZNEAR', ''),
                    fplRow(' ', 20, 'ADAME', ''),
                ]);
                await clr(unit);
            }
            expect(labelOn(unit, 0)).toBe('>Dis');
        });

        it('after OBS to Leg the later rows have their values again', async () => {
            const {unit, props} = await inObs(30);
            expect(pageRows(unit)[2]).toBe(fplRow(' ', 3, 'ZNEAR', ''));
            await pressObs(unit);
            expect(props.modeController.isObsModeActive()).toBe(false);
            //OBS to Leg on the TO side flies a Direct To to the waypoint (its arrow stays); the later rows have their values
            expect(pageRows(unit).slice(1)).toEqual([
                fplRow(ARROW, 2, 'ZNAMD', whole(toGo(TWENTY, 1, 1))),
                fplRow(' ', 3, 'ZNEAR', whole(toGo(TWENTY, 1, 2))),
                fplRow(' ', 20, 'ADAME', whole(toGo(TWENTY, 1, 19))),
            ]);
        });
    });

    it('a numbered plan keeps its column in OBS mode (the rules of FPL 0 are not its own)', async () => {
        const {unit} = await planUnit(2, ['KLO', 'TRA', 'ADAME']);
        await showFpl(unit, 2);
        const before = pageRows(unit);
        await pressObs(unit);
        expect(pageRows(unit)).toEqual(before);
    });

    it('the title of a numbered plan stays Dtk in OBS mode, over the courses of its legs, while FPL 0 reads OBS (the trainer, 2027-01-01; #663)', async () => {
        const {unit, props} = await planUnit(2, ['KLO', 'TRA', 'ADAME']);
        setFlightplan(props, 0, TWENTY.map(wpt)); //An active waypoint, without which OBS mode shows no course
        await unit.ticks(CALCULATION);
        await showFpl(unit, 2);
        await cursorOnLabel(unit);
        await clr(unit);
        unit.panel.crsr();
        await unit.ticks();
        const before = pageRows(unit);
        expect(labelOn(unit, 1)).toBe('>Dtk'); // Precondition

        await pressObs(unit);
        expect(props.modeController.isObsModeActive()).toBe(true); // Precondition
        expect(cursorAt(unit)).toBe('mode'); // Precondition: the selected course shows
        expect(pageRows(unit)).toEqual(before);

        //CLR steps the title in OBS mode as in Leg mode
        unit.panel.outer(4); //From the course over Use?, the whole header and row 1
        await unit.ticks();
        expect(cursorAt(unit)).toBe('label'); // Precondition
        await clr(unit);
        expect(labelOn(unit, 1)).toBe('>Dis');
        await clr(unit);
        expect(labelOn(unit, 1)).toBe('>Dtk');

        //FPL 0 in the same mode
        props.memory.fplColumn.fpl0 = 'dtk';
        unit.panel.crsr();
        await showFpl(unit, 0);
        expect(labelOn(unit, 0)).toBe('>OBS');
    });

    it('a numbered plan cycles Dis and Dtk, and all numbered plans share the choice', async () => {
        const {unit, props} = await planUnit(2, ['KLO', 'TRA']);
        await showFpl(unit, 2);
        await cursorOnLabel(unit);
        expect(labelOn(unit, 1)).toBe('>Dis');
        await clr(unit);
        expect(labelOn(unit, 1)).toBe('>Dtk');
        await clr(unit);
        expect(labelOn(unit, 1)).toBe('>Dis');
        await clr(unit);
        expect(labelOn(unit, 1)).toBe('>Dtk');

        unit.panel.crsr();
        await showFpl(unit, 3);
        expect(pageRows(unit)[1]).toBe('  1:_____   >Dtk');
        expect(props.memory.fplColumn).toEqual({fpl0: 'dis', numbered: 'dtk'});
    });

    it('the choice survives a page change and is Dis after a power cycle', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        await cursorOnLabel(unit);
        await clr(unit);
        unit.panel.crsr();
        await showPage(unit, 'NAV', 1);
        await showFpl(unit, 0);
        expect(labelOn(unit, 0)).toBe('>ETE');

        await powerCycleToFrame(unit);
        await showFpl(unit, 0);
        expect(labelOn(unit, 0)).toBe('>Dis');
        expect(props.memory.fplColumn.fpl0).toBe('dis');
    });

    it('the inner knob on the ETA label steps the zone to GST and back, the cursor on the label', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        await cursorOnLabel(unit);
        await clr(unit, 2);
        expect(labelOn(unit, 0)).toBe('>UTC');
        unit.panel.inner(1);
        await unit.ticks();
        expect(labelOn(unit, 0)).toBe('>GST');
        expect(props.timezones.current().code).toBe('GST');
        expect(pageMask(unit)[0]).toBe('.............UUU');
        expect(mainPage(unit).getPage().pageNumber).toBe(0);

        unit.panel.inner(-1);
        await unit.ticks();
        expect(labelOn(unit, 0)).toBe('>UTC');
        expect(pageMask(unit)[0]).toBe('.............UUU');
        unit.panel.inner(-1);
        await unit.ticks();
        //Back past UTC to the last zone, LCL, as SET 2's field wraps
        expect(labelOn(unit, 0)).toBe('>LCL');

        unit.panel.inner(2);
        unit.panel.crsr();
        await showPage(unit, 'SET', 2);
        expect(pageRows(unit)[1].substring(13)).toBe('GST');
    });

    it('the inner knob does nothing on Dis', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        await cursorOnLabel(unit);
        const rows = pageRows(unit);
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.inner(-2);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(rows);
        expect(props.timezones.current().code).toBe('UTC');
        expect(mainPage(unit).getPage().pageNumber).toBe(0);
        expect(pageMask(unit)[0]).toBe('.............UUU');
    });

    it('the label under the cursor: > steady, the name dark on the dark tick, the underline lit', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        clearMessages(props);
        await cursorOnLabel(unit);
        const looks = await flashLooks(unit);
        const plain = '.'.repeat(16);
        expect(looks.text[0].substring(19)).toBe('>Dis');
        expect(looks.lit.map(row => row.substring(7))).toEqual(['.............UUU', plain, plain, plain]);
        expect(looks.dark.map(row => row.substring(7))).toEqual(['.............uuu', plain, plain, plain]);

        unit.panel.crsr();
        await unit.ticks();
        expect(pageMask(unit).join('')).not.toMatch(/[UuB]/);
    });

    it('values of every choice at a groundspeed, and dashed at 0 kt (Q5)', async () => {
        const knots = 30;
        const {unit, props} = await planUnit(0, TWENTY);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', knots);
        await showFpl(unit, 0);
        await unit.ticks(2 * CALCULATION);
        await cursorOnLabel(unit);
        await clr(unit);
        //The active waypoint 2 and the later 3: the time to go at the groundspeed
        const active = toGo(TWENTY, 1, 1) / knots * 3600;
        const later = toGo(TWENTY, 1, 2) / knots * 3600;
        //Away from a minute's edge, so that the rounding of the distances cannot change the minute
        for (const seconds of [active, later]) {
            expect(seconds % 60).toBeGreaterThan(3);
            expect(seconds % 60).toBeLessThan(57);
        }
        expect(labelOn(unit, 0)).toBe('>ETE');
        expect(pageRows(unit)[1]).toBe(fplRow(LEG_TO, 2, 'ZNAMD', hmm(active)));
        expect(pageRows(unit)[2]).toBe(fplRow(' ', 3, 'ZNEAR', hmm(later)));

        await clr(unit);
        const now = props.clock.now().getTimestamp();
        expect(labelOn(unit, 0)).toBe('>UTC');
        expect(pageRows(unit)[1]).toBe(fplRow(LEG_TO, 2, 'ZNAMD', hhmm(now + active * 1000)));
        expect(pageRows(unit)[2]).toBe(fplRow(' ', 3, 'ZNEAR', hhmm(now + later * 1000)));

        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 0);
        await unit.ticks(2 * CALCULATION);
        expect(pageRows(unit)[1]).toBe(fplRow(LEG_TO, 2, 'ZNAMD', '----'));
        expect(pageRows(unit)[2]).toBe(fplRow(' ', 3, 'ZNEAR', '----'));
        await clr(unit, 3);
        expect(labelOn(unit, 0)).toBe('>ETE');
        expect(pageRows(unit)[1]).toBe(fplRow(LEG_TO, 2, 'ZNAMD', '--:--'));
        expect(pageRows(unit)[2]).toBe(fplRow(' ', 3, 'ZNEAR', '--:--'));
    });

    it('Dtk beside the active waypoint is the active leg\'s DTK, beside the later ones their own legs\' (#297)', async () => {
        //The variation 5 east everywhere: a magnetic course is the true one less 5
        coreSimEnv().magvar = () => 5;
        const {unit, props} = await planUnit(0, TWENTY);
        directTo(props, HOME, wpt('KLO'));
        await showFpl(unit, 0);
        await cursorOnLabel(unit);
        await clr(unit, 3);
        expect(labelOn(unit, 0)).toBe('>Dtk');
        const direct = fromTo(HOME, position(wpt('KLO'))).bearing - 5;
        const leg = fromTo(position(wpt('ZZSH')), position(wpt('KLO'))).bearing - 5;
        //The Direct To's course differs from the plan leg's into the same waypoint, so that the test tells them apart
        expect(bearing(direct)).not.toBe(bearing(leg));
        expect(pageRows(unit).slice(1)).toEqual([
            fplRow(ARROW, 7, 'KLO', bearing(direct)),
            fplRow(' ', 8, 'BADAN', bearing(fromTo(position(wpt('KLO')), position(wpt('BADAN'))).bearing - 5)),
            fplRow(' ', 20, 'ADAME', bearing(fromTo(position(wpt('ZUE')), position(wpt('ADAME'))).bearing - 5)),
        ]);
    });

    it('OBS beside the active waypoint, nothing beside the others (session 13, 3b)', async () => {
        coreSimEnv().magvar = () => 0;
        const {unit, props} = await planUnit(0, TWENTY);
        directTo(props, HOME, wpt('ZNEAR'));
        await showFpl(unit, 0);
        await obsCursorOnLabel(unit);
        await clr(unit, 3);
        expect(labelOn(unit, 0)).toBe('>OBS');
        expect(await walk(unit, -2)).toEqual(['2', '1']); //So that waypoint 2 stands under the label's row
        //The course the button lays: the Direct To's bearing, the variation 0 everywhere
        const course = fromTo(HOME, position(wpt('ZNEAR'))).bearing;
        expect(pageRows(unit).slice(1)).toEqual([
            fplRow(' ', 2, 'ZNAMD', ''),
            fplRow(ARROW, 3, 'ZNEAR', bearing(course)),
            fplRow(' ', 20, 'ADAME', ''),
        ]);
    });

    it('an off-plan Direct To in OBS mode: every value blank (Q7)', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        directTo(props, HOME, wpt('BAL'));
        await showFpl(unit, 0);
        await obsCursorOnLabel(unit);
        for (const label of ['>Dis', '>ETE', '>UTC', '>OBS']) {
            expect(labelOn(unit, 0)).toBe(label);
            expect(pageRows(unit).slice(1)).toEqual([
                fplRow(' ', 2, 'ZNAMD', ''),
                fplRow(' ', 3, 'ZNEAR', ''),
                fplRow(' ', 20, 'ADAME', ''),
            ]);
            await clr(unit);
        }
    });
});

/** The numbers of the page area's rows that show a waypoint or the blank end, top first; '' for another row */
function numbers(unit: HeadlessUnit): string[] {
    return pageRows(unit).map(row => /^.[ \d]\d:/.test(row) ? row.substring(1, 3).trim() : '');
}

/** The numbers 'from' to 'to', as cursorAt names the rows */
function range(from: number, to: number): string[] {
    return Array.from({length: to - from + 1}, (_, i) => String(from + i));
}

describe('the cursor and the outer knob (design 7.2, 7.3; the trainer, Q2, Q3 and Q4)', () => {
    it('CRSR on FPL 0 with waypoints goes to the label, on an empty FPL 0 to the blank row 1', async () => {
        const {unit} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        unit.panel.crsr();
        await unit.ticks();
        expect(pageMask(unit)).toEqual(['.............UUU', '.'.repeat(16), '.'.repeat(16), '.'.repeat(16)]);
        expect(numbers(unit)).toEqual(['1', '2', '3', '20']);
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorAt(unit)).toBeNull();

        const empty = await poweredUnit({facilities: testDatabase()});
        await showFpl(empty.unit, 0);
        empty.unit.panel.crsr();
        await empty.unit.ticks();
        //The trainer, Q2: `1:_____   >Dis` with cells 11 to 15 underlined
        expect(pageRows(empty.unit)[0]).toBe('  1:_____   >Dis');
        expect(pageMask(empty.unit)).toEqual(['....UUUUU.......', '.'.repeat(16), '.'.repeat(16), '.'.repeat(16)]);
    });

    it('CRSR during a Direct To off the plan goes to the label too', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        directTo(props, HOME, wpt('BAL'));
        await showFpl(unit, 0);
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorAt(unit)).toBe('label');
    });

    it('CRSR during a Direct To to waypoint 1 goes to the label over the empty row, and the knob goes on to waypoint 1', async () => {
        const {unit, props} = await planUnit(0, ['ZCD12', 'ZNAMD', 'ZNEAR']);
        directTo(props, HOME, wpt('ZCD12'));
        await showFpl(unit, 0);
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorAt(unit)).toBe('label');
        //The empty row is no stop: counter-clockwise the cursor goes on to Leg, the mode field of the frame (design of
        //session 13, section 8.3), and clockwise from it back to the label
        expect(await walk(unit, -2)).toEqual(['mode', 'mode']);
        expect(await walk(unit, 6)).toEqual(['label', '1', '2', '3', '4', '4']);
        expect(numbers(unit)).toEqual(['1', '2', '3', '4']);
    });

    it('CRSR on a numbered plan goes to Use?, on an empty one to the blank row 1, and Copy FPL 0? is the stop before it', async () => {
        const {unit} = await planUnit(1, TWENTY);
        await showFpl(unit, 1);
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorAt(unit)).toBe('Use?');
        //` Inverted?` without the cursor
        expect(pageMask(unit)[0].substring(4)).toBe('.'.repeat(12));

        const empty = await poweredUnit({facilities: testDatabase()});
        await showFpl(empty.unit, 2);
        empty.unit.panel.crsr();
        await empty.unit.ticks();
        expect(pageRows(empty.unit).slice(0, 2)).toEqual(['Copy FPL 0?     ', '  1:_____   >Dis']);
        expect(pageMask(empty.unit)).toEqual(['.'.repeat(16), '....UUUUU.......', '.'.repeat(16), '.'.repeat(16)]);
        //The trainer, Q9: one click counter-clockwise reaches Copy FPL 0?, the page's first stop; before it Leg, the mode
        //field of the frame (design of session 13, section 8.3)
        expect(await walk(empty.unit, -2)).toEqual(['Copy FPL 0?', 'mode']);
        expect(await walk(empty.unit, 4)).toEqual(['Copy FPL 0?', '1', 'label', 'label']);
    });

    //The label over the empty row: the trainer, 2026-12-10, q5-fpl0-or1. With that row scrolled away the top row is waypoint 1:
    //not read, the same rule as from the course (#667)
    it('during a Direct To to waypoint 1, clockwise from Leg the cursor goes to the label over the empty row, and to waypoint 1 where that row is scrolled away', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        directTo(props, HOME, wpt('ZCD12'));
        await showFpl(unit, 0);
        unit.panel.crsr();
        await unit.ticks();
        expect(await walk(unit, -1)).toEqual(['mode']);
        expect(await walk(unit, 1)).toEqual(['label']);
        expect(pageRows(unit)[0]).toBe(BLANK.substring(0, 12) + '>Dis');
        expect(numbers(unit)).toEqual(['', '1', '2', '20']);
        expect(await walk(unit, 1)).toEqual(['1']);
        await walk(unit, 5);
        //Back up to Leg: the cursor's scroll leaves waypoint 1 on the top row, the empty row above it scrolled away
        for (let i = 0; i < 12 && cursorAt(unit) !== 'mode'; i++) {
            await walk(unit, -1);
        }
        expect(cursorAt(unit)).toBe('mode');
        expect(numbers(unit)).toEqual(['1', '2', '3', '20']);
        expect(await walk(unit, 1)).toEqual(['1']);
        expect(numbers(unit)).toEqual(['1', '2', '3', '20']);
        expect(await walk(unit, -1)).toEqual(['mode']);
    });

    it('the outer knob on FPL 0: Leg, row 1, the label, row 2 ... row 20, and no wrap at either end', async () => {
        const {unit} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        unit.panel.crsr();
        await unit.ticks();
        //Before row 1 the mode field of the frame, Leg (design of session 13, section 8.3)
        expect(await walk(unit, -3)).toEqual(['1', 'mode', 'mode']);
        expect(await walk(unit, 22)).toEqual(['1', 'label', ...range(2, 20), '20']);
        expect(numbers(unit)).toEqual(['17', '18', '19', '20']);
        expect(mainPage(unit).getPage().pageNumber).toBe(0);
        //Back from 20 (17 on top): 19 and 18 below the top row, the label after the top row, then the top row and up
        expect(await walk(unit, -21)).toEqual(['19', '18', 'label', ...range(1, 17).reverse(), 'mode']);
        expect(numbers(unit)).toEqual(['1', '2', '3', '20']);
    });

    it('clockwise the cursor goes down to screen row 2, then rows 0 to 2 scroll and row 3 keeps waypoint 20', async () => {
        const {unit} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        unit.panel.crsr();
        await unit.ticks();
        expect(await walk(unit, 1)).toEqual(['2']);
        expect(numbers(unit)).toEqual(['1', '2', '3', '20']);
        expect(await walk(unit, 1)).toEqual(['3']);
        expect(numbers(unit)).toEqual(['1', '2', '3', '20']);
        expect(await walk(unit, 1)).toEqual(['4']);
        expect(numbers(unit)).toEqual(['2', '3', '4', '20']);
        //The trainer's q3-f0-or4, the fourth click from the label: rows 3, 4, 5 and 20, the cursor on 5 in screen row 2,
        //the label on the top row
        expect(await walk(unit, 1)).toEqual(['5']);
        expect(pageRows(unit)[0].substring(0, 4)).toBe('  3:');
        expect(pageRows(unit)[0].substring(12)).toBe('>Dis');
        expect(numbers(unit)).toEqual(['3', '4', '5', '20']);
        expect(pageMask(unit)[2]).toBe('....UUUUU.......');
        //Down to the last waypoint, which row 3 keeps until the cursor reaches it there
        await walk(unit, 13);
        expect(numbers(unit)).toEqual(['16', '17', '18', '20']);
        expect(await walk(unit, 1)).toEqual(['19']);
        expect(numbers(unit)).toEqual(['17', '18', '19', '20']);
        expect(pageMask(unit)[2]).toBe('....UUUUU.......');
        expect(await walk(unit, 1)).toEqual(['20']);
        expect(numbers(unit)).toEqual(['17', '18', '19', '20']);
        expect(pageMask(unit)[3]).toBe('....UUUUU.......');
    });

    it('counter-clockwise from 6 with 5 on top: the label, then 5, then 4', async () => {
        const {unit} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        unit.panel.crsr();
        await unit.ticks();
        await walk(unit, 6);
        expect(numbers(unit)).toEqual(['5', '6', '7', '20']);
        expect(await walk(unit, -1)).toEqual(['6']);
        expect(numbers(unit)).toEqual(['5', '6', '7', '20']);
        expect(await walk(unit, -1)).toEqual(['label']);
        expect(await walk(unit, -1)).toEqual(['5']);
        expect(numbers(unit)).toEqual(['5', '6', '7', '20']);
        expect(pageMask(unit)[0]).toBe('....UUUUU.......');
        //The cursor stays on the top row, and the rows scroll down
        expect(await walk(unit, -1)).toEqual(['4']);
        expect(numbers(unit)).toEqual(['4', '5', '6', '20']);
        expect(pageMask(unit)[0]).toBe('....UUUUU.......');
        expect(await walk(unit, 1)).toEqual(['label']);
    });

    //The report of 2026-12-28 (docs/kln89-trainer-data/2026-12-28/report-fpl-window.md), "Control: the outer knob from the
    //course when it is NOT readable"
    describe('in OBS mode clockwise from the course the cursor goes to the top row of FPL 0 and nothing scrolls (#667)', () => {
        /** FPL 0 with seven waypoints in OBS mode to waypoint `active`, the cursor on the course over the row `top` on top */
        async function courseUnit(active: number, top: number | null): Promise<HeadlessUnit> {
            const {unit, props} = await planUnit(0, TWENTY.slice(0, 7));
            directTo(props, HOME, wpt(TWENTY[active - 1]));
            props.modeController.switchToEnrObsMode();
            await showFpl(unit, 0);
            if (top !== null) {
                unit.panel.crsr();
                await unit.ticks();
                await walkTo(unit, String(Math.min(top + 3, 8)));
                for (let i = 0; i < 10 && numbers(unit)[0] !== String(top); i++) {
                    await walk(unit, -1);
                }
                unit.panel.crsr();
                await unit.ticks();
            }
            unit.panel.crsr();
            await unit.ticks();
            expect(cursorAt(unit)).toBe('mode');
            return unit;
        }

        it.each([
            {view: 'scrolled to the end', active: 2, top: 5, rows: ['5', '6', '7', '8']},
            {view: 'scrolled to the middle', active: 2, top: 4, rows: ['4', '5', '6', '7']},
            {view: 'the view on an active waypoint further down', active: 4, top: null, rows: ['3', '4', '5', '7']},
        ])('$view; counter-clockwise from there the row above scrolls in, not the course', async ({active, top, rows}) => {
            const unit = await courseUnit(active, top);
            expect(numbers(unit)).toEqual(rows);
            expect(await walk(unit, 1)).toEqual([rows[0]]);
            expect(numbers(unit)).toEqual(rows);
            const above = String(Number(rows[0]) - 1);
            expect(await walk(unit, -1)).toEqual([above]);
            expect(numbers(unit).slice(0, 2)).toEqual([above, rows[0]]);
            expect(await walk(unit, 2)).toEqual(['label', rows[0]]);
            expect(unit.errors).toEqual([]);
        });

        it('the page at its top: waypoint 1, and back on the course', async () => {
            const unit = await courseUnit(2, null);
            expect(numbers(unit)).toEqual(['1', '2', '3', '7']);
            expect(await walk(unit, 1)).toEqual(['1']);
            expect(numbers(unit)).toEqual(['1', '2', '3', '7']);
            expect(await walk(unit, -1)).toEqual(['mode']);
            expect(await walk(unit, 2)).toEqual(['1', 'label']);
            expect(numbers(unit)).toEqual(['1', '2', '3', '7']);
        });

        //Not read with the blank row on top; the rule of the top row
        it('the blank row alone on the page: onto it', async () => {
            const {unit, props} = await planUnit(0, TWENTY.slice(0, 5));
            directTo(props, HOME, wpt('KLO'));
            props.modeController.switchToEnrObsMode();
            await showFpl(unit, 0);
            unit.panel.crsr();
            await unit.ticks();
            await walkTo(unit, '6');
            props.memory.flightplans[0].deleteLeg(4);
            props.memory.flightplans[0].deleteLeg(3);
            props.memory.flightplans[0].deleteLeg(2);
            await unit.ticks();
            const rows = ['3', '', '', ''];
            expect(numbers(unit)).toEqual(rows);
            unit.panel.crsr();
            await unit.ticks();
            unit.panel.crsr();
            await unit.ticks();
            expect([cursorAt(unit), numbers(unit)]).toEqual(['mode', rows]);
            expect(await walk(unit, 1)).toEqual(['3']);
            expect(numbers(unit)).toEqual(rows);
        });
    });

    //The report of 2026-12-28, "Covering pages, and the course field", B
    describe('the course becomes readable from the indicator under the cursor (#661)', () => {
        /** The course readable, 300 at the indicator, one calculation tick later */
        async function readable(unit: HeadlessUnit, props: PageProps): Promise<void> {
            coreSimEnv().sim.set('GPS DRIVES NAV1', 'bool', true);
            coreSimEnv().sim.set('NAV OBS:1', 'degrees', 300);
            await unit.ticks(2 * CALCULATION);
            expect(props.modeController.isObsReadFromIndicator()).toBe(true);
        }

        const course = (unit: HeadlessUnit): string => unit.screen.text()[2].substring(3, 6);

        /** FPL 0 with seven waypoints in OBS mode to waypoint 2, scrolled to its end, the cursor off */
        async function scrolledObs(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
            const {unit, props} = await planUnit(0, TWENTY.slice(0, 7));
            directTo(props, HOME, wpt(TWENTY[1]));
            props.modeController.switchToEnrObsMode();
            await showFpl(unit, 0);
            unit.panel.crsr();
            await unit.ticks();
            await walkTo(unit, '8');
            unit.panel.crsr();
            await unit.ticks();
            expect([cursorAt(unit), numbers(unit)]).toEqual([null, ['5', '6', '7', '8']]);
            return {unit, props};
        }

        it('the cursor stays on the course, no row moves and the inner knob does nothing; the outer knob goes to the top row and does not come back', async () => {
            const {unit, props} = await scrolledObs();
            unit.panel.crsr();
            await unit.ticks();
            expect(cursorAt(unit)).toBe('mode');
            await readable(unit, props);
            expect([cursorAt(unit), course(unit), numbers(unit)]).toEqual(['mode', '300', ['5', '6', '7', '8']]);
            unit.panel.inner(1);
            await unit.ticks();
            expect([cursorAt(unit), course(unit), numbers(unit)]).toEqual(['mode', '300', ['5', '6', '7', '8']]);
            expect(await walk(unit, 1)).toEqual(['5']);
            expect(numbers(unit)).toEqual(['5', '6', '7', '8']);
            expect(await walk(unit, -5)).toEqual(['4', '3', '2', '1', '1']);
            expect(numbers(unit)).toEqual(['1', '2', '3', '7']);
            expect(unit.errors).toEqual([]);
        });

        it('CRSR off from the course and on again goes to the label, and the course is a stop again once it is not readable', async () => {
            const {unit, props} = await scrolledObs();
            unit.panel.crsr();
            await unit.ticks();
            await readable(unit, props);
            unit.panel.crsr();
            await unit.ticks();
            expect([cursorAt(unit), numbers(unit)]).toEqual([null, ['5', '6', '7', '8']]);
            unit.panel.crsr();
            await unit.ticks();
            expect([cursorAt(unit), numbers(unit)]).toEqual(['label', ['5', '6', '7', '8']]);
            coreSimEnv().sim.set('GPS DRIVES NAV1', 'bool', false);
            await unit.ticks(2 * CALCULATION);
            expect([cursorAt(unit), numbers(unit)]).toEqual(['label', ['5', '6', '7', '8']]);
            unit.panel.crsr();
            await unit.ticks();
            unit.panel.crsr();
            await unit.ticks();
            expect(cursorAt(unit)).toBe('mode');
        });

        /** The cursor on waypoint 7 of the scrolled page with the course readable, and then the OBS key back to Leg mode */
        async function obsToLegOnRow(): Promise<{ props: PageProps, before: unknown[], after: unknown[] }> {
            const {unit, props} = await scrolledObs();
            await readable(unit, props);
            unit.panel.crsr();
            await unit.ticks();
            await walkTo(unit, '7');
            const before = [cursorAt(unit), numbers(unit)];
            await pressObs(unit);
            return {props, before, after: [cursorAt(unit), numbers(unit)]};
        }

        //What the next test rests on
        it('the OBS key with the cursor on a waypoint switches back to Leg mode', async () => {
            const {props, before} = await obsToLegOnRow();
            expect(before).toEqual(['7', ['5', '6', '7', '8']]);
            expect(props.modeController.isObsModeActive()).toBe(false);
            expect(props.modeController.isObsReadFromIndicator()).toBe(true);
        });

        //"The cursor under covering pages", 4: only with a course that is not readable does the cursor go off
        it('the OBS key back to Leg mode leaves the cursor on its waypoint and the rows as they are (#669)', async () => {
            const {after} = await obsToLegOnRow();
            expect(after).toEqual(['7', ['5', '6', '7', '8']]);
        });

        it('readable from the start: the OBS key leaves the cursor off and shows the active leg, CRSR lands on the label', async () => {
            const {unit, props} = await planUnit(0, TWENTY.slice(0, 7));
            await showFpl(unit, 0);
            unit.panel.crsr();
            await unit.ticks();
            await walkTo(unit, '8');
            unit.panel.crsr();
            await unit.ticks();
            await readable(unit, props);
            expect(numbers(unit)).toEqual(['5', '6', '7', '8']);
            await pressObs(unit);
            expect(props.modeController.isObsModeActive()).toBe(true);
            expect([cursorAt(unit), numbers(unit)]).toEqual([null, ['1', '2', '3', '7']]);
            unit.panel.crsr();
            await unit.ticks();
            expect(cursorAt(unit)).toBe('label');
            expect(await walk(unit, -2)).toEqual(['1', '1']);
            expect(unit.errors).toEqual([]);
        });
    });

    //A numbered plan's stop after the course is its header; from there the list starts at waypoint 1 as before (not read on a
    //scrolled page)
    it('on a scrolled numbered plan clockwise from the course comes the header, and from there waypoint 1', async () => {
        const {unit, props} = await planUnit(1, TWENTY.slice(0, 7));
        directTo(props, HOME, wpt('KLO'));
        props.modeController.switchToEnrObsMode();
        await showFpl(unit, 1);
        unit.panel.crsr();
        await unit.ticks();
        await walkTo(unit, '8');
        unit.panel.crsr();
        await unit.ticks();
        unit.panel.crsr();
        await unit.ticks();
        expect([cursorAt(unit), numbers(unit)]).toEqual(['mode', ['', '6', '7', '8']]);
        expect(await walk(unit, 2)).toEqual(['Use?', 'Use? Inverted?']);
        expect(numbers(unit)).toEqual(['', '6', '7', '8']);
        expect(await walk(unit, 1)).toEqual(['1']);
        expect(numbers(unit)).toEqual(['', '1', '2', '7']);
    });

    it('the numbered plan: Use?, the whole header, row 1, the label, row 2 ... the last, and back to Use? and Leg', async () => {
        const {unit} = await planUnit(1, TWENTY);
        await showFpl(unit, 1);
        unit.panel.crsr();
        await unit.ticks();
        expect(await walk(unit, 2)).toEqual(['Use? Inverted?', '1']);
        expect(pageMask(unit)[1]).toBe('....UUUUU.......');
        //The trainer's q3-n-or5: the header stays, rows 2 and 3 under it with the label on 2, the cursor on 3, and 20
        expect(await walk(unit, 3)).toEqual(['label', '2', '3']);
        expect(pageRows(unit)).toEqual([
            'Use? Inverted?  ',
            labelRow(' ', 2, 'ZNAMD'),
            fplRow(' ', 3, 'ZNEAR', whole(along(TWENTY, 0, 2))),
            fplRow(' ', 20, 'ADAME', whole(along(TWENTY, 0, 19))),
        ]);
        expect(pageMask(unit)[2]).toBe('....UUUUU.......');
        expect(await walk(unit, 18)).toEqual([...range(4, 20), '20']);
        expect(numbers(unit)).toEqual(['', '18', '19', '20']);

        const back = await walk(unit, -23);
        expect(back).toEqual(['19', 'label', ...range(1, 18).reverse(), 'Use? Inverted?', 'Use?', 'mode']);
        expect(numbers(unit)).toEqual(['', '1', '2', '20']);
    });

    it('a scrolled view stays when the cursor goes off and on', async () => {
        const {unit} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        unit.panel.crsr();
        await walk(unit, 19);
        expect(numbers(unit)).toEqual(['17', '18', '19', '20']);
        unit.panel.crsr();
        await unit.ticks(2 * CALCULATION);
        expect(cursorAt(unit)).toBeNull();
        expect(numbers(unit)).toEqual(['17', '18', '19', '20']);
        //The trainer, Q2: CRSR puts the cursor on the label again, the list still at 17
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorAt(unit)).toBe('label');
        expect(pageRows(unit)[0]).toBe(labelRow(' ', 17, 'ZUE'));
        expect(await walk(unit, 1)).toEqual(['18']);
    });

    it('a scrolled view returns to the auto-scroll when the active leg changes by a sequencing', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        unit.panel.crsr();
        await walk(unit, 19);
        unit.panel.crsr();
        await unit.ticks(CALCULATION);
        expect(numbers(unit)).toEqual(['17', '18', '19', '20']);
        props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
        await unit.ticks();
        expect(numbers(unit)).toEqual(['2', '3', '4', '20']);
        expect(pageRows(unit)[0].substring(0, 9)).toBe(`${LEG_FROM} 2:ZNAMD`);
        //And follows the next sequencing as any view with the cursor off
        props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
        await unit.ticks();
        expect(numbers(unit)).toEqual(['3', '4', '5', '20']);
    });

    it('a sequencing while the cursor is on keeps the view; the auto-scroll takes over once the cursor goes off', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        unit.panel.crsr();
        await walk(unit, 6);
        expect(numbers(unit)).toEqual(['5', '6', '7', '20']);
        props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
        await unit.ticks(CALCULATION);
        expect(numbers(unit)).toEqual(['5', '6', '7', '20']);
        unit.panel.crsr();
        await unit.ticks();
        expect(numbers(unit)).toEqual(['2', '3', '4', '20']);
    });

    it('a cursor-scrolled view returns to the auto-scroll after an edit of FPL 0 that activates another leg (#551)', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        const active = props.memory.nav.activeWaypoint;
        const before = active.getActiveLeg();
        unit.panel.crsr();
        await walk(unit, 19);
        expect(numbers(unit)).toEqual(['17', '18', '19', '20']);
        //Deleting waypoint 1, the from waypoint of the active leg: the engine activates the nearest leg of the new plan
        props.memory.flightplans[0].deleteLeg(0);
        await unit.ticks(CALCULATION);
        const activeIdx = active.getActiveFplIdx();
        expect(activeIdx).toBeGreaterThan(0);
        expect(active.getActiveLeg()).not.toBe(before);
        //With the cursor on the view stays, over the plan of 19 that now has the blank end
        expect(numbers(unit)).toEqual(['17', '18', '19', '20']);
        expect(pageRows(unit)[3]).toBe(blankEndRow(20));
        expect(numbers(unit)[0]).not.toBe(String(activeIdx));
        unit.panel.crsr();
        await unit.ticks();
        //The from waypoint of the active leg on top: number activeIdx (its index plus one)
        expect(pageRows(unit)[0].substring(0, 4)).toBe(`${LEG_FROM}${String(activeIdx).padStart(2)}:`);
        expect(pageRows(unit)[1].substring(0, 4)).toBe(`${LEG_TO}${String(activeIdx + 1).padStart(2)}:`);
    });

    it('CLR on a waypoint row asks the delete question and does not step the column', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        unit.panel.crsr();
        expect(await walk(unit, 1)).toEqual(['2']);
        await clr(unit);
        expect(pageRows(unit)[1].substring(0, 11)).toBe('Del ZNAMD ?');
        expect(labelOn(unit, 0)).toBe('>Dis');
        expect(props.memory.fplColumn.fpl0).toBe('dis');
        await clr(unit);
        expect(cursorAt(unit)).toBe('2');
        expect(labelOn(unit, 0)).toBe('>Dis');
        expect(props.memory.fplColumn.fpl0).toBe('dis');
        expect(await walk(unit, -2)).toEqual(['label', '1']);
        await clr(unit);
        expect(labelOn(unit, 0)).toBe('>Dis');
        expect(props.memory.fplColumn.fpl0).toBe('dis');
    });

    it('a Direct To to the active waypoint, the same leg, returns a scrolled view to the auto-scroll', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        const active = props.memory.nav.activeWaypoint;
        const leg = active.getActiveLeg();
        unit.panel.crsr();
        await walk(unit, 19);
        unit.panel.crsr();
        await unit.ticks(CALCULATION);
        expect(numbers(unit)).toEqual(['17', '18', '19', '20']);
        directTo(props, HOME, wpt('ZNAMD'));
        //The engine keeps the leg's instance: only the Direct To tells the change
        expect(active.getActiveLeg()).toBe(leg);
        expect(active.isDctNavigation()).toBe(true);
        await unit.ticks();
        expect(numbers(unit)).toEqual(['1', '2', '3', '20']);
        expect(pageRows(unit)[1].substring(0, 9)).toBe(`${ARROW} 2:ZNAMD`);
    });

    it('a scrolled numbered plan stays scrolled while FPL 0 sequences and its leg changes by an edit', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        setFlightplan(props, 1, TWENTY.map(wpt));
        await showFpl(unit, 1);
        unit.panel.crsr();
        await walk(unit, 7);
        unit.panel.crsr();
        await unit.ticks(CALCULATION);
        expect(numbers(unit)).toEqual(['', '4', '5', '20']);
        const active = props.memory.nav.activeWaypoint;
        const leg = active.getActiveLeg();
        active.sequenceToNextWaypoint();
        await unit.ticks(CALCULATION);
        props.memory.flightplans[0].deleteLeg(0);
        await unit.ticks(CALCULATION);
        expect(active.getActiveLeg()).not.toBe(leg);
        expect(numbers(unit)).toEqual(['', '4', '5', '20']);
    });

    it('the page shows afresh, unscrolled, after a page change', async () => {
        const {unit} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        unit.panel.crsr();
        await walk(unit, 19);
        unit.panel.crsr();
        await unit.ticks();
        expect(numbers(unit)).toEqual(['17', '18', '19', '20']);
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.inner(-1);
        await unit.ticks();
        expect(mainPage(unit).getPage().pageNumber).toBe(0);
        expect(numbers(unit)).toEqual(['1', '2', '3', '20']);
    });

    it('keyboard: Home and End walk the stops', async () => {
        const {unit} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        unit.panel.keyboard();
        await unit.ticks();
        expect(cursorAt(unit)).toBe('label');
        unit.panel.key('Home');
        await unit.ticks();
        expect(cursorAt(unit)).toBe('2');
        unit.panel.key('End');
        await unit.ticks();
        expect(cursorAt(unit)).toBe('label');
        unit.panel.key('End');
        await unit.ticks();
        expect(cursorAt(unit)).toBe('1');
        //Before row 1 Leg, the mode field of the frame (design of session 13, section 8.3)
        unit.panel.key('Backspace');
        await unit.ticks();
        expect(cursorAt(unit)).toBe('mode');
        unit.panel.key('Home');
        await unit.ticks();
        expect(cursorAt(unit)).toBe('1');
        //A letter on a waypoint row of this full plan, whose waypoint 1 is the from waypoint: Fpl Is Full (design 7.7)
        unit.panel.type('K');
        await unit.ticks();
        expect(cursorAt(unit)).toBe('1');
        expect(pageRows(unit)[0]).toBe(labelRow(LEG_FROM, 1, 'ZCD12'));
        expect(unit.screen.text()[2].substring(0, 6)).toBe('Fpl Is');
    });
});

/** The Ent prompt in cells 0 and 1 of status row 2 */
const ENT_PROMPT = '\uE010\uE011';
/** Eight waypoints of the test database north of HOME: the engine flies leg 1 to 2 */
const EIGHT = TWENTY.slice(0, 8);
/** The page area's mask of the entry row with its cursor on the first ident cell, lit and dark */
const ENTRY_LIT = '....IUUUU.......';
const ENTRY_DARK = '....Buuuu.......';
/** The delete question's cells, 7 to 17, lit and dark: a prompt */
const QUESTION_LIT = 'U'.repeat(11) + '.....';
const QUESTION_DARK = 'B'.repeat(11) + '.....';

/** The value cells, 18 to 22, of the page area's rows */
function values(unit: HeadlessUnit): string[] {
    return pageRows(unit).map(row => row.substring(11));
}

/** The plan's slot in the storage, as the unit wrote it */
function stored(unit: HeadlessUnit, idx: number): unknown {
    return unit.storage()[`KLN89.TEST.profile_1.fpl${idx}`];
}

/** The waypoints' slot as the unit saves the idents given */
function storedAs(idx: number, idents: string[]): string {
    return Object.values(savedFlightplan(idx, idents.map(wpt)))[0];
}

/** ENT, and the display ticks for the look-up and the approval page or the page after it */
async function ent(unit: HeadlessUnit): Promise<void> {
    unit.panel.ent();
    await unit.ticks();
}

describe('entering a waypoint (4-2, 4-5; design 7.4; the trainer, 2026-10-08 and 2026-10-15)', () => {
    it('append: the inner knob on the blank end opens the entry with the SET 5 character and its fill-in, ENT ENT adds the waypoint, the cursor on the new blank end (4-2, #374)', async () => {
        const three = ['ZCD12', 'ZNAMD', 'ZNEAR'];
        const {unit, props} = await planUnit(0, three);
        await showFpl(unit, 0);
        unit.panel.crsr();
        expect(await walk(unit, 3)).toEqual(['2', '3', '4']);
        unit.panel.inner(1);
        await unit.ticks();
        //SET 5 is A: the first ident of all types that starts with A, ADAME before AIG
        const looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))[3]).toBe(fplRow(' ', 4, 'ADAME', '----'));
        expect(looks.lit.map(row => row.substring(7))[3]).toBe(ENTRY_LIT);
        expect(looks.dark.map(row => row.substring(7))[3]).toBe(ENTRY_DARK);
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);

        await ent(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        expect(idents(props, 0)).toEqual(three);
        await ent(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect(idents(props, 0)).toEqual([...three, 'ADAME']);
        //The new blank end shows, the window scrolled one row to it as the outer knob would
        expect(cursorAt(unit)).toBe('5');
        expect(heads(unit)).toEqual([`${LEG_TO} 2:ZNAMD`, '  3:ZNEAR', '  4:ADAME', '  5:_____']);
        expect(stored(unit, 0)).toBe(storedAs(0, [...three, 'ADAME']));
        //The next click opens the next append
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[3]).toBe(fplRow(' ', 5, 'ADAME', '----'));
        expect(unit.errors).toEqual([]);
    });

    it('CLR during the approval returns to the blank end with the cursor on it (#310)', async () => {
        const three = ['ZCD12', 'ZNAMD', 'ZNEAR'];
        const {unit, props} = await planUnit(0, three);
        await showFpl(unit, 0);
        unit.panel.crsr();
        await walk(unit, 3);
        unit.panel.inner(1);
        await unit.ticks();
        await ent(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        await clr(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect(pageRows(unit)[3]).toBe(blankEndRow(4));
        expect(cursorAt(unit)).toBe('4');
        //The next ENT adds nothing (the trainer, T18)
        await ent(unit);
        expect(idents(props, 0)).toEqual(three);
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
    });

    it('CLR during the entry drops the entry row, the cursor on the waypoint it stood in front of', async () => {
        const {unit, props} = await planUnit(0, ['ZCD12', 'ZNAMD', 'ZNEAR']);
        await showFpl(unit, 0);
        unit.panel.crsr();
        await walk(unit, 1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(heads(unit)[1]).toBe('  2:ADAME');
        await clr(unit);
        expect(cursorAt(unit)).toBe('2');
        expect(heads(unit)).toEqual([`${LEG_FROM} 1:ZCD12`, `${LEG_TO} 2:ZNAMD`, '  3:ZNEAR', '  4:_____']);
        expect(idents(props, 0)).toEqual(['ZCD12', 'ZNAMD', 'ZNEAR']);
    });

    it('insert: the inner knob on a row opens an entry row in front of it and moves the rest down; ENT ENT inserts, the cursor on the waypoint after it; the view does not jump (#319)', async () => {
        const {unit, props} = await planUnit(0, EIGHT);
        await showFpl(unit, 0);
        unit.panel.crsr();
        //A scrolled view: 3, 4, 5 and 8, the cursor on 4 in the second row
        expect(await walk(unit, 4)).toEqual(['2', '3', '4', '5']);
        expect(await walk(unit, -1)).toEqual(['4']);
        expect(numbers(unit)).toEqual(['3', '4', '5', '8']);
        unit.panel.inner(1);
        await unit.ticks();
        //The rows above stay; the entry row takes the cursor's row, the rest moves down and the last waypoint stays at the bottom
        expect(heads(unit)).toEqual(['  3:ZNEAR', '  4:ADAME', '  5:ZZAA ', '  9:BADAN']);
        expect((await flashLooks(unit)).lit[1].substring(7)).toBe(ENTRY_LIT);
        await ent(unit);
        await ent(unit);
        expect(idents(props, 0)).toEqual([...EIGHT.slice(0, 3), 'ADAME', ...EIGHT.slice(3)]);
        expect(heads(unit)).toEqual(['  3:ZNEAR', '  4:ADAME', '  5:ZZAA ', '  9:BADAN']);
        expect(cursorAt(unit)).toBe('5');
        expect(values(unit).slice(1)).not.toContain(' ----');
        expect(stored(unit, 0)).toBe(storedAs(0, [...EIGHT.slice(0, 3), 'ADAME', ...EIGHT.slice(3)]));
    });

    it('the entry row and the rows after it show ---- while it is open', async () => {
        const three = ['ZCD12', 'ZNAMD', 'ZNEAR'];
        const {unit} = await planUnit(0, three);
        await showFpl(unit, 0);
        unit.panel.crsr();
        await walk(unit, 1);
        expect(pageRows(unit)[2]).toBe(fplRow(' ', 3, 'ZNEAR', whole(toGo(three, 1, 2))));
        unit.panel.inner(1);
        await unit.ticks();
        //Row 1 keeps its label; the blank end leaves the window, the last waypoint at the bottom. No leg symbol shows (the
        //report of 2026-12-28, "Entry and alert on FPL 0", point 1; #657)
        expect(pageRows(unit)).toEqual([
            labelRow(' ', 1, 'ZCD12'),
            fplRow(' ', 2, 'ADAME', '----'),
            fplRow(' ', 3, 'ZNAMD', '----'),
            fplRow(' ', 4, 'ZNEAR', '----'),
        ]);
    });

    it('the counter-clockwise first click gives the character before SET 5, and the outer knob moves within the entry', async () => {
        const {unit} = await planUnit(0, ['ZCD12', 'ZNAMD', 'ZNEAR']);
        await showFpl(unit, 0);
        unit.panel.crsr();
        await walk(unit, 3);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(heads(unit)[3]).toBe('  4:9A   ');
        unit.panel.outer(1);
        expect((await flashLooks(unit)).lit[3].substring(7)).toBe('....UIUUU.......');
        //The outer knob stays in the entry at its last cell; the cursor does not leave the row
        unit.panel.outer(10);
        expect((await flashLooks(unit)).lit[3].substring(7)).toBe('....UUUUI.......');
    });

    it('an unknown ident creates a user waypoint through the creation page; CLR there drops the entry row', async () => {
        const {unit, props} = await planUnit(0, ['ZCD12', 'ZNAMD', 'ZNEAR']);
        await showFpl(unit, 0);
        unit.panel.crsr();
        await walk(unit, 3);
        await typeIdent(unit, 'QQ', 3, 11);
        expect(heads(unit)[3]).toBe('  4:QQ   ');
        await ent(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(UserWaypointCreationPage);
        await clr(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect(pageRows(unit)[3]).toBe(blankEndRow(4));
        expect(cursorAt(unit)).toBe('4');
        expect(idents(props, 0)).toEqual(['ZCD12', 'ZNAMD', 'ZNEAR']);
        expect(unit.errors).toEqual([]);
    });

    it('a waypoint of several with the ident is chosen on the Duplicate Waypoint page, and goes in after its approval', async () => {
        const {unit, props} = await planUnit(0, ['ZCD12', 'ZNAMD', 'ZNEAR']);
        await showFpl(unit, 0);
        unit.panel.crsr();
        await walk(unit, 3);
        await typeIdent(unit, 'KLO', 3, 11);
        await ent(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(DuplicateWaypointPage);
        //The nearest first: the VOR of LS
        await ent(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        await ent(unit);
        const legs = props.memory.flightplans[0].getLegs();
        expect(legs.length).toBe(4);
        expect(legs[3].wpt.icaoStruct.ident).toBe('KLO');
        expect(legs[3].wpt.icaoStruct.region).toBe('LS');
    });

    it('keyboard mode types an ident into the blank end and ENT ENT appends', async () => {
        const three = ['ZCD12', 'ZNAMD', 'ZNEAR'];
        const {unit, props} = await planUnit(0, three);
        await showFpl(unit, 0);
        unit.panel.keyboard();
        await unit.ticks();
        expect(cursorAt(unit)).toBe('label');
        for (let i = 0; i < 3; i++) {
            unit.panel.key('Home');
        }
        await unit.ticks();
        expect(cursorAt(unit)).toBe('4');
        unit.panel.type('TRA');
        await unit.ticks();
        expect(heads(unit)[3]).toBe('  4:TRA  ');
        unit.panel.key('Enter');
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        unit.panel.key('Enter');
        await unit.ticks();
        expect(idents(props, 0)).toEqual([...three, 'TRA']);
        expect(cursorAt(unit)).toBe('5');
        expect(unit.screen.text()[3].substring(0, 6)).toBe('*KYBD*');
    });

    it('a key the first cell does not offer opens no entry', async () => {
        const {unit} = await planUnit(0, ['ZCD12', 'ZNAMD', 'ZNEAR']);
        await showFpl(unit, 0);
        unit.panel.keyboard();
        await unit.ticks();
        unit.panel.key('Home');
        unit.panel.type(' ');
        await unit.ticks();
        expect(cursorAt(unit)).toBe('2');
        expect(heads(unit)[1]).toBe(`${LEG_TO} 2:ZNAMD`);
    });

    it('CRSR during the entry drops the entry row and turns the cursor off', async () => {
        const {unit, props} = await planUnit(0, ['ZCD12', 'ZNAMD', 'ZNEAR']);
        await showFpl(unit, 0);
        unit.panel.crsr();
        await walk(unit, 1);
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorAt(unit)).toBeNull();
        expect(numbers(unit)).toEqual(['1', '2', '3', '4']);
        expect(idents(props, 0)).toEqual(['ZCD12', 'ZNAMD', 'ZNEAR']);
    });

    it('every change reaches the engine: an insert into FPL 0 behind the aircraft activates the nearest leg (#551) and is stored', async () => {
        //The aircraft at HOME lies south of ZNEAR: leg ZNEAR to ZZAA is active
        const {unit, props} = await planUnit(0, ['ZNEAR', 'ZZAA', 'ZZTF']);
        const active = props.memory.nav.activeWaypoint;
        expect(active.getActiveFplIdx()).toBe(1);
        expect(active.getActiveLeg()!.wpt.icaoStruct.ident).toBe('ZZAA');
        await showFpl(unit, 0);
        unit.panel.crsr();
        expect(await walk(unit, -1)).toEqual(['1']);
        //The heliport ZZHP, 0.6 NM north of HOME, in front of the from waypoint: its leg to ZNEAR is now the nearest
        await typeIdent(unit, 'ZZHP', 0, 11);
        await ent(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        await ent(unit);
        expect(idents(props, 0)).toEqual(['ZZHP', 'ZNEAR', 'ZZAA', 'ZZTF']);
        await unit.ticks(CALCULATION);
        expect(active.getActiveFplIdx()).toBe(1);
        expect(active.getActiveLeg()!.wpt.icaoStruct.ident).toBe('ZNEAR');
        expect(heads(unit).slice(0, 2)).toEqual([`${LEG_FROM} 1:ZZHP `, `${LEG_TO} 2:ZNEAR`]);
        expect(cursorAt(unit)).toBe('2');
        expect(stored(unit, 0)).toBe(storedAs(0, ['ZZHP', 'ZNEAR', 'ZZAA', 'ZZTF']));
    });

    it('a numbered plan takes an entry too, stored in its own slot', async () => {
        const {unit, props} = await planUnit(3, ['KLO', 'TRA']);
        await showFpl(unit, 3);
        unit.panel.crsr();
        //Use?, the whole header, row 1, the label, row 2, the blank end
        expect(await walk(unit, 4)).toEqual(['Use? Inverted?', '1', 'label', '2']);
        unit.panel.inner(1);
        await unit.ticks();
        expect(heads(unit)).toEqual(['Use? Inve', '  1:KLO  ', '  2:ADAME', '  3:TRA  ']);
        await ent(unit);
        await ent(unit);
        expect(idents(props, 3)).toEqual(['KLO', 'ADAME', 'TRA']);
        expect(idents(props, 0)).toEqual([]);
        expect(stored(unit, 3)).toBe(storedAs(3, ['KLO', 'ADAME', 'TRA']));
        expect(cursorAt(unit)).toBe('3');
    });
});

// The report of 2026-12-28 (docs/kln89-trainer-data/2026-12-28/report-fpl-window.md), "Entry and alert on FPL 0", point 1
describe.each([
    {active: 'the leg 1 to 2', direct: false, symbols: [LEG_FROM, LEG_TO, ' ', ' ']},
    {active: 'a Direct To to waypoint 2', direct: true, symbols: [' ', ARROW, ' ', ' ']},
])('the symbols of FPL 0 while an entry is open, $active (#657)', ({direct, symbols}) => {
    /** FPL 0 with three waypoints and waypoint 2 active, the cursor on row `number` */
    async function unitOnRow(number: number): Promise<HeadlessUnit> {
        const {unit, props} = await planUnit(0, ['ZCD12', 'ZNAMD', 'ZNEAR']);
        if (direct) {
            directTo(props, HOME, wpt('ZNAMD'));
        }
        await showFpl(unit, 0);
        await cursorOnLabel(unit);
        await walk(unit, number === 1 ? -1 : number - 1);
        expect(cursorAt(unit)).toBe(String(number));
        expect(cell7(unit)).toEqual(symbols);
        return unit;
    }

    it.each([1, 2, 3, 4])('an entry at row %i removes them all, and CLR brings them back', async number => {
        const unit = await unitOnRow(number);
        const rows = pageRows(unit);
        unit.panel.inner(1);
        await unit.ticks();
        expect(numbers(unit)).toEqual(['1', '2', '3', '4']);
        expect(heads(unit)[number - 1]).toBe(`  ${number}:ADAME`);
        expect(cell7(unit)).toEqual([' ', ' ', ' ', ' ']);
        await clr(unit);
        expect(pageRows(unit)).toEqual(rows);
        expect(unit.errors).toEqual([]);
    });

    it('the approval of the entry brings them back', async () => {
        const unit = await unitOnRow(4);
        unit.panel.inner(1);
        await unit.ticks();
        await ent(unit);
        await ent(unit);
        //One row scrolled: the symbols of waypoints 2 to 4
        expect(heads(unit)[2]).toBe('  4:ADAME');
        expect(cell7(unit)).toEqual([...symbols.slice(1), ' ']);
    });

    //Not read in the trainer: the delete question leaves the symbols of the other rows as they were
    it('the delete question on another row removes none', async () => {
        const unit = await unitOnRow(3);
        await clr(unit);
        expect(heads(unit)[2]).toBe('Del ZNEAR');
        expect(cell7(unit)).toEqual([symbols[0], symbols[1], 'D', ' ']);
    });
});

describe('deleting a waypoint (4-6; design 7.5; the trainer, 2026-10-08, T21 and T25)', () => {
    it('delete: CLR shows Del XXXXX ? with the value kept, ENT deletes, the cursor on the waypoint that moved up', async () => {
        const {unit, props} = await planUnit(0, EIGHT);
        await showFpl(unit, 0);
        unit.panel.crsr();
        expect(await walk(unit, 3)).toEqual(['2', '3', '4']);
        expect(numbers(unit)).toEqual(['2', '3', '4', '8']);
        const value = whole(toGo(EIGHT, 1, 3));
        await clr(unit);
        const looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))[2]).toBe(`Del ZZAA  ?${value.padStart(5)}`);
        expect(looks.lit.map(row => row.substring(7))[2]).toBe(QUESTION_LIT);
        expect(looks.dark.map(row => row.substring(7))[2]).toBe(QUESTION_DARK);
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        expect(idents(props, 0)).toEqual(EIGHT);

        await ent(unit);
        expect(idents(props, 0)).toEqual([...EIGHT.slice(0, 3), ...EIGHT.slice(4)]);
        //The waypoint that moved up into the row, now number 4, has the cursor (#242)
        expect(heads(unit)).toEqual([`${LEG_TO} 2:ZNAMD`, '  3:ZNEAR', '  4:ZZTF ', '  7:BADAN']);
        expect(cursorAt(unit)).toBe('4');
        expect(stored(unit, 0)).toBe(storedAs(0, [...EIGHT.slice(0, 3), ...EIGHT.slice(4)]));
    });

    it('CLR drops the question, the plan unchanged and the cursor kept', async () => {
        const {unit, props} = await planUnit(0, EIGHT);
        await showFpl(unit, 0);
        unit.panel.crsr();
        await walk(unit, 3);
        await clr(unit);
        await clr(unit);
        expect(cursorAt(unit)).toBe('4');
        expect(heads(unit)[2]).toBe('  4:ZZAA ');
        expect(idents(props, 0)).toEqual(EIGHT);
        //ENT with the question gone deletes nothing
        await ent(unit);
        expect(idents(props, 0)).toEqual(EIGHT);
    });

    it('deleting the last waypoint puts the cursor on the blank end position', async () => {
        const {unit, props} = await planUnit(0, ['ZCD12', 'ZNAMD', 'ZNEAR']);
        await showFpl(unit, 0);
        unit.panel.crsr();
        await walk(unit, 2);
        expect(cursorAt(unit)).toBe('3');
        await clr(unit);
        await ent(unit);
        expect(idents(props, 0)).toEqual(['ZCD12', 'ZNAMD']);
        expect(pageRows(unit)[2]).toBe(blankEndRow(3));
        expect(cursorAt(unit)).toBe('3');
    });

    it('CLR on the blank end position asks nothing', async () => {
        const {unit, props} = await planUnit(0, ['ZCD12', 'ZNAMD', 'ZNEAR']);
        await showFpl(unit, 0);
        unit.panel.crsr();
        await walk(unit, 3);
        await clr(unit);
        expect(pageRows(unit)[3]).toBe(blankEndRow(4));
        expect(cursorAt(unit)).toBe('4');
        expect((await flashLooks(unit)).text[2].substring(0, 2)).not.toBe(ENT_PROMPT);
        await ent(unit);
        expect(idents(props, 0)).toEqual(['ZCD12', 'ZNAMD', 'ZNEAR']);
        expect(pageRows(unit)[3]).toBe(blankEndRow(4));
    });

    it('the cursor going off drops the question: back on, row 1 asks nothing and ENT deletes nothing', async () => {
        const {unit, props} = await planUnit(2, ['KLO', 'TRA', 'ADAME']);
        await showFpl(unit, 2);
        unit.panel.crsr();
        expect(await walk(unit, 2)).toEqual(['Use? Inverted?', '1']);
        await clr(unit);
        expect(pageRows(unit)[1].substring(0, 11)).toBe('Del KLO   ?');
        unit.panel.crsr();
        await unit.ticks();
        unit.panel.crsr();
        await unit.ticks();
        expect(await walk(unit, 2)).toEqual(['Use? Inverted?', '1']);
        const looks = await flashLooks(unit);
        expect(looks.text[1].substring(7)).toBe(labelRow(' ', 1, 'KLO'));
        expect(looks.text[2].substring(0, 2)).not.toBe(ENT_PROMPT);
        await ent(unit);
        expect(idents(props, 2)).toEqual(['KLO', 'TRA', 'ADAME']);
    });

    it('the outer knob drops the delete question and moves on (#317)', async () => {
        const {unit, props} = await planUnit(0, EIGHT);
        await showFpl(unit, 0);
        unit.panel.crsr();
        await walk(unit, 3);
        await clr(unit);
        expect(await walk(unit, 1)).toEqual(['5']);
        expect(heads(unit)[1]).toBe('  4:ZZAA ');
        await clr(unit);
        expect(await walk(unit, -1)).toEqual(['4']);
        expect(idents(props, 0)).toEqual(EIGHT);

        //On row 1 of a numbered plan the knob counter-clockwise goes on to the header
        const numbered = await planUnit(2, ['KLO', 'TRA', 'ADAME']);
        await showFpl(numbered.unit, 2);
        numbered.unit.panel.crsr();
        expect(await walk(numbered.unit, 2)).toEqual(['Use? Inverted?', '1']);
        await clr(numbered.unit);
        expect(pageRows(numbered.unit)[1].substring(0, 11)).toBe('Del KLO   ?');
        expect(await walk(numbered.unit, -1)).toEqual(['Use? Inverted?']);
        expect(pageRows(numbered.unit)[1]).toBe(labelRow(' ', 1, 'KLO'));
    });

    it('the inner knob on the question opens an entry in front of the waypoint (#317 b)', async () => {
        const {unit, props} = await planUnit(0, EIGHT);
        await showFpl(unit, 0);
        unit.panel.crsr();
        await walk(unit, 3);
        await clr(unit);
        unit.panel.inner(1);
        await unit.ticks();
        //The open entry removes the leg symbols (the report of 2026-12-28, "Entry and alert on FPL 0", point 1; #657)
        expect(heads(unit)).toEqual(['  2:ZNAMD', '  3:ZNEAR', '  4:ADAME', '  9:BADAN']);
        expect((await flashLooks(unit)).lit[2].substring(7)).toBe(ENTRY_LIT);
        expect(idents(props, 0)).toEqual(EIGHT);
    });

    it('deleting the Direct To target from FPL 0 leaves an off-plan Direct To: no arrow, no leg symbol, ---- in every row', async () => {
        const {unit, props} = await planUnit(0, EIGHT);
        directTo(props, HOME, wpt('ZNEAR'));
        await showFpl(unit, 0);
        expect(heads(unit)[1]).toBe(`${ARROW} 3:ZNEAR`);
        unit.panel.crsr();
        expect(await walk(unit, 1)).toEqual(['3']);
        await clr(unit);
        await ent(unit);
        unit.panel.crsr();
        await unit.ticks(CALCULATION);
        const active = props.memory.nav.activeWaypoint;
        expect(active.isDctNavigation()).toBe(true);
        expect(active.getActiveFplIdx()).toBe(-1);
        expect(active.getActiveLeg()!.wpt.icaoStruct.ident).toBe('ZNEAR');
        expect(pageRows(unit)).toEqual([
            labelRow(' ', 1, 'ZCD12'),
            fplRow(' ', 2, 'ZNAMD', '----'),
            fplRow(' ', 3, 'ZZAA', '----'),
            fplRow(' ', 7, 'BADAN', '----'),
        ]);
    });
});

describe('a full plan (design 7.7; the trainer, 2026-12-07, Q1, and 2026-10-23, #385)', () => {
    it('a full FPL 0 has no blank end (#241)', async () => {
        const {unit} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        unit.panel.crsr();
        const at = await walk(unit, 21);
        expect(at[at.length - 1]).toBe('20');
        expect(numbers(unit)).toEqual(['17', '18', '19', '20']);
        expect(pageRows(unit)[3]).toBe(fplRow(' ', 20, 'ADAME', whole(toGo(TWENTY, 1, 19))));
    });

    /**
     * Turns the inner knob on row 20 of the full FPL 0 and checks the refusal (Q1 a and b)
     * @param clicks the outer knob's clicks from the label to row 20
     */
    async function refusedOnRow20(unit: HeadlessUnit, props: PageProps, clicks: number): Promise<void> {
        unit.panel.crsr();
        await walk(unit, clicks);
        expect(cursorAt(unit)).toBe('20');
        const before = pageRows(unit);
        unit.panel.inner(1);
        await unit.ticks();
        const screen = unit.screen.text();
        expect(screen[2].substring(0, 6)).toBe('Fpl Is');
        expect(screen[3].substring(0, 6)).toBe(' Full ');
        expect(unit.screen.mask().slice(2).map(row => row.substring(0, 6))).toEqual(['IIIIII', 'IIIIII']);
        expect(pageRows(unit)).toEqual(before);
        expect(cursorAt(unit)).toBe('20');
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect(idents(props, 0)).toEqual(TWENTY);
        //About 5 s, then the status rows again
        await unit.ticks(20);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('*CRSR*');
        expect(cursorAt(unit)).toBe('20');
    }

    it('a full FPL 0 with waypoint 1 the from waypoint refuses with Fpl Is / Full in reverse over status rows 2 and 3, plan, cursor and page unchanged', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(1);
        await showFpl(unit, 0);
        await refusedOnRow20(unit, props, 19);
    });

    it('a full FPL 0 with waypoint 1 the from waypoint refuses with Fpl Is / Full in reverse over status rows 2 and 3, plan, cursor and page unchanged during a Direct To to waypoint 1', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        directTo(props, HOME, wpt('ZCD12'));
        await showFpl(unit, 0);
        unit.panel.crsr();
        expect(await walk(unit, 1)).toEqual(['1']);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(unit.screen.text()[2].substring(0, 6)).toBe('Fpl Is');
        expect(cursorAt(unit)).toBe('1');
        expect(idents(props, 0)).toEqual(TWENTY);
        unit.panel.crsr();
        await unit.ticks();
        //The empty row above waypoint 1 is no stop: twenty clicks from the label
        await refusedOnRow20(unit, props, 20);
    });

    it('a full FPL 0 with leg 19 to 20 asks the make-room question; ENT deletes waypoint 1 and opens the entry row', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        for (let i = 0; i < 18; i++) {
            props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
        }
        await showFpl(unit, 0);
        unit.panel.crsr();
        expect(await walk(unit, 3)).toEqual(['18', '19', '20']);
        //Counter-clockwise: the character before SET 5's A, 9, with its fill-in
        unit.panel.inner(-1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplMakeRoomPage);
        expect(pageRows(unit)).toEqual([' Delete 1 Wpt   ', ' to Make Room   ', 'in Flight Plan  ', '  Continue?     ']);
        expect(idents(props, 0)).toEqual(TWENTY);
        await ent(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect(idents(props, 0)).toEqual(TWENTY.slice(1));
        //The entry row on the same waypoint, now one number up, with the click that asked applied (the trainer, Q1 c)
        expect(pageRows(unit).map(row => row.substring(1, 9))).toEqual(['17:TRA  ', '18:ZUE  ', '19:9A   ', '20:ADAME']);
        expect(labelOn(unit, 0)).toBe('>Dis');
        expect(values(unit).slice(2)).toEqual([' ----', ' ----']);
        expect((await flashLooks(unit)).lit[2].substring(7)).toBe(ENTRY_LIT);
        await typeIdent(unit, 'TRA', 2, 11);
        await ent(unit);
        await ent(unit);
        expect(idents(props, 0)).toEqual([...TWENTY.slice(1, 19), 'TRA', 'ADAME']);
        expect(cursorAt(unit)).toBe('20');
    });

    it('a full numbered plan always asks, also while waypoint 1 of FPL 0 is the Direct To target (Point 3)', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        directTo(props, HOME, wpt('ZCD12'));
        setFlightplan(props, 1, TWENTY.map(wpt));
        await showFpl(unit, 1);
        unit.panel.crsr();
        expect(await walk(unit, 2)).toEqual(['Use? Inverted?', '1']);
        unit.panel.inner(1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplMakeRoomPage);
        await ent(unit);
        expect(idents(props, 1)).toEqual(TWENTY.slice(1));
        expect(idents(props, 0)).toEqual(TWENTY);
        //Waypoint 1, the row the knob was on, is gone: the entry stands in front of the waypoint that moved up
        expect(heads(unit).slice(1)).toEqual(['  1:ADAME', '  2:ZNAMD', ' 20:ADAME']);
        await ent(unit);
        await ent(unit);
        expect(idents(props, 1)).toEqual(['ADAME', ...TWENTY.slice(1)]);
        expect(stored(unit, 1)).toBe(storedAs(1, ['ADAME', ...TWENTY.slice(1)]));
    });

    /** In OBS mode (the button) with the cursor from the course clockwise on row 20 of the full FPL 0, and the inner knob turned */
    async function inObsOnRow20(unit: HeadlessUnit): Promise<void> {
        await pressObs(unit);
        if (cursorAt(unit) !== 'mode') {
            unit.panel.crsr();
            await unit.ticks();
        }
        expect(cursorAt(unit)).toBe('mode');
        for (let i = 0; i < 30 && cursorAt(unit) !== '20'; i++) {
            await walk(unit, 1);
        }
        expect(cursorAt(unit)).toBe('20');
        unit.panel.inner(1);
        await unit.ticks();
    }

    it('in OBS mode a full FPL 0 with waypoint 2 active asks to make room, there being no from waypoint (design 7.3, 3a)', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(1);
        await inObsOnRow20(unit);
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplMakeRoomPage);
        expect(pageRows(unit)).toEqual([' Delete 1 Wpt   ', ' to Make Room   ', 'in Flight Plan  ', '  Continue?     ']);
        expect(idents(props, 0)).toEqual(TWENTY);
    });

    it('in OBS mode a full FPL 0 with waypoint 1 active refuses with Fpl Is / Full (design 7.3, 3a)', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        directTo(props, HOME, wpt('ZCD12'));
        await showFpl(unit, 0);
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(0);
        await inObsOnRow20(unit);
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(unit.screen.text()[2].substring(0, 6)).toBe('Fpl Is');
        expect(unit.screen.text()[3].substring(0, 6)).toBe(' Full ');
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect(idents(props, 0)).toEqual(TWENTY);
    });

    it('CLR and CRSR cancel the question with the plan unchanged and the cursor kept; the knobs do nothing', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        setFlightplan(props, 1, TWENTY.map(wpt));
        await showFpl(unit, 1);
        unit.panel.crsr();
        await walk(unit, 4);
        expect(cursorAt(unit)).toBe('2');
        for (const cancel of [() => unit.panel.clr(), () => unit.panel.crsr()]) {
            unit.panel.inner(1);
            await unit.ticks();
            const question = pageRows(unit);
            unit.panel.outer(1);
            unit.panel.outer(-1);
            unit.panel.inner(1);
            unit.panel.inner(-1);
            unit.panel.pullScan();
            unit.panel.inner(1);
            unit.panel.pushScan();
            await unit.ticks();
            expect(mainPage(unit).getPage()).toBeInstanceOf(FplMakeRoomPage);
            expect(pageRows(unit)).toEqual(question);
            cancel();
            await unit.ticks();
            expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
            expect(cursorAt(unit)).toBe('2');
            expect(numbers(unit)).toEqual(['', '1', '2', '20']);
            expect(idents(props, 1)).toEqual(TWENTY);
        }
    });

    it('ENT on the question refuses with Fpl Is Full when waypoint 1 came in use while it showed, the plan unchanged', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        for (let i = 0; i < 18; i++) {
            props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
        }
        await showFpl(unit, 0);
        unit.panel.crsr();
        await walk(unit, 3);
        unit.panel.inner(1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplMakeRoomPage);
        //A Direct To to waypoint 1 while the question shows
        directTo(props, HOME, wpt('ZCD12'));
        await ent(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect(idents(props, 0)).toEqual(TWENTY);
        expect(unit.screen.text()[2].substring(0, 6)).toBe('Fpl Is');
        expect(unit.screen.text()[3].substring(0, 6)).toBe(' Full ');
        expect(cursorAt(unit)).toBe('20');
        expect(numbers(unit)).toEqual(['17', '18', '19', '20']);
    });

    it('no timeout: the question stays', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        setFlightplan(props, 1, TWENTY.map(wpt));
        await showFpl(unit, 1);
        unit.panel.crsr();
        await walk(unit, 2);
        unit.panel.inner(1);
        await unit.advance(60000);
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplMakeRoomPage);
    });
});

/** The status column's distance, cells 0 to 5 of row 0 */
function statusDistance(unit: HeadlessUnit): string {
    return unit.screen.text()[0].substring(0, 6);
}

/** The header line's mask, cells 7 to 22, lit and dark, over one flash cycle */
async function headerLooks(unit: HeadlessUnit): Promise<[string, string]> {
    const looks = await flashLooks(unit);
    return [looks.lit[0].substring(7), looks.dark[0].substring(7)];
}

/** A prompt of `cells` cells from cell 7 under the cursor, lit and dark: the whole prompt goes dark, its underline too */
function promptLooks(cells: number): [string, string] {
    return ['U'.repeat(cells) + '.'.repeat(16 - cells), 'B'.repeat(cells) + '.'.repeat(16 - cells)];
}

describe('the header commands (4-3 to 4-7; design 7.6, 7.10 and 7.11; the trainer, 2026-12-07, Q8, Q9 and Follow-up 1)', () => {
    it('Copy FPL 0? copies FPL 0\'s waypoints, the header becomes Use? Inverted? and the cursor goes off', async () => {
        const {unit, props} = await planUnit(0, EIGHT);
        await showFpl(unit, 3);
        clearMessages(props);
        unit.panel.crsr();
        await unit.ticks();
        expect(await walk(unit, -1)).toEqual(['Copy FPL 0?']);
        expect((await flashLooks(unit)).text[2].substring(0, 2)).toBe(ENT_PROMPT);
        await ent(unit);
        expect(idents(props, 3)).toEqual(EIGHT);
        expect(cursorAt(unit)).toBeNull();
        expect(mainPage(unit).getPage().pageNumber).toBe(3);
        expect(pageRows(unit)).toEqual([
            'Use? Inverted?  ',
            labelRow(' ', 1, 'ZCD12'),
            fplRow(' ', 2, 'ZNAMD', whole(along(EIGHT, 0, 1))),
            fplRow(' ', 8, 'BADAN', whole(along(EIGHT, 0, 7))),
        ]);
        expect(stored(unit, 3)).toBe(storedAs(3, EIGHT));
        //FPL 0 is unchanged and flies on
        expect(idents(props, 0)).toEqual(EIGHT);
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(1);
    });

    it('Use? makes FPL 0 the plan and shows FPL 0 with the cursor off; a later edit of FPL 0 leaves the numbered plan unchanged (4-5)', async () => {
        const plan = ['KLO', 'TRA', 'ADAME'];
        const {unit, props} = await planUnit(0, EIGHT);
        setFlightplan(props, 2, plan.map(wpt));
        await showFpl(unit, 2);
        clearMessages(props);
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorAt(unit)).toBe('Use?');
        expect((await flashLooks(unit)).text[2].substring(0, 2)).toBe(ENT_PROMPT);
        await ent(unit);
        expect(idents(props, 0)).toEqual(plan);
        expect(mainPage(unit).getPage().pageNumber).toBe(0);
        expect(cursorAt(unit)).toBeNull();
        expect(heads(unit).map(head => head.substring(2))).toEqual(['1:KLO  ', '2:TRA  ', '3:ADAME', '4:_____']);
        expect(stored(unit, 0)).toBe(storedAs(0, plan));

        props.memory.flightplans[0].deleteLeg(1);
        expect(idents(props, 0)).toEqual(['KLO', 'ADAME']);
        expect(idents(props, 2)).toEqual(plan);
    });

    it('Use? Inverted? loads the plan reversed, drops a Direct To and activates the nearest leg (#503, #538)', async () => {
        const {unit, props} = await planUnit(0, ['KLO', 'TRA']);
        setFlightplan(props, 5, [...EIGHT].reverse().map(wpt));
        directTo(props, HOME, wpt('BADAN'));
        await showFpl(unit, 5);
        unit.panel.crsr();
        expect(await walk(unit, 1)).toEqual(['Use? Inverted?']);
        await ent(unit);
        await unit.ticks(CALCULATION);
        expect(idents(props, 0)).toEqual(EIGHT);
        expect(idents(props, 5)).toEqual([...EIGHT].reverse());
        expect(mainPage(unit).getPage().pageNumber).toBe(0);
        expect(cursorAt(unit)).toBeNull();
        const active = props.memory.nav.activeWaypoint;
        expect(active.isDctNavigation()).toBe(false);
        //The aircraft at HOME lies just south of waypoint 1 of the inverted plan: leg 1 to 2 is the nearest
        expect(active.getActiveFplIdx()).toBe(1);
        expect(heads(unit).slice(0, 2)).toEqual([`${LEG_FROM} 1:ZCD12`, `${LEG_TO} 2:ZNAMD`]);
    });

    it('Use? in Leg mode drops a Direct To and activates the nearest leg of the new FPL 0 (#503)', async () => {
        const {unit, props} = await planUnit(0, ['KLO', 'TRA']);
        setFlightplan(props, 2, EIGHT.map(wpt));
        directTo(props, HOME, wpt('BADAN'));
        await showFpl(unit, 2);
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorAt(unit)).toBe('Use?');
        await ent(unit);
        await unit.ticks(CALCULATION);
        const active = props.memory.nav.activeWaypoint;
        expect(idents(props, 0)).toEqual(EIGHT);
        expect(active.isDctNavigation()).toBe(false);
        //The aircraft at HOME lies just south of waypoint 1: leg 1 to 2 is the nearest
        expect(active.getActiveFplIdx()).toBe(1);
        expect(activeIdent(props)).toBe('ZNAMD');
    });

    it('Use? with nothing active: the engine activates the nearest leg of the new FPL 0 at the next calculation tick', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        setFlightplan(props, 2, EIGHT.map(wpt));
        await unit.ticks(CALCULATION);
        expect(activeIdent(props)).toBeNull();
        await showFpl(unit, 2);
        unit.panel.crsr();
        await unit.ticks();
        await ent(unit);
        await unit.ticks(CALCULATION);
        const active = props.memory.nav.activeWaypoint;
        expect(idents(props, 0)).toEqual(EIGHT);
        expect(active.isDctNavigation()).toBe(false);
        expect(active.getActiveFplIdx()).toBe(1);
        expect(activeIdent(props)).toBe('ZNAMD');
    });

    it('Copy FPL 0? copies only the en route waypoints, not a procedure\'s (the trainer record)', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        props.memory.flightplans[0].loadLegs([
            {wpt: wpt('ZCD12'), type: KLNLegType.USER},
            {wpt: wpt('ZNAMD'), type: KLNLegType.USER},
            {wpt: wpt('ZNEAR'), type: KLNLegType.APP},
            {wpt: wpt('ZZAA'), type: KLNLegType.APP},
        ]);
        await unit.ticks(CALCULATION);
        await showFpl(unit, 3);
        unit.panel.crsr();
        await unit.ticks();
        expect(await walk(unit, -1)).toEqual(['Copy FPL 0?']);
        await ent(unit);
        expect(idents(props, 3)).toEqual(['ZCD12', 'ZNAMD']);
        expect(props.memory.flightplans[3].getLegs().map(leg => leg.type)).toEqual([KLNLegType.USER, KLNLegType.USER]);
        expect(idents(props, 0)).toEqual(['ZCD12', 'ZNAMD', 'ZNEAR', 'ZZAA']);
    });

    it('CLR with the cursor off asks Delete FPL? on an empty plan too, as the KLN 90B does (a call); ENT leaves it empty', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        clearMessages(props);
        for (const [idx, after] of [[3, 'Copy FPL 0?     '], [0, '  1:_____   >Dis']] as [number, string][]) {
            await showFpl(unit, idx);
            await clr(unit);
            expect(pageRows(unit)[0]).toBe('Delete FPL?     ');
            expect(cursorAt(unit)).toBe('Delete FPL?');
            await ent(unit);
            expect(idents(props, idx)).toEqual([]);
            expect(cursorAt(unit)).toBeNull();
            expect(pageRows(unit)[0]).toBe(after);
        }
    });

    it('in OBS mode Use? keeps the active waypoint', async () => {
        const {unit, props} = await planUnit(0, EIGHT);
        setFlightplan(props, 2, ['KLO', 'TRA', 'ADAME'].map(wpt));
        directTo(props, HOME, wpt('BADAN'));
        props.modeController.switchToEnrObsMode();
        await showFpl(unit, 2);
        //In OBS mode CRSR lands on the course, and clockwise from it Use? (4-37; design of session 13, section 8.2)
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorAt(unit)).toBe('mode');
        unit.panel.outer(1);
        await unit.ticks();
        expect(cursorAt(unit)).toBe('Use?');
        await ent(unit);
        await unit.ticks(CALCULATION);
        expect(idents(props, 0)).toEqual(['KLO', 'TRA', 'ADAME']);
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(activeIdent(props)).toBe('BADAN');
        expect(mainPage(unit).getPage().pageNumber).toBe(0);
    });

    it('Delete FPL? on a numbered plan: the question takes the header line over the rows, ENT empties the plan', async () => {
        const {unit, props} = await planUnit(2, ['KLO', 'TRA', 'ADAME']);
        await showFpl(unit, 2);
        clearMessages(props);
        const rows = pageRows(unit);
        await clr(unit);
        const looks = await flashLooks(unit);
        expect(looks.text.map(row => row.substring(7))).toEqual(['Delete FPL?     ', ...rows.slice(1)]);
        expect(looks.text[2].substring(0, 2)).toBe(ENT_PROMPT);
        expect(looks.text[3].substring(0, 6)).toBe('*CRSR*');
        await ent(unit);
        expect(idents(props, 2)).toEqual([]);
        expect(cursorAt(unit)).toBeNull();
        expect(pageRows(unit)).toEqual(['Copy FPL 0?     ', '  1:_____   >Dis', BLANK, BLANK]);
        expect(stored(unit, 2)).toBe(storedAs(2, []));
        //CRSR after it skips Copy FPL 0? (the trainer record, #356)
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorAt(unit)).toBe('1');
    });

    it('in OBS mode CLR with the cursor off puts the cursor on Delete FPL?, not on the course, and ENT empties the plan (4-7)', async () => {
        const {unit, props} = await planUnit(2, ['KLO', 'TRA', 'ADAME']);
        directTo(props, HOME, wpt('BADAN'));
        props.modeController.switchToEnrObsMode();
        await showFpl(unit, 2);
        clearMessages(props);
        await clr(unit);
        expect(pageRows(unit)[0]).toBe('Delete FPL?     ');
        expect(cursorAt(unit)).toBe('Delete FPL?');
        await ent(unit);
        expect(idents(props, 2)).toEqual([]);
        expect(pageRows(unit)[0]).toBe('Copy FPL 0?     ');
        expect(props.modeController.isObsModeActive()).toBe(true);
    });

    it('Delete FPL? on FPL 0 with a plan leg active leaves nothing active', async () => {
        const {unit, props} = await planUnit(0, EIGHT);
        await showFpl(unit, 0);
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(1);
        await clr(unit);
        expect(pageRows(unit)[0]).toBe('Delete FPL?     ');
        await ent(unit);
        await unit.ticks(CALCULATION);
        expect(idents(props, 0)).toEqual([]);
        expect(activeIdent(props)).toBeNull();
        expect(cursorAt(unit)).toBeNull();
        expect(pageRows(unit)).toEqual(['  1:_____   >Dis', BLANK, BLANK, BLANK]);
        //The trainer, Q8: `--.-nm` in the status column
        expect(statusDistance(unit)).toBe('--.-nm');
        expect(unit.screen.text()[1].substring(0, 6)).toBe('------');
    });

    it('Delete FPL? on FPL 0 during a Direct To to a plan waypoint keeps the Direct To, off the plan', async () => {
        const {unit, props} = await planUnit(0, EIGHT);
        directTo(props, HOME, wpt('ZNEAR'));
        await showFpl(unit, 0);
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(2);
        await clr(unit);
        await ent(unit);
        await unit.ticks(CALCULATION);
        const active = props.memory.nav.activeWaypoint;
        expect(idents(props, 0)).toEqual([]);
        expect(active.isDctNavigation()).toBe(true);
        expect(active.getActiveFplIdx()).toBe(-1);
        expect(activeIdent(props)).toBe('ZNEAR');
        expect(statusDistance(unit)).not.toBe('--.-nm');
        expect(unit.screen.text()[1].substring(0, 6)).toBe('ZNEAR ');
        //NAV 1 still shows the Direct To: its symbol, the active arrow and the ident
        await showPage(unit, 'NAV', 1);
        expect(pageRows(unit)[0]).toBe(`       \u0110${ARROW} ZNEAR `);
    });

    it('CLR on Delete FPL? drops it, and so does a knob, which does nothing else', async () => {
        const {unit, props} = await planUnit(0, EIGHT);
        setFlightplan(props, 2, ['KLO', 'TRA', 'ADAME'].map(wpt));
        const drops: [string, () => void][] = [
            ['CLR', () => unit.panel.clr()],
            ['CRSR', () => unit.panel.crsr()],
            ['outer right', () => unit.panel.outer(1)],
            ['outer left', () => unit.panel.outer(-1)],
            ['inner right', () => unit.panel.inner(1)],
            ['inner left', () => unit.panel.inner(-1)],
        ];
        for (const idx of [0, 2]) {
            await showFpl(unit, idx);
            const rows = pageRows(unit);
            for (const [name, drop] of drops) {
                await clr(unit);
                expect(pageRows(unit)[0], name).toBe('Delete FPL?     ');
                drop();
                await unit.ticks();
                expect(mainPage(unit).getPage().pageNumber, name).toBe(idx);
                expect(cursorAt(unit), name).toBeNull();
                expect(pageRows(unit), name).toEqual(rows);
                //The question is gone: ENT deletes nothing
                await ent(unit);
                expect(idents(props, idx).length, name).toBe(idx === 0 ? EIGHT.length : 3);
            }
        }
    });

    it('the prompts go dark as a whole on the dark tick, underline too; Inverted? stays lit while Use? flashes', async () => {
        const {unit, props} = await planUnit(2, ['KLO', 'TRA', 'ADAME']);
        clearMessages(props);
        await showFpl(unit, 2);
        unit.panel.crsr();
        await unit.ticks();
        //Use?: ` Inverted?` keeps its characters lit and has no underline
        expect(await headerLooks(unit)).toEqual(promptLooks(4));
        expect(pageRows(unit)[0]).toBe('Use? Inverted?  ');
        unit.panel.outer(1);
        expect(await headerLooks(unit)).toEqual(promptLooks(14));
        unit.panel.crsr();
        await clr(unit);
        expect(await headerLooks(unit)).toEqual(promptLooks(11));
        unit.panel.clr();

        await showFpl(unit, 3);
        unit.panel.crsr();
        unit.panel.outer(-1);
        expect(pageRows(unit)[0]).toBe('Copy FPL 0?     ');
        expect(await headerLooks(unit)).toEqual(promptLooks(11));
        unit.panel.crsr();

        await showFpl(unit, 0);
        await clr(unit);
        expect(await headerLooks(unit)).toEqual(promptLooks(11));
    });

    it('a plan that empties under the cursor on Use? Inverted?: the cursor on Copy FPL 0?, and one click on to row 1', async () => {
        const {unit, props} = await planUnit(2, ['KLO', 'TRA', 'ADAME']);
        await showFpl(unit, 2);
        unit.panel.crsr();
        expect(await walk(unit, 1)).toEqual(['Use? Inverted?']);
        props.memory.flightplans[2].delete();
        await unit.ticks();
        expect(cursorAt(unit)).toBe('Copy FPL 0?');
        expect(await walk(unit, 1)).toEqual(['1']);
        expect(await walk(unit, -1)).toEqual(['Copy FPL 0?']);
    });

    it('keyboard: Enter on Use?, and on Delete FPL? Enter deletes and Delete drops the question', async () => {
        const {unit, props} = await planUnit(0, EIGHT);
        setFlightplan(props, 2, ['KLO', 'TRA', 'ADAME'].map(wpt));
        setFlightplan(props, 4, ['ZUE', 'TRA'].map(wpt));
        await showFpl(unit, 2);
        unit.panel.keyboard();
        await unit.ticks();
        expect(cursorAt(unit)).toBe('Use?');
        expect(unit.screen.text()[3].substring(0, 6)).toBe('*KYBD*');
        //A letter does nothing on a prompt
        unit.panel.type('K');
        await unit.ticks();
        expect(cursorAt(unit)).toBe('Use?');
        expect(pageRows(unit)[0]).toBe('Use? Inverted?  ');
        unit.panel.key('Enter');
        await unit.ticks();
        expect(idents(props, 0)).toEqual(['KLO', 'TRA', 'ADAME']);
        expect(mainPage(unit).getPage().pageNumber).toBe(0);
        expect(cursorAt(unit)).toBeNull();

        //Keyboard mode needs the cursor: CLR asks Delete FPL? with the cursor on, and the mode starts on it
        await showFpl(unit, 4);
        await clr(unit);
        unit.panel.keyboard();
        await unit.ticks();
        expect(unit.screen.text()[3].substring(0, 6)).toBe('*KYBD*');
        expect(cursorAt(unit)).toBe('Delete FPL?');
        unit.panel.key('Delete');
        await unit.ticks();
        expect(cursorAt(unit)).toBeNull();
        expect(pageRows(unit)[0]).toBe('Use? Inverted?  ');
        expect(idents(props, 4)).toEqual(['ZUE', 'TRA']);
        await clr(unit);
        unit.panel.keyboard();
        await unit.ticks();
        unit.panel.key('Enter');
        await unit.ticks();
        expect(idents(props, 4)).toEqual([]);
        expect(cursorAt(unit)).toBeNull();
    });
});

describe('Direct To with FPL 0 (3-33, 4-12; design of session 10, section 11.4)', () => {
    /** CRSR, and the outer knob clockwise from the label to waypoint `number` */
    async function cursorOnWaypoint(unit: HeadlessUnit, number: number): Promise<void> {
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorAt(unit)).toBe('label');
        for (let i = 1; i < number; i++) {
            unit.panel.outer(1);
        }
        await unit.ticks();
        expect(cursorAt(unit)).toBe(String(number));
    }

    it('D-> on FPL 0 with the cursor on waypoint 3 defaults to it and flies that copy; the plan continues after it', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        const active = props.memory.nav.activeWaypoint;
        expect(active.getActiveFplIdx()).toBe(1);
        await showFpl(unit, 0);
        await cursorOnWaypoint(unit, 3);
        unit.panel.directTo();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        expect(pageRows(unit)[2]).toBe('    ZNEAR       ');
        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Nav1Page);
        expect(active.getActiveFplIdx()).toBe(2);
        expect(active.isDctNavigation()).toBe(true);
        //4-12: the plan resumes after the Direct To waypoint
        active.sequenceToNextWaypoint();
        expect(active.getActiveFplIdx()).toBe(3);
        expect(active.isDctNavigation()).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it('the plan holds the waypoint twice: the copy under the cursor is flown', async () => {
        //TRA is waypoint 9, 12, 14, 16 and 18 of TWENTY
        const {unit, props} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        await cursorOnWaypoint(unit, 12);
        expect(mainPage(unit).getPage().shownWaypoint()?.icaoStruct.ident).toBe('TRA');
        expect(mainPage(unit).getPage().shownFplIdx()).toBe(11);
        unit.panel.directTo();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(11);
        expect(props.memory.nav.activeWaypoint.isDctNavigation()).toBe(true);
    });

    it('the label under the cursor, and the cursor off, give no waypoint: the default is the active waypoint (3-33 rule 4)', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        expect(mainPage(unit).getPage().shownWaypoint()).toBeNull();
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorAt(unit)).toBe('label');
        expect(mainPage(unit).getPage().shownWaypoint()).toBeNull();
        expect(mainPage(unit).getPage().shownFplIdx()).toBeNull();
        unit.panel.directTo();
        await unit.ticks();
        expect(pageRows(unit)[2]).toBe('    ZNAMD       ');
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(1);
    });

    /** D->, then CLR twice: the default blanked, then the Direct To page closed without a Direct To */
    async function leaveDirectTo(unit: HeadlessUnit): Promise<void> {
        await clr(unit);
        await clr(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
    }

    it('D-> during the delete question on waypoint 3 defaults to waypoint 3; the cursor is back on it after leaving', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        await cursorOnWaypoint(unit, 3);
        await clr(unit);
        expect(pageRows(unit)[2].substring(0, 11)).toBe('Del ZNEAR ?');
        unit.panel.directTo();
        await unit.ticks();
        expect(pageRows(unit)[2]).toBe('    ZNEAR       ');
        await leaveDirectTo(unit);
        expect(cursorAt(unit)).toBe('3');
        expect(pageRows(unit)[2].substring(0, 9)).toBe('  3:ZNEAR');
        expect(props.memory.nav.activeWaypoint.isDctNavigation()).toBe(false);

        //Again with the question, and ENT flies that waypoint
        await clr(unit);
        unit.panel.directTo();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(2);
        expect(props.memory.nav.activeWaypoint.isDctNavigation()).toBe(true);
        expect(unit.errors).toEqual([]);
    });

    it('D-> during the delete question on waypoint 12, scrolled, flies that copy of TRA; the cursor is back on it after leaving', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        await cursorOnWaypoint(unit, 12);
        await clr(unit);
        unit.panel.directTo();
        await unit.ticks();
        expect(pageRows(unit)[2]).toBe('    TRA         ');
        await leaveDirectTo(unit);
        expect(cursorAt(unit)).toBe('12');

        await clr(unit);
        unit.panel.directTo();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(11);
        expect(unit.errors).toEqual([]);
    });

    //The entry closed with the cursor on its row: the trainer, 2026-12-28 ("The cursor under covering pages", 1); the default is a call
    it('D-> during an entry in front of waypoint 5: the entry drops, the default is waypoint 5 and the cursor stays on it', async () => {
        const {unit, props} = await planUnit(0, EIGHT);
        await showFpl(unit, 0);
        await cursorOnWaypoint(unit, 5);
        unit.panel.inner(1);
        await unit.ticks();
        //The entry row stands as waypoint 5, and the last waypoint is number 9 now
        expect(numbers(unit)).toEqual(['3', '4', '5', '9']);
        unit.panel.directTo();
        await unit.ticks();
        expect(pageRows(unit)[2]).toBe('    ZZTF        ');
        await leaveDirectTo(unit);
        expect(cursorAt(unit)).toBe('5');
        expect(idents(props, 0)).toEqual(EIGHT);

        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.directTo();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(4);
        expect(idents(props, 0)).toEqual(EIGHT);
        expect(unit.errors).toEqual([]);
    });

    it('FPL 0 changed while the Direct To page shows: the index no longer holds the waypoint, and the waypoint is flown', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        await cursorOnWaypoint(unit, 3);
        unit.panel.directTo();
        await unit.ticks();
        expect(pageRows(unit)[2]).toBe('    ZNEAR       ');
        //ZZAA goes in front of ZNEAR: index 2 now holds ZZAA, and ZNEAR is waypoint 4
        const changed = ['ZCD12', 'ZNAMD', 'ZZAA', ...TWENTY.slice(2, 19)];
        setFlightplan(props, 0, changed.map(wpt));
        unit.panel.ent();
        await unit.ticks();
        const active = props.memory.nav.activeWaypoint;
        expect(active.getActiveWpt()?.icaoStruct.ident).toBe('ZNEAR');
        expect(active.getActiveFplIdx()).toBe(3);
        expect(unit.errors).toEqual([]);
    });

    it('the arrow on FPL 0 flashes during the alert', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 180);
        //0.5 NM at 180 kt: 10 s to go, within the alert; the last waypoint, so that no turn follows
        const near = addUserWaypoint(props, 'ALR2', HOME.lat + 0.5 / 60, HOME.lon);
        setFlightplan(props, 0, [wpt('ZCD12'), wpt('ZNAMD'), near]);
        await unit.ticks(CALCULATION);
        directTo(props, HOME, near);
        await showFpl(unit, 0);
        await unit.ticks(2 * CALCULATION);
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(2);
        expect(props.memory.nav.waypointAlert).toBe(true);
        const looks = await flashLooks(unit);
        const rows = looks.text.map(row => row.substring(7));
        //The whole plan fits: from waypoint 1, the target on row 2
        expect(rows[2].substring(0, 9)).toBe(`${ARROW} 3:ALR2 `);
        expect(looks.dark[2].substring(7)).toBe('B...............');
        expect(looks.lit[2].substring(7)).toBe('................');
        //The other rows stay lit
        for (const r of [0, 1, 3]) {
            expect(looks.dark[r].substring(7)).toBe('.'.repeat(16));
        }
    });

    it('the arrow and the leg symbols on FPL 0 are lit on every tick without the alert', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 180);
        directTo(props, HOME, wpt('ZNEAR'));
        await showFpl(unit, 0);
        expect(props.memory.nav.waypointAlert).toBe(false);
        let looks = await flashLooks(unit);
        expect(looks.text[1].substring(7, 16)).toBe(`${ARROW} 3:ZNEAR`);
        expect(looks.dark.map(row => row.substring(7))).toEqual(looks.lit.map(row => row.substring(7)));

        props.memory.nav.activeWaypoint.cancelDirectTo();
        await unit.ticks(CALCULATION);
        expect(props.memory.nav.waypointAlert).toBe(false);
        looks = await flashLooks(unit);
        expect(looks.text[1].substring(7, 8)).toBe(LEG_TO);
        expect(looks.dark.map(row => row.substring(7))).toEqual(looks.lit.map(row => row.substring(7)));
    });

    // The report of 2026-12-28 (docs/kln89-trainer-data/2026-12-28/report-fpl-window.md), "Cell 7 of a header", point 7, and
    // "Entry and alert on FPL 0", point 5
    describe('the symbol of the to waypoint during the alert (#658)', () => {
        /** FPL 0 with the leg 1 to 2 or a Direct To to 2 active, 1 NM before waypoint 2 at 180 kt: 20 s to go, within the alert */
        async function alertUnit(direct = false): Promise<{ unit: HeadlessUnit, props: PageProps }> {
            const {unit, props} = await poweredUnit({facilities: testDatabase()});
            props.userSettings.getSetting('turnAnticipation').set(false);
            const south = addUserWaypoint(props, 'ALR1', HOME.lat - 5 / 60, HOME.lon);
            const near = addUserWaypoint(props, 'ALR2', HOME.lat + 1 / 60, HOME.lon);
            setFlightplan(props, 0, [south, near, wpt('ZNEAR'), wpt('ZZAA')]);
            await unit.ticks(CALCULATION);
            if (direct) {
                directTo(props, HOME, near);
            }
            coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 180);
            await showFpl(unit, 0);
            await unit.ticks(2 * CALCULATION);
            const active = props.memory.nav.activeWaypoint;
            expect([active.getActiveFplIdx(), active.isDctNavigation(), props.memory.nav.waypointAlert]).toEqual([1, direct, true]);
            expect(heads(unit)).toEqual([`${direct ? ' ' : LEG_FROM} 1:ALR1 `, `${direct ? ARROW : LEG_TO} 2:ALR2 `, '  3:ZNEAR', '  4:ZZAA ']);
            return {unit, props};
        }

        it('is dark on the dark tick, the from symbol and the other rows lit', async () => {
            const {unit} = await alertUnit();
            const looks = await flashLooks(unit);
            const LIT = '.'.repeat(16);
            expect(looks.lit.map(row => row.substring(7))).toEqual([LIT, LIT, LIT, LIT]);
            expect(looks.dark.map(row => row.substring(7))).toEqual([LIT, 'B...............', LIT, LIT]);
        });

        it.each([['leg-to', false], ['the arrow of a Direct To', true]])('%s flashes with the cursor on another row and on its own', async (_name, direct) => {
            const {unit} = await alertUnit(direct);
            await cursorOnWaypoint(unit, 3);
            let looks = await flashLooks(unit);
            expect(looks.dark.map(row => row.substring(7, 12))).toEqual(['.....', 'B....', '....u', '.....']);
            await walk(unit, -1);
            expect(cursorAt(unit)).toBe('2');
            looks = await flashLooks(unit);
            expect(looks.lit[1].substring(7)).toBe('....UUUUU.......');
            expect(looks.dark[1].substring(7)).toBe('B...uuuuu.......');
        });

        //The alert is on until the turn's end (stubbed)
        it('flashes beside the new to waypoint after the sequencing in a turn', async () => {
            const {unit, props} = await alertUnit();
            Object.defineProperty(props.memory.nav, 'waypointAlert', {get: () => true, set: () => undefined, configurable: true});
            props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
            await unit.ticks();
            const looks = await flashLooks(unit);
            expect(looks.text.map(row => row.substring(7, 16))).toEqual(['  1:ALR1 ', `${LEG_FROM} 2:ALR2 `, `${LEG_TO} 3:ZNEAR`, '  4:ZZAA ']);
            expect(looks.dark.map(row => row.substring(7, 8))).toEqual(['.', '.', 'B', '.']);
        });
    });
});

// The trainer, 2026-12-28 (docs/kln89-trainer-record.md): a plan of five waypoints with nothing active
describe('the window of FPL 0 at the end of the plan (the trainer, 2026-12-28)', () => {
    /** FPL 0 with the first `count` waypoints of TWENTY and a Direct To off the plan, the cursor on the label */
    async function offPlanUnit(count: number, target: string): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const {unit, props} = await planUnit(0, TWENTY.slice(0, count));
        directTo(props, HOME, wpt(target));
        await unit.ticks(CALCULATION);
        await showFpl(unit, 0);
        await cursorOnLabel(unit);
        return {unit, props};
    }

    const fiveUnit = async (): Promise<HeadlessUnit> => (await offPlanUnit(5, 'KLO')).unit;

    /** FPL 0 with five waypoints, the page scrolled to its end, the cursor on the blank end */
    async function scrolledProps(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const {unit, props} = await offPlanUnit(5, 'KLO');
        await walk(unit, 5);
        if (cursorAt(unit) !== '6' || numbers(unit).join() !== '3,4,5,6') {
            throw new Error('Precondition: the cursor on the blank end of the scrolled page');
        }
        return {unit, props};
    }

    const scrolledUnit = async (): Promise<HeadlessUnit> => (await scrolledProps()).unit;

    /** FPL 1 with five waypoints, scrolled to its end under the header, the cursor on the blank end */
    async function numberedScrolled(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const {unit, props} = await planUnit(1, TWENTY.slice(0, 5));
        await showFpl(unit, 1);
        unit.panel.crsr();
        await unit.ticks();
        await walk(unit, 8);
        if (cursorAt(unit) !== '6' || numbers(unit).join() !== ',4,5,6') {
            throw new Error('Precondition: the cursor on the blank end of the scrolled page');
        }
        return {unit, props};
    }

    /** Deletes the waypoint under the cursor; the cursor and the rows after it */
    async function deleteHere(unit: HeadlessUnit): Promise<[string | null, string]> {
        await clr(unit);
        await ent(unit);
        return [cursorAt(unit), numbers(unit).join()];
    }

    //The record's block "2026-12-28, the window of FPL 0 at the end of a plan"; the report of 2026-12-28, C.3
    it('the cursor goes onto the last waypoint in the bottom row without a scroll (#645)', async () => {
        const unit = await fiveUnit();
        await walk(unit, 4);
        expect(cursorAt(unit)).toBe('5');
        expect(numbers(unit)).toEqual(['2', '3', '4', '5']);
        await walk(unit, 1);
        expect(cursorAt(unit)).toBe('6');
        expect(numbers(unit)).toEqual(['3', '4', '5', '6']);
    });

    //The rows follow from the rule (the report of 2026-12-28, rule 3); they were not read in the trainer
    it('during a Direct To to waypoint 1 the cursor stays on the page down to the blank end (#645)', async () => {
        const {unit, props} = await planUnit(0, TWENTY.slice(0, 5));
        directTo(props, HOME, wpt(TWENTY[0]));
        await unit.ticks(CALCULATION);
        await showFpl(unit, 0);
        await cursorOnLabel(unit);
        const read = (at: string | null): [string | null, string] => [at, numbers(unit).join()];
        const steps = [read(cursorAt(unit))];
        for (let i = 0; i < 6; i++) {
            const [at] = await walk(unit, 1);
            steps.push(read(at));
        }
        expect(steps).toEqual([
            ['label', ',1,2,5'], ['1', ',1,2,5'], ['2', ',1,2,5'], ['3', '1,2,3,5'], ['4', '2,3,4,5'], ['5', '2,3,4,5'], ['6', '3,4,5,6'],
        ]);
    });

    //The report of 2026-12-28, C.1: the rows under the header line
    it('a numbered plan of five: the outer knob onto the last waypoint and back (#645)', async () => {
        const {unit} = await planUnit(1, TWENTY.slice(0, 5));
        await showFpl(unit, 1);
        unit.panel.crsr();
        await unit.ticks();
        await walk(unit, 2);
        const read = async (direction: 1 | -1): Promise<[string | null, string]> => {
            const [at] = await walk(unit, direction);
            return [at, numbers(unit).slice(1).join(' ')];
        };
        expect([cursorAt(unit), numbers(unit).slice(1).join(' ')]).toEqual(['1', '1 2 5']);
        const down: [string | null, string][] = [];
        for (let i = 0; i < 6; i++) {
            down.push(await read(1));
        }
        expect(down).toEqual([
            ['label', '1 2 5'], ['2', '1 2 5'], ['3', '2 3 5'], ['4', '3 4 5'], ['5', '3 4 5'], ['6', '4 5 6'],
        ]);
        const up: [string | null, string][] = [];
        for (let i = 0; i < 6; i++) {
            up.push(await read(-1));
        }
        expect(up).toEqual([
            ['5', '4 5 6'], ['label', '4 5 6'], ['4', '4 5 6'], ['3', '3 4 5'], ['2', '2 3 5'], ['1', '1 2 5'],
        ]);
    });

    //The approval scrolls by the rule of the outer knob (the report of 2026-12-28, rule 3). The nearest reading is the
    //approval of C.3; these rows follow from the rule
    it('after ENT ENT the cursor goes onto the last waypoint in the bottom row without a scroll (#645)', async () => {
        const {unit} = await planUnit(0, TWENTY.slice(0, 3));
        await showFpl(unit, 0);
        await cursorOnLabel(unit);
        await walk(unit, 2);
        unit.panel.inner(1);
        await unit.ticks();
        expect(heads(unit)[2]).toBe('  3:ADAME');
        await ent(unit);
        await ent(unit);
        expect(cursorAt(unit)).toBe('4');
        expect(numbers(unit)).toEqual(['1', '2', '3', '4']);
    });

    it('an append shows the next blank row under the entry (#646)', async () => {
        const {unit} = await planUnit(0, TWENTY.slice(0, 2));
        await showFpl(unit, 0);
        await cursorOnLabel(unit);
        await walk(unit, 2);
        unit.panel.inner(1);
        await unit.ticks();
        expect(heads(unit).slice(2)).toEqual(['  3:ADAME', '  4:_____']);
    });

    //The report of 2026-12-28, B.2: the header line keeps its text until the approval. CLR was not read there
    it('an append to an empty numbered plan shows the blank row 2, and CLR brings one blank row back (#646)', async () => {
        const {unit} = await poweredUnit({facilities: testDatabase()});
        await showFpl(unit, 7);
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorAt(unit)).toBe('1');
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe('Copy FPL 0?     ');
        expect(heads(unit).slice(1)).toEqual(['  1:ADAME', '  2:_____', ' '.repeat(9)]);

        await clr(unit);
        expect(heads(unit).slice(1)).toEqual(['  1:_____', ' '.repeat(9), ' '.repeat(9)]);
        expect(cursorAt(unit)).toBe('1');
        expect(unit.errors).toEqual([]);
    });

    //The report of 2026-12-28, B.1: the entry alone in the bottom row
    it('the entry of the 20th waypoint stands in the bottom row without a scroll, and no blank row follows it (#646)', async () => {
        const {unit} = await offPlanUnit(19, 'BAE');
        await walk(unit, 19);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual(['20', '17,18,19,20']);
        unit.panel.inner(1);
        await unit.ticks();
        expect(numbers(unit)).toEqual(['17', '18', '19', '20']);
        expect(heads(unit)[3]).toBe(' 20:ADAME');
        await ent(unit);
        await ent(unit);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual(['20', '17,18,19,20']);
        expect(await walk(unit, 1)).toEqual(['20']);
        expect(numbers(unit)).toEqual(['17', '18', '19', '20']);
        expect(unit.errors).toEqual([]);
    });

    //Not read in the trainer: the top row keeps its index over the deletion (rule 2 of the report of 2026-12-28), and the
    //waypoint under the cursor moves up above it, so the page goes up to the entry
    it('the entry after the make-room question is on the page where the question was asked on the top row (#646)', async () => {
        const {unit} = await offPlanUnit(20, 'BAE');
        await walk(unit, 7);
        await walk(unit, -3);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual(['6', '6,7,8,20']);
        unit.panel.inner(1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplMakeRoomPage);
        await ent(unit);
        expect(heads(unit)).toEqual(['  5:ADAME', '  6:ZZSH ', '  7:KLO  ', ' 20:ADAME']);
        expect((await flashLooks(unit)).lit[0].substring(7)).toBe(ENTRY_LIT);
        expect(unit.errors).toEqual([]);
    });

    //The report of 2026-12-28, C.3
    it('an entry in front of the last waypoint in the bottom row is drawn there, and nothing scrolls (#646)', async () => {
        const unit = await fiveUnit();
        await walk(unit, 4);
        const before = heads(unit);
        expect(numbers(unit)).toEqual(['2', '3', '4', '5']);

        unit.panel.inner(1);
        await unit.ticks();
        expect(heads(unit)).toEqual([...before.slice(0, 3), '  5:ADAME']);
        await clr(unit);
        expect(heads(unit)).toEqual(before);
        expect(cursorAt(unit)).toBe('5');

        unit.panel.inner(1);
        await unit.ticks();
        await ent(unit);
        await ent(unit);
        expect(heads(unit)).toEqual([before[1], before[2], '  5:ADAME', '  6:ZZTF ']);
        expect(cursorAt(unit)).toBe('6');
        expect(unit.errors).toEqual([]);
    });

    //The report of 2026-12-28, C.3, read on a numbered plan too
    it('an entry in front of the last waypoint of a numbered plan does not scroll under the header (#646)', async () => {
        const {unit} = await numberedScrolled();
        await walk(unit, -4);
        await walk(unit, 3);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual(['5', ',3,4,5']);
        unit.panel.inner(1);
        await unit.ticks();
        expect(heads(unit).slice(1)).toEqual(['  3:ZNEAR', '  4:ZZAA ', '  5:ADAME']);
    });

    //The report of 2026-12-28, A.3
    it('a deletion at the end keeps the top row, down to the blank row alone (#647)', async () => {
        const unit = await scrolledUnit();
        await walk(unit, -1);
        expect(await deleteHere(unit)).toEqual(['5', '3,4,5,']);
        expect(heads(unit).slice(2)).toEqual(['  5:_____', ' '.repeat(9)]);

        await walk(unit, -1);
        expect(await deleteHere(unit)).toEqual(['4', '3,4,,']);
        await walk(unit, -2); //The label is the stop between row 4 and the top row
        expect(await deleteHere(unit)).toEqual(['3', '3,,,']);

        expect(await walk(unit, 1)).toEqual(['label']);
        expect(await walk(unit, 1)).toEqual(['label']);
        expect(await walk(unit, -1)).toEqual(['3']);
        expect(numbers(unit)).toEqual(['3', '', '', '']);
        expect(await walk(unit, -1)).toEqual(['2']);
        expect(numbers(unit)).toEqual(['2', '3', '', '']);
        expect(await walk(unit, -1)).toEqual(['1']);
        expect(numbers(unit)).toEqual(['1', '2', '3', '']);
        expect(unit.errors).toEqual([]);
    });

    //The report of 2026-12-28, A.1
    it('a deletion with the cursor inside the window keeps the top row (#647)', async () => {
        const unit = await scrolledUnit();
        await walk(unit, -5);
        await walk(unit, 3);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual(['4', '2,3,4,5']);
        expect(await deleteHere(unit)).toEqual(['4', '2,3,4,5']);
        expect(heads(unit)[3]).toBe('  5:_____');
    });

    //The report of 2026-12-28, A.2: the top row and the gap stay
    it('a deletion in the middle of a long plan keeps the top row and the last waypoint (#647)', async () => {
        const {unit} = await offPlanUnit(9, 'ADAME');
        await walk(unit, 4);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual(['5', '3,4,5,9']);
        expect(await deleteHere(unit)).toEqual(['5', '3,4,5,8']);
        expect(heads(unit).slice(2)).toEqual(['  5:ZZSH ', '  8:TRA  ']);
    });

    it('a deletion on the top row keeps the top row and the last waypoint (#647)', async () => {
        const {unit} = await offPlanUnit(9, 'ADAME');
        await walk(unit, 4);
        await walk(unit, -3);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual(['3', '3,4,5,9']);
        expect(await deleteHere(unit)).toEqual(['3', '3,4,5,8']);
        expect(heads(unit)[0]).toBe('  3:ZZAA ');
    });

    //The report of 2026-12-28, A.6
    it('a deletion on a numbered plan keeps the top row under the header, also with the cursor off (#647)', async () => {
        const {unit} = await numberedScrolled();
        await walk(unit, -1);
        expect(await deleteHere(unit)).toEqual(['5', ',4,5,']);
        expect(heads(unit)[2]).toBe('  5:_____');

        unit.panel.crsr();
        await unit.ticks(CALCULATION);
        expect(cursorAt(unit)).toBeNull();
        expect(numbers(unit)).toEqual(['', '4', '5', '']);
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorAt(unit)).toBe('Use?');
        expect(numbers(unit)).toEqual(['', '4', '5', '']);

        expect(await walk(unit, 2)).toEqual(['Use? Inverted?', '1']);
        expect(numbers(unit)).toEqual(['', '1', '2', '4']);
    });

    //The report of 2026-12-28, A.6: the blank row alone
    it('a deletion of the last row but the blank one leaves that on the top row of a numbered plan (#647)', async () => {
        const {unit} = await numberedScrolled();
        await walk(unit, -1);
        await deleteHere(unit);
        expect(await walk(unit, -2)).toEqual(['label', '4']);
        expect(await deleteHere(unit)).toEqual(['4', ',4,,']);
        const read: [string | null, string][] = [];
        for (let i = 0; i < 3; i++) {
            const [at] = await walk(unit, -1);
            read.push([at, numbers(unit).join()]);
        }
        expect(read).toEqual([['3', ',3,4,'], ['2', ',2,3,4'], ['1', ',1,2,3']]);
    });

    //The report of 2026-12-28, A.4
    it('an append after a deletion fills the short view, the top row staying (#647)', async () => {
        const unit = await scrolledUnit();
        await walk(unit, -1);
        await deleteHere(unit);
        unit.panel.inner(1);
        await unit.ticks();
        expect(numbers(unit).slice(0, 3)).toEqual(['3', '4', '5']);
        await ent(unit);
        await ent(unit);
        expect(cursorAt(unit)).toBe('6');
        expect(heads(unit)).toEqual(['  3:ZNEAR', '  4:ZZAA ', '  5:ADAME', '  6:_____']);
    });

    //The report of 2026-12-28, A.3
    it('the short view stays with the cursor off, and off and on again, with nothing active (#647)', async () => {
        const unit = await scrolledUnit();
        await walk(unit, -1);
        await deleteHere(unit);
        unit.panel.crsr();
        await unit.ticks(2 * CALCULATION);
        expect(cursorAt(unit)).toBeNull();
        expect(numbers(unit)).toEqual(['3', '4', '5', '']);
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorAt(unit)).toBe('label');
        expect(numbers(unit)).toEqual(['3', '4', '5', '']);
    });

    //No reading of the trainer: more waypoints gone at once than a procedure has. The page may not be empty
    describe('a plan replaced by a much shorter one under the scrolled page (#647)', () => {
        it('FPL 0 shows the blank end under the cursor, and the outer knob brings the waypoints', async () => {
            const {unit, props} = await scrolledProps();
            setFlightplan(props, 0, [wpt('ZCD12'), wpt('ZNAMD')]);
            await unit.ticks(CALCULATION);
            expect(numbers(unit)).toEqual(['3', '', '', '']);
            expect(cursorAt(unit)).toBe('3');
            expect(await walk(unit, -1)).toEqual(['2']);
            expect(heads(unit).slice(0, 2)).toEqual(['  2:ZNAMD', '  3:_____']);
            expect(unit.errors).toEqual([]);
        });

        it('a numbered plan does the same', async () => {
            const {unit, props} = await numberedScrolled();
            setFlightplan(props, 1, [wpt('ZCD12'), wpt('ZNAMD')]);
            await unit.ticks(CALCULATION);
            expect(numbers(unit)).toEqual(['', '3', '', '']);
            expect(cursorAt(unit)).toBe('3');
            expect(unit.errors).toEqual([]);
        });
    });

    //A call of the design (section 3.2): an emptied plan shows from its start, and so does what fills it next
    it('a plan emptied by `Delete FPL?` shows from its start, also once `Copy FPL 0?` fills it (#647)', async () => {
        const {unit, props} = await numberedScrolled();
        setFlightplan(props, 0, EIGHT.map(wpt));
        unit.panel.crsr();
        await unit.ticks();
        unit.panel.clr();
        await ent(unit);
        expect(numbers(unit)).toEqual(['', '1', '', '']);
        unit.panel.crsr();
        await unit.ticks();
        expect(await walk(unit, -1)).toEqual(['Copy FPL 0?']);
        await ent(unit);
        expect(numbers(unit)).toEqual(['', '1', '2', '8']);
        expect(unit.errors).toEqual([]);
    });

    //The report of 2026-12-28, D
    it('`Delete FPL?` gives up the scrolled view (#648)', async () => {
        const unit = await scrolledUnit();
        unit.panel.crsr();
        await unit.ticks();
        await clr(unit);
        expect(numbers(unit)).toEqual(['', '1', '2', '5']);
        await clr(unit);
        expect(numbers(unit)).toEqual(['1', '2', '3', '5']);
    });

    /** Twenty waypoints in FPL 0 with leg 11 to 12 active, the page shown with the cursor off */
    async function middleLeg(): Promise<HeadlessUnit> {
        const {unit, props} = await planUnit(0, TWENTY);
        for (let i = 0; i < 10; i++) {
            props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
        }
        await showFpl(unit, 0);
        expect(numbers(unit)).toEqual(['11', '12', '13', '20']);
        return unit;
    }

    /** The cursor scrolls the page from there to the plan's start and goes off */
    async function scrollToStart(unit: HeadlessUnit): Promise<void> {
        await cursorOnLabel(unit);
        await walk(unit, -11);
        expect(cursorAt(unit)).toBe('1');
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorAt(unit)).toBeNull();
        expect(numbers(unit)).toEqual(['1', '2', '3', '20']);
    }

    //The report of 2026-12-28, D.1: leg 11 to 12 of 20
    it('`Delete FPL?` shows the plan from its start, and dropped in any way the view is the automatic one (#648)', async () => {
        const unit = await middleLeg();
        const drops: [string, () => void][] = [
            ['CLR', () => unit.panel.clr()],
            ['CRSR', () => unit.panel.crsr()],
            ['outer right', () => unit.panel.outer(1)],
            ['outer left', () => unit.panel.outer(-1)],
            ['inner right', () => unit.panel.inner(1)],
            ['inner left', () => unit.panel.inner(-1)],
        ];
        for (const [name, drop] of drops) {
            await scrollToStart(unit);
            await clr(unit);
            expect(pageRows(unit)[0], name).toBe('Delete FPL?     ');
            expect(numbers(unit), name).toEqual(['', '1', '2', '20']);
            drop();
            await unit.ticks();
            expect(numbers(unit), name).toEqual(['11', '12', '13', '20']);
        }
        //Without a scroll the question shows the same rows
        await clr(unit);
        expect(numbers(unit)).toEqual(['', '1', '2', '20']);
        await clr(unit);
        expect(numbers(unit)).toEqual(['11', '12', '13', '20']);
        expect(unit.errors).toEqual([]);
    });

    it('`Delete FPL?` asked and dropped within one display tick gives up the scrolled view all the same (#648)', async () => {
        const unit = await middleLeg();
        await scrollToStart(unit);
        unit.panel.clr();
        unit.panel.clr();
        await unit.ticks();
        expect(cursorAt(unit)).toBeNull();
        expect(numbers(unit)).toEqual(['11', '12', '13', '20']);
    });

    //The report of 2026-12-28, "Delete FPL? during a Direct To to waypoint 1": the question's rows start at waypoint 1,
    //without the empty row, which is back after it
    it('`Delete FPL?` during a Direct To to waypoint 1 shows no empty row above it (#648)', async () => {
        const {unit, props} = await planUnit(0, TWENTY.slice(0, 5));
        directTo(props, HOME, wpt('ZCD12'));
        await unit.ticks(CALCULATION);
        await showFpl(unit, 0);
        expect(numbers(unit)).toEqual(['', '1', '2', '5']);
        expect(pageRows(unit)[0]).toContain('>Dis');
        await clr(unit);
        expect(numbers(unit)).toEqual(['', '1', '2', '5']);
        expect(pageRows(unit)[1]).toContain('>Dis');
        expect(pageRows(unit)[1]).toContain('1:ZCD12');
    });

    //The report of 2026-12-28, D.1: a numbered plan
    it('`Delete FPL?` on a scrolled numbered plan shows its start, and so does the header after it (#648)', async () => {
        const {unit} = await numberedScrolled();
        unit.panel.crsr();
        await unit.ticks();
        expect(numbers(unit)).toEqual(['', '4', '5', '6']);
        await clr(unit);
        expect(pageRows(unit)[0]).toBe('Delete FPL?     ');
        expect(numbers(unit)).toEqual(['', '1', '2', '5']);
        await clr(unit);
        expect(pageRows(unit)[0]).toBe('Use? Inverted?  ');
        expect(numbers(unit)).toEqual(['', '1', '2', '5']);
    });
});

// The report of 2026-12-28 (docs/kln89-trainer-data/2026-12-28/report-fpl-window.md), "Cursor off and the active leg"
describe('the view of FPL 0 when the cursor goes off (#651)', () => {
    /** FPL 0 with twenty waypoints and leg 1 to 2 active, the cursor on the label */
    async function cursorUnit(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const {unit, props} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        await cursorOnLabel(unit);
        return {unit, props};
    }

    async function cursorOff(unit: HeadlessUnit): Promise<void> {
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorAt(unit)).toBeNull();
    }

    it('goes to the active leg after a sequencing under the cursor, though the cursor scrolled after it', async () => {
        const {unit, props} = await cursorUnit();
        props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
        await unit.ticks();
        await walk(unit, 7);
        expect(numbers(unit)).toEqual(['6', '7', '8', '20']);
        await cursorOff(unit);
        expect(numbers(unit)).toEqual(['2', '3', '4', '20']);
    });

    it('goes to the target after a Direct To to the same leg under the cursor, though the cursor scrolled after it', async () => {
        const {unit, props} = await cursorUnit();
        const active = props.memory.nav.activeWaypoint;
        const leg = active.getActiveLeg();
        directTo(props, HOME, wpt('ZNAMD'));
        await unit.ticks();
        expect(active.getActiveLeg()).toBe(leg); //Precondition: only the Direct To tells the change
        await walk(unit, 7);
        expect(numbers(unit)).toEqual(['6', '7', '8', '20']);
        await cursorOff(unit);
        expect(numbers(unit)).toEqual(['1', '2', '3', '20']);
    });

    it('stays where the cursor scrolled it the next time, with no other change', async () => {
        const {unit, props} = await cursorUnit();
        props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
        await unit.ticks();
        await cursorOff(unit);
        await cursorOnLabel(unit);
        await walk(unit, 7);
        const scrolled = numbers(unit);
        expect(scrolled).toEqual(['7', '8', '9', '20']);
        await cursorOff(unit);
        await unit.ticks(2 * CALCULATION);
        expect(numbers(unit)).toEqual(scrolled);
    });

    //A.7: leg 1 to 2 of six, scrolled to the end
    it('keeps the short view after a deletion at the end, the active leg unchanged', async () => {
        const {unit, props} = await planUnit(0, TWENTY.slice(0, 6));
        const leg = props.memory.nav.activeWaypoint.getActiveLeg();
        await showFpl(unit, 0);
        await cursorOnLabel(unit);
        await walk(unit, 6);
        await walk(unit, -1);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual(['6', '4,5,6,7']);
        await clr(unit);
        await ent(unit);
        expect(numbers(unit)).toEqual(['4', '5', '6', '']);
        await cursorOff(unit);
        await unit.ticks(2 * CALCULATION);
        expect(props.memory.nav.activeWaypoint.getActiveLeg()).toBe(leg);
        expect(numbers(unit)).toEqual(['4', '5', '6', '']);
    });

    //A.7's rule on a view the cursor did not scroll: the automatic view would go up a row to show the last waypoint
    it('keeps the view after a deletion the cursor did not scroll for, the active leg unchanged', async () => {
        const {unit, props} = await planUnit(0, TWENTY.slice(0, 8));
        directTo(props, HOME, wpt(TWENTY[5]));
        await showFpl(unit, 0);
        const leg = props.memory.nav.activeWaypoint.getActiveLeg();
        expect(numbers(unit)).toEqual(['5', '6', '7', '8']);
        await cursorOnLabel(unit);
        await walk(unit, 3);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual(['8', '5,6,7,8']);
        await clr(unit);
        await ent(unit);
        await cursorOff(unit);
        await unit.ticks(2 * CALCULATION);
        expect(props.memory.nav.activeWaypoint.getActiveLeg()).toBe(leg);
        expect(numbers(unit)).toEqual(['5', '6', '7', '8']);
        expect(pageRows(unit)[3]).toBe(blankEndRow(8));
    });

    //H.n1: a plan built with the cursor on, nothing active
    it('keeps the view an append scrolled, with nothing active', async () => {
        const {unit, props} = await planUnit(0, TWENTY.slice(0, 3));
        directTo(props, HOME, wpt('KLO'));
        await showFpl(unit, 0);
        await cursorOnLabel(unit);
        await walk(unit, 3);
        expect(cursorAt(unit)).toBe('4');
        unit.panel.inner(1);
        await unit.ticks();
        await ent(unit);
        await ent(unit);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual(['5', '2,3,4,5']);
        await cursorOff(unit);
        await unit.ticks(2 * CALCULATION);
        expect(numbers(unit)).toEqual(['2', '3', '4', '5']);
    });

    //No reading of the trainer for these: the change under the cursor is not lost, however short the cursor is off
    it.each([
        {how: 'within one display tick', ticks: 0},
        {how: 'for a display tick', ticks: 1},
    ])('goes to the active leg too when the cursor is off only $how', async ({ticks}) => {
        const {unit, props} = await cursorUnit();
        await walk(unit, 7);
        expect(numbers(unit)).toEqual(['6', '7', '8', '20']);
        props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
        await unit.ticks();
        expect(numbers(unit)).toEqual(['6', '7', '8', '20']);
        unit.panel.crsr();
        await unit.ticks(ticks);
        unit.panel.crsr();
        await unit.ticks();
        expect([cursorAt(unit), numbers(unit).join()]).toEqual(['label', '2,3,4,20']);
        await cursorOff(unit);
        expect(numbers(unit)).toEqual(['2', '3', '4', '20']);
    });

    //Not read in the trainer; it follows from what the page compares, the state with the cursor off before and after
    it('stays after a Direct To under the cursor that is canceled again before the cursor goes off', async () => {
        const {unit, props} = await cursorUnit();
        await walk(unit, 7);
        const active = props.memory.nav.activeWaypoint;
        const leg = active.getActiveLeg();
        directTo(props, HOME, wpt('ZNAMD'));
        await unit.ticks();
        active.cancelDirectTo();
        await unit.ticks(CALCULATION);
        expect(active.getActiveLeg()).toBe(leg); //Precondition: all as before the Direct To
        expect(active.isDctNavigation()).toBe(false);
        expect(numbers(unit)).toEqual(['6', '7', '8', '20']);
        await cursorOff(unit);
        await unit.ticks(2 * CALCULATION);
        expect(numbers(unit)).toEqual(['6', '7', '8', '20']);
    });

    it('goes to the active leg after a Direct To that ends under the cursor on the same leg', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        directTo(props, HOME, wpt('ZNAMD'));
        await showFpl(unit, 0);
        await cursorOnLabel(unit);
        await walk(unit, 8);
        expect(numbers(unit)).toEqual(['7', '8', '9', '20']);
        const active = props.memory.nav.activeWaypoint;
        const leg = active.getActiveLeg();
        active.cancelDirectTo();
        await unit.ticks();
        expect([active.getActiveLeg() === leg, active.isDctNavigation()]).toEqual([true, false]);
        await cursorOff(unit);
        expect(numbers(unit)).toEqual(['1', '2', '3', '20']);
    });

    //The trainer, 2026-12-28 ("Kept view, two more cases", 1) for the entry in front; A.7 for an edit behind
    it.each([
        {before: '2', active: 6, rows: ['6', '7', '8', '13'], what: 'goes to the target of a Direct To after an entry in front of it, which gives it another number'},
        {before: '9', active: 5, rows: ['10', '11', '12', '13'], what: 'stays after an entry behind the target of a Direct To'},
    ])('$what', async ({before, active, rows}) => {
        const {unit, props} = await planUnit(0, TWENTY.slice(0, 12));
        directTo(props, HOME, wpt(TWENTY[5]));
        await showFpl(unit, 0);
        await cursorOnLabel(unit);
        expect(numbers(unit)).toEqual(['5', '6', '7', '12']);
        for (let i = 0; i < 10 && cursorAt(unit) !== before; i++) {
            await walk(unit, Number(before) < 5 ? -1 : 1);
        }
        unit.panel.inner(1);
        await unit.ticks();
        await ent(unit);
        await ent(unit);
        expect(cursorAt(unit)).toBe(String(Number(before) + 1));
        for (let i = 0; i < 20 && cursorAt(unit) !== '13'; i++) {
            await walk(unit, 1);
        }
        expect(numbers(unit)).toEqual(['10', '11', '12', '13']);
        await cursorOff(unit);
        await unit.ticks(2 * CALCULATION);
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(active);
        expect(numbers(unit)).toEqual(rows);
    });

    //The trainer read the change of the number during a Direct To only (above); a plan leg follows by the same rule
    it.each([
        {edit: 'a deletion', active: 2, rows: ['2', '3', '4', '11']},
        {edit: 'an entry', active: 4, rows: ['4', '5', '6', '13']},
    ])('goes to the active leg after $edit in front of its from waypoint, the leg the same with another number', async ({edit, active, rows}) => {
        const [from, to] = [position(wpt(TWENTY[2])), position(wpt(TWENTY[3]))];
        //In the middle of leg 3 to 4, so that it is the nearest leg before and after the edit (#551)
        const {unit, props} = await poweredUnit({
            facilities: testDatabase(), position: {lat: (from.lat + to.lat) / 2, lon: (from.lon + to.lon) / 2},
        });
        setFlightplan(props, 0, TWENTY.slice(0, 12).map(wpt));
        await unit.ticks(CALCULATION);
        await showFpl(unit, 0);
        const nav = props.memory.nav.activeWaypoint;
        const leg = nav.getActiveLeg();
        expect([nav.getActiveFplIdx(), nav.isDctNavigation()]).toEqual([3, false]);
        expect(numbers(unit)).toEqual(['3', '4', '5', '12']);
        await cursorOnLabel(unit);
        for (let i = 0; i < 5 && cursorAt(unit) !== '1'; i++) {
            await walk(unit, -1);
        }
        if (edit === 'a deletion') {
            await clr(unit);
        } else {
            unit.panel.inner(1);
            await unit.ticks();
            await ent(unit);
        }
        await ent(unit);
        const end = String(props.memory.flightplans[0].getLegs().length + 1);
        for (let i = 0; i < 20 && cursorAt(unit) !== end; i++) {
            await walk(unit, 1);
        }
        await unit.ticks(CALCULATION);
        expect(numbers(unit)[3]).toBe(end); //Precondition: scrolled to the end
        //Precondition: only the number tells
        expect([nav.getActiveLeg() === leg, nav.isDctNavigation(), nav.getActiveFplIdx()]).toEqual([true, false, active]);
        await cursorOff(unit);
        expect(numbers(unit)).toEqual(rows);
        expect(unit.errors).toEqual([]);
    });

    //The trainer, 2026-12-28, "Kept view, two more cases", 1
    it('loses the empty row of a Direct To to waypoint 1 when the cursor goes off after an entry in front of it', async () => {
        const {unit, props} = await planUnit(0, TWENTY.slice(0, 7));
        directTo(props, HOME, wpt('ZCD12'));
        await showFpl(unit, 0);
        expect(numbers(unit)).toEqual(['', '1', '2', '7']);
        await cursorOnLabel(unit);
        await walk(unit, 1);
        expect(cursorAt(unit)).toBe('1');
        unit.panel.inner(1);
        await unit.ticks();
        await ent(unit);
        await ent(unit);
        await unit.ticks(CALCULATION);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual(['2', ',1,2,8']);
        expect(pageRows(unit)[2].substring(0, 9)).toBe(`${ARROW} 2:ZCD12`);
        await cursorOff(unit);
        expect(numbers(unit)).toEqual(['1', '2', '3', '8']);
        expect(pageRows(unit)[1].substring(0, 9)).toBe(`${ARROW} 2:ZCD12`);
    });

    //Not read in the trainer: a marking that begins, by the rule of the one that ends (#633)
    it('goes to the target once FPL 0 marks it, the target of an off-plan Direct To appended under the cursor', async () => {
        const {unit, props} = await planUnit(0, TWENTY.slice(0, 7));
        directTo(props, HOME, wpt('BADAN'));
        await showFpl(unit, 0);
        await cursorOnLabel(unit);
        props.memory.flightplans[0].insertLeg(7, {wpt: wpt('BADAN'), type: KLNLegType.USER});
        await unit.ticks();
        expect(numbers(unit)).toEqual(['1', '2', '3', '8']);
        await cursorOff(unit);
        expect(numbers(unit)).toEqual(['5', '6', '7', '8']);
    });

    it('goes to the target once FPL 0 marks it, a second waypoint appended during a Direct To to the only one', async () => {
        const {unit, props} = await planUnit(0, ['ZNAMD']);
        directTo(props, HOME, wpt('ZNAMD'));
        await showFpl(unit, 0);
        const active = props.memory.nav.activeWaypoint;
        const leg = active.getActiveLeg();
        await cursorOnLabel(unit);
        props.memory.flightplans[0].insertLeg(1, {wpt: wpt('ZNEAR'), type: KLNLegType.USER});
        await unit.ticks();
        expect([active.getActiveLeg() === leg, active.isDctNavigation()]).toEqual([true, true]); //Precondition: only the marking tells
        expect(numbers(unit)).toEqual(['1', '2', '3', '']);
        await cursorOff(unit);
        expect(numbers(unit)).toEqual(['', '1', '2', '3']);
        expect(pageRows(unit)[1].substring(0, 9)).toBe(`${ARROW} 1:ZNAMD`);
    });

    //"OBS mode and the kept view", 4; back on the list by the rule of the course (#667), not read for `Leg`
    it.each([
        {back: 0, at: 'mode', what: 'on `Leg`'},
        {back: 1, at: '1', what: 'on `Leg` and back on the list'},
    ])('no row moves at a sequencing with the cursor $what, and the page goes to the active leg when it goes off', async ({back, at}) => {
        const {unit, props} = await cursorUnit();
        expect(await walk(unit, -2)).toEqual(['1', 'mode']);
        expect(heads(unit).slice(0, 2)).toEqual([`${LEG_FROM} 1:ZCD12`, `${LEG_TO} 2:ZNAMD`]);
        props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
        await unit.ticks(2 * CALCULATION);
        expect(numbers(unit)).toEqual(['1', '2', '3', '20']);
        expect(heads(unit).slice(0, 3)).toEqual(['  1:ZCD12', `${LEG_FROM} 2:ZNAMD`, `${LEG_TO} 3:ZNEAR`]);
        await walk(unit, back);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual([at, '1,2,3,20']);
        await cursorOff(unit);
        expect(numbers(unit)).toEqual(['2', '3', '4', '20']);
    });

    /** Twenty waypoints with leg 10 to 11 active, the page shown with the cursor off */
    async function tenthLeg(): Promise<HeadlessUnit> {
        const {unit, props} = await planUnit(0, TWENTY);
        for (let i = 0; i < 9; i++) {
            props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
        }
        await showFpl(unit, 0);
        expect(numbers(unit)).toEqual(['10', '11', '12', '20']);
        return unit;
    }

    /** `Delete FPL?` asked there */
    async function questionUnit(): Promise<HeadlessUnit> {
        const unit = await tenthLeg();
        await clr(unit);
        expect(numbers(unit)).toEqual(['', '1', '2', '20']);
        return unit;
    }

    it('goes to the active leg after OBS under `Delete FPL?`, the cursor on the course', async () => {
        const unit = await questionUnit();
        await pressObs(unit);
        expect(cursorAt(unit)).toBe('mode');
        expect(numbers(unit)).toEqual(['10', '11', '12', '20']);
    });

    it.each([
        {when: 'after a display tick', ticks: 1},
        {when: 'within one display tick', ticks: 0},
    ])('goes to the active leg after `Delete FPL?` and D-> $when, which turns the cursor off and offers the active waypoint', async ({ticks}) => {
        const unit = await tenthLeg();
        unit.panel.clr();
        await unit.ticks(ticks);
        unit.panel.directTo();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        expect(pageRows(unit)[2].trim()).toBe(TWENTY[10]);
        await clr(unit);
        await clr(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual([null, '10,11,12,20']);
        await cursorOnLabel(unit);
        expect(numbers(unit)).toEqual(['10', '11', '12', '20']);
    });

    it('follows a sequencing at once after `Delete FPL?` was dropped, the cursor off with it', async () => {
        const {unit, props} = await planUnit(0, TWENTY);
        await showFpl(unit, 0);
        await clr(unit, 1);
        await clr(unit, 1);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual([null, '1,2,3,20']);
        props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
        await unit.ticks();
        expect(numbers(unit)).toEqual(['2', '3', '4', '20']);
    });

    it('shows four rows of the active leg after `Delete FPL?` dropped and CRSR within one display tick', async () => {
        const {unit, props} = await planUnit(0, TWENTY.slice(0, 6));
        for (let i = 0; i < 4; i++) {
            props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
        }
        await showFpl(unit, 0);
        expect(numbers(unit)).toEqual(['3', '4', '5', '6']);
        await clr(unit);
        unit.panel.clr();
        unit.panel.crsr();
        await unit.ticks();
        expect([cursorAt(unit), numbers(unit).join()]).toEqual(['label', '3,4,5,6']);
    });

    it('goes to the active leg after `Delete FPL?` asked and dropped and CRSR within one display tick', async () => {
        const {unit, props} = await cursorUnit();
        for (let i = 0; i < 10; i++) {
            props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
        }
        await cursorOff(unit);
        await cursorOnLabel(unit);
        await walk(unit, -8);
        await cursorOff(unit);
        expect(numbers(unit)).toEqual(['4', '5', '6', '20']);
        unit.panel.clr();
        unit.panel.clr();
        unit.panel.crsr();
        await unit.ticks();
        expect([cursorAt(unit), numbers(unit).join()]).toEqual(['label', '11,12,13,20']);
        await cursorOff(unit);
        expect(numbers(unit)).toEqual(['11', '12', '13', '20']);
    });
});

// The report of 2026-12-28 (docs/kln89-trainer-data/2026-12-28/report-fpl-window.md), "OBS mode and the kept view"
describe('the view of FPL 0 and the OBS key (#651)', () => {
    const SCROLLED = ['5', '6', '7', '8'];
    const ANEW = ['1', '2', '3', '7'];
    const ACTIVE = [{active: 'a plan leg', direct: false}, {active: 'a Direct To to a waypoint of the plan', direct: true}];

    async function crsr(unit: HeadlessUnit): Promise<void> {
        unit.panel.crsr();
        await unit.ticks();
    }

    /** The outer knob clockwise to the blank end, waypoint 8 */
    async function toTheEnd(unit: HeadlessUnit): Promise<void> {
        for (let i = 0; i < 12 && cursorAt(unit) !== '8'; i++) {
            await walk(unit, 1);
        }
        expect([cursorAt(unit), numbers(unit)]).toEqual(['8', SCROLLED]);
    }

    /** Seven waypoints in Leg mode with waypoint 2 active, scrolled to the end, the cursor on the blank end */
    async function scrolledInLeg(direct: boolean): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const {unit, props} = await planUnit(0, TWENTY.slice(0, 7));
        if (direct) {
            directTo(props, HOME, wpt('ZNAMD'));
        }
        await showFpl(unit, 0);
        expect(numbers(unit)).toEqual(ANEW);
        await cursorOnLabel(unit);
        await toTheEnd(unit);
        return {unit, props};
    }

    /** The same in OBS mode, whose view showed with the cursor off before the scroll, the cursor off */
    async function scrolledInObs(direct: boolean): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const {unit, props} = await scrolledInLeg(direct);
        await pressObs(unit);
        await crsr(unit);
        expect([cursorAt(unit), numbers(unit)]).toEqual([null, ANEW]);
        await crsr(unit);
        expect(cursorAt(unit)).toBe('mode');
        await toTheEnd(unit);
        await crsr(unit);
        await unit.ticks(2 * CALCULATION);
        expect([cursorAt(unit), numbers(unit)]).toEqual([null, SCROLLED]);
        expect(props.modeController.isObsModeActive()).toBe(true);
        return {unit, props};
    }

    //Cases 1, 2 and 6; the Direct To with the cursor on was not read. With a Direct To only the mode changes
    it.each(ACTIVE.flatMap(a => [{...a, cursor: 'off'}, {...a, cursor: 'on'}]))('OBS over a scrolled page with the cursor $cursor, $active: no row moves with the cursor on the course, and the view is set anew when it goes off', async ({direct, cursor}) => {
        const {unit, props} = await scrolledInLeg(direct);
        if (cursor === 'off') {
            await crsr(unit);
            expect(numbers(unit)).toEqual(SCROLLED);
        }
        const active = props.memory.nav.activeWaypoint;
        const before = [active.getActiveLeg(), active.getActiveFplIdx()];
        await pressObs(unit);
        await unit.ticks(CALCULATION);
        expect([active.getActiveLeg(), active.getActiveFplIdx()]).toEqual(before);
        expect([cursorAt(unit), numbers(unit)]).toEqual(['mode', SCROLLED]);
        await crsr(unit);
        expect([cursorAt(unit), numbers(unit)]).toEqual([null, ANEW]);
    });

    //The control
    it('in OBS mode a scrolled page stays with the cursor on the course and off again', async () => {
        const {unit} = await scrolledInObs(false);
        await crsr(unit);
        expect([cursorAt(unit), numbers(unit)]).toEqual(['mode', SCROLLED]);
        await crsr(unit);
        await unit.ticks(2 * CALCULATION);
        expect([cursorAt(unit), numbers(unit)]).toEqual([null, SCROLLED]);
    });

    //Cases 5 and 5b
    it.each(ACTIVE)('OBS back to Leg over a scrolled page with the cursor off sets the view anew at once, $active before', async ({direct}) => {
        const {unit, props} = await scrolledInObs(direct);
        unit.panel.obs();
        await unit.ticks();
        expect(props.modeController.isObsModeActive()).toBe(false);
        expect([cursorAt(unit), numbers(unit)]).toEqual([null, ANEW]);
    });

    //Case 5c
    it('OBS back to Leg with the cursor on the course over a scrolled page turns the cursor off and sets the view anew', async () => {
        const {unit} = await scrolledInObs(false);
        await crsr(unit);
        expect([cursorAt(unit), numbers(unit)]).toEqual(['mode', SCROLLED]);
        unit.panel.obs();
        await unit.ticks();
        expect([cursorAt(unit), numbers(unit)]).toEqual([null, ANEW]);
    });

    /** After OBS and OBS over a plan leg: Leg mode, and the engine flies a Direct To, which OBS mode leaves behind; the cursor off */
    async function afterObsMode(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const {unit, props} = await scrolledInLeg(false);
        await pressObs(unit);
        await pressObs(unit);
        expect([cursorAt(unit), numbers(unit)]).toEqual([null, ANEW]);
        expect([props.modeController.isObsModeActive(), props.memory.nav.activeWaypoint.isDctNavigation()]).toEqual([false, true]);
        return {unit, props};
    }

    //"OBS OBS, and Delete FPL? under the Direct To page": 11 of 11 runs
    it.each(['on', 'off'])('OBS and OBS over a scrolled page set the view anew also when nothing differs afterwards, the cursor %s before', async cursor => {
        const {unit, props} = await afterObsMode();
        await cursorOnLabel(unit);
        await toTheEnd(unit);
        if (cursor === 'off') {
            await crsr(unit);
        }
        const active = props.memory.nav.activeWaypoint;
        const state = () => [active.getActiveLeg(), active.getActiveFplIdx(), active.isDctNavigation(), props.memory.nav.waypointAlert, props.modeController.isObsModeActive()];
        const before = state();
        await pressObs(unit);
        expect([cursorAt(unit), numbers(unit)]).toEqual(['mode', SCROLLED]);
        await pressObs(unit);
        expect(state()).toEqual(before);
        expect([cursorAt(unit), numbers(unit)]).toEqual([null, ANEW]);
    });

    it('OBS back to Leg sets the view anew also when nothing differs and the cursor has gone on from the course to a row', async () => {
        const {unit} = await afterObsMode();
        await cursorOnLabel(unit);
        await toTheEnd(unit);
        await pressObs(unit);
        expect(cursorAt(unit)).toBe('mode');
        await toTheEnd(unit);
        await pressObs(unit);
        expect([cursorAt(unit), numbers(unit)]).toEqual([null, ANEW]);
    });

    it('follows a sequencing at once after OBS back to Leg turned the cursor off', async () => {
        const {unit, props} = await afterObsMode();
        props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
        await unit.ticks();
        expect(numbers(unit)).toEqual(['2', '3', '4', '7']);
    });

    //The runs with a readable course, which leave the cursor on its row: from a plan leg the kind of guidance is another one
    //afterwards, from what OBS mode has left behind before it is the same
    it.each([
        {before: 'a plan leg', left: false, rows: ANEW, what: 'the view is set anew'},
        {before: 'what OBS mode had left behind', left: true, rows: SCROLLED, what: 'no trace'},
    ])('OBS mode that starts and ends under the cursor, $before before: $what', async ({left, rows}) => {
        const {unit, props} = left ? await afterObsMode() : await scrolledInLeg(false);
        if (left) {
            await cursorOnLabel(unit);
            await toTheEnd(unit);
        }
        props.modeController.setExternalObsMode(true);
        await unit.ticks(CALCULATION);
        props.modeController.setExternalObsMode(false);
        await unit.ticks(CALCULATION);
        expect([cursorAt(unit), numbers(unit)]).toEqual(['8', SCROLLED]);
        await crsr(unit);
        expect([cursorAt(unit), numbers(unit)]).toEqual([null, rows]);
    });

    //A numbered plan has no active leg (A.6)
    it('a scrolled numbered plan stays through OBS and back', async () => {
        const {unit, props} = await planUnit(0, TWENTY.slice(0, 7));
        setFlightplan(props, 1, TWENTY.slice(0, 7).map(wpt));
        await showFpl(unit, 1);
        await crsr(unit);
        for (let i = 0; i < 12 && cursorAt(unit) !== '8'; i++) {
            await walk(unit, 1);
        }
        await crsr(unit);
        const rows = numbers(unit);
        expect(rows).toEqual(['', '6', '7', '8']);
        for (const key of [unit.panel.obs, unit.panel.crsr, unit.panel.obs]) {
            key.call(unit.panel);
            await unit.ticks(CALCULATION);
            expect(numbers(unit)).toEqual(rows);
        }
        expect(cursorAt(unit)).toBeNull();
    });

    //The trainer, 2027-01-01, from a row; from the course it was read on a page not scrolled
    it.each([{at: 'the course', stop: 'mode'}, {at: 'a row', stop: '7'}])('a scrolled numbered plan stays when OBS back to Leg turns the cursor off from $at', async ({stop}) => {
        const {unit, props} = await planUnit(0, TWENTY.slice(0, 7));
        setFlightplan(props, 1, TWENTY.slice(0, 7).map(wpt));
        await showFpl(unit, 1);
        await crsr(unit);
        await walkTo(unit, '7');
        await pressObs(unit);
        if (stop !== 'mode') {
            await walkTo(unit, stop);
        }
        expect([cursorAt(unit), numbers(unit)]).toEqual([stop, ['', '5', '6', '7']]);
        await pressObs(unit);
        expect([cursorAt(unit), numbers(unit)]).toEqual([null, ['', '5', '6', '7']]);
    });
});

// The report of 2026-12-28 (docs/kln89-trainer-data/2026-12-28/report-fpl-window.md), "Entry and alert on FPL 0", points 2 to 4,
// "Kept view, two more cases" and "OBS mode and the kept view"
describe.each([
    {active: 'a plan leg', direct: false},
    {active: 'a Direct To to a waypoint of the plan', direct: true},
])('the view of FPL 0 at the start of the waypoint alert, $active (#659)', ({direct}) => {
    /** Starts the alert by the groundspeed, 1 NM before the active waypoint: 20 s at 180 kt; or ends it, at 0 kt */
    async function setAlert(unit: HeadlessUnit, props: PageProps, on: boolean): Promise<void> {
        const leg = props.memory.nav.activeWaypoint.getActiveLeg();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', on ? 180 : 0);
        await unit.ticks(2 * CALCULATION);
        expect(props.memory.nav.waypointAlert).toBe(on);
        expect(props.memory.nav.activeWaypoint.getActiveLeg()).toBe(leg); //No sequencing, only the alert
    }

    /** FPL 0 with nine waypoints and waypoint 2 active, 1 NM ahead, without the alert, and the cursor on the blank end */
    async function scrolledUnit(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        props.userSettings.getSetting('turnAnticipation').set(false);
        const south = addUserWaypoint(props, 'ALR1', HOME.lat - 5 / 60, HOME.lon);
        const near = addUserWaypoint(props, 'ALR2', HOME.lat + 1 / 60, HOME.lon);
        setFlightplan(props, 0, [south, near, ...TWENTY.slice(1, 8).map(wpt)]);
        await unit.ticks(CALCULATION);
        if (direct) {
            directTo(props, HOME, near);
        }
        await showFpl(unit, 0);
        const active = props.memory.nav.activeWaypoint;
        expect([active.getActiveFplIdx(), active.isDctNavigation(), props.memory.nav.waypointAlert]).toEqual([1, direct, false]);
        expect(numbers(unit)).toEqual(['1', '2', '3', '9']);
        await cursorOnLabel(unit);
        await walk(unit, 9);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual(['10', '7,8,9,10']);
        return {unit, props};
    }

    async function crsr(unit: HeadlessUnit): Promise<void> {
        unit.panel.crsr();
        await unit.ticks();
    }

    it('with the cursor off a scrolled page goes back to the active waypoint', async () => {
        const {unit, props} = await scrolledUnit();
        await crsr(unit);
        await unit.ticks(2 * CALCULATION);
        expect(numbers(unit)).toEqual(['7', '8', '9', '10']);
        await setAlert(unit, props, true);
        expect(numbers(unit)).toEqual(['1', '2', '3', '9']);
        expect(unit.errors).toEqual([]);
    });

    it('with the cursor on no row moves; the page goes to the active waypoint when the cursor goes off during the alert', async () => {
        const {unit, props} = await scrolledUnit();
        await setAlert(unit, props, true);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual(['10', '7,8,9,10']);
        await crsr(unit);
        expect(cursorAt(unit)).toBeNull();
        expect(numbers(unit)).toEqual(['1', '2', '3', '9']);
    });

    /** scrolledUnit in OBS mode, whose view showed with the cursor off before the scroll, the cursor off */
    async function scrolledInObs(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const {unit, props} = await scrolledUnit();
        await pressObs(unit);
        await crsr(unit);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual([null, '1,2,3,9']);
        await crsr(unit);
        for (let i = 0; i < 14 && cursorAt(unit) !== '10'; i++) {
            await walk(unit, 1);
        }
        await crsr(unit);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual([null, '7,8,9,10']);
        return {unit, props};
    }

    //The list hears of the cursor going off by any key
    it.each([
        {key: 'OBS back to Leg', off: ['obs', 'obs'] as const},
        {key: 'a dropped `Delete FPL?`', off: ['clr', 'clr'] as const},
    ])('a page scrolled after $key turned the cursor off goes back to the active waypoint', async ({off}) => {
        const {unit, props} = await scrolledUnit();
        await crsr(unit);
        for (const key of off) {
            unit.panel[key]();
            await unit.ticks(CALCULATION);
        }
        expect([cursorAt(unit), numbers(unit).join()]).toEqual([null, '1,2,3,9']);
        await cursorOnLabel(unit);
        await walkTo(unit, '10');
        await crsr(unit);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual([null, '7,8,9,10']);
        await setAlert(unit, props, true);
        expect(numbers(unit)).toEqual(['1', '2', '3', '9']);
    });

    //"OBS mode and the kept view", 3
    it('in OBS mode with the cursor on the course no row moves; the page goes to the active waypoint when the cursor goes off during the alert', async () => {
        const {unit, props} = await scrolledInObs();
        await crsr(unit);
        await setAlert(unit, props, true);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual(['mode', '7,8,9,10']);
        await crsr(unit);
        expect([mainPage(unit).getPage().isCursorActive(), numbers(unit).join()]).toEqual([false, '1,2,3,9']);
    });

    //3b
    it('in OBS mode an alert that starts and ends with the cursor on the course leaves no trace', async () => {
        const {unit, props} = await scrolledInObs();
        await crsr(unit);
        await setAlert(unit, props, true);
        await setAlert(unit, props, false);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual(['mode', '7,8,9,10']);
        await crsr(unit);
        await unit.ticks(2 * CALCULATION);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual([null, '7,8,9,10']);
    });

    //3c
    it('in OBS mode with the cursor off a scrolled page goes back to the active waypoint', async () => {
        const {unit, props} = await scrolledInObs();
        await setAlert(unit, props, true);
        expect([mainPage(unit).getPage().isCursorActive(), numbers(unit).join()]).toEqual([false, '1,2,3,9']);
    });

    //A numbered plan has no active leg (the report, A.6)
    it('a scrolled numbered plan stays', async () => {
        const {unit, props} = await scrolledUnit();
        await crsr(unit);
        setFlightplan(props, 1, TWENTY.map(wpt));
        await showFpl(unit, 1);
        await crsr(unit);
        await walk(unit, 7);
        await crsr(unit);
        expect(cursorAt(unit)).toBeNull();
        expect(numbers(unit)).toEqual(['', '4', '5', '20']);
        await setAlert(unit, props, true);
        expect(numbers(unit)).toEqual(['', '4', '5', '20']);
    });

    //"Kept view, two more cases", 2, S3 and S4
    it('a scroll during the alert stays while the alert goes on, and its end brings the page back to the active waypoint', async () => {
        const {unit, props} = await scrolledUnit();
        await crsr(unit);
        await setAlert(unit, props, true);
        await cursorOnLabel(unit);
        await walk(unit, 6);
        expect(numbers(unit)).toEqual(['5', '6', '7', '9']);
        await crsr(unit);
        await unit.ticks(2 * CALCULATION);
        expect(props.memory.nav.waypointAlert).toBe(true);
        expect(numbers(unit)).toEqual(['5', '6', '7', '9']);
        await setAlert(unit, props, false);
        expect(numbers(unit)).toEqual(['1', '2', '3', '9']);
    });

    //The rule on a scroll with nothing changed since; not read after an alert that ended without a sequencing
    it('a scroll after the end of the alert stays with the cursor off', async () => {
        const {unit, props} = await scrolledUnit();
        await crsr(unit);
        await setAlert(unit, props, true);
        await setAlert(unit, props, false);
        expect(numbers(unit)).toEqual(['1', '2', '3', '9']);
        await cursorOnLabel(unit);
        await walk(unit, 6);
        expect(numbers(unit)).toEqual(['5', '6', '7', '9']);
        await crsr(unit);
        expect(cursorAt(unit)).toBeNull();
        for (let i = 0; i < 2 * CALCULATION; i++) {
            expect(numbers(unit)).toEqual(['5', '6', '7', '9']);
            await unit.ticks();
        }
    });

    //S1 and S2
    it('an alert that starts and ends under the cursor leaves no trace', async () => {
        const {unit, props} = await scrolledUnit();
        await setAlert(unit, props, true);
        await setAlert(unit, props, false);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual(['10', '7,8,9,10']);
        await crsr(unit);
        await unit.ticks(2 * CALCULATION);
        expect(cursorAt(unit)).toBeNull();
        expect(numbers(unit)).toEqual(['7', '8', '9', '10']);
    });

    //S5
    it('an alert that was on when the cursor came on and ended under it sends the page to the active waypoint when the cursor goes off', async () => {
        const {unit, props} = await scrolledUnit();
        await crsr(unit);
        await setAlert(unit, props, true);
        await cursorOnLabel(unit);
        await walk(unit, 9);
        await setAlert(unit, props, false);
        expect([cursorAt(unit), numbers(unit).join()]).toEqual(['10', '7,8,9,10']);
        await crsr(unit);
        expect(cursorAt(unit)).toBeNull();
        expect(numbers(unit)).toEqual(['1', '2', '3', '9']);
    });
});

// The report of 2026-12-28 (docs/kln89-trainer-data/2026-12-28/report-fpl-window.md), "Covering pages, and the course field", A
describe('a flight plan page shown again after a page that covered it (#665)', () => {
    /** FPL `idx` with the first `count` waypoints of TWENTY, scrolled to its end, the cursor on the last stop */
    async function scrolled(idx: number, count: number): Promise<{ unit: HeadlessUnit, props: PageProps, rows: string[], stop: string }> {
        const {unit, props} = await planUnit(idx, TWENTY.slice(0, count));
        if (idx !== 0) {
            directTo(props, HOME, wpt('KLO')); //So that D-> has a default, which the first CLR blanks, and OBS a course
        }
        await showFpl(unit, idx);
        unit.panel.crsr();
        await unit.ticks();
        const stop = String(Math.min(count + 1, 20));
        await walkTo(unit, stop);
        const rows = numbers(unit);
        expect(rows[1]).toBe(String(Number(stop) - 2)); //Precondition: scrolled to the end
        return {unit, props, rows, stop};
    }

    async function crsr(unit: HeadlessUnit): Promise<void> {
        unit.panel.crsr();
        await unit.ticks();
    }

    it.each(COVERS)('with the cursor off, $name shows FPL 0 on the active leg, in the first tick', async ({cover}) => {
        const {unit, props, rows} = await scrolled(0, 20);
        props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
        await crsr(unit);
        await cursorOnLabel(unit);
        await walkTo(unit, '20');
        await crsr(unit);
        await unit.ticks(CALCULATION);
        expect([cursorAt(unit), numbers(unit)]).toEqual([null, rows]); //Precondition: the scroll is kept with the cursor off
        await cover(unit);
        expect(mainPage(unit).getOverlayPage()).toBeNull();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect([cursorAt(unit), numbers(unit)]).toEqual([null, ['2', '3', '4', '20']]);
        await unit.ticks(CALCULATION);
        expect(numbers(unit)).toEqual(['2', '3', '4', '20']);
        expect(unit.errors).toEqual([]);
    });

    //The page is drawn anew as it is uncovered, before CRSR turns the cursor on
    it.each([0, 1])('NRST CLR CRSR within one display tick with the cursor off shows FPL %s as newly opened, the cursor on', async idx => {
        const {unit} = await scrolled(idx, 7);
        await crsr(unit);
        unit.panel.nrst();
        await unit.ticks();
        unit.panel.clr();
        unit.panel.crsr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect([cursorAt(unit), numbers(unit)]).toEqual(idx === 0 ? ['label', ['1', '2', '3', '7']] : ['Use?', ['', '1', '2', '7']]);
    });

    it.each(COVERS)('with the cursor off, $name shows a numbered plan from its start', async ({cover}) => {
        const {unit, rows} = await scrolled(1, 5);
        await crsr(unit);
        await unit.ticks(CALCULATION);
        expect(numbers(unit)).toEqual(rows);
        await cover(unit);
        expect([cursorAt(unit), numbers(unit)]).toEqual([null, ['', '1', '2', '5']]);
        expect(pageRows(unit)[0]).toBe('Use? Inverted?  ');
        expect(unit.errors).toEqual([]);
    });

    it.each([0, 1].flatMap(idx => COVERS.map(c => ({...c, idx}))))('with the cursor on, $name leaves the rows and the cursor of FPL $idx as they were, and so the view once the cursor is off', async ({cover, idx}) => {
        const {unit, rows, stop} = await scrolled(idx, 7);
        await cover(unit);
        expect(mainPage(unit).getOverlayPage()).toBeNull();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect([cursorAt(unit), numbers(unit)]).toEqual([stop, rows]);
        await crsr(unit);
        await unit.ticks(CALCULATION);
        expect([cursorAt(unit), numbers(unit)]).toEqual([null, rows]);
        expect(unit.errors).toEqual([]);
    });

    //The outer knob on ALT and on the Direct To page with their cursor off
    it.each([
        {name: 'ALT, CRSR', cover: async (unit: HeadlessUnit): Promise<void> => {
            unit.panel.alt();
            await unit.ticks();
            await crsr(unit);
        }},
        {name: 'D->, CRSR', cover: pressKeys('directTo', 'crsr')},
    ])('$name, then the outer knob: with the cursor on beneath the click uncovers the page and acts on its cursor', async ({cover}) => {
        for (const [direction, stop, numberOnTop] of [[1, '8', '5'], [-1, '7', '5']] as const) {
            const {unit, rows} = await scrolled(0, 7);
            expect(rows[0]).toBe(numberOnTop);
            await cover(unit);
            unit.panel.outer(direction);
            await unit.ticks();
            expect(mainPage(unit).getOverlayPage()).toBeNull();
            expect([cursorAt(unit), numbers(unit)]).toEqual([stop, rows]);
        }
    });

    it('ALT ALT ALT with the cursor off shows FPL 0 on the active leg, with the cursor on the same rows', async () => {
        const {unit, rows, stop} = await scrolled(0, 7);
        for (const [cursor, expected] of [[stop, rows], [null, ['1', '2', '3', '7']]] as const) {
            for (let i = 0; i < 3; i++) {
                unit.panel.alt();
                await unit.ticks();
            }
            expect([cursorAt(unit), numbers(unit)]).toEqual([cursor, expected]);
            if (cursor !== null) {
                await crsr(unit);
                expect(numbers(unit)).toEqual(rows);
            }
        }
    });

    //"The cursor under covering pages", 6. The rows of an entry are those of the same click without the message page
    describe('a knob on the message page over FPL 0 with the cursor on closes it and acts on the plan', () => {
        const CLICKS = [
            {click: 'outer left', turn: (unit: HeadlessUnit) => unit.panel.outer(-1)},
            {click: 'outer right', turn: (unit: HeadlessUnit) => unit.panel.outer(1)},
            {click: 'inner right', turn: (unit: HeadlessUnit) => unit.panel.inner(1)},
            {click: 'inner left', turn: (unit: HeadlessUnit) => unit.panel.inner(-1)},
        ];
        const EXPECTED: Record<string, Record<string, [string, string[]]>> = {
            '8': {
                'outer left': ['7', ['5', '6', '7', '8']],
                'outer right': ['8', ['5', '6', '7', '8']],
                'inner right': ['8', ['5', '6', '7', '8']],
                'inner left': ['8', ['5', '6', '7', '8']],
            },
            '5': {
                'outer left': ['4', ['4', '5', '6', '7']],
                'outer right': ['label', ['5', '6', '7', '8']],
                'inner right': ['5', ['5', '6', '7', '8']],
                'inner left': ['5', ['5', '6', '7', '8']],
            },
        };

        async function cursorOn(stop: string): Promise<{ unit: HeadlessUnit, props: PageProps }> {
            const {unit, props} = await scrolled(0, 7);
            await walkTo(unit, stop, -1);
            expect(numbers(unit)).toEqual(['5', '6', '7', '8']);
            return {unit, props};
        }

        it.each(['8', '5'].flatMap(stop => CLICKS.map(c => ({...c, stop}))))('$click, the cursor on $stop', async ({click, turn, stop}) => {
            const {unit} = await cursorOn(stop);
            unit.panel.msg();
            await unit.ticks();
            expect(mainPage(unit).getOverlayPage()).not.toBeNull();
            turn(unit);
            await unit.ticks();
            expect(mainPage(unit).getOverlayPage()).toBeNull();
            const [at, rows] = EXPECTED[stop][click];
            expect(numbers(unit)).toEqual(rows);
            if (click.startsWith('outer')) {
                expect(cursorAt(unit)).toBe(at);
                return;
            }
            //The entry's character of SET 5 (A) with its fill-in, or the one before it, in the row of the cursor
            const line = rows.indexOf(at);
            expect(pageRows(unit)[line].substring(4, 5)).toBe(click === 'inner right' ? 'A' : '9');
            const plain = await cursorOn(stop);
            turn(plain.unit);
            await plain.unit.ticks();
            expect(pageRows(unit)).toEqual(pageRows(plain.unit));
        });

        it.each(['8', '5'])('CLR and ENT do nothing, the cursor on %s: the page stays, and MSG brings FPL 0 back unchanged', async stop => {
            const {unit, props} = await cursorOn(stop);
            const plan = idents(props, 0);
            const rows = pageRows(unit);
            unit.panel.msg();
            await unit.ticks();
            const screen = unit.screen.text();
            await clr(unit);
            expect(unit.screen.text()).toEqual(screen);
            await ent(unit);
            expect(unit.screen.text()).toEqual(screen);
            unit.panel.msg();
            await unit.ticks();
            expect([cursorAt(unit), pageRows(unit), idents(props, 0)]).toEqual([stop, rows, plan]);
            expect(unit.errors).toEqual([]);
        });
    });

    //"The cursor under covering pages", 2, read on FPL 0: the cursor's state after the key decides
    it.each([
        {idx: 0, rows: ['1', '2', '3', '7'], next: 'label'},
        {idx: 1, rows: ['', '1', '2', '7'], next: 'Use?'},
    ])('CRSR on the message page over a scrolled FPL $idx with the cursor on turns it off and shows the view of a page newly opened', async ({idx, rows, next}) => {
        const {unit} = await scrolled(idx, 7);
        await pressKeys('msg', 'crsr')(unit);
        expect(mainPage(unit).getOverlayPage()).toBeNull();
        expect([cursorAt(unit), numbers(unit)]).toEqual([null, rows]);
        await crsr(unit);
        expect([cursorAt(unit), numbers(unit)]).toEqual([next, rows]);
    });

    it.each([{idx: 0, cursor: 'label'}, {idx: 1, cursor: 'Use?'}])('CRSR on the message page over a scrolled FPL $idx with the cursor off turns it on over the scrolled rows', async ({idx, cursor}) => {
        const {unit, rows} = await scrolled(idx, 7);
        await crsr(unit);
        await pressKeys('msg', 'crsr')(unit);
        expect(mainPage(unit).getOverlayPage()).toBeNull();
        expect([cursorAt(unit), numbers(unit)]).toEqual([cursor, rows]);
        await crsr(unit);
        expect([cursorAt(unit), numbers(unit)]).toEqual([null, rows]);
    });

    //Not read: by CRSR's rule. The rows stay under the cursor on the course ("OBS mode and the kept view", 1; #651)
    it.each([
        {idx: 0, rows: ['5', '6', '7', '8']},
        {idx: 1, rows: ['', '6', '7', '8']},
    ])('OBS on the message page over a scrolled FPL $idx with the cursor off puts the cursor on the course over the scrolled rows', async ({idx, rows}) => {
        const {unit} = await scrolled(idx, 7);
        await crsr(unit);
        unit.panel.msg();
        await unit.ticks();
        unit.panel.obs();
        await unit.ticks();
        expect(mainPage(unit).getOverlayPage()).toBeNull();
        expect([cursorAt(unit), numbers(unit)]).toEqual(['mode', rows]);
    });

    //D.3 of the report for MSG, and "OBS OBS, and Delete FPL? under the Direct To page"
    it.each(COVERS)('$name drops `Delete FPL?` with the cursor off and shows the active leg (#648)', async ({cover}) => {
        const {unit} = await scrolled(0, 7);
        await crsr(unit);
        await clr(unit);
        expect(pageRows(unit)[0]).toBe('Delete FPL?     ');
        await cover(unit);
        expect([cursorAt(unit), numbers(unit)]).toEqual([null, ['1', '2', '3', '7']]);
    });

    //"OBS OBS, and Delete FPL? under the Direct To page": 4 of 4 runs, the click used up by the question. Ours shows CAL 1
    it.fails('D-> over `Delete FPL?`, CRSR and a click of the outer knob clockwise show FPL 0 without a cursor (#673)', async () => {
        const {unit} = await scrolled(0, 7);
        await crsr(unit);
        await pressKeys('clr', 'directTo', 'crsr')(unit);
        unit.panel.outer(1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect([mainPage(unit).getPage().pageNumber, cursorAt(unit), numbers(unit)]).toEqual([0, null, ['1', '2', '3', '7']]);
    });

    //By the same rule; not read in the trainer
    it('ALT ALT ALT drops `Delete FPL?` with the cursor off and shows the active leg (#648)', async () => {
        const {unit} = await scrolled(0, 7);
        await crsr(unit);
        await clr(unit);
        expect(cursorAt(unit)).toBe('Delete FPL?');
        for (let i = 0; i < 3; i++) {
            unit.panel.alt();
            await unit.ticks();
        }
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect([cursorAt(unit), numbers(unit)]).toEqual([null, ['1', '2', '3', '7']]);
    });

    //"The cursor under covering pages", 1
    it.each(COVERS)('$name closes an entry open under it, the cursor on the row it stood in front of', async ({cover}) => {
        const {unit, props, rows, stop} = await scrolled(0, 7);
        const before = idents(props, 0);
        await walk(unit, -1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(numbers(unit)).toEqual(['5', '6', '7', '8']);
        expect(pageRows(unit)[3]).not.toBe(blankEndRow(8));
        await cover(unit);
        expect([cursorAt(unit), numbers(unit)]).toEqual(['7', rows]);
        expect(pageRows(unit)[3]).toBe(blankEndRow(Number(stop)));
        expect(idents(props, 0)).toEqual(before);
        expect(unit.errors).toEqual([]);
    });

    it.each(COVERS)('$name drops `Del XXXXX ?` under it, the cursor on its row and nothing deleted', async ({cover}) => {
        const {unit, props} = await scrolled(0, 7);
        const before = idents(props, 0);
        await walk(unit, -1);
        const rows = pageRows(unit);
        await clr(unit);
        expect(pageRows(unit)[2]).toContain('Del ');
        await cover(unit);
        expect([cursorAt(unit), pageRows(unit)]).toEqual(['7', rows]);
        await ent(unit);
        expect(idents(props, 0)).toEqual(before);
        expect(unit.errors).toEqual([]);
    });

    it('a page pushed by an entry of its own, dropped with CLR, moves no row', async () => {
        const {unit, rows, stop} = await scrolled(0, 7);
        unit.panel.inner(1);
        await unit.ticks();
        await ent(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
        await clr(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(FplPage);
        expect([cursorAt(unit), numbers(unit)]).toEqual([stop, rows]);
    });
});
