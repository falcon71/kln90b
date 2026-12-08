import {describe, expect, it} from 'vitest';
import {RunwayUtils} from '@microsoft/msfs-sdk';
import {airport} from '@klncore/testing/navdata/builders';
import {runwayFix} from '@klncore/testing/navdata/procedures';
import {angleDiff} from '@klncore/testing/flight/geo';

describe('builders', () => {
    describe('runway ends', () => {
        it('resolves both ends as runway fixes, the end the heading points to with that course', () => {
            const apt = airport('KXXX', 47, 8, {runwayHeading: 270});

            const r27 = runwayFix(apt, '27');
            const r09 = runwayFix(apt, '09');

            // The threshold of 27 is the east end of the runway (an aircraft lands on it flying west), that of 09 the west end
            expect(r27.lon).toBeGreaterThan(8);
            expect(r09.lon).toBeLessThan(8);
            expect(angleDiff(RunwayUtils.getOneWayRunwaysFromAirport(apt).find(r => r.designation === '27')!.course, 270)).toBeCloseTo(0, 6);
        });
    });
});
