import {describe, expect, it} from 'vitest';
import {FixTypeFlags, GeoPoint} from '@microsoft/msfs-sdk';
import {KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {airport, intersection} from '@klncore/testing/navdata/builders';
import {approach, Leg, sid, star} from '@klncore/testing/navdata/procedures';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {SidStar} from '../../../../src/data/navdata/SidStar';
import {
    formatApproachListName,
    formatApproachName,
    KLN90B_PROCEDURE_NAMES,
} from '../../../../src/data/navdata/ProcedureTexts';

const kprc = airport('KPRC', 47.0, 8.0);
const iafaa = intersection('IAFAA', 47.4, 7.6);
const ifaaa = intersection('IFAAA', 47.3, 7.7);
const fafaa = intersection('FAFAA', 47.2, 7.8);
const mapaa = intersection('MAPAA', 47.05, 7.95);
const misaa = intersection('MISAA', 46.9, 8.1);
const mahaa = intersection('MAHAA', 46.8, 8.2);
const depaa = intersection('DEPAA', 47.05, 8.0);
const comaa = intersection('COMAA', 47.2, 8.1);
const comab = intersection('COMAB', 47.4, 8.3);
const trnaa = intersection('TRNAA', 47.6, 8.5);
const trnab = intersection('TRNAB', 47.8, 8.7);
const FAR = {lat: 48, lon: 9};

const sidStar = () =>
    new SidStar(new MemoryFacilityClient([kprc, iafaa, ifaaa, fafaa, mapaa, misaa, mahaa, depaa, comaa, comab, trnaa, trnab]) as any,
                {coords: new GeoPoint(FAR.lat, FAR.lon)} as any, KLN90B_PROCEDURE_NAMES);

describe('the approach names of the KLN 90B', () => {
    const RNAV = ApproachType.APPROACH_TYPE_RNAV, GPS = ApproachType.APPROACH_TYPE_GPS, VOR = ApproachType.APPROACH_TYPE_VOR,
        VORDME = ApproachType.APPROACH_TYPE_VORDME, NDB = ApproachType.APPROACH_TYPE_NDB, NDBDME = ApproachType.APPROACH_TYPE_NDBDME;
    const app = (type: ApproachType, runway: string, suffix?: string) => approach({type, runway, suffix, final: [Leg.IF(fafaa)]});
    const listName = (type: ApproachType, runway: string, suffix?: string) => formatApproachListName(app(type, runway, suffix));
    const header = (type: ApproachType, runway: string, suffix?: string, apt = kprc) => formatApproachName(app(type, runway, suffix), apt);
    // Invented positions; the idents are the airports the evidence names
    const krno = airport('KRNO', 39.5, -119.8), ksmo = airport('KSMO', 34.0, -118.5),
        kaas = airport('KAAS', 46.0, -100.0), ktrk = airport('KTRK', 39.3, -120.1);

    // krno-iap-list.jpg (photo of a real unit, maintainer's "gps search" folder): the APT 8 list of KRNO shows RNAV 17L,
    // 17R, 35L and 35R. These are the X approaches, the only ones the unit can fly; the others are filtered out. The
    // suffix is not shown.
    it('lists an RNAV approach with a runway without its suffix', () => {
        expect(['17L', '17R', '35L', '35R'].map(r => listName(RNAV, r, 'X'))).toEqual(['RNAV 17L', 'RNAV 17R', 'RNAV 35L', 'RNAV 35R']);
    });

    // krno-r35l-list.jpg (photo of a real unit): the header of RNAV 35L at KRNO is R35L-KRNO, without the suffix.
    it('titles an RNAV approach with a runway without its suffix', () => {
        expect(header(RNAV, '35L', 'X', krno)).toBe('R35L-KRNO');
    });

    // 6-5: the approach header is the first letter of the approach type, the runway, a dash and the airport (figure 6-8
    // shows V25R-KLAX, figure 6-24 is a VOR RWY 12 approach).
    it.each([
        ['VOR 25R', VOR, '25R', 'V25R-KPRC'],
        ['NDB 24L', NDB, '24L', 'N24L-KPRC'],
        ['RNAV 15C', RNAV, '15C', 'R15C-KPRC'],
    ])('names the %s approach', (_n, type, runway, expected) => {
        expect(header(type, runway)).toBe(expected);
    });

    // 3-49, figure 3-149: an approach without a runway is listed as VOR-A.
    it('lists a VOR approach without a runway with its suffix', () => {
        expect(listName(VOR, '', 'A')).toBe('VOR-A   ');
    });

    // AVsoftech KLN 90B trainer, checked by the maintainer on 2026-10-22. It is third-party and does not count as
    // evidence (test/README.md).
    describe('(characterization, AVsoftech KLN 90B trainer, 2026-10-22)', () => {
        it('names a GPS approach with G', () => {
            expect(listName(GPS, '27')).toBe('GPS  27 ');
            expect(header(GPS, '27')).toBe('G27-KPRC');
        });

        it('names a VOR/DME approach with a runway VORD and D', () => {
            expect(listName(VORDME, '12')).toBe('VORD 12 ');
            expect(header(VORDME, '12')).toBe('D12-KPRC');
        });

        it('names a VOR/DME approach without a runway like a VOR approach (KAAS VOR/DME-A)', () => {
            expect(listName(VORDME, '', 'A')).toBe('VOR-A   ');
            expect(header(VORDME, '', 'A', kaas)).toBe('VOR-A-KAAS');
        });

        it('names an RNAV approach without a runway RNV and the suffix, without a dash (KTRK RNAV-A)', () => {
            expect(listName(RNAV, '', 'A')).toBe('RNVA    ');
            expect(header(RNAV, '', 'A', ktrk)).toBe('RNVA-KTRK');
        });

        it('names an NDB approach without a runway NDB-B', () => {
            expect(listName(NDB, '', 'B')).toBe('NDB-B   ');
        });
    });

    describe('(characterization, no source)', () => {
        // The trainer showed only the list name NDB-B; the header is by analogy with VOR-A-KAAS
        it('titles an NDB approach without a runway NDB-B and the airport', () => {
            expect(header(NDB, '', 'B')).toBe('NDB-B-KPRC');
        });

        // Only RNAV has a photo (krno-r35l-list.jpg); the drop of the suffix for the other types follows the rule
        it('drops the suffix of a VOR approach with a runway', () => {
            expect(listName(VOR, '25R', 'Y')).toBe('VOR  25R');
            expect(header(VOR, '25R', 'Y')).toBe('V25R-KPRC');
        });

        // What the code does: isApproachRecognized filters such a type out before any caller, so this is no claim about
        // the real unit
        it('throws for a type it does not name', () => {
            expect(() => listName(ApproachType.APPROACH_TYPE_ILS, '27')).toThrow();
            expect(() => header(ApproachType.APPROACH_TYPE_ILS, '27')).toThrow();
        });

        it('keeps the zero of a runway below 10', () => {
            // No source for the zero
            expect(listName(VOR, '09')).toBe('VOR  09 ');
            expect(header(VOR, '09')).toBe('V09-KPRC');
        });

        // By analogy with RNVA; no runway-less GPS approach is in the trainer's database
        it('names a GPS approach without a runway GPS and the suffix, without a dash', () => {
            expect(listName(GPS, '', 'A')).toBe('GPSA    ');
            expect(header(GPS, '', 'A')).toBe('GPSA-KPRC');
        });

        // The maintainer's ruling (#60): NDB/DME is named like NDB
        it('names an NDB/DME approach like an NDB approach', () => {
            expect(listName(NDBDME, '33')).toBe('NDB  33 ');
            expect(header(NDBDME, '33')).toBe('N33-KPRC');
            expect(listName(NDBDME, '', 'C')).toBe('NDB-C   ');
        });

        // Nobody knows what the real unit shows for such a pair. This is only what the rule produces, a guess with no
        // evidence, and the pilot cannot tell the two apart.
        it('names KSMO RNAV 03 Y and Z alike', () => {
            expect([listName(RNAV, '03', 'Y'), listName(RNAV, '03', 'Z')]).toEqual(['RNAV 03 ', 'RNAV 03 ']);
            expect([header(RNAV, '03', 'Y', ksmo), header(RNAV, '03', 'Z', ksmo)]).toEqual(['R03-KSMO', 'R03-KSMO']);
        });

        it('names an approach without a runway and without a suffix by its type word alone', () => {
            expect(listName(VOR, '')).toBe('VOR     ');
            expect(header(VOR, '')).toBe('VOR-KPRC');
            expect(listName(RNAV, '')).toBe('RNV     ');
            expect(listName(NDB, '')).toBe('NDB     ');
            expect(listName(GPS, '')).toBe('GPS     ');
        });
    });
});

describe('the display names of the converted procedures of the KLN 90B', () => {
    // 6-5: the header V25R-KLAX stands above the approach waypoints on FPL 0 (figure 6-8). An approach with a runway
    // shows no suffix (krno-r35l-list.jpg).
    it('names the legs of an approach by its header', async () => {
        const rnav27 = approach({
            type: ApproachType.APPROACH_TYPE_RNAV, runway: '27L', suffix: 'Y', name: 'RNAV 27L Y',
            transitions: [{name: 'IAFAA', legs: [Leg.IF(iafaa, FixTypeFlags.IAF), Leg.TF(ifaaa)]}],
            final: [Leg.IF(ifaaa, FixTypeFlags.IF), Leg.TF(fafaa, FixTypeFlags.FAF), Leg.TF(mapaa, FixTypeFlags.MAP)],
            missed: [Leg.CA(270), Leg.DF(misaa), Leg.TF(mahaa, FixTypeFlags.MAHP)],
        });
        const legs = await sidStar().getKLNApproachLegList(kprc, rnav27, rnav27.transitions[0]);
        expect(legs.map(l => l.procedure!.displayName)).toEqual(Array(6).fill('R27L-KPRC'));
    });

    // 6-21: the header of a SID is the name followed by -SID (figures 6-35 to 6-38).
    it('names the legs of a SID by its name and -SID', async () => {
        const departure = sid('PORT9', {
            runways: [{runway: '01L', legs: [Leg.CA(10), Leg.CF(depaa, 350)]}],
            common: [Leg.DF(comaa), Leg.TF(comab)],
            transitions: [{name: 'TRNAB', legs: [Leg.IF(comab), Leg.TF(trnaa), Leg.TF(trnab)]}],
        });
        const legs = await sidStar().getKLNProcedureLegList(kprc, departure, KLNLegType.SID, departure.runwayTransitions[0], departure.enRouteTransitions[0]);
        expect(legs.map(l => l.procedure!.displayName)).toEqual(Array(5).fill('PORT9-SID'));
    });

    // 6-23: the header of a STAR is the name, a dash and the STAR glyph (figures 6-41 to 6-43; Æ in the font,
    // docs/architecture.md).
    it('names the legs of a STAR by its name and the STAR glyph', async () => {
        const arrival = star('ARRV4', {
            transitions: [{name: 'TRNAB', legs: [Leg.IF(trnab), Leg.TF(trnaa), Leg.TF(comab)]}],
            common: [Leg.IF(comab), Leg.TF(comaa)],
            runways: [],
        });
        const legs = await sidStar().getKLNProcedureLegList(kprc, arrival, KLNLegType.STAR, null, arrival.enRouteTransitions[0]);
        expect(legs.map(l => l.procedure!.displayName)).toEqual(Array(4).fill('ARRV4-Æ'));
    });
});
