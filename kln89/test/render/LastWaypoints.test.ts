import {afterEach, describe, expect, it, vi} from 'vitest';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {intersection} from '@klncore/testing/navdata/builders';
import {bootUnit, BootOptions, HeadlessUnit} from '../harness/boot';
import {GatedCall, GatedFacilityClient, icaoV2} from '../harness/GatedFacilityClient';
import {testDatabase} from '../harness/navdata';
import {HOME, mainPage, poweredUnit, START_UP_MS} from '../harness/pages';
import {pageRows, showPage, testFacility} from '../harness/waypointPages';
import {PropsReadyEvent, LAST_WAYPOINTS_WAIT_MS} from '../../src/KLN89BCore';
import {PageProps} from '../../src/pages/Page';
import {PowerOnPage} from '../../src/pages/PowerOnPage';
import {POWER_ON_ROWS} from '../../src/pages/StartupTiming';

// The last waypoint of each waypoint page loads at every power-on, so that a page shows it in its first display tick
// (the maintainer's sim check of 2026-12-07: a waypoint page showed dashes for about a second when it was first shown,
// after every power cycle). The rule is the page's: the saved waypoint, else the scan list's first entry

afterEach(() => {
    vi.restoreAllMocks();
});

const LAST_VOR = 'KLN89B.TEST.profile_1.lastVor';
const KLO_ROW = ' KLO     114.85 ';
const FRESH = {facility: null, ident: '', lastMatch: null, nearest: false};

/** Lets the answers released run, without a display tick */
function flush(unit: HeadlessUnit): Promise<void> {
    return unit.ticks(0);
}

/** Releases the calls held, also the ones their answers start, except those with the description given */
async function releaseAllBut(unit: HeadlessUnit, gate: GatedFacilityClient, kept: string): Promise<void> {
    await flush(unit);
    for (let round = 0; round < 2000; round++) {
        const calls = gate.pending().filter(call => call.description !== kept);
        if (calls.length === 0) {
            return;
        }
        calls.forEach(call => call.release());
        await flush(unit);
    }
    throw new Error(`releaseAllBut: the calls do not end: ${gate.descriptions().join(', ')}`);
}

/** Releases the calls held that the filter picks, also the ones their answers start, until none is left */
async function releaseOnly(unit: HeadlessUnit, gate: GatedFacilityClient, pick: (call: GatedCall) => boolean): Promise<void> {
    await flush(unit);
    for (let round = 0; round < 2000; round++) {
        const calls = gate.pending().filter(pick);
        if (calls.length === 0) {
            return;
        }
        calls.forEach(call => call.release());
        await flush(unit);
    }
    throw new Error(`releaseOnly: the calls do not end: ${gate.descriptions().join(', ')}`);
}

/** Whether the frame shows: the divider in cell 6 of every row */
function frameShows(unit: HeadlessUnit): boolean {
    return unit.screen.text().every(row => row[6] === '|');
}

/** Runs the start-up after a power-on by the knob and closes its pages with ENT, as powerCycleToFrame does */
async function toFrame(unit: HeadlessUnit): Promise<void> {
    await unit.advance(START_UP_MS);
    for (let page = 0; page < 3; page++) {
        unit.panel.ent();
        await unit.ticks();
    }
}

/**
 * A unit powered with the engine running on the gated client over the test database, with KLO saved as the last VOR,
 * the gate closed once the frame shows
 */
async function gatedPoweredUnit(): Promise<{ unit: HeadlessUnit, props: PageProps, gate: GatedFacilityClient }> {
    const gate = new GatedFacilityClient(new MemoryFacilityClient(testDatabase()));
    const {unit, props} = await poweredUnit({facilityClient: gate.asClient(), storage: {[LAST_VOR]: icaoV2(testFacility('KLO', 'V'))}});
    await gate.drain(() => flush(unit));
    gate.close();
    return {unit, props, gate};
}

/**
 * Boots a unit with the engine running on the gated client over the test database, closed from the start, and returns
 * at once, while the boot waits
 */
async function gatedEngineRunningBoot(storage: Record<string, unknown>): Promise<{ unit: HeadlessUnit, gate: GatedFacilityClient, props: () => PageProps | undefined }> {
    const gate = new GatedFacilityClient(new MemoryFacilityClient(testDatabase()));
    gate.close();
    let props: PageProps | undefined;
    const options: BootOptions = {
        position: HOME,
        almanac: true,
        storage,
        engineRunning: true,
        facilityClient: gate.asClient(),
        waitForBoot: false,
        beforeInit: core => core.bus.getSubscriber<PropsReadyEvent>().on('propsReady').handle(p => props = p),
    };
    const unit = await bootUnit(options);
    return {unit, gate, props: () => props};
}

describe('the last waypoints load at the power-on (the maintainer\'s sim check, 2026-12-07)', () => {
    it('by the knob: the saved last VOR is asked for before any waypoint page shows, and VOR 1 shows it in its first tick', async () => {
        const {unit, props, gate} = await gatedPoweredUnit();
        unit.panel.power();
        unit.panel.power();
        await flush(unit);
        expect(unit.core.pageManager.getCurrentPage()).toBeInstanceOf(PowerOnPage);
        expect(gate.descriptions()).toContain('get KLO');
        expect(props.memory.vorPage).toEqual(FRESH);

        gate.release('get KLO');
        await flush(unit);
        expect(props.memory.vorPage.facility?.icaoStruct.ident).toBe('KLO');
        await toFrame(unit);
        // The gate stays closed: a load of the page's own would hold the dashes
        await showPage(unit, 'VOR', 1);
        expect(pageRows(unit)[0]).toBe(KLO_ROW);
        expect(unit.errors).toEqual([]);
    });

    it('engine running: the frame waits for the saved last VOR, and VOR 1 shows it in its first tick', async () => {
        const {unit, gate} = await gatedEngineRunningBoot({[LAST_VOR]: icaoV2(testFacility('KLO', 'V'))});
        await unit.ticks(4);
        expect(gate.descriptions()).toContain('get KLO');
        expect(unit.screen.text()).toEqual(POWER_ON_ROWS);
        expect(frameShows(unit)).toBe(false);

        gate.release('get KLO');
        await unit.ticks();
        expect(frameShows(unit)).toBe(true);
        expect(unit.screen.text()[3].startsWith('NAV 1 |')).toBe(true);
        await showPage(unit, 'VOR', 1);
        expect(pageRows(unit)[0]).toBe(KLO_ROW);
        expect(unit.errors).toEqual([]);
    });

    it('engine running: the frame does not wait for the list\'s first entry of a type with nothing saved (a call of the builder)', async () => {
        const {unit, gate, props} = await gatedEngineRunningBoot({});
        await unit.ticks();
        expect(frameShows(unit)).toBe(true);
        expect(props()!.memory.vorPage).toEqual(FRESH);
        // The first entry loads in the background once the list has answered
        await gate.drain(() => flush(unit));
        expect(props()!.memory.vorPage.facility?.icaoStruct.ident).toBe('BAE');
        expect(unit.errors).toEqual([]);
    });

    it('engine running: a saved waypoint that hangs holds the frame no longer than LAST_WAYPOINTS_WAIT_MS (a call of the builder)', async () => {
        const {unit, gate, props} = await gatedEngineRunningBoot({[LAST_VOR]: icaoV2(testFacility('KLO', 'V'))});
        await unit.advance(LAST_WAYPOINTS_WAIT_MS - 1);
        expect(unit.screen.text()).toEqual(POWER_ON_ROWS);
        await unit.advance(1);
        await unit.ticks();
        expect(frameShows(unit)).toBe(true);
        expect(unit.screen.text()[3].startsWith('NAV 1 |')).toBe(true);
        expect(mainPage(unit).getOverlayPage()).toBeNull();
        expect(props()!.memory.vorPage).toEqual(FRESH);
        // A hang here fails nothing
        expect(unit.errors).toEqual([]);
        // The answer that comes later still fills the type, which nothing has changed
        gate.release('get KLO');
        await flush(unit);
        expect(props()!.memory.vorPage.facility?.icaoStruct.ident).toBe('KLO');
    });

    it('a type with nothing saved takes the list\'s first entry, before any page of it shows', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        unit.panel.power();
        unit.panel.power();
        await toFrame(unit);
        expect(props.memory.vorPage.facility?.icaoStruct.ident).toBe('BAE');
        expect(props.memory.vorPage.nearest).toBe(false);
        expect(unit.storage()[LAST_VOR]).toBe(icaoV2(testFacility('BAE', 'V')));
    });

    it('a saved VOR that is no VOR of the data base gives way to the first entry of the list (#489)', async () => {
        //The TACAN TAC loads as a facility of the VOR type, but the VOR pages never show it
        const tacan = testDatabase().find(f => f.icaoStruct.ident === 'TAC')!;
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        props.userSettings.getSetting('lastVor').set(icaoV2(tacan));
        unit.panel.power();
        unit.panel.power();
        await toFrame(unit);
        expect(props.memory.vorPage.facility?.icaoStruct.ident).toBe('BAE');
    });

    it('syncs the scan to the waypoint it loads, so that a scan from it steps to its neighbor in a long list', async () => {
        //More intersections than the scan list's window holds: the waypoint lies far outside the window at the list's
        //start
        const many = Array.from({length: 1500}, (_, i) => intersection(`Q${String(i).padStart(4, '0')}`, 10 + i / 1000, 10));
        const facilities = [...testDatabase(), ...many];
        const {unit, props} = await poweredUnit({facilities});
        props.userSettings.getSetting('lastInt').set(icaoV2(many[1200]));
        unit.panel.power();
        unit.panel.power();
        await toFrame(unit);
        await showPage(unit, 'INT', 1);
        expect(pageRows(unit)[0].substring(1, 6)).toBe('Q1200');
        unit.panel.pullScan();
        unit.panel.inner(1);
        await unit.ticks(4);
        unit.panel.pushScan();
        expect(pageRows(unit)[0].substring(1, 6)).toBe('Q1201');
        expect(unit.errors).toEqual([]);
    });

    it('syncs the scan to the waypoint shown once the list has answered, also one the pilot chose before', async () => {
        //More intersections than the scan list's window holds; Q3000 lies far from both the list's start and Q1000
        const many = Array.from({length: 3500}, (_, i) => intersection(`Q${String(i).padStart(4, '0')}`, 10 + i / 1000, 10));
        const gate = new GatedFacilityClient(new MemoryFacilityClient([...testDatabase(), ...many]));
        const {unit, props} = await poweredUnit({facilityClient: gate.asClient()});
        await gate.drain(() => flush(unit));
        props.userSettings.getSetting('lastInt').set(icaoV2(many[1000]));
        gate.close();
        unit.panel.power();
        unit.panel.power();
        await flush(unit);
        gate.release('get Q1000');
        await toFrame(unit);
        await showPage(unit, 'INT', 1);
        expect(pageRows(unit)[0].substring(1, 6)).toBe('Q1000');
        // Before the list has answered, the pilot turns the second cell from 1 to 3
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.inner(2);
        await flush(unit);
        await releaseOnly(unit, gate, call => call.description.startsWith('search Q') || call.description.startsWith('get Q3'));
        await unit.ticks();
        expect(pageRows(unit)[0].substring(1, 6)).toBe('Q3000');
        unit.panel.crsr();
        await gate.drain(() => flush(unit));
        unit.panel.pullScan();
        unit.panel.inner(1);
        await gate.drain(() => flush(unit));
        await unit.ticks(4);
        unit.panel.pushScan();
        expect(pageRows(unit)[0].substring(1, 6)).toBe('Q3001');
        expect(unit.errors).toEqual([]);
    });

    it('a load of an earlier power-on that fails late does not clear the waypoint the current one restored', async () => {
        const {unit, props, gate} = await gatedPoweredUnit();
        unit.panel.power();
        unit.panel.power();
        await flush(unit);
        unit.panel.power();
        unit.panel.power();
        await flush(unit);
        expect(gate.descriptions().filter(d => d === 'get KLO')).toHaveLength(2);
        const [older, current] = gate.pending().filter(call => call.description === 'get KLO');
        current.release();
        await flush(unit);
        expect(props.memory.vorPage.facility?.icaoStruct.ident).toBe('KLO');
        older.fail();
        await flush(unit);
        expect(props.userSettings.getSetting('lastVor').get()).toBe(icaoV2(testFacility('KLO', 'V')));
    });

    it('does not overwrite a state the pilot changed before the answer', async () => {
        const {unit, props, gate} = await gatedPoweredUnit();
        unit.panel.power();
        unit.panel.power();
        await releaseAllBut(unit, gate, 'get KLO');
        await toFrame(unit);
        await showPage(unit, 'VOR', 1);
        await releaseAllBut(unit, gate, 'get KLO');
        unit.panel.crsr();
        unit.panel.inner(1); //A: no VOR
        await releaseAllBut(unit, gate, 'get KLO');
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' A       ---.-- ');
        expect(props.memory.vorPage.ident).toBe('A');

        // The oldest load of KLO is the power-on's; the page's own, started once the list had answered, comes after it
        gate.release('get KLO');
        await flush(unit);
        expect(props.memory.vorPage.facility).toBeNull();
        expect(props.memory.vorPage.ident).toBe('A');
        await gate.drain(() => flush(unit));
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe(' A       ---.-- ');
        expect(unit.errors).toEqual([]);
    });

    it('drops an answer that comes after a power-off', async () => {
        const {unit, props, gate} = await gatedPoweredUnit();
        unit.panel.power();
        unit.panel.power();
        await flush(unit);
        expect(gate.descriptions()).toContain('get KLO');
        unit.panel.power();
        gate.release('get KLO');
        await flush(unit);
        expect(props.memory.vorPage).toEqual(FRESH);
        expect(unit.storage()[LAST_VOR]).toBe(icaoV2(testFacility('KLO', 'V')));
    });
});
