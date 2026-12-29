import {describe, expect, it} from 'vitest';
import {Flight, nmBefore} from '../../harness/flight/Flight';
import {World} from '@klncore/testing/flight/World';
import {standardRoute} from '../../harness/fixtures';
import {airport} from '@klncore/testing/navdata/builders';
import {savedFlightplan} from '../../harness/storage';
import {angleBetween, courseDeg, finalCourseDeg, pointBefore, pointFrom} from '@klncore/testing/flight/geo';
import {turnStackLength} from '../../harness/readers';

/** What the WPT light did around a sequencing: at the first calculation after it, and whether the turn was still flown */
interface AtSequencing { light: number; turnStackLength: number }

const atKbbbSequencing: AtSequencing[] = [];

/**
 * KAAA, ABC, KBBB, KCCC: a 34° left turn at ABC, where the next waypoint KBBB has a following leg, and a 44° right turn
 * at KBBB, where the next waypoint KCCC is the last one. The first test flies both turns and judges the one at ABC; the
 * second judges what was recorded at KBBB, so a broken flight cannot be taken for the bug.
 */
describe('waypoint alert through an anticipated turn', () => {
    // 4-8: the light goes steady when the turn begins; 4-9: turn anticipation ends once the transition to the next leg is
    // made. The light stays on until the end of the turn, past the sequencing at the midpoint of the turn (the Tu-154 video,
    // https://youtu.be/S1lt2W95bLA, t=2245). Before the turn it flashes (#437, SensorsOut.test.ts), and a sample once a
    // second can fall on its dark phase, so the monitor judges the light only while the turn is flown.
    it('stays on past the sequencing at ABC until the turn ends, then goes off on the next leg (4-8, 4-9)', async () => {
        const {kaaa, abc, kbbb} = standardRoute();
        const c = pointFrom(kbbb, 60, 20);
        const kccc = airport('KCCC', c.lat, c.lon);
        const world = new World({magvar: 0}).add(kaaa, abc, kbbb, kccc);
        const leg1 = finalCourseDeg(kaaa, abc);
        const leg2 = courseDeg(abc, kbbb);
        const start = pointBefore(kaaa, abc, 3);
        const flight = await Flight.start({
            world, storage: savedFlightplan(0, [kaaa, abc, kbbb, kccc]),
            aircraft: {lat: start.lat, lon: start.lon, altitudeFt: 3000, groundspeedKt: 120, trackTrue: leg1},
        });
        await flight.flyUntilActive('ABC', {timeout: 30});
        const light = () => flight.sim.get('L:KLN90B_WptLight', 'bool');

        // From the start of the turn the light never goes off until the turn has ended
        flight.monitor('WPT light steady through the turn at ABC', f => {
            if (f.nav.activeIdent === 'KCCC') return true;
            return turnStackLength(flight.unit) === 0 || light() === 1
                || `light off at ${f.t.toFixed(0)} s, ${f.nav.activeIdent} active, turn stack ${turnStackLength(flight.unit)}`;
        });

        await flight.flyUntilActive('KBBB', {timeout: 150});
        // One calculation tick after the sequencing at the midpoint of the turn: the turn is still being flown and the
        // light is on (the sequencing tick itself still computed the alert for ABC)
        await flight.fly(1);
        expect(turnStackLength(flight.unit)).toBeGreaterThan(0);
        expect(light()).toBe(1);

        await flight.flyUntil(() => turnStackLength(flight.unit) === 0, {timeout: 30, description: 'end of the turn onto KBBB'});
        await flight.fly(1); // the light is written by the calculation tick after the turn ended
        expect(light()).toBe(0);
        // The turn ended on the next leg: the aircraft tracks it, once the roll steering has taken the rest of the bank off. That begins a third of the
        // bank in seconds before the end of the turn (#702)
        await flight.fly(8);
        expect(angleBetween(flight.sim.get('GPS GROUND TRUE TRACK', 'degrees'), leg2)).toBeLessThan(3);
        expect(Math.abs(flight.nav.xtkNm!)).toBeLessThan(0.1);

        // The turn at KBBB onto the last leg, recorded for the test below
        await flight.jump(nmBefore('KBBB', 3));
        await flight.flyUntil(() => flight.nav.activeIdent === 'KCCC', {timeout: 150, description: 'KCCC active'});
        await flight.fly(1);
        atKbbbSequencing.push({light: light(), turnStackLength: turnStackLength(flight.unit)});
        expect(atKbbbSequencing[0].turnStackLength).toBeGreaterThan(0); // the turn is still being flown

        // 4-9: with the turn ended the alert is over, KCCC is 20 NM away
        await flight.flyUntil(() => turnStackLength(flight.unit) === 0, {timeout: 30, description: 'end of the turn onto KCCC'});
        await flight.fly(1);
        expect(light()).toBe(0);
    });

    // The same rule at a turn onto the last leg: KCCC has no following leg, so NavCalculator takes the branch without
    // turn anticipation, which once set the alert from the 36 s ETE alone and ignored the turn still being flown
    // This judge reads what the test above recorded, so it means something only when that test ran and passed first (run
    // alone it fails)
    it('stays on past the sequencing at KBBB while the turn onto the last leg is flown (#156)', () => {
        expect(atKbbbSequencing).toHaveLength(1);
        expect(atKbbbSequencing[0].turnStackLength).toBeGreaterThan(0);
        expect(atKbbbSequencing[0].light).toBe(1);
    });
});
