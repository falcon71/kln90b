import {describe, expect, it} from 'vitest';
import {intersection} from '@klncore/testing/navdata/builders';
import {World} from '@klncore/testing/flight/World';
import {angleBetween, courseDeg, pointFrom} from '@klncore/testing/flight/geo';
import {Flight} from '../harness/flight/Flight';
import {savedFlightplan} from '../harness/flightplan';
import {decodeDeviation} from '../harness/render/deviation';
import {DEFAULT_LVARS} from '../../src/LVars';

/*
 * TO/FROM in an anticipated turn (4-9, #705): from its start the DTK is the next leg's, while the waypoint of the turn is still the active one.
 * The KLN 89 trainer stays on TO, on NAV 1 and on the output (2026-12-30 and 2027-01-01, docs/kln89-trainer-record.md).
 */

const A = {lat: 47, lon: 8};
const B = pointFrom(A, 90, 20);
const C = pointFrom(B, 180, 20);
const START = pointFrom(A, 90, 15);

describe('TO/FROM in an anticipated turn of 90 degrees (#705)', () => {
    it('the output and the triangle on NAV 1 stay on TO through the turn and on the next leg', async () => {
        const legs = [intersection('TFA', A.lat, A.lon), intersection('TFB', B.lat, B.lon), intersection('TFC', C.lat, C.lon)];
        const flight = await Flight.start({
            world: new World().add(...legs), storage: savedFlightplan(0, legs),
            aircraft: {lat: START.lat, lon: START.lon, altitudeFt: 3000, groundspeedKt: 160, trackTrue: courseDeg(START, B)},
        });
        await flight.flyUntil(() => flight.nav.activeIdent === 'TFB', {timeout: 5, description: 'TFB active'});
        await flight.fly(1);
        let largest = 0;
        flight.monitor('TO', f => {
            if (f.nav.activeIdent === 'TFB') {
                largest = Math.max(largest, angleBetween(courseDeg(f.aircraft, B), f.props.memory.nav.desiredTrack!));
            }
            const output = f.sim.lastWrite(DEFAULT_LVARS.HSI_TF_FLAGS)?.value;
            const triangle = decodeDeviation(Array.from(f.screen.text()[1].substring(7)).slice(3, 14).join('')).triangle;
            return output === 1 && triangle === 'to' || `output ${output}, triangle ${triangle}, ${f.nav.activeIdent} active`;
        });
        await flight.flyUntil(() => flight.nav.activeIdent === 'TFC', {timeout: 150, description: 'TFC active'});
        await flight.fly(30);
        expect(largest).toBeGreaterThan(90); // Precondition: in the turn the bearing to TFB was more than 90 degrees off the DTK
        expect(flight.unit.errors).toEqual([]);
    });
});
