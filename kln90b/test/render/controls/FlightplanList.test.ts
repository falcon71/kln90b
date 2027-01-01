import {describe, expect, it, vi} from 'vitest';
import {Facility} from '@microsoft/msfs-sdk';
import {FlightplanEvents, KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {bootUnit, HeadlessUnit, moveAircraft, settle} from '../../harness/boot';
import {APR_ARM_SWITCH, panelXml} from '../../harness/panelXml';
import {Screen} from '../../harness/render/screen';
import {fplIdents, userWaypoints} from '../../harness/readers';
import {savedFlightplan, savedUserWaypoints} from '../../harness/storage';
import {airport, intersection, vor} from '@klncore/testing/navdata/builders';
import {courseDeg, distanceNm, pointFrom} from '@klncore/testing/flight/geo';
import {approachWorld, arcStarWorld, arcWorld, sidStarWorld} from '../../harness/fixtures';
import {blinkCycle} from '../../harness/render/blink';
import {collectStatusMessages} from '../../harness/statusLine';
import type {MainPage} from '../../../src/pages/MainPage';
import type {FplPage} from '../../../src/pages/left/FplPage';

// FlightplanList (src/controls/FlightplanList.tsx) is the list of the FPL 0 to FPL 25 pages: a six-row List whose
// bottom row keeps the last waypoint, a first line with USE? INVRT?, LOAD FPL 0? or DELETE FPL?, and a blank position
// behind the last waypoint. The page tests (test/render/pages/left/FplPage.test.ts) hold the prompts, the insert and
// delete flows and the active leg; this file holds the scrolling of the list with the cursor

const left = () => Screen.read().rows('L');

/** Eight intersections FX1AA to FX8AA north of the aircraft, like the waypoints of the guide's figures 4-8 to 4-11 */
const eight = (): Facility[] => Array.from({length: 8}, (_, i) => intersection(`FX${i + 1}AA`, 47 + i * 0.1, 8));

/** A numbered plan stored in FPL 4, shown on the left with the cursor on */
async function fpl4(legs: Facility[], facilities: Facility[] = legs): Promise<HeadlessUnit> {
    const unit = await bootUnit({facilities, position: {lat: 46.5, lon: 8}, storage: savedFlightplan(4, legs)});
    await settle(unit);
    await unit.panel.selectPage('L', 'FPL 4');
    await unit.panel.cursor('L');
    return unit;
}

/** Twelve fixes FB00 to FB11, 5 NM apart on a line north of 47N 8E; the aircraft 7 NM along it, on leg FB01 to FB02 */
const START = {lat: 47, lon: 8};
const line12 = (): Facility[] => Array.from({length: 12}, (_, i) => {
    const p = pointFrom(START, 0, 5 * i);
    return intersection(`FB${String(i).padStart(2, '0')}`, p.lat, p.lon);
});

async function fpl0OnLine12(): Promise<HeadlessUnit> {
    const fixes = line12();
    const position = pointFrom(START, 0, 7);
    const unit = await bootUnit({facilities: fixes, position, storage: savedFlightplan(0, fixes)});
    await settle(unit);
    expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(2); // Precondition: FB01 to FB02
    await unit.panel.selectPage('L', 'FPL 0');
    return unit;
}

describe('FlightplanList, scrolling with the cursor (4-3, 4-8)', () => {
    // 4-3 step 9 (figure 4-8): with five or more waypoints the page scrolls so that the next waypoint can be entered.
    // After the eighth waypoint is approved the page shows waypoints 4 to 8 and the blank position 9 under the cursor
    it('shows waypoints 4 to 8 and the blank position 9 under the cursor after the eighth is entered (4-3, figure 4-8)',
        async () => {
            const unit = await fpl4(eight().slice(0, 7), eight());
            await unit.panel.outer('L', 9); // USE? INVRT?, waypoints 1 to 7, the blank position 8
            expect(unit.panel.focused('L').text).toBe('     '); // Precondition

            await unit.panel.enterIdent('L', 'FX8AA');
            await unit.panel.ent(); // the waypoint page
            await unit.panel.ent(); // approved

            expect(fplIdents(unit, 4)).toEqual(['FX1AA', 'FX2AA', 'FX3AA', 'FX4AA', 'FX5AA', 'FX6AA', 'FX7AA', 'FX8AA']);
            expect(left()).toEqual([
                '  4:FX4AA  ', '  5:FX5AA  ', '  6:FX6AA  ', '  7:FX7AA  ', '  8:FX8AA  ', '  9:       ',
            ]);
            expect(unit.panel.focused('L')).toEqual({row: 5, col: 4, text: '     '});
        });

    // 4-3 step 10 (figure 4-9): the outer knob turned all the way counterclockwise puts the cursor on USE?, and the
    // page shows the first four waypoints followed by the last. The cursor comes from the blank position at the end
    it('shows USE? INVRT?, waypoints 1 to 4 and the last one when the cursor goes back to USE? (4-3, figure 4-9)',
        async () => {
            const unit = await fpl4(eight());
            await unit.panel.outer('L', 10); // to the blank position 9
            expect(left()[5]).toBe('  9:       '); // Precondition: the page is scrolled to the end

            await unit.panel.outer('L', -10); // the blank, waypoints 8 to 1, USE? INVRT?, USE?

            expect(unit.panel.focused('L')).toEqual({row: 0, col: 0, text: 'USE?'});
            expect(left()).toEqual([
                'USE? INVRT?', '  1:FX1AA  ', '  2:FX2AA  ', '  3:FX3AA  ', '  4:FX4AA  ', '  8:FX8AA  ',
            ]);
        });

    // 4-8: FPL 0 keeps its final waypoint in the bottom row while the cursor scrolls through the rest. At every step
    // the waypoint under the cursor is on the page and the bottom row holds the final one, until the cursor reaches it
    it('keeps the last waypoint in the bottom row while the cursor scrolls down FPL 0 (4-8)', async () => {
        const unit = await fpl0OnLine12();
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'FB00', 40); // wherever the cursor comes on

        const steps: string[] = [];
        for (let i = 0; i < 11; i++) {
            steps.push(`${unit.panel.focused('L').text.trim()} ${left()[5].slice(1).trimEnd()}`);
            await unit.panel.outer('L', 1);
        }

        expect(steps).toEqual([
            'FB00 12:FB11', 'FB01 12:FB11', 'FB02 12:FB11', 'FB03 12:FB11', 'FB04 12:FB11', 'FB05 12:FB11',
            'FB06 12:FB11', 'FB07 12:FB11', 'FB08 12:FB11', 'FB09 12:FB11', 'FB10 12:FB11',
        ]);
    });

    // 4-8 (figure 4-33): scrolled all the way to the end, FPL 0 shows a blank position after the last waypoint, under
    // the cursor, with the four waypoints before the last above it
    it('shows the blank position after the last waypoint of FPL 0 at the end of the scroll (4-8, figure 4-33)',
        async () => {
            const unit = await fpl0OnLine12();
            await unit.panel.cursor('L');

            await unit.panel.outer('L', 12); // waypoints 1 to 12, the blank position 13

            expect(left().map(r => r.slice(1))).toEqual([
                ' 8:FB07   ', ' 9:FB08   ', '10:FB09   ', '11:FB10   ', '12:FB11   ', '13:       ',
            ]);
            expect(unit.panel.focused('L')).toEqual({row: 5, col: 4, text: '     '});
        });

    // With the cursor off FPL 0 follows the active leg (4-8), its from waypoint FB01 in the top row; the cursor comes on
    // at that top visible entry, as on any scrolled list (checked in the KLN 89 trainer, 2026-10-08, T23, #355)
    it('turns the cursor on at the top visible waypoint while the page follows the active leg (4-8, #355)', async () => {
        const unit = await fpl0OnLine12();
        expect(left()[0]).toBe('Á 2:FB01   '); // Precondition: scrolled by the active leg, FB00 off the page

        await unit.panel.cursor('L');

        expect(unit.panel.focused('L')).toEqual({row: 0, col: 4, text: 'FB01 '});
    });

    // 4-8: with the cursor off, the page follows the active leg: after a manual scroll to the end, turning the cursor
    // off brings the leg back into view, its from waypoint (FB01) in the top row
    it('brings the active leg back when the cursor is turned off after a manual scroll (4-8)', async () => {
        const unit = await fpl0OnLine12();
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 12);
        expect(left()[0].slice(1)).toBe(' 8:FB07   '); // Precondition: the active leg is off the page

        await unit.panel.cursor('L');

        const rows = left();
        expect(rows[0]).toBe('Á 2:FB01   ');
        expect(rows.filter(r => /^[ÁÀ]/.test(r))).toEqual(['Á 2:FB01   ', 'À 3:FB02   ']);
        expect(rows[5]).toBe(' 12:FB11   ');
    });

    // The rule the KLN 89 takes over with #645, the same on this unit: the cursor goes onto the last waypoint in the
    // bottom row without a scroll, and only the blank position scrolls on
    it('goes onto the last waypoint of a numbered plan in the bottom row without a scroll (#645)', async () => {
        const unit = await fpl4(eight());
        const numbers = (): string[] => left().map(r => r.slice(0, 3).trim().replace(':', ''));

        await unit.panel.outer('L', 8); // USE? INVRT?, waypoints 1 to 7
        expect(unit.panel.focused('L').text).toBe('FX7AA');
        expect(numbers()).toEqual(['3', '4', '5', '6', '7', '8']);

        await unit.panel.outer('L', 1);
        expect(unit.panel.focused('L')).toEqual({row: 5, col: 4, text: 'FX8AA'});
        expect(numbers()).toEqual(['3', '4', '5', '6', '7', '8']);

        await unit.panel.outer('L', 1);
        expect(unit.panel.focused('L')).toEqual({row: 5, col: 4, text: '     '});
        expect(numbers()).toEqual(['4', '5', '6', '7', '8', '9']);
    });
});

describe('FlightplanList, the view on the active leg with the cursor off (4-8)', () => {
    // 4-8: the view on the active leg goes no further down than what puts the last waypoint in the bottom row, so
    // that the from waypoint of a late leg is not the top row
    it('keeps the last waypoint in the bottom row with the last leg of FPL 0 active (#650)', async () => {
        const storage = savedFlightplan(0, eight());
        const unit = await bootUnit({facilities: eight(), position: {lat: 47.65, lon: 8}, storage});
        await settle(unit);
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(7); // Precondition: FX7AA to FX8AA
        await unit.panel.selectPage('L', 'FPL 0');

        expect(left().map(r => r.slice(1, 4).trim().replace(':', ''))).toEqual(['3', '4', '5', '6', '7', '8']);
    });
});

const leftCursorOn = (): boolean => Screen.read().status().left === 'CRSR';

/** MSG until the page beneath shows again */
async function throughMessages(unit: HeadlessUnit): Promise<void> {
    const page = left();
    for (let i = 0; i < 6; i++) {
        await unit.panel.msg();
        if ((unit.props.pageManager.getCurrentPage() as MainPage).getOverlayPage() === null) {
            return;
        }
        expect(left()).not.toEqual(page); // Precondition: the MSG page covers it
    }
    throw new Error('The MSG page did not close');
}

/** CLR blanks the Direct To page and then closes it (3-29) */
async function closeDirectTo(unit: HeadlessUnit): Promise<void> {
    expect(left()[0]).toBe('DIRECT TO: '); // Precondition
    for (let i = 0; i < 3 && left()[0] === 'DIRECT TO: '; i++) {
        await unit.panel.clr();
    }
}

async function throughDirectTo(unit: HeadlessUnit): Promise<void> {
    await unit.panel.dct();
    await closeDirectTo(unit);
}

async function throughAlt(unit: HeadlessUnit): Promise<void> {
    await unit.panel.alt();
    expect(Screen.read().leftName()).not.toMatch(/^FPL/); // Precondition: the ALT page
    await unit.panel.alt();
}

const COVERS = [
    {cover: 'the MSG page', through: throughMessages},
    {cover: 'the Direct To page', through: throughDirectTo},
    {cover: 'the ALT page', through: throughAlt},
];

/** FPL 0 with the twelve fixes, a Direct To to a waypoint outside the plan: no waypoint of the plan is active */
async function fpl0WithNothingActive(): Promise<HeadlessUnit> {
    const fixes = line12();
    const unit = await bootUnit({
        facilities: [...fixes, intersection('OUTSD', 47.2, 9)], position: pointFrom(START, 0, 7), storage: savedFlightplan(0, fixes),
    });
    await settle(unit);
    await unit.panel.selectPage('L', 'FPL 0');
    await unit.panel.directTo('OUTSD', {waitMs: 0});
    expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(-1); // Precondition
    await unit.panel.cursor('L');
    return unit;
}

const FPL4_START = ['USE? INVRT?', '  1:FX1AA  ', '  2:FX2AA  ', '  3:FX3AA  ', '  4:FX4AA  ', '  8:FX8AA  '];
const FPL4_END = ['  4:FX4AA  ', '  5:FX5AA  ', '  6:FX6AA  ', '  7:FX7AA  ', '  8:FX8AA  ', '  9:       '];
const FPL0_START = ['           ', '  1:FB00   ', '  2:FB01   ', '  3:FB02   ', '  4:FB03   ', ' 12:FB11   '];
const FPL0_END = ['  8:FB07   ', '  9:FB08   ', ' 10:FB09   ', ' 11:FB10   ', ' 12:FB11   ', ' 13:       '];

/** The plans scrolled to the blank position at their end, the cursor on it, and their rows there and at the start */
const SCROLLED_PLANS = [
    {plan: 'a numbered plan', open: () => fpl4(eight()), clicks: 10, start: FPL4_START, end: FPL4_END},
    {plan: 'FPL 0 with no waypoint active', open: fpl0WithNothingActive, clicks: 13, start: FPL0_START, end: FPL0_END},
];

async function scrolledToEnd(p: typeof SCROLLED_PLANS[number]): Promise<HeadlessUnit> {
    const unit = await p.open();
    await unit.panel.outer('L', p.clicks);
    expect(left()).toEqual(p.end); // Precondition: scrolled
    return unit;
}

// The KLN 89 trainer, 2026-12-28; the maintainer, 2026-12-28: this unit follows it. A cover drawn over the page is
// closed with one key, and the rows are read one display tick after it
describe('FlightplanList, the page after another page covered it (#665, #674)', () => {
    describe.each(COVERS)('$cover', ({through}) => {
        it.each(SCROLLED_PLANS)('leaves $plan at its start with the cursor off (#674)', async p => {
            const unit = await scrolledToEnd(p);
            await unit.panel.cursor('L');
            expect(left()).toEqual(p.end); // Precondition: the cursor going off scrolls nothing

            await through(unit);

            expect(left()).toEqual(p.start);
            expect(leftCursorOn()).toBe(false);
            expect(unit.errors).toEqual([]);
        });

        it.each(SCROLLED_PLANS)('leaves the rows and the cursor of $plan as they were with the cursor on (#665)', async p => {
            const unit = await scrolledToEnd(p);
            await unit.panel.outer('L', -1); // On the last waypoint, which a page scrolled anew shows in the bottom row
            expect(left()).toEqual(p.end); // Precondition
            const focused = unit.panel.focused('L');

            await through(unit);

            expect(left()).toEqual(p.end);
            expect(unit.panel.focused('L')).toEqual(focused);
            await unit.panel.cursor('L');
            expect(left()).toEqual(p.end); // Neither once the cursor is off
        });

        it('leaves FPL 0 on the active leg, with the cursor off (4-8)', async () => {
            const unit = await fpl0OnLine12();
            const view = left();
            expect(view[0]).toBe('Á 2:FB01   '); // Precondition: the page follows the leg

            await through(unit);

            expect(left()).toEqual(view);
        });
    });

    // In flight FPL 0 has an active leg, which is nothing to a numbered plan: that one shows from its start all the same
    it('leaves a numbered plan at its start while a leg of FPL 0 is active (#674)', async () => {
        const fixes = line12();
        const unit = await bootUnit({
            facilities: [...fixes, ...eight()], position: pointFrom(START, 0, 7),
            storage: {...savedFlightplan(0, fixes), ...savedFlightplan(4, eight())},
        });
        await settle(unit);
        await unit.panel.selectPage('L', 'FPL 4');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 10);
        await unit.panel.cursor('L');
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(2); // Preconditions: FB01 to FB02
        expect(left()).toEqual(FPL4_END);

        await throughMessages(unit);

        expect(left()).toEqual(FPL4_START);
    });

    // The rows are built anew once, in the display tick after the cover is gone, and not in every tick from then on
    it('draws the rows once after the cover is gone (#674)', async () => {
        const unit = await scrolledToEnd(SCROLLED_PLANS[0]);
        await unit.panel.cursor('L');
        await throughMessages(unit);
        expect(left()).toEqual(FPL4_START); // Precondition
        const rows = document.querySelector('.left-page pre > div > div')!;
        expect(rows.textContent).toContain('FX1AA'); // Precondition: the element the list builds its rows in

        await vi.advanceTimersByTimeAsync(1000);

        expect(document.querySelector('.left-page pre > div > div')).toBe(rows);
    });

    // The state of the cursor after the key that closes the message page counts
    it.each(SCROLLED_PLANS)('shows $plan from its start when CRSR on the MSG page turns the cursor off (#674)', async p => {
        const unit = await scrolledToEnd(p);
        await unit.panel.msg();

        await unit.panel.cursor('L');

        expect(left()).toEqual(p.start);
        expect(leftCursorOn()).toBe(false);
    });

    it.each(SCROLLED_PLANS)('keeps the rows of $plan when CRSR on the MSG page turns the cursor on, over the top row (#355, #674)', async p => {
        const unit = await scrolledToEnd(p);
        await unit.panel.cursor('L');
        await unit.panel.msg();

        await unit.panel.cursor('L');

        expect(left()).toEqual(p.end);
        expect(unit.panel.focused('L')).toEqual({row: 0, col: 4, text: p.end[0].slice(4, 9)});
    });

    // Two keys before the next display tick: the page starts anew with the first, so the cursor comes on at USE? (4-3)
    it('shows a numbered plan from its start for a CRSR right after the MSG that closed the MSG page (#674)', async () => {
        const unit = await scrolledToEnd(SCROLLED_PLANS[0]);
        await unit.panel.cursor('L');
        await throughMessages(unit); // Reads the messages, so that a single page is left
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 10);
        await unit.panel.cursor('L');
        expect(left()).toEqual(FPL4_END); // Precondition
        await unit.panel.msg();

        unit.send('KLN90B_MSG_Push');
        unit.send('KLN90B_LeftCursor_Toggle');
        await vi.advanceTimersByTimeAsync(250);

        expect(left()).toEqual(FPL4_START);
        expect(unit.panel.focused('L')).toEqual({row: 0, col: 0, text: 'USE?'});
    });

    // The same on the active leg, which the page follows without a start of its own: the cursor comes on at its top row
    it('keeps FPL 0 on the active leg for a CRSR right after the MSG that closed the MSG page (4-8, #355)', async () => {
        const unit = await fpl0OnLine12();
        await throughMessages(unit);
        const view = left();
        await unit.panel.msg();

        unit.send('KLN90B_MSG_Push');
        unit.send('KLN90B_LeftCursor_Toggle');
        await vi.advanceTimersByTimeAsync(250);

        expect(unit.panel.focused('L')).toEqual({row: 0, col: 4, text: 'FB01 '});
        expect(left().map(r => r.slice(1))).toEqual(view.map(r => r.slice(1)));
    });

    // Every key tells the page itself; the display tick tells it when the page that covered it goes without a key (#674)
    it('shows a numbered plan from its start when the MSG page closes without a key (#674)', async () => {
        const unit = await scrolledToEnd(SCROLLED_PLANS[0]);
        await unit.panel.cursor('L');
        expect(left()).toEqual(FPL4_END); // Precondition
        await unit.panel.msg();

        unit.props.pageManager.getMainPage()!.popOverlayPage();
        await vi.advanceTimersByTimeAsync(250);

        expect(left()).toEqual(FPL4_START);
    });

    it('brings FPL 0 back on the active leg when CRSR on the MSG page turns the cursor off (4-8)', async () => {
        const unit = await fpl0OnLine12();
        const view = left();
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 12);
        await unit.panel.msg();

        await unit.panel.cursor('L');

        expect(left()).toEqual(view);
    });

    // The right CRSR and the right knobs close the MSG page too; the left cursor alone decides
    it('looks at the left cursor only when a right key closes the MSG page (#674)', async () => {
        const unit = await scrolledToEnd(SCROLLED_PLANS[0]);
        await unit.panel.msg();
        await unit.panel.cursor('R');
        expect(left()).toEqual(FPL4_END);
        await unit.panel.cursor('R');

        await unit.panel.cursor('L');
        await unit.panel.msg();
        await unit.panel.cursor('R');
        expect(left()).toEqual(FPL4_START);
    });

    it('leaves the rows alone when a page on the right comes and goes (#674)', async () => {
        const unit = await scrolledToEnd(SCROLLED_PLANS[0]);
        await unit.panel.cursor('L');

        await unit.panel.outer('R', 1);
        await unit.panel.outer('R', -1);

        expect(left()).toEqual(FPL4_END);
    });

    // MSG over the Direct To page: only the key that uncovers the flight plan page counts
    it('shows a numbered plan from its start after the MSG page over the Direct To page over it (#674)', async () => {
        const unit = await scrolledToEnd(SCROLLED_PLANS[0]);
        await unit.panel.cursor('L');
        await unit.panel.dct();
        await throughMessages(unit);

        await closeDirectTo(unit);

        expect(left()).toEqual(FPL4_START);
    });

    // A Direct To turns the cursor of the page beneath off (4-11, figure 4-42), whatever it was
    it('shows a numbered plan from its start after a Direct To, whose ENT turns its cursor off (#674)', async () => {
        const unit = await scrolledToEnd(SCROLLED_PLANS[0]);

        await unit.panel.directTo('FX2AA', {waitMs: 0});

        expect(leftCursorOn()).toBe(false); // Precondition
        expect(left()).toEqual(FPL4_START);
    });

    // The D/T pages read the rows of the list beside them, in the same display tick
    it('gives the D/T page beside it the new rows at once (#674)', async () => {
        const unit = await fpl4(eight());
        await unit.panel.selectPage('R', 'D/T 1');
        const right = (): string[] => Screen.read().rows('R');
        const atStart = right();
        await unit.panel.outer('L', 10);
        await unit.panel.cursor('L');
        expect(right()).not.toEqual(atStart); // Precondition: the scrolled rows

        await throughMessages(unit);

        expect(right()).toEqual(atStart);
    });
});

describe('FlightplanList, the cursor row while the page scrolls (characterization)', () => {
    // Going down the plan the cursor moves down the page to the row above the last waypoint (row 4, counted from 0) and
    // stays there while the page scrolls under it
    it('characterization: the cursor goes down to the fifth row and stays there while the page scrolls down FPL 0',
        async () => {
            const unit = await fpl0OnLine12();
            await unit.panel.cursor('L');
            await unit.panel.cursorTo('L', 'FB00', 40);

            const rows: number[] = [];
            for (let i = 0; i < 11; i++) {
                rows.push(unit.panel.focused('L').row);
                await unit.panel.outer('L', 1);
            }

            expect(rows).toEqual([0, 1, 2, 3, 4, 4, 4, 4, 4, 4, 4]);
        });
});

/**
 * FPL 0 holds the eight FX waypoints and the aircraft is at `lat` on their meridian. The cursor goes to FX3AA, BUGLE is
 * typed there (the first click opens the insert in front of FX3AA) and approved on the waypoint page. Returns the rows
 * before the insertion
 */
async function insertBugleBeforeFx3(unit: HeadlessUnit): Promise<string[]> {
    await unit.panel.selectPage('L', 'FPL 0');
    await unit.panel.cursor('L');
    await unit.panel.cursorToTop('L'); // over FX1AA: the cursor comes on at the top visible entry (#355)
    await unit.panel.cursorTo('L', 'FX3AA');
    const before = left();
    await unit.panel.enterIdent('L', 'BUGLE');
    await unit.panel.ent(); // the waypoint page
    await unit.panel.ent(); // approved
    expect(fplIdents(unit, 0)).toEqual(['FX1AA', 'FX2AA', 'BUGLE', 'FX3AA', 'FX4AA', 'FX5AA', 'FX6AA', 'FX7AA', 'FX8AA']);
    expect(Screen.read().status().left).toBe('CRSR'); // the cursor is still on
    return before;
}

async function bootEightWithBugle(lat: number): Promise<HeadlessUnit> {
    const fixes = [...eight(), intersection('BUGLE', 47.15, 8.1)];
    const unit = await bootUnit({facilities: fixes, position: {lat, lon: 8}, storage: savedFlightplan(0, eight())});
    await settle(unit);
    return unit;
}

const AFTER_FIGURE_4_18 = ['          ', ' 1:FX1AA  ', ' 2:FX2AA  ', ' 3:BUGLE  ', ' 4:FX3AA  ', ' 9:FX8AA  '];

describe('FlightplanList, an insertion (4-4)', () => {
    // 4-4 (figures 4-15 to 4-18): FPL 0 shows its blank top line, waypoints 1 to 4 and the last one; a waypoint
    // inserted in front of waypoint 3 takes number 3, the others move down, and after the approval the page shows the
    // blank top line, waypoints 1 to 4 and the last waypoint, now number 9. A Direct To FX1AA makes the first waypoint
    // the active one, so that the page is at its top before the insertion, as in figure 4-15
    it('shows the new waypoint 3 and the last one renumbered after the approval (4-4, figures 4-15, 4-18)',
        async () => {
            const unit = await bootEightWithBugle(46.9);
            await unit.panel.directTo('FX1AA', {waitMs: 0});
            expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(0); // Precondition

            const before = await insertBugleBeforeFx3(unit);

            expect(before.map(r => r.slice(1))).toEqual([
                '          ', ' 1:FX1AA  ', ' 2:FX2AA  ', ' 3:FX3AA  ', ' 4:FX4AA  ', ' 8:FX8AA  ',
            ]);
            expect(left().map(r => r.slice(1))).toEqual(AFTER_FIGURE_4_18);
        });
});

describe('FlightplanList, an insertion made with the page scrolled down (#319)', () => {
    // On the leg FX2AA to FX3AA the page of FPL 0 follows the active leg while the cursor is off (4-8); with the cursor
    // on over FX1AA the page shows waypoint 1 in its top row, the blank top line off the page. This test holds
    // that state and the insertion itself, the one below the page after it
    it('inserts the waypoint in front of FX3AA and renumbers the last one, the page scrolled down by the active leg ' +
        '(4-4, 4-8)',
        async () => {
            const unit = await bootEightWithBugle(47.12);
            expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(2); // Precondition: FX2AA to FX3AA

            const before = await insertBugleBeforeFx3(unit);

            expect(before[0].slice(1)).toBe(' 1:FX1AA  '); // the blank top line was scrolled off
            expect(left()[5].slice(1)).toBe(' 9:FX8AA  ');
        });

    // An insertion made with the page scrolled down leaves the page where it was: the rebuilt list keeps its scroll
    // offset (trainer T28: FPL 0 scrolled down, a waypoint inserted in the middle and approved, the page stayed, checked
    // in the KLN 89 trainer, 2026-10-08, #319). The expected rows are the same page with BUGLE as the third waypoint,
    // the rest one position down
    it('keeps the page where it was after an insertion (checked in the KLN 89 trainer, 2026-10-08, #319)',
        async () => {
            const unit = await bootEightWithBugle(47.12);

            await insertBugleBeforeFx3(unit);

            expect(left().map(r => r.slice(1))).toEqual([
                ' 1:FX1AA  ', ' 2:FX2AA  ', ' 3:BUGLE  ', ' 4:FX3AA  ', ' 5:FX4AA  ', ' 9:FX8AA  ',
            ]);
        });
});

describe('FlightplanList, the first waypoint of an empty plan (4-2)', () => {
    // 4-2 steps 3 to 8 (figures 4-3 to 4-7): on an empty numbered plan the cursor comes on over the blank first
    // position; the ident is entered, ENT shows its waypoint page, and the second ENT approves it and moves the cursor
    // to the second waypoint position, under USE? INVRT? and the new waypoint 1
    it('moves the cursor to the blank second position after the first waypoint is approved (4-2, figure 4-7)',
        async () => {
            const fx1 = intersection('FX1AA', 47.0, 8);
            const unit = await bootUnit({facilities: [fx1], position: {lat: 46.5, lon: 8}});
            await settle(unit);
            await unit.panel.selectPage('L', 'FPL 7');
            await unit.panel.cursor('L');
            expect(unit.panel.focused('L')).toEqual({row: 1, col: 4, text: '     '}); // Precondition: figure 4-3

            await unit.panel.enterIdent('L', 'FX1AA');
            await unit.panel.ent(); // the waypoint page
            await unit.panel.ent(); // approved

            expect(fplIdents(unit, 7)).toEqual(['FX1AA']);
            expect(left().slice(0, 3)).toEqual(['USE? INVRT?', '  1:FX1AA  ', '  2:       ']);
            expect(unit.panel.focused('L')).toEqual({row: 2, col: 4, text: '     '});
        });
});

describe('FlightplanList, after a deletion (characterization)', () => {
    // On FPL 0 the cursor stays in the position of the deleted waypoint, now on the one that moved up into it (OTH 3
    // does the same, #26). The aircraft is south of the plan; FX1AA, FX2AA and the blank top line stay in view
    it('characterization: keeps the cursor of FPL 0 in the position of the deleted waypoint, on the next one',
        async () => {
            const storage = savedFlightplan(0, eight().slice(0, 4));
            const unit = await bootUnit({facilities: eight(), position: {lat: 46.9, lon: 8}, storage});
            await settle(unit);
            await unit.panel.selectPage('L', 'FPL 0');
            await unit.panel.cursor('L');
            await unit.panel.cursorTo('L', 'FX2AA');
            await unit.panel.clr();
            expect(left()[2]).toBe('DEL FX2AA ?'); // Precondition: the question

            await unit.panel.ent();

            expect(fplIdents(unit, 0)).toEqual(['FX1AA', 'FX3AA', 'FX4AA']);
            expect(unit.panel.focused('L')).toEqual({row: 2, col: 4, text: 'FX3AA'});
        });
});

describe('FlightplanList, a deletion made with the page scrolled down (#319)', () => {
    // FX7AA is deleted with the cursor on it, the page of FPL 0 scrolled down to it
    async function deleteFx7InScrolledFpl0(): Promise<HeadlessUnit> {
        const unit = await bootUnit({facilities: eight(), position: {lat: 46.9, lon: 8}, storage: savedFlightplan(0, eight())});
        await settle(unit);
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'FX7AA');
        expect(left().map(r => r.slice(1))).toEqual([' 3:FX3AA  ', ' 4:FX4AA  ', ' 5:FX5AA  ', ' 6:FX6AA  ', ' 7:FX7AA  ', ' 8:FX8AA  ']); // Precondition: scrolled
        await unit.panel.clr();
        expect(unit.panel.focused('L').text).toBe('DEL FX7AA ?'); // Precondition: the question

        await unit.panel.ent();

        expect(fplIdents(unit, 0)).toEqual(['FX1AA', 'FX2AA', 'FX3AA', 'FX4AA', 'FX5AA', 'FX6AA', 'FX8AA']);
        return unit;
    }

    // The page keeps its top row, so the blank position behind the last waypoint may take the bottom row: ruling of the
    // maintainer, 2026-12-28, after the KLN 89 trainer (the report of 2026-12-28, A.1). 4-8, which has the last waypoint
    // at the bottom, shows another case: a plan that goes on below the page
    it('keeps the top row after a deletion in a scrolled FPL 0, the blank position in the bottom row (#319, #647)', async () => {
        const unit = await deleteFx7InScrolledFpl0();

        expect(left().map(r => r.slice(1))).toEqual([' 3:FX3AA  ', ' 4:FX4AA  ', ' 5:FX5AA  ', ' 6:FX6AA  ', ' 7:FX8AA  ', ' 8:       ']);
        expect(unit.panel.focused('L')).toEqual({row: 4, col: 4, text: 'FX8AA'});
    });

    const EMPTY = ' '.repeat(11);

    /** FPL 4 with the eight waypoints, the cursor on the blank position 9 at the end of the page */
    async function fpl4AtItsEnd(): Promise<HeadlessUnit> {
        const unit = await fpl4(eight());
        await unit.panel.outer('L', 10);
        expect(left()[0]).toBe('  4:FX4AA  '); // Precondition: scrolled to the end
        expect(left()[5]).toBe('  9:       ');
        return unit;
    }

    async function deleteUnderCursor(unit: HeadlessUnit): Promise<void> {
        await unit.panel.clr();
        await unit.panel.ent();
    }

    // The KLN 89 trainer, 2026-12-28 (the report, A.3 and A.6): the row behind the blank position is empty
    it('keeps the top row when the last waypoint of a numbered plan is deleted (#647)', async () => {
        const unit = await fpl4AtItsEnd();
        await unit.panel.outer('L', -1);

        await deleteUnderCursor(unit);

        expect(left()).toEqual(['  4:FX4AA  ', '  5:FX5AA  ', '  6:FX6AA  ', '  7:FX7AA  ', '  8:       ', EMPTY]);
        expect(unit.panel.focused('L')).toEqual({row: 4, col: 4, text: '     '});
        expect(unit.errors).toEqual([]);
    });

    // An emptied plan shows from its start (a call of the design, section 3.2), so that LOAD FPL 0? is on the page
    it('shows LOAD FPL 0? once the last waypoint of a scrolled plan is deleted (#647)', async () => {
        const unit = await fpl4AtItsEnd();
        const tops: string[] = [];
        for (let i = 0; i < 8; i++) {
            await unit.panel.outer('L', -1);
            await deleteUnderCursor(unit);
            tops.push(left()[0].slice(0, 4).trim());
        }

        // The cursor goes one row up to the next waypoint, which scrolls the page only from the top row on
        expect(tops).toEqual(['4:', '4:', '4:', '4:', '4:', '3:', '2:', 'LOAD']);
        expect(fplIdents(unit, 4)).toEqual([]);
        expect(left()).toEqual(['LOAD FPL 0?', '  1:       ', EMPTY, EMPTY, EMPTY, EMPTY]);
        expect(unit.panel.focused('L')).toEqual({row: 1, col: 4, text: '     '});
        expect(unit.errors).toEqual([]);
    });

    // DELETE FPL? takes the cursor to the top line, and the next display tick scrolls the page there. ENT may come first
    it('shows LOAD FPL 0? after DELETE FPL? is answered before the page has scrolled to it (#647)', async () => {
        const unit = await fpl4AtItsEnd();
        await unit.panel.cursor('L');

        unit.send('KLN90B_CLR_Push');
        await unit.panel.ent();

        expect(fplIdents(unit, 4)).toEqual([]);
        expect(left()).toEqual(['LOAD FPL 0?', '  1:       ', EMPTY, EMPTY, EMPTY, EMPTY]);
        expect(unit.errors).toEqual([]);
    });

    // The KLN 89 trainer, 2026-12-28 (the report, D.1); the KLN 89 kept the scrolled view here
    it('shows a scrolled numbered plan from its start under DELETE FPL?, and also after it (#648)', async () => {
        const unit = await fpl4AtItsEnd();
        await unit.panel.cursor('L'); // the cursor off
        const rows = ['  1:FX1AA  ', '  2:FX2AA  ', '  3:FX3AA  ', '  4:FX4AA  ', '  8:FX8AA  '];

        await unit.panel.clr();
        expect(left()).toEqual(['DELETE FPL?', ...rows]);
        await unit.panel.clr();
        expect(left()).toEqual(['USE? INVRT?', ...rows]);
        expect(unit.errors).toEqual([]);
    });

    // The KLN 89 trainer, 2026-12-28 (the report, A.5), read for a STAR; the deletion of an approach was not read
    it('keeps the top row when DELETE APR? removes the approach (#647)', async () => {
        const w = approachWorld();
        const unit = await bootUnit({
            facilities: [...w.facilities, ...eight()], position: w.north(40), panelXml: panelXml(APR_ARM_SWITCH),
            storage: savedFlightplan(0, [...eight().slice(0, 5), w.kprc]),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorToTop('L'); // the cursor comes on in the view of the active leg
        await unit.panel.cursorTo('L', 'CHANGE APR?');
        await unit.panel.outer('L', 1); // scrolls one row on
        await unit.panel.outer('L', -1);
        expect(left().map(r => r.slice(1, 9))).toEqual([' 3:FX3AA', ' 4:FX4AA', ' 5:FX5AA', 'HANGE AP', ' 6 IAFAA', '11:KPRC ']); // Precondition

        await deleteUnderCursor(unit);

        expect(fplIdents(unit, 0)).toEqual(['FX1AA', 'FX2AA', 'FX3AA', 'FX4AA', 'FX5AA', 'KPRC']);
        expect(left().map(r => r.slice(1))).toEqual([' 3:FX3AA  ', ' 4:FX4AA  ', ' 5:FX5AA  ', ' 6:KPRC   ', ' 7:       ', EMPTY.slice(1)]);
        expect(unit.panel.focused('L')).toEqual({row: 3, col: 4, text: 'KPRC '});
        expect(unit.errors).toEqual([]);
    });

    /**
     * An entry given up leaves the plan as it was, so the page stays too (the design, section 3.3). The rows are read before
     * the next display tick as well, which would scroll to a cursor that is on
     */
    async function giveUpEntry(unit: HeadlessUnit, evt: string, statusLeft: string): Promise<void> {
        const rows = ['  4:FX4AA  ', '  5:FX5AA  ', '  6:FX6AA  ', '  7:FX7AA  ', '  8:FX8AA  ', '  9:       '];
        const numbers = () => left().map(r => r.slice(0, 4));

        unit.send(evt);
        expect(numbers()).toEqual(rows.map(r => r.slice(0, 4)));
        await settle(unit);

        expect(left()).toEqual(rows);
        expect(Screen.read().status().left).toBe(statusLeft);
        expect(unit.errors).toEqual([]);
    }

    it.each([['CRSR', 'KLN90B_LeftCursor_Toggle', 'FPL 4'], ['CLR', 'KLN90B_CLR_Push', 'CRSR']])(
        'keeps the top row when an entry at the end of the page is given up with %s (#647)', async (_key, evt, statusLeft) => {
            const unit = await fpl4AtItsEnd();
            await unit.panel.inner('L', 1);
            expect(left()[5]).toMatch(/^ {2}9:\S/); // Precondition: a character is entered

            await giveUpEntry(unit, evt, statusLeft);
        });

    // CLR above empties the field in place; on the creation page of an unknown ident it ends the entry with a rebuild (#262)
    it('keeps the top row when CLR on the creation page ends an entry at the end of the page (#647)', async () => {
        const unit = await fpl4AtItsEnd();
        await unit.panel.enterIdent('L', 'QQQAA');
        await unit.panel.ent();
        expect(Screen.read().text()).toContain('USER POS?'); // Precondition: the creation page

        await giveUpEntry(unit, 'KLN90B_CLR_Push', 'CRSR');
    });

    /** FPL 4 replaced by a plan of FX1AA and FX2AA under its page */
    async function replaceByTwo(unit: HeadlessUnit): Promise<void> {
        const mainPage = unit.props.pageManager.getCurrentPage() as MainPage;
        unit.props.memory.fplPage.flightplans[4].loadLegs(eight().slice(0, 2).map(wpt => ({wpt, type: KLNLegType.USER})));
        (mainPage.getLeftPage() as FplPage).refreshFpl();
        await settle(unit);
    }

    // No reading of the trainer: more waypoints gone at once than a procedure has. The page may not be empty
    it('shows a row of the plan after a much shorter one replaced it under the scrolled page (#647)', async () => {
        const unit = await fpl4AtItsEnd();
        await replaceByTwo(unit);

        expect(left()).toEqual(['  3:       ', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY]);
        expect(unit.panel.focused('L')).toEqual({row: 0, col: 4, text: '     '});
        await unit.panel.outer('L', -1);
        expect(left().slice(0, 2)).toEqual(['  2:FX2AA  ', '  3:       ']);
        expect(unit.errors).toEqual([]);
    });

    // Without the cursor no scroll to it brings a row back
    it('shows a row of the plan after a much shorter one replaced it with the cursor off (#647)', async () => {
        const unit = await fpl4AtItsEnd();
        await unit.panel.cursor('L');
        await replaceByTwo(unit);

        expect(left()).toEqual(['  3:       ', EMPTY, EMPTY, EMPTY, EMPTY, EMPTY]);
        expect(unit.errors).toEqual([]);
    });
});

describe('FlightplanList, the page while an entry is open (#646)', () => {
    const EMPTY = ' '.repeat(11);
    const list = (unit: HeadlessUnit) =>
        ((unit.props.pageManager.getCurrentPage() as MainPage).getLeftPage() as FplPage).children.get('wptList');
    /** Thirty intersections FA00 to FA29 north of the aircraft */
    const thirty = (): Facility[] => Array.from({length: 30}, (_, i) => intersection(`FA${String(i).padStart(2, '0')}`, 47 + i * 0.05, 8));

    // Figures 4-4 to 4-6: the blank position 2 stands under the open entry of waypoint 1, also while its waypoint page
    // waits for the approval. The first line of those figures is not what this test is about
    it('shows the blank position 2 under the entry of the first waypoint (figures 4-4 to 4-7)', async () => {
        const unit = await bootUnit({facilities: [eight()[0]], position: {lat: 46.5, lon: 8}});
        await settle(unit);
        await unit.panel.selectPage('L', 'FPL 7');
        await unit.panel.cursor('L');
        expect(left().slice(1)).toEqual(['  1:       ', EMPTY, EMPTY, EMPTY, EMPTY]); // Precondition: figure 4-3

        await unit.panel.inner('L', -1);
        expect(left()[1]).toBe('  1:9      ');
        expect(left().slice(2)).toEqual(['  2:       ', EMPTY, EMPTY, EMPTY]);

        await unit.panel.enterIdent('L', 'FX1AA');
        await unit.panel.ent();
        expect(Screen.read().rows('R').join()).toContain('FX1AA'); // Precondition: the waypoint page
        expect(left().slice(1)).toEqual(['  1:FX1AA  ', '  2:       ', EMPTY, EMPTY, EMPTY]);

        await unit.panel.ent();
        expect(left()).toEqual(['USE? INVRT?', '  1:FX1AA  ', '  2:       ', EMPTY, EMPTY, EMPTY]);
        expect(unit.panel.focused('L')).toEqual({row: 2, col: 4, text: '     '});
        expect(unit.errors).toEqual([]);
    });

    /** FPL 4 with two waypoints, the first click of an entry on the blank position 3 */
    async function appendToTwo(): Promise<HeadlessUnit> {
        const unit = await fpl4(eight().slice(0, 2), eight());
        await unit.panel.outer('L', 4); // USE? INVRT?, waypoints 1 and 2, the blank position 3
        await unit.panel.inner('L', 1);
        expect(left()).toEqual(['USE? INVRT?', '  1:FX1AA  ', '  2:FX2AA  ', '  3:A      ', '  4:       ', EMPTY]);
        return unit;
    }

    // The row is for the display only: the cursor has no stop on it and it is no waypoint for the D/T pages
    it('has no stop for the cursor on the next blank position', async () => {
        const unit = await appendToTwo();
        expect(list(unit).getVisibleLegsIndices()).toEqual([-1, 0, 1, -1, -1, -1]);
        expect(list(unit).getSelectedWaypoint()).toBeNull();

        await unit.panel.outer('L', 8);
        expect(unit.panel.focused('L').row).toBe(3);
        await unit.panel.outer('L', -8); // to the first letter

        await unit.panel.enterIdent('L', 'FX3AA');
        await unit.panel.ent();
        await unit.panel.outer('L', 2);
        expect(unit.panel.focused('L').row).toBe(3);

        await unit.panel.ent();
        await unit.panel.outer('L', 3);
        expect(left()).toEqual(['USE? INVRT?', '  1:FX1AA  ', '  2:FX2AA  ', '  3:FX3AA  ', '  4:       ', EMPTY]);
        expect(unit.panel.focused('L')).toEqual({row: 4, col: 4, text: '     '});
        expect(unit.errors).toEqual([]);
    });

    // Review Focus 4 of the plan of 2026-12-28
    it.each([['while it is typed', false], ['while the waypoint waits for its approval', true]])(
        'CLR %s leaves one blank position, under the cursor', async (_name, approval) => {
            const unit = await appendToTwo();
            if (approval) {
                await unit.panel.enterIdent('L', 'FX3AA');
                await unit.panel.ent();
                expect(left().slice(3, 5)).toEqual(['  3:FX3AA  ', '  4:       ']); // Precondition
            }

            await unit.panel.clr();

            expect(left()).toEqual(['USE? INVRT?', '  1:FX1AA  ', '  2:FX2AA  ', '  3:       ', EMPTY, EMPTY]);
            expect(unit.panel.focused('L')).toEqual({row: 3, col: 4, text: '     '});
            await unit.panel.inner('L', 1);
            expect(left().slice(3, 5)).toEqual(['  3:A      ', '  4:       ']); // the next entry brings it back
            expect(unit.errors).toEqual([]);
        });

    it('drops the next blank position when CRSR gives the entry up', async () => {
        const unit = await appendToTwo();
        await unit.panel.cursor('L');
        expect(left()).toEqual(['USE? INVRT?', '  1:FX1AA  ', '  2:FX2AA  ', '  3:       ', EMPTY, EMPTY]);
    });

    // An entry in front of a waypoint renumbers the blank position and adds no second one (the KLN 89 trainer,
    // 2026-12-28, the report, B.3)
    it('shows one blank position while an entry in front of a waypoint is open', async () => {
        const unit = await fpl4(eight().slice(0, 2));
        await unit.panel.outer('L', 3);
        await unit.panel.inner('L', 1);
        expect(left()).toEqual(['USE? INVRT?', '  1:FX1AA  ', '  2:A      ', '  3:FX2AA  ', '  4:       ', EMPTY]);
    });

    /**
     * The positions of the list, on the page or not: its rows but the first line. The page itself cannot show a position
     * 31, because scrolled to its end it has the 30th in the bottom row
     */
    const positions = (unit: HeadlessUnit): number => list(unit).children.getall().length - 1;

    // 4-4: a numbered plan takes 30 waypoints, the open entry counted (the KLN 89 trainer, 2026-12-28, the report, B.1)
    it('has no position 31 while the entry of the 30th waypoint is open', async () => {
        const unit = await fpl4(thirty().slice(0, 29));
        await unit.panel.outer('L', 31);
        expect(left()[5]).toBe(' 30:       '); // Precondition
        expect(positions(unit)).toBe(30);

        await unit.panel.inner('L', 1);
        expect(left()).toEqual([' 25:FA24   ', ' 26:FA25   ', ' 27:FA26   ', ' 28:FA27   ', ' 29:FA28   ', ' 30:A      ']);
        expect(positions(unit)).toBe(30);
        expect(unit.errors).toEqual([]);
    });

    it('has no position 31 while an entry in front of a waypoint is the 30th, and gets position 30 back without it', async () => {
        const unit = await fpl4(thirty().slice(0, 29));
        await unit.panel.outer('L', 31);
        await unit.panel.outer('L', -2);
        expect(unit.panel.focused('L').text).toBe('FA27 '); // Precondition

        await unit.panel.inner('L', 1);
        expect(left()).toEqual([' 25:FA24   ', ' 26:FA25   ', ' 27:FA26   ', ' 28:A      ', ' 29:FA27   ', ' 30:FA28   ']);
        expect(positions(unit)).toBe(30);

        await unit.panel.cursor('L');
        expect(left()).toEqual([' 25:FA24   ', ' 26:FA25   ', ' 27:FA26   ', ' 28:FA27   ', ' 29:FA28   ', ' 30:       ']);
        expect(unit.errors).toEqual([]);
    });

    /** Deletes the waypoint in front of the cursor's blank position */
    async function deleteLast(unit: HeadlessUnit): Promise<void> {
        await unit.panel.outer('L', -1);
        await unit.panel.clr();
        await unit.panel.ent();
    }

    /** FPL 4 full, scrolled to its end, waypoints 30 and 29 deleted: a short page, the cursor on the blank position 29 */
    async function shortFpl4(): Promise<HeadlessUnit> {
        const unit = await fpl4(thirty());
        await unit.panel.outer('L', 31);
        await unit.panel.clr();
        await unit.panel.ent();
        await deleteLast(unit);
        expect(left()).toEqual([' 25:FA24   ', ' 26:FA25   ', ' 27:FA26   ', ' 28:FA27   ', ' 29:       ', EMPTY]); // Precondition
        expect(unit.panel.focused('L').row).toBe(4);
        return unit;
    }

    it('shows the blank position 30 while an entry in front of the last waypoint is the 29th', async () => {
        const unit = await shortFpl4();
        await unit.panel.outer('L', -1);
        await unit.panel.inner('L', 1);
        expect(left()).toEqual([' 25:FA24   ', ' 26:FA25   ', ' 27:FA26   ', ' 28:A      ', ' 29:FA27   ', ' 30:       ']);
        expect(unit.errors).toEqual([]);
    });

    it('shows the blank position 30 under the entry of the 29th waypoint', async () => {
        const unit = await shortFpl4();
        await unit.panel.inner('L', 1);
        expect(left()).toEqual([' 25:FA24   ', ' 26:FA25   ', ' 27:FA26   ', ' 28:FA27   ', ' 29:A      ', ' 30:       ']);
        expect(unit.errors).toEqual([]);
    });

    // C-1: FPL 0 keeps its blank position when the open entry is the 30th waypoint, since an addition can make room
    it('shows the blank position 31 of FPL 0 while an entry in front of the last waypoint is the 30th', async () => {
        const unit = await bootUnit({facilities: thirty(), position: {lat: 47.5, lon: 8}, storage: savedFlightplan(0, thirty())});
        await settle(unit);
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 40);
        await deleteLast(unit);
        const rows = (): string[] => left().map(r => r.slice(1));
        expect(rows()).toEqual(['26:FA25   ', '27:FA26   ', '28:FA27   ', '29:FA28   ', '30:       ', EMPTY.slice(1)]); // Precondition

        await unit.panel.outer('L', -1);
        await unit.panel.inner('L', 1);

        expect(rows()).toEqual(['26:FA25   ', '27:FA26   ', '28:FA27   ', '29:A      ', '30:FA28   ', '31:       ']);
        expect(unit.errors).toEqual([]);
    });

    // The entry is still open while the page on the right offers to create the unknown ident (4-2, #262)
    it('keeps the next blank position while the creation page of an unknown ident is open', async () => {
        const unit = await appendToTwo();
        await unit.panel.enterIdent('L', 'QQQAA');
        await unit.panel.ent();
        expect(Screen.read().text()).toContain('USER POS?'); // Precondition: the creation page

        expect(left().slice(2)).toEqual(['  2:FX2AA  ', '  3:QQQAA  ', '  4:       ', EMPTY]);
    });

    const ROWS_3_TO_8 = ['  3:FX3AA  ', '  4:FX4AA  ', '  5:FX5AA  ', '  6:FX6AA  ', '  7:FX7AA  ', '  8:FX8AA  '];

    /** FPL 4 with the eight waypoints, an entry in front of the last one in the bottom row */
    async function entryInFrontOfLast(): Promise<HeadlessUnit> {
        const unit = await fpl4(eight());
        await unit.panel.outer('L', 9);
        expect(left()).toEqual(ROWS_3_TO_8); // Precondition
        expect(unit.panel.focused('L').row).toBe(5);

        await unit.panel.inner('L', 1);
        expect(left()).toEqual([...ROWS_3_TO_8.slice(0, 5), '  8:A      ']);
        expect(unit.panel.focused('L').row).toBe(5);
        return unit;
    }

    // The KLN 89 trainer, 2026-12-28 (the report, C.3)
    it('draws an entry in front of the last waypoint in the bottom row without a scroll', async () => {
        const unit = await entryInFrontOfLast();
        await unit.panel.enterIdent('L', 'FX1AA');
        await unit.panel.ent();
        await unit.panel.ent();

        expect(left()).toEqual(['  4:FX4AA  ', '  5:FX5AA  ', '  6:FX6AA  ', '  7:FX7AA  ', '  8:FX1AA  ', '  9:FX8AA  ']);
        expect(unit.panel.focused('L')).toEqual({row: 5, col: 4, text: 'FX8AA'});
        expect(unit.errors).toEqual([]);
    });

    it('brings the last waypoint back into the bottom row when CRSR gives that entry up', async () => {
        const unit = await entryInFrontOfLast();
        await unit.panel.cursor('L');
        expect(left()).toEqual(ROWS_3_TO_8);
    });

    // A full plan has no blank position, so a page scrolled for the entry would be left with an empty row
    it('keeps the end of a full plan on the page when an entry in front of the 30th waypoint is given up', async () => {
        const unit = await fpl4(thirty());
        await unit.panel.outer('L', 31);
        const rows = [' 25:FA24   ', ' 26:FA25   ', ' 27:FA26   ', ' 28:FA27   ', ' 29:FA28   ', ' 30:FA29   '];
        expect(left()).toEqual(rows); // Precondition
        await unit.panel.inner('L', 1);
        expect(left()).toEqual([...rows.slice(0, 5), ' 30:A      ']);

        await unit.panel.cursor('L');

        expect(left()).toEqual(rows);
        expect(unit.errors).toEqual([]);
    });
});

describe('FlightplanList, after a deletion on a numbered plan', () => {
    async function deleteFx2OfFpl4(): Promise<HeadlessUnit> {
        const unit = await fpl4(eight().slice(0, 4));
        await unit.panel.outer('L', 3); // USE? INVRT?, FX1AA, FX2AA
        await unit.panel.clr();
        expect(left()[2]).toBe('DEL FX2AA ?'); // Precondition
        await unit.panel.ent();
        return unit;
    }

    // 4-5: ENT deletes the waypoint and the later ones move up (figure 4-21); this holds the deletion, the cursor is
    // held by the test below
    it('deletes the waypoint and moves the later ones up on a numbered plan (4-5)', async () => {
        const unit = await deleteFx2OfFpl4();

        expect(fplIdents(unit, 4)).toEqual(['FX1AA', 'FX3AA', 'FX4AA']);
        expect(left().slice(1, 4)).toEqual(['  1:FX1AA  ', '  2:FX3AA  ', '  3:FX4AA  ']);
    });

    // After ENT the cursor stays in the position of the deleted waypoint, on the one that moved up into it (checked in
    // the KLN 89 trainer, 2026-10-08, T21 c; FPL 0 and OTH 3 do the same, #26). A numbered plan with waypoints does the
    // same: the list counts USE? and USE? INVRT? as two fields (FPLFirstLine.refreshButtons, #242)
    it('keeps the cursor in the position of the deleted waypoint on a numbered plan ' +
        '(checked in the KLN 89 trainer, 2026-10-08, #242)',
        async () => {
            const unit = await deleteFx2OfFpl4();

            expect(unit.panel.focused('L')).toEqual({row: 2, col: 4, text: 'FX3AA'});
        });
});

describe('FlightplanList, the approach header (checked in the KLN 89 trainer, 2026-10-08)', () => {
    /** FPL 0 with ENRAA and the approach of KPRC loaded, the cursor on the header; `extra` are facilities to type */
    async function onHeader(extra: Facility[] = []): Promise<HeadlessUnit> {
        const w = approachWorld();
        const storage = savedFlightplan(0, [w.enraa, w.kprc]);
        const unit = await bootUnit({
            facilities: [...w.facilities, ...extra], position: w.north(40), storage,
            panelXml: panelXml(APR_ARM_SWITCH),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        expect(fplIdents(unit, 0)).toEqual(['ENRAA', 'IAFAA', 'IFAAA', 'FAFAA', 'SDFAA', 'MAPAA', 'KPRC']); // Precondition
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'CHANGE APR?');
        return unit;
    }

    // Trainer T27 (checked in the KLN 89 trainer, 2026-10-08): the inner knob on the CHANGE APPR? header opened an
    // entry row in front of the approach, and the ident typed and approved there became an en route waypoint before the
    // approach, marked with the en route colon
    it('the inner knob on CHANGE APR? inserts an en route waypoint in front of the approach ' +
        '(checked in the KLN 89 trainer, 2026-10-08)',
        async () => {
            const unit = await onHeader([intersection('INSAA', 47.6, 8.0)]);

            await unit.panel.enterIdent('L', 'INSAA'); // the first click opens the insert in front of the header
            await unit.panel.ent(); // the waypoint page
            await unit.panel.ent(); // approved

            expect(fplIdents(unit, 0)).toEqual(['ENRAA', 'INSAA', 'IAFAA', 'IFAAA', 'FAFAA', 'SDFAA', 'MAPAA', 'KPRC']);
            expect(left().map(r => r.slice(1)).filter(r => r.includes('INSAA'))).toEqual([' 2:INSAA  ']);
        });

    // 6-7: on the header the cursor reads CHANGE APR?, and CLR turns it into DELETE APR?. Trainer T26 (checked in the
    // KLN 89 trainer, 2026-10-08): a second CLR went back to CHANGE APPR? and the approach stayed
    it('a second CLR on DELETE APR? brings back CHANGE APR? and keeps the approach ' +
        '(6-7, checked in the KLN 89 trainer, 2026-10-08)',
        async () => {
            const unit = await onHeader();
            const loaded = fplIdents(unit, 0);
            await unit.panel.clr();
            expect(unit.panel.focused('L').text.trim()).toBe('DELETE APR?'); // Precondition

            await unit.panel.clr();

            expect(unit.panel.focused('L').text.trim()).toBe('CHANGE APR?');
            await unit.panel.ent(); // CHANGE APR? opens APT 8 and deletes nothing
            expect(fplIdents(unit, 0)).toEqual(loaded);
        });

    // 6-7 is silent. The KLN 89 trainer, 2026-12-28 and 2026-12-31: a header's question stays under each key and is live
    it.each([
        {name: 'MSG MSG', keys: ['msg', 'msg']}, {name: 'ALT ALT', keys: ['alt', 'alt']}, {name: 'D-> CLR CLR', keys: ['dct', 'clr', 'clr']},
    ] as const)('DELETE APR? stays open under $name, and CLR then gives CHANGE APR? (#747)', async ({keys}) => {
        const unit = await onHeader();
        const loaded = fplIdents(unit, 0);
        await unit.panel.clr();
        const asked = unit.panel.focused('L');
        expect(asked.text.trim()).toBe('DELETE APR?'); // Precondition
        for (const key of keys) {
            await unit.panel[key]();
            await vi.advanceTimersByTimeAsync(500);
        }
        expect(unit.panel.focused('L')).toEqual(asked);
        await unit.panel.clr();
        expect(unit.panel.focused('L').text.trim()).toBe('CHANGE APR?');
        expect(fplIdents(unit, 0)).toEqual(loaded);
    });
});

describe('FlightplanList, the DEL question', () => {
    /** FPL 4 = FX1AA to FX4AA, the DEL question on FX2AA */
    async function questionOnFx2(): Promise<HeadlessUnit> {
        const unit = await fpl4(eight().slice(0, 4));
        await unit.panel.outer('L', 3); // USE? INVRT?, FX1AA, FX2AA
        await unit.panel.clr();
        expect(left()[2]).toBe('DEL FX2AA ?'); // Precondition
        return unit;
    }

    // 4-5: CLR on a waypoint asks DEL, the ident and a question mark, and ENT deletes. The sibling of the pin below:
    // the question is there, and until ENT nothing is deleted
    it('asks DEL FX2AA ? on CLR with the cursor on it and deletes nothing yet (4-5)', async () => {
        const unit = await questionOnFx2();

        expect(unit.panel.focused('L')).toEqual({row: 2, col: 0, text: 'DEL FX2AA ?'});
        expect(fplIdents(unit, 4)).toEqual(['FX1AA', 'FX2AA', 'FX3AA', 'FX4AA']);
    });

    // The outer knob on the question withdraws it and the cursor moves on to the next field (trainer T21 a, checked in
    // the KLN 89 trainer, 2026-10-08: the row was back to the waypoint and the cursor on the next field). On the 89
    // that field was the one to the right in the same row; the 90B has none, so the test takes the next waypoint, an
    // extension of T21 a
    it('drops the question and moves the cursor on when the outer knob turns ' +
        '(checked in the KLN 89 trainer, 2026-10-08, #317)',
        async () => {
            const unit = await questionOnFx2();

            await unit.panel.outer('L', 1);

            expect(left()[2]).toBe('  2:FX2AA  ');
            expect(unit.panel.focused('L')).toEqual({row: 3, col: 4, text: 'FX3AA'});
            expect(fplIdents(unit, 4)).toEqual(['FX1AA', 'FX2AA', 'FX3AA', 'FX4AA']);
        });

    // Trainer T21 b (checked in the KLN 89 trainer, 2026-10-08): the inner knob on the question: no question any more,
    // an entry row opens in front of the waypoint, which moves down. Whether the new row starts blank or with a letter
    // is not asserted, nor where the cursor stands (on a numbered plan it is on the new entry, #242, held in
    // FplPage.test.ts)
    it('opens an entry in front of the waypoint when the inner knob turns (checked in the KLN 89 trainer, 2026-10-08)',
        async () => {
            const unit = await questionOnFx2();

            await unit.panel.inner('L', 1);

            const rows = left().slice(1, 4).map((r, i) => i === 1 ? r.slice(0, 4) : r);
            expect(rows).toEqual(['  1:FX1AA  ', '  2:', '  3:FX2AA  ']);
            expect(left().some(r => r.includes('DEL'))).toBe(false);
            expect(fplIdents(unit, 4)).toEqual(['FX1AA', 'FX2AA', 'FX3AA', 'FX4AA']);
        });
});

describe('FlightplanList, the DELETE FPL? question (4-5, #505)', () => {
    /** FPL 4 = FX1AA to FX4AA, the cursor off and CLR pressed: DELETE FPL? on the top line */
    async function deleteQuestion(): Promise<HeadlessUnit> {
        const unit = await fpl4(eight().slice(0, 4));
        await unit.panel.cursor('L'); // the cursor off
        await unit.panel.clr();
        expect(unit.panel.focused('L')).toEqual({row: 0, col: 0, text: 'DELETE FPL?'}); // Precondition
        return unit;
    }

    // As the DEL question of a waypoint (#317), the outer knob withdraws the question and the cursor moves on: the top
    // line is back to USE? INVRT?
    it('withdraws DELETE FPL? when the outer knob moves the cursor to the first waypoint (#505, #317)', async () => {
        const unit = await deleteQuestion();

        await unit.panel.outer('L', 1);

        expect(left()[0]).toBe('USE? INVRT?');
        expect(unit.panel.focused('L')).toEqual({row: 1, col: 4, text: 'FX1AA'});
        expect(fplIdents(unit, 4)).toEqual(['FX1AA', 'FX2AA', 'FX3AA', 'FX4AA']);
    });

    // The knob back to the top line finds USE? INVRT?, not the withdrawn question: ENT there does not delete the plan
    it('does not delete the plan on ENT after the knob turns away and back (#505)', async () => {
        const unit = await deleteQuestion();

        await unit.panel.outer('L', 1);
        await unit.panel.outer('L', -1);

        expect(unit.panel.focused('L')).toEqual({row: 0, col: 0, text: 'USE? INVRT?'});
        await unit.panel.ent(); // USE? INVRT? copies the plan inverted into FPL 0 and leaves FPL 4 as it is (4-6)

        expect(fplIdents(unit, 4)).toEqual(['FX1AA', 'FX2AA', 'FX3AA', 'FX4AA']);
    });
});

describe('FlightplanList, MOVE ? on a DME arc entry (6-17, #134)', () => {
    /**
     * The aircraft 15 NM out on the 200 radial of ABC, flying `track`, FPL 0 with the arc loaded (D225J is the entry), the
     * cursor on the entry and CLR pressed. As in SuperNav5DirectToSelector.test.ts, a track of 10 meets the circle inside
     * the arc and a track of 330 misses it.
     */
    async function moveQuestion(track = 10) {
        const w = arcWorld();
        const unit = await bootUnit({
            facilities: w.facilities, position: w.at(225, 10), storage: savedFlightplan(0, [w.kprc]),
            panelXml: panelXml(APR_ARM_SWITCH),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        expect(fplIdents(unit)).toEqual(['D225J', 'ARCEN', 'FAFAA', 'MAPAA', 'KPRC']); // Precondition
        await moveAircraft(unit, w.at(200, 15), {groundspeedKt: 0});
        await moveAircraft(unit, pointFrom(w.at(200, 15), track, 0.05), {groundspeedKt: 120});
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'D225Jà');
        await unit.panel.clr();
        return {unit, w};
    }
    const showsMove = () => left().some(r => r.includes('MOVE'));

    // 6-17: on the FPL 0 page, CLR on the first waypoint of the arc asks MOVE ?, like DEL it takes the whole row, with the
    // question mark in the last cell, and it flashes
    it('asks MOVE ? over the whole row on CLR on the arc entry (6-17, #134)', async () => {
        const {unit} = await moveQuestion();

        const at = unit.panel.focused('L');
        expect(at.text).toBe('MOVE      ?');
        expect(at.col).toBe(0);
        const masks = await blinkCycle(() => Screen.read().maskRows('L')[at.row].slice(0, 11));
        expect(masks.slice().sort()).toEqual(['FFFFFFFFFFF', 'IIIIIIIIIII', 'IIIIIIIIIII', 'IIIIIIIIIII']);
        expect(fplIdents(unit)).toEqual(['D225J', 'ARCEN', 'FAFAA', 'MAPAA', 'KPRC']);
    });

    // 6-17, 4-5: a second CLR withdraws the question, as it does for DEL
    it('withdraws MOVE ? on a second CLR (6-17, 4-5, #134)', async () => {
        const {unit} = await moveQuestion();

        await unit.panel.clr();

        expect(unit.panel.focused('L').text).toBe('D225Jà');
        expect(showsMove()).toBe(false);
        expect(fplIdents(unit)).toEqual(['D225J', 'ARCEN', 'FAFAA', 'MAPAA', 'KPRC']);
    });

    // As for DEL, the outer knob withdraws the question and moves the cursor on (#317)
    it('withdraws MOVE ? when the outer knob turns (#317, #134)', async () => {
        const {unit} = await moveQuestion();

        await unit.panel.outer('L', 1);

        expect(showsMove()).toBe(false);
        expect(unit.panel.focused('L').text).toBe('ARCEN ');
        expect(fplIdents(unit)).toEqual(['D225J', 'ARCEN', 'FAFAA', 'MAPAA', 'KPRC']);
    });

    // As for DEL, the inner knob withdraws the question; an approach waypoint refuses the addition it would open
    it('withdraws MOVE ? and refuses the add when the inner knob turns (#134)', async () => {
        const {unit} = await moveQuestion();
        const seen = collectStatusMessages(unit);

        await unit.panel.inner('L', 1);

        expect(seen).toEqual(['INVALID ADD']);
        expect(showsMove()).toBe(false);
        await unit.panel.ent(); // no question is open any more: ENT must not move the entry
        expect(fplIdents(unit)).toEqual(['D225J', 'ARCEN', 'FAFAA', 'MAPAA', 'KPRC']);
    });

    // 6-17: ENT moves the entry to the intercept of the present track with the arc. The numbers are those of the Super NAV 5
    // test: the track from the aircraft meets the circle on the 205.05 radial, 10 NM from ABC
    it('moves the entry to the intercept of the present track on ENT (6-17, #134)', async () => {
        const {unit, w} = await moveQuestion();

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        expect(fplIdents(unit)).toEqual(['D205J', 'ARCEN', 'FAFAA', 'MAPAA', 'KPRC']);
        const [entry] = unit.props.memory.fplPage.flightplans[0].getLegs();
        expect(courseDeg(w.abc, entry.wpt)).toBeCloseTo(205.05, 1);
        expect(distanceNm(w.abc, entry.wpt)).toBeCloseTo(10, 2);
        expect(entry.arcData!.entryFacility).toBe(entry.wpt); // the arc's geometry moved with its entry
        expect(unit.panel.focused('L').text).toBe('D205Jà');
        expect(showsMove()).toBe(false);
        expect(unit.errors).toEqual([]);
    });

    // 6-17, 2-8: the entry is a terminal waypoint of the procedure and is never stored in the user database, neither the
    // loaded one nor the moved one (#512, #542)
    it('keeps the moved entry out of the user waypoints, old and new (#512, #542)', async () => {
        const {unit} = await moveQuestion();

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        expect(fplIdents(unit)).toEqual(['D205J', 'ARCEN', 'FAFAA', 'MAPAA', 'KPRC']);
        expect(userWaypoints(unit)).toEqual([]);
    });

    // 2-8, C-2: with 250 user waypoints stored, the arc still loads, without an error and without the entry among them
    it('loads the arc with a full user database, without an error and without storing the entry (#512, #542)', async () => {
        const w = arcWorld();
        const full = Array.from({length: 250}, (_, i) => ({kind: 'sup' as const, ident: `U${i}`, lat: 10 + i * 0.01, lon: 20}));
        const unit = await bootUnit({
            facilities: w.facilities, position: w.at(225, 10),
            storage: {...savedFlightplan(0, [w.kprc]), ...savedUserWaypoints(full)},
            panelXml: panelXml(APR_ARM_SWITCH),
        });
        await settle(unit);
        expect(userWaypoints(unit)).toHaveLength(250); // Precondition: the database is full

        await unit.panel.loadProcedure('APT 8');

        expect(fplIdents(unit)[0]).toBe('D225J');
        expect(userWaypoints(unit)).toHaveLength(250);
        expect(userWaypoints(unit).map(f => f.icaoStruct.ident)).not.toContain('D225J');
        expect(unit.errors).toEqual([]);
    });

    // 6-18: a track that does not meet the arc gives NO INTRCEPT and changes nothing
    it('shows NO INTRCEPT when the present track misses the arc (6-18, #134)', async () => {
        const {unit} = await moveQuestion(330);
        const seen = collectStatusMessages(unit);

        await unit.panel.ent();

        expect(seen).toEqual(['NO INTRCEPT']);
        expect(fplIdents(unit)).toEqual(['D225J', 'ARCEN', 'FAFAA', 'MAPAA', 'KPRC']);
        expect(showsMove()).toBe(false);
    });

    // 4-5: only the first waypoint of the arc offers MOVE ?; CLR on any other approach waypoint still answers INVALID DEL
    it('keeps INVALID DEL on CLR on an approach waypoint that starts no arc (4-5, #134)', async () => {
        const {unit} = await moveQuestion();
        await unit.panel.clr(); // withdraw the question
        await unit.panel.cursorTo('L', 'FAFAAá');
        const seen = collectStatusMessages(unit);

        await unit.panel.clr();

        expect(seen).toEqual(['INVALID DEL']);
        expect(showsMove()).toBe(false);
    });

    // The arc is the active leg here: ARCEN is the active waypoint and the entry is its "from" waypoint, which the move
    // makes the moved entry (#420, below). This control asserts the setup that test relies on, and what the move updates
    // in the plan
    it('moves the entry of the active arc and keeps ARCEN as the active waypoint (#420 control)', async () => {
        const {unit} = await moveQuestion();
        const active = unit.props.memory.navPage.activeWaypoint;
        expect(active.getActiveFplIdx()).toBe(1); // Precondition: ARCEN, the arc is the active leg
        expect(active.getFromWpt()!.icaoStruct.ident).toBe('D225J'); // Precondition: the entry is the from waypoint

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        expect(fplIdents(unit)[0]).toBe('D205J');
        expect(active.getActiveFplIdx()).toBe(1);
        expect(active.getActiveWpt()!.icaoStruct.ident).toBe('ARCEN');
    });

    // #420: the from waypoint of the active arc leg (NAV 1/NAV 3 from ident, the NAV 5 map line, the previous-waypoint GPS
    // SimVars) is the moved entry right after MOVE ?, and its path stays the arc
    it('makes the moved entry the from waypoint of the active arc leg (#420)', async () => {
        const {unit} = await moveQuestion();

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        const active = unit.props.memory.navPage.activeWaypoint;
        expect(active.getFromWpt()!.icaoStruct.ident).toBe('D205J');
        expect(active.getFromLeg()!.path.isGreatCircle()).toBe(false);
    });
});

describe('FlightplanList, MOVE ? on a SID/STAR DME arc entry (6-17, #509)', () => {
    /**
     * As the #134 helper above, with the arc in the STAR ARCS1 instead of the approach: the aircraft 15 NM out on the 200
     * radial of ABC flying `track`, the cursor on the arc entry and CLR pressed
     */
    async function starMoveQuestion(track = 10) {
        const w = arcStarWorld();
        const unit = await bootUnit({
            facilities: w.facilities, position: w.at(225, 10), storage: savedFlightplan(0, [w.kprc]),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 7');
        expect(fplIdents(unit)).toEqual(['D225J', 'ARCEN', 'FAFAA', 'KPRC']); // Precondition
        await moveAircraft(unit, w.at(200, 15), {groundspeedKt: 0});
        await moveAircraft(unit, pointFrom(w.at(200, 15), track, 0.05), {groundspeedKt: 120});
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'D225J');
        await unit.panel.clr();
        return {unit, w};
    }

    // 6-17: the arc entry of a STAR asks MOVE ? as the one of an approach does, not DEL
    it('asks MOVE ? on CLR on the arc entry of a STAR (6-17, #509)', async () => {
        const {unit} = await starMoveQuestion();

        expect(unit.panel.focused('L').text).toBe('MOVE      ?');
        expect(fplIdents(unit)).toEqual(['D225J', 'ARCEN', 'FAFAA', 'KPRC']);
    });

    // 6-17: ENT moves the STAR's arc entry to the intercept of the present track, as in the #134 test of the approach
    it('moves the STAR arc entry on ENT (6-17, #509)', async () => {
        const {unit} = await starMoveQuestion();

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        expect(fplIdents(unit)).toEqual(['D205J', 'ARCEN', 'FAFAA', 'KPRC']);
        const [entry] = unit.props.memory.fplPage.flightplans[0].getLegs();
        expect(entry.arcData!.entryFacility).toBe(entry.wpt);
        expect(unit.errors).toEqual([]);
    });

    // 4-5: a STAR waypoint that starts no arc still asks DEL
    it('keeps DEL on CLR on a STAR waypoint that starts no arc (4-5, #509)', async () => {
        const {unit} = await starMoveQuestion();
        await unit.panel.clr(); // withdraw the question
        await unit.panel.cursorTo('L', 'FAFAA');

        await unit.panel.clr();

        expect(unit.panel.focused('L').text).toBe('DEL FAFAA ?');
    });
});

describe('FlightplanList, nothing goes between the fixes of a DME arc (#511)', () => {
    /** FPL 0 with the STAR ARCS1 loaded, the aircraft on the arc at the 225 radial, the left cursor on the end fix ARCEN */
    async function onArcEnd() {
        const w = arcStarWorld();
        const unit = await bootUnit({
            facilities: w.facilities, position: w.at(225, 10), storage: savedFlightplan(0, [w.kprc]),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 7');
        expect(fplIdents(unit)).toEqual(['D225J', 'ARCEN', 'FAFAA', 'KPRC']); // Precondition
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'ARCEN');
        return {unit, w};
    }
    // Nothing goes between the entry and the end fix: the inner knob on the end fix is refused as on an approach
    // waypoint (6-7, C-1)
    it('answers INVALID ADD to the inner knob on the end fix (C-1, #511)', async () => {
        const {unit} = await onArcEnd();
        const seen = collectStatusMessages(unit);

        await unit.panel.inner('L', 1);
        await unit.panel.inner('L', -1);

        expect(seen).toEqual(['INVALID ADD', 'INVALID ADD']);
        expect(fplIdents(unit)).toEqual(['D225J', 'ARCEN', 'FAFAA', 'KPRC']);
        expect(unit.panel.focused('L').text.trim()).toBe('ARCEN');
    });

    it('answers INVALID ADD to a typed key on the end fix (#511)', async () => {
        const {unit} = await onArcEnd();
        const seen = collectStatusMessages(unit);

        await unit.panel.type('L', 'A');

        expect(seen).toEqual(['INVALID ADD']);
        expect(fplIdents(unit)).toEqual(['D225J', 'ARCEN', 'FAFAA', 'KPRC']);
    });

    // 3-15: ENT on a filled row takes the waypoint of the waypoint page on the right, in front of the row. On the end
    // fix it is refused as the inner knob is
    it('answers INVALID ADD to ENT on the end fix while the right page offers a waypoint (3-15, #511)', async () => {
        const {unit} = await onArcEnd();
        await unit.panel.selectPage('R', 'APT 1');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'KPRC');
        await unit.panel.ent();
        await unit.panel.cursor('R'); // off, APT 1 shows KPRC
        await unit.panel.cursorTo('L', 'ARCEN');
        const seen = collectStatusMessages(unit);

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        expect(seen).toEqual(['INVALID ADD']);
        expect(fplIdents(unit)).toEqual(['D225J', 'ARCEN', 'FAFAA', 'KPRC']);
    });

    // #504: with no waypoint to take, ENT on a filled row has no effect, on the end fix of an arc too
    it('has no effect on ENT on the end fix while the right side shows no waypoint page (#504, #511)', async () => {
        const {unit} = await onArcEnd();
        await unit.panel.selectPage('R', 'NAV 2');
        const seen = collectStatusMessages(unit);

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        expect(seen).toEqual([]);
        expect(fplIdents(unit)).toEqual(['D225J', 'ARCEN', 'FAFAA', 'KPRC']);
        expect(unit.panel.focused('L').text.trim()).toBe('ARCEN');
    });
});

// KLN 89 trainer, 2026-12-15 (docs/kln89-trainer-record.md): MOVE ? belongs to the start of an arc that begins an approach or
// a STAR, above 30 kt; every other fix of an arc refuses the deletion, so CLR on a waypoint never takes an arc apart
describe('FlightplanList, CLR on the fixes of a DME arc (#603)', () => {
    /**
     * FPL 0 [KPRC] with the procedure loaded at `loadAt` (default on the arc, radial 225), FPL 0 on the left with the
     * cursor on `row`. `speed` then moves the aircraft to the 200 radial on a track of 010, which meets the arc at the
     * 205 radial
     */
    async function onRow(row: string, o: {
        world?: ReturnType<typeof arcStarWorld> | ReturnType<typeof arcWorld>, page?: 'APT 7' | 'APT 8', loadAt?: [number, number], speed?: number, plan: string[],
    }) {
        const w = o.world ?? arcStarWorld();
        const [radial, nm] = o.loadAt ?? [225, 10];
        const unit = await bootUnit({
            facilities: w.facilities, position: w.at(radial, nm), storage: savedFlightplan(0, [w.kprc]),
            panelXml: panelXml(APR_ARM_SWITCH),
        });
        await settle(unit);
        await unit.panel.loadProcedure(o.page ?? 'APT 7');
        expect(fplIdents(unit)).toEqual(o.plan); // Precondition
        if (o.speed !== undefined) {
            await fly(unit, w, o.speed);
        }
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', row);
        return {unit, w};
    }

    async function fly(unit: HeadlessUnit, w: { at: (bearing: number, nm: number) => { lat: number, lon: number } }, speed: number) {
        await moveAircraft(unit, w.at(200, 15), {groundspeedKt: 0});
        await moveAircraft(unit, pointFrom(w.at(200, 15), 10, 0.05), {groundspeedKt: speed});
    }

    const showsQuestion = () => left().some(r => r.includes('MOVE') || r.includes('DEL '));

    /** CLR and then ENT: INVALID DEL, no question, and the plan as it was */
    async function expectRefused(unit: HeadlessUnit) {
        const plan = fplIdents(unit);
        const seen = collectStatusMessages(unit);
        await unit.panel.selectPage('R', 'NAV 2'); // ENT takes no waypoint of the right page (3-15)
        await unit.panel.clr();
        expect(seen).toEqual(['INVALID DEL']);
        expect(showsQuestion()).toBe(false);
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);
        expect(fplIdents(unit)).toEqual(plan);
        expect(seen).toEqual(['INVALID DEL']);
        expect(unit.errors).toEqual([]);
    }

    const ENTERED = ['D225J', 'ARCEN', 'FAFAA', 'KPRC'];
    const PUBLISHED = ['ARCBG', 'ARCEN', 'FAFAA', 'KPRC'];
    const LED = ['WPTAA', 'ARCBG', 'ARCEN', 'FAFAA', 'KPRC'];

    it('asks MOVE ? at 31 kt, and ENT moves the entry', async () => {
        const {unit} = await onRow('D225J', {speed: 31, plan: ENTERED});
        const seen = collectStatusMessages(unit);

        await unit.panel.clr();
        expect(unit.panel.focused('L').text).toBe('MOVE      ?');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        expect(seen).toEqual([]);
        expect(fplIdents(unit)).toEqual(['D205J', 'ARCEN', 'FAFAA', 'KPRC']);
    });

    // 6-17 does not describe another page over the question. The KLN 89 trainer, 2027-01-01 (docs/kln89-trainer-record.md), leaves it
    // open under MSG, D-> and ALT
    describe.each([
        {name: 'MSG MSG', keys: ['msg', 'msg']},
        {name: 'ALT ALT', keys: ['alt', 'alt']},
        {name: 'D-> CLR CLR', keys: ['dct', 'clr', 'clr']},
        {name: 'D-> MSG MSG CLR CLR', keys: ['dct', 'msg', 'msg', 'clr', 'clr']},
    ] as const)('MOVE ? stays open under $name, the cursor on it (#746)', ({keys}) => {
        it.each(['ent', 'clr'] as const)('and is live: %s', async last => {
            const {unit} = await onRow('D225J', {speed: 120, plan: ENTERED});
            await unit.panel.clr();
            const rows = left();
            expect(unit.panel.focused('L').text).toBe('MOVE      ?'); // Precondition
            let covered = false;
            for (const key of keys) {
                await unit.panel[key]();
                await vi.advanceTimersByTimeAsync(500);
                covered ||= !showsQuestion();
            }
            expect(covered).toBe(true); // Precondition: another page was there
            expect(left()).toEqual(rows);
            expect(unit.panel.focused('L').text).toBe('MOVE      ?');

            await unit.panel[last]();
            await vi.advanceTimersByTimeAsync(500);
            expect(showsQuestion()).toBe(false);
            expect(fplIdents(unit)).toEqual(last === 'ent' ? ['D205J', 'ARCEN', 'FAFAA', 'KPRC'] : ENTERED);
            expect(unit.errors).toEqual([]);
        });
    });

    it('answers NO INTRCEPT at once at 30 kt, without a question', async () => {
        const {unit} = await onRow('D225J', {speed: 30, plan: ENTERED});
        await unit.panel.selectPage('R', 'NAV 2');
        const seen = collectStatusMessages(unit);

        await unit.panel.clr();

        expect(seen).toEqual(['NO INTRCEPT']);
        expect(showsQuestion()).toBe(false);
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);
        expect(seen).toEqual(['NO INTRCEPT']);
        expect(fplIdents(unit)).toEqual(ENTERED);
    });

    it('answers NO INTRCEPT on ENT when the aircraft has slowed down to 20 kt since the question', async () => {
        const {unit, w} = await onRow('D225J', {speed: 120, plan: ENTERED});
        const seen = collectStatusMessages(unit);
        await unit.panel.clr();
        await fly(unit, w, 20);
        expect(unit.panel.focused('L').text).toBe('MOVE      ?'); // Precondition: the question is still open

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        expect(seen).toEqual(['NO INTRCEPT']);
        expect(showsQuestion()).toBe(false);
        expect(fplIdents(unit)).toEqual(ENTERED);
    });

    // 4-5: the second CLR withdraws the question, also when the aircraft has slowed down since
    it('withdraws MOVE ? on a second CLR at 20 kt without a message', async () => {
        const {unit, w} = await onRow('D225J', {speed: 120, plan: ENTERED});
        const seen = collectStatusMessages(unit);
        await unit.panel.clr();
        await fly(unit, w, 20);

        await unit.panel.clr();

        expect(seen).toEqual([]);
        expect(showsQuestion()).toBe(false);
    });

    // Loaded outside the arc's radials the published start fix stays with its name, and it moves all the same
    it('keeps ARCBG of a STAR loaded outside the radials, asks MOVE ? on it and names the moved entry by its radial', async () => {
        const {unit} = await onRow('ARCBG', {loadAt: [45, 20], speed: 120, plan: PUBLISHED});

        await unit.panel.clr();
        expect(unit.panel.focused('L').text).toBe('MOVE      ?');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        expect(fplIdents(unit)).toEqual(['D205J', 'ARCEN', 'FAFAA', 'KPRC']);
        expect(unit.panel.focused('L').text).toBe('D205J');
    });

    it('refuses the deletion of the end fix of the arc', async () => {
        const {unit} = await onRow('ARCEN', {speed: 120, plan: ENTERED});
        await expectRefused(unit);
    });

    it('refuses the deletion of the start fix of a STAR\'s later arc, loaded inside its radials', async () => {
        const {unit} = await onRow('ARCBG', {world: arcStarWorld({lead: true}), speed: 120, plan: LED});
        await expectRefused(unit);
    });

    // An approach row answers INVALID DEL whatever it is, and so does the start of an arc that does not begin the approach
    it('refuses the deletion of the start fix of an approach\'s later arc, whose rows keep their blank', async () => {
        const plan = ['WPTAA', 'ARCBG', 'ARCEN', 'FAFAA', 'MAPAA', 'KPRC'];
        const {unit} = await onRow('ARCBG', {world: arcWorld({lead: true}), page: 'APT 8', speed: 120, plan});
        expect(left().map(r => r.substring(2))).toEqual(expect.arrayContaining(['2 ARCBG  ', '3 ARCEN  ', '4 FAFAAá ', '5 MAPAAã ']));
        const seen = collectStatusMessages(unit);
        await unit.panel.clr();
        expect(seen).toEqual(['INVALID DEL']);
        expect(showsQuestion()).toBe(false);
    });

    it.each(['ARCBG', 'ARCEN'])('refuses the deletion of %s, a fix of the arc that begins a SID', async row => {
        const {unit} = await onRow(row, {world: arcStarWorld({type: 'SID'}), speed: 120, plan: ['KPRC', 'ARCBG', 'ARCEN', 'FAFAA']});
        await expectRefused(unit);
    });

    // The arc's property is set at the load: neither a deleted nor an inserted waypoint in front of it changes it
    it('still refuses the start of a later arc after the waypoint in front of it was deleted', async () => {
        const {unit} = await onRow('WPTAA', {world: arcStarWorld({lead: true}), speed: 120, plan: LED});
        await unit.panel.clr();
        expect(unit.panel.focused('L').text).toBe('DEL WPTAA ?');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);
        expect(fplIdents(unit)).toEqual(PUBLISHED); // Precondition: the arc's start is the first row now
        await unit.panel.cursorTo('L', 'ARCBG');

        await expectRefused(unit);
    });

    it('still asks MOVE ? after a waypoint was inserted in front of the entry', async () => {
        const {unit} = await onRow('D225J', {world: arcStarWorld(), speed: 120, plan: ENTERED});
        await unit.panel.enterIdent('L', 'WPTAA');
        await unit.panel.ent();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);
        expect(fplIdents(unit)).toEqual(['WPTAA', ...ENTERED]); // Precondition
        await unit.panel.cursorTo('L', 'D225J');

        await unit.panel.clr();

        expect(unit.panel.focused('L').text).toBe('MOVE      ?');
    });

    // The separator: a blank on the two fixes of an arc, `.` on the other rows of a SID or STAR, `:` en route
    it('shows a blank after the number of the arc\'s fixes in a STAR', async () => {
        await onRow('WPTAA', {world: arcStarWorld({lead: true}), plan: LED});
        expect(left().slice(1).map(r => r.substring(2))).toEqual(['1.WPTAA  ', '2 ARCBG  ', '3 ARCEN  ', '4.FAFAA  ', '5:KPRC   ']);
    });

    // The rows below an open insert row are one number on, and the arc's fixes keep their blank
    it('keeps the blank on the arc\'s fixes while an entry is open above the arc', async () => {
        const {unit} = await onRow('ARCBG', {world: arcStarWorld({lead: true}), plan: LED});
        await unit.panel.inner('L', 1);
        expect(fplIdents(unit)).toEqual(LED); // Precondition: the insert row is not in the plan
        // Row 2 is the insert row, a leg of the STAR, with the first waypoint the knob offers
        expect(left().slice(1).map(r => r.substring(2))).toEqual(['1.WPTAA  ', '2.ABC    ', '3 ARCBG  ', '4 ARCEN  ', '6:KPRC   ']);
    });

    it('shows a blank after the number of the arc\'s fixes in a SID', async () => {
        await onRow('ARCBG', {world: arcStarWorld({type: 'SID'}), plan: ['KPRC', 'ARCBG', 'ARCEN', 'FAFAA']});
        expect([1, 3, 4, 5].map(i => left()[i].substring(2))).toEqual(['1:KPRC   ', '2 ARCBG  ', '3 ARCEN  ', '4.FAFAA  ']);
    });
});

// 6-21, 6-23: ENT on the header of a SID or STAR in FPL 0 opens APT 7 of its airport on the page of that procedure type.
// KPRC has SIDs and STARs, so APT 7 has two pages (APT+7) and the page shown tells the two apart (characterization, #557)
describe('FlightplanList, the SID and STAR headers (characterization)', () => {
    /**
     * sidStarWorld() with [ENRAA, KPRC] in FPL 0, so loading a procedure asks no question to add KPRC, and a second
     * airport KOTH that the APT pages show when the header is pressed
     */
    async function bootWithKprc(): Promise<HeadlessUnit> {
        const w = sidStarWorld({sids: ['DEP1'], stars: true});
        const koth = airport('KOTH', w.position.lat + 0.5, w.position.lon);
        const unit = await bootUnit({...w, facilities: [...w.facilities, koth], storage: savedFlightplan(0, [w.facilities[1], w.facilities[0]])});
        await settle(unit);
        return unit;
    }

    /** Shows the airport `ident` on the APT pages, chosen with the ident selector of APT 1 (3-42) */
    async function showOnAptPages(unit: HeadlessUnit, ident: string): Promise<void> {
        await unit.panel.selectPage('R', 'APT 1');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', ident);
        await unit.panel.cursor('R');
        expect(Screen.read().rows('R')[0]).toContain(ident); // Precondition
    }

    /**
     * Shows KOTH on the APT pages, then turns the left cursor on in FPL 0 and presses ENT on the procedure header
     * `header`, which opens APT 7 of the procedure's airport, not of the airport the APT pages showed
     */
    async function entOnHeader(unit: HeadlessUnit, header: string): Promise<void> {
        await showOnAptPages(unit, 'KOTH');
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', header);
        await unit.panel.ent();
    }

    it('CHANGE SID? opens APT 7 on its SID page', async () => {
        const unit = await bootWithKprc();
        await showOnAptPages(unit, 'KPRC');
        await unit.panel.selectPage('R', 'APT 6');
        await unit.panel.inner('R', 1); // the SID page
        await unit.panel.cursor('R');
        await unit.panel.ent(); // DEP1: the runway
        await unit.panel.ent(); // 09: the transition
        await unit.panel.ent(); // TRNAA: the waypoints
        await unit.panel.ent(); // LOAD IN FPL
        await vi.advanceTimersByTimeAsync(1000);
        expect(fplIdents(unit, 0)).toContain('SIDAB'); // Precondition: the SID is loaded

        await entOnHeader(unit, 'CHANGE SID?');

        expect(Screen.read().status().right).toBe('APT+7');
        expect(Screen.read().rows('R')[0]).toContain('KPRC');
        expect(Screen.read().rows('R')[1].trimEnd()).toBe('SELECT SID');
        expect(unit.errors).toEqual([]);
    });

    it('CHANGE STAR? opens APT 7 on its STAR page', async () => {
        const unit = await bootWithKprc();
        await showOnAptPages(unit, 'KPRC');
        await unit.panel.selectPage('R', 'APT 6');
        await unit.panel.inner('R', 2); // the STAR page
        await unit.panel.cursor('R');
        await unit.panel.ent(); // ARR1: the waypoints
        await unit.panel.ent(); // LOAD IN FPL
        await vi.advanceTimersByTimeAsync(1000);
        expect(fplIdents(unit, 0)).toContain('TRNAA'); // Precondition: the STAR is loaded

        await entOnHeader(unit, 'CHANGE Æ?'); // Æ is the font's STAR glyph (FlightplanList getTypeString)

        expect(Screen.read().status().right).toBe('APT+7');
        expect(Screen.read().rows('R')[0]).toContain('KPRC');
        expect(Screen.read().rows('R')[1].trimEnd()).toBe('SELECT STAR');
        expect(unit.errors).toEqual([]);
    });

    // As an approach's above: the KLN 89 trainer, 2026-12-28, for a STAR, a SID by the same rule. Æ is the font's STAR glyph
    describe.each([{type: 'SID', page: 1, ents: 4}, {type: 'Æ', page: 2, ents: 2}])('DELETE $type? under another page (#747)', ({type, page, ents}) => {
        it.each([
            {name: 'MSG MSG', keys: ['msg', 'msg']}, {name: 'ALT ALT', keys: ['alt', 'alt']}, {name: 'D-> CLR CLR', keys: ['dct', 'clr', 'clr']},
        ] as const)('stays open under $name, and CLR then gives CHANGE', async ({keys}) => {
            const unit = await bootWithKprc();
            await showOnAptPages(unit, 'KPRC');
            await unit.panel.selectPage('R', 'APT 6');
            await unit.panel.inner('R', page);
            await unit.panel.cursor('R');
            for (let i = 0; i < ents; i++) {
                await unit.panel.ent(); // the steps to LOAD IN FPL
            }
            await vi.advanceTimersByTimeAsync(1000);
            const loaded = fplIdents(unit, 0);
            await unit.panel.selectPage('L', 'FPL 0');
            await unit.panel.cursor('L');
            await unit.panel.cursorTo('L', `CHANGE ${type}?`);
            await unit.panel.clr();
            expect(unit.panel.focused('L').text.trim()).toBe(`DELETE ${type}?`); // Precondition
            for (const key of keys) {
                await unit.panel[key]();
                await vi.advanceTimersByTimeAsync(500);
            }
            expect(unit.panel.focused('L').text.trim()).toBe(`DELETE ${type}?`);
            await unit.panel.clr();
            expect(unit.panel.focused('L').text.trim()).toBe(`CHANGE ${type}?`);
            expect(fplIdents(unit, 0)).toEqual(loaded);
            expect(unit.errors).toEqual([]);
        });
    });
});

// The page the header opens takes the place of the right page, which gives an ident without a match up (#720). The KLN 89 trainer did that for
// the knobs (2026-12-31); that the procedure page counts too is our own decision
describe('FlightplanList, a procedure header over a VOR page with an ident without a match (#720)', () => {
    /** ENRAA and KPRC in FPL 0 with the procedure of APT 7 or APT 8 loaded, whose list is `page` clicks after APT 6 */
    async function loaded(page: number, enters: number): Promise<HeadlessUnit> {
        const position = approachWorld().north(40);
        const facilities = page === 3 ? approachWorld().facilities : sidStarWorld({sids: ['DEP1'], stars: true}).facilities;
        const [kprc, enraa] = facilities;
        const unit = await bootUnit({
            facilities: [...facilities, vor('NAA', position.lat + 0.1, position.lon)], position, storage: savedFlightplan(0, [enraa, kprc]),
            panelXml: panelXml(APR_ARM_SWITCH),
        });
        await settle(unit);
        await unit.panel.selectPage('R', page === 3 ? 'APT 8' : 'APT 6');
        await unit.panel.inner('R', page === 3 ? 0 : page);
        await unit.panel.cursor('R');
        for (let i = 0; i < enters; i++) {
            await unit.panel.ent();
        }
        await vi.advanceTimersByTimeAsync(1000);
        expect(unit.props.memory.fplPage.flightplans[0].getLegs().some(leg => leg.procedure !== undefined)).toBe(true); // Precondition
        if (Screen.read().status().right === 'CRSR') {
            await unit.panel.cursor('R');
        }
        return unit;
    }

    it.each([
        {header: 'CHANGE SID?', page: 1, enters: 4, opened: 'APT+7'},
        {header: 'CHANGE \u00C6?', page: 2, enters: 2, opened: 'APT+7'},
        {header: 'CHANGE APR?', page: 3, enters: 2, opened: 'APT 8'},
    ])('$header gives the last VOR matched back', async ({header, page, enters, opened}) => {
        const unit = await loaded(page, enters);
        await unit.panel.selectPage('R', 'VOR  ');
        expect(Screen.read().rows('R')[0]).toBe(' NAA D     '); // Precondition
        await unit.panel.cursor('R');
        await unit.panel.inner('R', 1);
        await unit.panel.cursor('R');
        expect(Screen.read().rows('R')[0]).toBe(' O         '); // Precondition
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', header);

        await unit.panel.ent();
        expect(Screen.read().status().right).toBe(opened); // Precondition
        await unit.panel.outer('R', 1);

        expect(Screen.read().status().right).toBe('VOR');
        expect(Screen.read().rows('R')[0]).toBe(' NAA D     ');
        expect(unit.errors).toEqual([]);
    });
});

// The KLN 89 trainer, 2026-12-27: its program clears the procedure with its last waypoint, so the header goes and the cursor is
// on the row that followed (docs/kln89-trainer-record.md). The KLN 90B's guide does not say (6-23, 6-24)
describe('FlightplanList, the last remaining waypoint of a SID or STAR deleted (#592)', () => {
    it.each([
        {name: 'STAR', page: 2, enters: 2, header: 'ARR1-\u00C6', legs: ['TRNAA', 'SIDAB'], followed: 'KPRC'},
        {name: 'SID', page: 1, enters: 4, header: 'DEP1-SID', legs: ['SIDAA', 'SIDAB', 'TRNAA'], followed: 'KOTH'},
    ])('takes the header of the $name with it, the cursor on the row that followed', async ({page, enters, header, legs, followed}) => {
        const w = sidStarWorld({sids: ['DEP1'], stars: true});
        const koth = airport('KOTH', w.position.lat + 0.5, w.position.lon); //behind KPRC, so that a row follows the SID too
        const unit = await bootUnit({...w, facilities: [...w.facilities, koth], storage: savedFlightplan(0, [w.facilities[1], w.facilities[0], koth])});
        await settle(unit);
        await unit.panel.selectPage('R', 'APT 1');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'KPRC');
        await unit.panel.cursor('R');
        await unit.panel.selectPage('R', 'APT 6');
        await unit.panel.inner('R', page);
        await unit.panel.cursor('R');
        for (let i = 0; i < enters; i++) {
            await unit.panel.ent();
        }
        await vi.advanceTimersByTimeAsync(1000);
        const procedure = () => unit.props.memory.fplPage.flightplans[0].getLegs().filter(leg => leg.procedure !== undefined).map(leg => leg.wpt.icaoStruct.ident);
        const loaded = procedure();
        expect([...loaded].sort()).toEqual([...legs].sort()); // Precondition
        const others = fplIdents(unit).filter(ident => !loaded.includes(ident));
        expect(others).toEqual(['ENRAA', 'KPRC', 'KOTH']); // Precondition
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');

        for (const ident of loaded.slice(1).reverse()) {
            await unit.panel.cursorTo('L', ident);
            await unit.panel.clr();
            await unit.panel.ent();
            await vi.advanceTimersByTimeAsync(500);
        }
        expect(procedure()).toEqual([loaded[0]]);
        expect(left().some(row => row.includes(header))).toBe(true);
        expect(fplIdents(unit)[fplIdents(unit).indexOf(loaded[0]) + 1]).toBe(followed); // Precondition

        await unit.panel.cursorTo('L', loaded[0]);
        await unit.panel.clr();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        expect(fplIdents(unit)).toEqual(others);
        expect(left().some(row => row.includes(header))).toBe(false);
        expect(unit.panel.focused('L').text.trim()).toBe(followed);
        expect(unit.errors).toEqual([]);
    });
});

// The KLN 90B's FPL 0 has no column label, for which the KLN 89 needs a row above a header that starts the plan. Line 1 is
// the place of DELETE FPL? (4-5) with every plan, and the plan starts below it whether it begins with a header or not
describe('FlightplanList, one waypoint of a STAR alone in FPL 0 (#634, a bug of the KLN 89)', () => {
    it('starts at the header right below line 1, with the cursor on and off', async () => {
        const w = sidStarWorld({sids: ['DEP1'], stars: true});
        const unit = await bootUnit({...w, storage: savedFlightplan(0, [w.facilities[1], w.facilities[0]])});
        await settle(unit);
        await unit.panel.selectPage('R', 'APT 1');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'KPRC');
        await unit.panel.cursor('R');
        await unit.panel.selectPage('R', 'APT 6');
        await unit.panel.inner('R', 2);
        await unit.panel.cursor('R');
        await unit.panel.ent();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.selectPage('L', 'FPL 0');
        expect(fplIdents(unit)).toEqual(['ENRAA', 'TRNAA', 'SIDAB', 'KPRC']); // Precondition
        expect(left()[0]).toBe('           ');
        await unit.panel.cursor('L');
        for (const ident of ['KPRC', 'SIDAB', 'ENRAA']) {
            await unit.panel.cursorTo('L', ident);
            await unit.panel.clr();
            await unit.panel.ent();
            await vi.advanceTimersByTimeAsync(500);
        }
        expect(fplIdents(unit)).toEqual(['TRNAA']);
        const rows = ['           ', ' ARR1-\u00C6    ', '  1.TRNAA  ', '  2:       ', '           ', '           '];
        await unit.panel.outer('L', 2); // off the header, which the cursor turns into CHANGE STAR?
        expect(left()).toEqual(rows);
        await unit.panel.cursor('L');
        await vi.advanceTimersByTimeAsync(1000);
        expect(left()).toEqual(rows);
        expect(unit.errors).toEqual([]);
    });
});
