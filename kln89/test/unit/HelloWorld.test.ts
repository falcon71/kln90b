import {describe, expect, it} from 'vitest';
import {eventLogLine, helloLogLine, SET3_PAGE_BAR_COLUMN, SET3_ROWS} from '../../src/HelloWorld';

describe('the hello world screen', () => {
    it('is the SET 3 page of the reference photo, cell for cell', () => {
        // 89 pics/kln89b_dbid.jpg in the maintainer's reference library. test/unit/font/Glyphs.test.ts holds the same
        // rows against the dots of the photo
        expect(SET3_ROWS).toEqual([
            '--.-nm| Update DB on   ',
            '------| ground only    ',
            '   Leg|Key   DEADBABE  ',
            'SET 3 |Update pub DB?  ',
        ]);
    });

    it('has the page bar where the photo has it: from dot column 136, over SET on the bezel', () => {
        expect(SET3_PAGE_BAR_COLUMN).toBe(136);
    });
});

describe('helloLogLine', () => {
    it('names the unit, the version and a sunrise computed by the core', () => {
        // The sunrise proves that the bundle holds klncore's Sun.ts. Expected value from the U.S. Naval Observatory
        // ("Sun and Moon rise/set for one day", fetched 2026-12-03):
        // https://aa.usno.navy.mil/api/rstt/oneday?date=2026-12-03&coords=38.8476,-94.7376&tz=0 gives the rise at 13:20
        expect(helloLogLine('0.0.1')).toBe('KLN 89B 0.0.1 hello world, sunrise KOJC 2026-12-03 13:20 UTC');
    });

    it('names the version it is given', () => {
        expect(helloLogLine('1.2B4')).toBe('KLN 89B 1.2B4 hello world, sunrise KOJC 2026-12-03 13:20 UTC');
    });
});

describe('eventLogLine', () => {
    it('names a recognized event by its KLN 89B constant and the string the aircraft sent', () => {
        expect(eventLogLine('KLN90B_LeftLargeKnob_Left')).toBe('KLN 89B H event: EVT_OBS (KLN90B_LeftLargeKnob_Left)');
        expect(eventLogLine('KLN90B_ENT_Push')).toBe('KLN 89B H event: EVT_ENT (KLN90B_ENT_Push)');
    });

    it('reports any other event as ignored', () => {
        expect(eventLogLine('KLN90B_Brt_Inc')).toBe('KLN 89B H event ignored: KLN90B_Brt_Inc');
        expect(eventLogLine('')).toBe('KLN 89B H event ignored: ');
    });
});
