import {describe, expect, it} from 'vitest';
import {EventBus, FacilityClient, ICAO, IcaoValue} from '@microsoft/msfs-sdk';
import {KLNFacilityRepository} from '../../../src/data/navdata/KLNFacilityRepository';
import {ActualFacilityClient, KLNFacilityLoader} from '../../../src/data/navdata/KLNFacilityLoader';
import {MessageHandler} from '../../../src/data/MessageHandler';
import {Flightplan} from '../../../src/data/flightplan/Flightplan';
import {Flightplanloader} from '../../../src/services/Flightplanloader';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {vor} from '@klncore/testing/navdata/builders';
import {identsOf} from '../../harness/readers';
import {MAX_USER_WAYPOINTS} from '../../../src/settings/KLN90BUserWaypoints';

// Appendix B (B-4: WAYPOINT ______ DELETED; B-3: OTHER WAYPOINTS DELETED when that message would be effective for more
// than ten waypoints). The flight plans of the unit are cut at 30 legs (4-1), and the legs that no longer exist in
// the database are dropped. The stored-plan loaders (V1, V2) share loadIcaos, and the EFB import shares its message
// limit (addDeletedMessages, #195); the V2 loader is the one the unit uses to restore (UserFlightplanLoaderV2.test.ts
// covers its format).
const bus = new EventBus();
const repo = KLNFacilityRepository.getRepository(bus, MAX_USER_WAYPOINTS);
const KNOWN = Array.from({length: 40}, (_, i) => vor(`K${String(i).padStart(2, '0')}`, 47 + i / 100, 8, {region: 'K1'}));
const client = new KLNFacilityLoader(new MemoryFacilityClient(KNOWN) as unknown as ActualFacilityClient, repo);

class TestLoader extends Flightplanloader {
    constructor(messageHandler: MessageHandler) {
        super(bus, client as unknown as FacilityClient, messageHandler);
    }

    public load(icaos: IcaoValue[], fplIdx?: number, flyOver?: boolean[]): Promise<Flightplan> {
        return this.loadIcaos(icaos, fplIdx, flyOver);
    }
}

const known = (i: number) => ICAO.value('V', 'K1', '', `K${String(i).padStart(2, '0')}`);
const gone = (i: number) => ICAO.value('V', 'K1', '', `GONE${i}`);
const messagesOf = (mh: MessageHandler) => mh.getMessages().map(m => m.message.join('|'));

async function load(icaos: IcaoValue[], flyOver?: boolean[]) {
    const mh = new MessageHandler();
    const fpl = await new TestLoader(mh).load(icaos, undefined, flyOver);
    return {fpl, messages: messagesOf(mh)};
}

describe('Flightplanloader.loadIcaos', () => {
    // characterization of the loader API: the loaded plan takes the number it was asked for (FPL 0 without one)
    it('builds the plan with the index it is given (characterization)', async () => {
        const mh = new MessageHandler();
        const loader = new TestLoader(mh);

        expect((await loader.load([known(0)], 7)).idx).toBe(7);
        expect((await loader.load([known(0)])).idx).toBe(0);
    });

    // B-4: a waypoint that is no longer in the database is reported as WAYPOINT ___ DELETED
    it('drops a missing waypoint, keeps the order of the others and reports it (B-4)', async () => {
        const {fpl, messages} = await load([known(0), gone(1), known(2), known(3)]);

        expect(identsOf(fpl.getLegs())).toEqual(['K00', 'K02', 'K03']);
        expect(messages).toEqual(['WAYPOINT GONE1 DELETED']);
    });

    // B-3: ten deleted waypoints are all named, none of them is OTHER
    it('names ten deleted waypoints one by one', async () => {
        const {fpl, messages} = await load([known(0), ...Array.from({length: 10}, (_, i) => gone(i))]);

        expect(identsOf(fpl.getLegs())).toEqual(['K00']);
        expect(messages).toEqual(Array.from({length: 10}, (_, i) => `WAYPOINT GONE${i} DELETED`));
    });

    // B-3: more than ten waypoints give OTHER WAYPOINTS DELETED
    it('adds OTHER WAYPOINTS DELETED for the eleventh deleted waypoint', async () => {
        const {fpl, messages} = await load([known(0), ...Array.from({length: 11}, (_, i) => gone(i))]);

        expect(identsOf(fpl.getLegs())).toEqual(['K00']);
        expect(messages).toContain('OTHER WAYPOINTS DELETED');
        expect(messages.filter(m => m.startsWith('WAYPOINT '))).toHaveLength(10);
    });

    // characterization: B-3 does not say whether the ten are named before OTHER, nor which ten. The code names the
    // first ten in plan order and posts OTHER last
    it('names the first ten deleted waypoints in plan order, then OTHER WAYPOINTS DELETED (characterization)', async () => {
        const {messages} = await load([known(0), ...Array.from({length: 15}, (_, i) => gone(i))]);

        expect(messages).toEqual([...Array.from({length: 10}, (_, i) => `WAYPOINT GONE${i} DELETED`), 'OTHER WAYPOINTS DELETED']);
    });

    // 4-1: 30 waypoints at most. The legs behind the 30th are reported like deleted ones
    it('cuts at 30 legs and names the legs behind them', async () => {
        const icaos = [...Array.from({length: 30}, (_, i) => known(i)), known(30), known(31)];
        const {fpl, messages} = await load(icaos);

        expect(identsOf(fpl.getLegs())).toEqual(icaos.slice(0, 30).map(i => i.ident));
        expect(messages).toEqual(['WAYPOINT K30 DELETED', 'WAYPOINT K31 DELETED']);
    });

    // B-3 does not settle whether cut legs count toward the ten; this is the behavior of the loader as it is
    it('counts the cut legs and the missing ones together towards the ten (characterization)', async () => {
        // 6 cut legs and 5 missing legs inside the first 30: eleven in all, so ten are named and OTHER follows
        const icaos = [...Array.from({length: 25}, (_, i) => known(i)), ...Array.from({length: 5}, (_, i) => gone(i)),
            ...Array.from({length: 6}, (_, i) => known(30 + i))];
        const {fpl, messages} = await load(icaos);

        expect(fpl.getLegs()).toHaveLength(25);
        expect(messages.filter(m => m.startsWith('WAYPOINT '))).toHaveLength(10);
        expect(messages.filter(m => m === 'OTHER WAYPOINTS DELETED')).toHaveLength(1);
    });

    // characterization: the cut legs come first, then the missing ones (the order of loadIcaos)
    it('lists the cut legs before the missing ones (characterization)', async () => {
        const icaos = [...Array.from({length: 29}, (_, i) => known(i)), gone(0), known(30), known(31)];
        const {messages} = await load(icaos);

        expect(messages).toEqual(['WAYPOINT K30 DELETED', 'WAYPOINT K31 DELETED', 'WAYPOINT GONE0 DELETED']);
    });

    // characterization of the loader API (#77): the flags belong to the icaos, so a dropped waypoint takes its flag along
    it('keeps the fly-over flag with its leg when a waypoint is dropped (characterization)', async () => {
        const {fpl} = await load([known(0), gone(1), known(2)], [false, false, true]);

        expect(identsOf(fpl.getLegs())).toEqual(['K00', 'K02']);
        expect(fpl.getLegs().map(l => l.flyOver)).toEqual([undefined, true]);
    });

    it('gives a leg without a fly-over flag no flyOver key (characterization)', async () => {
        const {fpl} = await load([known(0), known(1)], [false, true]);

        expect('flyOver' in fpl.getLegs()[0]).toBe(false);
        expect(fpl.getLegs()[1].flyOver).toBe(true);
    });
});
