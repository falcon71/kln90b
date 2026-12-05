import {vi} from 'vitest';
import {AntennaAttitude, SatelliteSignals} from '../../src/gps/GpsSignal';

/**
 * A noise rise on every satellite, put into the signals' tick and refresh in place of the receiver's own (#465). For tests of
 * what a loss of signal shows, whatever its cause; the rise was #460's jamming ramp, which #465 replaced by ground
 * transmitters. Call it before the boot: the forced acquisition refreshes the signals. vi.restoreAllMocks removes it
 * @param db The rise in dB at the n-th tick of the signals, counted from 1 over every instance; 0 before the first
 */
export function forceNoiseRise(db: (ticks: number) => number): void {
    const tick = SatelliteSignals.prototype.tick;
    const refresh = SatelliteSignals.prototype.refresh;
    let ticks = 0;
    vi.spyOn(SatelliteSignals.prototype, 'tick').mockImplementation(function (this: SatelliteSignals, t: number, attitude: Readonly<AntennaAttitude>) {
        ticks++;
        tick.call(this, t, attitude, db(ticks));
    });
    vi.spyOn(SatelliteSignals.prototype, 'refresh').mockImplementation(function (this: SatelliteSignals, attitude: Readonly<AntennaAttitude>) {
        refresh.call(this, attitude, db(ticks));
    });
}
