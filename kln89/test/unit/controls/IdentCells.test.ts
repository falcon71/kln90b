import {describe, expect, it} from 'vitest';
import {FIRST_CELL_CHARS, LATER_CELL_CHARS, openingChar, stepChar, withChar} from '../../../src/controls/IdentCells';

describe('the cells of an ident', () => {
    it('offers A to Z and 0 to 9 in the first cell, without a blank', () => {
        expect(FIRST_CELL_CHARS.join('')).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789');
    });

    it('offers the blank between 9 and A in the later cells', () => {
        expect(LATER_CELL_CHARS.join('')).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ');
    });

    it('steps the first cell from Z to 0 and from 9 to A', () => {
        expect(stepChar(0, 'Z', 1)).toBe('0');
        expect(stepChar(0, '9', 1)).toBe('A');
        expect(stepChar(0, 'A', -1)).toBe('9');
        expect(stepChar(0, 'B', 1)).toBe('C');
    });

    it('steps a later cell through the blank between 9 and A', () => {
        expect(stepChar(1, '9', 1)).toBe(' ');
        expect(stepChar(1, ' ', 1)).toBe('A');
        expect(stepChar(1, 'A', -1)).toBe(' ');
        expect(stepChar(4, ' ', -1)).toBe('9');
    });

    it('opens an empty ident at the SET 5 character clockwise and one before it counter-clockwise', () => {
        expect(openingChar('K', 1)).toBe('K');
        expect(openingChar('K', -1)).toBe('J');
        expect(openingChar('A', -1)).toBe('9');
        expect(openingChar('0', -1)).toBe('Z');
    });

    it('searches the cells up to the one clicked, blank padded before it', () => {
        expect(withChar('BAE', 1, 'Z')).toBe('BZ');
        expect(withChar('BAE', 0, 'C')).toBe('C');
        expect(withChar('B', 2, 'A')).toBe('B A');
        expect(withChar('', 0, 'K')).toBe('K');
    });
});
