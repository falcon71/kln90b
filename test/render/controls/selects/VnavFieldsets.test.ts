import {describe, expect, it, vi} from 'vitest';
import {bootUnit, HeadlessUnit, settle} from '../../../harness/boot';
import {legWorld} from '../../../harness/fixtures';
import {Screen} from '../../../harness/render/screen';
import {savedFlightplan, storedSetting} from '../../../harness/storage';
import {mount} from '../../../harness/render/mount';
import {Cal4AngleFieldset} from '../../../../kln90b/controls/selects/VnavFieldsets';

// VnavAngleFieldset: a sign that is shown and not entered, a units digit and a tenths digit around a fixed point.
// VnavDistanceFieldset: the two digits of the VNAV offset in whole NM. The angle is hosted on CAL 4 (row 4, after
// the three GS digits and the two FPM digits; setting cal4Angle), the offset on NAV 4 (row 4 after the waypoint;
// navPage.nav4VnavDist).

/** CAL 4 with the left cursor on the units of ANGLE */
async function onAngle(storage: Record<string, unknown>): Promise<HeadlessUnit> {
    const unit = await bootUnit({storage});
    await unit.panel.selectPage('L', 'CAL 4');
    await unit.panel.cursor('L');
    await unit.panel.outer('L', 5);
    expect(unit.panel.focused('L')).toMatchObject({row: 4, col: 7});
    return unit;
}

describe('VNAV angle fieldset', () => {
    // 5-12 (figures 5-40, 5-41), 5-8 step 5: the angle has a units digit and a tenths digit, each a cursor position;
    // the next position is the first field of the page again
    it('visits the units and the tenths of the angle (5-8, 5-12)', async () => {
        const unit = await onAngle({cal4GS: 160, cal4Fpm: 800, cal4Angle: 2.8});
        const seen = [unit.panel.focused('L')];
        await unit.panel.outer('L', 1);
        seen.push(unit.panel.focused('L'));

        expect(seen).toEqual([{row: 4, col: 7, text: '2'}, {row: 4, col: 9, text: '8'}]);
    });

    // 5-12: an angle entered gives the rate for the ground speed: 2.8 to 1.8 at 160 kt is 0500 ft/min (the guide's
    // figures 5-40 and 5-41 in reverse; 16203 * tan(1.8) = 509, shown in hundreds)
    it('takes 1.8 from the units digit and gives 0500 ft/min at 160 kt (5-12)', async () => {
        const unit = await onAngle({cal4GS: 160, cal4Fpm: 800, cal4Angle: 2.8});
        await unit.panel.inner('L', -1);
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('L').slice(3, 5)).toEqual(['FPM:   0500', 'ANGLE: 1.8°']);
        expect(storedSetting(unit, 'cal4Angle')).toBe(1.8);
    });

    // Checked in the KLN 89 trainer, 2026-10-08, T4: a digit at the end of its list wraps in both directions. The units
    // digit of 2.8 turned down 3 clicks is 9 (9.8), and up one click is 0 (0.8)
    it('wraps the units digit of the angle (checked in the KLN 89 trainer, 2026-10-08, T4)', async () => {
        const unit = await onAngle({cal4GS: 160, cal4Fpm: 800, cal4Angle: 2.8});
        await unit.panel.inner('L', -3);
        expect(Screen.read().rows('L')[4]).toBe('ANGLE: 9.8°');

        await unit.panel.inner('L', 1);
        expect(Screen.read().rows('L')[4]).toBe('ANGLE: 0.8°');
    });

    // 5-12: the tenths digit: 2.8 to 2.3 at 160 kt is 16203 * tan(2.3) = 651, shown as 0700
    it('takes the tenths digit: 2.3 gives 0700 ft/min at 160 kt (5-12)', async () => {
        const unit = await onAngle({cal4GS: 160, cal4Fpm: 800, cal4Angle: 2.8});
        await unit.panel.outer('L', 1);
        await unit.panel.inner('L', -5);
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('L').slice(3, 5)).toEqual(['FPM:   0700', 'ANGLE: 2.3°']);
        expect(storedSetting(unit, 'cal4Angle')).toBe(2.3);
    });

    // #448: an angle that is not 0 but shows 0.0 (CAL 4 at 300 kt and 10 ft/min, atan(10 / 30380) = 0.019 degrees)
    // takes a digit edit like any other angle (5-12)
    it('takes 3.0 from the units digit of an angle that shows 0.0 (#448)', async () => {
        const unit = await onAngle({cal4GS: 300, cal4Fpm: 10, cal4Angle: 0.019});
        expect(Screen.read().rows('L')[4]).toBe('ANGLE: 0.0°');
        await unit.panel.inner('L', 3);
        await vi.advanceTimersByTimeAsync(1000);

        expect(storedSetting(unit, 'cal4Angle')).toBe(3);
        expect(Screen.read().rows('L')[4]).toBe('ANGLE: 3.0°');
    });

    it('takes 0.3 from the tenths digit of an angle that shows 0.0 (#448)', async () => {
        const unit = await onAngle({cal4GS: 300, cal4Fpm: 10, cal4Angle: 0.019});
        await unit.panel.outer('L', 1);
        await unit.panel.inner('L', 3);
        await vi.advanceTimersByTimeAsync(1000);

        expect(storedSetting(unit, 'cal4Angle')).toBe(0.3);
        expect(Screen.read().rows('L')[4]).toBe('ANGLE: 0.3°');
    });

    // #448 for a descent rate: CAL 4 has no sign to enter, so an edit keeps the minus of the old angle, also when it
    // shows 0.0 (atan(-10 / 30380) = -0.019 degrees). 30380 * tan(-3 deg) = -1592, stored in hundreds
    it('keeps the minus of an angle that shows 0.0 when the units digit is turned (#448, #515)', async () => {
        const unit = await onAngle({cal4GS: 300, cal4Fpm: -10, cal4Angle: -0.019});
        await unit.panel.inner('L', 3);
        await vi.advanceTimersByTimeAsync(1000);

        expect(storedSetting(unit, 'cal4Angle')).toBe(-3);
        expect(storedSetting(unit, 'cal4Fpm')).toBe(-1600);
        expect(Screen.read().rows('L')[4]).toBe('ANGLE:-3.0°');
    });

    // #448: -2.86 shows -2.9; one click down on the units is -1.9. 16203 * tan(-1.9 deg) = -537, stored in hundreds
    it('keeps the minus of -2.86 when the units digit is turned (#448, #515)', async () => {
        const unit = await onAngle({cal4GS: 160, cal4Fpm: -800, cal4Angle: -2.86});
        expect(Screen.read().rows('L')[4]).toBe('ANGLE:-2.9°');
        await unit.panel.inner('L', -1);
        await vi.advanceTimersByTimeAsync(1000);

        expect(storedSetting(unit, 'cal4Angle')).toBe(-1.9);
        expect(storedSetting(unit, 'cal4Fpm')).toBe(-500);
        expect(Screen.read().rows('L')[4]).toBe('ANGLE:-1.9°');
    });

    // #448: a computed angle is rarely an exact tenth. The edit starts from the digits the pilot sees: 2.86 shows 2.9,
    // and one click down on the units is 1.9
    it('keeps the shown tenths of 2.86 when the units digit is turned (#448)', async () => {
        const unit = await onAngle({cal4GS: 160, cal4Fpm: 800, cal4Angle: 2.86});
        expect(Screen.read().rows('L')[4]).toBe('ANGLE: 2.9°');
        await unit.panel.inner('L', -1);
        await vi.advanceTimersByTimeAsync(1000);

        expect(storedSetting(unit, 'cal4Angle')).toBe(1.9);
        expect(Screen.read().rows('L')[4]).toBe('ANGLE: 1.9°');
    });

    // The sibling of the pin below: at 60 kt (6076 ft/min) a rate of 1100 ft/min is atan(1100 / 6076) = 10.3 degrees,
    // an angle the units digit cannot hold. 1000 ft/min (9.3 degrees) still fits.
    it('reaches an angle of 10.3 degrees at 60 kt and 1100 ft/min (5-12)', async () => {
        const unit = await bootUnit({storage: {cal4GS: 60, cal4Fpm: 1000, cal4Angle: 9.35}});
        await unit.panel.selectPage('L', 'CAL 4');
        expect(Screen.read().rows('L')[4]).toBe('ANGLE: 9.4°');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 4); // the hundreds of FPM
        await unit.panel.inner('L', 1);
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('L')[3]).toBe('FPM:   1100');
        expect(storedSetting(unit, 'cal4Angle')).toBeCloseTo(10.26, 2);
        expect(Screen.read().rows('L')[4].slice(0, 6)).toBe('ANGLE:');
    });

    // 5-12 (figures 5-39 to 5-41): the angle is a sign, a digit, the point and a digit, followed by the degree sign in
    // the last cell. At 10.3 degrees the tenths cell is empty (its value is not a number), so the degree sign moves one
    // cell left and the row reads "ANGLE: 1.°": an angle that reads as one degree and a field one cell short. Dashes
    // (#314) keep the degree sign in the last cell.
    it('keeps the degree sign in the last cell at 10.3 degrees (5-12, #314)', async () => {
        const unit = await bootUnit({storage: {cal4GS: 60, cal4Fpm: 1000, cal4Angle: 9.35}});
        await unit.panel.selectPage('L', 'CAL 4');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 4);
        await unit.panel.inner('L', 1);
        await vi.advanceTimersByTimeAsync(1000);

        const row = Screen.read().rows('L')[4];
        expect(row[10]).toBe('°');
        expect(row.slice(6, 10)).not.toMatch(/^ 1\.$/);
    });

    // 60 kt is 6076.1 ft/min: atan(1100 / 6076.1) = 10.26 degrees, which does not fit the units digit. The 90B's own
    // form of a value that does not fit is not shown by any page, so the dashes are a characterization.
    it('shows -.- when the rate is raised to 1100 ft/min at 60 kt, 10.26 degrees (characterization, #314)', async () => {
        const unit = await bootUnit({storage: {cal4GS: 60, cal4Fpm: 1000, cal4Angle: 9.35}});
        await unit.panel.selectPage('L', 'CAL 4');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 4); // the hundreds of FPM
        await unit.panel.inner('L', 1);
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('L').slice(3, 5)).toEqual(['FPM:   1100', 'ANGLE: -.-°']);
    });

    // atan(1060 / 6076.1) = 9.90 degrees still fits: the digits show, with the degree sign in the last cell
    it('shows 9.9 for a stored angle of 9.90 degrees (characterization, #314)', async () => {
        const unit = await bootUnit({storage: {cal4GS: 60, cal4Fpm: 1060, cal4Angle: 9.9}});
        await unit.panel.selectPage('L', 'CAL 4');

        expect(Screen.read().rows('L').slice(3, 5)).toEqual(['FPM:   1060', 'ANGLE: 9.9°']);
    });

    // An angle that rounds to 10.0 does not fit either: 9.96 shows as dashes, 9.94 as 9.9
    it('shows -.- for a stored angle of 9.96 degrees, which rounds to 10.0 (characterization, #314)', async () => {
        const unit = await bootUnit({storage: {cal4GS: 60, cal4Fpm: 1000, cal4Angle: 9.96}});
        await unit.panel.selectPage('L', 'CAL 4');

        expect(Screen.read().rows('L')[4]).toBe('ANGLE: -.-°');
    });

    it('shows 9.9 for a stored angle of 9.94 degrees (characterization, #314)', async () => {
        const unit = await bootUnit({storage: {cal4GS: 60, cal4Fpm: 1000, cal4Angle: 9.94}});
        await unit.panel.selectPage('L', 'CAL 4');

        expect(Screen.read().rows('L')[4]).toBe('ANGLE: 9.9°');
    });

    // A stored angle that does not fit opens dashed
    it('opens a stored angle of 10.26 degrees as -.- (characterization, #314)', async () => {
        const unit = await bootUnit({storage: {cal4GS: 60, cal4Fpm: 1100, cal4Angle: 10.26}});
        await unit.panel.selectPage('L', 'CAL 4');

        expect(Screen.read().rows('L')[4]).toBe('ANGLE: -.-°');
    });

    // The sign cell shows a minus for a negative angle (characterization: the sign is not entered, and CAL 4 stores
    // none, so this holds the sign cell, not a page)
    it('shows the sign of a stored negative angle (characterization, #314)', async () => {
        const unit = await bootUnit({storage: {cal4GS: 60, cal4Fpm: 100, cal4Angle: -2.3}});
        await unit.panel.selectPage('L', 'CAL 4');

        expect(Screen.read().rows('L')[4]).toBe('ANGLE:-2.3°');
    });

    // An edit of the dashed angle starts from 0.0: the units turned up once give 1.0 degree, which is 106 ft/min at
    // 60 kt and shows as 0100 (hundreds)
    it('edits a dashed angle from 0.0 (characterization, #314)', async () => {
        const unit = await onAngle({cal4GS: 60, cal4Fpm: 1100, cal4Angle: 10.26});
        expect(Screen.read().rows('L')[4]).toBe('ANGLE: -.-°');
        await unit.panel.inner('L', 1);
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('L').slice(3, 5)).toEqual(['FPM:   0100', 'ANGLE: 1.0°']);
        expect(storedSetting(unit, 'cal4Angle')).toBe(1);
    });

    // The tenths of the dashed angle edit from 0.0 as well: 0.5 degrees is 53 ft/min at 60 kt, shown as 0100
    it('edits the tenths of a dashed angle from 0.0 (characterization, #314)', async () => {
        const unit = await onAngle({cal4GS: 60, cal4Fpm: 1100, cal4Angle: 10.26});
        await unit.panel.outer('L', 1);
        expect(unit.panel.focused('L')).toMatchObject({row: 4, col: 9});
        await unit.panel.inner('L', 5);
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('L').slice(3, 5)).toEqual(['FPM:   0100', 'ANGLE: 0.5°']);
        expect(storedSetting(unit, 'cal4Angle')).toBe(0.5);
    });

    // The dashes hold no value, also when the angle fitted a moment before: 9.35 degrees at 60 kt and 1000 ft/min, the
    // rate raised to 1100 ft/min dashes the angle, and the units turned up once give 1.0, not 1.4 from the 9.35 behind
    // the dashes
    it('edits the units of an angle dashed by the rate from 0.0, not from the angle before (characterization, #314)', async () => {
        const unit = await bootUnit({storage: {cal4GS: 60, cal4Fpm: 1000, cal4Angle: 9.35}});
        await unit.panel.selectPage('L', 'CAL 4');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 4); // the hundreds of FPM
        await unit.panel.inner('L', 1);
        await vi.advanceTimersByTimeAsync(1000);
        expect(Screen.read().rows('L')[4]).toBe('ANGLE: -.-°');
        await unit.panel.outer('L', 1); // the tens and ones of FPM are read-only: the units of the angle
        await unit.panel.inner('L', 1);
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('L').slice(3, 5)).toEqual(['FPM:   0100', 'ANGLE: 1.0°']);
        expect(storedSetting(unit, 'cal4Angle')).toBe(1);
    });

    it('edits the tenths of an angle dashed by the rate from 0.0, not from the angle before (characterization, #314)', async () => {
        const unit = await bootUnit({storage: {cal4GS: 60, cal4Fpm: 1000, cal4Angle: 9.35}});
        await unit.panel.selectPage('L', 'CAL 4');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 4);
        await unit.panel.inner('L', 1);
        await vi.advanceTimersByTimeAsync(1000);
        expect(Screen.read().rows('L')[4]).toBe('ANGLE: -.-°');
        await unit.panel.outer('L', 2);
        await unit.panel.inner('L', 5);
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('L').slice(3, 5)).toEqual(['FPM:   0100', 'ANGLE: 0.5°']);
        expect(storedSetting(unit, 'cal4Angle')).toBe(0.5);
    });

    // A zero angle is not negative: the sign cell stays blank
    it('shows a zero angle with a blank sign (characterization, #314)', async () => {
        const unit = await bootUnit({storage: {cal4GS: 60, cal4Fpm: 0, cal4Angle: 0}});
        await unit.panel.selectPage('L', 'CAL 4');

        expect(Screen.read().rows('L')[4]).toBe('ANGLE: 0.0°');
    });

    // A negative angle that rounds to 0.0 is not shown as -0.0; CAL 4 keeps its blank sign for it (5-12, #515)
    it('shows a CAL 4 angle that rounds to 0.0 with a blank sign, not -0.0 (#515)', async () => {
        const unit = await bootUnit({storage: {cal4GS: 300, cal4Fpm: -10, cal4Angle: -0.04}});
        await unit.panel.selectPage('L', 'CAL 4');

        expect(Screen.read().rows('L')[4]).toBe('ANGLE: 0.0°');
    });

    // The field rendered on its own, before any display tick: an angle that does not fit, none and NaN (the angle to a
    // waypoint at the altitude of the aircraft, 0 / 0, on NAV 4) show dashes; 9.9 is the largest that fits
    it('renders an angle that does not fit, none and NaN as dashes (characterization, #314)', () => {
        const noop = () => undefined;
        expect([10.26, -12, 100, null, NaN].map(a => mount(new Cal4AngleFieldset(a, noop)).text()))
            .toEqual([' -.-', ' -.-', ' -.-', ' -.-', ' -.-']);
        expect(mount(new Cal4AngleFieldset(9.94, noop)).text()).toBe(' 9.9');
    });

    // The sign of a negative angle goes when the angle then does not fit
    it('blanks the sign when a negative angle becomes dashes (characterization, #314)', () => {
        const field = new Cal4AngleFieldset(-2.3, () => undefined);
        const shown = mount(field);
        const tickAll = () => (['sign', 'angle1', 'angle01'] as const).forEach(c => field.children.get(c).tick(false));
        tickAll();
        expect(shown.text()).toBe('-2.3');

        field.setValue(-12);
        tickAll();
        expect(shown.text()).toBe(' -.-');
    });
});

/** NAV 4 on the left in the leg world, 40 NM west of KDDD at 7500 ft, the cursor on the tens of the offset */
async function onOffset(): Promise<HeadlessUnit> {
    const {kaaa, kddd, keee, west} = legWorld();
    const unit = await bootUnit({
        facilities: [kaaa, kddd, keee], position: west(40), altitudeFt: 7500,
        storage: savedFlightplan(0, [kaaa, kddd, keee]),
    });
    await settle(unit);
    await unit.panel.selectPage('L', 'NAV 4');
    await unit.panel.cursor('L');
    await unit.panel.cursorTo('L', 'KDDD');
    await unit.panel.outer('L', 1);
    expect(unit.panel.focused('L')).toEqual({row: 4, col: 7, text: '0'});
    return unit;
}

describe('VNAV distance fieldset', () => {
    // 5-8 step 4 (figure 5-25): the offset before the waypoint is entered in whole NM; 2 NM reads -02nm. The two
    // digits are two cursor positions.
    it('takes an offset of 2 NM in the units digit and shows -02nm (5-8)', async () => {
        const unit = await onOffset();
        await unit.panel.outer('L', 1);
        expect(unit.panel.focused('L')).toEqual({row: 4, col: 8, text: '0'});
        await unit.panel.inner('L', 2);
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('L')[4]).toBe('KDDD :-02nm');
        expect(unit.props.memory.navPage.nav4VnavDist).toBe(2);
    });

    // 5-8: the tens digit: 12 NM reads -12nm. The units first, so that a tens digit that overwrote the units would
    // show.
    it('takes an offset of 12 NM digit by digit (5-8)', async () => {
        const unit = await onOffset();
        await unit.panel.outer('L', 1);
        await unit.panel.inner('L', 2);
        await unit.panel.outer('L', -1);
        await unit.panel.inner('L', 1);
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('L')[4]).toBe('KDDD :-12nm');
        expect(unit.props.memory.navPage.nav4VnavDist).toBe(12);
    });

    // Checked in the KLN 89 trainer, 2026-10-08, T4: a digit at the end of its list wraps in both directions. The tens
    // digit of the offset turned down one click is 9 (-90nm), and up one click is 0 again
    it('wraps the tens digit of the offset (checked in the KLN 89 trainer, 2026-10-08, T4)', async () => {
        const unit = await onOffset();
        await unit.panel.inner('L', -1);
        expect(Screen.read().rows('L')[4]).toBe('KDDD :-90nm');

        await unit.panel.inner('L', 1);
        expect(Screen.read().rows('L')[4]).toBe('KDDD :-00nm');
    });

    // 5-8: the other order: the tens first, then the units: 21 NM reads -21nm
    it('takes an offset of 21 NM tens first (5-8)', async () => {
        const unit = await onOffset();
        await unit.panel.inner('L', 2);
        await unit.panel.outer('L', 1);
        await unit.panel.inner('L', 1);
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('L')[4]).toBe('KDDD :-21nm');
        expect(unit.props.memory.navPage.nav4VnavDist).toBe(21);
    });
});
