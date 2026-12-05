import {describe, expect, it} from 'vitest';
import {EventBus, FacilitySearchType, FacilityType, RunwayUtils, UnitType} from '@microsoft/msfs-sdk';
import {airport, vor} from '@klncore/testing/navdata/builders';
import {runwayFix} from '../../harness/navdata/procedures';
import {angleDiff} from '../../harness/flight/geo';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {ActualFacilityClient, KLNFacilityLoader} from '../../../src/data/navdata/KLNFacilityLoader';
import {KLNFacilityRepository} from '../../../src/data/navdata/KLNFacilityRepository';
import {MAX_USER_WAYPOINTS} from '../../../src/settings/KLN90BUserWaypoints';

const abc = vor('ABC', 47.5, 8.9);
const abd = vor('ABD', 48.5, 8.9);
const kaaa = airport('KAAA', 47.0, 8.0);
const client = new MemoryFacilityClient([abc, abd, kaaa]);
const nm = (n: number) => UnitType.NMILE.convertTo(n, UnitType.METER);

describe('MemoryFacilityClient', () => {
    it('serves KLNFacilityLoader', async () => {
        const loader = new KLNFacilityLoader(client as unknown as ActualFacilityClient, KLNFacilityRepository.getRepository(new EventBus(), MAX_USER_WAYPOINTS));
        await expect(loader.getFacility(FacilityType.VOR, abc.icaoStruct)).resolves.toBe(abc);
        const session = await loader.startNearestSearchSessionWithIcaoStructs(FacilitySearchType.Vor);
        const result = await session.searchNearest(47.3, 8.9, nm(20), 10);
        expect(result.added.map(i => i.ident)).toEqual(['ABC']);
    });
});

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
