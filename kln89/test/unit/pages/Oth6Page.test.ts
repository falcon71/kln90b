import {describe, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import {dbNumber, hostVersion} from '../../../src/pages/Oth6Page';

describe('OTH 6 numbers', () => {
    //The encodings are the maintainer's (design 9 of session 16), not the guide's
    it('shows the host version with dashes and zeros in front (design 9)', () => {
        expect(hostVersion('0.0.1')).toBe('000000-0-1');
        expect(hostVersion('2.3B3')).toBe('000002-3B3');
        expect(hostVersion('1.2.3')).toBe('000001-2-3');
    });

    it('the package version fits in 10 characters (design 9)', () => {
        const version = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')).version;

        expect(hostVersion(version).length).toBe(10);
    });

    it('shows the data base number as 23-088 and the cycle, dashed when unknown (design 9)', () => {
        expect(dbNumber('2513')).toBe('23-0882513');
        expect(dbNumber(null)).toBe('23-088----');
    });
});
