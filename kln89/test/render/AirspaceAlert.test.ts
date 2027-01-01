import {describe, expect, it} from 'vitest';
import {BoundaryFacility, BoundaryType} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {airspace} from '@klncore/testing/navdata/airspaces';
import {AirspaceAlert} from '@klncore/data/navdata/AirspaceAlert';
import {AreaCompletion} from '@klncore/data/navdata/AreaCompletion';
import {HOME, loseFix, poweredUnit} from '../harness/pages';
import {BootOptions, HeadlessUnit} from '../harness/boot';
import {moveAircraft, NM} from '../harness/nearest';
import {PageProps} from '../../src/pages/Page';
import {pageRows} from '../harness/waypointPages';

/*
 * The KLN 89's airspace alert (3-69, 3-70, B-1; design of session 17, sections 6 and 8): the core's alert with the
 * KLN 89's texts, which the trainer's program formats. Its rules are the KLN 90B's, a working assumption for the KLN 89
 * (design section 6). The message page lists line 1 after `*` and the further lines from cell 1.
 */

const KEY = 'KLN89.TEST.profile_1.';
const NO_ALTITUDE_INPUT = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><AltimeterInterfaced>false</AltimeterInterfaced></Input></Instrument></PlaneHTMLConfig>';
/** The alert searches every 10 s once its circle has grown, and its first circles every 2 s (#583) */
const SEARCH_MS = 10_000;

/** A box from d NM north of HOME to d + depth NM, about 1.6 NM wide */
function north(name: string, type: BoundaryType, d: number, depth: number, o: { minFt?: number, maxFt?: number }): BoundaryFacility {
    const near = HOME.lat + NM(d);
    const far = HOME.lat + NM(d + depth);
    return airspace(name, type, [[near, HOME.lon - 0.02], [near, HOME.lon + 0.02], [far, HOME.lon + 0.02], [far, HOME.lon - 0.02]], o);
}

/** A square of 0.2 degrees around HOME */
function around(name: string, type: BoundaryType, o: { minFt?: number, maxFt?: number }): BoundaryFacility {
    return airspace(name, type, [
        [HOME.lat - 0.1, HOME.lon - 0.1], [HOME.lat - 0.1, HOME.lon + 0.1], [HOME.lat + 0.1, HOME.lon + 0.1], [HOME.lat + 0.1, HOME.lon - 0.1],
    ], o);
}

/** The airspace messages the handler lists, their lines joined by `/` */
function suaTexts(props: PageProps): string[] {
    return props.messageHandler.getMessages().map(m => m.message.join('/')).filter(t => t.startsWith('Airspace Alert') || t.startsWith('Inside SUA'));
}

/**
 * A powered unit at HOME at the pressure altitude, flying north at 120 kt (the receiver's track stays 0 while the aircraft
 * does not move); the boot resets the sim, so the values are set after it, before the first calculation tick
 */
async function unitAt(altitudeFt: number, airspaces: BoundaryFacility[], options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await poweredUnit({airspaces, ...options});
    coreSimEnv().sim.set('PRESSURE ALTITUDE', 'feet', altitudeFt);
    coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
    return booted;
}

/** MSG, the message page's rows, MSG again to close it */
async function messagePage(unit: HeadlessUnit): Promise<string[]> {
    unit.panel.msg();
    await unit.ticks();
    const rows = unit.screen.text();
    unit.panel.msg();
    await unit.ticks();
    return rows;
}

const row = (text: string) => text.padEnd(23, ' ');
const TRUMAN = 'TRUMAN A'.padEnd(16, ' ') + '  MOA';

describe('the airspace alert of the KLN 89 (3-69, 3-70, B-1)', () => {
    it('posts Airspace Alert before a MOA ahead and Inside SUA in it', async () => {
        //5 NM ahead at 120 kt: 2.5 minutes to the boundary
        const {unit, props} = await unitAt(3000, [north('TRUMAN A MOA', BoundaryType.MOA, 5, 3, {minFt: 500, maxFt: 17999})]);
        await unit.advance(5000);

        expect(suaTexts(props)).toEqual([`Airspace Alert/${TRUMAN}/  500ft to 18000ft`]);
        expect(await messagePage(unit)).toEqual([
            row('*Airspace Alert'),
            row(` ${TRUMAN}`),
            row('   500ft to 18000ft'),
            row(''),
        ]);

        moveAircraft(HOME.lat + NM(6), HOME.lon);
        await unit.advance(SEARCH_MS + 2000);
        expect(suaTexts(props)).toEqual([`Inside SUA/${TRUMAN}/  500ft to 18000ft`]);
        expect((await messagePage(unit)).slice(0, 3)).toEqual([
            row('*Inside SUA'),
            row(` ${TRUMAN}`),
            row('   500ft to 18000ft'),
        ]);
    });

    // 3-70: the buffer stretches the alert's limits; SUA 1 shows the area's own (design section 2)
    it('stretches the alert by the buffer of SET 7 but not SUA 1', async () => {
        const {unit, props} = await unitAt(5400, [around('R-1', BoundaryType.Restricted, {minFt: 1000, maxFt: 5000})]);
        expect(props.userSettings.getSetting('airspaceAlertBuffer').get()).toBe(500);
        await unit.advance(5000);
        expect(suaTexts(props)).toEqual([`Inside SUA/${'R-1'.padEnd(16, ' ')} REST/ 1000ft to  5000ft`]);

        unit.panel.nrst();
        await unit.ticks();
        unit.panel.outer(5);
        unit.panel.ent();
        await unit.ticks();
        expect(pageRows(unit)[3]).toBe('*A/C ABOVE SUA* ');

        //Beyond the buffer, no message
        props.userSettings.getSetting('airspaceAlertBuffer').set(300);
        await unit.advance(SEARCH_MS + 1000);
        expect(suaTexts(props)).toEqual([]);
    });

    it('posts nothing while SET 7 is disabled', async () => {
        const {unit, props} = await unitAt(3000, [around('R-1', BoundaryType.Restricted, {minFt: 1000, maxFt: 5000})],
            {storage: {[KEY + 'airspaceAlertEnabled']: false}});
        await unit.advance(SEARCH_MS + 5000);
        expect(suaTexts(props)).toEqual([]);
    });

    it('ends the listed message when SET 7 is switched off', async () => {
        const {unit, props} = await unitAt(3000, [around('R-1', BoundaryType.Restricted, {minFt: 1000, maxFt: 5000})]);
        await unit.advance(5000);
        expect(suaTexts(props)).toHaveLength(1);

        props.userSettings.getSetting('airspaceAlertEnabled').set(false);
        //One calculation tick: the alert ticks before the message handler, which drops the ended message in the same tick
        await unit.advance(1000);
        expect(suaTexts(props)).toEqual([]);
    });

    // 3-69: without an altitude input every altitude is inside (the core's verticalPosition)
    it('alerts at any altitude without an altitude input', async () => {
        const {unit, props} = await unitAt(30000, [around('R-1', BoundaryType.Restricted, {minFt: 1000, maxFt: 5000})],
            {panelXml: NO_ALTITUDE_INPUT});
        await unit.advance(5000);
        expect(suaTexts(props)).toEqual([`Inside SUA/${'R-1'.padEnd(16, ' ')} REST/ 1000ft to  5000ft`]);
    });

    // 3-58: the altitude unit of SET 8; the alert refreshes a listed message's lines at its next check
    it('shows the limits of a listed message in meters after SET 8 changes', async () => {
        const {unit, props} = await unitAt(3000, [around('R-1', BoundaryType.Restricted, {minFt: 1000, maxFt: 18000})]);
        await unit.advance(5000);
        expect(suaTexts(props)).toEqual([`Inside SUA/${'R-1'.padEnd(16, ' ')} REST/ 1000ft to 18000ft`]);
        const message = props.messageHandler.getMessages().find(m => m.message[0] === 'Inside SUA');

        props.userSettings.getSetting('altitudeUnit').set('m');
        await unit.advance(SEARCH_MS + 1000);
        //The same message, not a new one
        expect(props.messageHandler.getMessages().find(m => m.message[0] === 'Inside SUA')).toBe(message);
        expect((await messagePage(unit)).slice(0, 3)).toEqual([
            row('*Inside SUA'),
            row(` ${'R-1'.padEnd(16, ' ')} REST`),
            row('   300m  to  5490m '),
        ]);
    });

    // 3-58: an alert can stay listed for minutes while the area lies ahead; it follows SET 8 as the inside message does
    it('shows the limits of a listed Airspace Alert in meters after SET 8 changes', async () => {
        const {unit, props} = await unitAt(3000, [north('TRUMAN A MOA', BoundaryType.MOA, 5, 3, {minFt: 500, maxFt: 17999})]);
        await unit.advance(5000);
        expect(suaTexts(props)).toEqual([`Airspace Alert/${TRUMAN}/  500ft to 18000ft`]);
        const message = props.messageHandler.getMessages().find(m => m.message[0] === 'Airspace Alert');

        props.userSettings.getSetting('altitudeUnit').set('m');
        await unit.advance(SEARCH_MS + 1000);
        //The same message, not a new one
        expect(props.messageHandler.getMessages().find(m => m.message[0] === 'Airspace Alert')).toBe(message);
        expect(suaTexts(props)).toEqual([`Airspace Alert/${TRUMAN}/  150m  to  5490m `]);
        expect((await messagePage(unit)).slice(0, 3)).toEqual([
            row('*Airspace Alert'),
            row(` ${TRUMAN}`),
            row('   150m  to  5490m '),
        ]);
    });

    // #573, #699: the core's AreaCompletion searches the sectors of a Class B that the alert's circle does not hold. Flying
    // north at 120 kt the circle (12.3 NM around a point 10 NM north) ends about 2 NM south of the aircraft; the sector with
    // the higher ceiling starts 12 NM south of it. At 8000 ft the aircraft is above the sector it is in, and below the area's
    // ceiling
    it('counts the ceiling of a sector of the Class B outside the circle of the alert (#573, #699)', async () => {
        const {unit, props} = await unitAt(8000, [
            around('SEATTLE', BoundaryType.ClassB, {minFt: 0, maxFt: 7000}),
            north('SEATTLE', BoundaryType.ClassB, -20, 8, {minFt: 0, maxFt: 10000}),
        ]);
        await unit.advance(20_000);
        expect(suaTexts(props)).toEqual([`Inside SUA/${'SEATTLE'.padEnd(16, ' ')} CL B/Below 10000ft`]);
    });

    // #699: both may want to search in one tick, and the alert's circle goes first
    it('ticks the alert before the search for the rest of its areas', async () => {
        const {unit} = await unitAt(3000, []);
        const calculations = (unit.core as unknown as { tickController: { calcTickables: unknown[] } }).tickController.calcTickables;
        const alert = calculations.findIndex(t => t instanceof AirspaceAlert);
        expect(alert).not.toBe(-1);
        expect(calculations.findIndex(t => t instanceof AreaCompletion)).toBeGreaterThan(alert);
    });

    // #699: the alert warns of its areas only once they are whole, so they are completed before those the SUA list only shows.
    // The alert's circle holds ALPHA from its second search on, when the list already wants BRAVO
    it('completes the areas of the alert before those of the SUA list', async () => {
        const at = (name: string, type: BoundaryType, d: number) => north(name, type, d, 1, {minFt: 0, maxFt: 5000});
        const {unit, props} = await unitAt(3000, [
            ...[15, 24].map(d => at('ALPHA', BoundaryType.ClassB, d)),
            ...[-11, -20, -29].map(d => at('BRAVO', BoundaryType.ClassC, d)),
            ...[-3, -5, -7, -9].map((d, i) => at(`R${i}`, BoundaryType.Restricted, d)),
        ]);
        const steps = () => unit.navdata.boundarySearches.filter(s => [1 << BoundaryType.ClassB, 1 << BoundaryType.ClassC].includes(s.mask)).map(s => s.mask);
        for (let i = 0; i < 10 && steps().length === 0; i++) {
            await unit.advance(1000);
        }
        expect(steps()).toEqual([1 << BoundaryType.ClassB]);
        const list = props.nearestSua.list();
        expect(list.map(sua => sua.area.name)).toEqual(['R0', 'R1', 'R2', 'R3', 'BRAVO']);

        await unit.advance(25_000);
        //All steps for ALPHA, then all for BRAVO
        const masks = steps();
        expect(masks.filter((mask, i) => mask !== masks[i - 1])).toEqual([1 << BoundaryType.ClassB, 1 << BoundaryType.ClassC]);
        expect(props.nearestSua.list()[4].area.sectors).toHaveLength(3);
    });

    // #699: the list completes an area the alert also wants whether the unit has a fix or not. The alert, which is told of every
    // answer, judges nothing at the last known position
    it('posts nothing when the SUA list completes an area after the fix was lost, and posts once the fix is back', async () => {
        //The aircraft is in the first of seven sectors, 9 NM apart
        const sectors = [0, 1, 2, 3, 4, 5, 6].map(i => north('ALPHA', BoundaryType.ClassB, 9 * i - 0.5, 1, {minFt: 0, maxFt: 10000}));
        const {unit, props} = await unitAt(3000, sectors);
        await unit.advance(3000);
        const count = () => props.nearestSua.list()[0].area.sectors.length;
        expect(count()).toBeLessThan(7); // Preconditions: the area is listed, and its search still runs
        expect(suaTexts(props)).toEqual([]);

        loseFix(props);
        await unit.advance(40_000);
        expect(props.gps.isValid()).toBe(false);
        expect(count()).toBe(7); // Precondition: the list has gone on, and the area is whole
        expect(suaTexts(props)).toEqual([]);

        props.gps.gpsSatComputer.acquireAndUseSatellites();
        await unit.advance(SEARCH_MS + 2000);
        expect(props.gps.isValid()).toBe(true);
        expect(suaTexts(props)).toEqual([`Inside SUA/${'ALPHA'.padEnd(16, ' ')} CL B/Below 10000ft`]);
        expect(unit.errors).toEqual([]);
    });

    // KLN 90B 3-41: no alert in an approach mode. A mode written into memory.nav here is set back to en route by the mode
    // controller before the alert ticks, so the core's unit test holds the inhibition
    // (klncore/test/unit/data/navdata/AirspaceAlert.test.ts), and test/flight/Approach.test.ts flies it in ARM
});
