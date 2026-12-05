import {describe, expect, it} from 'vitest';
import {flashLooks, poweredUnit} from '../../harness/pages';
import {BootOptions, HeadlessUnit} from '../../harness/boot';
import {testDatabase} from '../../harness/navdata';
import {pageMask, pageRows, showPage, testFacility} from '../../harness/waypointPages';
import {icaoV2} from '../../harness/GatedFacilityClient';

const D = '\u00B0';
const LAST_NDB = 'KLN89B.TEST.profile_1.lastNdb';

/** A powered unit on the test database that shows NDB 1, or NDB 2, with the NDB given saved as the last one */
async function ndbUnit(last: string | null = null, number: 1 | 2 = 1, options: BootOptions = {}): Promise<HeadlessUnit> {
    const storage = last === null ? {} : {[LAST_NDB]: icaoV2(testFacility(last, 'N'))};
    const {unit} = await poweredUnit({facilities: testDatabase(), storage, ...options});
    await showPage(unit, 'NDB', number);
    await unit.ticks();
    return unit;
}

function pageId(unit: HeadlessUnit): string {
    return unit.screen.text()[3].substring(0, 6);
}

describe('NDB 1', () => {
    it('shows the saved NDB with the frequency right aligned to cell 21', async () => {
        const unit = await ndbUnit('AIG');
        expect(pageRows(unit)).toEqual([
            ' AIG        347 ',
            'ANTIGO          ',
            `   N 45${D}09.00'  `,
            `   W 89${D}06.60'  `,
        ]);
        expect(pageId(unit)).toBe('NDB 1 ');
        expect(unit.errors).toEqual([]);
    });

    it('shows the first entry of the list on empty settings, the digit sorting before the letters', async () => {
        const unit = await ndbUnit();
        expect(pageRows(unit)[0]).toBe(' 9A         278 ');
        expect(pageRows(unit)[2]).toBe(`   N 40${D}06.00'  `);
        expect(pageRows(unit)[3]).toBe(`   W100${D}12.00'  `);
        expect(unit.errors).toEqual([]);
    });

    it('dashes the frequency in cells 16-21, the name and the position for an ident without a match', async () => {
        const unit = await ndbUnit('AIG');
        unit.panel.crsr();
        unit.panel.inner(2); //A to C: no NDB starts with C
        await unit.ticks();
        expect(pageRows(unit)).toEqual([
            ' C  ' + ' '.repeat(5) + '----.-' + ' ',
            '-'.repeat(14) + '  ',
            `   - --${D}--.--'  `,
            `   ----${D}--.--'  `,
        ]);
    });

    it('stops the cursor on the three cells of the ident only', async () => {
        const unit = await ndbUnit('AIG');
        unit.panel.crsr();
        const looks = await flashLooks(unit);
        expect(looks.lit[0]).toBe('.......' + '.U..............');
        expect(looks.dark[0]).toBe('.......' + '.u..............');
        unit.panel.outer(3);
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('...U............');
        expect(pageMask(unit).slice(1)).toEqual(['.'.repeat(16), '.'.repeat(16), '.'.repeat(16)]);
    });

    it('scans back to the NDB that sorts before AIG, and saves it', async () => {
        const unit = await ndbUnit('AIG');
        unit.panel.pullScan();
        unit.panel.inner(-1);
        await unit.ticks(2);
        expect(pageRows(unit)[0]).toBe(' 9A         278 ');
        unit.panel.pushScan();
        expect(unit.storage()[LAST_NDB]).toBe(icaoV2(testFacility('9A', 'N')));
        expect(unit.errors).toEqual([]);
    });
});

describe('NDB 2', () => {
    it('has the ident on row 1, two blank rows and the bearing line on row 3', async () => {
        const unit = await ndbUnit('AIG', 2);
        const rows = pageRows(unit);
        expect(rows[0]).toBe(' AIG            ');
        expect(rows[1]).toBe(' '.repeat(16));
        expect(rows[2]).toBe(' '.repeat(16));
        expect(rows[3]).toMatch(new RegExp(`^>[ \\d]{3}${D}To [ \\d.]{4}nm  $`));
        expect(pageId(unit)).toBe('NDB 2 ');
    });

    it('stops the cursor on the ident and then on the bearing field', async () => {
        const unit = await ndbUnit('AIG', 2);
        unit.panel.crsr();
        await unit.ticks();
        expect(pageMask(unit)[0]).toBe('.U..............');
        unit.panel.outer(3);
        await unit.ticks();
        expect(pageMask(unit)[3]).toBe('.UUUUUU.........');
    });

    it('dashes the bearing line without a match', async () => {
        const unit = await ndbUnit('AIG', 2);
        unit.panel.crsr();
        unit.panel.inner(2);
        await unit.ticks();
        expect(pageRows(unit)).toEqual([' C              ', ' '.repeat(16), ' '.repeat(16), `>---${D}To ----nm  `]);
    });
});
