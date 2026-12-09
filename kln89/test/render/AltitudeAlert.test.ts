import {afterEach, describe, expect, it, vi} from 'vitest';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {poweredUnit} from '../harness/pages';
import {recordSounds, SoundRecorder} from '../harness/sounds';
import {HeadlessUnit} from '../harness/boot';

afterEach(() => {
    vi.restoreAllMocks();
});

const ALERT_INSTALLED = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Output><AltitudeAlertEnabled>true</AltitudeAlertEnabled></Output></Instrument></PlaneHTMLConfig>';

describe('the tones and the volume of the altitude alert', () => {
    it('writes the SET 9 volume to L:KLN90B_AlertVolume', async () => {
        const {unit} = await poweredUnit({storage: {'KLN89.TEST.profile_1.altAlertVolume': 42}});
        expect(coreSimEnv().sim.get('L:KLN90B_AlertVolume', 'number')).toBe(42);
        // A change of the setting follows
        unit.props().userSettings.getSetting('altAlertVolume').set(7);
        expect(coreSimEnv().sim.get('L:KLN90B_AlertVolume', 'number')).toBe(7);
    });

    it('writes the default volume 99 without a stored one', async () => {
        await poweredUnit();
        expect(coreSimEnv().sim.get('L:KLN90B_AlertVolume', 'number')).toBe(99);
    });

    it('plays no tone without altitude alerting installed', async () => {
        const {unit, props} = await poweredUnit();
        const sounds = recordSounds(unit);
        props.audio.shortBeeps(3);
        sounds.finishAll();
        expect(sounds.ids).toEqual([]);
    });

    it('plays the tones with Output.AltitudeAlertEnabled true, one after the end of the other', async () => {
        const {unit, props} = await poweredUnit({panelXml: ALERT_INSTALLED});
        const sounds = recordSounds(unit);
        props.audio.shortBeeps(3);
        expect(sounds.ids).toEqual(['kln_short_beep']);
        sounds.finishAll();
        expect(sounds.ids).toEqual(['kln_short_beep', 'kln_short_beep', 'kln_short_beep']);
    });

    // The sim reports the end of a tone to the instrument (KLN89B.onSoundEnd), which hands it to the core
    it('plays the next tone when the unit core is told the end of the playing one', async () => {
        const {unit, props} = await poweredUnit({panelXml: ALERT_INSTALLED});
        const sounds = recordSounds(unit);
        props.audio.shortBeeps(3);
        expect(sounds.ids).toEqual(['kln_short_beep']);

        unit.core.onSoundEnd({__Type: 'Name_Z', idLow: 0, idHigh: 0, str: 'kln_short_beep'} as unknown as Name_Z);

        expect(sounds.ids).toEqual(['kln_short_beep', 'kln_short_beep']);
    });
});

describe('L:KLN90B_AltAlert (#579)', () => {
    const alert = () => coreSimEnv().sim.get('L:KLN90B_AltAlert', 'bool') as number;

    it('is lit from the first tone to the end of the last (IM 1-3, 2-5)', async () => {
        const {unit, props} = await poweredUnit({panelXml: ALERT_INSTALLED});
        const sounds = recordSounds(unit);

        props.audio.shortBeeps(3);
        expect(alert()).toBe(1);
        sounds.finishAll();

        expect(alert()).toBe(0);
    });

    it('is dark again after a power cycle', async () => {
        const {unit, props} = await poweredUnit({panelXml: ALERT_INSTALLED});
        const sounds = recordSounds(unit);
        props.audio.shortBeeps(3);
        expect(alert()).toBe(1);

        unit.panel.power();
        expect(alert()).toBe(0);
        unit.panel.power();
        sounds.finishAll();

        expect(alert()).toBe(0);
        expect(sounds.ids).toEqual(['kln_short_beep']);
    });

    it('is never lit without altitude alerting installed', async () => {
        const {props} = await poweredUnit();

        props.audio.shortBeeps(3);

        expect(alert()).toBe(0);
    });
});

describe('the altitude alert over the pressure altitude (4-16, SET 9)', () => {
    const KEY = 'KLN89.TEST.profile_1.';
    const NO_ALTIMETER = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><AltimeterInterfaced>false</AltimeterInterfaced></Input><Output><AltitudeAlertEnabled>true</AltitudeAlertEnabled></Output></Instrument></PlaneHTMLConfig>';

    /** A unit with alerting installed, Alert ON as stored, the selected altitude 5000 */
    async function alertUnit(storage: Record<string, unknown> = {[KEY + 'altAlertEnabled']: true}, panelXml: string = ALERT_INSTALLED) {
        const booted = await poweredUnit({panelXml, storage});
        booted.props.memory.vnav.selectedAltitude = 5000;
        return {...booted, sounds: recordSounds(booted.unit)};
    }

    /** Climbs to the altitude, lets one calculation tick run and plays the tones through; returns the tones it sounded */
    async function climbTo(unit: HeadlessUnit, sounds: SoundRecorder, feet: number): Promise<number> {
        const before = sounds.ids.length;
        coreSimEnv().sim.set('PRESSURE ALTITUDE', 'feet', feet);
        await unit.advance(1100);
        sounds.finishAll();
        return sounds.ids.length - before;
    }

    it('sounds three tones at 1000 ft, two at the selected altitude and four on leaving the warn band', async () => {
        const {unit, sounds} = await alertUnit();
        expect(await climbTo(unit, sounds, 3800)).toBe(0);
        expect(await climbTo(unit, sounds, 4000)).toBe(3);
        expect(await climbTo(unit, sounds, 5000)).toBe(2);
        expect(await climbTo(unit, sounds, 5200)).toBe(0);
        expect(await climbTo(unit, sounds, 5400)).toBe(4);
        expect(new Set(sounds.ids)).toEqual(new Set(['kln_short_beep']));
    });

    it('gives no tone when the selected altitude is changed after it was reached', async () => {
        const {unit, props, sounds} = await alertUnit();
        expect(await climbTo(unit, sounds, 4000)).toBe(3);
        expect(await climbTo(unit, sounds, 5000)).toBe(2);
        props.memory.vnav.selectedAltitude = 8000;
        // The alert re-arms at the new value: not the four tones of leaving the band, and three at 1000 ft of the new one
        expect(await climbTo(unit, sounds, 5000)).toBe(0);
        expect(await climbTo(unit, sounds, 7000)).toBe(3);
    });

    it('gives no tone with Input.AltimeterInterfaced false, whatever the entered altitude', async () => {
        const {unit, sounds} = await alertUnit({[KEY + 'altAlertEnabled']: true, [KEY + 'vnavFromAltitude']: 5000}, NO_ALTIMETER);
        expect(await climbTo(unit, sounds, 5000)).toBe(0);
        expect(await climbTo(unit, sounds, 4000)).toBe(0);
    });

    // Holds the alertingInstalled argument of the alert's wiring in KLN89BCore: Alert ON is no installation
    it('gives no tone without Output.AltitudeAlertEnabled, with Alert ON, through 4000 and 5000', async () => {
        const {unit, sounds} = await alertUnit({[KEY + 'altAlertEnabled']: true}, '<PlaneHTMLConfig><Instrument><Name>KLN89</Name></Instrument></PlaneHTMLConfig>');
        expect(await climbTo(unit, sounds, 4000)).toBe(0);
        expect(await climbTo(unit, sounds, 5000)).toBe(0);
        expect(sounds.ids).toEqual([]);
    });

    it('gives no tone with Alert OFF', async () => {
        const {unit, sounds} = await alertUnit({});
        expect(await climbTo(unit, sounds, 4000)).toBe(0);
        expect(await climbTo(unit, sounds, 5000)).toBe(0);
    });
});
