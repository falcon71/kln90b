import {afterEach, describe, expect, it, vi} from 'vitest';
import {airport, vor} from '@klncore/testing/navdata/builders';
import {spyOnSearches} from '@klncore/testing/navdata/searchSpy';
import {World} from '@klncore/testing/flight/World';
import {ManualPilot} from '@klncore/testing/flight/pilots';
import {DEFAULT_START} from '@klncore/testing/sim/clock';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {PowerEvent} from '@klncore/PowerEvent';
import {Flight} from '../harness/flight/Flight';
import {poweredUnit} from '../harness/pages';
import {savedFlightplan} from '../harness/flightplan';

/*
 * #708: the sim freezes on a nearest search with a position that is no number (seen in the sim, 2026-12-30). The whole unit over a time in
 * which the sim gives nothing usable for its position and time, with a power cycle in it: that is where the unit took NaN for its own position.
 */

const KAAA = airport('KAAA', 47, 8);
const ABC = vor('ABC', 47.5, 8.9);
const LOST = ['PLANE LATITUDE', 'PLANE LONGITUDE', 'E:ABSOLUTE TIME', 'VELOCITY WORLD X', 'VELOCITY WORLD Z', 'GROUND VELOCITY'];

afterEach(() => {
    vi.restoreAllMocks();
});

describe.each([[undefined], [null], [NaN]])('the sim gives %s for its position (#708)', value => {
    it.each([false, true])('no search with it reaches the sim, and the unit recovers (simulated receiver %s)', async simulatedGps => {
        const searches = spyOnSearches();
        const flight = await Flight.start({
            world: new World({magvar: 0}).add(KAAA, ABC), storage: {...savedFlightplan(0, [KAAA, ABC]), fastGpsAcquisition: true}, simulatedGps,
            aircraft: {lat: 47.01, lon: 8.03, altitudeFt: 5000, groundspeedKt: 150, trackTrue: 50}, pilot: new ManualPilot(),
        });
        const gps = flight.props.gps;
        const get = flight.sim.get.bind(flight.sim);
        const lost = vi.spyOn(flight.sim, 'get').mockImplementation((name, unit) => LOST.includes(name.toUpperCase()) ? value : get(name, unit));

        for (const isPowered of [false, true]) {
            flight.props.bus.getPublisher<PowerEvent>().pub('powerEvent', {isPowered, timeSincePowerChange: 60_000});
            await vi.advanceTimersByTimeAsync(3000);
        }
        const before = searches.count;
        await vi.advanceTimersByTimeAsync(35_000);

        expect(searches.count).toBeGreaterThan(before); // They go on, from the last good position
        expect(searches.invalid).toEqual([]);
        expect(gps.coords.lat).toBeCloseTo(47.01, 1);

        lost.mockRestore();
        const mark = flight.sim.writes.length;
        await vi.advanceTimersByTimeAsync(120_000);

        expect(searches.invalid).toEqual([]);
        expect(gps.isValid()).toBe(true);
        expect(gps.coords.lat).toBeCloseTo(flight.aircraft.lat, 2);
        expect(flight.sim.writes.slice(mark).filter(w => w.name.startsWith('GPS') && typeof w.value === 'number' && !Number.isFinite(w.value)).map(w => w.name)).toEqual([]);
    });
});

// The SDK's receiver reads the position in its constructor, where a missing one threw and the unit did not come up
describe.each([[undefined], [null], [NaN]])('the sim gives %s for its position while the unit starts (#708)', value => {
    it('the unit comes up and finds its fix once the values are back', async () => {
        const searches = spyOnSearches();
        const sim = coreSimEnv().sim;
        const get = sim.get.bind(sim);
        const back = DEFAULT_START.getTime() + 8000; //8 s after the boot on the fake clock
        let lost = 0;
        vi.spyOn(sim, 'get').mockImplementation((name, unit) => {
            if (Date.now() < back && LOST.includes(name.toUpperCase())) {
                lost++;
                return value;
            }
            return get(name, unit);
        });

        //Not a Flight, which wants its fix at once: without the sim's values there must be none
        const {props} = await poweredUnit({facilities: [KAAA, ABC], storage: savedFlightplan(0, [KAAA, ABC]), position: {lat: 47.01, lon: 8.03}});
        const gps = props.gps;
        expect(Date.now()).toBeLessThan(back);
        expect(gps.isValid()).toBe(false);
        await vi.advanceTimersByTimeAsync(10_000);

        expect(lost).toBeGreaterThan(10);
        expect(Date.now()).toBeGreaterThan(back);
        expect(gps.isValid()).toBe(true);
        expect(gps.coords.lat).toBeCloseTo(47.01, 4);
        expect(Math.abs(gps.timeZulu.getTimestamp() - Date.now())).toBeLessThan(2000);
        expect(searches.invalid).toEqual([]);
    });
});
