import {describe, expect, it} from 'vitest';
import {existsSync, mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {copyMsa, MSA_SOURCE} from '../../../tools/msaAsset.mjs';

describe('the MSA data file of the core', () => {
    it('lies in klncore/assets and is the grid of 131 rows of 361 sectors', () => {
        expect(MSA_SOURCE.endsWith(join('klncore', 'assets', 'msa.json'))).toBe(true);
        const grid: number[][] = JSON.parse(readFileSync(MSA_SOURCE, 'utf8'));
        expect(grid.length).toBe(131);
        expect(grid.every(r => r.length === 361)).toBe(true);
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
