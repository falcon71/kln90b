import {afterEach, describe, expect, it, vi} from 'vitest';
import {HEvent} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {bootUnit} from '../harness/boot';
import {nav1Frame, poweredUnit, START_UP_MS} from '../harness/pages';
import {PowerOnPage} from '../../src/pages/PowerOnPage';
import {LVAR_POWER, LVAR_SCAN} from '../../src/LVars';
import {EVT_INNER_RIGHT, EVT_OUTER_RIGHT, EVT_POWER, EVT_SCAN_RIGHT} from '../../src/HEvents';

afterEach(() => {
    vi.restoreAllMocks();
});

const BLANK = ' '.repeat(23);

/** The frame of a powered unit on NAV 1 with nothing active and the aircraft at rest */
const NAV1_FRAME = nav1Frame('   0kt');
/** The same before the receiver's first fix: the groundspeed dashed */
const NAV1_FRAME_NO_FIX = nav1Frame('  --kt');

/** The dot column of the page bar over NAV on the bezel (docs/font.md) */
const NAV_BAR = 91;

function lvar(name: string): boolean {
    return Boolean(coreSimEnv().sim.get(name, 'bool'));
}

describe('the power knob', () => {
    it('leaves a booted unit off: a dark screen without a bar, and the knob LVar off', async () => {
        const unit = await bootUnit();
        await unit.ticks(4);
        expect(unit.screen.text()).toEqual([BLANK, BLANK, BLANK, BLANK]);
        expect(unit.screen.pageBarColumn()).toBeNull();
        expect(lvar(LVAR_POWER)).toBe(false);
    });

    it('starts the start-up when it is turned on: the screen stays dark, and the frame at NAV 1 follows the start-up pages', async () => {
        // The start-up itself is held in PowerOn.test.ts
        const unit = await bootUnit();
        unit.panel.power();
        expect(unit.screen.text()).toEqual([BLANK, BLANK, BLANK, BLANK]);
        expect(unit.screen.pageBarColumn()).toBeNull();
        expect(lvar(LVAR_POWER)).toBe(true);
        await unit.ticks(4);
        expect(unit.screen.text()).toEqual([BLANK, BLANK, BLANK, BLANK]);
        await unit.advance(START_UP_MS - 1000);
        // One ENT per start-up page: Self Test, Initialization, Data Base
        unit.panel.ent();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(unit.screen.text()).toEqual(NAV1_FRAME_NO_FIX);
        expect(unit.screen.pageBarColumn()).toBe(NAV_BAR);
        expect(unit.errors).toEqual([]);
    });

    it('darkens the screen at once when it is turned off, and stops the display ticks', async () => {
        const unit = await bootUnit();
        unit.panel.power();
        await unit.ticks(2);
        const tick = vi.spyOn(unit.core.pageManager, 'tick');
        unit.panel.power();
        expect(unit.screen.text()).toEqual([BLANK, BLANK, BLANK, BLANK]);
        expect(unit.screen.pageBarColumn()).toBeNull();
        expect(lvar(LVAR_POWER)).toBe(false);
        await unit.ticks(4);
        expect(tick).not.toHaveBeenCalled();
        expect(unit.screen.text()).toEqual([BLANK, BLANK, BLANK, BLANK]);
    });

    it('runs one set of display ticks after off and on again inside one tick (Review Focus 3)', async () => {
        const unit = await bootUnit();
        const tick = vi.spyOn(unit.core.pageManager, 'tick');
        unit.panel.power();
        unit.panel.power();
        unit.panel.power();
        await unit.ticks(4);
        expect(tick).toHaveBeenCalledTimes(4);
        expect(unit.core.pageManager.getCurrentPage()).toBeInstanceOf(PowerOnPage);
        // 1 s into the start-up: the dark screen
        expect(unit.screen.text()).toEqual([BLANK, BLANK, BLANK, BLANK]);
    });
});

describe('input the unit does not take', () => {
    it('ignores an event before init and the knobs while off, without an error (Review Focus 1)', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const unit = await bootUnit({
            beforeInit: core => {
                core.onInteractionEvent([EVT_POWER]);
                core.onInteractionEvent([EVT_OUTER_RIGHT]);
            },
        });
        // The page manager has no page before init and says so on the console; no event reaches the bus
        expect(error.mock.calls).toEqual([
            [`Event ${EVT_POWER} ignored, the page manager is not initialized`],
            [`Event ${EVT_OUTER_RIGHT} ignored, the page manager is not initialized`],
        ]);
        expect(lvar(LVAR_POWER)).toBe(false);

        unit.panel.outer(1);
        unit.panel.inner(-1);
        await unit.ticks(4);
        expect(unit.screen.text()).toEqual([BLANK, BLANK, BLANK, BLANK]);
        expect(unit.screen.pageBarColumn()).toBeNull();
        expect(unit.errors).toEqual([]);
        expect(error).toHaveBeenCalledTimes(2);
    });

    it.each(['KLN90B_Brt_Inc', 'KLN90B_LeftSmallKnob_Left', 'KLN90B_LeftCursor_Toggle', 'KLN90B_LeftKeyboard_Toggle'])(
        'ignores the KLN 90B event %s, which no control of the KLN 89B sends, while powered (Review Focus 2)', async event => {
            const {unit} = await poweredUnit();
            unit.panel.send(event);
            await unit.ticks();
            expect(unit.screen.text()).toEqual(NAV1_FRAME);
            expect(unit.screen.pageBarColumn()).toBe(NAV_BAR);
            expect(unit.errors).toEqual([]);
        });
});

describe('the inner knob pulled out', () => {
    it('writes the scan LVar, and turns the inner knob into the scan events while it is out', async () => {
        const unit = await bootUnit();
        unit.panel.power();
        const events: string[] = [];
        unit.core.bus.getSubscriber<HEvent>().on('hEvent').handle(e => events.push(e));

        unit.panel.pullScan();
        expect(lvar(LVAR_SCAN)).toBe(true);
        unit.panel.inner(1);
        unit.panel.pushScan();
        expect(lvar(LVAR_SCAN)).toBe(false);
        unit.panel.inner(1);
        // EVT_SCAN itself reaches the bus too, as every H event does
        expect(events.filter(e => e === EVT_SCAN_RIGHT || e === EVT_INNER_RIGHT)).toEqual([EVT_SCAN_RIGHT, EVT_INNER_RIGHT]);
        expect(unit.errors).toEqual([]);
    });

    it('sends the pull only when the knob is pushed in, and the push only when it is out', async () => {
        const unit = await bootUnit();
        unit.panel.pullScan();
        unit.panel.pullScan();
        expect(lvar(LVAR_SCAN)).toBe(true);
        unit.panel.pushScan();
        unit.panel.pushScan();
        expect(lvar(LVAR_SCAN)).toBe(false);
    });
});
