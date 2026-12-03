import {describe, expect, it, vi} from 'vitest';
import {AirportFacility, FacilityFrequency, FacilityFrequencyType, ICAO, RunwaySurfaceType} from '@microsoft/msfs-sdk';
import {bootUnit, HeadlessUnit, NEAREST_SEARCH_WAIT_MS} from '../../../harness/boot';
import {airport} from '../../../harness/navdata/builders';
import {Screen} from '../../../harness/render/screen';
import {SURFACE_HRD} from '../../../../kln90b/settings/KLN90BUserSettings';

// 3-52, figures 3-160 and 3-161: OTH 1 shows the two nearest points of contact with a flight service station (or an RDO
// or INF service), one per page: the name and the service type on lines 1 and 2, one to four frequencies below. The
// contacts come from the airports of the nearest airport list (#534). The facilities are invented; the aircraft is at
// the boot's default position, 47 N 8 E.

function freq(type: FacilityFrequencyType, freqMHz: number, name: string): FacilityFrequency {
    return {name, icao: '', icaoStruct: ICAO.emptyValue(), freqMHz, freqBCD16: 0, type};
}

function apt(ident: string, lat: number, region: string, frequencies: FacilityFrequency[], surface?: RunwaySurfaceType): AirportFacility {
    return {...airport(ident, lat, 8, {region, surface}), frequencies} as AirportFacility;
}

/** NORDVIK RDO 6 NM north, VERNAC INF 12 NM north on grass. The service labels are the abbreviations of the 3-52 note */
const TWO_CONTACTS = [
    apt('ESAA', 47.1, 'ES', [freq(FacilityFrequencyType.FSS, 123.65, 'NORDVIK')]),
    apt('LFAA', 47.2, 'LF', [freq(FacilityFrequencyType.Unicom, 118.5, 'VERNAC INFORMATION')], RunwaySurfaceType.Grass),
];

async function bootWithSearch(facilities: AirportFacility[]): Promise<HeadlessUnit> {
    const unit = await bootUnit({facilities});
    await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
    return unit;
}

const EMPTY = ['NO NEAREST ', 'FSS        ', '           ', '           ', '           ', '           '];

describe('OTH 1 page, nearest FSS (3-52)', () => {
    // The text of the empty page is that of the real unit in https://www.youtube.com/shorts/9We5fcd2-VE
    it('shows NO NEAREST FSS without a contact among the nearest airports', async () => {
        const unit = await bootWithSearch([apt('KAAA', 47.1, 'K1', [freq(FacilityFrequencyType.Tower, 118.3, 'KAAA')])]);
        await unit.panel.selectPage('L', 'OTH 1');

        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('L')).toEqual(EMPTY);
        expect(Screen.read().leftName()).toBe('OTH 1');
    });

    it('shows NO NEAREST FSS before the first nearest search', async () => {
        const unit = await bootUnit({facilities: TWO_CONTACTS});
        await unit.panel.selectPage('L', 'OTH 1');

        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('L')).toEqual(EMPTY);
    });

    it('shows one contact with its name over two lines and its frequencies right-aligned (figure 3-161)', async () => {
        const unit = await bootWithSearch([apt('KAAA', 47.1, 'K1', [
            freq(FacilityFrequencyType.FSS, 122.2, 'FT HOLLOW'),
            freq(FacilityFrequencyType.FSS, 122.55, 'FT HOLLOW'),
        ])]);
        await unit.panel.selectPage('L', 'OTH 1');

        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('L')).toEqual(['FT HOLLOW  ', 'FSS        ', '     122.20', '     122.55', '           ', '           ']);
        expect(Screen.read().leftName()).toBe('OTH 1');
    });

    it('shows two contacts on two pages, nearest first', async () => {
        const unit = await bootWithSearch(TWO_CONTACTS);
        await unit.panel.selectPage('L', 'OTH 1');

        expect(Screen.read().leftName()).toBe('OTH+1');
        expect(Screen.read().rows('L')).toEqual(['NORDVIK RDO', '           ', '     123.65', '           ', '           ', '           ']);

        await unit.panel.inner('L', 1);
        expect(Screen.read().leftName()).toBe('OTH+1');
        expect(Screen.read().rows('L')).toEqual(['VERNAC INF ', '           ', '     118.50', '           ', '           ', '           ']);

        await unit.panel.inner('L', 1);
        expect(Screen.read().leftName()).toBe('OTH 2');
        expect(unit.errors).toEqual([]);
    });

    it('shows the second contact when turned back from OTH 2', async () => {
        const unit = await bootWithSearch(TWO_CONTACTS);
        await unit.panel.selectPage('L', 'OTH 2');
        await unit.panel.inner('L', -1);

        expect(unit.errors).toEqual([]);
        expect(Screen.read().leftName()).toBe('OTH+1');
        expect(Screen.read().rows('L')[0]).toBe('VERNAC INF ');
    });

    it('shows only the two nearest of three contacts', async () => {
        const unit = await bootWithSearch([...TWO_CONTACTS, apt('KAAC', 47.3, 'K1', [freq(FacilityFrequencyType.FSS, 122.3, 'TALUSK')])]);
        await unit.panel.selectPage('L', 'OTH 1');
        await unit.panel.inner('L', 1);
        expect(Screen.read().rows('L')[0]).toBe('VERNAC INF ');

        await unit.panel.inner('L', 1);
        expect(Screen.read().leftName()).toBe('OTH 2');
        expect(unit.errors).toEqual([]);
    });
});

// The guide does not say what happens when a contact goes while its page is shown; the page follows the list, as CTR 2
// does with its waypoints (#301)
describe('OTH 1 page, a changing nearest list (characterization)', () => {
    it('goes back to the first contact when the second one leaves the nearest list while it is shown', async () => {
        const unit = await bootWithSearch(TWO_CONTACTS);
        await unit.panel.selectPage('L', 'OTH 1');
        await unit.panel.inner('L', 1);
        expect(Screen.read().rows('L')[0]).toBe('VERNAC INF ');

        //SET 6 (3-41): hard surfaces only, which drops the grass field of VERNAC from the list
        unit.props.userSettings.getSetting('nearestAptSurface').set(SURFACE_HRD);
        unit.props.nearestLists.aptNearestList.updateFilters();
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);

        expect(unit.errors).toEqual([]);
        expect(Screen.read().leftName()).toBe('OTH 1');
        expect(Screen.read().rows('L')).toEqual(['NORDVIK RDO', '           ', '     123.65', '           ', '           ', '           ']);
    });
});
