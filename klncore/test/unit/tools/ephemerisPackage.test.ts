import {describe, expect, it} from 'vitest';
import {mkdtempSync, readdirSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {writePackagedEphemeris} from '../../../tools/ephemeris.mjs';

const ASSETS_DIR = 'html_ui/Pages/VCockpit/Instruments/NavSystems/GPS/Unit/Assets';

describe('writePackagedEphemeris', () => {
    it('writes the file at the package path, creating the folders, and nothing else', () => {
        const json = '{"text":"äö and some more characters"}';
        const dir = mkdtempSync(join(tmpdir(), 'ephemeris-package-'));
        try {
            writePackagedEphemeris(dir, ASSETS_DIR, json);
            expect(readFileSync(join(dir, ASSETS_DIR, 'gps_ephemeris.json'), 'utf8')).toBe(json);
            // The layout.json is generated from the package's files afterwards; this step writes none
            expect(readdirSync(dir)).toEqual(['html_ui']);
        } finally {
            rmSync(dir, {recursive: true});
        }
    });
});
