import {afterEach, describe, expect, it, vi} from 'vitest';
import {BootOptions, bootUnit, HeadlessUnit} from '../harness/boot';
import {PropsReadyEvent} from '../../src/KLN89BCore';
import {KLN89BUserSettings} from '../../src/settings/KLN89BUserSettings';

afterEach(() => {
    vi.restoreAllMocks();
});

/** What the KLN 90B saved for the same aircraft model (its keys start with the ATC model, kln90b/CLAUDE.md) */
const KLN90B_STORAGE = {
    'TEST.profile_1.powercycles': 41,
    'TEST.profile_1.activeWaypoint': 'A      KXYZ ',
};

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
});
