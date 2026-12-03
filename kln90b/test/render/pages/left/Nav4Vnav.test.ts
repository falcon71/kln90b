import {describe, expect, it, vi} from 'vitest';
import {bootUnit, HeadlessUnit, moveAircraft, settle} from '../../../harness/boot';
import {airport, intersection} from '../../../harness/navdata/builders';
import {Screen} from '../../../harness/render/screen';
import {savedFlightplan} from '../../../harness/storage';
import {pointFrom} from '../../../harness/flight/geo';
import {messages} from '../../../harness/readers';
import {NO_OBS, panelXml} from '../../../harness/panelXml';
import {NavMode} from '../../../../kln90b/data/VolatileMemory';
import {VnavState} from '../../../../kln90b/services/Vnav';

// 5-7 to 5-9: advisory VNAV on NAV 4, set up after the Pilot's Guide example (figures 5-21 to 5-28): 64.8 NM to the
// destination at 7500 ft, SEL 1900 ft and an offset of 2 NM, so the VNAV target is 62.8 NM away and 5600 ft below.
// Invented world: KDDD, with KAAA 100 NM west of it; the aircraft holds a position on the leg west of KDDD at 145 kt.
// IND is the SimVar PRESSURE ALTITUDE (default baro 29.92, IND = pressure altitude).
//
// Hand-derived values (1 NM = 1852 / 0.3048 = 6076.12 ft):
// - displayed angle: atan(5600 / (62.8 * 6076.12)) = 0.84 deg, shown -0.8 (figure 5-25);
// - with the angle -1.8 the descent needs 5600 / tan(1.8 deg) = 178195 ft = 29.33 NM before the target;
//   at 145 kt one NM takes 24.83 s.

const KDDD = airport('KDDD', 47.0, 9.0);
const KAAA = airport('KAAA', 47.0, 9.0 - 100 / 60 / Math.cos(47 * Math.PI / 180));
/** The point `nm` west of KDDD, on the leg from KAAA */
const west = (nm: number) => pointFrom(KDDD, 270, nm);

/** Boots on the leg KAAA to KDDD at 7500 ft, `nm` west of KDDD at 145 kt, with SEL, offset and angle preset */
async function bootAt(nm: number, opts: { angle?: number | null } = {}): Promise<HeadlessUnit> {
    const unit = await bootUnit({
        facilities: [KAAA, KDDD], position: west(nm), altitudeFt: 7500,
        storage: savedFlightplan(0, [KAAA, KDDD]),
    });
    await settle(unit);
    await moveAircraft(unit, west(nm), {groundspeedKt: 145, trackTrue: 90});
    const nav = unit.props.memory.navPage;
    nav.nav4SelectedAltitude = 1900;
    nav.nav4VnavDist = 2;
    nav.nav4VnavAngle = opts.angle ?? null;
    return unit;
}

/** Left cursor on, outer knob to the first ANGLE digit (six steps from SEL, see the field order of Nav4Page) */
async function cursorToAngle(unit: HeadlessUnit): Promise<void> {
    await unit.panel.cursor('L');
    await unit.panel.outer('L', 6);
    expect(unit.panel.focused('L')).toMatchObject({row: 5, col: 7});
    await vi.advanceTimersByTimeAsync(1000);
}

describe('NAV 4 VNAV', () => {
    // 5-7, 5-8 (figures 5-22 to 5-25): before VNAV is started the page shows VNV INACTV, IND, SEL, the active
    // waypoint with the offset, and the angle that would reach SEL at the offset point
    it('shows VNV INACTV and the angle to the target (5-7, 5-8)', async () => {
        const unit = await bootAt(64.8);

        expect(await unit.panel.show('L', 'NAV 4')).toEqual([
            'VNV INACTV ',
            '           ',
            'IND 07500ft',
            'SEL:01900ft',
            'KDDD :-02nm',
            'ANGLE:-0.8°',
        ]);
    });

    // #501: bootAt(6) puts the target 4 NM ahead, a 12.98 deg descent, which the field cannot show. It shows dashes
    // and the cursor on them starts nothing (as the KLN 89 trainer's dashed VS field, 2026-11-27).
    it('dashes ANGLE for a computed angle of 10 degrees or more and the cursor starts nothing (#501)', async () => {
        const unit = await bootAt(6);

        expect((await unit.panel.show('L', 'NAV 4'))[5]).toBe('ANGLE: -.-°');
        await cursorToAngle(unit);

        expect(Screen.read().rows('L')[0]).toBe('VNV INACTV ');
    });

    // 5-7: VNAV programs an ascent too. The AVsoftech KLN 90B trainer (unreliable, the maintainer, 2026-11-29) shows a
    // climb angle with +. SEL 9000 from 7500 over 62.8 NM: atan(1500 / (62.8 * 6076.12)) = +0.23 deg (#515)
    it('shows a climb angle with a plus sign (trainer 2026-11-29, #515)', async () => {
        const unit = await bootAt(64.8);
        unit.props.memory.navPage.nav4SelectedAltitude = 9000;

        expect((await unit.panel.show('L', 'NAV 4'))[5]).toBe('ANGLE:+0.2°');
    });

    // Same trainer check: an angle that rounds to 0.0 always shows +0.0. SEL 7400 from 7500 over 62.8 NM:
    // atan(-100 / (62.8 * 6076.12)) = -0.015 deg (#515)
    it('shows an angle that rounds to 0.0 as +0.0 (trainer 2026-11-29, #515)', async () => {
        const unit = await bootAt(64.8);
        unit.props.memory.navPage.nav4SelectedAltitude = 7400;

        expect((await unit.panel.show('L', 'NAV 4'))[5]).toBe('ANGLE:+0.0°');
    });

    // The issue: bootAt(6) dashes a 12.98 deg descent. One inner step on the units digit types 1.0, which is a descent
    // because SEL is below IND; it starts at once: 1900 + tan(1 deg) * 4 NM = 2324 ft, shown in hundreds (#515)
    it('types a descent over a dashed angle as negative (#515)', async () => {
        const unit = await bootAt(6);
        await unit.panel.show('L', 'NAV 4');
        await cursorToAngle(unit);

        await unit.panel.inner('L', 1);
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.props.memory.navPage.nav4VnavAngle).toBe(-1.0);
        expect(Screen.read().rows('L')[5]).toBe('ANGLE:-1.0°');
        expect(Screen.read().rows('L')[0]).toBe('VNV 2300ft ');
    });

    // 5-7: the climb twin. SEL 15000 from 7500 over 4 NM is a 17 deg climb, dashed. 3.0 typed is a climb that starts at
    // once: 15000 - tan(3 deg) * 4 NM = 13726 ft, shown in hundreds (#515)
    it('types a climb over a dashed angle as positive (5-7, #515)', async () => {
        const unit = await bootAt(6);
        unit.props.memory.navPage.nav4SelectedAltitude = 15000;
        expect((await unit.panel.show('L', 'NAV 4'))[5]).toBe('ANGLE: -.-°');
        await cursorToAngle(unit);

        await unit.panel.inner('L', 3);
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.props.memory.navPage.nav4VnavAngle).toBe(3.0);
        expect(Screen.read().rows('L')[5]).toBe('ANGLE:+3.0°');
        expect(Screen.read().rows('L')[0]).toBe('VNV13700ft ');
    });

    // +0.0 hides -0.015 deg: the typed 2.0 is signed from the altitudes, not from the hidden minus, and not taken as +
    // from the shown +0.0 either: a descent of 100 ft that starts 62.8 - 0.47 NM ahead (#515)
    it('types a descent over an angle that shows +0.0 as negative (#515)', async () => {
        const unit = await bootAt(64.8);
        unit.props.memory.navPage.nav4SelectedAltitude = 7400;
        await unit.panel.show('L', 'NAV 4');
        await cursorToAngle(unit);
        expect(Screen.read().rows('L')[0]).toBe('VNV INACTV ');

        await unit.panel.inner('L', 2);
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.props.memory.navPage.nav4VnavAngle).toBe(-2.0);
        expect(Screen.read().rows('L')[5]).toBe('ANGLE:-2.0°');
        expect(Screen.read().rows('L')[0]).toBe('VNV ARMED  ');
    });

    // 5-8 (figure 5-26): bringing the cursor over ANGLE starts VNAV at the displayed angle; the top line shows the
    // advisory altitude, which at the start is the present altitude
    it('starts VNAV at the displayed angle when the cursor is over ANGLE (5-8)', async () => {
        const unit = await bootAt(64.8);
        await unit.panel.show('L', 'NAV 4');

        await cursorToAngle(unit);

        expect(Screen.read().rows('L')[0]).toBe('VNV 7500ft ');
    });

    // 5-8 step 5 (figures 5-26, 5-27): the cursor on ANGLE starts VNAV at -0.8, the inner knob then enters -1.8, and the
    // top line becomes VNV ARMED: the start lies 62.8 - 29.33 = 33.47 NM ahead, 831 s at 145 kt (#418)
    it('restarts VNAV at an angle entered after the cursor started it (5-8, #418)', async () => {
        const unit = await bootAt(64.8);
        await unit.panel.show('L', 'NAV 4');
        await cursorToAngle(unit);
        expect(Screen.read().rows('L')[0]).toBe('VNV 7500ft ');

        await unit.panel.inner('L', 1);
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('L')[0]).toBe('VNV ARMED  ');
        expect(unit.props.memory.navPage.nav4VnavAngle).toBe(-1.8);
    });

    // Video 6 of #73: an entry on one NAV 4 must show on the NAV 4 of the other side. The AVsoftech KLN 90B trainer
    // (third party, unreliable) syncs both pages at once (the maintainer, 2026-10-24). The cursor lands on the first
    // SEL digit; one inner click makes 01900 into 11900 (#73)
    it('shows a SEL entered on one side on the NAV 4 of the other side (#73)', async () => {
        const unit = await bootAt(64.8);
        await unit.panel.show('L', 'NAV 4');
        await unit.panel.show('R', 'NAV 4');
        await unit.panel.cursor('L');

        await unit.panel.inner('L', 1);
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('L')[3]).toBe('SEL:11900ft');
        expect(Screen.read().rows('R')[3]).toBe('SEL:11900ft');
    });

    // Video 5 of #73: the pilot confirmed the VNAV waypoint again and VNAV went inactive. The maintainer's ruling
    // (2026-10-24): only a different waypoint cancels VNAV; the AVsoftech trainer (unreliable) kept VNAV on ENT and on
    // the same ident typed again. From the first ANGLE digit, three outer steps back reach the waypoint field (#73)
    it('keeps VNAV when the same waypoint is entered again (#73)', async () => {
        const unit = await bootAt(64.8);
        await unit.panel.show('L', 'NAV 4');
        await cursorToAngle(unit);
        expect(Screen.read().rows('L')[0]).toBe('VNV 7500ft ');
        await unit.panel.outer('L', -3);
        expect(unit.panel.focused('L').text).toBe('KDDD ');

        await unit.panel.enterIdent('L', 'KDDD');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.props.vnav.state).toBe(VnavState.Active);
        expect(Screen.read().rows('L')[0]).toMatch(/^VNV [ 0-9]{4}ft/);
        expect(Screen.read().rows('L')[4]).toMatch(/^KDDD/);
    });

    // 5-8 (figure 5-27): with a programmed angle the top line shows VNV ARMED while the descent starts in more than
    // ten minutes: 62.8 - 29.33 = 33.47 NM before the start, 831 s at 145 kt
    it('shows VNV ARMED more than ten minutes before the descent (5-8)', async () => {
        const unit = await bootAt(64.8, {angle: -1.8});
        unit.props.vnav.armVnav();

        expect((await unit.panel.show('L', 'NAV 4'))[0]).toBe('VNV ARMED  ');
    });

    // 5-8: less than ten minutes before the start the top line counts down. 40 NM west of KDDD the target is 38 NM
    // away, the start 38 - 29.33 = 8.67 NM, 215.3 s at 145 kt: 3:35
    it('counts down to the descent less than ten minutes before it (5-8)', async () => {
        const unit = await bootAt(40, {angle: -1.8});
        unit.props.vnav.armVnav();

        expect((await unit.panel.show('L', 'NAV 4'))[0]).toBe('VNV IN 3:35');
    });

    // 5-8: the boundary lies at ten minutes. 56.3 NM west the start is 56.3 - 2 - 29.33 = 24.97 NM ahead, 620 s at 145 kt:
    // still ARMED
    it('shows VNV ARMED just over ten minutes before the descent (5-8)', async () => {
        const unit = await bootAt(56.3, {angle: -1.8});
        unit.props.vnav.armVnav();

        const title = (await unit.panel.show('L', 'NAV 4'))[0];
        expect(unit.props.vnav.timeToVnav).toBeCloseTo(620, -1);
        expect(title).toBe('VNV ARMED  ');
    });

    // 5-8: 54.7 NM west the start is 23.37 NM ahead, 580 s at 145 kt: the countdown, 9:40
    it('counts down just under ten minutes before the descent (5-8)', async () => {
        const unit = await bootAt(54.7, {angle: -1.8});
        unit.props.vnav.armVnav();

        const title = (await unit.panel.show('L', 'NAV 4'))[0];
        expect(unit.props.vnav.timeToVnav).toBeCloseTo(580, -1);
        expect(title).toBe('VNV IN 9:40');
    });

    // 5-8 step 7 (figure 5-28): past the start the top line shows the advisory altitude. 31 NM west the target is 29 NM
    // away: 1900 + tan(1.8 deg) * 29 * 6076.12 = 7437 ft, shown in hundreds
    it('shows the advisory altitude once the descent has started (5-8)', async () => {
        const unit = await bootAt(31, {angle: -1.8});
        unit.props.vnav.armVnav();

        expect((await unit.panel.show('L', 'NAV 4'))[0]).toBe('VNV 7400ft ');
    });

    // 5-8 step 6, B-4: about 90 s before the descent the message prompt flashes and the MSG page holds VNV ALERT.
    // 33.75 NM west the start is 33.75 - 2 - 29.33 = 2.42 NM ahead, 60 s; NAV 1 is on the left, so NAV 4 is not in view.
    it('posts VNV ALERT about 90 s before the descent (5-8, B-4)', async () => {
        const unit = await bootAt(33.75, {angle: -1.8});
        unit.props.vnav.armVnav();
        await vi.advanceTimersByTimeAsync(2000);

        expect(Screen.read().leftName()).not.toBe('NAV 4');
        expect(messages(unit)).toContain('VNV ALERT');
    });

    // The sibling of the alert test: 150 s before the descent (6.04 NM, 37.37 NM west) there is no alert yet
    it('posts no VNV ALERT 150 s before the descent (5-8)', async () => {
        const unit = await bootAt(37.37, {angle: -1.8});
        unit.props.vnav.armVnav();
        await vi.advanceTimersByTimeAsync(2000);

        expect(unit.props.vnav.timeToVnav).toBeGreaterThan(140);
        expect(messages(unit)).not.toContain('VNV ALERT');
    });

    // The threshold is about 90 s (5-8, B-4): 80 s before the descent (34.55 NM west, 3.22 NM ahead) the alert is there,
    // 105 s before it (35.56 NM west, 4.23 NM ahead) it is not
    it('posts VNV ALERT 80 s before the descent (5-8, B-4)', async () => {
        const unit = await bootAt(34.55, {angle: -1.8});
        unit.props.vnav.armVnav();
        await vi.advanceTimersByTimeAsync(2000);

        expect(unit.props.vnav.timeToVnav).toBeCloseTo(80, -1);
        expect(messages(unit)).toContain('VNV ALERT');
    });

    it('posts no VNV ALERT 105 s before the descent (5-8, B-4)', async () => {
        const unit = await bootAt(35.56, {angle: -1.8});
        unit.props.vnav.armVnav();
        await vi.advanceTimersByTimeAsync(2000);

        expect(unit.props.vnav.timeToVnav).toBeCloseTo(105, -1);
        expect(messages(unit)).not.toContain('VNV ALERT');
    });

    // B-4: the message is not shown while NAV 4 is in view. The maintainer's reading (#517): only the moment it falls due
    // counts, so nothing comes either once NAV 4 is left. NAV 4 is shown before the arming, as a pilot arms VNAV on NAV 4
    it('posts no VNV ALERT when NAV 4 is in view as it falls due, also after NAV 4 is left (B-4, #517)', async () => {
        const unit = await bootAt(33.75, {angle: -1.8});
        await unit.panel.show('L', 'NAV 4');
        unit.props.vnav.armVnav();
        await vi.advanceTimersByTimeAsync(2000);

        expect(unit.props.vnav.timeToVnav).toBeLessThan(90);
        expect(messages(unit)).not.toContain('VNV ALERT');

        await unit.panel.show('L', 'NAV 1');
        await vi.advanceTimersByTimeAsync(2000);
        expect(messages(unit)).not.toContain('VNV ALERT');
    });

    // #517: a posted alert stays until it is read, whatever pages are browsed afterwards
    it('keeps VNV ALERT after a visit to NAV 4 (#517)', async () => {
        const unit = await bootAt(33.75, {angle: -1.8});
        unit.props.vnav.armVnav();
        await vi.advanceTimersByTimeAsync(2000);
        expect(messages(unit)).toContain('VNV ALERT');

        await unit.panel.show('L', 'NAV 4');
        await vi.advanceTimersByTimeAsync(2000);
        await unit.panel.show('L', 'NAV 1');
        await vi.advanceTimersByTimeAsync(2000);

        expect(messages(unit).filter(m => m === 'VNV ALERT')).toHaveLength(1);
    });
});

describe('NAV 4 VNAV under the ANGLE cursor (characterization)', () => {
    // The maintainer's ruling on #194: with VNAV active, the cursor staying on ANGLE keeps the path. 31 NM west the path
    // is at 7437 ft (shown 7400); at 7000 ft, 437 ft below it, a new arming would count down instead
    it('keeps the advisory altitude with the aircraft below the path and the cursor on ANGLE (characterization, #194)', async () => {
        const unit = await bootAt(31, {angle: -1.8});
        unit.props.vnav.armVnav();
        expect((await unit.panel.show('L', 'NAV 4'))[0]).toBe('VNV 7400ft ');
        unit.env.sim.set('PRESSURE ALTITUDE', 'feet', 7000);

        await cursorToAngle(unit);
        await vi.advanceTimersByTimeAsync(2000);

        expect(Screen.read().rows('L')[0]).toBe('VNV 7400ft ');
    });
});

// 5-8: VNAV starts when the cursor is brought onto ANGLE, not while it rests there (the maintainer's ruling 2026-10-24,
// after the final review of #73); the KLN 89 started VNAV when the cursor moved onto VS (trainer 2026-10-06)
describe('NAV 4 VNAV and the arrival of the cursor on ANGLE (#73)', () => {
    /** VNAV active at -1.8 with the cursor resting on ANGLE, then the end of the path: 1.9 NM west at 1950 ft */
    async function endOfDescentUnderTheCursor(): Promise<HeadlessUnit> {
        const unit = await bootAt(31, {angle: -1.8});
        unit.props.vnav.armVnav();
        await unit.panel.show('L', 'NAV 4');
        await cursorToAngle(unit);
        expect(Screen.read().rows('L')[0]).toBe('VNV 7400ft '); // Precondition: active
        unit.env.sim.set('PRESSURE ALTITUDE', 'feet', 1950);
        await moveAircraft(unit, west(1.9), {groundspeedKt: 145, trackTrue: 90});
        await vi.advanceTimersByTimeAsync(3000);
        return unit;
    }

    // The reset leaves the angle computed to the active waypoint with offset 00: -0.5 here, where the harness reads IND
    // about 100 ft above SEL; a cursor resting on ANGLE does not start it
    it('stays inactive at the end of the descent with the cursor resting on ANGLE (5-8, #73)', async () => {
        const unit = await endOfDescentUnderTheCursor();

        expect(unit.props.vnav.state).toBe(VnavState.Inactive);
        expect(Screen.read().rows('L')[0]).toBe('VNV INACTV ');
        expect(Screen.read().rows('L')[4]).toBe('KDDD :-00nm');
    });

    it('starts again when the cursor is moved off ANGLE and back onto it (5-8, #73)', async () => {
        const unit = await endOfDescentUnderTheCursor();

        await unit.panel.outer('L', -1);
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.outer('L', 1);
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.props.vnav.state).not.toBe(VnavState.Inactive);
    });
});

// Checked in the KLN 89 trainer, 2026-10-14: VNAV to a waypoint after the active one is cancelled in OBS mode, the
// active waypoint is shown as the VNAV waypoint, no message comes, and LEG does not bring the programming back; VNAV to
// the active waypoint stays. MIDAA lies 50 NM west of KDDD on the leg, so it is the active waypoint 64.8 NM west
describe('VNAV and the switch to OBS (checked in the KLN 89 trainer, 2026-10-14, #338)', () => {
    const MIDAA = intersection('MIDAA', west(50).lat, west(50).lon);

    async function armedTo(target: 'KDDD' | 'MIDAA') {
        const unit = await bootUnit({
            facilities: [KAAA, MIDAA, KDDD], position: west(64.8), altitudeFt: 7500, panelXml: panelXml(NO_OBS),
            storage: savedFlightplan(0, [KAAA, MIDAA, KDDD]),
        });
        await settle(unit);
        await moveAircraft(unit, west(64.8), {groundspeedKt: 145, trackTrue: 90});
        const nav = unit.props.memory.navPage;
        nav.nav4SelectedAltitude = 1900;
        nav.nav4VnavDist = 2;
        nav.nav4VnavAngle = -1.8;
        nav.nav4VnavWpt = target === 'KDDD' ? KDDD : MIDAA;
        unit.props.vnav.armVnav();
        expect(unit.props.vnav.state).not.toBe(VnavState.Inactive); // Precondition: programmed
        return unit;
    }

    it('cancels VNAV to a waypoint after the active one, shows the active waypoint and adds no message', async () => {
        const unit = await armedTo('KDDD');
        const before = messages(unit);

        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(2000);

        expect(unit.props.vnav.state).toBe(VnavState.Inactive);
        const rows = await unit.panel.show('L', 'NAV 4');
        expect(rows[0]).toBe('VNV INACTV ');
        expect(rows[4]).toMatch(/^MIDAA/);
        // The course advisory of LEG mode (ADJ NAV IND CRS TO, PersistentMessages) leaves the list with the switch where it
        // is listed, so the lists may differ by that removal; the cancel itself adds none
        const added = messages(unit).filter(m => !before.includes(m));
        expect(added).toEqual([]);
    });

    it('does not bring the VNAV waypoint back on the switch to LEG', async () => {
        const unit = await armedTo('KDDD');
        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(2000);

        await unit.panel.selectPage('L', 'MOD 1');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(2000);

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_LEG);
        expect(unit.props.vnav.state).toBe(VnavState.Inactive);
        expect((await unit.panel.show('L', 'NAV 4'))[4]).toMatch(/^MIDAA/);
    });

    // KLN 89 trainer 2026-10-24: stepping the VNAV waypoint to another one cancels VNAV at once. With VNAV to KDDD,
    // MIDAA (the active waypoint) is entered on NAV 4 (#73)
    it('cancels VNAV when a different waypoint is entered (KLN 89 trainer, #73)', async () => {
        const unit = await armedTo('KDDD');
        await unit.panel.show('L', 'NAV 4');
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'KDDD');

        await unit.panel.enterIdent('L', 'MIDAA');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.props.memory.navPage.nav4VnavWpt!.icaoStruct.ident).toBe('MIDAA');
        expect(unit.props.vnav.state).toBe(VnavState.Inactive);
    });

    it('keeps VNAV to the active waypoint through the switch to OBS', async () => {
        const unit = await armedTo('MIDAA');

        await unit.panel.obsMode();
        await vi.advanceTimersByTimeAsync(2000);

        expect(unit.props.vnav.state).not.toBe(VnavState.Inactive);
        expect(unit.props.memory.navPage.nav4VnavWpt!.icaoStruct.ident).toBe('MIDAA');
    });
});

describe('NAV 4 VNAV while the navigation is flagged (#514)', () => {
    // Flags the navigation through the receiver: NavCalculator sets the flag at its next 1 Hz tick
    async function flag(unit: HeadlessUnit) {
        const spy = vi.spyOn(unit.props.sensors.in.gps, 'isValid').mockReturnValue(false);
        await vi.advanceTimersByTimeAsync(2000);
        return spy;
    }

    it('shows VNV IN--:-- while armed and flagged, and the countdown again afterwards (#514)', async () => {
        const unit = await bootAt(40, {angle: -1.8});
        unit.props.vnav.armVnav();
        await unit.panel.show('L', 'NAV 4');
        expect(unit.props.vnav.state).toBe(VnavState.Armed);

        const spy = await flag(unit);

        expect(unit.props.memory.navPage.distToActive).toBeNull(); // The precondition: the flag is set
        expect(Screen.read().rows('L')[0]).toBe('VNV IN--:--');
        expect(Screen.read().rows('L')[5]).toBe('ANGLE:-1.8°');

        spy.mockRestore();
        await vi.advanceTimersByTimeAsync(2000);

        expect(Screen.read().rows('L')[0]).toMatch(/^VNV IN [ 0-9]?[0-9]:[0-9]{2}/);
    });

    it('shows VNV -----ft while active and flagged (#514)', async () => {
        const unit = await bootAt(31, {angle: -1.8});
        unit.props.vnav.armVnav();
        await unit.panel.show('L', 'NAV 4');
        expect(unit.props.vnav.state).toBe(VnavState.Active);

        await flag(unit);

        expect(unit.props.memory.navPage.distToActive).toBeNull();
        expect(Screen.read().rows('L')[0]).toBe('VNV -----ft');
    });

    it('shows dashes for a computed ANGLE while flagged (#514)', async () => {
        const unit = await bootAt(64.8);
        await unit.panel.show('L', 'NAV 4');
        expect(Screen.read().rows('L')[5]).toBe('ANGLE:-0.8°'); // The precondition: a computed angle shows

        await flag(unit);

        expect(unit.props.memory.navPage.distToActive).toBeNull();
        expect(Screen.read().rows('L')[5]).toBe('ANGLE: -.-°');
    });
});
