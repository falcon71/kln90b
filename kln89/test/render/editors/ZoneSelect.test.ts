import {describe, expect, it} from 'vitest';
import {editorsUnit, flashLooks} from '../../harness/pages';
import {HeadlessUnit} from '../../harness/boot';

// The zone select of the test page in cells 15 to 17 of row 0. The clock starts at 2026-06-01 12:00 UTC

/** The editors' test page with the cursor on the zone */
async function onZone(storage: Record<string, unknown> = {}): Promise<ReturnType<typeof editorsUnit>> {
    const result = await editorsUnit({storage});
    result.unit.panel.outer(2);
    await result.unit.ticks();
    return result;
}

async function row0(unit: HeadlessUnit): Promise<string> {
    await unit.ticks();
    return unit.screen.text()[0];
}

describe('the zone select', () => {
    it('shows the code, underlined, and keeps the underline on the dark tick', async () => {
        const {unit} = await onZone();
        const looks = await flashLooks(unit);
        expect(looks.text[0]).toBe('01 JUN 26 1200 UTC     ');
        expect(looks.lit[0]).toBe('...............UUU.....');
        expect(looks.dark[0]).toBe('...............uuu.....');
    });

    it('selects the next zone at once with each click, and the time follows', async () => {
        const {unit, props} = await onZone();
        unit.panel.inner(1);
        expect(await row0(unit)).toBe('01 JUN 26 0900 GST     ');
        expect(props.userSettings.getSetting('timezone').get()).toBe(1);
        unit.panel.inner(4);
        expect(await row0(unit)).toBe('01 JUN 26 0700 EST     ');
    });

    it('wraps from UTC back to LCL and from LCL on to UTC, and the date follows the zone', async () => {
        const {unit} = await onZone({'KLN89B.TEST.profile_1.localTimeOffset': 720});
        unit.panel.inner(-1);
        expect(await row0(unit)).toBe('02 JUN 26 0000 LCL     ');
        unit.panel.inner(-1);
        expect(await row0(unit)).toBe('01 JUN 26 0200 SDT     ');
        unit.panel.inner(1);
        unit.panel.inner(1);
        expect(await row0(unit)).toBe('01 JUN 26 1200 UTC     ');
    });

    it('takes neither ENT nor CLR: the cursor stays and the zone is kept', async () => {
        const {unit} = await onZone({'KLN89B.TEST.profile_1.timezone': 3});
        unit.panel.ent();
        unit.panel.clr();
        const looks = await flashLooks(unit);
        expect(looks.text[0]).toBe('01 JUN 26 0800 ATS     ');
        expect(looks.lit[0]).toBe('...............UUU.....');
    });

    it('takes a key a zone starts with: C chooses the first zone with C after the current one, and the cursor stays', async () => {
        const {unit, page, props} = await onZone();
        expect(page.cursorController.keyboard('C')).toBe(true);
        expect(await row0(unit)).toBe('01 JUN 26 0600 CST     ');
        expect(page.cursorController.keyboard('C')).toBe(true);
        expect((await row0(unit)).substring(15, 18)).toBe('CDT');
        expect(page.cursorController.keyboard('C')).toBe(true);
        expect((await row0(unit)).substring(15, 18)).toBe('CST');
        expect(page.cursorController.keyboard('U')).toBe(true);
        expect((await row0(unit)).substring(15, 18)).toBe('UTC');
        expect(props.timezones.current().code).toBe('UTC');
        expect(unit.screen.mask()[0].substring(15, 18)).toMatch(/^[Uu]{3}$/);
    });

    it('refuses a key no zone starts with, and a digit', async () => {
        const {unit, page} = await onZone();
        expect(page.cursorController.keyboard('B')).toBe(false);
        expect(page.cursorController.keyboard('1')).toBe(false);
        expect(await row0(unit)).toBe('01 JUN 26 1200 UTC     ');
    });
});
