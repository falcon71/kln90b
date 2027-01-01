import {describe, expect, it} from 'vitest';
import {Flight} from '../../harness/flight/Flight';
import {World} from '@klncore/testing/flight/World';
import {ManualPilot} from '@klncore/testing/flight/pilots';
import {standardRoute} from '../../harness/fixtures';
import {savedFlightplan} from '../../harness/storage';
import {airport, vor} from '@klncore/testing/navdata/builders';
import {angleBetween, courseDeg, distanceNm, finalCourseDeg, pointBefore, pointFrom} from '@klncore/testing/flight/geo';

const LVAR_TO_FROM = 'L:KLN90B_HSI_TF_FLAGS';

describe('HSI TO/FROM flag across the waypoint in OBS mode (a0678fa, #29)', () => {
    // Public contract: the LVar is documented in LVars.ts (CLAUDE.md, "LVars") with the values 0 (flagged), 1 (TO) and
    // 2 (FROM). The geometry is the pilot's: in OBS the TO/FROM indication follows the selected course through the
    // waypoint (5-34, the NAV 1 triangle 3-31), so it flips when the aircraft passes the waypoint abeam.
    it('is 1 before ABC and 2 after it, on the OBS course through ABC (a0678fa)', async () => {
        const {kaaa, abc, kbbb} = standardRoute();
        const world = new World({magvar: 0}).add(kaaa, abc, kbbb);
        const leg1 = finalCourseDeg(kaaa, abc);
        const start = pointBefore(kaaa, abc, 1.5);
        const flight = await Flight.start({
            world, storage: savedFlightplan(0, [kaaa, abc, kbbb]), pilot: new ManualPilot(),
            aircraft: {lat: start.lat, lon: start.lon, altitudeFt: 3000, groundspeedKt: 120, trackTrue: leg1},
        });
        flight.sim.set('Nav OBS:1', 'degrees', leg1); // The external OBS course; unset it reads 0
        await flight.flyUntilActive('ABC', {timeout: 30});
        await flight.panel.obsMode();
        await flight.fly(2);
        expect(flight.nav.mode).toBe('ENR-OBS');
        expect(flight.sim.get(LVAR_TO_FROM, 'enum')).toBe(1);

        // The LVar is written once per calculation tick, so the samples within 0.05 NM of ABC (one tick at 120 kt is
        // 0.033 NM) may still show the other side
        const seen = new Set<number>();
        flight.monitor('TO/FROM flag follows the course through ABC', f => {
            if (distanceNm(f.aircraft, abc) < 0.05) return true;
            const flag = f.sim.get(LVAR_TO_FROM, 'enum');
            seen.add(flag);
            const diff = angleBetween(courseDeg(f.aircraft, abc), leg1);
            const expected = diff <= 90 ? 1 : 2;
            return flag === expected || `flag ${flag}, expected ${expected} (bearing to ABC ${courseDeg(f.aircraft, abc).toFixed(1)}, course ${leg1.toFixed(1)})`;
        });
        await flight.fly(60);

        // 1.5 NM at 120 kt takes 45 s, so both sides were flown, and OBS never sequences (5-35)
        expect(seen).toEqual(new Set([1, 2]));
        expect(flight.nav.activeIdent).toBe('ABC');
        expect(flight.nav.mode).toBe('ENR-OBS');
        expect(distanceNm(flight.aircraft, abc)).toBeGreaterThan(0.3);
    });
});

describe('HSI TO/FROM flag in an anticipated turn (#705)', () => {
    // 4-8: from the start of the turn the DTK is the next leg's, while the waypoint of the turn is still the active one. The KLN 89 trainer
    // stays on TO (2026-12-30, docs/kln89-trainer-record.md); the KLN 90B has no evidence of its own
    it('is 1 through a turn of 90 degrees and on the next leg', async () => {
        const a = airport('KAAA', 47, 8);
        const b = vor('ABC', pointFrom(a, 90, 20).lat, pointFrom(a, 90, 20).lon);
        const c = airport('KBBB', pointFrom(b, 180, 20).lat, pointFrom(b, 180, 20).lon);
        const start = pointBefore(a, b, 5);
        const flight = await Flight.start({
            world: new World({magvar: 0}).add(a, b, c), storage: savedFlightplan(0, [a, b, c]),
            aircraft: {lat: start.lat, lon: start.lon, altitudeFt: 3000, groundspeedKt: 160, trackTrue: finalCourseDeg(a, b)},
        });
        await flight.flyUntilActive('ABC', {timeout: 30});
        await flight.fly(1);
        let largest = 0;
        flight.monitor('TO', f => {
            if (f.nav.activeIdent === 'ABC') {
                largest = Math.max(largest, angleBetween(courseDeg(f.aircraft, b), f.nav.dtkTrue!));
            }
            const flag = f.sim.get(LVAR_TO_FROM, 'enum');
            return flag === 1 || `flag ${flag}, ${f.nav.activeIdent} active, the DTK ${f.nav.dtkTrue}`;
        });
        await flight.flyUntilActive('KBBB', {timeout: 150});
        await flight.fly(30);
        expect(largest).toBeGreaterThan(90); // Precondition: in the turn the bearing to ABC was more than 90 degrees off the DTK
    });
});
