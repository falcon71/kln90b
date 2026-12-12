import {afterEach, describe, expect, it, vi} from 'vitest';
import {FacilityType, ICAO} from '@microsoft/msfs-sdk';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {HANG_TIME_MS} from '@klncore/services/PendingCalls';
import {bootUnit, BootOptions, HeadlessUnit} from '../harness/boot';
import {GatedFacilityClient, icaoV2} from '../harness/GatedFacilityClient';
import {testDatabase} from '../harness/navdata';
import {HOME, mainPage, START_UP_MS} from '../harness/pages';
import {PropsReadyEvent} from '../../src/KLN89BCore';
import {PageProps} from '../../src/pages/Page';
import {PowerOnPage} from '../../src/pages/PowerOnPage';
import {SelfTestPage} from '../../src/pages/startup/SelfTestPage';
import {POWER_ON_ROWS} from '../../src/pages/StartupTiming';
import {InitializationPage} from '../../src/pages/startup/InitializationPage';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {DEFAULT_LVARS} from '../../src/LVars';
import {CALC_TICK} from '../harness/nearest';

// The boot waits for the last active waypoint under the Power-On page, and a boot that hangs fails the self test (spec of
// session 8b, section 7.6)

afterEach(() => {
    vi.restoreAllMocks();
});

const KLO = testDatabase().find(f => f.icaoStruct.ident === 'KLO' && ICAO.getFacilityTypeFromValue(f.icaoStruct) === FacilityType.VOR)!;
const ACTIVE_WAYPOINT_KEY = 'KLN89.TEST.profile_1.activeWaypoint';
const LAST_VOR_KEY = 'KLN89.TEST.profile_1.lastVor';
const HANG_MESSAGE = ['Data base Error:Publ', 'Data Not Usable', 'Service Required'];

interface GatedBoot {
    unit: HeadlessUnit;
    gate: GatedFacilityClient;
    /** The props, once the boot has published them */
    props: () => PageProps | undefined;
}

/**
 * Boots a unit whose facility calls the test releases, closed from the start, with the KLN VOR KLO stored as the last
 * active waypoint, and returns at once, while the boot waits for that waypoint
 */
async function gatedBoot(options: BootOptions): Promise<GatedBoot> {
    const gate = new GatedFacilityClient(new MemoryFacilityClient(testDatabase()));
    gate.close();
    let props: PageProps | undefined;
    const unit = await bootUnit({
        position: HOME,
        almanac: true,
        storage: {[ACTIVE_WAYPOINT_KEY]: icaoV2(KLO)},
        ...options,
        facilityClient: gate.asClient(),
        waitForBoot: false,
        beforeInit: core => core.bus.getSubscriber<PropsReadyEvent>().on('propsReady').handle(p => props = p),
    });
    return {unit, gate, props: () => props};
}

function messages(props: PageProps): string[][] {
    return props.messageHandler.getMessages().map(m => m.message);
}

/** Whether the frame shows: the divider in cell 6 of every row */
function frameShows(unit: HeadlessUnit): boolean {
    return unit.screen.text().every(row => row[6] === '|');
}

describe('the boot waits for the last active waypoint (spec of session 8b, section 7.6)', () => {
    it('engine running: the Power-On page shows until the last active waypoint has answered', async () => {
        const {unit, gate, props} = await gatedBoot({engineRunning: true});
        const bootedAt = Date.now();
        await unit.ticks();
        expect(gate.descriptions()).toContain('get KLO');
        expect(unit.core.pageManager.getCurrentPage()).toBeInstanceOf(PowerOnPage);
        expect(unit.screen.text()).toEqual(POWER_ON_ROWS);
        expect(frameShows(unit)).toBe(false);
        expect(props()).toBeUndefined();
        // Never the dark screen, the animation or the logo of a power-on by the knob, and no time of its own: the same
        // text inside the animation (3 s, 8 s), the logo (15 s) and past the start-up's end (30 s), measured from the boot
        for (const at of [3000, 8000, 15000, 30000]) {
            await unit.advance(at - Date.now() + bootedAt);
            expect(unit.screen.text(), `${at} ms`).toEqual(POWER_ON_ROWS);
            expect(unit.screen.mask().join(''), `${at} ms`).not.toContain('I');
        }

        gate.release('get KLO');
        await unit.ticks();
        expect(frameShows(unit)).toBe(true);
        expect(unit.screen.text()[3].startsWith('NAV 1 |')).toBe(true);
        expect(mainPage(unit).getOverlayPage()).toBeNull();
        expect(props()!.memory.nav.startPageWaypoint?.icaoStruct.ident).toBe('KLO');
        expect(unit.errors).toEqual([]);
    });

    it('engine running: the Power-On page flashes its row 1 while it waits (a call of the design)', async () => {
        const {unit} = await gatedBoot({engineRunning: true});
        const masks: string[] = [];
        for (let tick = 0; tick < 4; tick++) {
            await unit.ticks();
            masks.push(unit.screen.mask()[1]);
        }
        expect(masks.sort()).toEqual(['.'.repeat(23), '.'.repeat(23), '.'.repeat(23), 'B'.repeat(23)].sort());
    });

    it('by the knob before the boot is done: the Power-On page holds after its time, then Self Test', async () => {
        const {unit, gate} = await gatedBoot({engineRunning: false});
        await unit.advance(10);
        unit.panel.power();
        await unit.advance(START_UP_MS + 5000);
        expect(unit.screen.text()).toEqual(POWER_ON_ROWS);
        expect(unit.core.pageManager.getMainPage()).toBeNull();

        gate.release('get KLO');
        await unit.ticks();
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
        expect(unit.screen.text()[3]).toBe('ANNUN ON     Pass  Ok? ');
        expect(unit.errors).toEqual([]);
    });

    it('by the knob: a boot done before the Power-On page\'s time is up shows the Self Test page on its time', async () => {
        const {unit, gate} = await gatedBoot({engineRunning: false});
        await unit.advance(10);
        unit.panel.power();
        await unit.advance(5000);
        gate.release('get KLO');
        await unit.advance(START_UP_MS - 5000 - 1);
        expect(unit.core.pageManager.getMainPage()).toBeNull();
        await unit.advance(1);
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
    });

    it('on, off and on again before the boot is done: the second start-up runs its own time, then Self Test', async () => {
        const {unit, gate} = await gatedBoot({engineRunning: false});
        await unit.advance(10);
        unit.panel.power();
        await unit.advance(5000);
        unit.panel.power();
        await unit.advance(1000);
        unit.panel.power();
        gate.release('get KLO');
        await unit.advance(START_UP_MS - 1);
        expect(unit.core.pageManager.getMainPage()).toBeNull();
        await unit.advance(1);
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
        expect(unit.screen.text()[3]).toBe('ANNUN ON     Pass  Ok? ');
        expect(unit.errors).toEqual([]);
    });

    it('a power-off before the boot is done: the boot\'s end shows nothing', async () => {
        const {unit, gate} = await gatedBoot({engineRunning: false});
        await unit.advance(10);
        unit.panel.power();
        await unit.advance(1000);
        unit.panel.power();
        gate.release('get KLO');
        await unit.advance(START_UP_MS);
        expect(unit.core.pageManager.getMainPage()).toBeNull();
        expect(unit.screen.text()).toEqual(Array(4).fill(' '.repeat(23)));
    });

    it('a missing last active waypoint posts WPT xxxxx Deleted', async () => {
        const missing = ICAO.valueToStringV2(ICAO.value('V', 'LS', '', 'ZZZ'));
        let props: PageProps | undefined;
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        await bootUnit({
            storage: {[ACTIVE_WAYPOINT_KEY]: missing},
            facilities: testDatabase(),
            beforeInit: core => core.bus.getSubscriber<PropsReadyEvent>().on('propsReady').handle(p => props = p),
        });
        expect(messages(props!)).toEqual([['WPT   ZZZ Deleted']]);
        expect(props!.memory.nav.startPageWaypoint).toBeNull();
    });
});

describe('a boot that hangs fails the self test (spec of session 8b, section 7.6)', () => {
    it('engine running: the error, Fail on the Self Test page, the message, and the start-up pages to NAV 1', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {unit, gate, props} = await gatedBoot({engineRunning: true});
        await unit.advance(HANG_TIME_MS - 1);
        expect(unit.errors).toEqual([]);
        expect(unit.screen.text()).toEqual(POWER_ON_ROWS);
        await unit.advance(1);
        expect(unit.errors).toHaveLength(1);
        expect(unit.errors[0].message.startsWith('Start-up self-test failed')).toBe(true);
        await unit.ticks();
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
        expect(unit.screen.text()[3].substring(13, 17)).toBe('Fail');
        expect(unit.screen.text()[3]).toBe('ANNUN ON     Fail  Ok? ');
        expect(messages(props()!)).toEqual([HANG_MESSAGE]);

        for (let page = 0; page < 3; page++) {
            unit.panel.ent();
            await unit.ticks();
        }
        expect(frameShows(unit)).toBe(true);
        expect(unit.screen.text()[3].startsWith('NAV 1 |')).toBe(true);
        expect(props()!.memory.nav.activeWaypoint.getActiveWpt()).toBeNull();
        const screen = unit.screen.text();

        // A call that answers later changes nothing
        gate.release('get KLO');
        await unit.ticks();
        expect(unit.screen.text()).toEqual(screen);
        expect(props()!.memory.nav.startPageWaypoint).toBeNull();
        expect(messages(props()!)).toEqual([HANG_MESSAGE]);
        expect(unit.errors).toHaveLength(1);
    });

    it('engine running with a saved last waypoint: the Self Test page shows Fail at the hang, without a second wait (a call of the builder)', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {unit} = await gatedBoot({engineRunning: true, storage: {[ACTIVE_WAYPOINT_KEY]: icaoV2(KLO), [LAST_VOR_KEY]: icaoV2(KLO)}});
        await unit.advance(HANG_TIME_MS);
        await unit.ticks();
        expect(unit.errors).toHaveLength(1);
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
        expect(unit.screen.text()[3]).toBe('ANNUN ON     Fail  Ok? ');
    });

    it('by the knob: the Self Test page shows Fail', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {unit, props} = await gatedBoot({engineRunning: false});
        await unit.advance(10);
        unit.panel.power();
        await unit.advance(HANG_TIME_MS);
        await unit.ticks();
        expect(unit.errors).toHaveLength(1);
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
        expect(unit.screen.text()[3]).toBe('ANNUN ON     Fail  Ok? ');
        expect(messages(props()!)).toEqual([HANG_MESSAGE]);
    });

    it('a hang with the unit off fails the self test of the next power-on', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {unit, props} = await gatedBoot({engineRunning: false});
        await unit.advance(HANG_TIME_MS + 1000);
        expect(unit.errors).toHaveLength(1);
        unit.panel.power();
        await unit.advance(START_UP_MS);
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
        expect(unit.screen.text()[3]).toBe('ANNUN ON     Fail  Ok? ');
        expect(messages(props()!)).toEqual([HANG_MESSAGE]);
    });

    it('a power-on and off before the hang: the next power-on after it fails its self test', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {unit, props} = await gatedBoot({engineRunning: false});
        await unit.advance(10);
        unit.panel.power();
        await unit.advance(5000);
        unit.panel.power();
        await unit.advance(HANG_TIME_MS);
        expect(unit.errors).toHaveLength(1);
        expect(unit.core.pageManager.getMainPage()).toBeNull();
        unit.panel.power();
        await unit.advance(START_UP_MS);
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
        expect(unit.screen.text()[3]).toBe('ANNUN ON     Fail  Ok? ');
        expect(messages(props()!)).toEqual([HANG_MESSAGE]);
    });

    it('a later power cycle passes the self test again (a call of the design: the hang fails the power-on it holds up)', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {unit, props} = await gatedBoot({engineRunning: false});
        await unit.advance(10);
        unit.panel.power();
        await unit.advance(HANG_TIME_MS);
        unit.panel.power();
        unit.panel.power();
        await unit.advance(START_UP_MS);
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
        expect(unit.screen.text()[3]).toBe('ANNUN ON     Pass  Ok? ');
        // The power-off cleared the message of the failed power-on (spec of session 8b, section 7.1)
        expect(messages(props()!)).toEqual([]);
    });

    it('a missing waypoint that answers after the hang posts no WPT xxxxx Deleted', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {unit, gate, props} = await gatedBoot({engineRunning: true, storage: {[ACTIVE_WAYPOINT_KEY]: ICAO.valueToStringV2(ICAO.value('V', 'LS', '', 'ZZZ'))}});
        await unit.advance(HANG_TIME_MS);
        gate.release('get ZZZ');
        await unit.ticks();
        expect(messages(props()!)).toEqual([HANG_MESSAGE]);
    });
});

/** The last value the unit wrote to a SimVar, as a number; undefined if it never wrote it */
function written(name: string): number | undefined {
    const write = coreSimEnv().sim.lastWrite(name);
    return write === undefined ? undefined : Number(write.value);
}

describe('the self test after a hung boot (spec of session 9, section 6)', () => {
    it('the lamps are lit on Fail too', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {unit, props} = await gatedBoot({engineRunning: false});
        await unit.advance(10);
        unit.panel.power();
        await unit.advance(HANG_TIME_MS);
        await unit.ticks();
        expect(unit.screen.text()[3]).toBe('ANNUN ON     Fail  Ok? ');
        expect(props()!.memory.nav.isSelfTestActive).toBe(true);
        await unit.ticks(2 * CALC_TICK);
        expect(written(DEFAULT_LVARS.MSG_LIGHT)).toBe(1);
        expect(written(DEFAULT_LVARS.WPT_LIGHT)).toBe(1);
        expect(written('GPS APPROACH MODE')).toBe(3);
    });

    it('an engine-running start after a hung boot runs the self test until Ok?', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {unit, props} = await gatedBoot({engineRunning: true});
        await unit.advance(HANG_TIME_MS);
        await unit.ticks();
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
        expect(props()!.memory.nav.isSelfTestActive).toBe(true);
        await unit.ticks(2 * CALC_TICK);
        expect(written('GPS APPROACH MODE')).toBe(3);
        expect(written('GPS WP DISTANCE')! / 1852).toBeCloseTo(34.5, 6);
        expect(written(DEFAULT_LVARS.MSG_LIGHT)).toBe(1);
        expect(written(DEFAULT_LVARS.WPT_LIGHT)).toBe(1);

        unit.panel.ent();
        await unit.ticks();
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(InitializationPage);
        expect(props()!.memory.nav.isSelfTestActive).toBe(false);
        await unit.ticks(2 * CALC_TICK);
        expect(written('GPS APPROACH MODE')).toBe(0);
        expect(written('GPS WP DISTANCE')).toBe(0);
        expect(written(DEFAULT_LVARS.WPT_LIGHT)).toBe(0);
    });
});

describe('the message handler (spec of session 8b, section 7.1)', () => {
    it('drops a read one-time message at the next calculation tick', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {unit, props} = await gatedBoot({engineRunning: true});
        await unit.advance(HANG_TIME_MS);
        await unit.ticks();
        props()!.messageHandler.getMessages()[0].seen = true;
        await unit.advance(1000);
        expect(messages(props()!)).toEqual([]);
    });
});
