import {describe, expect, it, vi} from 'vitest';
import {ICAO, VorClass, VorType} from '@microsoft/msfs-sdk';
import {OneTimeMessage} from '../../../../kln90b/data/MessageHandler';
import {bootUnit, HeadlessUnit, NEAREST_SEARCH_WAIT_MS} from '../../../harness/boot';
import {vor} from '../../../harness/navdata/builders';
import {Screen} from '../../../harness/render/screen';
import {blinkCycle} from '../../../harness/render/blink';

/** The first two rows of the right half page: ident row and name row */
function identAndName(): string[] {
    return Screen.read().rows('R').slice(0, 2);
}

describe('VOR page with duplicate idents (d3228dd)', () => {
    // 3-21: the scan knob steps through every VOR in alphanumeric order. Two VORs share the ident ABC in different
    // regions; neither may be skipped, and the facility the unit picks for a typed ident must be the first of them
    // in the list order (region K1 before K2, the code's own order for equal idents). The names tell them apart.
    it('selects and scans through both VORs with the ident ABC', async () => {
        const unit = await bootUnit({
            // Database order: the K2 VOR comes first, so a search result that is not sorted by region shows ABC SOUTH
            facilities: [
                vor('ABC', 47.3, 8.3, {region: 'K2', name: 'ABC SOUTH', frequencyMHz: 117.0}),
                vor('ABC', 47.2, 8.2, {region: 'K1', name: 'ABC NORTH', frequencyMHz: 116.0}),
                vor('ABD', 47.1, 8.1),
            ],
        });
        await unit.panel.selectPage('R', 'VOR  ');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'ABC'); // the fresh page shows ABC SOUTH already, so the helper makes the unit search
        await unit.panel.cursor('R');
        expect(identAndName()).toEqual([' ABC D     ', 'ABC NORTH  ']);

        await unit.panel.scan();
        await unit.panel.inner('R', 1);
        expect(identAndName()).toEqual([' ABC D     ', 'ABC SOUTH  ']);

        // Another scan step within 350 ms would speed the scan up (WaypointPage SPEEDSTEP)
        await vi.advanceTimersByTimeAsync(400);
        await unit.panel.inner('R', 1);
        expect(identAndName()).toEqual([' ABD D     ', 'ABD        ']);
        expect(unit.errors).toEqual([]);
    });
});

describe('VOR page scan after a waypoint that does not load', () => {
    // 3-21: the scan knob steps through the list. One waypoint that does not load (a user waypoint deleted while the scan
    // ran, a facility call that fails) must not stop the scan on the page for good
    it('scans on after a scan step whose waypoint did not load (#429)', async () => {
        const unit = await bootUnit({facilities: [vor('ABC', 47.1, 8.1), vor('ABD', 47.2, 8.2), vor('ABE', 47.3, 8.3)], position: {lat: 47, lon: 8}});
        await unit.panel.selectPage('R', 'VOR  ');
        expect(identAndName()[0]).toBe(' ABC D     '); // Precondition: the page starts on the first VOR
        await unit.panel.scan();
        const failure = new Error('the facility does not load');
        vi.spyOn(unit.props.facilityLoader, 'getFacility').mockRejectedValueOnce(failure);
        await unit.panel.inner('R', 1);
        expect(identAndName()[0]).toBe(' ABC D     '); // Precondition: the step whose waypoint did not load
        expect(unit.takeRejections()).toEqual([failure]);

        await vi.advanceTimersByTimeAsync(400); // Another scan step within 350 ms would speed the scan up (WaypointPage SPEEDSTEP)
        await unit.panel.inner('R', 1);

        expect(identAndName()[0]).toBe(' ABD D     ');
    });
});

/** The VOR page of a world whose first VOR (in ident order) is the first one given, cursor off */
async function vorPageOf(...facilities: ReturnType<typeof vor>[]) {
    const unit = await bootUnit({facilities, position: {lat: 47, lon: 8}});
    await unit.panel.selectPage('R', 'VOR  ');
    return unit;
}

describe('VOR page (characterization)', () => {
    it('shows a database VOR with the cursor off', async () => {
        const unit = await vorPageOf(vor('BUJ', 47.5, 11.25, {name: 'BLUE RIDGE', frequencyMHz: 114.9, magneticVariation: -8, vorClass: VorClass.LowAlt}));

        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('R')).toMatchInlineSnapshot(`
          [
            " BUJ D     ",
            "BLUE RIDGE ",
            "          L",
            "114.90  8°E",
            "N 47°30.00'",
            "E 11°15.00'",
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

    // The half page has 11 columns: a longer name is cut at the edge
    it('cuts a long name at the edge of the half page', async () => {
        await vorPageOf(vor('ABC', 47.2, 8.2, {name: 'GREATER OTTAWA'}));

        expect(Screen.read().rows('R')[1]).toBe('GREATER OTT');
    });

    // The number of the nearest list is flashing on one display tick of four, the unit's blink phase
    it('flashes the NR number on one display tick of four (characterization)', async () => {
        await nearestAbc(0);

        const masks = await blinkCycle(() => Screen.read().maskRows('R')[0].slice(7, 11));
        expect(masks.filter(m => m === 'BBBB')).toHaveLength(1);
        expect(masks.filter(m => m === '....')).toHaveLength(3);
    });
});

describe('VOR page contents (3-49)', () => {
    // 3-49: the letter D follows the identifier of a VOR with DME
    it('shows D after the ident of a VOR-DME (3-49)', async () => {
        await vorPageOf(vor('ABC', 47.2, 8.2, {type: VorType.VORDME}));

        expect(Screen.read().rows('R')[0]).toBe(' ABC D     ');
    });

    // 3-49 speaks of VORs with DME only; a station of the sim type DME (no VOR) gets the D as well, as the code does
    it('shows D after the ident of a DME-only station (characterization)', async () => {
        await vorPageOf(vor('ABC', 47.2, 8.2, {type: VorType.DME}));

        expect(Screen.read().rows('R')[0]).toBe(' ABC D     ');
    });

    // 3-49: a VOR without DME has no D
    it('shows no D after the ident of a VOR without DME (3-49)', async () => {
        await vorPageOf(vor('ABC', 47.2, 8.2, {type: VorType.VOR}));

        expect(Screen.read().rows('R')[0]).toBe(' ABC       ');
    });

    // 3-49: the class letters T (terminal), L (low), H (high) and U (undefined), at the end of the third row
    it.each([
        ['terminal', 'T', VorClass.Terminal],
        ['low altitude', 'L', VorClass.LowAlt],
        ['high altitude', 'H', VorClass.HighAlt],
        ['undefined', 'U', VorClass.Unknown],
    ])('shows the %s class as %s (3-49)', async (_name, letter, vorClass) => {
        await vorPageOf(vor('ABC', 47.2, 8.2, {vorClass}));

        expect(Screen.read().rows('R')[2]).toBe(`          ${letter}`);
    });

    // 3-49, figure 3-151: the frequency in MHz with two decimals, then the station's own variation, E or W. The builder's
    // magneticVariation is the sim's: positive is west.
    it('shows the frequency and a western magnetic variation (3-49)', async () => {
        await vorPageOf(vor('ABC', 47.2, 8.2, {frequencyMHz: 117.95, magneticVariation: 12}));

        expect(Screen.read().rows('R')[3]).toBe('117.95 12°W');
    });

    it('shows an eastern magnetic variation (3-49)', async () => {
        await vorPageOf(vor('ABC', 47.2, 8.2, {frequencyMHz: 108.0, magneticVariation: -15}));

        expect(Screen.read().rows('R')[3]).toBe('108.00 15°E');
    });

    // 3-49: the VOR's position fills the last two rows
    it('shows the position of the VOR (3-49)', async () => {
        await vorPageOf(vor('ABC', 47.5, 11.25));

        expect(Screen.read().rows('R').slice(4)).toEqual(["N 47°30.00'", "E 11°15.00'"]);
    });

    // 3-21, 5-18: the cursor of a database VOR visits the ident characters only; only a user VOR has editable fields.
    // Past the third character the cursor stops (4-3, #218); it stays in the ident row
    it('keeps the cursor in the ident row (3-21, 5-18)', async () => {
        const unit = await vorPageOf(vor('ABC', 47.5, 11.25));
        await unit.panel.cursor('R');

        const visited: number[] = [];
        for (let i = 0; i < 5; i++) {
            visited.push(unit.panel.focused('R').row);
            await unit.panel.outer('R', 1);
        }
        expect(visited).toEqual([0, 0, 0, 0, 0]);
    });

    // C-2: NO VOR WPTS when the VOR pages are selected and there is no VOR at all
    it('shows NO VOR WPTS without any VOR (C-2)', async () => {
        const unit = await bootUnit({defaultNavdata: false});
        await unit.panel.selectPage('R', 'VOR  ');

        expect(Screen.read().status().mode).toBe('NO VOR WPTS');
    });

    // C-2 is about a list without any VOR. The power-on fills the scan list's cache around its first VOR; a page that
    // restored its saved VOR (#192) beyond that window refills the cache when it is first shown, and the list is not
    // empty meanwhile. More VORs come before YKM than the cache holds after its first one (Scanlist.ts TARGET_CACHE_SIZE).
    // The idents have three characters, as a VOR's has: NAV 2 on the left shows the nearest of them with room for three
    it('does not show NO VOR WPTS the first time it shows a restored VOR outside the cached part of the list (#428)', async () => {
        const before = Array.from({length: 700}, (_, i) => vor(`A${i.toString(36).toUpperCase().padStart(2, '0')}`, 47, 8));
        const unit = await bootUnit({
            facilities: [...before, vor('YKM', 46.57, -120.45, {name: 'YAKIMA'})],
            position: {lat: 47, lon: 8},
            // REAL: the status line holds the msg of POSITION DIFFERS, which a FAST boot no longer posts (#468)
            storage: {vorPageWpt: ICAO.valueToStringV2(ICAO.value('V', 'K1', '', 'YKM')), fastGpsAcquisition: false},
        });
        expect(unit.props.memory.vorPage.ident).toBe('YKM'); // Precondition: the page restored its saved VOR

        await unit.panel.selectPage('R', 'VOR  ');

        expect(identAndName()).toEqual([' YKM D     ', 'YAKIMA     ']);
        expect(Screen.read().status().mode).toBe('enr-leg msg'); // The mode, where the scratchpad message would stand
        expect(unit.errors).toEqual([]);
    });
});

/** The VOR ABC as NR 1: 3-22, the nearest list sits before the complete list, so the scan knob turned counterclockwise reaches it */
async function nearestAbc(magvar: number, lat = 47.4, lon = 8.3) {
    const unit = await bootUnit({facilities: [vor('ABC', lat, lon)], position: {lat: 47, lon: 8}, magvar});
    await unit.panel.selectPage('R', 'VOR  ');
    await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
    await unit.panel.scan();
    await unit.panel.inner('R', -1);
    return unit;
}

describe('VOR page with an unmatched ident (#720)', () => {
    async function enterUnmatchedIdent(unit: HeadlessUnit): Promise<void> {
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'B');
        await unit.panel.cursor('R');
        expect(identAndName()).toEqual([' B         ', '           ']);
    }

    it.each([
        ['complete list', () => vorPageOf(vor('ABC', 47.4, 8.3)), ' ABC D     '],
        ['nearest list', async () => {
            const unit = await nearestAbc(0);
            await unit.panel.scan();
            return unit;
        }, ' ABC D nr 1'],
    ] as const)('restores the last VOR from the %s when the page comes back', async (_list, open, expected) => {
        const unit = await open();
        expect(identAndName()[0]).toBe(expected);
        await enterUnmatchedIdent(unit);

        await unit.panel.outer('R', 1);
        expect(Screen.read().status().right).toBe('NDB');
        await unit.panel.outer('R', -1);

        expect(identAndName()[0]).toBe(expected);
    });

    it('keeps the typed ident when the message overlay closes', async () => {
        const unit = await vorPageOf(vor('ABC', 47.4, 8.3));
        await enterUnmatchedIdent(unit);
        unit.props.messageHandler.addMessage(new OneTimeMessage(['TEST MESSAGE']));

        expect(await unit.panel.readMessages()).toContain('TEST MESSAGE');

        expect(identAndName()).toEqual([' B         ', '           ']);
    });
});

describe('VOR page nearest view (3-22, 3-49)', () => {
    // 3-49, figure 3-152: in the nearest list the position rows give the bearing to the VOR and its distance instead. ABC
    // lies 27.0 NM away on a true course of 026.9° (haversine); with 5° E the magnetic bearing is 022° (5-44: magnetic).
    it('shows NR 1 and the magnetic bearing and distance instead of the position (3-22, 3-49)', async () => {
        await nearestAbc(5);

        const rows = Screen.read().rows('R');
        expect(rows[0]).toBe(' ABC D nr 1');
        expect(rows[4].trim()).toBe('022°to');
        expect(rows[5].trim()).toBe('27.0nm');
    });

    // The nearest figures show a distance below 10 NM with its leading zero (06.5nm on 3-154, 04.1nm on 3-22 and 3-24,
    // 03.1nm on 3-42), and the VOR page shares the view of the NDB page; the KLN 89 trainer pads with a blank
    // (6.5nm), but its nearest page has another layout, and the maintainer ruled for the 90B figures. ABC lies 7.3 NM away
    // (haversine)
    it('shows a distance below 10 NM with a leading zero (3-22, figure 3-154, #266)', async () => {
        await nearestAbc(0, 47.1, 8.1);

        expect(Screen.read().rows('R')[5].trim()).toBe('07.3nm');
    });

    // Sibling of the test above: the VOR is NR 1 at 7.3 NM
    it('shows a near VOR as NR 1 at 7.3 NM (3-22)', async () => {
        await nearestAbc(0, 47.1, 8.1);

        const rows = Screen.read().rows('R');
        expect(rows[0]).toBe(' ABC D nr 1');
        expect(parseFloat(rows[5].trim())).toBe(7.3);
    });

    // 3-49: the bearing to the VOR, or dashes where there is none. With the aircraft exactly on ABC there is no bearing to
    // it. The VOR page stands for the NDB, INT and USR pages, which share its nearest view (#432)
    it('shows dashes for the bearing with the aircraft exactly on the VOR (3-49, #432)', async () => {
        const unit = await nearestAbc(0, 47, 8);

        const rows = Screen.read().rows('R');
        expect(rows[0]).toBe(' ABC D nr 1');
        expect(rows[4]).toBe('     ---°to');
        expect(unit.errors).toEqual([]);
    });

    // 3-22: the NR number flashes
    it('flashes the NR number (3-22)', async () => {
        await nearestAbc(0);

        const masks = await blinkCycle(() => Screen.read().maskRows('R')[0].slice(7, 11));
        expect(masks).toContain('BBBB');
        expect(masks).toContain('....');
    });
});

// Blue Ridge (figure 3-151) and Ardmore (figure 3-152) are shown with the D of a DME (3-49). The sim reports a combined
// VOR and TACAN station as VorType.VORTAC: the SDK's own instruments draw a VORTAC symbol for that type.
describe('VOR page with a VORTAC (3-49)', () => {
    const adm = (type: VorType) => vor('ADM', 47.2, 8.2, {type, name: 'ARDMORE'});

    it('shows D after the ident of a VORTAC (3-49, #275)', async () => {
        await vorPageOf(adm(VorType.VORTAC));

        expect(Screen.read().rows('R')[0]).toBe(' ADM D     ');
    });

    // 3-49: the D marks a VOR with DME, so it shows for a VOR-DME and a VORTAC and not for a plain VOR. Opening on the
    // station and scanning onto it are two ways to reach it
    const dmeCases: [string, VorType, string][] = [
        ['VOR', VorType.VOR, ' ADM       '],
        ['VOR-DME', VorType.VORDME, ' ADM D     '],
        ['VORTAC', VorType.VORTAC, ' ADM D     '],
    ];

    it.each(dmeCases)('opens on a %s with the D as its type says (3-49)', async (_name, type, expected) => {
        await vorPageOf(adm(type));

        expect(Screen.read().rows('R')[0]).toBe(expected);
    });

    it.each(dmeCases)('scans onto a %s with the D as its type says (3-49)', async (_name, type, expected) => {
        // ABC, a plain VOR, comes first in the list and ADM is the next one
        const unit = await vorPageOf(vor('ABC', 47.3, 8.3, {type: VorType.VOR}), adm(type));
        expect(Screen.read().rows('R')[0]).toBe(' ABC       '); // precondition
        await unit.panel.scan();
        await unit.panel.inner('R', 1);

        expect(Screen.read().rows('R')[0]).toBe(expected);
    });

    // Sibling of the test above: the page reaches the VORTAC without typing, because it is the first VOR of the scan list
    it('opens on a VORTAC that is the first VOR of the list (3-49)', async () => {
        await vorPageOf(adm(VorType.VORTAC));

        expect(Screen.read().rows('R')[1]).toBe('ARDMORE    ');
    });

    // 3-14, 3-21: an entered ident selects the VOR of that ident, whatever its kind
    it('selects a VORTAC by its ident (3-14, 3-49, #276)', async () => {
        const unit = await vorPageOf(vor('ABC', 47.3, 8.3), adm(VorType.VORTAC));
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'ADM');

        expect(Screen.read().rows('R')[1]).toBe('ARDMORE    ');
    });

    // Sibling: the same entry selects a VOR-DME of that ident
    it('selects a VOR-DME by its ident (3-14)', async () => {
        const unit = await vorPageOf(vor('ABC', 47.3, 8.3), adm(VorType.VORDME));
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'ADM');

        expect(Screen.read().rows('R')[1]).toBe('ARDMORE    ');
    });
});

describe('VOR page scan, stations that are not in the database (#489)', () => {
    // 2-2: the database holds VORs, and a VORTAC is one (figures 3-151 and 3-152); a DME-only station keeps its D (see
    // above). The sim lists localizers, VOTs and TACAN-only stations as VOR facilities too; the unit's database has
    // none of them, so the scan (3-21) steps over them. The localizer AAA would be the first VOR of the list
    const world = () => ({
        facilities: [
            vor('AAA', 47.1, 8.1, {type: VorType.ILS}), vor('ABA', 47.1, 8.1), vor('ABB', 47.1, 8.1, {type: VorType.ILS}),
            vor('ABC', 47.1, 8.1, {type: VorType.VOT}), vor('ABD', 47.1, 8.1, {type: VorType.TACAN}),
            vor('ABE', 47.1, 8.1, {type: VorType.VORTAC}), vor('ABF', 47.1, 8.1, {type: VorType.DME}),
        ],
        position: {lat: 47, lon: 8},
    });

    it('starts on the first VOR of the database and scans over localizers, VOTs and TACANs (2-2, 3-21, #489)', async () => {
        const unit = await bootUnit(world());
        await unit.panel.selectPage('R', 'VOR  ');
        expect(identAndName()[0]).toBe(' ABA D     ');
        await unit.panel.scan();

        const seen: string[] = [];
        for (let i = 0; i < 2; i++) {
            await vi.advanceTimersByTimeAsync(400); // Another scan step within 350 ms would speed the scan up (WaypointPage SPEEDSTEP)
            await unit.panel.inner('R', 1);
            seen.push(identAndName()[0]);
        }
        for (let i = 0; i < 2; i++) {
            await vi.advanceTimersByTimeAsync(400);
            await unit.panel.inner('R', -1);
            seen.push(identAndName()[0]);
        }

        expect(seen).toEqual([' ABE D     ', ' ABF D     ', ' ABE D     ', ' ABA D     ']);
        expect(unit.errors).toEqual([]);
    });
});
