import {describe, expect, it} from 'vitest';
import {isLongInterruption, RESET_TIME} from '../../src/PowerEvent';

describe('isLongInterruption', () => {
    // The rule is the one the KLN 90B applies (KLN 90B 6-5, KLN 89 4-47); the boundary values are a characterization.
    it('is false at exactly the reset time', () => {
        expect(isLongInterruption({isPowered: true, timeSincePowerChange: 300000})).toBe(false);
        expect(RESET_TIME).toBe(300000);
    });

    it('is true one millisecond past the reset time', () => {
        expect(isLongInterruption({isPowered: true, timeSincePowerChange: 300001})).toBe(true);
    });

    it('is true after a short interruption that lost the memory (#461)', () => {
        expect(isLongInterruption({isPowered: true, timeSincePowerChange: 1, memoryLost: true})).toBe(true);
    });
});
