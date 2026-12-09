import {describe, expect, it} from 'vitest';
import {Airdata} from '@klncore/inputs/Airdata';
import {IndicatorInputs} from '@klncore/inputs/IndicatorInputs';
import {FuelComputer} from '@klncore/inputs/FuelComputer';
import {GPS} from '@klncore/gps/Gps';
import {KLNMagvar} from '@klncore/data/navdata/KLNMagvar';
import {InputsTick} from '../../src/InputsTick';

describe('InputsTick', () => {
    it('reads the indicator, the heading, then ticks the receiver, the air data, the fuel computer and the magnetic model last (a call of the design, session 16)', () => {
        const calls: string[] = [];
        const indicator = {
            readIndicator: () => calls.push('indicator'),
            readHeading: () => calls.push('heading'),
        } as unknown as IndicatorInputs;
        const gps = {
            tick: () => calls.push('gps'),
            onTicksStopped: () => calls.push('gps stopped'),
        } as unknown as GPS;
        const airdata = {tick: () => calls.push('airdata')} as unknown as Airdata;
        const fuel = {tick: () => calls.push('fuel')} as unknown as FuelComputer;
        const magvar = {tick: () => calls.push('magvar')} as unknown as KLNMagvar;
        const tick = new InputsTick(indicator, gps, airdata, fuel, magvar);
        tick.tick();
        expect(calls).toEqual(['indicator', 'heading', 'gps', 'airdata', 'fuel', 'magvar']);
        tick.onTicksStopped();
        expect(calls.slice(6)).toEqual(['gps stopped']);
    });
});
