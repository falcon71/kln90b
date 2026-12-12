import {describe, expect, it} from 'vitest';
import {simVarKey} from '@klncore/testing/sim/FakeSim';
import {World} from '@klncore/testing/flight/World';
import {Flight} from '../harness/flight/Flight';
import {recordSounds} from '../harness/sounds';
import {DEFAULT_LVARS} from '../../src/LVars';

/*
 * The altitude alert in flight (the roadmap's "done when" of session 14; design of session 14, sections 11.2 and 12;
 * KLN 89 4-16 step 9, SET 9): an aircraft with alerting installed and Alert ON climbs at 1000 fpm from 3000 ft to the
 * selected 5000 ft, which the pilot sets on ALT 2 through the panel, levels there, and then descends out of the warn
 * band (300 ft, the default). Three short tones within 1000 ft, two on reaching it, four on leaving the band. The sim's
 * report of the end of each tone comes 200 ms after its request, as KLN89B.onSoundEnd hands it to the core; the
 * annunciator L:KLN90B_AltAlert is lit from the first tone of a pattern to the end of its last (IM 1-3, 2-5; #579).
 */

const KEY = 'KLN89.TEST.profile_1.';
/** UNREAD_COURSE_PANEL with altitude alerting installed (IM 2-62) */
const ALERT_PANEL = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><ObsSource>0</ObsSource></Input>'
    + '<Output><AltitudeAlertEnabled>true</AltitudeAlertEnabled></Output></Instrument></PlaneHTMLConfig>';
const SELECTED = 5000;
/** How long the aircraft's tone plays before the sim reports its end */
const TONE_MS = 200;

interface Tone {
    t: number;
    id: string;
    altFt: number;
    lampLit: boolean;
}

describe('the altitude alert (4-16)', () => {
    it('sounds the three, two and four tones', async () => {
        const flight = await Flight.start({
            world: new World(),
            storage: {[KEY + 'altAlertEnabled']: true},
            panelXml: ALERT_PANEL,
            aircraft: {lat: 47, lon: 8, altitudeFt: 3000, groundspeedKt: 120, trackTrue: 0},
        });
        const unit = flight.unit;
        const lamp = () => flight.sim.get(DEFAULT_LVARS.ALT_ALERT, 'bool') === 1;
        const sounds = recordSounds(unit);
        // Every tone as it is requested, with the aircraft's altitude and the lamp; the sim reports its end later
        const tones: Tone[] = [];
        unit.props().bus.getSubscriber<any>().on('sound_server_play_sound').handle((id: string) => {
            tones.push({t: flight.t, id, altFt: flight.aircraft.altitudeFt, lampLit: lamp()});
            setTimeout(() => unit.core.onSoundEnd({__Type: 'Name_Z', idLow: 0, idHigh: 0, str: id} as unknown as Name_Z), TONE_MS);
        });
        const lampWritesBefore = flight.sim.writes.length;

        // ALT twice: ALT 2 with the cursor on the selected altitude, turned to 5000; ALT once more back to NAV 1
        const press = async (action: () => void) => {
            action();
            await unit.ticks();
        };
        await press(() => unit.panel.alt());
        await press(() => unit.panel.alt());
        await press(() => unit.panel.inner(SELECTED / 100));
        expect(flight.screen.text()[1].substring(7)).toBe(' 03000 to :05000');
        await press(() => unit.panel.alt());

        flight.aircraft.verticalSpeedFpm = 1000;
        await flight.flyUntil(() => flight.aircraft.altitudeFt >= SELECTED, {timeout: 130, description: 'the selected altitude'});
        flight.aircraft.verticalSpeedFpm = 0;
        await flight.fly(30);
        flight.aircraft.verticalSpeedFpm = -1000;
        await flight.flyUntil(() => flight.aircraft.altitudeFt <= 4500, {timeout: 40, description: 'below the warn band'});
        flight.aircraft.verticalSpeedFpm = 0;
        await flight.fly(10);

        expect(sounds.ids).toEqual(Array(9).fill('kln_short_beep'));
        // The tones grouped into patterns: the tones of one pattern follow each other at TONE_MS
        const patterns: Tone[][] = [];
        for (const tone of tones) {
            const last = patterns[patterns.length - 1];
            if (last !== undefined && tone.t - last[last.length - 1].t < 1) {
                last.push(tone);
            } else {
                patterns.push([tone]);
            }
        }
        expect(patterns.map(p => p.length)).toEqual([3, 2, 4]);
        // Each at the calculation tick after its threshold: the indicated altitude, from the encoder's 100 ft steps,
        // rounded to 100 ft, reaches 4000 at 3950 ft, 5000 at 4950 ft, and leaves 4700 below 4650 ft
        const [within1000, reached, left] = patterns.map(p => p[0].altFt);
        expect(within1000).toBeGreaterThanOrEqual(3950);
        expect(within1000).toBeLessThan(3975);
        expect(reached).toBeGreaterThanOrEqual(4950);
        expect(reached).toBeLessThan(4975);
        expect(left).toBeLessThan(4650);
        expect(left).toBeGreaterThan(4625);
        // The lamp lit at every tone, and dark again after each pattern
        expect(tones.every(tone => tone.lampLit)).toBe(true);
        const lampWrites = flight.sim.writes.slice(lampWritesBefore).filter(w => w.name === simVarKey(DEFAULT_LVARS.ALT_ALERT)).map(w => w.value);
        expect(lampWrites).toEqual([1, 0, 1, 0, 1, 0]);
        expect(lamp()).toBe(false);
    });
});
