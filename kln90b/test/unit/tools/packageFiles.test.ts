import fs from 'fs';
import {describe, expect, it} from 'vitest';
import {EPHEMERIS_ASSETS_DIR} from '../../../tools/packageFiles.mjs';

// Aircraft and the hot-swap bridge page look for gps_ephemeris.json at this path of the package (the wiki's "Hot
// Swapping and Package Detection"). The build writes it there, and the folder of the instrument is where the KLN 90B's
// resources lie, so the literal is pinned.
describe('the package path of the ephemeris file', () => {
    it('is the Assets folder of the KLN 90B instrument', () => {
        expect(EPHEMERIS_ASSETS_DIR).toBe('html_ui/Pages/VCockpit/Instruments/NavSystems/GPS/KLN90B/Assets');
    });

    it('is the folder where the unit already ships its other asset files', () => {
        expect(fs.existsSync(`resources/${EPHEMERIS_ASSETS_DIR}/gps_sbas.json`)).toBe(true);
    });

    it('is the folder the build passes to writePackagedEphemeris', () => {
        expect(fs.readFileSync('rollup.config.mjs', 'utf8')).toContain(
            'writePackagedEphemeris(userConfig.outputPath, EPHEMERIS_ASSETS_DIR, generateEphemerisJson(EPHEMERIS_SOURCE_DIR))');
    });
});
