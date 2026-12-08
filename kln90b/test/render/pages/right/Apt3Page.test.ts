import {describe, expect, it, vi} from 'vitest';
import {AirportFacility, RunwayLightingType, RunwaySurfaceType} from '@microsoft/msfs-sdk';
import {bootUnit, HeadlessUnit} from '../../../harness/boot';
import {airport, RunwayOptions} from '@klncore/testing/navdata/builders';
import {Screen} from '../../../harness/render/screen';
import {recordMap} from '../../../harness/render/mapRecorder';
import {countPaints, mapRows, mapText} from '../../../harness/render/canvas';
import {pointFrom} from '@klncore/testing/flight/geo';

describe('APT 3 page (characterization)', () => {
    it('is offered for an airport without runways, with a note instead of the map (#38)', async () => {
        const kaaa = {...airport('KAAA', 47.1, 8.0), runways: []};
        const unit = await bootUnit({facilities: [kaaa]});

        await unit.panel.selectPage('R', 'APT 3');

        const screen = Screen.read();
        expect(unit.errors).toEqual([]);
        expect(screen.status().right).toBe('APT 3');
        expect(screen.rows('R').slice(2, 5)).toEqual(['  RUNWAY   ', ' DATA NOT  ', ' AVAILABLE ']);
    });
});

const CENTER = {lat: 47.1, lon: 12.0};

/** An airport at CENTER with the given runways, the lighting of each set by index (airport() leaves it unknown) */
function withRunways(ident: string, runways: RunwayOptions[], lighting: RunwayLightingType[] = []): AirportFacility {
    const apt = airport(ident, CENTER.lat, CENTER.lon, {runways});
    lighting.forEach((l, i) => (apt.runways[i] as { lighting: RunwayLightingType }).lighting = l);
    return apt;
}

/** KAAA with runways 06/24 (6200 ft, lit) and 14/32 (4300 ft, pilot-controlled lighting), both hard */
const twoRunways = () => withRunways('KAAA', [{heading: 240, lengthFt: 6200}, {heading: 320, lengthFt: 4300}],
    [RunwayLightingType.FullTime, RunwayLightingType.Frequency]);

/** The rows of the right half after the inner knob turned `clicks` times from the runway diagram */
async function listPage(unit: HeadlessUnit, clicks: number): Promise<string[]> {
    await unit.panel.inner('R', clicks);
    return Screen.read().rows('R');
}

describe('APT 3 page, runway diagram and list (characterization)', () => {
    it('draws the runway diagram', async () => {
        const unit = await bootUnit({facilities: [twoRunways()], position: {lat: 47.0, lon: 12.0}});
        await unit.panel.selectPage('R', 'APT 3');

        await expect(mapText(document.querySelector('canvas'))).toMatchFileSnapshot('./__snapshots__/apt3Diagram.txt');
    });

    it('lists the runways', async () => {
        const unit = await bootUnit({facilities: [twoRunways()], position: {lat: 47.0, lon: 12.0}});
        await unit.panel.selectPage('R', 'APT 3');

        expect(await listPage(unit, 1)).toMatchInlineSnapshot(`
          [
            " KAAA      ",
            "           ",
            "06 /24  L  ",
            "  6200' HRD",
            "14 /32  LPC",
            "  4300' HRD",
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

    // KLN 89 trainer, 2026-12-05 (docs/kln89-trainer-record.md): the unit lists all seven runways of KORD on four pages,
    // although the guide says up to five (KLN 90B 3-44); the KLN 90B follows the trainer (#566)
    it('lists every runway of an airport, longest first, over the pages it needs (#566)', async () => {
        const headings = [10, 40, 70, 100, 130, 160, 80];
        const lengths = [4000, 9000, 5000, 12000, 7000, 3000, 8000];
        const unit = await bootUnit({
            facilities: [withRunways('KAAA', headings.map((heading, i) => ({heading, lengthFt: lengths[i]})))],
            position: {lat: 47.0, lon: 12.0},
        });
        await unit.panel.selectPage('R', 'APT 3');

        const pages: string[][] = [];
        for (let i = 0; i < 4; i++) {
            pages.push(await listPage(unit, 1));
        }

        expect(pages.map(p => [p[3], p[5]])).toEqual([
            [" 12000' HRD", "  9000' HRD"],
            ["  8000' HRD", "  7000' HRD"],
            ["  5000' HRD", "  4000' HRD"],
            ["  3000' HRD", "           "],
        ]);
        expect(pages.map(p => [p[2].slice(0, 3), p[4].slice(0, 3)])).toEqual([
            ['10 ', '04 '], ['08 ', '13 '], ['07 ', '01 '], ['16 ', '   '],
        ]);
    });

    // The maintainer ruled macadam a hard surface (#270), so its surface cell shows HRD
    it('shows HRD for a macadam runway (maintainer ruling, #270)', async () => {
        const unit = await bootUnit({facilities: [withRunways('KAAA', [{surface: RunwaySurfaceType.Macadam}])], position: {lat: 47.0, lon: 12.0}});
        await unit.panel.selectPage('R', 'APT 3');

        expect((await listPage(unit, 1))[3]).toBe("  5000' HRD");
    });
});

describe('APT 3 page, runway diagram', () => {
    // 3-43, figure 3-136: the diagram draws each runway as a line between its two ends and labels each end with the
    // designation of the runway that starts there (runway 09 at the west end of 09/27). The ends are laid out from the
    // runway's center, heading and length (2500 ft each way of 5000 ft). The headings are those of the ends 27 and 36.
    it('draws each runway between its ends and labels each end (3-43)', async () => {
        const half = 2500 / 6076.12;
        const map = recordMap({
            W: pointFrom(CENTER, 270, half), E: pointFrom(CENTER, 90, half),
            N: pointFrom(CENTER, 0, half), S: pointFrom(CENTER, 180, half),
        });
        const unit = await bootUnit({facilities: [withRunways('KAAA', [{heading: 270}, {heading: 360}])], position: {lat: 47.0, lon: 12.0}});
        await unit.panel.selectPage('R', 'APT 3');
        expect(Screen.read().status().right).toBe('APT+3');

        const lines = map.drawn.filter(d => d.startsWith('plain')).map(d => d.split(' ').slice(1).sort().join('-')).sort();
        const labels = map.drawn.filter(d => d.startsWith('label')).sort();
        expect(lines).toEqual(['E-W', 'N-S']);
        expect(labels).toEqual(['label 09 W', 'label 18 N', 'label 27 E', 'label 36 S']);
    });

    // The KLN 89 trainer, 2026-12-08 (F1): a label goes to the corner of its point that faces away from a reference
    // point. APT 3 draws no aircraft; its reference is the middle of the map, column 49 of 99 (a call of the design of
    // session 12, 6.2, #577). The one runway 18/36 runs north to south through the middle, so both ends lie on its
    // column: both numbers go right, the north end's above it and the south end's below it
    it('puts the runway numbers at the corners away from the middle of the map (#577, a call of the design)', async () => {
        const unit = await bootUnit({facilities: [withRunways('KAAA', [{heading: 360}])], position: {lat: 47.0, lon: 12.0}});
        await unit.panel.selectPage('R', 'APT 3');

        const rows = mapRows(document.querySelector('canvas'));
        const lit = rows.flatMap((row, y) => [...row].map((c, x) => c === '#' ? [x, y] : null)).filter(p => p !== null);
        // The runway: the column with the most lit pixels, from its top end to its bottom end
        const count = (x: number) => lit.filter(p => p[0] === x).length;
        const column = [...Array(rows[0].length).keys()].reduce((a, b) => count(b) > count(a) ? b : a);
        const onRunway = lit.filter(p => p[0] === column).map(p => p[1]);
        const top = Math.min(...onRunway), bottom = Math.max(...onRunway);
        expect([Math.abs(column - 49) <= 1, bottom - top > 20]).toEqual([true, true]); // Precondition

        const numbers = lit.filter(p => p[0] !== column);
        expect(numbers.filter(p => p[0] < column)).toEqual([]);
        expect(numbers.some(p => p[1] < top)).toBe(true);
        expect(numbers.some(p => p[1] > bottom)).toBe(true);
        expect(numbers.filter(p => p[1] >= top && p[1] <= bottom)).toEqual([]);
    });

    // 3-43, #476: a runway entry with a single designation (a helipad such as H1, no '-') has only one end, so there is
    // no line to draw. The other runways are drawn and labeled as before.
    it('skips a runway entry with a single designation (3-43, #476)', async () => {
        const half = 2500 / 6076.12;
        const map = recordMap({W: pointFrom(CENTER, 270, half), E: pointFrom(CENTER, 90, half)});
        const kaaa = withRunways('KAAA', [{heading: 270}, {heading: 360}]);
        (kaaa.runways[1] as { designation: string }).designation = 'H1';
        const unit = await bootUnit({facilities: [kaaa], position: {lat: 47.0, lon: 12.0}});
        await unit.panel.selectPage('R', 'APT 3');

        const lines = map.drawn.filter(d => d.startsWith('plain')).map(d => d.split(' ').slice(1).sort().join('-')).sort();
        const labels = map.drawn.filter(d => d.startsWith('label')).sort();
        expect(lines).toEqual(['E-W']);
        expect(labels).toEqual(['label 09 W', 'label 27 E']);
        expect(unit.errors).toEqual([]);
    });

    // #476: an airport whose only runway entry has a single designation leaves nothing to draw
    it('shows an airport whose only runway has a single designation without an error (#476)', async () => {
        const kaaa = withRunways('KAAA', [{}]);
        (kaaa.runways[0] as { designation: string }).designation = 'H1';
        const unit = await bootUnit({facilities: [kaaa], position: {lat: 47.0, lon: 12.0}});
        await unit.panel.selectPage('R', 'APT 3');
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.errors).toEqual([]);
    });
});

describe('APT 3 page, runway list', () => {
    // 3-44, figure 3-137: after the diagram, the runways in order of length, longest first, two rows each: both
    // designations and the lighting, then the length in feet and the surface. With more runways than one page holds,
    // further APT 3 pages follow (APT+3, 3-9, 3-10).
    it('lists the runways longest first, two per page (3-44)', async () => {
        const kaaa = withRunways('KAAA', [{heading: 60, lengthFt: 6200}, {heading: 140, lengthFt: 4300, surface: RunwaySurfaceType.Grass}, {heading: 180, lengthFt: 8000}],
            [RunwayLightingType.FullTime, RunwayLightingType.Frequency]);
        const unit = await bootUnit({facilities: [kaaa], position: {lat: 47.0, lon: 12.0}});
        await unit.panel.selectPage('R', 'APT 3');

        const first = await listPage(unit, 1);
        expect(Screen.read().status().right).toBe('APT+3');
        expect(first[0]).toBe(' KAAA      ');
        expect([first[2].trim().split(/ +/), first[3].trim()]).toEqual([['18', '/36'], '8000\' HRD']);
        expect([first[4].trim().split(/ +/), first[5].trim()]).toEqual([['06', '/24', 'L'], '6200\' HRD']);

        const second = await listPage(unit, 1);
        expect(Screen.read().status().right).toBe('APT+3');
        expect([second[2].trim().split(/ +/), second[3].trim()]).toEqual([['14', '/32', 'LPC'], '4300\' TRF']);
        expect(second.slice(4)).toEqual(['           ', '           ']);

        await unit.panel.inner('R', 1);
        expect(Screen.read().status().right).toBe('APT 4');
    });

    // 3-44 says up to five runways; the trainer lists all of them, and so does the unit (#566)
    it('lists all six runways of six (3-44, #566)', async () => {
        const runways = [9000, 8000, 7000, 6000, 5000, 4000].map((lengthFt, i) => ({heading: 10 + i * 30, lengthFt}));
        const unit = await bootUnit({facilities: [withRunways('KAAA', runways)], position: {lat: 47.0, lon: 12.0}});
        await unit.panel.selectPage('R', 'APT 3');

        const lengths: string[] = [];
        for (let page = 0; page < 3; page++) {
            const rows = await listPage(unit, 1);
            lengths.push(rows[3].trim(), rows[5].trim());
        }

        expect(lengths).toEqual(["9000' HRD", "8000' HRD", "7000' HRD", "6000' HRD", "5000' HRD", "4000' HRD"]);
        await unit.panel.inner('R', 1);
        expect(Screen.read().status().right).toBe('APT 4');
    });

    // 3-44: the surface abbreviations, for the sim's surfaces that have one (in the order of the sim's enum)
    it.each([
        ['Concrete', RunwaySurfaceType.Concrete, 'HRD'],
        ['ShortGrass', RunwaySurfaceType.ShortGrass, 'TRF'],
        ['Snow', RunwaySurfaceType.Snow, 'SNW'],
        ['Ice', RunwaySurfaceType.Ice, 'ICE'],
        ['Dirt', RunwaySurfaceType.Dirt, 'DRT'],
        ['Gravel', RunwaySurfaceType.Gravel, 'GRV'],
        ['SteelMats', RunwaySurfaceType.SteelMats, 'MAT'],
        ['Bituminous', RunwaySurfaceType.Bituminous, 'HRD'],
        ['Brick', RunwaySurfaceType.Brick, 'HRD'],
        ['Sand', RunwaySurfaceType.Sand, 'SND'],
        ['Shale', RunwaySurfaceType.Shale, 'SHL'],
        ['Tarmac', RunwaySurfaceType.Tarmac, 'HRD'],
    ])('abbreviates the surface %s (3-44)', async (_name, surface, abbreviation) => {
        const unit = await bootUnit({facilities: [withRunways('KAAA', [{surface}])], position: {lat: 47.0, lon: 12.0}});
        await unit.panel.selectPage('R', 'APT 3');

        expect((await listPage(unit, 1))[3].trim()).toBe(`5000' ${abbreviation}`);
    });

    // 3-44: L, LPC and LPT for the lighting, a blank for none
    it.each([
        ['FullTime', RunwayLightingType.FullTime, ['09', '/27', 'L']],
        ['Frequency', RunwayLightingType.Frequency, ['09', '/27', 'LPC']],
        ['PartTime', RunwayLightingType.PartTime, ['09', '/27', 'LPT']],
        ['None', RunwayLightingType.None, ['09', '/27']],
    ])('abbreviates the lighting %s (3-44)', async (_name, lighting, tokens) => {
        const unit = await bootUnit({facilities: [withRunways('KAAA', [{}], [lighting])], position: {lat: 47.0, lon: 12.0}});
        await unit.panel.selectPage('R', 'APT 3');

        expect((await listPage(unit, 1))[2].trim().split(/ +/)).toEqual(tokens);
    });
});

describe('APT 3 page while scanning', () => {
    /** KAAA's runway diagram is shown; the scan knob then moves on to KBBB, a heliport without runways */
    async function scanFromDiagramToHeliport(): Promise<HeadlessUnit> {
        const unit = await bootUnit({facilities: [twoRunways(), airport('KBBB', 47.2, 12.0, {runways: []})], position: {lat: 47.0, lon: 12.0}});
        await unit.panel.selectPage('R', 'APT 3');
        expect(Screen.read().rows('R')[0]).toBe('           '); // the diagram has no ident row
        await unit.panel.scan();
        await unit.panel.inner('R', 1);
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.scan();
        return unit;
    }

    // 3-44, the sibling of the test below: the scan reached KBBB, whose APT 3 page has no diagram
    it('scans from the diagram to the next airport (3-44)', async () => {
        const unit = await scanFromDiagramToHeliport();

        expect(Screen.read().rows('R')[0]).toBe(' KBBB      ');
        expect(Screen.read().status().right).toBe('APT 3');
        expect(unit.errors).toEqual([]);
    });

    // 3-44: an airport without runway data shows RUNWAY DATA NOT AVAILABLE on APT 3, also when the scan came from the
    // diagram of an airport with one. Continues #38.
    it('shows the note of an airport without runways after a scan from a diagram (3-44, #269)', async () => {
        await scanFromDiagramToHeliport();

        const text = Screen.read().rows('R').join(' ').replace(/ +/g, ' ').trim();
        expect(text).toBe('KBBB RUNWAY DATA NOT AVAILABLE');
    });
});

describe('APT 3 page while the identifier is entered', () => {
    // 3-44: the cursor is on the identifier of the runway list page, and the knob turns the identifier from KAAA past
    // KAAB, which matches nothing (the create-waypoint prompt), to KAAC, which has runways. The page must not move to
    // KAAC's diagram from under the cursor (#475).
    it('keeps the runway list and the cursor while the identifier passes an unknown one (3-44, #475)', async () => {
        const kaac = withRunways('KAAC', [{heading: 90, lengthFt: 5000}]);
        const unit = await bootUnit({facilities: [twoRunways(), kaac], position: {lat: 47.0, lon: 12.0}});
        await unit.panel.selectPage('R', 'APT 3');
        await unit.panel.inner('R', 1); // the runway list
        await unit.panel.cursor('R');
        await unit.panel.outer('R', 3); // the fourth character of the identifier
        await unit.panel.inner('R', 1); // KAAB: no match
        expect(Screen.read().rows('R')[0]).toMatch(/^ KAAB/);
        await unit.panel.inner('R', 1); // KAAC

        const rows = Screen.read().rows('R');
        expect(rows[0]).toMatch(/^ KAAC/);
        expect(Screen.read().maskRows('R')[0]).toContain('I'); // the cursor is still on the identifier
        expect(rows[2].trim().split(/ +/)).toEqual(['09', '/27']);
        expect(unit.errors).toEqual([]);
    });

    // 3-44: with the cursor off, the scan from a runway list over an airport without runways ends on the diagram of the
    // next airport with runways, as before #475
    it('still goes back to the diagram on a scan with the cursor off (3-44)', async () => {
        const kaab = airport('KAAB', CENTER.lat, CENTER.lon, {runways: []});
        const kaac = withRunways('KAAC', [{heading: 90, lengthFt: 5000}]);
        const unit = await bootUnit({facilities: [twoRunways(), kaab, kaac], position: {lat: 47.0, lon: 12.0}});
        await unit.panel.selectPage('R', 'APT 3');
        await unit.panel.inner('R', 1); // the runway list
        await unit.panel.scan();
        await unit.panel.inner('R', 1); // KAAB
        await vi.advanceTimersByTimeAsync(1000);
        expect(Screen.read().rows('R')[0]).toBe(' KAAB      ');
        await unit.panel.inner('R', 1); // KAAC
        await vi.advanceTimersByTimeAsync(1000);
        await unit.panel.scan();

        expect(Screen.read().rows('R')[0]).toBe('           '); // the diagram has no ident row
        expect(Screen.read().status().right).toBe('APT+3');
        expect(unit.errors).toEqual([]);
    });
});

// ALT pushes the ALT page on the left and NAV 4 on the right, over APT 3; ALT again pops both, and APT 3 is rendered
// again with a new canvas element. Its map is the same as before, so the grid does not change: the new element is
// painted all the same, within the display tick that renders it, and its grid is registered. Before the fix it stayed
// blank, as APT 3 draws again only when its airport changes (#577, the final review of session 12, a call of the design)
describe('APT 3 map painting (#577, a call of the design)', () => {
    it('paints the new canvas of APT 3 rendered again after a page pushed over it closes', async () => {
        const paints = countPaints();
        const unit = await bootUnit({facilities: [twoRunways()], position: {lat: 47.0, lon: 12.0}});
        await unit.panel.selectPage('R', 'APT 3');
        await vi.advanceTimersByTimeAsync(1000);
        const before = document.querySelector('canvas')!;
        const name = Screen.read().status().right;
        expect(paints(before)).toBe(1); // Precondition: the first map

        await unit.panel.alt();
        expect(Screen.read().status().right).not.toBe(name); // Precondition: NAV 4 covers APT 3
        await unit.panel.alt(); // one display tick

        const after = document.querySelector('canvas')!;
        expect(Screen.read().status().right).toBe(name);
        expect(after).not.toBe(before);
        expect(paints(after)).toBe(1);
        expect(mapRows(after).join('')).toBe(mapRows(before).join(''));
        expect(mapRows(after).join('')).toContain('#');
        expect(unit.errors).toEqual([]);
    });
});
