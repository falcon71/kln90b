import {describe, expect, it, vi} from 'vitest';
import {Facility, FacilityType, ICAO, VorClass, VorType} from '@microsoft/msfs-sdk';
import {bootUnit, HeadlessUnit} from '../../../harness/boot';
import {intersection, vor} from '@klncore/testing/navdata/builders';
import {Screen} from '../../../harness/render/screen';
import {savedFlightplan, savedUserWaypoints} from '../../../harness/storage';
import {userWaypoints} from '../../../harness/readers';
import {distanceNm, pointFrom} from '@klncore/testing/flight/geo';
import {KLNFacilityRepository} from '@klncore/data/navdata/KLNFacilityRepository';
import {MAX_USER_WAYPOINTS} from '../../../../src/settings/KLN90BUserWaypoints';

describe('INT page', () => {
    // 3-14 to 3-15: a reference waypoint is confirmed on its waypoint page, and the second ENT accepts it
    it('takes a REF waypoint through the confirmation page (#72)', async () => {
        const unit = await bootUnit({
            facilities: [intersection('INTA', 47.1, 8.0), vor('ABC', 47.2, 8.0), vor('XYZ', 48.5, 8.0)],
            position: {lat: 47.0, lon: 8.0},
        });
        await unit.panel.selectPage('R', 'INT  ');
        await vi.advanceTimersByTimeAsync(9000); // the REF calculation takes 8 s (REF_CALCULATION_TIME)
        await unit.panel.cursor('R');
        await unit.panel.cursorTo('R', 'ABC'); // the REF field, which shows the nearest VOR
        await unit.panel.enterIdent('R', 'XYZ');

        await unit.panel.ent();

        // The confirmation page offers ENT (the "ent" message of the status line) and shows the VOR page of XYZ
        expect(Screen.read().status().right).toBe('VOR');
        expect(Screen.read().status().mode).toBe('enr-leg ent');

        await unit.panel.ent();

        const screen = Screen.read();
        expect(unit.errors).toEqual([]);
        expect(screen.status().right).toBe('CRSR');
        expect(screen.rows('R')[1]).toBe('REF:  XYZ  ');
    });
});

/** The INT page of INTA (47.1 N 8.0 E) once its REF calculation has run (REF_CALCULATION_TIME is 8 s); returns the REF row */
async function refRow(unit: HeadlessUnit): Promise<string> {
    const rows = await unit.panel.show('R', 'INT  ', {waitMs: 9000});
    expect(rows[0]).toBe(' INTA      '); // precondition
    return rows[1];
}

/** INTA at 47.1 N 8.0 E, the intersection of the reference VOR tests */
const inta = () => intersection('INTA', 47.1, 8.0);

// 3-50: the INT page gives the position of the intersection as radial and distance from the closest VOR (NearestUtils
// .getNearestVor). Only NAV 2 is said to leave terminal VORs out (3-8, 3-32).
describe('INT page reference VOR (3-50)', () => {
    const far = () => vor('FAR', 47.3, 8.0); // 12 NM from INTA, high altitude

    it('takes the closest VOR', async () => {
        const unit = await bootUnit({facilities: [inta(), far(), vor('NER', 47.15, 8.0)], position: {lat: 47.0, lon: 8.0}});

        expect(await refRow(unit)).toBe('REF:  NER  ');
    });

    it('takes a closer terminal VOR', async () => {
        const unit = await bootUnit({facilities: [inta(), far(), vor('TRM', 47.15, 8.0, {vorClass: VorClass.Terminal})], position: {lat: 47.0, lon: 8.0}});

        expect(await refRow(unit)).toBe('REF:  TRM  ');
    });

    // A user VOR in the repository has the class and type the user waypoint loaders give it (Unknown, Unknown).
    // IntPage.tsx:221 computes the REF itself because the database field "does not respect user VORs".
    it('takes a closer user VOR (#206)', async () => {
        const unit = await bootUnit({facilities: [inta(), far()], position: {lat: 47.0, lon: 8.0}});
        KLNFacilityRepository.getRepository(unit.props.bus, MAX_USER_WAYPOINTS).add(vor('QQV', 47.12, 8.0, {region: 'XX', vorClass: VorClass.Unknown, type: VorType.Unknown}));

        expect(await refRow(unit)).toBe('REF:  QQV  ');
    });

    // 3-50: the closest VOR. A user VOR added after the database VOR was found takes part, but the nearer one is the
    // reference, not the one the nearest search reported last. NER is 3 NM and QQV 9 NM from INTA. Between the two REF
    // calculations the page changes, so that the second one runs again.
    it('takes a nearer database VOR over a user VOR added later (#206)', async () => {
        const unit = await bootUnit({facilities: [inta(), vor('NER', 47.15, 8.0)], position: {lat: 47.0, lon: 8.0}});
        expect(await refRow(unit)).toBe('REF:  NER  '); // precondition: the database VOR is found first
        KLNFacilityRepository.getRepository(unit.props.bus, MAX_USER_WAYPOINTS).add(vor('QQV', 47.25, 8.0, {region: 'XX', vorClass: VorClass.Unknown, type: VorType.Unknown}));
        await unit.panel.selectPage('R', 'VOR  ');

        expect(await refRow(unit)).toBe('REF:  NER  ');
    });

    // The sibling of the test above: the same steps, the user VOR the nearer one
    it('takes a nearer user VOR over a database VOR found earlier (#206)', async () => {
        const unit = await bootUnit({facilities: [inta(), vor('NER', 47.25, 8.0)], position: {lat: 47.0, lon: 8.0}});
        expect(await refRow(unit)).toBe('REF:  NER  '); // precondition
        KLNFacilityRepository.getRepository(unit.props.bus, MAX_USER_WAYPOINTS).add(vor('QQV', 47.15, 8.0, {region: 'XX', vorClass: VorClass.Unknown, type: VorType.Unknown}));
        await unit.panel.selectPage('R', 'VOR  ');

        expect(await refRow(unit)).toBe('REF:  QQV  ');
    });
});

// The 90B guide gives no limit for the reference VOR. The KLN 89 trainer named the closest VOR up to 999.7 NM and showed
// none from about 1000.7 NM (2026-10-16, one direction). 16.5 degrees of latitude are 990 NM, 17.0 are 1020 NM
describe('INT page reference VOR distance (characterization; KLN 89 trainer 2026-10-16, #207)', () => {
    it('takes a VOR 990 NM away', async () => {
        const unit = await bootUnit({facilities: [inta(), vor('FAR', 63.6, 8.0)], position: {lat: 47.0, lon: 8.0}});

        expect(await refRow(unit)).toBe('REF:  FAR  ');
    });

    it('takes no VOR 1020 NM away', async () => {
        const unit = await bootUnit({facilities: [inta(), vor('FAR', 64.1, 8.0)], position: {lat: 47.0, lon: 8.0}});

        expect(await refRow(unit)).toBe('REF:  _____');
    });
});

/** The INT page of the first intersection given, after the REF calculation (8 s, REF_CALCULATION_TIME) */
async function intPageOf(facilities: Facility[], magvar: number | ((lat: number, lon: number) => number) = 0): Promise<HeadlessUnit> {
    const unit = await bootUnit({facilities, position: {lat: 47, lon: 8}, magvar});
    await unit.panel.selectPage('R', 'INT  ');
    await vi.advanceTimersByTimeAsync(9000);
    return unit;
}

/** The user waypoints of the repository (every type, not only the supplementary ones) as [type, region, ident, lat, lon] */
function userTuples(unit: HeadlessUnit): [FacilityType, string, string, number, number][] {
    return userWaypoints(unit).map(f => [ICAO.getFacilityTypeFromValue(f.icaoStruct), f.icaoStruct.region, f.icaoStruct.ident, f.lat, f.lon]);
}

// KENZY 6.0 NM due north of the VOR MKC (haversine)
const kenzy = () => intersection('KENZY', 47.1, 11.0);
const mkc = (magneticVariation = 0) => vor('MKC', 47.0, 11.0, {magneticVariation});

/**
 * Three different variations for the radial tests: 4° E at the aircraft (47 N 8 E), 5° E at the intersections (11 E) and,
 * in the tests, 10° E for the reference VOR itself. A fix that takes the variation of the aircraft or of the place
 * gives another radial than the VOR's own variation, so only the latter makes such a test pass.
 */
const localVariation = (_lat: number, lon: number) => lon < 9 ? 4 : 5;

/** INT page, cursor, the unknown ident INT15; ORD is a VOR at 47 N 11 E */
async function unknownInt(position = {lat: 47, lon: 8}, ord = vor('ORD', 47.0, 11.0), magvar: number | ((lat: number, lon: number) => number) = 0, extra: Facility[] = []): Promise<HeadlessUnit> {
    const unit = await bootUnit({facilities: [kenzy(), ord, ...extra], position, magvar});
    await unit.panel.selectPage('R', 'INT  ');
    await unit.panel.cursor('R');
    await unit.panel.enterIdent('R', 'INT15');
    return unit;
}

/** unknownInt, then USER POS? (5-19 step 3) */
async function userPos(ord = vor('ORD', 47.0, 11.0), magvar: number | ((lat: number, lon: number) => number) = 0, extra: Facility[] = []): Promise<HeadlessUnit> {
    const unit = await unknownInt({lat: 47, lon: 8}, ord, magvar, extra);
    await unit.panel.cursorTo('R', 'USER POS?');
    await unit.panel.ent();
    return unit;
}

/** userPos, then the REF ORD entered and approved (5-19 steps 4 to 8) */
async function refOrd(ord = vor('ORD', 47.0, 11.0), magvar: number | ((lat: number, lon: number) => number) = 0, extra: Facility[] = []): Promise<HeadlessUnit> {
    const unit = await userPos(ord, magvar, extra);
    await unit.panel.outer('R', -3);
    await unit.panel.enterIdent('R', 'ORD');
    await unit.panel.ent(); // the waypoint page of ORD
    await unit.panel.ent(); // approved
    return unit;
}

/** refOrd, then the radial 090° and the distance typed as four digits and entered; returns the unit */
async function distanceEntered(digits: string, extra: Facility[] = []): Promise<HeadlessUnit> {
    const unit = await refOrd(vor('ORD', 47.0, 11.0), 0, extra);
    await unit.panel.cursorTo('R', '___._');
    await unit.panel.type('R', '0900');
    await unit.panel.ent();
    await unit.panel.type('R', digits);
    await unit.panel.ent();
    return unit;
}

describe('INT page (characterization)', () => {
    // Row 3 (DIS) is left out: the DIS format has its own tests (#282)
    it('shows a database intersection with its reference VOR, cursor off', async () => {
        const unit = await intPageOf([kenzy(), mkc()]);

        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('R').filter((_, i) => i !== 3)).toMatchInlineSnapshot(`
          [
            " KENZY     ",
            "REF:  MKC  ",
            "RAD: 000.0°",
            "N 47°06.00'",
            "E 11°00.00'",
          ]
        `);
        expect(Screen.read().maskRows('R')).toMatchInlineSnapshot(`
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

    it('shows dashes for REF and RAD until the REF calculation has run', async () => {
        const unit = await bootUnit({facilities: [kenzy(), mkc()], position: {lat: 47, lon: 8}});
        await unit.panel.selectPage('R', 'INT  ');

        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('R').slice(1, 3)).toMatchInlineSnapshot(`
          [
            "REF:  _____",
            "RAD: ___._°",
          ]
        `);
    });

    // The reference of a user intersection made from REF, RAD and DIS stays as entered, also once the REF calculation (8 s)
    // has run and another VOR (CLS, 8.1 NM from the new waypoint) is closer than ORD (48.1 NM)
    it('keeps the entered REF of a created waypoint although another VOR is closer (characterization)', async () => {
        const p = pointFrom({lat: 47.0, lon: 11.0}, 90, 40);
        await distanceEntered('0481', [vor('CLS', p.lat, p.lon)]);
        await vi.advanceTimersByTimeAsync(9000);

        expect(Screen.read().rows('R').slice(0, 3)).toEqual([' INT15     ', 'REF:  ORD  ', 'RAD: 090.0°']);
    });
});

describe('INT page reference waypoint (3-50, 3-51)', () => {
    // 3-50, step 3, figure 3-156: from the identifier the outer knob moves the cursor to the REF identifier. RAD, DIS and
    // the position of a database intersection cannot be changed, so the click after REF does not reach them: the cursor
    // stays on REF (row 1), the last field (4-3, #218)
    it('moves the cursor from the fifth ident character to REF and no further (3-50)', async () => {
        const unit = await intPageOf([kenzy(), mkc()]);
        await unit.panel.cursor('R');

        const visited: number[] = [];
        for (let i = 0; i < 6; i++) {
            visited.push(unit.panel.focused('R').row);
            await unit.panel.outer('R', 1);
            if (i === 4) expect(unit.panel.focused('R')).toEqual({row: 1, col: 18, text: 'MKC  '});
        }
        expect(visited).toEqual([0, 0, 0, 0, 0, 1]);
        expect(unit.panel.focused('R')).toEqual({row: 1, col: 18, text: 'MKC  '});
    });

    /** The INT page of KENZY with the REF RIS (12.0 NM due north of KENZY) entered and approved (3-50 steps 2 to 6) */
    async function withRefRis(): Promise<HeadlessUnit> {
        const unit = await intPageOf([kenzy(), mkc(), vor('RIS', 47.3, 11.0)]);
        await unit.panel.cursor('R');
        await unit.panel.cursorTo('R', 'MKC');
        await unit.panel.enterIdent('R', 'RIS');
        await unit.panel.ent(); // the VOR page of RIS
        await unit.panel.ent(); // approved
        return unit;
    }

    // 3-51, step 6, figure 3-158: after the approval the page shows the radial and distance from the new reference
    // waypoint. The KLN 89 trainer (2026-10-07) changed both at once on ENT, ENT with another REF. KENZY lies on the
    // 180° radial of RIS (no variation at RIS), MKC's radial is 000°
    it('computes the radial from the entered REF waypoint (3-51, figure 3-158, the KLN 89 trainer, #279)', async () => {
        await withRefRis();

        expect(Screen.read().rows('R')[2]).toBe('RAD: 180.0°');
    });

    // The distance from the new reference: RIS lies 0.2° of latitude (12.0 NM) north of KENZY, MKC 6.0 NM south of it.
    // The digits are parsed, so that the format of the distance (#282) does not matter here
    it('computes the distance from the entered REF waypoint (3-51, figure 3-158, the KLN 89 trainer, #279)', async () => {
        await withRefRis();

        expect(parseFloat(Screen.read().rows('R')[3].slice(4))).toBe(12.0);
    });

    // Sibling of the two tests above: the REF field takes RIS
    it('shows the entered REF waypoint (3-51)', async () => {
        const unit = await withRefRis();

        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('R')[1]).toBe('REF:  RIS  ');
    });

    // CLR and ENT on the REF field of the creation page hand a null reference to the page, which has no radial and
    // distance to compute from it. A throw on input is a bug, so the page must take it; it shows nothing for the
    // reference. On a stored waypoint CLR keeps the REF instead (#490), and ENT on the closed field does nothing (#539)
    it('takes CLR and ENT on the REF field of the creation page without an error (characterization)', async () => {
        const unit = await refOrd();
        await unit.panel.outer('R', -1);
        expect(unit.panel.focused('R').row).toBe(1); // precondition: the REF field

        await unit.panel.clr();
        await unit.panel.ent();

        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('R')[1]).toBe('REF:  _____');
    });

    // The same keys on a database intersection keep its REF: extended by analogy from the user waypoints of the KLN 89
    // trainer, 2026-11-26 (USR 2; CLR was not checked on INT 2), with #490 and #539
    it('characterization: keeps the REF of a database intersection on CLR and ENT (#490, #539)', async () => {
        const unit = await intPageOf([kenzy(), mkc(), vor('RIS', 47.3, 11.0)]);
        await unit.panel.cursor('R');
        await unit.panel.cursorTo('R', 'MKC');

        await unit.panel.clr();
        await unit.panel.ent();

        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('R')[1]).toBe('REF:  MKC  ');
    });

    // 3-50, 3-51: the closest VOR is only the default. The search for it takes 8 s from the page build, and a REF entered
    // before it ends must not be replaced when it does. RIS is entered right after the page was selected
    it('keeps a REF entered before the search for the closest VOR ended (3-50, 3-51)', async () => {
        const unit = await bootUnit({facilities: [kenzy(), mkc(), vor('RIS', 47.3, 11.0)], position: {lat: 47, lon: 8}});
        await unit.panel.selectPage('R', 'INT  ');
        await unit.panel.cursor('R');
        await unit.panel.cursorTo('R', '_____'); // the REF field, still dashed
        expect(unit.panel.focused('R').row).toBe(1); // precondition
        await unit.panel.enterIdent('R', 'RIS');
        await unit.panel.ent();
        await unit.panel.ent();
        expect(Screen.read().rows('R').slice(1, 3)).toEqual(['REF:  RIS  ', 'RAD: 180.0°']); // precondition: taken at once

        await vi.advanceTimersByTimeAsync(9000);

        expect(Screen.read().rows('R').slice(1, 3)).toEqual(['REF:  RIS  ', 'RAD: 180.0°']);
        expect(parseFloat(Screen.read().rows('R')[3].slice(4))).toBe(12.0);
    });

    // 3-50: the entered reference is not stored and is lost when the page is left; the page shows the closest VOR again
    it('shows the closest VOR again after the page was left (3-50)', async () => {
        const unit = await withRefRis();
        await unit.panel.cursor('R');
        await unit.panel.selectPage('R', 'NDB  ');
        await unit.panel.selectPage('R', 'INT  ');
        await vi.advanceTimersByTimeAsync(9000);

        expect(Screen.read().rows('R')[1]).toBe('REF:  MKC  ');
    });
});

describe('INT page radial and distance (3-50, 5-19)', () => {
    // The radial is magnetic, with the variation of the reference VOR itself: in the guide's own examples (figures 5-67
    // and 5-76) the shown radial differs from the true bearing by the station's variation, not by the local one. The KLN
    // 89 trainer (2026-10-07) agrees on four published intersections: the true initial
    // bearing at the VOR minus the variation of that VOR, within 0.05°, where the local variation would be off by
    // several degrees. NAV 2 uses the station's variation for its radial too (Nav2Page.tsx:79). MKC has 10° E, the
    // aircraft 4° E and the intersection 5° E; KENZY lies on the true 000° bearing, so the magnetic radial is 350.0°
    // (356.0° with the variation of the aircraft, 355.0° with that of the intersection).
    it('shows the magnetic radial with the VOR station declination (3-50, figure 5-76, the KLN 89 trainer, #280)', async () => {
        await intPageOf([kenzy(), mkc(-10)], localVariation);

        expect(Screen.read().rows('R')[2]).toBe('RAD: 350.0°');
    });

    // Sibling of the #280 test above: the reference VOR is MKC
    it('takes MKC as the reference of KENZY (3-50)', async () => {
        await intPageOf([kenzy(), mkc(-10)], localVariation);

        expect(Screen.read().rows('R')[1]).toBe('REF:  MKC  ');
    });

    // A radial is the course out of the VOR, the initial bearing at the station. QQI lies 48.1 NM out on MKC's true
    // 090° course (pointFrom, flight/geo.ts). The final bearing at the intersection (GeoPoint.bearingFrom) would show
    // 090.9° here; in figure 5-76 the initial bearing gives the 268.1° shown and the final one 268.4°. The
    // KLN 89 trainer (2026-10-07) shows the initial bearing too: the bearing measured at the intersection was off by 0.4°
    // to 0.7° on its four intersections. 5-19 says the original reference may be entered again later, which only makes sense if it
    // gives the same radial.
    it('shows the radial as the bearing at the VOR (3-50, 5-19, the KLN 89 trainer, #281)', async () => {
        const p = pointFrom({lat: 47.0, lon: 11.0}, 90, 48.1);
        await intPageOf([intersection('QQI', p.lat, p.lon), mkc()]);

        expect(Screen.read().rows('R')[2]).toBe('RAD: 090.0°');
    });

    // The tenth of the radial: QQI lies on MKC's true 123.4 course, so the page shows 123.4 (figure 5-76 shows a radial with
    // a tenth, 268.1)
    it('shows the tenth of the radial (3-50, figure 5-76, #281)', async () => {
        const p = pointFrom({lat: 47.0, lon: 11.0}, 123.4, 48.1);
        await intPageOf([intersection('QQI', p.lat, p.lon), mkc()]);

        expect(Screen.read().rows('R')[2]).toBe('RAD: 123.4°');
    });

    // Figures 3-155, 3-158, 5-67, 5-75 and 5-76 and a photo of a real unit (the SUP page, same layout) show DIS without
    // leading zeros (48.1, 3.7); the KLN 89 trainer (2026-10-07) pads its distances with blanks as well (` 11.0nm`,
    // `  6.8nm`).
    // KENZY lies 12.0 NM north of MKC; the page shows DIS: 12.0
    it('shows the distance without leading zeros (figures 3-155, 5-75, the KLN 89 trainer, #282)', async () => {
        await intPageOf([intersection('KENZY', 47.2, 11.0), mkc()]);

        expect(Screen.read().rows('R')[3].slice(0, 9)).toBe('DIS: 12.0');
    });

    // The same figures show the unit in the small nm glyphs that every other distance of the code uses, as does the KLN 89
    // trainer (2026-10-07). The test reads the cells after the digits.
    it('labels the distance with the small nm (figures 3-155, 5-75, the KLN 89 trainer, #283)', async () => {
        await intPageOf([intersection('KENZY', 47.2, 11.0), mkc()]);

        expect(Screen.read().rows('R')[3].slice(9)).toBe('nm');
    });

    // Sibling of the two tests above: the distance digits are those of 12.0 NM
    it('shows the distance of 12.0 NM (3-50)', async () => {
        await intPageOf([intersection('KENZY', 47.2, 11.0), mkc()]);

        expect(parseFloat(Screen.read().rows('R')[3].slice(4))).toBe(12.0);
    });
});

describe('user intersection (5-18, 5-19)', () => {
    // 5-19 step 3, figure 5-68: an unknown ident offers to create the waypoint at a user position or the present position
    it('offers CREATE NEW WPT AT for an unknown ident (5-19)', async () => {
        await unknownInt();

        expect(Screen.read().rows('R')).toEqual([' INT15     ', '           ', 'CREATE NEW ', 'WPT AT:    ', 'USER POS?  ', 'PRES POS?  ']);
    });

    // 5-19 step 3, figure 5-69: USER POS? shows REF and RAD with dashes and the dashed position, the cursor on the
    // latitude.
    it('shows the dashed fields with the cursor on the latitude after USER POS? (5-19)', async () => {
        const unit = await userPos();

        const rows = Screen.read().rows('R');
        expect(rows).toEqual([' INT15     ', 'REF:  _____', 'RAD: ___._°', 'DIS:___._nm', "_ __°__.__'", "____°__.__'"]);
        expect(unit.panel.focused('R').row).toBe(4);
    });

    // 5-19 step 4, figure 5-70: the outer knob turned counterclockwise moves from the latitude up through DIS and RAD to REF
    it('moves the cursor from the latitude up to REF (5-19)', async () => {
        const unit = await userPos();

        const visited: number[] = [];
        for (let i = 0; i < 3; i++) {
            await unit.panel.outer('R', -1);
            visited.push(unit.panel.focused('R').row);
        }
        expect(visited).toEqual([3, 2, 1]);
    });

    // 5-19 step 8, figure 5-72: after the approval of the reference waypoint the page returns with the cursor over the
    // RAD dashes; the KLN 89 trainer (2026-10-07) does the same (Ref, ENT, ENT, then the cursor is on Rad)
    it('moves the cursor to RAD after the REF approval (5-19, figure 5-72, the KLN 89 trainer, #284)', async () => {
        const unit = await refOrd();

        expect(unit.panel.focused('R').row).toBe(2);
    });

    // Sibling of the pin: the approval returns to the page with ORD in REF
    it('returns with ORD in REF after the approval (5-19)', async () => {
        const unit = await refOrd();

        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('R').slice(0, 2)).toEqual([' INT15     ', 'REF:  ORD  ']);
    });

    // 5-19 step 10: ENT on the radial moves the cursor to DIS. The cursor is on RAD after the approval (5-19 step 8),
    // so cursorTo finds the dashes of RAD at once
    it('moves the cursor to DIS after the radial (5-19)', async () => {
        const unit = await refOrd();
        await unit.panel.cursorTo('R', '___._');
        await unit.panel.type('R', '0900');
        await unit.panel.ent();

        // Figure 3-158 shows a radial with its leading zero (RAD: 009.0); figure 3-159 of the SUP page shows blanks
        expect(Screen.read().rows('R')[2]).toBe('RAD: 090.0°');
        expect(unit.panel.focused('R')).toEqual({row: 3, col: 16, text: '___._'});
    });

    // 5-19 step 12, figure 5-75: ENT on the distance computes and shows the position, and the waypoint is defined (the
    // cursor is off, INT on the status line). 48.1 NM on the 090° radial of ORD (no variation) is 46°59.64' N
    // 12°10.40' E (pointFrom, flight/geo.ts: 46.99401, 12.17328)
    it('computes the position from REF, RAD and DIS (5-19)', async () => {
        const unit = await refOrd();
        await unit.panel.cursorTo('R', '___._');
        await unit.panel.type('R', '0900');
        await unit.panel.ent();
        // The edit field keeps the typed 0: figure 5-74 shows DIS:048.1 while the distance is being edited; the blank of
        // #282 comes only after ENT
        await unit.panel.type('R', '0481');
        await unit.panel.ent();

        const p = pointFrom({lat: 47.0, lon: 11.0}, 90, 48.1);
        const rows = Screen.read().rows('R');
        // Figure 5-75 keeps REF, RAD and DIS on the page after the creation. The DIS digits are parsed, so that the
        // format of the distance (#282) does not matter here
        expect(rows.slice(0, 3)).toEqual([' INT15     ', 'REF:  ORD  ', 'RAD: 090.0°']);
        expect(parseFloat(rows[3].slice(4))).toBe(48.1);
        expect(rows.slice(4)).toEqual(["N 46°59.64'", "E 12°10.40'"]);
        expect(Screen.read().status().right).toBe('INT');
        const [w] = userTuples(unit);
        expect(w.slice(0, 3)).toEqual([FacilityType.Intersection, 'XX', 'INT15']);
        expect(w[3]).toBeCloseTo(p.lat, 6);
        expect(w[4]).toBeCloseTo(p.lon, 6);
    });

    // #540, extended by analogy from the SUP page (the KLN 89 trainer, 2026-11-26, on its USR R/D page; the 89 has no
    // user intersections): a REF approved after the radial and the distance blanks both and creates nothing; the ENT
    // that fills the last of the three creates the waypoint, here RAD and DIS entered again (sibling: the test above)
    it('characterization: blanks RAD and DIS on a REF approved after them and creates the waypoint once they are entered again (5-19, #540)', async () => {
        const unit = await userPos();
        await unit.panel.outer('R', -2); // RAD
        await unit.panel.type('R', '0900');
        await unit.panel.ent();
        expect(unit.panel.focused('R')).toEqual({row: 3, col: 16, text: '___._'}); // precondition: DIS
        await unit.panel.type('R', '0481');
        await unit.panel.ent();
        expect(userTuples(unit)).toEqual([]); // precondition: no reference yet, so no waypoint
        await unit.panel.cursorTo('R', '_____'); // REF
        await unit.panel.enterIdent('R', 'ORD');
        await unit.panel.ent(); // the waypoint page of ORD
        await unit.panel.ent(); // approved
        expect(Screen.read().rows('R').slice(1, 4)).toEqual(['REF:  ORD  ', 'RAD: ___._°', 'DIS:___._nm']);
        expect(unit.panel.focused('R')).toEqual({row: 2, col: 17, text: '___._'});
        expect(userTuples(unit)).toEqual([]);

        await unit.panel.type('R', '0900');
        await unit.panel.ent();
        await unit.panel.type('R', '0481');
        await unit.panel.ent();

        const p = pointFrom({lat: 47.0, lon: 11.0}, 90, 48.1);
        expect(Screen.read().rows('R').slice(4)).toEqual(["N 46°59.64'", "E 12°10.40'"]);
        expect(Screen.read().status().right).toBe('INT');
        const [w] = userTuples(unit);
        expect(w.slice(0, 3)).toEqual([FacilityType.Intersection, 'XX', 'INT15']);
        expect(w[3]).toBeCloseTo(p.lat, 6);
        expect(w[4]).toBeCloseTo(p.lon, 6);
    });

    // Figure 5-74 shows three digits before the point of DIS, and the KLN 89 trainer (2026-10-07) accepted 400.0 (and
    // 999.9) without a message. The first cell of the field takes 4, and ORD has no
    // variation, so the waypoint lies 400.0 NM out on the true 090° course (pointFrom, flight/geo.ts)
    it('accepts a distance of 400.0 NM (5-19, figure 5-74, the KLN 89 trainer, #288)', async () => {
        const unit = await distanceEntered('4000');

        const p = pointFrom({lat: 47.0, lon: 11.0}, 90, 400);
        const [w] = userTuples(unit);
        expect(w.slice(0, 3)).toEqual([FacilityType.Intersection, 'XX', 'INT15']);
        expect(w[3]).toBeCloseTo(p.lat, 6);
        expect(w[4]).toBeCloseTo(p.lon, 6);
    });

    // Sibling of the test above: a distance below 360 NM, which the field always took, places the waypoint
    it('accepts a distance of 350.0 NM (5-19, figure 5-74)', async () => {
        const unit = await distanceEntered('3500');

        const p = pointFrom({lat: 47.0, lon: 11.0}, 90, 350);
        const [w] = userTuples(unit);
        expect(w.slice(0, 3)).toEqual([FacilityType.Intersection, 'XX', 'INT15']);
        expect(w[3]).toBeCloseTo(p.lat, 6);
        expect(w[4]).toBeCloseTo(p.lon, 6);
    });

    /** The reference ORD has 10° E (the sim's -10), the aircraft 4° E; the radial 080° is entered and approved, the cursor on DIS */
    async function radial080(): Promise<HeadlessUnit> {
        const unit = await refOrd(vor('ORD', 47.0, 11.0, {magneticVariation: -10}), localVariation);
        await unit.panel.cursorTo('R', '___._');
        await unit.panel.type('R', '0800');
        await unit.panel.ent();
        return unit;
    }

    // A radial is magnetic (#280; checked in the KLN 89 trainer, 2026-10-07: a waypoint made on Rad 000 from a VOR
    // with 3° E variation lay on the true 003° course). With 10° E at ORD (and 4° E at the aircraft, 5° E elsewhere) the
    // entered 080° is the true 090°, and 48.1 NM out the waypoint lies where the true 090° course of the previous test
    // puts it (pointFrom, flight/geo.ts); the true 080° course or, with the aircraft's variation, the true 084° course
    // would put it elsewhere
    it('creates the waypoint on the magnetic radial entered (5-19, the KLN 89 trainer, #280)', async () => {
        const unit = await radial080();
        await unit.panel.type('R', '0481');
        await unit.panel.ent();

        expect(Screen.read().rows('R').slice(4)).toEqual(["N 46°59.64'", "E 12°10.40'"]);
    });

    // Sibling of the #280 test above: the radial 080° is accepted for the reference ORD, and the cursor moves on to DIS
    it('accepts the radial 080 with the reference ORD (5-19)', async () => {
        const unit = await radial080();

        expect(Screen.read().rows('R').slice(1, 3)).toEqual(['REF:  ORD  ', 'RAD: 080.0°']);
        expect(unit.panel.focused('R')).toEqual({row: 3, col: 16, text: '___._'});
    });

    // 5-18: the first method needs only the latitude and longitude. 5-19, note and figure 5-76: once the waypoint exists,
    // the page refers it to its closest VOR, whatever reference was used. INT15 is 6.0 NM north of the VOR ORD at 100° E
    // (a longitude below 100° could be typed as well since #304; this test keeps the 100° form)
    it('shows the nearest VOR as REF of a waypoint created from its position (5-18, 5-19)', async () => {
        const unit = await bootUnit({facilities: [kenzy(), vor('ORD', 47.0, 100.0)], position: {lat: 47, lon: 8}});
        await unit.panel.selectPage('R', 'INT  ');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'INT15');
        await unit.panel.cursorTo('R', 'USER POS?');
        await unit.panel.ent();
        await unit.panel.type('R', 'N4706000');
        await unit.panel.ent();
        await unit.panel.type('R', 'E1000000');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(9000);

        expect(Screen.read().status().right).toBe('INT');
        expect(Screen.read().rows('R').slice(1, 3)).toEqual(['REF:  ORD  ', 'RAD: 000.0°']);
        expect(userTuples(unit).map(w => w.slice(0, 3))).toEqual([[FacilityType.Intersection, 'XX', 'INT15']]);
    });

    // 5-16 step 7 (5-18: the same for an intersection): PRES POS? creates the waypoint at the present position of NAV 2
    it('creates the waypoint at the present position (5-16, 5-18)', async () => {
        const unit = await unknownInt({lat: 47.05, lon: 10.05});
        await unit.panel.cursorTo('R', 'PRES POS?');
        await unit.panel.ent();

        expect(Screen.read().rows('R').slice(4)).toEqual(["N 47°03.00'", "E 10°03.00'"]);
        expect(Screen.read().status().right).toBe('INT');
        const [w] = userTuples(unit);
        expect(w[3]).toBeCloseTo(47.05, 6);
        expect(w[4]).toBeCloseTo(10.05, 6);
    });
});

/** QQI with no VOR within the 1000 NM of the reference search, so REF stays dashed; the cursor on RAD */
async function withoutReference(): Promise<HeadlessUnit> {
    const unit = await bootUnit({
        storage: savedUserWaypoints([{kind: 'int', ident: 'QQI', lat: 47.1, lon: 11.0}]), position: {lat: 47, lon: 8},
    });
    await unit.panel.selectPage('R', 'INT  ');
    await vi.advanceTimersByTimeAsync(9000);
    await unit.panel.cursor('R');
    await unit.panel.cursorTo('R', '___._'); // RAD, after the ident characters and REF
    return unit;
}

describe('stored user intersection', () => {
    // QQI, a stored user intersection 6.0 NM north of MKC
    const storage = () => savedUserWaypoints([{kind: 'int', ident: 'QQI', lat: 47.1, lon: 11.0}]);

    /** The INT page of QQI after the REF calculation, the radial 045.0 entered on RAD */
    async function radialEntered(): Promise<HeadlessUnit> {
        const unit = await bootUnit({facilities: [mkc()], storage: storage(), position: {lat: 47, lon: 8}});
        await unit.panel.selectPage('R', 'INT  ');
        await vi.advanceTimersByTimeAsync(9000);
        await unit.panel.cursor('R');
        await unit.panel.cursorTo('R', 'MKC');
        await unit.panel.cursorTo('R', '000.0'); // RAD of QQI, due north of MKC
        await unit.panel.type('R', '0450');
        await unit.panel.ent();
        return unit;
    }

    // The expected position: the 045° radial of MKC at QQI's distance (pointFrom and distanceNm, flight/geo.ts)
    const moved = () => pointFrom({lat: 47.0, lon: 11.0}, 45, distanceNm({lat: 47.0, lon: 11.0}, {lat: 47.1, lon: 11.0}));

    // Sibling of the two tests below: the new radial moves the stored waypoint
    it('moves the waypoint to the entered radial (characterization)', async () => {
        const unit = await radialEntered();

        const [w] = userTuples(unit);
        expect(w[3]).toBeCloseTo(moved().lat, 6);
        expect(w[4]).toBeCloseTo(moved().lon, 6);
    });

    // The guide has no page on changing a stored user waypoint. 5-19 step 12 computes the position from REF, RAD and DIS
    // and shows it, and 3-50 has the INT page show the position of the intersection; both are extended here to a change
    // of RAD on a stored waypoint, which gives 47.07066 N 11.10382 E
    it('shows the position of the entered radial (5-19, #285)', async () => {
        await radialEntered();
        await vi.advanceTimersByTimeAsync(2000);

        expect(Screen.read().rows('R').slice(4)).toEqual(["N 47°04.24'", "E 11°06.23'"]);
    });

    // As above for a new distance: 12.0 NM due north of MKC is 0.199643 degrees (12 NM over 6378100 / 1852 NM per radian, by
    // hand), 47°11.98'. The longitude stays. Sibling: 'moves the waypoint to the entered distance'
    it('shows the position of the entered distance (5-19, #285)', async () => {
        const unit = await onRef();
        await unit.panel.outer('R', 2);
        expect(unit.panel.focused('R').row).toBe(3); // precondition: the cursor is on DIS
        await unit.panel.type('R', '0120');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(2000);

        expect(Screen.read().rows('R').slice(4)).toEqual(["N 47°11.98'", "E 11°00.00'"]);
    });

    /** The INT page of QQI after the REF calculation, the cursor on REF (the first field after the ident) */
    async function onRef(): Promise<HeadlessUnit> {
        const unit = await bootUnit({facilities: [mkc()], storage: storage(), position: {lat: 47, lon: 8}});
        await unit.panel.selectPage('R', 'INT  ');
        await vi.advanceTimersByTimeAsync(9000);
        await unit.panel.cursor('R');
        await unit.panel.cursorTo('R', 'MKC');
        return unit;
    }

    // A new distance moves the stored waypoint on its radial. QQI lies on the 000° radial of MKC, so 12.0 NM
    // is 0.2° of latitude (pointFrom, flight/geo.ts). The DIS field is two clicks after REF
    it('moves the waypoint to the entered distance (characterization)', async () => {
        const unit = await onRef();
        await unit.panel.outer('R', 2);
        expect(unit.panel.focused('R').row).toBe(3); // precondition: the cursor is on DIS
        await unit.panel.type('R', '0120');
        await unit.panel.ent();

        const p = pointFrom({lat: 47.0, lon: 11.0}, 0, 12.0);
        const [w] = userTuples(unit);
        expect(w[3]).toBeCloseTo(p.lat, 6);
        expect(w[4]).toBeCloseTo(p.lon, 6);
    });

    /** The INT page of QQI with MKC at 10 E (the sim's -10) and 4 E at the aircraft, the cursor on REF; QQI shows RAD 350.0 */
    async function onRefWithVariation(): Promise<HeadlessUnit> {
        const unit = await bootUnit({facilities: [mkc(-10)], storage: storage(), position: {lat: 47, lon: 8}, magvar: localVariation});
        await unit.panel.selectPage('R', 'INT  ');
        await vi.advanceTimersByTimeAsync(9000);
        await unit.panel.cursor('R');
        await unit.panel.cursorTo('R', 'MKC');
        return unit;
    }

    // A radial is magnetic with the variation of the reference VOR, on entry too (the KLN 89 trainer, 2026-10-07; #280).
    // QQI is due north of MKC (10 E) and shows 350.0; the typed 045.0 is the true 055 course out of MKC, at QQI's own
    // distance. The raw 045 or the local variation (5 E at the intersection, 050) would put the waypoint elsewhere
    // (pointFrom and distanceNm, flight/geo.ts)
    it('moves a stored waypoint to a typed radial magnetic with the variation of the reference VOR (the KLN 89 trainer, 2026-10-07, #280)', async () => {
        const unit = await onRefWithVariation();
        await unit.panel.cursorTo('R', '350.0');

        await unit.panel.type('R', '0450');
        await unit.panel.ent();

        const expected = pointFrom({lat: 47.0, lon: 11.0}, 55, distanceNm({lat: 47.0, lon: 11.0}, {lat: 47.1, lon: 11.0}));
        const [w] = userTuples(unit);
        expect(w[3]).toBeCloseTo(expected.lat, 6);
        expect(w[4]).toBeCloseTo(expected.lon, 6);
    });

    // As above for a typed distance: the shown radial 350.0 is the true 000 course out of MKC (10 E), so 12.0 NM out the
    // waypoint lies due north of MKC; the raw 350 would put it west of the meridian (pointFrom, flight/geo.ts)
    it('moves a stored waypoint along the radial magnetic with the variation of the reference VOR when a distance is typed (the KLN 89 trainer, 2026-10-07, #280)', async () => {
        const unit = await onRefWithVariation();
        await unit.panel.outer('R', 2);
        expect(unit.panel.focused('R').row).toBe(3); // precondition: the cursor is on DIS

        await unit.panel.type('R', '0120');
        await unit.panel.ent();

        const expected = pointFrom({lat: 47.0, lon: 11.0}, 0, 12.0);
        const [w] = userTuples(unit);
        expect(w[3]).toBeCloseTo(expected.lat, 6);
        expect(w[4]).toBeCloseTo(expected.lon, 6);
    });

    // The latitude of a stored user intersection is editable; the longitude stays as it was
    it('moves the waypoint to the entered latitude (characterization)', async () => {
        const unit = await onRef();
        await unit.panel.outer('R', 3);
        expect(unit.panel.focused('R').row).toBe(4); // precondition: the cursor is on the latitude
        await unit.panel.type('R', 'N4800000');
        await unit.panel.ent();

        const [w] = userTuples(unit);
        expect(w[3]).toBeCloseTo(48.0, 6);
        expect(w[4]).toBeCloseTo(11.0, 6);
    });

    // The page has no reference, and the cursor is on RAD (the precondition of the tests of #286 below)
    it('has no reference VOR and puts the cursor on RAD (characterization)', async () => {
        const unit = await withoutReference();

        expect(Screen.read().rows('R')[1]).toBe('REF:  _____');
        expect(unit.panel.focused('R')).toEqual({row: 2, col: 17, text: '___._'});
    });
});

describe('stored user intersection without a reference VOR (#286)', () => {
    // A throw on ENT is never the real unit's behavior (test/README.md section 5, as #243). IntPage.setRad read this.ref!
    // (null without a reference VOR, and during the 8 s of the REF calculation), and the TypeError rejected the ENT.
    // Since #118 a throw is also an `error` event on the error page, so the test checks both
    it('does not throw on ENT of a radial without a reference (#286)', async () => {
        const unit = await withoutReference();
        await unit.panel.type('R', '0900');
        await unit.panel.ent();

        expect(unit.takeRejections()).toEqual([]);
        expect(unit.errors).toEqual([]);
    });

    // Checked in the KLN 89 trainer, 2026-10-12 (USR 2 of a user waypoint far from any VOR): a radial typed without a
    // reference is shown and the cursor moves on, but the waypoint does not move (#286)
    it('shows a radial entered without a reference and moves nothing (checked in the KLN 89 trainer, 2026-10-12, #286)', async () => {
        const unit = await withoutReference();
        const before = userTuples(unit);

        await unit.panel.type('R', '0900');
        await unit.panel.ent();

        expect(unit.takeRejections()).toEqual([]);
        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('R')[2]).toBe('RAD: 090.0°');
        expect(unit.panel.focused('R').row).toBe(3); // DIS
        expect(userTuples(unit)).toEqual(before);
    });

    // Checked in the KLN 89 trainer, 2026-10-12: without a reference, Rad and Dis are dashes again after the page has
    // been left and shown again; the radial entered before is not kept (#286)
    it('shows dashes again for a radial entered without a reference after the page is left (checked in the KLN 89 trainer, 2026-10-12, #286)', async () => {
        const unit = await withoutReference();
        await unit.panel.type('R', '0900');
        await unit.panel.ent();
        expect(Screen.read().rows('R')[2]).toBe('RAD: 090.0°'); // Precondition: the radial is shown after the ENT
        await unit.panel.cursor('R'); // off, so that the outer knob turns the page

        await unit.panel.outer('R', 1);
        expect(Screen.read().status().right).not.toBe('INT'); // Precondition: the page is left
        await unit.panel.outer('R', -1);

        expect(unit.takeRejections()).toEqual([]);
        expect(unit.errors).toEqual([]);
        expect(Screen.read().status().right).toBe('INT');
        expect(Screen.read().rows('R')[2]).toBe('RAD: ___._°');
    });

    // Checked in the KLN 89 trainer, 2026-10-12 (USR 2 of a user waypoint far from any VOR): a distance typed without a
    // reference is shown and the waypoint does not move (#286)
    it('shows a distance entered without a reference and moves nothing (checked in the KLN 89 trainer, 2026-10-12, #286)', async () => {
        const unit = await withoutReference();
        await unit.panel.outer('R', 1);
        expect(unit.panel.focused('R').row).toBe(3); // precondition: the DIS field
        const before = userTuples(unit);

        await unit.panel.type('R', '0100');
        await unit.panel.ent();

        expect(unit.takeRejections()).toEqual([]);
        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('R')[3].slice(5, 9)).toBe('10.0'); // the digits only: the format has its own tests (#282)
        expect(userTuples(unit)).toEqual(before);
    });
});


// #359: CLR while the waypoint page of a reference waypoint awaits the approval. 4-2 step 7 has CLR reject the waypoint
// page of a wrong identifier on FPL, and the REF case follows it by analogy. The field then shows the editor's own CLR
// result: blank, waiting for ENT, as on DIRECT TO.
describe('INT page CLR while the reference waypoint awaits approval (#359)', () => {
    /**
     * INT15 on the right with USER POS? and REF ORD entered, the waypoint page of ORD awaiting the approval. ORD is
     * stored in FPL 0 and the left shows FPL 0 with its cursor off (CLR would ask DELETE FPL?, 4-5), or the left page
     * stays on its default, which does not answer CLR
     */
    async function refOrdAwaiting(leftFpl0: boolean): Promise<HeadlessUnit> {
        const ord = vor('ORD', 47.0, 11.0);
        const unit = await bootUnit({
            facilities: [kenzy(), ord],
            storage: savedFlightplan(0, [ord]),
            position: {lat: 47, lon: 8},
        });
        if (leftFpl0) {
            await unit.panel.selectPage('L', 'FPL 0');
        }
        await unit.panel.selectPage('R', 'INT  ');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'INT15');
        await unit.panel.cursorTo('R', 'USER POS?');
        await unit.panel.ent();
        await unit.panel.outer('R', -3);
        await unit.panel.enterIdent('R', 'ORD');
        await unit.panel.ent(); // the waypoint page of ORD
        expect(Screen.read().status().right).toBe('VOR'); // precondition: the page awaits the approval
        return unit;
    }

    it('characterization: CLR rejects a reference waypoint awaiting approval, not the left page (#359)', async () => {
        const unit = await refOrdAwaiting(true);
        expect(Screen.read().rows('L').some(r => r.includes('ORD'))).toBe(true); // precondition: FPL 0 holds ORD

        await unit.panel.clr();

        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('R').slice(0, 2)).toEqual([' INT15     ', 'REF:  _____']); // the INT page again, REF blank and waiting for ENT
        expect(Screen.read().rows('L').some(r => r.includes('DELETE'))).toBe(false);
    });

    it('characterization: CLR rejects a reference waypoint awaiting approval with a left page that ignores CLR (#359)', async () => {
        const unit = await refOrdAwaiting(false);

        await unit.panel.clr();

        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('R').slice(0, 2)).toEqual([' INT15     ', 'REF:  _____']); // the INT page again, REF blank and waiting for ENT
    });
});

// #490: as on the SUP page (SupPage.test.ts), checked in the KLN 89 trainer, 2026-11-26 on USR 2: a change of the
// position shows the nearest VOR, and CLR on REF without an open entry changes nothing. QQI is 6.0 NM north of MKC
describe('stored user intersection, the reference after a change (#490)', () => {
    const storage = () => savedUserWaypoints([{kind: 'int', ident: 'QQI', lat: 47.1, lon: 11.0}]);

    /** The INT page of QQI after the REF calculation, the cursor on the field that shows `text` */
    async function qqiWithCursorOn(text: string, extra: Facility[] = []): Promise<HeadlessUnit> {
        const unit = await bootUnit({facilities: [mkc(), ...extra], storage: storage(), position: {lat: 47, lon: 8}});
        await unit.panel.selectPage('R', 'INT  ');
        await vi.advanceTimersByTimeAsync(9000);
        expect(Screen.read().rows('R')[1]).toBe('REF:  MKC  '); // precondition
        await unit.panel.cursor('R');
        await unit.panel.cursorTo('R', text);
        return unit;
    }

    // 47°27' N is 3.0 NM south of NOR and 21 NM north of MKC: NOR, radial 180.0. The stale values would be MKC 000.0
    it('shows the nearest VOR after the latitude is changed (the KLN 89 trainer, 2026-11-26, #490)', async () => {
        const unit = await qqiWithCursorOn('N 47°06.00', [vor('NOR', 47.5, 11.0)]);

        await unit.panel.type('R', 'N472700');
        await unit.panel.ent();
        await vi.advanceTimersByTimeAsync(9000);

        expect(Screen.read().rows('R').slice(1, 3)).toEqual(['REF:  NOR  ', 'RAD: 180.0°']);
    });

    // 11°24' E is 4 NM west of EAS and about 18 NM from MKC. The east longitude below 100 degrees is typed as in
    // SupPage.test.ts (typeEastBelow100): E, the inner knob for the hundreds 0 (#304), then the other digits
    it('shows the nearest VOR after the longitude is changed (the KLN 89 trainer, 2026-11-26, #490)', async () => {
        const unit = await qqiWithCursorOn('E 11°00.00', [vor('EAS', 47.1, 11.5)]);

        await unit.panel.type('R', 'E');
        await unit.panel.inner('R', 1);
        await unit.panel.outer('R', 1);
        await unit.panel.type('R', '112400');
        await unit.panel.ent();
        expect(Screen.read().rows('R')[5]).toBe("E 11°24.00'"); // precondition
        await vi.advanceTimersByTimeAsync(9000);

        expect(Screen.read().rows('R')[1]).toBe('REF:  EAS  ');
    });

    // Not checked in a trainer: while the intersection is being created, CLR keeps blanking the REF (3-29)
    it('characterization: blanks an approved REF with CLR while the waypoint is being created (3-29, #490)', async () => {
        const unit = await refOrd();
        await unit.panel.outer('R', -1);
        expect(unit.panel.focused('R').row).toBe(1); // precondition: the REF field

        await unit.panel.clr();

        expect(Screen.read().rows('R')[1]).toBe('REF:  _____');
    });

    // Checked in the KLN 89 trainer, 2026-11-26: ENT on the closed REF field does nothing; the INT page itself is no
    // waypoint for the 3-15 entry by ENT (#380)
    it('does nothing on ENT on the closed REF field (the KLN 89 trainer, 2026-11-26, #539)', async () => {
        const unit = await qqiWithCursorOn('MKC');

        await unit.panel.ent();
        await unit.panel.ent();

        expect(Screen.read().rows('R').slice(0, 3)).toEqual([' QQI       ', 'REF:  MKC  ', 'RAD: 000.0°']);
        expect(Screen.read().status().right).toBe('CRSR');
    });

    it('keeps REF, RAD and DIS on CLR without an open entry (the KLN 89 trainer, 2026-11-26, #490)', async () => {
        const unit = await qqiWithCursorOn('MKC');

        await unit.panel.clr();

        expect(Screen.read().rows('R').slice(1, 3)).toEqual(['REF:  MKC  ', 'RAD: 000.0°']);
        expect(Screen.read().rows('R')[3].slice(5, 9)).toBe(' 6.0');
        expect(Screen.read().status().right).toBe('CRSR'); // nothing waits for ENT
    });
});

// 3-50: the INT pages hold the named intersections. The KLN 89 trainer finds no coded approach fix (CF12, a terminal fix
// with a digit in its ident) on the INT page, but finds a named terminal fix (PEENA) like any intersection
describe('INT page terminal waypoints (#542)', () => {
    it('does not find a coded terminal intersection by its ident (CF12, the KLN 89 trainer, 2026-11-26, #542)', async () => {
        const unit = await bootUnit({facilities: [intersection('CF12', 47.5, 8.5, {airport: 'KPRC'})], position: {lat: 47, lon: 8}});
        await unit.panel.selectPage('R', 'INT  ');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'CF12');
        expect(Screen.read().rows('R')).toEqual([' CF12      ', '           ', 'CREATE NEW ', 'WPT AT:    ', 'USER POS?  ', 'PRES POS?  ']);
        expect(unit.errors).toEqual([]);
    });

    it('finds a named terminal intersection by its ident (PEENA, the KLN 89 trainer, 2026-11-28, #542)', async () => {
        const unit = await bootUnit({facilities: [intersection('PEENA', 47.5, 8.5, {airport: 'KOSH'})], position: {lat: 47, lon: 8}});
        await unit.panel.selectPage('R', 'INT  ');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'PEENA');
        // The INT page of PEENA at N 47°30' E 8°30', with no VOR in the database for a reference
        expect(Screen.read().rows('R')).toEqual([' PEENA     ', 'REF:  _____', 'RAD: ___._°', 'DIS:___._nm', "N 47°30.00'", "E  8°30.00'"]);
        expect(unit.errors).toEqual([]);
    });
});

// #569, as on the SUP page: a user intersection exactly at its reference has no radial (the KLN 89 trainer, 2026-12-05,
// on USR: the radial is dashed and the distance 0.0; the 89 has no user INT)
describe('stored user intersection at its reference VOR (#569)', () => {
    /** QQI lies exactly on MKC, the only VOR, so MKC is its reference */
    async function onReference(): Promise<HeadlessUnit> {
        const unit = await bootUnit({
            facilities: [mkc()], position: {lat: 47, lon: 8}, storage: savedUserWaypoints([{kind: 'int', ident: 'QQI', lat: 47.0, lon: 11.0}]),
        });
        await unit.panel.selectPage('R', 'INT  ');
        await vi.advanceTimersByTimeAsync(9000);
        return unit;
    }

    it('dashes the radial and shows the distance 0.0', async () => {
        await onReference();

        const rows = Screen.read().rows('R');
        expect(rows.slice(0, 3)).toEqual([' QQI       ', 'REF:  MKC  ', 'RAD: ___._°']);
        expect(rows[3].slice(5, 9)).toBe(' 0.0');
    });

    // With no radial nothing can move the waypoint: the typed 10.0 NM keeps its position
    it('keeps the position of the waypoint when a distance is typed', async () => {
        const unit = await onReference();
        await unit.panel.cursor('R');
        await unit.panel.cursorTo('R', '0.0'); // DIS
        expect(unit.panel.focused('R').row).toBe(3); // precondition: the DIS field
        await unit.panel.type('R', '0100');
        await unit.panel.ent();

        expect(unit.takeRejections()).toEqual([]);
        const [w] = userTuples(unit);
        expect([w[3], w[4]]).toEqual([47.0, 11.0]);
        expect(Screen.read().rows('R').slice(4)).toEqual(["N 47°00.00'", "E 11°00.00'"]);
    });

    // Sibling: a radial typed after it places the waypoint at the typed distance on that radial
    it('moves the waypoint once a radial is typed after the distance', async () => {
        const unit = await onReference();
        await unit.panel.cursor('R');
        await unit.panel.cursorTo('R', '0.0'); // DIS
        await unit.panel.type('R', '0100');
        await unit.panel.ent();
        await unit.panel.cursorTo('R', '___._'); // RAD
        await unit.panel.type('R', '0000');
        await unit.panel.ent();

        const p = pointFrom({lat: 47.0, lon: 11.0}, 0, 10.0);
        const [w] = userTuples(unit);
        expect(w[3]).toBeCloseTo(p.lat, 6);
        expect(w[4]).toBeCloseTo(p.lon, 6);
    });
});
