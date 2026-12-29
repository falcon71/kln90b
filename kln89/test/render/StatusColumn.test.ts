import {afterEach, describe, expect, it, vi} from 'vitest';
import {bootUnit, HeadlessUnit} from '../harness/boot';
import {
    ActiveWaypointTestPage,
    FieldsTestPage,
    loseFix,
    FullScreenTestPage,
    mainPage,
    NAV1_EMPTY,
    powerCycleToFrame,
    poweredUnit,
    showOverlayTestPage,
    showTestPage,
    START_UP_MS,
    StatusFieldTestPage,
    StatusRowTestPage,
    flashLooks,
} from '../harness/pages';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {PageProps} from '../../src/pages/Page';
import {clearMessages, directTo, temporary, waypointAt} from '../harness/navigation';
import {setFlightplan} from '../harness/flightplan';
import {approachWorld, deleteApproachByPanel, loadApproachByPanel, setApproach} from '../harness/approaches';
import {destination} from '../harness/geo';
import {CALC_TICK} from '../harness/nearest';
import {SCRATCHPAD_TICKS, showScratchpad} from '../../src/controls/StatusColumn';
import {Message, OneTimeMessage} from '@klncore/data/MessageHandler';
import {testDatabase} from '../harness/navdata';
import {SET5_KEY} from '../harness/identEntry';
import {showPage, testFacility} from '../harness/waypointPages';
import {icaoV2} from '../harness/GatedFacilityClient';
import {DirectToPage} from '../../src/pages/DirectToPage';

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

/** A message that stays while its condition holds, as a persistent message of the KLN 90B does */
function lastingMessage(seen: boolean): Message {
    return {seen, message: ['Lasting'], isConditionValid: () => true};
}

/** Posts a message to the unit's message handler */
function postMessage(props: PageProps, message: Message): Message {
    props.messageHandler.addMessage(message);
    return message;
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
                `--.-nm|${NAV1_EMPTY[0]}`,
                `   0kt|${NAV1_EMPTY[1]}`,
                `  No  |${NAV1_EMPTY[2]}`,
                ` Nrst |${NAV1_EMPTY[3]}`,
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
        expect(status(unit)).toEqual(['--.-nm', '   0kt', '      ', ' Dup  ']);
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
        const listeners = () => unit.core.bus.getTopicSubscriberCount('scratchpadMessage');
        expect(listeners()).toBe(1);
        for (let cycle = 0; cycle < 3; cycle++) {
            await powerCycleToFrame(unit);
        }
        expect(listeners()).toBe(1);
        unit.panel.power();
        expect(listeners()).toBe(0);
    });
});

describe('the message prompt (3-10; design of session 8b, section 7.2)', () => {
    it('is off with no message: the prompt cells blank', async () => {
        const {unit} = await poweredUnit();
        for (const read of await flashCycle(unit)) {
            expect(read.text[2]).toBe('   Leg');
            expect(read.mask[2]).toBe(STATUS_NORMAL);
        }
    });

    it('flashes in reverse video in the two prompt cells with an unread message, dark on one tick in four', async () => {
        const {unit, props} = await poweredUnit();
        postMessage(props, new OneTimeMessage(['Unread']));
        const reads = await flashCycle(unit);
        for (const read of reads) {
            expect(read.text[2]).toBe(`${MESSAGE_PROMPT} Leg`);
        }
        expect(reads.map(read => read.mask[2]).sort()).toEqual(['BB....', 'II....', 'II....', 'II....']);
    });

    it('stands steady in reverse video with only a read message whose condition holds', async () => {
        const {unit, props} = await poweredUnit();
        postMessage(props, lastingMessage(true));
        for (const read of await flashCycle(unit)) {
            expect(read.text[2]).toBe(`${MESSAGE_PROMPT} Leg`);
            expect(read.mask[2]).toBe('II....');
        }
    });

    it('flashes while one of several is unread, the unread one listed after a read one', async () => {
        const {unit, props} = await poweredUnit();
        postMessage(props, lastingMessage(true));
        postMessage(props, new OneTimeMessage(['Unread']));
        const reads = await flashCycle(unit);
        expect(reads.map(read => read.mask[2]).sort()).toEqual(['BB....', 'II....', 'II....', 'II....']);
    });

    it('goes off in the display tick after a one-time message is read, before the handler drops it', async () => {
        // A call of the design: the handler drops it only at its next calculation tick
        const {unit, props} = await poweredUnit();
        const message = postMessage(props, new OneTimeMessage(['Read']));
        await unit.ticks();
        message.seen = true;
        await unit.ticks();
        expect(props.messageHandler.hasMessages()).toBe(true);
        expect(status(unit)[2]).toBe('   Leg');
    });

    it('wins the prompt cells over the ENT prompt, and the ENT prompt comes back when the message goes', async () => {
        const unit = await onButton();
        const props = mainPage(unit).getPage().props as PageProps;
        const message = postMessage(props, lastingMessage(true));
        for (const read of await flashCycle(unit)) {
            expect(read.text[2]).toBe(`${MESSAGE_PROMPT} Leg`);
            expect(read.mask[2]).toBe('II....');
        }
        props.messageHandler.removeMessage(message);
        const reads = await flashCycle(unit);
        for (const read of reads) {
            expect(read.text[2]).toBe(`${ENT_PROMPT} Leg`);
        }
        expect(reads.map(read => read.mask[2]).sort()).toEqual(['......', '......', '......', 'BB....']);
    });

    it('wins over the ENT prompt on the Direct To page with a default ident', async () => {
        // The KLN 89 trainer, 2026-12-06 (design of session 8b, section 3)
        const {unit, props} = await poweredUnit({
            facilities: testDatabase(),
            storage: {[SET5_KEY]: 'A', 'KLN89.TEST.profile_1.lastVor': icaoV2(testFacility('KLO', 'V'))},
        });
        await showPage(unit, 'VOR', 1);
        unit.panel.directTo();
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(DirectToPage);
        const reads = await flashCycle(unit);
        expect(reads.map(read => read.text[2])).toEqual(Array(4).fill(`${ENT_PROMPT} Leg`));
        postMessage(props, new OneTimeMessage(['Unread']));
        const withMessage = await flashCycle(unit);
        expect(withMessage.map(read => read.text[2])).toEqual(Array(4).fill(`${MESSAGE_PROMPT} Leg`));
        expect(withMessage.map(read => read.mask[2]).sort()).toEqual(['BB....', 'II....', 'II....', 'II....']);
    });

    it('does not show on the start-up pages, and shows with the frame for a message posted while they show', async () => {
        // The trainer, T8 (design of session 8b, section 7.2): MainPage hides the status column under every overlay
        const unit = await bootUnit();
        unit.panel.power();
        await unit.advance(START_UP_MS);
        const props = mainPage(unit).getOverlayPage()!.props as PageProps;
        postMessage(props, new OneTimeMessage(['Posted at the boot']));
        await unit.ticks();
        expect(unit.screen.text().join('')).not.toContain(MESSAGE_PROMPT);
        // One ENT per start-up page: Self Test, Initialization, Data Base
        for (let page = 0; page < 3; page++) {
            unit.panel.ent();
            await unit.ticks();
        }
        expect(mainPage(unit).getOverlayPage()).toBeNull();
        expect(status(unit)[2]).toBe(`${MESSAGE_PROMPT} Leg`);
    });

    it('is off after a power cycle: the handler is cleared at the power-off', async () => {
        const {unit, props} = await poweredUnit();
        postMessage(props, lastingMessage(false));
        await unit.ticks();
        expect(status(unit)[2]).toBe(`${MESSAGE_PROMPT} Leg`);
        await powerCycleToFrame(unit);
        for (const read of await flashCycle(unit)) {
            expect(read.text[2]).toBe('   Leg');
        }
    });

    it('is covered by the scratchpad', async () => {
        const {unit, props} = await poweredUnit();
        postMessage(props, lastingMessage(true));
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

describe("a page's field in row 4 (design of session 12, sections 7 and 8.6)", () => {
    it("shows a page's row 3 field and hides it under the scratchpad", async () => {
        const {unit, props} = await poweredUnit();
        const page = new StatusFieldTestPage(props);
        await showTestPage(unit, page);
        // In place of the page id with the cursor off
        expect(status(unit)[3]).toBe('>One  ');
        expect(statusMask(unit)[3]).toBe(STATUS_NORMAL);

        // In place of *CRSR* with the cursor on the button
        unit.panel.crsr();
        let looks = await flashLooks(unit);
        expect(looks.text[3].substring(0, 6)).toBe('>One  ');
        expect(looks.lit[3].substring(0, 6)).toBe(STATUS_NORMAL);
        expect(looks.lit[0]).toBe('.'.repeat(7) + 'UUUUUU' + '.'.repeat(10));

        // The outer knob takes the cursor to the field, the page's next stop: the underline under cells 1 to 5, not
        // under the marker, and on the dark tick the characters dark and the underline lit, as on a data field
        unit.panel.outer(1);
        looks = await flashLooks(unit);
        expect(looks.text[3].substring(0, 6)).toBe('>One  ');
        expect(looks.lit[3].substring(0, 6)).toBe('.UUUUU');
        expect(looks.dark[3].substring(0, 6)).toBe('.uuuuu');
        expect(looks.lit[0]).toBe('.'.repeat(23));
        // CLR goes to the field under the cursor
        unit.panel.clr();
        await unit.ticks();
        expect(status(unit)[3]).toBe('>Two  ');
        expect(page.choice).toBe(1);

        // It would hide *KYBD* too, so keyboard mode does not start (#636)
        unit.panel.keyboard();
        await unit.ticks();
        expect(props.pageManager.isKeyboardActive()).toBe(false);
        expect(page.isCursorActive()).toBe(true);
        expect(status(unit)[3]).toBe('>Two  ');

        // The scratchpad hides it for its time, and it is back afterwards
        showScratchpad(unit.core.bus, ['No', 'Nrst']);
        for (let tick = 1; tick <= SCRATCHPAD_TICKS; tick++) {
            await unit.ticks();
            expect(status(unit).slice(2), `tick ${tick}`).toEqual(['  No  ', ' Nrst ']);
            expect(statusMask(unit).slice(2), `tick ${tick}`).toEqual([STATUS_REVERSE, STATUS_REVERSE]);
        }
        await unit.ticks();
        expect(status(unit)[3]).toBe('>Two  ');

        // Gone with the page: the page beneath has its id again, and a page that lends the field again shows it again
        mainPage(unit).popPage();
        await unit.ticks();
        expect(status(unit)[3]).toBe('NAV 1 ');
        await showTestPage(unit, new StatusFieldTestPage(props));
        expect(status(unit)[3]).toBe('>One  ');
        expect(unit.errors).toEqual([]);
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
        // NAV 1 shows the groundspeed in row 1, in the speed unit that follows the distance unit
        expect(status(unit)[1]).toBe(`   0${UNIT_KPH}`);
        props.userSettings.getSetting('distanceUnit').set('nm');
        await unit.ticks();
        expect(status(unit)[0]).toBe('--.-nm');
    });
});

/** The large digits of the distance, U+FF10 to U+FF19 (docs/font.md); the other characters as they are */
function large(text: string): string {
    return text.replace(/[0-9]/g, digit => String.fromCharCode(0xFF10 + Number(digit)));
}

/** The glyph k/h of two cells (docs/font.md, unit-kph) */
const UNIT_KPH = '\uE072\uE073';

/**
 * A Direct To from the receiver's position to a user waypoint with the ident the distance due north of it, and two
 * calculation ticks, so that the engine has the distance and the column shows it. The waypoint is placed from the
 * receiver's own position, so the distance holds to a few thousandths of a mile
 */
async function activeAt(unit: HeadlessUnit, props: PageProps, nm: number, ident = 'WPT'): Promise<void> {
    const here = {lat: props.gps.coords.lat, lon: props.gps.coords.lon};
    directTo(props, here, waypointAt(ident, destination(here, 0, nm)));
    await unit.ticks(2 * CALC_TICK);
    expect(Math.abs(props.memory.nav.distToActive! - nm), `the engine's distance to ${ident}`).toBeLessThan(0.004);
    //The course message of the Direct To would show its prompt in row 2
    clearMessages(props);
    await unit.ticks();
}

/** From the frame at NAV 1 to SET 2, a page that does not show the active waypoint, and one display tick */
async function toSet2(unit: HeadlessUnit): Promise<void> {
    unit.panel.outer(3);
    unit.panel.inner(1);
    await unit.ticks();
    expect(status(unit)[3]).toBe('SET 2 ');
}

describe('the distance to the active waypoint in row 0 (the KLN 89 trainer, 2026-12-06)', () => {
    it('the distance in each range: whole numbers from 100, tenths below, the large digits, nm in cells 4 and 5', async () => {
        const {unit, props} = await poweredUnit();
        expect(status(unit)[0]).toBe('--.-nm');
        const reads: string[] = [];
        for (const nm of [118.4, 14.71, 9.94, 0.04]) {
            await activeAt(unit, props, nm);
            reads.push(status(unit)[0]);
        }
        expect(reads).toEqual([
            ' \uFF11\uFF11\uFF18nm',
            '\uFF11\uFF14.\uFF17nm',
            ' \uFF19.\uFF19nm',
            ' \uFF10.\uFF10nm',
        ]);
        props.memory.nav.activeWaypoint.cancelDirectTo();
        await unit.ticks(2 * CALC_TICK);
        expect(status(unit)[0]).toBe('--.-nm');
    });

    it('a distance that rounds to 100.0 shows as a whole number (a characterization of the threshold)', async () => {
        const {unit, props} = await poweredUnit();
        await activeAt(unit, props, 99.97);
        expect(status(unit)[0]).toBe(large(' 100') + 'nm');
        await activeAt(unit, props, 99.93);
        expect(status(unit)[0]).toBe(large('99.9') + 'nm');
    });

    it('the shown distance is rounded, not truncated: 9.96 shows 10.0, 14.76 shows 14.8, 118.6 shows 119 (a call: the trainer showed no case that tells them apart)', async () => {
        const {unit, props} = await poweredUnit();
        const reads: string[] = [];
        for (const nm of [9.96, 14.76, 118.6]) {
            await activeAt(unit, props, nm);
            reads.push(status(unit)[0]);
        }
        expect(reads).toEqual([
            large('10.0') + 'nm',
            large('14.8') + 'nm',
            large(' 119') + 'nm',
        ]);
    });

    it('in kilometers: the value converted, its threshold of 100 in km, km in cells 4 and 5 (SET 8, 3-58)', async () => {
        const {unit, props} = await poweredUnit();
        props.userSettings.getSetting('distanceUnit').set('km');
        // 14.71 NM are 27.24 km
        await activeAt(unit, props, 14.71);
        expect(status(unit)[0]).toBe('\uFF12\uFF17.\uFF12km');
        // 60 NM are 111.1 km: whole kilometers, though the miles are below 100
        await activeAt(unit, props, 60);
        expect(status(unit)[0]).toBe(large(' 111') + 'km');
    });

    it('a whole number stops at 9999, the four cells (a characterization of the clamp)', async () => {
        const {unit, props} = await poweredUnit();
        await activeAt(unit, props, 10000);
        expect(status(unit)[0]).toBe(large('9999') + 'nm');
    });

    it('is dashed without a fix (a call of the design, section 10)', async () => {
        const {unit, props} = await poweredUnit();
        await activeAt(unit, props, 14.71);
        loseFix(props);
        await unit.ticks(2 * CALC_TICK);
        expect(status(unit)[0]).toBe('--.-nm');
    });
});

describe('row 1: the active ident or the groundspeed (the KLN 89 trainer, 2026-12-06)', () => {
    it('row 1 is the active ident from cell 0 on a page that does not show the active waypoint, ------ with none', async () => {
        const {unit, props} = await poweredUnit();
        await toSet2(unit);
        expect(status(unit)[1]).toBe('------');
        await activeAt(unit, props, 14.71, 'KHXF');
        expect(status(unit)[1]).toBe('KHXF  ');
        await activeAt(unit, props, 14.71, 'ADAME');
        expect(status(unit)[1]).toBe('ADAME ');
        props.memory.nav.activeWaypoint.cancelDirectTo();
        await unit.ticks(2 * CALC_TICK);
        expect(status(unit)[1]).toBe('------');
    });

    it('row 1 is the groundspeed on a page that shows the active waypoint, right-aligned with kt in cells 4 and 5, also with none active', async () => {
        const {unit, props} = await poweredUnit();
        await showTestPage(unit, new ActiveWaypointTestPage(props));
        await unit.ticks(2 * CALC_TICK);
        expect(status(unit)[1]).toBe('   0kt');
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 177);
        await unit.ticks(2 * CALC_TICK);
        expect(status(unit)[1]).toBe(' 177kt');
        await activeAt(unit, props, 14.71, 'KHXF');
        expect(status(unit)[1]).toBe(' 177kt');
        // The ident is back once the page no longer shows the active waypoint: NAV 1 beneath shows it too, SET 2 not
        mainPage(unit).popPage();
        await unit.ticks();
        expect(status(unit)[1]).toBe(' 177kt');
        await toSet2(unit);
        expect(status(unit)[1]).toBe('KHXF  ');
    });

    it('the groundspeed in k/h after SET 8 chose km (3-58)', async () => {
        const {unit, props} = await poweredUnit();
        props.userSettings.getSetting('distanceUnit').set('km');
        await showTestPage(unit, new ActiveWaypointTestPage(props));
        // 177 kt are 327.8 km/h
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 177);
        await unit.ticks(2 * CALC_TICK);
        expect(status(unit)[1]).toBe(` 328${UNIT_KPH}`);
    });

    it('the groundspeed is dashed without a fix (a call of the design, section 10: the dashes are not from a source)', async () => {
        const {unit, props} = await poweredUnit();
        await showTestPage(unit, new ActiveWaypointTestPage(props));
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 177);
        await unit.ticks(2 * CALC_TICK);
        expect(status(unit)[1]).toBe(' 177kt');
        loseFix(props);
        await unit.ticks(2 * CALC_TICK);
        expect(status(unit)[1]).toBe('  --kt');
    });
});

describe('the waypoint alert in row 1 (the KLN 89 trainer, 2026-12-06)', () => {
    /** A Direct To 0.5 NM ahead at 180 kt: 10 s to go, within the alert */
    async function inAlert(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const {unit, props} = await poweredUnit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 180);
        await activeAt(unit, props, 0.5, 'ALRT');
        expect(props.memory.nav.waypointAlert).toBe(true);
        return {unit, props};
    }

    it('the ident flashes during the alert: dark on the dark tick, lit on the others, the text unchanged', async () => {
        const {unit} = await inAlert();
        await toSet2(unit);
        // SET 2's seconds change within the cycle, so the column alone is read (flashLooks wants one text)
        const reads = await flashCycle(unit);
        for (const read of reads) {
            expect(read.text[1]).toBe('ALRT  ');
            // Nothing else in the column goes dark
            expect([0, 2, 3].map(row => read.mask[row])).toEqual([STATUS_NORMAL, STATUS_NORMAL, STATUS_NORMAL]);
        }
        expect(reads.map(read => read.mask[1]).sort()).toEqual([STATUS_NORMAL, STATUS_NORMAL, STATUS_NORMAL, 'BBBBBB']);
    });

    it('the ident is lit on every tick without the alert', async () => {
        const {unit, props} = await poweredUnit();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 180);
        await activeAt(unit, props, 14.71, 'ALRT');
        expect(props.memory.nav.waypointAlert).toBe(false);
        await toSet2(unit);
        for (const read of await flashCycle(unit)) {
            expect(read.text[1]).toBe('ALRT  ');
            expect(read.mask[1]).toBe(STATUS_NORMAL);
        }
    });

    it('the dashes do not flash when the alert is set with nothing active', async () => {
        // The engine clears the alert with nothing active; the column holds its own guard. The alert is pinned on here,
        // past the engine's clearing, so that only the guard keeps the dashes lit
        const {unit, props} = await poweredUnit();
        await toSet2(unit);
        Object.defineProperty(props.memory.nav, 'waypointAlert', {get: () => true, set: () => undefined, configurable: true});
        expect(props.memory.nav.activeWaypoint.getActiveWpt()).toBeNull();
        for (const read of await flashCycle(unit)) {
            expect(read.text[1]).toBe('------');
            expect(read.mask[1]).toBe(STATUS_NORMAL);
        }
    });

    it('the groundspeed does not flash during the alert (the page in the page area shows the alert itself)', async () => {
        const {unit, props} = await inAlert();
        await showTestPage(unit, new ActiveWaypointTestPage(props));
        for (const read of await flashCycle(unit)) {
            expect(read.text[1]).toBe(' 180kt');
            expect(read.mask[1]).toBe(STATUS_NORMAL);
        }
    });
});

describe('row 2 during a Direct To', () => {
    it('row 2 still shows Leg in cells 3 to 5, the prompts in 0 and 1', async () => {
        const {unit, props} = await poweredUnit();
        await activeAt(unit, props, 14.71);
        expect(status(unit)[2]).toBe('   Leg');
        postMessage(props, lastingMessage(true));
        await unit.ticks();
        expect(status(unit)[2]).toBe(`${MESSAGE_PROMPT} Leg`);
    });
});

describe('row 1 with an approach waypoint active: the ident and its suffix (design of session 18, section 8.3; the trainer, 2026-12-10)', () => {
    /**
     * A unit at 180 kt with FPL 0 `BAE [UGi UGf RW23m UGh] KUGN` (KUGN NDB 23 by the UG transition), and a Direct To to
     * the plan's copy of the ident with the suffix given from 0.5 NM south of it, on the way to it (RW23m: 10 s to go, within the
     * waypoint alert; the MAP is not sequenced past, so no turn anticipation moves the alert), on SET 2
     */
    async function approachActive(shape: 'UGf' | 'RW23m'): Promise<{ unit: HeadlessUnit, props: PageProps, world: ReturnType<typeof approachWorld> }> {
        const world = approachWorld();
        const near = destination(shape === 'UGf' ? world.ug : world.rw23, 180, 0.5);
        const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities], position: near});
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 180);
        setFlightplan(props, 0, [world.bae, world.kugn]);
        await setApproach(props, world.kugn, 'NDB 23', 'UG', 1);
        await unit.ticks(CALC_TICK);
        const fplIdx = shape === 'UGf' ? 2 : 3;
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(near), fplIdx);
        await unit.ticks(2 * CALC_TICK);
        clearMessages(props);
        await toSet2(unit);
        return {unit, props, world};
    }

    it('shows UGf with the FAF active, the suffix in the cell after the ident', async () => {
        const {unit} = await approachActive('UGf');
        expect(status(unit)[1]).toBe('UGf   ');
        expect(unit.errors).toEqual([]);
    });

    it('shows RW23m with the MAP active, the suffix in cell 4', async () => {
        const {unit} = await approachActive('RW23m');
        expect(status(unit)[1]).toBe('RW23m ');
    });

    it('flashes the suffix with the ident during the waypoint alert', async () => {
        const {unit, props} = await approachActive('RW23m');
        expect(props.memory.nav.waypointAlert).toBe(true);
        const reads = await flashCycle(unit);
        for (const read of reads) {
            expect(read.text[1]).toBe('RW23m ');
        }
        expect(reads.map(read => read.mask[1]).sort()).toEqual([STATUS_NORMAL, STATUS_NORMAL, STATUS_NORMAL, 'BBBBBB']);
    });

    /**
     * The approach left FPL 0 under the Direct To to its FAF, which stays as a Direct To off the plan (core #67). The
     * suffix names the waypoint's place in FPL 0's approach (5-8), so the ident shows without it, as ACT row 0 shows a
     * target off the plan (a call of session 18's final review: no trainer reading)
     */
    async function offPlanTo(unit: HeadlessUnit, props: PageProps, ident: string): Promise<void> {
        await unit.ticks(2 * CALC_TICK);
        const active = props.memory.nav.activeWaypoint;
        expect(active.getActiveWpt()?.icaoStruct.ident).toBe(ident);
        expect(active.getActiveFplIdx()).toBe(-1);
        clearMessages(props);
        await showPage(unit, 'SET', 2);
    }

    it('shows no suffix once DELETE APPR? has deleted the approach under a Direct To to its FAF', async () => {
        const {unit, props} = await approachActive('UGf');
        expect(status(unit)[1]).toBe('UGf   ');
        await deleteApproachByPanel(unit);
        expect(props.memory.flightplans[0].getLegs().map(leg => leg.wpt.icaoStruct.ident)).toEqual(['BAE', 'KUGN']);
        await offPlanTo(unit, props, 'UG');
        expect(status(unit)[1]).toBe('UG    ');
        expect(unit.errors).toEqual([]);
    });

    it('shows no suffix once a replace has loaded an approach without the Direct To\'s fix', async () => {
        const {unit, props, world} = await approachActive('UGf');
        //RNAV 05, the second approach of KUGN's APT 8: LEESR, FF05, RW05 and WAUKE, no UG
        await loadApproachByPanel(unit, world.kugn, 2);
        expect(props.memory.flightplans[0].getLegs().map(leg => leg.wpt.icaoStruct.ident)).toEqual(['BAE', 'LEESR', 'FF05', 'RW05', 'WAUKE', 'KUGN']);
        await offPlanTo(unit, props, 'UG');
        expect(status(unit)[1]).toBe('UG    ');
        expect(unit.errors).toEqual([]);
    });

    it('shows no suffix for the en route copy of the same fix', async () => {
        const world = approachWorld();
        const near = destination(world.ug, 45, 0.5);
        const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities], position: near});
        setFlightplan(props, 0, [world.bae, world.ug, world.kugn]);
        await unit.ticks(CALC_TICK);
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(near), 1);
        await unit.ticks(2 * CALC_TICK);
        clearMessages(props);
        await toSet2(unit);
        expect(status(unit)[1]).toBe('UG    ');
    });
});
