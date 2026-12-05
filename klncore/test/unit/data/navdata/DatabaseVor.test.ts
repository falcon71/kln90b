import {describe, expect, it, vi} from 'vitest';
import {FacilityClient, ICAO, VorType} from '@microsoft/msfs-sdk';
import {filterInDatabase, firstInDatabase, isInDatabase, lastInDatabase} from '../../../../src/data/navdata/DatabaseVor';
import {MemoryFacilityClient} from '../../../../testing/navdata/MemoryFacilityClient';
import {airport, ndb, vor} from '../../../../testing/navdata/builders';

// KLN 90B 2-2: the database holds VORs with their DME indicator. The sim lists localizers, VOTs and TACAN-only stations as VOR
// facilities too; the unit's database has none of them (#489)
describe('isInDatabase (KLN 90B 2-2, #489)', () => {
    it.each([
        ['VOR', VorType.VOR, true], ['VOR-DME', VorType.VORDME, true], ['VORTAC', VorType.VORTAC, true],
        ['DME', VorType.DME, true], ['user VOR', VorType.Unknown, true],
        ['localizer', VorType.ILS, false], ['VOT', VorType.VOT, false], ['TACAN', VorType.TACAN, false],
    ])('takes a %s: %s', (_name, type, expected) => {
        expect(isInDatabase(vor('ABC', 47, 8, {type}))).toBe(expected);
    });

    it('takes the waypoints that are not VORs', () => {
        expect(isInDatabase(airport('KAAA', 47, 8))).toBe(true);
        expect(isInDatabase(ndb('AB', 47, 8))).toBe(true);
    });
});

describe('filterInDatabase (#489)', () => {
    const client = () => new MemoryFacilityClient([
        vor('AAA', 47, 8, {type: VorType.ILS}), vor('AAB', 47, 8), airport('AAC', 47, 8), vor('AAD', 47, 8, {type: VorType.TACAN}),
        vor('AAE', 47, 8, {type: VorType.VORTAC}), vor('AAF', 47, 8, {type: VorType.VOT}),
    ]) as unknown as FacilityClient;
    const icaos = () => [
        ICAO.value('V', 'K1', '', 'AAA'), ICAO.value('V', 'K1', '', 'AAB'), ICAO.value('A', '', '', 'AAC'),
        ICAO.value('V', 'K1', '', 'AAD'), ICAO.value('V', 'K1', '', 'AAE'), ICAO.value('V', 'K1', '', 'AAF'),
    ];

    it('keeps the waypoints of the database in their order', async () => {
        const kept = await filterInDatabase(client(), icaos());

        expect(kept.map(icao => icao.ident)).toEqual(['AAB', 'AAC', 'AAE']);
    });

    // A VOR that does not load cannot be told apart. It stays, as it would without the filter; the step that lands on it
    // then fails as before (#429)
    it('keeps a VOR that does not load', async () => {
        const kept = await filterInDatabase(client(), [ICAO.value('V', 'K1', '', 'QQQ')]);

        expect(kept.map(icao => icao.ident)).toEqual(['QQQ']);
    });

    it('finds the first and the last waypoint of the database', async () => {
        expect((await firstInDatabase(client(), icaos()))?.ident).toBe('AAB');
        expect((await lastInDatabase(client(), icaos()))?.ident).toBe('AAE');
        expect(await firstInDatabase(client(), [ICAO.value('V', 'K1', '', 'AAA')])).toBeNull();
        expect(await lastInDatabase(client(), [ICAO.value('V', 'K1', '', 'AAF')])).toBeNull();
    });

    // The lists are loaded in chunks: the first waypoint of the database may lie beyond the first chunk, and the last one
    // before the last chunk
    it('finds the first and the last waypoint of the database beyond a chunk of localizers', async () => {
        const facilities = [vor('A0000', 47, 8)];
        for (let i = 0; i < 150; i++) {
            facilities.push(vor('A1' + String(i).padStart(3, '0'), 47, 8, {type: VorType.ILS}));
        }
        facilities.push(vor('A2000', 47, 8));
        const loader = new MemoryFacilityClient(facilities) as unknown as FacilityClient;
        const ils = facilities.slice(1, 151).map(f => f.icaoStruct);

        expect((await firstInDatabase(loader, [...ils, facilities[151].icaoStruct]))?.ident).toBe('A2000');
        expect((await lastInDatabase(loader, [facilities[0].icaoStruct, ...ils]))?.ident).toBe('A0000');
    });
});

// The chunks grow from one waypoint: the waypoint at the end searched from is usually in the database, and every load
// can push a waypoint out of the facility cache the whole unit shares (#489)
describe('firstInDatabase and lastInDatabase, the loads (#489)', () => {
    function world() {
        const facilities = [vor('A0000', 47, 8)];
        for (let i = 0; i < 60; i++) {
            facilities.push(vor('A1' + String(i).padStart(3, '0'), 47, 8, {type: VorType.ILS}));
        }
        facilities.push(vor('A2000', 47, 8));
        const client = new MemoryFacilityClient(facilities);
        const loads = vi.spyOn(client, 'getFacility');
        return {loader: client as unknown as FacilityClient, icaos: facilities.map(f => f.icaoStruct), loads};
    }

    it('loads only the first waypoint when it is in the database', async () => {
        const {loader, icaos, loads} = world();

        expect((await firstInDatabase(loader, icaos))?.ident).toBe('A0000');
        expect(loads).toHaveBeenCalledTimes(1);
    });

    it('loads only the last waypoint when it is in the database', async () => {
        const {loader, icaos, loads} = world();

        expect((await lastInDatabase(loader, icaos))?.ident).toBe('A2000');
        expect(loads).toHaveBeenCalledTimes(1);
    });

    // The chunks of 1, 4 and 16 waypoints hold only localizers, and the next one holds the VOR
    it('loads the growing chunks up to the one that holds a waypoint of the database', async () => {
        const {loader, icaos, loads} = world();

        expect((await firstInDatabase(loader, icaos.slice(1)))?.ident).toBe('A2000');
        expect(loads).toHaveBeenCalledTimes(61); // 1 + 4 + 16 localizers, then the chunk of 40 localizers and the VOR
    });
});
