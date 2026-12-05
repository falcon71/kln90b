import {afterEach, describe, expect, it, vi} from 'vitest';
import {bootUnit, HeadlessUnit} from '../harness/boot';
import {
    FieldsTestPage,
    FullScreenTestPage,
    mainPage,
    powerCycleToFrame,
    poweredUnit,
    showOverlayTestPage,
    showTestPage,
    START_UP_MS,
    StatusRowTestPage,
} from '../harness/pages';
import {MessagePromptEvents, SCRATCHPAD_TICKS, showScratchpad} from '../../src/controls/StatusColumn';

afterEach(() => {
    vi.restoreAllMocks();
});

const ENT_PROMPT = '\uE010\uE011';
const MESSAGE_PROMPT = '\uE014\uE015';
const STATUS_NORMAL = '......';
const STATUS_REVERSE = 'IIIIII';

/** The six cells of the status column in each row */
function status(unit: HeadlessUnit): string[] {
    return unit.screen.text().map(row => row.substring(0, 6));
}

function statusMask(unit: HeadlessUnit): string[] {
    return unit.screen.mask().map(row => row.substring(0, 6));
}

/** The status column after each of four display ticks: one cycle of the flash */
async function flashCycle(unit: HeadlessUnit): Promise<{ text: string[], mask: string[] }[]> {
    const reads = [];
    for (let i = 0; i < 4; i++) {
        await unit.ticks();
        reads.push({text: status(unit), mask: statusMask(unit)});
    }
    return reads;
}

function publishMessagePrompt(unit: HeadlessUnit, prompt: MessagePromptEvents['messagePrompt']): void {
    unit.core.bus.getPublisher<MessagePromptEvents>().pub('messagePrompt', prompt);
}

/** A powered unit with the cursor on the first button of a page of fields: the ENT prompt flashes and row 4 reads *CRSR* */
async function onButton(): Promise<HeadlessUnit> {
    const {unit, props} = await poweredUnit();
    await showTestPage(unit, new FieldsTestPage(props));
    unit.panel.crsr();
    unit.panel.outer(1);
    await unit.ticks();
    expect(status(unit)[2]).toBe(`${ENT_PROMPT} Leg`);
    expect(status(unit)[3]).toBe('*CRSR*');
    return unit;
}

describe('the scratchpad', () => {
    it('shows a message of two lines in reverse video over rows 3 and 4 for 20 ticks from the first tick after the event', async () => {
        const {unit} = await poweredUnit();
        const text = unit.screen.text();
        const mask = unit.screen.mask();
        showScratchpad(unit.core.bus, ['No', 'Nrst']);
        expect(unit.screen.text()).toEqual(text);
        expect(unit.screen.mask()).toEqual(mask);

        expect(SCRATCHPAD_TICKS).toBe(20);
        for (let tick = 1; tick <= 20; tick++) {
            await unit.ticks();
            expect(unit.screen.text(), `tick ${tick}`).toEqual([
                '--.-nm|                ',
                '------|                ',
                '  No  |>Not built yet  ',
                ' Nrst |                ',
            ]);
            expect(statusMask(unit), `tick ${tick}`).toEqual([STATUS_NORMAL, STATUS_NORMAL, STATUS_REVERSE, STATUS_REVERSE]);
        }
        await unit.ticks();
        expect(unit.screen.text()).toEqual(text);
        expect(unit.screen.mask()).toEqual(mask);
        expect(unit.errors).toEqual([]);
    });

    it('centers a message of one line on row 4, with the odd blank on the right, and row 3 blank in reverse', async () => {
        // A message of one line is an assumption: the trainer has shown only messages of two lines (spec section 7)
        const {unit} = await poweredUnit();
        showScratchpad(unit.core.bus, ['Dup']);
        await unit.ticks();
        expect(status(unit)).toEqual(['--.-nm', '------', '      ', ' Dup  ']);
        expect(statusMask(unit)).toEqual([STATUS_NORMAL, STATUS_NORMAL, STATUS_REVERSE, STATUS_REVERSE]);
    });

    it('covers *CRSR* and the ENT prompt, which are back afterwards while they are still due', async () => {
        const unit = await onButton();
        showScratchpad(unit.core.bus, ['No', 'Nrst']);
        for (let tick = 1; tick <= 20; tick++) {
            await unit.ticks();
            expect(status(unit).slice(2), `tick ${tick}`).toEqual(['  No  ', ' Nrst ']);
            expect(statusMask(unit).slice(2), `tick ${tick}`).toEqual([STATUS_REVERSE, STATUS_REVERSE]);
        }
        await unit.ticks();
        expect(status(unit).slice(2)).toEqual([`${ENT_PROMPT} Leg`, '*CRSR*']);
    });

    it('shows a second message for 20 ticks from its own first tick (Review Focus 5)', async () => {
        const {unit} = await poweredUnit();
        showScratchpad(unit.core.bus, ['No', 'Nrst']);
        await unit.ticks(5);
        showScratchpad(unit.core.bus, ['Dup']);
        expect(status(unit).slice(2)).toEqual(['  No  ', ' Nrst ']);
        for (let tick = 1; tick <= 20; tick++) {
            await unit.ticks();
            expect(status(unit).slice(2), `tick ${tick}`).toEqual(['      ', ' Dup  ']);
        }
        await unit.ticks();
        expect(status(unit).slice(2)).toEqual(['   Leg', 'NAV 1 ']);
    });

    it('refuses a line longer than six cells and a character the font lacks (Review Focus 5)', async () => {
        const {unit} = await poweredUnit();
        expect(() => showScratchpad(unit.core.bus, ['1234567'])).toThrow('six cells');
        expect(() => showScratchpad(unit.core.bus, ['No', 'Nrst#'])).toThrow('no glyph');
        expect(() => showScratchpad(unit.core.bus, ['No', '\u00C4'])).toThrow('no glyph');
        await unit.ticks();
        expect(status(unit).slice(2)).toEqual(['   Leg', 'NAV 1 ']);
    });

    it('runs out under a full-screen page', async () => {
        const {unit, props} = await poweredUnit();
        showScratchpad(unit.core.bus, ['No', 'Nrst']);
        await showOverlayTestPage(unit, new FullScreenTestPage(props));
        await unit.ticks(19);
        mainPage(unit).popOverlayPage();
        await unit.ticks();
        expect(status(unit).slice(2)).toEqual(['   Leg', 'NAV 1 ']);
        expect(statusMask(unit).slice(2)).toEqual([STATUS_NORMAL, STATUS_NORMAL]);
    });

    it('is gone after a power cycle while it shows (Review Focus 5)', async () => {
        const {unit} = await poweredUnit();
        showScratchpad(unit.core.bus, ['No', 'Nrst']);
        await unit.ticks();
        expect(status(unit)[3]).toBe(' Nrst ');
        await powerCycleToFrame(unit);
        for (const read of await flashCycle(unit)) {
            expect(read.text.slice(2)).toEqual(['   Leg', 'NAV 1 ']);
            expect(read.mask).toEqual([STATUS_NORMAL, STATUS_NORMAL, STATUS_NORMAL, STATUS_NORMAL]);
        }
    });
});

describe('the subscriptions of the status column', () => {
    it('end with the main page: after power cycles one status column listens', async () => {
        const {unit} = await poweredUnit();
        const listeners = () => [
            unit.core.bus.getTopicSubscriberCount('scratchpadMessage'),
            unit.core.bus.getTopicSubscriberCount('messagePrompt'),
        ];
        expect(listeners()).toEqual([1, 1]);
        for (let cycle = 0; cycle < 3; cycle++) {
            await powerCycleToFrame(unit);
        }
        expect(listeners()).toEqual([1, 1]);
        unit.panel.power();
        expect(listeners()).toEqual([0, 0]);
    });
});

describe('the message prompt', () => {
    it('flashes in reverse video in the two prompt cells, dark on one tick in four', async () => {
        const {unit} = await poweredUnit();
        publishMessagePrompt(unit, 'flashing');
        const reads = await flashCycle(unit);
        for (const read of reads) {
            expect(read.text[2]).toBe(`${MESSAGE_PROMPT} Leg`);
        }
        expect(reads.map(read => read.mask[2]).sort()).toEqual(['BB....', 'II....', 'II....', 'II....']);
    });

    it('stands steady in reverse video', async () => {
        const {unit} = await poweredUnit();
        publishMessagePrompt(unit, 'steady');
        for (const read of await flashCycle(unit)) {
            expect(read.text[2]).toBe(`${MESSAGE_PROMPT} Leg`);
            expect(read.mask[2]).toBe('II....');
        }
    });

    it('wins the prompt cells over the ENT prompt, and off brings the ENT prompt back', async () => {
        // An assumption until session 8 checks it in the trainer (spec section 7)
        const unit = await onButton();
        publishMessagePrompt(unit, 'steady');
        for (const read of await flashCycle(unit)) {
            expect(read.text[2]).toBe(`${MESSAGE_PROMPT} Leg`);
            expect(read.mask[2]).toBe('II....');
        }
        publishMessagePrompt(unit, 'off');
        const reads = await flashCycle(unit);
        for (const read of reads) {
            expect(read.text[2]).toBe(`${ENT_PROMPT} Leg`);
        }
        expect(reads.map(read => read.mask[2]).sort()).toEqual(['......', '......', '......', 'BB....']);
    });

    it('leaves the prompt cells blank when it goes off without an ENT prompt', async () => {
        const {unit} = await poweredUnit();
        publishMessagePrompt(unit, 'flashing');
        await unit.ticks();
        publishMessagePrompt(unit, 'off');
        for (const read of await flashCycle(unit)) {
            expect(read.text[2]).toBe('   Leg');
            expect(read.mask[2]).toBe(STATUS_NORMAL);
        }
    });

    it('shows on the first frame after the power-on when it was published while the unit was off', async () => {
        // The prompt is a state in the bus cache: one published before the main page exists is not lost
        const unit = await bootUnit();
        publishMessagePrompt(unit, 'steady');
        unit.panel.power();
        await unit.advance(START_UP_MS);
        // One ENT per start-up page: Self Test, Initialization, Data Base
        unit.panel.ent();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(status(unit)[2]).toBe(`${MESSAGE_PROMPT} Leg`);
        expect(statusMask(unit)[2]).toBe('II....');
    });

    it('shows again after a power cycle until off is published: its publisher turns it off at a power-off', async () => {
        const {unit} = await poweredUnit();
        publishMessagePrompt(unit, 'flashing');
        await unit.ticks();
        await powerCycleToFrame(unit);
        const reads = await flashCycle(unit);
        for (const read of reads) {
            expect(read.text[2]).toBe(`${MESSAGE_PROMPT} Leg`);
        }
        expect(reads.map(read => read.mask[2]).sort()).toEqual(['BB....', 'II....', 'II....', 'II....']);
        publishMessagePrompt(unit, 'off');
        await unit.ticks();
        expect(status(unit)[2]).toBe('   Leg');
    });

    it('is covered by the scratchpad', async () => {
        const {unit} = await poweredUnit();
        publishMessagePrompt(unit, 'steady');
        showScratchpad(unit.core.bus, ['No', 'Nrst']);
        await unit.ticks();
        expect(status(unit).slice(2)).toEqual(['  No  ', ' Nrst ']);
        await unit.ticks(20);
        expect(status(unit)[2]).toBe(`${MESSAGE_PROMPT} Leg`);
    });
});

describe("a page's own row 4", () => {
    it('stands in row 4 in place of the page id with the cursor off, and of *CRSR* with the cursor on', async () => {
        const {unit, props} = await poweredUnit();
        await showTestPage(unit, new StatusRowTestPage(props));
        expect(status(unit)[3]).toBe('DTK123');
        unit.panel.crsr();
        for (const read of await flashCycle(unit)) {
            expect(read.text[3]).toBe('DTK123');
        }
        // The cursor is on: the button is underlined
        expect(unit.screen.mask()[0]).toMatch(/^\.{7}[Uu]{6}/);
    });
});

describe('the invalid distance', () => {
    it('reads --.-nm with the default unit and --.-km after SET 8 chose km', async () => {
        const {unit, props} = await poweredUnit();
        await unit.ticks();
        expect(status(unit)[0]).toBe('--.-nm');
        props.userSettings.getSetting('distanceUnit').set('km');
        await unit.ticks();
        expect(status(unit)[0]).toBe('--.-km');
        expect(status(unit)[1]).toBe('------');
        props.userSettings.getSetting('distanceUnit').set('nm');
        await unit.ticks();
        expect(status(unit)[0]).toBe('--.-nm');
    });
});
