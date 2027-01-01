import {describe, expect, it, vi} from 'vitest';
import {Facility, FacilityType, FixTypeFlags} from '@microsoft/msfs-sdk';
import {bootUnit, HeadlessUnit, settle} from '../../../harness/boot';
import {airport, intersection, ndb, vor} from '@klncore/testing/navdata/builders';
import {savedFlightplan} from '../../../harness/storage';
import {Screen} from '../../../harness/render/screen';
import {courseDeg, distanceNm, pointFrom} from '@klncore/testing/flight/geo';
import {collectStatusMessages} from '../../../harness/statusLine';
import {fplIdents, userWaypoints} from '../../../harness/readers';
import {approach, Leg, star, withProcedures} from '@klncore/testing/navdata/procedures';
import {APR_ARM_SWITCH, panelXml} from '../../../harness/panelXml';
import {arcStarWorld} from '../../../harness/fixtures';
import {KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {MainPage} from '../../../../src/pages/MainPage';
import {EVT_ALT, EVT_DCT, EVT_ENT, EVT_L_INNER_RIGHT, EVT_MSG, EVT_R_CURSOR, EVT_R_OUTER_RIGHT} from '../../../../src/HEvents';
import {RefMakeRoomPage} from '../../../../src/pages/left/RefMakeRoomPage';
import {DuplicateWaypointPage} from '../../../../src/pages/left/DuplicateWaypointPage';

// The world of the REF tests: a leg KAAA to KBBB due north along 10 E, a VOR TXK 0.3 degree east of the middle of the
// leg (a perpendicular to the leg exists, 5-21) and a VOR GRW beyond the end of the leg (only a perpendicular to the
// extension of the leg exists, 5-21 and figure 5-81). East longitudes of 10 and more keep the coordinate rows free of
// the leading zero of #230.
function refWorld() {
    return {
        kaaa: airport('KAAA', 47.0, 10.0),
        kbbb: airport('KBBB', 48.0, 10.0),
        txk: vor('TXK', 47.5, 10.3),
        grw: vor('GRW', 48.5, 10.3),
    };
}

/** Boots with FPL 0 and FPL 2 both KAAA, KBBB, shows the FPL page on the left and REF on the right */
async function bootOnRef(fpl: 'FPL 0' | 'FPL 2', extra: Facility[] = [], opts: { magvar?: number } = {}): Promise<HeadlessUnit> {
    const {kaaa, kbbb, txk, grw} = refWorld();
    const unit = await bootUnit({
        facilities: [kaaa, kbbb, txk, grw, ...extra], position: {lat: 47.1, lon: 10.0}, magvar: opts.magvar,
        storage: {...savedFlightplan(0, [kaaa, kbbb]), ...savedFlightplan(2, [kaaa, kbbb])},
    });
    await settle(unit);
    await unit.panel.selectPage('L', fpl);
    await unit.panel.selectPage('R', 'REF');
    return unit;
}

/** 5-21 steps 3 to 6: the right cursor, the ident, ENT for its waypoint page, ENT for the reference waypoint */
async function enterReference(unit: HeadlessUnit, ident: string): Promise<void> {
    await unit.panel.cursor('R');
    await unit.panel.type('R', ident);
    await unit.panel.ent();
    await unit.panel.ent();
    await vi.advanceTimersByTimeAsync(500);
}

/**
 * FPL 2 KAAA to KBBB along 10 E across the equator, TXK 0.3 degree east of it. The area has 10 degrees of easterly
 * variation, the station TXK its own 4 degrees east, so a conversion with the local variation cannot pass for one with
 * the station's.
 */
async function bootOnEquator(): Promise<HeadlessUnit> {
    const kaaa = airport('KAAA', -0.5, 10.0);
    const kbbb = airport('KBBB', 0.5, 10.0);
    const txk = vor('TXK', 0.0, 10.3, {magneticVariation: -4}); // 4 E as NAV 2 reads a VOR (Nav2Page.tsx:79)
    const unit = await bootUnit({
        facilities: [kaaa, kbbb, txk], position: {lat: -0.4, lon: 10.0}, magvar: 10,
        storage: savedFlightplan(2, [kaaa, kbbb]),
    });
    await settle(unit);
    await unit.panel.selectPage('L', 'FPL 2');
    await unit.panel.selectPage('R', 'REF');
    return unit;
}

/** FPL 2 KAAA (59 N) to KBBB (61 N) along 10 E, TXK at 60 N 12 E */
async function bootAt60North(): Promise<{ unit: HeadlessUnit, txk: Facility }> {
    const kaaa = airport('KAAA', 59.0, 10.0);
    const kbbb = airport('KBBB', 61.0, 10.0);
    const txk = vor('TXK', 60.0, 12.0);
    const unit = await bootUnit({
        facilities: [kaaa, kbbb, txk], position: {lat: 59.1, lon: 10.0},
        storage: savedFlightplan(2, [kaaa, kbbb]),
    });
    await settle(unit);
    await unit.panel.selectPage('L', 'FPL 2');
    await unit.panel.selectPage('R', 'REF');
    return {unit, txk};
}

describe('REF page', () => {
    // 5-21, figure 5-82: without a flight plan page on the left, the REF page asks for one
    it('asks for a flight plan page on the left when the left page is not an FPL page (5-21)', async () => {
        const unit = await bootOnRef('FPL 0');
        await unit.panel.selectPage('L', 'NAV 2');

        expect(Screen.read().rows('R')).toEqual([
            '           ',
            'DISPLAY    ',
            'DESIRED    ',
            'FPL ON     ',
            'LEFT PAGE  ',
            '           ',
        ]);
    });

    // 5-21, figure 5-83: with a flight plan page on the left, the REF page asks for the waypoint, the field empty
    it('asks for the reference waypoint with a flight plan page on the left (5-21)', async () => {
        await bootOnRef('FPL 2');

        expect(Screen.read().rows('R')).toEqual([
            '           ',
            '           ',
            'ENTER REF  ',
            'WPT:       ',
            '           ',
            '           ',
        ]);
    });

    // 5-21 and 5-22, steps 5 to 8, figures 5-85 and 5-86: the second ENT shows the page of the new reference waypoint
    // TXKA with its REF, while the left page already shows where it goes; the third ENT inserts it between KAAA and
    // KBBB and leaves the REF page ready for the next one, the right cursor still on
    it('inserts the reference waypoint into a numbered flight plan after the approval (5-21, 5-22)', async () => {
        const unit = await bootOnRef('FPL 2');

        await enterReference(unit, 'TXK');

        let screen = Screen.read();
        expect(screen.status().right).toBe('SUP');
        expect(screen.rows('R')[0].trim()).toBe('TXKA');
        expect(screen.rows('R')[1]).toBe('REF:  TXK  ');
        expect(screen.rows('L')[2]).toBe('  2:TXKA   ');
        expect(fplIdents(unit, 2)).toEqual(['KAAA', 'KBBB']); // not yet inserted before the approval

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        screen = Screen.read();
        expect(fplIdents(unit, 2)).toEqual(['KAAA', 'TXKA', 'KBBB']);
        expect(screen.rows('R')[2]).toBe('ENTER REF  ');
        expect(screen.rows('R')[3]).toBe('WPT:       ');
        expect(screen.status().left).toBe('FPL 2');
        expect(screen.status().right).toBe('CRSR');
        expect(unit.errors).toEqual([]);
    });

    // 5-21 step 2: the reference waypoint works on the active flight plan as well. The left cursor stays on while the
    // page of the reference waypoint waits for its approval and the waypoint is inserted once it is approved (#291)
    it('inserts the reference waypoint into FPL 0 after the approval (5-21, #291)', async () => {
        const unit = await bootOnRef('FPL 0');
        expect(Screen.read().status().left).toBe('FPL 0'); // precondition: the REF page asks for the waypoint beside FPL 0
        expect(Screen.read().rows('R')[2]).toBe('ENTER REF  ');

        await enterReference(unit, 'TXK');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'TXKA', 'KBBB']);
    });

    // Figure 5-85: while the reference waypoint waits for its approval, the left cursor is on over the new entry of the
    // flight plan (status line CRSR on the left); it turns off with the approval (#291)
    it('keeps the left cursor on while the reference waypoint waits for approval (figure 5-85, #291)', async () => {
        const unit = await bootOnRef('FPL 2');

        await enterReference(unit, 'TXK');

        expect(Screen.read().status().right).toBe('SUP');
        expect(Screen.read().status().left).toBe('CRSR');
    });

    // 5-21 note, figure 5-81, C-1: a waypoint from which a perpendicular reaches only the extension of a leg is not a
    // valid reference
    it('refuses a waypoint whose perpendicular misses every leg with INVALID REF (5-21, C-1)', async () => {
        const unit = await bootOnRef('FPL 2');

        await enterReference(unit, 'GRW');

        const screen = Screen.read();
        expect(screen.status().mode).toBe('INVALID REF');
        expect(screen.rows('R')[2]).toBe('ENTER REF  ');
        expect(fplIdents(unit, 2)).toEqual(['KAAA', 'KBBB']);
    });

    // C-1: a waypoint is no valid reference either when no letter A to Z gives a free identifier
    it('refuses a waypoint whose identifiers with A to Z are all taken with INVALID REF (C-1)', async () => {
        const taken = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(c => intersection('TXK' + c, 46.0, 12.0));
        const unit = await bootOnRef('FPL 2', taken);

        await enterReference(unit, 'TXK');

        expect(Screen.read().status().mode).toBe('INVALID REF');
        expect(fplIdents(unit, 2)).toEqual(['KAAA', 'KBBB']);
    });

    // 5-22 calls the reference waypoint a supplemental waypoint; C-2: NO SUP WPTS belongs to selecting the SUP page type
    // when there are no supplemental waypoints. The page of the new reference waypoint is a SUP page built for the
    // confirmation while the SUP scan list does not hold TXKA (yet); it must not post the message
    it('does not post NO SUP WPTS while it shows the new reference waypoint (5-22, C-2, #293)', async () => {
        const unit = await bootOnRef('FPL 2');
        const messages = collectStatusMessages(unit);

        await enterReference(unit, 'TXK');

        expect(Screen.read().status().right).toBe('SUP');
        expect(messages).toEqual([]);
        expect(Screen.read().status().mode).toMatch(/^enr-leg/);
    });
});

describe('REF page beside a flight plan that is longer than its page', () => {
    // 5-21 and 5-22: the left page shows where the reference waypoint goes. Its row opens below the page, so the page scrolls
    // to it, and it keeps the last waypoint under it while it waits for the approval, unlike an entry the pilot types in the
    // bottom row (#646). Without that the approval, which scrolls nothing, would leave the new waypoint off the page
    it('shows the reference waypoint in front of the last waypoint, waiting and approved (5-22, #646)', async () => {
        const legs = Array.from({length: 8}, (_, i) => intersection(`FX${i + 1}AA`, 47 + i * 0.1, 8));
        const txk = vor('TXK', 47.65, 8.2); // beside the leg FX7AA to FX8AA
        const unit = await bootUnit({facilities: [...legs, txk], position: {lat: 46.5, lon: 8}, storage: savedFlightplan(4, legs)});
        await settle(unit);
        await unit.panel.selectPage('L', 'FPL 4');
        await unit.panel.selectPage('R', 'REF');
        expect(Screen.read().rows('L').slice(0, 2)).toEqual(['USE? INVRT?', '  1:FX1AA  ']); // Precondition: from its top

        await enterReference(unit, 'TXK');

        const rows = ['  4:FX4AA  ', '  5:FX5AA  ', '  6:FX6AA  ', '  7:FX7AA  ', '  8:TXKA   ', '  9:FX8AA  '];
        expect(Screen.read().status().right).toBe('SUP'); // Precondition: it waits for its approval
        expect(fplIdents(unit, 4)).toHaveLength(8);
        expect(Screen.read().rows('L')).toEqual(rows);

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        expect(fplIdents(unit, 4)).toEqual(['FX1AA', 'FX2AA', 'FX3AA', 'FX4AA', 'FX5AA', 'FX6AA', 'FX7AA', 'TXKA', 'FX8AA']);
        expect(Screen.read().rows('L')).toEqual(rows);
        expect(unit.errors).toEqual([]);
    });
});

describe('REF page, the radial of the reference waypoint', () => {
    // 5-22, figure 5-85, with figure 5-81 (the chart's 330 degree radial from TXK): RAD is the radial of the reference
    // waypoint from the waypoint used to create it. Radials are magnetic, with the variation of the reference VOR itself:
    // checked in the KLN 89 trainer, 2026-10-07 (high confidence: the true initial bearing at the VOR minus the VOR's
    // own variation), and 5-44. On the equator a perpendicular to a north-south leg leaves TXK due west, 270 degrees true.
    // The area has 10 degrees of easterly variation and TXK 4, so the radial is 266.0 (a conversion with the local
    // variation would give 260.0). The SUP page converts the stored true value with the variation of TXK
    it('shows RAD as a magnetic radial with the variation of the reference VOR (5-44, the KLN 89 trainer, 2026-10-07, #280)', async () => {
        const unit = await bootOnEquator();

        await enterReference(unit, 'TXK');

        expect(Screen.read().status().right).toBe('SUP');
        expect(Screen.read().rows('R')[2]).toBe('RAD: 266.0°');
    });

    // The setup sibling of the pin above: the same world shows the SUP page of the new waypoint with a RAD row (5-22,
    // figure 5-85)
    it('shows the SUP page of the new reference waypoint with a RAD row on the equator (5-22)', async () => {
        const unit = await bootOnEquator();

        await enterReference(unit, 'TXK');

        expect(Screen.read().status().right).toBe('SUP');
        expect(Screen.read().rows('R')[0].trim()).toBe('TXKA');
        expect(Screen.read().rows('R')[2]).toMatch(/^RAD: \d{3}\.\d°$/);
    });

    // The setup sibling of the pin below: at 60 N the same flow shows the SUP page of the new waypoint with a RAD row near
    // the perpendicular's 270 degrees (5-22, figure 5-85)
    it('shows the SUP page of the new reference waypoint with a RAD row at 60 N (5-22)', async () => {
        const {unit} = await bootAt60North();

        await enterReference(unit, 'TXK');

        expect(Screen.read().status().right).toBe('SUP');
        expect(Screen.read().rows('R')[0].trim()).toBe('TXKA');
        const row = Screen.read().rows('R')[2];
        expect(row).toMatch(/^RAD: \d{3}\.\d°$/);
        expect(Math.abs(parseFloat(row.slice(5, 10)) - 270)).toBeLessThan(5);
    });

    // 5-22: RAD is the radial from TXK, the course measured at TXK. At 60 N a reference 2 degrees of longitude east of a
    // north-south leg leaves TXK about 1.7 degrees north of west, not at the exactly 270 of the perpendicular where it arrives at the
    // reference waypoint. The expectation is the great-circle course from TXK
    // to the foot of the perpendicular (geo.ts, independent of the SDK): the foot is the vertex of the great circle
    // through TXK that crosses the meridian of the leg at right angles, latitude atan(tan(60) / cos(2))
    it('measures RAD at the waypoint used to create the reference (5-22, #292)', async () => {
        const {unit, txk} = await bootAt60North();

        await enterReference(unit, 'TXK');

        const rad = (d: number) => d * Math.PI / 180;
        const footLat = Math.atan(Math.tan(rad(60)) / Math.cos(rad(2))) * 180 / Math.PI;
        const expected = courseDeg(txk, {lat: footLat, lon: 10.0});
        expect(expected).toBeGreaterThan(271.5); // precondition of the geometry: far from 270
        const row = Screen.read().rows('R')[2];
        expect(row).toMatch(/^RAD: \d{3}\.\d°$/);
        expect(Math.abs(parseFloat(row.slice(5, 10)) - expected)).toBeLessThan(0.1);
    });

    // #490: only the approval on the REF page shows the reference the waypoint was made from (figure 5-85). Every later
    // view, an approval on D-> included, shows the nearest VOR, as any user waypoint (5-19 note; the KLN 89 trainer,
    // 2026-11-26, showed the nearest VOR during the approval of a user waypoint made from a reference). NEA is 6 NM
    // north of TXKA (47.5 N 10.0 E), TXK 12 NM east of it
    it('shows the nearest VOR, not the reference it was made from, on a later approval of the waypoint (5-19, the KLN 89 trainer, 2026-11-26, #490)', async () => {
        const unit = await bootOnRef('FPL 2', [vor('NEA', 47.6, 10.0)]);
        await enterReference(unit, 'TXK');
        await vi.advanceTimersByTimeAsync(9000); // longer than the search for the nearest VOR (REF_CALCULATION_TIME)
        expect(Screen.read().rows('R').slice(0, 2).map(r => r.trim())).toEqual(['TXKA', 'REF:  TXK']); // the approval on REF
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);
        expect(fplIdents(unit, 2)).toEqual(['KAAA', 'TXKA', 'KBBB']); // precondition: approved and inserted

        await unit.panel.dct();
        await unit.panel.enterIdent('L', 'TXKA');
        await unit.panel.ent(); // the SUP page of TXKA for the approval
        await vi.advanceTimersByTimeAsync(9000);

        expect(Screen.read().status().right).toBe('SUP');
        expect(Screen.read().rows('R').slice(0, 2).map(r => r.trim())).toEqual(['TXKA', 'REF:  NEA']);
    });
});

describe('REF page, where the reference waypoint is placed', () => {
    const rad = (d: number) => d * Math.PI / 180;
    /** The foot of the perpendicular from a point `dLonDeg` east of a meridian at latitude `latDeg` onto that meridian: tan(foot) = tan(lat) / cos(dLon) */
    const footLat = (latDeg: number, dLonDeg: number) => Math.atan(Math.tan(rad(latDeg)) / Math.cos(rad(dLonDeg))) * 180 / Math.PI;
    const stored = (unit: HeadlessUnit, fpl: number, idx: number) => unit.props.memory.fplPage.flightplans[fpl].getLegs()[idx].wpt as unknown as
        { lat: number, lon: number, reference1Distance: number };

    /** FPL 2 through the given legs, the left page FPL 2, REF on the right */
    async function bootOnPlan(legs: Facility[], facilities: Facility[]): Promise<HeadlessUnit> {
        const unit = await bootUnit({facilities, position: {lat: 47.1, lon: 10.0}, storage: savedFlightplan(2, legs)});
        await settle(unit);
        await unit.panel.selectPage('L', 'FPL 2');
        await unit.panel.selectPage('R', 'REF');
        return unit;
    }

    // 5-21, 5-22: the reference waypoint lies where the route passes closest to the chosen waypoint, on the line that
    // meets the leg at a right angle, and REF notes the distance from the waypoint to it (figure 5-85). TXK is 0.3 degree
    // east of the meridian of the leg, so the foot is at latitude atan(tan(47.5) / cos(0.3)) on 10 E, a hair north of TXK
    it('puts the reference waypoint at the foot of the perpendicular and stores its distance (5-21, 5-22)', async () => {
        const unit = await bootOnRef('FPL 2');

        await enterReference(unit, 'TXK');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        const foot = {lat: footLat(47.5, 0.3), lon: 10.0};
        expect(fplIdents(unit, 2)).toEqual(['KAAA', 'TXKA', 'KBBB']); // precondition
        expect(stored(unit, 2, 1).lat).toBeCloseTo(foot.lat, 5);
        expect(stored(unit, 2, 1).lon).toBeCloseTo(10.0, 5);
        expect(stored(unit, 2, 1).reference1Distance).toBeCloseTo(distanceNm({lat: 47.5, lon: 10.3}, foot), 2);
    });

    // 5-21: with several legs, the reference waypoint goes to the leg that passes closest. KAAA (47.0, 10.0) to KBBB
    // (48.0, 10.0) and on to KCCC (48.0, 11.0): TXK (47.7, 10.3) has a perpendicular to both legs, 12.1 NM from the first
    // (0.3 degree of longitude at 47.7) and 18.0 NM from the second (0.3 degree of latitude), so the first leg wins
    it('puts the reference waypoint on the closest of two legs that both have a perpendicular (5-21)', async () => {
        const kaaa = airport('KAAA', 47.0, 10.0);
        const kbbb = airport('KBBB', 48.0, 10.0);
        const kccc = airport('KCCC', 48.0, 11.0);
        const txk = vor('TXK', 47.7, 10.3);
        const unit = await bootOnPlan([kaaa, kbbb, kccc], [kaaa, kbbb, kccc, txk]);

        await enterReference(unit, 'TXK');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        expect(fplIdents(unit, 2)).toEqual(['KAAA', 'TXKA', 'KBBB', 'KCCC']);
        expect(stored(unit, 2, 1).lat).toBeCloseTo(footLat(47.7, 0.3), 5);
        expect(stored(unit, 2, 1).lon).toBeCloseTo(10.0, 5);
    });

    // 5-21 note, figure 5-81, C-1: the perpendicular must meet the leg itself. SGW lies south of KAAA, so its
    // perpendicular meets only the extension of the leg behind the first waypoint
    function southWorld() {
        const kaaa = airport('KAAA', 47.0, 10.0);
        const kbbb = airport('KBBB', 48.0, 10.0);
        return {kaaa, kbbb, txk: vor('TXK', 47.5, 10.3), sgw: vor('SGW', 46.5, 10.3)};
    }

    // The setup sibling of the pin below: the same plan accepts a waypoint beside the leg
    it('accepts a waypoint beside the leg in the world with a waypoint south of it (5-21)', async () => {
        const {kaaa, kbbb, txk, sgw} = southWorld();
        const unit = await bootOnPlan([kaaa, kbbb], [kaaa, kbbb, txk, sgw]);

        await enterReference(unit, 'TXK');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        expect(fplIdents(unit, 2)).toEqual(['KAAA', 'TXKA', 'KBBB']);
    });

    it('refuses a waypoint whose perpendicular falls behind the first waypoint of the leg (5-21, C-1, #299)', async () => {
        const {kaaa, kbbb, txk, sgw} = southWorld();
        const unit = await bootOnPlan([kaaa, kbbb], [kaaa, kbbb, txk, sgw]);

        await enterReference(unit, 'SGW');

        expect(Screen.read().status().mode).toBe('INVALID REF');
        expect(fplIdents(unit, 2)).toEqual(['KAAA', 'KBBB']);
    });
});

describe('REF page, the ends of the leg (5-21)', () => {
    // 5-21, figure 5-81: the perpendicular has to meet the leg between its two waypoints. A VOR 0.3 degree east of the
    // leg KAAA (47.0 N) to KBBB (48.0 N) on 10 E, at a latitude just inside or just outside each end; the foot of its
    // perpendicular lies a hair north of its own latitude (about 0.001 degree), so 0.01 degree clear of an end is on
    // the side its name says
    async function referenceAt(lat: number): Promise<HeadlessUnit> {
        const kaaa = airport('KAAA', 47.0, 10.0);
        const kbbb = airport('KBBB', 48.0, 10.0);
        const edge = vor('EDG', lat, 10.3);
        const unit = await bootUnit({facilities: [kaaa, kbbb, edge], position: {lat: 47.1, lon: 10.0}, storage: savedFlightplan(2, [kaaa, kbbb])});
        await settle(unit);
        await unit.panel.selectPage('L', 'FPL 2');
        await unit.panel.selectPage('R', 'REF');
        await enterReference(unit, 'EDG');
        return unit;
    }

    it.each([
        ['just inside the first waypoint', 47.01],
        ['just inside the last waypoint', 47.99],
    ])('takes a waypoint whose perpendicular falls %s', async (_name, lat) => {
        const unit = await referenceAt(lat);

        expect(Screen.read().status().right).toBe('SUP');
        expect(Screen.read().rows('R')[0].trim()).toBe('EDGA');
    });

    it.each([
        ['just behind the first waypoint', 46.99],
        ['just beyond the last waypoint', 48.01],
    ])('refuses a waypoint whose perpendicular falls %s with INVALID REF', async (_name, lat) => {
        const unit = await referenceAt(lat);

        expect(Screen.read().status().mode).toBe('INVALID REF');
        expect(fplIdents(unit, 2)).toEqual(['KAAA', 'KBBB']);
    });
});

describe('REF page, the approach legs of FPL 0 (6-7)', () => {
    // 6-7: no reference waypoint goes on a leg between two waypoints of an approach. TXK (47.5 N, 10.3 E) has a
    // perpendicular to the leg from IAFDD (47.0 N) to FAFDD (48.0 N) on 10 E, but that leg is not eligible. The eligible
    // legs are the leg from KAAA to IAFDD and the leg from MAPDD to KDDD; the perpendicular to TXK falls beyond the end
    // of the first and behind the start of the second (5-21), so no leg is left and REF gives INVALID REF
    it('offers no reference waypoint between two approach waypoints (6-7, #377)', async () => {
        const kaaa = airport('KAAA', 46.0, 10.0);
        const iafdd = intersection('IAFDD', 47.0, 10.0);
        const fafdd = intersection('FAFDD', 48.0, 10.0);
        const mapdd = intersection('MAPDD', 48.2, 10.0);
        const txk = vor('TXK', 47.5, 10.3);
        const kddd = withProcedures(airport('KDDD', 48.3, 10.0), {
            approaches: [approach({
                type: ApproachType.APPROACH_TYPE_RNAV, runway: '36',
                transitions: [{name: 'IAFDD', legs: [Leg.IF(iafdd, FixTypeFlags.IAF)]}],
                final: [Leg.IF(iafdd), Leg.TF(fafdd, FixTypeFlags.FAF), Leg.TF(mapdd, FixTypeFlags.MAP)],
            })],
        });
        const unit = await bootUnit({
            facilities: [kaaa, kddd, iafdd, fafdd, mapdd, txk], position: {lat: 46.1, lon: 10.0},
            storage: savedFlightplan(0, [kaaa, kddd]), panelXml: panelXml(APR_ARM_SWITCH),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8', {ident: 'KDDD'});
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.selectPage('R', 'REF');
        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'IAFDD', 'FAFDD', 'MAPDD', 'KDDD']); // Precondition

        await enterReference(unit, 'TXK');

        expect(Screen.read().status().mode).toBe('INVALID REF');
        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'IAFDD', 'FAFDD', 'MAPDD', 'KDDD']);
        expect(userWaypoints(unit, FacilityType.USR).map(f => f.icaoStruct.ident)).not.toContain('TXKA');
    });
});

describe('REF page, the legs beside an approach of FPL 0 (characterization)', () => {
    // The leg from KAAA to IAFDD has an approach waypoint at one end only, so it is not a leg between two approach waypoints
    // and stays eligible (#377). TXN (46.5 N, 10.3 E) has its perpendicular on that leg, and no other eligible leg reaches it
    it('characterization: offers a reference waypoint on the leg into the IAF and inserts it as an en-route waypoint after the approval (#377)', async () => {
        const unit = await bootOnApproachRef(46.5);

        await enterReference(unit, 'TXN');

        expect(Screen.read().status().right).toBe('SUP'); // offered: the reference waypoint waits for its approval
        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'IAFDD', 'FAFDD', 'MAPDD', 'KDDD']);

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        expect(Screen.read().status().mode).not.toBe('INVALID ADD');
        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'TXNA', 'IAFDD', 'FAFDD', 'MAPDD', 'KDDD']);
        expect(unit.props.memory.fplPage.flightplans[0].getLegs()[1].type).toBe(KLNLegType.USER);
    });

    // The same world, the perpendicular on the leg from MAPDD to KDDD: an approach waypoint at one end only, too (#377).
    // The reference waypoint lands in front of the airport, which is not an approach waypoint, after the approval
    it('characterization: inserts a reference waypoint on the leg from the approach to the airport after the approval (#377)', async () => {
        const unit = await bootOnApproachRef(48.25);

        await enterReference(unit, 'TXN');
        expect(Screen.read().status().right).toBe('SUP'); // Precondition: offered
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'IAFDD', 'FAFDD', 'MAPDD', 'TXNA', 'KDDD']);
    });

    /** FPL 0 KAAA, KDDD with the RNAV 36 approach loaded, REF on the right, and TXN at `txnLat` on 10.3 E */
    async function bootOnApproachRef(txnLat: number): Promise<HeadlessUnit> {
        const kaaa = airport('KAAA', 46.0, 10.0);
        const iafdd = intersection('IAFDD', 47.0, 10.0);
        const fafdd = intersection('FAFDD', 48.0, 10.0);
        const mapdd = intersection('MAPDD', 48.2, 10.0);
        const txn = vor('TXN', txnLat, 10.3);
        const kddd = withProcedures(airport('KDDD', 48.3, 10.0), {
            approaches: [approach({
                type: ApproachType.APPROACH_TYPE_RNAV, runway: '36',
                transitions: [{name: 'IAFDD', legs: [Leg.IF(iafdd, FixTypeFlags.IAF)]}],
                final: [Leg.IF(iafdd), Leg.TF(fafdd, FixTypeFlags.FAF), Leg.TF(mapdd, FixTypeFlags.MAP)],
            })],
        });
        const unit = await bootUnit({
            facilities: [kaaa, kddd, iafdd, fafdd, mapdd, txn], position: {lat: 46.1, lon: 10.0},
            storage: savedFlightplan(0, [kaaa, kddd]), panelXml: panelXml(APR_ARM_SWITCH),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 8', {ident: 'KDDD'});
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.selectPage('R', 'REF');
        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'IAFDD', 'FAFDD', 'MAPDD', 'KDDD']); // Precondition
        return unit;
    }
});

describe('REF page, the legs into a STAR waypoint of FPL 0 (characterization)', () => {
    // The reference waypoint goes in front of the STAR waypoint at the end of its leg and is a STAR leg itself, the copy
    // of the row it goes in front of (#377). The leg from SAAAA to SBBBB runs along 10 E; TXS (47.5 N, 10.3 E) has its
    // perpendicular on it, and no other leg of the plan reaches it
    it('characterization: inserts a STAR leg for a reference waypoint on the leg between two STAR waypoints (#377)', async () => {
        const unit = await bootOnStarRef(47.5);

        await enterReference(unit, 'TXS');
        expect(Screen.read().status().right).toBe('SUP'); // Precondition: offered
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        const legs = unit.props.memory.fplPage.flightplans[0].getLegs();
        expect(legs.map(l => [l.wpt.icaoStruct.ident, l.type])).toEqual([
            ['KAAA', KLNLegType.USER], ['SAAAA', KLNLegType.STAR], ['TXSA', KLNLegType.STAR],
            ['SBBBB', KLNLegType.STAR], ['KDDD', KLNLegType.USER],
        ]);
    });

    // The same for the leg from the en-route waypoint into the first STAR waypoint: the row in front of the STAR waypoint
    // is a STAR leg, so the reference waypoint is one, too
    it('characterization: inserts a STAR leg for a reference waypoint on the leg from an en-route waypoint into the STAR (#377)', async () => {
        const unit = await bootOnStarRef(46.5);

        await enterReference(unit, 'TXS');
        expect(Screen.read().status().right).toBe('SUP'); // Precondition: offered
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        const legs = unit.props.memory.fplPage.flightplans[0].getLegs();
        expect(legs.map(l => [l.wpt.icaoStruct.ident, l.type])).toEqual([
            ['KAAA', KLNLegType.USER], ['TXSA', KLNLegType.STAR], ['SAAAA', KLNLegType.STAR],
            ['SBBBB', KLNLegType.STAR], ['KDDD', KLNLegType.USER],
        ]);
    });

    /** FPL 0 KAAA, KDDD with the STAR into KDDD (SAAAA, SBBBB) loaded, REF on the right, and TXS at `txsLat` on 10.3 E */
    async function bootOnStarRef(txsLat: number): Promise<HeadlessUnit> {
        const kaaa = airport('KAAA', 46.0, 10.0);
        const saaaa = intersection('SAAAA', 47.0, 10.0);
        const sbbbb = intersection('SBBBB', 48.0, 10.0);
        const txs = vor('TXS', txsLat, 10.3);
        const kddd = withProcedures(airport('KDDD', 48.3, 10.0), {
            arrivals: [star('ARR1', {common: [Leg.TF(saaaa), Leg.TF(sbbbb)]})],
        });
        const unit = await bootUnit({
            facilities: [kaaa, kddd, saaaa, sbbbb, txs], position: {lat: 46.1, lon: 10.0},
            storage: savedFlightplan(0, [kaaa, kddd]),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 7', {ident: 'KDDD'});
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.selectPage('R', 'REF');
        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'SAAAA', 'SBBBB', 'KDDD']); // Precondition
        return unit;
    }
});

describe('REF page, the legs of a STAR DME arc in FPL 0 (#511)', () => {
    // Nothing goes between the two fixes of an arc (the KLN 89 trainer, 2026-12-15), so the reference waypoint
    // never goes between them, as it never goes between two approach waypoints (#377). TXR lies inside the arc beside the
    // chord from the entry D225J to the end fix ARCEN; the next leg its perpendicular meets is FAFAA to KPRC
    it('puts no reference waypoint between the arc entry and its end fix (#511)', async () => {
        const w = arcStarWorld();
        const txr = vor('TXR', pointFrom(w.abc, 202.5, 8.5).lat, pointFrom(w.abc, 202.5, 8.5).lon);
        const unit = await bootUnit({
            facilities: [...w.facilities, txr], position: w.at(225, 10), storage: savedFlightplan(0, [w.kprc]),
        });
        await settle(unit);
        await unit.panel.loadProcedure('APT 7');
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.selectPage('R', 'REF');
        expect(fplIdents(unit, 0)).toEqual(['D225J', 'ARCEN', 'FAFAA', 'KPRC']); // Precondition

        await enterReference(unit, 'TXR');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        expect(fplIdents(unit, 0)).toEqual(['D225J', 'ARCEN', 'FAFAA', 'TXRA', 'KPRC']);
    });
});

describe('REF page (characterization)', () => {
    // The right cursor on the empty field with the first characters of an ident typed, a flight plan page on the left
    it('shows the field of the reference waypoint with the cursor on and an ident being typed', async () => {
        const unit = await bootOnRef('FPL 2');
        await unit.panel.cursor('R');
        await unit.panel.type('R', 'TX');

        const screen = Screen.read();
        expect({rows: screen.rows('R'), mask: screen.maskRows('R'), status: screen.status().right}).toMatchInlineSnapshot(`
          {
            "mask": [
              "...........",
              "...........",
              "...........",
              "......IIIII",
              "...........",
              "...........",
            ],
            "rows": [
              "           ",
              "           ",
              "ENTER REF  ",
              "WPT:  TXK  ",
              "           ",
              "           ",
            ],
            "status": "CRSR",
          }
        `);
    });

    // MSG ends the approval of an ident entered (#694), not that of a reference waypoint, which the unit computed
    it('keeps the approval of the reference waypoint under the MSG page, and ENT still inserts it (#694)', async () => {
        const unit = await bootOnRef('FPL 0');
        await enterReference(unit, 'TXK');
        const before = Screen.read().rows('R');
        const legs = unit.props.memory.fplPage.flightplans[0].getLegs().length;
        await unit.panel.msg();
        const mainPage = unit.props.pageManager.getCurrentPage() as MainPage;
        for (let presses = 0; mainPage.isMessagePageShown(); presses++) {
            expect(presses).toBeLessThan(5);
            await unit.panel.msg();
        }
        expect(mainPage.isWaypointConfirmationShown()).toBe(true);
        expect(Screen.read().rows('R')).toEqual(before);
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);
        expect(mainPage.isWaypointConfirmationShown()).toBe(false);
        expect(unit.props.memory.fplPage.flightplans[0].getLegs().length).toBe(legs + 1);
        expect(unit.errors).toEqual([]);
    });

    // The left cursor goes off after the approval on FPL 0 as on a numbered plan (figure 5-86 shows that case); #291
    it('turns the left cursor off after the approval on FPL 0 (characterization, #291)', async () => {
        const unit = await bootOnRef('FPL 0');
        await enterReference(unit, 'TXK');

        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'TXKA', 'KBBB']);
        expect(Screen.read().status().left).toBe('FPL 0');
    });

    // A left inner click while the reference waypoint waits for its approval is the re-entry of 3-28: the page of the
    // waypoint goes and the row is an ordinary entry being typed, which the click starts with an A (#311). CLR then
    // clears it as on any entry (#310) and must not be taken for a rejection of the reference waypoint (#291)
    it('clears the row like any entry with CLR after a left inner click on the waiting reference waypoint (characterization, #291)', async () => {
        const unit = await bootOnRef('FPL 0');
        await enterReference(unit, 'TXK');
        expect(Screen.read().status().right).toBe('SUP'); // precondition: the page of TXKA waits for approval

        await unit.panel.inner('L', 1);
        await vi.advanceTimersByTimeAsync(500);
        expect(Screen.read().status().right).toBe('CRSR'); // precondition: the page of TXKA is gone
        expect(Screen.read().rows('L')[2]).toBe('  2:A      '); // precondition: the entry started with the click's A

        await unit.panel.clr();
        await vi.advanceTimersByTimeAsync(500);

        expect(Screen.read().rows('L').slice(1, 4)).toEqual(['  1:KAAA   ', '  2:       ', '  3:KBBB   ']); // no DEL question
        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'KBBB']);

        await unit.panel.ent(); // adds nothing, as after CLR on any entry (#310)
        await vi.advanceTimersByTimeAsync(500);

        expect(unit.errors).toEqual([]);
        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'KBBB']);
    });

    // After the re-entry of 3-28 on the waiting reference waypoint the insert is an ordinary one: the retyped waypoint
    // goes into the plan and the left cursor stays on, as after any typed insert (#291)
    it('keeps the left cursor on after a typed insert that replaced the waiting reference waypoint (characterization, #291)', async () => {
        const unit = await bootOnRef('FPL 0');
        await enterReference(unit, 'TXK');
        await unit.panel.inner('L', 1); // the re-entry of 3-28
        await unit.panel.enterIdent('L', 'TXKA');
        await unit.panel.ent();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        expect(unit.errors).toEqual([]);
        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'TXKA', 'KBBB']);
        expect(Screen.read().status().left).toBe('CRSR');
    });

    // CLR while the reference waypoint waits for its approval rejects it. It must not ask DEL for the waiting row,
    // whose ENT would delete the waypoint at that position of the plan (#291)
    it.each(['FPL 0', 'FPL 2'] as const)('rejects the reference waypoint with CLR on %s (characterization, #291)', async fpl => {
        const unit = await bootOnRef(fpl);
        await enterReference(unit, 'TXK');
        expect(Screen.read().status().right).toBe('SUP'); // precondition: the page of TXKA waits for approval

        await unit.panel.clr();
        await unit.panel.ent(); // the ENT that would answer a DEL question
        await vi.advanceTimersByTimeAsync(500);

        expect(fplIdents(unit, fpl === 'FPL 0' ? 0 : 2)).toEqual(['KAAA', 'KBBB']);
        expect(Screen.read().status().left).toBe(fpl);
    });
});

// #507: a reference waypoint added to a full plan. FPL 0 asks before it deletes the first waypoint, as every other
// addition does since #380 (the question is a characterization: no 90B source shows it on REF); a full numbered plan
// refuses it (4-4, C-1). The plan: 28 fillers south of the REF world,
// then KAAA and KBBB, 30 waypoints. The aircraft is on the leg KAAA to KBBB, so the fillers may go
describe('REF page, a full flight plan (#507)', () => {
    const FILLERS = Array.from({length: 28}, (_, i) =>
        intersection(`FL${String(i).padStart(2, '0')}`, 45.0 + i * 0.05, 10.0));
    const FULL = [...FILLERS.map(f => f.icaoStruct.ident), 'KAAA', 'KBBB'];
    const leftRows = () => Screen.read().half('L').split('\n').map(r => r.trimEnd());

    async function bootFull(fpl: 'FPL 0' | 'FPL 2'): Promise<HeadlessUnit> {
        const {kaaa, kbbb, txk} = refWorld();
        const unit = await bootUnit({
            facilities: [...FILLERS, kaaa, kbbb, txk], position: {lat: 47.1, lon: 10.0},
            storage: savedFlightplan(fpl === 'FPL 0' ? 0 : 2, [...FILLERS, kaaa, kbbb]),
        });
        await settle(unit);
        await unit.panel.selectPage('L', fpl);
        await unit.panel.selectPage('R', 'REF');
        return unit;
    }

    it('asks before it deletes the first waypoint of a full FPL 0 (characterization, #380, #507)', async () => {
        const unit = await bootFull('FPL 0');

        await enterReference(unit, 'TXK');

        expect(leftRows()).toEqual(['DELETING', 'WPT   1', 'TO MAKE', 'ROOM IN', 'FLIGHTPLAN-', 'CONTINUE?']);
        expect((unit.props.pageManager.getCurrentPage() as MainPage).getLeftPage()).toBeInstanceOf(RefMakeRoomPage);
        expect(fplIdents(unit, 0)).toEqual(FULL);
        expect(userWaypoints(unit).map(f => f.icaoStruct.ident)).not.toContain('TXKA'); // nothing made yet
    });

    it('deletes the first waypoint on ENT and inserts the reference waypoint after the approval (characterization, #380, #507)', async () => {
        const unit = await bootFull('FPL 0');
        await enterReference(unit, 'TXK');

        await unit.panel.ent(); // CONTINUE?
        await vi.advanceTimersByTimeAsync(500);

        expect(fplIdents(unit, 0)).toEqual(FULL.slice(1)); // deleted, not yet inserted
        expect(Screen.read().status().right).toBe('SUP');
        expect(Screen.read().rows('R').slice(0, 2).map(r => r.trim())).toEqual(['TXKA', 'REF:  TXK']);

        await unit.panel.ent(); // the approval
        await vi.advanceTimersByTimeAsync(500);

        expect(unit.errors).toEqual([]);
        expect(fplIdents(unit, 0)).toEqual([...FULL.slice(1, 29), 'TXKA', 'KBBB']);
        expect(Screen.read().status().left).toBe('FPL 0');
    });

    it('names and deletes the first en-route waypoint behind a SID (#740)', async () => {
        const unit = await bootFull('FPL 0');
        const fpl0 = unit.props.memory.fplPage.flightplans[0];
        ['SD01', 'SD02'].forEach((ident, i) => fpl0.insertLeg(i, {wpt: intersection(ident, 44.8 + 0.05 * i, 10), type: KLNLegType.SID}));
        await vi.advanceTimersByTimeAsync(1000);

        await enterReference(unit, 'TXK');
        expect(leftRows()[1]).toBe('WPT   3');
        await unit.panel.ent(); // CONTINUE?
        await vi.advanceTimersByTimeAsync(500);

        expect(unit.errors).toEqual([]);
        expect(fplIdents(unit, 0)).toEqual(['SD01', 'SD02', ...FULL.slice(1)]);
        expect(Screen.read().status().right).toBe('SUP');
    });

    /**
     * FL00 is the waypoint that goes, and the reference waypoint of TXK lies on the leg into it: SD02 to FL00 passes closer to
     * TXK than KAAA to KBBB. The question is shown
     */
    async function askedInFrontOfFl00() {
        const unit = await bootFull('FPL 0');
        const fpl0 = unit.props.memory.fplPage.flightplans[0];
        ['SD01', 'SD02'].forEach((ident, i) => fpl0.insertLeg(i, {wpt: intersection(ident, 48.1 - 0.1 * i, 10.4), type: KLNLegType.SID}));
        unit.props.memory.navPage.activeWaypoint.directToFlightplanIndex(fpl0.getLegs()[30].wpt, 31);
        await vi.advanceTimersByTimeAsync(1000);
        await enterReference(unit, 'TXK');
        expect(leftRows()[1]).toBe('WPT   3');
        return {unit, fpl0};
    }

    it('puts the reference waypoint on the shorter leg when the waypoint behind it goes (#507, #740)', async () => {
        const {unit, fpl0} = await askedInFrontOfFl00();
        await unit.panel.ent(); // CONTINUE?
        await vi.advanceTimersByTimeAsync(500);
        await unit.panel.ent(); // the approval
        await vi.advanceTimersByTimeAsync(500);

        expect(unit.errors).toEqual([]);
        expect(fplIdents(unit, 0)).toEqual(['SD01', 'SD02', 'TXKA', ...FULL.slice(1)]);
        expect(fpl0.getLegs()[2].type).toBe(KLNLegType.USER);
    });

    it('leaves FPL 0 as it is on CLR (characterization, #380, #507)', async () => {
        const unit = await bootFull('FPL 0');
        await enterReference(unit, 'TXK');

        await unit.panel.clr();
        await unit.panel.ent(); // the ENT that would have continued
        await vi.advanceTimersByTimeAsync(500);

        expect(unit.errors).toEqual([]);
        expect(fplIdents(unit, 0)).toEqual(FULL);
        expect(userWaypoints(unit).map(f => f.icaoStruct.ident)).not.toContain('TXKA');
        expect(Screen.read().status().left).toBe('FPL 0'); // the left cursor stays off, as it was before the REF ENT
    });

    it('refuses the reference waypoint in a full numbered plan with FPL FULL (4-4, C-1, #507)', async () => {
        const unit = await bootFull('FPL 2');
        const seen = collectStatusMessages(unit);

        await enterReference(unit, 'TXK');
        await unit.panel.ent(); // an approval, if one were shown
        await vi.advanceTimersByTimeAsync(500);

        expect(unit.errors).toEqual([]);
        expect(seen).toContain('FPL FULL');
        expect(fplIdents(unit, 2)).toEqual(FULL);
    });

    // The leg type decides whether room is needed (#221): in front of the first approach waypoint the reference waypoint
    // is en-route (#377) and needs a place among the 30; a STAR leg counts only against the 45 legs. The procedures lie
    // north of KAAA (47.0 N), the reference VOR beside their first leg
    it('asks in front of the first approach waypoint, where the reference waypoint is en-route (characterization, #377, #380, #507)', async () => {
        const iafdd = intersection('IAFDD', 48.0, 10.0);
        const fafdd = intersection('FAFDD', 49.0, 10.0);
        const mapdd = intersection('MAPDD', 49.2, 10.0);
        const kddd = withProcedures(airport('KDDD', 49.3, 10.0), {
            approaches: [approach({
                type: ApproachType.APPROACH_TYPE_RNAV, runway: '36',
                transitions: [{name: 'IAFDD', legs: [Leg.IF(iafdd, FixTypeFlags.IAF)]}],
                final: [Leg.IF(iafdd), Leg.TF(fafdd, FixTypeFlags.FAF), Leg.TF(mapdd, FixTypeFlags.MAP)],
            })],
        });
        const unit = await bootFullWith([kddd, iafdd, fafdd, mapdd, vor('TXN', 47.5, 10.3)], kddd,
            u => u.panel.loadProcedure('APT 8', {ident: 'KDDD'}), {panelXml: panelXml(APR_ARM_SWITCH)});
        const before = [...FILLERS.map(f => f.icaoStruct.ident), 'KAAA', 'IAFDD', 'FAFDD', 'MAPDD', 'KDDD'];
        expect(fplIdents(unit, 0)).toEqual(before); // Precondition: 30 en-route waypoints

        await enterReference(unit, 'TXN');
        expect(leftRows()[5]).toBe('CONTINUE?');
        expect(fplIdents(unit, 0)).toEqual(before);
        await unit.panel.ent(); // CONTINUE?
        await vi.advanceTimersByTimeAsync(500);
        await unit.panel.ent(); // the approval
        await vi.advanceTimersByTimeAsync(500);

        expect(unit.errors).toEqual([]);
        const legs = unit.props.memory.fplPage.flightplans[0].getLegs();
        expect(legs.slice(-6).map(l => [l.wpt.icaoStruct.ident, l.type])).toEqual([
            ['KAAA', KLNLegType.USER], ['TXNA', KLNLegType.USER], ['IAFDD', KLNLegType.APP],
            ['FAFDD', KLNLegType.APP], ['MAPDD', KLNLegType.APP], ['KDDD', KLNLegType.USER],
        ]);
        expect(legs[0].wpt.icaoStruct.ident).toBe('FL01');
    });

    it('does not ask for a STAR leg, which needs no en-route room (characterization, #221, #377, #507)', async () => {
        const saaaa = intersection('SAAAA', 48.0, 10.0);
        const sbbbb = intersection('SBBBB', 49.0, 10.0);
        const kddd = withProcedures(airport('KDDD', 49.3, 10.0), {
            arrivals: [star('ARR1', {common: [Leg.TF(saaaa), Leg.TF(sbbbb)]})],
        });
        const unit = await bootFullWith([kddd, saaaa, sbbbb, vor('TXS', 48.5, 10.3)], kddd,
            u => u.panel.loadProcedure('APT 7', {ident: 'KDDD'}));
        const before = [...FILLERS.map(f => f.icaoStruct.ident), 'KAAA', 'SAAAA', 'SBBBB', 'KDDD'];
        expect(fplIdents(unit, 0)).toEqual(before); // Precondition

        await enterReference(unit, 'TXS');
        expect(Screen.read().status().right).toBe('SUP'); // no question: the approval shows at once
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);

        expect(unit.errors).toEqual([]);
        const legs = unit.props.memory.fplPage.flightplans[0].getLegs();
        expect(legs[0].wpt.icaoStruct.ident).toBe('FL00'); // nothing deleted
        expect(legs.slice(-4).map(l => [l.wpt.icaoStruct.ident, l.type])).toEqual([
            ['SAAAA', KLNLegType.STAR], ['TXSA', KLNLegType.STAR], ['SBBBB', KLNLegType.STAR], ['KDDD', KLNLegType.USER],
        ]);
    });

    /** The fillers, KAAA and `dest` in FPL 0, `load` run, then FPL 0 on the left and REF on the right */
    async function bootFullWith(extra: Facility[], dest: Facility, load: (unit: HeadlessUnit) => Promise<unknown>,
                                opts: { panelXml?: string } = {}): Promise<HeadlessUnit> {
        const {kaaa} = refWorld();
        const unit = await bootUnit({
            facilities: [...FILLERS, kaaa, ...extra], position: {lat: 46.9, lon: 10.0},
            storage: savedFlightplan(0, [...FILLERS, kaaa, dest]), ...opts,
        });
        await settle(unit);
        await load(unit);
        await unit.panel.selectPage('L', 'FPL 0');
        await unit.panel.selectPage('R', 'REF');
        return unit;
    }
});

describe('REF page, the look-ups around the approval', () => {
    // What the page has drawn in its field, also while DISPLAY DESIRED FPL stands in front of it
    const drawnEntry = () => /WPT:([^]*?)DISPLAY/.exec(document.querySelector('.right-page')!.textContent!)![1].replace(/\s/g, '');

    // ENT approves TXK, and the name of the reference waypoint is searched while the key comes
    it.each([['ALT', EVT_ALT], ['D->', EVT_DCT]])('%s right after the ENT that approves the waypoint ends the entry, and it can be made again (#755)', async (_, key) => {
        const unit = await bootOnRef('FPL 0');
        await unit.panel.cursor('R');
        await unit.panel.type('R', 'TXK');
        await unit.panel.ent();
        expect((unit.props.pageManager.getCurrentPage() as MainPage).isWaypointConfirmationShown()).toBe(true); // Precondition
        unit.send(EVT_ENT);
        unit.send(key);
        await vi.advanceTimersByTimeAsync(1000);
        expect([...unit.errors, ...unit.takeRejections()]).toEqual([]);
        if (key === EVT_ALT) {
            await unit.panel.alt();
        } else {
            await unit.panel.clr();
            await unit.panel.clr();
        }
        expect((unit.props.pageManager.getCurrentPage() as MainPage).isWaypointConfirmationShown()).toBe(false);
        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'KBBB']);
        expect(userWaypoints(unit)).toEqual([]);
        expect(drawnEntry()).toBe('');
        if (Screen.read().status().right !== 'CRSR') {
            await unit.panel.cursor('R');
        }
        await unit.panel.type('R', 'TXK');
        await unit.panel.ent();
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);
        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'TXKA', 'KBBB']);
        expect(unit.errors).toEqual([]);
    });

    it('makes no reference waypoint when the left knob left the plan before the ENT that approves the waypoint (#755)', async () => {
        const unit = await bootOnRef('FPL 0');
        await unit.panel.cursor('R');
        await unit.panel.type('R', 'TXK');
        await unit.panel.ent();
        await unit.panel.outer('L', 1);
        const main = unit.props.pageManager.getCurrentPage() as MainPage;
        expect(main.isWaypointConfirmationShown()).toBe(true); // Precondition
        expect(main.getLeftPage().name).toBe('NAV 2');
        unit.send(EVT_ENT);
        await vi.advanceTimersByTimeAsync(1000);
        expect([...unit.errors, ...unit.takeRejections()]).toEqual([]);
        expect(main.getRightPage().name).toBe('REF  ');
        expect(drawnEntry()).toBe('');
        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'KBBB']);
        expect(userWaypoints(unit)).toEqual([]);
    });

    // 5-21: the entry belongs to the plan that showed. The left inner knob shows FPL 1, a page of the same class
    it('ends the entry when the left inner knob shows another plan right after the ENT that approves the waypoint (#755)', async () => {
        const unit = await bootOnRef('FPL 0');
        await unit.panel.cursor('R');
        await unit.panel.type('R', 'TXK');
        await unit.panel.ent();
        unit.send(EVT_ENT);
        unit.send(EVT_L_INNER_RIGHT);
        await vi.advanceTimersByTimeAsync(1000);
        const main = unit.props.pageManager.getCurrentPage() as MainPage;
        expect(main.getLeftPage().name).toBe('FPL 1');
        expect(main.isWaypointConfirmationShown()).toBe(false);
        expect(drawnEntry()).toBe('');
        expect(userWaypoints(unit)).toEqual([]);
        expect([...unit.errors, ...unit.takeRejections()]).toEqual([]);
    });

    it('ends the entry when the right knobs leave the page right after the ENT that approves the waypoint (#755)', async () => {
        const unit = await bootOnRef('FPL 0');
        await unit.panel.cursor('R');
        await unit.panel.type('R', 'TXK');
        await unit.panel.ent();
        unit.send(EVT_ENT);
        unit.send(EVT_R_CURSOR);
        unit.send(EVT_R_OUTER_RIGHT);
        const main = unit.props.pageManager.getCurrentPage() as MainPage;
        const other = main.getRightPage();
        expect(other.name).not.toBe('REF  '); // Precondition
        await vi.advanceTimersByTimeAsync(1000);
        expect(main.getRightPage()).toBe(other);
        expect(main.isWaypointConfirmationShown()).toBe(false);
        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'KBBB']);
        expect(userWaypoints(unit)).toEqual([]);
        expect([...unit.errors, ...unit.takeRejections()]).toEqual([]);
    });

    it('does no harm when the unit is switched off right after the ENT that approves the waypoint (#755)', async () => {
        const unit = await bootOnRef('FPL 0');
        await unit.panel.cursor('R');
        await unit.panel.type('R', 'TXK');
        await unit.panel.ent();
        unit.send(EVT_ENT);
        await unit.panel.powerOff();
        await vi.advanceTimersByTimeAsync(1000);
        expect([...unit.errors, ...unit.takeRejections()]).toEqual([]);
        expect(userWaypoints(unit)).toEqual([]);
    });

    it('MSG right after that ENT: the reference waypoint waits for its approval after the messages (#755)', async () => {
        const unit = await bootOnRef('FPL 0');
        await unit.panel.cursor('R');
        await unit.panel.type('R', 'TXK');
        await unit.panel.ent();
        unit.send(EVT_ENT);
        unit.send(EVT_MSG);
        await vi.advanceTimersByTimeAsync(1000);
        const main = unit.props.pageManager.getCurrentPage() as MainPage;
        for (let presses = 0; main.isMessagePageShown(); presses++) {
            expect(presses).toBeLessThan(5);
            await unit.panel.msg();
        }
        expect(main.isWaypointConfirmationShown()).toBe(true);
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(500);
        expect(fplIdents(unit, 0)).toEqual(['KAAA', 'TXKA', 'KBBB']);
        expect(unit.errors).toEqual([]);
    });

    // 5-21 does not describe it. The list stands where the field is, as for the REF field of INT and SUP (3-14)
    it.each([['first', 0, 47.5], ['second', 1, 47.6]])('takes the %s of two waypoints with the same ident (#756)', async (_, clicks, lat) => {
        const unit = await bootOnRef('FPL 0', [vor('TWO', 47.5, 10.3), ndb('TWO', 47.6, 10.3)]);
        const main = unit.props.pageManager.getCurrentPage() as MainPage;
        await unit.panel.cursor('R');
        await unit.panel.type('R', 'TWO');
        await unit.panel.ent();
        expect(main.getRightPage()).toBeInstanceOf(DuplicateWaypointPage);
        expect(main.getLeftPage().name).toBe('FPL 0');
        await unit.panel.outer('R', clicks);
        await unit.panel.ent(); // the waypoint page
        expect(main.isWaypointConfirmationShown()).toBe(true);
        await unit.panel.ent(); // the reference waypoint
        await vi.advanceTimersByTimeAsync(500);
        await unit.panel.ent(); // into the plan
        await vi.advanceTimersByTimeAsync(1000);
        const legs = unit.props.memory.fplPage.flightplans[0].getLegs();
        expect(legs.map(leg => leg.wpt.icaoStruct.ident)).toEqual(['KAAA', 'TWOA', 'KBBB']);
        expect(legs[1].wpt.lat).toBeCloseTo(lat, 2); // the point of the leg beside the waypoint chosen
        expect(unit.errors).toEqual([]);
    });
});
