import {afterEach, describe, expect, it, vi} from 'vitest';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {HeadlessUnit} from '../harness/boot';
import {loseFix, mainPage, poweredUnit} from '../harness/pages';
import {PageProps} from '../../src/pages/Page';
import {pageRows, showPage} from '../harness/waypointPages';
import {directTo, waypointAt} from '../harness/navigation';
import {setFlightplan} from '../harness/flightplan';
import {destination} from '../harness/geo';
import {CALC_TICK} from '../harness/nearest';

//The version the build injects is a placeholder in the tests; OTH 6 lies on the way
vi.mock('../../src/Version', () => ({VERSION: '0.0.1'}));

const KEY = 'KLN89.TEST.profile_1.';
const ARROW = '\u25B6';
const sim = () => coreSimEnv().sim;

afterEach(() => {
    sim().set('GROUND VELOCITY', 'knots', 0);
    sim().set('ENG FUEL FLOW PPH:1', 'Pounds per hour', 0);
    sim().set('ENG FUEL FLOW PPH:2', 'Pounds per hour', 0);
    sim().set('GENERAL ENG FUEL USED SINCE START:1', 'Pounds', 0);
    sim().set('GENERAL ENG FUEL USED SINCE START:2', 'Pounds', 0);
});

interface FuelPanel {
    unit?: string,
    fobTransmitted?: boolean,
    fuelUsedTransmitted?: boolean,
}

function panel(options: FuelPanel = {}): string {
    return '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><FuelComputer><IsInterfaced>true</IsInterfaced>'
        + `<Unit>${options.unit ?? 'GAL'}</Unit><FOBTransmitted>${options.fobTransmitted ?? false}</FOBTransmitted>`
        + `<FuelUsedTransmitted>${options.fuelUsedTransmitted ?? true}</FuelUsedTransmitted>`
        + '</FuelComputer></Input></Instrument></PlaneHTMLConfig>';
}

async function fuelUnit(options: FuelPanel = {}, storage: Record<string, unknown> = {}, engines = 1, fob?: number): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    sim().set('NUMBER OF ENGINES', 'number', engines);
    const booted = await poweredUnit({panelXml: panel(options), storage});
    //An engine-running start takes the aircraft's fuel, so the entry is made after the boot
    if (fob !== undefined) {
        booted.props.fuelComputer.enterFob(fob);
    }
    await booted.unit.ticks(CALC_TICK + 1);
    return booted;
}

/** Shows OTH <number>, at the first screen of OTH 7 */
async function toOth(unit: HeadlessUnit, number: number): Promise<void> {
    await showPage(unit, 'OTH', number);
    await unit.ticks();
}

/** The cells the cursor underlines in the page area on the lit tick: `r<row> <first>-<last>` */
async function cursorCells(unit: HeadlessUnit): Promise<string[]> {
    const {flashLooks} = await import('../harness/pages');
    const lit = (await flashLooks(unit)).lit;
    const runs: string[] = [];
    lit.forEach((row, index) => {
        for (const match of row.matchAll(/U+/g)) {
            runs.push(`r${index} ${match.index}-${match.index! + match[0].length - 1}`);
        }
    });
    return runs;
}

async function turn(unit: HeadlessUnit, row: number, direction: number, clicks: number): Promise<string[]> {
    const texts: string[] = [];
    for (let i = 0; i < clicks; i++) {
        unit.panel.inner(direction);
        await unit.ticks();
        texts.push(pageRows(unit)[row]);
    }
    return texts;
}

/** A Direct To to a waypoint due north at 120 kt, with a flow of 30 per hour (pounds per hour, in a pound unit) */
async function flying(nm: number): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    sim().set('ENG FUEL FLOW PPH:1', 'Pounds per hour', 30);
    const booted = await fuelUnit({unit: 'LB'}, {[KEY + 'fuelReserve']: 30}, 1, 126);
    const {unit, props} = booted;
    sim().set('GROUND VELOCITY', 'knots', 120);
    const here = {lat: props.gps.coords.lat, lon: props.gps.coords.lon};
    directTo(props, here, waypointAt('DEST', destination(here, 0, nm)));
    await unit.ticks(6 * CALC_TICK);
    return booted;
}

// Source: the trainer (report-session-16-oth.md, section 3) for the cells, the dash layouts and the entry rules; the unit label's cells and the formats of computed values are calls (design 11)
describe('OTH 7, the fuel planning', () => {
    it('screen 1 without a destination: the trainer cells, the unit label a call (design 11)', async () => {
        const {unit} = await fuelUnit({}, {}, 1, 8);
        await toOth(unit, 7);
        expect(pageRows(unit)).toEqual([' -----       GAL', 'Fuel OB:       8', 'Fuel Req   -----', 'Ldg Fuel OB-----']);
    });

    it('a Direct To off the plan: the arrow and the ident in row 0 (trainer)', async () => {
        const {unit, props} = await fuelUnit();
        const here = {lat: props.gps.coords.lat, lon: props.gps.coords.lon};
        directTo(props, here, waypointAt('ADAME', destination(here, 0, 40)));
        await toOth(unit, 7);
        expect(pageRows(unit)[0]).toBe(`${ARROW}ADAME       GAL`);
    });

    it('FPL 0 with a waypoint before the last active: the last ident without the arrow (trainer)', async () => {
        const {unit, props} = await fuelUnit();
        const here = {lat: props.gps.coords.lat, lon: props.gps.coords.lon};
        setFlightplan(props, 0, [waypointAt('AAA', destination(here, 0, 10)), waypointAt('BBB', destination(here, 0, 20)), waypointAt('CCC', destination(here, 0, 30))]);
        await unit.ticks(2 * CALC_TICK);
        await toOth(unit, 7);
        expect(props.memory.nav.activeWaypoint.getActiveWpt()!.icaoStruct.ident).not.toBe('CCC');
        expect(pageRows(unit)[0]).toBe(' CCC         GAL');
    });

    it('Fuel Req, Ldg Fuel OB and Extra Fuel from the flow, the ETE and the fuel on board (design 11 formats, a call)', async () => {
        const {unit, props} = await flying(60);
        await toOth(unit, 7);
        expect(props.memory.nav.eteToDest).toBeCloseTo(1800, -1);
        expect(pageRows(unit).slice(1)).toEqual(['Fuel OB:     126', 'Fuel Req      15', 'Ldg Fuel OB  111']);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit).slice(1, 3)).toEqual(['Fuel Reserv:0030', 'Extra Fuel    81']);
    });

    it('a negative landing fuel shows its minus inside the five cells (a call)', async () => {
        const {unit} = await flying(600);
        await toOth(unit, 7);
        expect(pageRows(unit)[3]).toBe('Ldg Fuel OB  -24');
    });

    it('the fuel on board entry: CRSR on the value, 8 to 9, 0 to 9999 counter-clockwise, CLR and ENT change nothing (trainer)', async () => {
        const {unit, props} = await fuelUnit({}, {}, 1, 8);
        await toOth(unit, 7);
        unit.panel.crsr();
        await unit.ticks();
        expect(await cursorCells(unit)).toEqual(['r1 19-22']);
        expect(await turn(unit, 1, 1, 2)).toEqual(['Fuel OB:       9', 'Fuel OB:      10']);
        expect(props.fuelComputer.fob).toBe(10);
        unit.panel.clr();
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe('Fuel OB:      10');
        expect(await turn(unit, 1, -1, 10)).toContain('Fuel OB:       0');
        expect(await turn(unit, 1, -1, 1)).toEqual(['Fuel OB:    9999']);
        expect(await turn(unit, 1, 1, 1)).toEqual(['Fuel OB:       0']);
    });

    it('the fuel on board entry is kept over a power cycle (trainer)', async () => {
        const {unit, props} = await fuelUnit({}, {}, 1, 8);
        await toOth(unit, 7);
        unit.panel.crsr();
        await turn(unit, 1, 1, 1);
        expect(unit.storage()[KEY + 'fuelOnBoard']).toBe(9);
        expect(props.fuelComputer.fob).toBe(9);
    });

    it('the stops are Leg and the fuel on board: the outer knob right stays on the value, left goes to Leg (trainer)', async () => {
        const {unit} = await fuelUnit({}, {}, 1, 8);
        await toOth(unit, 7);
        unit.panel.crsr();
        unit.panel.outer(1);
        await unit.ticks();
        expect(await cursorCells(unit)).toEqual(['r1 19-22']);
        unit.panel.outer(-1);
        await unit.ticks();
        expect(await cursorCells(unit)).toEqual(['r2 3-5']);
        expect(unit.screen.text()[2].substring(0, 6)).toBe('   Leg');
    });

    it('with FOBTransmitted true the label has no colon and Leg is the only stop (4-43, IM 2-62)', async () => {
        const {unit} = await fuelUnit({fobTransmitted: true});
        await toOth(unit, 7);
        expect(pageRows(unit)[1]).toBe('Fuel OB        0');
        unit.panel.crsr();
        await unit.ticks();
        expect(await cursorCells(unit)).toEqual(['r2 3-5']);
    });

    it('with FOBTransmitted true the reserve of screen 2 is still a field and steps (4-43)', async () => {
        const {unit} = await fuelUnit({fobTransmitted: true});
        await toOth(unit, 7);
        unit.panel.inner(1);
        unit.panel.crsr();
        await unit.ticks();
        expect(await cursorCells(unit)).toEqual(['r1 19-22']);
        expect(await turn(unit, 1, 1, 1)).toEqual(['Fuel Reserv:0001']);
    });

    it('screen 2: the reserve with four digits and Extra Fuel dashed, row 3 blank (trainer)', async () => {
        const {unit} = await fuelUnit();
        await toOth(unit, 7);
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[3].substring(0, 6)).toBe('OTH+7 ');
        expect(pageRows(unit)).toEqual([' -----       GAL', 'Fuel Reserv:0000', 'Extra Fuel -----', ' '.repeat(16)]);
    });

    it('the reserve: 0000 to 0001, counter-clockwise to 9999, CLR changes nothing, kept in the setting (trainer)', async () => {
        const {unit, props} = await fuelUnit();
        await toOth(unit, 7);
        unit.panel.inner(1);
        unit.panel.crsr();
        await unit.ticks();
        expect(await cursorCells(unit)).toEqual(['r1 19-22']);
        expect(await turn(unit, 1, 1, 1)).toEqual(['Fuel Reserv:0001']);
        expect(await turn(unit, 1, -1, 2)).toEqual(['Fuel Reserv:0000', 'Fuel Reserv:9999']);
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe('Fuel Reserv:9999');
        expect(props.userSettings.getSetting('fuelReserve').get()).toBe(9999);
    });

    it('the reserve set on OTH 7 shows on OTH 8 and the other way round (trainer)', async () => {
        const {unit} = await fuelUnit();
        await toOth(unit, 7);
        unit.panel.inner(1);
        unit.panel.crsr();
        await turn(unit, 1, 1, 3);
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[0]).toBe('Fuel Reserv:0003');
        unit.panel.crsr();
        await turn(unit, 0, -1, 1);
        unit.panel.crsr();
        unit.panel.inner(-1);
        await unit.ticks();
        expect(pageRows(unit)[1]).toBe('Fuel Reserv:0002');
    });

    it('turning back into OTH 7 lands on screen 2 (trainer)', async () => {
        const {unit} = await fuelUnit();
        await toOth(unit, 8);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(mainPage(unit).getPage().currentPage).toBe(1);
        expect(pageRows(unit)[1].startsWith('Fuel Reserv:')).toBe(true);
    });
});

// Source: the trainer (report-session-16-oth.md, section 3) for the dash layout; the values and the km label are calls (design 11)
describe('OTH 8, the endurance', () => {
    it('without a flow: the dashes of the trainer', async () => {
        const {unit} = await fuelUnit();
        await toOth(unit, 8);
        expect(pageRows(unit)).toEqual(['Fuel Reserv:0000', 'Endurance  --:--', 'Range     ----nm', 'NM/GAL      ----']);
    });

    it('with a flow and a groundspeed: endurance 3:12, range 384, efficiency 4.0 (design 11 arithmetic, a call for the formats)', async () => {
        const {unit} = await flying(60);
        await toOth(unit, 8);
        expect(pageRows(unit)).toEqual(['Fuel Reserv:0030', 'Endurance   3:12', 'Range      384nm', 'NM/LB        4.0']);
    });

    it('range and efficiency are dashed at a groundspeed of 2 or less, the endurance stays (a call)', async () => {
        sim().set('ENG FUEL FLOW PPH:1', 'Pounds per hour', 30);
        const {unit} = await fuelUnit({unit: 'LB'}, {[KEY + 'fuelReserve']: 30}, 1, 126);
        await toOth(unit, 8);
        expect(pageRows(unit).slice(1)).toEqual(['Endurance   3:12', 'Range     ----nm', 'NM/LB       ----']);
    });

    it('range and efficiency at the threshold: dashed at 2 kt, valued at 3 kt (a call: the ETE threshold of the engine)', async () => {
        const {unit} = await fuelUnit({unit: 'LB'}, {[KEY + 'fuelReserve']: 30}, 1, 126);
        sim().set('ENG FUEL FLOW PPH:1', 'Pounds per hour', 30);
        await toOth(unit, 8);
        sim().set('GROUND VELOCITY', 'knots', 2);
        await unit.ticks(2 * CALC_TICK);
        expect(pageRows(unit).slice(2)).toEqual(['Range     ----nm', 'NM/LB       ----']);
        sim().set('GROUND VELOCITY', 'knots', 3);
        await unit.ticks(2 * CALC_TICK);
        expect(pageRows(unit).slice(2)).toEqual(['Range       10nm', 'NM/LB        0.1']);
    });

    it('range and efficiency are dashed without a fix although the groundspeed reads 120 (a call)', async () => {
        const {unit, props} = await flying(60);
        await toOth(unit, 8);
        expect(pageRows(unit)[2]).toBe('Range      384nm');
        loseFix(props);
        sim().set('GROUND VELOCITY', 'knots', 120);
        await unit.ticks(2 * CALC_TICK);
        expect(pageRows(unit).slice(1)).toEqual(['Endurance   3:12', 'Range     ----nm', 'NM/LB       ----']);
    });

    it('the reserve of OTH 8 wraps 0000 to 9999 and back (trainer rule of the one field)', async () => {
        const {unit} = await fuelUnit();
        await toOth(unit, 8);
        unit.panel.crsr();
        expect(await turn(unit, 0, -1, 1)).toEqual(['Fuel Reserv:9999']);
        expect(await turn(unit, 0, 1, 1)).toEqual(['Fuel Reserv:0000']);
    });

    it('SET 8 switched to km while OTH 8 shows: the unit and the label follow at the next tick (a call)', async () => {
        const {unit, props} = await flying(60);
        await toOth(unit, 8);
        expect(pageRows(unit).slice(2)).toEqual(['Range      384nm', 'NM/LB        4.0']);
        props.userSettings.getSetting('distanceUnit').set('km');
        await unit.ticks();
        expect(pageRows(unit).slice(2)).toEqual(['Range      711km', 'km/LB        7.4']);
    });

    it('SET 8 in km: the unit and the label change, the values follow (km/ is a call)', async () => {
        const {unit, props} = await flying(60);
        props.userSettings.getSetting('distanceUnit').set('km');
        await toOth(unit, 8);
        expect(pageRows(unit).slice(2)).toEqual(['Range      711km', 'km/LB        7.4']);
    });

    it('the reserve above the fuel on board shows 0:00 (a call)', async () => {
        sim().set('ENG FUEL FLOW PPH:1', 'Pounds per hour', 30);
        const {unit} = await fuelUnit({unit: 'LB'}, {[KEY + 'fuelReserve']: 30}, 1, 10);
        await toOth(unit, 8);
        expect(pageRows(unit)[1]).toBe('Endurance   0:00');
    });
});

/** A row of 16 cells from a label and a value that ends in cell 15 */
const endRow = (label: string, value: string) => label.padEnd(16 - value.length, ' ') + value;
const BLANK = ' '.repeat(16);

// Source: the trainer (report-session-16-oth.md, section 3) for the single-engine layout and the heading cells; the twin layout and the values are the guide's figures 4-135 to 4-138 and calls (design 11)
describe('OTH 9 and OTH 10, the fuel flow and the fuel used', () => {
    it('OTH 9 of a single engine with a flow: rows 1 and 2 blank, the total in row 3 (trainer layout)', async () => {
        sim().set('ENG FUEL FLOW PPH:1', 'Pounds per hour', 30);
        const {unit} = await fuelUnit({unit: 'LB'});
        await toOth(unit, 9);
        expect(pageRows(unit)).toEqual(['FUEL FLOW  LB/HR', BLANK, BLANK, endRow('', '30')]);
    });

    it('OTH 9 of a twin: Engine 1, Engine 2 and Total (a call, the guide figure 4-135)', async () => {
        sim().set('ENG FUEL FLOW PPH:1', 'Pounds per hour', 30);
        sim().set('ENG FUEL FLOW PPH:2', 'Pounds per hour', 31);
        const {unit} = await fuelUnit({unit: 'LB'}, {}, 2);
        await toOth(unit, 9);
        expect(pageRows(unit)).toEqual(['FUEL FLOW  LB/HR', endRow('Engine 1', '30'), endRow('Engine 2', '31'), endRow('Total', '61')]);
    });

    it('OTH 9 of four engines is the single layout with the sum (a call)', async () => {
        for (const n of [1, 2, 3, 4]) {
            sim().set(`ENG FUEL FLOW PPH:${n}`, 'Pounds per hour', 10);
        }
        const {unit} = await fuelUnit({unit: 'LB'}, {}, 4);
        await toOth(unit, 9);
        expect(pageRows(unit).slice(1)).toEqual([BLANK, BLANK, endRow('', '40')]);
        for (const n of [3, 4]) {
            sim().set(`ENG FUEL FLOW PPH:${n}`, 'Pounds per hour', 0);
        }
    });

    it('OTH 10 of a single engine without fuel used transmitted: the dashes, the unit ends in cell 15 (trainer layout; 4-44)', async () => {
        const {unit} = await fuelUnit({fuelUsedTransmitted: false});
        await toOth(unit, 10);
        expect(pageRows(unit)).toEqual(['FUEL USED    GAL', BLANK, BLANK, '-----'.padStart(16, ' ')]);
    });

    it('OTH 10 of a twin with fuel used: Engine 1, Engine 2 and Total (a call, the guide figure 4-137)', async () => {
        sim().set('GENERAL ENG FUEL USED SINCE START:1', 'Pounds', 12);
        sim().set('GENERAL ENG FUEL USED SINCE START:2', 'Pounds', 13);
        const {unit} = await fuelUnit({unit: 'LB'}, {}, 2);
        await toOth(unit, 10);
        expect(pageRows(unit)).toEqual(['FUEL USED     LB', endRow('Engine 1', '12'), endRow('Engine 2', '13'), endRow('Total', '25')]);
    });

    it('OTH 9 and OTH 10 have the mode field as their one stop (no field of their own)', async () => {
        const {unit} = await fuelUnit();
        await toOth(unit, 9);
        unit.panel.crsr();
        await unit.ticks();
        expect(await cursorCells(unit)).toEqual(['r2 3-5']);
    });
});
