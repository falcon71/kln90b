import {beforeEach, describe, expect, it} from 'vitest';
import {DefaultUserSettingManager, EventBus, FacilityClient, ICAO, IcaoValue, UserFacility, UserFacilityType} from '@microsoft/msfs-sdk';
import {KLNFacilityRepository} from '../../../../src/data/navdata/KLNFacilityRepository';
import {ActualFacilityClient, KLNFacilityLoader} from '../../../../src/data/navdata/KLNFacilityLoader';
import {MessageHandler, OneTimeMessage} from '../../../../src/data/MessageHandler';
import {Flightplan, FlightplanEvents, FlightplanSizes, KLNFlightplanLeg, KLNLegType} from '../../../../src/data/flightplan/Flightplan';
import {encodeFlyOverTrailer} from '../../../../src/data/flightplan/FlyOverTrailer';
import {MemoryFacilityClient} from '../../../../testing/navdata/MemoryFacilityClient';
import {airport, intersection, ndb, vor} from '../../../../testing/navdata/builders';
import {
    DeletedWaypointMessages,
    FlightplanSlotSettingsTypes,
    FlightplanStore,
    postDeletedMessages,
    StoredFlightplans,
} from '../../../../src/data/flightplan/FlightplanStore';

const identsOf = (legs: readonly KLNFlightplanLeg[]): string[] => legs.map(l => l.wpt.icaoStruct.ident);

// The unit's values, passed in. The KLN 90B's (4-1, B-3, B-4 of its guide) are what the cases below run with
const MAX_USER_WAYPOINTS = 250;
const KLN90B_FLIGHTPLAN_SIZES: FlightplanSizes = {enRouteLegs: 30, fpl0Legs: 45};
const KLN90B_DELETED_MESSAGES: DeletedWaypointMessages = {
    deleted: ident => new OneTimeMessage([`WAYPOINT ${ident} DELETED`]),
    others: () => new OneTimeMessage(['OTHER WAYPOINTS DELETED']),
};

// Contract source: CLAUDE.md "Public contract with aircraft" (persisted user data: the V2 flight-plan strings) and
// docs/architecture.md Core 7: `fpl{i}` stores FPL i for 0 to 25, including FPL 0, as concatenated 19 character ICAOs
// (type, region (2), airport (8), ident (8)), and only the legs of the kind USER are stored.
// Appendix B (B-4: WAYPOINT ______ DELETED; B-3: OTHER WAYPOINTS DELETED when that message would be effective for more
// than ten waypoints). The flight plans of the unit are cut at 30 legs (4-1), and the legs that no longer exist in
// the database are dropped. The EFB import shares the message limit (postDeletedMessages, #195).
const bus = new EventBus();
const repo = KLNFacilityRepository.getRepository(bus, MAX_USER_WAYPOINTS);
const settings = new DefaultUserSettingManager<FlightplanSlotSettingsTypes>(bus,
    Array.from({length: 26}, (_, i) => ({name: `fpl${i}` as const, defaultValue: ''})));
const kaaa = airport('KAAA', 47, 8);
const abc = vor('ABC', 47.2, 8, {region: 'K1'});
const xy = ndb('XY', 47.3, 8.1, {region: 'K2'});
const fixa = intersection('FIXA', 47.4, 8.2, {region: 'K1'});
const KNOWN = Array.from({length: 40}, (_, i) => vor(`K${String(i).padStart(2, '0')}`, 47 + i / 100, 8, {region: 'K1'}));
// Legs of the kind USER are looked up in the repository of user waypoints
const user = {
    icao: '', icaoStruct: ICAO.value('U', 'XX', '', 'MYWPT'), name: '', lat: 47.5, lon: 8.3, region: 'XX', city: '',
    isTemporary: false, userFacilityType: UserFacilityType.LAT_LONG,
} as unknown as UserFacility;
repo.add(user);
const client = new KLNFacilityLoader(new MemoryFacilityClient([kaaa, abc, xy, fixa, ...KNOWN]) as unknown as ActualFacilityClient, repo);

// The literals are laid out by hand, one 19 character cell group per leg
const A_KAAA = 'A          KAAA    ';
const V_ABC = 'VK1        ABC     ';
const N_XY = 'NK2        XY      ';
const W_FIXA = 'WK1        FIXA    ';
const U_MYWPT = 'UXX        MYWPT   ';

const known = (i: number) => ICAO.value('V', 'K1', '', `K${String(i).padStart(2, '0')}`);
const gone = (i: number) => ICAO.value('V', 'K1', '', `GONE${i}`);
const messagesOf = (mh: MessageHandler) => mh.getMessages().map(m => m.message.join('|'));
const flags = (plan: Flightplan) => plan.getLegs().map(l => l.flyOver === true);

function store(messageHandler = new MessageHandler()): FlightplanStore {
    return new FlightplanStore(bus, client as unknown as FacilityClient, messageHandler, settings, {
        count: 26,
        sizes: KLN90B_FLIGHTPLAN_SIZES,
        messages: KLN90B_DELETED_MESSAGES,
    });
}

/** The restore of the KLN 90B's boot: read, post the deleted waypoints, build the plans */
async function restore(messageHandler = new MessageHandler()): Promise<Flightplan[]> {
    const s = store(messageHandler);
    const stored = await s.read();
    s.postDeleted(stored);
    return s.createPlans(stored);
}

/** Stores the icaos in fpl0 and restores them */
async function load(icaos: IcaoValue[], flyOver: boolean[] = []) {
    settings.getSetting('fpl0').set(icaos.map(i => ICAO.valueToStringV2(i)).join('') + encodeFlyOverTrailer(flyOver));
    const mh = new MessageHandler();
    const plans = await restore(mh);
    return {fpl: plans[0], messages: messagesOf(mh)};
}

beforeEach(() => {
    // Not a loop to 25: a break of the number of plans would then fail every test here, which hides which test holds what
    settings.getAllSettings().forEach(s => s.set(''));
});

describe('flight plan store, loading the legs', () => {
    // characterization of the store's API: the plans take their numbers, FPL 0 first
    it('builds the plans with their index (characterization)', async () => {
        settings.getSetting('fpl7').set(ICAO.valueToStringV2(known(0)));
        const plans = await restore();

        expect(plans[7].idx).toBe(7);
        expect(plans[0].idx).toBe(0);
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

    // characterization: the cut legs come first, then the missing ones
    it('lists the cut legs before the missing ones (characterization)', async () => {
        const icaos = [...Array.from({length: 29}, (_, i) => known(i)), gone(0), known(30), known(31)];
        const {messages} = await load(icaos);

        expect(messages).toEqual(['WAYPOINT K30 DELETED', 'WAYPOINT K31 DELETED', 'WAYPOINT GONE0 DELETED']);
    });

    // characterization (#77): the flags belong to the icaos, so a dropped waypoint takes its flag along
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

describe('flight plan store, reading the V2 slots', () => {
    it('restores FPL 0 from fpl0 and FPL 25 from fpl25, every facility kind', async () => {
        settings.getSetting('fpl0').set(A_KAAA + V_ABC + N_XY + W_FIXA + U_MYWPT);
        settings.getSetting('fpl25').set(V_ABC + A_KAAA);

        const plans = await restore();

        expect(plans.length).toBe(26);
        expect(plans[0].getLegs().map(l => [l.wpt.icaoStruct.type, l.wpt.icaoStruct.region, l.wpt.icaoStruct.ident])).toEqual([
            ['A', '', 'KAAA'], ['V', 'K1', 'ABC'], ['N', 'K2', 'XY'], ['W', 'K1', 'FIXA'], ['U', 'XX', 'MYWPT'],
        ]);
        expect(plans[25].idx).toBe(25);
        expect(identsOf(plans[25].getLegs())).toEqual(['ABC', 'KAAA']);
        expect(plans[1].getLegs()).toEqual([]);
    });

    it('drops a missing facility, keeps the others and reports it', async () => {
        settings.getSetting('fpl2').set(A_KAAA + 'VK1        GONE    ' + V_ABC);
        const messageHandler = new MessageHandler();

        const plans = await restore(messageHandler);

        expect(identsOf(plans[2].getLegs())).toEqual(['KAAA', 'ABC']);
        expect(messageHandler.getMessages().map(m => m.message)).toEqual([['WAYPOINT GONE DELETED']]);
    });

    it('keeps 30 legs of a longer stored plan and reports the rest', async () => {
        settings.getSetting('fpl4').set(A_KAAA.repeat(30) + V_ABC);
        const messageHandler = new MessageHandler();

        const plans = await restore(messageHandler);

        expect(plans[4].getLegs().length).toBe(30);
        expect(identsOf(plans[4].getLegs())).not.toContain('ABC');
        expect(messageHandler.getMessages().map(m => m.message)).toEqual([['WAYPOINT ABC DELETED']]);
    });

    // The trailer is our own format (docs/superpowers/specs/2026-11-01-flyover-waypoints-design.md, Storage)
    it('restores the fly-over flags of the trailer (characterization)', async () => {
        settings.getSetting('fpl3').set(W_FIXA + V_ABC + '02C');
        const plans = await restore();
        expect(identsOf(plans[3].getLegs())).toEqual(['FIXA', 'ABC']);
        expect(flags(plans[3])).toEqual([false, true]);
    });
    it('keeps the flags with their legs when a stored waypoint is gone (characterization)', async () => {
        settings.getSetting('fpl2').set(A_KAAA + 'VK1        GONE    ' + V_ABC + '03E');
        const plans = await restore();
        expect(identsOf(plans[2].getLegs())).toEqual(['KAAA', 'ABC']);
        expect(flags(plans[2])).toEqual([false, true]);
    });
    it('keeps the flag of leg 30 when a longer stored plan is cut (characterization)', async () => {
        settings.getSetting('fpl4').set(A_KAAA.repeat(30) + V_ABC + '31AAAAgA');
        const plans = await restore();
        expect(plans[4].getLegs().length).toBe(30);
        expect(plans[4].getLegs()[29].flyOver).toBe(true);
        expect(flags(plans[4]).filter(f => f).length).toBe(1);
    });
});

// #575: the parse is strict. A slot that is not V2 cells plus a trailer that decodes rejects the read, which the
// unit answers with USER DATA LOST (KLN90BCore)
describe('flight plan store, a slot that does not parse (#575)', () => {
    it('rejects a trailer that does not fit the legs', async () => {
        settings.getSetting('fpl5').set(W_FIXA + V_ABC + '03C');
        await expect(store().read()).rejects.toThrow('fpl5');
    });
    it('rejects a V1 plan', async () => {
        settings.getSetting('fpl1').set('A      KAAA VK1    ABC  ');
        await expect(store().read()).rejects.toThrow('fpl1');
    });
    it('rejects a V1 plan whose length is a multiple of 19', async () => {
        settings.getSetting('fpl3').set('A      KAAA VK1    ABC  '.repeat(19).substring(0, 19 * 12));
        await expect(store().read()).rejects.toThrow('fpl3');
    });
    it('rejects a cell of a type that is no stored waypoint', async () => {
        settings.getSetting('fpl2').set(A_KAAA + 'QK1        ABC     ');
        await expect(store().read()).rejects.toThrow('fpl2');
    });
    it('rejects a slot that is no string', async () => {
        (settings.getSetting('fpl4') as unknown as { set(v: unknown): void }).set(5);
        await expect(store().read()).rejects.toThrow('fpl4');
    });
});

// Design 6.2 of the KLN 89's session 10: a boot that drops a late answer must neither replace a plan nor post a
// message, so the read only reads, and the boot decides what to take
describe('flight plan store, the read changes nothing', () => {
    it('posts nothing on the read; postDeleted posts the deleted waypoints', async () => {
        settings.getSetting('fpl2').set(A_KAAA + 'VK1        GONE    ' + V_ABC);
        const messageHandler = new MessageHandler();
        const s = store(messageHandler);

        const stored = await s.read();

        expect(messageHandler.getMessages()).toEqual([]);
        expect(stored.legs).toHaveLength(26);
        expect(identsOf(stored.legs[2])).toEqual(['KAAA', 'ABC']);
        expect(stored.deleted[2]).toEqual(['GONE']);
        expect(stored.deleted[1]).toEqual([]);

        s.postDeleted(stored);
        expect(messagesOf(messageHandler)).toEqual(['WAYPOINT GONE DELETED']);
    });

    it('builds the plans without publishing a change, empty ones for null', async () => {
        settings.getSetting('fpl3').set(A_KAAA);
        const s = store();
        const stored = await s.read();
        let changes = 0;
        const sub = bus.getSubscriber<FlightplanEvents>().on('flightplanChanged').handle(() => changes++);

        const plans = s.createPlans(stored);
        const empty = s.createPlans(null);
        sub.destroy();

        expect(changes).toBe(0);
        expect(identsOf(plans[3].getLegs())).toEqual(['KAAA']);
        expect(empty.map(p => p.idx)).toEqual(Array.from({length: 26}, (_, i) => i));
        expect(empty.every(p => p.getLegs().length === 0)).toBe(true);
        expect(settings.getSetting('fpl3').get()).toBe(A_KAAA);
    });

    // The message limit of B-3 is per plan, and the plans post in their order
    it('posts the deleted waypoints of each plan in plan order, each plan with its own limit', () => {
        const mh = new MessageHandler();
        const stored: StoredFlightplans = {
            legs: Array.from({length: 26}, () => []),
            deleted: Array.from({length: 26}, (_, i) => i === 1 ? ['ONE'] : i === 4 ? Array.from({length: 11}, (_, j) => `F${j}`) : []),
        };

        store(mh).postDeleted(stored);

        expect(messagesOf(mh)).toEqual(['WAYPOINT ONE DELETED', ...Array.from({length: 10}, (_, j) => `WAYPOINT F${j} DELETED`), 'OTHER WAYPOINTS DELETED']);
    });

    it('postDeletedMessages posts the texts of the messages it is given', () => {
        const mh = new MessageHandler();

        postDeletedMessages(mh, ['A', 'B'], KLN90B_DELETED_MESSAGES);
        postDeletedMessages(mh, [], KLN90B_DELETED_MESSAGES);

        expect(messagesOf(mh)).toEqual(['WAYPOINT A DELETED', 'WAYPOINT B DELETED']);
    });
});

describe('flight plan store, persisting (V2)', () => {
    it('stores FPL 25 under fpl25 and only the USER legs', () => {
        const fpl = new Flightplan(25, [
            {wpt: kaaa, type: KLNLegType.USER},
            {wpt: abc, type: KLNLegType.APP},
            {wpt: xy, type: KLNLegType.USER},
            {wpt: user, type: KLNLegType.USER},
        ], bus, KLN90B_FLIGHTPLAN_SIZES);

        store().persist(fpl);

        expect(settings.getSetting('fpl25').get()).toBe(A_KAAA + N_XY + U_MYWPT);
    });

    it('stores an empty plan as the empty string', () => {
        // fpl3 holds a leg first, so that the change to '' is visible
        settings.getSetting('fpl3').set(A_KAAA);

        store().persist(new Flightplan(3, [], bus, KLN90B_FLIGHTPLAN_SIZES));

        expect(settings.getSetting('fpl3').get()).toBe('');
    });

    it('round trips FPL 0 through the V2 layout', async () => {
        const s = store();
        s.persist(new Flightplan(0, [{wpt: fixa, type: KLNLegType.USER}, {wpt: user, type: KLNLegType.USER}], bus, KLN90B_FLIGHTPLAN_SIZES));
        expect(settings.getSetting('fpl0').get()).toBe(W_FIXA + U_MYWPT);

        const plans = s.createPlans(await s.read());

        expect(identsOf(plans[0].getLegs())).toEqual(['FIXA', 'MYWPT']);
    });

    // The trailer is our own format (docs/superpowers/specs/2026-11-01-flyover-waypoints-design.md, Storage)
    it('appends the trailer only when a USER leg is a fly-over (characterization)', () => {
        store().persist(new Flightplan(5, [
            {wpt: fixa, type: KLNLegType.USER},
            {wpt: abc, type: KLNLegType.APP, flyOver: true},
            {wpt: xy, type: KLNLegType.USER, flyOver: true},
        ], bus, KLN90B_FLIGHTPLAN_SIZES));
        expect(settings.getSetting('fpl5').get()).toBe(W_FIXA + N_XY + '02C');
    });
    it('round trips a fly-over flag (characterization)', async () => {
        const s = store();
        s.persist(new Flightplan(6, [{wpt: fixa, type: KLNLegType.USER, flyOver: true}, {wpt: xy, type: KLNLegType.USER}], bus, KLN90B_FLIGHTPLAN_SIZES));
        const plans = s.createPlans(await s.read());
        expect(plans[6].getLegs().map(l => l.flyOver === true)).toEqual([true, false]);
    });

    it('persists a plan on every change it publishes', () => {
        store();
        const fpl = new Flightplan(8, [], bus, KLN90B_FLIGHTPLAN_SIZES);

        fpl.load(new Flightplan(8, [{wpt: abc, type: KLNLegType.USER}], bus, KLN90B_FLIGHTPLAN_SIZES));

        expect(settings.getSetting('fpl8').get()).toBe(V_ABC);
    });
});

// The KLN 89's values, passed in the same way: 20 en-route legs (KLN 89 4-5), 26 plans, and its message texts (KLN 89 B-3)
describe("flight plan store, with the KLN 89's sizes and messages", () => {
    const KLN89_SIZES: FlightplanSizes = {enRouteLegs: 20, fpl0Legs: 35};
    const KLN89_MESSAGES: DeletedWaypointMessages = {
        deleted: ident => new OneTimeMessage([`WPT ${ident} Deleted`]),
        others: () => new OneTimeMessage(['Other WPTs Deleted']),
    };
    const store89 = (mh = new MessageHandler(), count = 26) => new FlightplanStore(bus, client as unknown as FacilityClient, mh, settings, {
        count, sizes: KLN89_SIZES, messages: KLN89_MESSAGES,
    });

    it("keeps 20 legs of a longer stored plan and names the rest with the unit's message (KLN 89 B-3)", async () => {
        settings.getSetting('fpl0').set(Array.from({length: 22}, (_, i) => ICAO.valueToStringV2(known(i))).join(''));
        const mh = new MessageHandler();
        const s = store89(mh);

        const stored = await s.read();
        s.postDeleted(stored);
        const plans = s.createPlans(stored);

        expect(stored.deleted[0]).toEqual(['K20', 'K21']);
        expect(identsOf(plans[0].getLegs())).toEqual(Array.from({length: 20}, (_, i) => `K${String(i).padStart(2, '0')}`));
        expect(messagesOf(mh)).toEqual(['WPT K20 Deleted', 'WPT K21 Deleted']);
    });

    it('posts ten WPT x Deleted and then Other WPTs Deleted for eleven missing waypoints of one plan', async () => {
        settings.getSetting('fpl3').set(Array.from({length: 11}, (_, i) => ICAO.valueToStringV2(gone(i))).join(''));
        const mh = new MessageHandler();
        const s = store89(mh);

        s.postDeleted(await s.read());

        expect(messagesOf(mh)).toEqual([...Array.from({length: 10}, (_, i) => `WPT GONE${i} Deleted`), 'Other WPTs Deleted']);
    });

    it('reads 26 plans from fpl0 to fpl25 and creates 26 empty plans for null', async () => {
        settings.getSetting('fpl0').set(A_KAAA);
        settings.getSetting('fpl25').set(V_ABC);
        const s = store89();

        const stored = await s.read();
        const plans = s.createPlans(stored);
        const empty = s.createPlans(null);

        expect(stored.legs).toHaveLength(26);
        expect(identsOf(plans[0].getLegs())).toEqual(['KAAA']);
        expect(identsOf(plans[25].getLegs())).toEqual(['ABC']);
        expect(plans.map(p => p.idx)).toEqual(Array.from({length: 26}, (_, i) => i));
        expect(empty).toHaveLength(26);
        expect(empty.every(p => p.getLegs().length === 0)).toBe(true);
    });

    it('posts nothing from read: a late answer the caller drops posts nothing', async () => {
        settings.getSetting('fpl1').set(A_KAAA + 'VK1        GONE    ');
        const mh = new MessageHandler();
        const s = store89(mh);

        const stored = await s.read();

        expect(stored.deleted[1]).toEqual(['GONE']);
        expect(mh.getMessages()).toEqual([]);

        s.postDeleted(stored);
        expect(messagesOf(mh)).toEqual(['WPT GONE Deleted']);
    });
});
