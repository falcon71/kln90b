import {describe, expect, it, vi} from 'vitest';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {HeadlessUnit} from '../harness/boot';
import {loseFix, poweredUnit} from '../harness/pages';
import {CALC_TICK} from '../harness/nearest';
import {KEY} from '../harness/trip';
import {DEFAULT_LVARS} from '../../src/LVars';
import {PageProps} from '../../src/pages/Page';

async function setLVar(unit: HeadlessUnit, name: string, value: boolean): Promise<void> {
    coreSimEnv().sim.set(name, 'bool', value);
    await unit.advance(100);
}

//The version the build injects is a placeholder in the tests; OTH 6 lies on the way
vi.mock('../../src/Version', () => ({VERSION: '0.0.1'}));

const DEG = '\u00B0';
const KPH = '\uE072\uE073';

/** A panel.xml with the air data computer, and the heading input when asked, and a fuel computer when asked */
export function panel(heading: boolean, fuel = false): string {
    return '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input>'
        + '<Airdata><IsInterfaced>true</IsInterfaced></Airdata>'
        + (heading ? '<HeadingInput>true</HeadingInput>' : '')
        + (fuel ? '<FuelComputer><IsInterfaced>true</IsInterfaced><Unit>GAL</Unit></FuelComputer>' : '')
        + '</Input></Instrument></PlaneHTMLConfig>';
}

/** The page area's rows: 16 cells each, right of the status column and the divider */
function rows(unit: HeadlessUnit): string[] {
    return unit.screen.text().map(row => row.substring(7));
}

/** The id in status row 3 */
function idOf(unit: HeadlessUnit): string {
    return unit.screen.text()[3].substring(0, 6).trim();
}

/** From the frame at NAV 1 to the OTH page of the id: the outer knob four types on, the inner knob on */
async function toOth(unit: HeadlessUnit, id: string): Promise<void> {
    unit.panel.outer(4);
    await unit.ticks();
    for (let i = 0; i < 14 && idOf(unit) !== id; i++) {
        unit.panel.inner(1);
        await unit.ticks();
    }
    expect(idOf(unit)).toBe(id);
}

interface Air {
    tas?: number;
    mach?: number;
    sat?: number;
    tat?: number;
    pressure?: number;
    heading?: number;
    gs?: number;
}

function setAir(air: Air): void {
    const sim = coreSimEnv().sim;
    if (air.tas !== undefined) sim.set('AIRSPEED TRUE', 'knots', air.tas);
    if (air.mach !== undefined) sim.set('AIRSPEED MACH', 'mach', air.mach);
    if (air.sat !== undefined) sim.set('AMBIENT TEMPERATURE', 'celsius', air.sat);
    if (air.tat !== undefined) sim.set('TOTAL AIR TEMPERATURE', 'celsius', air.tat);
    if (air.pressure !== undefined) sim.set('PRESSURE ALTITUDE', 'feet', air.pressure);
    if (air.heading !== undefined) sim.set('PLANE HEADING DEGREES GYRO', 'degrees', air.heading);
    if (air.gs !== undefined) sim.set('GROUND VELOCITY', 'knots', air.gs);
}

async function airUnit(id: string, air: Air, options: { heading?: boolean, storage?: Record<string, unknown> } = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    setAir(air);
    const booted = await poweredUnit({panelXml: panel(options.heading ?? false), storage: options.storage});
    await booted.unit.ticks(CALC_TICK + 1);
    await toOth(booted.unit, id);
    await booted.unit.ticks(CALC_TICK + 1);
    return booted;
}

const AIR = {tas: 225, mach: 0.28, sat: 5, tat: 8, pressure: 8700};

/** A row from its label and a right-aligned value: the label from cell 0, the value ending at cell `last`, the rest after */
function line(label: string, value: string, last: number, unit: string): string {
    return label.padEnd(last + 1 - value.length, ' ') + value + unit.padEnd(2, ' ');
}

/** The wind by an independent triangle of vectors: where it blows from and how fast */
function windTriangle(tas: number, headingTrue: number, gs: number, trackTrue: number): { from: number, speed: number } {
    const rad = Math.PI / 180;
    const airE = tas * Math.sin(headingTrue * rad), airN = tas * Math.cos(headingTrue * rad);
    const groundE = gs * Math.sin(trackTrue * rad), groundN = gs * Math.cos(trackTrue * rad);
    const windE = groundE - airE, windN = groundN - airN;
    const toward = (Math.atan2(windE, windN) / rad + 360) % 360;
    return {from: (toward + 180) % 360, speed: Math.hypot(windE, windN)};
}

// Source: figures 4-139 to 4-141 and 4-45, 4-46; the trainer (report-session-16-oth.md, section 4) for the cells; calls of design 14 where named
describe('the first air data page', () => {
    it('shows TAS and Mach in the trainer cells with the unit, rows 2 and 3 blank without a heading (trainer layout; values are a test choice)', async () => {
        const {unit} = await airUnit('OTH 7', AIR);
        expect(rows(unit).slice(0, 3)).toEqual(['TAS        225kt', 'Mach       0.28 ', ' '.repeat(16)]);
    });

    it('has the id OTH 11 and OTH 12 with a fuel computer, and no OTH 7 (4-45)', async () => {
        setAir(AIR);
        const {unit} = await poweredUnit({panelXml: panel(false, true)});
        await unit.ticks(CALC_TICK + 1);
        unit.panel.outer(4);
        await unit.ticks();
        const ids: string[] = [];
        for (let i = 0; i < 14; i++) {
            unit.panel.inner(1);
            await unit.ticks();
            ids.push(idOf(unit));
        }
        expect(ids).toContain('OTH 11');
        expect(ids).toContain('OTH 12');
        expect(ids).not.toContain('OTH 7');
    });

    it('dashes the TAS that does not fit its cells (a call, design 14)', async () => {
        const {unit} = await airUnit('OTH 7', {...AIR, tas: 1000});
        expect(rows(unit)[0]).toBe('TAS        ---kt');
    });

    it('dashes missing values over their cells (trainer: TAS 18-20 and Mach 18-21 dashed)', async () => {
        const {unit, props} = await airUnit('OTH 7', AIR);
        props.airdata.tas = null;
        props.airdata.mach = null;
        await unit.ticks();
        expect(rows(unit).slice(0, 2)).toEqual(['TAS        ---kt', 'Mach       ---- ']);
    });

    it('lays the unit of SET 8 in k/h as the glyph of two cells (a call, as CAL 6 and CAL 7)', async () => {
        const {unit} = await airUnit('OTH 7', AIR, {storage: {[KEY + 'distanceUnit']: 'km'}});
        expect(rows(unit)[0]).toBe(`TAS        417${KPH}`);
    });

    it('shows the wind lines with a heading, from an independent wind triangle (a call: GS less TAS, design 14)', async () => {
        const {unit, props} = await airUnit('OTH 7', {...AIR, tas: 100, heading: 100, gs: 120}, {heading: true});
        setAir({gs: 120}); //Set after the boot, which the receiver would otherwise overwrite
        props.magvar.setManualMagvar(-5); //5 W: the true heading is the magnetic one less 5
        props.gps.trackTrue = 110;
        await unit.ticks(CALC_TICK + 1);
        const wind = windTriangle(100, 95, 120, 110);
        const direction = String(Math.round(wind.from) % 360).padStart(3, '0');
        const speed = String(Math.round(wind.speed)).padStart(3, ' ');
        expect(rows(unit).slice(2, 4)).toEqual(['Tailwind    20kt', `Wind ${direction}${DEG}t ${speed}kt`]);
    });

    it('shows Headwind when the groundspeed is below the TAS (a call, design 14)', async () => {
        const {unit, props} = await airUnit('OTH 7', {...AIR, tas: 150, heading: 100, gs: 120}, {heading: true});
        setAir({gs: 120});
        props.gps.trackTrue = 95;
        await unit.ticks(CALC_TICK + 1);
        expect(rows(unit)[2]).toBe('Headwind    30kt');
    });

    it('shows Tailwind 0 at GS equal to TAS, the boundary (a call, as CAL 7)', async () => {
        const {unit, props} = await airUnit('OTH 7', {...AIR, tas: 120, heading: 100}, {heading: true});
        setAir({gs: 120});
        props.gps.trackTrue = 110;
        await unit.ticks(CALC_TICK + 1);
        expect(rows(unit)[2]).toBe('Tailwind     0kt');
    });

    it('shows a zero wind as direction 000 and speed 0 (CAL 7 rule, a call)', async () => {
        const {unit, props} = await airUnit('OTH 7', {...AIR, tas: 120, heading: 100}, {heading: true});
        setAir({gs: 120});
        props.magvar.setManualMagvar(-5);
        props.gps.trackTrue = 95; //The track is the true heading
        await unit.ticks(CALC_TICK + 1);
        expect(rows(unit).slice(2, 4)).toEqual(['Tailwind     0kt', `Wind 000${DEG}t   0kt`]);
    });

    it('computes the wind from the TAS shown in k/h converted back to knots (a call, as CAL 7)', async () => {
        const {unit, props} = await airUnit('OTH 7', {...AIR, tas: 185 / 1.852, heading: 100}, {heading: true, storage: {[KEY + 'distanceUnit']: 'km'}});
        setAir({gs: 222 / 1.852});
        props.magvar.setManualMagvar(-5);
        props.gps.trackTrue = 110;
        await unit.ticks(CALC_TICK + 1);
        const wind = windTriangle(185, 95, 222, 110);
        const direction = String(Math.round(wind.from) % 360).padStart(3, '0');
        const speed = String(Math.round(wind.speed)).padStart(3, ' ');
        expect(rows(unit).slice(2, 4)).toEqual([`Tailwind    37${KPH}`, `Wind ${direction}${DEG}t ${speed}${KPH}`]);
    });

    it('blanks the wind rows when the heading is not available although a heading value is present (a call, design 14)', async () => {
        const {unit, props} = await airUnit('OTH 7', {...AIR, heading: 100}, {heading: true});
        expect(props.indicator.headingGyro).not.toBeNull();
        //The state of the input as the indicator reports it, apart from the value: the page asks both
        vi.spyOn(props.indicator, 'isHeadingAvailable').mockReturnValue(false);
        await unit.ticks();
        expect(rows(unit).slice(2, 4)).toEqual([' '.repeat(16), ' '.repeat(16)]);
    });

    it('dashes the wind without a fix and keeps the TAS (CAL 7 rule, design 14)', async () => {
        const {unit, props} = await airUnit('OTH 7', {...AIR, heading: 100}, {heading: true});
        loseFix(props);
        await unit.ticks(CALC_TICK + 1);
        expect(rows(unit).slice(0, 4)).toEqual(['TAS        225kt', 'Mach       0.28 ', 'Headwind   ---kt', `Wind ---${DEG}t ---kt`]);
    });

    it('follows the heading from tick to tick: the lines blank when the heading goes (a call, design 14)', async () => {
        const {unit} = await airUnit("OTH 7", {...AIR, heading: 100}, {heading: true});
        expect(rows(unit)[3].startsWith('Wind')).toBe(true);
        await setLVar(unit, DEFAULT_LVARS.HEADING_INPUT, false);
        await unit.ticks(CALC_TICK + 1);
        expect(rows(unit).slice(2, 4)).toEqual([' '.repeat(16), ' '.repeat(16)]);
    });
});

describe('the second air data page', () => {
    it('shows SAT, TAT, Prs and Den in the trainer cells (figure 4-141 layout; Den a call: CAL 5 arithmetic)', async () => {
        const {unit} = await airUnit('OTH 8', AIR);
        //The density altitude of 8700 ft at 5 C by the ISA arithmetic, computed here independently
        const pressureRatio = Math.pow(1 - 6.8755856e-6 * 8700, 5.2558797);
        const density = 145442.16 * (1 - Math.pow(pressureRatio / ((5 + 273.15) / 288.15), 0.234969));
        expect(rows(unit)).toEqual([
            `SAT          5${DEG}C`,
            `TAT          8${DEG}C`,
            line('Prs', '8700', 13, 'ft'),
            line('Den', String(Math.round(density / 100) * 100), 13, 'ft'),
        ]);
    });

    it('shows a negative SAT and TAT with the sign in their cells (a call)', async () => {
        const {unit} = await airUnit('OTH 8', {...AIR, sat: -15, tat: -5});
        expect(rows(unit).slice(0, 2)).toEqual([line('SAT', '-15', 13, `${DEG}C`), line('TAT', '-5', 13, `${DEG}C`)]);
    });

    it('rounds Prs to the nearest 10 m with SET 8 in meters (4-46)', async () => {
        const {unit} = await airUnit('OTH 8', AIR, {storage: {[KEY + 'altitudeUnit']: 'm'}});
        expect(rows(unit)[2]).toBe('Prs       2650m ');
    });

    // The KLN 89 trainer, 2026-12-29: in meters the unrounded feet converted to the nearest 10 m, not the hundreds of feet
    it.each<[number, string, string]>([
        [4940, '4900', '1510'], // 1505.7 m; 4900 ft would be 1490 m
        [4960, '5000', '1510'], // 1511.8 m; 5000 ft would be 1520 m
        [8749, '8700', '2670'], // 2666.7 m
        [-40, '0', '-10'], // -12.2 m
        [-10, '0', '0'], // -3.0 m
    ])('rounds Prs of %i ft to the nearest 100 ft, or 10 m', async (pressure, feet, meters) => {
        const {unit, props} = await airUnit('OTH 8', {...AIR, pressure});
        expect(rows(unit)[2]).toBe(line('Prs', feet, 13, 'ft'));
        props.userSettings.getSetting('altitudeUnit').set('m');
        await unit.ticks();
        expect(rows(unit)[2]).toBe(`Prs${meters.padStart(11, ' ')}m `);
    });

    it.each<[number, number, string, string]>([
        [8700, 5, '9500', '2910'], // Den 9544 ft = 2909.1 m; 9500 ft would be 2900 m
        [0, 10, '-600', '-180'], // Den -599 ft = -182.7 m
    ])('rounds Den of %i ft and %i C to the nearest 100 ft, or 10 m', async (pressure, sat, feet, meters) => {
        const {unit, props} = await airUnit('OTH 8', {...AIR, pressure, sat});
        expect(rows(unit)[3]).toBe(line('Den', feet, 13, 'ft'));
        props.userSettings.getSetting('altitudeUnit').set('m');
        await unit.ticks();
        expect(rows(unit)[3]).toBe(`Den${meters.padStart(11, ' ')}m `);
    });

    it('dashes missing values and a value too wide (trainer dashes; a call for too wide)', async () => {
        const {unit, props} = await airUnit('OTH 8', AIR);
        props.airdata.sat = null;
        props.airdata.tat = 1000;
        props.airdata.pressureAltitude = null;
        await unit.ticks();
        expect(rows(unit).slice(0, 4)).toEqual([line('SAT', '---', 13, `${DEG}C`), line('TAT', '---', 13, `${DEG}C`), line('Prs', '-----', 13, 'ft'), line('Den', '-----', 13, 'ft')]);
    });
});
