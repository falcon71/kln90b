import {describe, expect, it} from 'vitest';
import {ICAO} from '@microsoft/msfs-sdk';
import {HeadlessUnit} from '../harness/boot';
import {mainPage, powerCycleToFrame, poweredUnit} from '../harness/pages';
import {testDatabase} from '../harness/navdata';
import {showPage, testFacility} from '../harness/waypointPages';
import {KEY, page, tripUnit} from '../harness/trip';
import {setFlightplan} from '../harness/flightplan';
import {ZONES} from '../../src/data/Timezones';
import {CALC_TICK} from '../harness/nearest';
import {PageProps} from '../../src/pages/Page';
import {Cal1Page} from '../../src/pages/CalTripPage';

/*
 * The CAL group over a power cycle (the KLN 89 trainer's relaunch of 2026-12-09; design of session 15, sections 3a and
 * 14): the values the unit keeps are user settings, the page shown within CAL, the alarm, Elapsed and CAL 8's own
 * waypoint, date and zone start afresh. Each page's own file holds its share; this one sets every value at once.
 */

const DEG = '\u00B0';
const NAMES = [
    'calTripFpl', 'calTripPlan', 'calTripGs', 'calFuelFlow', 'calReserve', 'cal4Ind', 'cal4Baro', 'calPrs',
    'calTempNegative', 'calTempMagnitude', 'calCas', 'cal7Tas', 'cal7Heading',
] as const;

/** Every kept value of the group set to something other than its default; Prs is not CAL 4's, so that the two tell apart */
const KEPT = {
    calTripFpl: false, calTripPlan: 7, calTripGs: 120, calFuelFlow: 45, calReserve: 12, cal4Ind: 5000, cal4Baro: 29.92,
    calPrs: 7000, calTempNegative: true, calTempMagnitude: 15, calCas: 130, cal7Tas: 111, cal7Heading: 85,
};

function texts(props: PageProps): string[] {
    return props.messageHandler.getMessages().map(message => message.message.join('/'));
}

async function readSettings(props: PageProps): Promise<Record<string, unknown>> {
    const read: Record<string, unknown> = {};
    for (const name of NAMES) {
        read[name] = props.userSettings.getSetting(name).get();
    }
    return read;
}

/** A unit with the trip OBK (behind P.Pos) to GRB and every value of the group set */
async function setUnit(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const {unit, props, obk, grb} = await tripUnit(1);
    props.trip.setWaypoint('from', obk);
    props.trip.togglePresentPosition('from');
    props.trip.setWaypoint('to', grb);
    // CAL 8 last: the walk through CAL 4 to CAL 6 carries values into each other, so the values are set after it
    await showPage(unit, 'CAL', 8);
    for (const name of NAMES) {
        // Fpl mode stays off: the trip below is in Wpt mode, the plan number is kept all the same
        props.userSettings.getSetting(name).set(KEPT[name] as never);
    }
    // CAL 8's own waypoint, date and zone, none of them the defaults; FPL 0 ends in KLIT, which is the default's waypoint
    setFlightplan(props, 0, [testFacility('BAE', 'V'), testFacility('KLIT', 'A')]);
    props.memory.cal.cal8Wpt = testFacility('BAE', 'V');
    props.memory.cal.cal8Entered = true;
    props.memory.cal.cal8Date = {year: 2026, month: 5, day: 21};
    props.memory.cal.cal8Zone = ZONES.findIndex(zone => zone.code === 'EDT');
    await unit.ticks(CALC_TICK);
    return {unit, props};
}

/** The outer knob to the CAL type, with no inner click: the page the type shows when entered */
async function enterCal(unit: HeadlessUnit): Promise<void> {
    for (let i = 0; i < 12 && mainPage(unit).getPage().pageType !== 'CAL'; i++) {
        unit.panel.outer(1);
        await unit.ticks();
    }
    expect(mainPage(unit).getPage().pageType).toBe('CAL');
}

describe('The CAL group over a power cycle', () => {
    it.each([1000, 600000])('keeps the settings and starts the rest afresh after %i ms off', async offMs => {
        const {unit, props} = await setUnit();
        // The volatile part: the alarm, Elapsed and CAL 8's own values, and a page of the group other than CAL 1 shown
        props.calTimers.stepInMinutes(1);
        props.memory.cal.elapsedMinutes = 39;

        await powerCycleToFrame(unit, offMs);
        await unit.ticks(CALC_TICK);

        // The kept values, before any page shows and carries one into another
        expect(await readSettings(props)).toEqual(KEPT);
        expect(props.memory.cal.elapsedMinutes).toBe(0);

        // The group opens at CAL 1, whatever page of it showed before the power-off
        expect(mainPage(unit).getPage()).not.toBeInstanceOf(Cal1Page);
        await enterCal(unit);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Cal1Page);
        expect(mainPage(unit).getPage().pageNumber).toBe(1);
        // Fr is P.Pos with the ident behind it (the trip's restore has answered), To is GRB, the GS 120
        expect(page(unit)[0]).toBe('>Wpt  Fr>P.Pos  ');
        expect(page(unit)[1]).toContain('To>GRB');
        expect(page(unit)[3].substring(0, 6)).toBe(' 120kt');
        unit.panel.crsr();
        unit.panel.outer(1);
        await unit.ticks();
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[0]).toBe('>Wpt  Fr>OBK    ');
        unit.panel.crsr();
        await unit.ticks();

        // CAL 2 to CAL 7 with the inner knob, each page read as the set values show on it
        const rows: Record<number, string[]> = {};
        for (let number = 2; number <= 8; number++) {
            unit.panel.inner(1);
            await unit.ticks();
            expect(mainPage(unit).getPage().pageNumber).toBe(number);
            rows[number] = page(unit);
        }
        expect(rows[2]).toEqual(['>Wpt  Fr>OBK    ', '120kt To>GRB    ', 'FF:045 Res:012  ', 'Fuel Req    65  ']);
        expect(rows[3].slice(1, 4)).toEqual(['Alarm at:  ---- ', '      in:  -:-- ', 'Elapsed    0:00 ']);
        expect(rows[4]).toEqual([' PRESSURE ALT   ', 'Ind:   05000ft  ', 'Baro:   29.92"  ', 'Prs    05000ft  ']);
        expect(rows[5]).toEqual([' DENSITY ALT    ', 'Prs:   05000ft  ', `Temp:    -15${DEG}C  `, 'Den    02500ft  ']);
        expect(rows[6]).toEqual(['CAS:     130kt  ', 'Prs:   05000ft  ', `Temp:    -15${DEG}C  `, 'TAS      134kt  ']);
        // CAL 7 shows CAL 6's TAS (the carry), with the kept heading; the page walk wrote it over the kept 111
        expect(rows[7].slice(0, 2)).toEqual(['TAS:     134kt  ', `Hdg:      085${DEG}  `]);
        // CAL 8: the destination, today and the system zone (UTC), not the entered BAE, 21 JUN and EDT
        expect(rows[8]).toEqual(['KLIT            ', '01 JUN 26  UTC  ', 'SUNRISE   1056  ', 'SUNSET    0116  ']);
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('leaves _____ and no message for a saved trip waypoint the data base no longer has, keeping the other end', async () => {
        const {unit, props} = await setUnit();
        const gone = ICAO.valueToStringV2(ICAO.value('V', 'K', '', 'NONE'));
        props.userSettings.getSetting('calTripTo').set(gone);
        await powerCycleToFrame(unit, 1000);
        await unit.ticks(CALC_TICK);
        await enterCal(unit);
        expect(page(unit).slice(0, 2)).toEqual(['>Wpt  Fr>P.Pos  ', ` ${'---'}${DEG} To>_____  `]);
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('leaves _____ behind P.Pos for a saved From waypoint the data base no longer has: the earlier one is not carried over', async () => {
        const {unit, props} = await setUnit();
        expect(props.trip.waypoint('from')).not.toBeNull();
        const gone = ICAO.valueToStringV2(ICAO.value('V', 'K', '', 'NONE'));
        props.userSettings.getSetting('calTripFrom').set(gone);
        props.userSettings.getSetting('calTripFromPPos').set(true);
        await powerCycleToFrame(unit, 1000);
        await unit.ticks(CALC_TICK);
        await enterCal(unit);
        expect(page(unit)[0]).toBe('>Wpt  Fr>P.Pos  ');
        unit.panel.crsr();
        unit.panel.outer(1);
        await unit.ticks();
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[0]).toBe('>Wpt  Fr>_____  ');
        expect(texts(props)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });
});
