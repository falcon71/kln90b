import {describe, expect, it} from 'vitest';
import {eventLogLine, helloLines} from '../../src/HelloWorld';

describe('helloLines', () => {
    it('shows the unit, the version and a sunrise computed by the core', () => {
        // The sunrise proves that the bundle holds klncore's Sun.ts. Expected value from the U.S. Naval Observatory
        // ("Sun and Moon rise/set for one day", fetched 2026-12-03):
        // https://aa.usno.navy.mil/api/rstt/oneday?date=2026-12-03&coords=38.8476,-94.7376&tz=0 gives the rise at 13:20
        expect(helloLines('0.0.1')).toEqual([
            'KLN 89B  ORS 02',
            'HELLO WORLD',
            'VERSION 0.0.1',
            'SUNRISE KOJC 2026-12-03 13:20 UTC',
        ]);
    });

    it('shows the version it is given', () => {
        expect(helloLines('1.2B4')[2]).toBe('VERSION 1.2B4');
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
