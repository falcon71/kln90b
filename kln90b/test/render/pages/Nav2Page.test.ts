import {describe, expect, it, vi} from 'vitest';
import {VorClass, VorType} from '@microsoft/msfs-sdk';
import {bootUnit, HeadlessUnit, NEAREST_SEARCH_WAIT_MS} from '../../harness/boot';
import {pointFrom} from '@klncore/testing/flight/geo';
import {vor} from '@klncore/testing/navdata/builders';
import {Screen} from '../../harness/render/screen';

/** REAL GPS acquisition: an engine-running boot with no stored position posts POSITION DIFFERS, which a FAST one no longer does (#468) */
const REAL = {fastGpsAcquisition: false};

/** Boots at `position` with the facilities given, then waits for the NAV 2 VOR search (it searches every 10 s) */
async function nav2At(position: { lat: number, lon: number }, facilities: ReturnType<typeof vor>[] = [], magvar = 0) {
    const unit = await bootUnit({facilities, position, magvar});
    await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
    return unit;
}

describe('NAV 2 page (characterization)', () => {
    it('shows radial and distance from the nearest VOR and the present position', async () => {
        await bootUnit({storage: REAL, facilities: [vor('ABC', 47.2, 8.0, {magneticVariation: 0})], position: {lat: 47.0, lon: 8.0}});
        // NAV 2 searches its VOR every 10 s (SEARCH_INTERVAL_TICKS in Nav2Page.tsx)
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);

        const screen = Screen.read();
        // Row 5, the longitude, is left out of this test and of the snapshot: its degree below 10 is held by the #230 test
        // below
        expect(screen.half('L').split('\n').slice(0, 5)).toEqual([
            'PRESENT POS',
            '           ',
            'ABC  180°fr',
            '     12.0nm',
            "N 47°00.00'",
        ]);
        expect(screen.leftName()).toBe('NAV 2');
        // The snapshot also pins the SUP page and the lit MSG annunciator from the engine-running boot (test/README.md, limitations)
        const dump = screen.dump().split('\n');
        dump.splice(13, 1); // the mask of row 5
        dump.splice(5, 1); // the text of row 5
        expect(dump).toMatchInlineSnapshot(`
          [
            "PRESENT POS| 0         ",
            "           |           ",
            "ABC  180°fr|CREATE NEW ",
            "     12.0nm|WPT AT:    ",
            "N 47°00.00'|USER POS?  ",
            "NAV 2|enr-leg msg|SUP  ",
            "",
            ".......................",
            ".......................",
            ".......................",
            ".......................",
            ".......................",
            "..............III......",
          ]
        `);
        // The right half of row 5 is not part of the bug
        expect(screen.rows('R')[5]).toBe('PRES POS?  ');
    });

    it('shows a VOR and a position south of the equator and west of the zero meridian', async () => {
        // Invented VOR ABC 0.3 degrees north of the aircraft at 33 30.25 S, 122 15.50 W
        const position = {lat: -(33 + 30.25 / 60), lon: -(122 + 15.5 / 60)};
        await nav2At(position, [vor('ABC', position.lat + 0.3, position.lon, {magneticVariation: 0})]);

        expect(Screen.read().rows('L')).toEqual([
            'PRESENT POS',
            '           ',
            'ABC  180°fr',
            '     18.0nm',
            "S 33°30.25'",
            "W122°15.50'",
        ]);
    });

    // A radial is referenced to the station's own magnetic variation, not to the variation at the aircraft: ABC is
    // declared 10 degrees east (stored -10 in the sim's VOR record, see the builder), the variation at the aircraft is 3
    // degrees east. The aircraft is due south, the radial 180 true, 170 magnetic at the station (177 at the aircraft's
    // variation would be wrong). The code does this; the test claims nothing about the real unit.
    it('shows the radial from the VOR in the station\'s magnetic variation', async () => {
        await nav2At({lat: 47.0, lon: 8.0}, [vor('ABC', 47.2, 8.0, {magneticVariation: -10})], 3);

        expect(Screen.read().rows('L')[2]).toBe('ABC  170°fr');
    });
});

describe('NAV 2 page', () => {
    // 3-8 (figure 3-27) and 3-32 (figure 3-103): latitude as N or S, a blank and two digits of degrees, longitude as E
    // or W and three digits of degrees with no blank, both with minutes to the hundredth
    it('shows latitude and longitude in degrees and minutes to the hundredth (3-8, 3-32)', async () => {
        await nav2At({lat: -(33 + 30.25 / 60), lon: -(122 + 15.47 / 60)});

        expect(Screen.read().rows('L').slice(4)).toEqual(["S 33°30.25'", "W122°15.47'"]);
    });

    // The Pilot's Guide has no figure of a degree below 10, so the KLN 89 trainer decides (2026-10-07): a user waypoint
    // at 8 degrees west showed "W  8°" with two blanks once confirmed, and the zeros ("W008°") only in the open edit
    // field. A photo of a KLN 90 (reference-photos-index.md, 0260952.jpg) shows the same blank on NAV 2. The
    // LongitudeDisplay pads the degrees with blanks. The sibling is the characterization above, which boots the same position.
    it('shows a longitude below 10 degrees with a blank, not a zero (checked in the KLN 89 trainer, 2026-10-07, #230)', async () => {
        await nav2At({lat: 47.0, lon: 8.0}, [vor('ABC', 47.2, 8.0, {magneticVariation: 0})]);

        expect(Screen.read().rows('L')[5]).toBe("E  8°00.00'");
    });

    // The same for the latitude: the trainer showed "N  8°" blank-padded once confirmed (2026-10-07)
    it('shows a latitude below 10 degrees with a blank, not a zero (checked in the KLN 89 trainer, 2026-10-07, #230)', async () => {
        await nav2At({lat: 8.5, lon: 47});

        expect(Screen.read().rows('L')[4]).toBe("N  8°30.00'");
    });

    // The setup sibling of the latitude test above: the position 8 30 N 47 E, whose longitude row has two digits of degrees
    it('reads a position 8°30\' north (3-32)', async () => {
        const unit = await nav2At({lat: 8.5, lon: 47});

        expect(unit.props.sensors.in.gps.coords.lat).toBeCloseTo(8.5, 9);
        expect(Screen.read().rows('L')[5]).toBe("E 47°00.00'");
    });

    // The setup sibling of the longitude test above: the position 47 N 8 E (8 degrees, whose row 5 the first
    // characterization above leaves out), with the VOR 12 NM north
    it('reads a position 8 degrees east with the VOR 12 NM north (3-32)', async () => {
        const unit = await nav2At({lat: 47.0, lon: 8.0}, [vor('ABC', 47.2, 8.0, {magneticVariation: 0})]);

        expect(unit.props.sensors.in.gps.coords.lon).toBeCloseTo(8.0, 9);
        expect(Screen.read().rows('L').slice(2, 5)).toEqual(['ABC  180°fr', '     12.0nm', "N 47°00.00'"]);
    });

    // 3-8, 3-32: the reference VOR is the nearest one. Two invented VORs, the nearer one sorting after the farther one
    it('shows the nearer of two VORs (3-8, 3-32)', async () => {
        await nav2At({lat: 47.0, lon: 8.0}, [vor('BBB', 47.4, 8.0), vor('CCC', 47.2, 8.0)]);

        expect(Screen.read().rows('L').slice(2, 4)).toEqual(['CCC  180°fr', '     12.0nm']);
    });

    // The real unit keeps the radial in its cells for a two-letter VOR ident: the reference photo image3-2-scaled.jpeg
    // of a real unit shows a two-letter VOR with the radial in cells 5 to 8, the cells of a three-letter ident in
    // figure 3-103 (3-32). Until #228 the code wrote the ident without padding, so the radial moved one cell to the left.
    it('shows the radial of a three-letter VOR in cells 5 to 8 (3-32)', async () => {
        await nav2At({lat: 47.0, lon: 8.0}, [vor('ABC', 47.2, 8.0)]);

        expect(Screen.read().rows('L')[2]).toBe('ABC  180°fr');
    });

    it('shows the radial of a two-letter VOR in cells 5 to 8 (3-32, #228)', async () => {
        await nav2At({lat: 47.0, lon: 8.0}, [vor('AB', 47.2, 8.0)]);

        expect(Screen.read().rows('L')[2]).toBe('AB   180°fr');
    });
});

// #99: a position just below a whole degree must not read 60.00 minutes. 3-8, 3-32: the minutes run from 00.00 to
// 59.99. Whether the real unit rounds or truncates is not known, so both readings are accepted (the KLN 89 trainer
// never showed 60.00 minutes either, 2026-10-07).
describe('NAV 2 coordinates next to a whole degree (#99)', () => {
    // 0.00006 minutes below 48 N and below 11 E (two-digit degrees, so that the blank-padding bug stays out)
    const justBelow = {lat: 48 - 0.000001, lon: 11 - 0.000001};

    // The setup sibling of the tests below: the GPS position is just below the whole degrees and NAV 2 shows it
    it('reads a position just below a whole degree (3-32)', async () => {
        const unit = await nav2At(justBelow);

        const coords = unit.props.sensors.in.gps.coords;
        expect(coords.lat).toBeCloseTo(48 - 0.000001, 9);
        expect(coords.lon).toBeCloseTo(11 - 0.000001, 9);
        const screen = Screen.read();
        expect(screen.leftName()).toBe('NAV 2');
        expect(screen.rows('L')[4].startsWith('N 4')).toBe(true);
        expect(screen.rows('L')[5].startsWith('E 1')).toBe(true);
    });

    // Just above a whole degree the minutes are 00.00, the other half of the rule
    it('shows 00.00 minutes just above a whole degree (3-8, 3-32)', async () => {
        await nav2At({lat: 48 + 0.000001, lon: 11 + 0.000001});

        expect(Screen.read().rows('L').slice(4)).toEqual(["N 48°00.00'", "E 11°00.00'"]);
    });

    it('never shows 60 minutes of latitude (3-8, 3-32, #99)', async () => {
        await nav2At(justBelow);

        expect(["N 48°00.00'", "N 47°59.99'"]).toContain(Screen.read().rows('L')[4]);
    });

    it('never shows 60 minutes of longitude (3-8, 3-32, #99)', async () => {
        await nav2At(justBelow);

        expect(["E 11°00.00'", "E 10°59.99'"]).toContain(Screen.read().rows('L')[5]);
    });
});

// 3-8, figure 3-26: until the unit is NAV ready, NAV 2 shows the VOR, radial, distance and position as dashes. The
// latitude keeps its blank after the hemisphere letter; the longitude has none (three degree digits), so its dashes run
// through the first four cells. The reference photo KLN90B 2.jpg of a real unit shows the same.
describe('NAV 2 before the first fix (3-8)', () => {
    it('shows the reference VOR, the distance and the latitude as dashes (3-8)', async () => {
        const unit = await bootUnit({coldGps: true});
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.props.sensors.in.gps.isValid()).toBe(false);
        expect(Screen.read().rows('L').slice(0, 5)).toEqual([
            'PRESENT POS',
            '           ',
            '---  ---°fr',
            '   ----.-nm',
            "- --°--.--'",
        ]);
    });

    it('shows the longitude dashes in the cells of the three degree digits (3-8, #224)', async () => {
        await bootUnit({coldGps: true});
        await vi.advanceTimersByTimeAsync(1000);

        expect(Screen.read().rows('L')[5]).toBe("----°--.--'");
    });
});

describe('NAV 2, the radial of the nearest VOR', () => {
    // Checked in the KLN 89 trainer, 2026-10-12: the radial is the true initial bearing at the VOR (minus its own
    // variation), not the bearing measured at the aircraft. 60 NM east of ABC at 47 N the two differ by about 1.1
    // degrees: initial 090, final about 091.1
    it('shows the radial measured at the VOR (3-32, checked in the KLN 89 trainer, 2026-10-12, #339)', async () => {
        const abc = vor('ABC', 47.0, 11.0);
        await nav2At(pointFrom(abc, 90, 60), [abc]);

        expect(Screen.read().rows('L')[2]).toBe('ABC  090°fr');
    });
});

// 3-8, 3-32: NAV 2 shows the nearest low or high altitude VOR. The invented VORs are 12 NM north of the aircraft
describe('NAV 2, the classes and types of its VOR', () => {
    it('shows a low altitude VOR (3-8, 3-32)', async () => {
        await nav2At({lat: 47.0, lon: 8.0}, [vor('LOW', 47.2, 8.0, {vorClass: VorClass.LowAlt})]);

        expect(Screen.read().rows('L').slice(2, 4)).toEqual(['LOW  180°fr', '     12.0nm']);
    });

    // Characterization: the guide names no VOR types for NAV 2; a VOR, a VOR-DME and a VORTAC are all VORs. The other
    // tests of this file use the builder's VOR-DME
    it.each([['VOR', VorType.VOR], ['VORTAC', VorType.VORTAC]] as const)('shows a high altitude %s (characterization)', async (_name, type) => {
        await nav2At({lat: 47.0, lon: 8.0}, [vor('TYP', 47.2, 8.0, {type})]);

        expect(Screen.read().rows('L').slice(2, 4)).toEqual(['TYP  180°fr', '     12.0nm']);
    });
});

/** Selects NAV 1 and then NAV 2 on the left, so that a new NAV 2 page opens and searches (pages are recreated) */
async function reopenNav2(unit: HeadlessUnit): Promise<void> {
    await unit.panel.selectPage('L', 'NAV 1');
    await unit.panel.selectPage('L', 'NAV 2');
}

// The 90B guide does not say how often NAV 2 picks its VOR again, nor how far it looks. The KLN 89 trainer (2026-10-16)
// switched to a new nearer VOR 1.4 to 7 s after it became the nearer one, with the page shown all the time, and found a
// VOR 190 NM away and none at about 196 NM. The maintainer ruled for the 90B: NAV 2 searches when it opens, then every
// 10 s while it is shown, within 200 NM (#204)
describe('NAV 2 picks its VOR again (characterization; KLN 89 trainer 2026-10-16, maintainer ruling #204)', () => {
    // NTH is 0.2 degrees (12 NM) north of the start, STH 0.4 degrees (24 NM) south of it. At 46.7 N STH is 6 NM and NTH
    // 30 NM away
    const nth = () => vor('NTH', 47.2, 8.0);
    const sth = () => vor('STH', 46.6, 8.0);

    it('switches to a new nearer VOR at the next search, 10 s after the page opened, not at once', async () => {
        const unit = await nav2At({lat: 47.0, lon: 8.0}, [nth(), sth()]);
        await reopenNav2(unit); // the page opens and searches; 250 ms of the click have passed
        unit.env.sim.set('PLANE LATITUDE', 'degrees', 46.7);
        await vi.advanceTimersByTimeAsync(1750);

        // 2 s after the page opened: the present position is the new one (precondition), the VOR stays
        expect(Screen.read().rows('L')[4]).toBe("N 46°42.00'");
        expect(Screen.read().rows('L')[2]).toBe('NTH  180°fr');
        await vi.advanceTimersByTimeAsync(7000);
        expect(Screen.read().rows('L')[2]).toBe('NTH  180°fr'); // 9 s
        await vi.advanceTimersByTimeAsync(2000);
        expect(Screen.read().rows('L')[2]).toBe('STH  000°fr'); // 11 s
    });

    // 3.3 degrees of latitude are 198 NM, 3.4 degrees 204 NM
    it('shows a high altitude VOR 198 NM away', async () => {
        await nav2At({lat: 47.0, lon: 8.0}, [vor('FAR', 50.3, 8.0)]);

        expect(Screen.read().rows('L')[2]).toBe('FAR  180°fr');
    });

    it('shows no VOR when the only one is 204 NM away', async () => {
        await nav2At({lat: 47.0, lon: 8.0}, [vor('FAR', 50.4, 8.0)]);

        expect(Screen.read().rows('L').slice(2, 4)).toEqual(['---  ---°fr', '   ----.-nm']);
    });

    it('searches when it opens and then every 10 s while it is shown', async () => {
        const unit = await nav2At({lat: 47.0, lon: 8.0}, [nth()]);
        const spy = vi.spyOn(unit.props.nearestUtils, 'getNearestLowHighVor');
        await reopenNav2(unit);
        expect(spy).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(25_000);

        expect(spy).toHaveBeenCalledTimes(3); // 0, 10 and 20 s after the page opened
    });

    it('does not search while another page is shown', async () => {
        const unit = await nav2At({lat: 47.0, lon: 8.0}, [nth()]);
        await unit.panel.selectPage('L', 'NAV 1');
        const spy = vi.spyOn(unit.props.nearestUtils, 'getNearestLowHighVor');

        await vi.advanceTimersByTimeAsync(25_000);

        expect(spy).not.toHaveBeenCalled();
    });

    // A code contract: a search that answers late is not joined by a second one; the next one starts once it answered
    it('starts no second search while one has not answered', async () => {
        const unit = await nav2At({lat: 47.0, lon: 8.0}, [nth()]);
        const original = unit.props.nearestUtils.getNearestLowHighVor.bind(unit.props.nearestUtils);
        let release: () => void = () => undefined;
        const gate = new Promise<void>(resolve => release = resolve);
        const spy = vi.spyOn(unit.props.nearestUtils, 'getNearestLowHighVor').mockImplementation(async (lat, lon) => {
            await gate;
            return original(lat, lon);
        });
        await reopenNav2(unit);
        await vi.advanceTimersByTimeAsync(25_000);
        expect(spy).toHaveBeenCalledTimes(1);
        expect(Screen.read().rows('L')[2]).toBe('---  ---°fr'); // precondition: the page has no answer yet

        release();
        await vi.advanceTimersByTimeAsync(500);

        expect(spy).toHaveBeenCalledTimes(2);
        expect(Screen.read().rows('L')[2]).toBe('NTH  180°fr');
    });

    // A code contract, as for the nearest lists (#95): a failed search shows on the error page, and the next one runs
    describe('a failed search', () => {
        async function nav2WithAFailedFirstSearch() {
            const unit = await nav2At({lat: 47.0, lon: 8.0}, [nth()]);
            vi.spyOn(unit.props.nearestUtils, 'getNearestLowHighVor').mockRejectedValueOnce(new Error('nearest search failed'));
            await reopenNav2(unit);
            return unit;
        }

        it('shows the VOR found by the next search', async () => {
            await nav2WithAFailedFirstSearch();
            expect(Screen.read().rows('L')[2]).toBe('---  ---°fr'); // precondition: the first search failed

            await vi.advanceTimersByTimeAsync(10_500);

            expect(Screen.read().rows('L')[2]).toBe('NTH  180°fr');
        });

        it('shows on the error page', async () => {
            const unit = await nav2WithAFailedFirstSearch();

            expect(unit.errors.map(e => e.message)).toEqual(['nearest search failed']);
            expect(document.querySelector('.errorpage')!.classList.contains('d-none')).toBe(false);
        });
    });
});
