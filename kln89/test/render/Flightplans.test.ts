import {afterEach, describe, expect, it, vi} from 'vitest';
import {Facility, ICAO} from '@microsoft/msfs-sdk';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {vor} from '@klncore/testing/navdata/builders';
import {HANG_TIME_MS} from '@klncore/services/PendingCalls';
import {bootUnit, HeadlessUnit} from '../harness/boot';
import {GatedFacilityClient} from '../harness/GatedFacilityClient';
import {testDatabase} from '../harness/navdata';
import {HOME, mainPage, poweredUnit, powerCycleToFrame} from '../harness/pages';
import {savedFlightplan, setFlightplan} from '../harness/flightplan';
import {PropsReadyEvent} from '../../src/KLN89BCore';
import {PageProps} from '../../src/pages/Page';
import {SelfTestPage} from '../../src/pages/startup/SelfTestPage';
import {USER_WAYPOINT} from '@klncore/data/navdata/IcaoBuilder';
import {KLN89B_FLIGHTPLAN_COUNT} from '../../src/settings/KLN89BUserFlightplans';
import {MAX_USER_WAYPOINTS} from '../../src/settings/KLN89BUserWaypoints';
import {REMARK_LINE_LENGTH} from '../../src/settings/KLN89BUserRemarkSettings';

// The KLN 89's flight plans in its own storage, restored at the boot under the hang limit (design of session 10,
// sections 6.1 to 6.3)

afterEach(() => {
    vi.restoreAllMocks();
});

const DATABASE = testDatabase();

/** A waypoint of the test database by its ident; the first one when several have it */
function wpt(ident: string): Facility {
    const facility = DATABASE.find(f => f.icaoStruct.ident === ident);
    if (facility === undefined) {
        throw new Error(`no waypoint ${ident} in the test database`);
    }
    return facility;
}

/** A VOR the database does not have (any more) */
function missing(ident: string): Facility {
    return vor(ident, 10, 10, {region: 'LS'});
}

/** The idents of a plan's waypoints, in order */
function idents(props: PageProps, idx: number): string[] {
    return props.memory.flightplans[idx].getLegs().map(leg => leg.wpt.icaoStruct.ident);
}

function messages(props: PageProps): string[][] {
    return props.messageHandler.getMessages().map(m => m.message);
}

/** The keys of the plans' slots and their format the unit's storage holds */
function planKeys(unit: HeadlessUnit): string[] {
    return Object.keys(unit.storage()).filter(key => /^KLN89\.TEST\.profile_1\.(fpl\d+|flightplanFormat)$/.test(key));
}

const V2 = (facility: Facility) => ICAO.valueToStringV2(facility.icaoStruct);

describe('the flight plans of the KLN 89 (design of session 10, section 6)', () => {
    it('saves FPL 0 and the numbered plans as V2 cells under KLN89. and restores them after a power cycle', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        setFlightplan(props, 0, [wpt('KLO'), wpt('TRA')]);
        setFlightplan(props, 3, [wpt('KAIG'), wpt('BAE'), wpt('ADAME')]);
        await powerCycleToFrame(unit);

        const storage = unit.storage();
        expect(storage['KLN89.TEST.profile_1.fpl3']).toBe(V2(wpt('KAIG')) + V2(wpt('BAE')) + V2(wpt('ADAME')));
        expect(storage['KLN89.TEST.profile_1.fpl0']).toBe(V2(wpt('KLO')) + V2(wpt('TRA')));
        expect(planKeys(unit).sort()).toEqual(['KLN89.TEST.profile_1.fpl0', 'KLN89.TEST.profile_1.fpl3']);

        const second = await poweredUnit({facilities: testDatabase(), storage});
        expect(idents(second.props, 0)).toEqual(['KLO', 'TRA']);
        expect(idents(second.props, 3)).toEqual(['KAIG', 'BAE', 'ADAME']);
        expect(idents(second.props, 1)).toEqual([]);
        expect(messages(second.props)).toEqual([]);
    });

    it('drops a waypoint the database no longer has with WPT xxxxx Deleted, the others kept', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const stored = savedFlightplan(4, [wpt('KLO'), missing('ZZZ'), wpt('TRA')]);
        const {unit, props} = await poweredUnit({facilities: testDatabase(), storage: stored});
        expect(idents(props, 4)).toEqual(['KLO', 'TRA']);
        expect(messages(props)).toEqual([['WPT   ZZZ Deleted']]);
        // The read writes nothing: the slot keeps the waypoint until the plan changes
        expect(unit.storage()['KLN89.TEST.profile_1.fpl4']).toBe(stored['KLN89.TEST.profile_1.fpl4']);
    });

    it('names ten missing waypoints of one plan and then Other WPTs Deleted', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const gone = ['ZA', 'ZB', 'ZC', 'ZD', 'ZE', 'ZF', 'ZG', 'ZH', 'ZI', 'ZJ', 'ZK', 'ZL'];
        const {props} = await poweredUnit({
            facilities: testDatabase(),
            storage: savedFlightplan(7, [wpt('KLO'), ...gone.map(missing)]),
        });
        expect(idents(props, 7)).toEqual(['KLO']);
        // The first ten in the plan's order, then the others in one message (B-3); ZK and ZL are not named
        expect(messages(props)).toEqual([
            ...gone.slice(0, 10).map(ident => [`WPT    ${ident} Deleted`]),
            ['Other WPTs Deleted'],
        ]);
    });

    it('a fresh install has 26 empty plans, posts nothing and writes no slot', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        expect(props.memory.flightplans).toHaveLength(26);
        props.memory.flightplans.forEach((fpl, idx) => {
            expect(fpl.idx).toBe(idx);
            expect(fpl.getLegs()).toEqual([]);
        });
        expect(messages(props)).toEqual([]);
        await powerCycleToFrame(unit);
        expect(planKeys(unit)).toEqual([]);
    });

    it('FPL 0 is the plan the engine flies', async () => {
        const {props} = await poweredUnit({facilities: testDatabase(), storage: savedFlightplan(0, [wpt('KLO'), wpt('TRA')])});
        expect(props.memory.nav.activeWaypoint.fpl0).toBe(props.memory.flightplans[0]);
        expect(idents(props, 0)).toEqual(['KLO', 'TRA']);
    });

    it('a hung restore fails the self test and keeps the stored plans; a late answer changes nothing', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const gate = new GatedFacilityClient(new MemoryFacilityClient(testDatabase()));
        gate.close();
        //FPL 0 too: the engine owns it, so it is the slot most at risk of a write at the boot or a power-on
        const fpl0 = savedFlightplan(0, [wpt('ZUE'), wpt('BADAN')]);
        const fpl2 = savedFlightplan(2, [wpt('KLO'), wpt('TRA')]);
        const fpl5 = savedFlightplan(5, [wpt('BAE'), missing('ZZZ'), wpt('KAIG')]);
        let props: PageProps | undefined;
        const unit = await poweredUnitOverGate(gate, {...fpl0, ...fpl2, ...fpl5}, p => props = p);
        await unit.advance(HANG_TIME_MS);
        await unit.ticks();
        expect(unit.errors).toHaveLength(1);
        expect(mainPage(unit).getOverlayPage()).toBeInstanceOf(SelfTestPage);
        expect(unit.screen.text()[3].substring(13, 17)).toBe('Fail');
        props!.memory.flightplans.forEach(fpl => expect(fpl.getLegs()).toEqual([]));
        expect(unit.storage()['KLN89.TEST.profile_1.fpl0']).toBe(fpl0['KLN89.TEST.profile_1.fpl0']);

        // The late answers, among them a waypoint the database does not have
        gate.open();
        await unit.ticks(4);
        props!.memory.flightplans.forEach(fpl => expect(fpl.getLegs()).toEqual([]));
        expect(messages(props!).some(message => message[0].startsWith('WPT'))).toBe(false);
        let storage = unit.storage();
        expect(storage['KLN89.TEST.profile_1.fpl0']).toBe(fpl0['KLN89.TEST.profile_1.fpl0']);
        expect(storage['KLN89.TEST.profile_1.fpl2']).toBe(fpl2['KLN89.TEST.profile_1.fpl2']);
        expect(storage['KLN89.TEST.profile_1.fpl5']).toBe(fpl5['KLN89.TEST.profile_1.fpl5']);

        // A plan edited in that session overwrites only its own slot
        setFlightplan(props!, 2, [wpt('ADAME')]);
        await unit.ticks();
        storage = unit.storage();
        expect(storage['KLN89.TEST.profile_1.fpl2']).toBe(V2(wpt('ADAME')));
        expect(storage['KLN89.TEST.profile_1.fpl5']).toBe(fpl5['KLN89.TEST.profile_1.fpl5']);
        expect(storage['KLN89.TEST.profile_1.fpl0']).toBe(fpl0['KLN89.TEST.profile_1.fpl0']);
        expect(planKeys(unit).sort()).toEqual(['KLN89.TEST.profile_1.fpl0', 'KLN89.TEST.profile_1.fpl2', 'KLN89.TEST.profile_1.fpl5']);

        // A power cycle of that unit writes no slot either
        await powerCycleToFrame(unit);
        const plansBefore = storage;
        storage = unit.storage();
        for (const key of planKeys(unit)) {
            expect(storage[key]).toBe(plansBefore[key]);
        }

        // The next boot that answers brings the others back
        const second = await poweredUnit({facilities: testDatabase(), storage});
        expect(idents(second.props, 0)).toEqual(['ZUE', 'BADAN']);
        expect(second.props.memory.nav.activeWaypoint.fpl0).toBe(second.props.memory.flightplans[0]);
        expect(idents(second.props, 2)).toEqual(['ADAME']);
        expect(idents(second.props, 5)).toEqual(['BAE', 'KAIG']);
    });

    it('keeps the plans over every power cycle, short and long', async () => {
        const {unit, props} = await poweredUnit({facilities: testDatabase()});
        setFlightplan(props, 0, [wpt('KLO'), wpt('TRA')]);
        setFlightplan(props, 25, [wpt('BAE')]);
        const plans = props.memory.flightplans;
        const fpl0 = plans[0];

        await powerCycleToFrame(unit);
        expect(props.memory.flightplans).toBe(plans);
        expect(idents(props, 0)).toEqual(['KLO', 'TRA']);
        expect(idents(props, 25)).toEqual(['BAE']);

        await powerCycleToFrame(unit, 6 * 60_000);
        expect(props.memory.flightplans).toBe(plans);
        expect(props.memory.flightplans[0]).toBe(fpl0);
        expect(props.memory.nav.activeWaypoint.fpl0).toBe(fpl0);
        expect(idents(props, 0)).toEqual(['KLO', 'TRA']);
        expect(idents(props, 25)).toEqual(['BAE']);
    });
});

const KEY = 'KLN89.TEST.profile_1.';

/** A user waypoint's ICAO and its slot as the unit writes it */
const HOME_ICAO = ICAO.value('U', USER_WAYPOINT, '', 'HOME');
const HOME_SLOT = `${ICAO.valueToStringV2(HOME_ICAO)};47.2500000;-8.5000000`;

/** Every user waypoint slot and every plan slot of the storage is empty or absent, and at least the ones given are present */
function expectSlotsEmpty(unit: HeadlessUnit, written: string[]): void {
    const storage = unit.storage();
    for (const key of written) {
        expect(storage[KEY + key], key).toBe('');
    }
    for (let i = 0; i < MAX_USER_WAYPOINTS; i++) {
        expect(storage[`${KEY}usr${i}`] ?? '', `usr${i}`).toBe('');
    }
    for (let i = 0; i < KLN89B_FLIGHTPLAN_COUNT; i++) {
        expect(storage[`${KEY}fpl${i}`] ?? '', `fpl${i}`).toBe('');
    }
}

describe('stored data that does not parse (design of session 10, section 6.2)', () => {
    it('a user waypoint slot that does not parse wipes the user waypoints and the plans and posts User Data Base Lost', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const {unit, props} = await poweredUnit({
            facilities: testDatabase(),
            storage: {
                [`${KEY}usr0`]: HOME_SLOT,
                [`${KEY}usr1`]: 'garbage',
                ...savedFlightplan(1, [wpt('KLO'), wpt('TRA')]),
            },
        });
        expect(messages(props)).toEqual([['User Data Base Lost']]);
        expect(props.facilityRepository.get(HOME_ICAO)).toBeUndefined();
        expect(props.facilityRepository.size()).toBe(0);
        props.memory.flightplans.forEach(fpl => expect(fpl.getLegs()).toEqual([]));
        expectSlotsEmpty(unit, ['usr0', 'usr1', 'fpl1']);
    });

    it('a plan slot that does not parse wipes the plans and keeps the user waypoints, as the KLN 90B does', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const {unit, props} = await poweredUnit({
            facilities: testDatabase(),
            storage: {
                [`${KEY}usr0`]: HOME_SLOT,
                //The KLN 90B's V1 string of a plan
                [`${KEY}fpl4`]: 'A      KAAA VK1    ABC  ',
                ...savedFlightplan(1, [wpt('KLO'), wpt('TRA')]),
            },
        });
        expect(messages(props)).toEqual([['User Data Base Lost']]);
        expect(props.facilityRepository.get(HOME_ICAO)!.lat).toBeCloseTo(47.25, 7);
        expect(unit.storage()[`${KEY}usr0`]).toBe(HOME_SLOT);
        props.memory.flightplans.forEach(fpl => expect(fpl.getLegs()).toEqual([]));
        const storage = unit.storage();
        expect(storage[`${KEY}fpl1`]).toBe('');
        expect(storage[`${KEY}fpl4`]).toBe('');
        for (let i = 0; i < KLN89B_FLIGHTPLAN_COUNT; i++) {
            expect(storage[`${KEY}fpl${i}`] ?? '', `fpl${i}`).toBe('');
        }
    });

    it('keeps the remark of an airport and drops the remark of a wiped user waypoint', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const pad = (text: string) => text.padEnd(REMARK_LINE_LENGTH);
        const airport = wpt('KAIG');
        const {unit, props} = await poweredUnit({
            facilities: testDatabase(),
            storage: {
                [`${KEY}usr0`]: HOME_SLOT,
                [`${KEY}usr1`]: 'garbage',
                [`${KEY}rmk0`]: ICAO.valueToStringV2(HOME_ICAO) + pad('MINE') + pad('') + pad(''),
                [`${KEY}rmk1`]: V2(airport) + pad('TOWER') + pad('') + pad(''),
            },
        });
        await unit.ticks(4);
        expect(props.remarks.hasRemarks(HOME_ICAO)).toBe(false);
        expect(props.remarks.getRemarks(airport.icaoStruct)[0]).toBe(pad('TOWER'));
    });

    it('restores the user waypoints before the plans and the last active waypoint, so a user waypoint of both is not deleted', async () => {
        const home = {icaoStruct: HOME_ICAO} as Facility;
        const {props} = await poweredUnit({
            facilities: testDatabase(),
            storage: {
                [`${KEY}usr0`]: HOME_SLOT,
                ...savedFlightplan(2, [home, wpt('KAIG')]),
                [`${KEY}activeWaypoint`]: ICAO.valueToStringV2(HOME_ICAO),
            },
        });
        expect(idents(props, 2)).toEqual(['HOME', 'KAIG']);
        expect(props.memory.nav.startPageWaypoint?.icaoStruct.ident).toBe('HOME');
        expect(messages(props)).toEqual([]);
    });

    it('posts no User Data Base Lost for a fresh install and for good slots', async () => {
        const fresh = await poweredUnit({facilities: testDatabase()});
        expect(messages(fresh.props)).toEqual([]);

        const storage: Record<string, string> = {
            [`${KEY}usr0`]: HOME_SLOT,
            ...savedFlightplan(1, [wpt('KLO'), wpt('TRA')]),
        };
        const good = await poweredUnit({facilities: testDatabase(), storage});
        expect(messages(good.props)).toEqual([]);
        expect(idents(good.props, 1)).toEqual(['KLO', 'TRA']);
        expect(good.props.facilityRepository.get(HOME_ICAO)).toBeDefined();
        expect(good.unit.storage()[`${KEY}fpl1`]).toBe(storage[`${KEY}fpl1`]);
        expect(good.unit.storage()[`${KEY}usr0`]).toBe(HOME_SLOT);
    });
});

/**
 * A unit with the engine running over the gate, which is closed: the boot waits, and bootUnit returns at once
 * @param onProps receives the props once the boot has published them
 */
async function poweredUnitOverGate(gate: GatedFacilityClient, storage: Record<string, unknown>,
                                   onProps: (props: PageProps) => void): Promise<HeadlessUnit> {
    return bootUnit({
        position: HOME,
        almanac: true,
        engineRunning: true,
        storage,
        facilityClient: gate.asClient(),
        waitForBoot: false,
        beforeInit: core => core.bus.getSubscriber<PropsReadyEvent>().on('propsReady').handle(onProps),
    });
}
