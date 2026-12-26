import {afterEach, describe, expect, it, vi} from 'vitest';
import {bootUnit, HeadlessUnit} from '../harness/boot';
import {mainPage, NoFieldTestPage, poweredUnit, showTestPage} from '../harness/pages';
import {PanelXmlErrorEvent} from '../../src/controls/PanelXmlErrorPage';
import {KLN89BPlaneSettingsParser} from '../../src/settings/KLN89BPlaneSettings';

afterEach(() => {
    vi.restoreAllMocks();
});

/** A page whose display tick throws */
class TickThrowsTestPage extends NoFieldTestPage {
    override tick(blink: boolean): void {
        throw new Error('the tick failed');
    }
}

/** A page whose first display tick throws, and only that one */
class FirstTickThrowsTestPage extends NoFieldTestPage {
    private thrown = false;

    override tick(blink: boolean): void {
        if (!this.thrown) {
            this.thrown = true;
            throw new Error('the first tick failed');
        }
        super.tick(blink);
    }
}

/** A page whose handler of the inner knob throws */
class KnobThrowsTestPage extends NoFieldTestPage {
    public override innerRight(): boolean {
        throw new Error('the knob failed');
    }
}

/** One of the two error pages, which are plain HTML beside the dot matrix */
function page(selector: '.errorpage' | '.panelxmlerrorpage'): HTMLElement {
    const element = document.querySelector<HTMLElement>(selector);
    if (element === null) {
        throw new Error(`no ${selector}`);
    }
    return element;
}

function isShown(selector: '.errorpage' | '.panelxmlerrorpage'): boolean {
    return !page(selector).classList.contains('d-none');
}

function message(selector: '.errorpage' | '.panelxmlerrorpage'): string {
    return page(selector).querySelector('.error-message')!.textContent!;
}

/** Clicks the button of the page with this text */
function click(selector: '.errorpage' | '.panelxmlerrorpage', text: string): void {
    const buttons = Array.from(page(selector).querySelectorAll('button'));
    const button = buttons.find(b => b.textContent!.trim() === text);
    if (button === undefined) {
        throw new Error(`no button "${text}" among ${buttons.map(b => `"${b.textContent}"`).join(', ')}`);
    }
    button.click();
}

const SUPPRESS = 'OK and suppress further errors';

describe('the error page', () => {
    it('shows an error of a display tick at once, and OK closes it', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {unit, props} = await poweredUnit();
        expect(isShown('.errorpage')).toBe(false);
        await showTestPage(unit, new TickThrowsTestPage(props));
        expect(isShown('.errorpage')).toBe(true);
        expect(message('.errorpage')).toContain('Error: the tick failed');
        expect(page('.errorpage').textContent).toContain('KLN 89B');
        // The screen reader does not read the error page: it is beside the screen, not on it
        expect(unit.screen.text()[0]).toBe('--.-nm|No field        ');

        click('.errorpage', 'OK');
        expect(isShown('.errorpage')).toBe(false);
    });

    it('keeps the display ticks going after a tick threw', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {unit, props} = await poweredUnit();
        await showTestPage(unit, new FirstTickThrowsTestPage(props));
        expect(isShown('.errorpage')).toBe(true);
        expect(message('.errorpage')).toContain('Error: the first tick failed');
        click('.errorpage', 'OK');
        unit.panel.outer(1);
        await unit.ticks();
        expect(unit.screen.text()[3]).toBe('FPL 0 |                ');
        unit.panel.outer(1);
        await unit.ticks();
        expect(unit.screen.text()[3]).toBe('CAL 1 | 000kt ETE -:-- ');
        expect(isShown('.errorpage')).toBe(false);
        expect(unit.errors).toHaveLength(1);
    });

    it('shows an error of a knob handler at once, without a display tick', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {unit, props} = await poweredUnit();
        await showTestPage(unit, new KnobThrowsTestPage(props));
        unit.panel.inner(1);
        expect(isShown('.errorpage')).toBe(true);
        expect(message('.errorpage')).toContain('Error: the knob failed');
        click('.errorpage', 'OK');
        expect(isShown('.errorpage')).toBe(false);

        unit.panel.inner(1);
        expect(isShown('.errorpage')).toBe(true);
        expect(unit.errors.map(String)).toEqual(['Error: the knob failed', 'Error: the knob failed']);
    });

    it('keeps further errors hidden after "OK and suppress"', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {unit, props} = await poweredUnit();
        await showTestPage(unit, new KnobThrowsTestPage(props));
        unit.panel.inner(1);
        click('.errorpage', SUPPRESS);
        expect(isShown('.errorpage')).toBe(false);
        unit.panel.inner(1);
        expect(isShown('.errorpage')).toBe(false);
        expect(unit.errors).toHaveLength(2);
    });

    it('shows an error of a power-on, which the power supply calls from its handler of the bus', async () => {
        // The bus catches what a handler throws and only logs it, so the core's callback must publish the error itself
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const unit = await bootUnit();
        const failure = new Error('the power-on page failed');
        vi.spyOn(unit.core.pageManager, 'startPowerOn').mockImplementationOnce(() => {
            throw failure;
        });
        unit.panel.power();
        expect(unit.errors).toEqual([failure]);
        expect(isShown('.errorpage')).toBe(true);
        expect(message('.errorpage')).toContain('Error: the power-on page failed');
        expect(consoleError.mock.calls).toEqual([[failure]]);
    });

    it('shows an error of a power-off, which the power supply calls from its handler of the bus', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const unit = await bootUnit();
        unit.panel.power();
        await unit.ticks();
        const failure = new Error('the null page failed');
        vi.spyOn(unit.core.pageManager, 'setCurrentPage').mockImplementationOnce(() => {
            throw failure;
        });
        unit.panel.power();
        expect(unit.errors).toEqual([failure]);
        expect(isShown('.errorpage')).toBe(true);
        expect(message('.errorpage')).toContain('Error: the null page failed');
        expect(consoleError.mock.calls).toEqual([[failure]]);
    });

    it('shows an error of the power-on of a start with the engine running, which fails the boot of the harness', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const failure = new Error('the main page failed');
        await expect(bootUnit({
            engineRunning: true,
            beforeInit: core => vi.spyOn(core.pageManager, 'startMainPage').mockImplementationOnce(() => {
                throw failure;
            }),
        })).rejects.toThrow('bootUnit: the boot failed: Error: the main page failed');
        expect(isShown('.errorpage')).toBe(true);
        expect(message('.errorpage')).toContain('Error: the main page failed');
        expect(consoleError.mock.calls).toEqual([[failure]]);
    });

    it('shows an error of init, when the page manager fails after it built the page container', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const failure = new Error('the page manager failed');
        await expect(bootUnit({
            beforeInit: core => vi.spyOn(core.pageManager, 'setCurrentPage').mockImplementationOnce(() => {
                throw failure;
            }),
        })).rejects.toThrow('the page manager failed');
        expect(isShown('.errorpage')).toBe(true);
        expect(message('.errorpage')).toContain('Error: the page manager failed');
        expect(consoleError.mock.calls).toEqual([[failure]]);
        click('.errorpage', 'OK');
        expect(isShown('.errorpage')).toBe(false);
    });
});

describe('the panel.xml error page', () => {
    it('shows the problems published on the bus, and OK closes it', async () => {
        const {unit} = await poweredUnit();
        expect(isShown('.panelxmlerrorpage')).toBe(false);
        unit.core.bus.getPublisher<PanelXmlErrorEvent>().pub('panelXmlErrors', ['A: "x" is not true or false. The default false is used.']);
        expect(isShown('.panelxmlerrorpage')).toBe(true);
        expect(message('.panelxmlerrorpage')).toBe('A: "x" is not true or false. The default false is used.');
        expect(page('.panelxmlerrorpage').textContent).toContain('KLN 89B');
        expect(isShown('.errorpage')).toBe(false);
        click('.panelxmlerrorpage', 'OK');
        expect(isShown('.panelxmlerrorpage')).toBe(false);
    });

    it('shows only the lines of the last publication', async () => {
        const {unit} = await poweredUnit();
        const publisher = unit.core.bus.getPublisher<PanelXmlErrorEvent>();
        publisher.pub('panelXmlErrors', ['First A', 'First B']);
        publisher.pub('panelXmlErrors', ['Second']);
        const lines = Array.from(page('.panelxmlerrorpage').querySelectorAll('.error-message > div')).map(line => line.textContent);
        expect(lines).toEqual(['Second']);
    });

    it('shows the problems of the parser after init, one line each', async () => {
        // The KLN 89B has no key of panel.xml yet, so the parser cannot find a problem of its own
        vi.spyOn(KLN89BPlaneSettingsParser.prototype, 'problems', 'get').mockReturnValue(['First problem', 'Second problem']);
        const unit = await bootUnit();
        expect(isShown('.panelxmlerrorpage')).toBe(true);
        const lines = Array.from(page('.panelxmlerrorpage').querySelectorAll('.error-message > div')).map(line => line.textContent);
        expect(lines).toEqual(['First problem', 'Second problem']);
        expect(unit.errors).toEqual([]);
    });

    it('stays hidden, and so does the error page, after a boot with a clean panel.xml', async () => {
        const unit: HeadlessUnit = await bootUnit();
        unit.panel.power();
        await unit.ticks(4);
        expect(isShown('.panelxmlerrorpage')).toBe(false);
        expect(isShown('.errorpage')).toBe(false);
    });
});
