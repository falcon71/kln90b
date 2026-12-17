import {describe, expect, it} from 'vitest';
import {existsSync, mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {copyMsa, MSA_SOURCE} from '../../../tools/msaAsset.mjs';

describe('the MSA data file of the core', () => {
    it('lies in klncore/assets and is the grid of 1-degree sectors from 60S to 74N in hundreds of feet', () => {
        expect(MSA_SOURCE.endsWith(join('klncore', 'assets', 'msa.json'))).toBe(true);
        const grid = JSON.parse(readFileSync(MSA_SOURCE, 'utf8'));
        expect({south: grid.south, north: grid.north, west: grid.west, east: grid.east, unit: grid.unit})
            .toEqual({south: -60, north: 74, west: -180, east: 180, unit: '100ft'});
        expect(grid.rows.length).toBe(134);
        expect(grid.rows.every((r: number[]) => r.length === 360)).toBe(true);
        // 1000 ft is the generator's floor, so no sector is empty or undefined
        expect(grid.rows.flat().every((v: unknown) => Number.isInteger(v) && (v as number) >= 10)).toBe(true);
    });

    // ODbL 1.0 and the Copernicus license: the notices stay with the data, so the packages ship them in this header
    it('keeps its license, its notices and the warning in the header', () => {
        const grid = JSON.parse(readFileSync(MSA_SOURCE, 'utf8'));
        expect(grid.license).toBe('ODbL-1.0');
        expect(grid.warning).toContain('NOT FOR REAL-WORLD NAVIGATION');
        expect(grid.attribution.join()).toContain('OpenStreetMap contributors');
        expect(grid.attribution.join()).toContain('Copernicus');
        expect(grid.liability.join()).toContain('do not incur any liability');
    });

    it('copyMsa writes it as msa.json into the target folder, creating the folders', () => {
        const dir = mkdtempSync(join(tmpdir(), 'msa-asset-'));
        try {
            const target = join(dir, 'html_ui', 'Assets');
            copyMsa(target).generateBundle();
            expect(readFileSync(join(target, 'msa.json'), 'utf8')).toBe(readFileSync(MSA_SOURCE, 'utf8'));
        } finally {
            rmSync(dir, {recursive: true});
        }
    });

    it('copyMsa writes nothing before the bundle is generated', () => {
        const dir = mkdtempSync(join(tmpdir(), 'msa-asset-'));
        try {
            copyMsa(join(dir, 'Assets'));
            expect(existsSync(join(dir, 'Assets'))).toBe(false);
        } finally {
            rmSync(dir, {recursive: true});
        }
    });
});
