import {describe, expect, it} from 'vitest';
import {airport} from '@klncore/testing/navdata/builders';
import {World} from '@klncore/testing/flight/World';
import {courseDeg, pointFrom} from '@klncore/testing/flight/geo';
import {coupledAutopilot, ManualPilot} from '@klncore/testing/flight/pilots';
import {DEFAULT_LVARS} from '../../../src/LVars';
import {Flight} from '../../harness/flight/Flight';
import {savedFlightplan} from '../../harness/storage';

/*
 * The deviation output while the unit crosses to a leg (#643; docs/superpowers/specs/2026-12-29-643-fast-xtk-and-cdi-scale-design.md, section 4;
 * the KLN 89 trainer, 2026-12-29): the unit measures the cross track once a second and carries it forward ten times a second in between, so
 * GPS WP CROSS TRK moves evenly. Before that it took one step a second, which its filter of 0.24 s only rounds off: at 16 Hz the largest of its
 * steps was 0.23 of a second's movement and the smallest next to nothing. Evenly spread a step is 0.062 of it.
 */

const GS = 240;
const KAAA = airport('KAAA', 47, 8);
const KBBB = airport('KBBB', pointFrom(KAAA, 90, 60).lat, pointFrom(KAAA, 90, 60).lon);
/** On the leg 15 NM past KAAA, and 3 NM right of it there */
const ON_LEG = pointFrom(KAAA, 90, 15);
const COURSE = courseDeg(ON_LEG, KBBB);
const START = pointFrom(ON_LEG, COURSE + 90, 3);
/** The cross track in a second at 45 degrees to the leg, NM */
const SECOND = GS / 3600 * Math.SQRT1_2;

describe('the cross track carried forward in an intercept (#643)', () => {
    it('GPS WP CROSS TRK and L:KLN90B_XTK move evenly at 240 kt and 45 degrees, and the join has no step either', async () => {
        const flight = await Flight.start({
            world: new World().add(KAAA, KBBB), storage: savedFlightplan(0, [KAAA, KBBB]),
            aircraft: {...START, altitudeFt: 5000, groundspeedKt: GS, trackTrue: COURSE - 45}, pilot: new ManualPilot(),
        });
        await flight.fly(4); // The filter follows
        /** The values written since the mark, NM */
        const since = (mark: number, name: string, nm: number) => flight.sim.writes.slice(mark).filter(w => w.name === name.toUpperCase()).map(w => w.value as number / nm);
        const steps = (values: number[]) => values.slice(1).map((v, i) => Math.abs(v - values[i]));

        let mark = flight.sim.writes.length;
        await flight.fly(20);
        const straight = steps(since(mark, 'GPS WP CROSS TRK', 1852));
        expect(straight.length).toBeGreaterThan(300);
        expect(Math.max(...straight)).toBeLessThan(0.1 * SECOND);
        expect(Math.min(...straight)).toBeGreaterThan(0.03 * SECOND);

        // The digital output, right of the leg all the time: positive is fly left
        for (let second = 0; second < 5; second++) {
            mark = flight.sim.writes.length;
            await flight.fly(1);
            const values = since(mark, 'L:KLN90B_XTK', 1);
            expect(new Set(values).size).toBeGreaterThanOrEqual(8);
            expect(Math.min(...values)).toBeGreaterThan(0.5);
            expect(Math.max(...steps(values))).toBeLessThan(0.2 * SECOND);
        }

        flight.pilot = coupledAutopilot(DEFAULT_LVARS.ROLL_COMMAND);
        mark = flight.sim.writes.length;
        await flight.fly(120);
        expect(Math.max(...steps(since(mark, 'GPS WP CROSS TRK', 1852)))).toBeLessThan(0.1 * SECOND);
        expect(Math.abs(flight.nav.xtkNm!)).toBeLessThan(0.05);
    }, 60_000);
});
