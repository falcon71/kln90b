import {describe, expect, it} from 'vitest';
import fs from 'fs';
import {checkEphemerisSources, EPHEMERIS_SOURCE_DIR, generateEphemerisJson} from '../../tools/ephemeris/ephemeris.mjs';

// #550: whatever the shipped RINEX file holds stays in the unit until the next update; the SDK ignores the health flag,
// so an unhealthy satellite would be used forever. Unusual data fails here: take the file of another, normal day
// (ephemeris/README.md). The behavior tests fly the frozen 2022 data and never see this folder
describe('the shipped ephemeris (#550)', () => {
    it('has nothing unusual', () => {
        expect(checkEphemerisSources(EPHEMERIS_SOURCE_DIR)).toEqual([]);
    });

    it('is generated from the shipped RINEX file', () => {
        // The YY of brdcDDD0.YYn, from the folder: no literal to update with the data
        const files = fs.readdirSync(EPHEMERIS_SOURCE_DIR).filter(f => /\.\d\dn$/i.test(f));
        expect(files).toHaveLength(1);
        const year = parseInt(files[0].slice(-3, -1), 10);
        const ephemeris = JSON.parse(generateEphemerisJson(EPHEMERIS_SOURCE_DIR)) as Record<string, { epoch: { year: number } }>;
        expect(Object.keys(ephemeris).length).toBeGreaterThan(0); // Precondition: not an empty file
        expect(Object.entries(ephemeris).filter(([, e]) => e.epoch.year !== year).map(([prn]) => prn)).toEqual([]);
    });
});
