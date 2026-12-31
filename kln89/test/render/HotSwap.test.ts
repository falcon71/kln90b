import {afterEach, describe, expect, it, vi} from 'vitest';
import {Facility} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {HOME, mainPage, poweredUnit} from '../harness/pages';
import {bootUnit, HeadlessUnit} from '../harness/boot';
import {testDatabase} from '../harness/navdata';
import {destination} from '../harness/geo';
import {directTo} from '../harness/navigation';
import {showPage} from '../harness/waypointPages';
import {moveAircraft, moveUntilCalcTick} from '../harness/nearest';
import {setFlightplan} from '../harness/flightplan';
import {approachWorld, setApproach} from '../harness/approaches';
import {NavMode} from '@klncore/data/NavState';
import {GPSEvents} from '@klncore/gps/Gps';
import {DEFAULT_LVARS} from '../../src/LVars';

// Hot swap (spec of session 9, section 7.2): L:KLN90B_Disabled takes the unit out of the aircraft without a power-off.
// The poll of SimVarSync reads it every 100 ms, so each test advances 100 ms after setting it

afterEach(() => {
    vi.restoreAllMocks();
});

/** ZZSH of the test database, 18 NM north of HOME */
function zzsh(): Facility {
    return testDatabase().find(facility => facility.icaoStruct.ident === 'ZZSH')!;
}

/** The last value the unit wrote to a SimVar, undefined if it never wrote it */
function written(name: string): number | string | undefined {
    return coreSimEnv().sim.lastWrite(name)?.value;
}

function writeCount(name: string): number {
    return coreSimEnv().sim.writeCount(name);
}

/** The writes from the given index of the write log on whose names start with GPS */
function gpsWritesFrom(index: number): { name: string, value: unknown }[] {
    return coreSimEnv().sim.writes.slice(index).filter(write => write.name.startsWith('GPS '))
        .map(write => ({name: write.name, value: write.value}));
}

/** The key events of the sim's OBS mode the unit sent from the given index of the event log on (GPS OBS ACTIVE is read-only) */
function obsEventsFrom(index: number): string[] {
    return coreSimEnv().sim.keyEvents.slice(index).map(event => event.name).filter(name => name.startsWith('K:GPS_OBS'));
}

async function setDisabled(unit: HeadlessUnit, disabled: boolean): Promise<void> {
    coreSimEnv().sim.set(DEFAULT_LVARS.DISABLE, 'bool', disabled);
    await unit.advance(100);
}

const NO_GPS_SIMVARS = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Output><WriteGPSSimVars>false</WriteGPSSimVars></Output></Instrument></PlaneHTMLConfig>';

/** A panel.xml whose Input.ElectricitySimVar is L:TEST_POWER */
const ELECTRICITY_XML = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><ElectricitySimVar>L:TEST_POWER</ElectricitySimVar></Input></Instrument></PlaneHTMLConfig>';

/** A powered unit navigating a Direct To to ZZSH from 1 NM west of HOME, so that the deviation and the distance are live */
async function navigatingUnit(panelXml?: string) {
    const booted = await poweredUnit({
        facilities: testDatabase(),
        panelXml,
        beforeInit: () => coreSimEnv().sim.set('L:TEST_POWER', 'bool', true),
    });
    directTo(booted.props, destination(HOME, 270, 1), zzsh());
    await booted.unit.ticks(8);
    expect(written('GPS WP NEXT ID')).toBe('ZZSH');
    expect(written(DEFAULT_LVARS.HSI_TF_FLAGS)).toBe(1);
    return booted;
}

describe('hot swap', () => {
    it('disabling stops the ticks, releases the GPS and drops every event', async () => {
        const {unit} = await navigatingUnit();
        expect(written('GPS OVERRIDDEN')).toBe(1);

        await setDisabled(unit, true);
        expect(written('GPS OVERRIDDEN')).toBe(0);
        // A disabled unit keeps the value it had (spec of session 9, section 4.3)
        expect(written(DEFAULT_LVARS.RS232_OUTPUT_TRANSMITTED)).toBe(1);

        const distances = writeCount('GPS WP DISTANCE');
        const page = mainPage(unit).getPage();
        const screen = unit.screen.text();
        await unit.ticks(8);
        expect(writeCount('GPS WP DISTANCE')).toBe(distances);

        // The power event and the knob reach nothing: the unit stays on, on the same page
        unit.panel.power();
        unit.panel.inner(1);
        await unit.ticks(8);
        expect(Boolean(coreSimEnv().sim.get(DEFAULT_LVARS.POWER, 'bool'))).toBe(true);
        expect(mainPage(unit).getPage()).toBe(page);
        expect(unit.screen.text()).toEqual(screen);
        expect(writeCount('GPS WP DISTANCE')).toBe(distances);
        expect(unit.errors).toEqual([]);
    });

    // "Left for later" of session 8b: TickController.setEnabled(false) calls InputsTick.onTicksStopped, which passes it to
    // the receiver
    it('disabling stops the receiver\'s tracking through InputsTick.onTicksStopped', async () => {
        const {unit, props} = await navigatingUnit();
        const stopped = vi.spyOn(props.gps, 'onTicksStopped');

        await unit.advance(500);
        expect(stopped).not.toHaveBeenCalled();
        await setDisabled(unit, true);
        expect(stopped).toHaveBeenCalledTimes(1);
        await unit.advance(500);
        expect(stopped).toHaveBeenCalledTimes(1);
    });

    it('disabling leaves keyboard mode', async () => {
        const {unit} = await poweredUnit({facilities: testDatabase()});
        await showPage(unit, 'VOR', 1);
        unit.panel.keyboard();
        await unit.ticks();
        expect(unit.core.pageManager.isKeyboardActive()).toBe(true);

        await setDisabled(unit, true);
        expect(unit.core.pageManager.isKeyboardActive()).toBe(false);
    });

    it('enabling claims the GPS again and writes its null state once, and the ticks resume', async () => {
        const {unit} = await navigatingUnit();
        await setDisabled(unit, true);
        await unit.ticks(4);
        const distances = writeCount('GPS WP DISTANCE');
        const from = coreSimEnv().sim.writes.length;

        await setDisabled(unit, false);
        await unit.ticks(8);

        // The claim is the first GPS write of the resume; every calculation tick claims again (NavCalculator)
        expect(written('GPS OVERRIDDEN')).toBe(1);
        // The null state first, once, then the ticks write the live values over it
        const nextIds = gpsWritesFrom(from).filter(write => write.name === 'GPS WP NEXT ID').map(write => write.value);
        expect(nextIds[0]).toBe('');
        expect(nextIds.filter(id => id === '')).toEqual(['']);
        expect(nextIds[nextIds.length - 1]).toBe('ZZSH');
        expect(gpsWritesFrom(from)[0]).toEqual({name: 'GPS OVERRIDDEN', value: 1});
        expect(writeCount('GPS WP DISTANCE')).toBeGreaterThan(distances + 1);
        expect(Number(written('GPS WP DISTANCE'))).toBeGreaterThan(30000);
        expect(unit.errors).toEqual([]);
    });

    // #643: the null state of the resume stands until the first calculation; the cross track of a minute ago is not carried on over it
    it('the first second after the resume sends no deviation of the time before', async () => {
        const {unit, props} = await navigatingUnit();
        const sim = coreSimEnv().sim;
        const start = destination(HOME, 0, 2);
        await moveUntilCalcTick(unit, props, start, 360, 45);
        expect(props.memory.nav.xtkSpeed).toBeGreaterThan(0.05); // Preconditions
        expect(Math.abs(Number(written('GPS WP CROSS TRK')))).toBeGreaterThan(1000);

        await setDisabled(unit, true);
        const away = destination(start, 45, 6);
        moveAircraft(away.lat, away.lon);
        await unit.advance(60_000);
        const from = sim.writes.length;
        const calculated = props.memory.nav.xtkToActive;
        await setDisabled(unit, false);
        await unit.advance(900);

        expect(props.memory.nav.xtkToActive).toBe(calculated); // Precondition: no calculation yet
        // The filter of the D-bar falls to 0 from the value it stood at
        const deviations = gpsWritesFrom(from).filter(write => write.name === 'GPS WP CROSS TRK').map(write => Math.abs(Number(write.value)));
        expect(deviations.length).toBeGreaterThan(10);
        for (let i = 2; i < deviations.length; i++) {
            expect(deviations[i]).toBeLessThan(deviations[i - 1]);
        }
        expect(deviations[deviations.length - 1]).toBeLessThan(100);

        await unit.ticks(8);
        expect(Math.abs(Number(written('GPS WP CROSS TRK')) / 1852 + props.memory.nav.xtkToActive!)).toBeLessThan(0.01);
        expect(props.memory.nav.xtkToActive).toBeGreaterThan(4);
    });

    it('a power change while disabled does not claim the GPS, and still writes the L:KLN89 null state', async () => {
        const {unit} = await navigatingUnit(ELECTRICITY_XML);
        await setDisabled(unit, true);
        const claims = writeCount('GPS OVERRIDDEN');
        const from = coreSimEnv().sim.writes.length;

        // Past the ride-through of 1500 ms
        coreSimEnv().sim.set('L:TEST_POWER', 'bool', false);
        await unit.advance(2000);

        expect(written(DEFAULT_LVARS.HSI_TF_FLAGS)).toBe(0);
        // A power change writes it false also while disabled, as the KLN 90B's TransmitterStatus
        expect(written(DEFAULT_LVARS.RS232_OUTPUT_TRANSMITTED)).toBe(0);
        expect(writeCount('GPS OVERRIDDEN')).toBe(claims);
        expect(written('GPS OVERRIDDEN')).toBe(0);
        expect(gpsWritesFrom(from)).toEqual([]);

        // On again, still disabled: no claim either
        coreSimEnv().sim.set('L:TEST_POWER', 'bool', true);
        await unit.advance(200);
        expect(gpsWritesFrom(from)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    // The KLN 90B's #610, which the KLN 89 does not have: its resume always writes the null state. No tick runs while the
    // unit is off, so nothing else would replace what the other unit wrote
    it('put back while it is off, writes the null state over the other unit\'s values', async () => {
        const {unit} = await navigatingUnit(ELECTRICITY_XML);
        await setDisabled(unit, true);
        coreSimEnv().sim.set('L:TEST_POWER', 'bool', false);
        await unit.advance(2000); // Past the ride-through
        const sim = coreSimEnv().sim;
        sim.set('GPS WP DISTANCE', 'meters', 12345);
        sim.set('GPS WP NEXT ID', 'string', 'OTHER');

        await setDisabled(unit, false);

        expect(sim.get('GPS OVERRIDDEN', 'bool')).toBe(1);
        expect(sim.get('GPS WP DISTANCE', 'meters')).toBe(0);
        expect(sim.get('GPS WP NEXT ID', 'string')).toBe('');
        expect(unit.errors).toEqual([]);
    });

    // The sim's OBS mode goes with the GPS SimVars: it belongs to the other unit while this one is out of the aircraft
    it('loses its electricity in OBS mode while disabled: the sim\'s OBS mode ends only when it is put back (#632)', async () => {
        const {unit, props} = await navigatingUnit(ELECTRICITY_XML);
        unit.panel.obs();
        await unit.ticks(4);
        expect(props.memory.nav.navmode).toBe(NavMode.ENR_OBS); // Preconditions
        expect(obsEventsFrom(0).pop()).toBe('K:GPS_OBS_ON');
        await setDisabled(unit, true);
        const from = coreSimEnv().sim.keyEvents.length;

        coreSimEnv().sim.set('L:TEST_POWER', 'bool', false);
        await unit.advance(2000); // Past the ride-through
        expect(written(DEFAULT_LVARS.HSI_TF_FLAGS)).toBe(0); // Precondition: the power change came
        expect(obsEventsFrom(from)).toEqual([]);

        await setDisabled(unit, false);
        await unit.advance(5000);
        expect(obsEventsFrom(from)).toEqual(['K:GPS_OBS_OFF']);
        expect(unit.errors).toEqual([]);
    });

    it('put back in OBS mode while it is on, it sends OBS again with the next calculation', async () => {
        const {unit} = await navigatingUnit();
        unit.panel.obs();
        await unit.ticks(4);
        await setDisabled(unit, true);
        const from = coreSimEnv().sim.keyEvents.length;

        await setDisabled(unit, false);
        await unit.advance(1000);

        expect(obsEventsFrom(from).pop()).toBe('K:GPS_OBS_ON');
        expect(unit.errors).toEqual([]);
    });

    it('without Output.WriteGPSSimVars neither the disable nor the resume writes GPS OVERRIDDEN', async () => {
        const {unit} = await poweredUnit({facilities: testDatabase(), panelXml: NO_GPS_SIMVARS});
        await setDisabled(unit, true);
        await setDisabled(unit, false);
        expect(writeCount('GPS OVERRIDDEN')).toBe(0);
        expect(unit.errors).toEqual([]);
    });

    // The KLN 90B's #609: the LVar is 1 before the instrument loads, beside a second GPS that is selected at the load. The
    // whole boot, its power-on with the engine running included, leaves the GPS to that unit
    const DISABLED_AT_LOAD = {
        facilities: testDatabase(),
        beforeInit: () => coreSimEnv().sim.set(DEFAULT_LVARS.DISABLE, 'bool', true),
    };

    it.each([
        {start: 'with the engine running', engineRunning: true},
        {start: 'cold and dark', engineRunning: false},
    ])('a unit disabled at the load writes no GPS SimVar and no claim, $start (#609)', async ({engineRunning}) => {
        const unit = await bootUnit({...DISABLED_AT_LOAD, engineRunning});
        await unit.advance(3000);

        expect(written(DEFAULT_LVARS.POWER)).toBe(engineRunning ? 1 : 0); // Precondition: powered in one of the two
        expect(gpsWritesFrom(0)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    // During the boot: the poll of SimVarSync, which starts at its end, has not read the LVar yet
    it.each([
        {state: 'a unit disabled at the load ignores', options: DISABLED_AT_LOAD, power: 0},
        {state: 'an enabled unit takes', options: {facilities: testDatabase()}, power: 1},
    ])('$state the power knob during the boot (#609)', async ({options, power}) => {
        const unit = await bootUnit({...options, waitForBoot: false});

        unit.panel.power();
        await unit.booted;

        expect(written(DEFAULT_LVARS.POWER)).toBe(power);
        expect(unit.errors).toEqual([]);
    });

    it('a unit disabled at the load claims the GPS when it is put back, with its clock right (#609)', async () => {
        const {unit, props} = await poweredUnit(DISABLED_AT_LOAD);
        // The receiver corrects a clock that is minutes off, which would hide one that was not carried over the stop
        const corrected = vi.fn();
        unit.core.bus.getSubscriber<GPSEvents>().on('timeUpdatedEvent').handle(corrected);
        corrected.mockClear(); // The bus hands a new subscriber the last event
        await unit.advance(15 * 60_000);
        expect(writeCount('GPS WP DISTANCE')).toBe(0); // Precondition: no tick has run

        await setDisabled(unit, false);
        expect(gpsWritesFrom(0)[0]).toEqual({name: 'GPS OVERRIDDEN', value: 1});
        const distances = writeCount('GPS WP DISTANCE');
        await unit.advance(10_000);

        expect(writeCount('GPS WP DISTANCE') - distances).toBe(10);
        expect(Math.abs(props.gps.timeZulu.getTimestamp() - Date.now())).toBeLessThan(5000);
        expect(corrected).not.toHaveBeenCalled();
        expect(unit.errors).toEqual([]);
    });

    it('a disabled unit ignores the GPS APR switch; put back, it takes it', async () => {
        const world = approachWorld();
        const at = destination(world.kugn, 180, 40);
        const {unit, props} = await poweredUnit({facilities: [...testDatabase(), ...world.facilities], position: at});
        setFlightplan(props, 0, [world.bae, world.kugn]);
        await setApproach(props, world.kugn, 'NDB 23', 'UG', 1);
        await unit.ticks(4);
        expect(props.memory.nav.navmode).toBe(NavMode.ENR_LEG);

        await setDisabled(unit, true);
        unit.panel.apprArm();
        await unit.advance(1000);
        expect(props.memory.nav.navmode).toBe(NavMode.ENR_LEG);

        await setDisabled(unit, false);
        unit.panel.apprArm();
        await unit.ticks();
        expect(props.memory.nav.navmode).toBe(NavMode.ARM_LEG);
        expect(unit.errors).toEqual([]);
    });
});
