import {describe, expect, it, vi} from 'vitest';
import {FixTypeFlags} from '@microsoft/msfs-sdk';
import {bootUnit, HeadlessUnit, moveAircraft, settle} from '../../../harness/boot';
import {SuperNav1Page} from '../../../../src/pages/left/SuperNav1Page';
import {SuperNav5Page} from '../../../../src/pages/left/SuperNav5Page';
import {airport, intersection, vor} from '@klncore/testing/navdata/builders';
import {approach, Leg, withProcedures} from '@klncore/testing/navdata/procedures';
import {APR_ARM_SWITCH, panelXml} from '../../../harness/panelXml';
import {savedFlightplan} from '../../../harness/storage';
import {Screen} from '../../../harness/render/screen';
import {showSuperNav5, SuperNav5} from '../../../harness/render/superNav5';
import {activeIdent, userWaypoints} from '../../../harness/readers';
import {pointFrom} from '@klncore/testing/flight/geo';
import {MainPage} from '../../../../src/pages/MainPage';
import {AltPage} from '../../../../src/pages/left/AltPage';
import {Nav4RightPage} from '../../../../src/pages/left/Nav4Page';
import {blinkCycle} from '../../../harness/render/blink';
import {collectStatusMessages} from '../../../harness/statusLine';
import {EVT_ENT, EVT_POWER_OFF} from '../../../../src/HEvents';

const kaaa = airport('KAAA', 47.0, 8.0);
const abc = vor('ABC', 47.2, 8.0);
const kbbb = airport('KBBB', 47.4, 8.0);

describe('Direct To page', () => {
    it('flies to the second of two identical waypoints when the cursor is on it (#43)', async () => {
        // 4-10 to 4-11: Direct To a waypoint of FPL 0 resumes the plan from the selected occurrence on
        const unit = await bootUnit({
            facilities: [kaaa, abc, kbbb], position: {lat: 47.1, lon: 8.0}, storage: savedFlightplan(0, [kaaa, abc, kbbb, abc]),
        });
        await settle(unit);
        const aw = unit.props.memory.navPage.activeWaypoint;
        expect(aw.getActiveFplIdx()).toBe(1); // Precondition: the first ABC is active

        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 3); // the second ABC, by count: the first one has the same ident
        await unit.panel.dct();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.errors).toEqual([]);
        expect(aw.getActiveFplIdx()).toBe(3);
        expect(aw.isDctNavigation()).toBe(true);
        expect(activeIdent(unit)).toBe('ABC');
        const screen = Screen.read();
        expect(screen.status().left).toBe('FPL 0'); // 4-11 figure 4-42: the approval turns the cursor off (#82)
        expect(screen.status().right).toBe('NAV 1');
        // The arrow marks the direct-to target; the first ABC (row 2) is no longer it
        expect(screen.rows('L').slice(1, 5).map(r => r.slice(0, 8))).toEqual([
            '  1:KAAA', '  2:ABC ', '  3:KBBB', '› 4:ABC ',
        ]);
    });

    it('stays usable when CLR blanks the DIR page and the cursor is pressed (#12)', async () => {
        // 3-29: CLR on the DIR page clears the entry
        const unit = await bootUnit({
            facilities: [kaaa, abc, kbbb], position: {lat: 47.1, lon: 8.0}, storage: savedFlightplan(0, [kaaa, abc, kbbb]),
        });
        await settle(unit);
        await unit.panel.dct();
        await unit.panel.clr();
        await unit.panel.cursor('L');

        expect(unit.errors).toEqual([]);
        const screen = Screen.read();
        expect(screen.status().left).toBe('DIR');
        expect(screen.rows('L')[0]).toBe('DIRECT TO: ');
    });

    it('shows a blank DIR page when there is nothing to suggest (#49)', async () => {
        // 3-27 rule 5: the boot SUP page shows no waypoint (rule 3) and no waypoint is active (rule 4), so the ident is blank
        const unit = await bootUnit();
        await unit.panel.dct();

        expect(unit.errors).toEqual([]);
        const screen = Screen.read();
        // The cursor is on, so the status line shows CRSR instead of the page name
        expect(screen.status().left).toBe('CRSR');
        expect(screen.rows('L')).toEqual([
            'DIRECT TO: ', '           ', '           ', '           ', '           ', '           ',
        ]);
    });

    it('keeps the DIR page usable when the right page changes during the confirmation (#81)', async () => {
        // 3-27: DCT from FPL 0 with the cursor on a leg suggests that leg and asks for its confirmation on the right
        // KAAA with a name that no abbreviation of the airport name touches (#265)
        const alpha = airport('KAAA', 47.0, 8.0, {name: 'ALPHA'});
        const unit = await bootUnit({
            facilities: [alpha, kbbb], position: {lat: 47.0, lon: 8.0}, storage: savedFlightplan(0, [alpha, kbbb]),
        });
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L'); // on KAAA
        await unit.panel.dct();
        // Precondition: the APT 1 confirmation page for KAAA is on the right
        expect(Screen.read().rows('R')[1]).toBe('ALPHA      ');

        await unit.panel.outer('R', 1); // raw: the knob that changes the right page is the subject (#81)
        await unit.panel.cursor('L');

        expect(unit.errors).toEqual([]);
        const screen = Screen.read();
        expect(screen.status().left).toBe('DIR');
        expect(screen.status().right).toBe('CTR 1');

        await unit.panel.cursor('L');
        expect(unit.errors).toEqual([]);
        const again = Screen.read();
        // The cursor is on again: CRSR in the status line, the ident field highlighted
        expect(again.status().left).toBe('CRSR');
        expect(again.cell(2, 3).attr).toBe('I');
        expect(again.rows('L')[2]).toBe('   KAAA    ');
    });

    // The plan KAAA, ABC, KBBB with the aircraft on the first leg: ABC is active. The boot has no stored last active
    // waypoint, so the right side shows the empty SUP page, as in the reproduction of #119
    async function bootWithAbcActive() {
        const unit = await bootUnit({
            facilities: [kaaa, abc, kbbb], position: {lat: 47.1, lon: 8.0}, storage: savedFlightplan(0, [kaaa, abc, kbbb]),
        });
        await settle(unit);
        expect(activeIdent(unit)).toBe('ABC');
        return unit;
    }

    // 3-27 rule 4: with no rule 1 to 3 candidate, the DIRECT TO page shows the active waypoint. NAV 1 is not a waypoint
    // page, so rule 3 does not apply (#119)
    it('prefills the active waypoint on the DIRECT TO page when NAV 1 is on the right (3-27 rule 4, #119)', async () => {
        const unit = await bootWithAbcActive();
        await unit.panel.selectPage('R', 'NAV 1');

        await unit.panel.dct();

        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('L')[0]).toBe('DIRECT TO: ');
        expect(Screen.read().rows('L')[2]).toBe('   ABC     ');
    });

    // 3-27: the setup of the next test holds, and the DIRECT TO page opens
    it('opens the DIRECT TO page with ABC active and the empty SUP page on the right, as after power-up (the setup of #119)', async () => {
        const unit = await bootWithAbcActive();
        expect(Screen.read().status().right).toBe('SUP');

        await unit.panel.dct();

        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('L')[0]).toBe('DIRECT TO: ');
    });

    // 3-27 rule 4, "checked in the KLN 89 trainer: the active waypoint is prefilled after power-up from a waypoint page
    // and from NAV 1". Rule 3 applies only when a waypoint is shown on the page: the empty SUP page of the boot has none,
    // but the unit once returned its null and never reached rule 4 (#119)
    it('prefills the active waypoint on the DIRECT TO page when the right page is the empty SUP page of the boot (#119)', async () => {
        const unit = await bootWithAbcActive();

        await unit.panel.dct();

        expect(Screen.read().rows('L')[2]).toBe('   ABC     ');
    });

    // The same for every waypoint page that shows no waypoint, not only the SUP page: without the default navdata the
    // world has no NDB and no intersection (the plan holds an airport and a VOR only), so those pages are empty
    it.each(['NDB', 'INT'])('prefills the active waypoint on the DIRECT TO page when the right page is the empty %s page (3-27 rule 4, #119)', async page => {
        const unit = await bootUnit({
            facilities: [kaaa, abc, kbbb], position: {lat: 47.1, lon: 8.0}, storage: savedFlightplan(0, [kaaa, abc, kbbb]),
            defaultNavdata: false,
        });
        await settle(unit);
        expect(activeIdent(unit)).toBe('ABC');
        await unit.panel.selectPage('R', page);
        expect((unit.props.pageManager.getCurrentPage() as MainPage).getRightPage()).toMatchObject({facility: null}); // the precondition: the page shows no waypoint

        await unit.panel.dct();

        expect(Screen.read().rows('L')[2]).toBe('   ABC     ');
    });
});

/** The plan KAAA, ABC, KBBB with the aircraft on the first leg (ABC active) and the left and right pages selected */
async function planOnFirstLeg(left: string, right: string) {
    const unit = await bootUnit({
        facilities: [kaaa, abc, kbbb], position: {lat: 47.1, lon: 8.0}, storage: savedFlightplan(0, [kaaa, abc, kbbb]),
    });
    await settle(unit);
    await unit.panel.selectPage('L', left);
    await unit.panel.selectPage('R', right);
    expect(activeIdent(unit)).toBe('ABC'); // Precondition
    return unit;
}

describe('DIRECT TO page (characterization)', () => {
    it('shows the active waypoint awaiting its confirmation, with its waypoint page on the right (characterization)', async () => {
        const unit = await planOnFirstLeg('NAV 2', 'NAV 1');

        await unit.panel.dct();

        // The longitude row of the right page is left out of the snapshot: it shows a degree below 10 written with a
        // zero (#230)
        const screen = Screen.read();
        expect({
            left: screen.half('L'), leftMask: screen.maskRows('L'), status: screen.status(), right: screen.rows('R').slice(0, 5),
        }).toMatchInlineSnapshot(`
          {
            "left": "DIRECT TO: 
                     
             ABC     
                     
                     
                     ",
            "leftMask": [
              "...........",
              "...........",
              "...IIIII...",
              "...........",
              "...........",
              "...........",
            ],
            "right": [
              "›ABC D     ",
              "ABC        ",
              "          H",
              "114.30  0°E",
              "N 47°12.00'",
            ],
            "status": {
              "left": "CRSR",
              "mode": "enr-leg ent",
              "right": "VOR",
            },
          }
        `);
    });
});

describe('DIRECT TO page (spec)', () => {
    // 3-27, figure 3-87: the Direct To page opens with the cursor over the waypoint identifier; rule 5: with no active
    // waypoint the identifier is blank, so the cursor covers five blank cells
    it('puts the cursor over the blank identifier when there is no active waypoint (3-27)', async () => {
        const unit = await bootUnit();

        await unit.panel.dct();

        expect(unit.panel.focused('L')).toEqual({row: 2, col: 3, text: '     '});
    });

    // 3-27 rule 3 and 3-28 procedure 2 (figures 3-94 to 3-96): with a waypoint page on the right, D-> shows its
    // identifier; that page is already the waypoint page, so one ENT approves it. The right side then shows NAV 1 and the
    // left side returns to the page shown before D->
    it('takes the waypoint page on the right, and one ENT makes it the Direct To waypoint (3-27, 3-28, 3-29)', async () => {
        const unit = await planOnFirstLeg('NAV 2', 'APT 1'); // APT 1 opens on KAAA, the first airport

        await unit.panel.dct();
        expect(Screen.read().rows('L').slice(0, 3)).toEqual(['DIRECT TO: ', '           ', '   KAAA    ']);
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);

        const aw = unit.props.memory.navPage.activeWaypoint;
        expect(activeIdent(unit)).toBe('KAAA');
        expect(aw.isDctNavigation()).toBe(true);
        expect(Screen.read().status().left).toBe('NAV 2');
        expect(Screen.read().status().right).toBe('NAV 1');
    });

    // 3-28 step 7 (and 3-29 step 3): when D-> was pressed with NAV 1 on the left, both sides return to the pages shown
    // before, so the right side keeps its waypoint page instead of NAV 1
    it('returns both sides to their pages when D-> was pressed with NAV 1 on the left (3-28, 3-29)', async () => {
        const unit = await planOnFirstLeg('NAV 1', 'APT 1');

        await unit.panel.dct();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);

        expect(activeIdent(unit)).toBe('KAAA');
        expect(Screen.read().status().left).toBe('NAV 1');
        expect(Screen.read().status().right).toBe('APT 1');
    });

    // 3-29 (3.8.5) and 4-7: D->, CLR, ENT cancels Direct To operation and returns to the active flight plan. The aircraft
    // is on the first leg, so the plan resumes with ABC
    it('cancels a Direct To with D->, CLR, ENT and returns to the flight plan (3-29, 4-7)', async () => {
        const unit = await planOnFirstLeg('NAV 2', 'NAV 1');
        await unit.panel.directTo('KBBB');
        const aw = unit.props.memory.navPage.activeWaypoint;
        expect(aw.isDctNavigation()).toBe(true); // Precondition: Direct To KBBB
        expect(activeIdent(unit)).toBe('KBBB');

        await unit.panel.dct();
        await unit.panel.clr();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);

        expect(aw.isDctNavigation()).toBe(false);
        expect(activeIdent(unit)).toBe('ABC');
        expect(aw.getActiveFplIdx()).toBe(1);
        expect(unit.errors).toEqual([]);
    });
});

// 3-32: Super NAV 1 shows while NAV 1 is on both sides. 3-27: D-> puts the Direct To page on the left, with the active
// waypoint when no waypoint page is on the right (rule 4). 3-28 step 7: when D-> was pressed with NAV 1 on the left,
// the ENT that approves it brings back the pages shown before, here NAV 1 on both sides, which is Super NAV 1 again
describe('DIRECT TO page from Super NAV 1 (3-27, 3-28, 3-32)', () => {
    const superNav1Shown = (unit: HeadlessUnit) => unit.overlay() instanceof SuperNav1Page;

    // What the right side shows while the active waypoint awaits its approval is the characterization above
    it('replaces Super NAV 1 with the DIRECT TO page on the left (3-27, 3-32)', async () => {
        const unit = await planOnFirstLeg('NAV 1', 'NAV 1');
        expect(superNav1Shown(unit)).toBe(true); // Precondition

        await unit.panel.dct();

        expect(superNav1Shown(unit)).toBe(false);
        expect(Screen.read().rows('L').slice(0, 3)).toEqual(['DIRECT TO: ', '           ', '   ABC     ']);
        expect(Screen.read().status().left).toBe('CRSR');
    });

    // Rule 5: without an active waypoint the identifier is blank, and no waypoint page comes up on the right
    it('replaces Super NAV 1 with the blank DIRECT TO page when nothing is active (3-27, 3-32)', async () => {
        const unit = await bootUnit();
        await unit.panel.selectPage('L', 'NAV 1');
        await unit.panel.selectPage('R', 'NAV 1');
        expect(superNav1Shown(unit)).toBe(true); // Precondition

        await unit.panel.dct();

        expect(superNav1Shown(unit)).toBe(false);
        expect(Screen.read().rows('L')[0]).toBe('DIRECT TO: ');
        expect(unit.panel.focused('L')).toEqual({row: 2, col: 3, text: '     '});
    });

    it('returns to Super NAV 1 after the ENT that approves it (3-28, 3-32)', async () => {
        const unit = await planOnFirstLeg('NAV 1', 'NAV 1');
        await unit.panel.dct();

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.props.memory.navPage.activeWaypoint.isDctNavigation()).toBe(true);
        expect(superNav1Shown(unit)).toBe(true);
        expect(Screen.read().status()).toMatchObject({left: 'NAV 1', right: 'NAV 1'});
        expect(Screen.read().row(2).startsWith('DIS ')).toBe(true); // the Super NAV 1 layout (3-32, figure 3-102)
    });
});

// The maintainer in the AVsoftech KLN 90B trainer, 2026-12-31: a Direct To flown from Super NAV 5 stays on Super NAV 5. The KLN 89
// trainer does the same on its NAV 4 (that day). 3-28 brings up NAV 1 on the right unless NAV 1 is on the left, which
// holds for every other pair of pages
describe('DIRECT TO page from Super NAV 5 (3-28, #728)', () => {
    const superNav5Shown = (unit: HeadlessUnit) => unit.overlay() instanceof SuperNav5Page;

    async function onSuperNav5(): Promise<HeadlessUnit> {
        const unit = await planOnFirstLeg('NAV 2', 'NAV 1');
        await showSuperNav5(unit);
        expect(superNav5Shown(unit)).toBe(true); // Precondition
        await unit.panel.dct();
        expect(superNav5Shown(unit)).toBe(false); // Precondition: the Direct To page took its place
        return unit;
    }

    it('returns to Super NAV 5 after the ENT that approves the active waypoint', async () => {
        const unit = await onSuperNav5();

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.props.memory.navPage.activeWaypoint.isDctNavigation()).toBe(true);
        expect(superNav5Shown(unit)).toBe(true);
        expect(SuperNav5.read().right).toBe(null); // The menu was closed and stays closed
        expect(unit.errors).toEqual([]);
    });

    it('returns to Super NAV 5 after a typed ident and its approval', async () => {
        const unit = await onSuperNav5();
        await unit.panel.enterIdent('L', 'KBBB');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        expect(superNav5Shown(unit)).toBe(false); // Precondition: the approval waits

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);

        expect(activeIdent(unit)).toBe('KBBB');
        expect(superNav5Shown(unit)).toBe(true);
        expect(unit.errors).toEqual([]);
    });

    // The maintainer in the AVsoftech KLN 90B trainer, 2026-12-31: the menu stays open over a Direct To, as on the KLN 89
    // trainer's NAV 4 (that day), whose cursor also stays on its field under D->, CLR and under ALT
    describe('with its menu open', () => {
        /** Super NAV 5 with the menu open and its cursor on APT, the third field; layers off */
        async function menuOnApt(): Promise<HeadlessUnit> {
            const unit = await planOnFirstLeg('NAV 2', 'NAV 1');
            await showSuperNav5(unit);
            await unit.panel.cursor('R');
            await unit.panel.outer('R', 2);
            await vi.advanceTimersByTimeAsync(250);
            expect(menu()).toEqual({open: true, focused: 'ŸAPT:OFF'}); // Precondition
            return unit;
        }

        /** Whether the menu shows, and the row its cursor is on */
        function menu(): { open: boolean, focused: string | null } {
            const rows = SuperNav5.read().right;
            const focused = document.querySelector('.super-nav5-right-controls .inverted');
            const row = {'ÜVOR:': 0, 'ÝNDB:': 1, 'ŸAPT:': 2}[(focused?.previousSibling?.textContent ?? '').trim()];
            return {open: rows !== null, focused: rows === null || row === undefined ? null : rows[row].trim()};
        }

        it('comes back with the menu open and the cursor on its field after the active waypoint', async () => {
            const unit = await menuOnApt();
            await unit.panel.dct();
            await unit.panel.ent();
            await vi.advanceTimersByTimeAsync(1000);

            expect(menu()).toEqual({open: true, focused: 'ŸAPT:OFF'});
            await unit.panel.inner('R', 1);
            await vi.advanceTimersByTimeAsync(250);
            expect(menu()).toEqual({open: true, focused: 'ŸAPT: ON'}); // The knob still turns the field
            expect(unit.errors).toEqual([]);
        });

        it('comes back with the menu open after a typed ident and its approval', async () => {
            const unit = await menuOnApt();
            await unit.panel.dct();
            await unit.panel.enterIdent('L', 'KBBB');
            await unit.panel.ent();
            await vi.advanceTimersByTimeAsync(1000);
            await unit.panel.ent();
            await vi.advanceTimersByTimeAsync(1000);

            expect(activeIdent(unit)).toBe('KBBB');
            expect(menu()).toEqual({open: true, focused: 'ŸAPT:OFF'});
        });

        it('comes back with the menu open when CLR closes the DIRECT TO page', async () => {
            const unit = await menuOnApt();
            await unit.panel.dct();
            await unit.panel.clr();
            await unit.panel.clr();
            await vi.advanceTimersByTimeAsync(250);

            expect(superNav5Shown(unit)).toBe(true);
            expect(menu()).toEqual({open: true, focused: 'ŸAPT:OFF'});
        });

        it('comes back with the menu open after the ALT page', async () => {
            const unit = await menuOnApt();
            await unit.panel.alt();
            expect(superNav5Shown(unit)).toBe(false); // Precondition
            await unit.panel.alt();
            await vi.advanceTimersByTimeAsync(250);

            expect(superNav5Shown(unit)).toBe(true);
            expect(menu()).toEqual({open: true, focused: 'ŸAPT:OFF'});
        });

        // #394: pulling the knob closes the menu, on the page beneath too
        it('comes back with the scan window when the right knob is pulled on the DIRECT TO page', async () => {
            const unit = await menuOnApt();
            await unit.panel.dct();
            await unit.panel.scan();
            await unit.panel.ent();
            await vi.advanceTimersByTimeAsync(1000);

            expect(superNav5Shown(unit)).toBe(true);
            expect(menu().open).toBe(false);
            expect(SuperNav5.read().directTo?.trim()).toBe('ABC');
        });

        // The KLN 89 trainer, 2027-01-01, four runs on its NAV 4: only the position of the knob when the map shows again counts
        it('comes back with the menu open when the right knob is pulled and pushed in again on the DIRECT TO page', async () => {
            const unit = await menuOnApt();
            await unit.panel.dct();
            await unit.panel.scan();
            await unit.panel.scan();
            await unit.panel.ent();
            await vi.advanceTimersByTimeAsync(1000);

            expect(menu()).toEqual({open: true, focused: 'ŸAPT:OFF'});
        });

        it('is as new, its menu closed, once the left side has left NAV 5', async () => {
            const unit = await menuOnApt();
            await unit.panel.inner('L', -1);
            await vi.advanceTimersByTimeAsync(250);
            expect(Screen.read().status()).toMatchObject({left: 'NAV 4', right: 'NAV 5'}); // Precondition
            await unit.panel.inner('L', 1);
            await vi.advanceTimersByTimeAsync(1000);

            expect(superNav5Shown(unit)).toBe(true);
            expect(menu().open).toBe(false);
        });

        it('is as new, its menu closed, once a side has left NAV 5 beneath the DIRECT TO page', async () => {
            const unit = await menuOnApt();
            await unit.panel.dct();
            await unit.panel.clr(); // The waypoint to approve goes, and the right knob turns the page beneath
            await unit.panel.inner('R', -1);
            await unit.panel.clr();
            await vi.advanceTimersByTimeAsync(1000);
            expect(Screen.read().status()).toMatchObject({left: 'NAV 5', right: 'NAV 4'}); // Precondition
            await showSuperNav5(unit);

            expect(menu().open).toBe(false);
        });
    });

    it('brings up NAV 1 on the right with NAV 5 on the left only (3-28)', async () => {
        const unit = await planOnFirstLeg('NAV 5', 'NAV 2');
        await unit.panel.dct();

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().status()).toMatchObject({left: 'NAV 5', right: 'NAV 1'});
        expect(unit.errors).toEqual([]);
    });

    it('brings up NAV 1 on the right with NAV 5 on the right only (3-28)', async () => {
        const unit = await planOnFirstLeg('NAV 2', 'NAV 5');
        await unit.panel.dct();

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().status()).toMatchObject({left: 'NAV 2', right: 'NAV 1'});
        expect(unit.errors).toEqual([]);
    });
});

// 3-27 rule 4: with the Missed Approach Point active and the aircraft on its FROM side, D-> offers the first waypoint
// of the missed approach. RNAV 18 to KPRC with the MAP MAPAA on the airport and the missed approach to MAHAA 5 NM east
// (the world of the MAP tests in NavCalculator.test.ts; approachWorld() has no missed approach)
describe('DIRECT TO page at the missed approach point (3-27)', () => {
    /**
     * The aircraft 0.3 NM from MAPAA at `bearingFromMap` (180: past it, on its FROM side; 0: before it, TO side). With
     * `mahaaEnRoute`, FPL 0 holds MAHAA as an en-route waypoint in front of ENRAA too
     */
    async function nearTheMap(bearingFromMap: number, mahaaEnRoute = false) {
        const kprc = airport('KPRC', 47.0, 8.0);
        const mapaa = intersection('MAPAA', 47.0, 8.0);
        const fafPos = pointFrom(mapaa, 0, 5);
        const fafaa = intersection('FAFAA', fafPos.lat, fafPos.lon);
        const mahPos = pointFrom(mapaa, 90, 5);
        const mahaa = intersection('MAHAA', mahPos.lat, mahPos.lon);
        const enrPos = pointFrom(fafPos, 0, 20);
        const enraa = intersection('ENRAA', enrPos.lat, enrPos.lon);
        const apt = withProcedures(kprc, {
            approaches: [approach({
                type: ApproachType.APPROACH_TYPE_RNAV, runway: '18',
                transitions: [{name: 'FAFAA', legs: [Leg.IF(fafaa, FixTypeFlags.IAF)]}],
                final: [Leg.IF(fafaa, FixTypeFlags.FAF), Leg.TF(mapaa, FixTypeFlags.MAP)],
                missed: [Leg.TF(mahaa, FixTypeFlags.MAHP)],
            })],
        });
        const unit = await bootUnit({
            facilities: [apt, enraa, fafaa, mapaa, mahaa], position: pointFrom(mapaa, 0, 2),
            panelXml: panelXml(APR_ARM_SWITCH),
            storage: {...savedFlightplan(0, mahaaEnRoute ? [mahaa, enraa, apt] : [enraa, apt]), turnAnticipation: false},
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        await moveAircraft(unit, pointFrom(mapaa, bearingFromMap, 0.3), {groundspeedKt: 120, trackTrue: 180});
        await unit.panel.selectPage('R', 'NAV 1'); // Not a waypoint page, so rule 3 does not apply
        return unit;
    }

    const pastTheMap = () => nearTheMap(180);
    const beforeTheMap = () => nearTheMap(0);

    it('MAPAA active and the aircraft on its FROM side (3-27)', async () => {
        const unit = await pastTheMap();

        expect(activeIdent(unit)).toBe('MAPAA');
        expect(unit.props.memory.navPage.toFrom).toBe(false); // FROM
    });

    it('offers the first waypoint of the missed approach (3-27)', async () => {
        const unit = await pastTheMap();

        await unit.panel.dct();

        expect(Screen.read().rows('L')[2]).toBe('   MAHAA   ');
    });

    // 3-27 rule 4: the missed approach is offered only after the MAP; before it, the MAP itself is the suggestion
    it('offers MAPAA itself while the aircraft is on its TO side (3-27)', async () => {
        const unit = await beforeTheMap();
        expect(activeIdent(unit)).toBe('MAPAA'); // Precondition
        expect(unit.props.memory.navPage.toFrom).toBe(true); // TO

        await unit.panel.dct();

        expect(Screen.read().rows('L')[2]).toBe('   MAPAA   ');
    });

    // 3-27 rule 2 holds only while the scan window shows; with the knob pushed in rule 4 applies. The KLN 89 trainer does the
    // same on its NAV 4 (2026-12-31, #653, which the KLN 90B did not have)
    it('offers the first waypoint of the missed approach from Super NAV 5 with the scan knob pushed in (3-27, #653)', async () => {
        const unit = await pastTheMap();
        await showSuperNav5(unit);
        expect(SuperNav5.read().directTo).toBe(null); // Precondition: no scan window

        await unit.panel.dct();

        expect(Screen.read().rows('L')[2]).toBe('   MAHAA   ');
    });

    it('offers the waypoint of the scan window from Super NAV 5, MAPAA itself (3-27 rule 2, #653)', async () => {
        const unit = await pastTheMap();
        await showSuperNav5(unit);
        await unit.panel.scan();
        await vi.advanceTimersByTimeAsync(250); // The next display tick shows the window
        expect(SuperNav5.read().directTo?.substring(0, 5)).toBe('MAPAA'); // Precondition

        await unit.panel.dct();

        expect(Screen.read().rows('L')[2]).toBe('   MAPAA   ');
    });

    // #493: the missed approach holding fix also an earlier waypoint of FPL 0 (here an en-route MAHAA in front of the
    // approach). The default after the MAP is the leg after the MAP, so its copy is the one activated, not the first
    // MAHAA; by the rule of the KLN 89 trainer check of 2026-11-27 (the copy by its place in FPL 0), the MAP itself not
    // trainer-checked
    it('activates the missed approach copy of a fix that FPL 0 also holds earlier (#493)', async () => {
        const unit = await nearTheMap(180, true);
        const aw = unit.props.memory.navPage.activeWaypoint;
        expect(activeIdent(unit)).toBe('MAPAA'); // Precondition
        const mapIdx = aw.getActiveFplIdx();
        expect(unit.props.memory.fplPage.flightplans[0].getLegs()[0].wpt.icaoStruct.ident).toBe('MAHAA'); // Precondition

        await unit.panel.dct();
        await unit.panel.ent();

        expect(unit.errors).toEqual([]);
        expect(activeIdent(unit)).toBe('MAHAA');
        expect(aw.getActiveFplIdx()).toBe(mapIdx + 1);
    });
});

// The KLN 89 trainer (2026-10-07, 2026-10-15): an identifier that is not in the database, entered with D->, offers the
// creation of a user waypoint on the right page, and the ident stays in the D-> field. That the creation page is the SUP
// page in its creation state (CreateWaypointMessage) is the maintainer's ruling on #262, held as characterization
describe('DIRECT TO page with an unknown identifier', () => {
    /** D->, the identifier QQQQ typed (no facility of that name exists in the world) and ENT */
    async function unknownIdentEntered() {
        const unit = await planOnFirstLeg('NAV 2', 'NAV 1');
        await unit.panel.dct();
        await unit.panel.enterIdent('L', 'QQQQ');
        return unit;
    }

    // 3-28 procedure 1: an identifier typed with the knobs shows in the identifier field of the DIRECT TO page (3-27)
    it('shows the typed unknown ident on the DIRECT TO page (3-27, 3-28)', async () => {
        const unit = await unknownIdentEntered();

        expect(Screen.read().rows('L').slice(0, 3)).toEqual(['DIRECT TO: ', '           ', '   QQQQ    ']);
        expect(Screen.read().status().right).toBe('NAV 1');
    });

    // The KLN 89 trainer: ENT offers the creation on the right page instead of answering NO SUCH WPT (2026-10-07), and
    // the D-> field keeps the typed ident (2026-10-15)
    it('offers to create a user waypoint for an unknown ident (checked in the KLN 89 trainer, 2026-10-07 and 2026-10-15, #262)', async () => {
        const unit = await unknownIdentEntered();
        const messages = collectStatusMessages(unit);
        const nav1 = Screen.read().rows('R');

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        expect(messages).not.toContain('NO SUCH WPT');
        expect(Screen.read().rows('R')).not.toEqual(nav1); // the right page is replaced
        expect(Screen.read().rows('L')[2]).toBe('   QQQQ    ');
    });

    // The maintainer's ruling on #262: the creation page on D-> is the SUP page in its creation state, as on the flight
    // plan pages
    it('shows the creation rows of the SUP page on the right (characterization, #262)', async () => {
        const unit = await unknownIdentEntered();

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        expect(Screen.read().rows('R')).toEqual([
            ' QQQQ      ', '           ', 'CREATE NEW ', 'WPT AT:    ', 'USER POS?  ', 'PRES POS?  ',
        ]);
    });

    // The KLN 89 trainer (2026-10-15): PRES POS? ENT creates the waypoint and shows its page for approval, the Direct
    // To is not executed yet; the next ENT executes it
    it('executes the Direct To to the created waypoint after its approval (checked in the KLN 89 trainer, 2026-10-15, #262)', async () => {
        const unit = await unknownIdentEntered();
        await unit.panel.ent();
        await unit.panel.cursorTo('R', 'PRES POS?');

        await unit.panel.ent(); // creates QQQQ; its page waits for approval
        await vi.advanceTimersByTimeAsync(1000);
        expect(userWaypoints(unit).map(w => w.icaoStruct.ident)).toContain('QQQQ');
        expect(activeIdent(unit)).toBe('ABC'); // not executed yet

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);

        expect(activeIdent(unit)).toBe('QQQQ');
        expect(unit.props.memory.navPage.activeWaypoint.isDctNavigation()).toBe(true);
    });

    // The KLN 89 trainer (2026-10-15): CLR on the creation choices creates nothing, keeps the active waypoint and shows
    // the DIRECT TO page with a blank ident field
    it('creates nothing and shows a blank field after CLR on the creation page (checked in the KLN 89 trainer, 2026-10-15, #262)', async () => {
        const unit = await unknownIdentEntered();
        await unit.panel.ent();

        await unit.panel.clr();
        await vi.advanceTimersByTimeAsync(1000);

        expect(userWaypoints(unit).map(w => w.icaoStruct.ident)).not.toContain('QQQQ');
        expect(activeIdent(unit)).toBe('ABC');
        expect(Screen.read().rows('L').slice(0, 3)).toEqual(['DIRECT TO: ', '           ', '           ']);
    });

    // CLR on the creation page ends the entry: the cursor stays on the blank field, and unlike CLR on a typed ident,
    // no blank waits for ENT, so the field does not flash
    it('keeps the cursor on the blank field with no approval waiting after CLR on the creation page (characterization, #262)', async () => {
        const unit = await unknownIdentEntered();
        await unit.panel.ent();

        await unit.panel.clr();

        expect(unit.panel.focused('L')).toEqual({row: 2, col: 3, text: '     '});
        const masks = await blinkCycle(() => Screen.read().maskRows('L')[2].slice(3, 8));
        expect(masks).toEqual(['IIIII', 'IIIII', 'IIIII', 'IIIII']);
    });
});

// #452: WaypointEditor.enter awaits the ident search, and a power-off meanwhile replaces the main page. The step after
// the search pushes the waypoint page on the right (a unique ident) or the DUPLICATE WAYPOINT page on the left (a
// duplicate ident), which threw on the page that replaced the main page. The entry is now lost with the power-off. Each
// test has a control that runs the same entry without the power-off, so a broken setup fails there and not invisibly
describe('DIRECT TO page turned off right after ENT on a typed ident (#452)', () => {
    const POSITION = {lat: 47.0, lon: 8.0};
    const unq = intersection('UNQ', 47.2, 8.1);
    const abdNear = intersection('ABD', 47.3, 8.1);
    const abdFar = intersection('ABD', 48.0, 7.0, {region: 'LF'});

    /** D-> and the ident typed with the knobs; the ENT is the test's */
    async function typed(ident: string, facilities: ReturnType<typeof intersection>[]): Promise<HeadlessUnit> {
        const unit = await bootUnit({facilities, position: POSITION});
        await settle(unit);
        await unit.panel.dct();
        await unit.panel.enterIdent('L', ident);
        expect(Screen.read().rows('L')[2]).toBe(`   ${ident}     `); // Precondition: the typed ident
        return unit;
    }

    it('shows the waypoint page of a unique ident after ENT (control of #452)', async () => {
        const unit = await typed('UNQ', [unq]);

        unit.send(EVT_ENT);
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().status().right).toBe('INT');
        expect(Screen.read().rows('R')[0].trim()).toBe('UNQ');
        expect(unit.errors).toEqual([]);
    });

    it('shows no error when the unit is turned off right after ENT on a unique ident (#452)', async () => {
        const unit = await typed('UNQ', [unq]);

        unit.send(EVT_ENT);
        unit.send(EVT_POWER_OFF);
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.errors).toEqual([]);
    });

    it('shows the DUPLICATE WAYPOINT page of a duplicate ident after ENT (control of #452)', async () => {
        const unit = await typed('ABD', [abdNear, abdFar]);

        unit.send(EVT_ENT);
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('L')[0]).toBe(' ABD      2');
        expect(unit.errors).toEqual([]);
    });

    it('shows no error when the unit is turned off right after ENT on a duplicate ident (#452)', async () => {
        const unit = await typed('ABD', [abdNear, abdFar]);

        unit.send(EVT_ENT);
        unit.send(EVT_POWER_OFF);
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.errors).toEqual([]);
    });
});

// #493: D-> to a waypoint that FPL 0 holds twice activates the copy of the default by its place in FPL 0 (checked in the
// KLN 89 trainer, 2026-11-27: a plain D->, ENT keeps the active copy; a D-> from an ACT page activates the copy with the
// number that page shows). A waypoint typed over the default takes the first copy
describe('DIRECT TO page with a waypoint twice in FPL 0 (#493)', () => {
    const xyz = vor('XYZ', 47.3, 8.4);

    /** FPL 0 KAAA, ABC, KBBB, ABC with the aircraft on the first leg, then a D-> to copy `idx` of ABC from the FPL 0 cursor */
    async function abcCopyActive(idx: 1 | 3) {
        const unit = await bootUnit({
            facilities: [kaaa, abc, kbbb, xyz], position: {lat: 47.1, lon: 8.0}, storage: savedFlightplan(0, [kaaa, abc, kbbb, abc]),
        });
        await settle(unit);
        const aw = unit.props.memory.navPage.activeWaypoint;
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', idx);
        await unit.panel.dct();
        await unit.panel.ent();
        expect(aw.getActiveFplIdx()).toBe(idx); // Precondition
        await unit.panel.selectPage('L', 'NAV 2');
        await unit.panel.selectPage('R', 'NAV 1');
        return {unit, aw};
    }

    async function directToDefault(unit: HeadlessUnit) {
        await unit.panel.dct();
        expect(Screen.read().rows('L')[2]).toBe('   ABC     '); // Precondition: the default
        await unit.panel.ent();
    }

    it('recentering on the active second copy keeps it active (#493)', async () => {
        const {unit, aw} = await abcCopyActive(3);

        await directToDefault(unit);

        expect(unit.errors).toEqual([]);
        expect(aw.getActiveFplIdx()).toBe(3);
        expect(aw.isDctNavigation()).toBe(true);
    });

    it('a D-> from the ACT page scanned to the first copy activates the first copy (#493)', async () => {
        const {unit, aw} = await abcCopyActive(3);
        await unit.panel.selectPage('R', 'ACT');
        await unit.panel.scan();
        await unit.panel.inner('R', -2);
        await vi.advanceTimersByTimeAsync(1000);
        expect(Screen.read().rows('R')[0].slice(0, 7)).toBe('  2 ABC'); // Precondition

        await directToDefault(unit);

        expect(aw.getActiveFplIdx()).toBe(1);
    });

    it('a D-> from the ACT page scanned to the second copy activates the second copy (#493)', async () => {
        const {unit, aw} = await abcCopyActive(1);
        await unit.panel.selectPage('R', 'ACT');
        await unit.panel.scan();
        await unit.panel.inner('R', 2);
        await vi.advanceTimersByTimeAsync(1000);
        expect(Screen.read().rows('R')[0].slice(0, 7)).toBe('  4 ABC'); // Precondition

        await directToDefault(unit);

        expect(aw.getActiveFplIdx()).toBe(3);
    });

    // 3-27: the FPL 0 cursor (rule 1) comes before the waypoint page on the right (rule 3), also when the ACT page there
    // shows the other copy of the same waypoint
    it('the FPL 0 cursor on one copy wins over the ACT page showing the other (#493)', async () => {
        const {unit, aw} = await abcCopyActive(1);
        await unit.panel.selectPage('R', 'ACT');
        expect(Screen.read().rows('R')[0].slice(0, 7)).toBe('› 2 ABC'); // Precondition: the ACT page of the first copy
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 3); // The second ABC

        await directToDefault(unit);

        expect(unit.errors).toEqual([]);
        expect(aw.getActiveFplIdx()).toBe(3);
    });

    it('a waypoint typed over another default takes the first copy (#493)', async () => {
        const {unit, aw} = await abcCopyActive(3);
        await unit.panel.selectPage('R', 'APT 1');

        await unit.panel.dct();
        await unit.panel.enterIdent('L', 'ABC');
        await unit.panel.ent();
        await unit.panel.ent();

        expect(unit.errors).toEqual([]);
        expect(aw.getActiveFplIdx()).toBe(1);
    });

    /** FPL 0 KAAA, ABC, KBBB with the aircraft on the last leg, so KBBB (index 2) is active */
    async function kbbbLastActive() {
        const unit = await bootUnit({
            facilities: [kaaa, abc, kbbb], position: {lat: 47.3, lon: 8.0}, storage: savedFlightplan(0, [kaaa, abc, kbbb]),
        });
        await settle(unit);
        const aw = unit.props.memory.navPage.activeWaypoint;
        expect(aw.getActiveFplIdx()).toBe(2); // Precondition
        return {unit, aw};
    }

    // The ACT page of the last waypoint keeps its index when a leg in front of it is deleted, so the index no longer
    // names a leg of FPL 0; the D-> must not take it (the final review of #493)
    it('a D-> from an ACT page whose index FPL 0 no longer has goes to the waypoint shown (#493)', async () => {
        const {unit, aw} = await kbbbLastActive();
        await unit.panel.selectPage('L', 'NAV 2');
        await unit.panel.selectPage('R', 'ACT');
        unit.props.memory.fplPage.flightplans[0].deleteLeg(0);
        await vi.advanceTimersByTimeAsync(1000);

        await unit.panel.dct();
        await unit.panel.ent();

        expect(unit.errors).toEqual([]);
        expect(activeIdent(unit)).toBe('KBBB');
        expect(aw.getActiveFplIdx()).toBe(1);
    });

    // FPL 0 can change while the DIRECT TO page is open (an EFB route sync), so the index of the default can be gone at
    // ENT (the final review of #493)
    it('ENT on the default after FPL 0 lost the index of the default goes to the waypoint (#493)', async () => {
        const {unit, aw} = await kbbbLastActive();
        await unit.panel.selectPage('R', 'NAV 1');
        await unit.panel.dct();
        expect(Screen.read().rows('L')[2]).toBe('   KBBB    '); // Precondition: the default
        unit.props.memory.fplPage.flightplans[0].deleteLeg(0);

        await unit.panel.ent();

        expect(unit.errors).toEqual([]);
        expect(activeIdent(unit)).toBe('KBBB');
        expect(aw.getActiveFplIdx()).toBe(1);
    });

    it('the ACT page of a Direct To outside the plan gives the waypoint outside the plan (#493)', async () => {
        const {unit, aw} = await abcCopyActive(3);
        await unit.panel.selectPage('R', 'APT 1');
        await unit.panel.dct();
        await unit.panel.enterIdent('L', 'XYZ');
        await unit.panel.ent();
        await unit.panel.ent();
        expect(activeIdent(unit)).toBe('XYZ'); // Precondition
        await unit.panel.selectPage('L', 'NAV 2');
        await unit.panel.selectPage('R', 'ACT');

        await unit.panel.dct();
        await unit.panel.ent();

        expect(unit.errors).toEqual([]);
        expect(activeIdent(unit)).toBe('XYZ');
        expect(aw.getActiveFplIdx()).toBe(-1);
    });
});

// The KLN 89 trainer (the maintainer, 2026-12-16): CLR on a default or an entry blanks the field, CLR on the blank field
// closes the page, and CLR does nothing while the cursor is off
describe('CLR on the DIRECT TO page (checked in the KLN 89 trainer, 2026-12-16, #607)', () => {
    const BLANK_PAGE = ['DIRECT TO: ', '           ', '           '];
    const top = () => Screen.read().rows('L').slice(0, 3);

    /** The plan KAAA, ABC, KBBB with the aircraft on the first leg and the given pages shown: ABC is active */
    async function onFirstLeg(left: string, right: string): Promise<HeadlessUnit> {
        const unit = await bootUnit({
            facilities: [kaaa, abc, kbbb], position: {lat: 47.1, lon: 8.0}, storage: savedFlightplan(0, [kaaa, abc, kbbb]),
        });
        await settle(unit);
        await unit.panel.selectPage('R', right);
        await unit.panel.selectPage('L', left);
        return unit;
    }

    it('blanks the default with the first CLR and closes the page with the second', async () => {
        const unit = await onFirstLeg('NAV 2', 'NAV 1');
        await unit.panel.dct();
        expect(top()[2]).toBe('   ABC     '); // Precondition: the default

        await unit.panel.clr();
        expect(top()).toEqual(BLANK_PAGE);

        await unit.panel.clr();
        expect(Screen.read().status()).toMatchObject({left: 'NAV 2', right: 'NAV 1'});
        expect(unit.errors).toEqual([]);
    });

    it('closes the page with one CLR when there is no default', async () => {
        const unit = await bootUnit();
        await unit.panel.dct();
        expect(top()).toEqual(BLANK_PAGE); // Precondition

        await unit.panel.clr();

        expect(Screen.read().status().left).toBe('NAV 2');
        expect(unit.errors).toEqual([]);
    });

    it('keeps an active Direct To when CLR closes the page, unlike ENT on the blank field (3-29)', async () => {
        const unit = await onFirstLeg('NAV 2', 'NAV 1');
        await unit.panel.directTo('KBBB');

        await unit.panel.dct();
        await unit.panel.clr();
        await unit.panel.clr();
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().status().left).toBe('NAV 2');
        expect(activeIdent(unit)).toBe('KBBB');
        expect(unit.props.memory.navPage.activeWaypoint.isDctNavigation()).toBe(true);
    });

    it('blanks an identifier that is being typed first', async () => {
        const unit = await bootUnit();
        await unit.panel.dct();
        await unit.panel.enterIdent('L', 'KBBB');
        expect(top()[2]).toBe('   KBBB    '); // Precondition

        await unit.panel.clr();
        expect(top()).toEqual(BLANK_PAGE);

        await unit.panel.clr();
        expect(Screen.read().status().left).toBe('NAV 2');
    });

    it('does nothing while the cursor is off', async () => {
        const unit = await onFirstLeg('NAV 2', 'NAV 1');
        await unit.panel.dct();
        await unit.panel.cursor('L');
        const before = Screen.read().rows('L');

        await unit.panel.clr();
        await unit.panel.clr();

        expect(Screen.read().status().left).toBe('DIR');
        expect(Screen.read().rows('L')).toEqual(before);
    });

    it('blanks the waypoint that shows again after the cursor was off and on before it closes the page', async () => {
        const unit = await onFirstLeg('NAV 2', 'NAV 1');
        await unit.panel.dct();
        await unit.panel.cursor('L');
        await unit.panel.cursor('L');
        expect(top()[2]).toBe('   ABC     '); // Precondition

        await unit.panel.clr();
        expect(top()).toEqual(BLANK_PAGE);

        await unit.panel.clr();
        expect(Screen.read().status().left).toBe('NAV 2');
    });

    it('does not close a blank page while the cursor is off', async () => {
        const unit = await bootUnit();
        await unit.panel.dct();
        await unit.panel.cursor('L');

        await unit.panel.clr();
        expect(Screen.read().status().left).toBe('DIR');

        await unit.panel.cursor('L');
        await unit.panel.clr();
        expect(Screen.read().status().left).toBe('NAV 2');
    });

    // The KLN 89 trainer, 2026-12-07: the page beneath shows as it was, its cursor on the same field
    it('brings FPL 0 back with its cursor on the same waypoint', async () => {
        const unit = await onFirstLeg('FPL 0', 'NAV 1');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 2);
        const before = unit.panel.focused('L');
        expect(before.text).toContain('KBBB'); // Precondition

        await unit.panel.dct();
        await unit.panel.clr();
        await unit.panel.clr();

        expect(unit.panel.focused('L')).toEqual(before);
        expect(Screen.read().status().right).toBe('NAV 1');
        expect(unit.errors).toEqual([]);
    });

    // As ENT on the blank field does: nothing that was open beneath the page waits for the next ENT (#483)
    it('drops an insert that was being typed on FPL 0 and keeps the cursor there', async () => {
        const unit = await onFirstLeg('FPL 0', 'NAV 1');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 3); // the blank position behind KBBB
        const before = unit.panel.focused('L');
        const plan = () => Screen.read().rows('L').map(r => r.slice(2)); // without the arrow, which a later tick draws
        const rows = plan();
        await unit.panel.enterIdent('L', 'ABC');
        expect(plan()).not.toEqual(rows); // Precondition: the open entry

        await unit.panel.dct();
        await unit.panel.clr();
        await unit.panel.clr();

        expect(plan()).toEqual(rows);
        expect(unit.panel.focused('L')).toEqual(before);
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        expect(unit.props.memory.fplPage.flightplans[0].getLegs().map(l => l.wpt.icaoStruct.ident)).toEqual(['KAAA', 'ABC', 'KBBB']);
        expect(unit.errors).toEqual([]);
    });

    // The KLN 89 trainer, 2026-12-28, for D->; MOVE ? stays (#746, FlightplanList.test.ts)
    it('drops the DEL question of FPL 0 and keeps the cursor there', async () => {
        const unit = await onFirstLeg('FPL 0', 'NAV 1');
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'KBBB');
        const before = unit.panel.focused('L');
        await unit.panel.clr();
        expect(unit.panel.focused('L').text).toBe('DEL KBBB  ?'); // Precondition

        await unit.panel.dct();
        await unit.panel.clr();
        await unit.panel.clr();

        expect(unit.panel.focused('L')).toEqual(before);
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        expect(unit.props.memory.fplPage.flightplans[0].getLegs().map(l => l.wpt.icaoStruct.ident)).toEqual(['KAAA', 'ABC', 'KBBB']);
        expect(unit.errors).toEqual([]);
    });

    it('brings Super NAV 1 back', async () => {
        const unit = await onFirstLeg('NAV 1', 'NAV 1');
        expect(unit.overlay()).toBeInstanceOf(SuperNav1Page); // Precondition
        await unit.panel.dct();
        await unit.panel.clr();
        expect(unit.overlay()).toBeNull();

        await unit.panel.clr();

        expect(unit.overlay()).toBeInstanceOf(SuperNav1Page);
    });

    // The KLN 89 trainer, 2026-10-09 (T6)
    it('returns to the altitude page that D-> was pressed on', async () => {
        const unit = await bootUnit();
        await unit.panel.alt();
        await unit.panel.dct();
        expect(top()).toEqual(BLANK_PAGE); // Precondition

        await unit.panel.clr();

        const main = unit.props.pageManager.getCurrentPage() as MainPage;
        expect(top()[0]).toBe(' ALTITUDE  ');
        expect(main.getLeftPage()).toBeInstanceOf(AltPage);
        expect(main.getRightPage()).toBeInstanceOf(Nav4RightPage); // The altitude page's right side is still there
    });

    // The KLN 89 trainer, 2026-10-15 (#262): CLR on the creation choices leaves a blank field, and the next CLR the page
    it('closes the page after a canceled creation of a user waypoint', async () => {
        const unit = await bootUnit();
        await unit.panel.dct();
        await unit.panel.enterIdent('L', 'QQQQ');
        await unit.panel.ent();
        expect(Screen.read().rows('R')[2]).toBe('CREATE NEW '); // Precondition

        await unit.panel.clr();
        expect(top()).toEqual(BLANK_PAGE);

        await unit.panel.clr();
        expect(Screen.read().status().left).toBe('NAV 2');
        expect(unit.errors).toEqual([]);
    });
});
