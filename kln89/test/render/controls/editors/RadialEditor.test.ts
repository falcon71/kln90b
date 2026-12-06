import {describe, expect, it} from 'vitest';
import {enterDigits, measureEditorsUnit} from '../../../harness/pages';

const D = '\u00B0';
const REST = ' '.repeat(17);

describe('RadialEditor', () => {
    it('shows the underscores without a value, and takes 313.3', async () => {
        const {unit, page} = await measureEditorsUnit();
        expect(unit.screen.text()[0]).toBe(`___._${D}${REST}`);
        await enterDigits(unit, '3133');
        expect(unit.screen.text()[0]).toBe(`313.3${D}${REST}`);
        unit.panel.ent();
        await unit.ticks();
        expect(page.radials).toEqual([313.3]);
        expect(unit.screen.text()[0]).toBe(`313.3${D}${REST}`);
        expect(unit.errors).toEqual([]);
    });

    it('opens on the hundreds, 0 to 3, which wrap', async () => {
        const {unit} = await measureEditorsUnit();
        unit.panel.inner(1);
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe(`0__._${D}${REST}`);
        unit.panel.inner(4);
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe(`0__._${D}${REST}`);
        unit.panel.inner(-1);
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe(`3__._${D}${REST}`);
    });

    it('refuses 360.0: the old value comes back and the cursor stays', async () => {
        const {unit, page} = await measureEditorsUnit();
        page.radial = 12.5;
        await unit.ticks();
        expect(unit.screen.text()[0]).toBe(` 12.5${D}${REST}`);
        await enterDigits(unit, '3600');
        unit.panel.ent();
        await unit.ticks();
        expect(page.radials).toEqual([]);
        expect(unit.screen.text()[0]).toBe(` 12.5${D}${REST}`);
        expect(unit.screen.mask()[0].substring(0, 6)).toBe('UUUUUU');
    });

    it('takes 359.9 and 0.0', async () => {
        const {unit, page} = await measureEditorsUnit();
        await enterDigits(unit, '3599');
        unit.panel.ent();
        await unit.ticks();
        unit.panel.outer(-1);
        await enterDigits(unit, '0000');
        unit.panel.ent();
        await unit.ticks();
        expect(page.radials).toEqual([359.9, 0]);
        expect(unit.screen.text()[0]).toBe(`  0.0${D}${REST}`);
    });
});
