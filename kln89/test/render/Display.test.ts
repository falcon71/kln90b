import {afterEach, describe, expect, it, vi} from 'vitest';
import {poweredUnit} from '../harness/pages';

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
            .toEqual(['glow', 'cells', 'keyboard', 'panelxmlerrorpage d-none', 'errorpage d-none']);
        expect(Array.from(root.querySelector('.glow')!.children).map(child => child.className)).toEqual(['screen']);
        expect(root.querySelector('.cells')!.childNodes).toHaveLength(0);
        // The page is rendered into the display, inside the lit layer, so everything lit casts the glow and the halo
        expect(root.querySelectorAll('.glow > .screen [data-row]').length).toBeGreaterThan(0);
        expect(root.querySelectorAll('[data-row]').length).toBe(root.querySelectorAll('.glow > .screen [data-row]').length);
    });
});
