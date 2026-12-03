/// <reference types="node" />
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileTimeDigits, packageLayoutJson, writePackageLayout} from '../../../tools/packageLayout.mjs';

let dir: string;

beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kln-layout-'));
});

afterEach(() => {
    rmSync(dir, {recursive: true, force: true});
});

function write(path: string, content: string): void {
    const file = join(dir, path);
    mkdirSync(join(file, '..'), {recursive: true});
    writeFileSync(file, content);
}

describe('fileTimeDigits', () => {
    it('is the Windows file time of the Unix epoch at 0', () => {
        expect(fileTimeDigits(0)).toBe('116444736000000000');
    });

    it('keeps all 18 digits, more than a JavaScript number holds', () => {
        expect(fileTimeDigits(1700000000000)).toBe('133444736000000000');
        // one millisecond is 10000 units of 100 ns: the last digits a double would round away
        expect(fileTimeDigits(1700000000001)).toBe('133444736000010000');
    });

    it('drops the fraction of a millisecond', () => {
        expect(fileTimeDigits(1700000000000.75)).toBe('133444736000000000');
    });
});

describe('packageLayoutJson', () => {
    it('lists every file with forward slashes and its size in bytes, sorted by path', () => {
        write('html_ui/b/two.js', '12345');
        write('html_ui/a/one.json', 'ä€'); // 2 + 3 bytes in UTF-8, 2 characters
        write('ContentInfo/x/Thumbnail.jpg', '');
        const content = JSON.parse(packageLayoutJson(dir)).content as { path: string, size: number }[];
        expect(content.map(e => [e.path, e.size])).toEqual([
            ['ContentInfo/x/Thumbnail.jpg', 0],
            ['html_ui/a/one.json', 5],
            ['html_ui/b/two.js', 5],
        ]);
    });

    it('lists neither layout.json nor manifest.json of the package root, but files of those names further down', () => {
        write('layout.json', '{"content": []}');
        write('manifest.json', '{}');
        write('html_ui/manifest.json', '{}');
        write('html_ui/layout.json', '{}');
        const content = JSON.parse(packageLayoutJson(dir)).content as { path: string }[];
        expect(content.map(e => e.path)).toEqual(['html_ui/layout.json', 'html_ui/manifest.json']);
    });

    it('writes the date as the unquoted file time of the modification time', () => {
        write('a.txt', 'a');
        utimesSync(join(dir, 'a.txt'), 1700000000, 1700000000.001);
        const text = packageLayoutJson(dir);
        expect(text).toContain('"date": 133444736000010000');
        expect(JSON.parse(text).content).toHaveLength(1);
    });

    it('is an empty list for an empty package', () => {
        expect(JSON.parse(packageLayoutJson(dir))).toEqual({content: []});
    });
});

describe('writePackageLayout', () => {
    it('replaces an older layout.json and does not list itself', () => {
        write('layout.json', 'stale');
        write('a.txt', 'abc');
        writePackageLayout(dir);
        const content = JSON.parse(readFileSync(join(dir, 'layout.json'), 'utf8')).content as { path: string, size: number }[];
        expect(content.map(e => [e.path, e.size])).toEqual([['a.txt', statSync(join(dir, 'a.txt')).size]]);
        expect(content[0].size).toBe(3);
    });
});
