import {describe, expect, it} from 'vitest';
import {RECYCLE_POWER_TEXT, recycleMessageNeeded} from '../../../src/data/RecycleMessage';

/*
 * `Recycle Power to Use` (KLN 89 B-5; design of session 17, section 9): a date entered on SET 2 that lies on the other
 * side of the data base's effective date than the date of the power-on, in both directions; an entry back to the side
 * of the power-on posts nothing.
 */
describe('recycleMessageNeeded', () => {
    it('is needed for an entry that leaves the effective side of the power-on', () => {
        expect(recycleMessageNeeded(true, true, false)).toBe(true);
    });

    it('is needed for an entry that leaves the side before the effective date of the power-on', () => {
        expect(recycleMessageNeeded(false, false, true)).toBe(true);
    });

    it('is not needed for an entry back to the side of the power-on', () => {
        expect(recycleMessageNeeded(true, false, true)).toBe(false);
        expect(recycleMessageNeeded(false, true, false)).toBe(false);
    });

    it('is not needed for an entry that stays on its side', () => {
        expect(recycleMessageNeeded(true, true, true)).toBe(false);
        expect(recycleMessageNeeded(false, false, false)).toBe(false);
        expect(recycleMessageNeeded(true, false, false)).toBe(false);
        expect(recycleMessageNeeded(false, true, true)).toBe(false);
    });

    it('has the text of the trainer program', () => {
        expect(RECYCLE_POWER_TEXT).toEqual(['Recycle Power to Use', 'Valid Data Base Data']);
    });
});
