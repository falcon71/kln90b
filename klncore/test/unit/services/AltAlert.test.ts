import {describe, expect, it} from 'vitest';
import {DefaultUserSettingManager, EventBus} from '@microsoft/msfs-sdk';
import {AltAlert, AltAlertState} from '../../../src/services/AltAlert';
import {Airdata} from '../../../src/inputs/Airdata';
import {AudioGenerator} from '../../../src/services/AudioGenerator';
import {CoreUserSettingsTypes} from '../../../src/settings/CoreUserSettings';

// KLN 90B 3-55 to 3-57, KLN 89 4-16: altitude alerting. ALERT ON/OFF and WARN are set on the ALT page and kept in the user settings
// altAlertEnabled and altAlertWarn (#259), SEL on NAV 4
// (memory.navPage.nav4SelectedAltitude), IND is the indicated altitude. Tones: three short 1000 ft before SEL, two short
// on reaching it, four short on a deviation of more than WARN, which is armed only by the "reached" alert (KLN 90B 3-56).
// The service is ticked once per second; the test calls tick() once per altitude.

interface Rig {
    alert: AltAlert;
    /** The tone counts requested so far, one entry per alert */
    tones: number[];
    /** Sets IND and runs one calculation tick */
    at: (indFt: number | null) => void;
    memory: { navPage: { nav4SelectedAltitude: number, altAlertState: AltAlertState, altAlertArmedSel: number } };
    /** The ALT page's ALERT and WARN (#259) */
    userSettings: DefaultUserSettingManager<CoreUserSettingsTypes>;
}

function rig(opts: { sel: number, warn?: number, alertEnabled?: boolean, installed?: boolean }): Rig {
    const memory = {
        // #518: the alert's state is in the memory, at its defaults
        navPage: {nav4SelectedAltitude: opts.sel, altAlertState: AltAlertState.ARMED, altAlertArmedSel: 0},
    };
    // #259: ALERT and WARN are user settings. The rig's own bus keeps the tests of this file apart
    const userSettings = new DefaultUserSettingManager<CoreUserSettingsTypes>(new EventBus(), [
        {name: 'altAlertEnabled', defaultValue: false},
        {name: 'altAlertWarn', defaultValue: 300},
    ]);
    userSettings.getSetting('altAlertEnabled').set(opts.alertEnabled ?? true);
    userSettings.getSetting('altAlertWarn').set(opts.warn ?? 300);
    let ind: number | null = null;
    const tones: number[] = [];
    const airdata = {getIndicatedAlt: () => ind} as unknown as Airdata;
    const audio = {shortBeeps: (n: number) => tones.push(n)} as unknown as AudioGenerator;
    const alert = new AltAlert(memory.navPage, () => memory.navPage.nav4SelectedAltitude, opts.installed ?? true, airdata, audio, userSettings);
    return {
        alert, tones, memory, userSettings, at: (v) => {
            ind = v;
            alert.tick();
        },
    };
}

describe('AltAlert', () => {
    // KLN 90B 3-56: climbing to SEL 5000 ft: three tones at 4000 ft, nothing on the way up to 5000, two tones at 5000
    it('gives three tones 1000 ft before SEL and two on reaching it, climbing (KLN 90B 3-56)', () => {
        const r = rig({sel: 5000});
        r.at(3000);
        r.at(3900);
        expect(r.tones).toEqual([]);
        r.at(4000);
        expect(r.tones).toEqual([3]);
        r.at(4500);
        r.at(4900);
        expect(r.tones).toEqual([3]);
        r.at(5000);
        expect(r.tones).toEqual([3, 2]);
    });

    // KLN 90B 3-56: the same descending onto SEL 5000 ft from above
    it('gives three tones 1000 ft before SEL and two on reaching it, descending (KLN 90B 3-56)', () => {
        const r = rig({sel: 5000});
        r.at(7000);
        r.at(6100);
        expect(r.tones).toEqual([]);
        r.at(6000);
        r.at(5100);
        r.at(5000);
        expect(r.tones).toEqual([3, 2]);
    });

    // characterization: the service rounds IND to 100 ft before comparing, also for an air data input that is more
    // precise than an encoder, so 4960 ft counts as 5000.
    it('counts SEL as reached when IND rounds to it (characterization)', () => {
        const r = rig({sel: 5000});
        r.at(4000);
        r.at(4960);
        expect(r.tones).toEqual([3, 2]);
    });

    // KLN 90B 3-56: after "reached", leaving SEL by more than WARN (300 ft) gives four tones; 300 ft exactly is not more
    it('gives four tones on a deviation of more than WARN after reaching SEL (KLN 90B 3-56)', () => {
        const r = rig({sel: 5000, warn: 300});
        r.at(4000);
        r.at(5000);
        r.at(5300);
        expect(r.tones).toEqual([3, 2]);
        r.at(5400);
        expect(r.tones).toEqual([3, 2, 4]);
    });

    it('gives four tones on a deviation below SEL with WARN 500 (KLN 90B 3-56)', () => {
        const r = rig({sel: 5000, warn: 500});
        r.at(4000);
        r.at(5000);
        r.at(4500);
        expect(r.tones).toEqual([3, 2]);
        r.at(4400);
        expect(r.tones).toEqual([3, 2, 4]);
    });

    // KLN 90B 3-56 NOTE: the deviation alert is armed only by the "reached" alert. Climbing to 4800 and turning back down gives
    // the three tones and nothing else.
    it('gives no deviation tones before SEL was reached (KLN 90B 3-56)', () => {
        const r = rig({sel: 5000, warn: 300});
        r.at(3000);
        r.at(4800);
        r.at(4000);
        r.at(3000);
        expect(r.tones).toEqual([3]);
    });

    // KLN 90B 3-56: a new SEL has not been reached, so it arms no deviation alert: at the old SEL nothing sounds, and the new SEL
    // gets its own three and two tones
    it('re-arms for a new SEL without a deviation alert (KLN 90B 3-56)', () => {
        const r = rig({sel: 5000});
        r.at(4000);
        r.at(5000);
        r.memory.navPage.nav4SelectedAltitude = 8000;
        r.at(5000);
        expect(r.tones).toEqual([3, 2]);
        r.at(7000);
        r.at(8000);
        expect(r.tones).toEqual([3, 2, 3, 2]);
    });

    // KLN 90B 3-55: ALERT OFF on the ALT page
    it('stays silent with ALERT OFF (KLN 90B 3-55)', () => {
        const r = rig({sel: 5000, alertEnabled: false});
        r.at(4000);
        r.at(5000);
        r.at(6000);
        expect(r.tones).toEqual([]);
    });

    // KLN 90B 3-56: the alert needs an altitude input. 3-57: the installation can disable the feature.
    // Without an input, SEL 500 is chosen so that a missing null check (which reads IND as 0, inside the window)
    // would sound.
    it('stays silent without an altitude input (KLN 90B 3-56)', () => {
        const r = rig({sel: 500});
        r.at(null);
        r.at(null);
        expect(r.tones).toEqual([]);
    });

    it('stays silent when the installation disables it (KLN 90B 3-57)', () => {
        const r = rig({sel: 5000, installed: false});
        r.at(4000);
        r.at(5000);
        expect(r.tones).toEqual([]);
    });

    // characterization: after a deviation the unit counts as approaching again, so coming back to SEL gives two tones
    // again; leaving the 1000 ft window re-arms the three tones. The manual does not say what follows a deviation.
    it('gives two tones again on returning after a deviation, three after leaving the 1000 ft window (characterization)', () => {
        const r = rig({sel: 5000, warn: 300});
        r.at(4000);
        r.at(5000);
        r.at(5400);
        r.at(5000);
        expect(r.tones).toEqual([3, 2, 4, 2]);
        r.at(5400);
        r.at(6100);
        r.at(6000);
        expect(r.tones).toEqual([3, 2, 4, 2, 4, 3]);
    });

    // characterization: ALERT ON while already within 1000 ft of SEL gives the three tones at once
    it('gives three tones at once when switched on within 1000 ft of SEL (characterization)', () => {
        const r = rig({sel: 5000, alertEnabled: false});
        r.at(4500);
        r.userSettings.getSetting('altAlertEnabled').set(true);
        r.at(4500);
        expect(r.tones).toEqual([3]);
    });

    // #518: a selected altitude of 0 means none. The power-on resets SEL to 0 (#192) while ALERT ON is kept (#259), so
    // without this a field below 1000 ft gave three tones right after the power-on (two at 0 ft)
    it('stays silent with SEL 0 near 0 ft (#518)', () => {
        const r = rig({sel: 0});
        r.at(0);
        r.at(500);
        r.at(900);
        expect(r.tones).toEqual([]);
    });

    it('arms normally once a SEL is entered after SEL 0 (#518)', () => {
        const r = rig({sel: 0});
        r.at(500);
        r.memory.navPage.nav4SelectedAltitude = 1500;
        r.at(500);
        r.at(1500);
        expect(r.tones).toEqual([3, 2]);
    });

    // #518: setting SEL back to 0 silences the alert, also the deviation alert armed by "reached"
    it('goes silent when SEL is set to 0 after reaching SEL (#518)', () => {
        const r = rig({sel: 500});
        r.at(500);
        expect(r.tones).toEqual([2]);
        r.memory.navPage.nav4SelectedAltitude = 0;
        r.at(500);
        r.at(0);
        r.at(1500);
        expect(r.tones).toEqual([2]);
    });

    // #519: ALERT OFF forgets the progress, so switching it on again is like a new SEL: no deviation tones for a
    // deviation flown while it was off, and the next approach to SEL gets its tones again
    it('gives no deviation tones when ALERT is switched on again away from SEL (#519)', () => {
        const r = rig({sel: 5000});
        r.at(4000);
        r.at(5000);
        r.userSettings.getSetting('altAlertEnabled').set(false);
        r.at(8000);
        r.userSettings.getSetting('altAlertEnabled').set(true);
        r.at(8000);
        expect(r.tones).toEqual([3, 2]);
        r.at(6000);
        r.at(5000);
        expect(r.tones).toEqual([3, 2, 3, 2]);
    });

    // #519: switched on again inside the 1000 ft window, the alert starts armed: three tones at once, as for a new SEL
    it('gives three tones when ALERT is switched on again within 1000 ft of SEL (#519)', () => {
        const r = rig({sel: 5000});
        r.at(4000);
        r.at(5000);
        r.userSettings.getSetting('altAlertEnabled').set(false);
        r.at(4500);
        r.userSettings.getSetting('altAlertEnabled').set(true);
        r.at(4500);
        expect(r.tones).toEqual([3, 2, 3]);
    });

    // #519: switched on again at SEL, the "reached" tones come again, as for a new SEL at the present altitude
    it('gives two tones when ALERT is switched on again at SEL (#519)', () => {
        const r = rig({sel: 5000});
        r.at(4000);
        r.at(5000);
        r.userSettings.getSetting('altAlertEnabled').set(false);
        r.at(5000);
        r.userSettings.getSetting('altAlertEnabled').set(true);
        r.at(5000);
        expect(r.tones).toEqual([3, 2, 2]);
    });

    it('starts over after ALERT OFF also without an altitude input (#519)', () => {
        const r = rig({sel: 5000});
        r.at(4000);
        r.at(5000);
        r.userSettings.getSetting('altAlertEnabled').set(false);
        r.at(null);
        r.userSettings.getSetting('altAlertEnabled').set(true);
        r.at(8000);
        expect(r.tones).toEqual([3, 2]);
    });

    // #519: a lost altitude input keeps the progress, deliberately unlike the fix the issue suggests: a deviation during
    // the loss is what the alert is for, and returning at SEL must not repeat "reached"
    it('gives the deviation tones when the input returns off SEL after a loss (#519)', () => {
        const r = rig({sel: 5000, warn: 300});
        r.at(4000);
        r.at(5000);
        r.at(null);
        r.at(null);
        r.at(5500);
        expect(r.tones).toEqual([3, 2, 4]);
    });

    it('stays silent when the input returns at SEL after a loss (#519)', () => {
        const r = rig({sel: 5000});
        r.at(4000);
        r.at(5000);
        r.at(null);
        r.at(5000);
        expect(r.tones).toEqual([3, 2]);
    });
});
