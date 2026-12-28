import {describe, expect, it} from 'vitest';
import {mainPage} from '../../harness/pages';
import {testFacility} from '../../harness/waypointPages';
import {setFlightplan} from '../../harness/flightplan';
import {cursorCells, enterIdent, GRB_AT, KEY, OBK_AT, page, tripUnit, whole4} from '../../harness/trip';
import {simNm} from '../../harness/geo';
import {Cal1Page, Cal2Page} from '../../../src/pages/CalTripPage';
import {HeadlessUnit} from '../../harness/boot';

/*
 * CAL 2, the fuel of the trip (4-23 to 4-25; the KLN 89 trainer, 2026-12-09, report-session-15-cal.md, sections 2, 3 and
 * 10; design of session 15, sections 3a, 8 and 13). Cells are the screen's, 0 to 22; the page area is 7 to 22.
 */

const KPH = '\uE072\uE073';

/** The trainer's trip OBK to GRB on CAL 2, with the GS, FF and Res given */
async function fuelUnit(gs: number, ff: number, res: number, storage: Record<string, unknown> = {}) {
    const booted = await tripUnit(2, {[KEY + 'calTripGs']: gs, [KEY + 'calFuelFlow']: ff, [KEY + 'calReserve']: res, ...storage});
    booted.props.trip.setWaypoint('from', booted.obk);
    booted.props.trip.setWaypoint('to', booted.grb);
    await booted.unit.ticks();
    return booted;
}

function fuel(unit: HeadlessUnit): string {
    return page(unit)[3].substring(10, 14);
}

describe('CAL 2, the layout', () => {
    it('shows the trainer\'s trip: the GS before To, FF and Res, and Fuel Req', async () => {
        const {unit} = await fuelUnit(21, 999, 0);
        expect(page(unit)).toEqual([
            '>Wpt  Fr>OBK    ',
            '021kt To>GRB    ',
            'FF:999 Res:000  ',
            'Fuel Req  6672  ',
        ]);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('CAL 2 ');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Cal2Page);
        expect(unit.errors).toEqual([]);
    });

    it('shows the empty trip with dashes', async () => {
        const {unit} = await tripUnit(2);
        expect(page(unit)).toEqual([
            '>Wpt  Fr>_____  ',
            '000kt To>_____  ',
            'FF:000 Res:000  ',
            'Fuel Req  ----  ',
        ]);
    });

    it('shows a plan other than FPL 0 in Fpl mode', async () => {
        const {unit, props, obk, grb} = await tripUnit(2, {[KEY + 'calTripGs']: 100, [KEY + 'calFuelFlow']: 10, [KEY + 'calReserve']: 5});
        const bae = testFacility('BAE', 'V');
        setFlightplan(props, 2, [obk, bae, grb]);
        props.trip.toggleMode();
        props.userSettings.getSetting('calTripPlan').set(2);
        props.trip.compute();
        await unit.ticks();
        const nm = simNm(OBK_AT, bae) + simNm(bae, GRB_AT);
        expect(page(unit)).toEqual([
            '>Fpl:  2 OBK    ',
            '100kt To GRB    ',
            'FF:010 Res:005  ',
            `Fuel Req  ${whole4(nm / 100 * 10 + 5)}  `,
        ]);
    });

    it('computes Fuel Req from the ETE in exact hours, as the trainer showed it', async () => {
        const {unit, props} = await fuelUnit(20, 999, 0);
        const settings = props.userSettings;
        const shown: string[] = [fuel(unit)];
        settings.getSetting('calTripGs').set(21);
        await unit.ticks();
        shown.push(fuel(unit));
        settings.getSetting('calTripGs').set(1);
        settings.getSetting('calFuelFlow').set(1);
        await unit.ticks();
        shown.push(fuel(unit));
        settings.getSetting('calReserve').set(1);
        await unit.ticks();
        shown.push(fuel(unit));
        settings.getSetting('calReserve').set(999);
        await unit.ticks();
        shown.push(fuel(unit));
        settings.getSetting('calFuelFlow').set(0);
        settings.getSetting('calReserve').set(0);
        await unit.ticks();
        shown.push(fuel(unit));
        expect(shown).toEqual(['7006', '6672', ' 140', ' 141', '1139', '   0']);
    });

    it('dashes Fuel Req at GS 0, above 9999 and without a trip, but not for an ETE above 9:59', async () => {
        const {unit, props} = await fuelUnit(0, 999, 7);
        expect(fuel(unit)).toBe('----');
        props.userSettings.getSetting('calTripGs').set(1);
        await unit.ticks();
        expect(fuel(unit)).toBe('----');
        props.userSettings.getSetting('calFuelFlow').set(10);
        await unit.ticks();
        // 140.259 h at 10 an hour, and 7 more: the ETE is dashed, the fuel is not
        expect(fuel(unit)).toBe('1410');
        expect(page(unit)[1].substring(0, 5)).toBe('001kt');
        // FPL 0 is empty
        props.trip.toggleMode();
        await unit.ticks();
        expect(fuel(unit)).toBe('----');
    });

    it('shows the GS in kph and computes from the shown 39 kph', async () => {
        const {unit} = await fuelUnit(21, 999, 0, {[KEY + 'distanceUnit']: 'km'});
        expect(page(unit)[1]).toBe(`039${KPH} To>GRB    `);
        expect(fuel(unit)).toBe('6654');
    });
});

describe('CAL 2, the cursor', () => {
    it('moves the cursor after the approval to the next field of CAL 2: Fr to GS, To to FF', async () => {
        const {unit} = await tripUnit(2);
        unit.panel.crsr();
        unit.panel.outer(1);
        await enterIdent(unit, 'OBK', 0);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Cal2Page);
        expect(page(unit)[0]).toBe('>Wpt  Fr>OBK    ');
        expect(await cursorCells(unit)).toEqual(['r1 7-9']);
        unit.panel.outer(1);
        await enterIdent(unit, 'GRB', 1);
        expect(page(unit)[1]).toBe('000kt To>GRB    ');
        expect(await cursorCells(unit)).toEqual(['r2 10-12']);
        expect(unit.errors).toEqual([]);
    });

    it('walks Leg, Wpt, Fr, GS, To, FF, Res in Wpt mode, stopping at both ends', async () => {
        const {unit} = await tripUnit(2);
        unit.panel.crsr();
        const cells: string[][] = [await cursorCells(unit)];
        for (const direction of [-1, 1, 1, 1, 1, 1, 1, 1]) {
            unit.panel.outer(direction);
            cells.push(await cursorCells(unit));
        }
        expect(cells).toEqual([
            ['r0 8-10'], ['r2 3-5'], ['r0 8-10'], ['r0 16-20'], ['r1 7-9'], ['r1 16-20'], ['r2 10-12'], ['r2 18-20'], ['r2 18-20'],
        ]);
    });

    it('walks Fpl, the plan number, GS, FF, Res in Fpl mode', async () => {
        const {unit} = await tripUnit(2, {[KEY + 'calTripFpl']: true});
        unit.panel.crsr();
        const cells: string[][] = [await cursorCells(unit)];
        for (const direction of [1, 1, 1, 1, 1]) {
            unit.panel.outer(direction);
            cells.push(await cursorCells(unit));
        }
        expect(cells).toEqual([['r0 8-10'], ['r0 13-14'], ['r1 7-9'], ['r2 10-12'], ['r2 18-20'], ['r2 18-20']]);
    });

    it('wraps FF and Res 999 to 000 and back at once; ENT does nothing', async () => {
        const {unit, props} = await tripUnit(2);
        unit.panel.crsr();
        unit.panel.outer(4);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(page(unit)[2]).toBe('FF:999 Res:000  ');
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(-1);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(page(unit)[2]).toBe('FF:000 Res:998  ');
        unit.panel.inner(1);
        unit.panel.inner(1);
        unit.panel.inner(1);
        unit.panel.ent();
        await unit.ticks();
        expect(page(unit)[2]).toBe('FF:000 Res:001  ');
        expect(await cursorCells(unit)).toEqual(['r2 18-20']);
        expect(props.userSettings.getSetting('calReserve').get()).toBe(1);
    });
});

describe('CAL 1 and CAL 2 share the trip (the KLN 89 trainer, 2026-12-09, section 2)', () => {
    it('shows on CAL 2 what CAL 1 set, and on CAL 1 what CAL 2 set', async () => {
        const {unit, props} = await tripUnit(1);
        unit.panel.crsr();
        unit.panel.outer(1);
        await enterIdent(unit, 'OBK', 0);
        await enterIdent(unit, 'GRB', 1);
        unit.panel.inner(21);
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Cal2Page);
        expect(page(unit).slice(0, 2)).toEqual(['>Wpt  Fr>OBK    ', '021kt To>GRB    ']);

        // On CAL 2: To to P.Pos, the GS to 22, then Fpl mode on plan 4
        unit.panel.crsr();
        unit.panel.outer(2);
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.clr();
        unit.panel.crsr();
        unit.panel.inner(-1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Cal1Page);
        expect(page(unit)[1].substring(5)).toBe(' To>P.Pos  ');
        expect(page(unit)[3].substring(1, 4)).toBe('022');

        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.clr();
        unit.panel.outer(1);
        unit.panel.inner(4);
        unit.panel.crsr();
        unit.panel.inner(-1);
        await unit.ticks();
        expect(page(unit)[0]).toBe('>Fpl:  4 -----  ');
        expect(props.userSettings.getSetting('calTripPlan').get()).toBe(4);
        expect(unit.errors).toEqual([]);
    });
});
