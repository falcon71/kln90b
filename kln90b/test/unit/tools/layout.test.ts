import {describe, expect, it} from 'vitest';
import {mkdtempSync, readdirSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {EPHEMERIS_PACKAGE_PATH, writePackagedEphemeris} from '../../../tools/ephemeris/layout.mjs';

describe('writePackagedEphemeris', () => {
    it('writes the file at the package path, creating the folders, and nothing else', () => {
        const json = '{"text":"äö and some more characters"}';
        const dir = mkdtempSync(join(tmpdir(), 'kln90b-layout-'));
        try {
            writePackagedEphemeris(dir, json);
            expect(EPHEMERIS_PACKAGE_PATH).toBe('html_ui/Pages/VCockpit/Instruments/NavSystems/GPS/KLN90B/Assets/gps_ephemeris.json');
            expect(readFileSync(join(dir, EPHEMERIS_PACKAGE_PATH), 'utf8')).toBe(json);
            // The layout.json is generated from the package's files afterwards; this step writes none
            expect(readdirSync(dir)).toEqual(['html_ui']);
        } finally {
            rmSync(dir, {recursive: true});
        }
    });
});
