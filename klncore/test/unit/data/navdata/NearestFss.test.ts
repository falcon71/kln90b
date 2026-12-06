import {describe, expect, it} from 'vitest';
import {AirportFacility, FacilityFrequency, FacilityFrequencyType, ICAO} from '@microsoft/msfs-sdk';
import {fssNameLines, nearestFssContacts} from '../../../../src/data/navdata/NearestFss';
import {NearestWpt} from '../../../../src/data/navdata/NearestList';
import {airport} from '../../../../testing/navdata/builders';

// The facilities and station names below are invented. How the sim delivers the contacts (FSS-type frequencies, AFIS
// as Unicom named ... INFORMATION) is in kln90b/docs/superpowers/specs/2026-11-27-oth1-nearest-fss-design.md.

function freq(type: FacilityFrequencyType, freqMHz: number, name = ''): FacilityFrequency {
    return {name, icao: '', icaoStruct: ICAO.emptyValue(), freqMHz, freqBCD16: 0, type};
}

const fss = (name: string, freqMHz: number) => freq(FacilityFrequencyType.FSS, freqMHz, name);

/** An airport with the frequencies in database order; region K1 is in the US */
function apt(ident: string, region: string, ...frequencies: FacilityFrequency[]): AirportFacility {
    return {...airport(ident, 47, 8, {region}), frequencies} as AirportFacility;
}

/** The nearest list, sorted by distance as AirportNearestList keeps it */
function list(...airports: AirportFacility[]): NearestWpt<AirportFacility>[] {
    return airports.map((facility, index) => ({facility, distance: 5 + index * 10, bearingToTrue: 0, index}));
}

// KLN 90B 3-52: the points of contact with a flight service station, or with an INF or RDO service, nearest first, each with one
// to four frequencies; HF frequencies have no decimal point
describe('nearestFssContacts (KLN 90B 3-52)', () => {
    it('counts FSS, RDO and INF services, nearest first', () => {
        expect(nearestFssContacts(list(
            apt('CYAA', 'CY', fss('MAPLETON RADIO', 126.0)),
            apt('LFAA', 'LF', freq(FacilityFrequencyType.Unicom, 118.5, 'VERNAC INFORMATION')),
        ))).toEqual([
            {station: 'MAPLETON', service: 'RDO', frequencies: ['126.00']},
            {station: 'VERNAC', service: 'INF', frequencies: ['118.50']},
        ]);
    });

    it('leaves out a plain Unicom and the other frequency types', () => {
        expect(nearestFssContacts(list(apt('KAAA', 'K1',
            freq(FacilityFrequencyType.Unicom, 122.8, 'KAAA AIRPORT'),
            freq(FacilityFrequencyType.Tower, 118.3, 'KAAA'),
            freq(FacilityFrequencyType.CTAF, 122.9, 'KAAA'),
            freq(FacilityFrequencyType.ATIS, 125.5, 'KAAA'),
        )))).toEqual([]);
    });

    it('has no contact for an empty nearest list', () => {
        expect(nearestFssContacts([])).toEqual([]);
    });

    it('ranks the contacts by the distance of their airports', () => {
        const contacts = nearestFssContacts(list(apt('KAAA', 'K1', fss('ZULU', 122.2)), apt('KAAB', 'K1', fss('ALPHA', 122.3))));
        expect(contacts.map(c => c.station)).toEqual(['ZULU', 'ALPHA']);
    });

    it('lists at most four frequencies, the first ones in database order', () => {
        const six = [122.1, 122.2, 122.3, 122.4, 122.5, 122.6].map(f => fss('ECHO', f));
        expect(nearestFssContacts(list(apt('KAAA', 'K1', ...six)))[0].frequencies).toEqual(['122.10', '122.20', '122.30', '122.40']);
    });

    it('shows an HF frequency in kHz', () => {
        expect(nearestFssContacts(list(apt('PAAA', 'PA', fss('ARCTIC', 5.68))))[0].frequencies).toEqual(['5680']);
    });
});

// How the sim's frequency entries become contacts. The service of a bare name (FSS in the US, RDO elsewhere, by
// getCountry) is the maintainer's ruling of 2026-11-27; the grouping by name is the design's
describe('nearestFssContacts, the rules for the sim data (characterization)', () => {
    it('names a bare US station FSS with its frequencies in database order', () => {
        expect(nearestFssContacts(list(apt('KAAA', 'K1', fss('BRAMBLE', 122.6), fss('BRAMBLE', 122.2))))).toEqual([
            {station: 'BRAMBLE', service: 'FSS', frequencies: ['122.60', '122.20']},
        ]);
    });

    it('names a bare station outside the US RDO', () => {
        expect(nearestFssContacts(list(apt('ESAA', 'ES', fss('NORDVIK', 123.65))))).toEqual([
            {station: 'NORDVIK', service: 'RDO', frequencies: ['123.65']},
        ]);
    });

    it('keeps the RADIO rule at a US airport', () => {
        expect(nearestFssContacts(list(apt('KAAA', 'K1', fss('BIGTOWN RADIO', 126.0))))).toEqual([
            {station: 'BIGTOWN', service: 'RDO', frequencies: ['126.00']},
        ]);
    });

    // CLAUDE.md: the unit shows only A-Z 0-9 space - from the database (data/Text.ts)
    it('drops the characters the unit cannot show from the name', () => {
        expect(nearestFssContacts(list(apt('KAAA', 'K1', fss("ST. ANSELM (NORTH)", 122.2), fss("PORT-D'ARC RADIO", 122.3))))).toEqual([
            {station: 'ST ANSELM NORTH', service: 'FSS', frequencies: ['122.20']},
            {station: 'PORT-DARC', service: 'RDO', frequencies: ['122.30']},
        ]);
    });

    it('makes one contact per name at an airport, in order of first appearance', () => {
        expect(nearestFssContacts(list(apt('PAAA', 'PA', fss('SPRUCE', 122.2), fss('TALUSK', 134.95), fss('SPRUCE', 123.6))))).toEqual([
            {station: 'SPRUCE', service: 'FSS', frequencies: ['122.20', '123.60']},
            {station: 'TALUSK', service: 'FSS', frequencies: ['134.95']},
        ]);
    });

    it('counts a name at several airports once, at the nearest, with the frequencies of that airport only', () => {
        expect(nearestFssContacts(list(apt('PAAA', 'PA', fss('SPRUCE', 122.2)), apt('PAAB', 'PA', fss('SPRUCE', 123.6))))).toEqual([
            {station: 'SPRUCE', service: 'FSS', frequencies: ['122.20']},
        ]);
    });

    it('lists a repeated frequency once', () => {
        expect(nearestFssContacts(list(apt('KAAA', 'K1', fss('ECHO', 122.2), fss('ECHO', 122.2))))[0].frequencies).toEqual(['122.20']);
    });

    it('names a contact without a name by its service alone', () => {
        expect(nearestFssContacts(list(apt('KAAA', 'K1', fss('', 122.2))))).toEqual([
            {station: '', service: 'FSS', frequencies: ['122.20']},
        ]);
    });
});

// KLN 90B figures 3-160 and 3-161: the name and the service type fill lines 1 and 2 of the 11-column half page
describe('fssNameLines (KLN 90B 3-52)', () => {
    it.each([
        ['ELMWOOD', 'FSS', ['ELMWOOD FSS', '']],
        ['FT HOLLOW', 'FSS', ['FT HOLLOW', 'FSS']],
        ['PINE LOOKOUT', 'RDO', ['PINE', 'LOOKOUT RDO']],
        ['', 'FSS', ['FSS', '']],
    ] as const)('wraps %s %s word by word', (station, service, lines) => {
        expect(fssNameLines({station, service, frequencies: []})).toEqual(lines);
    });
});

// The guide shows no name too long for two lines; how it is cut is the design's choice
describe('fssNameLines, names too long (characterization)', () => {
    it('cuts the station, not the service, when the name does not fit', () => {
        expect(fssNameLines({station: 'GRAND HOLLOWAY', service: 'FSS', frequencies: []})).toEqual(['GRAND', 'HOLLOWA FSS']);
    });

    it('cuts a word longer than a line to 11 characters', () => {
        expect(fssNameLines({station: 'NORTHWESTERNLY', service: 'RDO', frequencies: []})).toEqual(['NORTHWESTER', 'RDO']);
    });
});
