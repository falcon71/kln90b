import {describe, expect, it} from 'vitest';
import {BoundaryType} from '@microsoft/msfs-sdk';
import {airspace} from '@klncore/testing/navdata/airspaces';
import {World} from '@klncore/testing/flight/World';
import {LatLon, pointFrom} from '@klncore/testing/flight/geo';
import {Flight} from '../harness/flight/Flight';

/*
 * An aircraft at 120 kt flies into a restricted area (KLN 89 3-69, 3-70, B-1; design of session 17, sections 6 and 8): the
 * core's airspace alert posts `Airspace Alert` when the track of the next 10 minutes meets the area (or the area is within
 * 2 NM), and `Inside SUA` once the aircraft is inside it, both only inside the area's limits stretched by SET 7's buffer
 * (500 ft by default). The area spans 3000 to 8000 ft MSL: 5000 ft is inside the limits, 9000 ft is above 8500 ft.
 */

const START: LatLon = {lat: 47, lon: 8};
/** 120 kt is 2 NM a minute; the area lies from 30 to 34 NM north of the start, which the aircraft crosses in 2 minutes */
const NEAR_NM = 30;
const FAR_NM = 34;
const HALF_WIDTH_DEG = 0.02;
const NM_PER_S = 120 / 3600;
/** The alert searches every 10 s once its circle has grown (#583) */
const SEARCH_S = 10;

/** The area from nearNm to farNm north of the start, 0.04 degrees wide, its west edge eastOffsetDeg east of the track */
function box(nearNm = NEAR_NM, farNm = FAR_NM, eastOffsetDeg = -HALF_WIDTH_DEG): ReturnType<typeof airspace> {
    const near = pointFrom(START, 0, nearNm);
    const far = pointFrom(START, 0, farNm);
    const west = START.lon + eastOffsetDeg;
    const east = west + 2 * HALF_WIDTH_DEG;
    return airspace('RESTRICTED R-1', BoundaryType.Restricted, [
        [near.lat, west], [near.lat, east], [far.lat, east], [far.lat, west],
    ], {minFt: 3000, maxFt: 8000});
}

/** The lines of the airspace messages the handler lists, each message's lines joined by `/` */
function suaMessages(flight: Flight): string[] {
    return flight.props.messageHandler.getMessages().map(m => m.message.join('/'))
        .filter(t => t.startsWith('Airspace Alert') || t.startsWith('Inside SUA'));
}

const ALERT = 'Airspace Alert/RESTRICTED R-1   REST/ 3000ft to  8000ft';
const INSIDE = 'Inside SUA/RESTRICTED R-1   REST/ 3000ft to  8000ft';

/** Flies the leg at the altitude for the seconds, one at a time, and notes the second of every change of the airspace messages */
async function fly(altitudeFt: number, area = box(), seconds = FAR_NM / NM_PER_S): Promise<{ t: number, texts: string[] }[]> {
    const flight = await Flight.start({
        world: new World().addAirspace(area),
        aircraft: {lat: START.lat, lon: START.lon, altitudeFt, groundspeedKt: 120, trackTrue: 0},
    });
    const changes: { t: number, texts: string[] }[] = [];
    let last = '';
    for (let s = 0; s < seconds; s++) {
        await flight.fly(1);
        const texts = suaMessages(flight);
        if (texts.join('|') !== last) {
            last = texts.join('|');
            changes.push({t: Math.round(flight.t), texts});
        }
    }
    return changes;
}

/** A short leg: the area 5 to 9 NM ahead, entered at 150 s */
const SHORT_AREA = () => box(5, 9);
const SHORT_LEG_S = 180;

describe('a flight into a restricted area (3-69, 3-70)', () => {
    it('at 5000 ft lists Airspace Alert 10 minutes before the boundary and Inside SUA after it', async () => {
        const changes = await fly(5000);
        // The boundary is 900 s away (30 NM at 2 NM a minute). The alert comes when the 10 minutes' track meets the area, at
        // 300 s, on the first search after it; Inside SUA comes at the crossing or on the next search. What lies between
        // (a tick with neither) is not asserted
        const listed = changes.filter(c => c.texts.length > 0);
        expect(listed.map(c => c.texts)).toEqual([[ALERT], [INSIDE]]);
        const [alert, inside] = listed.map(c => c.t);
        expect(alert).toBeGreaterThanOrEqual(300);
        expect(alert).toBeLessThanOrEqual(300 + SEARCH_S + 2);
        expect(inside).toBeGreaterThanOrEqual(900);
        expect(inside).toBeLessThanOrEqual(900 + SEARCH_S + 2);
        expect(changes.every(c => c.texts.length <= 1)).toBe(true);
    });

    it('at 9000 ft, above the area and its buffer, lists neither message', async () => {
        expect(await fly(9000)).toEqual([]);
    });

    it('at 8400 ft, within the buffer of 500 ft above the ceiling, lists both messages', async () => {
        const listed = (await fly(8400, SHORT_AREA(), SHORT_LEG_S)).filter(c => c.texts.length > 0);
        expect(listed.map(c => c.texts)).toEqual([[ALERT], [INSIDE]]);
    });

    it('at 8600 ft, beyond the buffer, lists neither message', async () => {
        expect(await fly(8600, SHORT_AREA(), SHORT_LEG_S)).toEqual([]);
    });

    it('passing 1 NM beside the area on a track that never meets it lists Airspace Alert and never Inside SUA (the 2 NM rule)', async () => {
        // The west edge lies 1 NM east of the track (1 NM is 0.0244 degrees of longitude at 47 degrees north)
        const changes = await fly(5000, box(5, 15, 0.0244), 8 * 60);
        const lists = changes.map(c => c.texts);
        expect(lists).toContainEqual([ALERT]);
        expect(lists.some(texts => texts.includes(INSIDE))).toBe(false);
    });
});
