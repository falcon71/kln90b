import {describe, expect, it} from 'vitest';
import {airport} from '@klncore/testing/navdata/builders';
import {World} from '@klncore/testing/flight/World';
import {courseDeg, pointFrom} from '@klncore/testing/flight/geo';
import {ManualPilot, TURBINE_DUKE} from '@klncore/testing/flight/pilots';
import {Flight} from '../harness/flight/Flight';
import {savedFlightplan} from '../harness/flightplan';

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
    it('GPS WP CROSS TRK moves evenly at 240 kt and 45 degrees, and the join has no step either', async () => {
        const flight = await Flight.start({
            world: new World().add(KAAA, KBBB), storage: savedFlightplan(0, [KAAA, KBBB]),
            aircraft: {...START, altitudeFt: 5000, groundspeedKt: GS, trackTrue: COURSE - 45}, aircraftOptions: TURBINE_DUKE.aircraftOptions,
            pilot: new ManualPilot(),
        });
        await flight.fly(4); // The filter follows
        /** The steps between the values written since the mark, NM */
        const steps = (mark: number) => {
            const values = flight.sim.writes.slice(mark).filter(w => w.name === 'GPS WP CROSS TRK').map(w => w.value as number / 1852);
            return values.slice(1).map((v, i) => Math.abs(v - values[i]));
        };

        let mark = flight.sim.writes.length;
        await flight.fly(25);
        const straight = steps(mark);
        expect(straight.length).toBeGreaterThan(375);
        expect(Math.max(...straight)).toBeLessThan(0.1 * SECOND);
        expect(Math.min(...straight)).toBeGreaterThan(0.03 * SECOND);

        flight.pilot = TURBINE_DUKE.pilot();
        mark = flight.sim.writes.length;
        await flight.fly(120);
        expect(Math.max(...steps(mark))).toBeLessThan(0.1 * SECOND);
        expect(Math.abs(flight.nav.xtkNm!)).toBeLessThan(0.05);
    }, 60_000);
});
