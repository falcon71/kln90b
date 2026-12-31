import {afterEach, describe, expect, it, vi} from 'vitest';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {efbRoute, FakeRouteManager} from '@klncore/testing/efb';
import {pointFrom} from '@klncore/testing/navdata/geometry';
import {NavMode} from '@klncore/data/NavState';
import {batteryUnit, BatteryUnit, batteryXml, startedBatteryUnit, untilPrompt} from '../harness/emergencyBattery';
import {BootOptions, bootUnit, HeadlessUnit} from '../harness/boot';
import {flashLooks, HOME, mainPage, START_UP_MS} from '../harness/pages';
import {testDatabase} from '../harness/navdata';
import {destination} from '../harness/geo';
import {clearMessages, directTo, waypointAt} from '../harness/navigation';
import {showPage} from '../harness/waypointPages';
import {idents, setFlightplan, showFpl0} from '../harness/flightplan';
import {approachWorld, setApproach} from '../harness/approaches';
import {NullPage} from '../../src/pages/NullPage';
import {PowerOnPage} from '../../src/pages/PowerOnPage';
import {MessagePage} from '../../src/pages/MessagePage';
import {Fpl0Page} from '../../src/pages/FplPage';
import {Alt1Page, Alt2Page} from '../../src/pages/AltPage';
import {SelfTestPage} from '../../src/pages/startup/SelfTestPage';
import {InitializationPage} from '../../src/pages/startup/InitializationPage';
import {DataBasePage} from '../../src/pages/startup/DataBasePage';

/*
 * The power-off prompt on the screen (#711; the design of 2026-12-31, section 4.3). Source: the KLN 89 trainer, 2026-12-31,
 * whose prompt was started by force: its cells, its count, what answers it and what becomes of the page beneath.
 */

afterEach(() => {
    vi.restoreAllMocks();
});

const prompt = (seconds: string) => [
    '*  Turning Power Off  *',
    `*    in ${seconds} Seconds    *`,
    '* Press Any Button to *',
    '*      Remain On      *',
];

/**
 * A unit that runs on the battery at a low bus voltage, which prompts nothing, with its message read: so the screen before
 * and after a prompt is the same, the message light included
 */
async function lowBusUnit(options: BootOptions = {}): Promise<BatteryUnit> {
    const booted = await batteryUnit({volts: 9, ...options});
    await booted.unit.advance(1100);
    booted.unit.panel.msg();
    await booted.unit.ticks();
    booted.unit.panel.msg();
    await booted.unit.ticks();
    expect(booted.props.messageHandler.hasUnreadMessages()).toBe(false);
    return booted;
}

/** The bus is lost, and the prompt shows with 30 */
async function loseBus({unit, set}: BatteryUnit): Promise<void> {
    set({volts: 0});
    await untilPrompt(unit, 30);
    await unit.ticks();
    expect(unit.screen.text()).toEqual(prompt('30'));
}

/** The bus is back at its low voltage, which ends the prompt */
async function returnBus({unit, set}: BatteryUnit): Promise<void> {
    set({volts: 9});
    await unit.advance(1250);
}

const BUTTONS: readonly [string, (unit: HeadlessUnit) => void][] = [
    ['MSG', unit => unit.panel.msg()],
    ['ALT', unit => unit.panel.alt()],
    ['NRST', unit => unit.panel.nrst()],
    ['D->', unit => unit.panel.directTo()],
    ['CLR', unit => unit.panel.clr()],
    ['ENT', unit => unit.panel.ent()],
    ['CRSR', unit => unit.panel.crsr()],
    ['the outer knob right', unit => unit.panel.outer(1)],
    ['the outer knob left', unit => unit.panel.outer(-1)],
    ['the inner knob right', unit => unit.panel.inner(1)],
    ['the inner knob left', unit => unit.panel.inner(-1)],
    ['the inner knob pulled', unit => unit.panel.pullScan()],
];

describe('the prompt', () => {
    it('shows over the frame and counts, without a page bar', async () => {
        const booted = await lowBusUnit();
        await loseBus(booted);
        const {unit} = booted;
        expect(unit.screen.pageBarColumn()).toBeNull();
        await unit.advance(1000);
        expect(unit.screen.text()).toEqual(prompt('29'));
        await untilPrompt(unit, 9);
        await unit.ticks();
        expect(unit.screen.text()).toEqual(prompt('09'));
        expect(unit.errors).toEqual([]);
    });

    it('nothing on it flashes', async () => {
        const booted = await lowBusUnit();
        await loseBus(booted);
        for (let i = 0; i < 4; i++) {
            expect(booted.unit.screen.mask().join('')).not.toMatch(/[BUu]/);
            await booted.unit.ticks();
        }
    });

    it('goes when the bus is back, and the screen beneath is as it was', async () => {
        const booted = await lowBusUnit();
        const before = await flashLooks(booted.unit);
        await loseBus(booted);
        await returnBus(booted);
        expect(await flashLooks(booted.unit)).toEqual(before);
    });
});

describe('a button or a knob', () => {
    it.each(BUTTONS)('%s ends it, does nothing else, and the unit stays on', async (_name, press) => {
        const booted = await lowBusUnit();
        const {unit, props} = booted;
        await showPage(unit, 'SET', 6);
        const before = await flashLooks(unit);
        await loseBus(booted);
        press(unit);
        expect(props.emergencyBattery.promptSeconds).toBeNull();
        expect(await flashLooks(unit)).toEqual(before);
        expect(mainPage(unit).getOverlayPage()).toBeNull();
        await unit.advance(60_000);
        expect(unit.core.pageManager.getCurrentPage()).not.toBeInstanceOf(NullPage);
        expect(await flashLooks(unit)).toEqual(before);
    });

    it('the inner knob pushed in ends it too', async () => {
        const booted = await lowBusUnit();
        booted.unit.panel.pullScan();
        await booted.unit.ticks();
        await loseBus(booted);
        booted.unit.panel.pushScan();
        expect(booted.props.emergencyBattery.promptSeconds).toBeNull();
        expect(booted.props.hardware.isScanPulled).toBe(false);
    });

    it('the scan with the pulled knob ends it and scans nothing', async () => {
        const booted = await lowBusUnit({facilities: testDatabase()});
        const {unit} = booted;
        await showPage(unit, 'VOR', 1);
        unit.panel.pullScan();
        await unit.ticks();
        const before = await flashLooks(unit);
        await loseBus(booted);
        unit.panel.inner(1);
        expect(booted.props.emergencyBattery.promptSeconds).toBeNull();
        expect(await flashLooks(unit)).toEqual(before);
    });

    it('OBS ends it and switches the mode, the cursor on the course as without the prompt', async () => {
        const obsScreen = async (withPrompt: boolean) => {
            const booted = await lowBusUnit({panelXml: batteryXml('<ObsSource>0</ObsSource>')});
            directTo(booted.props, HOME, waypointAt('KDBQ', pointFrom(HOME, 40, 30)));
            await booted.unit.ticks(8);
            if (withPrompt) {
                await loseBus(booted);
            }
            booted.unit.panel.obs();
            expect(booted.props.emergencyBattery.promptSeconds).toBeNull();
            expect(booted.props.modeController.isObsModeActive()).toBe(true);
            return flashLooks(booted.unit);
        };
        expect(await obsScreen(true)).toEqual(await obsScreen(false));
    });

    it('the pull reaches NAV 4, which follows the position of the knob', async () => {
        const nav4 = async (withPrompt: boolean) => {
            const booted = await lowBusUnit({facilities: testDatabase()});
            const {unit, props} = booted;
            setFlightplan(props, 0, [waypointAt('LA', pointFrom(HOME, 10, 10)), waypointAt('LB', pointFrom(HOME, 60, 20))]);
            await unit.ticks(8);
            await showPage(unit, 'NAV', 4);
            await unit.ticks(4);
            if (withPrompt) {
                await loseBus(booted);
            }
            unit.panel.pullScan();
            await unit.ticks(4);
            return unit.screen.mapText();
        };
        const pulled = await nav4(false);
        expect(pulled[3].substring(17).trim()).not.toBe('');
        expect(await nav4(true)).toEqual(pulled);
    });

    it('the GPS APR switch is no button: it arms the approach and leaves the prompt', async () => {
        const world = approachWorld();
        //Beyond 30 NM of the airport nothing arms by itself (ApproachModes.test.ts)
        const booted = await lowBusUnit({facilities: [...testDatabase(), ...world.facilities], position: destination(world.kugn, 180, 40)});
        const {unit, props} = booted;
        setFlightplan(props, 0, [world.bae, world.kugn]);
        await setApproach(props, world.kugn, 'NDB 23', 'UG', 1);
        await unit.ticks(4);
        await loseBus(booted);
        expect(props.memory.nav.navmode).toBe(NavMode.ENR_LEG);
        unit.panel.apprArm();
        await unit.ticks();
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
        expect(props.emergencyBattery.promptSeconds).not.toBeNull();
    });

    it('ends keyboard mode, and its H event neither starts it nor answers', async () => {
        const booted = await lowBusUnit({facilities: testDatabase()});
        const {unit, props} = booted;
        await showPage(unit, 'APT', 1);
        unit.panel.keyboard();
        await unit.ticks();
        expect(unit.core.pageManager.isKeyboardActive()).toBe(true);
        await loseBus(booted);
        await unit.ticks();
        expect(unit.core.pageManager.isKeyboardActive()).toBe(false);
        unit.panel.keyboard();
        await unit.ticks();
        expect(unit.core.pageManager.isKeyboardActive()).toBe(false);
        expect(props.emergencyBattery.promptSeconds).not.toBeNull();
    });
});

describe('what is no button of the unit', () => {
    // An aircraft sends the unit the H events of its other instruments too
    it.each(['AS1000_PFD_SOFTKEYS_1', 'KLN90B_Brt_Inc', 'KLN90B_LeftCursor_Toggle'])('the event %s neither ends the prompt nor stops its count', async event => {
        const booted = await lowBusUnit();
        await loseBus(booted);
        booted.unit.panel.send(event);
        await booted.unit.advance(1000);
        expect(booted.unit.screen.text()).toEqual(prompt('29'));
        expect(booted.unit.errors).toEqual([]);
    });
});

describe('an open entry beneath', () => {
    const ENDS: readonly [string, (booted: BatteryUnit) => Promise<void>][] = [
        ['a button', async booted => booted.unit.panel.clr()],
        ['the bus', returnBus],
    ];

    // The trainer keeps an open waypoint entry but leaves it blank until the next click; not copied (a call of the design)
    it.each(ENDS)('on APT 1 is as it was and goes on, ended by %s', async (_name, end) => {
        const entry = async (withPrompt: boolean) => {
            const booted = await lowBusUnit({facilities: testDatabase()});
            const {unit} = booted;
            await showPage(unit, 'APT', 1);
            unit.panel.crsr();
            unit.panel.inner(3);
            await unit.ticks();
            unit.panel.outer(1);
            unit.panel.inner(2);
            await unit.ticks(4);
            if (withPrompt) {
                await loseBus(booted);
                await end(booted);
            }
            const looks = await flashLooks(unit);
            unit.panel.inner(1);
            await unit.ticks(2);
            return {looks, next: unit.screen.text()};
        };
        const control = await entry(false);
        expect(control.looks.lit.join('')).toMatch(/[RU]/);
        expect(await entry(true)).toEqual(control);
    });

    it.each(ENDS)('on FPL 0 is as it was and goes on, ended by %s', async (_name, end) => {
        const entry = async (withPrompt: boolean) => {
            const booted = await lowBusUnit({facilities: testDatabase()});
            const {unit, props} = booted;
            setFlightplan(props, 0, [waypointAt('LA', pointFrom(HOME, 10, 10)), waypointAt('LB', pointFrom(HOME, 60, 20))]);
            await showFpl0(unit);
            unit.panel.crsr();
            unit.panel.outer(2);
            unit.panel.inner(3);
            await unit.ticks(4);
            if (withPrompt) {
                await loseBus(booted);
                await end(booted);
            }
            const looks = await flashLooks(unit);
            unit.panel.inner(1);
            await unit.ticks(2);
            return {looks, next: unit.screen.text()};
        };
        const control = await entry(false);
        expect(await entry(true)).toEqual(control);
        expect(control.next).not.toEqual(control.looks.text);
    });
});

describe('over the full-screen pages', () => {
    it('over the message page MSG only ends it', async () => {
        const booted = await lowBusUnit();
        const {unit} = booted;
        unit.panel.msg();
        await unit.ticks();
        const before = await flashLooks(unit);
        expect(before.text[0]).toBe('*Using Emergency       ');
        await loseBus(booted);
        unit.panel.msg();
        expect(await flashLooks(unit)).toEqual(before);
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(MessagePage);
    });

    // A call: OBS acts over the message page as without the prompt, which closes the page (the trainer, 2026-12-08)
    it('over the message page OBS ends it and does what it does there', async () => {
        const booted = await lowBusUnit();
        const {unit, props} = booted;
        directTo(props, HOME, waypointAt('KDBQ', pointFrom(HOME, 40, 30)));
        await unit.ticks(8);
        unit.panel.msg();
        await unit.ticks();
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(MessagePage);
        await loseBus(booted);
        unit.panel.obs();
        expect(props.emergencyBattery.promptSeconds).toBeNull();
        expect(props.modeController.isObsModeActive()).toBe(true);
        expect(mainPage(unit).getOverlayPage()).toBeNull();
    });

    it('over the start-up pages ENT only ends it, and OBS switches no mode', async () => {
        const booted = await startedBatteryUnit({volts: 9});
        const {unit, props} = booted;
        for (const type of [SelfTestPage, InitializationPage, DataBasePage]) {
            await unit.advance(1100);
            const page = mainPage(unit).getOverlayPage();
            expect(page).toBeInstanceOf(type);
            const before = await flashLooks(unit);
            await loseBus(booted);
            unit.panel.ent();
            expect(await flashLooks(unit)).toEqual(before);
            expect(mainPage(unit).getOverlayPage()).toBe(page);

            await returnBus(booted);
            await loseBus(booted);
            unit.panel.obs();
            expect(props.emergencyBattery.promptSeconds).toBeNull();
            expect(props.modeController.isObsModeActive()).toBe(false);
            expect(await flashLooks(unit)).toEqual(before);

            await returnBus(booted);
            unit.panel.ent();
            await unit.ticks();
        }
        expect(mainPage(unit).getOverlayPage()).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it('waits for the first start-up page: the Power-On page shows none, and it begins at 30', async () => {
        const unit = await bootUnit({
            panelXml: batteryXml(), position: HOME, almanac: true,
            beforeInit: () => coreSimEnv().sim.set('L:TEST_BATTERY', 'bool', 1),
        });
        unit.panel.power();
        await unit.advance(START_UP_MS - 100);
        expect(unit.core.pageManager.getCurrentPage()).toBeInstanceOf(PowerOnPage);
        expect(unit.props().emergencyBattery.promptSeconds).toBeNull();
        await unit.advance(100);
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
        await unit.advance(1250);
        expect(unit.screen.text()).toEqual(prompt('30'));
    });
});

describe('what goes on under it', () => {
    // Review Focus of the plan
    it('an EFB route loads into FPL 0, the prompt stays, and FPL 0 shows after the answer', async () => {
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        const manager = new FakeRouteManager();
        const booted = await lowBusUnit({facilities: testDatabase(), routeManager: manager});
        const {unit, props} = booted;
        clearMessages(props);
        await loseBus(booted);
        const zzsh = testDatabase().find(f => f.icaoStruct.ident === 'ZZSH')!;
        manager.sync(efbRoute({enroute: [zzsh]}));
        await unit.ticks(2);
        expect(idents(props, 0)).toEqual(['ZZSH']);
        expect(unit.screen.text()[0]).toBe(prompt('30')[0]);
        unit.panel.clr();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Fpl0Page);
        expect(unit.screen.text()[3].substring(0, 5)).toBe('FPL 0');
    });

    // 4-19 step 7: no alert while ALT 2 shows; a page that covers ALT 2 is not "ALT 2 shows" (VnavAlert)
    it('VNAV\'s alert is posted while it covers ALT 2', async () => {
        const booted = await lowBusUnit({
            storage: {'KLN89.TEST.profile_1.vnavGroundspeed': 120},
        });
        const {unit, props} = booted;
        directTo(props, HOME, waypointAt('KDBQ', pointFrom(HOME, 0, 30.5666667)));
        coreSimEnv().sim.set('INDICATED ALTITUDE:1', 'feet', 8000);
        coreSimEnv().sim.set('PRESSURE ALTITUDE', 'feet', 8000);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
        props.memory.vnav.selectedAltitude = 2000;
        props.memory.vnav.offsetNm = 0;
        await unit.advance(1000);
        unit.panel.alt();
        unit.panel.alt();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Alt2Page);
        props.vnav.setVerticalSpeed(1000);
        await loseBus(booted);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 800);
        await unit.advance(1100);
        expect(props.memory.vnav.alertDone).toBe(true);
        expect(props.messageHandler.getMessages().map(m => m.message.join('/'))).toContain('Vnv Alert');
    });

    // KLN 89 5-10, B-5: the message leaves once the pilot sees the ALT page, which the prompt covers (a call)
    it('Press ALT To Set Baro stays listed while it covers ALT 1, and leaves after the answer', async () => {
        const SET_BARO = 'Press ALT To Set Baro';
        const texts = () => booted.props.messageHandler.getMessages().map(m => m.message.join('/'));
        const world = approachWorld();
        const booted = await lowBusUnit({facilities: [...testDatabase(), ...world.facilities], position: destination(world.kugn, 180, 40)});
        const {unit, props} = booted;
        setFlightplan(props, 0, [world.bae, world.kugn]);
        await setApproach(props, world.kugn, 'NDB 23', 'UG', 1);
        await unit.ticks(4);
        unit.panel.alt();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Alt1Page);
        await loseBus(booted);
        unit.panel.apprArm();
        await unit.advance(3000);
        expect(texts()).toContain(SET_BARO);
        unit.panel.clr();
        await unit.advance(1100);
        expect(texts()).not.toContain(SET_BARO);
    });

    it('a power-off by the knob removes it', async () => {
        const booted = await lowBusUnit();
        await loseBus(booted);
        booted.unit.panel.power();
        expect(booted.unit.screen.text()).toEqual(Array(4).fill(' '.repeat(23)));
        expect(booted.unit.errors).toEqual([]);
    });
});
