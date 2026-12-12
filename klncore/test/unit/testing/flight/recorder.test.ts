import fs from 'fs';
import os from 'os';
import path from 'path';
import {afterEach, describe, expect, it} from 'vitest';
import {FlightRecorder, recordingName} from '../../../../testing/flight/Recorder';

const row = {t: 0, lat: 47, lon: 8, altFt: 3000, gs: 120, track: 90, bank: 0, nav: {}, simvars: {}, screen: ''};

describe('recordingName', () => {
    it('keeps a short test name readable, with unsafe characters as _', () => {
        expect(recordingName('Approach > flies the full approach')).toBe('Approach_flies_the_full_approach');
    });

    it('cuts a long test name to its first 60 characters and a hash of the whole name (#588)', () => {
        const prefix = 'Approach > flies the full approach from the IAF to the MAP and';
        const name = recordingName(`${prefix} then the missed approach to its first waypoint`);
        expect(name).toMatch(/^Approach_flies_the_full_approach_from_the_IAF_to_the_MAP_and_[0-9a-f]{8}$/);
        expect(name.length).toBe(69);
    });

    it('keeps two long names apart that differ only after the cut, and names one test the same each time (#588)', () => {
        const prefix = 'x'.repeat(80);
        expect(recordingName(`${prefix} one`)).not.toBe(recordingName(`${prefix} two`));
        expect(recordingName(`${prefix} one`)).toBe(recordingName(`${prefix} one`));
    });
});

describe('FlightRecorder.write', () => {
    let dir: string | undefined;

    afterEach(() => {
        if (dir) fs.rmSync(dir, {recursive: true, force: true});
        dir = undefined;
    });

    it('writes the recording of a test whose name is longer than a file name may be (#588)', () => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kln-recorder-'));
        const recorder = new FlightRecorder(dir);
        recorder.record(row);
        const testName = `Approach > ${'flies the full approach and the missed approach '.repeat(8)}`;

        const base = recorder.write(testName, [{ident: 'KAAA', lat: 47, lon: 8}]);

        expect(path.dirname(base)).toBe(dir);
        expect(path.basename(base)).toBe(recordingName(testName));
        expect(JSON.parse(fs.readFileSync(`${base}.jsonl`, 'utf8'))).toEqual(row);
        // The KML keeps the whole test name, escaped
        expect(fs.readFileSync(`${base}.kml`, 'utf8')).toContain(`<name>${testName.replace('>', '&gt;')}</name>`);
    });
});
