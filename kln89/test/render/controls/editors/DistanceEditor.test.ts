import {describe, expect, it} from 'vitest';
import {enterDigits, measureEditorsUnit} from '../../../harness/pages';

const KEY = 'KLN89B.TEST.profile_1.';
const REST = ' '.repeat(16);

/** The unit with the cursor on the distance */
async function distanceUnit(unit: 'nm' | 'km' = 'nm') {
    const booted = await measureEditorsUnit({storage: {[KEY + 'distanceUnit']: unit}});
    booted.unit.panel.outer(1);
    await booted.unit.ticks();
    return booted;
}

describe('DistanceEditor', () => {
    it('shows the underscores and the unit without a value, and takes 10.0 nm', async () => {
        const {unit, page} = await distanceUnit();
        expect(unit.screen.text()[1]).toBe(`___._nm${REST}`);
        await enterDigits(unit, '0100');
        expect(unit.screen.text()[1]).toBe(`010.0nm${REST}`);
        unit.panel.ent();
        await unit.ticks();
        expect(page.distances).toEqual([10]);
        expect(unit.screen.text()[1]).toBe(` 10.0nm${REST}`);
        expect(unit.errors).toEqual([]);
    });

    it('in km hands NM to onEnter, and shows the value in km', async () => {
        const {unit, page} = await distanceUnit('km');
        expect(unit.screen.text()[1]).toBe(`___._km${REST}`);
        await enterDigits(unit, '0100');
        unit.panel.ent();
        await unit.ticks();
        expect(page.distances.length).toBe(1);
        expect(page.distances[0]).toBeCloseTo(10 / 1.852, 9);
        expect(unit.screen.text()[1]).toBe(` 10.0km${REST}`);
    });

    it('takes 999.9 (#288), shown as 1000 without the decimal', async () => {
        const {unit, page} = await distanceUnit();
        await enterDigits(unit, '9999');
        unit.panel.ent();
        await unit.ticks();
        expect(page.distances[0]).toBeCloseTo(999.9, 9);
        expect(unit.screen.text()[1]).toBe(` 1000nm${REST}`);
    });
});
