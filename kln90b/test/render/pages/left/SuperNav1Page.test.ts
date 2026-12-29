import {describe, expect, it, vi} from 'vitest';
import {bootUnit, HeadlessUnit, moveAircraft, moveUntilCalcTick, settle} from '../../../harness/boot';
import {airport} from '@klncore/testing/navdata/builders';
import {activeIdent} from '../../../harness/readers';
import {hold} from '../../../harness/navState';
import {Screen} from '../../../harness/render/screen';
import {variationNear} from '../../../harness/fixtures';
import {APR_ARM_SWITCH, NO_OBS, panelXml} from '../../../harness/panelXml';
import {savedFlightplan} from '../../../harness/storage';
import {pointFrom} from '@klncore/testing/flight/geo';
import {approachWorld} from '../../../harness/fixtures';
import {NavMode} from '../../../../src/data/VolatileMemory';
import {SuperNav1Page} from '../../../../src/pages/left/SuperNav1Page';

// The world of Nav1Page.test.ts: KDDD, with KAAA 200 NM west of it on the great circle that leaves KDDD on 270 true
const KDDD = airport('KDDD', 47.0, 9.0);
const KAAA = airport('KAAA', pointFrom(KDDD, 270, 200).lat, pointFrom(KDDD, 270, 200).lon);
const west = (nm: number) => pointFrom(KDDD, 270, nm);

/** NAV 1 on both sides: Super NAV 1 */
async function superNav1(unit: HeadlessUnit): Promise<void> {
    await unit.panel.selectPage('L', 'NAV 1');
    await unit.panel.selectPage('R', 'NAV 1');
    await vi.advanceTimersByTimeAsync(1000);
    expect(unit.overlay()).toBeInstanceOf(SuperNav1Page);
}

/**
 * The approach of approachWorld() loaded, the aircraft 20 NM north of KPRC on the way from ENRAA to the IAF IAFAA, which
 * is the active waypoint
 */
async function onApproach(): Promise<HeadlessUnit> {
    const w = approachWorld();
    const unit = await bootUnit({
        facilities: w.facilities, position: w.north(20), storage: savedFlightplan(0, [w.enraa, w.kprc]),
        panelXml: panelXml(APR_ARM_SWITCH),
    });
    await settle(unit);
    await unit.panel.loadProcedure('APT 8');
    expect(activeIdent(unit)).toBe('IAFAA'); // Precondition
    return unit;
}

/** On the leg KAAA to KDDD, `nm` west of KDDD at `groundspeedKt`, Super NAV 1 shown */
async function onLeg(nm: number, groundspeedKt: number, magvar: number | ((lat: number, lon: number) => number) = 0, xml?: string): Promise<HeadlessUnit> {
    const unit = await bootUnit({
        facilities: [KAAA, KDDD], position: west(nm + 5), magvar, panelXml: xml, storage: savedFlightplan(0, [KAAA, KDDD]),
    });
    await settle(unit);
    await superNav1(unit);
    await moveAircraft(unit, west(nm), {groundspeedKt, trackTrue: 90});
    await vi.advanceTimersByTimeAsync(1000);
    return unit;
}

/** The six rows of the page as they are drawn, with their blanks (Screen.pageRows trims them) */
const untrimmedRows = () => [0, 1, 2, 3, 4, 5].map(i => Screen.read().row(i));

describe('Super NAV 1 page (characterization)', () => {
    it('spreads the NAV 1 data over the whole screen on an FPL 0 leg', async () => {
        await onLeg(64.8, 145);

        expect(untrimmedRows()).toMatchInlineSnapshot(`
          [
            "      KAAA ›KDDD       ",
            " Ш Ш Ш Ш Ш Ў Ш Ш Ш Ш Ш ",
            "DIS  64.8nm   ETE   :27",
            "GS    145kt   BRG  089°",
            "                       ",
            "                       ",
          ]
        `);
    });

    // The code leaves the suffix of the IAF off NAV 1 and shows it on Super NAV 1 (the test below)
    it('shows the active waypoint of an approach without a suffix on NAV 1', async () => {
        const unit = await onApproach();

        await unit.panel.selectPage('L', 'NAV 1');
        expect(Screen.read().rows('L')[0]).toBe('ENRAA›IAFAA');
    });
});

describe('Super NAV 1 page', () => {
    // 3-32: Super NAV 1 holds the data of NAV 1. 5-7, figure 5-21: 64.8 NM from the active waypoint at 145 kt it shows
    // DIS 64.8nm, GS 145kt and ETE :27 (26.8 minutes). BRG to KDDD is 088.8 true (worked by hand, see Nav1Page.test.ts).
    it('shows DIS, ETE, GS and BRG as in the manual\'s VNAV example (3-32, 5-7)', async () => {
        await onLeg(64.8, 145);

        const rows = untrimmedRows();
        expect(rows[2]).toBe('DIS  64.8nm   ETE   :27');
        expect(rows[3]).toBe('GS    145kt   BRG  089°');
    });

    // 3-32 holds the data of NAV 1, and 5-44 says everything is referenced to true north only outside the coverage area,
    // so inside it the bearing is magnetic. At a variation of 10 degrees east the 088.8 true bearing of the example reads 079
    it('shows BRG magnetic (3-32, 5-44)', async () => {
        await onLeg(64.8, 145, 10);

        expect(untrimmedRows()[3]).toBe('GS    145kt   BRG  079°');
    });

    // 5-7, 3-32: an ETE under an hour has no hour digit and shows the minutes to the cell. 60 NM at 80 kt is 45 minutes
    it('shows an ETE of 45 minutes without an hour digit (5-7, 3-32)', async () => {
        await onLeg(60, 80);

        expect(untrimmedRows()[2]).toBe('DIS  60.0nm   ETE   :45');
    });

    // 6-6: the waypoint suffixes (-i for the IAF) show on FPL 0, Super NAV 5 and Super NAV 1. The aircraft is on the way
    // from ENRAA to the IAF IAFAA of the approach
    it('shows the IAF suffix of the active waypoint (6-6)', async () => {
        const unit = await onApproach();

        await superNav1(unit);
        // The font draws the -i suffix as one glyph on the code point à (ProcedureTexts' getWptSuffix)
        expect(Screen.read().row(0).split('›')[1].trimEnd()).toBe('IAFAAà');
    });

    // The setup sibling of the #227 test: a direct-to KDDD, Super NAV 1 shown, the arrow before KDDD
    it('shows the active waypoint after the arrow on a direct-to (3-32)', async () => {
        const unit = await directToKddd();

        expect(unit.props.memory.navPage.activeWaypoint.isDctNavigation()).toBe(true);
        expect(Screen.read().row(0).split('›')[1].trimEnd()).toBe('KDDD');
    });

    // 3-31 (figure 3-97), 3-32 and figure 5-21: on a direct-to the Direct To symbol stands directly in front of the
    // waypoint (the font's d plus the arrow). Until #227 the code padded the d to five cells, four cells away from the arrow.
    it('draws the Direct To symbol directly in front of the waypoint (3-31, figure 3-97, 3-32, #227)', async () => {
        await directToKddd();

        expect(Screen.read().row(0).trimEnd()).toMatch(/d›KDDD$/);
    });
});

describe('Super NAV 1 page in OBS mode (characterization, #371)', () => {
    // Super NAV 1 holds the data of NAV 1 (3-32), whose bearing the KLN 89 trainer showed at the waypoint with the
    // variation of the waypoint in OBS mode (2026-10-25); the Super NAV 1 follows by analogy. The variation is 10 E
    // within 1 NM of KDDD and 0 elsewhere: BRG 089 in LEG mode (088.8 true), 080 in OBS mode (090.0 true at KDDD)
    it('characterization: shows the bearing at the waypoint with the variation of the waypoint, 080', async () => {
        const unit = await onLeg(64.8, 145, variationNear(KDDD, 10), panelXml(NO_OBS));
        expect(untrimmedRows()[3]).toBe('GS    145kt   BRG  089°'); // Precondition: LEG mode

        await unit.panel.obsMode(); // The OBS key shows MOD 2 on the left
        await superNav1(unit);

        expect(unit.props.memory.navPage.navmode).toBe(NavMode.ENR_OBS);
        expect(untrimmedRows()[3]).toBe('GS    145kt   BRG  080°');
    });
});

/** Boots 30 NM west of KDDD, makes a direct-to KDDD from the DIR page, then shows Super NAV 1 */
async function directToKddd(): Promise<HeadlessUnit> {
    const unit = await bootUnit({
        facilities: [KAAA, KDDD], position: west(30), storage: savedFlightplan(0, [KAAA, KDDD]),
    });
    await settle(unit);
    await unit.panel.directTo('KDDD');
    await unit.panel.selectPage('L', 'NAV 1'); // NAV 1 is on the right already
    await vi.advanceTimersByTimeAsync(1000);
    expect(unit.overlay()).toBeInstanceOf(SuperNav1Page);
    return unit;
}

/**
 * The approach of approachWorld() loaded, a Direct To the FAF FAFAA from its FPL 0 row (cursor on the row, D->, ENT, ENT)
 * and the approach deleted (CLR on the header, ENT on DELETE APR?). The Direct To stays, off the plan (6-7)
 */
async function directToFafThenDeleteApproach(): Promise<HeadlessUnit> {
    const unit = await onApproach();
    await unit.panel.selectPage('L', 'FPL 0');
    await unit.panel.cursor('L');
    await unit.panel.cursorTo('L', 'FAFAAá');
    await unit.panel.dct();
    await unit.panel.ent();
    await unit.panel.ent();
    await vi.advanceTimersByTimeAsync(1000);
    expect(activeIdent(unit)).toBe('FAFAA'); // Preconditions: the Direct To is active
    expect(unit.props.memory.navPage.activeWaypoint.isDctNavigation()).toBe(true);

    await unit.panel.selectPage('L', 'FPL 0');
    await unit.panel.cursor('L');
    await unit.panel.cursorTo('L', 'CHANGE APR?');
    await unit.panel.clr();
    expect(unit.panel.focused('L').text.trim()).toBe('DELETE APR?');
    await unit.panel.ent();
    await vi.advanceTimersByTimeAsync(1000);
    expect(activeIdent(unit)).toBe('FAFAA'); // The Direct To survives the delete
    expect(unit.props.memory.navPage.activeWaypoint.isDctNavigation()).toBe(true);
    await unit.panel.cursor('L'); // Cursor off, so that the pages can be selected
    return unit;
}

// 6-6, 6-7: the suffix glyphs belong to the approach's waypoints. A Direct To to the FAF stays after DELETE APR, but the
// waypoint is then no approach waypoint, and Super NAV 1 draws it without the FAF glyph (#587)
describe('Super NAV 1 page after the approach is deleted under a Direct To (6-6, 6-7)', () => {
    it('shows the Direct To waypoint without the approach suffix (6-6, 6-7, #587)', async () => {
        const unit = await directToFafThenDeleteApproach();
        await superNav1(unit);

        expect(Screen.read().row(0).split('\u203a')[1].trimEnd()).toBe('FAFAA');
    });
});

// As NAV 1's (Nav1Page.test.ts), the same bar over the whole screen
describe('Super NAV 1, the deviation bar between two calculations (#643)', () => {
    it('moves with every display tick, while DIS stands still', async () => {
        const unit = await onLeg(30, 360);
        unit.props.memory.navPage.cdiScale.click(true);
        unit.props.memory.navPage.cdiScale.click(true);
        await moveUntilCalcTick(unit, west(30), {groundspeedKt: 360, trackTrue: 135});
        await vi.advanceTimersByTimeAsync(250);
        const before = untrimmedRows();
        await vi.advanceTimersByTimeAsync(250);
        const after = untrimmedRows();

        expect(after[2]).toBe(before[2]); // Precondition: no calculation between the two
        expect(after[1]).not.toBe(before[1]);
    });

    it('is built with the carried cross track', async () => {
        const unit = await onLeg(30, 360);
        hold(unit.props.memory.navPage, 'xtkToActive', 0.2);
        hold(unit.props.memory.navPage, 'xtkCarried', 0.1);

        expect(new SuperNav1Page(unit.props).children.get('cdi').deviation).toBe(0.1);
    });
});
