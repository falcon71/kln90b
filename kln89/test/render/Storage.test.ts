import {afterEach, describe, expect, it, vi} from 'vitest';
import {BootOptions, bootUnit, HeadlessUnit} from '../harness/boot';
import {GPSSatelliteState, ICAO, UserFacility, UserFacilityType, UserFacilityUtils} from '@microsoft/msfs-sdk';
import {PropsReadyEvent} from '../../src/KLN89BCore';
import {PageProps} from '../../src/pages/Page';
import {KLN89BUserSettings} from '../../src/settings/KLN89BUserSettings';
import {KLNFacilityRepository} from '@klncore/data/navdata/KLNFacilityRepository';
import {TEMPORARY_WAYPOINT, USER_WAYPOINT} from '@klncore/data/navdata/IcaoBuilder';
import {efbRoute, FakeRouteManager} from '@klncore/testing/efb';
import {MAX_USER_WAYPOINTS} from '../../src/settings/KLN89BUserWaypoints';
import {REMARK_LINE_LENGTH} from '../../src/settings/KLN89BUserRemarkSettings';
import {testDatabase} from '../harness/navdata';
import {HOME, poweredUnit} from '../harness/pages';
import {coreSimEnv} from '@klncore/testing/sim/install';

afterEach(() => {
    vi.restoreAllMocks();
});

/** What the KLN 90B saved for the same aircraft model (its keys start with the ATC model, kln90b/CLAUDE.md) */
const KLN90B_STORAGE = {
    'TEST.profile_1.powercycles': 41,
    'TEST.profile_1.activeWaypoint': 'A      KXYZ ',
};

/** A remark line as the store keeps it, padded to the unit's line length */
const pad = (text: string) => text.padEnd(REMARK_LINE_LENGTH);

/** A waypoint in the saved format V2, as the last waypoints are kept */
const v2 = (type: string, region: string, ident: string) => ICAO.valueToStringV2(ICAO.value(type, region, '', ident));

/** Boots a unit and returns it with the user settings it published in its props */
async function bootWithSettings(options: BootOptions): Promise<{ unit: HeadlessUnit, settings: KLN89BUserSettings }> {
    let settings: KLN89BUserSettings | undefined;
    const unit = await bootUnit({
        ...options,
        beforeInit: core => core.bus.getSubscriber<PropsReadyEvent>().on('propsReady').handle(props => settings = props.userSettings),
    });
    return {unit, settings: settings!};
}

describe('the storage of the KLN 89', () => {
    it('every key starts with KLN89. and none with KLN89B.', async () => {
        const {unit, settings} = await bootWithSettings({});
        unit.panel.power();
        await unit.ticks(4);
        settings.getSetting('timezone').set(5);
        unit.panel.power();
        await unit.ticks(4);

        //The raw keys of the fake storage, with the save manager's prefix
        const keys = Array.from(coreSimEnv().storage.data.keys());
        expect(keys.length).toBeGreaterThan(0);
        expect(keys).toContain('persistent-setting.KLN89.TEST.profile_1.timezone');
        for (const key of keys) {
            expect(key).toMatch(/^persistent-setting\.KLN89\./);
            expect(key).not.toMatch(/KLN89B/);
        }
    });

    it('saves the keys of the altitude alert under KLN89. and reads no key of the KLN 90B', async () => {
        const read = vi.spyOn(globalThis as any, 'GetStoredData');
        const prefix = 'KLN89.TEST.profile_1.';
        const {unit, settings} = await bootWithSettings({storage: {...KLN90B_STORAGE, [prefix + 'altAlertWarn']: 500}});
        unit.panel.power();
        await unit.ticks(4);
        expect(settings.getSetting('altAlertWarn').get()).toBe(500);
        settings.getSetting('altAlertEnabled').set(true);
        settings.getSetting('altAlertVolume').set(42);
        settings.getSetting('vnavGroundspeed').set(120);
        settings.getSetting('vnavFromAltitude').set(4500);
        await unit.ticks(4);

        const storage = unit.storage();
        expect(storage[prefix + 'altAlertEnabled']).toBe(true);
        expect(storage[prefix + 'altAlertWarn']).toBe(500);
        expect(storage[prefix + 'altAlertVolume']).toBe(42);
        expect(storage[prefix + 'vnavGroundspeed']).toBe(120);
        expect(storage[prefix + 'vnavFromAltitude']).toBe(4500);
        // None of the KLN 90B's keys of the aircraft is touched, and none is read
        for (const key of ['altAlertEnabled', 'altAlertWarn', 'altAlertVolume', 'vnavGroundspeed', 'vnavFromAltitude']) {
            expect(storage).not.toHaveProperty(`TEST.profile_1.${key}`);
        }
        for (const [key] of read.mock.calls) {
            expect(key).toMatch(/^persistent-setting\.KLN89\./);
        }
    });

    // Source: a call of the design (session 16): the keys of the fuel computer, the reserve, SET 10's alert and SET 11's minimum
    it('saves the keys of the fuel computer, SET 10 and SET 11 under KLN89. and reads no key of the KLN 90B', async () => {
        const read = vi.spyOn(globalThis as any, 'GetStoredData');
        const prefix = 'KLN89.TEST.profile_1.';
        const {unit, settings} = await bootWithSettings({storage: KLN90B_STORAGE});
        unit.panel.power();
        await unit.ticks(4);
        const values: Record<string, number> = {fuelOnBoard: 321, fuelUsedSample: 12.5, fuelReserve: 45, busAlertEnabled: true as unknown as number, minBrightness: 7};
        for (const [key, value] of Object.entries(values)) {
            (settings.getSetting(key as any) as any).set(value);
        }
        await unit.ticks(4);

        const storage = unit.storage();
        for (const [key, value] of Object.entries(values)) {
            expect(storage[prefix + key]).toBe(value);
            expect(storage).not.toHaveProperty(`TEST.profile_1.${key}`);
        }
        for (const [key] of read.mock.calls) {
            expect(key).toMatch(/^persistent-setting.KLN89./);
        }
    });

    // Source: the design of session 17, section 8: SET 7's alert and buffer are user settings (the trainer kept them)
    it('saves the keys of the airspace alert under KLN89. and reads no key of the KLN 90B', async () => {
        const read = vi.spyOn(globalThis as any, 'GetStoredData');
        const prefix = 'KLN89.TEST.profile_1.';
        const kln90b = {...KLN90B_STORAGE, 'TEST.profile_1.airspaceAlertEnabled': true, 'TEST.profile_1.airspaceAlertBuffer': 1000};
        const {unit, settings} = await bootWithSettings({storage: kln90b});
        unit.panel.power();
        await unit.ticks(4);
        expect(settings.getSetting('airspaceAlertEnabled').get()).toBe(true);
        expect(settings.getSetting('airspaceAlertBuffer').get()).toBe(500);
        settings.getSetting('airspaceAlertEnabled').set(false);
        settings.getSetting('airspaceAlertBuffer').set(700);
        await unit.ticks(4);

        const storage = unit.storage();
        expect(storage[prefix + 'airspaceAlertEnabled']).toBe(false);
        expect(storage[prefix + 'airspaceAlertBuffer']).toBe(700);
        expect(storage['TEST.profile_1.airspaceAlertEnabled']).toBe(true);
        expect(storage['TEST.profile_1.airspaceAlertBuffer']).toBe(1000);
        for (const [key] of read.mock.calls) {
            expect(key).toMatch(/^persistent-setting\.KLN89\./);
        }
    });

    it('saves the keys of the CAL pages under KLN89. and reads no key of the KLN 90B', async () => {
        const read = vi.spyOn(globalThis as any, 'GetStoredData');
        const prefix = 'KLN89.TEST.profile_1.';
        const {unit, settings} = await bootWithSettings({storage: KLN90B_STORAGE});
        unit.panel.power();
        await unit.ticks(4);
        const values: Record<string, boolean | number | string> = {
            calTripFpl: true, calTripPlan: 3, calTripFrom: 'KABC', calTripFromPPos: true, calTripTo: 'KXYZ', calTripToPPos: true,
            calTripGs: 123, calFuelFlow: 11, calReserve: 12, cal4Ind: 4500, cal4Baro: 30.1, calPrs: 5000, calTempNegative: true,
            calTempMagnitude: 7, calCas: 140, cal7Tas: 150, cal7Heading: 270,
        };
        for (const [key, value] of Object.entries(values)) {
            (settings.getSetting(key as any) as any).set(value);
        }
        await unit.ticks(4);

        const storage = unit.storage();
        for (const [key, value] of Object.entries(values)) {
            expect(storage[prefix + key]).toBe(value);
            expect(storage).not.toHaveProperty(`TEST.profile_1.${key}`);
        }
        for (const [key] of read.mock.calls) {
            expect(key).toMatch(/^persistent-setting\.KLN89\./);
        }
    });

    it('keeps its own power cycle count under KLN89. and leaves the KLN 90B data of the aircraft alone', async () => {
        const read = vi.spyOn(globalThis as any, 'GetStoredData');
        const unit = await bootUnit({storage: KLN90B_STORAGE});
        unit.panel.power();
        await unit.ticks(4);
        unit.panel.power();
        await unit.ticks(4);

        const storage = unit.storage();
        const written = Object.keys(storage).filter(key => !(key in KLN90B_STORAGE));
        for (const key of written) {
            expect(key).toMatch(/^KLN89\./);
        }
        expect(storage['TEST.profile_1.powercycles']).toBe(41);
        expect(storage['TEST.profile_1.activeWaypoint']).toBe('A      KXYZ ');
        expect(storage['KLN89.TEST.profile_1.powercycles']).toBe(1);
        // It does not even read a key of the KLN 90B
        for (const [key] of read.mock.calls) {
            expect(key).toMatch(/^persistent-setting\.KLN89\./);
        }
    });

    it('reads its own activeWaypoint key and not the KLN 90B key of the same model (a KLN 90B value present, the KLN 89 empty: NAV 1)', async () => {
        const unit = await bootUnit({
            engineRunning: true,
            facilities: testDatabase(),
            storage: {'TEST.profile_1.activeWaypoint': v2('A', 'K1', 'KLIT')},
        });
        await unit.ticks();
        const page = unit.core.pageManager.getMainPage()!.getPage();
        expect(`${page.pageType} ${page.pageNumber}`).toBe('NAV 1');
        expect(unit.storage()['KLN89.TEST.profile_1.activeWaypoint']).toBeUndefined();
    });

    it('counts on from what it saved itself at the next start', async () => {
        const first = await bootUnit({storage: KLN90B_STORAGE});
        first.panel.power();
        await first.ticks(4);
        first.panel.power();
        const saved = first.storage();

        const second = await bootUnit({storage: saved});
        second.panel.power();
        await second.ticks(4);
        expect(second.storage()['KLN89.TEST.profile_1.powercycles']).toBe(2);
        expect(second.storage()['TEST.profile_1.powercycles']).toBe(41);
    });

    it('starts with the defaults over the saved settings of the first session, which have none of the new keys', async () => {
        const {settings} = await bootWithSettings({storage: {'KLN89.TEST.profile_1.powercycles': 3}});
        expect(settings.getSetting('powercycles').get()).toBe(3);
        expect(settings.getSetting('clockOffset').get()).toBe(0);
        expect(settings.getSetting('timezone').get()).toBe(0);
        expect(settings.getSetting('localTimeOffset').get()).toBe(0);
        expect(settings.getSetting('lastLatitude').get()).toBe(0);
        expect(settings.getSetting('lastLongitude').get()).toBe(0);
        expect(settings.getSetting('baroUnit').get()).toBe('inHg');
        expect(settings.getSetting('altitudeUnit').get()).toBe('ft');
        expect(settings.getSetting('distanceUnit').get()).toBe('nm');
    });

    it('writes changed settings under KLN89. and leaves the KLN 90B values alone after a power cycle', async () => {
        const {unit, settings} = await bootWithSettings({storage: KLN90B_STORAGE});
        settings.getSetting('timezone').set(5);
        settings.getSetting('baroUnit').set('hP');
        settings.getSetting('distanceUnit').set('km');
        unit.panel.power();
        await unit.ticks(4);
        unit.panel.power();
        await unit.ticks(4);

        const storage = unit.storage();
        expect(storage['KLN89.TEST.profile_1.timezone']).toBe(5);
        expect(storage['KLN89.TEST.profile_1.baroUnit']).toBe('hP');
        expect(storage['KLN89.TEST.profile_1.distanceUnit']).toBe('km');
        for (const key of Object.keys(storage).filter(key => !(key in KLN90B_STORAGE))) {
            expect(key).toMatch(/^KLN89\./);
        }
        expect(storage['TEST.profile_1.powercycles']).toBe(41);
        expect(storage['TEST.profile_1.activeWaypoint']).toBe('A      KXYZ ');
    });

    it('SET 6 writes only KLN89 keys', async () => {
        const {unit, settings} = await bootWithSettings({storage: KLN90B_STORAGE});
        expect(settings.getSetting('nearestAptMinRunwayLength').get()).toBe(1000);
        settings.getSetting('nearestAptMinRunwayLength').set(2500);
        settings.getSetting('nearestAptSurface').set(false);
        unit.panel.power();
        await unit.ticks(4);
        unit.panel.power();
        await unit.ticks(4);

        const storage = unit.storage();
        expect(storage['KLN89.TEST.profile_1.nearestAptMinRunwayLength']).toBe(2500);
        expect(storage['KLN89.TEST.profile_1.nearestAptSurface']).toBe(false);
        for (const key of Object.keys(storage).filter(key => !(key in KLN90B_STORAGE))) {
            expect(key).toMatch(/^KLN89\./);
        }
    });

    it("keeps NAV 4's settings under KLN89. with their defaults and leaves the KLN 90B ones alone (design of session 12, section 8.10)", async () => {
        const {unit, settings} = await bootWithSettings({storage: KLN90B_STORAGE});
        expect(settings.getSetting('nav4Range').get()).toBe(0);
        expect(settings.getSetting('nav4Orientation').get()).toBe('N');
        expect(settings.getSetting('nav4Vor').get()).toBe(false);
        expect(settings.getSetting('nav4Apt').get()).toBe(false);
        expect(settings.getSetting('nav4Row3').get()).toBe(0);
        settings.getSetting('nav4Range').set(25);
        settings.getSetting('nav4Orientation').set('DTK');
        settings.getSetting('nav4Vor').set(true);
        settings.getSetting('nav4Apt').set(true);
        settings.getSetting('nav4Row3').set(3);
        unit.panel.power();
        await unit.ticks(4);
        unit.panel.power();
        await unit.ticks(4);

        const storage = unit.storage();
        expect(storage['KLN89.TEST.profile_1.nav4Range']).toBe(25);
        expect(storage['KLN89.TEST.profile_1.nav4Orientation']).toBe('DTK');
        expect(storage['KLN89.TEST.profile_1.nav4Vor']).toBe(true);
        expect(storage['KLN89.TEST.profile_1.nav4Apt']).toBe(true);
        expect(storage['KLN89.TEST.profile_1.nav4Row3']).toBe(3);
        for (const key of Object.keys(storage).filter(key => !(key in KLN90B_STORAGE))) {
            expect(key).toMatch(/^KLN89\./);
        }
        expect(storage['TEST.profile_1.powercycles']).toBe(41);
    });

    it('keeps the first character and the last waypoints under KLN89. and leaves the KLN 90B ones alone', async () => {
        const kln90bWaypoints = {
            ...KLN90B_STORAGE,
            'TEST.profile_1.vorPageWpt': v2('V', 'LS', 'TRA'),
            'TEST.profile_1.ndbPageWpt': v2('N', 'LS', 'BZ'),
            'TEST.profile_1.intPageWpt': v2('W', 'LS', 'ADAME'),
        };
        const read = vi.spyOn(globalThis as any, 'GetStoredData');
        //The data base holds the waypoints saved below: the power-on loads each type's last waypoint and clears one
        //that does not resolve (LastWaypoints)
        const {unit, settings} = await bootWithSettings({storage: kln90bWaypoints, facilities: testDatabase()});
        expect(settings.getSetting('defaultFirstCharacter').get()).toBe('A');
        expect(settings.getSetting('lastVor').get()).toBe('');
        expect(settings.getSetting('lastNdb').get()).toBe('');
        expect(settings.getSetting('lastInt').get()).toBe('');
        const klo = v2('V', 'LS', 'KLO');
        settings.getSetting('defaultFirstCharacter').set('K');
        settings.getSetting('lastVor').set(klo);
        settings.getSetting('lastNdb').set(v2('N', 'K1', 'AIG'));
        settings.getSetting('lastInt').set(v2('W', 'LS', 'BADAN'));
        unit.panel.power();
        await unit.ticks(4);
        unit.panel.power();
        await unit.ticks(4);

        const storage = unit.storage();
        expect(storage['KLN89.TEST.profile_1.defaultFirstCharacter']).toBe('K');
        expect(storage['KLN89.TEST.profile_1.lastVor']).toBe(klo);
        expect(storage['KLN89.TEST.profile_1.lastNdb']).toBe(v2('N', 'K1', 'AIG'));
        expect(storage['KLN89.TEST.profile_1.lastInt']).toBe(v2('W', 'LS', 'BADAN'));
        for (const key of Object.keys(storage).filter(key => !(key in kln90bWaypoints))) {
            expect(key).toMatch(/^KLN89\./);
        }
        for (const [key, value] of Object.entries(kln90bWaypoints)) {
            expect(storage[key]).toEqual(value);
        }
        for (const [key] of read.mock.calls) {
            expect(key).toMatch(/^persistent-setting\.KLN89\./);
        }

        // The next start reads them back
        const {settings: second} = await bootWithSettings({storage});
        expect(second.getSetting('defaultFirstCharacter').get()).toBe('K');
        expect(second.getSetting('lastVor').get()).toBe(klo);
        expect(second.getSetting('lastInt').get()).toBe(v2('W', 'LS', 'BADAN'));
    });

    it("keeps lastApt and the remark slots under KLN89 keys and leaves the KLN 90B's rmk slots alone", async () => {
        const kln90bRemarks = {
            ...KLN90B_STORAGE,
            'TEST.profile_1.rmk0': 'A      KXYZ LINE 1     ',
            'TEST.profile_1.rmk7': 'A      KABC ',
            'TEST.profile_1.remarkFormat': 0,
            'TEST.profile_1.aptPageWpt': v2('A', 'K1', 'KXYZ'),
        };
        const read = vi.spyOn(globalThis as any, 'GetStoredData');
        let props: PageProps | undefined;
        const unit = await bootUnit({
            storage: kln90bRemarks,
            //The power-on loads the last airport and clears it when it does not resolve (LastWaypoints)
            facilities: testDatabase(),
            beforeInit: core => core.bus.getSubscriber<PropsReadyEvent>().on('propsReady').handle(p => props = p),
        });
        const settings = props!.userSettings;
        // The defaults: no last airport, empty slots, the format of the V2 ICAO from the start
        expect(settings.getSetting('lastApt').get()).toBe('');
        const remarkSettings = (props!.remarks as any).manager;
        expect(remarkSettings.getSetting('rmk0').get()).toBe('');
        expect(remarkSettings.getSetting('rmk99').get()).toBe('');
        expect(remarkSettings.getSetting('remarkFormat').get()).toBe(2);
        expect(remarkSettings.getAllSettings().length).toBe(101);

        //The ICAO of the test data base's airport, which the power-on's load saves again as it is
        const kaig = v2('A', '', 'KAIG');
        settings.getSetting('lastApt').set(kaig);
        props!.remarks.saveRemarks(ICAO.value('A', 'K1', '', 'KAIG'), [pad('HELLO'), pad(''), pad('LAST')]);
        unit.panel.power();
        await unit.ticks(4);
        unit.panel.power();
        await unit.ticks(4);

        const storage = unit.storage();
        expect(storage['KLN89.TEST.profile_1.lastApt']).toBe(kaig);
        // Only a changed setting is saved: the format is 2 by its default and never migrates, so it is never written
        expect(storage['KLN89.TEST.profile_1.remarkFormat']).toBeUndefined();
        const slots = Object.entries(storage).filter(([key, value]) => key.startsWith('KLN89.TEST.profile_1.rmk') && value !== '');
        expect(slots.length).toBe(1);
        expect(String(slots[0][1])).toContain('KAIG');
        for (const key of Object.keys(storage).filter(key => !(key in kln90bRemarks))) {
            expect(key).toMatch(/^KLN89\./);
        }
        for (const [key, value] of Object.entries(kln90bRemarks)) {
            expect(storage[key]).toEqual(value);
        }
        for (const [key] of read.mock.calls) {
            expect(key).toMatch(/^persistent-setting\.KLN89\./);
        }

        // The next start reads them back, into the remark manager
        let second: PageProps | undefined;
        await bootUnit({
            storage,
            beforeInit: core => core.bus.getSubscriber<PropsReadyEvent>().on('propsReady').handle(p => second = p),
        });
        expect(second!.userSettings.getSetting('lastApt').get()).toBe(kaig);
        expect(second!.remarks.getRemarks(ICAO.value('A', 'K1', '', 'KAIG'))).toEqual([pad('HELLO'), pad(''), pad('LAST')]);
        expect(second!.remarks.getRemarks(ICAO.value('A', 'K1', '', 'KXYZ'))).toEqual([pad(''), pad(''), pad('')]);
    });

    it('user waypoints and lastUsr are saved under KLN89 keys and come back in a new boot', async () => {
        const kln90bWaypoints = {
            ...KLN90B_STORAGE,
            'TEST.profile_1.wpt0': 'KLN 90B waypoint slot',
        };
        const read = vi.spyOn(globalThis as any, 'GetStoredData');
        let props: PageProps | undefined;
        const unit = await bootUnit({
            storage: kln90bWaypoints,
            beforeInit: core => core.bus.getSubscriber<PropsReadyEvent>().on('propsReady').handle(p => props = p),
        });
        expect(props!.userSettings.getSetting('lastUsr').get()).toBe('');
        // Nothing is in the repository before the unit adds something: the KLN 90B slot is not read
        const repository = KLNFacilityRepository.getRepository(unit.core.bus, MAX_USER_WAYPOINTS);
        expect(repository.size()).toBe(0);

        const icaoStruct = ICAO.value('U', USER_WAYPOINT, '', 'HOME');
        repository.add({
            icao: ICAO.valueToStringV2(icaoStruct), icaoStruct, name: '', lat: 47.25, lon: -8.5, region: USER_WAYPOINT, city: '',
            isTemporary: false, userFacilityType: UserFacilityType.LAT_LONG,
        } as UserFacility);
        const home = ICAO.valueToStringV2(icaoStruct);
        props!.userSettings.getSetting('lastUsr').set(home);
        unit.panel.power();
        await unit.ticks(4);
        unit.panel.power();
        await unit.ticks(4);

        const storage = unit.storage();
        expect(storage['KLN89.TEST.profile_1.usr0']).toBe(home + ';47.2500000;-8.5000000');
        expect(storage['KLN89.TEST.profile_1.lastUsr']).toBe(home);
        for (const key of Object.keys(storage).filter(key => !(key in kln90bWaypoints))) {
            expect(key).toMatch(/^KLN89\./);
        }
        for (const [key, value] of Object.entries(kln90bWaypoints)) {
            expect(storage[key]).toEqual(value);
        }
        for (const [key] of read.mock.calls) {
            expect(key).toMatch(/^persistent-setting\.KLN89\./);
        }

        // The sim restart: a new unit over the saved storage has the waypoint in its repository, and its last waypoint
        let second: PageProps | undefined;
        const unit2 = await bootUnit({
            storage,
            beforeInit: core => core.bus.getSubscriber<PropsReadyEvent>().on('propsReady').handle(p => second = p),
        });
        const restored = KLNFacilityRepository.getRepository(unit2.core.bus, MAX_USER_WAYPOINTS).get(icaoStruct)!;
        expect(restored.lat).toBeCloseTo(47.25, 7);
        expect(restored.lon).toBeCloseTo(-8.5, 7);
        expect(second!.userSettings.getSetting('lastUsr').get()).toBe(home);
    });

    it('keeps the remark of a user waypoint through the boot: the restore of the waypoints runs before the check of the remarks (#563)', async () => {
        const icaoStruct = ICAO.value('U', USER_WAYPOINT, '', 'HOME');
        const home = ICAO.valueToStringV2(icaoStruct);
        const gone = ICAO.valueToStringV2(ICAO.value('U', USER_WAYPOINT, '', 'GONE'));
        let props: PageProps | undefined;
        await bootUnit({
            storage: {
                'KLN89.TEST.profile_1.usr0': home + ';47.2500000;-8.5000000',
                'KLN89.TEST.profile_1.rmk0': home + pad('MINE') + pad('') + pad(''),
                'KLN89.TEST.profile_1.rmk1': gone + pad('NONE') + pad('') + pad(''),
            },
            beforeInit: core => core.bus.getSubscriber<PropsReadyEvent>().on('propsReady').handle(p => props = p),
        });
        await vi.advanceTimersByTimeAsync(1000);
        expect(props!.remarks.hasRemarks(icaoStruct)).toBe(true);
        expect(props!.remarks.hasRemarks(ICAO.value('U', USER_WAYPOINT, '', 'GONE'))).toBe(false);
    });

    it('saves the active waypoint under KLN89. and neither reads nor writes the KLN 90B one', async () => {
        const read = vi.spyOn(globalThis as any, 'GetStoredData');
        let props: PageProps | undefined;
        const unit = await bootUnit({
            storage: KLN90B_STORAGE, facilities: testDatabase(), position: HOME, almanac: true, engineRunning: true,
            beforeInit: core => core.bus.getSubscriber<PropsReadyEvent>().on('propsReady').handle(p => props = p),
        });
        await unit.ticks();
        expect(props!.userSettings.getSetting('activeWaypoint').get()).toBe('');
        const zzsh = testDatabase().find(facility => facility.icaoStruct.ident === 'ZZSH')!;
        const from = UserFacilityUtils.createFromLatLon(ICAO.value('U', 'XX', '', 'd'), HOME.lat, HOME.lon, true);
        props!.memory.nav.activeWaypoint.directTo(from, zzsh);
        await unit.ticks(4);
        unit.panel.power();
        await unit.ticks(4);

        const storage = unit.storage();
        expect(storage['KLN89.TEST.profile_1.activeWaypoint']).toBe(ICAO.valueToStringV2(zzsh.icaoStruct));
        for (const key of Object.keys(storage).filter(key => !(key in KLN90B_STORAGE))) {
            expect(key).toMatch(/^KLN89\./);
        }
        expect(storage['TEST.profile_1.activeWaypoint']).toBe('A      KXYZ ');
        for (const [key] of read.mock.calls) {
            expect(key).toMatch(/^persistent-setting\.KLN89\./);
        }
    });

    it('keeps the memory of the receiver under KLN89. and neither reads nor writes the KLN 90B memory', async () => {
        const kln90bReceiver = {
            ...KLN90B_STORAGE,
            'TEST.profile_1.lastAlmanacDownload': 1700000000000,
            'TEST.profile_1.lastEphemeris': '3:1700000000000',
            'TEST.profile_1.fastGpsAcquisition': false,
            'TEST.profile_1.clockOffset': 12345,
            'TEST.profile_1.lastLatitude': 10,
            'TEST.profile_1.lastLongitude': 20,
        };
        const read = vi.spyOn(globalThis as any, 'GetStoredData');
        let props: PageProps | undefined;
        // The aircraft at 47/8, the stored position elsewhere: the engine-running start forces the fix at once
        const unit = await bootUnit({
            storage: {...kln90bReceiver, 'KLN89.TEST.profile_1.lastLatitude': 46.5, 'KLN89.TEST.profile_1.lastLongitude': 7.5},
            position: {lat: 47, lon: 8}, almanac: true, engineRunning: true,
            beforeInit: core => core.bus.getSubscriber<PropsReadyEvent>().on('propsReady').handle(p => props = p),
        });
        await unit.ticks();
        const gps = props!.gps;
        expect(gps.isValid()).toBe(true);
        expect(props!.userSettings.getSetting('fastGpsAcquisition').get()).toBe(true);
        props!.userSettings.getSetting('fastGpsAcquisition').set(false);
        const inUse = gps.gpsSatComputer.getSatellites()
            .filter(sat => sat.state.get() === GPSSatelliteState.InUse || sat.state.get() === GPSSatelliteState.InUseDiffApplied)
            .map(sat => sat.prn);
        expect(inUse.length).toBeGreaterThanOrEqual(4);
        unit.panel.power();
        await unit.ticks(4);

        // What the receiver wrote at the power-off: the position of its fix and the ephemeris of its satellites
        const storage = unit.storage();
        expect(storage['KLN89.TEST.profile_1.lastLatitude']).toBeCloseTo(47, 6);
        expect(storage['KLN89.TEST.profile_1.lastLongitude']).toBeCloseTo(8, 6);
        const ephemerisPrns = (storage['KLN89.TEST.profile_1.lastEphemeris'] as string).split(',').map(entry => {
            const [prn, time] = entry.split(':').map(Number);
            expect(Number.isFinite(time)).toBe(true);
            return prn;
        });
        expect(ephemerisPrns).toEqual(expect.arrayContaining(inUse));
        expect(storage['KLN89.TEST.profile_1.fastGpsAcquisition']).toBe(false);
        for (const key of Object.keys(storage).filter(key => !(key in kln90bReceiver))) {
            expect(key).toMatch(/^KLN89\./);
        }
        for (const [key, value] of Object.entries(kln90bReceiver)) {
            expect(storage[key]).toEqual(value);
        }
        for (const [key] of read.mock.calls) {
            expect(key).toMatch(/^persistent-setting\.KLN89\./);
        }
    });

    it('a temporary waypoint writes no user waypoint slot', async () => {
        //A lat/lon leg of an EFB route becomes a temporary waypoint, region XY, which is not stored (design of session 21,
        //section 8): FPL 0's slot names it by its ICAO, and the next boot reports it deleted
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
        const manager = new FakeRouteManager();
        const {unit, props} = await poweredUnit({facilities: testDatabase(), routeManager: manager});
        const zqa = ICAO.value('U', USER_WAYPOINT, '', 'ZQA');
        props.facilityRepository.add({
            icao: ICAO.valueToStringV2(zqa), icaoStruct: zqa, name: '', lat: 47.25, lon: 8.5, region: USER_WAYPOINT, city: '',
            isTemporary: false, userFacilityType: UserFacilityType.LAT_LONG,
        } as UserFacility);
        manager.sync(efbRoute({enroute: [{lat: 47.5, lon: 8.25}]}));
        await unit.ticks(2);
        const cust = props.facilityRepository.get(ICAO.value('U', TEMPORARY_WAYPOINT, '', 'CUST'))!;
        expect(props.memory.flightplans[0].getLegs().map(leg => leg.wpt)).toEqual([cust]);
        //A move on USR 1 changes it as a user waypoint (moveUserWaypoint)
        props.facilityRepository.update(cust, waypoint => waypoint.lat = 47.75);
        await unit.ticks(4);

        const storage = unit.storage();
        const slots = Object.entries(storage).filter(([key, value]) => /^KLN89\.TEST\.profile_1\.usr\d+$/.test(key) && value !== '');
        expect(slots).toEqual([['KLN89.TEST.profile_1.usr0', ICAO.valueToStringV2(zqa) + ';47.2500000;8.5000000']]);
        expect(storage['KLN89.TEST.profile_1.fpl0']).toBe(ICAO.valueToStringV2(cust.icaoStruct));
    });

    it("neither reads nor writes the KLN 90B's fpl keys of the same aircraft", async () => {
        //A plan of the KLN 90B in its V2 format, of waypoints the data base has
        const kln90bPlan = v2('V', 'LS', 'KLO') + v2('V', 'LS', 'TRA');
        const kln90bPlans = {...KLN90B_STORAGE, 'TEST.profile_1.fpl1': kln90bPlan};
        const read = vi.spyOn(globalThis as any, 'GetStoredData');
        let props: PageProps | undefined;
        const unit = await bootUnit({
            storage: kln90bPlans,
            facilities: testDatabase(),
            beforeInit: core => core.bus.getSubscriber<PropsReadyEvent>().on('propsReady').handle(p => props = p),
        });
        expect(props!.memory.flightplans[1].getLegs()).toEqual([]);
        unit.panel.power();
        await unit.ticks(4);
        unit.panel.power();
        await unit.ticks(4);

        const storage = unit.storage();
        expect(storage['TEST.profile_1.fpl1']).toBe(kln90bPlan);
        for (const key of Object.keys(storage).filter(key => !(key in kln90bPlans))) {
            expect(key).toMatch(/^KLN89\./);
            expect(storage[key]).not.toBe(kln90bPlan);
        }
        for (const [key] of read.mock.calls) {
            expect(key).toMatch(/^persistent-setting\.KLN89\./);
        }
    });
});
