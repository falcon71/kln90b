import {afterEach, describe, expect, it, vi} from 'vitest';
import {GPS} from '@klncore/gps/Gps';
import {HOME, poweredUnit, startedUnit} from '../harness/pages';
import {SelfTestPage} from '../../src/pages/startup/SelfTestPage';

/** What a test changed in the globals, undone when it ends */
const restores: (() => void)[] = [];

afterEach(() => {
    vi.restoreAllMocks();
    restores.splice(0).forEach(restore => restore());
});

/** The receiver as the real unit has it: on the default, Fast, every power-on is a hot start from the true state */
const REAL = {fastGps: false};

/** How long the ephemeris of a late answer takes, in ms */
const LATE_MS = 5000;

/**
 * Makes the XHR fake answer the ephemeris request LATE_MS late, as a slow sim may. Every other file answers as before.
 * Undone when the test ends
 */
function answerEphemerisLate(): void {
    const g = globalThis as any;
    const Original = g.XMLHttpRequest;
    g.XMLHttpRequest = class LateXMLHttpRequest extends Original {
        private lateUrl = '';

        open(method: string, url: string): void {
            this.lateUrl = url;
            super.open(method, url);
        }

        send(): void {
            if (this.lateUrl.endsWith('Assets/gps_ephemeris.json')) {
                setTimeout(() => super.send(), LATE_MS);
            } else {
                super.send();
            }
        }
    };
    restores.push(() => g.XMLHttpRequest = Original);
}

/** Advances by calculation ticks until the receiver has a fix; the seconds it took, or null within the cap */
async function secondsToFix(unit: Awaited<ReturnType<typeof startedUnit>>['unit'], gps: GPS, capSeconds: number): Promise<number | null> {
    for (let s = 1; s <= capSeconds; s++) {
        await unit.advance(1000);
        if (gps.isValid()) {
            return s;
        }
    }
    return null;
}

describe('the receiver of the KLN 89B', () => {
    it('has its fix in a unit started with the engine running, before any calculation tick', async () => {
        const tick = vi.spyOn(GPS.prototype, 'tick');
        const {unit, props} = await poweredUnit(REAL);
        expect(tick).not.toHaveBeenCalled();
        expect(props.gps.isValid()).toBe(true);
        expect(props.gps.coords.lat).toBeCloseTo(HOME.lat, 6);
        expect(props.gps.coords.lon).toBeCloseTo(HOME.lon, 6);
        expect(unit.errors).toEqual([]);
    });

    it('takes the fix of an engine-running start once a late ephemeris has come, and throws nothing meanwhile', async () => {
        answerEphemerisLate();
        const {unit, props} = await poweredUnit(REAL);
        expect(props.gps.isValid()).toBe(false);
        await unit.advance(LATE_MS - 1000);
        expect(props.gps.isValid()).toBe(false);
        await unit.advance(1000);
        expect(props.gps.isValid()).toBe(true);
        expect(unit.errors).toEqual([]);
    });

    it('searches while the start-up pages show and has a fix within 300 s, the Self Test page still up', async () => {
        const {unit, props} = await startedUnit(REAL);
        expect(props.gps.isValid()).toBe(false);
        expect(await secondsToFix(unit, props.gps, 300)).not.toBeNull();
        expect(unit.core.pageManager.getMainPage()!.getOverlayPage()).toBeInstanceOf(SelfTestPage);
        expect(unit.errors).toEqual([]);
    });

    it('runs its clock on while the unit is off: 600 s off, the clock is 600 s later', async () => {
        const {unit, props} = await poweredUnit(REAL);
        const before = props.clock.now().getTimestamp();
        unit.panel.power();
        await unit.advance(600000);
        unit.panel.power();
        expect(props.clock.now().getTimestamp()).toBe(before + 600000);
    });

    it('stores its clock at a power-on with the time off counted: the stored offset is the clock minus the sim time', async () => {
        const {unit, props} = await poweredUnit(REAL);
        unit.panel.power();
        await unit.advance(600000);
        unit.panel.power();
        // The receiver carries its clock over the time off in its own handler of the power event, and its reset saves
        // the clock after it. The fake sim's E:ABSOLUTE TIME is the fake clock's Date.now()
        const stored = unit.storage()['KLN89.TEST.profile_1.clockOffset'] as number;
        expect(Math.abs(stored - (props.clock.now().getTimestamp() - Date.now()))).toBeLessThan(1000);
    });

    it('has a fix again after a power-off during its acquisition and a power-on', async () => {
        const {unit, props} = await startedUnit(REAL);
        await unit.advance(10000);
        expect(props.gps.isValid()).toBe(false);
        unit.panel.power();
        await unit.advance(5000);
        unit.panel.power();
        expect(await secondsToFix(unit, props.gps, 300)).not.toBeNull();
        expect(unit.errors).toEqual([]);
    });

    it('has a fix after a power-off before a late ephemeris came and a power-on by the knob', async () => {
        answerEphemerisLate();
        const {unit, props} = await poweredUnit(REAL);
        unit.panel.power();
        await unit.advance(LATE_MS + 1000);
        unit.panel.power();
        expect(props.gps.isValid()).toBe(false);
        expect(await secondsToFix(unit, props.gps, 300)).not.toBeNull();
        expect(unit.errors).toEqual([]);
    });
});
