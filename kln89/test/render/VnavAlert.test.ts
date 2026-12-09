import {describe, expect, it} from 'vitest';
import {Facility} from '@microsoft/msfs-sdk';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {pointFrom} from '@klncore/testing/navdata/geometry';
import {HeadlessUnit} from '../harness/boot';
import {HOME, poweredUnit} from '../harness/pages';
import {clearMessages, directTo, waypointAt} from '../harness/navigation';
import {PageProps} from '../../src/pages/Page';
import {VnavState} from '../../src/data/Vnav';

/*
 * `Vnv Alert` (KLN 89 4-19 step 7, B-6; design of session 14, section 10): once per arming when the time to the start
 * first falls to 90 s, not while ALT 2 shows. The KLN 90B's rules of #517 and #418 hold.
 */

const KEY = 'KLN89.TEST.profile_1.';
//VFR: an IFR unit without an altitude input lists Altitude Fail (B-1), which this test is not about
const NO_ALTIMETER = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Approval>VFR</Approval><Input><AltimeterInterfaced>false</AltimeterInterfaced></Input></Instrument></PlaneHTMLConfig>';
const CALC_MS = 1000;

function kdbq(nm: number): Facility {
    return waypointAt('KDBQ', pointFrom(HOME, 0, nm));
}

function texts(props: PageProps): string[] {
    return props.messageHandler.getMessages().map(m => m.message.join('/'));
}

/**
 * A unit at HOME with a Direct To KDBQ 30.5667 NM ahead, the selected altitude 2000 ft, the entered indicated altitude
 * 8000 ft, the offset 0, the entered groundspeed 120 kt, the GPS groundspeed 120 kt, on NAV 1. A path of 1000 fpm at
 * 120 kt has 500 ft/NM: its start lies 12 NM before the target point, 18.5667 NM ahead, 557 s at 120 kt and 83 s at 800 kt
 */
async function unitAhead(): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const booted = await poweredUnit({
        panelXml: NO_ALTIMETER,
        storage: {[KEY + 'vnavGroundspeed']: 120, [KEY + 'vnavFromAltitude']: 8000},
    });
    directTo(booted.props, HOME, kdbq(30.5666667));
    booted.props.memory.vnav.selectedAltitude = 2000;
    booted.props.memory.vnav.offsetNm = 0;
    coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 120);
    await booted.unit.advance(CALC_MS);
    clearMessages(booted.props);
    return booted;
}

describe('Vnv Alert (4-19 step 7, B-6)', () => {
    it('is posted once when the time first falls to 90 s, and not at 557 s', async () => {
        const {unit, props} = await unitAhead();
        props.vnav.setVerticalSpeed(1000);
        await unit.advance(CALC_MS);
        expect(props.memory.vnav.state).toBe(VnavState.Armed);
        expect(props.vnav.timeToStart).toBeCloseTo(557, -1);
        expect(texts(props)).toEqual([]);

        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 800);
        await unit.advance(CALC_MS);
        expect(props.vnav.timeToStart).toBeCloseTo(83.5, -1);
        expect(texts(props)).toEqual(['Vnv Alert']);
        expect(props.memory.vnav.alertDone).toBe(true);

        //The message was not read: no second one on the next ticks
        await unit.advance(3 * CALC_MS);
        expect(texts(props)).toEqual(['Vnv Alert']);
    });

    it('is not posted again by a new vertical speed while armed (#418)', async () => {
        const {unit, props} = await unitAhead();
        props.vnav.setVerticalSpeed(1000);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 800);
        await unit.advance(CALC_MS);
        expect(texts(props)).toEqual(['Vnv Alert']);
        clearMessages(props);

        props.vnav.setVerticalSpeed(900);
        await unit.advance(2 * CALC_MS);
        expect(props.memory.vnav.state).toBe(VnavState.Armed);
        expect(props.vnav.timeToStart).toBeLessThanOrEqual(90);
        expect(texts(props)).toEqual([]);
    });

    it('is posted again after VNAV was inactive and is armed anew', async () => {
        const {unit, props} = await unitAhead();
        props.vnav.setVerticalSpeed(1000);
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 800);
        await unit.advance(CALC_MS);
        expect(texts(props)).toEqual(['Vnv Alert']);
        clearMessages(props);

        props.vnav.setVerticalSpeed(0);
        await unit.advance(CALC_MS);
        expect(props.memory.vnav.state).toBe(VnavState.Inactive);
        expect(props.memory.vnav.alertDone).toBe(false);
        props.vnav.setVerticalSpeed(1000);
        await unit.advance(CALC_MS);
        expect(props.memory.vnav.state).toBe(VnavState.Armed);
        expect(texts(props)).toEqual(['Vnv Alert']);
    });

    it('is not posted while the navigation is flagged: a null time is no time (#514)', async () => {
        const {unit, props} = await unitAhead();
        props.vnav.setVerticalSpeed(1000);
        await unit.advance(CALC_MS);
        props.gps.reset();
        await unit.advance(CALC_MS);
        expect(props.vnav.timeToStart).toBeNull();
        expect(props.memory.vnav.state).toBe(VnavState.Armed);
        expect(texts(props)).toEqual([]);
        expect(props.memory.vnav.alertDone).toBe(false);
    });

    it('is not posted when ALT 2 shows at that moment, nor after ALT 2 is left', async () => {
        const {unit, props} = await unitAhead();
        props.vnav.setVerticalSpeed(1000);
        unit.panel.alt();
        unit.panel.alt();
        await unit.ticks();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 800);
        await unit.advance(CALC_MS);
        expect(props.vnav.timeToStart).toBeLessThanOrEqual(90);
        expect(texts(props)).toEqual([]);
        expect(props.memory.vnav.alertDone).toBe(true);

        unit.panel.alt();
        await unit.advance(2 * CALC_MS);
        expect(texts(props)).toEqual([]);
    });

    it('is posted when ALT 1 shows', async () => {
        const {unit, props} = await unitAhead();
        props.vnav.setVerticalSpeed(1000);
        unit.panel.alt();
        await unit.ticks();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 800);
        await unit.advance(CALC_MS);
        expect(texts(props)).toEqual(['Vnv Alert']);
    });

    it('is posted when the message page covers ALT 2', async () => {
        const {unit, props} = await unitAhead();
        props.vnav.setVerticalSpeed(1000);
        unit.panel.alt();
        unit.panel.alt();
        unit.panel.msg();
        await unit.ticks();
        coreSimEnv().sim.set('GROUND VELOCITY', 'knots', 800);
        await unit.advance(CALC_MS);
        expect(texts(props)).toEqual(['Vnv Alert']);
    });
});
