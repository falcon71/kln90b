import {describe, expect, it} from 'vitest';
import {PAGE_TREE} from '../../../src/pages/PageTrees';
import {PlaceholderPageClass} from '../../../src/pages/PlaceholderPage';
import {PageProps} from '../../../src/pages/Page';
import {VolatileMemory} from '../../../src/data/VolatileMemory';
import {PAGE_TYPES} from '../../../src/Screen';

function range(first: number, last: number): number[] {
    const numbers: number[] = [];
    for (let n = first; n <= last; n++) {
        numbers.push(n);
    }
    return numbers;
}

const NUMBERS: Record<string, (number | null)[]> = {
    APT: range(1, 6), VOR: [1, 2], NDB: [1, 2], INT: [1, 2], USR: range(0, 3), ACT: [null],
    NAV: [1, 2, 3, 4], FPL: range(0, 25), CAL: range(1, 8), SET: range(1, 11), OTH: range(1, 6),
};

/** The session that builds each slot, by the page id without padding */
const SESSIONS: Record<string, number> = {
    'APT 1': 5, 'APT 2': 5, 'APT 3': 5, 'APT 4': 5, 'APT 5': 5, 'APT 6': 5,
    'VOR 1': 4, 'VOR 2': 4, 'NDB 1': 4, 'NDB 2': 4, 'INT 1': 4, 'INT 2': 4,
    'USR 0': 6, 'USR 1': 6, 'USR 2': 6, 'USR 3': 6,
    'ACT': 10,
    'NAV 1': 8, 'NAV 2': 8, 'NAV 3': 8, 'NAV 4': 12,
    'CAL 1': 15, 'CAL 2': 15, 'CAL 3': 15, 'CAL 4': 15, 'CAL 5': 15, 'CAL 6': 15, 'CAL 7': 15, 'CAL 8': 15,
    'SET 1': 3, 'SET 2': 2, 'SET 3': 16, 'SET 4': 11, 'SET 5': 4, 'SET 6': 7, 'SET 7': 17, 'SET 8': 2, 'SET 9': 14,
    'SET 10': 16, 'SET 11': 16,
    'OTH 1': 3, 'OTH 2': 3, 'OTH 3': 19, 'OTH 4': 6, 'OTH 5': 6, 'OTH 6': 16,
    ...Object.fromEntries(range(0, 25).map(n => ['FPL ' + n, 10])),
};

const PROPS = {memory: new VolatileMemory()} as unknown as PageProps;

describe('PAGE_TREE', () => {
    it('has the page types in bezel order with their slot numbers', () => {
        expect(PAGE_TREE.length).toBe(PAGE_TYPES.length);
        PAGE_TREE.forEach((group, i) => {
            const pages = group.map(cls => new cls(PROPS));
            expect(pages.map(p => p.pageType)).toEqual(group.map(() => PAGE_TYPES[i]));
            expect(pages.map(p => p.pageNumber)).toEqual(NUMBERS[PAGE_TYPES[i]]);
        });
    });

    it('has a class of its own for every slot', () => {
        const all = PAGE_TREE.flat();
        expect(new Set(all).size).toBe(all.length);
    });

    it('names the session that builds every slot', () => {
        const actual: Record<string, number> = {};
        for (const cls of PAGE_TREE.flat()) {
            const page = new cls(PROPS);
            actual[page.pageType + (page.pageNumber === null ? '' : ' ' + page.pageNumber)] = (cls as PlaceholderPageClass).session;
        }
        expect(actual).toEqual(SESSIONS);
    });
});
