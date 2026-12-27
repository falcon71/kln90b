import {describe, expect, it} from 'vitest';
import {HeadlessUnit} from '../harness/boot';
import {loseFix, mainPage, powerCycleToFrame, poweredUnit} from '../harness/pages';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {CALC_TICK, moveAircraft} from '../harness/nearest';
import {mapRows} from '../harness/render/map';
import {PageProps} from '../../src/pages/Page';
import {EVT_SCAN_LEFT, EVT_SCAN_RIGHT} from '../../src/HEvents';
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

/** A map without a lit pixel */
const EMPTY_MAP = Array(40).fill('.'.repeat(112));

describe('NAV 4 in TK up without a track is selected as any other page, with an empty map (#626: the program of the KLN 89 trainer, 2026-12-27; a real KLN 89B at rest shows such a NAV 4, its orientation not seen, "KLN-89B Approach programming", 05:22)', () => {
    /** A powered unit at rest with TK up chosen, NAV 1 shown */
    async function atRestInTkUp(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const booted = await poweredUnit();
        await booted.unit.ticks(CALC_TICK);
        booted.props.userSettings.getSetting('nav4Orientation').set('TK');
        expect(booted.props.gps.isValid()).toBe(true);
        expect(booted.props.gps.getTrackTrueRespectingGroundspeed()).toBe(null);
        return booted;
    }

    it('the inner knob stops at NAV 4 both ways', async () => {
        const {unit} = await atRestInTkUp();
        const walk: string[] = [];
        for (const direction of [1, 1, 1, 1, -1, -1]) {
            unit.panel.inner(direction);
            await unit.ticks();
            walk.push(shown(unit)[0]);
        }
        expect(walk).toEqual(['NAV 2 ', 'NAV 3 ', 'NAV 4 ', 'NAV 1 ', 'NAV 4 ', 'NAV 3 ']);
        expect(unit.errors).toEqual([]);
    });

    it('the outer knob comes back to the NAV type left on NAV 4, both ways', async () => {
        const {unit} = await atRestInTkUp();
        unit.panel.inner(-1);
        const walk: string[] = [];
        for (const direction of [1, -1, -1, 1]) {
            unit.panel.outer(direction);
            await unit.ticks();
            walk.push(shown(unit)[0]);
        }
        expect(walk).toEqual(['FPL 0 ', 'NAV 4 ', 'ACT   ', 'NAV 4 ']);
        expect(unit.errors).toEqual([]);
    });

    it('shows the status column and the range beside an empty map, and its menu brings the map back', async () => {
        const {unit, props} = await atRestInTkUp();
        props.userSettings.getSetting('nav4Range').set(5);
        unit.panel.inner(-1);
        await unit.ticks(2 * CALC_TICK);
        expect(mapRows()).toEqual(EMPTY_MAP);
        expect(unit.screen.text().map(row => row.substring(0, 6))).toEqual(['--.-nm', '------', '   Leg', '>  0kt']);
        expect(unit.screen.mapText()[3].trim()).toBe('5');

        // Menu?, the orientation, one step from TK up to north up, and the menu closed
        unit.panel.crsr();
        unit.panel.outer(-1);
        unit.panel.ent();
        unit.panel.outer(3);
        unit.panel.inner(1);
        unit.panel.crsr();
        await unit.ticks(2 * CALC_TICK);
        expect(props.userSettings.getSetting('nav4Orientation').get()).toBe('N');
        expect(mapRows()).not.toEqual(EMPTY_MAP);
        expect(unit.errors).toEqual([]);
    });

    it('is selected without a fix, too', async () => {
        const {unit, props} = await atRestInTkUp();
        loseFix(props);
        unit.panel.inner(-1);
        await unit.ticks(2 * CALC_TICK);
        expect(shown(unit)[0]).toBe('NAV 4 ');
        expect(mapRows()).toEqual(EMPTY_MAP);
        expect(unit.errors).toEqual([]);
    });

    it('the map is there from 2 kt (KLN 89 3-43)', async () => {
        const {unit, props} = await atRestInTkUp();
        unit.panel.inner(-1);
        /** The aircraft flies due north for three calculation ticks, moved in the sim by the distance of one second each */
        const fly = async (kt: number) => {
            coreSimEnv().sim.set('GROUND VELOCITY', 'knots', kt);
            for (let i = 0; i < 3; i++) {
                moveAircraft(props.gps.coords.lat + kt / 3600 / 60, props.gps.coords.lon);
                await unit.ticks(CALC_TICK);
            }
            await unit.ticks(CALC_TICK);
        };
        await fly(1.9);
        expect(mapRows()).toEqual(EMPTY_MAP);
        await fly(2);
        expect(mapRows()).not.toEqual(EMPTY_MAP);
        expect(unit.errors).toEqual([]);
    });
});
