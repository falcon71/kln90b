import {EventBus, SoundServer, SoundServerController, UserSetting} from "@microsoft/msfs-sdk";

export interface AudioGeneratorOptions {
    /** Whether altitude alerting is installed (KLN 90B Output.AltitudeAlertEnabled; KLN 89 the same key) */
    readonly alertingInstalled: boolean;
    /** Told the number of tones of each pattern; the KLN 90B shows `BEEP: n` in debug mode. Optional */
    readonly onPattern?: (tones: number) => void;
    /** Gets the SET 9 volume, 0 to 99, whenever it changes and once at construction */
    readonly volumeSink: (volume: number) => void;
    /**
     * Told whether a pattern of tones is sounding: true when its first tone is requested, false when the end of its last
     * tone is reported, when the bound runs out (TONE_BOUND_MS) or at `silence()`. The unit lights its alert output by it
     */
    readonly alertSink: (active: boolean) => void;
}

export const SHORT_BEEP_ID = "kln_short_beep";
export const LONG_BEEP_ID = "kln_long_beep";
/**
 * The longest the instrument waits for the sim's report of the end of a requested tone before it darkens the alert
 * output and drops the rest of the pattern: 3 s for every tone, short or long (design of session 14, section 12.2,
 * rulings R4 and R9), so that neither the long tone of the KLN 90B's height above airport alert nor a late end report
 * is cut. An aircraft without a kln_short_beep in its sound.xml never reports one
 */
export const TONE_BOUND_MS = 3000;


/**
 * For this to work, the aircraft must have entries for kln_short_beep and kln_long_beep defined in the section AvionicSounds of the sound.xml!
 * A late end report of a tone of a pattern that the bound dropped is harmless: the generator is idle, or counts it against
 * the pattern that follows, which only requests its next tone a little early.
 * The instrument cannot set the volume of a sound, so the SET 9 volume is only mirrored to L:KLN90B_AlertVolume (#197).
 */
export class AudioGenerator {


    private readonly soundController: SoundServerController;
    private readonly soundServer: SoundServer;

    private beeps: string[] = [];
    /** Whether a pattern sounds, which is what the alert sink was last told */
    private active = false;
    /** The tones requested whose end the sim has not reported yet */
    private outstanding = 0;
    private boundTimer: ReturnType<typeof setTimeout> | undefined;

    constructor(bus: EventBus, private readonly options: AudioGeneratorOptions, volume: UserSetting<number>) {
        this.soundController = new SoundServerController(bus);
        this.soundServer = new SoundServer(bus);
        //Real unit: fictional as a signal. The SET 9 volume (KLN 90B 3-57) sets the level of the tone on P901 pin 39 ALT ALERT
        //AUDIO, at most 3.5 V rms into 500 ohm (Installation manual 1-8). The sim gauge cannot set the loudness, so the
        //aircraft reads the setting from L:KLN90B_AlertVolume
        volume.sub(v => options.volumeSink(v), true);
    }

    /**
     * Plays the specified amount of short beeps
     * @param numBeeps
     */
    public shortBeeps(numBeeps: number) {
        this.beepPattern(Array(numBeeps).fill(SHORT_BEEP_ID));
    }


    /**
     * Plays the pattern of beeps. Expects either SHORT_BEEP_ID or LONG_BEEP_ID
     * @param beeps
     */
    public beepPattern(beeps: string[]) {
        if (!this.options.alertingInstalled) {
            return;
        }
        this.options.onPattern?.(beeps.length);
        this.beeps = beeps;
        if (beeps.length === 0) {
            this.silence();
            return;
        }
        //A new pattern replaces the one that sounds and keeps the output lit
        this.setActive(true);
        this.doBeep();
    }

    /**
     * Darkens the alert output at once and drops the rest of the pattern: the units call it at every power change
     */
    public silence(): void {
        this.beeps = [];
        this.outstanding = 0;
        this.finish();
    }

    /**
     * A callback for when sounds are done playing.  This is needed to support the sound server.
     * @param soundEventId The sound that got played.
     */
    public onSoundEnd(soundEventId: Name_Z): void {
        this.soundServer.onSoundEnd(soundEventId);
        if (!this.active) {
            return;
        }
        if (this.outstanding > 0) {
            this.outstanding--;
        }
        if (this.beeps.length > 0) {
            this.doBeep();
        } else if (this.outstanding === 0) {
            //The end of the last tone
            this.finish();
        }
    }

    private setActive(active: boolean): void {
        if (this.active === active) {
            return;
        }
        this.active = active;
        //Real unit: P901 pin 38 ALT ALERT (KLN 90B) and P891-19 ALT ALERT (KLN 89), pulled low while the tones sound. The
        //unit's sink writes it to the sim
        this.options.alertSink(active);
    }

    /** Each requested tone gets TONE_BOUND_MS to report its end; a tone that does not drops the rest of the pattern */
    private armBound(): void {
        this.clearBound();
        this.boundTimer = setTimeout(() => {
            this.boundTimer = undefined;
            //No end came: the aircraft plays no such sound. The rest of the pattern is dropped, so the next one plays
            this.silence();
        }, TONE_BOUND_MS);
    }

    private clearBound(): void {
        if (this.boundTimer !== undefined) {
            clearTimeout(this.boundTimer);
            this.boundTimer = undefined;
        }
    }

    private finish(): void {
        this.clearBound();
        this.setActive(false);
    }

    private doBeep() {
        const beep = this.beeps.shift();
        if (beep) {
            //Real unit: two outputs that are active together (Installation manual 1-8, 2-7, 2-69)
            //- P901 pin 39 ALT ALERT AUDIO, a 1 kHz tone to an audio panel input
            //- P901 pin 38 ALT ALERT, pulled low to sound a Sonalert or light a lamp, unless pin 38 is strapped to ground
            //  (Output.AltitudeAlertEnabled false)
            //The sim plays the aircraft's kln_short_beep and kln_long_beep for both
            this.outstanding++;
            this.soundController.playSound(beep);
            this.armBound();
        }
    }
}