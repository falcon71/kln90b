import {describe, expect, it, vi} from 'vitest';
import {bootUnit} from '../../../harness/boot';
import {Screen} from '../../../harness/render/screen';
import {storedSetting} from '../../../harness/storage';
import {ALTITUDE_ALERT, panelXml} from '../../../harness/panelXml';

// #141: the parser default of Output.AltitudeAlertEnabled is false, so a test that needs the altitude alerter states it
const ALERT_INSTALLED = panelXml(ALTITUDE_ALERT(true));

describe('SET 8 page (characterization)', () => {
    it('shows the alert enabled with the default buffer and the cursor off', async () => {
        const unit = await bootUnit();
        await unit.panel.selectPage('L', 'SET 8');
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('L')).toMatchInlineSnapshot(`
          [
            " AIRSPACE  ",
            "  ALERT    ",
            "  ENABLE   ",
            "           ",
            "VERT BUFFER",
            "   ±00500ft",
          ]
        `);
        expect(Screen.read().maskRows('L')).toMatchInlineSnapshot(`
          [
            "...........",
            "...........",
            "...........",
            "...........",
            "...........",
            "...........",
          ]
        `);
    });
});

// 3-41: SET 8 enables or disables the special use airspace alert, and with the alert enabled it sets a vertical buffer
// in steps of 100 ft. Both are persisted settings, airspaceAlertEnabled and airspaceAlertBuffer (CLAUDE.md "Public
// contract with aircraft": setting keys). What the settings do to the alert is held in AirspaceAlert.test.ts.
describe('SET 8 airspace alert (3-41)', () => {
    // Figure 3-129: with the alert disabled the page shows no buffer
    it('hides the buffer when the alert is disabled (3-41)', async () => {
        const unit = await bootUnit();
        await unit.panel.selectPage('L', 'SET 8');
        await unit.panel.cursor('L');

        await unit.panel.inner('L', 1);
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('L').map(r => r.trim())).toEqual(['AIRSPACE', 'ALERT', 'DISABLE', '', '', '']);
        expect(storedSetting(unit, 'airspaceAlertEnabled')).toBe(false);
    });

    // 3-41: the buffer is selected once the alert is enabled, so a disabled alert leaves the hidden buffer out of the
    // cursor: the enable field is the only one, and the outer knob stays on it
    it('takes no cursor on the hidden buffer on a unit booted with the alert disabled (3-41)', async () => {
        const unit = await bootUnit({storage: {airspaceAlertEnabled: false}});
        await unit.panel.selectPage('L', 'SET 8');
        await unit.panel.cursor('L');
        const enable = unit.panel.focused('L');
        expect(enable.text.trim()).toBe('DISABLE');

        await unit.panel.outer('L', 1);

        expect(unit.errors).toEqual([]);
        expect(unit.panel.focused('L')).toEqual(enable);
    });

    it('takes the buffer out of the cursor when the alert is disabled (3-41)', async () => {
        const unit = await bootUnit();
        await unit.panel.selectPage('L', 'SET 8');
        await unit.panel.cursor('L');
        const at = () => {
            const f = unit.panel.focused('L');
            return {row: f.row, col: f.col};
        };
        const enable = at();
        expect(unit.panel.focused('L').text.trim()).toBe('ENABLE');
        await unit.panel.outer('L', 1);
        expect(unit.panel.focused('L').row).toBe(5); // the buffer takes the cursor while the alert is enabled
        await unit.panel.outer('L', -1);
        await unit.panel.inner('L', 1); // DISABLE

        await unit.panel.outer('L', 1);

        expect(unit.errors).toEqual([]);
        expect(at()).toEqual(enable);
    });

    // Figures 3-131 and 3-132: the outer knob moves the cursor over the buffer digits, and the inner knob sets each one;
    // 00500 becomes 01000 with the thousands digit 1 and the hundreds digit 0
    it('sets the buffer digit by digit (3-41)', async () => {
        const unit = await bootUnit();
        await unit.panel.selectPage('L', 'SET 8');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 2); // the thousands digit
        await unit.panel.inner('L', 1);
        await unit.panel.outer('L', 1); // the hundreds digit
        await unit.panel.inner('L', -5);
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('L')[5]).toBe('   ±01000ft');
        expect(storedSetting(unit, 'airspaceAlertBuffer')).toBe(1000);
    });

    // The buffer is its own setting, airspaceAlertBuffer: changing it leaves the SET 5 offset of the height above airport
    // alert (htAboveAptOffset) as it was (#89)
    it('leaves the SET 5 offset alone when the buffer changes (#89)', async () => {
        const unit = await bootUnit({panelXml: ALERT_INSTALLED, storage: {htAboveAptEnabled: true, htAboveAptOffset: 1200}});
        await unit.panel.selectPage('L', 'SET 8');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 3); // the hundreds digit
        await unit.panel.inner('L', 2);
        await unit.panel.cursor('L');
        await vi.advanceTimersByTimeAsync(1000);
        expect(storedSetting(unit, 'airspaceAlertBuffer')).toBe(700);

        expect(storedSetting(unit, 'htAboveAptOffset')).toBe(1200);
        await unit.panel.selectPage('L', 'SET 5');
        await vi.advanceTimersByTimeAsync(1000);
        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('L')[5]).toBe('  +1200ft  ');
    });

    // The buffer is set in steps of 100 ft: the cursor visits the ten thousands, thousands and hundreds digits (columns 4
    // to 6) and never the tens or the units (columns 7 and 8): the outer knob stops on the hundreds (4-3, #218). A click
    // on the hundreds digit changes the buffer by 100 ft.
    it('steps the buffer by 100 ft and never puts the cursor on the tens or the units (3-41)', async () => {
        const unit = await bootUnit();
        await unit.panel.selectPage('L', 'SET 8');
        await unit.panel.cursor('L');

        const visited: string[] = [];
        const step = async () => {
            await unit.panel.outer('L', 1);
            const f = unit.panel.focused('L');
            visited.push(`${f.row}:${f.col}`);
        };
        for (let i = 0; i < 3; i++) await step();
        await unit.panel.inner('L', 1); // on the hundreds digit
        await vi.advanceTimersByTimeAsync(1000);
        expect(storedSetting(unit, 'airspaceAlertBuffer')).toBe(600);
        for (let i = 0; i < 5; i++) await step();

        expect(visited.slice(0, 3)).toEqual(['5:4', '5:5', '5:6']);
        expect(visited.slice(3)).toEqual(['5:6', '5:6', '5:6', '5:6', '5:6']);
        expect(visited.filter(v => v === '5:7' || v === '5:8')).toEqual([]);
    });
});

it.fails('SET 8 shows the buffer again after another page was over it (#754)', async () => {
    const unit = await bootUnit();
    await unit.panel.selectPage('L', 'SET 8');
    await vi.advanceTimersByTimeAsync(1000);
    const before = Screen.read().rows('L');
    expect(before.join()).toContain('VERT BUFFER'); // Precondition
    await unit.panel.dct();
    await unit.panel.clr();
    await unit.panel.clr();
    await vi.advanceTimersByTimeAsync(1000);
    expect(Screen.read().rows('L')).toEqual(before);
});
