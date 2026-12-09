import {afterEach, describe, expect, it, vi} from 'vitest';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {FullScreenTestPage, mainPage, MapGridTestPage, poweredUnit, showOverlayTestPage, showTestPage} from '../harness/pages';

afterEach(() => {
    vi.restoreAllMocks();
});

describe('the display', () => {
    it('lays its layers over each other: the lit layer with the display in it, the unlit cells, the hidden input, the error pages', async () => {
        await poweredUnit();
        const root = document.querySelector('.kln89b')!;
        // In the order of the DOM, which is the order they are drawn in: the cells darken the lit layer, the input takes
        // the clicks over both, and an error page covers everything (KLN89B.scss)
        expect(Array.from(root.children).map(child => child.className))
            .toEqual(['glow', 'font-preload', 'cells', 'keyboard', 'panelxmlerrorpage d-none', 'errorpage d-none']);
        expect(Array.from(root.querySelector('.glow')!.children).map(child => child.className)).toEqual(['screen']);
        expect(root.querySelector('.cells')!.childNodes).toHaveLength(0);
        // The page is rendered into the display, inside the lit layer, so everything lit casts the glow and the halo
        expect(root.querySelectorAll('.glow > .screen [data-row]').length).toBeGreaterThan(0);
        expect(root.querySelectorAll('[data-row]').length).toBe(root.querySelectorAll('.glow > .screen [data-row]').length);
    });

    it('holds text in each of the four fonts outside the lit layer, so that the sim loads every font file at the start', async () => {
        await poweredUnit();
        const preload = document.querySelector('.kln89b > .font-preload')!;
        expect(Array.from(preload.children).map(child => [child.className, child.textContent]))
            .toEqual([['', 'A'], ['inverted', 'A'], ['underlined', 'A'], ['underline-only', 'A']]);
        expect(preload.querySelectorAll('[data-row]')).toHaveLength(0);
    });
});

describe('the shifted grid of the map (design of session 12, section 7)', () => {
    it("shows a page's text on the shifted grid beside the page area, and hides it with the page", async () => {
        const {unit, props} = await poweredUnit();
        const blank = ' '.repeat(23);
        await showTestPage(unit, new MapGridTestPage(props));
        expect(unit.screen.mapText()).toEqual([`${' '.repeat(17)}Id    `, blank, blank, `       Range${' '.repeat(11)}`]);
        // The page area draws nothing: the text rows have the status column and the divider alone
        expect(unit.screen.text()).toEqual(['--.-nm|', '------|', '   Leg|', 'NAV 4 |'].map(row => row.padEnd(23, ' ')));
        // Placed from the screen, not inside the page area, which is placed itself
        const shifted = Array.from(document.querySelectorAll('[data-grid="map"]'));
        expect(shifted).toHaveLength(2);
        for (const element of shifted) {
            expect(element.parentElement!.closest('[data-row]')).toBeNull();
            expect(element.closest('.screen')).not.toBeNull();
        }

        // Hidden under a full-screen page, and back after it
        await showOverlayTestPage(unit, new FullScreenTestPage(props));
        expect(unit.screen.mapText()).toEqual([blank, blank, blank, blank]);
        mainPage(unit).popOverlayPage();
        await unit.ticks();
        expect(unit.screen.mapText()[3]).toBe(`       Range${' '.repeat(11)}`);

        // Gone with the page
        mainPage(unit).popPage();
        await unit.ticks();
        expect(unit.screen.mapText()).toEqual([blank, blank, blank, blank]);
        expect(document.querySelectorAll('[data-grid="map"]')).toHaveLength(0);
        expect(unit.errors).toEqual([]);
    });
});

describe('the display brightness by its photocell (design of session 16, section 8: a call, the maintainer tuning in the sim)', () => {
    it('the lit layer is dimmed and the root stays opaque', async () => {
        const {unit} = await poweredUnit({storage: {'KLN89.TEST.profile_1.minBrightness': 4}});
        coreSimEnv().sim.set('AMBIENT LIGHT SENSOR', 'number', 0.05);
        await unit.ticks();
        const root = document.querySelector('.kln89b') as HTMLElement;
        expect((root.querySelector('.glow') as HTMLElement).style.opacity).toBe('0.519');
        expect(root.style.opacity).toBe('');
    });
});
