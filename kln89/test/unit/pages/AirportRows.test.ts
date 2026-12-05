import {describe, expect, it} from 'vitest';
import {AirportFacility, ApproachProcedure, BoundaryType, FacilityFrequency, FacilityFrequencyType, LodBoundary} from '@microsoft/msfs-sdk';
import {TimeStamp} from '@klncore/data/Time';
import {approachTexts, environmentText, frequencyRows, longestDay, zoneText} from '../../../src/pages/AirportRows';

const HOUR = 3600 * 1000;

/** An airspace as the search returns it: only the name and the type are read */
function boundary(name: string, type: BoundaryType): LodBoundary {
    return {facility: {name, type}} as unknown as LodBoundary;
}

function approaches(...types: number[]): ApproachProcedure[] {
    return types.map(approachType => ({name: 'APPROACH', approachType}) as unknown as ApproachProcedure);
}

describe('environmentText', () => {
    it('names each environment', () => {
        expect(environmentText([boundary('CHICAGO', BoundaryType.ClassB)])).toBe('CL B');
        expect(environmentText([boundary('LITTLE ROCK', BoundaryType.ClassC)])).toBe('CL C');
        expect(environmentText([boundary('SKOPJE TMA', BoundaryType.ClassD)])).toBe('TMA');
        expect(environmentText([boundary('SKOPJE CTA', BoundaryType.ClassD)])).toBe('CTA');
    });

    it('is blank without an airspace, and for one of no environment', () => {
        expect(environmentText([])).toBe('');
        expect(environmentText([boundary('ANTIGO', BoundaryType.ClassE)])).toBe('');
        expect(environmentText([boundary('SOMEWHERE', BoundaryType.ClassD)])).toBe('');
    });

    it('takes the strongest: CL B before CL C before TMA before CTA, in any order', () => {
        const b = boundary('B', BoundaryType.ClassB);
        const c = boundary('C', BoundaryType.ClassC);
        const tma = boundary('X TMA', BoundaryType.ClassE);
        const cta = boundary('X CTA', BoundaryType.ClassE);
        expect(environmentText([cta, tma, c, b])).toBe('CL B');
        expect(environmentText([b, c, tma, cta])).toBe('CL B');
        expect(environmentText([cta, c, tma])).toBe('CL C');
        expect(environmentText([tma, c, cta])).toBe('CL C');
        expect(environmentText([cta, tma])).toBe('TMA');
        expect(environmentText([tma, cta])).toBe('TMA');
    });

    it('never names a TRSA: the SDK has no such boundary type', () => {
        expect(Object.keys(BoundaryType).some(key => key.toUpperCase().includes('TRSA'))).toBe(false);
        expect(Object.values(BoundaryType).map(type => environmentText([boundary('NAMELESS', type as BoundaryType)])))
            .not.toContain('TRSA');
    });
});

describe('zoneText', () => {
    it('shows the standard offset and the daylight offset in parentheses', () => {
        //Now in daylight time: -5 with daylight time active is -6 standard
        expect(zoneText({utcOffset: -5 * HOUR, dstActive: true}, {utcOffset: -5 * HOUR, dstActive: true})).toBe('UTC-06(-05DT)');
        //Now in winter
        expect(zoneText({utcOffset: -6 * HOUR, dstActive: false}, {utcOffset: -5 * HOUR, dstActive: true})).toBe('UTC-06(-05DT)');
    });

    it('shows no parentheses where the longest day has no daylight time', () => {
        expect(zoneText({utcOffset: HOUR, dstActive: false}, {utcOffset: HOUR, dstActive: false})).toBe('UTC+01');
        expect(zoneText({utcOffset: 0, dstActive: false}, {utcOffset: 0, dstActive: false})).toBe('UTC+00');
        expect(zoneText({utcOffset: 10 * HOUR, dstActive: false}, {utcOffset: 10 * HOUR, dstActive: false})).toBe('UTC+10');
    });

    it('cuts a half-hour zone toward zero to the whole hour', () => {
        expect(zoneText({utcOffset: 5.5 * HOUR, dstActive: false}, {utcOffset: 5.5 * HOUR, dstActive: false})).toBe('UTC+05');
        expect(zoneText({utcOffset: -3.5 * HOUR, dstActive: false}, {utcOffset: -3.5 * HOUR, dstActive: false})).toBe('UTC-03');
        expect(zoneText({utcOffset: -2.5 * HOUR, dstActive: true}, {utcOffset: -2.5 * HOUR, dstActive: true})).toBe('UTC-03(-02DT)');
    });
});

describe('longestDay', () => {
    it('is June 21 of the year in the north and December 21 in the south', () => {
        const now = TimeStamp.createDate(2027, 1, 3);
        const north = longestDay(now, 34.7);
        expect([north.getYear(), north.getMonth(), north.getDate()]).toEqual([2027, 5, 21]);
        const south = longestDay(now, -33.6);
        expect([south.getYear(), south.getMonth(), south.getDate()]).toEqual([2027, 11, 21]);
    });
});

describe('approachTexts', () => {
    it('ILS with GPS for an ILS and an RNAV approach', () => {
        expect(approachTexts(approaches(ApproachType.APPROACH_TYPE_ILS, ApproachType.APPROACH_TYPE_RNAV))).toEqual({left: 'ILS', gps: true});
    });

    it('ILS without GPS for an ILS and a VOR approach', () => {
        expect(approachTexts(approaches(ApproachType.APPROACH_TYPE_VOR, ApproachType.APPROACH_TYPE_ILS))).toEqual({left: 'ILS', gps: false});
    });

    it('NP APR for any other approach, GPS for a GPS overlay', () => {
        expect(approachTexts(approaches(ApproachType.APPROACH_TYPE_VOR))).toEqual({left: 'NP APR', gps: false});
        expect(approachTexts(approaches(ApproachType.APPROACH_TYPE_LOCALIZER))).toEqual({left: 'NP APR', gps: false});
        expect(approachTexts(approaches(ApproachType.APPROACH_TYPE_GPS))).toEqual({left: 'NP APR', gps: true});
        expect(approachTexts(approaches(ApproachType.APPROACH_TYPE_RNAV))).toEqual({left: 'NP APR', gps: true});
        for (const type of [ApproachType.APPROACH_TYPE_NDB, ApproachType.APPROACH_TYPE_SDF, ApproachType.APPROACH_TYPE_LDA,
            ApproachType.APPROACH_TYPE_VORDME, ApproachType.APPROACH_TYPE_NDBDME, ApproachType.APPROACH_TYPE_LOCALIZER_BACK_COURSE]) {
            expect(approachTexts(approaches(type))).toEqual({left: 'NP APR', gps: false});
        }
    });

    it('NO APR without an approach', () => {
        expect(approachTexts([])).toEqual({left: 'NO APR', gps: false});
        //The sim's generated visual approaches (the SDK's AdditionalApproachType) and an unknown type are none
        expect(approachTexts(approaches(99, ApproachType.APPROACH_TYPE_UNKNOWN))).toEqual({left: 'NO APR', gps: false});
    });
});

/** An airport with the frequencies of the types given, at 120.5 MHz, each named by its type */
function withFrequencies(...types: [FacilityFrequencyType, string?][]): AirportFacility {
    const frequencies = types.map(([type, name]) => ({type, freqMHz: 120.5, name: name ?? ''}) as FacilityFrequency);
    return {frequencies} as unknown as AirportFacility;
}

describe('frequencyRows', () => {
    it('names each type of the sim in the four cells of 3-49', () => {
        const T = FacilityFrequencyType;
        const rows = frequencyRows(withFrequencies(
            [T.Multicom], [T.Unicom, 'TOWN UNICOM'], [T.Unicom, 'TOWN INFORMATION'], [T.CTAF], [T.Departure], [T.Center],
            [T.AWOS], [T.ASOS], [T.CPT], [T.GCO], [T.Clearance], [T.FSS], [99 as FacilityFrequencyType],
        ));
        expect(rows.map(row => row.substring(0, 4))).toEqual([
            'MCOM', 'UNIC', 'AFIS', 'CTAF', 'DEP ', 'CTR ', 'AWOS', 'ASOS', 'PTAX', 'CLR ', 'CLR ', 'RDO ', '    ',
        ]);
        expect(rows[0]).toBe('MCOM   120.50   ');
    });

    it('leaves out type 0, the ILS frequencies, and keeps the sim\'s order', () => {
        const T = FacilityFrequencyType;
        expect(frequencyRows(withFrequencies([T.Tower], [T.None], [T.ATIS]))).toEqual(['TWR    120.50   ', 'ATIS   120.50   ']);
        expect(frequencyRows(withFrequencies([T.None]))).toEqual([]);
    });
});
