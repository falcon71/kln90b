import {beforeEach, describe, expect, it} from 'vitest';
import {SimVarValueType} from '@microsoft/msfs-sdk';
import {seedRuntimeOverride} from '../../../src/settings/RuntimeOverride';
import {coreSimEnv} from '../../../testing/sim/install';

const LVAR = 'L:TEST_Override';

// #706: an EFIS sets the LVar once, and whether that is before or after the start of the unit differs from load to load
// (the sim, 2026-12-30: 0.7 s before it on one load, 1.5 s after it on the next)
describe('seedRuntimeOverride (#706)', () => {
    beforeEach(() => coreSimEnv().sim.reset());

    it('writes the panel.xml value to an LVar nobody has set', () => {
        expect(seedRuntimeOverride(LVAR, SimVarValueType.Number, 2)).toBe(2);

        expect(coreSimEnv().sim.get(LVAR, 'number')).toBe(2);
    });

    it('keeps the value that is already set, and returns it', () => {
        coreSimEnv().sim.set(LVAR, 'number', 2);

        expect(seedRuntimeOverride(LVAR, SimVarValueType.Number, 1)).toBe(2);

        expect(coreSimEnv().sim.get(LVAR, 'number')).toBe(2);
        expect(coreSimEnv().sim.writes).toEqual([]);
    });

    // An LVar that nobody has set reads 0 (the sim, 2026-12-30), so a 0 cannot be told from no value
    it('writes the panel.xml value over a 0', () => {
        coreSimEnv().sim.set(LVAR, 'bool', false);

        expect(seedRuntimeOverride(LVAR, SimVarValueType.Bool, 1)).toBe(1);

        expect(coreSimEnv().sim.get(LVAR, 'bool')).toBe(1);
    });

    // A write takes effect 20 to 90 ms later in the sim. A 0 would arrive over what an EFIS sets in between, and it changes
    // nothing for an LVar that reads 0 anyway
    it('never writes a 0', () => {
        expect(seedRuntimeOverride(LVAR, SimVarValueType.Bool, 0)).toBe(0);

        expect(coreSimEnv().sim.writes).toEqual([]);
    });
});
