import {describe, expect, it} from 'vitest';
import {VolatileMemory} from '../../../src/data/VolatileMemory';

describe('VolatileMemory', () => {
    it('forgets a placeholder choice at reset, in the same Map', () => {
        const memory = new VolatileMemory();
        const choices = memory.placeholderChoice;
        choices.set('NAV 4', 2);
        expect(memory.placeholderChoice.get('NAV 4')).toBe(2);

        memory.reset({isPowered: true, timeSincePowerChange: 0});

        expect(memory.placeholderChoice).toBe(choices);
        expect(choices.size).toBe(0);
    });
});
