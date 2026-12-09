import {afterEach, describe, expect, it, vi} from 'vitest';
import {DefaultUserSettingManager, EventBus} from '@microsoft/msfs-sdk';
import {AudioGenerator, LONG_BEEP_ID, SHORT_BEEP_ID} from '../../../src/services/AudioGenerator';

// What the unit asks the sim to play. AudioGenerator asks the SDK sound server through the bus topic
// 'sound_server_play_sound' (SoundServerController.playSound); the server turns each request into
// Coherent.call('PLAY_INSTRUMENT_SOUND', id) once the sim is in game, which the harness never is. The test therefore
// listens on the bus: one request per tone, the next one only when the sim reports the previous tone ended.
//
// The sound ids kln_short_beep and kln_long_beep are what an aircraft must declare in the AvionicSounds section of its
// sound.xml (wiki "panel.xml customization", altitude alerter; issue #141 quotes it): public contract, no manual page.

// The SDK's SoundServer reads `window` when it is built: GameStateProvider listens on window.document and looks for the
// game state attribute on window.parent. The core's unit stage has no window, so the test gives it a stub that listens
// to nothing and has no parent, which is a sim that never reaches the in-game state.
(globalThis as any).window ??= {document: {addEventListener: () => {}}};

/** An AudioGenerator on its own bus, and the list of sound ids it asked for */
function generator(opts: { altitudeAlertEnabled?: boolean, debugMode?: boolean } = {}) {
    const bus = new EventBus();
    const alert: boolean[] = [];
    const volumes: number[] = [];
    const volume = new DefaultUserSettingManager<{ altAlertVolume: number }>(bus, [{name: 'altAlertVolume', defaultValue: 99}]).getSetting('altAlertVolume');
    const audio = new AudioGenerator(bus, {
        alertingInstalled: opts.altitudeAlertEnabled ?? true,
        onPattern: (opts.debugMode ?? false) ? n => bus.getPublisher<any>().pub('statusLineMessage', `BEEP: ${n}`) : undefined,
        volumeSink: v => volumes.push(v),
        alertSink: a => alert.push(a),
    }, volume);
    const played: string[] = [];
    bus.getSubscriber<any>().on('sound_server_play_sound').handle((id: string) => played.push(id));
    const statusLine: string[] = [];
    bus.getSubscriber<any>().on('statusLineMessage').handle((m: string) => statusLine.push(m));
    /** The sim reports the end of a sound, as KLN90B.onSoundEnd passes it on */
    const end = (id: string) => audio.onSoundEnd({__Type: 'Name_Z', idLow: 0, idHigh: 0, str: id} as unknown as Name_Z);
    return {audio, played, end, statusLine, alert, volumes, volume};
}

afterEach(() => {
    vi.useRealTimers();
});

describe('AudioGenerator', () => {
    // KLN 90B 3-56: three short tones 1000 ft before the selected altitude. One tone is requested at a time; the next follows
    // when the sim reports the end of the previous one, and nothing follows the last.
    it('plays three short tones one after the other (KLN 90B 3-56)', () => {
        const {audio, played, end} = generator();

        audio.shortBeeps(3);
        expect(played).toEqual([SHORT_BEEP_ID]);
        end(SHORT_BEEP_ID);
        expect(played).toEqual([SHORT_BEEP_ID, SHORT_BEEP_ID]);
        end(SHORT_BEEP_ID);
        end(SHORT_BEEP_ID);
        end(SHORT_BEEP_ID);

        expect(played).toEqual([SHORT_BEEP_ID, SHORT_BEEP_ID, SHORT_BEEP_ID]);
    });

    // Public contract (sound.xml of the aircraft, see the header): the ids the aircraft must declare
    it('names the tones kln_short_beep and kln_long_beep', () => {
        expect(SHORT_BEEP_ID).toBe('kln_short_beep');
        expect(LONG_BEEP_ID).toBe('kln_long_beep');
    });

    // KLN 90B 3-58: the height above airport alert is a short tone, a long tone and a short tone, in that order
    it('plays a pattern in its order: short, long, short (KLN 90B 3-58)', () => {
        const {audio, played, end} = generator();

        audio.beepPattern([SHORT_BEEP_ID, LONG_BEEP_ID, SHORT_BEEP_ID]);
        end(SHORT_BEEP_ID);
        end(LONG_BEEP_ID);
        end(SHORT_BEEP_ID);

        expect(played).toEqual(['kln_short_beep', 'kln_long_beep', 'kln_short_beep']);
    });

    // characterization: the order of an asymmetric pattern. No caller passes one today (the only pattern, KLN 90B 3-58, is a
    // palindrome) and no manual page shows a tone order, so this pins the method's own contract: the tones play in the
    // order they are given
    it('plays an asymmetric pattern in the given order (characterization, #180)', () => {
        const {audio, played, end} = generator();

        audio.beepPattern([SHORT_BEEP_ID, LONG_BEEP_ID]);
        end(played[0]);
        end(played[1]);

        expect(played).toEqual(['kln_short_beep', 'kln_long_beep']);
    });

    // characterization: a pattern of three different tones, so that a swap of any two positions changes the order played.
    // The third id is arbitrary: the generator passes every id on to the sound server
    it('plays three different tones in the given order (characterization, #180)', () => {
        const {audio, played, end} = generator();

        audio.beepPattern([LONG_BEEP_ID, SHORT_BEEP_ID, 'kln_test_beep']);
        end(played[0]);
        end(played[1]);
        end(played[2]);

        expect(played).toEqual(['kln_long_beep', 'kln_short_beep', 'kln_test_beep']);
    });

    // KLN 90B 3-57: the installation can disable altitude alerting and the height above airport alert. Output.AltitudeAlertEnabled
    // is that strap (install manual, pin ALT ALERT); with it off no tone is ever requested.
    it('plays nothing when the installation disables the altitude alert (KLN 90B 3-57)', () => {
        const {audio, played, end} = generator({altitudeAlertEnabled: false});

        audio.shortBeeps(2);
        audio.beepPattern([SHORT_BEEP_ID, LONG_BEEP_ID, SHORT_BEEP_ID]);
        end(SHORT_BEEP_ID);

        expect(played).toEqual([]);
    });

    // characterization: in the panel.xml debug mode every pattern also shows its length on the status line
    it('shows BEEP: n on the status line in debug mode (characterization)', () => {
        const {audio, statusLine} = generator({debugMode: true});

        audio.shortBeeps(4);

        expect(statusLine).toEqual(['BEEP: 4']);
    });

    // characterization: a new pattern replaces the rest of the one that is playing. The first tone of the new pattern is
    // asked for at once, while the old tone still plays (the SDK server drops a request whose key is playing).
    it('replaces the rest of a playing pattern with a new one (characterization)', () => {
        const {audio, played, end} = generator();

        audio.shortBeeps(3);
        audio.beepPattern([LONG_BEEP_ID]);
        end(SHORT_BEEP_ID);
        end(LONG_BEEP_ID);

        expect(played).toEqual([SHORT_BEEP_ID, LONG_BEEP_ID]);
    });

    // KLN 90B 3-57: the SET 9 volume. The sink gets it once at construction and again at each change of the setting
    it('tells the volume sink the volume at construction and at each change (KLN 90B 3-57, KLN 89 3-57)', () => {
        const {volumes, volume} = generator();

        expect(volumes).toEqual([99]);
        volume.set(40);
        volume.set(41);

        expect(volumes).toEqual([99, 40, 41]);
    });

    // KLN 90B P901 pin 38 ALT ALERT and KLN 89 IM 1-4: the output is active while the tones sound
    it('lights the alert output from the first tone to the end of the last (KLN 90B P901-38, KLN 89 IM 1-4)', () => {
        const {audio, end, alert} = generator();

        audio.shortBeeps(3);
        expect(alert).toEqual([true]);
        end(SHORT_BEEP_ID);
        end(SHORT_BEEP_ID);
        expect(alert).toEqual([true]);
        end(SHORT_BEEP_ID);

        expect(alert).toEqual([true, false]);
    });

    // The bound is 3 s a tone (rulings R4 and R9 of session 14), literal here so that the test does not move with the
    // constant
    it('darkens the output 3 s after a tone whose end is never reported, and drops the rest', () => {
        vi.useFakeTimers();
        const {audio, played, alert} = generator();

        audio.shortBeeps(2);
        vi.advanceTimersByTime(2999);
        expect(alert).toEqual([true]);
        vi.advanceTimersByTime(1);
        expect(alert).toEqual([true, false]);
        expect(played).toEqual([SHORT_BEEP_ID]);

        audio.shortBeeps(1);
        expect(played).toEqual([SHORT_BEEP_ID, SHORT_BEEP_ID]);
        expect(alert).toEqual([true, false, true]);
    });

    it('plays a whole pattern whose tones each end after 2900 ms, longer than the bound allows for the pattern as a whole', () => {
        vi.useFakeTimers();
        const {audio, played, end, alert} = generator();

        audio.shortBeeps(3);
        for (let i = 0; i < 3; i++) {
            vi.advanceTimersByTime(2900);
            end(SHORT_BEEP_ID);
        }
        vi.advanceTimersByTime(30_000);

        expect(played).toEqual([SHORT_BEEP_ID, SHORT_BEEP_ID, SHORT_BEEP_ID]);
        expect(alert).toEqual([true, false]);
    });

    // A pattern that ended leaves no timer that darkens the next one
    it('keeps the output of a later pattern lit for its own bound, not that of the earlier pattern', () => {
        vi.useFakeTimers();
        const {audio, end, alert} = generator();

        audio.shortBeeps(1);
        vi.advanceTimersByTime(500);
        end(SHORT_BEEP_ID);
        vi.advanceTimersByTime(100);
        audio.shortBeeps(1);
        vi.advanceTimersByTime(2999);
        expect(alert).toEqual([true, false, true]);
        vi.advanceTimersByTime(1);

        expect(alert).toEqual([true, false, true, false]);
    });

    it('keeps the output lit when a new pattern replaces the one that sounds', () => {
        const {audio, end, alert} = generator();

        audio.shortBeeps(3);
        audio.beepPattern([LONG_BEEP_ID]);
        end(SHORT_BEEP_ID);
        expect(alert).toEqual([true]);
        end(LONG_BEEP_ID);

        expect(alert).toEqual([true, false]);
    });

    it('silence darkens at once and drops the pattern', () => {
        const {audio, played, end, alert} = generator();

        audio.shortBeeps(3);
        audio.silence();
        end(SHORT_BEEP_ID);

        expect(alert).toEqual([true, false]);
        expect(played).toEqual([SHORT_BEEP_ID]);
    });

    it('silence without a pattern does nothing', () => {
        const {audio, alert} = generator();

        audio.silence();

        expect(alert).toEqual([]);
    });

    it('with alerting not installed the sink is never called', () => {
        const {audio, end, alert} = generator({altitudeAlertEnabled: false});

        audio.shortBeeps(2);
        end(SHORT_BEEP_ID);
        audio.silence();

        expect(alert).toEqual([]);
    });
});
