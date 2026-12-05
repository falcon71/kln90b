import {describe, expect, it} from 'vitest';
import {FIRMAP} from '../../../src/data/FirMap';

// The abbreviations are those of Appendix D (D-3 to D-6 ARTCC/FIR). The tests of the country map are in the core
// (klncore/test/unit/data/CountryMap.test.ts).

describe('FIRMAP', () => {
    it('abbreviates FIR names as CTR 2 shows them (D-3 to D-6)', () => {
        expect(FIRMAP['EDMM']).toBe('MUN');
        expect(FIRMAP['EDWW']).toBe('BRE');
        expect(FIRMAP['CZEG']).toBe('EDM');
        expect(FIRMAP['VTBB']).toBe('BAN');
        expect(FIRMAP['ZBPE']).toBe('BEI');
    });

    it('pads every abbreviation to three cells (characterization)', () => {
        expect(Object.entries(FIRMAP).filter(([, v]) => v.length !== 3)).toEqual([]);
        expect(FIRMAP['KZFW']).toBe('FW ');
    });

    // D-3 to D-6: New York is NY. The CTR 2 row is <from>-<to> CTR in 3 + 1 + 3 cells; unpadded, NY shifts the row by a cell.
    it('pads NY to three cells like FW (#170)', () => {
        expect(FIRMAP['KZNY']).toBe('NY ');
        expect(FIRMAP['KZWY']).toBe('NY ');
    });
});
