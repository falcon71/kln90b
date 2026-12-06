import {describe, expect, it, vi} from 'vitest';
import {ICAO} from '@microsoft/msfs-sdk';
import {bootUnit, HeadlessUnit, settle} from '../../../harness/boot';
import {Screen} from '../../../harness/render/screen';
import {airport} from '@klncore/testing/navdata/builders';
import {savedUserWaypoints} from '../../../harness/storage';

const REMARK: [string, string, string] = ['FUEL 24H   ', '           ', '           '];

/** A unit whose APT 5 pages hold remarks for the given airports, with OTH 4 shown on the left */
async function withRemarks(idents: string[]): Promise<HeadlessUnit> {
    const unit = await bootUnit();
    for (const ident of idents) {
        unit.props.remarksManager.saveRemarks(ICAO.value('A', '', '', ident), REMARK);
    }
    await unit.panel.selectPage('L', 'OTH 4');
    return unit;
}

/** The airport idents OTH 4 lists, in the order of the rows */
const listed = (): string[] => Screen.read().rows('L').slice(1).map(r => r.trim()).filter(r => r !== '');

describe('OTH 4 page cursor (#355)', () => {
    // A scrolled list stays scrolled while the cursor is off, and the cursor comes back on its top visible entry
    // (checked in the KLN 89 trainer, 2026-10-08, T23, #355)
    it('puts the cursor on the top visible airport of the scrolled list when it is turned off and on (#355)', async () => {
        const unit = await withRemarks(['KAAA', 'KBBB', 'KCCC', 'KDDD', 'KEEE', 'KFFF', 'KGGG']);
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 5);
        await unit.panel.cursor('L');
        const top = listed()[0];
        expect(top).not.toBe('KAAA'); // Precondition: still scrolled, the first airport off the page

        await unit.panel.cursor('L');

        expect(unit.panel.focused('L').row).toBe(1);
        expect(unit.panel.focused('L').text.trim()).toBe(top);
    });
});

/** OTH 4 listens to the remarks manager's changed topic (RemarksManager.ts) */
const remarksHandlers = (unit: HeadlessUnit) => unit.props.bus.getTopicSubscriberCount('changed');

// Pages are recreated on every knob step (CLAUDE.md), so OTH 4 subscribes to the remarks changes each time it shows.
// The sibling of the #96 pin below: the count rises while the page shows, so the pin's count is observable
describe('OTH 4 page, the remarks subscription (characterization)', () => {
    it('characterization: subscribes to the remarks changes while it shows (#96)', async () => {
        const unit = await bootUnit();
        const before = remarksHandlers(unit);
        await unit.panel.selectPage('L', 'OTH 4');
        expect(remarksHandlers(unit)).toBe(before + 1);
    });
});

// The expectation is that of issue #96: a page that is left leaves no subscription behind (CLAUDE.md only says that pages
// are recreated on every knob step). The route NAV 1 to OTH 4 and back passes the pages between them (the CAL, STA, SET,
// TRI, MOD and FPL pages and OTH 1 to OTH 3), none of which subscribes to the remarks changes, which is why the count
// before the first visit is the count without a handler of this page
describe('OTH 4 page, the lifecycle of its subscription (#96)', () => {
    it('leaves no remarks handler behind once it is left (#96)', async () => {
        const unit = await bootUnit();
        await unit.panel.selectPage('L', 'NAV 1');
        const before = remarksHandlers(unit);
        for (let i = 0; i < 3; i++) {
            await unit.panel.selectPage('L', 'OTH 4');
            await unit.panel.selectPage('L', 'NAV 1');
        }
        expect(remarksHandlers(unit)).toBe(before);
    });
});

describe('OTH 4 page (characterization)', () => {
    // The unit lists the airports sorted by ident, whatever the order the remarks were saved in
    it('characterization: three airports with remarks', async () => {
        await withRemarks(['KCCC', 'KAAA', 'KBBB']);

        expect(Screen.read().half('L')).toMatchInlineSnapshot(`
          "APTS W/RMKS
          KAAA       
          KBBB       
          KCCC       
                     
                     "
        `);
    });
});

describe('OTH 4 page, the list of airports with remarks (3-47)', () => {
    // 3-47, checked in the KLN 89 trainer, 2026-10-07: remarks entered for three airports out of order are listed sorted
    // by ident
    it('lists the airports with remarks sorted by ident (3-47, checked in the KLN 89 trainer, 2026-10-07)', async () => {
        await withRemarks(['KCCC', 'KAAA', 'KBBB']);

        expect(listed()).toEqual(['KAAA', 'KBBB', 'KCCC']);
    });
});

describe('OTH 4 page, deleting remarks (3-47)', () => {
    // 3-47: OTH 4 lists the airports whose APT 5 page holds remarks; the cursor on one, CLR and ENT delete its remarks
    it('deletes the remarks of the airport under the cursor with CLR and ENT (3-47)', async () => {
        const unit = await withRemarks(['KAAA', 'KBBB', 'KCCC']);
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 1); // KBBB

        await unit.panel.clr();
        await unit.panel.ent();

        expect(unit.props.remarksManager.getWaypointsWithRemarks().map(icao => icao.ident)).toEqual(['KAAA', 'KCCC']);
        await unit.panel.cursor('L');
        expect(listed()).toEqual(['KAAA', 'KCCC']);
    });

    // #562: the remarks are keyed by the ICAO. A user airport and the database airport of one ident are two rows, listed
    // by ident (3-47) and those of one ident by the V2 string (the database airport first); delete removes the row's own
    it('lists two airports of one ident sorted by ident and deletes the remarks of the row\'s ICAO (#562)', async () => {
        const unit = await bootUnit();
        const user = ICAO.value('A', 'XX', '', 'KAAA');
        unit.props.remarksManager.saveRemarks(ICAO.value('A', '', '', 'KBBB'), REMARK);
        unit.props.remarksManager.saveRemarks(user, REMARK);
        unit.props.remarksManager.saveRemarks(ICAO.value('A', '', '', 'KAAA'), REMARK);
        await unit.panel.selectPage('L', 'OTH 4');
        expect(listed()).toEqual(['KAAA', 'KAAA', 'KBBB']);
        await unit.panel.cursor('L');
        await unit.panel.outer('L', 1); // The second KAAA, the user airport

        await unit.panel.clr();
        await unit.panel.ent();

        expect(unit.props.remarksManager.getWaypointsWithRemarks()).toEqual([ICAO.value('A', '', '', 'KAAA'), ICAO.value('A', '', '', 'KBBB')]);
        await unit.panel.cursor('L');
        expect(listed()).toEqual(['KAAA', 'KBBB']);
    });

    // 3-47: the list is that of the airports with remarks. The page listens for changes while it is shown: a remark
    // saved on APT 5 (here through the manager, as the APT 5 page does) appears on OTH 4. KCCC has never been changed
    it('lists an airport whose remarks were saved while the page is shown (3-47)', async () => {
        const unit = await withRemarks(['KAAA', 'KBBB']);
        await unit.panel.cursor('L');
        await unit.panel.clr();
        await unit.panel.ent(); // KAAA deleted
        await unit.panel.cursor('L');
        expect(listed()).toEqual(['KBBB']);

        unit.props.remarksManager.saveRemarks(ICAO.value('A', '', '', 'KCCC'), REMARK);
        await vi.advanceTimersByTimeAsync(500);

        expect(listed()).toEqual(['KBBB', 'KCCC']);
    });

    // The same sequence as the test above, but the new remark is for KAAA, the airport whose remarks were just deleted
    it('lists an airport again when its remarks are saved anew while the page is shown (3-47, #252)', async () => {
        const unit = await withRemarks(['KAAA', 'KBBB']);
        await unit.panel.cursor('L');
        await unit.panel.clr();
        await unit.panel.ent(); // KAAA deleted
        await unit.panel.cursor('L');

        unit.props.remarksManager.saveRemarks(ICAO.value('A', '', '', 'KAAA'), REMARK);
        await vi.advanceTimersByTimeAsync(500);

        expect(listed()).toEqual(['KAAA', 'KBBB']);
    });

    // 3-47: every change of the remarks while the page is shown refreshes the list: three changes for KAAA in a row, a
    // change for another airport, and one more for KAAA
    it('follows every change of the remarks while the page is shown, also several in a row for one airport (3-47)', async () => {
        const unit = await withRemarks(['KBBB']);
        expect(listed()).toEqual(['KBBB']);

        unit.props.remarksManager.saveRemarks(ICAO.value('A', '', '', 'KAAA'), REMARK);
        await vi.advanceTimersByTimeAsync(500);
        expect(listed()).toEqual(['KAAA', 'KBBB']);

        unit.props.remarksManager.deleteRemarks(ICAO.value('A', '', '', 'KAAA'));
        await vi.advanceTimersByTimeAsync(500);
        expect(listed()).toEqual(['KBBB']);

        unit.props.remarksManager.saveRemarks(ICAO.value('A', '', '', 'KAAA'), REMARK);
        await vi.advanceTimersByTimeAsync(500);
        expect(listed()).toEqual(['KAAA', 'KBBB']);

        unit.props.remarksManager.saveRemarks(ICAO.value('A', '', '', 'KCCC'), REMARK);
        await vi.advanceTimersByTimeAsync(500);
        expect(listed()).toEqual(['KAAA', 'KBBB', 'KCCC']);

        unit.props.remarksManager.deleteRemarks(ICAO.value('A', '', '', 'KAAA'));
        await vi.advanceTimersByTimeAsync(500);
        expect(listed()).toEqual(['KBBB', 'KCCC']);
    });

    // 3-47: CLR and ENT delete the remarks of the airport under the cursor, so the airport leaves the list, also when
    // it is the airport whose remarks were saved last (the delete test above deletes the middle one)
    it('removes a deleted airport from the list when its remarks were the last saved (3-47, #252)', async () => {
        const unit = await withRemarks(['KAAA', 'KBBB', 'KCCC']);
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'KCCC'); // the last airport saved

        await unit.panel.clr();
        await unit.panel.ent();

        expect(unit.props.remarksManager.getWaypointsWithRemarks().map(icao => icao.ident)).toEqual(['KAAA', 'KBBB']);
        await unit.panel.cursor('L');
        expect(listed()).toEqual(['KAAA', 'KBBB']);
    });
});

// The guide is silent on where the cursor goes when the last row of the list is deleted or the list becomes empty
describe('OTH 4 page, the cursor after a deletion (characterization)', () => {
    it('characterization: moves the cursor to the new last airport when the last airport is deleted', async () => {
        const unit = await withRemarks(['KCCC', 'KAAA', 'KBBB']);
        await unit.panel.cursor('L');
        await unit.panel.cursorTo('L', 'KCCC'); // the last row of the list KAAA, KBBB, KCCC

        await unit.panel.clr();
        await unit.panel.ent();

        expect(listed()).toEqual(['KAAA', 'KBBB']);
        expect(unit.panel.focused('L')).toEqual({row: 2, col: 0, text: 'KBBB'});
    });

    it('characterization: turns the cursor off when the only airport is deleted', async () => {
        const unit = await withRemarks(['KBBB']);
        await unit.panel.cursor('L');
        expect(listed()).toEqual(['KBBB']);

        await unit.panel.clr();
        await unit.panel.ent();

        expect(listed()).toEqual([]);
        expect(Screen.read().status().left).toBe('OTH 4');
    });
});

// #563: a remark goes with its user waypoint. The user airport UAPT is deleted on OTH 3 (5-20), and its remark leaves the list
// of OTH 4 (3-47) with it
describe('OTH 4 page, the remark of a deleted user airport (#563)', () => {
    it('lists no airport whose user waypoint was deleted on OTH 3 (#563)', async () => {
        const unit = await bootUnit({storage: savedUserWaypoints([{kind: 'apt', ident: 'UAPT', lat: 47.5, lon: 8.5}])});
        unit.props.remarksManager.saveRemarks(ICAO.value('A', 'XX', '', 'UAPT'), REMARK);
        unit.props.remarksManager.saveRemarks(ICAO.value('A', '', '', 'KAAA'), REMARK);
        await unit.panel.selectPage('L', 'OTH 3');
        await unit.panel.cursor('L');

        await unit.panel.clr();
        await unit.panel.ent();
        await unit.panel.cursor('L');
        await unit.panel.selectPage('L', 'OTH 4');

        expect(listed()).toEqual(['KAAA']);
    });
});

// #563: the boot drops the remark of an airport the data base lacks, after migrate has converted the slots of earlier versions
describe('OTH 4 page, the remarks after the boot (#563)', () => {
    const LINES = 'FUEL 24H   ' + ' '.repeat(22);
    const v2 = (ident: string) => ICAO.valueToStringV2(ICAO.value('A', '', '', ident));

    it('lists the remark of an airport in the data base and not that of a missing one (format 2)', async () => {
        const unit = await bootUnit({
            facilities: [airport('KAAA', 47, 8)],
            storage: {remarkFormat: 2, rmk0: v2('KGON') + LINES, rmk1: v2('KAAA') + LINES},
        });
        await settle(unit);
        await unit.panel.selectPage('L', 'OTH 4');

        expect(listed()).toEqual(['KAAA']);
        expect(unit.errors).toEqual([]);
    });

    it('drops a format-0 remark whose ident has no airport, which migrate first kept (#562, #563)', async () => {
        const unit = await bootUnit({
            facilities: [airport('KAAA', 47, 8)],
            storage: {rmk0: 'KGON' + LINES, rmk1: 'KAAA' + LINES},
        });
        await settle(unit);
        await unit.panel.selectPage('L', 'OTH 4');

        expect(listed()).toEqual(['KAAA']);
        expect(unit.errors).toEqual([]);
    });
});
