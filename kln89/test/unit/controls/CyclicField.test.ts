import {describe, expect, it} from 'vitest';
import {CyclicField} from '../../../src/controls/selects/CyclicField';

describe('CyclicField', () => {
    it('draws the marker and its text, and CLR steps through the texts and around', () => {
        const changes: number[] = [];
        const field = new CyclicField(['Ab', 'Cd'], 0, i => changes.push(i));
        expect(field.text).toBe('>Ab');
        expect(field.clear()).toBe(true);
        expect(field.text).toBe('>Cd');
        field.clear();
        expect(field.text).toBe('>Ab');
        expect(changes).toEqual([1, 0]);
    });

    it('the inner knob does nothing by default, and goes with the index shown and its direction to a handler', () => {
        expect(new CyclicField(['Ab'], 0, () => undefined).innerRight()).toBe(false);
        const clicks: [number, number][] = [];
        const field = new CyclicField(['Ab', 'Cd'], 0, () => undefined, (index, step) => {
            clicks.push([index, step]);
            return index === 1;
        });
        expect(field.innerRight()).toBe(false);
        field.clear();
        expect(field.innerLeft()).toBe(true);
        expect(field.innerRight()).toBe(true);
        expect(clicks).toEqual([[0, 1], [1, -1], [1, 1]]);
    });

    it('refuses texts of different lengths', () => {
        expect(() => new CyclicField(['A', 'BC'], 0, () => undefined)).toThrow('different lengths');
    });

    it('takes a text that is a function, read anew each time', () => {
        let value = 'Ab';
        const field = new CyclicField([() => value, 'Cd'], 0, () => undefined);
        expect(field.text).toBe('>Ab');
        value = 'Ef';
        expect(field.text).toBe('>Ef');
    });

    it('refuses a function whose text changes its length', () => {
        let value = 'Ab';
        const field = new CyclicField([() => value, 'Cd'], 0, () => undefined);
        value = 'Abc';
        expect(() => field.text).toThrow('length');
        expect(() => new CyclicField([() => 'A', 'BC'], 0, () => undefined).text).toThrow('length');
    });
});
