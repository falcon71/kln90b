import {describe, expect, it} from 'vitest';
import {airport} from '@klncore/testing/navdata/builders';
import {flashLooks, HOME, mainPage, poweredUnit} from '../../harness/pages';
import {BootOptions, HeadlessUnit} from '../../harness/boot';
import {pageRows, showPage} from '../../harness/waypointPages';
import {CALC_TICK, NM} from '../../harness/nearest';
import {testDatabase} from '../../harness/navdata';
import {PageProps} from '../../../src/pages/Page';
import {Set6Page} from '../../../src/pages/Set6Page';

const KEY = 'KLN89.TEST.profile_1.';
const FULL = '.'.repeat(16);

/** A powered unit at SET 6 */
async function set6Unit(options: BootOptions = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const {unit, props} = await poweredUnit(options);
    await showPage(unit, 'SET', 6);
    await unit.ticks();
    return {unit, props};
}

const idents = (props: PageProps) => props.nearestLists.list('APT').map(w => w.facility.icaoStruct.ident.trim());

/** Row 2 of the page area after each click of the inner knob */
async function turn(unit: HeadlessUnit, direction: 1 | -1, clicks: number): Promise<string[]> {
    const rows: string[] = [];
    for (let i = 0; i < clicks; i++) {
        unit.panel.inner(direction);
        await unit.ticks();
        rows.push(pageRows(unit)[2]);
    }
    return rows;
}

describe('SET 6', () => {
    it('shows the default criteria', async () => {
        const {unit} = await set6Unit();
        expect(pageRows(unit)).toEqual([
            ' NEAREST APT    ',
            '   CRITERIA     ',
            'Length:  1000ft ',
            'Surface: ANY    ',
        ]);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('SET 6 ');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set6Page);
        expect(unit.errors).toEqual([]);
    });

    it('steps the length by 100 ft and wraps', async () => {
        const {unit} = await set6Unit();
        unit.panel.crsr();
        expect(await turn(unit, 1, 1)).toEqual(['Length:  1100ft ']);
        expect(await turn(unit, -1, 2)).toEqual(['Length:  1000ft ', 'Length:  5000ft ']);
        expect(await turn(unit, 1, 1)).toEqual(['Length:  1000ft ']);
        expect(unit.storage()[KEY + 'nearestAptMinRunwayLength']).toBe(1000);
        expect(unit.errors).toEqual([]);
    });

    it('shows meters with SET 8 in meters, and steps by 100 m', async () => {
        const {unit, props} = await set6Unit({storage: {[KEY + 'altitudeUnit']: 'm'}});
        expect(pageRows(unit)[2]).toBe('Length:  0300m  ');
        unit.panel.crsr();
        expect(await turn(unit, 1, 1)).toEqual(['Length:  0400m  ']);
        expect(props.userSettings.getSetting('nearestAptMinRunwayLength').get()).toBeCloseTo(1312.34, 1);
        expect(await turn(unit, -1, 2)).toEqual(['Length:  0300m  ', 'Length:  1500m  ']);
    });

    it('converts a meter length to feet when SET 8 changes', async () => {
        const facilities = [
            airport('NR1990', HOME.lat + NM(5), HOME.lon, {runways: [{lengthFt: 1990}]}),
            airport('NR2010', HOME.lat + NM(6), HOME.lon, {runways: [{lengthFt: 2010}]}),
        ];
        const {unit, props} = await set6Unit({facilities, storage: {[KEY + 'altitudeUnit']: 'm', [KEY + 'nearestAptMinRunwayLength']: 1968.5}});
        expect(pageRows(unit)[2]).toBe('Length:  0600m  ');
        await unit.ticks(CALC_TICK);
        expect(idents(props)).toEqual(['NR1990', 'NR2010']);
        //Only the setting changes, as SET 8 changes it: the lists follow it themselves
        props.userSettings.getSetting('altitudeUnit').set('ft');
        await unit.ticks(CALC_TICK);
        expect(pageRows(unit)[2]).toBe('Length:  2000ft ');
        expect(idents(props)).toEqual(['NR2010']);
    });

    it('toggles the surface and changes the list at once', async () => {
        const {unit, props} = await set6Unit({facilities: testDatabase()});
        await unit.ticks(CALC_TICK);
        expect(idents(props)).toContain('ZZTF');
        unit.panel.crsr();
        unit.panel.outer(1);
        unit.panel.inner(1);
        await unit.ticks();
        expect(pageRows(unit)[3]).toBe('Surface: HRD    ');
        expect(unit.storage()[KEY + 'nearestAptSurface']).toBe(false);
        await unit.ticks(CALC_TICK);
        expect(idents(props)).not.toContain('ZZTF');
        unit.panel.inner(-1);
        await unit.ticks(CALC_TICK + 1);
        expect(pageRows(unit)[3]).toBe('Surface: ANY    ');
        expect(unit.storage()[KEY + 'nearestAptSurface']).toBe(true);
        expect(idents(props)).toContain('ZZTF');
        expect(unit.errors).toEqual([]);
    });

    it('changes the list at once when the length steps', async () => {
        const facilities = [airport('NR2500', HOME.lat + NM(5), HOME.lon, {runways: [{lengthFt: 2500}]})];
        const {unit, props} = await set6Unit({facilities, storage: {[KEY + 'nearestAptMinRunwayLength']: 2500}});
        await unit.ticks(CALC_TICK);
        expect(idents(props)).toEqual(['NR2500']);
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks(CALC_TICK);
        expect(pageRows(unit)[2]).toBe('Length:  2600ft ');
        expect(idents(props)).toEqual([]);
        unit.panel.inner(-1);
        await unit.ticks(CALC_TICK);
        expect(idents(props)).toEqual(['NR2500']);
    });

    it('walks length then surface and stops, with the look of a data field', async () => {
        const {unit} = await set6Unit();
        unit.panel.crsr();
        let looks = await flashLooks(unit);
        expect(looks.lit.map(r => r.substring(7))).toEqual([FULL, FULL, '.........UUUUUU.', FULL]);
        expect(looks.dark[2].substring(7)).toBe('.........uuuuuu.');
        unit.panel.ent();
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)[2]).toBe('Length:  1000ft ');
        expect(mainPage(unit).getPage().isCursorActive()).toBe(true);
        unit.panel.outer(1);
        looks = await flashLooks(unit);
        expect(looks.lit.map(r => r.substring(7))).toEqual([FULL, FULL, FULL, '.........UUU....']);
        expect(looks.dark[3].substring(7)).toBe('.........uuu....');
        unit.panel.outer(1);
        looks = await flashLooks(unit);
        expect(looks.lit[3].substring(7)).toBe('.........UUU....');
        unit.panel.ent();
        unit.panel.clr();
        await unit.ticks();
        expect(pageRows(unit)[3]).toBe('Surface: ANY    ');
        expect(unit.errors).toEqual([]);
    });

    it('counter-clockwise from the length reaches Leg, the mode field of the frame, and stops; clockwise returns (design of session 13, section 8.3)', async () => {
        const {unit} = await set6Unit();
        unit.panel.crsr();
        unit.panel.outer(-1);
        let looks = await flashLooks(unit);
        expect(looks.lit.map(r => r.substring(7))).toEqual([FULL, FULL, FULL, FULL]);
        expect(looks.text[2].substring(3, 6)).toBe('Leg');
        expect(looks.lit[2].substring(3, 6)).toBe('UUU');
        unit.panel.outer(-1);
        looks = await flashLooks(unit);
        expect(looks.lit[2].substring(3, 6)).toBe('UUU');
        expect(mainPage(unit).getPage()).toBeInstanceOf(Set6Page);
        unit.panel.outer(1);
        looks = await flashLooks(unit);
        expect(looks.lit[2].substring(3, 6)).toBe('...');
        expect(looks.lit.map(r => r.substring(7))).toEqual([FULL, FULL, '.........UUUUUU.', FULL]);
        expect(unit.errors).toEqual([]);
    });
});
