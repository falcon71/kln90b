import {describe, expect, it} from 'vitest';
import {HeadlessUnit} from '../harness/boot';
import {loseFix, mainPage, powerCycleToFrame, poweredUnit} from '../harness/pages';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {CALC_TICK, moveAircraft} from '../harness/nearest';
import {PageProps} from '../../src/pages/Page';
import {EVT_SCAN_LEFT, EVT_SCAN_RIGHT} from '../../src/HEvents';
import {PAGE_TREE} from '../../src/pages/PageTrees';
import {PageSlot} from '../../src/pages/PageTreeController';
import {PAGE_TYPES} from '../../src/Screen';
import {Nav4Page} from '../../src/pages/Nav4Page';
import {Apt7Page} from '../../src/pages/Apt7Page';

/**
 * The id in row 4 and the bar column of the screen. NAV 4 has neither (design of session 12, section 7): it is named
 * by its class
 */
function shown(unit: HeadlessUnit): [string, number | null] {
    if (mainPage(unit).getPage() instanceof Nav4Page) {
        return ['NAV 4 ', unit.screen.pageBarColumn()];
    }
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

    it('shows APT 7', async () => {
        const unit = await powered();
        unit.panel.outer(-6);
        unit.panel.inner(-2);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Apt7Page);
        //No airport in the unit's database: the ident without a match (design of session 20, section 5.2)
        expect(unit.screen.text()).toEqual([
            '--.-nm|                ',
            '------|  No Matching   ',
            '   Leg|   Waypoint     ',
            'APT 7 |                ',
        ]);
    });
});

/** The class in the slot of NAV 4 */
const NAV4_SLOT = PAGE_TREE[PAGE_TYPES.indexOf('NAV')][3] as PageSlot;

/**
 * Gives the slot of NAV 4 a test predicate of its availability for the time of the test, and puts back what the class
 * had: NAV 4's own (Nav4Page.isAvailable)
 */
async function withNav4Availability(available: () => boolean, test: () => Promise<void>): Promise<void> {
    const own = Object.getOwnPropertyDescriptor(NAV4_SLOT, 'isAvailable');
    Object.defineProperty(NAV4_SLOT, 'isAvailable', {value: () => available(), configurable: true, writable: true});
    try {
        await test();
    } finally {
        if (own === undefined) {
            delete (NAV4_SLOT as { isAvailable?: unknown }).isAvailable;
        } else {
            Object.defineProperty(NAV4_SLOT, 'isAvailable', own);
        }
    }
}

describe('a page that is not available (NAV 4 in TK up without a track: the KLN 89 trainer, 2026-12-08, F7; design of session 12, section 8.3)', () => {
    it('passes over a page that is not available', async () => {
        let available = true;
        await withNav4Availability(() => available, async () => {
            const unit = await powered();
            // Available, NAV 4 is in the cycle
            unit.panel.inner(3);
            await unit.ticks();
            expect(shown(unit)[0]).toBe('NAV 4 ');

            // Shown when it becomes unavailable, it stays (design of session 12, section 8.3)
            available = false;
            await unit.ticks();
            expect(shown(unit)[0]).toBe('NAV 4 ');

            // The outer knob passes the NAV type while its page is NAV 4: ACT to FPL and FPL to ACT
            unit.panel.outer(1);
            await unit.ticks();
            expect(shown(unit)[0]).toBe('FPL 0 ');
            unit.panel.outer(-1);
            await unit.ticks();
            expect(shown(unit)[0]).toBe('ACT   ');
            unit.panel.outer(1);
            await unit.ticks();
            expect(shown(unit)[0]).toBe('FPL 0 ');

            // Available again, the NAV type is back with NAV 4
            available = true;
            unit.panel.outer(-1);
            await unit.ticks();
            expect(shown(unit)[0]).toBe('NAV 4 ');

            // The inner knob: NAV 3 to NAV 1 clockwise (the trainer), and NAV 1 to NAV 3 counterclockwise (a call of the
            // design, section 8.3: the trainer turned it clockwise)
            available = false;
            unit.panel.inner(-1);
            await unit.ticks();
            expect(shown(unit)[0]).toBe('NAV 3 ');
            unit.panel.inner(1);
            await unit.ticks();
            expect(shown(unit)[0]).toBe('NAV 1 ');
            unit.panel.inner(-1);
            await unit.ticks();
            expect(shown(unit)[0]).toBe('NAV 3 ');
            // With NAV 1 remembered, the outer knob stops at the NAV type again
            unit.panel.inner(1);
            unit.panel.outer(1);
            unit.panel.outer(-1);
            await unit.ticks();
            expect(shown(unit)[0]).toBe('NAV 1 ');
            expect(unit.errors).toEqual([]);
        });
    });
});

describe('NAV 4 in TK up without a track (the KLN 89 trainer, 2026-12-08, F7; KLN 89 3-43; design of session 12, section 8.3)', () => {
    /**
     * The aircraft flies due north at the groundspeed for the calculation ticks, moved in the sim every calculation tick
     * by the distance of one second, so that the receiver measures a track
     */
    async function fly(unit: HeadlessUnit, props: PageProps, kt: number, calculationTicks: number = 3): Promise<void> {
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', kt);
        for (let i = 0; i < calculationTicks; i++) {
            moveAircraft(props.gps.coords.lat + kt / 3600 / 60, props.gps.coords.lon);
            await unit.ticks(CALC_TICK);
        }
    }

    it('NAV 4 leaves the page cycle in TK up without a track', async () => {
        const {unit, props} = await poweredUnit();
        await unit.ticks(CALC_TICK);
        expect(props.gps.isValid()).toBe(true);
        const orientation = props.userSettings.getSetting('nav4Orientation');
        orientation.set('TK');
        // At 1 kt the unit has no track (the trainer: `TK ---` on NAV 1 at its 1 and 2 kt)
        await fly(unit, props, 1);
        expect(props.gps.getTrackTrueRespectingGroundspeed()).toBe(null);
        expect(Nav4Page.isAvailable(props)).toBe(false);

        // The inner knob: NAV 1 counterclockwise passes NAV 4 to NAV 3 (a call, the reverse of the trainer's), NAV 3
        // clockwise passes it to NAV 1 (the trainer)
        unit.panel.inner(-1);
        await unit.ticks();
        expect(shown(unit)[0]).toBe('NAV 3 ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(shown(unit)[0]).toBe('NAV 1 ');

        // North up and DTK up need no track: NAV 4 is in the cycle
        orientation.set('N');
        expect(Nav4Page.isAvailable(props)).toBe(true);
        orientation.set('DTK');
        expect(Nav4Page.isAvailable(props)).toBe(true);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(shown(unit)[0]).toBe('NAV 4 ');

        // TK up chosen on NAV 4 at 1 kt: it stays shown (design 8.3)
        orientation.set('TK');
        await unit.ticks(CALC_TICK);
        expect(shown(unit)[0]).toBe('NAV 4 ');
        // The inner knob leaves it both ways and does not come back
        unit.panel.inner(1);
        await unit.ticks();
        expect(shown(unit)[0]).toBe('NAV 1 ');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(shown(unit)[0]).toBe('NAV 3 ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(shown(unit)[0]).toBe('NAV 1 ');

        // NAV 4 remembered as NAV's page: the outer knob passes the NAV type, ACT to FPL and FPL to ACT (the trainer)
        orientation.set('N');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(shown(unit)[0]).toBe('NAV 4 ');
        orientation.set('TK');
        unit.panel.outer(1);
        await unit.ticks();
        expect(shown(unit)[0]).toBe('FPL 0 ');
        unit.panel.outer(-1);
        await unit.ticks();
        expect(shown(unit)[0]).toBe('ACT   ');
        unit.panel.outer(1);
        await unit.ticks();
        expect(shown(unit)[0]).toBe('FPL 0 ');

        // At 10 kt NAV 4 is back (the trainer, fu-tk-gs10)
        await fly(unit, props, 10);
        expect(props.gps.getTrackTrueRespectingGroundspeed()).not.toBe(null);
        unit.panel.outer(-1);
        await unit.ticks();
        expect(shown(unit)[0]).toBe('NAV 4 ');
        expect(unit.errors).toEqual([]);
    });

    it('the line is 2 kt, and a track needs a fix (KLN 89 3-43: track up from 2 knots; the trainer\'s 2 kt were its SET 1 input, which the unit read as 0kt)', async () => {
        const {unit, props} = await poweredUnit();
        await unit.ticks(CALC_TICK);
        props.userSettings.getSetting('nav4Orientation').set('TK');
        await fly(unit, props, 1.9);
        expect(Nav4Page.isAvailable(props)).toBe(false);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(shown(unit)[0]).toBe('NAV 3 ');

        await fly(unit, props, 2);
        expect(Nav4Page.isAvailable(props)).toBe(true);
        unit.panel.inner(1);
        await unit.ticks();
        expect(shown(unit)[0]).toBe('NAV 4 ');

        // Without a fix there is no track, though the receiver keeps its groundspeed and track (the map's rule)
        unit.panel.inner(-1);
        await unit.ticks();
        expect(shown(unit)[0]).toBe('NAV 3 ');
        await fly(unit, props, 10);
        loseFix(props);
        expect(props.gps.getTrackTrueRespectingGroundspeed()).not.toBe(null);
        expect(Nav4Page.isAvailable(props)).toBe(false);
        unit.panel.inner(1);
        await unit.ticks();
        expect(shown(unit)[0]).toBe('NAV 1 ');
        expect(unit.errors).toEqual([]);
    });
});
