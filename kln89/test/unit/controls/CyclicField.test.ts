import {describe, expect, it} from 'vitest';
import {CyclicField} from '../../../src/controls/selects/CyclicField';
import {CursorLook} from '../../../src/controls/FieldLook';

describe('CyclicField', () => {
    it('draws the marker and its text, and CLR steps through the texts and around', () => {
        const changes: number[] = [];
        const field = new CyclicField(['Ab', 'Cd'], 0, i => changes.push(i), CursorLook.UnderlineStaysLit);
        expect(field.text).toBe('>Ab');
        expect(field.clear()).toBe(true);
        expect(field.text).toBe('>Cd');
        field.clear();
        expect(field.text).toBe('>Ab');
        expect(changes).toEqual([1, 0]);
    });

    it('refuses texts of different lengths', () => {
        expect(() => new CyclicField(['A', 'BC'], 0, () => undefined, CursorLook.UnderlineStaysLit)).toThrow('different lengths');
    });
});
