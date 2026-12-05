import {describe, expect, it, vi} from 'vitest';
import {AirportFacility, FacilityFrequency, FacilityFrequencyType, ICAO} from '@microsoft/msfs-sdk';
import {bootUnit, settle} from '../../../harness/boot';
import {airport} from '@klncore/testing/navdata/builders';
import {Screen} from '../../../harness/render/screen';
import {savedFlightplan, savedUserWaypoints} from '../../../harness/storage';

/** A frequency as the sim's facility record carries it; airport() has no frequencies option, so the tests add them */
function freq(type: FacilityFrequencyType, freqMHz: number, name = ''): FacilityFrequency {
    return {name, icao: '', icaoStruct: ICAO.emptyValue(), freqMHz, freqBCD16: 0, type};
}

/** KAAA with the given frequencies, in the order the database holds them */
function withFreqs(...frequencies: FacilityFrequency[]): AirportFacility {
    return {...airport('KAAA', 47.1, 8.0), frequencies} as AirportFacility;
}

const FIVE = [
    freq(FacilityFrequencyType.ATIS, 125.55),
    freq(FacilityFrequencyType.Clearance, 119.85),
    freq(FacilityFrequencyType.Ground, 121.75),
    freq(FacilityFrequencyType.Tower, 118.35),
    freq(FacilityFrequencyType.CTAF, 118.35),
];

/** The V2 ICAO string of KAAA, as the unit stores the last active waypoint (setting activeWaypoint) */
const KAAA_ICAO = ICAO.valueToStringV2(ICAO.value('A', '', '', 'KAAA'));

describe('APT 4 page (characterization)', () => {
    it('shows the frequencies of an airport', async () => {
        const unit = await bootUnit({facilities: [withFreqs(...FIVE, freq(FacilityFrequencyType.Approach, 124.45))]});
        await unit.panel.selectPage('R', 'APT 4');

        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('R')).toMatchInlineSnapshot(`
          [
            " KAAA      ",
            "ATIS 125.55",
            "CLR  119.85",
            "GRND 121.75",
            "TWR  118.35",
            "CTAF 118.35",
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

    // The text is held by the spec test below; this pins the code's split into three rows
    it('splits the note for an airport without frequencies over three rows', async () => {
        const unit = await bootUnit({facilities: [withFreqs()]});
        await unit.panel.selectPage('R', 'APT 4');

        expect(Screen.read().rows('R')).toMatchInlineSnapshot(`
          [
            " KAAA      ",
            "           ",
            " COMM FREQ ",
            " DATA NOT  ",
            " AVAILABLE ",
            "           ",
          ]
        `);
    });

    // The guide's list of types has no entry for the sim's remote clearance (GCO) type; the label is the code's
    it.each([
        ['GCO', FacilityFrequencyType.GCO, 'CLR  122.20'],
    ])('labels the sim frequency type %s as the code chooses', async (_name, type, row) => {
        const unit = await bootUnit({facilities: [withFreqs(freq(type, 122.2))]});
        await unit.panel.selectPage('R', 'APT 4');

        expect(Screen.read().rows('R')[1]).toBe(row);
    });
});

describe('APT 4 page', () => {
    // 3-45, figure 3-138: one frequency per row, the type in four cells, a blank where a part-time frequency has its
    // asterisk (the sim has no part-time flag), the frequency in MHz with two decimals
    it('lists one frequency per row with its type (3-45)', async () => {
        const unit = await bootUnit({facilities: [withFreqs(...FIVE)]});
        await unit.panel.selectPage('R', 'APT 4');

        expect(Screen.read().rows('R')).toEqual([
            ' KAAA      ',
            'ATIS 125.55',
            'CLR  119.85',
            'GRND 121.75',
            'TWR  118.35',
            'CTAF 118.35',
        ]);
        expect(Screen.read().status().right).toBe('APT 4');
    });

    // 3-9, 3-10, figures 3-33 and 3-34, 3-45: an airport with more frequencies than one page holds has APT+4, and the
    // further APT 4 page lists the rest
    it('continues on a second APT 4 page after five frequencies (3-9, 3-45)', async () => {
        const unit = await bootUnit({facilities: [withFreqs(...FIVE, freq(FacilityFrequencyType.Approach, 124.45))]});
        await unit.panel.selectPage('R', 'APT 4');
        expect(Screen.read().status().right).toBe('APT+4');
        expect(Screen.read().rows('R')[5]).toBe('CTAF 118.35');

        await unit.panel.inner('R', 1);

        expect(Screen.read().status().right).toBe('APT+4');
        expect(Screen.read().rows('R')).toEqual([
            ' KAAA      ',
            'APR  124.45',
            '           ',
            '           ',
            '           ',
            '           ',
        ]);

        await unit.panel.inner('R', 1);
        expect(Screen.read().status().right).toBe('APT 5');
    });

    // 3-45: the abbreviations of the frequency types that have a counterpart among the sim's types (in the order of the
    // sim's enum)
    it.each([
        ['ATIS', FacilityFrequencyType.ATIS, 'ATIS'],
        ['Multicom', FacilityFrequencyType.Multicom, 'MCOM'],
        ['Unicom', FacilityFrequencyType.Unicom, 'UNIC'],
        ['CTAF', FacilityFrequencyType.CTAF, 'CTAF'],
        ['Ground', FacilityFrequencyType.Ground, 'GRND'],
        ['Tower', FacilityFrequencyType.Tower, 'TWR '],
        ['Clearance', FacilityFrequencyType.Clearance, 'CLR '],
        ['Approach', FacilityFrequencyType.Approach, 'APR '],
        ['Departure', FacilityFrequencyType.Departure, 'DEP '],
        ['Center', FacilityFrequencyType.Center, 'CTR '],
        ['AWOS', FacilityFrequencyType.AWOS, 'AWOS'],
        ['ASOS', FacilityFrequencyType.ASOS, 'ASOS'],
        ['CPT', FacilityFrequencyType.CPT, 'PTAX'],
    ])('labels the frequency type %s with its abbreviation (3-45)', async (_name, type, label) => {
        const unit = await bootUnit({facilities: [withFreqs(freq(type, 122.2))]});
        await unit.panel.selectPage('R', 'APT 4');

        expect(Screen.read().rows('R')[1]).toBe(`${label} 122.20`);
    });

    // 3-46: an airport without communication data shows that the data is not available
    it('says that no frequency data is available for an airport without frequencies (3-46)', async () => {
        const unit = await bootUnit({facilities: [withFreqs()]});
        await unit.panel.selectPage('R', 'APT 4');

        const text = Screen.read().rows('R').slice(1).join(' ').replace(/ +/g, ' ').trim();
        expect(text).toBe('COMM FREQ DATA NOT AVAILABLE');
        expect(Screen.read().status().right).toBe('APT 4');
    });

    // 5-16: a user airport cannot store frequencies, so its APT 4 page has none (3-46 gives the text)
    it('shows no frequencies for a user airport (5-16, 3-46)', async () => {
        const unit = await bootUnit({storage: savedUserWaypoints([{kind: 'apt', ident: 'UAPT', lat: 47.0, lon: 8.0}])});
        await unit.panel.selectPage('R', 'APT 1');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'UAPT');
        await unit.panel.cursor('R');
        await unit.panel.selectPage('R', 'APT 4');

        const rows = Screen.read().rows('R');
        expect(rows[0]).toBe(' UAPT      ');
        expect(rows.slice(1).join(' ').replace(/ +/g, ' ').trim()).toBe('COMM FREQ DATA NOT AVAILABLE');
    });

    // 3-45: HF frequencies (2000 kHz to 30000 kHz) are shown in kHz without a decimal point, 6547 for 6547 kHz
    it('shows an HF frequency in kHz without a decimal point (3-45, #267)', async () => {
        const unit = await bootUnit({facilities: [withFreqs(freq(FacilityFrequencyType.Center, 6.547))]});
        await unit.panel.selectPage('R', 'APT 4');

        expect(Screen.read().rows('R')[1].trim()).toMatch(/^CTR +6547$/);
    });

    // 3-45: the HF band runs from 2000 kHz to 30000 kHz inclusive, so its two ends show in kHz as well
    it.each([
        [2.0, 2000],
        [2.002, 2002], // 2.002 * 1000 is 2001.9999999999998 in floating point
        [29.999, 29999],
        [30.0, 30000],
    ])('shows the HF frequency of %s MHz as %s kHz (3-45)', async (freqMHz, kHz) => {
        const unit = await bootUnit({facilities: [withFreqs(freq(FacilityFrequencyType.Center, freqMHz))]});
        await unit.panel.selectPage('R', 'APT 4');

        expect(Screen.read().rows('R')[1].trim()).toMatch(new RegExp(`^CTR +${kHz}$`));
    });

    // 3-45: a VHF frequency keeps its decimal point and its two decimals, also beside an HF frequency on the page
    it('shows a VHF frequency in MHz beside an HF frequency (3-45)', async () => {
        const unit = await bootUnit({facilities: [withFreqs(freq(FacilityFrequencyType.Tower, 118.35), freq(FacilityFrequencyType.Center, 6.547), freq(FacilityFrequencyType.Ground, 121.75))]});
        await unit.panel.selectPage('R', 'APT 4');

        const shown = Screen.read().rows('R').slice(1, 4).map(r => r.trim());
        expect(shown[0]).toBe('TWR  118.35');
        expect(shown[1]).toMatch(/^CTR +6547$/);
        expect(shown[2]).toBe('GRND 121.75');
    });

    // The page of 3-45 gives no column for an HF value; the code starts it where a VHF frequency starts
    it('characterization: starts an HF frequency in the column of a VHF frequency', async () => {
        const unit = await bootUnit({facilities: [withFreqs(freq(FacilityFrequencyType.Center, 6.547))]});
        await unit.panel.selectPage('R', 'APT 4');

        expect(Screen.read().rows('R')[1].trim()).toBe('CTR  6547');
    });

    // 3-45, the sibling of the first HF test: the same HF frequency is listed with its type
    it('lists an HF frequency with its type (3-45)', async () => {
        const unit = await bootUnit({facilities: [withFreqs(freq(FacilityFrequencyType.Center, 6.547))]});
        await unit.panel.selectPage('R', 'APT 4');

        expect(Screen.read().rows('R')[1].slice(0, 4)).toBe('CTR ');
    });
});

describe('APT 4 page after power-on', () => {
    // 3-8, figure 3-26: when the last active waypoint was an airport, the right side shows its APT 4 page, with the
    // arrow when the airport is still the active waypoint (3-45). FPL 0 KBBB to KAAA makes KAAA active.
    it('shows the frequencies of the last active airport on APT 4 (3-8, 3-45)', async () => {
        const kbbb = airport('KBBB', 47.3, 8.0);
        const unit = await bootUnit({
            facilities: [withFreqs(freq(FacilityFrequencyType.Unicom, 122.8)), kbbb],
            storage: {activeWaypoint: KAAA_ICAO, ...savedFlightplan(0, [kbbb, withFreqs()])},
        });
        await settle(unit);

        expect(Screen.read().status().right).toBe('APT 4');
        expect(Screen.read().rows('R').slice(0, 2)).toEqual(['›KAAA      ', 'UNIC 122.80']);
    });
});

describe('APT 4 page while scanning', () => {
    // 3-45: the arrow marks the active airport also when the scan knob brings it up. FPL 0 KAAA to KBBB, with the
    // aircraft nearer to KBBB, makes KBBB active, and APT 4 opens on KAAA, the first airport of the scan list.
    it('shows the arrow after a scan to the active airport (3-45)', async () => {
        const kaaa = airport('KAAA', 47.3, 8.0);
        const kbbb = airport('KBBB', 47.1, 8.0);
        const unit = await bootUnit({facilities: [kaaa, kbbb], position: {lat: 47.0, lon: 8.0}, storage: savedFlightplan(0, [kaaa, kbbb])});
        await settle(unit);
        await unit.panel.selectPage('R', 'APT 4');
        expect(Screen.read().rows('R')[0]).toBe(' KAAA      ');

        await unit.panel.scan();
        await unit.panel.inner('R', 1);
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.scan();

        expect(Screen.read().rows('R')[0]).toBe('›KBBB      ');
        expect(unit.errors).toEqual([]);
    });
});

describe('APT 4 page, flight service and AFIS labels', () => {
    // 3-45 lists RDO (radio) and AFIS among the types. The sim check of 2026-11-25 (design doc
    // docs/superpowers/specs/2026-11-25-apt-page-fixes-design.md) found that the SDK's FSS type carries the US flight
    // service stations and the radio services of Europe and Canada, never AFIS, while AFIS services arrive as Unicom with
    // a name ending in INFORMATION (LFOV LAVAL INFORMATION). US Unicom frequencies are named after the airport.
    it.each([
        ['FSS', 'COLUMBUS', 'RDO  122.20', FacilityFrequencyType.FSS],
        ['FSS', 'LONDON RADIO', 'RDO  122.20', FacilityFrequencyType.FSS],
        ['Unicom', 'LAVAL INFORMATION', 'AFIS 122.20', FacilityFrequencyType.Unicom],
        ['Unicom', 'OSHKOSH', 'UNIC 122.20', FacilityFrequencyType.Unicom],
        ['Unicom', '', 'UNIC 122.20', FacilityFrequencyType.Unicom],
        ['CTAF', 'CAMDEN INFORMATION', 'CTAF 122.20', FacilityFrequencyType.CTAF],
    ])('labels a %s frequency named "%s" as %s (3-45, #481)', async (_name, name, row, type) => {
        const unit = await bootUnit({facilities: [withFreqs(freq(type, 122.2, name))]});
        await unit.panel.selectPage('R', 'APT 4');

        expect(Screen.read().rows('R')[1]).toBe(row);
    });
});

describe('APT 4 page on a change of airport', () => {
    /** KAAA with six frequencies on its second APT 4 page; the scan knob then moves on to KBBB */
    async function scanFromSecondPage(kbbbFreqs: FacilityFrequency[]) {
        const kaaa = {...airport('KAAA', 47.1, 8.0), frequencies: [...FIVE, freq(FacilityFrequencyType.Approach, 124.45)]} as AirportFacility;
        const kbbb = {...airport('KBBB', 47.2, 8.0), frequencies: kbbbFreqs} as AirportFacility;
        const unit = await bootUnit({facilities: [kaaa, kbbb], position: {lat: 47.0, lon: 8.0}});
        await unit.panel.selectPage('R', 'APT 4');
        await unit.panel.inner('R', 1);
        expect(Screen.read().rows('R')[1]).toBe('APR  124.45'); // the second page of KAAA

        await unit.panel.scan();
        await unit.panel.inner('R', 1);
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.scan();
        return unit;
    }

    // 3-45: the frequency list starts at its first page for the airport scanned to, as APT 3 does for its runway list
    it('shows the first frequency page of the airport scanned to (3-45, #474)', async () => {
        const unit = await scanFromSecondPage([freq(FacilityFrequencyType.Tower, 118.35)]);

        expect(Screen.read().rows('R')[0]).toBe(' KBBB      ');
        expect(Screen.read().rows('R')[1]).toBe('TWR  118.35');
        expect(Screen.read().status().right).toBe('APT 4');
        expect(unit.errors).toEqual([]);
    });

    // 3-46: the note is shown also when the scan came from a later page of an airport with frequencies
    it('shows the note of an airport without frequencies after a scan from a later page (3-46, #474)', async () => {
        await scanFromSecondPage([]);

        const text = Screen.read().rows('R').slice(1).join(' ').replace(/ +/g, ' ').trim();
        expect(text).toBe('COMM FREQ DATA NOT AVAILABLE');
        expect(Screen.read().status().right).toBe('APT 4');
    });
});
