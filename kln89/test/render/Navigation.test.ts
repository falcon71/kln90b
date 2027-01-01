import {afterEach, describe, expect, it, vi} from 'vitest';
import {Facility} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {NavMode} from '@klncore/data/NavState';
import {HOME, powerCycleToFrame, poweredUnit} from '../harness/pages';
import {testDatabase} from '../harness/navdata';
import {destination, fromTo} from '../harness/geo';
import {moveAircraft, moveUntilCalcTick} from '../harness/nearest';
import {directTo, waypointAt} from '../harness/navigation';
import {KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {bootUnit} from '../harness/boot';
import {DEFAULT_LVARS} from '../../src/LVars';
import {KLN89BNavOutputs} from '../../src/data/NavOutputs';

afterEach(() => {
    vi.restoreAllMocks();
    coreSimEnv().magvar = () => 0;
});

const RAD = Math.PI / 180;

const METERS_PER_NM = 1852;

/** ZZSH of the test database, 18 NM north of HOME */
function zzsh(): Facility {
    return testDatabase().find(facility => facility.icaoStruct.ident === 'ZZSH')!;
}

/** A facility of the test database by its ident and the first letter of its ICAO type */
function facility(ident: string, type: string): Facility {
    return testDatabase().find(f => f.icaoStruct.ident === ident && f.icaoStruct.type === type)!;
}

/** The angle a SimVar holds in radians, in degrees from 0 to 360 */
function degrees(name: string): number {
    return ((Number(written(name)) / RAD) % 360 + 360) % 360;
}

/** The last value the unit wrote to a SimVar, undefined if it never wrote it */
function written(name: string): number | string | undefined {
    return coreSimEnv().sim.lastWrite(name)?.value;
}

/** The key events of the sim's OBS mode the unit sent from the given index of the event log on (GPS OBS ACTIVE is read-only) */
function obsEventsFrom(index: number): string[] {
    return coreSimEnv().sim.keyEvents.slice(index).map(event => event.name).filter(name => name.startsWith('K:GPS_OBS'));
}

/** Every SimVar the unit wrote whose name starts with GPS */
function gpsWrites(): string[] {
    return coreSimEnv().sim.writes.filter(write => write.name.startsWith('GPS ')).map(write => write.name);
}

describe('the navigation engine of the KLN 89B', () => {
    it('a Direct To set on the active waypoint is navigated', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        const wpt = zzsh();
        directTo(props, HOME, wpt);
        await unit.ticks(4);

        const expected = fromTo(HOME, wpt).nm;
        expect(expected).toBeGreaterThan(17);
        expect(props.memory.nav.distToActive).toBeCloseTo(expected, 1);
        expect(Math.abs(props.memory.nav.distToActive! - expected)).toBeLessThan(0.1);
        expect(Math.abs(Number(written('GPS WP DISTANCE')) / METERS_PER_NM - props.memory.nav.distToActive!)).toBeLessThan(0.01);
        expect(written('GPS WP NEXT ID')).toBe('ZZSH');
        expect(written('GPS OVERRIDDEN')).toBe(1);

        await unit.ticks(4);
        const crossTrack = written('GPS WP CROSS TRK');
        expect(crossTrack).toBeDefined();
        expect(Math.abs(Number(crossTrack))).toBeLessThan(1);
    });

    it('writes the live values by the rules of the KLN 90B: magnetic courses, the track angle error, meters, the 1-based index', async () => {
        // The variation 5 east everywhere: a magnetic course is the true one less 5
        coreSimEnv().magvar = () => 5;
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        const klo = facility('KLO', 'V');
        const tra = facility('TRA', 'V');
        const fpl0 = props.memory.nav.activeWaypoint.fpl0;
        fpl0.insertLeg(0, {wpt: klo, type: KLNLegType.USER});
        fpl0.insertLeg(1, {wpt: tra, type: KLNLegType.USER});
        directTo(props, HOME, klo);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
        await unit.ticks(4);
        // Half a mile due east: the receiver's track is the bearing of the move, 90 true
        const east = destination(HOME, 90, 0.5);
        moveAircraft(east.lat, east.lon);
        await unit.ticks(4);

        const leg = fromTo(HOME, klo).bearing;
        expect(leg).toBeGreaterThan(30);
        expect(leg).toBeLessThan(45);
        expect(degrees('GPS WP DESIRED TRACK')).toBeCloseTo(leg - 5, 1);
        // The DTK less the track, computed in true: 90 is right of the leg, so the error is negative
        expect(Number(written('GPS WP TRACK ANGLE ERROR')) / RAD).toBeCloseTo(leg - 90, 1);
        expect(degrees('GPS GROUND TRUE TRACK')).toBeCloseTo(90, 1);
        expect(degrees('GPS GROUND MAGNETIC TRACK')).toBeCloseTo(85, 1);
        const bearing = fromTo(east, klo).bearing;
        expect(degrees('GPS WP TRUE BEARING')).toBeCloseTo(bearing, 1);
        expect(degrees('GPS WP BEARING')).toBeCloseTo(bearing - 5, 1);
        expect(degrees('GPS MAGVAR')).toBeCloseTo(5, 3);
        expect(Number(written('GPS GROUND SPEED'))).toBeCloseTo(120 * 1852 / 3600, 3);
        expect(written('GPS CDI SCALING')).toBe(5 * 1852);
        expect(written('GPS IS ACTIVE FLIGHT PLAN')).toBe(1);
        expect(written('GPS IS ACTIVE WAY POINT')).toBe(1);
        // KLO is leg 0 of two: the index is 1-based
        expect(written('GPS FLIGHT PLAN WP COUNT')).toBe(2);
        expect(written('GPS FLIGHT PLAN WP INDEX')).toBe(1);
        // The from of a Direct To is the temporary waypoint at the aircraft
        expect(written('GPS WP PREV VALID')).toBe(1);
        expect(written('GPS WP PREV ID')).toBe('d');
        expect(Number(written('GPS WP PREV LAT'))).toBeCloseTo(HOME.lat, 6);
    });

    it('writes GPS WP CROSS TRK at 16 Hz, as the D-bar output: the opposite of the cross track, settled after a second', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        // The leg runs from 1 NM west of HOME to ZZSH, 18 NM north: HOME lies about 0.998 NM east of it
        const west = destination(HOME, 270, 1);
        directTo(props, west, zzsh());
        await unit.ticks(8);

        const xtk = props.memory.nav.xtkToActive!;
        expect(Math.abs(xtk)).toBeCloseTo(18 / Math.sqrt(18 * 18 + 1), 2);
        const before = coreSimEnv().sim.writeCount('GPS WP CROSS TRK');
        await unit.ticks(4);
        expect(coreSimEnv().sim.writeCount('GPS WP CROSS TRK') - before).toBe(16);
        expect(Number(written('GPS WP CROSS TRK'))).toBeCloseTo(-xtk * METERS_PER_NM, -1);
    });

    // The trainer, 2026-12-29: the external needle gets the value carried forward ten times a second (#643). 0.05 NM a second here
    it('GPS WP CROSS TRK goes on between two calculations, and the scale and the flags go out with the calculation only', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        directTo(props, destination(HOME, 180, 1), waypointAt('NORTH', destination(HOME, 0, 60)));
        await moveUntilCalcTick(unit, props, destination(HOME, 90, 1), 360, 30);
        const sim = coreSimEnv().sim;
        const mark = sim.writes.length;
        const since = (name: string) => sim.writes.slice(mark).filter(write => write.name === name).map(write => Number(write.value));
        await unit.advance(700);

        expect(since('GPS WP DISTANCE')).toEqual([]); // Precondition: no calculation meanwhile
        const values = since('GPS WP CROSS TRK');
        expect(values.length).toBeGreaterThan(8);
        for (let i = 1; i < values.length; i++) {
            expect(values[i]).toBeLessThan(values[i - 1]);
        }
        // Right of the course is negative. The filter lags the carried value by 0.24 s, 0.012 NM; the calculated one is 0.035 behind
        const carried = props.memory.nav.xtkCarried!;
        expect(carried - props.memory.nav.xtkToActive!).toBeGreaterThan(0.03);
        expect(Math.abs(values[values.length - 1] / METERS_PER_NM + carried - 0.012)).toBeLessThan(0.007);
        expect([since('GPS CDI SCALING'), since('GPS IS ACTIVE WAY POINT'), since('GPS VERTICAL ERROR')]).toEqual([[], [], []]);
    });

    // #407: the outputs of a calculation leave together, not with the next run of the fast task
    it('the calculation itself sets the deviation, too', async () => {
        const setCarriedXtk = vi.spyOn(KLN89BNavOutputs.prototype, 'setCarriedXtk').mockImplementation(() => undefined);
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        directTo(props, destination(HOME, 270, 1), zzsh());
        await unit.ticks(12);

        expect(setCarriedXtk).toHaveBeenCalled(); // Precondition
        expect(Number(written('GPS WP CROSS TRK')) / METERS_PER_NM).toBeCloseTo(-props.memory.nav.xtkToActive!, 2);
        expect(props.memory.nav.xtkToActive).toBeGreaterThan(0.9);
    });

    it('without Output.WriteGPSSimVars no GPS SimVar is written, also not by the fast task while the scale changes', async () => {
        const {unit, props} = await poweredUnit({
            facilities: testDatabase(),
            panelXml: '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Output><WriteGPSSimVars>false</WriteGPSSimVars></Output></Instrument></PlaneHTMLConfig>',
        });
        directTo(props, HOME, zzsh());
        props.memory.nav.cdiScale.setUnitStep(1);
        await unit.advance(500);
        expect(props.memory.nav.xtkScale).toBeLessThan(5); // Precondition (#643)
        await unit.ticks(8);
        // The engine runs all the same
        expect(props.memory.nav.distToActive).not.toBeNull();
        expect(coreSimEnv().sim.writeCount('GPS WP DISTANCE')).toBe(0);
        expect(gpsWrites()).toEqual([]);

        unit.panel.power();
        await unit.ticks();
        expect(gpsWrites()).toEqual([]);
    });

    it('a power change writes the null state of the GPS SimVars', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        directTo(props, destination(HOME, 270, 1), zzsh());
        await unit.ticks(8);
        expect(Number(written('GPS WP DISTANCE'))).toBeGreaterThan(0);
        expect(Number(written('GPS WP CROSS TRK'))).not.toBe(0);
        expect(written('GPS IS ACTIVE WAY POINT')).toBe(1);
        const claims = coreSimEnv().sim.writeCount('GPS OVERRIDDEN');

        unit.panel.power();
        await unit.ticks();

        expect(written('GPS WP DISTANCE')).toBe(0);
        expect(written('GPS WP CROSS TRK')).toBe(0);
        expect(written('GPS WP NEXT ID')).toBe('');
        expect(written('GPS WP DESIRED TRACK')).toBe(0);
        expect(written('GPS POSITION LAT')).toBe(0);
        expect(written('GPS FLIGHT PLAN WP INDEX')).toBe(0);
        expect(written('GPS IS ACTIVE WAY POINT')).toBe(0);
        expect(written('GPS IS ACTIVE FLIGHT PLAN')).toBe(0);
        expect(written('GPS WP PREV VALID')).toBe(0);
        expect(written('GPS WP PREV ID')).toBe('');
        expect(written('GPS CDI SCALING')).toBe(5 * 1852);
        // The power change claims the GPS once more, as the KLN 90B's SensorsOut.reset()
        expect(coreSimEnv().sim.writeCount('GPS OVERRIDDEN')).toBe(claims + 1);
        expect(written('GPS OVERRIDDEN')).toBe(1);
    });

    it('writes no time to go: GPS WP ETE, GPS WP ETA, GPS ETE and GPS ETA are never written', async () => {
        // Minutes before midnight UTC, so that the arrival after it is not written either, wrapped or not (#599)
        const {unit, props} = await poweredUnit({facilities: testDatabase(), start: new Date('2026-06-01T23:55:00Z')});
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
        directTo(props, HOME, zzsh());
        await unit.ticks(8);
        // The engine has a time to go, 18 NM at 120 kt: only the output is missing
        expect(props.memory.nav.eteToActive).toBeGreaterThan(500);
        expect(props.memory.nav.eteToDest).toBeGreaterThan(500);
        await powerCycleToFrame(unit);
        await unit.ticks(4);

        for (const name of ['GPS WP ETE', 'GPS WP ETA', 'GPS ETE', 'GPS ETA']) {
            expect(coreSimEnv().sim.writeCount(name), name).toBe(0);
        }
    });

    it('claims the GPS SimVars at the boot, before any power change', async () => {
        await bootUnit();

        expect(written('GPS OVERRIDDEN')).toBe(1);
        // The null state, written with the claim
        expect(written('GPS WP DISTANCE')).toBe(0);
        expect(written('GPS WP NEXT ID')).toBe('');
        expect(obsEventsFrom(0)).toEqual(['K:GPS_OBS_OFF']);
    });

    it('the TO/FROM output: 1 before the waypoint, 2 past it, 0 without an active waypoint', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        const wpt = zzsh();
        directTo(props, HOME, wpt);
        await unit.ticks(4);
        expect(written(DEFAULT_LVARS.HSI_TF_FLAGS)).toBe(1);

        const past = destination(wpt, fromTo(HOME, wpt).bearing, 5);
        moveAircraft(past.lat, past.lon);
        await unit.ticks(4);
        expect(written(DEFAULT_LVARS.HSI_TF_FLAGS)).toBe(2);

        // A power-off of more than 5 minutes drops the Direct To
        await powerCycleToFrame(unit, 6 * 60 * 1000);
        await unit.ticks(4);
        expect(props.memory.nav.activeWaypoint.getActiveWpt()).toBeNull();
        expect(written(DEFAULT_LVARS.HSI_TF_FLAGS)).toBe(0);
    });

    // #705: one bit in the KLN 89 trainer, which changes with the triangle at 90 degrees (2027-01-01); no band as in IM 1-4
    it('the TO/FROM output changes at the line abeam the waypoint, with no band in which it shows neither', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        const wpt = zzsh();
        // The leg runs north to ZZSH; 1 NM east of it the bearing to ZZSH is 270 on the line abeam it, and 3 degrees off that 0.05 NM from the line
        directTo(props, destination(wpt, 180, 10), wpt);
        const abeam = destination(wpt, 90, 1);
        for (const [direction, expected] of [[180, 1], [0, 2]]) {
            const beside = destination(abeam, direction, 0.05);
            moveAircraft(beside.lat, beside.lon);
            await unit.ticks(4);
            expect(written(DEFAULT_LVARS.HSI_TF_FLAGS)).toBe(expected);
            expect(written('GPS IS ACTIVE WAY POINT')).toBe(1);
            expect(written('GPS IS ACTIVE FLIGHT PLAN')).toBe(1);
        }
    });

    // #426: there is no bearing there, but the navigation is valid
    it('the TO/FROM output is 1 with the aircraft right on the waypoint', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        const wpt = zzsh();
        directTo(props, HOME, wpt);
        moveAircraft(wpt.lat, wpt.lon);
        await unit.ticks(4);
        expect(props.memory.nav.bearingToActive).toBeNull(); // Precondition
        expect(written(DEFAULT_LVARS.HSI_TF_FLAGS)).toBe(1);
    });

    it('the RMI bearing is the magnetic bearing to the active waypoint, written also without Output.WriteGPSSimVars', async () => {
        coreSimEnv().magvar = () => 5;
        const wpt = zzsh();
        const expected = (fromTo(HOME, wpt).bearing - 5 + 360) % 360;
        {
            const {unit, props} = await poweredUnit({facilities: testDatabase()});
            directTo(props, HOME, wpt);
            await unit.ticks(4);
            expect(degrees(DEFAULT_LVARS.GPS_WP_BEARING)).toBeCloseTo(expected, 1);
        }
        {
            const {unit, props} = await poweredUnit({
                facilities: testDatabase(),
                panelXml: '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Output><WriteGPSSimVars>false</WriteGPSSimVars></Output></Instrument></PlaneHTMLConfig>',
            });
            directTo(props, HOME, wpt);
            await unit.ticks(4);
            expect(degrees(DEFAULT_LVARS.GPS_WP_BEARING)).toBeCloseTo(expected, 1);
            expect(written(DEFAULT_LVARS.HSI_TF_FLAGS)).toBe(1);
            expect(gpsWrites()).toEqual([]);
        }
    });

    it('writes the mode: GPS OBS VALUE, K:GPS_OBS_OFF, GPS IS APPROACH ACTIVE false and GPS APPROACH MODE 0', async () => {
        coreSimEnv().magvar = () => 5;
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        const wpt = zzsh();
        const from = destination(wpt, 225, 10);
        directTo(props, from, wpt);
        coreSimEnv().sim.keyEvents.length = 0;
        await unit.ticks(4);

        // The DTK, magnetic: the leg runs 45 true
        const dtk = props.memory.nav.desiredTrack!;
        expect(dtk).toBeGreaterThan(40);
        expect(dtk).toBeLessThan(50);
        expect(Number(written('GPS OBS VALUE'))).toBeCloseTo(dtk - 5, 3);
        expect(coreSimEnv().sim.keyEvents.map(e => e.name)).toContain('K:GPS_OBS_OFF');
        expect(coreSimEnv().sim.keyEvents.map(e => e.name)).not.toContain('K:GPS_OBS_ON');
        expect(written('GPS IS APPROACH ACTIVE')).toBe(0);
        expect(written('GPS APPROACH MODE')).toBe(0);
    });

    it('writes K:GPS_OBS_ON in OBS mode', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        directTo(props, destination(zzsh(), 225, 10), zzsh());
        await unit.ticks(4);
        props.memory.nav.navmode = NavMode.ENR_OBS;
        coreSimEnv().sim.keyEvents.length = 0;
        await unit.ticks(4);

        expect(props.memory.nav.navmode).toBe(NavMode.ENR_OBS);
        const names = coreSimEnv().sim.keyEvents.map(e => e.name);
        expect(names).toContain('K:GPS_OBS_ON');
        expect(names).not.toContain('K:GPS_OBS_OFF');
        expect(written('GPS IS APPROACH ACTIVE')).toBe(0);
        expect(written('GPS APPROACH MODE')).toBe(0);
    });

    it('writes GPS APPROACH MODE 3 during the self test, and 0 once it ends', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        directTo(props, HOME, zzsh());
        await unit.ticks(4);
        expect(written('GPS APPROACH MODE')).toBe(0);

        props.memory.nav.isSelfTestActive = true;
        await unit.ticks(4);
        expect(props.memory.nav.isSelfTestActive).toBe(true);
        expect(written('GPS APPROACH MODE')).toBe(3);

        props.memory.nav.isSelfTestActive = false;
        await unit.ticks(4);
        expect(written('GPS APPROACH MODE')).toBe(0);
    });

    it('a power-off writes the null state of the L:KLN89 outputs, also without Output.WriteGPSSimVars', async () => {
        coreSimEnv().magvar = () => 5;
        const {unit, props} = await poweredUnit({
            facilities: testDatabase(),
            panelXml: '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Output><WriteGPSSimVars>false</WriteGPSSimVars></Output></Instrument></PlaneHTMLConfig>',
        });
        directTo(props, HOME, zzsh());
        await unit.ticks(4);
        expect(written(DEFAULT_LVARS.HSI_TF_FLAGS)).toBe(1);
        // About 355 magnetic: far from the null state's 0
        expect(degrees(DEFAULT_LVARS.GPS_WP_BEARING)).toBeGreaterThan(300);

        unit.panel.power();
        await unit.ticks();

        expect(written(DEFAULT_LVARS.HSI_TF_FLAGS)).toBe(0);
        expect(written(DEFAULT_LVARS.GPS_WP_BEARING)).toBe(0);
        expect(gpsWrites()).toEqual([]);
    });

    it('a power change writes the null state of the course and the mode', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        directTo(props, destination(zzsh(), 225, 10), zzsh());
        await unit.ticks(4);
        expect(Number(written('GPS OBS VALUE'))).toBeGreaterThan(40);
        const approachModes = coreSimEnv().sim.writeCount('GPS APPROACH MODE');
        coreSimEnv().sim.keyEvents.length = 0;

        unit.panel.power();
        await unit.ticks();

        expect(written('GPS OBS VALUE')).toBe(0);
        expect(written('GPS IS APPROACH ACTIVE')).toBe(0);
        expect(written('GPS APPROACH MODE')).toBe(0);
        expect(coreSimEnv().sim.writeCount('GPS APPROACH MODE')).toBe(approachModes + 1);
        expect(coreSimEnv().sim.keyEvents.map(event => event.name)).toEqual(['K:GPS_OBS_OFF']);
    });

    // GPS OBS ACTIVE is the state of the unit itself, which has no input for a LEG/OBS switch: a unit that is off is not in
    // OBS mode, and it comes back in Leg
    it('switched off in OBS mode, it ends the sim\'s OBS mode at once, and a power-on leaves it ended (#632)', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        directTo(props, destination(zzsh(), 225, 10), zzsh());
        await unit.ticks(4);
        unit.panel.obs();
        await unit.ticks(4);
        expect(props.memory.nav.navmode).toBe(NavMode.ENR_OBS); // Preconditions
        expect(obsEventsFrom(0).pop()).toBe('K:GPS_OBS_ON');

        let from = coreSimEnv().sim.keyEvents.length;
        unit.panel.power();
        await unit.advance(10_000);
        expect(obsEventsFrom(from)).toEqual(['K:GPS_OBS_OFF']);

        from = coreSimEnv().sim.keyEvents.length;
        unit.panel.power();
        await unit.advance(60_000);
        expect(obsEventsFrom(from)).toContain('K:GPS_OBS_OFF');
        expect(obsEventsFrom(from)).not.toContain('K:GPS_OBS_ON');
        expect(unit.errors).toEqual([]);
    });

    it('without Output.WriteGPSSimVars a power-off in OBS mode leaves the sim\'s OBS mode alone (#632)', async () => {
        const {unit, props} = await poweredUnit({
            facilities: testDatabase(),
            panelXml: '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Output><WriteGPSSimVars>false</WriteGPSSimVars></Output></Instrument></PlaneHTMLConfig>',
        });
        directTo(props, destination(zzsh(), 225, 10), zzsh());
        await unit.ticks(4);
        unit.panel.obs();
        await unit.ticks(4);
        expect(props.memory.nav.navmode).toBe(NavMode.ENR_OBS); // Precondition

        unit.panel.power();
        await unit.ticks(4);

        expect(obsEventsFrom(0)).toEqual([]);
    });

    it('a power-on resets the navigation state in place', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        const nav = props.memory.nav;
        directTo(props, HOME, zzsh());
        await unit.ticks(4);
        nav.navmode = NavMode.ENR_OBS;
        nav.cdiScale.click(true);
        expect(nav.activeWaypoint.getActiveWpt()?.icaoStruct.ident).toBe('ZZSH');

        await powerCycleToFrame(unit, 6 * 60 * 1000);

        expect(props.memory.nav).toBe(nav);
        expect(nav.navmode).toBe(NavMode.ENR_LEG);
        expect(nav.xtkScale).toBe(5);
        // The Direct To is dropped after a power-off of more than 5 minutes (PowerCycle.test.ts has the short one)
        expect(nav.activeWaypoint.getActiveWpt()).toBeNull();
        expect(nav.activeWaypoint.getFromWpt()).toBeNull();
    });
});
