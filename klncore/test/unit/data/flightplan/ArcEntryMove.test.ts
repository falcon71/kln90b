import {describe, expect, it, vi} from 'vitest';
import {EventBus, GeoPoint} from '@microsoft/msfs-sdk';
import {ActiveWaypoint} from '../../../../src/data/flightplan/ActiveWaypoint';
import {Flightplan, FlightplanSizes, KLNFixType} from '../../../../src/data/flightplan/Flightplan';
import {canMoveArcEntry, moveArcEntry} from '../../../../src/data/flightplan/ArcEntryMove';
import {NavGps} from '../../../../src/data/navdata/NavSensors';
import {airport} from '../../../../testing/navdata/builders';
import {pointFrom} from '../../../../testing/navdata/geometry';
import {ARC_STATION, arcRoute} from '../../../../testing/navdata/arcRoute';

const SIZES: FlightplanSizes = {enRouteLegs: 30, fpl0Legs: 45};

// KLN 90B 6-17, 6-18, KLN 89 5-24, 5-25: MOVE ? on a DME arc entry. The arc of the fixture runs 10 NM around STN from
// the 270 radial to the 000 radial, so the entry is the leg after KAAA (index 1)
describe('moveArcEntry', () => {
    const ENTRY = 1;

    function setup(track: number | null, position: GeoPoint, o: { groundspeed?: number, movable?: boolean } = {}) {
        const kaaa = pointFrom(ARC_STATION, 270, 40);
        const {legs} = arcRoute([airport('KAAA', kaaa.lat, kaaa.lon)]);
        legs[ENTRY].arcData!.movable = o.movable ?? true;
        const fpl = new Flightplan(0, legs, new EventBus(), SIZES);
        const onArcEntryMoved = vi.fn();
        const activeWpt = {onArcEntryMoved} as unknown as ActiveWaypoint;
        const gps = {coords: position, groundspeed: o.groundspeed ?? 120, getTrackTrueRespectingGroundspeed: () => track} as unknown as NavGps & { groundspeed: number };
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

    // #603: a published start fix that stays can be a hold or a fly-over fix. The intercept is neither: the unit must not ask
    // for OBS there (KLN 90B B-2), and it anticipates the turn onto the arc (KLN 90B 6-18). The (i) of the IAF stays
    it('drops the OBS reminder and the fly-over of the published start fix, and keeps its fix type', () => {
        const {position, track} = onRadial315(true);
        const {fpl, activeWpt, gps} = setup(track, position);
        fpl.getLegs()[ENTRY] = {...fpl.getLegs()[ENTRY], askObs: true, flyOver: true, fixType: KLNFixType.IAF};
        const before = fpl.getLegs()[ENTRY];
        gps.groundspeed = 30;
        expect(moveArcEntry(fpl, ENTRY, activeWpt, gps)).toBe('noIntercept');
        expect([before.askObs, before.flyOver, before.fixType]).toEqual([true, true, KLNFixType.IAF]);

        gps.groundspeed = 120;
        expect(moveArcEntry(fpl, ENTRY, activeWpt, gps)).toBe('moved');

        const leg = fpl.getLegs()[ENTRY];
        expect(leg).toBe(before); // in place: the active waypoint holds the leg
        expect([leg.askObs, leg.flyOver, leg.fixType]).toEqual([false, false, KLNFixType.IAF]);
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

    // The KLN 89 trainer, 2026-12-15 (#603): the entry moves above 30 kt only, and ENT tests the speed again
    it.each<[number, 'moved' | 'noIntercept']>([[30, 'noIntercept'], [31, 'moved']])('at %d kt answers %s', (groundspeed, result) => {
        const {position, track} = onRadial315(true);
        const {fpl, activeWpt, gps, onArcEntryMoved} = setup(track, position, {groundspeed});
        const entry = fpl.getLegs()[ENTRY].arcData!.entryFacility;

        expect(moveArcEntry(fpl, ENTRY, activeWpt, gps)).toBe(result);

        expect(fpl.getLegs()[ENTRY].wpt === entry).toBe(result === 'noIntercept');
        expect(fpl.getLegs()[ENTRY].arcData!.entryFacility === entry).toBe(result === 'noIntercept');
        expect(onArcEntryMoved).toHaveBeenCalledTimes(result === 'moved' ? 1 : 0);
    });

    // #603: the same for a start that another waypoint of the procedure precedes, at any speed
    it.each([120, 30])('answers gone for an entry that is not movable and changes nothing, %d kt', groundspeed => {
        const {position, track} = onRadial315(true);
        const {fpl, activeWpt, gps, onArcEntryMoved} = setup(track, position, {movable: false, groundspeed});
        const entry = fpl.getLegs()[ENTRY].arcData!.entryFacility;

        expect(moveArcEntry(fpl, ENTRY, activeWpt, gps)).toBe('gone');

        expect(fpl.getLegs()[ENTRY].wpt).toBe(entry);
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

// The KLN 89 trainer, 2026-12-15 (#603): MOVE? at 31 kt, no intercept at 30 kt (one limit for both directions, a call)
describe('canMoveArcEntry', () => {
    it.each<[number, number | null, boolean]>([
        [30, 90, false], [30.1, 90, true], [31, 90, true], [31, 0, true], [31, null, false], [0, null, false],
    ])('at %d kt with the track %s: %s', (groundspeed, track, expected) => {
        expect(canMoveArcEntry({groundspeed, getTrackTrueRespectingGroundspeed: () => track} as unknown as NavGps)).toBe(expected);
    });
});
