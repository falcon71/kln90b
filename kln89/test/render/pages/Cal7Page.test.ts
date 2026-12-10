import {describe, expect, it} from 'vitest';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {HeadlessUnit} from '../../harness/boot';
import {loseFix, mainPage, poweredUnit} from '../../harness/pages';
import {showPage} from '../../harness/waypointPages';
import {CALC_TICK} from '../../harness/nearest';
import {cursorCells, KEY, page} from '../../harness/trip';
import {PageProps} from '../../../src/pages/Page';
import {Cal6Page} from '../../../src/pages/CalAirPages';
import {Cal7Page} from '../../../src/pages/Cal7Page';

/*
 * CAL 7, the wind (4-28, 4-29, figures 4-91 and 4-92; the KLN 89 trainer, 2026-12-09, report-session-15-cal.md,
 * sections 8 and 10; design of session 15, sections 3a, 11 and 13). Cells are the screen's, 0 to 22; the page area is 7
 * to 22.
 *
 * The unit has the fix at rest at HOME and the manual variation of 5 W, the trainer's area. showPage walks the inner
 * knob through CAL 6, which puts its TAS into CAL 7's: the tests set CAL 7's TAS after the page shows. The GPS track is
 * set on the receiver, whose track holds while the aircraft does not move; the groundspeed is the sim's.
 */

const DEG = '\u00B0';
const KPH = '\uE072\uE073';
const KT_PER_KPH = 1 / 1.852;
/** The variation east, 5 W */
const VARIATION_EAST = -5;

interface Wind {
    tas?: number;
    heading?: number;
    gs?: number;
    trackTrue?: number;
}

async function cal7Unit(wind: Wind = {}, storage: Record<string, unknown> = {}, panelXml?: string): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const {unit, props} = await poweredUnit({storage, panelXml});
    props.magvar.setManualMagvar(VARIATION_EAST);
    await showPage(unit, 'CAL', 7);
    await setWind(unit, props, wind);
    return {unit, props};
}

/** Sets what is given, waits for the receiver's next second and a display tick */
async function setWind(unit: HeadlessUnit, props: PageProps, wind: Wind): Promise<void> {
    if (wind.tas !== undefined) {
        props.userSettings.getSetting('cal7Tas').set(wind.tas);
    }
    if (wind.heading !== undefined) {
        props.userSettings.getSetting('cal7Heading').set(wind.heading);
    }
    if (wind.gs !== undefined) {
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', wind.gs);
    }
    if (wind.trackTrue !== undefined) {
        props.gps.trackTrue = wind.trackTrue;
    }
    await unit.ticks(CALC_TICK + 1);
}

describe('CAL 7, the wind', () => {
    it('shows the trainer\'s page at GS 0: TAS 107 and Hdg 000 at 5 W give the TAS on the nose, 355 true; the page id CAL 7', async () => {
        const {unit} = await cal7Unit({tas: 107, heading: 0, gs: 0});
        expect(mainPage(unit).getPage()).toBeInstanceOf(Cal7Page);
        expect(page(unit)).toEqual([
            'TAS:     107kt  ',
            `Hdg:      000${DEG}  `,
            'Headwind 107kt  ',
            `355${DEG}True 107kt  `,
        ]);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('CAL 7 ');
        expect(unit.errors).toEqual([]);
    });

    it('turns the wind with the heading at GS 0: Hdg 010 gives 005 true, Hdg 020 015 true (the trainer)', async () => {
        const {unit, props} = await cal7Unit({tas: 107, heading: 10, gs: 0});
        expect(page(unit)[3]).toBe(`005${DEG}True 107kt  `);
        await setWind(unit, props, {heading: 20});
        expect(page(unit)[3]).toBe(`015${DEG}True 107kt  `);
    });

    it('shows a calm with everything zero: Tailwind 000kt, 000 true', async () => {
        const {unit} = await cal7Unit({tas: 0, heading: 0, gs: 0});
        expect(page(unit).slice(2)).toEqual(['Tailwind 000kt  ', `000${DEG}True 000kt  `]);
    });

    it('takes the wind from the triangle and the tailwind as GS less TAS: Hdg 020, TAS 104, track 038 true, GS 119', async () => {
        // The trainer showed `277(U+00B0)True 046kt` with the track and the GS read to the whole degree and knot; the exact
        // triangle of the inputs gives 278.2 and 46.8 (report, section 8)
        const {unit} = await cal7Unit({tas: 104, heading: 20, gs: 119, trackTrue: 38});
        expect(page(unit).slice(2)).toEqual(['Tailwind 015kt  ', `278${DEG}True 047kt  `]);
    });

    it('shows a headwind as TAS less GS: TAS 150, GS 120 on the heading, the wind 030 kt on the nose', async () => {
        // Hdg 095 magnetic is 090 true; the track on the heading
        const {unit} = await cal7Unit({tas: 150, heading: 95, gs: 120, trackTrue: 90});
        expect(page(unit).slice(2)).toEqual(['Headwind 030kt  ', `090${DEG}True 030kt  `]);
    });

    it('wraps the wind direction at north to 000, never 360', async () => {
        // Hdg 005 magnetic is 000 true; TAS 100 against GS 80 on a track of 000.1 true is a wind from 359.6 at 20 kt
        const {unit} = await cal7Unit({tas: 100, heading: 5, gs: 80, trackTrue: 0.1});
        expect(page(unit).slice(2)).toEqual(['Headwind 020kt  ', `000${DEG}True 020kt  `]);
    });

    it('takes the heading as the track below 2 kt, where the GPS has no track (3-35), not the track it holds', async () => {
        // Hdg 000 magnetic is 355 true; at GS 1.9 the receiver still holds a track of 085 true, 90 degrees off. On the
        // heading the wind is the TAS less the GS on the nose, 355 at 105.1 kt; the held track would give 354.0 at 107.0
        const {unit} = await cal7Unit({tas: 107, heading: 0, gs: 1.9, trackTrue: 85});
        expect(page(unit).slice(2)).toEqual(['Headwind 105kt  ', `355${DEG}True 105kt  `]);
    });

    it('dashes the tailwind and the wind speed above 999, the direction staying shown (a call)', async () => {
        // Hdg 000 magnetic is 355 true; GS 1100 on the heading against TAS 100: a tailwind of 1000 kt from 175 true
        const {unit} = await cal7Unit({tas: 100, heading: 0, gs: 1100, trackTrue: 355});
        expect(page(unit).slice(2)).toEqual(['Tailwind ---kt  ', `175${DEG}True ---kt  `]);
    });

    it('lands on TAS and walks Leg, TAS, Hdg, stopping at both ends; the wind is no stop', async () => {
        const {unit} = await cal7Unit();
        unit.panel.crsr();
        const cells: string[][] = [await cursorCells(unit)];
        for (const direction of [-1, -1, 1, 1, 1] as const) {
            unit.panel.outer(direction);
            cells.push(await cursorCells(unit));
        }
        expect(cells).toEqual([['r0 16-18'], ['r2 3-5'], ['r2 3-5'], ['r0 16-18'], ['r1 17-19'], ['r1 17-19']]);
    });

    it('wraps the heading 359 and 000 both ways at once, and the wind follows at once', async () => {
        const {unit, props} = await cal7Unit({tas: 107, heading: 1, gs: 0});
        unit.panel.crsr();
        unit.panel.outer(1);
        const shown: string[][] = [];
        for (const direction of [-1, -1, -1, 1, 1] as const) {
            unit.panel.inner(direction);
            await unit.ticks();
            shown.push([page(unit)[1], page(unit)[3]]);
        }
        expect(shown).toEqual([
            [`Hdg:      000${DEG}  `, `355${DEG}True 107kt  `],
            [`Hdg:      359${DEG}  `, `354${DEG}True 107kt  `],
            [`Hdg:      358${DEG}  `, `353${DEG}True 107kt  `],
            [`Hdg:      359${DEG}  `, `354${DEG}True 107kt  `],
            [`Hdg:      000${DEG}  `, `355${DEG}True 107kt  `],
        ]);
        expect(props.userSettings.getSetting('cal7Heading').get()).toBe(0);
    });

    it('wraps the TAS 999 and 000 both ways at once; ENT and CLR do nothing', async () => {
        const {unit, props} = await cal7Unit({tas: 998, heading: 0, gs: 0});
        unit.panel.crsr();
        const shown: string[] = [];
        for (const direction of [1, 1, -1, -1] as const) {
            unit.panel.inner(direction);
            await unit.ticks();
            shown.push(page(unit)[0]);
        }
        expect(shown).toEqual(['TAS:     999kt  ', 'TAS:     000kt  ', 'TAS:     999kt  ', 'TAS:     998kt  ']);
        unit.panel.ent();
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[0]).toBe('TAS:     998kt  ');
        expect(await cursorCells(unit)).toEqual(['r0 16-18']);
        expect(props.userSettings.getSetting('cal7Tas').get()).toBe(998);
    });

    it('keeps an edit of its TAS from CAL 6, and through CAL 8; CAL 6 shown puts its own back (the trainer)', async () => {
        // CAL 6's TAS is 107: 100 kt at 4000 ft and 15 C
        const {unit, props} = await cal7Unit({}, {
            [KEY + 'cal4Ind']: 4000, [KEY + 'cal4Baro']: 29.92, [KEY + 'calCas']: 100, [KEY + 'calTempMagnitude']: 15,
        });
        expect(page(unit)[0]).toBe('TAS:     107kt  ');
        unit.panel.crsr();
        unit.panel.inner(1);
        unit.panel.inner(1);
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.crsr();
        await unit.ticks();
        expect(page(unit)[0]).toBe('TAS:     110kt  ');
        // Through CAL 8 and back: CAL 7 keeps its 110
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.inner(-1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Cal7Page);
        expect(page(unit)[0]).toBe('TAS:     110kt  ');
        // CAL 6 is untouched, and shown it puts its 107 back
        unit.panel.inner(-1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Cal6Page);
        expect(page(unit)[3]).toBe('TAS      107kt  ');
        expect(props.userSettings.getSetting('calCas').get()).toBe(100);
        unit.panel.inner(1);
        await unit.ticks();
        expect(page(unit)[0]).toBe('TAS:     107kt  ');
    });
});

describe('CAL 7, Review Focus 2: the fix lost and gained', () => {
    it('dashes the wind and the head- or tailwind without a fix, keeps TAS and Hdg, and comes back with the fix', async () => {
        const {unit, props} = await cal7Unit({tas: 107, heading: 0, gs: 0});
        loseFix(props);
        await unit.ticks(CALC_TICK + 1);
        expect(page(unit)).toEqual([
            'TAS:     107kt  ',
            `Hdg:      000${DEG}  `,
            'Headwind ---kt  ',
            `---${DEG}True ---kt  `,
        ]);
        expect(unit.errors).toEqual([]);
        props.gps.gpsSatComputer.acquireAndUseSatellites();
        await unit.ticks(2 * CALC_TICK);
        expect(props.gps.isValid()).toBe(true);
        expect(page(unit).slice(2)).toEqual(['Headwind 107kt  ', `355${DEG}True 107kt  `]);
    });
});

describe('CAL 7, Review Focus 3: SET 8 in kph', () => {
    const KM = {[KEY + 'distanceUnit']: 'km'};

    it('shows TAS 107 kt as 198 kph, and the wind and the headwind in kph', async () => {
        const {unit} = await cal7Unit({tas: 107, heading: 0, gs: 0}, KM);
        expect(page(unit)).toEqual([
            `TAS:     198${KPH}  `,
            `Hdg:      000${DEG}  `,
            `Headwind 198${KPH}  `,
            `355${DEG}True 198${KPH}  `,
        ]);
    });

    it('steps the shown kph and stores its knots, without a stall; back in knots the value converts', async () => {
        const {unit, props} = await cal7Unit({tas: 107, heading: 0, gs: 0}, KM);
        unit.panel.crsr();
        const shown: string[] = [];
        for (const direction of [1, 1, -1] as const) {
            unit.panel.inner(direction);
            await unit.ticks();
            shown.push(page(unit)[0].substring(9, 12));
        }
        expect(shown).toEqual(['199', '200', '199']);
        expect(props.userSettings.getSetting('cal7Tas').get()).toBeCloseTo(199 * KT_PER_KPH, 6);
        props.userSettings.getSetting('distanceUnit').set('nm');
        await unit.ticks();
        expect(page(unit)[0]).toBe('TAS:     107kt  ');
    });

    it('computes from the shown kph: TAS 107 kt shows 198, and a GS of 210.6 kph gives Tailwind 013, not the 012 of 198.16', async () => {
        const {unit} = await cal7Unit({tas: 107, heading: 0, gs: 210.6 * KT_PER_KPH, trackTrue: 355}, KM);
        expect(page(unit)[2]).toBe(`Tailwind 013${KPH}  `);
    });
});

// ------------------------------------------------------------------------------------- CAL 7 with a heading input

const HEADING_PANEL = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><Airdata><IsInterfaced>true</IsInterfaced></Airdata>'
    + '<HeadingInput>true</HeadingInput></Input></Instrument></PlaneHTMLConfig>';

/** The wind by an independent triangle of vectors: where it blows from and how fast */
function windTriangle(tas: number, headingTrue: number, gs: number, trackTrue: number): { from: number, speed: number } {
    const rad = Math.PI / 180;
    const windE = gs * Math.sin(trackTrue * rad) - tas * Math.sin(headingTrue * rad);
    const windN = gs * Math.cos(trackTrue * rad) - tas * Math.cos(headingTrue * rad);
    const toward = (Math.atan2(windE, windN) / rad + 360) % 360;
    return {from: (toward + 180) % 360, speed: Math.hypot(windE, windN)};
}

/** A unit with the heading input at 95 magnetic, CAL 7 shown, TAS 100, GS 120 on a track of 100 true, Hdg entered as 200 */
async function headingUnit(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    coreSimEnv().sim.set('PLANE HEADING DEGREES GYRO', 'degrees', 95);
    const booted = await cal7Unit({}, {}, HEADING_PANEL);
    await setWind(booted.unit, booted.props, {tas: 100, heading: 200, gs: 120, trackTrue: 100});
    return booted;
}

// Source: 4-29 for line 2 blank and the input's heading in the wind; the coming and going and the skipped stop are calls of design 14
describe('CAL 7 with a heading input (4-29; design of session 16, section 14)', () => {
    it('blanks line 2 and takes the wind from the value of the heading input made true at 5 W, not from the entered Hdg (4-29)', async () => {
        const {unit, props} = await headingUnit();
        expect(props.indicator.isHeadingAvailable()).toBe(true);
        // 95 magnetic at 5 W is 090 true; the entered 200 would give 195 true
        const wind = windTriangle(100, 90, 120, 100);
        expect(wind.from).toBeCloseTo(318.9, 1);
        expect(page(unit)).toEqual([
            'TAS:     100kt  ',
            ' '.repeat(16),
            `Tailwind 020kt  `,
            `${String(Math.round(wind.from)).padStart(3, '0')}${DEG}True ${String(Math.round(wind.speed)).padStart(3, '0')}kt  `,
        ]);
        expect(props.userSettings.getSetting('cal7Heading').get()).toBe(200);
        expect(unit.errors).toEqual([]);
    });

    it('skips Hdg with the cursor: CRSR lands on TAS, the outer knob walks Leg and TAS only (a call of design 14)', async () => {
        const {unit} = await headingUnit();
        unit.panel.crsr();
        const cells: string[][] = [await cursorCells(unit)];
        for (const direction of [1, 1, -1, -1] as const) {
            unit.panel.outer(direction);
            cells.push(await cursorCells(unit));
        }
        expect(cells).toEqual([['r0 16-18'], ['r0 16-18'], ['r0 16-18'], ['r2 3-5'], ['r2 3-5']]);
    });

    it('brings Hdg and its stop back at the next tick when the heading goes, and hides them again when it returns (the KLN 90B rule #458, a call of design 14)', async () => {
        const {unit, props} = await headingUnit();
        const sim = coreSimEnv().sim;
        sim.set('L:KLN90B_HeadingInput', 'bool', false);
        await unit.advance(100);
        await unit.ticks(CALC_TICK + 1);
        expect(props.indicator.isHeadingAvailable()).toBe(false);
        // The entered 200 magnetic is 195 true: its own wind
        const wind = windTriangle(100, 195, 120, 100);
        expect(page(unit)).toEqual([
            'TAS:     100kt  ',
            `Hdg:      200${DEG}  `,
            'Tailwind 020kt  ',
            `${String(Math.round(wind.from)).padStart(3, '0')}${DEG}True ${String(Math.round(wind.speed)).padStart(3, '0')}kt  `,
        ]);
        unit.panel.crsr();
        unit.panel.outer(1);
        expect(await cursorCells(unit)).toEqual(['r1 17-19']);
        // The heading returns while the cursor stands on Hdg: the line goes and the cursor leaves it
        sim.set('L:KLN90B_HeadingInput', 'bool', true);
        await unit.advance(100);
        await unit.ticks(CALC_TICK + 1);
        expect(props.indicator.isHeadingAvailable()).toBe(true);
        expect(page(unit)[1]).toBe(' '.repeat(16));
        expect(await cursorCells(unit)).toEqual(['r0 16-18']);
        expect(props.userSettings.getSetting('cal7Heading').get()).toBe(200);
    });
});
