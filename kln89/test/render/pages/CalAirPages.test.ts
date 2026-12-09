import {describe, expect, it} from 'vitest';
import {HeadlessUnit} from '../../harness/boot';
import {mainPage, poweredUnit} from '../../harness/pages';
import {showPage} from '../../harness/waypointPages';
import {CALC_TICK} from '../../harness/nearest';
import {cursorCells, KEY, page} from '../../harness/trip';
import {PageProps} from '../../../src/pages/Page';
import {Cal4Page, Cal5Page, Cal6Page} from '../../../src/pages/CalAirPages';

/*
 * CAL 4, CAL 5 and CAL 6, the pressure and density altitude and the TAS (4-26 to 4-28, figures 4-85 to 4-90; the KLN 89
 * trainer, 2026-12-09, report-session-15-cal.md, sections 5 to 7 and 10; design of session 15, sections 3a, 10 and 13).
 * Cells are the screen's, 0 to 22; the page area is 7 to 22.
 *
 * showPage walks the inner knob through CAL 4 on the way to CAL 5 and CAL 6, and CAL 4 shown writes its Prs into the
 * shared one: the tests of CAL 5 and CAL 6 therefore set CAL 4's Ind (with the barometer 29.92", whose correction is under
 * a foot) to the Prs they want, or set the shared Prs after the page shows.
 */

const DEG = '\u00B0';
const KPH = '\uE072\uE073';
const METERS_PER_FOOT = 0.3048;

type Storage = Record<string, unknown>;

async function calUnit(number: 4 | 5 | 6, storage: Storage = {}): Promise<{ unit: HeadlessUnit, props: PageProps }> {
    const {unit, props} = await poweredUnit({storage});
    await showPage(unit, 'CAL', number);
    await unit.ticks();
    return {unit, props};
}

function setting(props: PageProps, name: 'cal4Ind' | 'cal4Baro' | 'calPrs' | 'calTempMagnitude' | 'calCas' | 'cal7Tas' | 'barosetting'): number {
    return props.userSettings.getSetting(name).get();
}

/** CRSR, then the outer knob the steps given */
async function cursorTo(unit: HeadlessUnit, steps: number): Promise<void> {
    unit.panel.crsr();
    for (let i = 0; i < steps; i++) {
        unit.panel.outer(1);
    }
    await unit.ticks();
}

/** The inner knob's clicks, each read on its own: the row given of the page area after each */
async function clicks(unit: HeadlessUnit, directions: (1 | -1)[], row: number): Promise<string[]> {
    const shown: string[] = [];
    for (const direction of directions) {
        unit.panel.inner(direction);
        await unit.ticks();
        shown.push(page(unit)[row]);
    }
    return shown;
}

/** The outer knob's walk from the cursor's start, the cells after CRSR and after each step */
async function walk(unit: HeadlessUnit, directions: (1 | -1)[]): Promise<string[][]> {
    unit.panel.crsr();
    const cells: string[][] = [await cursorCells(unit)];
    for (const direction of directions) {
        unit.panel.outer(direction);
        cells.push(await cursorCells(unit));
    }
    return cells;
}

describe('CAL 4, the pressure altitude', () => {
    it('shows figure 4-85: Ind 5000 ft at 30.03" gives Prs 04900ft; the page id CAL 4', async () => {
        const {unit} = await calUnit(4, {[KEY + 'cal4Ind']: 5000, [KEY + 'cal4Baro']: 30.03});
        expect(mainPage(unit).getPage()).toBeInstanceOf(Cal4Page);
        expect(page(unit)).toEqual([
            ' PRESSURE ALT   ',
            'Ind:   05000ft  ',
            'Baro:   30.03"  ',
            'Prs    04900ft  ',
        ]);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('CAL 4 ');
        expect(unit.errors).toEqual([]);
    });

    it('shows figure 4-86: at 29.74" Prs 05200ft', async () => {
        const {unit} = await calUnit(4, {[KEY + 'cal4Ind']: 5000, [KEY + 'cal4Baro']: 29.74});
        expect(page(unit)[3]).toBe('Prs    05200ft  ');
    });

    it('lands on Ind and walks Leg, Ind, Baro, stopping at both ends; Prs is no stop', async () => {
        const {unit} = await calUnit(4);
        expect(await walk(unit, [-1, -1, 1, 1, 1])).toEqual([
            ['r1 14-18'], ['r2 3-5'], ['r2 3-5'], ['r1 14-18'], ['r2 15-19'], ['r2 15-19'],
        ]);
    });

    it('steps Ind 100 ft a click with the sign in the first cell, wrapping -9900 and 99900 both ways', async () => {
        const {unit, props} = await calUnit(4, {[KEY + 'cal4Ind']: 0});
        await cursorTo(unit, 0);
        expect(await clicks(unit, [-1], 1)).toEqual(['Ind:   -0100ft  ']);
        expect(setting(props, 'cal4Ind')).toBe(-100);
        props.userSettings.getSetting('cal4Ind').set(-9800);
        expect(await clicks(unit, [-1, -1, 1, 1], 1)).toEqual([
            'Ind:   -9900ft  ',
            'Ind:   99900ft  ',
            'Ind:   -9900ft  ',
            'Ind:   -9800ft  ',
        ]);
        expect(setting(props, 'cal4Ind')).toBe(-9800);
    });

    it('changes nothing at ENT and CLR on Ind and on Baro, and the cursor stays', async () => {
        const {unit, props} = await calUnit(4, {[KEY + 'cal4Ind']: 5000, [KEY + 'cal4Baro']: 30.03});
        const rows = page(unit);
        for (const steps of [0, 1]) {
            await cursorTo(unit, steps);
            const cells = await cursorCells(unit);
            unit.panel.ent();
            await unit.ticks();
            unit.panel.clr();
            await unit.ticks();
            expect(page(unit)).toEqual(rows);
            expect(await cursorCells(unit)).toEqual(cells);
            unit.panel.crsr();
            await unit.ticks();
        }
        expect(setting(props, 'cal4Ind')).toBe(5000);
        expect(setting(props, 'cal4Baro')).toBe(30.03);
    });

    it('has a barometer of its own: a click on CAL 4 leaves ALT 1\'s, and ALT 1\'s leaves CAL 4\'s', async () => {
        const {unit, props} = await calUnit(4, {[KEY + 'cal4Ind']: 5000, [KEY + 'cal4Baro']: 30.03, [KEY + 'barosetting']: 29.50});
        await cursorTo(unit, 1);
        expect(await clicks(unit, [1], 2)).toEqual(['Baro:   30.04"  ']);
        await unit.ticks(CALC_TICK);
        expect(setting(props, 'cal4Baro')).toBe(30.04);
        expect(props.airdata.barometer).toBe(29.50);
        expect(setting(props, 'barosetting')).toBe(29.50);
        props.airdata.barometer = 29.80;
        await unit.ticks(CALC_TICK);
        expect(page(unit)[2]).toBe('Baro:   30.04"  ');
        expect(setting(props, 'cal4Baro')).toBe(30.04);
    });

    it('puts its Prs into CAL 5 and 6 whenever it shows; an edit on CAL 5 leaves CAL 4', async () => {
        const {unit, props} = await calUnit(4, {[KEY + 'cal4Ind']: 5000, [KEY + 'cal4Baro']: 30.03, [KEY + 'calPrs']: 1000});
        expect(setting(props, 'calPrs')).toBe(4900);
        unit.panel.inner(1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Cal5Page);
        expect(page(unit)[1]).toBe('Prs:   04900ft  ');
        await cursorTo(unit, 0);
        expect(await clicks(unit, [1, 1], 1)).toEqual(['Prs:   05000ft  ', 'Prs:   05100ft  ']);
        expect(setting(props, 'calPrs')).toBe(5100);
        unit.panel.crsr();
        unit.panel.inner(-1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Cal4Page);
        expect(page(unit).slice(1)).toEqual(['Ind:   05000ft  ', 'Baro:   30.03"  ', 'Prs    04900ft  ']);
        expect(setting(props, 'cal4Ind')).toBe(5000);
        // CAL 4 shown again puts its Prs over the edited one
        expect(setting(props, 'calPrs')).toBe(4900);
    });
});

describe('CAL 5, the density altitude', () => {
    it('shows figure 4-87: Prs 5500 ft at 10 C gives Den 06200ft; the page id CAL 5', async () => {
        const {unit} = await calUnit(5, {[KEY + 'cal4Ind']: 5500, [KEY + 'cal4Baro']: 29.92, [KEY + 'calTempMagnitude']: 10});
        expect(mainPage(unit).getPage()).toBeInstanceOf(Cal5Page);
        expect(page(unit)).toEqual([
            ' DENSITY ALT    ',
            'Prs:   05500ft  ',
            `Temp:    010${DEG}C  `,
            'Den    06200ft  ',
        ]);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('CAL 5 ');
        expect(unit.errors).toEqual([]);
    });

    it('shows figure 4-88: at 6 C Den 05700ft', async () => {
        const {unit} = await calUnit(5, {[KEY + 'cal4Ind']: 5500, [KEY + 'cal4Baro']: 29.92, [KEY + 'calTempMagnitude']: 6});
        expect(page(unit)[3]).toBe('Den    05700ft  ');
    });

    it('cuts a Den of six characters to its first five: 5000 ft at -99 C shows -1130 (the trainer)', async () => {
        const {unit} = await calUnit(5, {
            [KEY + 'cal4Ind']: 5000, [KEY + 'cal4Baro']: 29.92, [KEY + 'calTempNegative']: true, [KEY + 'calTempMagnitude']: 99,
        });
        expect(page(unit).slice(1)).toEqual(['Prs:   05000ft  ', `Temp:    -99${DEG}C  `, 'Den    -1130ft  ']);
    });

    it('lands on Prs and walks Leg, Prs, the sign, the magnitude, stopping at both ends', async () => {
        const {unit} = await calUnit(5);
        expect(await walk(unit, [-1, -1, 1, 1, 1, 1])).toEqual([
            ['r1 14-18'], ['r2 3-5'], ['r2 3-5'], ['r1 14-18'], ['r2 16-16'], ['r2 17-18'], ['r2 17-18'],
        ]);
    });

    it('toggles the sign 0 and - either way, keeps -00 shown, and wraps the magnitude 00 and 99 both ways', async () => {
        const {unit, props} = await calUnit(5);
        await cursorTo(unit, 1);
        expect(await clicks(unit, [1, -1, -1], 2)).toEqual([
            `Temp:    -00${DEG}C  `,
            `Temp:    000${DEG}C  `,
            `Temp:    -00${DEG}C  `,
        ]);
        unit.panel.outer(1);
        expect(await clicks(unit, [-1, 1, 1], 2)).toEqual([
            `Temp:    -99${DEG}C  `,
            `Temp:    -00${DEG}C  `,
            `Temp:    -01${DEG}C  `,
        ]);
        expect(props.userSettings.getSetting('calTempNegative').get()).toBe(true);
        expect(setting(props, 'calTempMagnitude')).toBe(1);
    });

    it('steps Prs 100 ft a click in CAL 4\'s range, wrapping both ways', async () => {
        const {unit, props} = await calUnit(5);
        props.userSettings.getSetting('calPrs').set(99800);
        await cursorTo(unit, 0);
        expect(await clicks(unit, [1, 1, -1, -1], 1)).toEqual([
            'Prs:   99900ft  ',
            'Prs:   -9900ft  ',
            'Prs:   99900ft  ',
            'Prs:   99800ft  ',
        ]);
    });

    it('changes nothing at ENT and CLR on its fields', async () => {
        const {unit, props} = await calUnit(5, {[KEY + 'cal4Ind']: 5500, [KEY + 'cal4Baro']: 29.92, [KEY + 'calTempMagnitude']: 10});
        const rows = page(unit);
        for (const steps of [0, 1, 2]) {
            await cursorTo(unit, steps);
            unit.panel.ent();
            unit.panel.clr();
            await unit.ticks();
            expect(page(unit)).toEqual(rows);
            unit.panel.crsr();
            await unit.ticks();
        }
        expect(setting(props, 'calPrs')).toBe(5500);
    });
});

describe('CAL 6, the TAS', () => {
    const FIGURE = {[KEY + 'cal4Ind']: 5500, [KEY + 'cal4Baro']: 29.92, [KEY + 'calCas']: 130, [KEY + 'calTempMagnitude']: 6};

    it('shows figure 4-89: 130 kt at 5500 ft and 6 C give TAS 141kt; the page id CAL 6', async () => {
        const {unit} = await calUnit(6, FIGURE);
        expect(mainPage(unit).getPage()).toBeInstanceOf(Cal6Page);
        expect(page(unit)).toEqual([
            'CAS:     130kt  ',
            'Prs:   05500ft  ',
            `Temp:    006${DEG}C  `,
            'TAS      141kt  ',
        ]);
        expect(unit.screen.text()[3].substring(0, 6)).toBe('CAL 6 ');
        expect(unit.errors).toEqual([]);
    });

    it('shows figure 4-90: at 13 C TAS 143kt, the formula\'s 143.2 truncated', async () => {
        const {unit} = await calUnit(6, {...FIGURE, [KEY + 'calTempMagnitude']: 13});
        expect(page(unit)[3]).toBe('TAS      143kt  ');
    });

    it('truncates the TAS to the knot: the trainer\'s 100 kt at 4000 ft and 15 C, the formula\'s 107.56, show 107kt', async () => {
        const {unit} = await calUnit(6, {[KEY + 'cal4Ind']: 4000, [KEY + 'cal4Baro']: 29.92, [KEY + 'calCas']: 100, [KEY + 'calTempMagnitude']: 15});
        expect(page(unit).slice(1)).toEqual(['Prs:   04000ft  ', `Temp:    015${DEG}C  `, 'TAS      107kt  ']);
    });

    it('shows 999 at 999.7 kt and dashes 1000.9 kt: 694 and 695 kt at 27000 ft and 0 C', async () => {
        const {unit, props} = await calUnit(6, {[KEY + 'calCas']: 694, [KEY + 'cal7Tas']: 77});
        props.userSettings.getSetting('calPrs').set(27000);
        await unit.ticks();
        expect(page(unit)[3]).toBe('TAS      999kt  ');
        expect(setting(props, 'cal7Tas')).toBe(999);
        props.userSettings.getSetting('calCas').set(695);
        await unit.ticks();
        expect(page(unit)[3]).toBe('TAS      ---kt  ');
        expect(setting(props, 'cal7Tas')).toBe(999);
    });

    it('dashes a TAS above 999 and then leaves CAL 7\'s TAS', async () => {
        const {unit, props} = await calUnit(6, {[KEY + 'cal7Tas']: 77, [KEY + 'calCas']: 999, [KEY + 'calTempMagnitude']: 50});
        props.userSettings.getSetting('calPrs').set(40000);
        await unit.ticks();
        expect(page(unit)[3]).toBe('TAS      ---kt  ');
        expect(setting(props, 'cal7Tas')).toBe(77);
    });

    it('puts its TAS into CAL 7\'s whenever it shows', async () => {
        const {unit, props} = await calUnit(6, {...FIGURE, [KEY + 'cal7Tas']: 77});
        expect(setting(props, 'cal7Tas')).toBe(141);
        props.userSettings.getSetting('calTempMagnitude').set(13);
        await unit.ticks();
        expect(setting(props, 'cal7Tas')).toBe(143);
    });

    it('lands on CAS and walks Leg, CAS, Prs, the sign, the magnitude, stopping at both ends', async () => {
        const {unit} = await calUnit(6);
        expect(await walk(unit, [-1, -1, 1, 1, 1, 1, 1])).toEqual([
            ['r0 16-18'], ['r2 3-5'], ['r2 3-5'], ['r0 16-18'], ['r1 14-18'], ['r2 16-16'], ['r2 17-18'], ['r2 17-18'],
        ]);
    });

    it('wraps CAS 999 and 000 both ways at once, and ENT and CLR do nothing on it', async () => {
        const {unit, props} = await calUnit(6, {[KEY + 'calCas']: 998});
        await cursorTo(unit, 0);
        expect((await clicks(unit, [1, 1, -1, -1], 0)).map(row => row.substring(9, 12))).toEqual(['999', '000', '999', '998']);
        unit.panel.ent();
        unit.panel.clr();
        await unit.ticks();
        expect(page(unit)[0]).toBe('CAS:     998kt  ');
        expect(await cursorCells(unit)).toEqual(['r0 16-18']);
        expect(setting(props, 'calCas')).toBe(998);
    });

    it('shares Prs and Temp with CAL 5 both ways', async () => {
        const {unit, props} = await calUnit(6, FIGURE);
        // Edited on CAL 6: Prs one up, the sign to minus
        await cursorTo(unit, 1);
        unit.panel.inner(1);
        unit.panel.outer(1);
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.inner(-1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Cal5Page);
        expect(page(unit).slice(1, 3)).toEqual(['Prs:   05600ft  ', `Temp:    -06${DEG}C  `]);
        // Edited on CAL 5: Prs one down, the magnitude one up
        await cursorTo(unit, 0);
        unit.panel.inner(-1);
        unit.panel.outer(1);
        unit.panel.outer(1);
        unit.panel.inner(1);
        await unit.ticks();
        unit.panel.crsr();
        unit.panel.inner(1);
        await unit.ticks();
        expect(mainPage(unit).getPage()).toBeInstanceOf(Cal6Page);
        expect(page(unit).slice(1, 3)).toEqual(['Prs:   05500ft  ', `Temp:    -07${DEG}C  `]);
        expect(setting(props, 'calPrs')).toBe(5500);
    });
});

describe('CAL 4, 5 and 6, Review Focus 3: SET 8 switched while values are set', () => {
    it('shows Ind in meters on the 10 m grid, steps 10 m and stores the feet; Prs in feet to 100 ft, then meters', async () => {
        const {unit, props} = await calUnit(4, {[KEY + 'altitudeUnit']: 'm', [KEY + 'cal4Ind']: 0});
        expect(page(unit)[1]).toBe('Ind:   00000m   ');
        await cursorTo(unit, 0);
        expect(await clicks(unit, [1, 1, -1, -1, -1], 1)).toEqual([
            'Ind:   00010m   ',
            'Ind:   00020m   ',
            'Ind:   00010m   ',
            'Ind:   00000m   ',
            'Ind:   -0010m   ',
        ]);
        expect(setting(props, 'cal4Ind')).toBe(Math.round(-10 / METERS_PER_FOOT));
        // The trainer's 30420 m at 1023 mB: Ind 99803 ft, baro 30.209", Prs 99538 ft, to 99500 ft, 30327.6 m to 30330
        props.userSettings.getSetting('baroUnit').set('mB');
        props.userSettings.getSetting('cal4Ind').set(Math.round(30420 / METERS_PER_FOOT));
        props.userSettings.getSetting('cal4Baro').set(30.21);
        await unit.ticks();
        expect(page(unit).slice(1)).toEqual(['Ind:   30420m   ', 'Baro:   1023mB  ', 'Prs    30330m   ']);
        expect(setting(props, 'calPrs')).toBe(99500);
    });

    it('computes Prs from the shown Ind in meters: 1550 ft show as 470 m, which give Prs 1500 ft, not 1600', async () => {
        // 470 m are 1542.0 ft, plus 1.2 ft of 29.92": 1543 ft to 1500 ft, 457.2 m to 460; the stored 1550 ft would give 1600 ft
        const {unit, props} = await calUnit(4, {[KEY + 'altitudeUnit']: 'm', [KEY + 'cal4Ind']: 1550, [KEY + 'cal4Baro']: 29.92});
        expect(page(unit).slice(1)).toEqual(['Ind:   00470m   ', 'Baro:   29.92"  ', 'Prs    00460m   ']);
        expect(setting(props, 'calPrs')).toBe(1500);
    });

    it('computes Prs from the shown baro in mB: 29.92" show as 1013 mB, which give Prs 1600 ft from Ind 1545 ft, not 1500', async () => {
        // 1013 hPa are 29.914", a correction of 6.8 ft: 1551.8 ft to 1600 ft; the stored 29.92" (1.2 ft) would give 1500 ft
        const {unit, props} = await calUnit(4, {[KEY + 'baroUnit']: 'mB', [KEY + 'cal4Ind']: 1545, [KEY + 'cal4Baro']: 29.92});
        expect(page(unit).slice(1)).toEqual(['Ind:   01545ft  ', 'Baro:   1013mB  ', 'Prs    01600ft  ']);
        expect(setting(props, 'calPrs')).toBe(1600);
    });

    it('wraps Ind in meters at the ends of the feet range on the 10 m grid, -3020 and 30450 (a call)', async () => {
        const {unit} = await calUnit(4, {[KEY + 'altitudeUnit']: 'm', [KEY + 'cal4Ind']: -9900});
        expect(page(unit)[1]).toBe('Ind:   -3020m   ');
        await cursorTo(unit, 0);
        expect(await clicks(unit, [-1, 1, 1], 1)).toEqual(['Ind:   30450m   ', 'Ind:   -3020m   ', 'Ind:   -3010m   ']);
    });

    it('converts Ind shown at a switch, steps the shown value and never stalls', async () => {
        const {unit, props} = await calUnit(4, {[KEY + 'cal4Ind']: 5000});
        await cursorTo(unit, 0);
        props.userSettings.getSetting('altitudeUnit').set('m');
        await unit.ticks();
        // 5000 ft are 1524 m
        expect(page(unit)[1]).toBe('Ind:   01520m   ');
        expect(await clicks(unit, [1, 1, 1], 1)).toEqual(['Ind:   01530m   ', 'Ind:   01540m   ', 'Ind:   01550m   ']);
        props.userSettings.getSetting('altitudeUnit').set('ft');
        await unit.ticks();
        // 1550 m are 5085 ft
        expect(page(unit)[1]).toBe('Ind:   05085ft  ');
        expect(await clicks(unit, [1, -1, -1], 1)).toEqual(['Ind:   05100ft  ', 'Ind:   05000ft  ', 'Ind:   04900ft  ']);
    });

    it('steps the baro 1 mB a click, storing inches, and underlines its four cells', async () => {
        const {unit, props} = await calUnit(4, {[KEY + 'baroUnit']: 'mB', [KEY + 'cal4Baro']: 29.92});
        expect(page(unit)[2]).toBe('Baro:   1013mB  ');
        await cursorTo(unit, 1);
        expect(await cursorCells(unit)).toEqual(['r2 15-18']);
        const shown = await clicks(unit, [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], 2);
        expect(shown.map(row => row.substring(8, 12))).toEqual(
            ['1014', '1015', '1016', '1017', '1018', '1019', '1020', '1021', '1022', '1023', '1024']);
        expect(setting(props, 'cal4Baro')).toBe(30.24);
        expect(await clicks(unit, [-1], 2)).toEqual(['Baro:   1023mB  ']);
        expect(setting(props, 'cal4Baro')).toBe(30.21);
    });

    it('shows Prs and Den of CAL 5 in meters, Den in feet to 100 ft and then meters, from the shown Prs', async () => {
        const {unit, props} = await calUnit(5, {[KEY + 'altitudeUnit']: 'm', [KEY + 'calTempMagnitude']: 10});
        props.userSettings.getSetting('calPrs').set(5300);
        await unit.ticks();
        // 5300 ft show as 1620 m; Den from 1620 m (5315.0 ft) at 10 C is 5962.9 ft, to 6000 ft, 1828.8 m to 1830. From the
        // stored 5300 ft it would be 5944.5 ft, to 5900 ft, 1800 m
        expect(page(unit).slice(1)).toEqual(['Prs:   01620m   ', `Temp:    010${DEG}C  `, 'Den    01830m   ']);
        await cursorTo(unit, 0);
        expect(await clicks(unit, [1, 1], 1)).toEqual(['Prs:   01630m   ', 'Prs:   01640m   ']);
        expect(setting(props, 'calPrs')).toBe(Math.round(1640 / METERS_PER_FOOT));
    });

    it('truncates the TAS in kph: 188 kph at 5500 ft and 6 C, a TAS of 204.63 kph, show 204', async () => {
        const {unit, props} = await calUnit(6, {
            [KEY + 'distanceUnit']: 'km', [KEY + 'cal4Ind']: 5500, [KEY + 'cal4Baro']: 29.92, [KEY + 'calCas']: 188 / 1.852,
            [KEY + 'calTempMagnitude']: 6,
        });
        expect([page(unit)[0], page(unit)[3]]).toEqual([`CAS:     188${KPH}  `, `TAS      204${KPH}  `]);
        expect(setting(props, 'cal7Tas')).toBeCloseTo(204 / 1.852, 6);
    });

    it('computes the TAS from the CAS shown in kph: 92.25 kt show as 171, which give a TAS of 186, not 185', async () => {
        // 171 kph at 5500 ft and 6 C: a TAS of 186.0 kph; the stored 92.25 kt (170.85 kph) would give 185.9
        const {unit} = await calUnit(6, {
            [KEY + 'distanceUnit']: 'km', [KEY + 'cal4Ind']: 5500, [KEY + 'cal4Baro']: 29.92, [KEY + 'calCas']: 92.25,
            [KEY + 'calTempMagnitude']: 6,
        });
        expect([page(unit)[0], page(unit)[3]]).toEqual([`CAS:     171${KPH}  `, `TAS      186${KPH}  `]);
    });

    it('shows CAS and TAS in kph: 100 kt as 185, steps the shown kph and computes the TAS from it', async () => {
        const {unit, props} = await calUnit(6, {
            [KEY + 'distanceUnit']: 'km', [KEY + 'cal4Ind']: 5500, [KEY + 'cal4Baro']: 29.92, [KEY + 'calCas']: 100,
            [KEY + 'calTempMagnitude']: 6,
        });
        // 185 kph at 5500 ft and 6 C: a TAS of 201.4 kph; 186 kph: 202.5
        expect(page(unit)[0]).toBe(`CAS:     185${KPH}  `);
        expect(page(unit)[3]).toBe(`TAS      201${KPH}  `);
        expect(setting(props, 'cal7Tas')).toBeCloseTo(201 / 1.852, 6);
        await cursorTo(unit, 0);
        expect(await clicks(unit, [1], 0)).toEqual([`CAS:     186${KPH}  `]);
        expect(setting(props, 'calCas')).toBeCloseTo(186 / 1.852, 6);
        expect(page(unit)[3]).toBe(`TAS      202${KPH}  `);
    });
});
