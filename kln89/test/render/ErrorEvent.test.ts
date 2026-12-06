import {afterEach, describe, expect, it, vi} from 'vitest';
import {bootUnit} from '../harness/boot';
import {START_UP_MS, NAV1_EMPTY} from '../harness/pages';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('the error event', () => {
    it('reports an exception of an input handler on the bus, and the unit takes the next event', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const unit = await bootUnit();
        const failure = new Error('the page manager failed');
        vi.spyOn(unit.core.pageManager, 'onInteractionEvent').mockImplementationOnce(() => {
            throw failure;
        });

        unit.panel.outer(1);
        expect(unit.errors).toEqual([failure]);
        expect(consoleError.mock.calls).toEqual([[failure]]);

        unit.panel.power();
        await unit.advance(START_UP_MS);
        // One ENT per start-up page: Self Test, Initialization, Data Base
        unit.panel.ent();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(unit.screen.text()[3]).toBe(`NAV 1 |${NAV1_EMPTY[3]}`);
        expect(unit.errors).toEqual([failure]);
    });

    it('reports an exception of init on the bus, which fails the boot of the harness', async () => {
        // bootUnit rejects instead of returning a unit with the error in errors: a test that did not expect the failure
        // would otherwise go on with a unit that has no page manager and fail somewhere unrelated
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const failure = new Error('Init failed');
        await expect(bootUnit({
            beforeInit: core => vi.spyOn(core.pageManager, 'Init').mockImplementation(() => {
                throw failure;
            }),
        })).rejects.toThrow('bootUnit: the boot failed: Error: Init failed');
        expect(consoleError.mock.calls).toEqual([[failure]]);
    });
});
