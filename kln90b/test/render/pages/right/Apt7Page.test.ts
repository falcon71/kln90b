import {describe, expect, it, vi} from 'vitest';
import {AirportFacility, Facility, FixTypeFlags, LegTurnDirection, Procedure} from '@microsoft/msfs-sdk';
import {BootOptions, bootUnit, HeadlessUnit, moveAircraft, NEAREST_SEARCH_WAIT_MS, settle} from '../../../harness/boot';
import {APR_ARM_SWITCH, panelXml} from '../../../harness/panelXml';
import {Screen} from '../../../harness/render/screen';
import {approachWorld, arcStarWorld, sidStarWorld} from '../../../harness/fixtures';
import {pointFrom} from '@klncore/testing/flight/geo';
import {airport, intersection, vor} from '@klncore/testing/navdata/builders';
import {approach, Leg, sid, star, withProcedures} from '@klncore/testing/navdata/procedures';
import {savedFlightplan} from '../../../harness/storage';
import {fplIdents, messages} from '../../../harness/readers';
import {KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {collectStatusMessages} from '../../../harness/statusLine';
import {EVT_CLR} from '../../../../src/HEvents';
import {MainPage} from '../../../../src/pages/MainPage';
import {MakeRoomPage} from '../../../../src/pages/left/MakeRoomPage';
import {blinkCycle} from '../../../harness/render/blink';

const rows = (side: 'L' | 'R') => Screen.read().half(side).split('\n').map(r => r.trimEnd());

// Invented fixes, as in test/render/harness/procedures.test.ts
const iafaa = intersection('IAFAA', 47.3, 7.7);
const ifaaa = intersection('IFAAA', 47.2, 7.8);
const fafaa = intersection('FAFAA', 47.1, 7.9);
const mapaa = intersection('MAPAA', 47.0, 8.0);
const mahaa = intersection('MAHAA', 47.0, 8.3);
const depaa = intersection('DEPAA', 47.0, 8.2);
const enraa = intersection('ENRAA', 47.0, 8.4);
const abc = vor('ABC', 47.5, 8.5);

describe('APT 7 page after a waypoint confirmation page (80631c8)', () => {
    // 3-14: the right side returns to the page that was shown before the waypoint confirmation page. 3-49: the text of an
    // empty database appears only for an airport without procedures; KPRC has a SID.
    it('shows the SID list again, not NO SID/STAR, once the confirmation page is gone', async () => {
        const kprc = withProcedures(airport('KPRC', 47.0, 8.0), {
            approaches: [approach({
                type: ApproachType.APPROACH_TYPE_RNAV, runway: '27',
                transitions: [{name: 'IAFAA', legs: [Leg.IF(iafaa, FixTypeFlags.IAF), Leg.TF(ifaaa, FixTypeFlags.IF)]}],
                final: [Leg.IF(ifaaa, FixTypeFlags.IF), Leg.TF(fafaa, FixTypeFlags.FAF), Leg.TF(mapaa, FixTypeFlags.MAP)],
                missed: [Leg.CA(270), Leg.DF(mahaa), Leg.HM(mahaa, 90, LegTurnDirection.Right, FixTypeFlags.MAHP)],
            })],
            departures: [sid('DEP1', {runways: [{runway: '27', legs: [Leg.CA(270), Leg.DF(depaa)]}], common: [Leg.TF(enraa)]})],
        });
        const unit = await bootUnit({
            facilities: [kprc, iafaa, ifaaa, fafaa, mapaa, mahaa, depaa, enraa, abc],
            position: {lat: 47, lon: 8},
            storage: savedFlightplan(0, [kprc]),
        });
        await settle(unit);
        await unit.panel.selectPage('R', 'APT 7');
        expect(rows('R').slice(0, 3)).toEqual([' KPRC', 'SELECT SID', ' 1 DEP1']);

        await unit.panel.appendToFpl0(['ABC']); // the confirmation page is pushed on the right side and popped by the second ENT
        await vi.advanceTimersByTimeAsync(1000);

        // The confirmation happened: ABC is in FPL 0
        expect(fplIdents(unit)).toEqual(['KPRC', 'ABC']);
        expect(Screen.read().status().right).toBe('APT 7');
        expect(rows('R').slice(0, 3)).toEqual([' KPRC', 'SELECT SID', ' 1 DEP1']);
        expect(Screen.read().text()).not.toContain('NO SID/STAR');
    });
});

/** The question both units show before a procedure replaces the one in FPL 0: the right cursor stands on APPROVE? (#274) */
const asksApprove = (unit: HeadlessUnit): boolean => {
    try {
        return unit.panel.focused('R').text.trim() === 'APPROVE?';
    } catch (e) {
        // No field under the cursor: no question. Any other state (several focused runs) is no answer and throws
        if (e instanceof Error && e.message.includes('found 0')) {
            return false;
        }
        throw e;
    }
};

const fpl0Legs = (unit: HeadlessUnit) => unit.props.memory.fplPage.flightplans[0].getLegs().map(l => [l.wpt.icaoStruct.ident, l.type]);

describe('APT 7 putting a procedure into FPL 0', () => {
    // 6-23: the STAR goes in front of the airport. That it also goes in front of an approach already loaded is inferred
    // from the flying order (the approach follows the STAR)
    it('puts a STAR in front of an approach that FPL 0 already holds (6-23)', async () => {
        const w = approachWorld();
        const east = (nm: number) => pointFrom(w.mapaa, 90, nm);
        const straa = intersection('STRAA', east(30).lat, east(30).lon);
        const strab = intersection('STRAB', east(12).lat, east(12).lon);
        const kprc = withProcedures(w.kprc, {approaches: [...w.kprc.approaches], arrivals: [star('ARR1', {common: [Leg.IF(straa), Leg.TF(strab)]})]});
        const unit = await bootUnit({
            facilities: [kprc, w.enraa, w.iafaa, w.ifaaa, w.fafaa, w.sdfaa, w.mapaa, straa, strab], position: w.north(40),
            panelXml: panelXml(APR_ARM_SWITCH),
            storage: savedFlightplan(0, [w.enraa, kprc]),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        // Precondition: the approach is in FPL 0
        expect(fpl0Legs(unit)).toEqual([
            ['ENRAA', KLNLegType.USER], ['IAFAA', KLNLegType.APP], ['IFAAA', KLNLegType.APP], ['FAFAA', KLNLegType.APP],
            ['SDFAA', KLNLegType.APP], ['MAPAA', KLNLegType.APP], ['KPRC', KLNLegType.USER],
        ]);

        await unit.panel.loadProcedure('APT 7');

        expect(fpl0Legs(unit)).toEqual([
            ['ENRAA', KLNLegType.USER], ['STRAA', KLNLegType.STAR], ['STRAB', KLNLegType.STAR],
            ['IAFAA', KLNLegType.APP], ['IFAAA', KLNLegType.APP], ['FAFAA', KLNLegType.APP], ['SDFAA', KLNLegType.APP],
            ['MAPAA', KLNLegType.APP], ['KPRC', KLNLegType.USER],
        ]);
    });

    // 6-22: the departure airport comes first, followed by the SID. When FPL 0 does not hold it, the unit asks to add it
    // (PRESS ENT TO ADD KPRC AND SID TO FPL 0) and puts it at the start, not at the end
    it('puts the airport of a SID at the start of FPL 0 when it is not in the plan (6-22)', async () => {
        const w = approachWorld();
        const east = (nm: number) => pointFrom(w.mapaa, 90, nm);
        const sidaa = intersection('SIDAA', east(8).lat, east(8).lon);
        const sidab = intersection('SIDAB', east(20).lat, east(20).lon);
        const kuuu = airport('KUUU', w.north(90).lat, w.north(90).lon);
        const kprc = withProcedures(w.kprc, {
            approaches: [],
            departures: [sid('DEP1', {runways: [{runway: '09', legs: [Leg.CA(90), Leg.DF(sidaa)]}], common: [Leg.TF(sidab)]})],
        });
        const unit = await bootUnit({
            facilities: [kprc, w.enraa, kuuu, sidaa, sidab], position: w.north(10),
            storage: savedFlightplan(0, [w.enraa, kuuu]),
        });
        await settle(unit);
        expect(fpl0Legs(unit)).toEqual([['ENRAA', KLNLegType.USER], ['KUUU', KLNLegType.USER]]); // Precondition: KPRC is not in the plan

        await unit.panel.loadProcedure('APT 7', {ident: 'KPRC'});
        expect(rows('R').slice(0, 4)).toEqual(['DEP1-SID', 'PRESS ENT', 'TO ADD KPRC', 'AND SID TO']); // the question of the unit
        await unit.panel.cursor('R'); // loadProcedure switched the cursor off, which the page switches on by itself
        await unit.panel.ent(); // APPROVE?
        await vi.advanceTimersByTimeAsync(1000);

        expect(fpl0Legs(unit)).toEqual([
            ['KPRC', KLNLegType.USER], ['SIDAA', KLNLegType.SID], ['SIDAB', KLNLegType.SID],
            ['ENRAA', KLNLegType.USER], ['KUUU', KLNLegType.USER],
        ]);
    });
});

// #274: loading a SID or a STAR while FPL 0 holds one of that type asks before it replaces it. The KLN 89 check of
// 2026-10-15 covers the STAR; the SID, which the 89 database lacks, and the 90B texts are characterizations
describe('APT 7 replacing a procedure', () => {
    /** sidStarWorld() with KPRC in FPL 0, so the unit asks no question to add it: [ENRAA, KPRC] */
    function worldWithKprc(o: { sids: string[], stars: boolean }) {
        const w = sidStarWorld(o);
        return {...w, storage: savedFlightplan(0, [w.facilities[1], w.facilities[0]])};
    }

    /** FPL 0 holds ARR1 (TRNAA, SIDAB); the STAR page of APT 7 is open with the cursor off and the left page is NAV 1 */
    async function bootWithStarLoaded() {
        const unit = await bootUnit(worldWithKprc({sids: ['DEP1', 'DEP2'], stars: true}));
        await settle(unit);
        await unit.panel.selectPage('R', 'APT 6');
        await unit.panel.inner('R', 2); // the STAR page
        await unit.panel.cursor('R');
        await unit.panel.ent(); // ARR1: the waypoints
        await unit.panel.ent(); // LOAD IN FPL
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.selectPage('L', 'NAV 1'); // FPL 0 on the left would take CLR for its DELETE FPL? question first (4-5)
        return unit;
    }

    /** bootWithStarLoaded() with FPL 0 left on the left side, its cursor off */
    async function bootWithStarLoadedFplLeft() {
        const unit = await bootUnit(worldWithKprc({sids: ['DEP1', 'DEP2'], stars: true}));
        await settle(unit);
        await unit.panel.selectPage('R', 'APT 6');
        await unit.panel.inner('R', 2); // the STAR page
        await unit.panel.cursor('R');
        await unit.panel.ent(); // ARR1: the waypoints
        await unit.panel.ent(); // LOAD IN FPL
        await vi.advanceTimersByTimeAsync(1000);
        return unit;
    }

    const ARR1_IN_FPL_0 = [
        ['ENRAA', KLNLegType.USER], ['TRNAA', KLNLegType.STAR], ['SIDAB', KLNLegType.STAR], ['KPRC', KLNLegType.USER],
    ];

    /** ARR2 by TRNAB and the runway 09: the waypoints, then LOAD IN FPL */
    async function chooseArr2(unit: HeadlessUnit) {
        await unit.panel.cursor('R');
        await unit.panel.outer('R', 1); // ARR2
        await unit.panel.ent(); // the transitions
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // TRNAB: the runways
        await unit.panel.ent(); // 09: the waypoints
        await unit.panel.ent(); // LOAD IN FPL
    }

    /** FPL 0 holds DEP1 (SIDAA, SIDAB, TRNAA); APT 7 is open on the SID list with the cursor off and the left page is NAV 1 */
    async function bootWithSidLoaded() {
        const unit = await bootUnit(worldWithKprc({sids: ['DEP1', 'DEP2'], stars: false}));
        await settle(unit);
        await unit.panel.selectPage('R', 'APT 6');
        await unit.panel.inner('R', 1);
        await unit.panel.cursor('R');
        await unit.panel.ent(); // DEP1: the runways
        await unit.panel.ent(); // 09: the transitions
        await unit.panel.ent(); // TRNAA: the waypoints
        await unit.panel.ent(); // LOAD IN FPL
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.selectPage('L', 'NAV 1');
        return unit;
    }

    const DEP1_IN_FPL_0 = [
        ['ENRAA', KLNLegType.USER], ['KPRC', KLNLegType.USER],
        ['SIDAA', KLNLegType.SID], ['SIDAB', KLNLegType.SID], ['TRNAA', KLNLegType.SID],
    ];

    /** DEP2 by the runway 09 and TRNAB: the waypoints, then LOAD IN FPL */
    async function chooseDep2(unit: HeadlessUnit) {
        await unit.panel.cursor('R');
        await unit.panel.outer('R', 1); // DEP2
        await unit.panel.ent(); // the runways
        await unit.panel.ent(); // 09: the transitions
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // TRNAB: the waypoints
        await unit.panel.ent(); // LOAD IN FPL
    }

    // 6-5: CLR steps back through the selection at any time. AVsoftech KLN 90B trainer, 2026-10-23 (#383)
    it('steps back from the STAR replace question with FPL 0 on the left, its cursor off (AVsoftech KLN 90B trainer, 2026-10-23, #383)', async () => {
        const unit = await bootWithStarLoadedFplLeft();
        await chooseArr2(unit);
        const left = rows('L');
        await unit.panel.clr();

        expect(asksApprove(unit)).toBe(false);
        expect(rows('R')[0]).toBe('ARR2-Æ');
        expect(rows('R')[5]).toBe('LOAD IN FPL');
        expect(rows('L')).toEqual(left);
        expect(fpl0Legs(unit)).toEqual(ARR1_IN_FPL_0);
    });

    it('steps back from the STAR replace question with the left cursor on a waypoint of FPL 0 (AVsoftech KLN 90B trainer, 2026-10-23, #383)', async () => {
        const unit = await bootWithStarLoadedFplLeft();
        await chooseArr2(unit);
        await unit.panel.cursor('L');
        const left = rows('L');
        await unit.panel.clr();

        expect(asksApprove(unit)).toBe(false);
        expect(rows('R')[0]).toBe('ARR2-Æ');
        expect(rows('R')[5]).toBe('LOAD IN FPL');
        expect(rows('L')).toEqual(left);
        expect(fpl0Legs(unit)).toEqual(ARR1_IN_FPL_0);
    });

    it('does not replace the STAR that FPL 0 holds without asking (checked in the KLN 89 trainer, 2026-10-15, #274)', async () => {
        const unit = await bootWithStarLoaded();
        expect(fpl0Legs(unit)).toEqual(ARR1_IN_FPL_0); // Precondition

        await chooseArr2(unit);
        await vi.advanceTimersByTimeAsync(1000);

        expect(fpl0Legs(unit)).toEqual(ARR1_IN_FPL_0);
    });

    // The 90B wording follows the AVsoftech trainer; that the unit asks, with APPROVE? flashing, is the KLN 89's
    // (checked in the KLN 89 trainer, 2026-10-15)
    it('asks to replace the existing STAR with APPROVE? flashing (characterization, #274)', async () => {
        const unit = await bootWithStarLoaded();

        await chooseArr2(unit);

        expect(rows('R')).toEqual(['ARR2-Æ', 'PRESS ENT', 'TO REPLACE', 'EXISTING', 'STAR', '  APPROVE?']);
        expect(unit.panel.focused('R').text.trim()).toBe('APPROVE?');
        const col = Screen.read().row(5).indexOf('APPROVE?', 12);
        const cycle = await blinkCycle(() => Screen.read().cell(5, col).attr);
        expect(cycle.sort()).toEqual(['F', 'I', 'I', 'I']);
    });

    it('replaces the STAR on APPROVE? (checked in the KLN 89 trainer, 2026-10-15, #274)', async () => {
        const unit = await bootWithStarLoaded();
        await chooseArr2(unit);
        expect(fpl0Legs(unit)).toEqual(ARR1_IN_FPL_0); // Precondition: nothing is replaced before APPROVE?
        await unit.panel.ent(); // APPROVE?
        await vi.advanceTimersByTimeAsync(1000);

        expect(fpl0Legs(unit)).toEqual([
            ['ENRAA', KLNLegType.USER], ['TRNAB', KLNLegType.STAR], ['SIDAB', KLNLegType.STAR], ['SIDAA', KLNLegType.STAR],
            ['KPRC', KLNLegType.USER],
        ]);
    });

    // The 90B has a second side: FPL 0 on the left after a load follows the other loads of APT 7
    it('shows FPL 0 on the left after APPROVE? of the STAR question (characterization, #274)', async () => {
        const unit = await bootWithStarLoaded();
        await chooseArr2(unit);
        await unit.panel.ent(); // APPROVE?
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().status().left).toBe('FPL 0');
    });

    // CLR goes back to the preview and leaves the question: FPL 0 stays as it was (checked in the KLN 89 trainer)
    it('goes back from the question on CLR and leaves FPL 0 unchanged (checked in the KLN 89 trainer, 2026-10-15, #274)', async () => {
        const unit = await bootWithStarLoaded();
        await chooseArr2(unit);
        expect(asksApprove(unit)).toBe(true); // Precondition: the question shows
        await unit.panel.clr();

        expect(asksApprove(unit)).toBe(false);
        expect(fpl0Legs(unit)).toEqual(ARR1_IN_FPL_0);
    });

    it('shows the waypoints with the cursor on LOAD IN FPL after CLR from the STAR question (characterization, #274)', async () => {
        const unit = await bootWithStarLoaded();
        await chooseArr2(unit);
        await unit.panel.clr();

        expect(rows('R')[0]).toBe('ARR2-Æ');
        expect(rows('R')[5]).toBe('LOAD IN FPL');
        expect(unit.panel.focused('R')).toEqual({row: 5, col: 12, text: 'LOAD IN FPL'});
    });

    // 6-5: the transition and the STAR survive CLR from the replace question through the runway list, as from the add
    // question (its sibling is in the describe of the STAR selection)
    it('keeps the transition and the STAR when the waypoints are chosen again after CLR from the replace question (characterization, #274)', async () => {
        const unit = await bootWithStarLoaded();
        await chooseArr2(unit);
        await unit.panel.clr(); // the waypoints
        await unit.panel.clr(); // the runways

        await unit.panel.ent(); // 09 again

        expect(rows('R').slice(0, 5)).toEqual(['ARR2-Æ', ' 1 TRNAB', ' 2 SIDAB', ' 3 SIDAA', '']);
    });

    /** FPL 0 holds ARR1; ARR1 is chosen again and LOAD IN FPL pressed */
    async function loadSameStarAgain() {
        const unit = await bootWithStarLoaded();
        await unit.panel.cursor('R'); // ARR1 again
        await unit.panel.ent(); // the waypoints
        await unit.panel.ent(); // LOAD IN FPL
        return unit;
    }

    it('asks before it loads the same STAR again (checked in the KLN 89 trainer, 2026-10-15, #274)', async () => {
        const unit = await loadSameStarAgain();

        expect(asksApprove(unit)).toBe(true);
        expect(fpl0Legs(unit)).toEqual(ARR1_IN_FPL_0);
    });

    it('shows the replace question for the same STAR again (characterization, #274)', async () => {
        const unit = await loadSameStarAgain();

        expect(rows('R').slice(1, 5)).toEqual(['PRESS ENT', 'TO REPLACE', 'EXISTING', 'STAR']);
    });

    // The 89 database has no SIDs: the SID question is the STAR's by analogy, a characterization
    it('asks to replace the existing SID and replaces it on APPROVE? (characterization, #274)', async () => {
        const unit = await bootWithSidLoaded();
        expect(fpl0Legs(unit)).toEqual(DEP1_IN_FPL_0); // Precondition

        await chooseDep2(unit);
        expect(rows('R')).toEqual(['DEP2-SID', 'PRESS ENT', 'TO REPLACE', 'EXISTING', 'SID', '  APPROVE?']);
        expect(unit.panel.focused('R').text.trim()).toBe('APPROVE?');
        expect(fpl0Legs(unit)).toEqual(DEP1_IN_FPL_0);

        await unit.panel.ent(); // APPROVE?
        await vi.advanceTimersByTimeAsync(1000);

        expect(fpl0Legs(unit)).toEqual([
            ['ENRAA', KLNLegType.USER], ['KPRC', KLNLegType.USER],
            ['SIDAA', KLNLegType.SID], ['SIDAB', KLNLegType.SID], ['TRNAB', KLNLegType.SID],
        ]);
        expect(Screen.read().status().left).toBe('FPL 0');
    });

    it('goes back to the waypoints with the cursor on LOAD IN FPL on CLR from the SID question (characterization, #274)', async () => {
        const unit = await bootWithSidLoaded();
        await chooseDep2(unit);
        await unit.panel.clr();

        expect(rows('R')).toEqual(['DEP2-SID', ' 1 SIDAA', ' 2 SIDAB', ' 3 TRNAB', '', 'LOAD IN FPL']);
        expect(unit.panel.focused('R')).toEqual({row: 5, col: 12, text: 'LOAD IN FPL'});
        expect(fpl0Legs(unit)).toEqual(DEP1_IN_FPL_0);
    });

    // A SID in FPL 0 is no question for a STAR
    it('asks nothing when a STAR is loaded while FPL 0 holds a SID (characterization, #274)', async () => {
        const unit = await bootUnit(worldWithKprc({sids: ['DEP1'], stars: true}));
        await settle(unit);
        await unit.panel.selectPage('R', 'APT 6');
        await unit.panel.inner('R', 1); // the SID page
        await unit.panel.cursor('R');
        await unit.panel.ent(); // DEP1: the runways
        await unit.panel.ent(); // 09: the transitions
        await unit.panel.ent(); // TRNAA: the waypoints
        await unit.panel.ent(); // LOAD IN FPL
        await vi.advanceTimersByTimeAsync(1000);
        expect(fpl0Legs(unit).map(l => l[1])).toContain(KLNLegType.SID); // Precondition

        await unit.panel.inner('R', 1); // the STAR page
        await unit.panel.cursor('R');
        await unit.panel.ent(); // ARR1: the waypoints
        await unit.panel.ent(); // LOAD IN FPL
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().text()).not.toContain('REPLACE');
        expect(fpl0Legs(unit).filter(l => l[1] === KLNLegType.STAR).map(l => l[0])).toEqual(['TRNAA', 'SIDAB']);
        expect(fpl0Legs(unit).filter(l => l[1] === KLNLegType.SID)).toHaveLength(3);
    });

    // 6-23: the STAR goes in front of the approach. FPL 0 holds an approach and no STAR: there is nothing to replace
    it('asks nothing when a STAR is loaded while FPL 0 holds an approach (6-23; checked in the KLN 89 trainer, 2026-10-15, #274)', async () => {
        const w = approachWorld();
        const east = (nm: number) => pointFrom(w.mapaa, 90, nm);
        const straa = intersection('STRAA', east(30).lat, east(30).lon);
        const strab = intersection('STRAB', east(12).lat, east(12).lon);
        const kprc = withProcedures(w.kprc, {approaches: [...w.kprc.approaches], arrivals: [star('ARR1', {common: [Leg.IF(straa), Leg.TF(strab)]})]});
        const unit = await bootUnit({
            facilities: [kprc, w.enraa, w.iafaa, w.ifaaa, w.fafaa, w.sdfaa, w.mapaa, straa, strab], position: w.north(40),
            panelXml: panelXml(APR_ARM_SWITCH),
            storage: savedFlightplan(0, [w.enraa, kprc]),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        expect(fpl0Legs(unit).map(l => l[1])).toContain(KLNLegType.APP); // Precondition

        await unit.panel.loadProcedure('APT 7');

        expect(asksApprove(unit)).toBe(false);
        expect(fpl0Legs(unit).filter(l => l[1] === KLNLegType.STAR).map(l => l[0])).toEqual(['STRAA', 'STRAB']);
        expect(fpl0Legs(unit).filter(l => l[1] === KLNLegType.APP)).toHaveLength(5);
    });
});

// 6-5, B-3: REDUNDANT WPTS IN FPL concerns the enroute waypoints of FPL 0 that the procedure holds again, not the legs of
// another procedure that is loaded already. The approach APP and the STAR ARR1 of this world share the fix IAFAA.
describe('APT 7 and APT 8 the REDUNDANT WPTS message with a STAR and an approach (6-5, B-3, #344)', () => {
    const REDUNDANT = 'REDUNDANT WPTS IN FPL EDIT ENROUTE WPTS AS NECESSARY';

    /** KPRC with its approach and the STAR ARR1, whose last leg is the IAF IAFAA of the approach */
    function world() {
        const w = approachWorld();
        const east = (nm: number) => pointFrom(w.mapaa, 90, nm);
        const straa = intersection('STRAA', east(30).lat, east(30).lon);
        const kprc = withProcedures(w.kprc, {approaches: [...w.kprc.approaches], arrivals: [star('ARR1', {common: [Leg.IF(straa), Leg.TF(w.iafaa)]})]});
        return {w, straa, kprc, facilities: [kprc, w.enraa, w.iafaa, w.ifaaa, w.fafaa, w.sdfaa, w.mapaa, straa]};
    }

    /** How often the message is on the MSG list; the course advice message of the list changes with the plan */
    const redundant = (unit: HeadlessUnit) => messages(unit).filter(m => m === REDUNDANT).length;

    async function bootWith(enroute: 'enraa' | 'straa' | 'iafaa'): Promise<HeadlessUnit> {
        const {w, straa, kprc, facilities} = world();
        const unit = await bootUnit({
            facilities, position: w.north(40),
            panelXml: panelXml(APR_ARM_SWITCH),
            storage: savedFlightplan(0, [{enraa: w.enraa, straa, iafaa: w.iafaa}[enroute], kprc]),
        });
        await settle(unit);
        return unit;
    }

    it('is not posted when the STAR is loaded after an approach that shares its IAF', async () => {
        const unit = await bootWith('enraa');
        await unit.panel.loadProcedure('APT 8');

        await unit.panel.loadProcedure('APT 7');

        expect(fpl0Legs(unit).map(l => l[0])).toEqual(['ENRAA', 'STRAA', 'IAFAA', 'IAFAA', 'IFAAA', 'FAFAA', 'SDFAA', 'MAPAA', 'KPRC']);
        expect(redundant(unit)).toBe(0);
    });

    it('is not posted when the approach is loaded after a STAR that shares its IAF', async () => {
        const unit = await bootWith('enraa');
        await unit.panel.loadProcedure('APT 7');

        await unit.panel.loadProcedure('APT 8');

        expect(fpl0Legs(unit).map(l => l[0])).toEqual(['ENRAA', 'STRAA', 'IAFAA', 'IAFAA', 'IFAAA', 'FAFAA', 'SDFAA', 'MAPAA', 'KPRC']);
        expect(redundant(unit)).toBe(0);
    });

    // The sibling of the tests above: an enroute waypoint that the STAR holds again still posts the message
    it('is posted when an enroute waypoint is also in the STAR', async () => {
        const unit = await bootWith('straa');

        await unit.panel.loadProcedure('APT 7');

        expect(fpl0Legs(unit).map(l => l[0])).toEqual(['STRAA', 'STRAA', 'IAFAA', 'KPRC']);
        expect(redundant(unit)).toBe(1);
    });

    // An enroute waypoint of the plan is redundant for the approach as well when a STAR is loaded already
    it('is posted when an enroute waypoint is also in the approach, with a STAR loaded', async () => {
        const unit = await bootWith('iafaa');
        await unit.panel.loadProcedure('APT 7');
        expect(redundant(unit)).toBe(1); // the STAR holds IAFAA, which the plan has as an enroute waypoint

        await unit.panel.loadProcedure('APT 8');

        expect(redundant(unit)).toBe(2);
    });
});

// The STAR legs come on top of the en-route waypoints, so nothing is deleted when the plan holds 27 en-route
// waypoints. The STAR waypoints must stand in order before the airport.
describe('APT 7 loading a STAR onto 27 en-route waypoints', () => {
    /** 26 filler fixes and KPRC in FPL 0, the aircraft on the way to the seventh filler: the active leg has index 6 */
    async function loadStarIntoFullPlan() {
        const w = approachWorld();
        const east = (nm: number) => pointFrom(w.mapaa, 90, nm);
        const stars = ['STRAA', 'STRAB', 'STRAC', 'STRAD', 'STRAE'].map((ident, i) => intersection(ident, east(40 - 5 * i).lat, east(40 - 5 * i).lon));
        const kprc = withProcedures(w.kprc, {arrivals: [star('ARR1', {common: [Leg.IF(stars[0]), ...stars.slice(1).map(s => Leg.TF(s))]})]});
        const fillers = Array.from({length: 26}, (_, i) => intersection(`FIL${String.fromCharCode(65 + i)}`, 46.5, 7.0 + 0.02 * i));
        const unit = await bootUnit({
            facilities: [kprc, ...stars, ...fillers], position: {lat: 46.5, lon: 7.12},
            storage: savedFlightplan(0, [...fillers, kprc]),
        });
        await settle(unit);
        // Preconditions: 27 legs and an active leg that does not need the first leg
        expect(unit.props.memory.fplPage.flightplans[0].getLegs()).toHaveLength(27);
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(6);
        await unit.panel.loadProcedure('APT 7', {ident: 'KPRC'});
        return unit;
    }

    it('loads all five STAR waypoints without deleting a waypoint (checked in the KLN 89 trainer, 2026-10-15, #221)', async () => {
        const unit = await loadStarIntoFullPlan();
        const legs = fpl0Legs(unit);

        expect(legs).toHaveLength(32);
        expect(legs[0]).toEqual(['FILA', KLNLegType.USER]); // Nothing is deleted
        expect(legs.filter(l => l[1] === KLNLegType.STAR).map(l => l[0]).sort()).toEqual(['STRAA', 'STRAB', 'STRAC', 'STRAD', 'STRAE']);
        expect(legs.filter(l => l[0] === 'KPRC')).toEqual([['KPRC', KLNLegType.USER]]);
    });

    // 6-23: the STAR waypoints stand in front of the airport, in the order of the STAR. References #222
    it('keeps the STAR legs in order before the airport on top of the en-route waypoints (6-23, #221)', async () => {
        const unit = await loadStarIntoFullPlan();

        expect(fpl0Legs(unit).slice(-6)).toEqual([
            ['STRAA', KLNLegType.STAR], ['STRAB', KLNLegType.STAR], ['STRAC', KLNLegType.STAR], ['STRAD', KLNLegType.STAR],
            ['STRAE', KLNLegType.STAR], ['KPRC', KLNLegType.USER],
        ]);
    });
});

// An FPL 0 with 30 en-route waypoints that lacks the airport of the SID: the airport needs one en-route place, so the
// unit has to make room for it. 6-22 step 7 (the unit asks to add the airport) and C-1 (room is made when the first leg
// is not part of the active leg) imply the setup test below. Before it deletes the first waypoint the unit asks on the
// left page (#222); nothing changes before the last ENT. The SID legs come on top of the en-route limit (#221), so they
// delete nothing; they follow the airport, which goes in at index 0.
describe('APT 7 loading a SID into a full FPL 0 that lacks its airport', () => {
    const leftRows = () => Screen.read().half('L').split('\n').map(r => r.trimEnd());

    /**
     * 30 filler fixes in FPL 0, no KPRC, the aircraft on the way to the seventh filler: the active leg has index 6. Loads
     * the SID, approves adding the airport and answers the room question on the left with `answer` (null: the question
     * stays open)
     */
    async function loadSidIntoFullPlan(answer: 'ent' | 'clr' | null = 'ent') {
        const w = approachWorld();
        const east = (nm: number) => pointFrom(w.mapaa, 90, nm);
        const sidaa = intersection('SIDAA', east(8).lat, east(8).lon);
        const sidab = intersection('SIDAB', east(20).lat, east(20).lon);
        const kprc = withProcedures(w.kprc, {
            approaches: [],
            departures: [sid('DEP1', {runways: [{runway: '09', legs: [Leg.CA(90), Leg.DF(sidaa)]}], common: [Leg.TF(sidab)]})],
        });
        const fillers = Array.from({length: 30}, (_, i) => intersection(`FL${String(i).padStart(2, '0')}`, 46.5, 7.0 + 0.02 * i));
        const unit = await bootUnit({
            facilities: [kprc, sidaa, sidab, ...fillers], position: {lat: 46.5, lon: 7.12},
            storage: savedFlightplan(0, fillers),
        });
        await settle(unit);
        // Preconditions: a full plan without KPRC, an active leg that does not need the first leg
        expect(fpl0Legs(unit)).toHaveLength(30);
        expect(fpl0Legs(unit).map(l => l[0])).not.toContain('KPRC');
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(6);

        await unit.panel.loadProcedure('APT 7', {ident: 'KPRC'});
        expect(rows('R').slice(0, 4)).toEqual(['DEP1-SID', 'PRESS ENT', 'TO ADD KPRC', 'AND SID TO']); // the question of the unit
        await unit.panel.cursor('R');
        await unit.panel.ent(); // APPROVE?
        await vi.advanceTimersByTimeAsync(1000);
        if (answer === 'ent') {
            await unit.panel.ent(); // CONTINUE?
        } else if (answer === 'clr') {
            await unit.panel.clr();
        }
        if (answer !== null) {
            await vi.advanceTimersByTimeAsync(1000);
        }
        return unit;
    }

    it('asks to add the airport and holds the airport once and the two SID legs on top of 30 en-route waypoints (characterization, setup of #222)', async () => {
        const unit = await loadSidIntoFullPlan();
        const legs = fpl0Legs(unit);

        expect(legs).toHaveLength(32); // 30 fillers, one of them gone for the airport, the airport and two SID legs
        expect(legs.map(l => l[0])).not.toContain('FL00');
        expect(legs[3]).toEqual(['FL01', KLNLegType.USER]);
        expect(legs.filter(l => l[0] === 'KPRC')).toEqual([['KPRC', KLNLegType.USER]]);
    });

    // 6-22: the airport comes first, followed by the SID in its order (figure 6-38). The first waypoint makes room and
    // the airport goes in at index 0, so no SID leg deletes the airport (#148, references #222)
    it('puts the airport first, then every SID leg in order, when FPL 0 makes room (6-22, figure 6-38, #148)', async () => {
        const unit = await loadSidIntoFullPlan();

        expect(fpl0Legs(unit).slice(0, 3)).toEqual([['KPRC', KLNLegType.USER], ['SIDAA', KLNLegType.SID], ['SIDAB', KLNLegType.SID]]);
    });

    // The 90B wording follows the AVsoftech trainer. The KLN 89 asks one such question per waypoint for an FPL insert
    // (checked in the KLN 89 trainer, 2026-10-15); a load that needs room was not seen there. Nothing is deleted while
    // the question shows
    it('asks on the left page to delete waypoint 1 before it adds the airport (characterization, #222)', async () => {
        const unit = await loadSidIntoFullPlan(null);

        expect(leftRows()).toEqual(['DELETING', 'WPT   1', 'TO MAKE', 'ROOM IN', 'FLIGHTPLAN-', 'CONTINUE?']);
        expect(unit.panel.focused('L')).toMatchObject({row: 5, text: 'CONTINUE?'});
        expect(fpl0Legs(unit)).toHaveLength(30);
        const cycle = await blinkCycle(() => Screen.read().cell(5, 0).attr);
        expect(cycle.sort()).toEqual(['F', 'I', 'I', 'I']);
    });

    it('leaves FPL 0 unchanged when the question is answered with CLR (characterization, #222)', async () => {
        const unit = await loadSidIntoFullPlan('clr');

        expect(fpl0Legs(unit).map(l => l[0])).toEqual(Array.from({length: 30}, (_, i) => `FL${String(i).padStart(2, '0')}`));
    });

    // The question is an open entry and takes CLR before the add question of APT 7, a selection step that holds an open
    // entry itself (#383); otherwise CLR steps the load back and leaves the question live for the next ENT
    it('cancels the question on CLR and leaves APT 7 on its step (#222, #383)', async () => {
        const unit = await loadSidIntoFullPlan(null);
        const mainPage = unit.props.pageManager.getCurrentPage() as MainPage;
        expect(mainPage.getLeftPage()).toBeInstanceOf(MakeRoomPage); // Precondition: the question shows
        expect(mainPage.getRightPage().hasOpenEntry()).toBe(true); // Precondition: APT 7 is on a selection step
        const right = rows('R');
        await unit.panel.clr();
        await vi.advanceTimersByTimeAsync(1000);

        expect(mainPage.getLeftPage()).not.toBeInstanceOf(MakeRoomPage);
        expect(rows('R')).toEqual(right);
        expect(fpl0Legs(unit).map(l => l[0])).toEqual(Array.from({length: 30}, (_, i) => `FL${String(i).padStart(2, '0')}`));
    });
});

// A long STAR into a full FPL 0, also in place of another. The world: KPRC with ARR1 (five waypoints) and ARR2 of 17
// waypoints; FPL 0 holds 29 fillers and KPRC (KPRC last, or first where a test says so), the aircraft on the way to
// the seventh filler. 30 en-route waypoints and 17 STAR legs pass the total of 45 by two (#221)
describe('APT 7 loading a long STAR into a full FPL 0', () => {
    const leftRows = () => Screen.read().half('L').split('\n').map(r => r.trimEnd());

    /** With `longSid` KPRC has a SID of the 17 waypoints of ARR2 as well, which APT 7 then shows first */
    async function bootLongStarWorld(kprcFirst = false, longSid = false) {
        const w = approachWorld();
        const east = (nm: number) => pointFrom(w.mapaa, 90, nm);
        const short = ['STRAA', 'STRAB', 'STRAC', 'STRAD', 'STRAE'].map((ident, i) => intersection(ident, east(40 - 5 * i).lat, east(40 - 5 * i).lon));
        const long = Array.from({length: 17}, (_, i) => intersection(`ST${String(i).padStart(3, '0')}`, 46.8, 7.5 + 0.02 * i));
        const kprc = withProcedures(w.kprc, {
            approaches: [],
            arrivals: [
                star('ARR1', {common: [Leg.IF(short[0]), ...short.slice(1).map(s => Leg.TF(s))]}),
                star('ARR2', {common: [Leg.IF(long[0]), ...long.slice(1).map(s => Leg.TF(s))]}),
            ],
            departures: longSid ? [sid('DEP2', {common: [Leg.IF(long[0]), ...long.slice(1).map(s => Leg.TF(s))]})] : [],
        });
        const fillers = Array.from({length: 29}, (_, i) => intersection(`FL${String(i).padStart(2, '0')}`, 46.5, 7.0 + 0.02 * i));
        const unit = await bootUnit({
            facilities: [kprc, ...short, ...long, ...fillers], position: {lat: 46.5, lon: 7.12},
            storage: savedFlightplan(0, kprcFirst ? [kprc, ...fillers] : [...fillers, kprc]),
        });
        await settle(unit);
        return unit;
    }

    /**
     * On APT 7 with the cursor off: the second entry, ARR2, and LOAD IN FPL. With a STAR in FPL 0 the replace question
     * of #274 comes after LOAD IN FPL, before the room question: `replacing` answers it
     */
    async function loadArr2(unit: HeadlessUnit, replacing = false) {
        await unit.panel.selectPage('R', 'APT 7');
        await unit.panel.cursor('R');
        await unit.panel.outer('R', 1); // ARR2
        await unit.panel.ent(); // its waypoints
        await unit.panel.ent(); // LOAD IN FPL
        if (replacing) await unit.panel.ent(); // APPROVE? of the replace question (#274)
    }

    // The old STAR goes in the same step, so its legs free room: two deletions, not seven (the total of 45 of #221 and
    // the ruling of one question per waypoint)
    it('frees the legs of the STAR it replaces and asks twice (characterization, #222)', async () => {
        const unit = await bootLongStarWorld();
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(6); // Precondition
        await unit.panel.loadProcedure('APT 7', {ident: 'KPRC'}); // ARR1
        expect(fpl0Legs(unit)).toHaveLength(35); // Precondition
        await loadArr2(unit, true);

        expect(leftRows()[1]).toBe('WPT   1');
        await unit.panel.ent();
        expect(leftRows()[1]).toBe('WPT   2');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);

        const legs = fpl0Legs(unit);
        expect(legs).toHaveLength(45);
        expect(legs[0][0]).toBe('FL02');
        expect(legs.map(l => l[0])).not.toContain('STRAA');
    });

    // The airport of the STAR is never deleted to make room for it: the next en-route waypoints go instead, by their numbers
    // (#222; the maintainer, 2027-01-01, #740)
    it('passes over the airport of the STAR and deletes the two waypoints behind it (#740)', async () => {
        const unit = await bootLongStarWorld(true);
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBeGreaterThan(3); // Precondition
        await unit.panel.selectPage('R', 'APT 1');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'KPRC');
        await unit.panel.cursor('R');
        await loadArr2(unit);

        expect(leftRows()[1]).toBe('WPT   2');
        await unit.panel.ent();
        expect(leftRows()[1]).toBe('WPT   3');
        expect(fpl0Legs(unit)).toHaveLength(30);
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);

        const legs = fpl0Legs(unit).map(l => l[0]);
        expect(legs).toHaveLength(45);
        expect([legs[0], legs[16]]).toEqual(['ST000', 'ST016']);
        expect(legs.slice(17, 20)).toEqual(['KPRC', 'FL02', 'FL03']);
        expect(unit.errors).toEqual([]);
    });

    // #740: a STAR goes in front of the last copy of its airport, so that one stays and the first one goes as any other
    it('deletes the first of two copies of the airport (#480, #740)', async () => {
        const unit = await bootLongStarWorld();
        const fpl0 = unit.props.memory.fplPage.flightplans[0];
        fpl0.deleteLeg(20);
        fpl0.insertLeg(0, {...fpl0.getLegs()[28]});
        await vi.advanceTimersByTimeAsync(1000);
        expect(fpl0Legs(unit).filter(l => l[0] === 'KPRC')).toHaveLength(2); // Precondition
        await unit.panel.selectPage('R', 'APT 1');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'KPRC');
        await unit.panel.cursor('R');
        await loadArr2(unit);

        expect(leftRows()[1]).toBe('WPT   1');
        await unit.panel.ent();
        expect(leftRows()[1]).toBe('WPT   2');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        const legs = fpl0Legs(unit).map(l => l[0]);
        expect(legs).toHaveLength(45);
        expect([legs[0], ...legs.slice(-2)]).toEqual(['FL01', 'ST016', 'KPRC']);
    });

    // #740: a SID goes behind the first copy of its airport, so that one stays, and the last one counts as any other
    it('passes over the first of two copies of the airport for a SID (#480, #740)', async () => {
        const unit = await bootLongStarWorld(true, true);
        const fpl0 = unit.props.memory.fplPage.flightplans[0];
        fpl0.deleteLeg(20);
        fpl0.insertLeg(1, {...fpl0.getLegs()[0]}); // KPRC twice, next to each other, so that both are among the first
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.selectPage('R', 'APT 1');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'KPRC');
        await unit.panel.cursor('R');
        await unit.panel.selectPage('R', 'APT 6');
        await unit.panel.inner('R', 1); // the SIDs
        await unit.panel.cursor('R');
        await unit.panel.ent(); // DEP2: its waypoints
        await unit.panel.ent(); // LOAD IN FPL

        expect(leftRows()[1]).toBe('WPT   2');
        await unit.panel.ent();
        expect(leftRows()[1]).toBe('WPT   3');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        const legs = fpl0Legs(unit).map(l => l[0]);
        expect(legs).toHaveLength(45);
        expect([...legs.slice(0, 2), ...legs.slice(17, 19)]).toEqual(['KPRC', 'ST000', 'ST016', 'FL01']);
        expect(unit.errors).toEqual([]);
    });

    /** The question for WPT 1 and 2 of the long STAR, answered for WPT 1 */
    async function askedOnce() {
        const unit = await bootLongStarWorld();
        await unit.panel.selectPage('R', 'APT 1');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'KPRC');
        await unit.panel.cursor('R');
        await loadArr2(unit);
        await unit.panel.ent();
        expect(leftRows()[1]).toBe('WPT   2'); // Precondition
        return {unit, fpl0: unit.props.memory.fplPage.flightplans[0]};
    }

    it('asks anew on the last ENT when another waypoint would have to go by then, for the same STAR (#222, #740)', async () => {
        const {unit, fpl0} = await askedOnce();
        fpl0.deleteLeg(10);
        fpl0.insertLeg(0, {wpt: intersection('NEWWP', 46.5, 6.9), type: KLNLegType.USER});
        const changed = fpl0Legs(unit);
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        expect(leftRows()[1]).toBe('WPT   1');
        expect(fpl0Legs(unit)).toEqual(changed);
        await unit.panel.ent();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        const legs = fpl0Legs(unit).map(l => l[0]);
        expect(legs).toHaveLength(45);
        expect([legs[0], ...legs.slice(-2)]).toEqual(['FL01', 'ST016', 'KPRC']);
    });

    it('deletes no more than is still needed on the last ENT (#222, #740)', async () => {
        const {unit, fpl0} = await askedOnce();
        fpl0.deleteLeg(10); // FL10 goes meanwhile: one deletion is left
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        const legs = fpl0Legs(unit).map(l => l[0]);
        expect(legs).toHaveLength(45);
        expect([legs[0], ...legs.slice(-2)]).toEqual(['FL01', 'ST016', 'KPRC']);
    });

    it('answers FPL FULL on the last ENT when a waypoint it named came in use (C-1, #222)', async () => {
        const {unit, fpl0} = await askedOnce();
        unit.props.memory.navPage.activeWaypoint.directToFlightplanIndex(fpl0.getLegs()[5].wpt, 1);
        const before = fpl0Legs(unit);
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);
        expect(Screen.read().status().mode).toBe('FPL FULL');
        expect(fpl0Legs(unit)).toEqual(before);
    });
});

/** Boots in sidStarWorld and turns the right inner knob from APT 6 the given number of clicks */
async function bootOnApt7(o: { sids: string[], stars: boolean, rf?: boolean }, clicksFromApt6 = 1, opts: Partial<BootOptions> = {}): Promise<HeadlessUnit> {
    const unit = await bootUnit({...sidStarWorld(o), ...opts});
    await settle(unit);
    await unit.panel.selectPage('R', 'APT 6');
    await unit.panel.inner('R', clicksFromApt6);
    return unit;
}

describe('APT 7 procedure list (3-49, 6-21)', () => {
    // The cursor comes on at the first procedure of the list, also after it was left on another one and turned off and
    // on (the unit does not remember the field, checked in the KLN 89 trainer, 2026-10-11, #355)
    it('puts the cursor on the first procedure again when it is turned off and on (#355)', async () => {
        const unit = await bootOnApt7({sids: ['DEPA', 'DEPB', 'DEPC', 'DEPD', 'DEPE', 'DEPF', 'DEPG', 'DEPH', 'DEPI', 'DEPJ'], stars: false});
        await unit.panel.cursor('R');
        await unit.panel.outer('R', 2);
        expect(unit.panel.focused('R').text).toContain('DEPC'); // Precondition: the list is not scrolled
        expect(Screen.read().rows('R')[2]).toContain('DEPA');

        await unit.panel.cursor('R');
        await unit.panel.cursor('R');

        expect(unit.panel.focused('R').row).toBe(2);
        expect(unit.panel.focused('R').text).toContain('DEPA');
    });

    // A scrolled list stays scrolled while the cursor is off, and the cursor comes back on its top visible entry
    // (checked in the KLN 89 trainer, 2026-10-08, T23, #355)
    it('puts the cursor on the top visible procedure of the scrolled list when it is turned off and on (#355)', async () => {
        const unit = await bootOnApt7({sids: ['DEPA', 'DEPB', 'DEPC', 'DEPD', 'DEPE', 'DEPF', 'DEPG', 'DEPH', 'DEPI', 'DEPJ'], stars: false});
        await unit.panel.cursor('R');
        await unit.panel.outer('R', 6); // down the list, which scrolls
        await unit.panel.cursor('R');
        const top = Screen.read().rows('R')[2]; // the top row of the list, below SELECT SID
        expect(top).not.toContain('DEPA'); // Precondition: still scrolled, the first SID off the page

        await unit.panel.cursor('R');

        expect(unit.panel.focused('R').row).toBe(2);
        expect(top).toContain(unit.panel.focused('R').text.trim());
        expect(unit.panel.focused('R').text).toMatch(/DEP[B-J]/);
    });

    // 3-49 (figure 3-147), 6-22 (figure 6-33): the procedures are numbered in two cells, right-aligned; with more than four
    // the last one stays on the bottom line. 6-21: an airport with SIDs only has one APT 7 page
    it('lists the SIDs numbered from 1 and keeps the last on the bottom line, on one APT 7 page (3-49, 6-21)', async () => {
        await bootOnApt7({sids: ['DEPA', 'DEPB', 'DEPC', 'DEPD', 'DEPE', 'DEPF', 'DEPG', 'DEPH', 'DEPI', 'DEPJ'], stars: false});

        expect(rows('R')).toEqual([' KPRC', 'SELECT SID', ' 1 DEPA', ' 2 DEPB', ' 3 DEPC', '10 DEPJ']);
        expect(Screen.read().status().right).toBe('APT 7');
    });

    // 3-49, figure 3-148: the text for an airport without SIDs and STARs
    it('shows NO SID/STAR FOR THIS AIRPORT IN DATABASE for an airport without procedures (3-49)', async () => {
        const unit = await bootUnit({facilities: [airport('KAAA', 47, 8)], position: {lat: 47, lon: 8}});
        await unit.panel.selectPage('R', 'APT 7');

        expect(rows('R')).toEqual([' KAAA', 'NO SID/STAR', 'FOR THIS', 'AIRPORT', 'IN DATABASE', '']);
        expect(Screen.read().status().right).toBe('APT 7');
    });

    // 3-49, 6-21: with SIDs and STARs there are two APT 7 pages, shown as APT+7, one to select a SID and one to select a
    // STAR. 3-49: APT 8 has just one page, so the next click leaves APT 7
    it('has two APT 7 pages, APT+7, for an airport with SIDs and STARs (3-49, 6-21)', async () => {
        const unit = await bootOnApt7({sids: ['DEP1'], stars: true}, 1, {panelXml: panelXml(APR_ARM_SWITCH)});
        const first = [Screen.read().status().right, rows('R')[1]];
        await unit.panel.inner('R', 1);
        const second = [Screen.read().status().right, rows('R')[1]];
        await unit.panel.inner('R', 1);

        expect([first, second].sort()).toEqual([['APT+7', 'SELECT SID'], ['APT+7', 'SELECT STAR']]);
        expect(Screen.read().status().right).toBe('APT 8');
    });
});

describe('APT 7 selecting a SID (6-22)', () => {
    // 6-22 steps 3 to 6, figures 6-35 to 6-37: the SID, then the runway, then the transition, then the list of its
    // waypoints with LOAD IN FPL under the cursor. The title is the SID's name with -SID
    it('asks for the runway, then the transition, then shows the waypoints with the cursor on LOAD IN FPL (6-22)', async () => {
        const unit = await bootOnApt7({sids: ['DEP1'], stars: false});
        await unit.panel.cursor('R');
        await unit.panel.ent(); // DEP1

        expect(rows('R').slice(0, 2)).toEqual(['DEP1-SID', 'RUNWAY']);
        expect(unit.panel.focused('R').row).toBe(2);
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // the second runway, 27L

        expect(rows('R')).toEqual(['DEP1-SID', 'TRANSITION', ' 1 TRNAA', ' 2 TRNAB', '', '']);
        await unit.panel.ent(); // TRNAA

        // The CA leg of the runway transition is dropped (test/render/harness/procedures.test.ts)
        expect(rows('R')).toEqual(['DEP1-SID', ' 1 SIDAC', ' 2 SIDAB', ' 3 TRNAA', '', 'LOAD IN FPL']);
        expect(unit.panel.focused('R')).toEqual({row: 5, col: 12, text: 'LOAD IN FPL'});
    });

    // 6-5: CLR goes back one step; 6-22 has the same steps for a SID as 6-5 has for an approach. The SID side of the CLR
    // handling: waypoints, transition, runway, SID list
    it('returns one step with each CLR on a SID: waypoints, transition, runway, SID list (6-5)', async () => {
        const unit = await bootOnApt7({sids: ['DEP1'], stars: false});
        await unit.panel.cursor('R');
        await unit.panel.ent(); // DEP1: the runways
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // 27L: the transitions
        await unit.panel.ent(); // TRNAA: the waypoints
        expect(rows('R')[5]).toBe('LOAD IN FPL');

        await unit.panel.clr();
        expect(rows('R')).toEqual(['DEP1-SID', 'TRANSITION', ' 1 TRNAA', ' 2 TRNAB', '', '']);
        await unit.panel.clr();
        expect(rows('R').slice(0, 2)).toEqual(['DEP1-SID', 'RUNWAY']);
        await unit.panel.clr();
        expect(rows('R').slice(0, 3)).toEqual([' KPRC', 'SELECT SID', ' 1 DEP1']);
    });

    // 6-22 step 7: LOAD IN FPL for an airport that FPL 0 lacks asks to add the SID and the airport
    it('asks to add the airport and the SID to FPL 0 when FPL 0 lacks the airport (6-22)', async () => {
        const unit = await bootOnApt7({sids: ['DEP1'], stars: false});
        await unit.panel.cursor('R');
        await unit.panel.ent(); // DEP1: the runways
        await unit.panel.ent(); // 09: the transitions
        await unit.panel.ent(); // TRNAA: the waypoints
        await unit.panel.ent(); // LOAD IN FPL

        expect(rows('R').slice(0, 5)).toEqual(['DEP1-SID', 'PRESS ENT', 'TO ADD KPRC', 'AND SID TO', 'FPL 0']);
    });

    // 6-22 step 4, figure 6-35: the runways of a SID are listed with the RW prefix. The sibling is the test above, which
    // asserts the runway question and its cursor
    it('lists the runways of a SID with the RW prefix (6-22, #272)', async () => {
        const unit = await bootOnApt7({sids: ['DEP1'], stars: false});
        await unit.panel.cursor('R');
        await unit.panel.ent(); // DEP1

        expect(rows('R').slice(2, 4)).toEqual([' 1 RW09', ' 2 RW27L']);
    });
});

describe('APT 7 selecting a STAR (6-23)', () => {
    // 6-23 steps 3 to 6, figures 6-40 to 6-42: the STAR, then the transition, then the runway when the STAR needs one,
    // then the list of its waypoints with LOAD IN FPL under the cursor
    it('asks for the transition, then the runway, then shows the waypoints (6-23)', async () => {
        const unit = await bootOnApt7({sids: [], stars: true});
        await unit.panel.cursor('R');
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // ARR2

        expect(rows('R').slice(1)).toEqual(['TRANSITION', ' 1 TRNAA', ' 2 TRNAB', '', '']);
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // TRNAB

        expect(rows('R')[1]).toBe('RUNWAY');
        await unit.panel.ent(); // the first runway, 09

        expect(rows('R').slice(1)).toEqual([' 1 TRNAB', ' 2 SIDAB', ' 3 SIDAA', '', 'LOAD IN FPL']);
        expect(unit.panel.focused('R')).toEqual({row: 5, col: 12, text: 'LOAD IN FPL'});
    });

    // 6-23 step 5: the runway question of a STAR lists the runways as the one of a SID does (6-22 step 4, figure 6-35),
    // with the RW prefix
    it('lists the runways of a STAR with the RW prefix (6-23, 6-22)', async () => {
        const unit = await bootOnApt7({sids: [], stars: true});
        await unit.panel.cursor('R');
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // ARR2
        await unit.panel.ent(); // TRNAA: the runways

        expect(rows('R').slice(0, 4)).toEqual(['ARR2-Æ', 'RUNWAY', ' 1 RW09', ' 2 RW27L']);
    });

    // 6-23 step 5: a STAR that needs no runway skips that step; a STAR without transitions has nothing to ask
    it('goes straight to the waypoints of a STAR without transitions and runways (6-23)', async () => {
        const unit = await bootOnApt7({sids: [], stars: true});
        await unit.panel.cursor('R');
        await unit.panel.ent(); // ARR1

        expect(rows('R').slice(1)).toEqual([' 1 TRNAA', ' 2 SIDAB', '', '', 'LOAD IN FPL']);
    });

    // 6-5: CLR returns to the previous step while a procedure is selected. 6-5 says it of approaches; the SID and STAR
    // selection on APT 7 is the same sequence of steps (6-22, 6-23). Checked in the KLN 89 trainer, 2026-10-07: CLR on the
    // waypoint list went to the runway list and CLR on the runway list to the STAR list
    it('returns one step with each CLR: waypoints, runway, transition, STAR list (6-5, KLN 89 trainer)', async () => {
        const unit = await bootOnApt7({sids: [], stars: true});
        await unit.panel.cursor('R');
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // ARR2
        await unit.panel.ent(); // TRNAA
        await unit.panel.ent(); // 09: the waypoints
        expect(rows('R')[5]).toBe('LOAD IN FPL');

        await unit.panel.clr();
        expect(rows('R')[1]).toBe('RUNWAY');
        await unit.panel.clr();
        expect(rows('R')[1]).toBe('TRANSITION');
        await unit.panel.clr();
        expect(rows('R').slice(0, 4)).toEqual([' KPRC', 'SELECT STAR', ' 1 ARR1', ' 2 ARR2']);
    });

    // 6-23 step 7: LOAD IN FPL for an airport that FPL 0 lacks asks to add the STAR and the airport. The sibling of the
    // test below, which asserts this question before CLR
    it('asks to add the airport and the STAR to FPL 0 when FPL 0 lacks the airport (6-23)', async () => {
        const unit = await bootOnApt7({sids: [], stars: true});
        await unit.panel.cursor('R');
        await unit.panel.ent(); // ARR1: the waypoints
        await unit.panel.ent(); // LOAD IN FPL

        expect(rows('R').slice(0, 5)).toEqual(['ARR1-Æ', 'PRESS ENT', 'TO ADD KPRC', 'AND STAR TO', 'FPL 0']);
    });

    // 6-5: CLR returns to the previous step. On the question to add the airport (6-23 step 7) the previous step is the
    // list of waypoints; APT 8 does so (Apt8Page.test.ts). Checked in the KLN 89 trainer, 2026-10-07: CLR on that
    // question returns to the waypoint list
    it('returns from the question to add the airport to the waypoints with CLR (6-5, KLN 89 trainer, #271)', async () => {
        const unit = await bootOnApt7({sids: [], stars: true});
        await unit.panel.cursor('R');
        await unit.panel.ent(); // ARR1: the waypoints
        await unit.panel.ent(); // LOAD IN FPL: KPRC is not in FPL 0, so the unit asks

        await unit.panel.clr();

        expect(rows('R').slice(1)).toEqual([' 1 TRNAA', ' 2 SIDAB', '', '', 'LOAD IN FPL']);
    });

    // 6-5: each further CLR steps back one list, from the waypoints of a STAR to the STAR list. ARR1 has neither a
    // transition nor a runway to ask for
    it('steps back one list with each CLR after the question to add the airport and the STAR (6-5)', async () => {
        const unit = await bootOnApt7({sids: [], stars: true});
        await unit.panel.cursor('R');
        await unit.panel.ent(); // ARR1: the waypoints
        await unit.panel.ent(); // LOAD IN FPL: the question

        await unit.panel.clr();
        expect(rows('R')[5]).toBe('LOAD IN FPL');
        await unit.panel.clr();

        expect(rows('R').slice(0, 4)).toEqual([' KPRC', 'SELECT STAR', ' 1 ARR1', ' 2 ARR2']);
    });

    // 6-5, 6-22: the same on a SID, whose runway and transition lists the CLR passes on its way back
    it('steps back from the question to add the airport and the SID through the waypoints, transitions and runways (6-5, 6-22)', async () => {
        const unit = await bootOnApt7({sids: ['DEP1'], stars: false});
        await unit.panel.cursor('R');
        await unit.panel.ent(); // DEP1: the runways
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // 27L: the transitions
        await unit.panel.ent(); // TRNAA: the waypoints
        await unit.panel.ent(); // LOAD IN FPL: the question
        expect(rows('R')[1]).toBe('PRESS ENT');

        await unit.panel.clr();
        expect(rows('R')).toEqual(['DEP1-SID', ' 1 SIDAC', ' 2 SIDAB', ' 3 TRNAA', '', 'LOAD IN FPL']);
        await unit.panel.clr();
        expect(rows('R')).toEqual(['DEP1-SID', 'TRANSITION', ' 1 TRNAA', ' 2 TRNAB', '', '']);
        await unit.panel.clr();
        expect(rows('R').slice(0, 2)).toEqual(['DEP1-SID', 'RUNWAY']);
        await unit.panel.clr();
        expect(rows('R').slice(0, 3)).toEqual([' KPRC', 'SELECT SID', ' 1 DEP1']);
    });

    // 6-5: the steps CLR goes back through keep the runway and the transition chosen before, so choosing the transition
    // again gives the same waypoints, with the legs of the runway 27L in front
    it('keeps the runway and the transition when the waypoints are chosen again after CLR from the question (6-5, 6-22)', async () => {
        const unit = await bootOnApt7({sids: ['DEP1'], stars: false});
        await unit.panel.cursor('R');
        await unit.panel.ent(); // DEP1: the runways
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // 27L: the transitions
        await unit.panel.ent(); // TRNAA: the waypoints
        await unit.panel.ent(); // LOAD IN FPL: the question
        await unit.panel.clr(); // the waypoints
        await unit.panel.clr(); // the transitions

        await unit.panel.ent(); // TRNAA again

        expect(rows('R')).toEqual(['DEP1-SID', ' 1 SIDAC', ' 2 SIDAB', ' 3 TRNAA', '', 'LOAD IN FPL']);
    });

    // 6-5: the same for a STAR, where the step back from the waypoints is the runway list and the transition is the one
    // that has to survive
    it('keeps the transition and the STAR when the waypoints are chosen again after CLR from the question (6-5, 6-23)', async () => {
        const unit = await bootOnApt7({sids: [], stars: true});
        await unit.panel.cursor('R');
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // ARR2: the transitions
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // TRNAB: the runways
        await unit.panel.ent(); // 09: the waypoints
        await unit.panel.ent(); // LOAD IN FPL: the question
        await unit.panel.clr(); // the waypoints
        await unit.panel.clr(); // the runways

        await unit.panel.ent(); // 09 again

        expect(rows('R').slice(0, 5)).toEqual(['ARR2-Æ', ' 1 TRNAB', ' 2 SIDAB', ' 3 SIDAA', '']);
    });
});

describe('APT 7 cursor after CLR', () => {
    // Checked in the KLN 89 trainer, 2026-10-07: CLR from the runway list returned to the STAR list with the cursor on,
    // on the STAR that had been chosen. The tests below do CLR from the transition list, which is by analogy (medium
    // confidence). The sibling of the pin below: CLR from the transition list returns to the STAR list
    it('returns from the transition list of the second STAR to the STAR list (6-5)', async () => {
        const unit = await bootOnApt7({sids: [], stars: true});
        await unit.panel.cursor('R');
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // ARR2: the transitions
        expect(rows('R').slice(0, 2)).toEqual(['ARR2-Æ', 'TRANSITION']);

        await unit.panel.clr();

        expect(rows('R').slice(0, 4)).toEqual([' KPRC', 'SELECT STAR', ' 1 ARR1', ' 2 ARR2']);
    });

    // Checked in the KLN 89 trainer, 2026-10-07 (medium): CLR from the runway list returned to the STAR list with the
    // cursor on the chosen STAR; the same for the transition list is by analogy
    it('keeps the cursor on the chosen STAR when CLR returns to the STAR list (KLN 89 trainer, #273)', async () => {
        const unit = await bootOnApt7({sids: [], stars: true});
        await unit.panel.cursor('R');
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // ARR2: the transitions

        await unit.panel.clr();

        expect(unit.panel.focused('R')).toEqual({row: 3, col: 12, text: ' 2 ARR2   '});
    });

    // 6-5: CLR goes back one step. That the cursor then stands on the transition chosen there is by analogy with the STAR
    // list (KLN 89 trainer, 2026-10-07, where CLR from the runway list returned to the STAR list); the transition list
    // itself was not observed
    it('keeps the cursor on the chosen transition when CLR returns to the transition list (6-5, by analogy with the KLN 89 trainer, #273)', async () => {
        const unit = await bootOnApt7({sids: [], stars: true});
        await unit.panel.cursor('R');
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // ARR2: the transitions
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // TRNAB: the runways
        expect(rows('R')[1]).toBe('RUNWAY'); // Precondition: the runway list shows

        await unit.panel.clr();

        expect(rows('R').slice(0, 4)).toEqual(['ARR2-Æ', 'TRANSITION', ' 1 TRNAA', ' 2 TRNAB']);
        expect(unit.panel.focused('R')).toEqual({row: 3, col: 12, text: ' 2 TRNAB'});
    });

    // 6-5: CLR goes back one step. That the cursor then stands on the runway chosen there is by analogy with the STAR
    // list (KLN 89 trainer, 2026-10-07, where CLR from the runway list returned to the STAR list); the runway list
    // itself was not observed
    it('keeps the cursor on the chosen runway when CLR returns to the runway list (6-5, by analogy with the KLN 89 trainer, #273)', async () => {
        const unit = await bootOnApt7({sids: ['DEP1'], stars: false});
        await unit.panel.cursor('R');
        await unit.panel.ent(); // DEP1: the runways
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // 27L: the transitions
        expect(rows('R')[1]).toBe('TRANSITION'); // Precondition: the transition list shows

        await unit.panel.clr();

        expect(rows('R').slice(0, 4)).toEqual(['DEP1-SID', 'RUNWAY', ' 1 RW09', ' 2 RW27L']);
        expect(unit.panel.focused('R')).toEqual({row: 3, col: 12, text: ' 2 RW27L'});
    });

    // The cursor of the SID list starts on the first SID. The trainer shows it for APT 7 as 6-4 does for APT 8
    it('puts the cursor on the first procedure when it comes on (6-4, KLN 89 trainer)', async () => {
        const unit = await bootOnApt7({sids: ['DEP1', 'DEP2'], stars: false});

        await unit.panel.cursor('R');

        expect(unit.panel.focused('R')).toEqual({row: 2, col: 12, text: ' 1 DEP1   '});
    });
});

describe('APT 7 page (characterization)', () => {
    // The code posts the message only when the cursor comes on by CRSR. A CLR that returns to the STAR list puts the
    // cursor on again, but it was on before, so a step back is not a new CRSR press (#273)
    it('posts no further OUTDATED DB when CLR returns to the STAR list with an expired database', async () => {
        const unit = await bootOnApt7({sids: [], stars: true}, 1, {start: new Date('2026-07-01T12:00:00Z')});
        await unit.panel.cursor('R');
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // ARR2: the transitions
        const seen = collectStatusMessages(unit);

        await unit.panel.clr();

        expect(unit.panel.focused('R')).toEqual({row: 3, col: 12, text: ' 2 ARR2   '}); // Precondition: the list is back with the cursor
        expect(seen).toEqual([]);
    });

    it('shows the STAR page with the cursor on the first STAR', async () => {
        const unit = await bootOnApt7({sids: ['DEP1'], stars: true}, 2);
        await unit.panel.cursor('R');

        expect(Screen.read().half('R')).toMatchInlineSnapshot(`
          " KPRC      
          SELECT STAR
           1 ARR1    
           2 ARR2    
                     
                     "
        `);
        expect(unit.panel.focused('R')).toEqual({row: 2, col: 12, text: ' 1 ARR1   '});
    });

    it('turns from APT 6 to the SID page first', async () => {
        await bootOnApt7({sids: ['DEP1'], stars: true}, 1);

        expect(rows('R')[1]).toBe('SELECT SID');
    });

    it('titles the steps of a STAR with its name and the STAR glyph', async () => {
        const unit = await bootOnApt7({sids: [], stars: true});
        await unit.panel.cursor('R');
        await unit.panel.ent(); // ARR1

        expect(rows('R')[0]).toBe('ARR1-Æ');
    });

    it('shows OUTDATED DB once when the cursor comes on with an expired database', async () => {
        // The fake clock's default start lies in the navdata cycle; 2026-07-01 is after it (sim/clock.ts)
        const unit = await bootOnApt7({sids: ['DEP1'], stars: false}, 1, {start: new Date('2026-07-01T12:00:00Z')});
        const seen = collectStatusMessages(unit);
        await unit.panel.cursor('R');

        expect(Screen.read().status().mode).toBe('OUTDATED DB');
        expect(seen).toEqual(['OUTDATED DB']);

        await unit.panel.cursor('R'); // turning the cursor off posts nothing

        expect(seen).toEqual(['OUTDATED DB']);
    });

    it('shows no status line message when the cursor comes on or goes off with a current database', async () => {
        const unit = await bootOnApt7({sids: ['DEP1'], stars: false});
        const seen = collectStatusMessages(unit);

        await unit.panel.cursor('R');
        await unit.panel.cursor('R');

        expect(seen).toEqual([]);
    });

    it('leaves out SIDs and STARs with an RF leg and numbers the others from 1', async () => {
        const unit = await bootOnApt7({sids: ['DEP1'], stars: true, rf: true}, 1);
        expect(rows('R')).toEqual([' KPRC', 'SELECT SID', ' 1 DEP1', '', '', '']);

        await unit.panel.inner('R', 1);

        expect(rows('R').slice(0, 4)).toEqual([' KPRC', 'SELECT STAR', ' 1 ARR1', ' 2 ARR2']);
    });

    it('has one APT 7 page when the only SID has an RF leg', async () => {
        await bootOnApt7({sids: [], stars: true, rf: true}, 1);

        expect(rows('R').slice(0, 4)).toEqual([' KPRC', 'SELECT STAR', ' 1 ARR1', ' 2 ARR2']);
        expect(Screen.read().status().right).toBe('APT 7');
    });

    it('has one APT 7 page when the only STAR has an RF leg', async () => {
        await bootOnApt7({sids: ['DEP1'], stars: false, rf: true}, 1);

        expect(rows('R').slice(0, 3)).toEqual([' KPRC', 'SELECT SID', ' 1 DEP1']);
        expect(Screen.read().status().right).toBe('APT 7');
    });

    // The cursor stands on APPROVE? in the question to add the airport: the code focuses the button; the guide's text does
    // not state it
    it('puts the cursor on APPROVE? in the question to add the airport and the SID', async () => {
        const unit = await bootOnApt7({sids: ['DEP1'], stars: false});
        await unit.panel.cursor('R');
        await unit.panel.ent(); // DEP1: the runways
        await unit.panel.ent(); // 09: the transitions
        await unit.panel.ent(); // TRNAA: the waypoints
        await unit.panel.ent(); // LOAD IN FPL

        expect(unit.panel.focused('R').row).toBe(5);
        expect(unit.panel.focused('R').text.trim()).toBe('APPROVE?');
    });

    it('puts the cursor on APPROVE? in the question to add the airport and the STAR', async () => {
        const unit = await bootOnApt7({sids: [], stars: true});
        await unit.panel.cursor('R');
        await unit.panel.ent(); // ARR1: the waypoints
        await unit.panel.ent(); // LOAD IN FPL

        expect(unit.panel.focused('R').row).toBe(5);
        expect(unit.panel.focused('R').text.trim()).toBe('APPROVE?');
    });

    // The return value of clear() is not visible on the screen (the main page discards it): this holds the contract of
    // CLAUDE.md, Input, that a CLR handler reports whether it handled the key
    it('characterizes clear(): not handled on the procedure list, handled one step further', async () => {
        const unit = await bootOnApt7({sids: [], stars: true});
        await unit.panel.cursor('R');
        expect((unit.props.pageManager.getCurrentPage() as MainPage).onInteractionEvent(EVT_CLR)).toBe(false);
        expect(rows('R').slice(0, 3)).toEqual([' KPRC', 'SELECT STAR', ' 1 ARR1']);

        await unit.panel.ent(); // ARR1: the waypoints
        expect((unit.props.pageManager.getCurrentPage() as MainPage).onInteractionEvent(EVT_CLR)).toBe(true);
    });
});

describe('APT 7 loading a second SID (characterization)', () => {
    it('replaces the SID that FPL 0 holds and shows FPL 0 on the left', async () => {
        const unit = await bootUnit(sidStarWorld({sids: ['DEPA', 'DEPB'], stars: false}));
        await settle(unit);
        await unit.panel.selectPage('L', 'NAV 1');
        await unit.panel.selectPage('R', 'APT 6');
        await unit.panel.inner('R', 1);

        // DEPA with the runway 09 and TRNAA. KPRC is not in FPL 0, so the unit asks to add it
        await unit.panel.cursor('R');
        await unit.panel.ent(); // DEPA: the runways
        await unit.panel.ent(); // 09: the transitions
        await unit.panel.ent(); // TRNAA: the waypoints
        await unit.panel.ent(); // LOAD IN FPL: the question
        await unit.panel.ent(); // APPROVE?
        await vi.advanceTimersByTimeAsync(1000);
        expect(Screen.read().status().right).toBe('APT 7'); // the load turned the cursor off

        expect(fpl0Legs(unit)).toEqual([
            ['KPRC', KLNLegType.USER], ['SIDAA', KLNLegType.SID], ['SIDAB', KLNLegType.SID], ['TRNAA', KLNLegType.SID],
        ]);
        expect(Screen.read().status().left).toBe('FPL 0');

        // DEPB with the runway 27L and TRNAB. KPRC is in FPL 0 now, so the unit asks only to replace the SID (#274)
        await unit.panel.cursor('R');
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // DEPB: the runways
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // 27L: the transitions
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // TRNAB: the waypoints
        await unit.panel.ent(); // LOAD IN FPL
        expect(fpl0Legs(unit).filter(l => l[0] === 'TRNAB')).toHaveLength(0); // Precondition: nothing is replaced before APPROVE?
        await unit.panel.ent(); // APPROVE? of the replace question (#274)
        await vi.advanceTimersByTimeAsync(1000);

        expect(fpl0Legs(unit)).toEqual([
            ['KPRC', KLNLegType.USER], ['SIDAC', KLNLegType.SID], ['SIDAB', KLNLegType.SID], ['TRNAB', KLNLegType.SID],
        ]);
    });
});

// 6-5: CLR steps back through the selection at any time, so every step after the procedure list takes CLR before FPL 0.
// The STAR replace question is covered with the tests of #383 above. The trainer check of 2026-10-23 covered the STAR
// and SID transition lists, the STAR waypoints and the SID add question (docs/kln89-trainer-record.md)
describe('APT 7 selection steps with FPL 0 on the left, its cursor off (6-5, #383)', () => {
    const TRAINER = 'AVsoftech KLN 90B trainer, 2026-10-23';

    const SID_LIST = [' KPRC', 'SELECT SID', ' 1 DEP1', '', '', ''];
    const SID_RUNWAYS = ['DEP1-SID', 'RUNWAY', ' 1 RW09', ' 2 RW27L', '', ''];
    const SID_TRANSITIONS = ['DEP1-SID', 'TRANSITION', ' 1 TRNAA', ' 2 TRNAB', '', ''];
    const SID_WAYPOINTS = ['DEP1-SID', ' 1 SIDAA', ' 2 SIDAB', ' 3 TRNAA', '', 'LOAD IN FPL'];
    const STAR_LIST = [' KPRC', 'SELECT STAR', ' 1 ARR1', ' 2 ARR2', '', ''];
    const STAR_TRANSITIONS = ['ARR2-Æ', 'TRANSITION', ' 1 TRNAA', ' 2 TRNAB', '', ''];
    const STAR_RUNWAYS = ['ARR2-Æ', 'RUNWAY', ' 1 RW09', ' 2 RW27L', '', ''];
    const STAR_WAYPOINTS = ['ARR2-Æ', ' 1 TRNAB', ' 2 SIDAB', ' 3 SIDAA', '', 'LOAD IN FPL'];

    /** The SID of DEP1 by the runway 09 and TRNAA, as far as the step goes (the cursor is on at the SID list) */
    async function toSidStep(unit: HeadlessUnit, steps: number) {
        if (steps >= 1) await unit.panel.ent(); // DEP1: the runways
        if (steps >= 2) await unit.panel.ent(); // 09: the transitions
        if (steps >= 3) await unit.panel.ent(); // TRNAA: the waypoints
        if (steps >= 4) await unit.panel.ent(); // LOAD IN FPL: KPRC is not in FPL 0, so the unit asks
    }

    /** The STAR ARR2 by TRNAB and the runway 09, as far as the step goes (the cursor is on at the STAR list) */
    async function toStarStep(unit: HeadlessUnit, steps: number) {
        await unit.panel.outer('R', 1); // ARR2
        if (steps >= 1) await unit.panel.ent(); // the transitions
        if (steps >= 2) {
            await unit.panel.outer('R', 1);
            await unit.panel.ent(); // TRNAB: the runways
        }
        if (steps >= 3) await unit.panel.ent(); // 09: the waypoints
        if (steps >= 4) await unit.panel.ent(); // LOAD IN FPL: KPRC is not in FPL 0, so the unit asks
    }

    // FPL 0 holds two waypoints that are not KPRC, so the unit asks to add it at the end of each flow
    it.each([
        {name: 'SID runway list', type: 'SID', steps: 1, expected: SID_LIST, source: '6-5'},
        {name: 'SID transition list', type: 'SID', steps: 2, expected: SID_RUNWAYS, source: TRAINER},
        {name: 'SID waypoints', type: 'SID', steps: 3, expected: SID_TRANSITIONS, source: '6-5'},
        {name: 'SID add question', type: 'SID', steps: 4, expected: SID_WAYPOINTS, source: TRAINER},
        {name: 'STAR transition list', type: 'STAR', steps: 1, expected: STAR_LIST, source: TRAINER},
        {name: 'STAR runway list', type: 'STAR', steps: 2, expected: STAR_TRANSITIONS, source: '6-5'},
        {name: 'STAR waypoints', type: 'STAR', steps: 3, expected: STAR_RUNWAYS, source: TRAINER},
        {name: 'STAR add question', type: 'STAR', steps: 4, expected: STAR_WAYPOINTS, source: '6-5'},
    ])('steps back from the $name to the previous step ($source, #383)', async ({type, steps, expected}) => {
        const w = sidStarWorld({sids: type === 'SID' ? ['DEP1'] : [], stars: type === 'STAR'});
        const unit = await bootUnit({...w, storage: savedFlightplan(0, [w.facilities[1], w.facilities[2]])});
        await settle(unit);
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.selectPage('R', 'APT 6');
        await unit.panel.inner('R', 1);
        await unit.panel.cursor('R');
        if (type === 'SID') {
            await toSidStep(unit, steps);
        } else {
            await toStarStep(unit, steps);
        }
        expect(Screen.read().status().left).toBe('FPL 0'); // Precondition: FPL 0, cursor off
        expect(rows('R')).not.toEqual(expected); // Precondition: the step shows, not the one before it
        const left = rows('L');
        await unit.panel.clr();

        expect(rows('R')).toEqual(expected);
        expect(rows('L')).toEqual(left); // no DELETE FPL?
    });
});

// The room question of an FPL 0 insert on the left while APT 7 is on a selection step on the right. Both hold an open
// entry, and the left takes CLR first (#307): CLR cancels the question and APT 7 keeps its step (#380, #383)
describe('APT 7 selection step on the right of the room question of an FPL 0 insert (#380, #383)', () => {
    const leftRows = () => Screen.read().half('L').split('\n').map(r => r.trimEnd());
    const FILLERS = Array.from({length: 30}, (_, i) => `FL${String(i).padStart(2, '0')}`);

    it('cancels the question on CLR and leaves APT 7 on its step (#380, #383)', async () => {
        const w = approachWorld();
        const east = (nm: number) => pointFrom(w.mapaa, 90, nm);
        const sidaa = intersection('SIDAA', east(8).lat, east(8).lon);
        const sidab = intersection('SIDAB', east(20).lat, east(20).lon);
        const kprc = withProcedures(w.kprc, {
            approaches: [],
            departures: [sid('DEP1', {runways: [{runway: '09', legs: [Leg.CA(90), Leg.DF(sidaa)]}], common: [Leg.TF(sidab)]})],
        });
        const fillers = FILLERS.map((ident, i) => intersection(ident, 46.5, 7.0 + 0.02 * i));
        // The aircraft on the way to the seventh filler, so the first waypoint can make room
        const unit = await bootUnit({
            facilities: [kprc, sidaa, sidab, ...fillers], position: {lat: 46.5, lon: 7.12},
            storage: savedFlightplan(0, fillers),
        });
        await settle(unit);
        await unit.panel.selectPage('R', 'APT 1');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'KPRC');
        await unit.panel.cursor('R');
        await unit.panel.selectPage('R', 'APT 7');
        await unit.panel.cursor('R');
        await unit.panel.ent(); // DEP1: the next step of the selection
        const mainPage = unit.props.pageManager.getCurrentPage() as MainPage;
        expect(mainPage.getRightPage().hasOpenEntry()).toBe(true); // Precondition: APT 7 is on a selection step
        const right = rows('R');

        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorToTop('L');
        await unit.panel.outer('L', 1); // FL01
        await unit.panel.inner('L', 1); // the insert asks for room
        expect(leftRows()).toEqual(['DELETING', 'WPT   1', 'TO MAKE', 'ROOM IN', 'FLIGHTPLAN-', 'CONTINUE?']); // Precondition
        await unit.panel.clr();

        expect(mainPage.getLeftPage()).not.toBeInstanceOf(MakeRoomPage);
        expect(rows('R')).toEqual(right);
        expect(fplIdents(unit)).toEqual(FILLERS);
    });
});

// #409 6-22, figure 6-35: the runway list offers only the runways the unit can tell apart. PORTE9 at KSFO lists one entry
// per pair of parallels; the AVsoftech KLN 90B trainer asks no runway for CHINS2 at KBFI, whose runways differ only in
// legs the unit drops (2026-10-26). A merged entry, and a skipped runway step, load the first runway of the entry
describe('APT 7 runways the unit cannot tell apart (#409)', () => {
    /** KPRC of sidStarWorld() with only the procedures `build` makes from its fixes, on APT 7 */
    async function bootWith(build: (fix: (ident: string) => Facility) => { departures?: Procedure[]; arrivals?: Procedure[] }): Promise<HeadlessUnit> {
        const w = sidStarWorld({sids: [], stars: false});
        const fix = (ident: string) => w.facilities.find(f => f.icaoStruct.ident === ident)!;
        const kprc = w.facilities[0] as AirportFacility;
        const facilities = [withProcedures(kprc, {approaches: [...kprc.approaches], ...build(fix)}), ...w.facilities.slice(1)];
        const unit = await bootUnit({facilities, position: w.position});
        await settle(unit);
        await unit.panel.selectPage('R', 'APT 7');
        return unit;
    }

    /** The runway of every leg of FPL 0 of the type, as [number, designator] */
    const runwaysOf = (unit: HeadlessUnit, type: KLNLegType) => unit.props.memory.fplPage.flightplans[0].getLegs()
        .filter(leg => leg.type === type).map(leg => [leg.procedure!.runwayNumber, leg.procedure!.runwayDesignator]);

    /** LOAD IN FPL and the question that adds KPRC */
    async function loadAndAdd(unit: HeadlessUnit): Promise<void> {
        await unit.panel.ent(); // LOAD IN FPL
        await unit.panel.ent(); // add KPRC
        await vi.advanceTimersByTimeAsync(1000);
    }

    /** The shape of CHINS5 at KBFI in the sim's navdata (AIRAC 2610): the runways differ only in the vectors at the end */
    const arr3 = (fix: (ident: string) => Facility) => ({
        arrivals: [star('ARR3', {
            common: [Leg.IF(fix('TRNAA')), Leg.TF(fix('SIDAB'))],
            runways: [
                {runway: '14L', legs: [Leg.TF(fix('SIDAA')), Leg.VM(140)]}, {runway: '14R', legs: [Leg.TF(fix('SIDAA')), Leg.VM(140)]},
                {runway: '32L', legs: [Leg.TF(fix('SIDAA')), Leg.VM(320)]}, {runway: '32R', legs: [Leg.TF(fix('SIDAA')), Leg.VM(320)]},
            ],
        })],
    });

    /** Two pairs of parallels, as PORTE9 in figure 6-35 */
    const dep3 = (fix: (ident: string) => Facility) => ({
        departures: [sid('DEP3', {
            runways: [
                {runway: '01L', legs: [Leg.CA(10), Leg.DF(fix('SIDAA'))]}, {runway: '01R', legs: [Leg.CA(10), Leg.DF(fix('SIDAA'))]},
                {runway: '19L', legs: [Leg.CA(190), Leg.DF(fix('SIDAC'))]}, {runway: '19R', legs: [Leg.CA(190), Leg.DF(fix('SIDAC'))]},
            ],
            common: [Leg.TF(fix('SIDAB'))],
            transitions: [{name: 'TRNAA', legs: [Leg.TF(fix('TRNAA'))]}, {name: 'TRNAB', legs: [Leg.TF(fix('TRNAB'))]}],
        })],
    });

    /** Every runway the same; the transitions given */
    const dep4 = (transitions: string[]) => (fix: (ident: string) => Facility) => ({
        departures: [sid('DEP4', {
            runways: [{runway: '09', legs: [Leg.CA(90), Leg.DF(fix('SIDAA'))]}, {runway: '27', legs: [Leg.CA(270), Leg.DF(fix('SIDAA'))]}],
            common: [Leg.TF(fix('SIDAB'))],
            transitions: transitions.map(name => ({name, legs: [Leg.TF(fix(name))]})),
        })],
    });

    it('asks for no runway for a STAR whose runways all give the same waypoints (AVsoftech KLN 90B trainer, 2026-10-26)', async () => {
        const unit = await bootWith(arr3);
        await unit.panel.cursor('R');
        await unit.panel.ent(); // ARR3

        expect(rows('R')).toEqual(['ARR3-Æ', ' 1 TRNAA', ' 2 SIDAB', ' 3 SIDAA', '', 'LOAD IN FPL']);
    });

    it('loads the first runway of a STAR whose runway step was skipped', async () => {
        const unit = await bootWith(arr3);
        await unit.panel.cursor('R');
        await unit.panel.ent(); // ARR3: the waypoints
        await loadAndAdd(unit);

        expect(runwaysOf(unit, KLNLegType.STAR)).toEqual(Array(3).fill([14, RunwayDesignator.RUNWAY_DESIGNATOR_LEFT]));
    });

    it('lists parallels with the same waypoints once as RWnnB (6-22, figure 6-35)', async () => {
        const unit = await bootWith(dep3);
        await unit.panel.cursor('R');
        await unit.panel.ent(); // DEP3

        expect(rows('R')).toEqual(['DEP3-SID', 'RUNWAY', ' 1 RW01B', ' 2 RW19B', '', '']);
    });

    it('loads the first runway of a merged entry', async () => {
        const unit = await bootWith(dep3);
        await unit.panel.cursor('R');
        await unit.panel.ent(); // DEP3: the runways
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // RW19B: the transitions
        await unit.panel.ent(); // TRNAA: the waypoints
        await loadAndAdd(unit);

        expect(runwaysOf(unit, KLNLegType.SID)).toEqual(Array(3).fill([19, RunwayDesignator.RUNWAY_DESIGNATOR_LEFT]));
    });

    it('puts the cursor back on the merged entry after CLR (#273)', async () => {
        const unit = await bootWith(dep3);
        await unit.panel.cursor('R');
        await unit.panel.ent(); // DEP3: the runways
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // RW19B: the transitions

        await unit.panel.clr();

        expect(rows('R').slice(0, 2)).toEqual(['DEP3-SID', 'RUNWAY']);
        expect(unit.panel.focused('R').text).toBe(' 2 RW19B');
    });

    it('goes from the SID straight to the transitions and back to the SID list when its runways merge (6-5)', async () => {
        const unit = await bootWith(dep4(['TRNAA', 'TRNAB']));
        await unit.panel.cursor('R');
        await unit.panel.ent(); // DEP4
        expect(rows('R')).toEqual(['DEP4-SID', 'TRANSITION', ' 1 TRNAA', ' 2 TRNAB', '', '']);

        await unit.panel.clr();

        expect(rows('R').slice(0, 3)).toEqual([' KPRC', 'SELECT SID', ' 1 DEP4']);
    });

    it('goes from the SID straight to the waypoints and back to the SID list with merged runways and one transition (6-5)', async () => {
        const unit = await bootWith(dep4(['TRNAA']));
        await unit.panel.cursor('R');
        await unit.panel.ent(); // DEP4
        expect(rows('R')).toEqual(['DEP4-SID', ' 1 SIDAA', ' 2 SIDAB', ' 3 TRNAA', '', 'LOAD IN FPL']);

        await unit.panel.clr();

        expect(rows('R').slice(0, 3)).toEqual([' KPRC', 'SELECT SID', ' 1 DEP4']);
    });

    // APT 7 takes the only en-route transition of a SID itself, so it is the chosen one when the runways are compared:
    // here the transition starts at the fix of runway 09, which the load drops as a duplicate, so both runways give
    // TRNAA, TRNAB. Forward and after CLR the same rule applies
    it('asks no runway for a SID whose only transition makes its runways alike, also after CLR (6-5)', async () => {
        const unit = await bootWith(fix => ({
            departures: [sid('DEP5', {
                runways: [{runway: '09', legs: [Leg.CA(90), Leg.DF(fix('TRNAA'))]}, {runway: '27', legs: [Leg.CA(270), Leg.VM(270)]}],
                transitions: [{name: 'TRNAA', legs: [Leg.IF(fix('TRNAA')), Leg.TF(fix('TRNAB'))]}],
            })],
        }));
        await unit.panel.cursor('R');
        await unit.panel.ent(); // DEP5
        expect(rows('R')).toEqual(['DEP5-SID', ' 1 TRNAA', ' 2 TRNAB', '', '', 'LOAD IN FPL']);

        await unit.panel.clr();

        expect(rows('R').slice(0, 3)).toEqual([' KPRC', 'SELECT SID', ' 1 DEP5']);
    });

    it('goes back from the waypoints to the transitions for a STAR whose runways merge (6-5)', async () => {
        const unit = await bootWith(fix => ({
            arrivals: [star('ARR4', {
                transitions: [{name: 'TRNAA', legs: [Leg.IF(fix('TRNAA'))]}, {name: 'TRNAB', legs: [Leg.IF(fix('TRNAB'))]}],
                common: [Leg.TF(fix('SIDAB'))],
                runways: [{runway: '14L', legs: [Leg.TF(fix('SIDAA'))]}, {runway: '14R', legs: [Leg.TF(fix('SIDAA'))]}, {runway: '32', legs: [Leg.TF(fix('SIDAA'))]}],
            })],
        }));
        await unit.panel.cursor('R');
        await unit.panel.ent(); // ARR4: the transitions
        await unit.panel.outer('R', 1);
        await unit.panel.ent(); // TRNAB
        expect(rows('R')).toEqual(['ARR4-Æ', ' 1 TRNAB', ' 2 SIDAB', ' 3 SIDAA', '', 'LOAD IN FPL']);

        await unit.panel.clr();

        expect(rows('R')).toEqual(['ARR4-Æ', 'TRANSITION', ' 1 TRNAA', ' 2 TRNAB', '', '']);
    });
});

describe('APT 7 page on a change of airport', () => {
    /** KAAA with the SID DEP1 and KBBB with the SID OTH1; the aircraft is at KAAA, and APT 7 shows KAAA's SIDs */
    async function bootTwoAirports(): Promise<HeadlessUnit> {
        const sidLegs = {runways: [{runway: '27', legs: [Leg.CA(270), Leg.DF(depaa)]}], common: [Leg.TF(enraa)]};
        const kaaa = withProcedures(airport('KAAA', 47.0, 8.0), {departures: [sid('DEP1', sidLegs)]});
        const kbbb = withProcedures(airport('KBBB', 47.1, 8.0), {departures: [sid('OTH1', sidLegs)]});
        const unit = await bootUnit({facilities: [kaaa, kbbb, depaa, enraa], position: {lat: 47, lon: 8}});
        await settle(unit);
        await unit.panel.selectPage('R', 'APT 7');
        expect(rows('R').slice(0, 3)).toEqual([' KAAA', 'SELECT SID', ' 1 DEP1']);
        return unit;
    }

    // 3-24, 3-49: the scan knob changes the airport of all APT pages; APT 7 shows the airport scanned to and its SIDs,
    // as APT 8 shows its approaches
    it('shows the airport scanned to and its SIDs (3-24, #486)', async () => {
        const unit = await bootTwoAirports();

        await unit.panel.scan();
        await unit.panel.inner('R', 1);
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.scan();

        expect(rows('R').slice(0, 3)).toEqual([' KBBB', 'SELECT SID', ' 1 OTH1']);
        expect(unit.errors).toEqual([]);
    });

    // #486: the identifier entered on APT 7 itself keeps the cursor on the identifier and shows the new airport's SIDs
    it('keeps the cursor while the identifier is entered on APT 7 (#486)', async () => {
        const unit = await bootTwoAirports();

        await unit.panel.cursor('R');
        await unit.panel.cursorToTop('R'); // the cursor starts on the SID list (6-4)
        await unit.panel.enterIdent('R', 'KBBB');
        await vi.advanceTimersByTimeAsync(1000);

        expect(rows('R').slice(0, 3)).toEqual([' KBBB', 'SELECT SID', ' 1 OTH1']);
        expect(Screen.read().maskRows('R')[0]).toContain('I');
        expect(unit.errors).toEqual([]);
    });

    // 3-49, #486: the scan from the STAR page of KAAA reaches KBBB, which has SIDs only; APT 7 shows KBBB's SIDs and not
    // the note of an airport without procedures
    it('shows the SIDs of an airport without STARs after a scan from the STAR page (3-49, #486)', async () => {
        const sidLegs = {runways: [{runway: '27', legs: [Leg.CA(270), Leg.DF(depaa)]}], common: [Leg.TF(enraa)]};
        const kaaa = withProcedures(airport('KAAA', 47.0, 8.0), {
            departures: [sid('DEP1', sidLegs)],
            arrivals: [star('ARR1', {common: [Leg.IF(enraa), Leg.TF(depaa)]})],
        });
        const kbbb = withProcedures(airport('KBBB', 47.1, 8.0), {departures: [sid('OTH1', sidLegs)]});
        const unit = await bootUnit({facilities: [kaaa, kbbb, depaa, enraa], position: {lat: 47, lon: 8}});
        await settle(unit);
        await unit.panel.selectPage('R', 'APT 7');
        expect(rows('R').slice(0, 3)).toEqual([' KAAA', 'SELECT STAR', ' 1 ARR1']); // selectPage stops on the last APT 7 page

        await unit.panel.scan();
        await unit.panel.inner('R', 1);
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.scan();

        expect(rows('R').slice(0, 3)).toEqual([' KBBB', 'SELECT SID', ' 1 OTH1']);
        expect(unit.errors).toEqual([]);
    });

    // 3-45, 3-49: the arrow marks the active airport on APT 7 also when its identifier is entered there, as it does after
    // a scan. FPL 0 KAAA to KBBB, with the aircraft nearer to KBBB, makes KBBB active; APT 7 opens on KAAA, the first
    // airport of the scan list.
    it('shows the arrow after the identifier of the active airport is entered on APT 7 (3-49, #486)', async () => {
        const sidLegs = {runways: [{runway: '27', legs: [Leg.CA(270), Leg.DF(depaa)]}], common: [Leg.TF(enraa)]};
        const kaaa = withProcedures(airport('KAAA', 47.3, 8.0), {departures: [sid('DEP1', sidLegs)]});
        const kbbb = withProcedures(airport('KBBB', 47.1, 8.0), {departures: [sid('OTH1', sidLegs)]});
        const unit = await bootUnit({
            facilities: [kaaa, kbbb, depaa, enraa], position: {lat: 47.0, lon: 8.0},
            storage: savedFlightplan(0, [kaaa, kbbb]),
        });
        await settle(unit);
        await unit.panel.selectPage('R', 'APT 7');
        expect(rows('R')[0]).toBe(' KAAA');

        await unit.panel.cursor('R');
        await unit.panel.cursorToTop('R');
        await unit.panel.enterIdent('R', 'KBBB');
        await vi.advanceTimersByTimeAsync(1000);

        expect(rows('R').slice(0, 3)).toEqual(['›KBBB', 'SELECT SID', ' 1 OTH1']);
        expect(unit.errors).toEqual([]);
    });
});

describe('APT 7 page with the cursor on the nearest rank', () => {
    // 3-24: as long as the cursor stays parked on nr 1, the page shows the nearest airport as the flight goes on (#268
    // for APT 1). KBBB is nearest at the start, then the aircraft moves next to KCCC. The procedure page changes its own
    // airport in its tick and hands it to the parent page, which updates the identifier, the page count and the
    // procedure type (#535).
    const sidLegs = {runways: [{runway: '27', legs: [Leg.CA(270), Leg.DF(depaa)]}], common: [Leg.TF(enraa)]};
    const starLegs = {common: [Leg.IF(enraa), Leg.TF(depaa)]};

    /** Parks the right cursor on nr 1 of APT 7 with KBBB nearest; coming from APT 8, the inner knob lands on the last APT 7 page */
    async function parkOnKbbb(kbbb: AirportFacility, kccc: AirportFacility, options: Partial<BootOptions> = {}): Promise<HeadlessUnit> {
        const unit = await bootUnit({facilities: [kbbb, kccc, depaa, enraa], position: {lat: 47.19, lon: 8.0}, ...options});
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        await unit.panel.msg();
        await unit.panel.ent();
        await unit.panel.selectPage('R', 'APT 7');
        await unit.panel.cursor('R');
        await unit.panel.cursorTo('R', 'nr 1');
        return unit;
    }

    async function flyToKccc(unit: HeadlessUnit): Promise<void> {
        unit.env.sim.set('PLANE LATITUDE', 'degrees', 47.59);
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
    }

    it('follows the nearest airport while the cursor is parked on nr 1 (3-24, #535)', async () => {
        const kbbb = withProcedures(airport('KBBB', 47.2, 8.0), {departures: [sid('BBB1', sidLegs)]});
        const kccc = withProcedures(airport('KCCC', 47.6, 8.0), {departures: [sid('CCC1', sidLegs)]});
        const unit = await parkOnKbbb(kbbb, kccc);
        expect(rows('R').slice(0, 3)).toEqual([' KBBB  nr 1', 'SELECT SID', ' 1 BBB1']);

        await flyToKccc(unit);

        expect(rows('R').slice(0, 3)).toEqual([' KCCC  nr 1', 'SELECT SID', ' 1 CCC1']);
        expect(unit.panel.focused('R').text).toBe('nr 1');
    });

    it('leaves the STAR page for a nearest airport with SIDs only, with one page and the SID list (3-24, #535)', async () => {
        // KBBB has two pages and the cursor is parked on its STAR page. KCCC has SIDs only, so the parent page must drop
        // to one page and the SID list.
        const kbbb = withProcedures(airport('KBBB', 47.2, 8.0), {departures: [sid('BBB1', sidLegs)], arrivals: [star('BBB2', starLegs)]});
        const kccc = withProcedures(airport('KCCC', 47.6, 8.0), {departures: [sid('CCC1', sidLegs)]});
        const unit = await parkOnKbbb(kbbb, kccc);
        expect(rows('R').slice(0, 3)).toEqual([' KBBB  nr 1', 'SELECT STAR', ' 1 BBB2']);

        await flyToKccc(unit);

        expect(rows('R').slice(0, 3)).toEqual([' KCCC  nr 1', 'SELECT SID', ' 1 CCC1']);
        expect(unit.panel.focused('R').text).toBe('nr 1');
        await unit.panel.cursor('R');
        expect(Screen.read().status().right).toBe('APT 7');
    });

    it('turns from the SID list to the STAR list for a nearest airport with STARs only (3-24, #535)', async () => {
        const kbbb = withProcedures(airport('KBBB', 47.2, 8.0), {departures: [sid('BBB1', sidLegs)]});
        const kccc = withProcedures(airport('KCCC', 47.6, 8.0), {arrivals: [star('CCC2', starLegs)]});
        const unit = await parkOnKbbb(kbbb, kccc);
        expect(rows('R').slice(0, 3)).toEqual([' KBBB  nr 1', 'SELECT SID', ' 1 BBB1']);

        await flyToKccc(unit);

        expect(rows('R').slice(0, 3)).toEqual([' KCCC  nr 1', 'SELECT STAR', ' 1 CCC2']);
        expect(unit.panel.focused('R').text).toBe('nr 1');
    });

    it('returns to the SID page when the new nearest airport has SIDs and STARs, as a scan does (3-24, #486, #535)', async () => {
        // As after a scan or an identifier entry, a new airport starts on its first page, the SID list, whichever page the
        // old one was on. 3-24 does not say; the real unit was not checked
        const kbbb = withProcedures(airport('KBBB', 47.2, 8.0), {departures: [sid('BBB1', sidLegs)], arrivals: [star('BBB2', starLegs)]});
        const kccc = withProcedures(airport('KCCC', 47.6, 8.0), {departures: [sid('CCC1', sidLegs)], arrivals: [star('CCC2', starLegs)]});
        const unit = await parkOnKbbb(kbbb, kccc);
        expect(rows('R').slice(0, 3)).toEqual([' KBBB  nr 1', 'SELECT STAR', ' 1 BBB2']);

        await flyToKccc(unit);

        expect(rows('R').slice(0, 3)).toEqual([' KCCC  nr 1', 'SELECT SID', ' 1 CCC1']);
        await unit.panel.cursor('R');
        expect(Screen.read().status().right).toBe('APT+7');
    });

    it('shows the empty-database text for a nearest airport without SIDs and STARs (3-24, #535)', async () => {
        const kbbb = withProcedures(airport('KBBB', 47.2, 8.0), {departures: [sid('BBB1', sidLegs)]});
        const kccc = airport('KCCC', 47.6, 8.0);
        const unit = await parkOnKbbb(kbbb, kccc);

        await flyToKccc(unit);

        expect(rows('R').slice(0, 3)).toEqual([' KCCC  nr 1', 'NO SID/STAR', 'FOR THIS']);
        expect(unit.panel.focused('R').text).toBe('nr 1');
        await unit.panel.cursor('R');
        expect(Screen.read().status().right).toBe('APT 7');
    });

    it('shows the arrow when the new nearest airport is the active waypoint (3-24, 3-49, #535)', async () => {
        // FPL 0 KBBB to KCCC makes KCCC active
        const kbbb = withProcedures(airport('KBBB', 47.2, 8.0), {departures: [sid('BBB1', sidLegs)]});
        const kccc = withProcedures(airport('KCCC', 47.6, 8.0), {departures: [sid('CCC1', sidLegs)]});
        const unit = await parkOnKbbb(kbbb, kccc, {storage: savedFlightplan(0, [kbbb, kccc])});
        expect(rows('R')[0]).toBe(' KBBB  nr 1');

        await flyToKccc(unit);

        expect(rows('R').slice(0, 3)).toEqual(['›KCCC  nr 1', 'SELECT SID', ' 1 CCC1']);
    });
});

// #480: on a round trip the airport is in FPL 0 twice. A STAR goes in front of the last time it is there (checked in the
// KLN 89 trainer, 2026-11-25), a SID behind the first (6-22; the 89's database has no SID, the AVsoftech KLN 90B trainer
// did the same)
describe('APT 7 loading a procedure for an airport that FPL 0 holds twice (#480)', () => {
    function roundTrip(extra: Facility[] = []) {
        const w = approachWorld();
        const east = (nm: number) => pointFrom(w.mapaa, 90, nm);
        const straa = intersection('STRAA', east(30).lat, east(30).lon);
        const strab = intersection('STRAB', east(12).lat, east(12).lon);
        const sidaa = intersection('SIDAA', east(8).lat, east(8).lon);
        const sidab = intersection('SIDAB', east(20).lat, east(20).lon);
        const kprc = withProcedures(w.kprc, {
            approaches: [],
            departures: [sid('DEP1', {runways: [{runway: '09', legs: [Leg.CA(90), Leg.DF(sidaa)]}], common: [Leg.TF(sidab)]})],
            arrivals: [star('ARR1', {common: [Leg.IF(straa), Leg.TF(strab)]})],
        });
        return {
            w, kprc,
            facilities: [kprc, w.enraa, straa, strab, sidaa, sidab, ...extra],
        };
    }

    it('puts the STAR in front of the last KPRC of a round trip (checked in the KLN 89 trainer, 2026-11-25, #480)', async () => {
        const {w, kprc, facilities} = roundTrip();
        const unit = await bootUnit({facilities, position: w.north(40), storage: savedFlightplan(0, [kprc, w.enraa, kprc])});
        await settle(unit);
        await unit.panel.selectPage('R', 'APT 6');
        await unit.panel.inner('R', 2); // the STAR page
        await unit.panel.cursor('R');
        await unit.panel.ent(); // ARR1: the waypoints
        await unit.panel.ent(); // LOAD IN FPL
        await vi.advanceTimersByTimeAsync(1000);

        expect(fpl0Legs(unit)).toEqual([
            ['KPRC', KLNLegType.USER], ['ENRAA', KLNLegType.USER], ['STRAA', KLNLegType.STAR], ['STRAB', KLNLegType.STAR],
            ['KPRC', KLNLegType.USER],
        ]);
    });

    // The active waypoint past both: the STAR still goes in front of the last KPRC, behind the active waypoint, which stays
    it('puts the STAR in front of the last KPRC with the active waypoint past it (checked in the KLN 89 trainer, 2026-11-25, #480)', async () => {
        const kuuuPos = approachWorld().north(90);
        const kuuu = airport('KUUU', kuuuPos.lat, kuuuPos.lon);
        const {w, kprc, facilities} = roundTrip([kuuu]);
        const unit = await bootUnit({facilities, position: w.north(40), storage: savedFlightplan(0, [kprc, w.enraa, kprc, kuuu])});
        await settle(unit);
        await unit.panel.directTo('KUUU');
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(3); // Precondition

        await unit.panel.selectPage('R', 'APT 1');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'KPRC');
        await unit.panel.cursor('R');
        await unit.panel.selectPage('R', 'APT 6');
        await unit.panel.inner('R', 2); // the STAR page
        expect(rows('R')[0]).toContain('KPRC'); // Precondition: the STARs of KPRC
        await unit.panel.cursor('R');
        await unit.panel.ent(); // ARR1: the waypoints
        await unit.panel.ent(); // LOAD IN FPL
        await vi.advanceTimersByTimeAsync(1000);

        expect(fpl0Legs(unit)).toEqual([
            ['KPRC', KLNLegType.USER], ['ENRAA', KLNLegType.USER], ['STRAA', KLNLegType.STAR], ['STRAB', KLNLegType.STAR],
            ['KPRC', KLNLegType.USER], ['KUUU', KLNLegType.USER],
        ]);
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(5);
    });

    it('puts the SID behind the first KPRC of a round trip (6-22; AVsoftech KLN 90B trainer, 2026-11-25, #480)', async () => {
        const {w, kprc, facilities} = roundTrip();
        const unit = await bootUnit({facilities, position: w.north(40), storage: savedFlightplan(0, [kprc, w.enraa, kprc])});
        await settle(unit);
        await unit.panel.selectPage('R', 'APT 6');
        await unit.panel.inner('R', 1); // the SID page
        await unit.panel.cursor('R');
        await unit.panel.ent(); // DEP1: its only runway and no transition
        await vi.advanceTimersByTimeAsync(1000);
        if (Screen.read().text().includes('LOAD IN FPL')) {
            await unit.panel.ent(); // LOAD IN FPL
        }
        await vi.advanceTimersByTimeAsync(1000);

        expect(fpl0Legs(unit)).toEqual([
            ['KPRC', KLNLegType.USER], ['SIDAA', KLNLegType.SID], ['SIDAB', KLNLegType.SID], ['ENRAA', KLNLegType.USER],
            ['KPRC', KLNLegType.USER],
        ]);
    });
});

// #555: in the KLN 89 trainer (2026-11-30, 2 runs) a STAR load that added the airport moved a Direct To to that airport,
// made outside the plan, onto the new plan copy: the Direct To symbol stayed, and FPL 0 and a fresh ACT page showed its
// number. The same rule links any FPL 0 edit that adds the target (test/render/data/flightplan/ActiveWaypoint.test.ts)
describe('APT 7 STAR load under a Direct To to its airport outside FPL 0 (6-23, #555)', () => {
    it('moves the Direct To onto the airport the load adds to FPL 0 (#555)', async () => {
        const world = sidStarWorld({sids: [], stars: true});
        const [, enraa, , , , , , , , sidac] = world.facilities;
        const unit = await bootUnit({...world, storage: savedFlightplan(0, [enraa, sidac])});
        await settle(unit);
        await unit.panel.directTo('KPRC', {waitMs: 2000});
        const activeWaypoint = unit.props.memory.navPage.activeWaypoint;
        expect(activeWaypoint.getActiveFplIdx()).toBe(-1); // precondition: outside FPL 0
        await unit.panel.selectPage('R', 'APT 6');
        await unit.panel.inner('R', 1);
        await unit.panel.cursor('R');
        await unit.panel.ent(); // ARR1: the waypoints
        await unit.panel.ent(); // LOAD IN FPL
        expect(rows('R').slice(2, 4)).toEqual(['TO ADD KPRC', 'AND STAR TO']); // precondition: the question to add the airport

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(3000);

        expect(fplIdents(unit)).toEqual(['ENRAA', 'SIDAC', 'TRNAA', 'SIDAB', 'KPRC']); // precondition
        expect(activeWaypoint.getActiveWpt()?.icaoStruct.ident).toBe('KPRC');
        expect(activeWaypoint.getActiveFplIdx()).toBe(4);
    });
});

// #666, the KLN 89 trainer, 2027-01-01 (docs/kln89-trainer-record.md): the list of the waypoints keeps the entry of the moment it
// appeared; the load, at the last ENT, computes it again from the position of its own moment
describe('APT 7 the entry of a DME arc that begins a STAR at the load (6-16, #666)', () => {
    /** On the 250 radial, 20 NM from ABC; the list of the waypoints of ARCS1 shows, with FPL 0 empty or holding KPRC */
    async function listShown(withAirport: boolean) {
        const w = arcStarWorld();
        const unit = await bootUnit({
            facilities: w.facilities, position: w.at(250, 20), storage: savedFlightplan(0, withAirport ? [w.kprc] : []),
        });
        await settle(unit);
        await unit.panel.selectPage('R', 'APT 6');
        await unit.panel.inner('R', 1);
        if (!withAirport && !rows('R')[0].includes('KPRC')) throw new Error(Screen.read().dump());
        await unit.panel.cursor('R');
        await unit.panel.ent(); // ARCS1: its only transition is taken without a question
        expect(rows('R')[1]).toContain(' 1 D250J'); // Precondition
        return {unit, w, flyTo: (radial: number) => moveAircraft(unit, w.at(radial, 20), {groundspeedKt: 120})};
    }

    it('is on the radial of LOAD IN FPL, while the list keeps the one it was opened on', async () => {
        const {unit, flyTo} = await listShown(true);
        await flyTo(210);
        expect(rows('R')[1]).toContain(' 1 D250J');
        await unit.panel.ent(); // LOAD IN FPL

        expect(fplIdents(unit)).toEqual(['D210J', 'ARCEN', 'FAFAA', 'KPRC']);
    });

    it('is on the radial of APPROVE? when the unit asks to add the airport', async () => {
        const {unit, flyTo} = await listShown(false);
        await flyTo(230);
        await unit.panel.ent(); // LOAD IN FPL
        expect(fplIdents(unit)).toEqual([]); // Precondition: the question
        await flyTo(210);
        await unit.panel.ent(); // APPROVE?

        expect(fplIdents(unit)).toEqual(['D210J', 'ARCEN', 'FAFAA', 'KPRC']);
    });
});
