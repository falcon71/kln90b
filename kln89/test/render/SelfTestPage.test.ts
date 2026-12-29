import {describe, expect, it, vi} from 'vitest';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {poweredUnit, startedUnit} from '../harness/pages';
import {CALC_TICK} from '../harness/nearest';
import {DEFAULT_LVARS} from '../../src/LVars';
import {HeadlessUnit} from '../harness/boot';
import {SelfTestPage} from '../../src/pages/startup/SelfTestPage';
import {InitializationPage} from '../../src/pages/startup/InitializationPage';
import {FROM} from '@klncore/data/NavState';
import {deviationText} from '../../src/controls/displays/DeviationIndicator';
import {decodeDeviation} from '../harness/render/deviation';
import {recordSounds} from '../harness/sounds';

const NO_ALTITUDE_INPUT = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><AltimeterInterfaced>false</AltimeterInterfaced></Input></Instrument></PlaneHTMLConfig>';
const WITH_ALTITUDE_INPUT = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><AltimeterInterfaced>true</AltimeterInterfaced></Input></Instrument></PlaneHTMLConfig>';
const OBS_PANEL = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><ObsSource>1</ObsSource></Input></Instrument></PlaneHTMLConfig>';
const KEY = 'KLN89.TEST.profile_1.';
/** The deviation indicator with the fixed values of the page: FROM, the bar 18 dots right of center (the trainer) */
const CDI = deviationText(-2.5, FROM, 5);

/** Lets the calculation tick read the sim and the page draw it */
async function settle(unit: HeadlessUnit): Promise<void> {
    await unit.advance(1000);
    await unit.ticks(2);
}

describe('Self Test page', () => {
    it('shows its four rows without an altitude input', async () => {
        const {unit} = await startedUnit({panelXml: NO_ALTITUDE_INPUT});
        expect(unit.screen.text()).toEqual([
            `34.5 nm    ${CDI} `,
            '   No Altitude Input   ',
            'RMI 130\u00B0     OBS ---\u00B0  ',
            'ANNUN ON     Pass  Ok? ',
        ]);
        expect(unit.errors).toEqual([]);
    });

    it('shows the deviation indicator in cells 11 to 21 with FROM and the bar 18 dots right of center', async () => {
        // The trainer, 2026-12-04 and 2026-12-05: the FROM triangle, the bar on dot columns 132 and 133
        const {unit} = await startedUnit({panelXml: NO_ALTITUDE_INPUT});
        const cells = Array.from(unit.screen.text()[0]).slice(11, 22).join('');
        expect(decodeDeviation(cells)).toEqual({barColumn: 18, triangle: 'from', flag: false});
    });

    it('shows the barometer and the indicated altitude with an altitude input', async () => {
        const {unit} = await startedUnit({panelXml: WITH_ALTITUDE_INPUT, storage: {[KEY + 'barosetting']: 30.12}});
        coreSimEnv().sim.set('PRESSURE ALTITUDE', 'feet', 1600);
        await settle(unit);
        expect(unit.screen.text()).toEqual([
            `34.5 nm    ${CDI} `,
            'Baro:30.12"  Alt 1800ft',
            'RMI 130\u00B0     OBS ---\u00B0  ',
            'ANNUN ON     Pass  Ok? ',
        ]);
    });

    it('shows dashes for a missing altitude', async () => {
        const {unit, props} = await startedUnit({panelXml: WITH_ALTITUDE_INPUT});
        // The sim fakes have no failure that leaves the altitude missing: the input's value is taken away between two calculation ticks
        props.airdata.pressureAltitude = null;
        await unit.ticks(2);
        expect(unit.screen.text()[1]).toBe('Baro:29.92"  Alt ----ft');
    });

    it('shows dashes instead of an altitude that does not fit its field, and keeps the row at 23 cells', async () => {
        const {unit, props} = await startedUnit({panelXml: WITH_ALTITUDE_INPUT});
        props.airdata.pressureAltitude = 1000000;
        await unit.ticks(2);
        expect(unit.screen.text()[1]).toBe('Baro:29.92"  Alt ----ft');
    });

    it('shows an altitude of five digits in feet in cells 16 to 22', async () => {
        const {unit, props} = await startedUnit({panelXml: WITH_ALTITUDE_INPUT});
        props.airdata.pressureAltitude = 20000;
        await unit.ticks(2);
        expect(unit.screen.text()[1]).toBe('Baro:29.92"  Alt20000ft');
    });

    // The KLN 89 trainer, 2026-12-29: the nearest 100 ft, or the unrounded feet converted to the nearest 10 m
    it.each<['ft' | 'm', number, string]>([
        ['ft', 1783, 'Alt 1800ft'],
        ['ft', 1749, 'Alt 1700ft'],
        ['ft', 1750, 'Alt 1800ft'],
        ['ft', -120, 'Alt -100ft'],
        ['ft', -20, 'Alt    0ft'],
        ['ft', 12345, 'Alt12300ft'],
        ['m', 1783, 'Alt   540m'], // 543.5 m
        ['m', 1749, 'Alt   530m'], // 533.1 m; 1700 ft would be 520 m
        ['m', 1750, 'Alt   530m'], // 533.4 m; 1800 ft would be 550 m
        ['m', -120, 'Alt   -40m'], // -36.6 m
        ['m', -10, 'Alt     0m'], // -3.0 m
        ['m', 12345, 'Alt  3760m'], // 3762.8 m
    ])('rounds the altitude in %s: %i ft', async (altitudeUnit, feet, text) => {
        const {unit, props} = await startedUnit({panelXml: WITH_ALTITUDE_INPUT, storage: {[KEY + 'altitudeUnit']: altitudeUnit}});
        vi.spyOn(props.airdata, 'getIndicatedAlt').mockReturnValue(feet);
        await unit.ticks(2);
        expect(unit.screen.text()[1].substring(13)).toBe(text);
        vi.restoreAllMocks();
    });

    it('shows kilometers, meters and millibars by SET 8', async () => {
        const {unit} = await startedUnit({
            panelXml: WITH_ALTITUDE_INPUT,
            storage: {[KEY + 'barosetting']: 30.12, [KEY + 'distanceUnit']: 'km', [KEY + 'altitudeUnit']: 'm', [KEY + 'baroUnit']: 'mB'},
        });
        coreSimEnv().sim.set('PRESSURE ALTITUDE', 'feet', 1600);
        await settle(unit);
        expect(unit.screen.text()[0]).toBe(`63.9 km    ${CDI} `);
        expect(unit.screen.text()[1]).toBe('Baro:1020mB  Alt   540m');
    });

    it('shows the selected course in three digits, and dashes without one', async () => {
        const {unit} = await startedUnit({panelXml: OBS_PANEL});
        const sim = coreSimEnv().sim;
        sim.set('GPS DRIVES NAV1', 'bool', true);
        sim.set('Nav OBS:1', 'degrees', 210);
        await settle(unit);
        expect(unit.screen.text()[2]).toBe('RMI 130\u00B0     OBS 210\u00B0  ');
        sim.set('Nav OBS:1', 'degrees', 5);
        await settle(unit);
        expect(unit.screen.text()[2]).toBe('RMI 130\u00B0     OBS 005\u00B0  ');
        sim.set('Nav OBS:1', 'degrees', 359.6);
        await settle(unit);
        expect(unit.screen.text()[2]).toBe('RMI 130\u00B0     OBS 360\u00B0  ');
        sim.set('Nav OBS:1', 'degrees', 210.4);
        await settle(unit);
        expect(unit.screen.text()[2]).toBe('RMI 130\u00B0     OBS 210\u00B0  ');
        sim.set('Nav OBS:1', 'degrees', 210.6);
        await settle(unit);
        expect(unit.screen.text()[2]).toBe('RMI 130\u00B0     OBS 211\u00B0  ');
        sim.set('Nav OBS:1', 'degrees', 0);
        await settle(unit);
        expect(unit.screen.text()[2]).toBe('RMI 130\u00B0     OBS 360\u00B0  ');
        sim.set('GPS DRIVES NAV1', 'bool', false);
        await settle(unit);
        expect(unit.screen.text()[2]).toBe('RMI 130\u00B0     OBS ---\u00B0  ');
    });

    it('draws the indicator picture in cells 11 to 21 of row 0', async () => {
        const {unit} = await startedUnit();
        expect(unit.screen.text()[0].substring(11, 22)).toBe(CDI);
        expect(unit.screen.text()[0].substring(0, 11)).toBe('34.5 nm    ');
    });

    it('underlines Ok? from the first frame and darkens it as a whole on the dark tick', async () => {
        const {unit} = await startedUnit();
        const lit = '...................UUU.';
        const dark = '...................BBB.';
        const masks: string[] = [];
        for (let i = 0; i < 4; i++) {
            masks.push(unit.screen.mask()[3]);
            await unit.ticks();
        }
        expect(masks.filter(m => m === lit)).toHaveLength(3);
        expect(masks.filter(m => m === dark)).toHaveLength(1);
        expect(unit.screen.mask().slice(0, 3)).toEqual(Array(3).fill('.'.repeat(23)));
    });

    it('turns the cursor off and on with CRSR, and it returns to Ok?', async () => {
        const {unit} = await startedUnit();
        unit.panel.crsr();
        for (let i = 0; i < 4; i++) {
            await unit.ticks();
            expect(unit.screen.mask()[3]).toBe('.'.repeat(23));
        }
        expect(unit.screen.text()[3]).toBe('ANNUN ON     Pass  Ok? ');
        unit.panel.crsr();
        await unit.ticks();
        expect(unit.screen.mask()[3]).toMatch(/^\.{19}[UB]{3}\.$/);
    });

    it('does nothing on ENT with the cursor off', async () => {
        const {unit} = await startedUnit();
        unit.panel.crsr();
        unit.panel.ent();
        await unit.ticks(2);
        expect(unit.core.pageManager.getMainPage()!.getOverlayPage()).toBeInstanceOf(SelfTestPage);
        expect(unit.screen.text()[3]).toBe('ANNUN ON     Pass  Ok? ');
    });

    it('does nothing on the knobs, CLR and MSG without an altitude input, where Ok? is the only field', async () => {
        const {unit} = await startedUnit({panelXml: NO_ALTITUDE_INPUT});
        const before = unit.screen.text();
        for (const press of [() => unit.panel.outer(1), () => unit.panel.outer(-1), () => unit.panel.inner(1), () => unit.panel.inner(-1), () => unit.panel.clr(), () => unit.panel.msg()]) {
            press();
            await unit.ticks(2);
            expect(unit.screen.text()).toEqual(before);
            expect(unit.core.pageManager.getMainPage()!.getOverlayPage()).toBeInstanceOf(SelfTestPage);
        }
        expect(unit.errors).toEqual([]);
    });

    it('shows the next page after ENT on Ok?', async () => {
        const {unit} = await startedUnit();
        unit.panel.ent();
        await unit.ticks();
        expect(unit.core.pageManager.getMainPage()!.getOverlayPage()).toBeInstanceOf(InitializationPage);
        expect(unit.screen.text()[0]).toBe(' 01 JUN 26   1200 UTC  ');
        expect(unit.errors).toEqual([]);
    });
});

const METERS_PER_NM = 1852;

/** The last value the unit wrote to a SimVar, as a number; undefined if it never wrote it */
function written(name: string): number | undefined {
    const write = coreSimEnv().sim.lastWrite(name);
    return write === undefined ? undefined : Number(write.value);
}

/** The values the unit wrote to an LVar in each of the next display ticks, one array per tick */
async function writesPerTick(unit: HeadlessUnit, name: string, ticks: number): Promise<number[][]> {
    const perTick: number[][] = [];
    const key = name.toUpperCase();
    for (let i = 0; i < ticks; i++) {
        const before = coreSimEnv().sim.writes.length;
        await unit.ticks();
        perTick.push(coreSimEnv().sim.writes.slice(before).filter(write => write.name === key).map(write => Number(write.value)));
    }
    return perTick;
}

describe('the self test on the outputs (3-3; IM 2-66 to 2-68; spec of session 9, section 6)', () => {
    it('on the Self Test page the outputs carry the self-test values', async () => {
        const {unit, props} = await startedUnit();
        expect(unit.core.pageManager.getMainPage()!.getOverlayPage()).toBeInstanceOf(SelfTestPage);
        expect(props.memory.nav.isSelfTestActive).toBe(true);
        await unit.ticks(2 * CALC_TICK);
        expect(written('GPS WP DISTANCE')).toBeCloseTo(34.5 * METERS_PER_NM, 0);
        //-2.5 nm of the engine at a scale of 5: the D-bar half scale right, once the filter has settled
        await unit.ticks(4 * CALC_TICK);
        expect(written('GPS WP CROSS TRK')! / METERS_PER_NM).toBeCloseTo(2.5, 2);
        expect(written('GPS CDI SCALING')! / METERS_PER_NM).toBeCloseTo(5, 6);
        //DTK 315 against the bearing 130: FROM
        expect(written(DEFAULT_LVARS.HSI_TF_FLAGS)).toBe(2);
        expect(written(DEFAULT_LVARS.GPS_WP_BEARING)! * 180 / Math.PI).toBeCloseTo(130, 6);
        expect(written('GPS APPROACH MODE')).toBe(3);
        expect(await writesPerTick(unit, DEFAULT_LVARS.MSG_LIGHT, 4)).toEqual([[1], [1], [1], [1]]);
        expect(await writesPerTick(unit, DEFAULT_LVARS.WPT_LIGHT, 4)).toEqual([[1], [1], [1], [1]]);
        expect(unit.errors).toEqual([]);
    });

    it('Ok? ends the self test', async () => {
        const {unit, props} = await startedUnit();
        await unit.ticks(2 * CALC_TICK);
        expect(written('GPS APPROACH MODE')).toBe(3);
        unit.panel.ent();
        await unit.ticks();
        expect(unit.core.pageManager.getMainPage()!.getOverlayPage()).toBeInstanceOf(InitializationPage);
        expect(props.memory.nav.isSelfTestActive).toBe(false);
        await unit.ticks(2 * CALC_TICK);
        expect(written('GPS APPROACH MODE')).toBe(0);
        expect(written('GPS WP DISTANCE')).toBe(0);
        expect(written(DEFAULT_LVARS.MSG_LIGHT)).toBe(0);
        expect(written(DEFAULT_LVARS.WPT_LIGHT)).toBe(0);
        expect(unit.errors).toEqual([]);
    });

    it('a start with the engine running has no self test', async () => {
        const {unit, props} = await poweredUnit();
        await unit.ticks(2 * CALC_TICK);
        expect(props.memory.nav.isSelfTestActive).toBe(false);
        const modes = coreSimEnv().sim.writes.filter(write => write.name === 'GPS APPROACH MODE').map(write => Number(write.value));
        expect(modes.length).toBeGreaterThan(0);
        expect(modes).not.toContain(3);
        expect(written(DEFAULT_LVARS.MSG_LIGHT)).toBe(0);
        expect(written(DEFAULT_LVARS.WPT_LIGHT)).toBe(0);
    });
});

const ALERT_INSTALLED_WITH_INPUT = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><AltimeterInterfaced>true</AltimeterInterfaced></Input><Output><AltitudeAlertEnabled>true</AltitudeAlertEnabled></Output></Instrument></PlaneHTMLConfig>';
const ALERT_INSTALLED = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Output><AltitudeAlertEnabled>true</AltitudeAlertEnabled></Output></Instrument></PlaneHTMLConfig>';

describe('Self Test page: the barometer field (3-3, figure 3-4; design of session 14, section 8.1)', () => {
    it('is reached by the outer knob from Ok? and a click of the inner knob sets 29.93', async () => {
        const {unit, props} = await startedUnit({panelXml: WITH_ALTITUDE_INPUT});
        unit.panel.outer(-1);
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(props.airdata.barometer).toBe(29.93);
        expect(unit.screen.text()[1].substring(0, 11)).toBe('Baro:29.93"');
        // The field has the cursor, Ok? has not
        expect(unit.screen.mask()[1].substring(5, 10)).toMatch(/^[UB]{5}$/);
        expect(unit.screen.mask()[3]).toBe('.'.repeat(23));
        expect(unit.errors).toEqual([]);
    });

    it('steps by one whole mB with SET 8 in mB', async () => {
        const {unit, props} = await startedUnit({
            panelXml: WITH_ALTITUDE_INPUT,
            storage: {[KEY + 'barosetting']: 30.12, [KEY + 'baroUnit']: 'mB'},
        });
        expect(unit.screen.text()[1].substring(0, 11)).toBe('Baro:1020mB');
        unit.panel.outer(-1);
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(unit.screen.text()[1].substring(0, 11)).toBe('Baro:1021mB');
        expect(props.airdata.barometer).toBe(30.15);
        expect(unit.screen.mask()[1].substring(5, 9)).toMatch(/^[UB]{4}$/);
    });

    it('goes back to Ok? with the outer knob clockwise, which approves on ENT', async () => {
        const {unit} = await startedUnit({panelXml: WITH_ALTITUDE_INPUT});
        unit.panel.outer(-1);
        unit.panel.outer(1);
        unit.panel.ent();
        await unit.ticks();
        expect(unit.core.pageManager.getMainPage()!.getOverlayPage()).toBeInstanceOf(InitializationPage);
    });

    it('has no field without an altitude input: the row stays, and Ok? is the only field', async () => {
        const {unit, props} = await startedUnit({panelXml: NO_ALTITUDE_INPUT});
        unit.panel.outer(-1);
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(unit.screen.text()[1]).toBe('   No Altitude Input   ');
        expect(props.airdata.barometer).toBe(29.92);
        expect(unit.screen.mask()[1]).toBe('.'.repeat(23));
        unit.panel.ent();
        await unit.ticks();
        expect(unit.core.pageManager.getMainPage()!.getOverlayPage()).toBeInstanceOf(InitializationPage);
    });
});

describe('Self Test page: the five tones of Ok? (IM 2-68; design of session 14, section 12)', () => {
    async function tonesAfterOk(panelXml: string, storage: Record<string, unknown> = {}): Promise<string[]> {
        const {unit} = await startedUnit({panelXml, storage});
        const sounds = recordSounds(unit);
        unit.panel.ent();
        await unit.ticks();
        sounds.finishAll();
        return sounds.ids;
    }

    it('plays five short tones with alerting installed', async () => {
        expect(await tonesAfterOk(ALERT_INSTALLED)).toEqual(Array(5).fill('kln_short_beep'));
    });

    it('plays them whatever SET 9 says of the alert', async () => {
        expect(await tonesAfterOk(ALERT_INSTALLED, {[KEY + 'altAlertEnabled']: false})).toEqual(Array(5).fill('kln_short_beep'));
        expect(await tonesAfterOk(ALERT_INSTALLED, {[KEY + 'altAlertEnabled']: true})).toEqual(Array(5).fill('kln_short_beep'));
    });

    it('plays none without alerting installed', async () => {
        expect(await tonesAfterOk(NO_ALTITUDE_INPUT)).toEqual([]);
        expect(await tonesAfterOk(ALERT_INSTALLED_WITH_INPUT.replace('true</AltitudeAlertEnabled>', 'false</AltitudeAlertEnabled>'))).toEqual([]);
    });

    it('plays none on ENT while the cursor is off', async () => {
        const {unit} = await startedUnit({panelXml: ALERT_INSTALLED});
        const sounds = recordSounds(unit);
        unit.panel.crsr();
        unit.panel.ent();
        await unit.ticks();
        sounds.finishAll();
        expect(sounds.ids).toEqual([]);
    });
});

// Source: cfg/panel.xml (Input.AltimeterInterfaced is irrelevant with an air data computer), 3-3, figure 3-4
describe('Self Test page with the altitude from the air data computer and no encoding altimeter (#617)', () => {
    const AIR_DATA_ONLY = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><AltimeterInterfaced>false</AltimeterInterfaced>'
        + '<Airdata><IsInterfaced>true</IsInterfaced></Airdata></Input></Instrument></PlaneHTMLConfig>';

    it('shows the altitude and the barometer, which the pilot sets', async () => {
        const {unit, props} = await startedUnit({panelXml: AIR_DATA_ONLY});
        coreSimEnv().sim.set('PRESSURE ALTITUDE', 'feet', 20000);
        await settle(unit);
        expect(unit.screen.text()[1]).toBe('Baro:29.92"  Alt20000ft');
        unit.panel.outer(-1);
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(props.airdata.barometer).toBeCloseTo(29.93, 6);
        expect(unit.screen.text()[1].substring(0, 11)).toBe('Baro:29.93"');
        expect(unit.errors).toEqual([]);
    });
});

// Source: design 14 (the Self Test page with an air data computer that sends the barometer); the row's layout is figure 3-4
describe('Self Test page with the barometer from the air data computer (design of session 16, section 14)', () => {
    const BARO_TRANSMITTED = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><Airdata><IsInterfaced>true</IsInterfaced>'
        + '<BaroSource>1</BaroSource></Airdata></Input></Instrument></PlaneHTMLConfig>';

    it('shows KOHLSMAN SETTING HG:1 in the barometer, which is no field: Ok? is the one field', async () => {
        coreSimEnv().sim.set('KOHLSMAN SETTING HG:1', 'inches of mercury', 30.11);
        const {unit, props} = await startedUnit({panelXml: BARO_TRANSMITTED});
        await settle(unit);
        expect(unit.screen.text()[1].substring(0, 11)).toBe('Baro:30.11"');
        // The cursor is on Ok? and the outer knob finds no barometer before it
        unit.panel.outer(-1);
        unit.panel.inner(1);
        await unit.ticks(2);
        expect(props.airdata.barometer).toBe(30.11);
        expect(unit.screen.text()[1].substring(0, 11)).toBe('Baro:30.11"');
        expect(unit.screen.mask()[1].substring(5, 10)).toBe('.....');
        expect(unit.screen.mask()[3].substring(19, 22)).toMatch(/^[UB]{3}$/);
        unit.panel.ent();
        await unit.ticks();
        expect(unit.core.pageManager.getMainPage()!.getOverlayPage()).toBeInstanceOf(InitializationPage);
    });
});
