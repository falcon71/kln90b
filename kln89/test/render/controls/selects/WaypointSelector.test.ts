import {describe, expect, it, vi} from 'vitest';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {flashLooks, mainPage, poweredUnit, poweredUnitWithoutFix, START_UP_MS} from '../../../harness/pages';
import {BootOptions, HeadlessUnit} from '../../../harness/boot';
import {testDatabase} from '../../../harness/navdata';
import {pageRows, showPage, testFacility} from '../../../harness/waypointPages';
import {GatedFacilityClient, icaoV2} from '../../../harness/GatedFacilityClient';
import {PageType} from '../../../../src/Screen';
import {IcaoValue} from '@microsoft/msfs-sdk';
import {Scanlist} from '@klncore/data/navdata/Scanlist';
import {buildIcaoStructIdentOnly} from '@klncore/data/navdata/IcaoBuilder';
import {Int1Page} from '../../../../src/pages/IntPage';
import {PageProps} from '../../../../src/pages/Page';

const LAST_VOR = 'KLN89.TEST.profile_1.lastVor';
const LAST_NDB = 'KLN89.TEST.profile_1.lastNdb';
const LAST_INT = 'KLN89.TEST.profile_1.lastInt';

/** A powered unit on the gated client over the test database, the gate open, at VOR 1 with the last VOR given */
async function gatedVorUnit(last: string | null = null, closedFromBoot = false): Promise<{ unit: HeadlessUnit, gate: GatedFacilityClient }> {
    const gate = new GatedFacilityClient(new MemoryFacilityClient(testDatabase()));
    if (closedFromBoot) {
        gate.close();
    }
    const storage = last === null ? {} : {[LAST_VOR]: icaoV2(testFacility(last, 'V'))};
    const {unit} = await poweredUnit({facilityClient: gate.asClient(), storage});
    await showPage(unit, 'VOR', 1);
    await unit.ticks();
    return {unit, gate};
}

/** Lets the answers released run, without a display tick */
function flush(unit: HeadlessUnit): Promise<void> {
    return unit.ticks(0);
}

/** Runs the start-up after a power-on by the knob and closes its pages with ENT, as powerCycleToFrame does */
async function toFrame(unit: HeadlessUnit): Promise<void> {
    await unit.advance(START_UP_MS);
    for (let page = 0; page < 3; page++) {
        unit.panel.ent();
        await unit.ticks();
    }
}

describe('the page ident and late answers', () => {
    it('drops an older click\'s waypoint whose load answers after a later click without a match', async () => {
        const {unit, gate} = await gatedVorUnit();
        unit.panel.crsr();
        unit.panel.inner(1); //C: no VOR
        await unit.ticks();
        gate.close();
        unit.panel.inner(-1); //B: BAE
        await flush(unit);
        gate.release('search B');
        await flush(unit);
        expect(gate.descriptions()).toEqual(['get BAE']);
        unit.panel.inner(-1); //A: no VOR
        await flush(unit);
        gate.release('search A');
        await flush(unit);
        gate.release('get BAE');
        await gate.drain(() => flush(unit));
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' A       ---.-- ');
        expect(unit.errors).toEqual([]);
    });

    it('drops a scan step whose waypoint answers after a power cycle (review focus 2)', async () => {
        const {unit, gate} = await gatedVorUnit();
        unit.panel.pullScan();
        gate.close();
        unit.panel.inner(1);
        await flush(unit);
        expect(gate.descriptions()).toEqual(['get BAL']);
        unit.panel.pushScan();
        unit.panel.power();
        unit.panel.power();
        gate.open();
        await toFrame(unit);
        await showPage(unit, 'VOR', 1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' BAE     116.40 ');
        expect(unit.storage()[LAST_VOR]).toBe(icaoV2(testFacility('BAE', 'V')));
        expect(unit.errors).toEqual([]);
    });

    it('drops a scan step whose waypoint answers after a click, and scans on from the click\'s ident', async () => {
        const {unit, gate} = await gatedVorUnit();
        unit.panel.pullScan();
        gate.close();
        unit.panel.inner(1);
        await flush(unit);
        expect(gate.descriptions()).toEqual(['get BAL']);
        unit.panel.pushScan();
        unit.panel.crsr();
        unit.panel.inner(1); //C: no VOR
        await flush(unit);
        gate.release('search C');
        await flush(unit);
        gate.release('get BAL');
        await gate.drain(() => flush(unit));
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' C       ---.-- ');
        gate.open();
        unit.panel.crsr();
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(' BAL     113.20 ');
        expect(unit.errors).toEqual([]);
    });

    it('scans from the waypoint a click chose, not from where the scan was before', async () => {
        const {unit} = await gatedVorUnit();
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(' BAL     113.20 ');
        unit.panel.pushScan();
        unit.panel.crsr();
        unit.panel.inner(-1); //A: no VOR
        await unit.ticks();
        unit.panel.inner(1); //B: BAE
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' BAE     116.40 ');
        unit.panel.crsr();
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(' BAL     113.20 ');
        expect(unit.errors).toEqual([]);
    });

    it('shows the latest click\'s waypoint when an older click\'s answer comes later (review focus 1)', async () => {
        const {unit, gate} = await gatedVorUnit();
        expect(pageRows(unit)[0]).toBe(' BAE     116.40 ');
        unit.panel.crsr();
        gate.close();
        unit.panel.inner(1); //C: no VOR
        unit.panel.inner(-1); //B: BAE
        await flush(unit);
        expect(gate.descriptions()).toEqual(['search C', 'search B']);
        gate.release('search B');
        await flush(unit);
        gate.release('get BAE');
        await flush(unit);
        gate.release('search C');
        await gate.drain(() => flush(unit));
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' BAE     116.40 ');
        expect(pageRows(unit)[1]).toBe('BADGER          ');
        expect(unit.errors).toEqual([]);
    });

    it('drops an older click\'s waypoint that comes after a later click without a match (review focus 1)', async () => {
        const {unit, gate} = await gatedVorUnit();
        unit.panel.crsr();
        unit.panel.inner(1); //C: no VOR
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' C       ---.-- ');
        gate.close();
        unit.panel.inner(-1); //B: BAE
        unit.panel.inner(-1); //A: no VOR
        await flush(unit);
        expect(gate.descriptions()).toEqual(['search B', 'search A']);
        gate.release('search A');
        await flush(unit);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' A       ---.-- ');
        gate.release('search B');
        await gate.drain(() => flush(unit));
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' A       ---.-- ');
        expect(unit.errors).toEqual([]);
    });

    it('drops a click\'s answer that comes after a power cycle, and shows the state of the new power-on (review focus 2)', async () => {
        const {unit, gate} = await gatedVorUnit('KLO');
        expect(pageRows(unit)[0]).toBe(' KLO     114.85 ');
        unit.panel.crsr();
        gate.close();
        unit.panel.inner(-1); //J: no VOR, which would show J and the dashes
        await flush(unit);
        expect(gate.descriptions()).toEqual(['search J']);
        unit.panel.power();
        unit.panel.power();
        gate.open();
        await unit.advance(START_UP_MS);
        for (let page = 0; page < 3; page++) {
            unit.panel.ent();
            await unit.ticks();
        }
        await showPage(unit, 'VOR', 1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' KLO     114.85 ');
        expect(unit.errors).toEqual([]);
    });

    it('drops a click\'s answer after the page is left', async () => {
        const {unit, gate} = await gatedVorUnit();
        unit.panel.crsr();
        gate.close();
        unit.panel.inner(1); //C: no VOR
        unit.panel.crsr();
        unit.panel.inner(1); //VOR 2
        await unit.ticks();
        gate.release('search C');
        await gate.drain(() => flush(unit));
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' BAE            ');
        expect(unit.errors).toEqual([]);
    });

    it('shows the latest scan step when an older step\'s waypoint comes later', async () => {
        const {unit, gate} = await gatedVorUnit();
        unit.panel.pullScan();
        gate.close();
        unit.panel.inner(1);
        await unit.ticks(2);
        unit.panel.inner(1);
        await flush(unit);
        expect(gate.descriptions()).toEqual(['get BAL', 'get BZ']);
        gate.release('get BZ');
        await flush(unit);
        gate.release('get BAL');
        await gate.drain(() => flush(unit));
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' BZ      112.50 ');
        expect(unit.errors).toEqual([]);
    });
});

describe('the VOR pages before the list answered', () => {
    it('show a blank ident and the dashes, scan nothing, and take the first entry when the list answers', async () => {
        const {unit, gate} = await gatedVorUnit(null, true);
        expect(mainPage(unit).getPage().pageNumber).toBe(1);
        expect(pageRows(unit)).toEqual([
            '         ---.-- ',
            '-'.repeat(14) + '  ',
            '   - --\u00B0--.--\'  ',
            '   ----\u00B0--.--\'  ',
        ]);
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks(2);
        unit.panel.pushScan();
        expect(pageRows(unit)[0]).toBe('         ---.-- ');
        gate.open();
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(' BAE     116.40 ');
        expect(unit.errors).toEqual([]);
    });

    it('scan nothing while the first entry loads, and keep a click when its load answers later', async () => {
        const {unit, gate} = await gatedVorUnit(null, true);
        //The list's build ends without a display tick, so the page starts its load only in the next one. The power-on
        //has loaded the first entry meanwhile (LastWaypoints): the state is made fresh again, as for a type whose load
        //at the power-on has not answered, so that the page loads it itself
        await gate.drain(() => flush(unit));
        Object.assign(mainPage(unit).getPage().props.memory.vorPage, {facility: null, ident: '', lastMatch: null, nearest: false});
        await unit.ticks();
        expect(gate.descriptions()).toEqual(['get BAE']);
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks(2);
        unit.panel.pushScan();
        expect(gate.descriptions()).toEqual(['get BAE']);
        expect(pageRows(unit)[0]).toBe('         ---.-- ');
        unit.panel.crsr();
        unit.panel.inner(1); //A: no VOR
        await flush(unit);
        gate.release('search A');
        await flush(unit);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' A       ---.-- ');
        gate.release('get BAE');
        await gate.drain(() => flush(unit));
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' A       ---.-- ');
        expect(unit.errors).toEqual([]);
    });
});

/**
 * A powered unit on the gated client over the test database, the gate open, at page 1 of the type with the last waypoint
 * of the type given
 */
async function gatedTypeUnit(type: 'NDB' | 'INT', last: string, options: BootOptions = {}): Promise<{ unit: HeadlessUnit, gate: GatedFacilityClient }> {
    const gate = new GatedFacilityClient(new MemoryFacilityClient(testDatabase()));
    const key = type === 'NDB' ? LAST_NDB : LAST_INT;
    const storage = {[key]: icaoV2(testFacility(last, type === 'NDB' ? 'N' : 'W'))};
    const {unit} = await poweredUnit({facilityClient: gate.asClient(), storage, ...options});
    await showPage(unit, type as PageType, 1);
    await unit.ticks();
    return {unit, gate};
}

/** The ident of the page, without the arrow cell and the rest of the row: cells 8 to 12 */
function identCells(unit: HeadlessUnit): string {
    return unit.screen.text()[0].substring(8, 13);
}

/** One scan step, and time enough after it that the next one is not sped up */
async function scanStep(unit: HeadlessUnit, direction: 1 | -1): Promise<void> {
    unit.panel.inner(direction);
    await unit.ticks(2);
}

/** Row 0 of NDB 1 with BZ: the frequency of the one in LS (330) or the one in ED (392) */
function bzRow(kHz: '330' | '392'): string {
    return ' BZ' + ' '.repeat(9) + kHz + ' ';
}

describe('the scan within a prefix with the cursor on', () => {
    it('underlines the cells from the cursor to the end as one flashing block, and stops at the ends of the prefix\'s group', async () => {
        const {unit} = await gatedTypeUnit('INT', 'BADAN');
        unit.panel.crsr();
        unit.panel.outer(1); //cell 9
        unit.panel.pullScan();
        const looks = await flashLooks(unit);
        expect(looks.text[0].substring(8, 13)).toBe('BADAN');
        expect(looks.lit[0].substring(7, 14)).toBe('..UUUU.');
        expect(looks.dark[0].substring(7, 14)).toBe('..uuuu.');

        await scanStep(unit, 1);
        expect(identCells(unit)).toBe('BURNT');
        await scanStep(unit, 1);
        expect(identCells(unit)).toBe('BV1  ');
        await scanStep(unit, 1);
        expect(identCells(unit)).toBe('BV1  '); //never CANNE
        await scanStep(unit, -1);
        await scanStep(unit, -1);
        expect(identCells(unit)).toBe('BADAN');
        await scanStep(unit, -1);
        expect(identCells(unit)).toBe('BADAN'); //never ADAME
        expect(unit.errors).toEqual([]);
    });

    it('leaves the waypoint and a one-cell cursor when the knob is pushed in, and a click then edits that cell', async () => {
        const {unit} = await gatedTypeUnit('INT', 'BADAN');
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.pullScan();
        await scanStep(unit, 1);
        expect(identCells(unit)).toBe('BURNT');
        unit.panel.pushScan();
        const looks = await flashLooks(unit);
        expect(looks.text[0].substring(8, 13)).toBe('BURNT');
        expect(looks.lit[0].substring(7, 14)).toBe('..U....');
        expect(looks.dark[0].substring(7, 14)).toBe('..u....');
        unit.panel.inner(1); //U to V: BV1
        await unit.ticks();
        expect(identCells(unit)).toBe('BV1  ');
        expect(unit.errors).toEqual([]);
    });

    it('underlines all cells with the cursor on the first one, and the scan walks the whole list', async () => {
        const {unit} = await gatedTypeUnit('INT', 'BADAN');
        unit.panel.crsr();
        unit.panel.pullScan();
        const looks = await flashLooks(unit);
        expect(looks.lit[0].substring(7, 14)).toBe('.UUUUU.');
        expect(looks.dark[0].substring(7, 14)).toBe('.uuuuu.');
        await scanStep(unit, 1);
        await scanStep(unit, 1);
        await scanStep(unit, 1);
        expect(identCells(unit)).toBe('CANNE');
        for (let i = 0; i < 5; i++) {
            await scanStep(unit, -1);
        }
        expect(identCells(unit)).toBe('02OBK');
        expect(unit.errors).toEqual([]);
    });

    it('turns the cursor off on CRSR after a prefix scan and keeps the waypoint', async () => {
        const {unit} = await gatedTypeUnit('INT', 'BADAN');
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.pullScan();
        await scanStep(unit, 1);
        unit.panel.crsr();
        const looks = await flashLooks(unit);
        expect(looks.text[0].substring(8, 13)).toBe('BURNT');
        expect(looks.lit[0].substring(7, 14)).toBe('.......');
        expect(looks.dark[0].substring(7, 14)).toBe('.......');
        expect(mainPage(unit).getPage().isCursorActive()).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    it('acts as the pushed knob with the cursor on the bearing field', async () => {
        const {unit} = await gatedTypeUnit('INT', 'BADAN');
        unit.panel.crsr();
        unit.panel.outer(5); //the bearing field of INT 1
        unit.panel.pullScan();
        await scanStep(unit, 1);
        expect(identCells(unit)).toBe('BADAN');
        expect(mainPage(unit).getPage().pageNumber).toBe(1);
        expect(unit.errors).toEqual([]);
    });

    it('shows the second step when two steps\' waypoints answer in the reverse order (review focus 1)', async () => {
        const {unit, gate} = await gatedTypeUnit('INT', 'BADAN');
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.pullScan();
        gate.close();
        unit.panel.inner(1);
        await flush(unit);
        unit.panel.inner(1); //Within 350 ms of the first: 1.5, one entry
        await flush(unit);
        expect(gate.descriptions()).toEqual(['get BURNT', 'get BV1']);
        gate.release('get BV1');
        await flush(unit);
        gate.release('get BURNT');
        await gate.drain(() => flush(unit));
        await unit.ticks();
        expect(identCells(unit)).toBe('BV1  ');
        expect(unit.errors).toEqual([]);
    });
});

/** INT 1 over a list of idents given by the test, whose scan step within a prefix the test calls directly */
class SteppingInt1Page extends Int1Page {
    constructor(props: PageProps, private readonly idents: readonly string[]) {
        super(props);
    }

    protected override scanlist(): Scanlist {
        const idents = this.idents;
        return {
            isEmpty: () => false,
            init: () => Promise.resolve(buildIcaoStructIdentOnly(idents[0])),
            start: () => buildIcaoStructIdentOnly(idents[0]),
            getNext: () => Promise.reject(new Error('not used within a prefix')),
            getNextWithPrefix: (icao: IcaoValue, direction: -1 | 1, prefix: string) => {
                const next = idents[idents.indexOf(icao.ident) + direction];
                return Promise.resolve(next !== undefined && next.startsWith(prefix) ? buildIcaoStructIdentOnly(next) : null);
            },
            sync: () => undefined,
        };
    }

    /** Where a sped-up step within the prefix arrives, by ident; null when it cannot move */
    public async step(from: string, steps: number, prefix: string): Promise<string | null> {
        const icao = await this.scanNext(buildIcaoStructIdentOnly(from), steps, prefix);
        return icao === null ? null : icao.ident;
    }
}

describe('a sped-up step within a prefix', () => {
    it('moves as many entries as the speed says and stops at the last entry of the group', async () => {
        const {props} = await poweredUnit({facilities: testDatabase()});
        const page = new SteppingInt1Page(props, ['ADAME', 'BADAN', 'BAKER', 'BURNT', 'BUSKY', 'BUTTE', 'BV1', 'CANNE']);
        expect(await page.step('BURNT', 2, 'B')).toBe('BUTTE');
        expect(await page.step('BUSKY', 3, 'B')).toBe('BV1');
        expect(await page.step('BV1', 1, 'B')).toBe(null);
        expect(await page.step('BUTTE', -3, 'B')).toBe('BAKER');
        expect(await page.step('BAKER', -4, 'BA')).toBe('BADAN');
        page.destroy();
    });
});

describe('Dup Ident', () => {
    /** Rows 2 and 3 of the status column, the scratchpad's */
    function scratchpad(unit: HeadlessUnit): { text: string[], mask: string[] } {
        return {
            text: unit.screen.text().slice(2, 4).map(row => row.substring(0, 6)),
            mask: unit.screen.mask().slice(2, 4).map(row => row.substring(0, 6)),
        };
    }

    const DUP_IDENT = {text: [' Dup  ', 'Ident '], mask: ['IIIIII', 'IIIIII']};

    it('shows the nearer BZ and the message, and the scan within the prefix reaches the other one', async () => {
        const {unit} = await gatedTypeUnit('NDB', 'AIG');
        unit.panel.crsr();
        await unit.ticks();
        expect(scratchpad(unit).text).not.toEqual(DUP_IDENT.text);
        unit.panel.inner(1); //A to B: BZ
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(bzRow('330')); //LS, the nearer to HOME
        expect(scratchpad(unit)).toEqual(DUP_IDENT);

        unit.panel.outer(1); //cell 9, the prefix B
        unit.panel.pullScan();
        await scanStep(unit, 1);
        expect(pageRows(unit)[0]).toBe(bzRow('330')); //LS is the last B in the list's order
        await scanStep(unit, -1);
        expect(pageRows(unit)[0]).toBe(bzRow('392')); //ED
        await scanStep(unit, -1);
        expect(pageRows(unit)[0]).toBe(bzRow('392')); //never AIG
        expect(unit.errors).toEqual([]);
    });

    it('shows the message once per change to such an ident, not again on a tick', async () => {
        const {unit} = await gatedTypeUnit('NDB', 'AIG');
        unit.panel.crsr();
        unit.panel.inner(1); //BZ
        await unit.ticks();
        expect(scratchpad(unit)).toEqual(DUP_IDENT);
        await unit.ticks(20); //5 s: the message runs out
        expect(scratchpad(unit).text).not.toEqual(DUP_IDENT.text);
        await unit.ticks(8);
        expect(scratchpad(unit).text).not.toEqual(DUP_IDENT.text);
        unit.panel.inner(-1); //A: AIG, no duplicate
        await unit.ticks(2);
        expect(pageRows(unit)[0].substring(1, 4)).toBe('AIG');
        expect(scratchpad(unit).text).not.toEqual(DUP_IDENT.text);
        unit.panel.inner(1); //BZ again
        await unit.ticks();
        expect(scratchpad(unit)).toEqual(DUP_IDENT);
        expect(unit.errors).toEqual([]);
    });

    it('drops a click whose look-up of the duplicates answers after a later click (review focus 1)', async () => {
        const {unit, gate} = await gatedTypeUnit('NDB', 'AIG');
        unit.panel.crsr();
        gate.close();
        unit.panel.inner(1); //B
        await flush(unit);
        gate.release('search B');
        await flush(unit);
        gate.release('get BZ');
        await flush(unit);
        expect(gate.descriptions()).toEqual(['search BZ']);
        unit.panel.inner(1); //C: no NDB
        await flush(unit);
        gate.release('search C');
        await flush(unit);
        await gate.drain(() => flush(unit));
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' C  ' + ' '.repeat(5) + '----.-' + ' ');
        expect(scratchpad(unit).text).not.toEqual(DUP_IDENT.text);
        expect(unit.errors).toEqual([]);
    });

    it('shows no message for an ident with one waypoint', async () => {
        const {unit} = await gatedTypeUnit('INT', 'ADAME');
        unit.panel.crsr();
        unit.panel.inner(1); //A to B: BADAN
        await unit.ticks();
        expect(identCells(unit)).toBe('BADAN');
        expect(scratchpad(unit).text).not.toEqual(DUP_IDENT.text);
        expect(unit.errors).toEqual([]);
    });

    it('shows the BZ in ED first with the position nearer to it', async () => {
        //N 77 W 80 is a degree nearer the BZ in ED than the one in LS. Its latitude and longitude differ so that a look-up
        //that swaps them (latitude -80, longitude 77) finds the LS one nearer. From any position in Europe a swap
        //lands near the equator east of both, where ED is always the nearer, so only a far position tells the two apart;
        //the HOME case of the test above holds the swap the other way round
        const {unit} = await gatedTypeUnit('NDB', 'AIG', {position: {lat: 77, lon: -80}});
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(bzRow('392'));
        expect(scratchpad(unit)).toEqual(DUP_IDENT);
        unit.panel.outer(1);
        unit.panel.pullScan();
        await scanStep(unit, 1);
        expect(pageRows(unit)[0]).toBe(bzRow('330'));
        expect(unit.errors).toEqual([]);
    });

    it('orders the duplicates by the receiver\'s last position without a fix', async () => {
        //A call: without a fix the unit has no present position; the look-up takes the last one the receiver had, here
        //next to the BZ in ED (from N 0 E 0 the one in LS would be the nearer)
        const {unit, props} = await poweredUnitWithoutFix({facilities: testDatabase(), position: {lat: 48.5, lon: 10.1}});
        expect(props.gps.isValid()).toBe(false);
        await showPage(unit, 'NDB', 1);
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.inner(1); //9A to A: AIG
        unit.panel.inner(1); //B: BZ
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(bzRow('392'));
        expect(scratchpad(unit)).toEqual(DUP_IDENT);
        expect(unit.errors).toEqual([]);
    });
});

// The KLN 89 trainer, 2026-12-31 (#642): BADAN edited to an ident without a match, the cursor on the cell after it: the
// scan runs within the cells of BADAN, the last match, and a step without a neighbor there shows BADAN.
// That the prefix is the last match's is held by VorPage.test.ts: here no other intersection starts with BA
describe('the scan with the cursor on, from a typed ident without a match', () => {
    it.each([1, -1] as const)('shows the last match when a blank stands among the typed cells (%i, #642)', async direction => {
        const {unit} = await gatedTypeUnit('INT', 'BADAN');
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.inner(-1); //cell 9: A to the blank, which searches nothing
        unit.panel.outer(1);
        unit.panel.inner(1); //cell 10: the blank to A
        await unit.ticks();
        expect(identCells(unit)).toBe('B A  ');
        unit.panel.pullScan(); //cursor on cell 10: the prefix is BA
        await scanStep(unit, direction);
        expect(identCells(unit)).toBe('BADAN');
        expect(pageRows(unit)[1]).not.toContain('--');
        expect(unit.errors).toEqual([]);
    });

    it.each([1, -1] as const)('shows the last match when nothing starts with the typed cells (%i, #642)', async direction => {
        const {unit} = await gatedTypeUnit('INT', 'BADAN');
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.inner(-2); //cell 9: A, the blank, 9: B9, no intersection
        await unit.ticks();
        expect(identCells(unit)).toBe('B9   ');
        unit.panel.outer(1); //cell 10: the typed cells are B9, those of the last match BA
        unit.panel.pullScan();
        await scanStep(unit, direction);
        expect(identCells(unit)).toBe('BADAN');
        expect(unit.errors).toEqual([]);
    });
});

describe('the page ident and the keyboard', () => {
    /** The cell of the screen the cursor underlines in row 0, or -1 */
    function cursorCell(unit: HeadlessUnit): number {
        return unit.screen.mask()[0].search(/[Uu]/);
    }

    /** A key to the page's cursor, then a display tick */
    async function key(unit: HeadlessUnit, typed: string): Promise<boolean> {
        const taken = mainPage(unit).getPage().cursorController.keyboard(typed);
        await unit.ticks();
        return taken;
    }

    /** A powered unit on the test database at VOR 1, which shows BAE, with the cursor on cell 8 */
    async function vorWithCursor(): Promise<HeadlessUnit> {
        const {unit} = await gatedVorUnit();
        unit.panel.crsr();
        await unit.ticks();
        expect(cursorCell(unit)).toBe(8);
        return unit;
    }

    it('sets the cell as a click to the key would, with the fill-in, and moves the cursor one cell right', async () => {
        const unit = await vorWithCursor();
        expect(await key(unit, 'K')).toBe(true);
        expect(pageRows(unit)[0].substring(1, 4)).toBe('KLO');
        expect(cursorCell(unit)).toBe(9);
        expect(await key(unit, 'L')).toBe(true);
        expect(cursorCell(unit)).toBe(10);
        expect(await key(unit, 'O')).toBe(true);
        expect(pageRows(unit)[0].substring(1, 4)).toBe('KLO');
        // The last cell keeps the cursor
        expect(cursorCell(unit)).toBe(10);
        expect(await key(unit, 'X')).toBe(true);
        expect(pageRows(unit)[0]).toBe(' KLX     ---.-- ');
        expect(cursorCell(unit)).toBe(10);
        expect(unit.errors).toEqual([]);
    });

    it('takes a digit, and a key on a later cell searches the prefix of the cells before it', async () => {
        const unit = await vorWithCursor();
        expect(await key(unit, 'Z')).toBe(true);
        expect(pageRows(unit)[0].substring(1, 4)).toBe('ZUE');
        mainPage(unit).getPage().cursorController.outerLeft();
        expect(await key(unit, 'T')).toBe(true);
        expect(pageRows(unit)[0].substring(1, 4)).toBe('TRA');
        expect(await key(unit, '9')).toBe(true);
        expect(pageRows(unit)[0]).toBe(' T9      ---.-- ');
        expect(cursorCell(unit)).toBe(10);
    });

    it('refuses a blank on the first cell, and a blank on a later cell blanks from there', async () => {
        const unit = await vorWithCursor();
        expect(await key(unit, ' ')).toBe(false);
        expect(pageRows(unit)[0].substring(1, 4)).toBe('BAE');
        expect(cursorCell(unit)).toBe(8);
        expect(await key(unit, 'K')).toBe(true);
        expect(await key(unit, ' ')).toBe(true);
        expect(pageRows(unit)[0]).toBe(' K       ---.-- ');
        expect(cursorCell(unit)).toBe(10);
    });

    it('shows Dup Ident for a typed ident that two NDBs have', async () => {
        const {unit} = await gatedTypeUnit('NDB', 'AIG');
        unit.panel.crsr();
        await unit.ticks();
        expect(await key(unit, 'B')).toBe(true);
        expect(await key(unit, 'Z')).toBe(true);
        expect(pageRows(unit)[0]).toBe(bzRow('330'));
        expect(unit.screen.text().slice(2, 4).map(row => row.substring(0, 6))).toEqual([' Dup  ', 'Ident ']);
        expect(cursorCell(unit)).toBe(10);
    });
});

describe('the search of a click', () => {
    // 3-14: a click shows the first waypoint of the type in alphanumeric order whose ident starts with the cells; the
    // selector orders the answers itself, whatever order the search answers in
    it('shows the first ident in order, whatever order the search answers in', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase(), storage: {[LAST_INT]: icaoV2(testFacility('ADAME', 'W'))}});
        const search = props.facilityLoader.searchByIdentWithIcaoStructs.bind(props.facilityLoader);
        vi.spyOn(props.facilityLoader, 'searchByIdentWithIcaoStructs')
            .mockImplementation(async (filter, ident, max) => (await search(filter, ident, max)).reverse());
        await showPage(unit, 'INT', 1);
        await unit.ticks();
        expect(identCells(unit)).toBe('ADAME'); // Precondition
        unit.panel.crsr();
        unit.panel.inner(1); //B: BADAN, BURNT and BV1 start with it
        await unit.ticks(2);
        expect(identCells(unit)).toBe('BADAN');
        expect(unit.errors).toEqual([]);
    });
});
