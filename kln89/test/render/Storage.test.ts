import {afterEach, describe, expect, it, vi} from 'vitest';
import {BootOptions, bootUnit, HeadlessUnit} from '../harness/boot';
import {GPSSatelliteState, ICAO} from '@microsoft/msfs-sdk';
import {PropsReadyEvent} from '../../src/KLN89BCore';
import {PageProps} from '../../src/pages/Page';
import {KLN89BUserSettings} from '../../src/settings/KLN89BUserSettings';

afterEach(() => {
    vi.restoreAllMocks();
});

/** What the KLN 90B saved for the same aircraft model (its keys start with the ATC model, kln90b/CLAUDE.md) */
const KLN90B_STORAGE = {
    'TEST.profile_1.powercycles': 41,
    'TEST.profile_1.activeWaypoint': 'A      KXYZ ',
};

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

describe('the storage of the KLN 89B', () => {
    it('keeps its own power cycle count under KLN89B. and leaves the KLN 90B data of the aircraft alone', async () => {
        const read = vi.spyOn(globalThis as any, 'GetStoredData');
        const unit = await bootUnit({storage: KLN90B_STORAGE});
        unit.panel.power();
        await unit.ticks(4);
        unit.panel.power();
        await unit.ticks(4);

        const storage = unit.storage();
        const written = Object.keys(storage).filter(key => !(key in KLN90B_STORAGE));
        for (const key of written) {
            expect(key).toMatch(/^KLN89B\./);
        }
        expect(storage['TEST.profile_1.powercycles']).toBe(41);
        expect(storage['TEST.profile_1.activeWaypoint']).toBe('A      KXYZ ');
        expect(storage['KLN89B.TEST.profile_1.powercycles']).toBe(1);
        // It does not even read a key of the KLN 90B
        for (const [key] of read.mock.calls) {
            expect(key).toMatch(/^persistent-setting\.KLN89B\./);
        }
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
        expect(second.storage()['KLN89B.TEST.profile_1.powercycles']).toBe(2);
        expect(second.storage()['TEST.profile_1.powercycles']).toBe(41);
    });

    it('starts with the defaults over the saved settings of the first session, which have none of the new keys', async () => {
        const {settings} = await bootWithSettings({storage: {'KLN89B.TEST.profile_1.powercycles': 3}});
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

    it('writes changed settings under KLN89B. and leaves the KLN 90B values alone after a power cycle', async () => {
        const {unit, settings} = await bootWithSettings({storage: KLN90B_STORAGE});
        settings.getSetting('timezone').set(5);
        settings.getSetting('baroUnit').set('hP');
        settings.getSetting('distanceUnit').set('km');
        unit.panel.power();
        await unit.ticks(4);
        unit.panel.power();
        await unit.ticks(4);

        const storage = unit.storage();
        expect(storage['KLN89B.TEST.profile_1.timezone']).toBe(5);
        expect(storage['KLN89B.TEST.profile_1.baroUnit']).toBe('hP');
        expect(storage['KLN89B.TEST.profile_1.distanceUnit']).toBe('km');
        for (const key of Object.keys(storage).filter(key => !(key in KLN90B_STORAGE))) {
            expect(key).toMatch(/^KLN89B\./);
        }
        expect(storage['TEST.profile_1.powercycles']).toBe(41);
        expect(storage['TEST.profile_1.activeWaypoint']).toBe('A      KXYZ ');
    });

    it('keeps the first character and the last waypoints under KLN89B. and leaves the KLN 90B ones alone', async () => {
        const kln90bWaypoints = {
            ...KLN90B_STORAGE,
            'TEST.profile_1.vorPageWpt': v2('V', 'LS', 'TRA'),
            'TEST.profile_1.ndbPageWpt': v2('N', 'LS', 'BZ'),
            'TEST.profile_1.intPageWpt': v2('W', 'LS', 'ADAME'),
        };
        const read = vi.spyOn(globalThis as any, 'GetStoredData');
        const {unit, settings} = await bootWithSettings({storage: kln90bWaypoints});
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
        expect(storage['KLN89B.TEST.profile_1.defaultFirstCharacter']).toBe('K');
        expect(storage['KLN89B.TEST.profile_1.lastVor']).toBe(klo);
        expect(storage['KLN89B.TEST.profile_1.lastNdb']).toBe(v2('N', 'K1', 'AIG'));
        expect(storage['KLN89B.TEST.profile_1.lastInt']).toBe(v2('W', 'LS', 'BADAN'));
        for (const key of Object.keys(storage).filter(key => !(key in kln90bWaypoints))) {
            expect(key).toMatch(/^KLN89B\./);
        }
        for (const [key, value] of Object.entries(kln90bWaypoints)) {
            expect(storage[key]).toEqual(value);
        }
        for (const [key] of read.mock.calls) {
            expect(key).toMatch(/^persistent-setting\.KLN89B\./);
        }

        // The next start reads them back
        const {settings: second} = await bootWithSettings({storage});
        expect(second.getSetting('defaultFirstCharacter').get()).toBe('K');
        expect(second.getSetting('lastVor').get()).toBe(klo);
        expect(second.getSetting('lastInt').get()).toBe(v2('W', 'LS', 'BADAN'));
    });

    it('keeps the memory of the receiver under KLN89B. and neither reads nor writes the KLN 90B memory', async () => {
        const kln90bReceiver = {
            ...KLN90B_STORAGE,
            'TEST.profile_1.lastAlmanacDownload': 1700000000000,
            'TEST.profile_1.lastEphemeris': '3:1700000000000',
            'TEST.profile_1.fastGpsAcquisition': true,
            'TEST.profile_1.clockOffset': 12345,
            'TEST.profile_1.lastLatitude': 10,
            'TEST.profile_1.lastLongitude': 20,
        };
        const read = vi.spyOn(globalThis as any, 'GetStoredData');
        let props: PageProps | undefined;
        // The aircraft at 47/8, the stored position elsewhere: the engine-running start forces the fix at once
        const unit = await bootUnit({
            storage: {...kln90bReceiver, 'KLN89B.TEST.profile_1.lastLatitude': 46.5, 'KLN89B.TEST.profile_1.lastLongitude': 7.5},
            position: {lat: 47, lon: 8}, almanac: true, engineRunning: true,
            beforeInit: core => core.bus.getSubscriber<PropsReadyEvent>().on('propsReady').handle(p => props = p),
        });
        await unit.ticks();
        const gps = props!.gps;
        expect(gps.isValid()).toBe(true);
        expect(props!.userSettings.getSetting('fastGpsAcquisition').get()).toBe(false);
        props!.userSettings.getSetting('fastGpsAcquisition').set(true);
        const inUse = gps.gpsSatComputer.getSatellites()
            .filter(sat => sat.state.get() === GPSSatelliteState.InUse || sat.state.get() === GPSSatelliteState.InUseDiffApplied)
            .map(sat => sat.prn);
        expect(inUse.length).toBeGreaterThanOrEqual(4);
        unit.panel.power();
        await unit.ticks(4);

        // What the receiver wrote at the power-off: the position of its fix and the ephemeris of its satellites
        const storage = unit.storage();
        expect(storage['KLN89B.TEST.profile_1.lastLatitude']).toBeCloseTo(47, 6);
        expect(storage['KLN89B.TEST.profile_1.lastLongitude']).toBeCloseTo(8, 6);
        const ephemerisPrns = (storage['KLN89B.TEST.profile_1.lastEphemeris'] as string).split(',').map(entry => {
            const [prn, time] = entry.split(':').map(Number);
            expect(Number.isFinite(time)).toBe(true);
            return prn;
        });
        expect(ephemerisPrns).toEqual(expect.arrayContaining(inUse));
        expect(storage['KLN89B.TEST.profile_1.fastGpsAcquisition']).toBe(true);
        for (const key of Object.keys(storage).filter(key => !(key in kln90bReceiver))) {
            expect(key).toMatch(/^KLN89B\./);
        }
        for (const [key, value] of Object.entries(kln90bReceiver)) {
            expect(storage[key]).toEqual(value);
        }
        for (const [key] of read.mock.calls) {
            expect(key).toMatch(/^persistent-setting\.KLN89B\./);
        }
    });
});
