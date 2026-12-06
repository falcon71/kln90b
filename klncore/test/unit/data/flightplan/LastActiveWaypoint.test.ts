import {describe, expect, it} from 'vitest';
import {ICAO, IcaoValue} from '@microsoft/msfs-sdk';
import {restoreLastActiveWaypoint} from '../../../../src/data/flightplan/LastActiveWaypoint';
import {MemoryFacilityClient} from '../../../../testing/navdata/MemoryFacilityClient';
import {vor} from '../../../../testing/navdata/builders';

const KLO = vor('KLO', 47.457, 8.5455, {region: 'LS'});
const GONE = vor('GON', 46, 8, {region: 'LS'});

function settingsOf(value: string): any {
    return {getSetting: (name: string) => {
        expect(name).toBe('activeWaypoint');
        return {get: () => value};
    }};
}

const loader = new MemoryFacilityClient([KLO]) as any;

// Characterizations of the restore as the KLN 90B ran it before the move.
describe('restoreLastActiveWaypoint', () => {
    it('gives null for an empty setting and calls nothing', async () => {
        const missing: IcaoValue[] = [];
        expect(await restoreLastActiveWaypoint(settingsOf(''), loader, v => missing.push(v))).toBeNull();
        expect(missing).toEqual([]);
    });

    it('restores a V2 string of a stored VOR', async () => {
        const result = await restoreLastActiveWaypoint(settingsOf(ICAO.valueToStringV2(KLO.icaoStruct)), loader, () => {});
        expect(result).toBe(KLO);
    });

    it('restores a V1 string (12 characters) of the same VOR', async () => {
        const v1 = ICAO.valueToStringV1(KLO.icaoStruct);
        expect(v1.length).toBe(12);
        expect(await restoreLastActiveWaypoint(settingsOf(v1), loader, () => {})).toBe(KLO);
    });

    it('calls onMissing once with the value of a VOR that is not stored, and gives null', async () => {
        const missing: IcaoValue[] = [];
        const result = await restoreLastActiveWaypoint(settingsOf(ICAO.valueToStringV2(GONE.icaoStruct)), loader, v => missing.push(v));
        expect(result).toBeNull();
        expect(missing.length).toBe(1);
        expect(missing[0].ident).toBe('GON');
    });

    it('treats a string that is no waypoint as one that did not load: null, with one call of onMissing (as the KLN 90B did)', async () => {
        const missing: IcaoValue[] = [];
        expect(await restoreLastActiveWaypoint(settingsOf('garbage'), loader, v => missing.push(v))).toBeNull();
        expect(missing.length).toBe(1);
    });
});
