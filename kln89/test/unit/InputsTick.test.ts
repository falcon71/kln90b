import {describe, expect, it} from 'vitest';
import {Airdata} from '@klncore/inputs/Airdata';
import {IndicatorInputs} from '@klncore/inputs/IndicatorInputs';
import {GPS} from '@klncore/gps/Gps';
import {InputsTick} from '../../src/InputsTick';

describe('InputsTick', () => {
    it('reads the indicator, the heading, then ticks the receiver before the air data, the order of the KLN 90B', () => {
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
        const tick = new InputsTick(indicator, gps, airdata);
        tick.tick();
        expect(calls).toEqual(['indicator', 'heading', 'gps', 'airdata']);
        tick.onTicksStopped();
        expect(calls.slice(4)).toEqual(['gps stopped']);
    });
});
