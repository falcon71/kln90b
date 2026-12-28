import {afterEach, describe, expect, it, vi} from 'vitest';
import {flashLooks, mainPage, powerCycleToFrame, poweredUnit, poweredUnitWithoutFix, startedUnit} from '../harness/pages';
import {HeadlessUnit} from '../harness/boot';
import {PageProps} from '../../src/pages/Page';
import {Set12Page} from '../../src/pages/Set12Page';

const KEY = 'KLN89.TEST.profile_1.';
const DOTS = '.'.repeat(23);
/** The dot column of the page bar over SET */
const SET_BAR = 136;

afterEach(() => {
    vi.restoreAllMocks();
});

/** From the frame at NAV 1 to SET 1, and the inner knob back one page: SET 12 */
async function toSet12(unit: HeadlessUnit): Promise<void> {
    unit.panel.outer(3);
    unit.panel.inner(-1);
    await unit.ticks();
}

async function set12Unit(options: Parameters<typeof poweredUnit>[0] = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await poweredUnit(options);
    await toSet12(booted.unit);
    return booted;
}

/** The page area's rows */
function page(unit: HeadlessUnit): string[] {
    return unit.screen.text().map(row => row.substring(7));
}

/** Advances by calculation ticks until the receiver has a fix; the seconds it took, or null within the cap */
async function secondsToFix(unit: HeadlessUnit, props: PageProps, capSeconds: number): Promise<number | null> {
    for (let s = 1; s <= capSeconds; s++) {
        await unit.advance(1000);
        if (props.gps.isValid()) {
            return s;
        }
    }
    return null;
}

describe('SET 12', () => {
    it('follows SET 11 and wraps on to SET 1, and back', async () => {
        const {unit} = await poweredUnit();
        unit.panel.outer(3);
        unit.panel.inner(10);
        await unit.ticks();
        expect(unit.screen.text()[3].substring(0, 6)).toBe('SET 11');
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[3].substring(0, 6)).toBe('SET 12');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set12Page);
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[3].substring(0, 6)).toBe('SET 1 ');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(unit.screen.text()[3].substring(0, 6)).toBe('SET 12');
    });

    it('shows the heading and the acquisition setting, Fast by default', async () => {
        const {unit} = await set12Unit();
        expect(unit.screen.text()).toEqual([
            '--.-nm|SIM SETTINGS    ',
            '------|GPS Acq: Fast   ',
            '   Leg|                ',
            'SET 12|                ',
        ]);
        expect(unit.screen.mask()).toEqual([DOTS, DOTS, DOTS, DOTS]);
        expect(unit.screen.pageBarColumn()).toBe(SET_BAR);
        expect(unit.errors).toEqual([]);
    });

    it('puts the cursor on the select, in the look of a data field, and walks Fast and Real with the inner knob, wrapping', async () => {
        const {unit} = await set12Unit();
        unit.panel.crsr();
        let looks = await flashLooks(unit);
        expect(looks.text[1]).toBe('------|GPS Acq: Fast   ');
        expect(looks.lit[1]).toBe('................UUUU...');
        expect(looks.dark[1]).toBe('................uuuu...');
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)[1]).toBe('GPS Acq: Real   ');
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)[1]).toBe('GPS Acq: Fast   ');
        unit.panel.inner(-1);
        await unit.ticks();
        expect(page(unit)[1]).toBe('GPS Acq: Real   ');
        unit.panel.outer(1);
        unit.panel.outer(-1);
        unit.panel.ent();
        unit.panel.clr();
        looks = await flashLooks(unit);
        expect(looks.text[1]).toBe('------|GPS Acq: Real   ');
    });

    it('saves Fast and starts the search from the true state at once: a fix in under 30 s', async () => {
        const {unit, props} = await poweredUnitWithoutFix();
        await toSet12(unit);
        // The control: the same unit without the switch has no fix after 30 s
        expect(props.gps.isValid()).toBe(false);
        const startFast = vi.spyOn(props.gps, 'startFast');
        unit.panel.crsr();
        unit.panel.inner(1);
        expect(startFast).toHaveBeenCalledTimes(1);
        expect(props.userSettings.getSetting('fastGpsAcquisition').get()).toBe(true);
        expect(unit.storage()[KEY + 'fastGpsAcquisition']).toBe(true);
        const seconds = await secondsToFix(unit, props, 30);
        expect(seconds).not.toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it('has no fix after 30 s without the switch', async () => {
        const {unit, props} = await poweredUnitWithoutFix();
        await toSet12(unit);
        expect(await secondsToFix(unit, props, 30)).toBeNull();
    });

    it('keeps the setting over a power cycle, and the unit that powers on with it has its fix in under 30 s', async () => {
        const {unit} = await set12Unit({fastGps: false});
        unit.panel.crsr();
        unit.panel.inner(1);
        await powerCycleToFrame(unit);
        await toSet12(unit);
        expect(page(unit)[1]).toBe('GPS Acq: Fast   ');
        expect(unit.storage()[KEY + 'fastGpsAcquisition']).toBe(true);

        // A unit that starts cold, without an almanac, with the stored setting: its fix is there within 30 s of the end of the start-up
        const started = await startedUnit({fastGps: true, almanac: false});
        expect(await secondsToFix(started.unit, started.props, 30)).not.toBeNull();
    });

    it('has its fix within 30 s in a cold start on an empty storage, because Fast is the default (#640)', async () => {
        const started = await startedUnit({almanac: false});
        expect(await secondsToFix(started.unit, started.props, 30)).not.toBeNull();
    });

    it('has no fix within 30 s in a cold start with Real stored', async () => {
        const started = await startedUnit({fastGps: false, almanac: false});
        expect(await secondsToFix(started.unit, started.props, 30)).toBeNull();
    });

    it('only saves when it is switched back to Real', async () => {
        const {unit, props} = await set12Unit({fastGps: true});
        expect(page(unit)[1]).toBe('GPS Acq: Fast   ');
        const startFast = vi.spyOn(props.gps, 'startFast');
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)[1]).toBe('GPS Acq: Real   ');
        expect(startFast).not.toHaveBeenCalled();
        expect(props.userSettings.getSetting('fastGpsAcquisition').get()).toBe(false);
        expect(unit.storage()[KEY + 'fastGpsAcquisition']).toBe(false);
    });
});
