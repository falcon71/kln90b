import {describe, expect, it, vi} from 'vitest';
import {EventBus, GeoPoint} from '@microsoft/msfs-sdk';
import {ActiveWaypoint} from '../../../../src/data/flightplan/ActiveWaypoint';
import {Flightplan, FlightplanSizes} from '../../../../src/data/flightplan/Flightplan';
import {moveArcEntry} from '../../../../src/data/flightplan/ArcEntryMove';
import {NavGps} from '../../../../src/data/navdata/NavSensors';
import {airport} from '../../../../testing/navdata/builders';
import {pointFrom} from '../../../../testing/navdata/geometry';
import {ARC_STATION, arcRoute} from '../../../../testing/navdata/arcRoute';

const SIZES: FlightplanSizes = {enRouteLegs: 30, fpl0Legs: 45};

// KLN 90B 6-17, 6-18, KLN 89 5-24, 5-25: MOVE ? on a DME arc entry. The arc of the fixture runs 10 NM around STN from
// the 270 radial to the 000 radial, so the entry is the leg after KAAA (index 1)
describe('moveArcEntry', () => {
    const ENTRY = 1;

    function setup(track: number | null, position: GeoPoint) {
        const kaaa = pointFrom(ARC_STATION, 270, 40);
        const {legs} = arcRoute([airport('KAAA', kaaa.lat, kaaa.lon)]);
        const fpl = new Flightplan(0, legs, new EventBus(), SIZES);
        const onArcEntryMoved = vi.fn();
        const activeWpt = {onArcEntryMoved} as unknown as ActiveWaypoint;
        const gps = {coords: position, getTrackTrueRespectingGroundspeed: () => track} as unknown as NavGps;
        return {fpl, activeWpt, gps, onArcEntryMoved};
    }

    /** An aircraft 30 NM out on the 315 radial of STN, which flies toward the VOR (inbound) or away from it */
    function onRadial315(inbound: boolean) {
        const position = pointFrom(ARC_STATION, 315, 30);
        const toStation = new GeoPoint(position.lat, position.lon).bearingTo(ARC_STATION);
        return {position: new GeoPoint(position.lat, position.lon), track: inbound ? toStation : (toStation + 180) % 360};
    }

    it('moves the entry to the intercept of the track and tells the active waypoint', () => {
        const {position, track} = onRadial315(true);
        const {fpl, activeWpt, gps, onArcEntryMoved} = setup(track, position);

        expect(moveArcEntry(fpl, ENTRY, activeWpt, gps)).toBe('moved');

        // Inbound on the 315 radial, the track meets the 10 NM circle on that radial (the circle is not read here)
        const expected = pointFrom(ARC_STATION, 315, 10);
        const entry = fpl.getLegs()[ENTRY].arcData!.entryFacility;
        expect(entry.lat).toBeCloseTo(expected.lat, 3);
        expect(entry.lon).toBeCloseTo(expected.lon, 3);
        expect(fpl.getLegs()[ENTRY].wpt).toBe(entry);
        expect(onArcEntryMoved).toHaveBeenCalledTimes(1);
        expect(onArcEntryMoved).toHaveBeenCalledWith(ENTRY);
    });

    it('answers noIntercept and changes nothing for a track that misses the arc', () => {
        const {position, track} = onRadial315(false);
        const {fpl, activeWpt, gps, onArcEntryMoved} = setup(track, position);
        const leg = fpl.getLegs()[ENTRY];
        const entry = leg.arcData!.entryFacility;

        expect(moveArcEntry(fpl, ENTRY, activeWpt, gps)).toBe('noIntercept');

        expect(fpl.getLegs()[ENTRY]).toBe(leg);
        expect(leg.arcData!.entryFacility).toBe(entry);
        expect(leg.wpt).toBe(entry);
        expect(onArcEntryMoved).not.toHaveBeenCalled();
    });

    it('answers noIntercept without a track', () => {
        const {position} = onRadial315(true);
        const {fpl, activeWpt, gps, onArcEntryMoved} = setup(null, position);
        const entry = fpl.getLegs()[ENTRY].arcData!.entryFacility;

        expect(moveArcEntry(fpl, ENTRY, activeWpt, gps)).toBe('noIntercept');

        expect(fpl.getLegs()[ENTRY].arcData!.entryFacility).toBe(entry);
        expect(onArcEntryMoved).not.toHaveBeenCalled();
    });

    it('answers gone for an index without an arc entry', () => {
        const {position, track} = onRadial315(true);
        const {fpl, activeWpt, gps, onArcEntryMoved} = setup(track, position);

        expect(moveArcEntry(fpl, 0, activeWpt, gps)).toBe('gone'); // KAAA, a plain leg
        expect(moveArcEntry(fpl, 9, activeWpt, gps)).toBe('gone'); // past the end
        expect(onArcEntryMoved).not.toHaveBeenCalled();
    });
});
