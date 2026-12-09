import {describe, expect, it, vi} from 'vitest';
import {bootUnit} from '../../harness/boot';
import {recordSounds} from '../../harness/sounds';
import {ALTITUDE_ALERT, panelXml} from '../../harness/panelXml';

// 3-56: with altitude alerting installed and ALERT ON, the unit sounds three tones 1000 ft before the selected altitude of
// NAV 4, two on reaching it and four on leaving the warn band. The core's AltAlert holds the rule (its unit test); this
// test holds the KLN 90B's wiring of it in KLN90BCore: the selected altitude it reads, whether alerting is installed, the
// altitude input and the generator. The default baro is 29.92, so the indicated altitude is the pressure altitude
describe('altitude alert of the KLN 90B (3-56)', () => {
    it('sounds three, two and four tones at SEL - 1000 ft, at SEL and beyond the warn band (3-56)', async () => {
        const unit = await bootUnit({
            panelXml: panelXml(ALTITUDE_ALERT(true)), altitudeFt: 3000,
            storage: {altAlertEnabled: true, altAlertWarn: 300},
        });
        unit.props.memory.navPage.nav4SelectedAltitude = 5000;
        await vi.advanceTimersByTimeAsync(1000); // Armed at 3000 ft, out of the band of 1000 ft
        const sounds = recordSounds(unit);

        const tones: number[] = [];
        for (const altitude of [4000, 5000, 5400]) {
            const before = sounds.ids.length;
            unit.env.sim.set('PRESSURE ALTITUDE', 'feet', altitude);
            await vi.advanceTimersByTimeAsync(1000);
            sounds.finishAll();
            tones.push(sounds.ids.length - before);
        }

        expect(tones).toEqual([3, 2, 4]);
        expect(new Set(sounds.ids)).toEqual(new Set(['kln_short_beep']));
        expect(unit.errors).toEqual([]);
    });
});
