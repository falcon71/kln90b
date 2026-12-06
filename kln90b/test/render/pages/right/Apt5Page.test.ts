import {describe, expect, it, vi} from 'vitest';
import {bootUnit, HeadlessUnit, settle} from '../../../harness/boot';
import {airport} from '@klncore/testing/navdata/builders';
import {Screen} from '../../../harness/render/screen';
import {savedIcao, savedUserWaypoints, storedSetting} from '../../../harness/storage';
import {collectStatusMessages} from '../../../harness/statusLine';

// 3-47: APT 5 holds three lines of 11 characters of remarks per airport, OTH 4 lists the airports that have remarks.
// The stored slot is persisted user data, docs/architecture.md Core 7: since #562 (remarkFormat 2) the V2 ICAO of the
// airport plus the three lines; the slots of earlier versions (remarkFormat 0, the ident of 4 characters plus the
// three lines) are converted at the boot. The hand-written slots below are of format 0, so they take that way.
const KAAA = () => airport('KAAA', 47, 8);
/** The data base airports of stored remarks: the boot drops the remark of an airport the data base lacks (#563) */
const airportsOf = (storage: Record<string, string>) => Object.values(storage).map((slot, i) => airport(slot.substring(0, 4), 40 + i / 1000, 8));
/** The V2 ICAO string of the database airport KAAA, in front of the lines of a slot of format 2 */
const KAAA_V2 = 'A          KAAA    ';

describe('APT 5 remarks', () => {
    it('stores a remark line entered on APT 5 under rmk0', async () => {
        const unit = await bootUnit({facilities: [KAAA()], position: {lat: 47, lon: 8}});
        await unit.panel.selectPage('R', 'APT 5');
        await unit.panel.cursor('R');
        for (let i = 0; i < 10 && unit.panel.focused('R').row !== 2; i++) {
            await unit.panel.outer('R', 1);
        }
        expect(unit.panel.focused('R').row).toBe(2);

        await unit.panel.type('R', 'FUEL');
        await unit.panel.ent();
        await unit.panel.cursor('R');
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.errors).toEqual([]);
        expect(storedSetting(unit, 'rmk0')).toBe(KAAA_V2 + 'FUEL       ' + ' '.repeat(22));
        expect(Screen.read().rows('R')[2]).toBe('FUEL       ');
    });

    // The second and third lines are their own fields: each lands in its own place of the slot and on its own row
    it('stores remarks entered on the second and third line in their own places of rmk0', async () => {
        const unit = await bootUnit({facilities: [KAAA()], position: {lat: 47, lon: 8}});
        await unit.panel.selectPage('R', 'APT 5');
        await unit.panel.cursor('R');
        for (const [row, text] of [[3, 'CTAF'], [4, 'EXTRA']] as const) {
            for (let i = 0; i < 10 && unit.panel.focused('R').row !== row; i++) {
                await unit.panel.outer('R', 1);
            }
            expect(unit.panel.focused('R').row).toBe(row);
            await unit.panel.type('R', text);
            await unit.panel.ent();
        }
        await unit.panel.cursor('R');
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.errors).toEqual([]);
        expect(storedSetting(unit, 'rmk0')).toBe(KAAA_V2 + ' '.repeat(11) + 'CTAF       ' + 'EXTRA      ');
        expect(Screen.read().rows('R').slice(2, 5)).toEqual(['           ', 'CTAF       ', 'EXTRA      ']);
    });

    it('shows the remarks of the airport in a stored slot', async () => {
        const unit = await bootUnit({
            facilities: [KAAA()], position: {lat: 47, lon: 8},
            storage: {rmk0: 'KAAAFUEL       CTAF       X          '},
        });

        await unit.panel.selectPage('R', 'APT 5');

        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('R').slice(2, 5)).toEqual(['FUEL       ', 'CTAF       ', 'X          ']);
    });

    it('lists the airport of a stored slot on OTH 4', async () => {
        const unit = await bootUnit({
            facilities: [KAAA()], position: {lat: 47, lon: 8},
            storage: {rmk0: 'KAAAFUEL       CTAF       X          '},
        });

        await unit.panel.selectPage('L', 'OTH 4');

        expect(unit.errors).toEqual([]);
        expect(Screen.read().rows('L').slice(0, 2)).toEqual(['APTS W/RMKS', 'KAAA       ']);
    });
});

/** Turns the right outer knob until the focused field is on the given row; the right cursor must be on */
async function cursorToRow(unit: HeadlessUnit, row: number): Promise<void> {
    for (let i = 0; i < 10 && unit.panel.focused('R').row !== row; i++) {
        await unit.panel.outer('R', 1);
    }
    expect(unit.panel.focused('R').row).toBe(row);
}

const rowsR = () => Screen.read().rows('R').map(r => r.trimEnd());

describe('APT 5 page layout and remark entry (3-47)', () => {
    // 3-47, figure 3-144: the airport on the first line, REMARKS: on the second, the three remark lines below it
    it('shows REMARKS: on the second line and the three remark lines below it (3-47)', async () => {
        const unit = await bootUnit({
            facilities: [KAAA()], position: {lat: 47, lon: 8},
            storage: {rmk0: 'KAAAFUEL       CTAF       X          '},
        });
        await unit.panel.selectPage('R', 'APT 5');

        expect(rowsR()).toEqual([' KAAA', 'REMARKS:', 'FUEL', 'CTAF', 'X', '']);
    });

    // 3-47, figure 3-141: the cursor for a remark covers the whole line, which holds eleven characters
    it('puts the cursor over the whole remark line of eleven cells (3-47)', async () => {
        const unit = await bootUnit({facilities: [KAAA()], position: {lat: 47, lon: 8}});
        await unit.panel.selectPage('R', 'APT 5');
        await unit.panel.cursor('R');

        await cursorToRow(unit, 2);

        expect(unit.panel.focused('R')).toEqual({row: 2, col: 12, text: ' '.repeat(11)});
    });

    // 3-47: ENT approves a line, and the cursor moves on to the next line
    it('moves the cursor to the next remark line after ENT (3-47)', async () => {
        const unit = await bootUnit({facilities: [KAAA()], position: {lat: 47, lon: 8}});
        await unit.panel.selectPage('R', 'APT 5');
        await unit.panel.cursor('R');
        await cursorToRow(unit, 2);
        await unit.panel.type('R', 'MOTEL');

        await unit.panel.ent();

        expect(unit.panel.focused('R').row).toBe(3);
        expect(rowsR()[2]).toBe('MOTEL');
    });
});

describe('APT 5 remarks of an 11th airport (#92)', () => {
    /** The stored slots of n airports with remarks, KBAA, KCAA, ...; laid out by hand from the format (Core 7) */
    const storedRemarks = (n: number) => Object.fromEntries(Array.from({length: n}, (_, i) =>
        [`rmk${i}`, `K${String.fromCharCode(66 + i)}AA` + 'X' + ' '.repeat(32)]));

    /** Enters one remark line for KAAA on APT 5 and returns the status line messages published meanwhile */
    async function enterRemark(unit: HeadlessUnit): Promise<string[]> {
        const seen = collectStatusMessages(unit);
        await unit.panel.selectPage('R', 'APT 5');
        await unit.panel.cursor('R');
        await cursorToRow(unit, 2);
        await unit.panel.type('R', 'MOTEL');
        await unit.panel.ent();
        return seen;
    }

    // 3-47: the remark store has room for 100 airports. The sibling of the pin below: nine airports are stored, KAAA is the tenth
    it('accepts the remarks of a 10th airport without a status line message (3-47)', async () => {
        const unit = await bootUnit({facilities: [KAAA(), ...airportsOf(storedRemarks(9))], position: {lat: 47, lon: 8}, storage: storedRemarks(9)});

        expect(await enterRemark(unit)).toEqual([]);
        await vi.advanceTimersByTimeAsync(1000);
        expect(storedSetting(unit, 'rmk9')).toBe(KAAA_V2 + 'MOTEL      ' + ' '.repeat(22));
    });

    // 3-47, C-2: RMKS FULL is for the 101st airport; with ten airports stored the 11th must be accepted
    it('accepts the remarks of an 11th airport without RMKS FULL (3-47, C-2, #92)', async () => {
        const unit = await bootUnit({facilities: [KAAA(), ...airportsOf(storedRemarks(10))], position: {lat: 47, lon: 8}, storage: storedRemarks(10)});

        expect(await enterRemark(unit)).toEqual([]);
    });
});

/** The stored slots of 100 airports with remarks, K000 to K098 and then last, laid out by hand from the format (Core 7) */
const fullList = (last: string) => Object.fromEntries(Array.from({length: 100}, (_, i) =>
    [`rmk${i}`, (i === 99 ? last : `K${String(i).padStart(3, '0')}`) + 'X' + ' '.repeat(32)]));

/** Enters MOTEL in the first remark line of KAAA on APT 5 and returns the status line messages published meanwhile */
async function enterMotel(unit: HeadlessUnit): Promise<string[]> {
    const seen = collectStatusMessages(unit);
    await unit.panel.selectPage('R', 'APT 5');
    await unit.panel.cursor('R');
    await cursorToRow(unit, 2);
    await unit.panel.type('R', 'MOTEL');
    await unit.panel.ent();
    await vi.advanceTimersByTimeAsync(1000);
    return seen;
}

describe('APT 5 remarks in a full list (3-47, C-2)', () => {
    // 3-47: remarks for up to 100 airports; C-2: RMKS FULL when the remarks of one more airport do not fit
    it('refuses the remarks of a 101st airport with RMKS FULL (3-47, C-2)', async () => {
        const unit = await bootUnit({facilities: [KAAA(), ...airportsOf(fullList('K099'))], position: {lat: 47, lon: 8}, storage: {...fullList('K099'), aptPageWpt: KAAA_V2}});

        expect(await enterMotel(unit)).toEqual(['RMKS FULL']);
        expect(unit.props.remarksManager.getWaypointsWithRemarks().map(icao => icao.ident)).not.toContain('KAAA');
    });
});

// 3-47 and C-2 leave a change of a listed airport in a full list allowed, as it adds no airport (the note on #92)
describe('APT 5 remarks of an airport in a full list (#92)', () => {
    it('changes the remarks of an airport in a full list without RMKS FULL (#92)', async () => {
        const unit = await bootUnit({facilities: [KAAA(), ...airportsOf(fullList('KAAA')).filter(a => a.icaoStruct.ident !== 'KAAA')], position: {lat: 47, lon: 8}, storage: {...fullList('KAAA'), aptPageWpt: KAAA_V2}});

        expect(await enterMotel(unit)).toEqual([]);
        expect(storedSetting(unit, 'rmk99')).toBe(KAAA_V2 + 'MOTEL      ' + ' '.repeat(22));
    });
});

// #562: a user airport and a database airport may share an ident; the remarks are keyed by the ICAO, so each keeps its own
describe('APT 5 remarks of two airports of one ident (#562)', () => {
    it('a user airport and the database airport of one ident keep their own remarks', async () => {
        const unit = await bootUnit({
            facilities: [KAAA()], position: {lat: 47, lon: 8},
            storage: {
                ...savedUserWaypoints([{kind: 'apt', ident: 'KAAA', lat: 47.1, lon: 8.1}]),
                aptPageWpt: savedIcao('A', 'XX', 'KAAA'),
                remarkFormat: 2,
                rmk0: KAAA_V2 + 'DATABASE   ' + ' '.repeat(22),
            },
        });
        await settle(unit);
        await unit.panel.selectPage('R', 'APT 5');
        expect(rowsR().slice(2, 5)).toEqual(['', '', '']); // The user airport has none of the database airport's remarks

        await unit.panel.cursor('R');
        await cursorToRow(unit, 2);
        await unit.panel.type('R', 'USER');
        await unit.panel.ent();
        await unit.panel.cursor('R');
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.errors).toEqual([]);
        expect(storedSetting(unit, 'rmk0')).toBe(KAAA_V2 + 'DATABASE   ' + ' '.repeat(22));
        expect(storedSetting(unit, 'rmk1')).toBe('AXX        KAAA    ' + 'USER       ' + ' '.repeat(22));

        // The database airport itself: the loader's repository answers an airport's ICAO by its uid, which has no region, so
        // it would give the user airport
        unit.props.memory.aptPage.facility = KAAA();
        await unit.panel.selectPage('R', 'APT 4');
        await unit.panel.selectPage('R', 'APT 5');
        await vi.advanceTimersByTimeAsync(1000);
        expect(rowsR().slice(2, 5)).toEqual(['DATABASE', '', '']);
    });
});

// KLN 89 trainer, 2026-12-05 (docs/kln89-trainer-record.md): a remark cleared to blank lines stays on the list until it is
// deleted there (#567)
describe('APT 5 remark cleared to blank lines (#567)', () => {
    it('keeps the airport on the remarks list with blank lines on APT 5 until OTH 4 deletes it', async () => {
        const unit = await bootUnit({facilities: [KAAA()], position: {lat: 47, lon: 8}});
        await unit.panel.selectPage('R', 'APT 5');
        await unit.panel.cursor('R');
        for (let i = 0; i < 10 && unit.panel.focused('R').row !== 2; i++) {
            await unit.panel.outer('R', 1);
        }
        await unit.panel.type('R', 'FUEL');
        await unit.panel.ent();
        for (let i = 0; i < 10 && unit.panel.focused('R').row !== 2; i++) {
            await unit.panel.outer('R', -1);
        }
        expect(unit.panel.focused('R').row).toBe(2);
        await unit.panel.inner('R', 1); // The click that starts an entry on a line with text clears it to an A
        await unit.panel.inner('R', -1); // The A turns back to a blank
        await unit.panel.ent();
        await unit.panel.cursor('R');
        await vi.advanceTimersByTimeAsync(1000);

        expect(unit.errors).toEqual([]);
        expect(storedSetting(unit, 'rmk0')).toBe(KAAA_V2 + ' '.repeat(33));
        expect(unit.props.remarksManager.getWaypointsWithRemarks().map(icao => icao.ident)).toEqual(['KAAA']);
        expect(Screen.read().rows('R').slice(2, 5)).toEqual(['           ', '           ', '           ']);

        await unit.panel.selectPage('L', 'OTH 4');
        await unit.panel.cursor('L');
        await unit.panel.clr();
        await unit.panel.ent();
        expect(unit.props.remarksManager.getWaypointsWithRemarks()).toEqual([]);
    });
});

describe('APT 5 page (characterization)', () => {
    it('shows an airport without remarks as three empty lines under REMARKS:', async () => {
        const unit = await bootUnit({facilities: [KAAA()], position: {lat: 47, lon: 8}});
        await unit.panel.selectPage('R', 'APT 5');

        expect(Screen.read().half('R')).toMatchInlineSnapshot(`
          " KAAA      
          REMARKS:   
                     
                     
                     
                     "
        `);
    });
});
