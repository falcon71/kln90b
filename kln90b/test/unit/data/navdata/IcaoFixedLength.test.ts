import {describe, expect, it} from 'vitest';
import {IcaoFixedLength} from '../../../../src/data/navdata/IcaoFixedLength';
import {vor} from '@klncore/testing/navdata/builders';

describe('IcaoFixedLength.getIdentFromFacility', () => {
    it('pads the ident to five cells, and gives five blanks for no facility (characterization)', () => {
        // NAV 1, NAV 3, FPL rows and OTH 3 show the ident in a five-cell field
        expect(IcaoFixedLength.getIdentFromFacility(vor('AB', 47, 8))).toBe('AB   ');
        expect(IcaoFixedLength.getIdentFromFacility(vor('ABCDE', 47, 8))).toBe('ABCDE');
        expect(IcaoFixedLength.getIdentFromFacility(null)).toBe('     ');
    });
});
