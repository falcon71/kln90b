import {describe, expect, it, vi} from 'vitest';
import {Facility, FixTypeFlags, ICAO, LegTurnDirection, VorType} from '@microsoft/msfs-sdk';
import {BootOptions, bootUnit, HeadlessUnit, moveAircraft, settle} from '../../../harness/boot';
import {insertLeg} from '../../../harness/flightplan';
import {approachWorld, arcWorld, dtWorld, sidStarWorld} from '../../../harness/fixtures';
import {pointFrom} from '@klncore/testing/flight/geo';
import {airport, intersection, ndb, vor} from '@klncore/testing/navdata/builders';
import {approach, Leg, runwayFix, withProcedures} from '@klncore/testing/navdata/procedures';
import {APR_ARM_SWITCH, panelXml} from '../../../harness/panelXml';
import {Screen} from '../../../harness/render/screen';
import {SavedUserWaypoint, savedFlightplan, savedUserWaypoints} from '../../../harness/storage';
import {collectStatusMessages} from '../../../harness/statusLine';
import {fplIdents, userWaypoints} from '../../../harness/readers';
import {KLNLegType} from '@klncore/data/flightplan/Flightplan';

describe('ACT page', () => {
    // 4-10: the ACT page shows the active waypoint, or tells that there is none. 4-10 does not describe the state without
    // an active waypoint: the text NO ACTIVE WAYPOINT is the code's own reference, a video of a real unit
    // (https://youtu.be/Q6m7_CVGPCg?t=19, cited in ActPage.tsx)
    it('refreshes when the flight plan gets an active waypoint (f95d1d7)', async () => {
        const kaaa = airport('KAAA', 47.0, 7.9);
        const kbbb = airport('KBBB', 47.0, 8.3);
        const unit = await bootUnit({facilities: [kaaa, kbbb], position: {lat: 47.0, lon: 8.0}});
        await unit.panel.selectPage('R', 'ACT  ');
        const before = Screen.read().rows('R');
        expect(before[2]).toBe('NO ACTIVE  ');
        expect(before[4]).toBe('WAYPOINT   ');

        insertLeg(unit, 0, kaaa);
        insertLeg(unit, 1, kbbb);
        await vi.advanceTimersByTimeAsync(3000);

        const screen = Screen.read();
        const rows = screen.rows('R');
        expect(rows.join('\n')).not.toContain('NO ACTIVE');
        // The arrow, then the position in the flight plan, the ident and the type of the waypoint
        expect(rows[0].slice(1, 11)).toBe(' 2 KBBB  A');
        expect(screen.status().right).toBe('ACT 1');
    });

    // 4-10: the page follows the active waypoint without a page change. NO ACTIVE WAYPOINT for an empty plan is the video
    // of the code's reference (https://youtu.be/Q6m7_CVGPCg?t=19), see the test above
    it('follows the active waypoint when the flight plan changes, and shows NO ACTIVE when there is none (f95d1d7)', async () => {
        const kaaa = airport('KAAA', 47.0, 7.9);
        const kbbb = airport('KBBB', 47.0, 8.3);
        const kccc = airport('KCCC', 47.0, 8.5);
        const unit = await bootUnit({facilities: [kaaa, kbbb, kccc], position: {lat: 47.0, lon: 8.0}});
        await unit.panel.selectPage('R', 'ACT  ');
        insertLeg(unit, 0, kaaa);
        insertLeg(unit, 1, kbbb);
        await vi.advanceTimersByTimeAsync(3000);
        expect(Screen.read().rows('R')[0].slice(1, 11)).toBe(' 2 KBBB  A');

        // A leg in front of the active one moves it to position 3
        insertLeg(unit, 0, kccc);
        await vi.advanceTimersByTimeAsync(3000);
        expect(Screen.read().rows('R')[0].slice(1, 11)).toBe(' 3 KBBB  A');

        // Deleting the active leg makes KAAA the active waypoint
        unit.props.memory.fplPage.flightplans[0].deleteLeg(2);
        await vi.advanceTimersByTimeAsync(3000);
        expect(Screen.read().rows('R')[0].slice(1, 11)).toBe(' 2 KAAA  A');

        // Without legs there is no active waypoint
        const fpl0 = unit.props.memory.fplPage.flightplans[0];
        while (fpl0.getLegs().length > 0) {
            fpl0.deleteLeg(0);
        }
        await vi.advanceTimersByTimeAsync(3000);
        const rows = Screen.read().rows('R');
        expect(rows[2]).toBe('NO ACTIVE  ');
        expect(rows[4]).toBe('WAYPOINT   ');
    });

    // 4-10: the type letter is on the right of the first row, in the last column of the half page like the A of an
    // airport and the V of a VOR (figures 4-37 and 4-38). The nearest selector follows it, and its four blanks lie beyond
    // the edge, where Screen.read() ignores them
    it('shows the type letter of an NDB in the last column of the half page (4-10, #115)', async () => {
        const kaaa = airport('KAAA', 47.0, 7.9);
        const abc = ndb('ABC', 47.0, 8.3);
        const unit = await bootUnit({facilities: [kaaa, abc], position: {lat: 47.0, lon: 8.0}});
        await unit.panel.selectPage('R', 'ACT  ');
        insertLeg(unit, 0, kaaa);
        insertLeg(unit, 1, abc);
        await vi.advanceTimersByTimeAsync(3000);

        expect(Screen.read().rows('R')[0]).toBe('› 2 ABC   N');
    });

    // 4-10: the letter keeps its column for a two-letter NDB; the blank third cell of the ident selector has a width (#290)
    it('shows the type letter of a two-letter NDB in the last column of the half page (4-10, #290)', async () => {
        const kaaa = airport('KAAA', 47.0, 7.9);
        const ab = ndb('AB', 47.0, 8.3);
        const unit = await bootUnit({facilities: [kaaa, ab], position: {lat: 47.0, lon: 8.0}});
        await unit.panel.selectPage('R', 'ACT  ');
        insertLeg(unit, 0, kaaa);
        insertLeg(unit, 1, ab);
        await vi.advanceTimersByTimeAsync(3000);

        expect(Screen.read().rows('R')[0]).toBe('› 2 AB    N');
    });
});

// A plan along 10 E, dtWorld(): the airport KAAA, the VOR ABC, the intersection DEF and the airport KBBB, half a degree
// apart. Booted 0.1 degree north of KAAA, the leg KAAA to ABC is active, so ABC is waypoint 2 of FPL 0.

/** Boots with FPL 0 stored, lets FPL 0 activate and selects the ACT page */
async function bootOnAct(legs: Facility[], facilities: Facility[], extra: Partial<BootOptions> = {}): Promise<HeadlessUnit> {
    const unit = await bootUnit({facilities, position: {lat: 47.1, lon: 10.0}, storage: savedFlightplan(0, legs), ...extra});
    await settle(unit);
    await unit.panel.selectPage('R', 'ACT');
    return unit;
}

describe('ACT page (characterization)', () => {
    it('shows the VOR page of the active waypoint', async () => {
        const {kaaa, abc, def, kbbb} = dtWorld();
        const unit = await bootOnAct([kaaa, abc, def, kbbb], [kaaa, abc, def, kbbb]);

        expect(unit.errors).toEqual([]);
        expect(Screen.read().status().right).toBe('ACT');
        expect(Screen.read().rows('R')).toMatchInlineSnapshot(`
          [
            "› 2 ABC D V",
            "ABC        ",
            "          H",
            "114.30  0°E",
            "N 47°30.00'",
            "E 10°00.00'",
          ]
        `);
    });

    // 4-10 supports the arrow at the active waypoint, not the second-copy rule at an airport: the KLN 89 trainer
    // showed that rule for a VOR only (2026-10-07, the VOR test below). This is the airport page (#294)
    it('shows the arrow only at the active copy of an airport (characterization, #294)', async () => {
        const {kaaa, abc, kbbb} = dtWorld();
        // FPL 0 KAAA, KBBB, ABC, KBBB; 0.1 degree north of KAAA the leg KAAA - KBBB is active, the first KBBB
        const unit = await bootOnAct([kaaa, kbbb, abc, kbbb], [kaaa, abc, kbbb]);
        expect(Screen.read().rows('R')[0]).toBe('› 2 KBBB  A'); // the ACT page opens on the active waypoint
        await unit.panel.scan();

        await unit.panel.inner('R', 2);
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('R')[0]).toBe('  4 KBBB  A');
    });
});

describe('ACT page, the first row (4-10)', () => {
    // 4-10, figure 4-37: arrow, position in FPL 0, ident, D for a VOR with DME, then the type letter V
    it('shows D V for a VOR with DME', async () => {
        const {kaaa, abc} = dtWorld();
        await bootOnAct([kaaa, abc], [kaaa, abc]);

        expect(Screen.read().rows('R')[0]).toBe('› 2 ABC D V');
    });

    // 4-10: the D is shown only for VORs with DME
    it('shows V without the D for a VOR without DME', async () => {
        const {kaaa} = dtWorld();
        const abc = vor('ABC', 47.5, 10.0, {type: VorType.VOR});
        await bootOnAct([kaaa, abc], [kaaa, abc]);

        expect(Screen.read().rows('R')[0]).toBe('› 2 ABC   V');
    });

    // 4-10: S for a supplemental waypoint. This test holds only the order, the ident and then the letter; the column of
    // the letter is held by the test further down (#290)
    it('shows S for a supplemental waypoint', async () => {
        const {kaaa} = dtWorld();
        const supa = {icaoStruct: ICAO.value('U', 'XX', '', 'SUPA')} as Facility; // the stored user waypoint, for the plan
        await bootOnAct([kaaa, supa], [kaaa], {
            storage: {
                ...savedFlightplan(0, [kaaa, supa]),
                ...savedUserWaypoints([{kind: 'sup', ident: 'SUPA', lat: 47.5, lon: 10.0}]),
            },
        });

        const first = Screen.read().rows('R')[0];
        expect(first.slice(0, 9)).toBe('› 2 SUPA ');
        expect(first.slice(9).trim()).toBe('S');
    });

    // 4-10 and 6-5: T for a terminal waypoint. The KLN 89 trainer, 2026-11-28: PEENA, POBER and WAUKE, terminal-only here
    // and ordinary INTs there, show I; only the coded points show T
    it('shows I for a named terminal waypoint (the KLN 89 trainer, 2026-11-28, #542)', async () => {
        const {kaaa} = dtWorld();
        const base = intersection('TERMA', 47.5, 10.0);
        const terma = {...base, icaoStruct: ICAO.value('W', base.region, 'KAAA', 'TERMA')} as typeof base;
        await bootOnAct([kaaa, terma], [kaaa, terma]);

        expect(Screen.read().rows('R')[0]).toBe('› 2 TERMA I');
    });

    it('shows T for a coded terminal waypoint (CF12, 4-10, the KLN 89 trainer, #542)', async () => {
        const {kaaa} = dtWorld();
        const base = intersection('CF12', 47.5, 10.0);
        const cf12 = {...base, icaoStruct: ICAO.value('W', base.region, 'KAAA', 'CF12')} as typeof base;
        await bootOnAct([kaaa, cf12], [kaaa, cf12]);

        expect(Screen.read().rows('R')[0]).toBe('› 2 CF12  T');
    });

    // 4-10, 6-5: a runway fix of a loaded approach is a terminal waypoint; the KLN 89 trainer shows T for it too
    // (2026-12-10, `4 RW23m T`)
    it('shows T for the runway fix of a loaded approach (4-10, #649)', async () => {
        const w = approachWorld();
        const base = airport('KPRC', 47.0, 8.0, {runwayHeading: 180});
        const rw18 = runwayFix(base, '18');
        const kprc = withProcedures(base, {
            approaches: [approach({
                type: ApproachType.APPROACH_TYPE_RNAV, runway: '18',
                transitions: [{name: 'IAFAA', legs: [Leg.IF(w.iafaa, FixTypeFlags.IAF)]}],
                final: [Leg.TF(w.fafaa, FixTypeFlags.FAF), Leg.TF(rw18, FixTypeFlags.MAP)],
            })],
        });
        const unit = await bootUnit({
            facilities: [kprc, w.iafaa, w.fafaa, rw18], position: w.north(20),
            storage: savedFlightplan(0, [kprc]), panelXml: panelXml(APR_ARM_SWITCH),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        expect(fplIdents(unit)).toEqual(['IAFAA', 'FAFAA', 'RW18', 'KPRC']); // precondition

        await unit.panel.selectPage('R', 'ACT  ');
        await unit.panel.scan();
        await unit.panel.inner('R', 1); // from the active FAFAA on to the runway fix
        await unit.panel.scan();
        await vi.advanceTimersByTimeAsync(9000);

        expect(Screen.read().rows('R')[0]).toBe('  3 RW18  T');
        expect(unit.errors).toEqual([]);
    });

    // 4-10: the ACT page shows the waypoint the unit navigates to and edits nothing. The KLN 89 trainer, 2026-11-28 and
    // 2026-11-29: on the ACT page of an intersection the cursor never lands on REF. IntPage locks it on ACT (#546).
    // Passing sibling: 'shows I for a named terminal waypoint', same setup
    it('takes no cursor on REF of an intersection on the ACT page (the KLN 89 trainer, 2026-11-28 and 2026-11-29, #546)', async () => {
        const {kaaa} = dtWorld();
        const base = intersection('TERMA', 47.5, 10.0);
        const terma = {...base, icaoStruct: ICAO.value('W', base.region, 'KAAA', 'TERMA')} as typeof base;
        const unit = await bootOnAct([kaaa, terma], [kaaa, terma]);

        await unit.panel.cursor('R');
        // focused() throws when no field has the cursor, which is the fixed state too: count that as no row
        const rows: (number | null)[] = [];
        for (let i = 0; i < 8; i++) {
            try {
                rows.push(unit.panel.focused('R').row);
            } catch {
                rows.push(null);
            }
            await unit.panel.outer('R', 1);
        }
        expect(rows).not.toContain(1);
    });

    // 4-10: the number is the waypoint's position in the active flight plan; a Direct To waypoint outside FPL 0 has none.
    // A photo of a real unit (reference-photos-index.md, 2M2-appch-select.webp: ACT 8 during a Direct To) shows the arrow
    // and the ident with no number between them
    it('shows no number for a Direct To waypoint outside the flight plan', async () => {
        const {kaaa, abc} = dtWorld();
        const kccc = airport('KCCC', 47.1, 10.5);
        const unit = await bootOnAct([kaaa, abc], [kaaa, abc, kccc]);
        await unit.panel.directTo('KCCC', {waitMs: 2000});
        await unit.panel.selectPage('R', 'ACT');

        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(-1); // precondition: outside FPL 0
        expect(Screen.read().rows('R')[0]).toBe('›   KCCC  A');
    });

    // 4-10: the letter stands to the far right (figures 4-37 and 4-38 show A and V in the last column), and the KLN 89
    // trainer, 2026-10-07 (medium confidence) puts U and I in the same fixed column for a 3-letter and a 5-letter
    // ident. The ident selector has five cells, and the blank cells of a short ident keep their width (#290)
    it('shows the type letter of an intersection in the last column (4-10, the KLN 89 trainer, 2026-10-07, #290)', async () => {
        const {kaaa, abc, def, kbbb} = dtWorld();
        const unit = await bootOnAct([kaaa, abc, def, kbbb], [kaaa, abc, def, kbbb]);
        await unit.panel.scan();

        await unit.panel.inner('R', 1);
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('R')[0]).toBe('  3 DEF   I');
    });

    it('shows the type letter of a supplemental waypoint in the last column (4-10, the KLN 89 trainer, 2026-10-07, #290)', async () => {
        const {kaaa} = dtWorld();
        const supa = {icaoStruct: ICAO.value('U', 'XX', '', 'SUPA')} as Facility;
        await bootOnAct([kaaa, supa], [kaaa], {
            storage: {
                ...savedFlightplan(0, [kaaa, supa]),
                ...savedUserWaypoints([{kind: 'sup', ident: 'SUPA', lat: 47.5, lon: 10.0}]),
            },
        });

        expect(Screen.read().rows('R')[0]).toBe('› 2 SUPA  S');
    });
});

describe('ACT page, scanning FPL 0 (4-10)', () => {
    // 4-10, figures 4-38 and 4-39: with the knob pulled the inner knob shows the waypoints in their order in FPL 0, the
    // arrow only at the active one; pushed in, it turns the pages of the shown airport (here ACT 2 of KAAA). The column of
    // the I is held by the #290 test above
    it('scans the plan in order with the knob pulled and turns the airport pages with it pushed in', async () => {
        const {kaaa, abc, def, kbbb} = dtWorld();
        const unit = await bootOnAct([kaaa, abc, def, kbbb], [kaaa, abc, def, kbbb]);
        await unit.panel.scan();

        await unit.panel.inner('R', 1);
        await vi.advanceTimersByTimeAsync(1000);
        const intersectionRow = Screen.read().rows('R')[0];
        expect(intersectionRow.slice(0, 7)).toBe('  3 DEF');
        expect(intersectionRow.slice(7).trim()).toBe('I');

        await unit.panel.inner('R', 1);
        await vi.advanceTimersByTimeAsync(1000);
        expect(Screen.read().rows('R')[0]).toBe('  4 KBBB  A');

        // One click back is one waypoint back
        await unit.panel.inner('R', -1);
        await vi.advanceTimersByTimeAsync(1000);
        expect(Screen.read().rows('R')[0].slice(0, 7)).toBe('  3 DEF');

        await unit.panel.inner('R', -2);
        await vi.advanceTimersByTimeAsync(1000);
        expect(Screen.read().rows('R')[0]).toBe('  1 KAAA  A');
        expect(Screen.read().status().right).toBe('ACT 1');

        await unit.panel.scan();
        await unit.panel.inner('R', 1);
        await vi.advanceTimersByTimeAsync(1000);
        expect(Screen.read().status().right).toBe('ACT 2');
        expect(Screen.read().rows('R')[0]).toBe('  1 KAAA  A');
    });

    // 4-10: the arrow designates the active waypoint, and the KLN 89 trainer, 2026-10-07: with a waypoint twice in
    // the plan and the first copy active, the scan shows the second copy without the arrow. The ACT pages compare
    // the plan index of the copy with the active one, not the ICAOs (#294)
    it('shows no arrow at the second copy of the active waypoint (4-10, the KLN 89 trainer, 2026-10-07, #294)', async () => {
        const {kaaa, abc, def} = dtWorld();
        const unit = await bootOnAct([kaaa, abc, def, abc], [kaaa, abc, def]);
        await unit.panel.scan();

        await unit.panel.inner('R', 2);
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('R')[0]).toBe('  4 ABC D V');
    });
});

// 4-10 describes the scan in the order of the plan and says nothing about its ends. The KLN 89 trainer, 2026-12-07 (Q6): the
// ACT scan wraps both ways, and a Direct To target outside the plan is a step between the last waypoint and waypoint 1
describe('ACT page, the scan at the ends of FPL 0 (the KLN 89 trainer, 2026-12-07, #737)', () => {
    /** One click of the pulled knob per row; the first row of the page a second after each, so over several display ticks */
    async function scanRows(unit: HeadlessUnit, direction: 1 | -1, clicks: number): Promise<string[]> {
        const rows: string[] = [];
        for (let i = 0; i < clicks; i++) {
            await unit.panel.inner('R', direction);
            await vi.advanceTimersByTimeAsync(1000);
            rows.push(Screen.read().rows('R')[0]);
        }
        return rows;
    }

    /** FPL 0 KAAA, ABC with a Direct To to KCCC outside it, on the ACT page with the knob pulled */
    async function bootOffPlan(): Promise<HeadlessUnit> {
        const {kaaa, abc, kbbb} = dtWorld();
        const kccc = airport('KCCC', 47.1, 10.5);
        const unit = await bootOnAct([kaaa, abc], [kaaa, abc, kbbb, kccc]);
        await unit.panel.directTo('KCCC', {waitMs: 2000});
        await unit.panel.selectPage('R', 'ACT');
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(-1); // precondition: outside FPL 0
        expect(Screen.read().rows('R')[0]).toBe('›   KCCC  A'); // precondition
        await unit.panel.scan();
        return unit;
    }

    it('wraps from the last waypoint to the first one', async () => {
        const {kaaa, abc, kbbb} = dtWorld();
        const unit = await bootOnAct([kaaa, abc, kbbb], [kaaa, abc, kbbb]);
        await unit.panel.scan();

        expect(await scanRows(unit, 1, 3)).toEqual(['  3 KBBB  A', '  1 KAAA  A', '› 2 ABC D V']);
        expect(unit.errors).toEqual([]);
    });

    it('wraps from the first waypoint to the last one', async () => {
        const {kaaa, abc, kbbb} = dtWorld();
        const unit = await bootOnAct([kaaa, abc, kbbb], [kaaa, abc, kbbb]);
        await unit.panel.scan();

        expect(await scanRows(unit, -1, 3)).toEqual(['  1 KAAA  A', '  3 KBBB  A', '› 2 ABC D V']);
        expect(unit.errors).toEqual([]);
    });

    it('has a Direct To target outside the plan between the last and the first waypoint, clockwise', async () => {
        const unit = await bootOffPlan();

        expect(await scanRows(unit, 1, 4)).toEqual(['  1 KAAA  A', '  2 ABC D V', '›   KCCC  A', '  1 KAAA  A']);
        expect(unit.errors).toEqual([]);
    });

    it('has a Direct To target outside the plan between the first and the last waypoint, counterclockwise', async () => {
        const unit = await bootOffPlan();

        expect(await scanRows(unit, -1, 4)).toEqual(['  2 ABC D V', '  1 KAAA  A', '›   KCCC  A', '  2 ABC D V']);
        expect(unit.errors).toEqual([]);
    });

    it('turns the pages of a waypoint scanned to from a target outside the plan, and stays on them', async () => {
        const unit = await bootOffPlan();
        await scanRows(unit, 1, 1);
        await unit.panel.scan();

        await unit.panel.inner('R', 1);
        await vi.advanceTimersByTimeAsync(3000);

        expect(Screen.read().status().right).toBe('ACT 2');
        expect(Screen.read().rows('R')[0]).toBe('  1 KAAA  A');
    });

    // As before #737 for a page in the plan: a new target outside FPL 0 takes the page with it. The Direct To goes to the
    // model, because the panel's would leave the ACT page
    it.each(['a plan waypoint', 'another target outside the plan'])('follows a new Direct To target outside the plan that replaces %s', async (replaced) => {
        const {kaaa, abc, kbbb} = dtWorld();
        const unit = replaced === 'a plan waypoint' ? await bootOnAct([kaaa, abc], [kaaa, abc, kbbb]) : await bootOffPlan();
        if (replaced === 'a plan waypoint') {
            await unit.panel.scan();
        }
        await scanRows(unit, replaced === 'a plan waypoint' ? -1 : 1, 1);
        expect(Screen.read().rows('R')[0]).toBe('  1 KAAA  A'); // precondition: scanned to a waypoint of the plan

        unit.props.memory.navPage.activeWaypoint.directTo(kaaa, kbbb);
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('R')[0]).toBe('›   KBBB  A');
    });

    it('follows an edit of FPL 0 that takes the waypoint scanned to, back to the target outside the plan', async () => {
        const unit = await bootOffPlan();
        await scanRows(unit, 1, 1);

        unit.props.memory.fplPage.flightplans[0].deleteLeg(0); // KAAA
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('R')[0]).toBe('›   KCCC  A');
        // The scan goes on from there
        expect(await scanRows(unit, 1, 2)).toEqual(['  1 ABC D V', '›   KCCC  A']);
    });

    // The edit and the click between two display ticks: the page still shows the waypoint the edit took
    it('scans from the active waypoint when an edit took the waypoint shown right before the click', async () => {
        const unit = await bootOffPlan();
        await scanRows(unit, 1, 1);
        expect(Screen.read().rows('R')[0]).toBe('  1 KAAA  A'); // precondition

        unit.props.memory.fplPage.flightplans[0].deleteLeg(0); // KAAA
        expect(await scanRows(unit, 1, 1)).toEqual(['  1 ABC D V']);
    });

    // The one waypoint there is comes back to itself, which is no step: the page shown stays
    it('keeps its page with a target outside the plan and an empty FPL 0', async () => {
        const kccc = airport('KCCC', 47.1, 10.5);
        const unit = await bootOnAct([], [kccc], {storage: {}});
        await unit.panel.directTo('KCCC', {waitMs: 2000});
        await unit.panel.selectPage('R', 'ACT');
        await unit.panel.inner('R', 1);
        expect(Screen.read().status().right).toBe('ACT 2'); // precondition
        await unit.panel.scan();

        expect(await scanRows(unit, 1, 1)).toEqual(['›   KCCC  A']);
        expect(Screen.read().status().right).toBe('ACT 2');
        expect(unit.errors).toEqual([]);
    });

    it('D-> offers the waypoint scanned to from a target outside the plan (#493)', async () => {
        const unit = await bootOffPlan();
        await scanRows(unit, 1, 2);

        await unit.panel.scan();
        await unit.panel.dct();
        await unit.panel.ent();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(2000);

        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(1);
    });
});

// Checked in the KLN 89 trainer, 2026-11-27 (#491): the ACT page keeps the waypoint it shows over a sequence, with its
// number, and only loses the arrow; a page scanned to another waypoint stays there too; the ACT page selected again shows
// the new active waypoint. dtWorld: KAAA, ABC, DEF, KBBB along 10 E, the leg KAAA - ABC active at the boot
describe('ACT page over a sequence (the KLN 89 trainer, 2026-11-27, #491)', () => {
    /** Flies past ABC on the plan, so the unit sequences to DEF */
    async function passAbc(unit: HeadlessUnit) {
        await moveAircraft(unit, {lat: 47.6, lon: 10.0}, {groundspeedKt: 120, trackTrue: 0});
        await vi.advanceTimersByTimeAsync(2000);
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(2); // Precondition: DEF active
    }

    it('keeps the passed waypoint with its number and without the arrow after a sequence (#491)', async () => {
        const {kaaa, abc, def, kbbb} = dtWorld();
        const unit = await bootOnAct([kaaa, abc, def, kbbb], [kaaa, abc, def, kbbb]);
        expect(Screen.read().rows('R')[0]).toBe('› 2 ABC D V'); // Precondition: the ACT page of the active ABC

        await passAbc(unit);

        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('R')[0]).toBe('  2 ABC D V');
    });

    it('keeps the waypoint scanned to over a sequence (#491)', async () => {
        const {kaaa, abc, def, kbbb} = dtWorld();
        const unit = await bootOnAct([kaaa, abc, def, kbbb], [kaaa, abc, def, kbbb]);
        await unit.panel.scan();
        await unit.panel.inner('R', -1);
        await vi.advanceTimersByTimeAsync(1000);
        expect(Screen.read().rows('R')[0]).toBe('  1 KAAA  A'); // Precondition: scanned to KAAA

        await passAbc(unit);

        expect(Screen.read().rows('R')[0]).toBe('  1 KAAA  A');
    });

    it('shows the new active waypoint when the ACT page is selected again (#491)', async () => {
        const {kaaa, abc, def, kbbb} = dtWorld();
        const unit = await bootOnAct([kaaa, abc, def, kbbb], [kaaa, abc, def, kbbb]);
        await passAbc(unit);

        await unit.panel.selectPage('R', 'NAV 1');
        await unit.panel.selectPage('R', 'ACT');

        expect(Screen.read().rows('R')[0].slice(0, 7)).toBe('› 3 DEF');
    });
});

// #545: the ACT page of the active last waypoint keeps its old number past the end of FPL 0 and loses the arrow when a
// waypoint in front of it is deleted; an insert in front renumbers it (the test "follows the active waypoint when the
// flight plan changes" above). The number is the position in FPL 0 (4-10), so the page follows an edit as after an insert
describe('ACT page after a delete in front of the active last waypoint (#545)', () => {
    it('shows the active waypoint when an edit leaves a page scanned to the second copy of the active waypoint past the end of FPL 0 (#545)', async () => {
        const {kaaa, abc, def} = dtWorld();
        const unit = await bootOnAct([kaaa, abc, def, abc], [kaaa, abc, def]); // the first ABC is active, waypoint 2
        await unit.panel.scan();
        await unit.panel.inner('R', 2);
        await vi.advanceTimersByTimeAsync(1000);
        expect(Screen.read().rows('R')[0]).toBe('  4 ABC D V'); // Precondition: the second copy, without the arrow (#294)

        unit.props.memory.fplPage.flightplans[0].deleteLeg(2); // DEF
        await vi.advanceTimersByTimeAsync(3000);

        expect(Screen.read().rows('R')[0]).toBe('› 2 ABC D V');
    });

    it('shows the new number of the active last waypoint with the arrow (#545)', async () => {
        const kaaa = airport('KAAA', 47.0, 8.0);
        const abc = vor('ABC', 47.2, 8.0);
        const kbbb = airport('KBBB', 47.4, 8.0);
        const unit = await bootUnit({facilities: [kaaa, abc, kbbb], position: {lat: 47.3, lon: 8.0}, storage: savedFlightplan(0, [kaaa, abc, kbbb])});
        await settle(unit);
        await unit.panel.selectPage('R', 'ACT');
        expect(Screen.read().rows('R')[0]).toBe('› 3 KBBB  A'); // Precondition

        unit.props.memory.fplPage.flightplans[0].deleteLeg(0);
        await vi.advanceTimersByTimeAsync(3000);

        expect(Screen.read().rows('R')[0]).toBe('› 2 KBBB  A');
    });
});

describe('ACT pages show the waypoint read-only (4-10, the KLN 89 trainer, 2026-11-29, #546)', () => {
    /** CRSR on the right; with no field to take it the status line keeps the page name (as in the #492 test) */
    async function expectNoCursor(unit: HeadlessUnit, pageName: string): Promise<void> {
        await unit.panel.cursor('R');
        expect(Screen.read().status().right).toBe(pageName);
    }

    /** A plan [KAAA, the user waypoint] with the user waypoint active on the ACT page */
    async function bootOnUserWaypoint(type: string, ident: string, wpt: SavedUserWaypoint): Promise<HeadlessUnit> {
        const {kaaa} = dtWorld();
        const stub = {icaoStruct: ICAO.value(type, 'XX', '', ident)} as Facility;
        const unit = await bootOnAct([kaaa, stub], [kaaa], {
            storage: {
                ...savedFlightplan(0, [kaaa, stub]),
                ...savedUserWaypoints([wpt]),
            },
        });
        expect(Screen.read().rows('R')[0].slice(0, 9)).toBe(`› 2 ${ident.padEnd(5)}`); // precondition: the waypoint is active
        return unit;
    }

    it('takes no cursor on ACT of a supplemental waypoint', async () => {
        const unit = await bootOnUserWaypoint('U', 'SUPA', {kind: 'sup', ident: 'SUPA', lat: 47.5, lon: 10.0});
        await expectNoCursor(unit, 'ACT');
    });

    it('takes no cursor on ACT of a user intersection', async () => {
        const unit = await bootOnUserWaypoint('W', 'QQI', {kind: 'int', ident: 'QQI', lat: 47.5, lon: 10.0});
        await expectNoCursor(unit, 'ACT');
    });

    it('takes no cursor on ACT of a user VOR', async () => {
        const unit = await bootOnUserWaypoint('V', 'QQV', {kind: 'vor', ident: 'QQV', lat: 47.5, lon: 10.0, freqMHz: 113.9, magvar: 12});
        await expectNoCursor(unit, 'ACT');
    });

    it('takes no cursor on ACT of a user NDB', async () => {
        const unit = await bootOnUserWaypoint('N', 'QQN', {kind: 'ndb', ident: 'QQN', lat: 47.5, lon: 10.0, freqKHz: 328.0});
        await expectNoCursor(unit, 'ACT');
    });

    it('takes no cursor on ACT 1, ACT 2 and ACT 3 of a user airport', async () => {
        const unit = await bootOnUserWaypoint('A', 'UAPT', {kind: 'apt', ident: 'UAPT', lat: 47.5, lon: 10.0, elevationFt: 1250, runwayLengthFt: 3000, surface: 'H'});
        await expectNoCursor(unit, 'ACT 1');
        await unit.panel.inner('R', 1);
        await expectNoCursor(unit, 'ACT 2');
        await unit.panel.inner('R', 1);
        await expectNoCursor(unit, 'ACT 3');
    });

    it('takes no cursor on ACT of a supplemental waypoint reached by a Direct To outside FPL 0', async () => {
        const {kaaa, abc} = dtWorld();
        const unit = await bootOnAct([kaaa, abc], [kaaa, abc], {
            storage: {...savedFlightplan(0, [kaaa, abc]), ...savedUserWaypoints([{kind: 'sup', ident: 'SUPA', lat: 47.5, lon: 10.2}])},
        });
        await unit.panel.directTo('SUPA', {waitMs: 2000});
        await unit.panel.selectPage('R', 'ACT');

        expect(Screen.read().rows('R')[0].slice(0, 9)).toBe('›   SUPA '); // precondition: no number
        await expectNoCursor(unit, 'ACT');
    });

    // The remark lines stay usable on ACT 5 (4-10 calls ACT a page for viewing, the trainer stored a remark there)
    it('takes the cursor on the remarks of ACT 5', async () => {
        const {kaaa, kbbb} = dtWorld();
        const unit = await bootOnAct([kaaa, kbbb], [kaaa, kbbb]);
        await unit.panel.inner('R', 5);
        expect(Screen.read().status().right).toBe('ACT 5');

        await unit.panel.cursor('R');

        expect(Screen.read().status().right).toBe('CRSR');
        expect(unit.panel.focused('R').row).toBe(2);
    });

    // The lock is the ACT page's, not the waypoint's: the SUP page of the same active waypoint keeps its fields
    it('keeps the fields of an active supplemental waypoint editable on its own SUP page', async () => {
        const unit = await bootOnUserWaypoint('U', 'SUPA', {kind: 'sup', ident: 'SUPA', lat: 47.5, lon: 10.0});
        await unit.panel.selectPage('R', 'SUP');
        await unit.panel.cursor('R');

        // The first five steps walk the five cells of the ident, the next ones the position fields
        const rows: number[] = [];
        for (let i = 0; i < 12; i++) {
            rows.push(unit.panel.focused('R').row);
            await unit.panel.outer('R', 1);
        }
        expect(rows).toContain(4); // the latitude
    });

    /** CRSR on the right, then the outer knob over every cell and field; the rows the cursor visited */
    async function walkRows(unit: HeadlessUnit): Promise<number[]> {
        await unit.panel.cursor('R');
        const rows: number[] = [];
        for (let i = 0; i < 12; i++) {
            rows.push(unit.panel.focused('R').row);
            await unit.panel.outer('R', 1);
        }
        return rows;
    }

    // The coordinate views are shared with the ACT pages: their lock must not reach the waypoint's own pages
    it('keeps the position of a user VOR editable on its own VOR page', async () => {
        const unit = await bootUnit({storage: savedUserWaypoints([{kind: 'vor', ident: 'QQV', lat: 47.5, lon: 10.0, freqMHz: 113.9, magvar: 12}])});
        await unit.panel.selectPage('R', 'VOR  ');

        expect(await walkRows(unit)).toContain(4); // the latitude
    });

    it('keeps the position of a user NDB editable on its own NDB page', async () => {
        const unit = await bootUnit({storage: savedUserWaypoints([{kind: 'ndb', ident: 'QQN', lat: 47.5, lon: 10.0, freqKHz: 328.0}])});
        await unit.panel.selectPage('R', 'NDB  ');

        expect(await walkRows(unit)).toContain(4); // the latitude
    });

    it('keeps the position of a user airport editable on its own APT 1 page', async () => {
        const unit = await bootUnit({storage: savedUserWaypoints([{kind: 'apt', ident: 'UAPT', lat: 47.5, lon: 10.0, elevationFt: 1250}])});
        await unit.panel.selectPage('R', 'APT 1');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'UAPT');
        await unit.panel.cursor('R');

        expect(await walkRows(unit)).toContain(4); // the latitude
    });
});

// #552: the ACT page left on a Direct To target follows FPL 0 when the target enters or leaves the plan. The number is the
// position in FPL 0 (4-10), and a freshly selected ACT page shows the current number, or none outside the plan (the KLN 89
// trainer, 2026-11-30; the 89 never keeps an ACT page on screen over an FPL 0 edit, so the kept page itself is unchecked)
describe('ACT page left on a Direct To target (4-10, #552)', () => {
    it('shows the number of the target after it enters FPL 0 (#552)', async () => {
        const {kaaa, abc} = dtWorld();
        const kccc = airport('KCCC', 47.1, 10.5);
        const unit = await bootOnAct([kaaa, abc], [kaaa, abc, kccc]);
        await unit.panel.directTo('KCCC', {waitMs: 2000});
        await unit.panel.selectPage('R', 'ACT');
        expect(Screen.read().rows('R')[0]).toBe('›   KCCC  A'); // precondition: outside FPL 0

        // The panel's Direct To would leave the ACT page, so the second one goes to the model, as ModeController does
        insertLeg(unit, 2, kccc);
        unit.props.memory.navPage.activeWaypoint.directTo(kaaa, kccc);
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(2); // precondition: in FPL 0
        expect(Screen.read().rows('R')[0]).toBe('› 3 KCCC  A');
    });

    it('drops the number of the target after it leaves FPL 0 (#552)', async () => {
        const {kaaa, abc} = dtWorld();
        const kccc = airport('KCCC', 47.1, 10.5);
        const unit = await bootOnAct([kaaa, abc, kccc], [kaaa, abc, kccc]);
        await unit.panel.directTo('KCCC', {waitMs: 2000});
        await unit.panel.selectPage('R', 'ACT');
        expect(Screen.read().rows('R')[0]).toBe('› 3 KCCC  A'); // precondition: in FPL 0

        unit.props.memory.fplPage.flightplans[0].deleteLeg(2);
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(-1); // precondition: outside FPL 0
        expect(Screen.read().rows('R')[0]).toBe('›   KCCC  A');
    });

    it('drops the number of the target after it leaves FPL 0 with a waypoint after it (#552)', async () => {
        const {kaaa, abc} = dtWorld();
        const kccc = airport('KCCC', 47.1, 10.5);
        const kddd = airport('KDDD', 47.3, 10.5);
        const unit = await bootOnAct([kaaa, abc, kccc, kddd], [kaaa, abc, kccc, kddd]);
        await unit.panel.directTo('KCCC', {waitMs: 2000});
        await unit.panel.selectPage('R', 'ACT');
        expect(Screen.read().rows('R')[0]).toBe('› 3 KCCC  A'); // precondition: in FPL 0

        unit.props.memory.fplPage.flightplans[0].deleteLeg(2);
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(-1); // precondition: outside FPL 0
        expect(fplIdents(unit)).toEqual(['KAAA', 'ABC', 'KDDD']); // precondition: FPL 0 still has a waypoint 3, KDDD
        expect(Screen.read().rows('R')[0]).toBe('›   KCCC  A');
    });

    // A copy of the target inserted in front of it takes the page's index: the number still fits a KCCC, but no longer the
    // copy the page showed, which moved to waypoint 4 (found in the final review of #552)
    it('shows the new number of the target after a copy of it is inserted in front (#552)', async () => {
        const {kaaa, abc} = dtWorld();
        const kccc = airport('KCCC', 47.1, 10.5);
        const unit = await bootOnAct([kaaa, abc, kccc], [kaaa, abc, kccc]);
        await unit.panel.directTo('KCCC', {waitMs: 2000});
        await unit.panel.selectPage('R', 'ACT');
        expect(Screen.read().rows('R')[0]).toBe('› 3 KCCC  A'); // precondition: in FPL 0

        insertLeg(unit, 2, kccc);
        await vi.advanceTimersByTimeAsync(3000);

        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(3); // precondition: the Direct To moved with its copy
        expect(Screen.read().rows('R')[0]).toBe('› 4 KCCC  A');
    });

    // With the page and the unit both outside the plan the page's index fits, so the page must not rebuild, and fall back
    // to ACT 1, on every tick
    it('keeps its sub-page for a Direct To outside the plan (#552)', async () => {
        const {kaaa, abc} = dtWorld();
        const kccc = airport('KCCC', 47.1, 10.5);
        const unit = await bootOnAct([kaaa, abc], [kaaa, abc, kccc]);
        await unit.panel.directTo('KCCC', {waitMs: 2000});
        await unit.panel.selectPage('R', 'ACT');
        await unit.panel.inner('R', 1);
        expect(Screen.read().status().right).toBe('ACT 2'); // precondition

        await vi.advanceTimersByTimeAsync(3000);

        expect(Screen.read().status().right).toBe('ACT 2');
        expect(Screen.read().rows('R')[0]).toBe('›   KCCC  A');
    });
});

describe('ACT page without an active waypoint', () => {
    async function bootWithoutPlan(): Promise<HeadlessUnit> {
        const unit = await bootUnit({facilities: [airport('KAAA', 47.0, 10.0)], position: {lat: 47.1, lon: 10.0}});
        await settle(unit);
        await vi.advanceTimersByTimeAsync(6000); // the boot page is SUP: its own NO SUP WPTS is gone after 5 s (3-10)
        return unit;
    }

    // The setup sibling of the test below: without a plan the page shows NO ACTIVE WAYPOINT, and the boot has left no
    // message on the status line. 4-10 does not describe the state; the source is the code's reference, a video of a real
    // unit (https://youtu.be/Q6m7_CVGPCg?t=19, cited in ActPage.tsx), as for the f95d1d7 tests above
    it('shows NO ACTIVE WAYPOINT when there is no plan (video of a real unit, youtu.be/Q6m7_CVGPCg)', async () => {
        const unit = await bootWithoutPlan();
        expect(Screen.read().status().mode).toMatch(/^enr-leg/); // precondition: no message left from the boot

        await unit.panel.selectPage('R', 'ACT');

        expect(Screen.read().rows('R')[2]).toBe('NO ACTIVE  ');
        expect(Screen.read().rows('R')[4]).toBe('WAYPOINT   ');
        expect(unit.errors).toEqual([]);
    });

    // C-2: NO SUP WPTS belongs to selecting the SUP page type when there are no supplemental waypoints, and the KLN 89
    // trainer, 2026-10-07: ACT with nothing active shows its text and posts no message. The ACT page builds a
    // SupPage as the placeholder behind NO ACTIVE WAYPOINT, which must not post it
    it('does not post NO SUP WPTS (C-2, the KLN 89 trainer, 2026-10-07, #293)', async () => {
        const unit = await bootWithoutPlan();
        const messages = collectStatusMessages(unit);

        await unit.panel.selectPage('R', 'ACT');

        expect(Screen.read().rows('R')[2]).toBe('NO ACTIVE  ');
        expect(messages).toEqual([]);
        expect(Screen.read().status().mode).toMatch(/^enr-leg/);
    });

    // NO ACTIVE WAYPOINT shows no field, so CRSR has nothing to turn on, as on every page without cursor fields (3-6:
    // the cursor goes to the fields of a page). The SupPage placeholder behind the text has USER POS? and PRES POS?,
    // which must not take the cursor nor the ENT, and ENT must create no waypoint
    it('does not turn on the cursor and ignores ENT (#492)', async () => {
        const unit = await bootWithoutPlan();
        await unit.panel.selectPage('R', 'ACT');

        await unit.panel.cursor('R');

        const status = Screen.read().status();
        expect(status.right).toBe('ACT');
        expect(status.mode.split(' ')).not.toContain('ent');

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('R')[2]).toBe('NO ACTIVE  ');
        expect(Screen.read().status().right).toBe('ACT');
        expect(unit.errors).toEqual([]);
    });
});

/** The ACT page of KPRC (approachWorld(), FPL 0 ENRAA, KPRC), then the inner knob one click back to ACT 8 */
async function bootOnAct8(): Promise<HeadlessUnit> {
    const w = approachWorld();
    const unit = await bootUnit({
        facilities: w.facilities, position: w.north(70), storage: savedFlightplan(0, [w.enraa, w.kprc]),
        panelXml: panelXml(APR_ARM_SWITCH),
    });
    await settle(unit);
    await unit.panel.selectPage('R', 'ACT');
    await unit.panel.inner('R', -1);
    return unit;
}

describe('ACT 8 (6-4)', () => {
    /** KPRC of approachWorld() with its RNAV 18 approach given a second IAF, IAFAB, west of IAFAA */
    function twoIafs() {
        const w = approachWorld();
        const at = pointFrom(w.iafaa, 270, 5);
        const iafab = intersection('IAFAB', at.lat, at.lon);
        const rnav18 = approach({
            type: ApproachType.APPROACH_TYPE_RNAV, runway: '18',
            transitions: [
                {name: 'IAFAA', legs: [Leg.IF(w.iafaa, FixTypeFlags.IAF), Leg.TF(w.ifaaa)]},
                {name: 'IAFAB', legs: [Leg.IF(iafab, FixTypeFlags.IAF), Leg.TF(w.ifaaa)]},
            ],
            final: [Leg.IF(w.ifaaa), Leg.TF(w.fafaa, FixTypeFlags.FAF), Leg.TF(w.mapaa, FixTypeFlags.MAP)],
        });
        const kprc = withProcedures(w.kprc, {approaches: [rnav18]});
        return {
            facilities: [kprc, w.enraa, w.iafaa, iafab, w.ifaaa, w.fafaa, w.mapaa], position: w.north(70),
            storage: savedFlightplan(0, [w.enraa, kprc]),
        };
    }

    // 6-4: approaches are selected from APT 8 or from ACT 8 of the airport. With KPRC the active waypoint, ACT 8 is its
    // approach list; ENT on the approach (its one IAF is taken without a question), ENT on LOAD IN FPL loads it in front
    // of KPRC (6-5, step 8)
    it('loads the approach of the active airport into FPL 0', async () => {
        const unit = await bootOnAct8();
        expect(Screen.read().status().right).toBe('ACT 8'); // precondition

        await unit.panel.cursor('R');
        await unit.panel.ent();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);

        expect(fplIdents(unit)).toEqual(['ENRAA', 'IAFAA', 'IFAAA', 'FAFAA', 'SDFAA', 'MAPAA', 'KPRC']);
        expect(unit.errors).toEqual([]);
    });

    // 6-4 step 5 and figure 6-4: an approach with several IAFs asks for one in a list (ACT 8 as well as APT 8), under the
    // name of the approach, the IAFs numbered from the fifth cell on
    it('lists the IAFs of the approach after ENT on it', async () => {
        const w = twoIafs();
        const unit = await bootUnit({...w, panelXml: panelXml(APR_ARM_SWITCH)});
        await settle(unit);
        await unit.panel.selectPage('R', 'ACT');
        await unit.panel.inner('R', -1);
        expect(Screen.read().status().right).toBe('ACT 8'); // precondition

        await unit.panel.cursor('R');
        await unit.panel.ent(); // RNAV 18

        expect(Screen.read().rows('R')).toEqual([
            'R18-KPRC   ',
            'IAF 1 IAFAA',
            '    2 IAFAB',
            '           ',
            '           ',
            '           ',
        ]);
    });

    // A photo of a real unit (reference-photos-index.md, 2M2-appch-select.webp, high confidence) shows ACT 8 with the ACT
    // header in its first row (arrow, ident, type letter A) and the approaches from the second row; figure 4-39 shows the
    // same header on ACT 3
    it('shows the ACT header in the first row (photo 2M2-appch-select.webp, 4-10, #295)', async () => {
        await bootOnAct8();

        expect(Screen.read().rows('R')[0]).toBe('› 2 KPRC  A');
        expect(Screen.read().rows('R')[1]).toBe(' 1 RNAV 18 ');
    });

    // A photo of a real unit (reference-photos-index.md, 2M2-appch-select.webp, high confidence) shows ACT 8 during a
    // Direct To: the arrow and the ident with no number between them, and the type letter A
    it('shows the ACT header without a number during a Direct To (photo 2M2-appch-select.webp, 4-10, #295)', async () => {
        const w = approachWorld();
        const unit = await bootUnit({
            facilities: w.facilities, position: w.north(70), storage: savedFlightplan(0, [w.enraa]),
            panelXml: panelXml(APR_ARM_SWITCH),
        });
        await settle(unit);
        await unit.panel.directTo('KPRC', {waitMs: 2000});
        await unit.panel.selectPage('R', 'ACT');
        await unit.panel.inner('R', -1);

        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(-1); // precondition: outside FPL 0
        expect(Screen.read().status().right).toBe('ACT 8'); // precondition
        expect(Screen.read().rows('R')[0]).toBe('›   KPRC  A');
        expect(Screen.read().rows('R')[1]).toBe(' 1 RNAV 18 ');
    });
});

describe('ACT 8 (characterization)', () => {
    // The approach list under the header row; the header row itself is held by the #295 tests above
    it('shows the approach list of the active airport', async () => {
        const unit = await bootOnAct8();

        expect(unit.errors).toEqual([]);
        expect(Screen.read().status().right).toBe('ACT 8');
        expect(Screen.read().rows('R').slice(1)).toMatchInlineSnapshot(`
          [
            " 1 RNAV 18 ",
            "           ",
            "           ",
            "           ",
            "           ",
          ]
        `);
    });
});

/** The ACT page of KPRC in sidStarWorld() (the SID DEP1, the STARs ARR1 and ARR2), FPL 0 ENRAA, KPRC with KPRC active */
async function bootOnActWithSidStar(): Promise<HeadlessUnit> {
    const w = sidStarWorld({sids: ['DEP1'], stars: true});
    const [kprc, enraa] = w.facilities;
    const unit = await bootUnit({
        facilities: w.facilities, position: w.position, storage: savedFlightplan(0, [enraa, kprc]),
        // The inner knob passes ACT 8, which needs the approach arm switch (3-49, #133)
        panelXml: panelXml(APR_ARM_SWITCH),
    });
    await settle(unit);
    await unit.panel.selectPage('R', 'ACT');
    expect(Screen.read().rows('R')[0]).toBe('› 2 KPRC  A'); // precondition: the ACT page of the active KPRC
    return unit;
}

describe('ACT 7 (characterization)', () => {
    // Backwards from ACT 1 the inner knob passes ACT 8, then the two ACT 7 pages of an airport with SIDs and STARs: the
    // STAR page, then the SID page. Both keep the ACT header row (arrow, position in FPL 0, ident, type letter)
    it('shows the STAR and the SID page of the active airport under the ACT header', async () => {
        const unit = await bootOnActWithSidStar();
        await unit.panel.inner('R', -2);
        const starPage = [Screen.read().status().right, ...Screen.read().rows('R')];
        await unit.panel.inner('R', -1);
        const sidPage = [Screen.read().status().right, ...Screen.read().rows('R')];

        expect(starPage).toEqual(['ACT+7', '› 2 KPRC  A', 'SELECT STAR', ' 1 ARR1    ', ' 2 ARR2    ', '           ', '           ']);
        expect(sidPage).toEqual(['ACT+7', '› 2 KPRC  A', 'SELECT SID ', ' 1 DEP1    ', '           ', '           ', '           ']);
        expect(unit.errors).toEqual([]);
    });

    // The cursor comes on the first SID; ENT on it, the runway 09, the transition TRNAA and LOAD IN FPL put the SID's
    // waypoints after KPRC, which FPL 0 already holds, so no question to add the airport comes. FPL 0 comes up on the
    // left, and the right page stays on ACT 7 of KPRC
    it('loads a SID into FPL 0 after the active airport and stays on ACT 7', async () => {
        const unit = await bootOnActWithSidStar();
        await unit.panel.inner('R', -3);
        expect(Screen.read().rows('R')[1]).toBe('SELECT SID '); // precondition

        await unit.panel.cursor('R');
        await unit.panel.ent(); // DEP1
        await unit.panel.ent(); // runway 09
        await unit.panel.ent(); // transition TRNAA
        await unit.panel.ent(); // LOAD IN FPL
        await vi.advanceTimersByTimeAsync(1000);

        const legs = unit.props.memory.fplPage.flightplans[0].getLegs().map(l => [l.wpt.icaoStruct.ident, l.type]);
        expect(legs).toEqual([
            ['ENRAA', KLNLegType.USER], ['KPRC', KLNLegType.USER],
            ['SIDAA', KLNLegType.SID], ['SIDAB', KLNLegType.SID], ['TRNAA', KLNLegType.SID],
        ]);
        expect(Screen.read().status().left).toBe('FPL 0');
        expect(Screen.read().status().right).toBe('ACT+7');
        expect(Screen.read().rows('R').slice(0, 3)).toEqual(['› 2 KPRC  A', 'SELECT SID ', ' 1 DEP1    ']);
        expect(unit.errors).toEqual([]);
    });
});


// #490: the entry waypoint the unit makes for a DME arc (6-17) carries its arc VOR, radial and distance, but no source
// says its page shows them; the maintainer ruled that the unit treats it as any other waypoint, so its page shows the
// nearest VOR (5-19 note). The KLN 89 trainer could not tell the two apart (2026-11-26: at its arc fixes the arc VOR was
// also the nearest). NER lies 3 NM north of the entry D225J, which is 10 NM from the arc VOR ABC
describe('ACT page of a DME arc entry (#490, #542)', () => {
    it('characterization: shows the nearest VOR, not the arc VOR, for the arc entry waypoint (5-19, #490)', async () => {
        const w = arcWorld();
        const ner = pointFrom(w.at(225, 10), 0, 3);
        const unit = await bootUnit({
            facilities: [...w.facilities, vor('NER', ner.lat, ner.lon)], position: w.at(225, 10),
            storage: savedFlightplan(0, [w.kprc]), panelXml: panelXml(APR_ARM_SWITCH),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        expect(fplIdents(unit)).toEqual(['D225J', 'ARCEN', 'FAFAA', 'MAPAA', 'KPRC']); // precondition

        await unit.panel.selectPage('R', 'ACT  ');
        await unit.panel.scan();
        await unit.panel.inner('R', -1); // from the active ARCEN back to the entry
        await unit.panel.scan();
        await vi.advanceTimersByTimeAsync(9000); // the search for the nearest VOR (REF_CALCULATION_TIME)

        expect(Screen.read().rows('R')[0]).toContain('D225J'); // precondition: the arc entry
        expect(Screen.read().rows('R')[1]).toBe('REF:  NER  ');
    });

    // 4-10, the KLN 89 trainer, 2026-11-26: the intercept is a terminal waypoint, shown with T like TERMA above. Its page
    // is that of a waypoint that is no user waypoint: the cursor finds no RAD, DIS, LAT and LON field on it
    it('shows the DME arc entry as a terminal waypoint with no position field under the cursor, with the letter I of the en-route IAF it replaces (4-10, the KLN 89 trainer, 2026-11-26 and 2026-11-28, #542)', async () => {
        const w = arcWorld();
        const unit = await bootUnit({
            facilities: w.facilities, position: w.at(225, 10),
            storage: savedFlightplan(0, [w.kprc]), panelXml: panelXml(APR_ARM_SWITCH),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        expect(fplIdents(unit)).toEqual(['D225J', 'ARCEN', 'FAFAA', 'MAPAA', 'KPRC']); // precondition

        await unit.panel.selectPage('R', 'ACT  ');
        await unit.panel.scan();
        await unit.panel.inner('R', -1); // from the active ARCEN back to the entry
        await unit.panel.scan();
        await vi.advanceTimersByTimeAsync(9000);

        expect(Screen.read().rows('R')[0]).toBe('  1 D225J I');

        await unit.panel.cursor('R');
        const rows: (number | null)[] = [];
        for (let i = 0; i < 8; i++) {
            try {
                rows.push(unit.panel.focused('R').row);
            } catch {
                rows.push(null); // no field has the cursor
            }
            await unit.panel.outer('R', 1);
        }
        expect(rows.filter(r => r !== null && r >= 2 && r <= 5)).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    // 4-10, 6-16, the KLN 89 trainer, 2026-11-28: the entry takes the letter of the fix it replaces; after the coded
    // terminal IAF AR12J it is T (the trainer showed T for D028Ui after the IAF D104U)
    it('shows T for the DME arc entry that replaces a coded terminal IAF (4-10, the KLN 89 trainer, 2026-11-28, #542)', async () => {
        const w = arcWorld();
        const coded = intersection('AR12J', w.arcbg.lat, w.arcbg.lon, {airport: 'KPRC'});
        const kprc = withProcedures(airport('KPRC', 47.0, 8.0), {
            approaches: [approach({
                type: ApproachType.APPROACH_TYPE_RNAV, runway: '27',
                transitions: [{
                    name: 'AR12J', legs: [
                        Leg.IF(coded, FixTypeFlags.IAF),
                        Leg.AF(w.arcen, w.abc, {radiusNm: 10, fromRadial: 270, toRadial: 180, turn: LegTurnDirection.Left}),
                        Leg.TF(w.fafaa, FixTypeFlags.FAF),
                    ],
                }],
                final: [Leg.TF(w.mapaa, FixTypeFlags.MAP)],
            })],
        });
        const unit = await bootUnit({
            facilities: [kprc, w.abc, coded, w.arcen, w.fafaa, w.mapaa], position: w.at(225, 10),
            storage: savedFlightplan(0, [kprc]), panelXml: panelXml(APR_ARM_SWITCH),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        expect(fplIdents(unit)).toEqual(['D225J', 'ARCEN', 'FAFAA', 'MAPAA', 'KPRC']); // precondition

        await unit.panel.selectPage('R', 'ACT  ');
        await unit.panel.scan();
        await unit.panel.inner('R', -1); // from the active ARCEN back to the entry
        await unit.panel.scan();
        await vi.advanceTimersByTimeAsync(9000);

        expect(Screen.read().rows('R')[0]).toBe('  1 D225J T');
    });

    // 5-20: OTH 3 lists the user waypoints, and the entry is none of them
    it('keeps the DME arc entry out of the user waypoints (OTH 3, 5-20, #542)', async () => {
        const w = arcWorld();
        const unit = await bootUnit({
            facilities: w.facilities, position: w.at(225, 10),
            storage: savedFlightplan(0, [w.kprc]), panelXml: panelXml(APR_ARM_SWITCH),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        expect(fplIdents(unit)).toEqual(['D225J', 'ARCEN', 'FAFAA', 'MAPAA', 'KPRC']); // precondition

        expect(userWaypoints(unit)).toEqual([]);
    });
});
