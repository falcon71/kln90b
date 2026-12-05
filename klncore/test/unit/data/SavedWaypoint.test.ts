import {describe, expect, it} from 'vitest';
import {FacilityClient, FacilityType, ICAO, UserSetting} from '@microsoft/msfs-sdk';
import {SavedWaypoint} from '../../../src/data/SavedWaypoint';
import {MemoryFacilityClient} from '../../../testing/navdata/MemoryFacilityClient';
import {ndb, vor} from '../../../testing/navdata/builders';

const KLO = vor('KLO', 47.457, 8.5455, {region: 'LS'});
const AIG = ndb('AIG', 45.15, -89.11);
const KLO_V2 = ICAO.valueToStringV2(KLO.icaoStruct);

/** A setting that records its writes */
function setting(value: string): UserSetting<string> & { writes: string[] } {
    const writes: string[] = [];
    return {
        writes,
        get: () => value,
        set: (v: string) => {
            writes.push(v);
            value = v;
        },
    } as unknown as UserSetting<string> & { writes: string[] };
}

const loader = new MemoryFacilityClient([KLO, AIG]) as unknown as FacilityClient;

describe('SavedWaypoint', () => {
    it('saves the V2 ICAO, and writes nothing when it is saved already', () => {
        const kept = setting('');
        const saved = new SavedWaypoint(kept);
        saved.save(KLO);
        saved.save(KLO);
        expect(kept.writes).toEqual([KLO_V2]);
        saved.save(null);
        expect(kept.writes).toEqual([KLO_V2, '']);
    });

    it('restores the saved waypoint', async () => {
        expect(await new SavedWaypoint(setting(KLO_V2), [FacilityType.VOR]).restore(loader)).toBe(KLO);
    });

    it('restores nothing from an empty setting, and writes nothing', async () => {
        const kept = setting('');
        expect(await new SavedWaypoint(kept).restore(loader)).toBe(null);
        expect(kept.writes).toEqual([]);
    });

    it.each(['garbage', 'X', ' ', '__', ICAO.valueToStringV2(ICAO.value('V', 'LS', '', 'XYZ'))])(
        'restores nothing from "%s" and clears the setting, without rejecting', async value => {
            const kept = setting(value);
            expect(await new SavedWaypoint(kept, [FacilityType.VOR]).restore(loader)).toBe(null);
            expect(kept.writes).toEqual(['']);
        });

    it('restores nothing of another type', async () => {
        const kept = setting(ICAO.valueToStringV2(AIG.icaoStruct));
        expect(await new SavedWaypoint(kept, [FacilityType.VOR]).restore(loader)).toBe(null);
        expect(kept.writes).toEqual(['']);
    });

    it('keeps the setting when the power-on that restores is no longer the current one', async () => {
        const kept = setting('garbage');
        expect(await new SavedWaypoint(kept).restore(loader, () => false)).toBe(null);
        expect(kept.writes).toEqual([]);
    });
});
