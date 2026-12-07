import {describe, expect, it} from 'vitest';
import {Message, OneTimeMessage} from '@klncore/data/MessageHandler';
import {messageRows, packMessages} from '../../../src/pages/MessagePage';

// The packing of the message page (KLN 89 3-17 and 3-18; design of session 8b, section 7.3): newest first, whole
// messages, at most four rows a page. The handler lists its messages oldest first

/** A message of the given number of lines */
function message(name: string, lines: number): Message {
    return new OneTimeMessage(Array.from({length: lines}, (_, i) => `${name}${i}`));
}

describe('packMessages', () => {
    it('puts the newest message first and never splits one: a(1), b(4), c(1) give [c], [b], [a]', () => {
        const a = message('a', 1);
        const b = message('b', 4);
        const c = message('c', 1);
        expect(packMessages([a, b, c])).toEqual([[c], [b], [a]]);
    });

    it('fills a page with as many whole messages as fit in four rows: a(1), c(1) give one page [c, a]', () => {
        const a = message('a', 1);
        const c = message('c', 1);
        expect(packMessages([a, c])).toEqual([[c, a]]);
    });

    it('fills a page to exactly four rows and starts the next with the message that does not fit', () => {
        const a = message('a', 2);
        const b = message('b', 1);
        const c = message('c', 3);
        const d = message('d', 2);
        // Newest first: d(2) + c(3) is five rows, c(3) + b(1) is four, a(2) alone
        expect(packMessages([a, b, c, d])).toEqual([[d], [c, b], [a]]);
    });

    it('puts a message of more than four lines alone on its page, with no empty page before it', () => {
        // A characterization: none of the unit's messages has more than four lines
        const a = message('a', 1);
        const x = message('x', 5);
        expect(packMessages([a, x])).toEqual([[x], [a]]);
    });

    it('gives no page for no message', () => {
        expect(packMessages([])).toEqual([]);
    });
});

describe('messageRows', () => {
    it('writes * in cell 0 and the first line from cell 1, the rows of 23 cells, blank rows after', () => {
        // The KLN 89 trainer, 2026-12-06: `*GPS Course is 174\u00B0` in row 0, the degree sign in cell 18, rows 1 to 3 blank
        expect(messageRows([new OneTimeMessage(['GPS Course is 174\u00B0'])])).toEqual([
            '*GPS Course is 174\u00B0    ',
            ' '.repeat(23),
            ' '.repeat(23),
            ' '.repeat(23),
        ]);
    });

    it('starts the further lines of a message in cell 1, and the next message with its own *', () => {
        // A characterization of the design (section 7.3): the trainer did not show a page of several messages
        const rows = messageRows([
            new OneTimeMessage(['All Wpt Remarks Used', 'Delete on OTH 5 Page']),
            new OneTimeMessage(['WPT ABC Deleted']),
        ]);
        expect(rows).toEqual([
            '*All Wpt Remarks Used  ',
            ' Delete on OTH 5 Page  ',
            '*WPT ABC Deleted       ',
            ' '.repeat(23),
        ]);
    });
});
