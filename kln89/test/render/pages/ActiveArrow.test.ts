import {afterEach, describe, expect, it, vi} from 'vitest';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {flashLooks, poweredUnit} from '../../harness/pages';
import {BootOptions, HeadlessUnit} from '../../harness/boot';
import {testDatabase} from '../../harness/navdata';
import {pageRows, showPage, testFacility} from '../../harness/waypointPages';
import {icaoV2} from '../../harness/GatedFacilityClient';
import {directTo} from '../../harness/navigation';
import {destination, Position} from '../../harness/geo';
import {CALC_TICK} from '../../harness/nearest';
import {addUserWaypoint} from '../../harness/userWaypoints';
import {PageProps} from '../../../src/pages/Page';
import {Facility} from '@microsoft/msfs-sdk';
import {PageType} from '../../../src/Screen';
import {mainPage} from '../../harness/pages';
import {SET5_KEY, typeIdent} from '../../harness/identEntry';
import {WaypointConfirmPage} from '../../../src/pages/WaypointConfirmPage';

/*
 * The arrow of the active waypoint in column 0 of the waypoint pages (screen cell 7), and their report to the status
 * column that they show the active waypoint. The arrow and the groundspeed in status row 1 are characterizations of the
 * KLN 89 trainer's 2026-12-06 reading (spec of session 8a, section 3: VOR 1, VOR 2 and a nearest APT 1 of the active
 * waypoint); that the other pages, NDB 1, INT 1 and USR 1 among them, do the same is by analogy. The page area's columns
 * are the screen's cells less 7.
 */

const ACTIVE_ARROW = '\u25B6';
const KEY = 'KLN89B.TEST.profile_1.';
/** The groundspeed in status row 1: right-aligned with its unit, cells 0 to 5 of the status column */
const GROUNDSPEED = ' 120kt';

afterEach(() => {
    vi.restoreAllMocks();
});

/** A powered unit on the test database, flying at 120 kt, with the last waypoints given as the storage */
async function arrowUnit(storage: Record<string, string> = {}, options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const made = await poweredUnit({facilities: testDatabase(), storage, ...options});
    coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
    return made;
}

/** Row 0 of a mask read by flashLooks, page area only */
function maskRow0(mask: string[]): string {
    return mask[0].substring(7);
}

function here(props: PageProps): Position {
    return {lat: props.gps.coords.lat, lon: props.gps.coords.lon};
}

/** Row 1 of the status column, cells 0 to 5 */
function statusRow1(unit: HeadlessUnit): string {
    return unit.screen.text()[1].substring(0, 6);
}

/** Row 0 of the page area: column 0 and the ident that follows */
function row0(unit: HeadlessUnit): string {
    return pageRows(unit)[0];
}

/** Scans the page with the pulled inner knob until its ident is the one given, and pushes the knob back in */
async function scanTo(unit: HeadlessUnit, ident: string): Promise<void> {
    unit.panel.pullScan();
    for (let i = 0; i < 6 && row0(unit).substring(1, 1 + ident.length) !== ident; i++) {
        unit.panel.inner(1);
        await unit.ticks(2 * CALC_TICK);
    }
    unit.panel.pushScan();
    await unit.ticks(2 * CALC_TICK);
}

async function show(unit: HeadlessUnit, type: PageType, number: number): Promise<void> {
    await showPage(unit, type, number);
    await unit.ticks(2 * CALC_TICK);
}

describe('the arrow of the active waypoint on the waypoint pages (characterization: trainer 2026-12-06 for VOR and APT 1, the rest by analogy)', () => {
    const cases: { type: PageType, number: number, last: string, ident: string, kind: 'V' | 'N' | 'W' | 'A', other: string, otherKind: 'V' | 'N' | 'W' | 'A' }[] = [
        {type: 'APT', number: 1, last: 'lastApt', ident: 'KLIT', kind: 'A', other: 'KAIG', otherKind: 'A'},
        {type: 'VOR', number: 1, last: 'lastVor', ident: 'KLO', kind: 'V', other: 'BAE', otherKind: 'V'},
        {type: 'NDB', number: 1, last: 'lastNdb', ident: 'AIG', kind: 'N', other: '9A', otherKind: 'N'},
        {type: 'INT', number: 1, last: 'lastInt', ident: 'ADAME', kind: 'W', other: 'BADAN', otherKind: 'W'},
    ];

    for (const c of cases) {
        it(`${c.type} ${c.number} showing the active waypoint: the arrow in column 0 and the groundspeed in status row 1`, async () => {
            const {unit, props} = await arrowUnit({[KEY + c.last]: icaoV2(testFacility(c.ident, c.kind))});
            directTo(props, here(props), testFacility(c.ident, c.kind));
            await unit.ticks(2 * CALC_TICK);
            await show(unit, c.type, c.number);
            expect(row0(unit).substring(0, 1 + c.ident.length)).toBe(ACTIVE_ARROW + c.ident);
            expect(statusRow1(unit)).toBe(GROUNDSPEED);
            expect(unit.errors).toEqual([]);
        });

        it(`${c.type} ${c.number} showing another waypoint: blank in column 0 and the active ident in status row 1`, async () => {
            const {unit, props} = await arrowUnit({[KEY + c.last]: icaoV2(testFacility(c.other, c.otherKind))});
            directTo(props, here(props), testFacility(c.ident, c.kind));
            await unit.ticks(2 * CALC_TICK);
            await show(unit, c.type, c.number);
            expect(row0(unit).substring(0, 1 + c.other.length)).toBe(' ' + c.other);
            expect(statusRow1(unit).trim()).toBe(c.ident);
        });
    }

    it('USR 1 showing the active user waypoint: the arrow and the groundspeed; with another one, blank', async () => {
        const {unit, props} = await arrowUnit();
        addUserWaypoint(props, 'MYWPT', 47.2, 8.1);
        const other = addUserWaypoint(props, 'OTHER', 47.3, 8.2);
        await unit.ticks();
        directTo(props, here(props), other);
        await unit.ticks(2 * CALC_TICK);
        await show(unit, 'USR', 1);
        expect(row0(unit).substring(0, 6)).toBe(' MYWPT');
        expect(statusRow1(unit).trim()).toBe('OTHER');
        await scanTo(unit, 'OTHER');
        expect(row0(unit).substring(0, 6)).toBe(ACTIVE_ARROW + 'OTHER');
        expect(statusRow1(unit)).toBe(GROUNDSPEED);
    });

    it('a waypoint of the same ident and another type does not get the arrow: VOR 1 KLO with the NDB KLO active', async () => {
        const {unit, props} = await arrowUnit({[KEY + 'lastVor']: icaoV2(testFacility('KLO', 'V'))});
        directTo(props, here(props), testFacility('KLO', 'N'));
        await unit.ticks(2 * CALC_TICK);
        await show(unit, 'VOR', 1);
        expect(row0(unit).substring(0, 4)).toBe(' KLO');
        expect(statusRow1(unit).trim()).toBe('KLO');
    });

    it('VOR 2 shows the arrow as VOR 1 does, and APT 2 and APT 4 too', async () => {
        const {unit, props} = await arrowUnit({[KEY + 'lastVor']: icaoV2(testFacility('KLO', 'V')), [KEY + 'lastApt']: icaoV2(testFacility('KLIT', 'A'))});
        directTo(props, here(props), testFacility('KLO', 'V'));
        await unit.ticks(2 * CALC_TICK);
        await show(unit, 'VOR', 2);
        expect(row0(unit).substring(0, 4)).toBe(ACTIVE_ARROW + 'KLO');
        expect(statusRow1(unit)).toBe(GROUNDSPEED);
        directTo(props, here(props), testFacility('KLIT', 'A'));
        await unit.ticks(2 * CALC_TICK);
        for (const number of [2, 4]) {
            await show(unit, 'APT', number);
            expect(row0(unit).substring(0, 5)).toBe(ACTIVE_ARROW + 'KLIT');
            expect(statusRow1(unit)).toBe(GROUNDSPEED);
        }
    });
});

describe('the arrow during the waypoint alert (a call of the design, section 10)', () => {
    it('the arrow is dark on the dark tick and the ident stays lit', async () => {
        const {unit, props} = await arrowUnit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 180);
        // 0.5 NM at 180 kt: 10 s to go, within the alert
        const near = destination(here(props), 0, 0.5);
        const close = addUserWaypoint(props, 'ALR2', near.lat, near.lon);
        await unit.ticks();
        directTo(props, here(props), close);
        await unit.ticks(2 * CALC_TICK);
        await show(unit, 'USR', 1);
        expect(props.memory.nav.waypointAlert).toBe(true);
        const looks = await flashLooks(unit);
        expect(maskRow0(looks.dark)).toBe('B...............');
        expect(maskRow0(looks.lit)).toBe('................');
        expect(looks.text[0].substring(7, 12)).toBe(ACTIVE_ARROW + 'ALR2');
    });

    it('the arrow is lit on every tick without the alert', async () => {
        const {unit, props} = await arrowUnit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 180);
        const at = destination(here(props), 0, 14.7);
        const far = addUserWaypoint(props, 'ALRT', at.lat, at.lon);
        await unit.ticks();
        directTo(props, here(props), far);
        await unit.ticks(2 * CALC_TICK);
        await show(unit, 'USR', 1);
        expect(props.memory.nav.waypointAlert).toBe(false);
        const looks = await flashLooks(unit);
        expect(maskRow0(looks.dark)).toBe('................');
        expect(looks.text[0].substring(7, 12)).toBe(ACTIVE_ARROW + 'ALRT');
    });

    it('a page that shows another waypoint has no arrow to flash, and the status column flashes the ident instead', async () => {
        const {unit, props} = await arrowUnit({[KEY + 'lastVor']: icaoV2(testFacility('BAE', 'V'))});
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 180);
        const near = destination(here(props), 0, 0.5);
        directTo(props, here(props), addUserWaypoint(props, 'ALR3', near.lat, near.lon));
        await unit.ticks(2 * CALC_TICK);
        await show(unit, 'VOR', 1);
        expect(props.memory.nav.waypointAlert).toBe(true);
        const looks = await flashLooks(unit);
        expect(maskRow0(looks.dark)).toBe('................');
        expect(statusRow1(unit).trim()).toBe('ALR3');
    });
});

describe('the arrow on every page that shows a waypoint (characterization: by analogy with VOR 1, VOR 2 and APT 1 of the trainer)', () => {
    const pages: { type: PageType, number: number }[] = [
        ...[1, 2, 3, 4, 5, 6].map(number => ({type: 'APT' as PageType, number})),
        ...[1, 2].map(number => ({type: 'VOR' as PageType, number})),
        ...[1, 2].map(number => ({type: 'NDB' as PageType, number})),
        ...[1, 2].map(number => ({type: 'INT' as PageType, number})),
        ...[1, 2, 3].map(number => ({type: 'USR' as PageType, number})),
    ];
    const last: Record<string, [string, string, 'V' | 'N' | 'W' | 'A']> = {
        APT: ['lastApt', 'KLIT', 'A'], VOR: ['lastVor', 'KLO', 'V'], NDB: ['lastNdb', 'AIG', 'N'], INT: ['lastInt', 'ADAME', 'W'],
    };

    /** A unit whose page of the type shows its waypoint; for USR the one user waypoint MYWPT, added after the boot */
    async function shown(type: PageType): Promise<{ unit: HeadlessUnit, props: PageProps, facility: Facility }> {
        if (type === 'USR') {
            const {unit, props} = await arrowUnit();
            const facility = addUserWaypoint(props, 'MYWPT', 47.2, 8.1);
            await unit.ticks();
            return {unit, props, facility};
        }
        const [key, ident, kind] = last[type];
        const facility = testFacility(ident, kind);
        const {unit, props} = await arrowUnit({[KEY + key]: icaoV2(facility)});
        return {unit, props, facility};
    }

    for (const {type, number} of pages) {
        it(`${type} ${number}: the arrow and the groundspeed with the shown waypoint active, blank and the ident with another`, async () => {
            const {unit, props, facility} = await shown(type);
            const ident = facility.icaoStruct.ident;
            directTo(props, here(props), facility);
            await unit.ticks(2 * CALC_TICK);
            await show(unit, type, number);
            expect(row0(unit).substring(0, 1 + ident.length)).toBe(ACTIVE_ARROW + ident);
            expect(statusRow1(unit)).toBe(GROUNDSPEED);

            directTo(props, here(props), testFacility('BAE', 'V'));
            await unit.ticks(2 * CALC_TICK);
            expect(row0(unit).substring(0, 1 + ident.length)).toBe(' ' + ident);
            expect(statusRow1(unit).trim()).toBe('BAE');
        });
    }
});

// The approval of a waypoint shows the page of its type, which draws the arrow when the waypoint is the active one; the
// status column then shows the groundspeed in row 1, as over that page in the tree. A call: no trainer reading covers the
// approval of the active waypoint (roadmap, the calls of session 8a)
describe('the approval of the active waypoint (a call: no trainer reading)', () => {
    /** The Direct To page's field: row 2, cells 11 to 15 */
    const ROW = 2;
    const FIELD = 11;

    /** D-> over SET 2, the ident typed and ENT: the approval of the ident */
    async function approve(unit: HeadlessUnit, ident: string): Promise<void> {
        await show(unit, 'SET', 2);
        unit.panel.directTo();
        await unit.ticks();
        await typeIdent(unit, ident, ROW, FIELD);
        unit.panel.ent();
        await unit.ticks(2 * CALC_TICK);
        expect(mainPage(unit).getPage()).toBeInstanceOf(WaypointConfirmPage);
    }

    it('INT 1 of the active ADAME: the arrow in column 0 and the groundspeed in status row 1', async () => {
        const {unit, props} = await arrowUnit({[SET5_KEY]: 'A'});
        directTo(props, here(props), testFacility('ADAME', 'W'));
        await unit.ticks(2 * CALC_TICK);
        await approve(unit, 'ADAME');
        expect(row0(unit).substring(0, 6)).toBe(ACTIVE_ARROW + 'ADAME');
        expect(statusRow1(unit)).toBe(GROUNDSPEED);
        expect(unit.errors).toEqual([]);
    });

    it('INT 1 of ADAME with BAE active: blank in column 0 and the active ident in status row 1', async () => {
        const {unit, props} = await arrowUnit({[SET5_KEY]: 'A'});
        directTo(props, here(props), testFacility('BAE', 'V'));
        await unit.ticks(2 * CALC_TICK);
        await approve(unit, 'ADAME');
        expect(row0(unit).substring(0, 6)).toBe(' ADAME');
        expect(statusRow1(unit).trim()).toBe('BAE');
    });
});
