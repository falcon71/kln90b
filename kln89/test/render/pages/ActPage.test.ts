import {describe, expect, it, vi} from 'vitest';
import {Facility} from '@microsoft/msfs-sdk';
import {HOME, mainPage, poweredUnit, pageId} from '../../harness/pages';
import {HeadlessUnit} from '../../harness/boot';
import {testDatabase} from '../../harness/navdata';
import {pageMask, pageRows, showPage, testFacility} from '../../harness/waypointPages';
import {setFlightplan} from '../../harness/flightplan';
import {directTo, temporary} from '../../harness/navigation';
import {addUserWaypoint} from '../../harness/userWaypoints';
import {NO_CHILDREN, PageProps} from '../../../src/pages/Page';
import {ActPage} from '../../../src/pages/ActPage';
import {REMARK_LINE_LENGTH} from '../../../src/settings/KLN89BUserRemarkSettings';
import {approachWorld, setApproach} from '../../harness/approaches';

const ARROW = '\u25B6';
const BLANK = ' '.repeat(16);
/** Display ticks of one calculation tick */
const CALCULATION = 4;

/** The ACT row (KLN 89 4-11): cell 7, the number right aligned in 8 and 9, cell 10 blank, the ident 11-15, the value 16-22 */
function actRow(cell7: string, number: number | null, ident: string, value: string): string {
    return `${cell7}${number === null ? '  ' : String(number).padStart(2)} ${ident.padEnd(5)}${value.padStart(7)}`;
}

/** `A`, `I` or `U` in cell 18 of the ACT row */
const letter = (type: string): string => `  ${type}    `;

/** Whether Leg, the mode field in cells 3 to 5 of status row 2, has the cursor (design of session 13, section 8) */
function onLeg(unit: HeadlessUnit): boolean {
    return unit.screen.text()[2].substring(3, 6) === 'Leg' && /^[UuB]{3}$/.test(unit.screen.mask()[2].substring(3, 6));
}

/** Row 1 of the status column */
function statusRow1(unit: HeadlessUnit): string {
    return unit.screen.text()[1].substring(0, 6);
}

/** A powered unit on the test database whose FPL 0 holds the waypoints, the one at `active` active by a Direct To */
async function actUnit(waypoints: (props: PageProps) => Facility[], active: number | null): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const {unit, props} = await poweredUnit({facilities: testDatabase()});
    setFlightplan(props, 0, waypoints(props));
    if (active !== null) {
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(HOME), active);
    }
    await unit.ticks(CALCULATION);
    return {unit, props};
}

/** Shows ACT, from NAV 1 by the outer knob to the left */
async function showAct(unit: HeadlessUnit): Promise<void> {
    unit.panel.outer(-1);
    await unit.ticks();
    expect(mainPage(unit).getPage()).toBeInstanceOf(ActPage);
}

/** A plan of one waypoint of every type */
const MIXED = (props: PageProps): Facility[] => [
    testFacility('KFWA', 'A'), testFacility('BAE', 'V'), testFacility('AIG', 'N'), testFacility('ADAME', 'W'),
    addUserWaypoint(props, 'USR01', 47.2, 8.1),
];

/** Twenty waypoints (the KLN 89 trainer's Q6 had a plan of twenty), idents that are unique in the test database */
const TWENTY_IDENTS = ['ZCD12', 'ZNAMD', 'ZNEAR', 'ZZAA', 'ZZTF', 'ZZSH', 'KLO', 'BADAN', 'TRA', 'ADAME', 'ZUE',
    'TRA', 'ZUE', 'TRA', 'ZUE', 'TRA', 'ZUE', 'TRA', 'ZUE', 'ADAME'];
const TWENTY = (): Facility[] => TWENTY_IDENTS.map(ident => testFacility(ident));

/** Cells 8 to 15 of row 0: the number and the ident */
function numberAndIdent(unit: HeadlessUnit): string {
    return pageRows(unit)[0].substring(1, 9);
}

describe('the ACT pages (4-11)', () => {
    const cases = [
        {active: 0, row: actRow(ARROW, 1, 'KFWA', '820ft'), row1: null},
        {active: 1, row: actRow(ARROW, 2, 'BAE', '116.40'), row1: 'BADGER          '},
        {active: 2, row: actRow(ARROW, 3, 'AIG', '347'), row1: 'ANTIGO          '},
        {active: 3, row: actRow(ARROW, 4, 'ADAME', letter('I')), row1: null},
        {active: 4, row: actRow(ARROW, 5, 'USR01', letter('U')), row1: null},
    ];
    for (const c of cases) {
        it(`ACT shows ACT 1 of the active waypoint with its number and the arrow: ${c.row}`, async () => {
            const {unit} = await actUnit(MIXED, c.active);
            await showAct(unit);
            expect(pageRows(unit)[0]).toBe(c.row);
            if (c.row1 !== null) {
                expect(pageRows(unit)[1]).toBe(c.row1);
            }
            expect(pageId(unit)).toBe('ACT 1 ');
            //The page shows the active waypoint: the groundspeed in status row 1 (the trainer, 2026-12-06)
            expect(statusRow1(unit).endsWith('kt')).toBe(true);
            expect(unit.errors).toEqual([]);
        });
    }

    it('shows the rest of the type\'s page 1 below the ACT row', async () => {
        const {unit} = await actUnit(MIXED, 3);
        await showAct(unit);
        expect(pageRows(unit)).toEqual([actRow(ARROW, 4, 'ADAME', letter('I')), `   N 47\u00B043.20'  `, `   E  8\u00B024.00'  `,
            pageRows(unit)[3]]);
        expect(pageRows(unit)[3].startsWith('>')).toBe(true);
    });

    it('the inner knob walks the type\'s pages and wraps', async () => {
        const {unit} = await actUnit(MIXED, 1);
        await showAct(unit);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('ACT 2 ');
        expect(pageRows(unit)[0]).toBe(actRow(ARROW, 2, 'BAE', '116.40'));
        expect(pageRows(unit)[1]).toBe(`Mag Var  E  2\u00B0  `);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('ACT 1 ');
        expect(pageRows(unit)[1]).toBe('BADGER          ');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageId(unit)).toBe('ACT 2 ');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageId(unit)).toBe('ACT 1 ');
        expect(unit.errors).toEqual([]);
    });

    it('an airport\'s ACT 2 to ACT 6 and ACT 8 show A in cell 18 (figure 4-41), ACT 7 none without a SID or STAR (a call following APT 7), and the walk wraps from ACT 8 to ACT 1 and back', async () => {
        const {unit} = await actUnit(MIXED, 0);
        await showAct(unit);
        for (const number of [2, 3, 4, 5, 6, 7, 8]) {
            unit.panel.inner(1);
            await unit.ticks();
            expect(pageId(unit)).toBe(`ACT ${number} `);
            if (number !== 7) {
                expect(pageRows(unit)[0]).toBe(actRow(ARROW, 1, 'KFWA', letter('A')));
            }
        }
        //Back to ACT 7: KFWA has no SID or STAR, so cells 16 to 22 stay blank and the rows are APT 7's of an airport without
        //one (a call following APT 7: the trainer, 2026-12-11, showed those rows on APT 7 only, section 2)
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageId(unit)).toBe('ACT 7 ');
        expect(pageRows(unit)).toEqual([actRow(ARROW, 1, 'KFWA', ''), '   No SID/STAR  ', '  In Data Base  ', 'For This Airport']);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('ACT 8 ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('ACT 1 ');
        expect(pageRows(unit)[0]).toBe(actRow(ARROW, 1, 'KFWA', '820ft'));
        //In meters the m stands in cell 21 and cell 22 is blank (the KLN 89 trainer, 2026-12-31, #716)
        const altitudeUnit = mainPage(unit).getPage().props.userSettings.getSetting('altitudeUnit');
        altitudeUnit.set('m');
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(actRow(ARROW, 1, 'KFWA', '250m '));
        altitudeUnit.set('ft');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageId(unit)).toBe('ACT 8 ');
        expect(unit.errors).toEqual([]);
    });

    it('the page id reads ACT 1 for an airport, and ACT+4 and ACT+5 through the screens of its pages 4 and 5', async () => {
        const {unit} = await actUnit(() => [testFacility('KLO', 'V'), testFacility('ZBAA', 'A')], 1);
        await showAct(unit);
        const ids = [pageId(unit)];
        for (let i = 0; i < 30 && (ids.length === 1 || pageId(unit) !== 'ACT 1 '); i++) {
            unit.panel.inner(1);
            await unit.ticks();
            ids.push(pageId(unit));
        }
        //ZBAA's seven runways fill four screens of APT 4, its frequencies more than one screen of APT 5
        expect(ids.filter(id => id === 'ACT+4 ').length).toBe(4);
        expect(ids.filter(id => id === 'ACT+5 ').length).toBeGreaterThan(1);
        expect(ids.filter((id, i) => i === 0 || ids[i - 1] !== id))
            .toEqual(['ACT 1 ', 'ACT 2 ', 'ACT 3 ', 'ACT+4 ', 'ACT+5 ', 'ACT 6 ', 'ACT 7 ', 'ACT 8 ', 'ACT 1 ']);
        //Back from ACT 1 through ACT 8 and ACT 7 to ACT 6, then to the last screen of ACT+5
        for (const id of ['ACT 8 ', 'ACT 7 ', 'ACT 6 ']) {
            unit.panel.inner(-1);
            await unit.ticks();
            expect(pageId(unit)).toBe(id);
        }
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageId(unit)).toBe('ACT+5 ');
        const lastScreen = pageRows(unit);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('ACT 6 ');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(lastScreen);
        expect(unit.errors).toEqual([]);
    });

    it('the pulled inner knob scans FPL 0 from 20 to 1 and back, the waypoints before the active one included', async () => {
        const {unit} = await actUnit(TWENTY, 1);
        await showAct(unit);
        expect(pageRows(unit)[0].substring(0, 9)).toBe(`${ARROW} 2 ZNAMD`);
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0].substring(0, 9)).toBe('  3 ZNEAR');
        for (let i = 0; i < 17; i++) {
            unit.panel.inner(1);
        }
        await unit.ticks();
        expect(pageRows(unit)[0].substring(0, 9)).toBe(' 20 ADAME');
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0].substring(0, 9)).toBe('  1 ZCD12');
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0].substring(0, 9)).toBe(`${ARROW} 2 ZNAMD`);
        unit.panel.inner(-1);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageRows(unit)[0].substring(0, 9)).toBe(' 20 ADAME');
        expect(pageId(unit)).toBe('ACT 1 ');
        expect(unit.errors).toEqual([]);
    });

    it('a scan shows ACT 1 of the waypoint, and the pushed knob then walks its pages (4-11, figure 4-41)', async () => {
        const {unit} = await actUnit(MIXED, 1);
        await showAct(unit);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('ACT 2 ');
        unit.panel.pullScan();
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageId(unit)).toBe('ACT 1 ');
        expect(pageRows(unit)[0]).toBe(actRow(' ', 1, 'KFWA', '820ft'));
        //Not the active waypoint: the active ident in status row 1
        expect(statusRow1(unit).trim()).toBe('BAE');
        unit.panel.pushScan();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('ACT 2 ');
        expect(pageRows(unit)[0]).toBe(actRow(' ', 1, 'KFWA', letter('A')));
    });

    it('a copy of a waypoint FPL 0 holds twice shows the arrow only on the active copy', async () => {
        const {unit} = await actUnit(() => [testFacility('KLO', 'V'), testFacility('TRA', 'V'), testFacility('KLO', 'V')], 2);
        await showAct(unit);
        expect(pageRows(unit)[0].substring(0, 7)).toBe(`${ARROW} 3 KLO`);
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0].substring(0, 7)).toBe('  1 KLO');
        expect(mainPage(unit).getPage().shownFplIdx()).toBe(0);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(mainPage(unit).getPage().shownFplIdx()).toBe(2);
    });

    it('an off-plan Direct To target has no number and stands between the last waypoint and waypoint 1', async () => {
        const {unit, props} = await actUnit(() => [testFacility('KLO', 'V'), testFacility('TRA', 'V'), testFacility('ZUE', 'V')], null);
        directTo(props, HOME, testFacility('BADAN', 'W'));
        await unit.ticks(CALCULATION);
        await showAct(unit);
        expect(pageRows(unit)[0]).toBe(actRow(ARROW, null, 'BADAN', letter('I')));
        expect(mainPage(unit).getPage().shownFplIdx()).toBe(null);
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks();
        expect(numberAndIdent(unit)).toBe(' 1 KLO  ');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(actRow(ARROW, null, 'BADAN', letter('I')));
        unit.panel.inner(-1);
        await unit.ticks();
        expect(numberAndIdent(unit)).toBe(' 3 ZUE  ');
        expect(mainPage(unit).getPage().shownFplIdx()).toBe(2);
    });

    it('selecting ACT again after a scan shows ACT 1 of the active waypoint (#552)', async () => {
        const {unit} = await actUnit(MIXED, 1);
        await showAct(unit);
        unit.panel.pullScan();
        unit.panel.inner(2);
        unit.panel.pushScan();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('ACT 2 ');
        expect(numberAndIdent(unit)).toBe(' 4 ADAME');
        unit.panel.outer(1);
        await unit.ticks();
        unit.panel.outer(-1);
        await unit.ticks();
        expect(pageId(unit)).toBe('ACT 1 ');
        expect(pageRows(unit)[0]).toBe(actRow(ARROW, 2, 'BAE', '116.40'));
    });

    it('a shown ACT page does not follow a sequencing (#491): it keeps its waypoint and number, and the arrow goes', async () => {
        const {unit, props} = await actUnit(TWENTY, 1);
        await showAct(unit);
        expect(pageRows(unit)[0].substring(0, 9)).toBe(`${ARROW} 2 ZNAMD`);
        props.memory.nav.activeWaypoint.sequenceToNextWaypoint();
        await unit.ticks();
        expect(pageRows(unit)[0].substring(0, 9)).toBe('  2 ZNAMD');
        expect(statusRow1(unit).trim()).toBe('ZNEAR');
        //Selected again, it shows the new active waypoint
        unit.panel.outer(1);
        await unit.ticks();
        unit.panel.outer(-1);
        await unit.ticks();
        expect(pageRows(unit)[0].substring(0, 9)).toBe(`${ARROW} 3 ZNEAR`);
    });

    it('no ident cell takes the cursor; the remark of ACT 6 can be edited (#546)', async () => {
        const {unit, props} = await actUnit(MIXED, 0);
        await showAct(unit);
        //ACT 1 of an airport has no field of its own: CRSR puts the cursor on Leg, its one stop (the trainer,
        //2026-12-08; design of session 13, section 8.2)
        unit.panel.crsr();
        await unit.ticks();
        expect(pageId(unit)).toBe('*CRSR*');
        expect(onLeg(unit)).toBe(true);
        expect(pageMask(unit)[0]).toBe('.'.repeat(16));
        unit.panel.crsr();
        unit.panel.inner(5);
        await unit.ticks();
        expect(pageId(unit)).toBe('ACT 6 ');
        unit.panel.crsr();
        await unit.ticks();
        expect(pageId(unit)).toBe('*CRSR*');
        expect(pageMask(unit)[0]).toBe('.'.repeat(16));
        expect(pageMask(unit)[1]).toBe('U'.repeat(16));
        unit.panel.inner(1); //A
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe('A'.padEnd(16));
        expect(props.remarks.getRemarks(testFacility('KFWA', 'A').icaoStruct))
            .toEqual(['A', '', ''].map(line => line.padEnd(REMARK_LINE_LENGTH)));
        expect(unit.errors).toEqual([]);
    });

    it('CLR in an open remark entry of ACT 6 shows the stored remark', async () => {
        const {unit} = await actUnit(MIXED, 0);
        await showAct(unit);
        unit.panel.inner(5);
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.inner(1); //A
        unit.panel.ent();
        await unit.ticks();
        unit.panel.outer(-1);
        unit.panel.inner(2); //B
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe('B'.padEnd(16));
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe('A'.padEnd(16));
        expect(unit.errors).toEqual([]);
    });

    it('with the cursor on the remark of ACT 6 the pulled inner knob changes the remark, not the waypoint', async () => {
        const {unit} = await actUnit(MIXED, 0);
        await showAct(unit);
        unit.panel.inner(5);
        unit.panel.crsr();
        await unit.ticks();
        expect(pageMask(unit)[1]).toBe('U'.repeat(16));
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[1].charAt(0)).toBe('A');
        expect(pageRows(unit)[0]).toBe(actRow(ARROW, 1, 'KFWA', letter('A')));
        expect(pageId(unit)).toBe('*CRSR*');
        unit.panel.pushScan();
        unit.panel.crsr();
        await unit.ticks();
        expect(pageId(unit)).toBe('ACT 6 ');
        expect(unit.errors).toEqual([]);
    });

    it('after an FPL 0 edit that moves the waypoint shown, the page has no plan index, and a scan starts at either end', async () => {
        for (const direction of [1, -1]) {
            const {unit, props} = await actUnit(MIXED, 1);
            await showAct(unit);
            expect(mainPage(unit).getPage().shownFplIdx()).toBe(1);
            //KLO in front: BAE is waypoint 3 now, and the leg at index 1 is KFWA
            const legs = props.memory.flightplans[0].getLegs().map(leg => leg.wpt);
            setFlightplan(props, 0, [testFacility('KLO', 'V'), ...legs]);
            await unit.ticks();
            expect(pageRows(unit)[0].substring(1, 9)).toBe(' 2 BAE  ');
            expect(mainPage(unit).getPage().shownFplIdx()).toBe(null);
            unit.panel.pullScan();
            unit.panel.inner(direction);
            await unit.ticks();
            expect(numberAndIdent(unit)).toBe(direction > 0 ? ' 1 KLO  ' : ' 6 USR01');
            expect(unit.errors).toEqual([]);
        }
    });

    it('on ACT 1 of an intersection and a user waypoint only the bearing line and Leg take the cursor, on ACT 2 only Leg (#546)', async () => {
        for (const active of [3, 4]) {
            const {unit} = await actUnit(MIXED, active);
            await showAct(unit);
            unit.panel.crsr();
            await unit.ticks();
            expect(pageId(unit)).toBe('*CRSR*');
            expect(pageMask(unit).slice(0, 3)).toEqual(['.'.repeat(16), '.'.repeat(16), '.'.repeat(16)]);
            expect(pageMask(unit)[3]).toContain('U');
            //Counter-clockwise from the bearing line to Leg (design of session 13, section 8.3)
            unit.panel.outer(-3);
            await unit.ticks();
            expect(pageMask(unit)).toEqual(Array(4).fill('.'.repeat(16)));
            expect(onLeg(unit)).toBe(true);
            unit.panel.crsr();
            unit.panel.inner(1);
            await unit.ticks();
            expect(pageId(unit)).toBe('ACT 2 ');
            //Leg is the one stop of ACT 2 (the trainer, 2026-11-27; design of session 13, section 8.2)
            unit.panel.crsr();
            await unit.ticks();
            expect(pageId(unit)).toBe('*CRSR*');
            expect(onLeg(unit)).toBe(true);
            expect(pageMask(unit)).toEqual(Array(4).fill('.'.repeat(16)));
        }
    });

    it('the ACT pages change no type\'s state', async () => {
        const {unit, props} = await actUnit(MIXED, 0);
        const memory = props.memory;
        const before = [memory.aptPage, memory.vorPage, memory.ndbPage, memory.intPage, memory.usrPage].map(state => ({...state}));
        await showAct(unit);
        unit.panel.inner(5);
        unit.panel.pullScan();
        unit.panel.inner(4);
        unit.panel.pushScan();
        unit.panel.inner(2);
        await unit.ticks();
        expect(numberAndIdent(unit)).toBe(' 5 USR01');
        const after = [memory.aptPage, memory.vorPage, memory.ndbPage, memory.intPage, memory.usrPage].map(state => ({...state}));
        after.forEach((state, i) => {
            expect(state.facility).toBe(before[i].facility);
            expect(state.ident).toBe(before[i].ident);
            expect(state.nearest).toBe(before[i].nearest);
        });
        expect(unit.errors).toEqual([]);
    });

    it('nothing active: the placeholder text and no message (#293), and the knobs do nothing', async () => {
        const {unit, props} = await actUnit(() => [], null);
        await showAct(unit);
        expect(pageRows(unit)).toEqual([BLANK, '   No Active    ', '    Waypoint    ', BLANK]);
        expect(pageId(unit)).toBe('ACT   ');
        expect(props.messageHandler.getMessages()).toEqual([]);
        unit.panel.inner(1);
        unit.panel.pullScan();
        unit.panel.inner(1);
        unit.panel.pushScan();
        await unit.ticks();
        expect(pageRows(unit)).toEqual([BLANK, '   No Active    ', '    Waypoint    ', BLANK]);
        expect(pageId(unit)).toBe('ACT   ');
        expect(unit.errors).toEqual([]);
    });

    it('nothing active: CRSR puts the cursor on Leg, the one stop, as on ACT 2; CRSR again turns it off (design of session 13, section 8.2)', async () => {
        const {unit} = await actUnit(() => [], null);
        await showAct(unit);
        unit.panel.crsr();
        await unit.ticks();
        expect(pageId(unit)).toBe('*CRSR*');
        expect(onLeg(unit)).toBe(true);
        unit.panel.outer(-1);
        unit.panel.outer(1);
        await unit.ticks();
        expect(onLeg(unit)).toBe(true);
        expect(mainPage(unit).getPage()).toBeInstanceOf(ActPage);
        expect(pageRows(unit)).toEqual([BLANK, '   No Active    ', '    Waypoint    ', BLANK]);
        unit.panel.crsr();
        await unit.ticks();
        expect(pageId(unit)).toBe('ACT   ');
        expect(onLeg(unit)).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it('nothing active, the cursor on Leg: a waypoint that turns active shows with the cursor off (a call)', async () => {
        const {unit, props} = await actUnit(() => [], null);
        await showAct(unit);
        unit.panel.crsr();
        await unit.ticks();
        expect(pageId(unit)).toBe('*CRSR*');
        expect(onLeg(unit)).toBe(true);
        directTo(props, HOME, testFacility('BAE', 'V'));
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(actRow(ARROW, null, 'BAE', '116.40'));
        expect(pageId(unit)).toBe('ACT 1 ');
        expect(onLeg(unit)).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it('a page shown with nothing active shows the active waypoint once there is one (a call)', async () => {
        const {unit, props} = await actUnit(() => [], null);
        await showAct(unit);
        directTo(props, HOME, testFacility('BAE', 'V'));
        //The status column ticks before the page: its page id follows one display tick later
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(actRow(ARROW, null, 'BAE', '116.40'));
        expect(pageId(unit)).toBe('ACT 1 ');
    });

    it('D-> on an ACT page offers the waypoint shown', async () => {
        const {unit} = await actUnit(MIXED, 1);
        await showAct(unit);
        unit.panel.pullScan();
        unit.panel.inner(1);
        unit.panel.pushScan();
        await unit.ticks();
        expect(mainPage(unit).getPage().shownWaypoint()?.icaoStruct.ident).toBe('AIG');
        unit.panel.directTo();
        await unit.ticks();
        expect(pageRows(unit).join('\n')).toContain('AIG');
    });

    it('D-> on an ACT page flies the copy with the number shown (#493)', async () => {
        //KLO is waypoint 1 and 3; TRA, waypoint 2, is active, and the scan shows the second KLO
        const {unit, props} = await actUnit(() => [testFacility('KLO', 'V'), testFacility('TRA', 'V'), testFacility('KLO', 'V')], 1);
        await showAct(unit);
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0].substring(0, 7)).toBe('  3 KLO');
        unit.panel.directTo();
        await unit.ticks();
        expect(pageRows(unit)[2]).toBe('    KLO         ');
        unit.panel.ent();
        await unit.ticks();
        expect(props.memory.nav.activeWaypoint.getActiveFplIdx()).toBe(2);
        expect(props.memory.nav.activeWaypoint.isDctNavigation()).toBe(true);
        expect(unit.errors).toEqual([]);
    });
});

// The suffix of an approach waypoint on the ACT row (design of session 18, section 8.3; the KLN 89 trainer, 2026-12-10,
// report follow-up B: the ACT scan read `2 UGi 379`, `3 UGf 379`, `4 RW23m T`, `5 UGh 379`, `6 KUGN 730ft`, the ident
// from cell 11). A fix that exists only inside a procedure shows `T` in place of `I`: a coded terminal fix and a runway
// fix; a named fix shows `I`, also as an approach row (the trainer, 2026-11-28 and 2026-11-29, docs/kln89-trainer-record.md)
describe('the ACT row of an approach waypoint (design of session 18, section 8.3)', () => {
    /** FPL 0 `BAE`, the approach of the airport (KUGN by default) by the transition, the airport; the waypoint 2, the approach's first, active */
    async function approachActUnit(name: string, transition: string, airport: 'kugn' | 'kauw' = 'kugn'): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const world = approachWorld();
        const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities]});
        setFlightplan(props, 0, [world.bae, world[airport]]);
        await setApproach(props, world[airport], name, transition, 1);
        await unit.ticks(CALCULATION);
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(HOME), 1);
        await unit.ticks(CALCULATION);
        await showAct(unit);
        return {unit, props};
    }

    it('shows the suffix right after the ident, on the active waypoint and through the scan', async () => {
        const {unit} = await approachActUnit('NDB 23', 'UG');
        expect(pageRows(unit)[0]).toBe(actRow(ARROW, 2, 'UGi', '379'));
        unit.panel.pullScan();
        const rows: string[] = [];
        for (let i = 0; i < 4; i++) {
            unit.panel.inner(1);
            await unit.ticks();
            rows.push(pageRows(unit)[0].substring(0, 10));
        }
        expect(rows).toEqual(['  3 UGf   ', '  4 RW23m ', '  5 UGh   ', '  6 KUGN  ']);
        unit.panel.inner(-3);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(actRow(' ', 3, 'UGf', '379'));
        //The runway fix with `T` (the trainer's `4 RW23m T`)
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(actRow(' ', 4, 'RW23m', letter('T')));
        expect(unit.errors).toEqual([]);
    });

    it('KAUW VOR/D 12 by HENNI: HENNI, a named fix, with I; the coded terminal fixes CF12 and MA12 with T', async () => {
        const {unit} = await approachActUnit('VOR/D 12', 'HENNI', 'kauw');
        expect(pageRows(unit)[0]).toBe(`${ARROW} 2 HENNIi I    `);
        unit.panel.pullScan();
        const rows: string[] = [];
        for (let i = 0; i < 3; i++) {
            unit.panel.inner(1);
            await unit.ticks();
            rows.push(pageRows(unit)[0]);
        }
        expect(rows).toEqual([actRow(' ', 3, 'CF12', letter('T')), '  4 HENNIf I    ', actRow(' ', 5, 'MA12m', letter('T'))]);
        expect(unit.errors).toEqual([]);
    });

    it('the arc entry the conversion builds (a coded terminal fix of the airport) shows T', async () => {
        const {unit, props} = await approachActUnit('VOR/D 12', 'D104U', 'kauw');
        const entry = props.memory.flightplans[0].getLegs()[1].wpt.icaoStruct.ident;
        expect(entry).toMatch(/^D\d{3}U$/);
        expect(pageRows(unit)[0]).toBe(`${ARROW} 2 ${entry}i T    `);
    });

    it('puts the suffix of a five-letter ident in cell 16, the value in its cells', async () => {
        const {unit} = await approachActUnit('RNAV 05', 'LEESR');
        expect(pageRows(unit)[0]).toBe(`${ARROW} 2 LEESRi I    `);
        expect(unit.errors).toEqual([]);
    });
});


// A covered ACT page (the KLN 89 trainer, 2026-12-31, report-overlay-pages.md 1.5 and F4; #719): NRST, D-> and ALT leave
// it for ACT 1 of the active waypoint with the cursor off once it shows again, MSG leaves it as it is, and D-> offers the
// waypoint shown. Calls, not read in the trainer on ACT: a waypoint that turns active under the cover, nothing active, the
// cursor on `Leg` with nothing active, a knob right after the reset, and the sequences with D-> followed by MSG (1.6 has
// them for other pages)
describe('an ACT page that another page covered (#719)', () => {
    const PLAN = (): Facility[] => [testFacility('KFWA', 'A'), testFacility('BAE', 'V'), testFacility('AIG', 'N')];
    const ACT1_KFWA = actRow(ARROW, 1, 'KFWA', '820ft');
    const NO_ACTIVE = [BLANK, '   No Active    ', '    Waypoint    ', BLANK];

    type Keys = (unit: HeadlessUnit) => Promise<void>;
    /** The keys pressed one at a time, each with its display tick */
    async function press(unit: HeadlessUnit, ...keys: ('nrst' | 'clr' | 'directTo' | 'alt' | 'msg' | 'crsr' | 'obs')[]): Promise<void> {
        for (const key of keys) {
            unit.panel[key]();
            await unit.ticks(2);
        }
    }

    const COVERS: [string, Keys][] = [
        ['NRST CLR', unit => press(unit, 'nrst', 'clr')],
        ['D-> CLR CLR', unit => press(unit, 'directTo', 'clr', 'clr')],
        ['ALT ALT ALT', unit => press(unit, 'alt', 'alt', 'alt')],
    ];

    /** BAE scanned with KFWA active, turned to ACT 2 */
    async function scannedAct2(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const {unit, props} = await actUnit(PLAN, 0);
        await showAct(unit);
        unit.panel.pullScan();
        unit.panel.inner(1);
        unit.panel.pushScan();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('ACT 2 ');
        expect(numberAndIdent(unit)).toBe(' 2 BAE  ');
        return {unit, props};
    }

    /** ACT 2 of the active KFWA with the cursor on */
    async function cursorAct2(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const {unit, props} = await actUnit(PLAN, 0);
        await showAct(unit);
        unit.panel.inner(1);
        await unit.ticks();
        await press(unit, 'crsr');
        expect(pageId(unit)).toBe('*CRSR*');
        //The cursor on the bearing line of an airport's ACT 2
        expect(pageMask(unit)[3]).toContain('U');
        return {unit, props};
    }

    function expectAct1OfKfwa(unit: HeadlessUnit): void {
        expect(pageRows(unit)[0]).toBe(ACT1_KFWA);
        expect(pageId(unit)).toBe('ACT 1 ');
        expect(onLeg(unit)).toBe(false);
        expect(unit.errors).toEqual([]);
    }

    for (const [name, cover] of COVERS) {
        it(`${name} over a scanned ACT 2 shows ACT 1 of the active waypoint`, async () => {
            const {unit} = await scannedAct2();
            await cover(unit);
            expectAct1OfKfwa(unit);
        });

        it(`${name} over ACT 2 with the cursor on shows ACT 1 with the cursor off`, async () => {
            const {unit} = await cursorAct2();
            await cover(unit);
            expectAct1OfKfwa(unit);
        });
    }

    it('MSG MSG keeps a scanned ACT 2', async () => {
        const {unit} = await scannedAct2();
        const rows = pageRows(unit);
        await press(unit, 'msg', 'msg');
        expect(pageId(unit)).toBe('ACT 2 ');
        expect(pageRows(unit)).toEqual(rows);
        expect(unit.errors).toEqual([]);
    });

    it('MSG MSG keeps ACT 2 with the cursor on', async () => {
        const {unit} = await cursorAct2();
        const rows = pageRows(unit);
        await press(unit, 'msg', 'msg');
        expect(pageId(unit)).toBe('*CRSR*');
        expect(pageMask(unit)[3]).toContain('U');
        expect(pageRows(unit)).toEqual(rows);
        expect(unit.errors).toEqual([]);
    });

    it('D-> over the scanned BAE offers BAE', async () => {
        const {unit} = await scannedAct2();
        await press(unit, 'directTo');
        expect(pageRows(unit)[2]).toBe('    BAE         ');
    });

    it('MSG after NRST CLR does not reset the page a second time', async () => {
        const {unit} = await scannedAct2();
        await press(unit, 'nrst', 'clr');
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageId(unit)).toBe('ACT 2 ');
        await press(unit, 'msg', 'msg');
        expect(pageId(unit)).toBe('ACT 2 ');
        expect(unit.errors).toEqual([]);
    });

    it('MSG over the NRST menu keeps the cover of NRST: CLR then shows ACT 1', async () => {
        const {unit} = await scannedAct2();
        await press(unit, 'nrst', 'msg', 'msg', 'clr');
        expectAct1OfKfwa(unit);
    });

    it('NRST on the message page covers the page: CLR then shows ACT 1', async () => {
        const {unit} = await scannedAct2();
        await press(unit, 'msg', 'nrst', 'clr');
        expectAct1OfKfwa(unit);
    });

    //The knobs act in the same tick as the key that uncovers the page, so the page count has to follow the reset at once:
    //BAE's type has two pages, KFWA's more
    for (const [direction, id] of [[1, 'ACT 2 '], [-1, 'ACT 8 ']] as const) {
        it(`the inner knob right after the reset walks the pages of the active waypoint: ${id}`, async () => {
            const {unit} = await scannedAct2();
            await press(unit, 'nrst');
            unit.panel.clr();
            unit.panel.inner(direction);
            await unit.ticks();
            expect(pageId(unit)).toBe(id);
            expect(numberAndIdent(unit)).toBe(' 1 KFWA ');
            expect(unit.errors).toEqual([]);
        });
    }

    it('shows the waypoint that is active when it shows again', async () => {
        const {unit, props} = await scannedAct2();
        await press(unit, 'nrst');
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(HOME), 2);
        await unit.ticks(CALCULATION);
        await press(unit, 'clr');
        expect(pageRows(unit)[0]).toBe(actRow(ARROW, 3, 'AIG', '347'));
        expect(pageId(unit)).toBe('ACT 1 ');
        expect(unit.errors).toEqual([]);
    });

    it('with nothing active any more it shows the text with the cursor off, and the next active waypoint after it', async () => {
        const {unit, props} = await scannedAct2();
        const page = mainPage(unit).getPage();
        const destroyed = vi.spyOn(page.children.get('page'), 'destroy');
        await press(unit, 'nrst');
        setFlightplan(props, 0, []);
        props.memory.nav.activeWaypoint.cancelDirectTo();
        await unit.ticks(CALCULATION);
        await press(unit, 'clr');
        expect(pageRows(unit)).toEqual(NO_ACTIVE);
        expect(pageId(unit)).toBe('ACT   ');
        expect(mainPage(unit).getPage().shownWaypoint()).toBe(null);
        //The waypoint's page is gone for good
        expect(destroyed).toHaveBeenCalledTimes(1);
        expect(page.children).toBe(NO_CHILDREN);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)).toEqual(NO_ACTIVE);
        directTo(props, HOME, testFacility('BAE', 'V'));
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(actRow(ARROW, null, 'BAE', '116.40'));
        expect(pageId(unit)).toBe('ACT 1 ');
        expect(unit.errors).toEqual([]);
    });

    it('nothing active and the cursor on Leg: the cursor is off once the page shows again', async () => {
        const {unit} = await actUnit(() => [], null);
        await showAct(unit);
        await press(unit, 'crsr');
        expect(onLeg(unit)).toBe(true);
        await press(unit, 'nrst', 'clr');
        expect(pageRows(unit)).toEqual(NO_ACTIVE);
        expect(pageId(unit)).toBe('ACT   ');
        expect(onLeg(unit)).toBe(false);
        expect(unit.errors).toEqual([]);
    });
    //D->, MSG: MSG drops the Direct To page, so the ACT page is the one a key on the message page acts on
    it('D-> MSG MSG shows ACT 1 of the active waypoint', async () => {
        const {unit} = await scannedAct2();
        await press(unit, 'directTo', 'msg', 'msg');
        expectAct1OfKfwa(unit);
    });

    it('CRSR on the message page after D-> turns the cursor on in ACT 1 of the active waypoint', async () => {
        const {unit} = await scannedAct2();
        await press(unit, 'directTo', 'msg', 'crsr');
        expect(pageRows(unit)[0]).toBe(ACT1_KFWA);
        expect(pageId(unit)).toBe('*CRSR*');
        expect(onLeg(unit)).toBe(true);
        expect(unit.errors).toEqual([]);
    });

    it('OBS on the message page after D-> puts the cursor on the course of ACT 1 of the active waypoint', async () => {
        const {unit, props} = await scannedAct2();
        await press(unit, 'directTo', 'msg', 'obs');
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(pageRows(unit)[0]).toBe(ACT1_KFWA);
        expect(pageId(unit)).toBe('*CRSR*');
        //The course in the mode field, which has the cursor
        expect(unit.screen.text()[2].substring(0, 6)).toMatch(/\d{3}/);
        expect(unit.screen.mask()[2].substring(0, 6)).toMatch(/[UuB]/);
        expect(unit.errors).toEqual([]);
    });

    it('D-> on the message page after D-> offers the active waypoint', async () => {
        const {unit} = await scannedAct2();
        await press(unit, 'directTo', 'msg', 'directTo');
        expect(pageRows(unit)[2]).toBe('    KFWA        ');
    });

    for (const [name, emptyAfter] of [
        ['the plan emptied under the Direct To page shows the text for nothing active', 1],
        ['the plan emptied under the message page keeps ACT 1 of the waypoint active before', 2],
    ] as const) {
        it(`D-> MSG MSG, ${name}`, async () => {
            const {unit, props} = await scannedAct2();
            const keys = ['directTo', 'msg'] as const;
            await press(unit, ...keys.slice(0, emptyAfter));
            setFlightplan(props, 0, []);
            props.memory.nav.activeWaypoint.cancelDirectTo();
            await unit.ticks(CALCULATION);
            await press(unit, ...keys.slice(emptyAfter), 'msg');
            //Emptied under the message page, the page has been reset by then and keeps KFWA, as a page shown does
            expect(pageRows(unit)).toEqual(emptyAfter === 1 ? NO_ACTIVE : expect.arrayContaining([actRow(' ', 1, 'KFWA', '820ft')]));
            expect(unit.errors).toEqual([]);
        });
    }

    //The rows of the waypoint's page go with it, also when no key follows that has MainPage render the page
    it('the page draws the nothing-active text itself, without MainPage rendering it', async () => {
        const {unit, props} = await scannedAct2();
        setFlightplan(props, 0, []);
        props.memory.nav.activeWaypoint.cancelDirectTo();
        await unit.ticks(CALCULATION);
        const page = mainPage(unit).getPage();
        page.covered('page');
        page.covered('message');
        await unit.ticks();
        expect(pageRows(unit)).toEqual(NO_ACTIVE);
    });
});
