import {describe, expect, it, vi} from 'vitest';
import {AirportFacility, AirportPrivateType, BoundaryType, RunwayLightingType} from '@microsoft/msfs-sdk';
import {bootUnit, HeadlessUnit, NEAREST_SEARCH_WAIT_MS, settle} from '../../../harness/boot';
import {Screen} from '../../../harness/render/screen';
import {airport, intersection, ndb, userAirport, vor} from '@klncore/testing/navdata/builders';
import {collectStatusMessages} from '../../../harness/statusLine';
import {airspace} from '@klncore/testing/navdata/airspaces';
import {unpackFacility} from '@klncore/data/navdata/NearestList';
import {savedFlightplan, storedSetting} from '../../../harness/storage';

describe('APT 1 page', () => {
    // 5-17: a user airport is created by entering its latitude and longitude, and the cursor goes to the latitude
    it('creates a user airport at the user position without an error (5-17, #65)', async () => {
        const unit = await bootUnit();
        await unit.panel.selectPage('R', 'APT 1');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'ZZZZ');
        await unit.panel.cursorTo('R', 'USER POS?');
        await unit.panel.ent();

        const screen = Screen.read();
        expect(unit.errors).toEqual([]);
        expect(screen.status().right).toBe('CRSR');
        expect(screen.rows('R')[0]).toBe(' ZZZZ      ');
        // The latitude is the focused field (row 4), the longitude (row 5) is not
        expect(unit.panel.focused('R').row).toBe(4);

        await unit.panel.outer('R', 1);

        expect(unit.errors).toEqual([]);
        expect(unit.panel.focused('R').row).toBe(5);
    });
});

/**
 * Scanning after the shown nearest entry dropped off the nearest list (#39, c2e7b8e, d202f4a).
 * The nearest search radius is 200 NM, so a teleport of 10 degrees of latitude drops an entry at once; flying there
 * would take hundreds of NM.
 */
describe('APT 1 page on a nearest entry', () => {
    // Invented airports on one meridian, 0.2 degrees (12 NM) apart; KZZZ is far out of the 200 NM search radius
    const kaaa = airport('KAAA', 47.0, 8.0);
    const kbbb = airport('KBBB', 47.2, 8.0);
    const kccc = airport('KCCC', 47.4, 8.0);
    const kzzz = airport('KZZZ', 57.1, 8.0);

    /** The aircraft is 0.6 NM from KBBB; the emergency nearest function (3-23) shows the nearest airport on APT 1 */
    async function bootAtNearest(): Promise<HeadlessUnit> {
        const unit = await bootUnit({facilities: [kaaa, kbbb, kccc, kzzz], position: {lat: 47.19, lon: 8.0}});
        // The nearest search runs every 10 s. The booted unit has its boot messages, so MSG then ENT has an effect.
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        await unit.panel.msg();
        await unit.panel.ent();
        // Precondition, not the claim
        expect(Screen.read().rows('R')[0]).toBe(' KBBB  nr 1');
        return unit;
    }

    /** KBBB is removed from the list, the page still holds the object. KZZZ, 6 NM away, is the only entry then. */
    async function dropEntry(unit: HeadlessUnit): Promise<void> {
        unit.env.sim.set('PLANE LATITUDE', 'degrees', 57.0);
        // The nearest list searches every 10 s and drops KBBB at the next search; 25 s is a generous margin
        await vi.advanceTimersByTimeAsync(25000);
    }

    // 3-24: with the cursor off, the airport stays displayed and its nr changes with the aircraft's position. (The case
    // with the cursor parked on nr 1 is another one; its test is in "APT 1 page with the cursor on the nearest rank".)
    it('follows the aircraft with the nr of the shown airport (3-24, d202f4a)', async () => {
        const unit = await bootAtNearest();

        // KCCC (47.4) is the nearest now, so KBBB is the second: 0.19 degrees of latitude (11.4 NM) south, bearing 180
        unit.env.sim.set('PLANE LATITUDE', 'degrees', 47.39);
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);

        expect(Screen.read().rows('R')[0]).toBe(' KBBB  nr 2');
        expect(Screen.read().rows('R')[4]).toBe('     180°to');
        expect(Screen.read().rows('R')[5]).toBe('     11.4nm');
    });

    // The KLN 89 trainer, 2026-12-31: the scan goes on in the nearest list from the rank the last match has at the step.
    // The guide does not describe the case. KAAA is 11.4 NM away and KCCC 12.6 NM, so KAAA is nr 2 and KCCC nr 3
    describe('with an ident without a match typed over it (#714)', () => {
        /** The third character of the airport shown changed to one no airport has, the cursor off, the scan knob pulled */
        async function typeMiss(unit: HeadlessUnit, ch: string, ident: string): Promise<void> {
            await unit.panel.cursor('R');
            await unit.panel.outer('R', 2);
            await setChar(unit, ch);
            expect(Screen.read().rows('R')[0]).toBe(` ${ident}       `);
            await unit.panel.cursor('R');
            await unit.panel.scan();
        }

        async function step(unit: HeadlessUnit, clicks: number): Promise<string> {
            await unit.panel.inner('R', clicks);
            await vi.advanceTimersByTimeAsync(400);
            return Screen.read().rows('R')[0];
        }

        it('scans clockwise to the next rank, and on to the first airport of the complete list', async () => {
            const unit = await bootAtNearest();
            await typeMiss(unit, 'N', 'KBN');
            expect([await step(unit, 1), await step(unit, 1), await step(unit, 1)]).toEqual([' KAAA  nr 2', ' KCCC  nr 3', ' KAAA      ']);
            expect(unit.errors).toEqual([]);
        });

        it('scans counterclockwise to nr 1 itself from nr 1, and stays there', async () => {
            const unit = await bootAtNearest();
            await typeMiss(unit, 'N', 'KBN');
            expect([await step(unit, -1), await step(unit, -1)]).toEqual([' KBBB  nr 1', ' KBBB  nr 1']);
        });

        it('scans counterclockwise to the rank before', async () => {
            const unit = await bootAtNearest();
            await unit.panel.scan();
            expect([await step(unit, 1), await step(unit, 1)]).toEqual([' KAAA  nr 2', ' KCCC  nr 3']);
            await unit.panel.scan();
            await typeMiss(unit, 'N', 'KCN');
            expect(await step(unit, -1)).toBe(' KAAA  nr 2');
        });

        it('goes by the rank the last match has at the step', async () => {
            const unit = await bootAtNearest();
            await typeMiss(unit, 'N', 'KBN');
            // KCCC is nr 1 now, KBBB nr 2 and KAAA nr 3
            unit.env.sim.set('PLANE LATITUDE', 'degrees', 47.39);
            await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
            expect(await step(unit, 1)).toBe(' KAAA  nr 3');
        });

        it('scans the complete list once the last match left the nearest list', async () => {
            const unit = await bootAtNearest();
            await typeMiss(unit, 'N', 'KBN');
            await dropEntry(unit);
            expect(await step(unit, 1)).toBe(' KCCC      ');
        });

        it('scans the complete list once the ident matched again', async () => {
            const unit = await bootAtNearest();
            await unit.panel.cursor('R');
            await unit.panel.outer('R', 2);
            await setChar(unit, 'C'); // KBC: no airport
            await setChar(unit, 'B'); // KBBB again, by its ident
            expect(Screen.read().rows('R')[0]).toBe(' KBBB      ');
            await unit.panel.cursor('R');
            await unit.panel.scan();
            expect(await step(unit, 1)).toBe(' KCCC      ');
        });
    });

    describe('after the entry dropped off the list (characterization)', () => {
        it('shows the airport with a blank nr and its coordinates (c2e7b8e, d202f4a)', async () => {
            const unit = await bootAtNearest();
            await dropEntry(unit);

            expect(Screen.read().rows('R')[0]).toBe(' KBBB      ');
            // KBBB's coordinates, no longer bearing and distance. The longitude row (row 5) is left out of these three
            // tests: its blank-padded degree below 10 is held by the #230 tests of NAV 2 and the displays. The latitude row holds
            // the coordinates.
            expect(Screen.read().rows('R')[4]).toBe('N 47°12.00\'');
        });

        // The checks are independent: the ident, the coordinates and the error channels (unit.errors and
        // unit.consoleErrors) each catch a different break (see the commit message)
        it('scans left to the previous airport of the complete list (c2e7b8e, d202f4a)', async () => {
            const unit = await bootAtNearest();
            await dropEntry(unit);

            await unit.panel.scan();
            await unit.panel.inner('R', -1);

            expect(Screen.read().rows('R')[0]).toBe(' KAAA      ');
            expect(Screen.read().rows('R')[4]).toBe('N 47°00.00\'');
            expect(unit.errors).toEqual([]);
            expect(unit.consoleErrors).toEqual([]);
        });

        it('scans right to the next airport of the complete list (c2e7b8e, d202f4a)', async () => {
            const unit = await bootAtNearest();
            await dropEntry(unit);

            await unit.panel.scan();
            await unit.panel.inner('R', 1);

            expect(Screen.read().rows('R')[0]).toBe(' KCCC      ');
            expect(Screen.read().rows('R')[4]).toBe('N 47°24.00\'');
            expect(unit.errors).toEqual([]);
            expect(unit.consoleErrors).toEqual([]);
        });
    });
});

// Invented airports, a few NM apart. Typing KC matches KCCC; KCZ matches nothing, and KCCC was the last match.
const world = () => ({
    facilities: [airport('KAAA', 47.0, 8.0), airport('KBBB', 47.02, 8.0), airport('KCCC', 47.04, 8.0), airport('KDDD', 47.06, 8.0)],
    position: {lat: 47.0, lon: 8.0},
});
const CHARSET = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', ' ', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z'];

/** Sets the character of the focused selector cell with the inner knob, the shorter way around the selector's characters */
async function setChar(unit: HeadlessUnit, ch: string): Promise<void> {
    for (let guard = 0; unit.panel.focused('R').text[0] !== ch; guard++) {
        expect(guard).toBeLessThan(CHARSET.length);
        let delta = CHARSET.indexOf(ch) - CHARSET.indexOf(unit.panel.focused('R').text[0]);
        if (delta > CHARSET.length / 2) delta -= CHARSET.length;
        if (delta < -CHARSET.length / 2) delta += CHARSET.length;
        await unit.panel.inner('R', delta > 0 ? 1 : -1);
    }
}

/** APT 1 with K and C typed char by char: the page shows KCCC, the last match */
async function typeKc(): Promise<HeadlessUnit> {
    const unit = await bootUnit(world());
    await unit.panel.selectPage('R', 'APT 1');
    await unit.panel.cursor('R');
    await setChar(unit, 'K');
    await unit.panel.outer('R', 1);
    await setChar(unit, 'C');
    return unit;
}

/**
 * Scanning from a typed ident that matches no waypoint. Checked in the KLN 89 trainer (2026-10-07; the 89 shows dashes
 * and no CREATE NEW state, but its scan is the same): the scan is relative to the last waypoint the ident entry matched,
 * not to the typed ident. Clockwise shows that waypoint's successor, counterclockwise its predecessor. In the trainer
 * the typed ident sorted after its last match, and counterclockwise showed the predecessor of the last match, where a
 * scan from the typed ident would have shown the last match itself. 3-21 gives the alphabetical order of the scan.
 */
describe('APT 1 page scanning from a typed ident that matches no airport (3-21)', () => {
    /** APT 1 with KCZ entered with the knobs (enterIdent) and the cursor off: the state the scans start from */
    async function enterKcz(): Promise<HeadlessUnit> {
        const unit = await bootUnit(world());
        await unit.panel.selectPage('R', 'APT 1');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'KCZ');
        await unit.panel.cursor('R');
        return unit;
    }

    /** KCZ entered as above, the scan knob pulled; one slow click of the inner knob follows */
    async function scanFromKcz(clicks: number): Promise<HeadlessUnit> {
        const unit = await enterKcz();
        await unit.panel.scan();
        await unit.panel.inner('R', clicks);
        await vi.advanceTimersByTimeAsync(400);
        return unit;
    }

    // The passing siblings of the scan tests: after KC the page shows KCCC, the last match, and after KCZ the page offers to
    // create a waypoint, typed char by char and (below) on the path of the scan tests. Without them the scans could start
    // anywhere.
    // The name row of KCCC is not asserted here: the #265 test below holds it.
    it('shows KCCC after KC and the CREATE NEW state after KCZ (3-21, 5-16)', async () => {
        const unit = await typeKc();
        expect(Screen.read().rows('R')[0]).toBe(' KCCC      ');

        await unit.panel.outer('R', 1);
        await setChar(unit, 'Z');

        const rows = Screen.read().rows('R');
        expect([rows[0], rows[2], rows[3]]).toEqual([' KCZ       ', 'CREATE NEW ', 'WPT AT:    ']);
    });

    // 3-26: names are shortened only where they are too long for the display, and "KCCC AIRPORT" (the builder names every
    // airport "<ident> AIRPORT") fits the two name rows. Figures 3-71 and 3-84 show a listed word inside a longer word
    // (WESTCHESTER, NEWPORT) staying whole. So the name stays whole and continues on the second row after the eleventh
    // cell (figure 3-85).
    it('shows the name KCCC AIRPORT with the word AIRPORT whole (3-26, #265)', async () => {
        const unit = await typeKc();

        expect(Screen.read().rows('R').slice(1, 3)).toEqual(['KCCC AIRPOR', 'T          ']);
    });

    it('shows the CREATE NEW state for KCZ entered the way the scan tests enter it (5-16)', async () => {
        const unit = await enterKcz();

        const rows = Screen.read().rows('R');
        expect([rows[0], rows[2], rows[3]]).toEqual([' KCZ       ', 'CREATE NEW ', 'WPT AT:    ']);
    });

    it('scans clockwise to the waypoint after the last match (3-21, #202)', async () => {
        const unit = await scanFromKcz(1);

        expect(Screen.read().rows('R')[0]).toBe(' KDDD      ');
    });

    // A scan from the typed ident would show KCCC (the airport before KCZ), so this case tells the two readings apart
    it('scans counterclockwise to the waypoint before the last match (3-21, #202)', async () => {
        const unit = await scanFromKcz(-1);

        expect(Screen.read().rows('R')[0]).toBe(' KBBB      ');
    });
});

/**
 * The KLN 89 trainer, 2026-12-31 (#642; the KLN 90B's guide does not describe the case): a scan step from a typed ident
 * without a match that finds no neighbor of the last match shows the last match itself. Counterclockwise the nearest list
 * comes first, as from the first airport shown (3-23)
 */
describe('APT 1 page scanning outward from a last match at an end of the list (3-21, #642)', () => {
    /** An ident typed char by char, whose last character matches nothing, then one click of the scan */
    async function scanAfterMiss(ident: string, clicks: number, position: { lat: number, lon: number }): Promise<HeadlessUnit> {
        const unit = await bootUnit({...world(), position});
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        await unit.panel.selectPage('R', 'APT 1');
        await unit.panel.cursor('R');
        for (let i = 0; i < ident.length; i++) {
            if (i > 0) {
                await unit.panel.outer('R', 1);
            }
            await setChar(unit, ident[i]);
        }
        expect(Screen.read().rows('R')[0]).toBe(` ${ident.padEnd(10, ' ')}`);
        await unit.panel.cursor('R');
        await unit.panel.scan();
        await unit.panel.inner('R', clicks);
        await vi.advanceTimersByTimeAsync(400);
        return unit;
    }

    const FAR = {lat: 0, lon: 0};

    // ZZXA is the harness's own airport, the last of every world
    it('shows the last airport clockwise', async () => {
        const unit = await scanAfterMiss('ZA', 1, FAR);
        expect(Screen.read().rows('R')[0]).toBe(' ZZXA      ');
        expect(unit.props.memory.aptPage.lastMatch).toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it('shows the first airport counterclockwise without a nearest airport', async () => {
        const unit = await scanAfterMiss('KAZ', -1, FAR);
        expect(Screen.read().rows('R')[0]).toBe(' KAAA      ');
        expect(unit.errors).toEqual([]);
    });

    it('goes to the far end of the nearest list counterclockwise from the first airport', async () => {
        const unit = await scanAfterMiss('KAZ', -1, world().position);
        expect(Screen.read().rows('R')[0]).toBe(' KDDD  nr 4');
        expect(unit.errors).toEqual([]);
    });
});

describe('APT 1 page scanning after a typed ident matched again (characterization, #202)', () => {
    // Characterization: the clockwise scan starts from the last match too. KCB sorts before its last match KCCC, so a
    // scan from the typed ident would show KCCC and one from the last match shows KDDD. The trainer record shows only the
    // case where the typed ident sorts after its last match, so this is not a trainer check.
    it('scans clockwise from the last match when the typed ident sorts before it (characterization, #202)', async () => {
        const unit = await typeKc();
        await unit.panel.outer('R', 1);
        await setChar(unit, 'B'); // KCB: miss, before KCCC
        expect(Screen.read().rows('R')[0]).toBe(' KCB       ');
        await unit.panel.cursor('R');

        await unit.panel.scan();
        await unit.panel.inner('R', 1);
        await vi.advanceTimersByTimeAsync(400);

        expect(Screen.read().rows('R')[0]).toBe(' KDDD      ');
    });

    // Characterization of the last match's rule: a second miss in a row keeps the last match
    it('scans from the last match after two typed idents in a row matched nothing (characterization, #202)', async () => {
        const unit = await typeKc();
        await unit.panel.outer('R', 1);
        await setChar(unit, 'Z'); // KCZ: miss
        await setChar(unit, 'Y'); // KCY: miss again
        expect(Screen.read().rows('R')[0]).toBe(' KCY       ');
        await unit.panel.cursor('R');

        await unit.panel.scan();
        await unit.panel.inner('R', -1);
        await vi.advanceTimersByTimeAsync(400);

        expect(Screen.read().rows('R')[0]).toBe(' KBBB      ');
    });

    // Characterization of the last match's rule (design section 3A, approved in chat; the trainer record does not say
    // how a later match behaves): a typed ident that matches again clears the last match, and a later miss starts from
    // that match. KCZ misses (last match KCCC), KD matches KDDD; KDZ misses and the scan starts from KDDD
    async function typeKczThenKdz(): Promise<HeadlessUnit> {
        const unit = await typeKc();
        await unit.panel.outer('R', 1);
        await setChar(unit, 'Z'); // KCZ
        await unit.panel.outer('R', -1);
        await setChar(unit, 'D'); // KD: KDDD
        expect(Screen.read().rows('R')[0]).toBe(' KDDD      ');
        await unit.panel.outer('R', 1);
        await setChar(unit, 'Z'); // KDZ
        expect(Screen.read().rows('R')[0]).toBe(' KDZ       ');
        await unit.panel.cursor('R');
        return unit;
    }

    it('scans from KDDD, the latest match, and not from KCCC, after KDZ missed (characterization, #202)', async () => {
        const unit = await typeKczThenKdz();

        await unit.panel.scan();
        await unit.panel.inner('R', -1);
        await vi.advanceTimersByTimeAsync(400);

        expect(Screen.read().rows('R')[0]).toBe(' KCCC      ');
    });

    it('clears the last match of the page memory when the typed ident matches again (characterization, #202)', async () => {
        const unit = await typeKc();
        await unit.panel.outer('R', 1);
        await setChar(unit, 'Z'); // KCZ: the miss keeps KCCC as the last match
        expect(unpackFacility(unit.props.memory.aptPage.lastMatch)?.icaoStruct.ident).toBe('KCCC');

        await unit.panel.outer('R', -1);
        await setChar(unit, 'B'); // KB matches KBBB

        expect(Screen.read().rows('R')[0]).toBe(' KBBB      ');
        expect(unit.props.memory.aptPage.lastMatch).toBeNull();
    });
});

/** The aircraft sits at 47 N 12 E, so that no coordinate on the right half has a degree below 10 (#230) */
const POS = {lat: 47.0, lon: 12.0};

/** Shows the first airport of the scan list on APT 1 and lets the airspace search finish */
async function showApt1(unit: HeadlessUnit): Promise<string[]> {
    return unit.panel.show('R', 'APT 1', {waitMs: 2000});
}

const military = (lon = 12.0) => ({...airport('KAAA', 47.1, lon), airportPrivateType: AirportPrivateType.Military} as AirportFacility);
/** A Class B triangle over 47.1 N 11.9 E (the triangle of NearestUtils.test.ts, moved to 12 E) */
const classB = () => airspace('TEST CLASS B', BoundaryType.ClassB, [[47.2, 11.8], [47.2, 12.2], [46.8, 11.8]]);

describe('APT 1 page (characterization)', () => {
    // The database view is held cell by cell by the spec test below; this holds the nearest view as a whole. The mask is
    // left out: the rank flashes.
    it('shows a nearest airport', async () => {
        const kaaa = airport('KAAA', 47.2, 12.0, {name: 'SPRINGFIELD MUNICIPAL'});
        const unit = await bootUnit({facilities: [kaaa], position: POS});
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        await unit.panel.msg();
        await unit.panel.ent();

        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('R')).toMatchInlineSnapshot(`
          [
            " KAAA  nr 1",
            "SPRINGFIELD",
            " MUNICIPAL ",
            "  5000' HRD",
            "     000°to",
            "     12.0nm",
          ]
        `);
    });

    // The cursor on the ident of a database airport
    it('shows the cursor on the ident', async () => {
        const unit = await bootUnit({facilities: [airport('KAAA', 47.1, 12.0, {name: 'SPRINGFIELD MUNICIPAL'})], position: POS});
        await showApt1(unit);
        await unit.panel.cursor('R');

        expect(Screen.read().maskRows('R')).toMatchInlineSnapshot(`
          [
            ".I.........",
            "...........",
            "...........",
            "...........",
            "...........",
            "...........",
          ]
        `);
    });
});

describe('APT 1 page of a database airport', () => {
    // 3-42, figure 3-133: the ident, the name on two rows, the airspace and type row (blank for a public airport under
    // no airspace), then the latitude and longitude. Figure 3-71 shows a name longer than a row cut after eleven cells,
    // the blank between the words starting the second row.
    it('shows the ident, the name, the type row and the position (3-42)', async () => {
        const unit = await bootUnit({facilities: [airport('KAAA', 47.1, 12.0, {name: 'SPRINGFIELD MUNICIPAL'})], position: POS});

        expect(await showApt1(unit)).toEqual([
            ' KAAA      ',
            'SPRINGFIELD',
            ' MUNICIPAL ',
            '           ',
            'N 47°06.00\'',
            'E 12°00.00\'',
        ]);
    });

    // 3-42: MILTRY and PRIVAT appear on the type row of a military and of a private airport
    it.each([
        ['military', AirportPrivateType.Military, 'MILTRY'],
        ['private', AirportPrivateType.Private, 'PRIVAT'],
    ])('names a %s airport on the type row (3-42)', async (_kind, type, word) => {
        const unit = await bootUnit({facilities: [{...airport('KAAA', 47.1, 12.0), airportPrivateType: type} as AirportFacility], position: POS});

        expect((await showApt1(unit))[3].trim()).toBe(word);
    });

    // 3-42: MILTRY stands on the right side of the type row; CL B, CL C, CTA or TMA on its left
    it('puts MILTRY on the right side of the type row (3-42, #264)', async () => {
        const unit = await bootUnit({facilities: [military()], position: POS});

        expect((await showApt1(unit))[3]).toBe('     MILTRY');
    });

    // The same rule with a Class B airspace above the airport: both words fit on the row, with a blank between them
    it('shows CL B and MILTRY apart on the type row (3-42, #264)', async () => {
        const unit = await bootUnit({facilities: [military(11.9)], position: POS, altitudeFt: 0, airspaces: [classB()]});

        expect((await showApt1(unit))[3]).toBe('CL B MILTRY');
    });

    // 3-42: CL B, CL C, CTA and TMA all stand on the left of the type row, whatever the airport type is on the right
    it.each([
        ['CL B', 'TEST CLASS B', BoundaryType.ClassB],
        ['CL C', 'TEST CLASS C', BoundaryType.ClassC],
        ['CTA ', 'TEST CTA', BoundaryType.ClassE],
        ['TMA ', 'TEST TMA', BoundaryType.ClassE],
    ])('puts %s on the left and MILTRY on the right of the type row (3-42)', async (letters, name, type) => {
        const area = airspace(name, type, [[47.2, 11.8], [47.2, 12.2], [46.8, 11.8]]);
        const unit = await bootUnit({facilities: [military(11.9)], position: POS, altitudeFt: 0, airspaces: [area]});

        expect((await showApt1(unit))[3]).toBe(letters + ' MILTRY');
    });

    // 3-42: the airspace letters stand on the left of the row, also when no airport type follows
    it('puts CL B at the left of the type row of a public airport (3-42)', async () => {
        const unit = await bootUnit({facilities: [airport('KAAA', 47.1, 11.9)], position: POS, altitudeFt: 0, airspaces: [classB()]});

        expect((await showApt1(unit))[3]).toBe('CL B       ');
    });

    // Where PRIVAT stands is not specified; the code gives it the place of MILTRY, which this pins as it is
    it('puts PRIVAT where MILTRY stands (characterization)', async () => {
        const unit = await bootUnit({facilities: [{...airport('KAAA', 47.1, 12.0), airportPrivateType: AirportPrivateType.Private} as AirportFacility], position: POS});

        expect((await showApt1(unit))[3]).toBe('     PRIVAT');
    });

    // 3-26: whole words are abbreviated (Saint to ST, Regional to REG) in a name too long for the display, and the name
    // is cut after eleven cells (figure 3-85). A first word of eight characters or fewer stays (FORT, SAINT).
    it.each([
        ['FORT SMITH REGIONAL AIRPORT DISTRICT', ['FORT SMITH ', 'REG AIRPORT']],
        ['SAINT CLAIR COUNTY INTERNATIONAL', ['SAINT CLAIR', ' COUNTY INT']],
    ])('abbreviates the words of %s (3-26)', async (name, rows) => {
        const unit = await bootUnit({facilities: [airport('KAAA', 47.1, 12.0, {name})], position: POS});

        expect((await showApt1(unit)).slice(1, 3)).toEqual(rows);
    });

    // 3-26: names are shortened only where they are too long for the display
    it('shows FORT SMITH REGIONAL whole because it fits (3-26)', async () => {
        const unit = await bootUnit({facilities: [airport('KAAA', 47.1, 12.0, {name: 'FORT SMITH REGIONAL'})], position: POS});

        expect((await showApt1(unit)).slice(1, 3)).toEqual(['FORT SMITH ', 'REGIONAL   ']);
    });

    // Figures 3-71 and 3-84 show WESTCHESTER and NEWPORT MUN, so a word that only contains West or Port stays whole. The
    // names are longer than the two rows, so that the rules apply at all; the it.each above is the sibling: the same
    // page shortens whole words.
    it('keeps WESTCHESTER whole (3-26, #265)', async () => {
        const unit = await bootUnit({facilities: [airport('KAAA', 47.1, 12.0, {name: 'WESTCHESTER COUNTY AIRPORT'})], position: POS});

        expect((await showApt1(unit))[1]).toBe('WESTCHESTER');
    });

    it('keeps NEWPORT whole (3-26, #265)', async () => {
        const unit = await bootUnit({facilities: [airport('KAAA', 47.1, 12.0, {name: 'ALPHA NEWPORT MUNICIPAL AIRPORT'})], position: POS});

        expect((await showApt1(unit)).slice(1, 3)).toEqual(['ALPHA NEWPO', 'RT MUNICIPA']);
    });

    // 3-26 deletes the word The; the name then starts with the next word, not with a blank. Only a name too long for the
    // display is shortened, so the name here is longer than the two rows.
    it('deletes a leading THE without leaving a blank (3-26, #265)', async () => {
        const unit = await bootUnit({facilities: [airport('KAAA', 47.1, 12.0, {name: 'THE HARTSFIELD ATLANTA INTERNATIONAL'})], position: POS});

        expect((await showApt1(unit)).slice(1, 3)).toEqual(['HARTSFIELD ', 'ATLANTA INT']);
    });

    // 3-42: an arrow precedes the ident of the active waypoint. FPL 0 KBBB to KAAA makes KAAA active.
    it('shows the arrow before the ident of the active airport (3-42)', async () => {
        const kaaa = airport('KAAA', 47.1, 12.0);
        const kbbb = airport('KBBB', 47.3, 12.0);
        const unit = await bootUnit({facilities: [kaaa, kbbb], position: POS, storage: savedFlightplan(0, [kbbb, kaaa])});
        await settle(unit);

        expect((await showApt1(unit))[0]).toBe('›KAAA      ');
    });

    // C-1: NO APT WPTS when the APT pages are selected and there is no airport, neither in the database nor a user one
    it('says NO APT WPTS without any airport (C-1)', async () => {
        const unit = await bootUnit({
            facilities: [vor('ABC', 47.1, 12.1), ndb('NDA', 47.1, 12.2), intersection('ALPHA', 47.1, 12.3)],
            defaultNavdata: false, position: POS,
        });
        await unit.panel.selectPage('R', 'APT 1');

        expect(Screen.read().status().mode).toBe('NO APT WPTS');
    });
});

describe('APT 1 page in the nearest list', () => {
    /** One airport north of the aircraft, its runway lit, shown by MSG then ENT (3-23) */
    async function bootNearest(latitude: number): Promise<HeadlessUnit> {
        const kaaa = airport('KAAA', latitude, 12.0, {name: 'SPRINGFIELD'});
        (kaaa.runways[0] as { lighting: RunwayLightingType }).lighting = RunwayLightingType.FullTime;
        const unit = await bootUnit({facilities: [kaaa], position: POS});
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS); // the nearest search runs every 10 s
        await unit.panel.msg();
        await unit.panel.ent();
        return unit;
    }

    // 3-22, 3-42, figures 3-71 and 3-134: nr and the rank after the ident, the longest runway's length, surface and
    // lighting instead of the type row, the bearing and distance instead of the coordinates. KAAA 0.2 degrees north is
    // 12.0 NM away.
    it('shows the longest runway, the bearing and the distance (3-22, 3-42)', async () => {
        const unit = await bootNearest(47.2);

        const rows = Screen.read().rows('R');
        expect(rows[0]).toBe(' KAAA  nr 1');
        expect(rows[3].trim()).toBe('5000\' HRD');
        expect(rows[4]).toBe('L    000°to');
        expect(rows[5]).toBe('     12.0nm');
    });

    // Figures 3-71, 3-76, 3-134 and 3-154 show a nearest distance below 10 NM with a leading zero (04.1nm, 03.1nm,
    // 06.5nm). KAAA 0.068 degrees north is 4.1 NM away. (The KLN 89 trainer shows 4.0nm without the zero; the
    // maintainer ruled for the 90B figures.)
    it('shows a distance below 10 NM with a leading zero (3-22, #266)', async () => {
        const unit = await bootNearest(47.068);

        expect(Screen.read().rows('R')[5]).toBe('     04.1nm');
    });

    // 3-22, the sibling of the test above: the page shows KAAA in the nearest format at that distance
    it('shows the nearest format 4.1 NM from the airport (3-22)', async () => {
        const unit = await bootNearest(47.068);

        expect(Screen.read().rows('R')[0]).toBe(' KAAA  nr 1');
        expect(Screen.read().rows('R')[5].trim()).toMatch(/^04\.1nm$/);
    });

    // 3-22: the bearing to the airport, or dashes where there is none. With the aircraft exactly on KAAA there is no
    // bearing to it; the whole nearest list shares the bearing, so the other waypoint pages follow (#432)
    it('shows dashes for the bearing with the aircraft exactly on the airport (3-22, #432)', async () => {
        const unit = await bootNearest(POS.lat);

        const rows = Screen.read().rows('R');
        expect(rows[0]).toBe(' KAAA  nr 1');
        expect(rows[4]).toBe('L    ---°to');
        expect(unit.errors).toEqual([]);
    });
});

describe('APT 1 page with the cursor on the nearest rank', () => {
    /**
     * KBBB is the nearest airport at the start: MSG, ENT shows it as nr 1 (3-23), the right cursor is parked on nr 1
     * (3-24). Then the aircraft moves north next to KCCC and the nearest search runs again.
     */
    async function parkOnNr1ThenMove(): Promise<HeadlessUnit> {
        const unit = await bootUnit({facilities: [airport('KBBB', 47.2, 12.0), airport('KCCC', 47.6, 12.0)], position: {lat: 47.19, lon: 12.0}});
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        await unit.panel.msg();
        await unit.panel.ent();
        await unit.panel.cursor('R');
        await unit.panel.cursorTo('R', 'nr 1');
        expect(Screen.read().rows('R')[0]).toBe(' KBBB  nr 1');

        unit.env.sim.set('PLANE LATITUDE', 'degrees', 47.59);
        await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
        return unit;
    }

    // 3-24, the sibling of the test below: the cursor stays on the rank, and the unit's nearest list has KCCC first, so
    // the test below fails on the page only
    it('keeps the cursor on the rank while the nearest list changes (3-24)', async () => {
        const unit = await parkOnNr1ThenMove();

        expect(unit.panel.focused('R').text).toBe('nr 1');
        expect(unit.props.nearestLists.aptNearestList.getNearestList().map(w => w.facility.icaoStruct.ident)).toEqual(['KCCC', 'KBBB']);
    });

    // 3-24: as long as the cursor stays parked on NR 1, the page keeps showing the nearest airport as the flight goes
    // on. Checked in the KLN 89 trainer (2026-10-07): the page switched to the new nearest airport at rank 1 and kept
    // tracking it. With the cursor off, the shown airport stays and its rank counts up (the spec test of "APT 1 page on
    // a nearest entry").
    it('follows the nearest airport while the cursor is parked on nr 1 (3-24, KLN 89 trainer, #268)', async () => {
        const unit = await parkOnNr1ThenMove();

        expect(Screen.read().rows('R')[0]).toBe(' KCCC  nr 1');
    });

    describe('the parked rank (characterization: neither 3-24 nor the KLN 89 trainer show these cases, #268)', () => {
        const kbbb = airport('KBBB', 47.2, 12.0);
        const kccc = airport('KCCC', 47.6, 12.0);
        const kddd = airport('KDDD', 48.0, 12.0);
        // 600 NM and more from the aircraft at the start, the only airport within the search radius at 57.0
        const kzzz = airport('KZZZ', 57.1, 12.0);

        /** KBBB is the nearest at the start and the cursor is parked on nr 1 for some display ticks, so the page holds the rank */
        async function parkOnNr1(facilities: AirportFacility[]): Promise<HeadlessUnit> {
            const unit = await bootUnit({facilities, position: {lat: 47.19, lon: 12.0}});
            await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
            await unit.panel.msg();
            await unit.panel.ent();
            await unit.panel.cursor('R');
            await unit.panel.cursorTo('R', 'nr 1');
            await vi.advanceTimersByTimeAsync(1000);
            expect(Screen.read().rows('R')[0]).toBe(' KBBB  nr 1');
            return unit;
        }

        // KDDD is 139 NM from the aircraft at the start and out of the 200 NM search radius from 45.0 degrees; KBBB and KCCC stay
        const kfar = airport('KDDD', 49.5, 12.0);

        it('shows the last entry when the list shrinks below the parked rank', async () => {
            const unit = await parkOnNr1([kbbb, kccc, kfar]);
            await unit.panel.cursor('R'); // The cursor leaves nr 1
            unit.env.sim.set('PLANE LATITUDE', 'degrees', 49.5);
            await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
            expect(Screen.read().rows('R')[0]).toBe(' KBBB  nr 3'); // Precondition: KBBB is the third of three
            await unit.panel.cursor('R');
            await unit.panel.cursorTo('R', 'nr 3');
            await vi.advanceTimersByTimeAsync(1000);

            unit.env.sim.set('PLANE LATITUDE', 'degrees', 45.0);
            await vi.advanceTimersByTimeAsync(25000); // KDDD leaves the search radius; KBBB stays in the list, now the first

            expect(unit.props.nearestLists.aptNearestList.getNearestList().map(w => w.facility.icaoStruct.ident)).toEqual(['KBBB', 'KCCC']);
            expect(Screen.read().rows('R')[0]).toBe(' KCCC  nr 2');
            expect(unit.errors).toEqual([]);
            expect(unit.consoleErrors).toEqual([]);
        });

        it('keeps the shown airport when the list is empty', async () => {
            const unit = await parkOnNr1([kbbb, kzzz]);

            unit.env.sim.set('PLANE LATITUDE', 'degrees', 37.0);
            await vi.advanceTimersByTimeAsync(25000); // Both airports are out of the search radius

            expect(unit.props.nearestLists.aptNearestList.getNearestList()).toEqual([]);
            expect(Screen.read().rows('R')[0]).toBe(' KBBB      ');
            expect(unit.errors).toEqual([]);
            expect(unit.consoleErrors).toEqual([]);
        });

        it('parks on the rank the page shows when the cursor returns, not on the rank it left', async () => {
            const unit = await parkOnNr1([kbbb, kccc, kddd]);
            await unit.panel.cursor('R'); // The cursor leaves nr 1
            await vi.advanceTimersByTimeAsync(1000);
            unit.env.sim.set('PLANE LATITUDE', 'degrees', 47.59);
            await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
            expect(Screen.read().rows('R')[0]).toBe(' KBBB  nr 2'); // Precondition: the shown airport stays, its rank counts up

            await unit.panel.cursor('R');
            await unit.panel.cursorTo('R', 'nr 2');
            await vi.advanceTimersByTimeAsync(1000);

            expect(Screen.read().rows('R')[0]).toBe(' KBBB  nr 2');
        });

        it('follows a parked rank above 1', async () => {
            const unit = await parkOnNr1([kbbb, kccc, kddd]);
            await unit.panel.cursor('R'); // The cursor leaves nr 1
            unit.env.sim.set('PLANE LATITUDE', 'degrees', 47.59);
            await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);
            expect(Screen.read().rows('R')[0]).toBe(' KBBB  nr 2'); // Precondition: the shown airport stays, its rank counts up
            await unit.panel.cursor('R');
            await unit.panel.cursorTo('R', 'nr 2');
            await vi.advanceTimersByTimeAsync(1000);

            // The aircraft is at KDDD: KDDD is the nearest, KCCC the second, KBBB the third
            unit.env.sim.set('PLANE LATITUDE', 'degrees', 48.0);
            await vi.advanceTimersByTimeAsync(NEAREST_SEARCH_WAIT_MS);

            expect(unit.props.nearestLists.aptNearestList.getNearestList().map(w => w.facility.icaoStruct.ident)).toEqual(['KDDD', 'KCCC', 'KBBB']);
            expect(Screen.read().rows('R')[0]).toBe(' KCCC  nr 2');
            expect(unit.panel.focused('R').text).toBe('nr 2');
        });
    });
});

describe('APT 1 page creating a user airport', () => {
    /** FARM typed on APT 1, which has no match, so the page offers CREATE NEW WPT AT (5-16, figure 5-54) */
    async function typeFarm(position = POS): Promise<HeadlessUnit> {
        const unit = await bootUnit({position});
        await unit.panel.selectPage('R', 'APT 1');
        await unit.panel.cursor('R');
        await unit.panel.enterIdent('R', 'FARM');
        return unit;
    }

    // 5-16, figure 5-54
    it('offers to create the waypoint at the user or the present position (5-16)', async () => {
        await typeFarm();

        expect(Screen.read().rows('R')).toEqual([
            ' FARM      ',
            '           ',
            'CREATE NEW ',
            'WPT AT:    ',
            'USER POS?  ',
            'PRES POS?  ',
        ]);
    });

    // 5-16 step 7, figure 5-55: PRES POS? creates the airport at the present position, and APT 1 shows it with the
    // cursor off
    it('creates the airport at the present position with PRES POS? (5-16)', async () => {
        const unit = await typeFarm({lat: 47.25, lon: 12.5});
        await unit.panel.cursorTo('R', 'PRES POS?');
        await unit.panel.ent();

        expect(Screen.read().status().right).toBe('APT 1');
        expect(Screen.read().rows('R')).toEqual([
            ' FARM      ',
            '           ',
            '           ',
            '           ',
            'N 47°15.00\'',
            'E 12°30.00\'',
        ]);
        expect(unit.errors).toEqual([]);
    });

    // 5-17 step 8, figures 5-56 to 5-58: USER POS? shows dashed coordinates with the cursor on the latitude; ENT on the
    // latitude moves the cursor to the longitude, ENT on the longitude approves the position. The longitude is typed
    // at 100 degrees or more (the keyboard types one below 100 as well since #304, with a 0 in the hundreds).
    it('creates the airport at an entered position with USER POS? (5-17)', async () => {
        const unit = await typeFarm();
        await unit.panel.cursorTo('R', 'USER POS?');
        await unit.panel.ent();
        expect(Screen.read().rows('R').slice(4)).toEqual(['_ __°__.__\'', '____°__.__\'']);
        expect(unit.panel.focused('R').row).toBe(4);

        await unit.panel.type('R', 'N4730');
        await unit.panel.ent();
        expect(unit.panel.focused('R').row).toBe(5);

        await unit.panel.type('R', 'W10215');
        await unit.panel.ent();

        expect(Screen.read().status().right).toBe('APT 1');
        expect(Screen.read().rows('R')).toEqual([
            ' FARM      ',
            '           ',
            '           ',
            '           ',
            'N 47°30.00\'',
            'W102°15.00\'',
        ]);
        expect(unit.errors).toEqual([]);

        // The airport is saved as a V2 user waypoint (docs/architecture.md, Core 7, laid out by hand): type A, region XX,
        // the ident padded to eight, latitude +4730.00, longitude -10215.00, the unknown elevation -1 m, the unknown
        // runway length -33 ft and no surface. The unit saves a moment after the change.
        await vi.advanceTimersByTimeAsync(1000);
        expect(storedSetting(unit, 'wpt0')).toBe('AXX        FARM    +4730.00-10215.00-00001-00033-');

        // APT 1 also shows the same position again after a visit to APT 2
        await unit.panel.inner('R', 1);
        await unit.panel.inner('R', -1);
        expect(Screen.read().rows('R')).toEqual([
            ' FARM      ',
            '           ',
            '           ',
            '           ',
            'N 47°30.00\'',
            'W102°15.00\'',
        ]);
    });

    // C-1: ENT LAT/LON reminds the pilot to enter the position while a user waypoint is being created; here the
    // latitude is entered and the longitude is not
    it('reminds the pilot to enter the longitude (C-1)', async () => {
        const unit = await typeFarm();
        await unit.panel.cursorTo('R', 'USER POS?');
        await unit.panel.ent();
        await unit.panel.type('R', 'N4730');
        await unit.panel.ent();

        expect(Screen.read().status().mode).toBe('ENT LAT/LON');
    });
});

// #564, 3-21 and C-1: a user airport of a database airport's ident is another waypoint. The maintainer's rule: the page
// lists the first one and the second is reached by scanning
describe('APT 1 page with a user airport of a database airport\'s ident (#564)', () => {
    it('shows the database airport with DUP IDENT, and a scan step reaches the user airport and back (3-21, C-1)', async () => {
        const unit = await bootUnit({
            facilities: [airport('KAAA', 47.1, 8.0, {name: 'DATABASE FIELD'}), airport('KBBB', 47.3, 8.0)],
            position: {lat: 47.0, lon: 8.0},
        });
        await unit.panel.selectPage('R', 'APT 1');
        unit.props.facilityRepository.add(userAirport('KAAA', 47.5, 8.0, {name: 'USER FIELD'}));
        await settle(unit);
        await unit.panel.cursor('R');
        const messages = collectStatusMessages(unit);

        await unit.panel.enterIdent('R', 'KAAA');
        expect(Screen.read().rows('R').slice(0, 2)).toEqual([' KAAA      ', 'DATABASE FI']);
        expect(messages).toEqual(['DUP IDENT']);
        await unit.panel.cursor('R');
        await unit.panel.scan();

        await unit.panel.inner('R', 1);
        await vi.advanceTimersByTimeAsync(400);
        expect(Screen.read().rows('R').slice(0, 2)).toEqual([' KAAA      ', 'USER FIELD ']);

        await unit.panel.inner('R', -1);
        await vi.advanceTimersByTimeAsync(400);
        expect(Screen.read().rows('R').slice(0, 2)).toEqual([' KAAA      ', 'DATABASE FI']);
    });
});
