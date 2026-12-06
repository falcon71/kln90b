import {describe, expect, it} from 'vitest';
import {HeadlessUnit} from '../harness/boot';
import {powerCycleToFrame, poweredUnit} from '../harness/pages';
import {EVT_SCAN_LEFT, EVT_SCAN_RIGHT} from '../../src/HEvents';

const FIELD = '>Not built yet  ';

/** The id in row 4 and the bar column of the screen */
function shown(unit: HeadlessUnit): [string, number | null] {
    return [unit.screen.text()[3].substring(0, 6), unit.screen.pageBarColumn()];
}

async function powered(): Promise<HeadlessUnit> {
    return (await poweredUnit()).unit;
}

describe('the outer knob', () => {
    it('selects the next page type from NAV 1, only after the tick', async () => {
        const unit = await powered();
        unit.panel.outer(1);
        expect(shown(unit)).toEqual(['NAV 1 ', 91]);
        await unit.ticks();
        expect(shown(unit)).toEqual(['FPL 0 ', 106]);
        expect(unit.errors).toEqual([]);
    });

    it('walks all page types and wraps at both ends', async () => {
        const unit = await powered();
        const ids: [string, number | null][] = [];
        for (let i = 0; i < 11; i++) {
            unit.panel.outer(1);
            await unit.ticks();
            ids.push(shown(unit));
        }
        //Without a user waypoint the USR type shows USR 0 (spec of session 6, section 6.1)
        expect(ids).toEqual([
            ['FPL 0 ', 106], ['CAL 1 ', 121], ['SET 1 ', 136], ['OTH 1 ', 151], ['APT 1 ', 1], ['VOR 1 ', 16],
            ['NDB 1 ', 31], ['INT 1 ', 46], ['USR 0 ', 61], ['ACT   ', 76], ['NAV 1 ', 91],
        ]);
        unit.panel.outer(5);
        await unit.ticks();
        expect(shown(unit)).toEqual(['APT 1 ', 1]);
        unit.panel.outer(-1);
        await unit.ticks();
        expect(shown(unit)).toEqual(['OTH 1 ', 151]);
        unit.panel.outer(1);
        await unit.ticks();
        expect(shown(unit)).toEqual(['APT 1 ', 1]);
    });
});

describe('the inner knob', () => {
    it('walks the pages of a type and wraps', async () => {
        const unit = await powered();
        unit.panel.inner(1);
        await unit.ticks();
        expect(shown(unit)[0]).toBe('NAV 2 ');
        unit.panel.inner(3);
        await unit.ticks();
        expect(shown(unit)[0]).toBe('NAV 1 ');
        unit.panel.outer(1);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(shown(unit)[0]).toBe('FPL 25');
    });

    it('changes nothing on ACT', async () => {
        const unit = await powered();
        unit.panel.outer(-1);
        await unit.ticks();
        expect(shown(unit)).toEqual(['ACT   ', 76]);
        unit.panel.inner(1);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(shown(unit)).toEqual(['ACT   ', 76]);
    });

    it('does nothing while the knob is pulled out', async () => {
        const unit = await powered();
        const before = unit.screen.text();
        unit.panel.pullScan();
        unit.panel.inner(1);
        unit.panel.send(EVT_SCAN_LEFT);
        unit.panel.send(EVT_SCAN_RIGHT);
        await unit.ticks(2);
        expect(unit.screen.text()).toEqual(before);
        expect(shown(unit)).toEqual(['NAV 1 ', 91]);
    });
});

describe('the pages of a type', () => {
    it('remembers the page of a type, and forgets it at a power cycle', async () => {
        const unit = await powered();
        unit.panel.inner(2);
        unit.panel.outer(1);
        await unit.ticks();
        expect(shown(unit)[0]).toBe('FPL 0 ');
        unit.panel.outer(-1);
        await unit.ticks();
        expect(shown(unit)[0]).toBe('NAV 3 ');

        // A type other than the start type, so that the start page's own reset cannot hide a memory that survives
        unit.panel.outer(1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(shown(unit)[0]).toBe('FPL 1 ');

        await powerCycleToFrame(unit);
        expect(shown(unit)[0]).toBe('NAV 1 ');
        unit.panel.outer(1);
        await unit.ticks();
        expect(shown(unit)[0]).toBe('FPL 0 ');
    });

    it('shows the placeholder on SET 3', async () => {
        const unit = await powered();
        unit.panel.outer(3);
        unit.panel.inner(2);
        await unit.ticks();
        expect(unit.screen.text()).toEqual([
            '--.-nm|                ',
            '------|                ',
            '   Leg|' + FIELD,
            'SET 3 |                ',
        ]);
    });
});
