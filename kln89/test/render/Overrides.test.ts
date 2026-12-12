import {describe, expect, it} from 'vitest';
import {Facility} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {HOME, poweredUnit} from '../harness/pages';
import {HeadlessUnit} from '../harness/boot';
import {testDatabase} from '../harness/navdata';
import {destination} from '../harness/geo';
import {directTo} from '../harness/navigation';
import {DEFAULT_LVARS} from '../../src/LVars';

// The runtime overrides of the panel.xml keys Input.ObsSource and Output.WriteGPSSimVars (spec of session 9, section
// 7.3): the parser seeds L:KLN90B_ObsSource and L:KLN90B_WriteGpsSimvars, and the poll of SimVarSync reads them back every
// 100 ms, so each test advances 100 ms after setting one

/** The last value the unit wrote to a SimVar, undefined if it never wrote it */
function written(name: string): number | string | undefined {
    return coreSimEnv().sim.lastWrite(name)?.value;
}

/** The writes from the given index of the write log on whose names start with GPS */
function gpsWritesFrom(index: number): { name: string, value: unknown }[] {
    return coreSimEnv().sim.writes.slice(index).filter(write => write.name.startsWith('GPS '))
        .map(write => ({name: write.name, value: write.value}));
}

function writeIndex(): number {
    return coreSimEnv().sim.writes.length;
}

async function setLVar(unit: HeadlessUnit, name: string, value: boolean | number): Promise<void> {
    coreSimEnv().sim.set(name, typeof value === 'boolean' ? 'bool' : 'number', value);
    await unit.advance(100);
}

/** A panel.xml whose Input.ElectricitySimVar is L:TEST_POWER */
const ELECTRICITY_XML = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><ElectricitySimVar>L:TEST_POWER</ElectricitySimVar></Input></Instrument></PlaneHTMLConfig>';

/** ZZSH of the test database, 18 NM north of HOME */
function zzsh(): Facility {
    return testDatabase().find(facility => facility.icaoStruct.ident === 'ZZSH')!;
}

/** A powered unit navigating a Direct To to ZZSH from 1 NM west of HOME, so that the GPS SimVars are live */
async function navigatingUnit() {
    const booted = await poweredUnit({
        facilities: testDatabase(),
        panelXml: ELECTRICITY_XML,
        beforeInit: () => coreSimEnv().sim.set('L:TEST_POWER', 'bool', true),
    });
    directTo(booted.props, destination(HOME, 270, 1), zzsh());
    await booted.unit.ticks(8);
    expect(written('GPS WP NEXT ID')).toBe('ZZSH');
    expect(written('GPS OVERRIDDEN')).toBe(1);
    return booted;
}

/** The values of GPS WP NEXT ID among the GPS writes from the given index */
function nextIdsFrom(index: number): unknown[] {
    return gpsWritesFrom(index).filter(write => write.name === 'GPS WP NEXT ID').map(write => write.value);
}

describe('runtime overrides', () => {
    const headingPanel = (airdata: boolean) => '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input>'
        + `<Airdata><IsInterfaced>${airdata}</IsInterfaced></Airdata><HeadingInput>true</HeadingInput></Input></Instrument></PlaneHTMLConfig>`;

    it('L:KLN90B_HeadingInput on without an air data computer leaves the heading off', async () => {
        const {unit, props} = await poweredUnit({panelXml: headingPanel(false)});
        coreSimEnv().sim.set('PLANE HEADING DEGREES GYRO', 'degrees', 90);
        await setLVar(unit, DEFAULT_LVARS.HEADING_INPUT, true);
        await unit.ticks(4);
        expect(props.indicator.isHeadingAvailable()).toBe(false);
    });

    it('with an air data computer the LVar switches the heading', async () => {
        const {unit, props} = await poweredUnit({panelXml: headingPanel(true)});
        coreSimEnv().sim.set('PLANE HEADING DEGREES GYRO', 'degrees', 90);
        await unit.ticks(4);
        expect(props.indicator.isHeadingAvailable()).toBe(true);
        await setLVar(unit, DEFAULT_LVARS.HEADING_INPUT, false);
        await unit.ticks(4);
        expect(props.indicator.isHeadingAvailable()).toBe(false);
        await setLVar(unit, DEFAULT_LVARS.HEADING_INPUT, true);
        await unit.ticks(4);
        expect(props.indicator.isHeadingAvailable()).toBe(true);
    });

    it('ObsSource switches the indicator the course is read from', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        const sim = coreSimEnv().sim;
        sim.set('GPS DRIVES NAV1', 'bool', true);
        sim.set('Nav OBS:1', 'degrees', 100);
        sim.set('Nav OBS:2', 'degrees', 200);
        await unit.ticks(4);
        expect(props.indicator.obsMag).toBe(100);

        await setLVar(unit, DEFAULT_LVARS.OBS_SOURCE, 2);
        await unit.ticks(4);
        expect(props.indicator.obsMag).toBe(200);

        await setLVar(unit, DEFAULT_LVARS.OBS_SOURCE, 0);
        await unit.ticks(4);
        expect(props.indicator.obsMag).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it('WriteGpsSimvars off stops the GPS SimVars and releases the GPS; on claims it and writes the null state once', async () => {
        const {unit} = await navigatingUnit();

        // Off: the release, through the sim port, and nothing else of the GPS
        let from = writeIndex();
        await setLVar(unit, DEFAULT_LVARS.GPS_SIMVARS, false);
        // The 16 Hz tick may write the deviation in the 100 ms before the poll; the release is the last GPS write
        const writes = gpsWritesFrom(from);
        expect(writes.filter(write => write.name === 'GPS OVERRIDDEN')).toEqual([{name: 'GPS OVERRIDDEN', value: 0}]);
        expect(writes[writes.length - 1]).toEqual({name: 'GPS OVERRIDDEN', value: 0});
        // The ticks write no GPS SimVar any more: Interconnect.gps() reads the setting at every call
        from = writeIndex();
        await unit.ticks(8);
        expect(gpsWritesFrom(from)).toEqual([]);

        // On: the claim first, the null state once, then the ticks write the live values over it
        from = writeIndex();
        await setLVar(unit, DEFAULT_LVARS.GPS_SIMVARS, true);
        expect(gpsWritesFrom(from)[0]).toEqual({name: 'GPS OVERRIDDEN', value: 1});
        expect(nextIdsFrom(from)).toEqual(['']);
        expect(gpsWritesFrom(from).find(write => write.name === 'GPS WP CROSS TRK')).toEqual({name: 'GPS WP CROSS TRK', value: 0});
        await unit.ticks(8);
        const nextIds = nextIdsFrom(from);
        expect(nextIds.filter(id => id === '')).toEqual(['']);
        expect(nextIds[nextIds.length - 1]).toBe('ZZSH');
        expect(written('GPS OVERRIDDEN')).toBe(1);

        // Off again: a power cycle writes no GPS SimVar either, neither the claim nor the null state of onPowerChange
        await setLVar(unit, DEFAULT_LVARS.GPS_SIMVARS, false);
        from = writeIndex();
        coreSimEnv().sim.set('L:TEST_POWER', 'bool', false);
        await unit.advance(2000); // Past the ride-through of 1500 ms
        // The power event came: it writes the RS-232 output's LVar false
        expect(written(DEFAULT_LVARS.RS232_OUTPUT_TRANSMITTED)).toBe(0);
        coreSimEnv().sim.set('L:TEST_POWER', 'bool', true);
        await unit.advance(200);
        await unit.ticks(8);
        expect(gpsWritesFrom(from)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    it('WriteGpsSimvars switched on while disabled does not claim the GPS; the resume does', async () => {
        const {unit} = await navigatingUnit();
        await setLVar(unit, DEFAULT_LVARS.DISABLE, true);
        expect(written('GPS OVERRIDDEN')).toBe(0);

        // A switch either way while disabled writes no GPS SimVar: the GPS stays released to the unit that replaced it
        const from = writeIndex();
        await setLVar(unit, DEFAULT_LVARS.GPS_SIMVARS, false);
        await setLVar(unit, DEFAULT_LVARS.GPS_SIMVARS, true);
        await unit.ticks(4);
        expect(gpsWritesFrom(from)).toEqual([]);

        // The resume claims it and writes the null state once
        const resume = writeIndex();
        await setLVar(unit, DEFAULT_LVARS.DISABLE, false);
        expect(gpsWritesFrom(resume)[0]).toEqual({name: 'GPS OVERRIDDEN', value: 1});
        expect(nextIdsFrom(resume)).toEqual(['']);
        expect(unit.errors).toEqual([]);
    });

    it('WriteGpsSimvars switched off while disabled is kept: the resume writes no GPS SimVar', async () => {
        const {unit} = await navigatingUnit();
        await setLVar(unit, DEFAULT_LVARS.DISABLE, true);
        expect(written('GPS OVERRIDDEN')).toBe(0);
        await setLVar(unit, DEFAULT_LVARS.GPS_SIMVARS, false);

        // Neither the claim nor the null state, and the ticks that resume write none either
        const resume = writeIndex();
        await setLVar(unit, DEFAULT_LVARS.DISABLE, false);
        await unit.ticks(8);
        expect(gpsWritesFrom(resume)).toEqual([]);
        expect(written('GPS OVERRIDDEN')).toBe(0);
        expect(unit.errors).toEqual([]);
    });
});
