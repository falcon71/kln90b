import {describe, expect, it, vi} from 'vitest';
import {BootOptions, bootUnit, HeadlessUnit} from '../../../harness/boot';
import {APR_ARM_SWITCH, panelXml} from '../../../harness/panelXml';
import {insertLeg} from '../../../harness/flightplan';
import {FacilityFrequency, FacilityFrequencyType, ICAO} from '@microsoft/msfs-sdk';
import {airport, intersection, ndb, vor} from '@klncore/testing/navdata/builders';
import {Leg, sid, star, withProcedures} from '@klncore/testing/navdata/procedures';
import {Screen} from '../../../harness/render/screen';
import {savedUserWaypoints} from '../../../harness/storage';
import {MainPage} from '../../../../src/pages/MainPage';

describe('waypoint confirmation page', () => {
    // 3-14: the confirmation page shows the waypoint as the waypoint page does (the ACT page is the one with a position
    // in the flight plan in front of the ident). Since #546 no field of an ACT page takes the cursor, so no editor opens
    // the confirmation from there; the call is made directly with the position in the plan that the ACT page's props
    // carry, which the page must not take as an ACT page
    it('opened with the props of the ACT page has the layout of the waypoint page (8045b29)', async () => {
        const kaaa = airport('KAAA', 47.0, 7.9);
        const inta = intersection('INTA', 47.1, 8.0);
        const xyz = vor('XYZ', 48.5, 8.0);
        const unit = await bootUnit({
            facilities: [kaaa, inta, vor('ABC', 47.2, 8.0), xyz],
            position: {lat: 47.0, lon: 8.0},
        });

        // The plain VOR page of XYZ
        await unit.panel.selectPage('R', 'VOR  ');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'XYZ');
        const plainRow0 = Screen.read().rows('R')[0];
        expect(plainRow0).toBe(' XYZ D     ');
        await unit.panel.cursor('R');

        // Then to ACT, with INTA as the active waypoint
        await unit.panel.selectPage('R', 'ACT  ');
        insertLeg(unit, 0, kaaa);
        insertLeg(unit, 1, inta);
        await vi.advanceTimersByTimeAsync(3000);
        // Only the start of the row; the column of the type letter is held by the test below (#290)
        expect(Screen.read().rows('R')[0].slice(0, 8)).toBe('› 2 INTA');

        const mainPage = unit.props.pageManager.getCurrentPage() as MainPage;
        mainPage.showWaypointConfirmation({...unit.props, facility: xyz, idx: 2, callingEditor: null} as any, mainPage.getRightPage());
        await vi.advanceTimersByTimeAsync(1000);

        // The confirmation page is the VOR page of XYZ, without the position in the flight plan of the ACT page
        expect(Screen.read().rows('R')[0]).toBe(plainRow0);
        expect(Screen.read().rows('R')[0]).not.toContain(' 2 ');
        expect(unit.errors).toEqual([]);
    });

    // 4-10 (figures 4-37 and 4-38: the type letter stands to the far right of the identifier) and the KLN 89 trainer,
    // 2026-10-07 (medium confidence: the letter stands in one fixed column for a three- and a five-letter ident).
    // The identifier of an intersection has five cells, so the letter of a four-letter one keeps the column of a
    // five-letter one: a blank cell and then the letter (an inference from the fixed column and the five cells). The
    // blank selector cell keeps its width for that (3-20 describes that cell, it is not evidence for the column; #290).
    // Sibling: the test above (same setup, start of the row).
    it('keeps the type letter of a four-letter intersection in the column of a five-letter one on ACT (4-10, the KLN 89 trainer, #290)', async () => {
        const kaaa = airport('KAAA', 47.0, 7.9);
        const inta = intersection('INTA', 47.1, 8.0);
        const unit = await bootUnit({
            facilities: [kaaa, inta, vor('ABC', 47.2, 8.0)],
            position: {lat: 47.0, lon: 8.0},
        });
        await unit.panel.selectPage('R', 'ACT  ');
        insertLeg(unit, 0, kaaa);
        insertLeg(unit, 1, inta);
        await vi.advanceTimersByTimeAsync(3000);

        expect(Screen.read().rows('R')[0]).toBe('› 2 INTA  I');
    });
});

// Invented waypoints of every type north of the aircraft (longitudes of 10 degrees or more keep the coordinate rows
// clear of #230); USUP is a user waypoint of the SUP type. The airport has a name that the name abbreviations do not
// touch (#265).
const world = () => ({
    facilities: [
        airport('KAAA', 47.2, 10.5, {name: 'ROTH FIELD'}), vor('ABC', 47.0, 10.6), ndb('NAA', 47.1, 10.4),
        intersection('INTAA', 47.3, 10.5),
    ],
    position: {lat: 46.8, lon: 10.5},
    storage: savedUserWaypoints([{kind: 'sup', ident: 'USUP', lat: 47.4, lon: 10.5}]),
});

/**
 * TRI 3 on the left with the cursor on its first waypoint and NAV 1 on the right, after the status line messages of the
 * page changes have gone (they show for about 5 s)
 */
async function tri3WithNav1(storage: Record<string, unknown> = {}, opts: Partial<BootOptions> = {}): Promise<HeadlessUnit> {
    const w = world();
    const unit = await bootUnit({...w, storage: {...w.storage, ...storage}, ...opts});
    await unit.panel.selectPage('R', 'NAV 1');
    await unit.panel.selectPage('L', 'TRI 3');
    await vi.advanceTimersByTimeAsync(6000);
    await unit.panel.cursor('L');
    return unit;
}

describe('waypoint confirmation page (characterization)', () => {
    it('shows the airport page of the identifier, with ENT in the status line', async () => {
        const unit = await tri3WithNav1();
        await unit.panel.enterIdent('L', 'KAAA');

        await unit.panel.ent();

        const screen = Screen.read();
        expect({rows: screen.rows('R'), status: screen.status()}).toMatchInlineSnapshot(`
          {
            "rows": [
              " KAAA      ",
              "ROTH FIELD ",
              "           ",
              "           ",
              "N 47°12.00'",
              "E 10°30.00'",
            ],
            "status": {
              "left": "CRSR",
              "mode": "enr-leg ent",
              "right": "APT 1",
            },
          }
        `);
    });
});

describe('waypoint confirmation page (3-14)', () => {
    // 3-14 steps 7 and 8 (figures 3-45 to 3-47): ENT after an identifier shows its waypoint page on the right with ENT
    // flashing in the status line; the second ENT approves it and the right side returns to the page shown before
    it('shows the waypoint page with ENT, and the second ENT returns to the page shown before (3-14)', async () => {
        const unit = await tri3WithNav1({fastGpsAcquisition: false}); // REAL: the boot's POSITION DIFFERS lights MSG, which FAST no longer posts (#468)
        await unit.panel.enterIdent('L', 'KAAA');

        await unit.panel.ent();
        expect(Screen.read().status()).toEqual({left: 'CRSR', mode: 'enr-leg ent', right: 'APT 1'});
        expect(Screen.read().rows('R').slice(0, 2)).toEqual([' KAAA      ', 'ROTH FIELD ']);

        await unit.panel.ent();
        expect(Screen.read().status().right).toBe('NAV 1');
        expect(Screen.read().status().mode).toBe('enr-leg msg'); // no ENT; the boot lights MSG (test/README.md section 6)
        expect(Screen.read().rows('L')[0]).toBe('KAAA -     ');
        expect(unit.errors).toEqual([]);
    });

    // 3-14 step 7: the waypoint page of the identifier's type. Figure 3-46 shows APT 1 for an airport, figure 3-54 the
    // NDB page; the VOR, INT and SUP pages are the only pages of their types (3-13)
    it.each([
        ['KAAA', 'APT 1'],
        ['ABC', 'VOR'],
        ['NAA', 'NDB'],
        ['INTAA', 'INT'],
        ['USUP', 'SUP'],
    ])('confirms %s on the %s page (3-13, 3-14, 3-15)', async (ident, page) => {
        const unit = await tri3WithNav1();
        await unit.panel.enterIdent('L', ident);

        await unit.panel.ent();

        expect(Screen.read().status().right).toBe(page);
        expect(Screen.read().rows('R')[0].trim().split(' ')[0]).toBe(ident);
    });

    // 3-28, note to step 6: while the waypoint page awaits approval, turning the left inner knob starts the entry
    // again, so the waypoint page goes and the right side shows the page from before
    it('closes the waypoint page when the left inner knob restarts the entry on DIRECT TO (3-28)', async () => {
        const unit = await bootUnit(world());
        await unit.panel.selectPage('R', 'NAV 1');
        await vi.advanceTimersByTimeAsync(6000);
        await unit.panel.dct();
        await unit.panel.enterIdent('L', 'KAAA');
        await unit.panel.ent();
        expect(Screen.read().status().right).toBe('APT 1'); // precondition

        await unit.panel.inner('L', 1);

        expect(Screen.read().status()).toEqual({left: 'CRSR', mode: 'enr-leg ent', right: 'NAV 1'}); // ENT for the new entry
        expect(Screen.read().rows('L')[0]).toBe('DIRECT TO: ');
        expect(unit.errors).toEqual([]);
    });
});

// The guide does not say what the right inner knob does while a waypoint page awaits approval. The confirmation page
// carries its own page tree, so the knob shows the other pages of the waypoint.
describe('waypoint confirmation page, the right inner knob (characterization)', () => {
    it('shows APT 2 of the airport being confirmed, and ENT still approves it', async () => {
        const unit = await tri3WithNav1();
        await unit.panel.enterIdent('L', 'KAAA');
        await unit.panel.ent();

        await unit.panel.inner('R', 1);
        expect(Screen.read().status()).toEqual({left: 'CRSR', mode: 'enr-leg ent', right: 'APT 2'});
        expect(Screen.read().rows('R')[0]).toBe(' KAAA      ');
        expect(Screen.read().rows('R')[3]).toBe('ELV     0ft'); // the elevation row of APT 2, which APT 1 does not have
        await unit.panel.inner('R', -1);
        expect(Screen.read().status().right).toBe('APT 1');

        await unit.panel.ent();
        expect(Screen.read().status().right).toBe('NAV 1');
        expect(Screen.read().rows('L')[0]).toBe('KAAA -     ');
    });
});

// 3-9, 3-10: a "+" in the page name means that there are more pages with that number, and the inner knob shows them. The
// guide does not say it for a waypoint page that awaits approval; the KLN 89 trainer walks them there too, both ways
// (2026-12-29, #638: the KLN 89 left them out)
describe('waypoint confirmation page, pages with several pages of the same number (3-9, 3-10, #638)', () => {
    const depaa = intersection('DEPAA', 47.4, 10.4);
    const arraa = intersection('ARRAA', 47.4, 10.6);
    const frequency = (type: FacilityFrequencyType, freqMHz: number): FacilityFrequency =>
        ({name: '', icao: '', icaoStruct: ICAO.emptyValue(), freqMHz, freqBCD16: 0, type});
    const kbbb = withProcedures(airport('KBBB', 47.2, 10.5, {
        runways: [{heading: 180, lengthFt: 8000}, {heading: 60, lengthFt: 6200}, {heading: 140, lengthFt: 4300}],
        frequencies: [
            frequency(FacilityFrequencyType.ATIS, 125.55), frequency(FacilityFrequencyType.Clearance, 119.85),
            frequency(FacilityFrequencyType.Ground, 121.75), frequency(FacilityFrequencyType.Tower, 118.35),
            frequency(FacilityFrequencyType.CTAF, 118.35), frequency(FacilityFrequencyType.Approach, 124.45),
        ],
    }), {
        departures: [sid('DEP1', {common: [Leg.IF(depaa), Leg.TF(arraa)]})],
        arrivals: [star('ARR1', {common: [Leg.IF(arraa), Leg.TF(depaa)]})],
    });

    /** The page name with what tells the page from the others of its number */
    function shown(): string {
        const screen = Screen.read();
        const rows = screen.rows('R').map(row => row.trim());
        const name = screen.status().right;
        switch (name[4]) {
            case '3':
                return `${name} ${rows[0] === '' ? 'diagram' : rows[3]}`;
            case '4':
            case '7':
                return `${name} ${rows[1]}`;
            default:
                return name;
        }
    }

    const PAGES = [
        'APT 1', 'APT 2', "APT+3 diagram", "APT+3 8000' HRD", "APT+3 4300' HRD", 'APT+4 ATIS 125.55', 'APT+4 APR  124.45',
        'APT 5', 'APT 6', 'APT+7 SELECT SID', 'APT+7 SELECT STAR',
    ];

    it.each([
        ['clockwise', 1, PAGES],
        ['counterclockwise', -1, [PAGES[0], ...PAGES.slice(1).reverse()]],
    ])('shows every page of the airport %s, and ENT still approves it', async (_, direction, expected) => {
        const w = world();
        const unit = await tri3WithNav1({}, {facilities: [...w.facilities, kbbb, depaa, arraa]});
        await unit.panel.enterIdent('L', 'KBBB');
        await unit.panel.ent();

        const walked: string[] = [];
        for (let i = 0; i < PAGES.length; i++) {
            walked.push(shown());
            await unit.panel.inner('R', direction);
        }
        expect(walked).toEqual(expected);
        expect(shown()).toBe('APT 1'); // once around

        await unit.panel.inner('R', 4);
        expect(shown()).toBe("APT+3 4300' HRD");
        await unit.panel.ent();
        expect(Screen.read().status().right).toBe('NAV 1');
        expect(Screen.read().rows('L')[0]).toBe('KBBB -     ');
        expect(unit.errors).toEqual([]);
    });
});

// 3-49: without the approach arm switch the unit has no APT 8 (#133). The confirmation page browses the pages of the
// waypoint with the right inner knob, so it follows the installation as APT and ACT do (characterization, #557)
describe('waypoint confirmation page, APT 8 and the approach arm switch (3-49, #133)', () => {
    /** Confirms KAAA from TRI 3 and turns the right inner knob back from APT 1, which wraps to the last APT page */
    async function lastAptPageOfConfirmation(opts: Partial<BootOptions> = {}): Promise<string> {
        const unit = await tri3WithNav1({}, opts);
        await unit.panel.enterIdent('L', 'KAAA');
        await unit.panel.ent();
        expect(Screen.read().status().right).toBe('APT 1'); // Precondition
        await unit.panel.inner('R', -1);
        return Screen.read().status().right;
    }

    it('has no APT 8 for an airport being confirmed without the approach arm switch (3-49)', async () => {
        expect(await lastAptPageOfConfirmation()).toBe('APT 7');
    });

    it('has APT 8 for an airport being confirmed with the approach arm switch (3-49)', async () => {
        expect(await lastAptPageOfConfirmation({panelXml: panelXml(APR_ARM_SWITCH)})).toBe('APT 8');
    });
});
