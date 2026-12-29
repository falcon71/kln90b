import {afterEach, describe, expect, it, vi} from 'vitest';
import {bootUnit, HeadlessUnit} from '../harness/boot';
import {mainPage, nav1Frame, poweredUnit, startedUnit} from '../harness/pages';
import {PowerOnPage} from '../../src/pages/PowerOnPage';
import {SelfTestPage} from '../../src/pages/startup/SelfTestPage';
import {deviationText} from '../../src/controls/displays/DeviationIndicator';
import {FROM} from '@klncore/data/NavState';
import {EVT_CLR, EVT_CURSOR, EVT_DCT, EVT_ENT, EVT_INNER_RIGHT, EVT_MSG, EVT_OUTER_RIGHT} from '../../src/HEvents';

afterEach(() => {
    vi.restoreAllMocks();
});

// The start-up after a power-on by the knob, on the fake clock: the times of the spec of session 2, section 3

const BLANK_SCREEN = Array(4).fill(' '.repeat(23));
const ALL_NORMAL = Array(4).fill('.'.repeat(23));

/** The times of the animation steps 1 to 15 after the power-on, from the table of the spec (step 15: the logo alone) */
const STEP_STARTS = [2600, 3010, 3420, 3830, 4240, 4650, 5060, 5470, 5880, 6290, 6700, 7110, 7520, 7930, 8340];

/** The row of the mask at each step 1 to 15: the bars in reverse video, the same in all four rows (the trainer's frames) */
const STEP_MASKS = [
    '...........I...........',
    '..........III..........',
    '.........IIIII.........',
    '........III.III........',
    '.......III...III.......',
    '......III.....III......',
    '.....III.......III.....',
    '....III.........III....',
    '...III...........III...',
    '..III.............III..',
    '.III...............III.',
    'III.................III',
    'II...................II',
    'I.....................I',
    '.......................',
];

const LOGO = [
    '                       ',
    '   \uE060\uE061   BENDIX/KING    ',
    '   \uE062\uE063\uE064\uE065\uE066  KLN 89B      ',
    '            GPS        ',
];

const POWER_ON = [
    'KLN 89B   GPS    ORS 02',
    ' Self-Test in Progress ',
    '  \u00A91998 AlliedSignal   ',
    '    Avionics, Inc.     ',
];

/** The Self Test page of a unit without inputs: a pressure altitude of 0 ft at 29.92", -1 ft, which shows as 0; the course unreadable */
const SELF_TEST = [
    `34.5 nm    ${deviationText(-2.5, FROM, 5)} `,
    'Baro:29.92"  Alt    0ft',
    'RMI 130\u00B0     OBS ---\u00B0  ',
    'ANNUN ON     Pass  Ok? ',
];

/** The frame of a powered unit on NAV 1 with nothing active and the aircraft at rest */
const NAV1_FRAME = nav1Frame('   0kt');
/** The same before the receiver's first fix: the groundspeed dashed */
const NAV1_FRAME_NO_FIX = nav1Frame('  --kt');

/** A unit that is off, and a clock in ms since the power-on that the test then gives by the knob */
async function offUnit(): Promise<{ unit: HeadlessUnit, to: (ms: number) => Promise<void> }> {
    const unit = await bootUnit();
    // The receiver's files arrive first, on the timers of the XHR fake, so that no timer of the boot is left. The times
    // of the tests count from here
    await unit.advance(10);
    let now = 0;
    const to = async (ms: number) => {
        await unit.advance(ms - now);
        now = ms;
    };
    return {unit, to};
}

describe('the start-up after a power-on by the knob', () => {
    it('keeps the screen dark until 2599 ms', async () => {
        const {unit, to} = await offUnit();
        unit.panel.power();
        expect(unit.core.pageManager.getCurrentPage()).toBeInstanceOf(PowerOnPage);
        expect(unit.screen.text()).toEqual(BLANK_SCREEN);
        expect(unit.screen.mask()).toEqual(ALL_NORMAL);
        await to(1000);
        expect(unit.screen.text()).toEqual(BLANK_SCREEN);
        await to(2599);
        expect(unit.screen.text()).toEqual(BLANK_SCREEN);
        expect(unit.screen.mask()).toEqual(ALL_NORMAL);
        expect(unit.screen.pageBarColumn()).toBeNull();
    });

    it('covers cell 11 of all four rows at 2600 ms and nothing else', async () => {
        const {unit, to} = await offUnit();
        unit.panel.power();
        await to(2600);
        expect(unit.screen.mask()).toEqual(Array(4).fill('...........I...........'));
        expect(unit.screen.text()).toEqual(BLANK_SCREEN);
    });

    it('shows every step from its time on, and the step before one millisecond earlier, without a page bar', async () => {
        const {unit, to} = await offUnit();
        unit.panel.power();
        for (let step = 1; step <= 15; step++) {
            await to(STEP_STARTS[step - 1] - 1);
            expect(unit.screen.mask(), `before step ${step}`).toEqual(step === 1 ? ALL_NORMAL : Array(4).fill(STEP_MASKS[step - 2]));
            await to(STEP_STARTS[step - 1]);
            expect(unit.screen.mask(), `step ${step}`).toEqual(Array(4).fill(STEP_MASKS[step - 1]));
            expect(unit.screen.pageBarColumn()).toBeNull();
        }
        expect(unit.errors).toEqual([]);
    });

    it('uncovers the logo between the bars: its first letters at step 4, cells 10 to 12 at step 5, all of it at step 14', async () => {
        const {unit, to} = await offUnit();
        unit.panel.power();
        await to(3830);
        expect(unit.screen.text()).toEqual([
            '                       ',
            '           D           ',
            '           L           ',
            '                       ',
        ]);
        await to(4240);
        expect(unit.screen.text()).toEqual([
            '                       ',
            '          NDI          ',
            '          KLN          ',
            '            G          ',
        ]);
        await to(7930);
        expect(unit.screen.text()).toEqual(LOGO);
        expect(unit.screen.mask()).toEqual(Array(4).fill('I.....................I'));
    });

    it('shows the logo alone from 8340 ms to 20439 ms, in the normal font', async () => {
        const {unit, to} = await offUnit();
        unit.panel.power();
        await to(8340);
        expect(unit.screen.text()).toEqual(LOGO);
        expect(unit.screen.mask()).toEqual(ALL_NORMAL);
        await to(20439);
        expect(unit.screen.text()).toEqual(LOGO);
        expect(unit.screen.mask()).toEqual(ALL_NORMAL);
        expect(unit.screen.pageBarColumn()).toBeNull();
    });

    it('shows the Power-On page from 20440 ms, its row 1 dark on one display tick in four', async () => {
        const {unit, to} = await offUnit();
        unit.panel.power();
        await to(20440);
        expect(unit.screen.text()).toEqual(POWER_ON);
        const masks: string[][] = [];
        for (const ms of [20690, 20940, 21190, 21440]) {
            await to(ms);
            expect(unit.screen.text()).toEqual(POWER_ON);
            masks.push(unit.screen.mask());
        }
        expect(masks.map(mask => mask[1]).sort()).toEqual(['.'.repeat(23), '.'.repeat(23), '.'.repeat(23), 'B'.repeat(23)].sort());
        for (const mask of masks) {
            expect([mask[0], mask[2], mask[3]]).toEqual(['.'.repeat(23), '.'.repeat(23), '.'.repeat(23)]);
        }
        await to(24339);
        expect(unit.screen.text()).toEqual(POWER_ON);
        expect(unit.screen.pageBarColumn()).toBeNull();
    });

    it('leaves row 1 of the Power-On page dark when a timer callback on a dark tick does not change the state', async () => {
        // The clock is set back twice, so that the start-up's timer comes while the Power-On page still shows: first
        // at 24340 ms of the fake clock, then once more 20 ms after the dark tick at 25000 ms
        const {unit, to} = await offUnit();
        unit.panel.power();
        await to(24300);
        vi.setSystemTime(Date.now() - 680);
        await to(24340);
        expect(unit.screen.text()).toEqual(POWER_ON);
        await to(25010);
        expect(unit.screen.mask()[1]).toBe('B'.repeat(23));
        vi.setSystemTime(Date.now() - 5);
        await to(25020);
        // The callback came and found the Power-On page still due
        expect(unit.screen.text()).toEqual(POWER_ON);
        expect(unit.screen.mask()[1]).toBe('B'.repeat(23));
        await to(25025);
        expect(unit.screen.text()).toEqual(SELF_TEST);
    });

    it('shows the Self Test page at 24340 ms in the same instant, with the frame hidden', async () => {
        const {unit, to} = await offUnit();
        unit.panel.power();
        await to(24339);
        expect(unit.core.pageManager.getMainPage()).toBeNull();
        await to(24340);
        expect(unit.screen.text()).toEqual(SELF_TEST);
        expect(unit.screen.mask()[3]).toBe('...................UUU.');
        expect(unit.screen.pageBarColumn()).toBeNull();
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
        // The display ticks after it keep the frame hidden
        await unit.ticks(4);
        expect(unit.screen.text()).toEqual(SELF_TEST);
        expect(unit.screen.pageBarColumn()).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it('never shows the frame before the Self Test page: no divider in any millisecond step around the hand-over', async () => {
        const {unit, to} = await offUnit();
        unit.panel.power();
        await to(24300);
        for (let ms = 24301; ms <= 24600; ms++) {
            await to(ms);
            expect(unit.screen.text().map(row => row[6])).not.toContain('|');
        }
        expect(unit.screen.text()).toEqual(SELF_TEST);
    });

    it('shows the frame at NAV 1 after ENT on the Self Test, the Initialization and the Data Base page', async () => {
        const {unit} = await startedUnit({fastGps: false});
        unit.panel.ent();
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe(' 01 JUN 26   1200 UTC  ');
        unit.panel.ent();
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe('INTERNATIONAL Data Base');
        unit.panel.ent();
        await unit.ticks();
        expect(unit.screen.text()).toEqual(NAV1_FRAME_NO_FIX);
        expect(unit.screen.pageBarColumn()).toBe(91);
        expect(unit.errors).toEqual([]);
    });

    it('shows the state of the time elapsed after a stall, skipping steps instead of running behind', async () => {
        // The sim stalls for 1 s during step 1: the clock moves on, and the timer is late
        const {unit, to} = await offUnit();
        unit.panel.power();
        await to(2600);
        expect(unit.screen.mask()).toEqual(Array(4).fill(STEP_MASKS[0]));
        vi.setSystemTime(Date.now() + 1000);
        await unit.advance(410);
        // 4010 ms after the power-on: step 4, steps 2 and 3 never showed
        expect(unit.screen.mask()).toEqual(Array(4).fill(STEP_MASKS[3]));
        await unit.advance(229);
        expect(unit.screen.mask()).toEqual(Array(4).fill(STEP_MASKS[3]));
        await unit.advance(1);
        // 4240 ms: step 5 on its time again
        expect(unit.screen.mask()).toEqual(Array(4).fill(STEP_MASKS[4]));
    });

    it('goes straight to the Self Test page when the clock jumps 30 s at once', async () => {
        const {unit} = await offUnit();
        unit.panel.power();
        await unit.advance(30000);
        expect(unit.screen.text()).toEqual(SELF_TEST);
        expect(unit.errors).toEqual([]);
    });

    it('takes no input: knobs and buttons change nothing and the start-up runs on', async () => {
        const {unit, to} = await offUnit();
        unit.panel.power();
        await to(4240);
        for (const evt of [EVT_CURSOR, EVT_OUTER_RIGHT, EVT_INNER_RIGHT, EVT_CLR, EVT_ENT, EVT_MSG, EVT_DCT]) {
            unit.panel.send(evt);
        }
        await to(4649);
        expect(unit.screen.mask()).toEqual(Array(4).fill(STEP_MASKS[4]));
        await to(24340);
        expect(unit.screen.text()).toEqual(SELF_TEST);
        expect(unit.errors).toEqual([]);
    });

    it('shows an error of the hand-over to the main page on the error page', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {unit, to} = await offUnit();
        const failure = new Error('the main page failed');
        vi.spyOn(unit.core.pageManager, 'startMainPage').mockImplementationOnce(() => {
            throw failure;
        });
        unit.panel.power();
        await to(24340);
        expect(unit.errors).toEqual([failure]);
        expect(consoleError.mock.calls).toEqual([[failure]]);
    });
});

describe('a power-off during the start-up', () => {
    it('darkens the screen and stops the start-up\'s timer, and the next power-on starts from the dark time again', async () => {
        const {unit, to} = await offUnit();
        // The timers of the unit that is off: the core's watcher of the facility calls runs also then
        const timersOff = vi.getTimerCount();
        unit.panel.power();
        await to(5000);
        // The four loops of the tick controller (the fast one since #643) and the start-up's timer
        expect(vi.getTimerCount()).toBe(timersOff + 5);
        unit.panel.power();
        expect(unit.screen.text()).toEqual(BLANK_SCREEN);
        expect(unit.screen.mask()).toEqual(ALL_NORMAL);
        expect(vi.getTimerCount()).toBe(timersOff);
        await to(30000);
        expect(unit.screen.text()).toEqual(BLANK_SCREEN);
        expect(unit.core.pageManager.getMainPage()).toBeNull();

        unit.panel.power();
        await to(32599);
        expect(unit.screen.text()).toEqual(BLANK_SCREEN);
        expect(unit.screen.mask()).toEqual(ALL_NORMAL);
        await to(32600);
        expect(unit.screen.mask()).toEqual(Array(4).fill(STEP_MASKS[0]));
        await to(54340);
        expect(unit.screen.text()).toEqual(SELF_TEST);
        expect(unit.errors).toEqual([]);
    });
});

describe('a start with the engine running', () => {
    it('shows the frame at NAV 1 once the boot is done, without the start-up', async () => {
        const {unit} = await poweredUnit();
        expect(unit.screen.text()).toEqual(NAV1_FRAME);
        expect(mainPage(unit).getOverlayPage()).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it('runs the whole start-up at a later power cycle by the knob', async () => {
        const {unit} = await poweredUnit();
        unit.panel.power();
        unit.panel.power();
        expect(unit.core.pageManager.getCurrentPage()).toBeInstanceOf(PowerOnPage);
        expect(unit.screen.text()).toEqual(BLANK_SCREEN);
        await unit.advance(2600);
        expect(unit.screen.mask()).toEqual(Array(4).fill(STEP_MASKS[0]));
        await unit.advance(21740);
        expect(unit.screen.text()).toEqual(SELF_TEST);
    });
});
