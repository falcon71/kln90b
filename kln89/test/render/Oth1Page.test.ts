import {afterEach, describe, expect, it, vi} from 'vitest';
import {GpsGeometry} from '@klncore/gps/GpsSolution';
import * as status from '@klncore/gps/ReceiverStatus';
import {ReceiverState} from '@klncore/gps/ReceiverStatus';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {mainPage, poweredUnit, poweredUnitWithoutFix, startedUnit} from '../harness/pages';
import {BootOptions, HeadlessUnit} from '../harness/boot';
import {PageProps} from '../../src/pages/Page';
import {Oth1Page} from '../../src/pages/Oth1Page';
import {NavMode} from '@klncore/data/NavState';
import {testDatabase} from '../harness/navdata';
import {setFlightplan} from '../harness/flightplan';
import {destination} from '../harness/geo';
import {temporary} from '../harness/navigation';
import {CALC_TICK} from '../harness/nearest';
import {approachWorld, setApproach} from '../harness/approaches';

const KEY = 'KLN89.TEST.profile_1.';
const DOTS = '.'.repeat(23);
/** The dot column of the page bar over OTH */
const OTH_BAR = 151;

afterEach(() => {
    vi.restoreAllMocks();
});

/** From the frame at NAV 1 to OTH 1: the outer knob four types on */
async function toOth1(unit: HeadlessUnit): Promise<void> {
    unit.panel.outer(4);
    await unit.ticks();
}

async function oth1Unit(options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await poweredUnit(options);
    await toOth1(booted.unit);
    return booted;
}

/** The page area's rows: 16 cells each, right of the status column and the divider */
function page(unit: HeadlessUnit): string[] {
    return unit.screen.text().map(row => row.substring(7));
}

/** Gives the receiver's solution an error; the real solution is recomputed by every calculation tick */
function fakeError(props: PageProps, epeNm: number): void {
    const real = props.gps.solution;
    vi.spyOn(props.gps, 'solution', 'get').mockReturnValue({...real, epeNm} as GpsGeometry);
}

/** The aircraft's altitude in the sim; the receiver's measurement takes it at the next calculation tick */
async function flyAt(unit: HeadlessUnit, feet: number): Promise<void> {
    coreSimEnv().sim.set('PLANE ALTITUDE', 'feet', feet);
    await unit.advance(1000);
}

describe('OTH 1', () => {
    it('shows the state, the GPS altitude and the position error in their cells', async () => {
        const {unit, props} = await oth1Unit();
        await flyAt(unit, 1450);
        fakeError(props, 0.02);
        vi.spyOn(status, 'receiverState').mockReturnValue(ReceiverState.NavData);
        await unit.ticks();
        expect(page(unit)).toEqual([
            'State     NAV D ',
            'GPS Alt  1450ft ',
            'Estimated Posn  ',
            ' Error  0.02nm  ',
        ]);
        expect(unit.screen.text()[3]).toBe('OTH 1 | Error  0.02nm  ');
        expect(unit.screen.mask()).toEqual([DOTS, DOTS, DOTS, DOTS]);
        expect(unit.screen.pageBarColumn()).toBe(OTH_BAR);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Oth1Page);
        expect(unit.errors).toEqual([]);
    });

    it('shows dashes for the altitude and the error without a fix', async () => {
        const {unit} = await poweredUnitWithoutFix();
        await toOth1(unit);
        expect(page(unit)[0]).toMatch(/^State {6}(ACQ|INIT) *$/);
        expect(page(unit)[2]).toBe('Estimated Posn  ');
        expect(page(unit)[1]).toBe('GPS Alt -----ft ');
        expect(page(unit)[3]).toBe(' Error -----nm  ');
        expect(unit.errors).toEqual([]);
    });

    it('shows dashes for the error without a fix even when the solution holds a finite value', async () => {
        const {unit, props} = await poweredUnitWithoutFix();
        await toOth1(unit);
        fakeError(props, 0.02);
        await unit.ticks();
        expect(props.gps.isValid()).toBe(false);
        expect(page(unit)[3]).toBe(' Error -----nm  ');
    });

    it('keeps the units of SET 8 on the dashes without a fix', async () => {
        const {unit, props} = await poweredUnitWithoutFix({storage: {[KEY + 'altitudeUnit']: 'm', [KEY + 'distanceUnit']: 'km'}});
        await toOth1(unit);
        fakeError(props, 0.02);
        await unit.ticks();
        expect(page(unit)[1]).toBe('GPS Alt -----m  ');
        expect(page(unit)[3]).toBe(' Error -----km  ');
    });

    it('reads INIT and dashes with an empty receiver memory and Real acquisition', async () => {
        const {unit, props} = await startedUnit({fastGps: false, position: undefined, almanac: false});
        expect(props.gps.isValid()).toBe(false);
        mainPage(unit).popOverlayPage();
        unit.panel.outer(4);
        await unit.ticks();
        expect(page(unit)).toEqual([
            'State      INIT ',
            'GPS Alt -----ft ',
            'Estimated Posn  ',
            ' Error -----nm  ',
        ]);
    });

    it('shows each state right-aligned in columns 11 to 15', async () => {
        const {unit} = await oth1Unit();
        const texts: [ReceiverState, string][] = [
            [ReceiverState.Failed, 'State     FAILR '],
            [ReceiverState.Degraded, 'State     DEGRD '],
            [ReceiverState.NavData, 'State     NAV D '],
            [ReceiverState.NavAltitude, 'State     NAV A '],
            [ReceiverState.Nav, 'State       NAV '],
            [ReceiverState.Transition, 'State      TRAN '],
            [ReceiverState.Acquisition, 'State       ACQ '],
            [ReceiverState.Init, 'State      INIT '],
        ];
        const shown: string[] = [];
        for (const [state] of texts) {
            vi.spyOn(status, 'receiverState').mockReturnValue(state);
            await unit.ticks();
            shown.push(page(unit)[0]);
        }
        expect(shown).toEqual(texts.map(([, text]) => text));
    });

    it('asks for the state with the en route alert limit of 2 NM', async () => {
        const {unit, props} = await oth1Unit();
        const spy = vi.spyOn(status, 'receiverState');
        await unit.ticks();
        expect(spy).toHaveBeenCalledWith(props.gps, 2);
    });

    it('shows the state of the receiver as it goes from the search to the fix', async () => {
        const {unit, props} = await startedUnit({fastGps: false});
        mainPage(unit).popOverlayPage();
        unit.panel.outer(4);
        const seen = new Set<string>();
        for (let s = 0; s < 300 && !props.gps.isValid(); s++) {
            await unit.advance(1000);
            seen.add(page(unit)[0]);
        }
        expect(props.gps.isValid()).toBe(true);
        await unit.advance(2000);
        expect(page(unit)[0]).toMatch(/^State {5,6}(NAV D|NAV A| NAV)\s*$/);
        expect(page(unit)[1]).not.toContain('-');
        expect([...seen].some(row => row.includes('ACQ'))).toBe(true);
    });

    it('shows the error of the real solution, two decimals', async () => {
        const {unit, props} = await oth1Unit();
        await unit.advance(2000);
        const epe = props.gps.solution.epeNm;
        // 0.00501 NM, the error of the solution at the exact measurement's geometry
        expect(epe).toBeCloseTo(0.005, 3);
        expect(page(unit)[3]).toBe(' Error  0.01nm  ');
    });

    it('shows the altitude and the error in meters and kilometers by SET 8', async () => {
        const {unit, props} = await oth1Unit({storage: {[KEY + 'altitudeUnit']: 'm', [KEY + 'distanceUnit']: 'km'}});
        await flyAt(unit, 1450);
        fakeError(props, 0.02);
        await unit.ticks();
        // 1450 ft are 441.96 m, to the nearest 10 m 440 m; 0.02 NM are 0.04 km
        expect(page(unit).slice(1)).toEqual([
            'GPS Alt   440m  ',
            'Estimated Posn  ',
            ' Error  0.04km  ',
        ]);
    });

    it('follows a change of the units while the page shows', async () => {
        const {unit, props} = await oth1Unit();
        await flyAt(unit, 1450);
        fakeError(props, 0.02);
        await unit.ticks();
        expect(page(unit)[1]).toBe('GPS Alt  1450ft ');
        props.userSettings.getSetting('altitudeUnit').set('m');
        props.userSettings.getSetting('distanceUnit').set('km');
        await unit.ticks();
        expect(page(unit)[1]).toBe('GPS Alt   440m  ');
        expect(page(unit)[3]).toBe(' Error  0.04km  ');
    });

    it('keeps values that are big, small or negative in their cells', async () => {
        const {unit, props} = await oth1Unit();
        const altitudes: [number, string][] = [
            [-150, 'GPS Alt  -150ft '],
            [12500, 'GPS Alt 12500ft '],
        ];
        const shown: string[] = [];
        for (const [feet] of altitudes) {
            await flyAt(unit, feet);
            shown.push(page(unit)[1]);
        }
        expect(shown).toEqual(altitudes.map(([, text]) => text));
        const errors: [number, string][] = [
            [12.3, ' Error 12.30nm  '],
            [250, ' Error>99.99nm  '],
            [99.994, ' Error>99.99nm  '],
            [0, ' Error  0.00nm  '],
        ];
        const errorTexts: string[] = [];
        for (const [epe] of errors) {
            fakeError(props, epe);
            await unit.ticks();
            errorTexts.push(page(unit)[3]);
        }
        expect(errorTexts).toEqual(errors.map(([, text]) => text));
        expect(unit.screen.mask()).toEqual([DOTS, DOTS, DOTS, DOTS]);
    });

    // The KLN 89 trainer, 2026-12-29: in feet the whole feet, the fraction cut off
    it.each<[number, string]>([
        [1457.9, 'GPS Alt  1457ft '],
        [1457.2, 'GPS Alt  1457ft '],
        [-1234.7, 'GPS Alt -1234ft '],
        [-0.5, 'GPS Alt     0ft '],
    ])('cuts the fraction of %f ft off', async (feet, row) => {
        const {unit} = await oth1Unit();
        await flyAt(unit, feet);
        expect(page(unit)[1]).toBe(row);
    });

    // The KLN 89 trainer, 2026-12-29: in meters the whole feet x 0.3048, to the nearest 10 m
    it.each<[number, string]>([
        [1450, 'GPS Alt   440m  '], // 441.96 m
        [1499.4, 'GPS Alt   460m  '], // 1499 ft are 456.9 m
        [9999.2, 'GPS Alt  3050m  '], // 9999 ft are 3047.7 m
        [-1234.7, 'GPS Alt  -380m  '], // -1234 ft are -376.1 m
        [-10, 'GPS Alt     0m  '], // -3.0 m, never -0
        //1493 ft are 455.07 m and 1492 ft 454.76 m: 1492.9 ft cut to 1492 ft stay below the half
        [1492.9, 'GPS Alt   450m  '],
    ])('shows %f ft in meters to the nearest 10 m', async (feet, row) => {
        const {unit} = await oth1Unit({storage: {[KEY + 'altitudeUnit']: 'm'}});
        await flyAt(unit, feet);
        expect(page(unit)[1]).toBe(row);
    });

    // The unit's own overflow (the KLN 89 trainer, 2026-12-29): a signed number of 16 bits, dashed where its text is
    // longer than the five cells
    it.each<[number, string]>([
        [32767.9, 'GPS Alt 32767ft '],
        [32768.5, 'GPS Alt -----ft '], // -32768
        [55530, 'GPS Alt -----ft '], // -10006
        [55540, 'GPS Alt -9996ft '],
        [60000, 'GPS Alt -5536ft '],
        [65535.5, 'GPS Alt    -1ft '],
        [65540, 'GPS Alt     4ft '],
        [70000, 'GPS Alt  4464ft '],
        [-9999.5, 'GPS Alt -9999ft '],
        [-10001, 'GPS Alt -----ft '],
    ])('wraps the number at 16 bits: %f ft', async (feet, row) => {
        const {unit} = await oth1Unit();
        await flyAt(unit, feet);
        expect(page(unit)[1]).toBe(row);
        expect(unit.screen.mask()).toEqual([DOTS, DOTS, DOTS, DOTS]);
    });

    it.each<[number, string]>([
        [41000, 'GPS Alt 12500m  '], // 12496.8 m
        [70000, 'GPS Alt 21340m  '], // 21336 m
        [123456, 'GPS Alt -----m  '], // 37630 m wraps to -27906
    ])('wraps the meters, not the feet they come from: %f ft', async (feet, row) => {
        const {unit} = await oth1Unit({storage: {[KEY + 'altitudeUnit']: 'm'}});
        await flyAt(unit, feet);
        expect(page(unit)[1]).toBe(row);
    });

    // The KLN 89 trainer, 2026-12-29: `>` before the value while the error in the unit shown is above 99.99
    it.each<[number, string]>([
        [99.5, ' Error 99.50nm  '],
        [99.99, ' Error 99.99nm  '],
        [99.991, ' Error>99.99nm  '],
        [150, ' Error>99.99nm  '],
    ])('marks an error of %f NM above 99.99', async (epe, row) => {
        const {unit, props} = await oth1Unit();
        fakeError(props, epe);
        await unit.ticks();
        expect(page(unit)[3]).toBe(row);
    });

    it.each<[number, string]>([
        [53, ' Error 98.16km  '], // 98.156 km
        [54, ' Error>99.99km  '], // 100.008 km
    ])('judges the mark on the kilometers shown: %f NM', async (epe, row) => {
        const {unit, props} = await oth1Unit({storage: {[KEY + 'distanceUnit']: 'km'}});
        fakeError(props, epe);
        await unit.ticks();
        expect(page(unit)[3]).toBe(row);
    });

    it('takes the mark away when the error falls again or the fix goes', async () => {
        const {unit, props} = await oth1Unit();
        fakeError(props, 150);
        await unit.ticks();
        expect(page(unit)[3]).toBe(' Error>99.99nm  ');
        fakeError(props, 1);
        await unit.ticks();
        expect(page(unit)[3]).toBe(' Error  1.00nm  ');
        fakeError(props, 150);
        await unit.ticks();
        vi.spyOn(props.gps, 'isValid').mockReturnValue(false);
        await unit.ticks();
        expect(page(unit)[3]).toBe(' Error -----nm  ');
    });

    it('with the course read from the indicator Leg is no stop, so CRSR does nothing (the maintainer, 2026-12-13)', async () => {
        const {unit, props} = await oth1Unit();
        const sim = coreSimEnv().sim;
        sim.set('GPS DRIVES NAV1', 'bool', true);
        sim.set('NAV OBS:1', 'degrees', 123);
        await unit.ticks(2 * CALC_TICK);
        expect(props.modeController.isObsReadFromIndicator()).toBe(true);
        unit.panel.crsr();
        await unit.ticks();
        expect(unit.screen.text()[3].substring(0, 6)).toBe('OTH 1 ');
        expect(unit.screen.mask()[2].substring(3, 6)).toBe('...');
        expect(unit.errors).toEqual([]);
    });

    it('has no field of its own: CRSR puts the cursor on Leg, its only stop; the outer knob keeps it there (the trainer, 2026-12-08)', async () => {
        const {unit} = await oth1Unit();
        // The state may change from tick to tick here, so the cells are read at each tick rather than over a flash cycle
        const onLeg = () => unit.screen.text()[2].substring(3, 6) === 'Leg' && /^[UuB]{3}$/.test(unit.screen.mask()[2].substring(3, 6));
        const pageArea = () => unit.screen.mask().map(row => row.substring(7));
        unit.panel.crsr();
        await unit.ticks();
        expect(unit.screen.text()[3].substring(0, 6)).toBe('*CRSR*');
        expect(onLeg()).toBe(true);
        expect(pageArea()).toEqual(Array(4).fill('.'.repeat(16)));
        for (const clicks of [1, -1]) {
            unit.panel.outer(clicks);
            await unit.ticks();
            expect(onLeg()).toBe(true);
            expect(mainPage(unit).getPage()).toBeInstanceOf(Oth1Page);
        }
        unit.panel.crsr();
        await unit.ticks();
        expect(onLeg()).toBe(false);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('OTH 1 ');
        expect(unit.errors).toEqual([]);
    });
});

describe('OTH 1, DEGRD by the alert limit of the mode (design of session 19a, section 10)', () => {
    /**
     * OTH 1 of a unit with FPL 0 `BAE [UGi UGf RW23m UGh] KUGN`, the aircraft 40 NM south of KUGN, where the controller
     * arms nothing by itself, the FAF UGf active by a Direct To, so that the mode set by the test holds
     */
    async function approachOth1(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
        const world = approachWorld();
        const at = destination(world.kugn, 180, 40);
        const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities], position: at});
        setFlightplan(props, 0, [world.bae, world.kugn]);
        await setApproach(props, world.kugn, 'NDB 23', 'UG', 1);
        props.memory.nav.activeWaypoint.directToFlightplanIndex(temporary(at), 2);
        await unit.advance(1000);
        await toOth1(unit);
        return {unit, props};
    }

    /** The mode set, a calculation tick, and the state's row; the mode must have held */
    async function stateIn(unit: HeadlessUnit, props: PageProps, mode: NavMode): Promise<string> {
        props.memory.nav.navmode = mode;
        await unit.advance(1000);
        expect(props.memory.nav.navmode).toBe(mode);
        return page(unit)[0];
    }

    /** A solution of six satellites whose protection level is maxSlope x 5 m x 5.3 (RaimMessages.test.ts) */
    function spySlope(props: PageProps, maxSlope: number): void {
        const geometry: GpsGeometry = {valid: true, satellites: 6, altitudeAided: false, measurements: 6, hdop: 1, cNorth: 0.5, cEast: 0.5, epeNm: 0.01, maxSlope};
        vi.spyOn(props.gps, 'solution', 'get').mockReturnValue(geometry);
    }

    const NOT_DEGRADED = /^State {5,7}(NAV D|NAV) $/;

    it('asks for the state with 2 NM en route, 1 NM armed and 0.3 NM active (halForMode)', async () => {
        const {unit, props} = await approachOth1();
        const spy = vi.spyOn(status, 'receiverState');
        const limits: number[] = [];
        for (const mode of [NavMode.ENR_LEG, NavMode.ARM_LEG, NavMode.APR_LEG, NavMode.ENR_OBS, NavMode.ARM_OBS]) {
            await stateIn(unit, props, mode);
            const call = spy.mock.lastCall!;
            expect(call[0]).toBe(props.gps);
            limits.push(call[1]);
        }
        expect(limits).toEqual([2, 1, 0.3, 2, 1]);
    });

    it('a protection level of 0.57 NM shows DEGRD in ACTV only', async () => {
        const {unit, props} = await approachOth1();
        // HPL 40 x 5 m x 5.3 = 0.57 NM: within 2 NM and 1 NM, beyond 0.3 NM
        spySlope(props, 40);
        expect(await stateIn(unit, props, NavMode.ENR_LEG)).toMatch(NOT_DEGRADED);
        expect(await stateIn(unit, props, NavMode.ARM_LEG)).toMatch(NOT_DEGRADED);
        expect(await stateIn(unit, props, NavMode.APR_LEG)).toBe('State     DEGRD ');
        expect(await stateIn(unit, props, NavMode.ARM_LEG)).toMatch(NOT_DEGRADED);
    });

    it('a protection level of 1.14 NM shows DEGRD armed and active, not en route', async () => {
        const {unit, props} = await approachOth1();
        // HPL 80 x 5 m x 5.3 = 1.14 NM: within 2 NM, beyond 1 NM
        spySlope(props, 80);
        expect(await stateIn(unit, props, NavMode.ENR_LEG)).toMatch(NOT_DEGRADED);
        expect(await stateIn(unit, props, NavMode.ARM_LEG)).toBe('State     DEGRD ');
        expect(await stateIn(unit, props, NavMode.APR_LEG)).toBe('State     DEGRD ');
        expect(await stateIn(unit, props, NavMode.ENR_LEG)).toMatch(NOT_DEGRADED);
    });
});
