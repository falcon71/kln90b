import {describe, expect, it, vi} from 'vitest';
import {Facility, FixTypeFlags, LegTurnDirection} from '@microsoft/msfs-sdk';
import {KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {bootUnit, HeadlessUnit, moveAircraft, settle} from '../../../harness/boot';
import {Screen} from '../../../harness/render/screen';
import {muteConsoleError} from '../../../harness/console';
import {activeIdent, fplIdents, userWaypoints} from '../../../harness/readers';
import {collectStatusMessages} from '../../../harness/statusLine';
import {APR_ARM_SWITCH, LEG_OBS_SWITCH, NO_OBS, panelXml} from '../../../harness/panelXml';
import {savedFlightplan, savedUserWaypoints, storedSetting} from '../../../harness/storage';
import {airport, intersection, vor} from '@klncore/testing/navdata/builders';
import {approach, Leg, sid, withProcedures} from '@klncore/testing/navdata/procedures';
import {approachWorld, standardRoute} from '../../../harness/fixtures';
import {courseDeg, pointBefore, pointFrom} from '@klncore/testing/flight/geo';
import {blinkCycle} from '../../../harness/render/blink';

/** Seven waypoints north-east of KAAA. Idents sort before the default navdata (ZZXA, ZZV, ZZN, ZZXIN) */
function route7(): Facility[] {
    return [
        airport('KAAA', 47.0, 8.0), vor('ABC', 47.5, 8.9), airport('KBBB', 48.2, 9.2), intersection('DEFAA', 48.5, 9.5),
        intersection('EFGAA', 48.8, 9.8), airport('KCCC', 49.0, 10.0), intersection('GHIAA', 49.2, 10.2),
    ];
}

// Glyphs of kln90b.ttf the tests below assert as code points (the font is not rendered in the tests): U+00C0 is the head
// of the active leg symbol, U+00C1 its tail, U+00C2 the shaft drawn on a procedure header between the two, U+203A the
// arrow of a direct-to target, and U+00E0 U+00E1 U+00E3 U+00E2 the suffixes -i, -f, -m and -h of the approach fixes.
// A header row is read with its column 0 sliced off: the shaft glyph there is not legible in the guide's figures.
const left = () => Screen.read().rows('L');

/** The rows of the left half that carry the cursor: a run of inverted or flashing cells */
const cursorRows = () => Screen.read().maskRows('L').flatMap((m, i) => /[IF]/.test(m) ? [i] : []);
/** The left half and its mask, for the snapshots: the right half shows the empty SUP page of the boot */
const leftDump = () => {
    const s = Screen.read();
    return [...s.rows('L'), '', ...s.maskRows('L')].join('\n');
};

/** Boots with a stored plan and the aircraft 0.2 degrees north and 0.3 east of KAAA, on the leg KAAA to ABC */
async function bootRoute(storage: Record<string, unknown>) {
    const unit = await bootUnit({facilities: route7(), position: {lat: 47.2, lon: 8.3}, storage});
    await settle(unit);
    return unit;
}

describe('FPL 0 page (characterization)', () => {
    it('shows a plan of seven waypoints flown on its first leg', async () => {
        const unit = await bootRoute(savedFlightplan(0, route7()));
        await unit.panel.selectPage('L', 'FPL 0');

        expect(leftDump()).toMatchInlineSnapshot(`
          "Á 1:KAAA   
          À 2:ABC    
            3:KBBB   
            4:DEFAA  
            5:EFGAA  
            7:GHIAA  

          ...........
          ...........
          ...........
          ...........
          ...........
          ..........."
        `);
    });
});

describe('FPL 1 to FPL 25 pages (characterization)', () => {
    it('shows a numbered plan of seven waypoints', async () => {
        const unit = await bootRoute(savedFlightplan(3, route7()));
        await unit.panel.selectPage('L', 'FPL 3');

        expect(leftDump()).toMatchInlineSnapshot(`
          "USE? INVRT?
            1:KAAA   
            2:ABC    
            3:KBBB   
            4:DEFAA  
            7:GHIAA  

          ...........
          ...........
          ...........
          ...........
          ...........
          ..........."
        `);
    });
});

/** Twelve fixes 5 NM apart on a line north of 47N 8E: FB00 at the start */
const START = {lat: 47, lon: 8};
const line12 = () => Array.from({length: 12}, (_, i) => {
    const p = pointFrom(START, 0, 5 * i);
    return intersection(`FB${String(i).padStart(2, '0')}`, p.lat, p.lon);
});

describe('FPL 0 page, the active leg', () => {
    // 4-7: the active leg symbol runs from the "from" waypoint to the "to" waypoint: its tail stands left of the from
    // waypoint, its head left of the active one. Glyphs of kln90b.ttf: À is the head (an arrowhead with the shaft
    // coming from above), Á the tail (the shaft turning down)
    it('marks the from waypoint with the tail and the active waypoint with the head of the leg symbol (4-7)', async () => {
        const unit = await bootRoute(savedFlightplan(0, route7()));
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(1); // Precondition: KAAA to ABC
        await unit.panel.selectPage('L', 'FPL 0');

        expect(left().map(r => r.slice(0, 2))).toEqual(['Á ', 'À ', '  ', '  ', '  ', '  ']);
        expect(left().slice(0, 2)).toEqual(['Á 1:KAAA   ', 'À 2:ABC    ']);
    });

    // 4-8: the page follows the active leg without the cursor, and the plan's last waypoint stays in the bottom row;
    // 4-3: with more than five waypoints the ones in between are not shown
    it('keeps the active leg in view and the last waypoint at the bottom of a long plan (4-3, 4-8)', async () => {
        const fixes = line12();
        const unit = await bootUnit({facilities: fixes, position: pointFrom(START, 0, 22), storage: savedFlightplan(0, fixes)});
        await settle(unit);
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(5); // Precondition: FB04 to FB05
        await unit.panel.selectPage('L', 'FPL 0');

        const rows = left();
        expect(rows.filter(r => r.startsWith('Á'))).toEqual(['Á 5:FB04   ']);
        expect(rows.filter(r => r.startsWith('À'))).toEqual(['À 6:FB05   ']);
        expect(rows[5]).toBe(' 12:FB11   ');
        expect(rows.some(r => r.includes('FB10'))).toBe(false); // the waypoint before the last is skipped
    });

    // The KLN 89 trainer, 2026-12-27: only the flight plan page leaves the active waypoint unmarked, ACT keeps the arrow and the number
    it('draws no arrow at the only waypoint of FPL 0 during a Direct To to it; ACT 1 keeps it (#633)', async () => {
        const fix = line12()[2];
        const unit = await bootUnit({facilities: line12(), position: pointFrom(START, 0, 2), storage: savedFlightplan(0, [fix])});
        await settle(unit);
        await unit.panel.directTo(fix.icaoStruct.ident, {waitMs: 2000});
        await unit.panel.selectPage('L', 'FPL 0');

        const aw = unit.props.memory.navPage.activeWaypoint;
        expect(aw.getActiveFplIdx()).toBe(0); // Precondition
        expect(left().slice(1, 3)).toEqual(['  1:FB02   ', '  2:       ']);
        await unit.panel.selectPage('R', 'ACT  ');
        expect(Screen.read().rows('R')[0]).toBe('› 1 FB02  I');

        unit.props.memory.fplPage.flightplans[0].insertLeg(1, {wpt: line12()[3], type: KLNLegType.USER});
        await vi.advanceTimersByTimeAsync(1500);
        await unit.panel.selectPage('L', 'FPL 1');
        await unit.panel.selectPage('L', 'FPL 0');
        expect(left().slice(1, 3)).toEqual(['› 1:FB02   ', '  2:FB03   ']);
    });

    // 4-8: the page follows the active leg. The KLN 89 trainer (2026-10-07) puts the waypoint
    // before the active one in the top row after a Direct To, even when the target was already on the page (it stood in
    // the third row). The plan has twelve waypoints: in a short plan the page cannot scroll that far, and the clamp at
    // the end of the list would hide the rule. Glyph: the arrow of the direct-to target is the code point U+203A
    it('puts the waypoint before the active one in the top row after a Direct To (4-8, checked in the KLN 89 trainer, 2026-10-07)', async () => {
        const fixes = line12();
        const unit = await bootUnit({facilities: fixes, position: pointFrom(START, 0, 2), storage: savedFlightplan(0, fixes)});
        await settle(unit);
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 2);
        expect(unit.panel.focused('L').text).toBe('FB02 '); // Precondition: waypoint 3
        expect(left()[2]).toBe('  3:FB02   '); // Precondition: it shows in the third row of the page

        await unit.panel.dct();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);

        const aw = unit.props.memory.navPage.activeWaypoint;
        expect(aw.getActiveFplIdx()).toBe(2); // Precondition: FB02 is the direct-to target
        expect(aw.isDctNavigation()).toBe(true);
        expect(Screen.read().status().left).toBe('FPL 0'); // Precondition: the cursor is off (the status line shows the page name)
        expect(left().slice(0, 2)).toEqual(['  2:FB01   ', '› 3:FB02   ']);
    });

    // 4-8 (figure 4-32): with the active leg near the end of the plan, the page shows the from waypoint in its second
    // row and ends with the last waypoint; it does not scroll on to show a blank position below it. The aircraft is on
    // the leg EFGAA to KCCC of the seven-waypoint plan, the cursor is off
    it('ends the page with the last waypoint when the active leg is near the end of the plan (4-8)', async () => {
        const unit = await bootUnit({facilities: route7(), position: {lat: 48.9, lon: 9.85}, storage: savedFlightplan(0, route7())});
        await settle(unit);
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(5); // Precondition: EFGAA to KCCC
        await unit.panel.selectPage('L', 'FPL 0');

        expect(left()).toEqual(['  2:ABC    ', '  3:KBBB   ', '  4:DEFAA  ', 'Á 5:EFGAA  ', 'À 6:KCCC   ', '  7:GHIAA  ']);
    });
});

/**
 * RNAV 27 of KPRC with IAF, IF, FAF, MAP and a missed approach holding point; an enroute fix ENRAA north-west
 * @param missedApproach false leaves the approach without one, so that it ends with the MAP
 */
function rnavWorld(missedApproach = true) {
    const iafaa = intersection('IAFAA', 47.3, 7.7);
    const ifaaa = intersection('IFAAA', 47.2, 7.8);
    const fafaa = intersection('FAFAA', 47.1, 7.9);
    const mapaa = intersection('MAPAA', 47.0, 8.0);
    const mahaa = intersection('MAHAA', 47.0, 8.3);
    const enraa = intersection('ENRAA', 47.6, 7.4);
    const kprc = withProcedures(airport('KPRC', 47.0, 8.0), {
        approaches: [approach({
            type: ApproachType.APPROACH_TYPE_RNAV, runway: '27',
            transitions: [{name: 'IAFAA', legs: [Leg.IF(iafaa, FixTypeFlags.IAF), Leg.TF(ifaaa, FixTypeFlags.IF)]}],
            final: [Leg.IF(ifaaa, FixTypeFlags.IF), Leg.TF(fafaa, FixTypeFlags.FAF), Leg.TF(mapaa, FixTypeFlags.MAP)],
            missed: missedApproach
                ? [Leg.CA(270), Leg.DF(mahaa), Leg.HM(mahaa, 90, LegTurnDirection.Right, FixTypeFlags.MAHP)] : [],
        })],
    });
    return {kprc, enraa, facilities: [kprc, iafaa, ifaaa, fafaa, mapaa, mahaa, enraa]};
}

/**
 * FPL 0 is ENRAA, KPRC with RNAV 27 loaded; the aircraft is beyond ENRAA, on the leg ENRAA to IAFAA
 * @param missedApproach false leaves the approach without one, so that it ends with the MAP
 * @param behind waypoints of FPL 0 behind KPRC
 */
async function bootWithApproach(missedApproach = true, behind: Facility[] = []) {
    const w = rnavWorld(missedApproach);
    const unit = await bootUnit({
        facilities: [...w.facilities, ...behind], position: {lat: 47.7, lon: 7.3},
        storage: savedFlightplan(0, [w.enraa, w.kprc, ...behind]),
        panelXml: panelXml(APR_ARM_SWITCH),
    });
    await settle(unit);
    await unit.panel.loadProcedure('APT 8');
    const missed = missedApproach ? ['MAHAA'] : [];
    expect(fplIdents(unit, 0)).toEqual(['ENRAA', 'IAFAA', 'IFAAA', 'FAFAA', 'MAPAA', ...missed, 'KPRC',
        ...behind.map(f => f.icaoStruct.ident)]); // Precondition
    return unit;
}

describe('FPL 0 page with an approach', () => {
    // Characterization: after a Direct To to the IAF the page follows the active waypoint with the approach header in its
    // top row: a Direct To has no from waypoint in the plan to keep on the page (#239). The cursor comes on at that
    // top visible entry (T23, #355), the header, which then reads CHANGE APR? and asks for ENT (6-7). The guide does not
    // show this case
    it('characterization: turns the cursor on at the approach header in the top row, which reads CHANGE APR?', async () => {
        const unit = await bootWithApproach();
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'IAFAAà', 40);
        await unit.panel.dct();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(2000);
        expect(Screen.read().status().left).toBe('FPL 0'); // Precondition: the cursor is off
        expect(left().slice(0, 2).map(r => r.slice(1))).toEqual(['R27-KPRC  ', ' 2 IAFAAà ']); // Precondition

        await unit.panel.cursor('L');

        expect(unit.errors).toEqual([]);
        expect(unit.panel.focused('L')).toEqual({row: 0, col: 0, text: 'CHANGE APR?'});
        expect(Screen.read().status().mode).toBe('enr-leg ent');
    });

    // Characterization: the entry in front of the target of a Direct To takes the top row, here the fence after the MAP.
    // Seven waypoints from the target on, so that the plan's end does not decide it. The guide does not show this case; the
    // KLN 89 trainer, 2026-12-28, puts the fence there too (#656)
    it('characterization: a Direct To to the waypoint behind the fence puts *NO WPT SEQ on the top row (#656)', async () => {
        const behind = line12().slice(6, 11).map((f, i) => intersection(f.icaoStruct.ident, 46 - i / 10, 9));
        const unit = await bootWithApproach(true, behind);
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'MAHAAâ', 40);
        await unit.panel.dct();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(2000);

        expect(Screen.read().status().left).toBe('FPL 0'); // Precondition: the cursor is off
        expect(activeIdent(unit)).toBe('MAHAA'); // Precondition
        expect(left()).toEqual(['*NO WPT SEQ', '› 6 MAHAAâ ', '  7:KPRC   ', '  8:FB06   ', '  9:FB07   ', ' 12:FB10   ']);
        expect(unit.errors).toEqual([]);
    });

    // 6-5: a header ABBBB-CCCC above the approach waypoints (type letter, runway, airport). 6-7: approach waypoints
    // have a blank instead of the colon after their number. 6-6 to 6-7: the IAF, FAF, MAP and missed approach holding
    // point carry a suffix (i, f, m, h); the font kln90b.ttf draws à, á, ã and â as a dash and that small letter
    // (rendered with Skia when this test was written)
    it('shows the approach header, the approach waypoints without colon and the fix suffixes (6-5 to 6-7)', async () => {
        const unit = await bootWithApproach();
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorToTop('L'); // on ENRAA, the first waypoint: the page shows the top of the plan (#355)

        expect(left().map(r => r.slice(1))).toEqual([' 1:ENRAA  ', 'R27-KPRC  ', ' 2 IAFAAà ', ' 3 IFAAA  ', ' 4 FAFAAá ', ' 7:KPRC   ']);

        await unit.panel.outer('L', 6); // header, IAFAA, IFAAA, FAFAA, MAPAA, MAHAA
        expect(unit.panel.focused('L').text).toBe('MAHAAâ');
        // 6-7: the fence after the MAP: no automatic sequencing past it
        expect(left().slice(1, 5)).toEqual(['  4 FAFAAá ', '  5 MAPAAã ', '*NO WPT SEQ', '  6 MAHAAâ ']);
    });

    // 4-8: the bottom row holds the last waypoint while that lies further down. Behind a MAP that ends the plan stands
    // only the fence, which is no waypoint (6-7, #652)
    it('keeps the MAP in the bottom row, not the fence behind it (4-8, #652)', async () => {
        const unit = await bootWithApproach(false);
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'KPRC', 40);
        await unit.panel.clr();
        await unit.panel.ent();
        expect(fplIdents(unit, 0)).toEqual(['ENRAA', 'IAFAA', 'IFAAA', 'FAFAA', 'MAPAA']); // Precondition

        await unit.panel.cursorToTop('L');
        const top = [' 1:ENRAA  ', 'R27-KPRC  ', ' 2 IAFAAà ', ' 3 IFAAA  ', ' 4 FAFAAá ', ' 5 MAPAAã '];
        expect(left().map(r => r.slice(1))).toEqual(top);

        await unit.panel.outer('L', 5); // header, IAFAA, IFAAA, FAFAA, MAPAA
        expect(unit.panel.focused('L').text).toBe('MAPAAã');
        expect(left().map(r => r.slice(1))).toEqual(top); // the last waypoint takes the bottom row without a scroll

        await unit.panel.outer('L', 1); // the blank row
        expect(left().map(r => r.slice(1))).toEqual([' 2 IAFAAà ', ' 3 IFAAA  ', ' 4 FAFAAá ', ' 5 MAPAAã ', 'NO WPT SEQ', ' 6:       ']);
        expect(unit.errors).toEqual([]);
    });

    // 4-8: with the cursor off the page follows the active leg. On the last leg of a plan that ends with the MAP it shows
    // the plan's last waypoint in the bottom row, not the fence behind it (#652)
    it('keeps the MAP in the bottom row while the leg to it is active and the cursor is off (4-8, #652)', async () => {
        const unit = await bootWithApproach(false);
        // The edit below activates the leg at this position, FAFAA to MAPAA
        await moveAircraft(unit, {lat: 47.05, lon: 7.95}, {groundspeedKt: 100, trackTrue: 135});
        await vi.advanceTimersByTimeAsync(2000);
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'KPRC', 40);
        await unit.panel.clr();
        await unit.panel.ent();
        await unit.panel.cursor('L');
        expect(Screen.read().status().left).toBe('FPL 0'); // Precondition: the cursor is off

        expect(activeIdent(unit)).toBe('MAPAA'); // Precondition

        expect(left().map(r => r.slice(1))).toEqual([' 1:ENRAA  ', 'R27-KPRC  ', ' 2 IAFAAà ', ' 3 IFAAA  ', ' 4 FAFAAá ', ' 5 MAPAAã ']);
        expect(unit.errors).toEqual([]);
    });

    // C-1: INVALID ADD when a waypoint is to be added inside the approach, INVALID DEL when an approach waypoint is to
    // be deleted (6-7: approach waypoints can be neither added nor deleted)
    it('answers INVALID ADD to the inner knob on an approach waypoint and leaves the plan alone (C-1, 6-7)', async () => {
        const unit = await bootWithApproach();
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorToTop('L'); // the cursor comes on at the top visible entry (#355)
        await unit.panel.outer('L', 2);
        expect(unit.panel.focused('L').text).toBe('IAFAAà'); // Precondition
        const before = left();

        await unit.panel.inner('L', 1);

        expect(Screen.read().status().mode).toBe('INVALID ADD');
        expect(left()).toEqual(before); // no blank entry opened
        expect(unit.errors).toEqual([]);
        expect(fplIdents(unit, 0)).toEqual(['ENRAA', 'IAFAA', 'IFAAA', 'FAFAA', 'MAPAA', 'MAHAA', 'KPRC']);
    });

    it('answers INVALID DEL to CLR on an approach waypoint and leaves the plan alone (C-1, 6-7)', async () => {
        const unit = await bootWithApproach();
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorToTop('L'); // the cursor comes on at the top visible entry (#355)
        await unit.panel.outer('L', 2);
        expect(unit.panel.focused('L').text).toBe('IAFAAà'); // Precondition
        const before = left();

        await unit.panel.clr();

        expect(Screen.read().status().mode).toBe('INVALID DEL');
        expect(left()).toEqual(before); // no DEL prompt opened
        expect(unit.errors).toEqual([]);
        expect(fplIdents(unit, 0)).toEqual(['ENRAA', 'IAFAA', 'IFAAA', 'FAFAA', 'MAPAA', 'MAHAA', 'KPRC']);
    });

    // 6-7: approach waypoints can be neither added nor deleted, and C-1 answers INVALID ADD and INVALID DEL where the
    // knobs try. ENT on one used to throw while the unit rebuilt the list, so the test holds that nothing is thrown
    async function enterOnApproachWaypoint() {
        const unit = await bootWithApproach();
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorToTop('L'); // the cursor comes on at the top visible entry (#355)
        await unit.panel.outer('L', 2);
        expect(unit.panel.focused('L').text).toBe('IAFAAà'); // Precondition: an approach waypoint under the cursor
        expect(left().map(r => r.slice(1))).toContain(' 2 IAFAAà ');
        await unit.panel.ent();
        return unit;
    }

    it('does not throw on ENT on an approach waypoint (6-7, C-1, #243)', async () => {
        const unit = await enterOnApproachWaypoint();

        expect(unit.takeRejections()).toEqual([]);
        expect(unit.errors).toEqual([]);
        expect(fplIdents(unit, 0)).toEqual(['ENRAA', 'IAFAA', 'IFAAA', 'FAFAA', 'MAPAA', 'MAHAA', 'KPRC']);
    });

    // The answer to ENT is the one of the knobs. C-1 names INVALID ADD for an attempt to add a waypoint into the approach; that ENT is such an attempt is the unit's choice
    it('characterization: answers ENT on an approach waypoint with INVALID ADD and leaves the list as it was', async () => {
        const unit = await bootWithApproach();
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.cursorToTop('L'); // the cursor comes on at the top visible entry (#355)
        await unit.panel.outer('L', 2);
        const before = left();

        await unit.panel.ent();

        expect(Screen.read().status().mode).toBe('INVALID ADD');
        expect(left()).toEqual(before); // no blank entry opened
        expect(unit.panel.focused('L').text).toBe('IAFAAà');
    });
});

/** FPL 0 is KPRC with the departure DEP1 loaded: KPRC, DEPAA, ENRAA */
async function bootWithSid() {
    const depaa = intersection('DEPAA', 47.0, 8.2);
    const enraa = intersection('ENRAA', 47.0, 8.4);
    const kprc = withProcedures(airport('KPRC', 47.0, 8.0), {
        departures: [sid('DEP1', {runways: [{runway: '27', legs: [Leg.CA(270), Leg.DF(depaa)]}], common: [Leg.TF(enraa)]})],
    });
    const unit = await bootUnit({facilities: [kprc, depaa, enraa], position: {lat: 47, lon: 8}, storage: savedFlightplan(0, [kprc])});
    await settle(unit);
    await unit.panel.loadProcedure('APT 7');
    expect(fplIdents(unit, 0)).toEqual(['KPRC', 'DEPAA', 'ENRAA']); // Precondition
    return unit;
}

describe('FPL 0 page with a SID', () => {
    // 6-23: the waypoints of a SID or STAR have a period after their number, en route waypoints a colon
    it('separates the number of a SID waypoint with a period (6-23)', async () => {
        const unit = await bootWithSid();
        await unit.panel.selectPage('L', 'FPL 0');

        // The rows of the three waypoints, without the column of the active leg symbol
        const rows = left().map(r => r.slice(1)).filter(r => /^ \d/.test(r));
        expect(rows).toEqual([' 1:KPRC   ', ' 2.DEPAA  ', ' 3.ENRAA  ', ' 4:       ']);
    });

    // The guard of #243 is for approach waypoints only: ENT on a waypoint of a SID still opens an entry in front of it.
    // The ident the new entry shows is left out
    it('characterization: ENT on a waypoint of a SID opens an entry in front of it (#243)', async () => {
        const unit = await bootWithSid();
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 2); // CHANGE SID?, then DEPAA
        expect(unit.panel.focused('L').text).toBe('DEPAA'); // Precondition
        await unit.panel.ent();

        expect(unit.takeRejections()).toEqual([]);
        expect(unit.errors).toEqual([]);
        expect(Screen.read().status().mode).not.toBe('INVALID ADD');
        expect(left().map(r => r.slice(1))).toContain(' 3.DEPAA  ');
        expect(fplIdents(unit, 0)).toEqual(['KPRC', 'DEPAA', 'ENRAA']); // nothing is inserted before the entry is approved
    });
});

// 4-7: the tail of the active leg symbol stands left of the from waypoint; 4-8: the page follows the active leg.
// Figure 6-43 (6-23) shows the from waypoint above a procedure header with the tail, the header, and
// the active waypoint with the head below it. The unit follows the figure: it scrolls so that the from waypoint is
// on the page, not to the header (#239). The KLN 89 trainer differs here, it shows the header in the top row (checked
// in the KLN 89 trainer, 2026-10-15), and the 90B follows the figure
describe('FPL 0 page, the active leg across a procedure header', () => {
    async function bootOnTheFirstApproachLeg() {
        const w = approachWorld();
        const unit = await bootUnit({
            facilities: w.facilities, position: w.north(40), storage: savedFlightplan(0, [w.enraa, w.kprc]),
            panelXml: panelXml(APR_ARM_SWITCH),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8');
        await unit.panel.selectPage('L', 'FPL 0');
        return unit;
    }

    it('flies from ENRAA to the IAF with the approach header between them (4-7, 6-23)', async () => {
        const unit = await bootOnTheFirstApproachLeg();

        const aw = unit.props.memory.navPage.activeWaypoint;
        expect(aw.getActiveFplIdx()).toBe(1);
        expect(aw.isDctNavigation()).toBe(false);
        expect(fplIdents(unit, 0)).toEqual(['ENRAA', 'IAFAA', 'IFAAA', 'FAFAA', 'SDFAA', 'MAPAA', 'KPRC']);
        expect(Screen.read().status().left).toBe('FPL 0');
        // The active waypoint carries the head of the leg symbol, in whichever row the page puts it
        expect(left().filter(r => r.startsWith('À'))).toEqual(['À 2 IAFAAà ']);
    });

    it('shows the from waypoint with the tail above the header (4-7, 4-8, 6-23, #239)', async () => {
        const unit = await bootOnTheFirstApproachLeg();

        const rows = left();
        expect(rows[0]).toBe('Á 1:ENRAA  ');
        expect(rows[1].slice(1).trimEnd()).toBe('R18-KPRC');
        expect(rows[2]).toBe('À 2 IAFAAà ');
    });
});

describe('FPL 1 to FPL 25 pages', () => {
    // 4-3: USE? INVRT? on the top line; with more than five waypoints the first four and then the last one (figure
    // 4-9). The waypoint number takes two cells after the column of the active leg symbol (figure 4-35 on 4-8 for one
    // digit, figure 6-8 on 6-5 for two), followed by a colon
    it('shows USE? INVRT?, the first four waypoints and the last one (4-3)', async () => {
        const unit = await bootRoute(savedFlightplan(3, route7()));
        await unit.panel.selectPage('L', 'FPL 3');

        expect(left()).toEqual(['USE? INVRT?', '  1:KAAA   ', '  2:ABC    ', '  3:KBBB   ', '  4:DEFAA  ', '  7:GHIAA  ']);
    });

    // 4-3: the cursor appears over USE?; one step clockwise puts it over USE? INVRT? (figures 4-11 and 4-13)
    it('puts the cursor on USE? and one step further on USE? INVRT? (4-3, 4-4)', async () => {
        const unit = await bootRoute(savedFlightplan(3, route7()));
        await unit.panel.selectPage('L', 'FPL 3');

        await unit.panel.cursor('L');
        expect(unit.panel.focused('L')).toEqual({row: 0, col: 0, text: 'USE?'});

        await unit.panel.outer('L', 1);
        expect(unit.panel.focused('L')).toEqual({row: 0, col: 0, text: 'USE? INVRT?'});
    });

    // 4-4: ENT on USE? activates the plan in its order and shows it as FPL 0 (figure 4-12); the numbered plan stays
    it('activates the plan in its order with USE? and shows FPL 0 (4-4)', async () => {
        const unit = await bootRoute(savedFlightplan(3, route7().slice(0, 4)));
        expect(fplIdents(unit, 0)).toEqual([]); // Precondition: nothing active
        await unit.panel.selectPage('L', 'FPL 3');
        await unit.panel.cursor('L');

        await unit.panel.ent();

        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'ABC', 'KBBB', 'DEFAA']);
        expect(fplIdents(unit, 3)).toEqual(['KAAA', 'ABC', 'KBBB', 'DEFAA']);
        expect(Screen.read().status().left).toBe('FPL 0');
        expect(left().slice(1, 5).map(r => r.slice(2))).toEqual(['1:KAAA   ', '2:ABC    ', '3:KBBB   ', '4:DEFAA  ']);
    });

    // 4-4: ENT on USE? INVRT? activates the plan in reverse order, the last waypoint first (figure 4-13)
    it('activates the plan in reverse order with USE? INVRT? (4-4)', async () => {
        const unit = await bootRoute(savedFlightplan(3, route7().slice(0, 4)));
        await unit.panel.selectPage('L', 'FPL 3');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 1);

        await unit.panel.ent();

        expect(fplIdents(unit, 0)).toEqual(['DEFAA', 'KBBB', 'ABC', 'KAAA']);
        expect(fplIdents(unit, 3)).toEqual(['KAAA', 'ABC', 'KBBB', 'DEFAA']);
        expect(Screen.read().status().left).toBe('FPL 0');
    });

    // 4-1, 4-4: changes to FPL 0 do not change the numbered plan it was activated from
    it('leaves the numbered plan alone when a waypoint of the activated FPL 0 is deleted (4-1, 4-4)', async () => {
        const unit = await bootRoute(savedFlightplan(3, route7().slice(0, 4)));
        await unit.panel.selectPage('L', 'FPL 3');
        await unit.panel.cursor('L');
        await unit.panel.ent();
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 3);
        expect(unit.panel.focused('L').text).toBe('DEFAA'); // Precondition: the cursor on FPL 0's last waypoint

        await unit.panel.clr();
        await unit.panel.ent();

        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'ABC', 'KBBB']);
        expect(fplIdents(unit, 3)).toEqual(['KAAA', 'ABC', 'KBBB', 'DEFAA']);
    });

    // 4-2: an empty numbered plan shows LOAD FPL 0? and a blank first waypoint position (figure 4-2), and the cursor
    // turns on over that position (figure 4-3, 4-6 figure 4-26)
    it('shows LOAD FPL 0? on an empty plan and turns the cursor on over the blank first waypoint (4-2, 4-6)', async () => {
        const unit = await bootRoute({});
        await unit.panel.selectPage('L', 'FPL 7');
        expect(left()).toEqual(['LOAD FPL 0?', '  1:       ', '           ', '           ', '           ', '           ']);

        await unit.panel.cursor('L');

        expect(unit.panel.focused('L')).toEqual({row: 1, col: 4, text: '     '});
    });

    // The blank first waypoint is the start every time the cursor comes on, also after it was left on LOAD FPL 0? and
    // turned off (checked in the KLN 89 trainer, 2026-10-11, #355, #356)
    it('turns the cursor on over the blank first waypoint again after it was turned off on LOAD FPL 0? (4-2, #356)', async () => {
        const unit = await bootRoute({});
        await unit.panel.selectPage('L', 'FPL 7');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', -1);
        expect(unit.panel.focused('L').text).toBe('LOAD FPL 0?'); // Precondition

        await unit.panel.cursor('L');
        await unit.panel.cursor('L');

        expect(unit.panel.focused('L')).toEqual({row: 1, col: 4, text: '     '});
    });

    // 4-6: one step counterclockwise from the blank first waypoint is LOAD FPL 0?; ENT copies FPL 0 into the numbered
    // plan, which then shows USE? INVRT? and the waypoints with the cursor off (figure 4-28)
    it('stores FPL 0 in an empty numbered plan with LOAD FPL 0? (4-6)', async () => {
        const unit = await bootRoute(savedFlightplan(0, route7().slice(0, 3)));
        await unit.panel.selectPage('L', 'FPL 7');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', -1);
        expect(unit.panel.focused('L')).toEqual({row: 0, col: 0, text: 'LOAD FPL 0?'});

        await unit.panel.ent();

        expect(fplIdents(unit, 7)).toEqual(['KAAA', 'ABC', 'KBBB']);
        expect(left().slice(0, 4)).toEqual(['USE? INVRT?', '  1:KAAA   ', '  2:ABC    ', '  3:KBBB   ']);
        expect(Screen.read().status().left).toBe('FPL 7');
    });

    // 6-5: approaches can be entered only into FPL 0. The KLN 89 trainer (2026-10-07) agrees: copying FPL 0 with a
    // loaded approach into an empty plan ends the copy at the destination airport, the approach waypoints are not stored
    it('stores FPL 0 without its approach waypoints (4-6, 6-5, checked in the KLN 89 trainer, 2026-10-07)', async () => {
        const unit = await bootWithApproach();
        await unit.panel.selectPage('L', 'FPL 7');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', -1);
        expect(unit.panel.focused('L').text).toBe('LOAD FPL 0?'); // Precondition

        await unit.panel.ent();

        expect(fplIdents(unit, 7)).toEqual(['ENRAA', 'KPRC']);
        expect(fplIdents(unit, 0)).toEqual(['ENRAA', 'IAFAA', 'IFAAA', 'FAFAA', 'MAPAA', 'MAHAA', 'KPRC']);
    });

    // 6-23: SIDs and STARs, like approaches, exist only in FPL 0, so a stored copy keeps only the en route waypoints
    it('stores FPL 0 without its SID waypoints (4-6, 6-23)', async () => {
        const unit = await bootWithSid();
        await unit.panel.selectPage('L', 'FPL 7');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', -1);
        expect(unit.panel.focused('L').text).toBe('LOAD FPL 0?'); // Precondition

        await unit.panel.ent();

        expect(fplIdents(unit, 7)).toEqual(['KPRC']);
        expect(fplIdents(unit, 0)).toEqual(['KPRC', 'DEPAA', 'ENRAA']);
    });

    // 4-5: with the cursor off, CLR asks DELETE FPL? at the top of the page (figure 4-23, the cursor on); ENT clears
    // the plan (figure 4-24: LOAD FPL 0? and the blank first waypoint, the cursor off). The cursor is moved down the
    // plan and turned off first, so that the prompt has to pull it back to the top line
    it('deletes a numbered plan with CLR and ENT (4-5)', async () => {
        const unit = await bootRoute(savedFlightplan(3, route7()));
        expect(String(storedSetting(unit, 'fpl3'))).toHaveLength(7 * 19); // Precondition: the plan is stored
        await unit.panel.selectPage('L', 'FPL 3');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 3);
        await unit.panel.cursor('L');
        expect(Screen.read().status().left).toBe('FPL 3'); // Precondition: the cursor is off

        await unit.panel.clr();
        expect(Screen.read().status().left).toBe('CRSR');
        expect(unit.panel.focused('L')).toEqual({row: 0, col: 0, text: 'DELETE FPL?'});

        await unit.panel.ent();
        expect(fplIdents(unit, 3)).toEqual([]);
        expect(left().slice(0, 3)).toEqual(['LOAD FPL 0?', '  1:       ', '           ']);
        expect(Screen.read().status().left).toBe('FPL 3');
    });

    // 4-6 step 2, figure 4-26: on an empty numbered plan the cursor comes on over the blank first waypoint position, also
    // when the plan was emptied on this page by DELETE FPL? (#356)
    it('turns the cursor on over the blank first waypoint after the plan was deleted on the page (4-6, #356)', async () => {
        const unit = await bootRoute(savedFlightplan(3, route7()));
        await unit.panel.selectPage('L', 'FPL 3');
        await unit.panel.clr();
        await unit.panel.ent();
        expect(fplIdents(unit, 3)).toEqual([]); // Precondition: the plan is empty, the page was not left

        await unit.panel.cursor('L');

        expect(unit.errors).toEqual([]);
        expect(unit.panel.focused('L')).toEqual({row: 1, col: 4, text: '     '});
    });

    // 4-3 step 3: on a plan with waypoints the cursor comes on over USE?, also when the plan was built on this page from
    // empty and the page was not left: the blank first waypoint is no longer the start. Checked in the KLN 89 trainer,
    // 2026-10-11: USE? whether the page was left or not, as long as the header is on the page (#356)
    it('turns the cursor on over USE? after a plan was built on the page from empty (4-3, #356)', async () => {
        const unit = await bootRoute({});
        await unit.panel.selectPage('L', 'FPL 7');
        await unit.panel.cursor('L'); // the blank first waypoint
        await unit.panel.enterIdent('L', 'KAAA');
        await unit.panel.ent(); // the waypoint page
        await unit.panel.ent();
        await unit.panel.enterIdent('L', 'ABC');
        await unit.panel.ent();
        await unit.panel.ent();
        expect(fplIdents(unit, 7)).toEqual(['KAAA', 'ABC']); // Precondition
        await unit.panel.cursor('L');

        await unit.panel.cursor('L');

        expect(unit.panel.focused('L')).toEqual({row: 0, col: 0, text: 'USE?'});
    });

    // 4-6: LOAD FPL 0? copies FPL 0 and turns the cursor off; on again, it comes on over USE? (checked in the KLN 89
    // trainer, 2026-10-11, #356)
    it('turns the cursor on over USE? after LOAD FPL 0? on the page (4-6, #356)', async () => {
        const unit = await bootRoute(savedFlightplan(0, route7().slice(0, 3)));
        await unit.panel.selectPage('L', 'FPL 7');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', -1);
        await unit.panel.ent(); // LOAD FPL 0?
        expect(Screen.read().status().left).toBe('FPL 7'); // Precondition: the copy turned the cursor off

        await unit.panel.cursor('L');

        expect(unit.panel.focused('L')).toEqual({row: 0, col: 0, text: 'USE?'});
    });

    // Public contract (CLAUDE.md, persisted user data): the user's flight plans are saved, the deletion as well (as on
    // FPL 0, FlightplanEdit.test.ts); the test above holds the deletion itself
    it('saves the deleted numbered plan as empty (#150)', async () => {
        const unit = await bootRoute(savedFlightplan(3, route7()));
        expect(String(storedSetting(unit, 'fpl3'))).toHaveLength(7 * 19); // Precondition: the plan is stored
        await unit.panel.selectPage('L', 'FPL 3');
        await unit.panel.clr();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(3000);

        expect(storedSetting(unit, 'fpl3')).toBe(''); // An empty plan is the stored empty string
    });

    // 4-5: CLR instead of ENT keeps the plan
    it('keeps the numbered plan when DELETE FPL? is answered with CLR (4-5)', async () => {
        const unit = await bootRoute(savedFlightplan(3, route7()));
        await unit.panel.selectPage('L', 'FPL 3');
        await unit.panel.clr();
        expect(left()[0]).toBe('DELETE FPL?'); // Precondition

        await unit.panel.clr();

        expect(fplIdents(unit, 3)).toEqual(['KAAA', 'ABC', 'KBBB', 'DEFAA', 'EFGAA', 'KCCC', 'GHIAA']);
        expect(left()[0]).toBe('USE? INVRT?');
        expect(Screen.read().status().left).toBe('FPL 3');
    });

    // 4-5: CLR marks the waypoint with DEL in front and a ? behind (figure 4-20); ENT
    // deletes it and the later waypoints move up (figure 4-21). The KLN 89 trainer (2026-10-07) puts the question mark
    // in a fixed column after a five-cell ident field, not right behind the ident
    it('deletes a waypoint of a numbered plan with CLR and ENT (4-5, checked in the KLN 89 trainer, 2026-10-07)', async () => {
        const unit = await bootRoute(savedFlightplan(3, route7()));
        await unit.panel.selectPage('L', 'FPL 3');
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'KBBB');
        expect(unit.panel.focused('L').text).toBe('KBBB '); // Precondition

        await unit.panel.clr();
        expect(left()[3]).toBe('DEL KBBB  ?');

        await unit.panel.ent();
        expect(fplIdents(unit, 3)).toEqual(['KAAA', 'ABC', 'DEFAA', 'EFGAA', 'KCCC', 'GHIAA']);
        expect(left().slice(3, 6)).toEqual(['  3:DEFAA  ', '  4:EFGAA  ', '  6:GHIAA  ']);
    });

    // 4-5: CLR a second time keeps the waypoint
    it('keeps the waypoint when DEL is answered with CLR (4-5)', async () => {
        const unit = await bootRoute(savedFlightplan(3, route7()));
        await unit.panel.selectPage('L', 'FPL 3');
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'KBBB');
        await unit.panel.clr();
        expect(left()[3]).toBe('DEL KBBB  ?'); // Precondition

        await unit.panel.clr();

        expect(left()[3]).toBe('  3:KBBB   ');
        expect(fplIdents(unit, 3)).toEqual(['KAAA', 'ABC', 'KBBB', 'DEFAA', 'EFGAA', 'KCCC', 'GHIAA']);
    });
});

// 4-5 does not describe another page over the page. The KLN 89 trainer, 2026-12-28 and 2026-12-31, closes the question of a waypoint
// and a half-typed one, the cursor on the row, which this unit follows (the maintainer, 2027-01-01). D-> is in DirectToPage.test.ts
describe('MSG and ALT over an FPL page (#747)', () => {
    const IDENTS = ['KAAA', 'ABC', 'KBBB', 'DEFAA', 'EFGAA', 'KCCC', 'GHIAA'];
    const CASES = [0, 3].flatMap(plan => (['msg', 'alt'] as const).map(key => ({plan, key})));

    /** The plan shown, the left cursor on KBBB; the right page shows no waypoint that ENT could take (3-15) */
    async function onKbbb(plan: number) {
        const unit = await bootRoute({...savedFlightplan(0, route7()), ...savedFlightplan(3, route7())});
        await unit.panel.selectPage('R', 'NAV 1');
        await unit.panel.selectPage('L', `FPL ${plan}`);
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'KBBB');
        return unit;
    }

    /** The key's page over the plan, and the key again until the plan shows */
    async function cover(unit: HeadlessUnit, key: 'msg' | 'alt') {
        await unit.panel[key]();
        expect(Screen.read().status().left).not.toMatch(/FPL/);
        const covered = left();
        await unit.panel[key]();
        await vi.advanceTimersByTimeAsync(500);
        expect(left()).not.toEqual(covered); // Precondition: another page was there
    }

    it.each(CASES)('$key closes DEL of FPL $plan, the cursor on the row, and ENT then deletes nothing', async ({plan, key}) => {
        const unit = await onKbbb(plan);
        const before = unit.panel.focused('L');
        await unit.panel.clr();
        expect(unit.panel.focused('L').text).toBe('DEL KBBB  ?'); // Precondition

        await cover(unit, key);

        expect(unit.panel.focused('L')).toEqual(before);
        expect(left().join()).not.toContain('DEL');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        expect(fplIdents(unit, plan)).toEqual(IDENTS);
        // The row is as it was: CLR asks again, and ENT deletes
        await unit.panel.clr();
        expect(unit.panel.focused('L').text).toBe('DEL KBBB  ?');
        await unit.panel.ent();
        expect(fplIdents(unit, plan)).toEqual(IDENTS.filter(ident => ident !== 'KBBB'));
        expect(unit.errors).toEqual([]);
    });

    it.each(CASES)('$key drops a half-typed waypoint of FPL $plan, the cursor on the row it was in front of', async ({plan, key}) => {
        const unit = await onKbbb(plan);
        const rows = () => left().map(r => r.slice(2)); // without the arrow, which a later tick draws
        const before = {rows: rows(), cursor: unit.panel.focused('L')};
        await unit.panel.enterIdent('L', 'AB');
        expect(rows()).not.toEqual(before.rows); // Precondition
        await cover(unit, key);
        expect({rows: rows(), cursor: unit.panel.focused('L')}).toEqual(before);
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        expect(fplIdents(unit, plan)).toEqual(IDENTS);
        expect(unit.errors).toEqual([]);
    });
});

// 4-5 does not describe another page over the question. The KLN 89 trainer, 2026-12-28 and 2026-12-31: the question goes and the
// cursor with it, and FPL 0 is on its active leg, which this unit follows (the maintainer, 2027-01-01)
describe('another page over DELETE FPL? (#748)', () => {
    const IDENTS = ['KAAA', 'ABC', 'KBBB', 'DEFAA', 'EFGAA', 'KCCC', 'GHIAA'];
    const KEYS = {msg: ['msg', 'msg'], alt: ['alt', 'alt'], dct: ['dct', 'clr', 'clr']} as const;
    const CASES = [0, 3].flatMap(plan => (['msg', 'alt', 'dct'] as const).map(key => ({plan, key})));

    /** The plan shown with the cursor off and CLR pressed; the right page shows no waypoint that ENT or D-> could take */
    async function asked(plan: number) {
        const unit = await bootRoute({...savedFlightplan(0, route7()), ...savedFlightplan(3, route7())});
        await unit.panel.selectPage('R', 'NAV 1');
        await unit.panel.selectPage('L', `FPL ${plan}`);
        const shown = left();
        await unit.panel.clr();
        expect(unit.panel.focused('L').text).toBe('DELETE FPL?'); // Precondition
        return {unit, shown};
    }

    it.each(CASES)('$key over FPL $plan: the question is gone, the cursor off, and ENT deletes nothing', async ({plan, key}) => {
        const {unit, shown} = await asked(plan);
        for (const press of KEYS[key]) {
            await unit.panel[press]();
            await vi.advanceTimersByTimeAsync(500);
        }
        expect(Screen.read().status().left).toBe(`FPL ${plan}`);
        expect((await blinkCycle(cursorRows)).flat()).toEqual([]);
        expect(left()).toEqual(shown);
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        expect(fplIdents(unit, plan)).toEqual(IDENTS);
        // The next CLR asks anew, and its ENT deletes this plan alone
        await unit.panel.clr();
        expect(unit.panel.focused('L').text).toBe('DELETE FPL?');
        await unit.panel.ent();
        expect(fplIdents(unit, plan)).toEqual([]);
        expect(fplIdents(unit, 3 - plan)).toEqual(IDENTS);
        expect(unit.errors).toEqual([]);
    });

    it('D-> over the question offers the active waypoint', async () => {
        const {unit} = await asked(0);
        const active = activeIdent(unit);
        await unit.panel.dct();
        expect(left()[0]).toBe('DIRECT TO: ');
        expect(left().join()).toContain(active);
        expect(unit.errors).toEqual([]);
    });
});

/** 31 fixes FA00 to FA30 on a line north of 47N 8E; FPL 5 holds the first 30 */
const FIXES31 = () => Array.from({length: 31}, (_, i) => intersection(`FA${String(i).padStart(2, '0')}`, 47 + i * 0.05, 8));

describe('FPL 1 to FPL 25 pages, a full plan', () => {
    /**
     * Boots with FPL 5 full, walks the cursor to waypoint `n` (the 30th by default), opens an insert in front of it with
     * the inner knob, enters FA30 there and confirms it on the waypoint page. The unit logs the refused insert with
     * console.error, which the test keeps out of its output.
     */
    async function insertIntoFullFpl5(n = 30) {
        muteConsoleError();
        const fixes = FIXES31();
        const ident = `FA${String(n - 1).padStart(2, '0')}`; // waypoint n of the plan
        const unit = await bootUnit({facilities: fixes, position: {lat: 46.5, lon: 8}, storage: savedFlightplan(5, fixes.slice(0, 30))});
        await settle(unit);
        await unit.panel.selectPage('L', 'FPL 5');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', n + 1); // USE? INVRT?, then the waypoints up to n
        if (n === 30) {
            expect(left()[5]).toBe(' 30:FA29   '); // Precondition
        }
        expect(unit.panel.focused('L').text).toBe(`${ident} `); // Precondition
        await unit.panel.inner('L', 1); // the insert in front of it
        if (n === 30) {
            //Precondition: an insert is open. It is drawn in the bottom row, FA29 out of view (the KLN 89 trainer, 2026-12-28,
            //the report's C.3; #646)
            expect(left()[5]).toMatch(/^ 30:(?!FA29)\S/);
        }
        // The new entry takes the number n. It is found by its number and not by its text (the first click gives an A and
        // the first identifier that begins with it, #311)
        const cursorOnEntry = () => cursorRows().length === 1 && new RegExp(`^\\s*${n}:`).test(left()[cursorRows()[0]]);
        expect(cursorOnEntry()).toBe(true); // Precondition: the cursor is on the new entry
        await unit.panel.enterIdent('L', 'FA30');
        await unit.panel.ent(); // the waypoint page
        await unit.panel.ent();
        return unit;
    }

    /** The rows of the page after each of a number of outer clicks, the first ones being the current rows */
    async function walkRows(unit: HeadlessUnit, clicks: number): Promise<string[]> {
        const seen = [...left()];
        // Both ways: the cursor stops at the ends of the page (4-3, #218)
        for (const dir of [-1, 1] as const) {
            for (let i = 0; i < clicks; i++) {
                await unit.panel.outer('L', dir);
                seen.push(...left());
            }
        }
        return seen;
    }

    /** The number and ident of every row that shows a waypoint */
    const numbered = (rows: string[]) => rows.flatMap(r => {
        const m = /^.\s*(\d+):(\S+)/.exec(r);
        return m === null ? [] : [{n: Number(m[1]), ident: m[2]}];
    });

    // 4-4: a waypoint can be added to a plan of fewer than 30 waypoints. C-1 names FPL FULL for an addition to a plan
    // of 30 whose first waypoint is on the active leg; a numbered plan has no active leg, so nothing can make room
    it('refuses a 31st waypoint with FPL FULL (4-4, C-1)', async () => {
        const unit = await insertIntoFullFpl5();

        expect(Screen.read().status().mode).toBe('FPL FULL');
        expect(fplIdents(unit, 5)).toEqual(FIXES31().slice(0, 30).map(f => f.icaoStruct.ident));
        expect(unit.errors).toEqual([]);
    });

    // The refused waypoint is not shown after FPL FULL: the list is rebuilt from the plan as stored (#240). The sibling
    // above holds that the plan itself is unchanged. The cursor is walked over the whole page, to the top and back to
    // the end, so the walk does not depend on where the cursor stands
    it('does not show the refused waypoint after FPL FULL (4-4, C-1, #240)', async () => {
        const unit = await insertIntoFullFpl5();

        const rows = numbered(await walkRows(unit, 40));
        const expectedIdent = (n: number) => `FA${String(n - 1).padStart(2, '0')}`;
        expect(rows.filter(r => r.ident !== expectedIdent(r.n))).toEqual([]);
    });

    // After FPL FULL the cursor goes back to the waypoint the insert was in front of (#240)
    it('keeps the cursor on the waypoint the refused insert was in front of (characterization, #240)', async () => {
        const unit = await insertIntoFullFpl5();

        expect(unit.panel.focused('L').text).toBe('FA29 ');
    });

    // The same in the middle of the plan: the cursor is on waypoint 10, FA09, which the refused insert was in front of,
    // and not on the waypoint behind it (#240)
    it('keeps the cursor on the waypoint the refused insert was in front of, in the middle of the plan (characterization, #240)', async () => {
        const unit = await insertIntoFullFpl5(10);

        expect(Screen.read().status().mode).toBe('FPL FULL');
        expect(unit.panel.focused('L').text).toBe('FA09 ');
    });

    // 4-4: the plan holds 30 waypoints. The walk is a fixed number of outer clicks over the fields of the page
    it('shows the 30th waypoint of a full plan (4-4)', async () => {
        const fixes = FIXES31();
        const unit = await bootUnit({facilities: fixes, position: {lat: 46.5, lon: 8}, storage: savedFlightplan(5, fixes.slice(0, 30))});
        await settle(unit);
        await unit.panel.selectPage('L', 'FPL 5');
        await unit.panel.cursor('L');

        const seen = await walkRows(unit, 34);

        expect(seen).toContain(' 30:FA29   ');
    });

    // 4-4: only a plan of fewer than 30 offers a blank position for another waypoint; the KLN 89 trainer (2026-10-07)
    // shows no blank position behind the last waypoint of a full plan and no cursor field there either (#241)
    it('shows no blank position after the 30th waypoint (4-4, checked in the KLN 89 trainer, 2026-10-07, #241)', async () => {
        const fixes = FIXES31();
        const unit = await bootUnit({facilities: fixes, position: {lat: 46.5, lon: 8}, storage: savedFlightplan(5, fixes.slice(0, 30))});
        await settle(unit);
        await unit.panel.selectPage('L', 'FPL 5');
        await unit.panel.cursor('L');

        const seen = await walkRows(unit, 34);

        expect(seen.filter(r => r.startsWith(' 31:'))).toEqual([]);
    });

    // 4-3 step 10 and figure 4-9: with more than five waypoints the page shows the first four and then the last one.
    // The last row shows the last waypoint, the 30th of a full plan, which has no blank position below it (#241)
    it('shows the 30th waypoint in the last row of a full plan (4-3)', async () => {
        const fixes = FIXES31();
        const unit = await bootUnit({facilities: fixes, position: {lat: 46.5, lon: 8}, storage: savedFlightplan(5, fixes.slice(0, 30))});
        await settle(unit);
        await unit.panel.selectPage('L', 'FPL 5');
        await unit.panel.cursor('L');

        expect(left()[5]).toBe(' 30:FA29   ');
    });
});

describe('inserting a waypoint with the inner knob', () => {
    // 4-4 (figures 4-15 and 4-16, which show FPL 0): the inner knob on a waypoint opens an entry in front of it, the
    // waypoint moves down one position, and the cursor is on the new entry. The row of the new entry is looked up by
    // its number, not by its text (the first click gives an A and the first identifier that begins with it, #311): the
    // page scrolls when the list is rebuilt
    it('puts the cursor on the new entry when the inner knob opens an insert on FPL 0 (4-4)', async () => {
        const unit = await bootRoute(savedFlightplan(0, route7()));
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 1);
        expect(unit.panel.focused('L').text).toBe('ABC  '); // Precondition: waypoint 2, in row 1

        await unit.panel.inner('L', 1);

        const entryRows = left().flatMap((r, i) => /^\s*2:/.test(r) ? [i] : []);
        expect(entryRows).toHaveLength(1); // exactly one entry carries the number 2
        expect(left().map(r => r.slice(1))).toContain(' 3:ABC    ');
        expect(cursorRows()).toEqual(entryRows);
    });

    /** FPL 3 holds the seven waypoints; the cursor is on ABC, waypoint 2, in row 2 (USE? INVRT?, KAAA, ABC) */
    async function cursorOnAbcOfFpl3() {
        const unit = await bootRoute(savedFlightplan(3, route7()));
        await unit.panel.selectPage('L', 'FPL 3');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 3);
        expect(unit.panel.focused('L').text).toBe('ABC  '); // Precondition
        return unit;
    }

    // 4-4: the inner knob can insert into any plan below the 30-waypoint limit, not only into FPL 0: it opens an entry
    // in front of the waypoint under the cursor and the waypoint moves down. This holds the insert of the numbered
    // plan, by the number of the new entry and not by its text (the first click gives an A and the first identifier that
    // begins with it, #311); the cursor on it is held by the test below
    it('opens an entry in front of the waypoint when the inner knob turns on a numbered plan (4-4)', async () => {
        const unit = await cursorOnAbcOfFpl3();

        await unit.panel.inner('L', 1);

        expect(left().slice(2, 4).map(r => r.slice(0, 4))).toEqual(['  2:', '  3:']);
        expect(left()[3]).toBe('  3:ABC    ');
    });

    // 4-4 puts the cursor on the entry being typed, whichever plan it is: on a numbered plan with waypoints too, the
    // cursor is on the new blank entry (#242)
    it('puts the cursor on the new blank entry when the inner knob opens an insert on a numbered plan (4-4, #242)', async () => {
        const unit = await cursorOnAbcOfFpl3();

        await unit.panel.inner('L', 1);

        expect(cursorRows()).toEqual([2]);
    });
});


/** The cursor on the blank position behind the plan, the right side on APT 1 (which shows no creation rows) */
async function cursorOnBlankPosition() {
    const unit = await bootRoute(savedFlightplan(0, route7()));
    await unit.panel.selectPage('R', 'APT 1');
    await unit.panel.selectPage('L', 'FPL 0');
    await unit.panel.cursor('L');
    await unit.panel.outer('L', 7); // from waypoint 1 to the position behind waypoint 7
    expect(unit.panel.focused('L').text.trim()).toBe(''); // Precondition: the blank position
    return unit;
}

/** The rows of the SUP page that offers to create QQQQ (5-16, CreateWaypointMessage) */
const CREATION_ROWS = [' QQQQ      ', '           ', 'CREATE NEW ', 'WPT AT:    ', 'USER POS?  ', 'PRES POS?  '];

/**
 * The masks of the ident cells under the left cursor over a blink cycle, sorted. A waypoint that waits for its approval
 * flashes on one display tick in four (3-14): FFFFF, IIIII, IIIII, IIIII
 */
async function identMasksOverBlink(): Promise<string[]> {
    const row = cursorRows()[0];
    const masks = await blinkCycle(() => Screen.read().maskRows('L')[row].slice(4, 9));
    return masks.slice().sort();
}
const FLASHING = ['FFFFF', 'IIIII', 'IIIII', 'IIIII'];

const route7Idents = () => route7().map(f => f.icaoStruct.ident);
const userIdents = (unit: HeadlessUnit) => userWaypoints(unit).map(w => w.icaoStruct.ident);

describe('FPL 0 page, an ident that is not in the database', () => {
    // 4-2: an ident that is not in the database, entered on the flight plan page, leads to the page that creates a user
    // waypoint. The sibling holds the entry up to ENT: QQQQ is in no database of the test world
    it('shows the typed unknown ident on FPL 0 (4-2)', async () => {
        const unit = await cursorOnBlankPosition();

        await unit.panel.enterIdent('L', 'QQQQ');

        expect(left()[5]).toBe('  8:QQQQ   ');
        expect(Screen.read().rows('R')[2]).not.toBe('CREATE NEW '); // Precondition: the right side shows no creation rows yet
    });

    // 4-2: ENT on an ident in no database brings up the page that creates a user waypoint of that name; 5-16 gives its
    // rows, CREATE NEW WPT AT: with USER POS? and PRES POS?
    it('offers to create a user waypoint for an unknown ident (4-2, 5-16, #262)', async () => {
        const unit = await cursorOnBlankPosition();
        const messages = collectStatusMessages(unit);
        await unit.panel.enterIdent('L', 'QQQQ');

        await unit.panel.ent();

        expect(messages).not.toContain('NO SUCH WPT');
        expect(Screen.read().rows('R')).toEqual(CREATION_ROWS);
    });

    // The KLN 89 trainer (2026-10-15): while the creation choices show, the flight plan keeps the typed ident at the
    // position, with the cursor on it
    it('keeps the typed ident on FPL 0 while the creation page shows (checked in the KLN 89 trainer, 2026-10-15, #262)', async () => {
        const unit = await cursorOnBlankPosition();
        await unit.panel.enterIdent('L', 'QQQQ');

        await unit.panel.ent();

        expect(left()[5]).toBe('  8:QQQQ   ');
        expect(cursorRows()).toEqual([5]);
    });

    // The creation page comes up with the right cursor on, over USER POS?, so that the next ENT goes to it
    it('puts the right cursor on USER POS? of the creation page (characterization, #262)', async () => {
        const unit = await cursorOnBlankPosition();
        await unit.panel.enterIdent('L', 'QQQQ');

        await unit.panel.ent();

        expect(Screen.read().status().right).toBe('CRSR');
        expect(unit.panel.focused('R').text).toBe('USER POS?');
    });
});

describe('FPL pages, creating a user waypoint for an unknown ident', () => {
    // The KLN 89 trainer (2026-10-15): the waypoint created for an unknown ident is inserted only after the approval
    // of its page, and the cursor moves on to the next blank position (#262)
    it('inserts the created waypoint after its approval (checked in the KLN 89 trainer, 2026-10-15, #262)', async () => {
        const unit = await cursorOnBlankPosition();
        await unit.panel.enterIdent('L', 'QQQQ');
        await unit.panel.ent(); // the creation page
        await unit.panel.cursorTo('R', 'PRES POS?');

        await unit.panel.ent(); // creates QQQQ; its page waits for approval
        expect(userIdents(unit)).toContain('QQQQ');
        expect(fplIdents(unit, 0)).toEqual(route7Idents()); // not inserted yet

        await unit.panel.ent();

        expect(fplIdents(unit, 0)).toEqual([...route7Idents(), 'QQQQ']);
        expect(unit.panel.focused('L').text.trim()).toBe('');
    });

    // The approval page of the created waypoint is its SUP page, and the ident on the left flashes while it waits, as for
    // a database waypoint (characterization, #262)
    it('shows the SUP page of the created waypoint for approval (characterization, #262)', async () => {
        const unit = await cursorOnBlankPosition();
        await unit.panel.enterIdent('L', 'QQQQ');
        await unit.panel.ent();
        await unit.panel.cursorTo('R', 'PRES POS?');

        await unit.panel.ent();

        expect(Screen.read().status().right).toBe('SUP');
        expect(Screen.read().rows('R')[0].trim()).toBe('QQQQ');
        expect(await identMasksOverBlink()).toEqual(FLASHING);
    });

    /** The cursor on ABC, waypoint 2 of FPL 0, the right side on APT 1; the inner knob opens an entry in front of ABC */
    async function insertInFrontOfAbc() {
        const unit = await bootRoute(savedFlightplan(0, route7()));
        await unit.panel.selectPage('R', 'APT 1');
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 1);
        expect(unit.panel.focused('L').text).toBe('ABC  '); // Precondition
        await unit.panel.inner('L', 1);
        await unit.panel.enterIdent('L', 'QQQQ');
        return unit;
    }

    // The KLN 89 trainer (2026-10-15): created in front of a waypoint, the new waypoint is inserted at that position
    // after its approval, and the cursor is on the waypoint that follows it
    it('inserts the created waypoint in front of the waypoint under the cursor (checked in the KLN 89 trainer, 2026-10-15, #262)', async () => {
        const unit = await insertInFrontOfAbc();
        await unit.panel.ent();
        await unit.panel.cursorTo('R', 'PRES POS?');
        await unit.panel.ent();

        await unit.panel.ent();

        const idents = route7Idents();
        expect(fplIdents(unit, 0)).toEqual([idents[0], 'QQQQ', ...idents.slice(1)]);
        expect(unit.panel.focused('L').text).toBe('ABC  ');
    });

    // The KLN 89 trainer (2026-10-15): CLR on the creation choices creates nothing; a blank position at the end of the
    // plan stays and keeps the cursor
    it('creates nothing after CLR on the creation page, the blank position keeping the cursor (checked in the KLN 89 trainer, 2026-10-15, #262)', async () => {
        const unit = await cursorOnBlankPosition();
        await unit.panel.enterIdent('L', 'QQQQ');
        await unit.panel.ent();

        await unit.panel.clr();

        expect(userIdents(unit)).not.toContain('QQQQ');
        expect(fplIdents(unit, 0)).toEqual(route7Idents());
        expect(unit.panel.focused('L').text.trim()).toBe('');
        expect(left()[cursorRows()[0]].slice(0, 4)).toBe('  8:');
    });

    // CLR on the creation page ends the entry: unlike CLR on a typed ident (#310), no blank is left waiting for ENT, so
    // the blank position does not flash
    it('leaves no approval waiting after CLR on the creation page (characterization, #262)', async () => {
        const unit = await cursorOnBlankPosition();
        await unit.panel.enterIdent('L', 'QQQQ');
        await unit.panel.ent();

        await unit.panel.clr();

        const masks = await blinkCycle(() => Screen.read().maskRows('L')[cursorRows()[0]].slice(4, 9));
        expect(masks).toEqual(['IIIII', 'IIIII', 'IIIII', 'IIIII']);
    });

    // The KLN 89 trainer (2026-10-15): CLR on the creation choices of an insert drops the insert, and the cursor is on
    // the waypoint the insert was in front of
    it('drops the insert after CLR on the creation page (checked in the KLN 89 trainer, 2026-10-15, #262)', async () => {
        const unit = await insertInFrontOfAbc();
        await unit.panel.ent();

        await unit.panel.clr();

        expect(userIdents(unit)).not.toContain('QQQQ');
        expect(fplIdents(unit, 0)).toEqual(route7Idents());
        expect(unit.panel.focused('L').text).toBe('ABC  ');
    });

    // After CLR on the creation page, the right side shows the page it showed before the ENT
    it('shows the right page of before again after CLR on the creation page (characterization, #262)', async () => {
        const unit = await cursorOnBlankPosition();
        await unit.panel.enterIdent('L', 'QQQQ');
        await unit.panel.ent();

        await unit.panel.clr();

        expect(Screen.read().status().right).toBe('APT 1');
    });

    // The KLN 89 trainer (2026-10-15): CLR on the approval of the created waypoint inserts nothing, but the user
    // waypoint stays created
    it('inserts nothing after CLR on the approval, and the created waypoint stays (checked in the KLN 89 trainer, 2026-10-15, #262)', async () => {
        const unit = await cursorOnBlankPosition();
        await unit.panel.enterIdent('L', 'QQQQ');
        await unit.panel.ent();
        await unit.panel.cursorTo('R', 'PRES POS?');
        await unit.panel.ent();
        expect(Screen.read().status().right).toBe('SUP'); // Precondition: the approval
        expect(await identMasksOverBlink()).toEqual(FLASHING); // Precondition

        await unit.panel.clr();

        expect(fplIdents(unit, 0)).toEqual(route7Idents());
        expect(userIdents(unit)).toContain('QQQQ');
    });

    // The KLN 89 trainer (2026-10-15): USER POS?, then the latitude with ENT and the longitude with ENT, shows the
    // approval of the new waypoint, and its ENT inserts it
    it('inserts the waypoint created at a typed position (checked in the KLN 89 trainer, 2026-10-15, #262)', async () => {
        const unit = await cursorOnBlankPosition();
        await unit.panel.enterIdent('L', 'QQQQ');
        await unit.panel.ent();
        await unit.panel.cursorTo('R', 'USER POS?');
        await unit.panel.ent();
        await unit.panel.type('R', 'N4800000');
        await unit.panel.ent();
        await unit.panel.type('R', 'E0090000');

        await unit.panel.ent(); // creates QQQQ; its page waits for approval
        const created = userWaypoints(unit).find(w => w.icaoStruct.ident === 'QQQQ');
        expect(created?.lat).toBeCloseTo(48, 6);
        expect(created?.lon).toBeCloseTo(9, 6);
        expect(fplIdents(unit, 0)).toEqual(route7Idents()); // not inserted yet

        await unit.panel.ent();

        expect(fplIdents(unit, 0)).toEqual([...route7Idents(), 'QQQQ']);
    });

    /** The creation page of QQQQ at the blank position, USER POS? entered and the cursor turned back to REF (5-19) */
    async function refFieldOfCreation(storage: Record<string, unknown> = savedFlightplan(0, route7())) {
        const unit = await bootRoute(storage);
        await unit.panel.selectPage('R', 'APT 1');
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 7);
        await unit.panel.enterIdent('L', 'QQQQ');
        await unit.panel.ent();
        await unit.panel.cursorTo('R', 'USER POS?');
        await unit.panel.ent();
        await unit.panel.outer('R', -3);
        expect(unit.panel.focused('R')).toEqual({row: 1, col: 18, text: '_____'}); // Precondition: the REF field
        return unit;
    }

    // 5-19 on the creation page: the REF waypoint is approved on its own page, pushed on top of the creation page; RAD
    // and DIS then create the waypoint, whose approval follows, and its ENT inserts it. 10.0 NM on the radial 090 from
    // ABC (no magnetic variation in the test world) is computed with flight/geo.ts
    it('creates the waypoint from a REF waypoint, radial and distance and inserts it (characterization, #262)', async () => {
        const unit = await refFieldOfCreation();
        await unit.panel.enterIdent('R', 'ABC');
        await unit.panel.ent();
        expect(Screen.read().status().right).toBe('VOR'); // Precondition: ABC waits for its approval
        await unit.panel.ent();
        expect(Screen.read().rows('R')[1]).toBe('REF:  ABC  '); // Precondition: back on the creation page
        await unit.panel.cursorTo('R', '___._'); // RAD
        await unit.panel.type('R', '0900');
        await unit.panel.ent();
        await unit.panel.type('R', '0100'); // DIS 10.0
        await unit.panel.ent(); // creates QQQQ; its page waits for approval

        const created = userWaypoints(unit).find(w => w.icaoStruct.ident === 'QQQQ');
        const expected = pointFrom({lat: 47.5, lon: 8.9}, 90, 10);
        expect(created?.lat).toBeCloseTo(expected.lat, 6);
        expect(created?.lon).toBeCloseTo(expected.lon, 6);
        expect(Screen.read().status().right).toBe('SUP');
        expect(await identMasksOverBlink()).toEqual(FLASHING);
        expect(fplIdents(unit, 0)).toEqual(route7Idents()); // not inserted yet

        await unit.panel.ent();

        expect(fplIdents(unit, 0)).toEqual([...route7Idents(), 'QQQQ']);
    });

    // CLR on the REF waypoint waiting for its approval rejects that reference (#359) and keeps the creation open
    it('rejects the REF waypoint with CLR and keeps the creation page (characterization, #262)', async () => {
        const unit = await refFieldOfCreation();
        await unit.panel.enterIdent('R', 'ABC');
        await unit.panel.ent();
        expect(Screen.read().status().right).toBe('VOR'); // Precondition

        await unit.panel.clr();

        expect(Screen.read().status().right).toBe('CRSR');
        expect(Screen.read().rows('R')[0]).toBe(' QQQQ      ');
        expect(left()[5]).toBe('  8:QQQQ   ');
        expect(userIdents(unit)).not.toContain('QQQQ');
    });

    // A user waypoint as REF is approved on its own SUP page, which shows that waypoint and not the creation page
    it('shows a user waypoint entered as REF on its own SUP page (characterization, #262)', async () => {
        const storage = {
            ...savedFlightplan(0, route7()),
            ...savedUserWaypoints([{kind: 'sup' as const, ident: 'SAAA', lat: 47.3, lon: 8.5}]),
        };
        const unit = await refFieldOfCreation(storage);
        await unit.panel.enterIdent('R', 'SAAA');

        await unit.panel.ent();

        expect(Screen.read().status().right).toBe('SUP');
        expect(Screen.read().rows('R')[0].trim()).toBe('SAAA');
        expect(Screen.read().rows('R')[4]).toBe("N 47°18.00'"); // 47.3 N
    });

    // CLR while the latitude of the creation page is being typed closes that entry, as on any editor (#307); the
    // creation stays open
    it('closes an open latitude entry on CLR and keeps the creation page (characterization, #262)', async () => {
        const unit = await cursorOnBlankPosition();
        await unit.panel.enterIdent('L', 'QQQQ');
        await unit.panel.ent();
        await unit.panel.cursorTo('R', 'USER POS?');
        await unit.panel.ent();
        await unit.panel.type('R', 'N48');

        await unit.panel.clr();

        expect(Screen.read().status().right).toBe('CRSR');
        expect(left()[5]).toBe('  8:QQQQ   ');
        expect(userIdents(unit)).not.toContain('QQQQ');
        expect(fplIdents(unit, 0)).toEqual(route7Idents());
    });

    /** FPL 3 is empty, the right side on APT 1, and the cursor on the blank first position of FPL 3 */
    async function emptyFpl3() {
        const unit = await bootRoute(savedFlightplan(0, route7()));
        await unit.panel.selectPage('R', 'APT 1');
        await unit.panel.selectPage('L', 'FPL 3');
        await unit.panel.cursor('L');
        expect(unit.panel.focused('L').text.trim()).toBe(''); // Precondition: the blank first position
        await unit.panel.enterIdent('L', 'QQQQ');
        await unit.panel.ent();
        await unit.panel.cursorTo('R', 'PRES POS?');
        await unit.panel.ent();
        await unit.panel.ent();
        return unit;
    }

    // The KLN 89 trainer (2026-10-15): a numbered plan takes the created waypoint the same way as FPL 0
    it('makes the created waypoint the first of an empty numbered plan (checked in the KLN 89 trainer, 2026-10-15, #262)', async () => {
        const unit = await emptyFpl3();

        expect(fplIdents(unit, 3)).toEqual(['QQQQ']);
    });

    // After the insert the numbered plan shows USE? INVRT?, the new waypoint and a blank position under the cursor
    it('shows the numbered plan with the created waypoint and the cursor on the next blank position (characterization, #262)', async () => {
        await emptyFpl3();

        expect(left().slice(0, 3)).toEqual(['USE? INVRT?', '  1:QQQQ   ', '  2:       ']);
        expect(cursorRows()).toEqual([2]);
    });

    // #289 C-2: with 250 user waypoints stored, PRES POS? answers USR DB FULL, and the creation page stays
    it('keeps the creation page when the user database is full (characterization, #262)', async () => {
        muteConsoleError(); // the page logs the refusal
        const full = savedUserWaypoints(Array.from({length: 250}, (_, i) => ({
            kind: 'sup' as const, ident: `S${String(i).padStart(3, '0')}`, lat: 40 + i * 0.01, lon: 20,
        })));
        const unit = await bootRoute({...savedFlightplan(0, route7()), ...full});
        expect(userWaypoints(unit)).toHaveLength(250); // Precondition
        await unit.panel.selectPage('R', 'APT 1');
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 7);
        await unit.panel.enterIdent('L', 'QQQQ');
        await unit.panel.ent();
        await unit.panel.cursorTo('R', 'PRES POS?');
        const messages = collectStatusMessages(unit);

        await unit.panel.ent();

        expect(messages).toEqual(['USR DB FULL']);
        expect(Screen.read().rows('R')).toEqual(CREATION_ROWS);
        expect(userIdents(unit)).not.toContain('QQQQ');
        expect(fplIdents(unit, 0)).toEqual(route7Idents());

        // The page is still the creation page: a second PRES POS? is refused the same way
        await unit.panel.cursorTo('R', 'PRES POS?');
        await unit.panel.ent();

        expect(messages).toEqual(['USR DB FULL', 'USR DB FULL']);
        expect(Screen.read().rows('R')).toEqual(CREATION_ROWS);
        expect(userIdents(unit)).not.toContain('QQQQ');
    });

    // Turning the left cursor off ends the entry, and the creation page goes with it
    it('removes the creation page when the left cursor is turned off (characterization, #262)', async () => {
        const unit = await cursorOnBlankPosition();
        await unit.panel.enterIdent('L', 'QQQQ');
        await unit.panel.ent();

        await unit.panel.cursor('L');

        expect(Screen.read().status().right).toBe('APT 1');
        expect(userIdents(unit)).not.toContain('QQQQ');
        expect(fplIdents(unit, 0)).toEqual(route7Idents());
    });
});

// The KLN 89 trainer, 2026-11-25 (three runs, #503): in Leg mode, USE? during a Direct To drops the Direct To and
// activates the leg of the new FPL 0 nearest the aircraft, whether or not the target is in the new plan. In OBS mode the
// same activation keeps the active waypoint, the course and the deviation. 4-3 and 4-4 say nothing about it. The
// standard route KAAA, ABC, KBBB is FPL 0 and FPL 1; the aircraft is 5 NM before KBBB on ABC - KBBB with a Direct To
// KAAA, so the nearest leg is not the leg into the target
describe('USE? during a Direct To (checked in the KLN 89 trainer, 2026-11-25, #503)', () => {
    const {kaaa, abc, kbbb} = standardRoute();

    async function useDuringDirectTo(fpl1: Facility[], o: { inverted?: boolean, obsCourse?: number } = {}) {
        const unit = await bootUnit({
            facilities: [kaaa, abc, kbbb], position: pointBefore(abc, kbbb, 5),
            panelXml: o.obsCourse === undefined ? undefined : panelXml(NO_OBS),
            storage: {...savedFlightplan(0, [kaaa, abc, kbbb]), ...savedFlightplan(1, fpl1)},
        });
        await settle(unit);
        const nav = unit.props.memory.navPage;
        await unit.panel.directTo('KAAA');
        if (o.obsCourse !== undefined) {
            await unit.panel.obsMode();
            unit.props.modeController.setObsOnUnit(o.obsCourse);
            await vi.advanceTimersByTimeAsync(2000);
        }
        expect(nav.activeWaypoint.isDctNavigation()).toBe(true); // Precondition
        const xtkBefore = nav.xtkToActive!;
        await unit.panel.selectPage('L', 'FPL 1');
        await unit.panel.cursor('L');
        if (o.inverted) await unit.panel.outer('L', 1);
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        return {unit, aw: nav.activeWaypoint, nav, xtkBefore};
    }

    it('drops the Direct To and activates the nearest leg of the new FPL 0 (#503)', async () => {
        const {unit, aw} = await useDuringDirectTo([kaaa, abc, kbbb]);

        expect(aw.isDctNavigation()).toBe(false);
        expect(activeIdent(unit)).toBe('KBBB');
        expect(aw.getActiveFplIdx()).toBe(2);
        expect(aw.getFromWpt()!.icaoStruct.ident).toBe('ABC');
    });

    it('does the same with USE? INVRT? (#503)', async () => {
        const {unit, aw} = await useDuringDirectTo([kaaa, abc, kbbb], {inverted: true});

        expect(fplIdents(unit, 0)).toEqual(['KBBB', 'ABC', 'KAAA']); // Precondition: the inverted plan
        expect(aw.isDctNavigation()).toBe(false);
        expect(activeIdent(unit)).toBe('ABC');
        expect(aw.getActiveFplIdx()).toBe(1);
    });

    it('drops a Direct To whose target is not in the new plan (#503)', async () => {
        const {unit, aw} = await useDuringDirectTo([abc, kbbb]);

        expect(aw.isDctNavigation()).toBe(false);
        expect(activeIdent(unit)).toBe('KBBB');
    });

    it('keeps the active waypoint, the course and the deviation in OBS mode (#503)', async () => {
        const {unit, aw, nav, xtkBefore} = await useDuringDirectTo([kaaa, abc, kbbb], {obsCourse: 200});

        expect(activeIdent(unit)).toBe('KAAA');
        expect(aw.isDctNavigation()).toBe(true);
        expect(Math.abs(unit.props.modeController.getObsMag() - 200)).toBeLessThan(0.01);
        expect(nav.xtkToActive!).toBeCloseTo(xtkBefore, 1);
    });

    // The trainer kept them for an inverted plan too (one run)
    it('keeps the active waypoint, the course and the deviation in OBS mode with USE? INVRT? (#503)', async () => {
        const {unit, aw, nav, xtkBefore} = await useDuringDirectTo([kaaa, abc, kbbb], {inverted: true, obsCourse: 200});

        expect(fplIdents(unit, 0)).toEqual(['KBBB', 'ABC', 'KAAA']); // Precondition: the inverted plan
        expect(activeIdent(unit)).toBe('KAAA');
        expect(aw.isDctNavigation()).toBe(true);
        expect(Math.abs(unit.props.modeController.getObsMag() - 200)).toBeLessThan(0.01);
        expect(nav.xtkToActive!).toBeCloseTo(xtkBefore, 1);
    });
});

// The KLN 89 trainer, 2026-11-29 (three runs, #538): in Leg mode with a plan leg active and no Direct To, USE? activates
// the leg of the new FPL 0 nearest the aircraft, for a plan copied from FPL 0 and for one entered by hand alike, even
// with the same waypoints (4-3 and 4-4 say nothing about it). A copied plan shares its leg objects with FPL 0, so the
// edit check of ActiveWaypoint alone would keep the active leg. ABC is active 20 NM before it, then the aircraft is moved
// to 5 NM before KBBB at GS 0, where nothing is sequenced; or KBBB is active and the aircraft is moved back onto
// KAAA - ABC, so the nearest leg is neither the active, the next nor the last one
describe('USE? without a Direct To (checked in the KLN 89 trainer, 2026-11-29, #538)', () => {
    const {kaaa, abc, kbbb} = standardRoute();

    async function useAfterMove(storage: Record<string, unknown>, copyFpl0: boolean, back = false) {
        const start = back ? pointBefore(abc, kbbb, 5) : pointBefore(kaaa, abc, 20);
        const activeBefore = back ? 'KBBB' : 'ABC';
        const unit = await bootUnit({facilities: [kaaa, abc, kbbb], position: start, storage});
        await settle(unit);
        expect(activeIdent(unit)).toBe(activeBefore); // Precondition
        await unit.panel.selectPage('L', 'FPL 1');
        if (copyFpl0) {
            await unit.panel.cursor('L');
            await unit.panel.outer('L', -1); // LOAD FPL 0?
            await unit.panel.ent();
        }
        expect(fplIdents(unit, 1)).toEqual(['KAAA', 'ABC', 'KBBB']); // Precondition
        await moveAircraft(unit, back ? pointBefore(kaaa, abc, 20) : pointBefore(abc, kbbb, 5), {groundspeedKt: 0});
        expect(activeIdent(unit)).toBe(activeBefore); // Precondition: not sequenced
        await unit.panel.selectPage('L', 'FPL 1');
        await unit.panel.cursor('L');
        expect(unit.panel.focused('L').text).toBe('USE?');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(1000);
        return unit;
    }

    it('activates the nearest leg after USE? of a plan restored from storage (#538)', async () => {
        const unit = await useAfterMove({...savedFlightplan(0, [kaaa, abc, kbbb]), ...savedFlightplan(1, [kaaa, abc, kbbb])}, false);

        expect(activeIdent(unit)).toBe('KBBB');
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(2);
    });

    it('activates the nearest leg after USE? of a plan copied with LOAD FPL 0? (#538)', async () => {
        const unit = await useAfterMove(savedFlightplan(0, [kaaa, abc, kbbb]), true);

        expect(activeIdent(unit)).toBe('KBBB');
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(2);
    });

    it('activates an earlier nearest leg after USE? of a plan copied with LOAD FPL 0? (#538)', async () => {
        const unit = await useAfterMove(savedFlightplan(0, [kaaa, abc, kbbb]), true, true);

        expect(activeIdent(unit)).toBe('ABC');
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(1);
    });
});

// The KLN 89 trainer, 2026-11-29 (#551, case 1, two runs, and case 3): appending a waypoint to the end of FPL 0 made
// the new last leg active when it was nearer the aircraft than the active one, and changed nothing when it was farther.
// Any edit of FPL 0 does the same (cases 4 to 7, covered in test/unit/data/flightplan/ActiveWaypoint.test.ts); this
// checks the wiring through the FPL 0 page. The aircraft is 3 NM off KAAA - ABC, 20 NM before ABC, so ABC is active; the
// appended XAPAA makes a leg KBBB - XAPAA through the aircraft, or one far from it
describe('appending a waypoint to the end of FPL 0', () => {
    const {kaaa, abc, kbbb} = standardRoute();
    const onLeg = pointBefore(kaaa, abc, 20);
    const position = pointFrom(onLeg, courseDeg(kaaa, abc) + 90, 3);

    async function appendAfterKbbb(xapaa: Facility) {
        const unit = await bootUnit({
            facilities: [kaaa, abc, kbbb, xapaa], position, storage: savedFlightplan(0, [kaaa, abc, kbbb]),
        });
        await settle(unit);
        expect(activeIdent(unit)).toBe('ABC'); // Precondition
        await moveAircraft(unit, position, {groundspeedKt: 0});
        await unit.panel.appendToFpl0(['XAPAA']);
        await vi.advanceTimersByTimeAsync(2000);
        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'ABC', 'KBBB', 'XAPAA']); // Precondition
        return unit;
    }

    it('keeps the active leg when the new last leg is farther from the aircraft (#551, case 3)', async () => {
        const far = pointFrom(kbbb, 45, 30);
        const unit = await appendAfterKbbb(intersection('XAPAA', far.lat, far.lon));

        expect(activeIdent(unit)).toBe('ABC');
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(1);
    });

    it('activates the new last leg when it is nearer the aircraft than the active leg (#551)', async () => {
        const beyond = pointFrom(position, courseDeg(kbbb, position), 30);
        const unit = await appendAfterKbbb(intersection('XAPAA', beyond.lat, beyond.lon));

        expect(activeIdent(unit)).toBe('XAPAA');
        expect(unit.props.memory.navPage.activeWaypoint.getActiveFplIdx()).toBe(3);
    });
});

// The KLN 89's OBS key turns the cursor of a flight plan page off in some cases and closes a delete question there (#669). This
// unit has no such key. Its mode changes on MOD 1 and MOD 2, which take the FPL page's place, or by the external switch (5-32,
// 5-33), which the FPL page does not see
describe('the external LEG/OBS switch leaves the cursor of the FPL 0 page alone (#669)', () => {
    it.each([
        {course: 'set on the unit', config: {...LEG_OBS_SWITCH, ...NO_OBS}, read: false},
        {course: 'read from the indicator', config: LEG_OBS_SWITCH, read: true},
    ])('the course $course', async ({config, read}) => {
        const unit = await bootUnit({
            facilities: route7(), position: {lat: 47.2, lon: 8.3}, storage: savedFlightplan(0, route7()), panelXml: panelXml(config),
        });
        await settle(unit);
        unit.env.sim.set('GPS DRIVES NAV1', 'bool', read);
        unit.env.sim.set('Nav OBS:1', 'degrees', 50);
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 2);
        const before = unit.panel.focused('L');
        expect(before.text).toBe('KBBB '); // Precondition

        for (const obs of [true, false]) {
            unit.env.sim.set('GPS OBS ACTIVE', 'bool', obs);
            await vi.advanceTimersByTimeAsync(2000);
            expect(unit.props.modeController.isObsModeActive()).toBe(obs); // Precondition
            expect(unit.props.modeController.isObsReadFromIndicator()).toBe(read); // Precondition
            expect(Screen.read().status().left).toBe('CRSR');
            expect(unit.panel.focused('L')).toEqual(before);
        }

        await unit.panel.clr();
        const asked = left()[2];
        expect(asked).toBe('DEL KBBB  ?'); // Precondition
        for (const obs of [true, false]) {
            unit.env.sim.set('GPS OBS ACTIVE', 'bool', obs);
            await vi.advanceTimersByTimeAsync(2000);
            expect(unit.props.modeController.isObsModeActive()).toBe(obs); // Precondition
            expect(left()[2]).toBe(asked);
        }
    });
});
