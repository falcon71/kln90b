import {describe, expect, it} from 'vitest';
import {HeadlessUnit} from '../../harness/boot';
import {TimeStamp} from '@klncore/data/Time';
import {mainPage, poweredUnit, poweredUnitWithoutFix, powerCycleToFrame} from '../../harness/pages';
import {showPage, testFacility} from '../../harness/waypointPages';
import {testDatabase} from '../../harness/navdata';
import {setFlightplan} from '../../harness/flightplan';
import {directTo, temporary, waypointAt} from '../../harness/navigation';
import {addUserWaypoint} from '../../harness/userWaypoints';
import {typeIdent} from '../../harness/identEntry';
import {CALC_TICK} from '../../harness/nearest';
import {cursorCells, page} from '../../harness/trip';
import {PageProps} from '../../../src/pages/Page';
import {LCL_INDEX, ZONES} from '../../../src/data/Timezones';
import {moveUserWaypoint} from '../../../src/data/UserWaypointCreation';

/*
 * CAL 8, sunrise and sunset (4-29, 4-30, figures 4-93 to 4-96; the KLN 89 trainer, 2026-12-09,
 * report-session-15-cal.md, section 9, and 2026-10-17 and 2026-11-26; design of session 15, sections 3a and 12). Cells
 * are the screen's, 0 to 22; the page area is 7 to 22.
 *
 * The unit has the fix at HOME on 01 JUN 2026 at 12:00 UTC, FPL 0 BAE KLIT active, so its destination is KLIT (ADAMS
 * FIELD, LITTLE ROCK, N 34 43.74 W 92 13.47). The times are literals: the core's algorithm (held against the almanac
 * in klncore's Sun.test.ts) truncated to the minute, each within a minute of the U.S. Naval Observatory's almanac
 * (aa.usno.navy.mil, "Sun and Moon rise/set for one day" at tz=0, fetched 2026-12-09): KLIT on 01 JUN 2026 rise 10:57
 * and set 01:16 UTC, on 21 JUN 2026 rise 10:56 and set 01:25 UTC. The rise of 01 JUN, 10:56.98 UTC, tells the
 * truncation from a rounding; it lies about a second before the minute, so a change of the core's moment of the date
 * (#581) can move it. A zone shifts the hhmm by its offset whatever the time of day, so the expectations in
 * other zones are these literals shifted by hand.
 */

const CST = ZONES.findIndex(zone => zone.code === 'CST');
const CDT = ZONES.findIndex(zone => zone.code === 'CDT');
const EDT = ZONES.findIndex(zone => zone.code === 'EDT');
const EST = ZONES.findIndex(zone => zone.code === 'EST');

/** KLIT on 01 JUN 26 in CST (UTC-6): rise 10:56.98 UTC, set 01:16.2 UTC, truncated (USNO 10:57 and 01:16) */
const KLIT_JUN01_CST = ['SUNRISE   0456  ', 'SUNSET    1916  '];
/** KLIT on 21 JUN 26 in CDT (UTC-5): rise 10:55.9 UTC, set 01:25.1 UTC, truncated (USNO 10:56 and 01:25) */
const KLIT_JUN21_CDT = ['SUNRISE   0555  ', 'SUNSET    2025  '];

/**
 * A powered unit over the test database with FPL 0 BAE KLIT active and the system zone given, at CAL 8
 * @param systemZone SET 2's zone, CST when not given
 */
async function cal8Unit(systemZone: number = CST): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const {unit, props} = await poweredUnit({facilities: testDatabase()});
    props.timezones.setIndex(systemZone);
    setFlightplan(props, 0, [testFacility('BAE', 'V'), testFacility('KLIT', 'A')]);
    await unit.ticks(2 * CALC_TICK);
    await showPage(unit, 'CAL', 8);
    await unit.ticks();
    return {unit, props};
}

/** Enters a date in the date field under the cursor, from the first click of each part, and ENT */
async function enterDate(unit: HeadlessUnit, day: number, month: number, yearTens: number, yearOnes: number): Promise<void> {
    unit.panel.inner(day);
    unit.panel.outer(1);
    unit.panel.inner(month + 1);
    unit.panel.outer(1);
    unit.panel.inner(yearTens + 1);
    unit.panel.outer(1);
    unit.panel.inner(yearOnes + 1);
    await unit.ticks();
    unit.panel.ent();
    await unit.ticks();
}

/** Types an ident into the waypoint field under the cursor, ENT, and approves the waypoint with the second ENT */
async function enterWaypoint(unit: HeadlessUnit, ident: string): Promise<void> {
    await typeIdent(unit, ident, 0, 7);
    unit.panel.ent();
    await unit.ticks();
    unit.panel.ent();
    await unit.ticks();
}

describe('CAL 8, sunrise and sunset', () => {
    it('shows the destination, today and the system zone at its first view, with the page id CAL 8', async () => {
        const {unit} = await cal8Unit();
        expect(page(unit)).toEqual(['KLIT            ', '01 JUN 26  CST  ', ...KLIT_JUN01_CST]);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('CAL 8 ');
        expect(unit.errors).toEqual([]);
    });

    it('shows a waypoint on a date entered in a zone of its own: KLIT on 21 JUN 26 in CDT', async () => {
        const {unit} = await cal8Unit();
        unit.panel.crsr();
        unit.panel.outer(1);
        await enterDate(unit, 21, 5, 2, 6);
        // ENT moved the cursor to the zone: CST to CDT is the next zone
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)).toEqual(['KLIT            ', '21 JUN 26  CDT  ', ...KLIT_JUN21_CDT]);
    });

    it('lands on the waypoint and walks Leg, the waypoint, the date and the zone, stopping at both ends', async () => {
        const {unit} = await cal8Unit();
        unit.panel.crsr();
        const cells: string[][] = [await cursorCells(unit)];
        for (const direction of [-1, -1, 1, 1, 1, 1] as const) {
            unit.panel.outer(direction);
            cells.push(await cursorCells(unit));
        }
        expect(cells).toEqual([['r0 7-11'], ['r2 3-5'], ['r2 3-5'], ['r0 7-11'], ['r1 7-15'], ['r1 18-20'], ['r1 18-20']]);
    });
});

describe('CAL 8, the waypoint', () => {
    it('follows the destination of FPL 0 while none is entered, and the target of a Direct To off the plan', async () => {
        const {unit, props} = await cal8Unit();
        setFlightplan(props, 0, [testFacility('BAE', 'V'), testFacility('LWSK', 'A')]);
        await unit.ticks(2 * CALC_TICK);
        expect(page(unit)[0]).toBe('LWSK            ');
        directTo(props, {lat: 47, lon: 8}, waypointAt('OFFPL', {lat: 47.5, lon: 8.5}));
        await unit.ticks(2 * CALC_TICK);
        expect(page(unit)[0]).toBe('OFFPL           ');
    });

    it('shows the destination, not the active waypoint: FPL 0 BAE KLIT LWSK with KLIT active', async () => {
        const {unit, props} = await cal8Unit();
        setFlightplan(props, 0, [testFacility('BAE', 'V'), testFacility('KLIT', 'A'), testFacility('LWSK', 'A')]);
        await unit.ticks(2 * CALC_TICK);
        // The engine activates the nearest leg, KLIT LWSK; a Direct To to KLIT of the plan makes it the active waypoint
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary({lat: 47, lon: 8}), 1);
        await unit.ticks(2 * CALC_TICK);
        expect(props.memory.nav.activeWaypoint.getActiveWpt()?.icaoStruct.ident).toBe('KLIT');
        // LWSK, N 41 57.67 E 21 37.27, on 01 JUN in CST: 03:00 and 18:01 UTC
        expect(page(unit)).toEqual(['LWSK            ', '01 JUN 26  CST  ', 'SUNRISE   2100  ', 'SUNSET    1201  ']);
    });

    it('keeps an entered waypoint over a change of the destination; the approval moves the cursor to the date', async () => {
        const {unit, props} = await cal8Unit();
        unit.panel.crsr();
        await enterWaypoint(unit, 'TRA');
        expect(page(unit)[0]).toBe('TRA             ');
        expect(await cursorCells(unit)).toEqual(['r1 7-15']);
        // TRA, N 47 41.37 E 8 26.22, in CST: far from KLIT's times
        expect(page(unit).slice(2)).not.toEqual(KLIT_JUN01_CST);
        setFlightplan(props, 0, [testFacility('BAE', 'V'), testFacility('LWSK', 'A')]);
        await unit.ticks(2 * CALC_TICK);
        expect(props.memory.nav.activeWaypoint.getDestination()?.icaoStruct.ident).toBe('LWSK');
        // TRA's field and times on 01 JUN in CST (03:32 and 19:15 UTC), not LWSK's (2100 and 1201)
        expect(page(unit)).toEqual(['TRA             ', '01 JUN 26  CST  ', 'SUNRISE   2132  ', 'SUNSET    1315  ']);
    });

    it('turns the field empty and both times Never when its user waypoint is deleted on OTH 4, also over a new destination', async () => {
        const {unit, props} = await cal8Unit();
        const sunw = addUserWaypoint(props, 'SUNW', 34.729, -92.2245);
        props.memory.cal.cal8Wpt = sunw;
        props.memory.cal.cal8Entered = true;
        await unit.ticks();
        // SUNW lies on KLIT: KLIT's times
        expect(page(unit)).toEqual(['SUNW            ', '01 JUN 26  CST  ', ...KLIT_JUN01_CST]);
        await showPage(unit, 'OTH', 4);
        unit.panel.crsr();
        await unit.ticks();
        // SUNW is the only row of the list
        unit.panel.clr();
        await unit.ticks();
        unit.panel.ent();
        await unit.ticks();
        expect(props.facilityRepository.get(sunw.icaoStruct)).toBeUndefined();
        unit.panel.crsr();
        await showPage(unit, 'CAL', 8);
        await unit.ticks();
        expect(page(unit)).toEqual(['_____           ', '01 JUN 26  CST  ', 'SUNRISE  Never  ', 'SUNSET   Never  ']);
        setFlightplan(props, 0, [testFacility('BAE', 'V'), testFacility('LWSK', 'A')]);
        await unit.ticks(2 * CALC_TICK);
        expect(page(unit)[0]).toBe('_____           ');
        expect(unit.errors).toEqual([]);
    });

    it('turns the field empty at once when its user waypoint goes while CAL 8 shows', async () => {
        const {unit, props} = await cal8Unit();
        const sunw = addUserWaypoint(props, 'SUNW', 34.729, -92.2245);
        props.memory.cal.cal8Wpt = sunw;
        props.memory.cal.cal8Entered = true;
        await unit.ticks();
        props.facilityRepository.remove(sunw.icaoStruct);
        await unit.ticks();
        expect(page(unit)).toEqual(['_____           ', '01 JUN 26  CST  ', 'SUNRISE  Never  ', 'SUNSET   Never  ']);
        expect(unit.errors).toEqual([]);
    });

    it('follows its user waypoint moved as USR 1 moves it', async () => {
        const {unit, props} = await cal8Unit();
        const sunw = addUserWaypoint(props, 'SUNW', 47, 8);
        props.memory.cal.cal8Wpt = sunw;
        props.memory.cal.cal8Entered = true;
        await unit.ticks();
        expect(page(unit).slice(2)).not.toEqual(KLIT_JUN01_CST);
        moveUserWaypoint(props, sunw, 34.729, -92.2245);
        await unit.ticks();
        expect(page(unit)).toEqual(['SUNW            ', '01 JUN 26  CST  ', ...KLIT_JUN01_CST]);
    });

    it('follows the repository when it holds its user waypoint as another object, as CAL 1 does (Trip)', async () => {
        const {unit, props} = await cal8Unit();
        const sunw = addUserWaypoint(props, 'SUNW', 47, 8);
        props.memory.cal.cal8Wpt = sunw;
        props.memory.cal.cal8Entered = true;
        await unit.ticks();
        // Deleted and created again with the ident at KLIT between two looks
        props.facilityRepository.remove(sunw.icaoStruct);
        const again = addUserWaypoint(props, 'SUNW', 34.729, -92.2245);
        await unit.ticks();
        expect(page(unit)).toEqual(['SUNW            ', '01 JUN 26  CST  ', ...KLIT_JUN01_CST]);
        expect(props.memory.cal.cal8Wpt).toBe(again);
    });

    it('shows Never for both where the sun does not set that day: 80 N on 01 JUN', async () => {
        const {unit, props} = await cal8Unit();
        props.memory.cal.cal8Wpt = addUserWaypoint(props, 'POLE', 80, 0);
        props.memory.cal.cal8Entered = true;
        await unit.ticks();
        expect(page(unit)).toEqual(['POLE            ', '01 JUN 26  CST  ', 'SUNRISE  Never  ', 'SUNSET   Never  ']);
    });

    it('shows the empty field and Never without a destination', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        props.timezones.setIndex(CST);
        await showPage(unit, 'CAL', 8);
        await unit.ticks();
        expect(page(unit)).toEqual(['_____           ', '01 JUN 26  CST  ', 'SUNRISE  Never  ', 'SUNSET   Never  ']);
    });
});

describe('CAL 8, the date and the zone', () => {
    it('applies the date only at ENT: the times stay while the entry is open, and ENT moves the cursor to the zone', async () => {
        const {unit} = await cal8Unit(CDT);
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.inner(21);
        unit.panel.outer(1);
        unit.panel.inner(6);
        unit.panel.outer(1);
        unit.panel.inner(3);
        unit.panel.outer(1);
        unit.panel.inner(7);
        await unit.ticks();
        expect(page(unit)[1].substring(0, 9)).toBe('21 JUN 26');
        // 01 JUN in CDT, an hour after CST
        expect(page(unit).slice(2)).toEqual(['SUNRISE   0556  ', 'SUNSET    2016  ']);
        unit.panel.ent();
        await unit.ticks();
        expect(page(unit).slice(1)).toEqual(['21 JUN 26  CDT  ', ...KLIT_JUN21_CDT]);
        expect(await cursorCells(unit)).toEqual(['r1 18-20']);
    });

    it('keeps the old date for 31 JUN, with the scratchpad of an invalid date and the cursor on the date', async () => {
        const {unit} = await cal8Unit();
        unit.panel.crsr();
        unit.panel.outer(1);
        await enterDate(unit, 31, 5, 2, 6);
        expect(page(unit)).toEqual(['KLIT            ', '01 JUN 26  CST  ', ...KLIT_JUN01_CST]);
        expect(unit.screen.text().slice(2).map(row => row.substring(0, 6))).toEqual(['Invald', ' Ent  ']);
        expect(await cursorCells(unit)).toEqual(['r1 7-15']);
    });

    it('has a zone of its own: the knob shifts both times by its offset at once and moves no date; SET 2 keeps its zone', async () => {
        const {unit, props} = await cal8Unit();
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.outer(1);
        await unit.ticks();
        expect(await cursorCells(unit)).toEqual(['r1 18-20']);
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit).slice(1)).toEqual(['01 JUN 26  CDT  ', 'SUNRISE   0556  ', 'SUNSET    2016  ']);
        unit.panel.inner(-2);
        await unit.ticks();
        expect(page(unit).slice(1)).toEqual(['01 JUN 26  EDT  ', 'SUNRISE   0656  ', 'SUNSET    2116  ']);
        expect(props.timezones.index()).toBe(CST);
        expect(props.memory.cal.cal8Zone).toBe(EDT);
    });

    it('takes today in the zone it shows: LCL +12:00 at 12:00 UTC is the next day', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        props.timezones.setLocalOffsetMinutes(720);
        props.timezones.setIndex(LCL_INDEX);
        setFlightplan(props, 0, [testFacility('BAE', 'V'), testFacility('KLIT', 'A')]);
        await unit.ticks(2 * CALC_TICK);
        await showPage(unit, 'CAL', 8);
        await unit.ticks();
        expect(page(unit)[1]).toBe('02 JUN 26  LCL  ');
    });

    it('keeps the zone of its first view when SET 2\'s zone changes while another page shows (4-29)', async () => {
        const {unit, props} = await cal8Unit();
        expect(page(unit)).toEqual(['KLIT            ', '01 JUN 26  CST  ', ...KLIT_JUN01_CST]);
        await showPage(unit, 'SET', 2);
        props.timezones.setIndex(EST);
        await unit.ticks();
        await showPage(unit, 'CAL', 8);
        await unit.ticks();
        expect(page(unit)).toEqual(['KLIT            ', '01 JUN 26  CST  ', ...KLIT_JUN01_CST]);
        expect(props.timezones.index()).toBe(EST);
    });

    it('keeps the date of its first view when the clock passes midnight in its zone (4-29)', async () => {
        // Without a fix the clock is the one set: 01 JUN 2026 23:00 UTC is 17:00 CST on 01 JUN. Without a fix the unit
        // has no destination, so KLIT is entered
        const {unit, props} = await poweredUnitWithoutFix({facilities: testDatabase()});
        props.clock.set(TimeStamp.create(Date.UTC(2026, 5, 1, 23, 0, 0)));
        props.timezones.setIndex(CST);
        await unit.ticks(CALC_TICK);
        await showPage(unit, 'CAL', 8);
        unit.panel.crsr();
        await enterWaypoint(unit, 'KLIT');
        unit.panel.crsr();
        await unit.ticks();
        expect(page(unit)).toEqual(['KLIT            ', '01 JUN 26  CST  ', ...KLIT_JUN01_CST]);
        // 02 JUN 2026 06:30 UTC is 00:30 CST on 02 JUN
        await showPage(unit, 'SET', 2);
        props.clock.set(TimeStamp.create(Date.UTC(2026, 5, 2, 6, 30, 0)));
        await unit.ticks(CALC_TICK);
        await showPage(unit, 'CAL', 8);
        await unit.ticks();
        expect(props.clock.now().getDate()).toBe(2);
        expect(page(unit)).toEqual(['KLIT            ', '01 JUN 26  CST  ', ...KLIT_JUN01_CST]);
    });

    it('keeps its date and zone while the page is left and shown again', async () => {
        const {unit} = await cal8Unit();
        unit.panel.crsr();
        unit.panel.outer(1);
        await enterDate(unit, 21, 5, 2, 6);
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.inner(-1);
        await unit.ticks();
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)).toEqual(['KLIT            ', '21 JUN 26  CDT  ', ...KLIT_JUN21_CDT]);
    });
});

describe('CAL 8 over a power cycle', () => {
    it.each([1000, 600000])('brings back the destination, today and the system zone after %i ms off', async offMs => {
        const {unit, props} = await cal8Unit();
        unit.panel.crsr();
        await enterWaypoint(unit, 'TRA');
        await enterDate(unit, 21, 5, 2, 6);
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit).slice(0, 2)).toEqual(['TRA             ', '21 JUN 26  CDT  ']);
        // SET 2's zone changes meanwhile: the power-on brings back the system zone as it is then
        props.timezones.setIndex(EST);
        await powerCycleToFrame(unit, offMs);
        await showPage(unit, 'CAL', 8);
        await unit.ticks();
        expect(mainPage(unit).getPage().pageNumber).toBe(8);
        // KLIT on 01 JUN in EST (UTC-5): CST's times an hour later
        expect(page(unit)).toEqual(['KLIT            ', '01 JUN 26  EST  ', 'SUNRISE   0556  ', 'SUNSET    2016  ']);
        expect(unit.errors).toEqual([]);
    });
});
