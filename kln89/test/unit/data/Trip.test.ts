import {describe, expect, it} from 'vitest';
import {EventBus, Facility, ICAO, IcaoValue, LatLonInterface, UserFacilityUtils, UserSettingManager} from '@microsoft/msfs-sdk';
import {fakeNav} from '@klncore/testing/nav/fakeNav';
import {intersection} from '@klncore/testing/navdata/builders';
import {Flightplan, KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {MSA} from '@klncore/services/MSA';
import {fuelRequired, Trip, tripEteSeconds} from '../../../src/data/Trip';
import {formatFuel, formatTripEte} from '../../../src/data/CalFormat';
import {CalMemory} from '../../../src/data/VolatileMemory';
import {KLN89BUserSettings, KLN89BUserSettingsTypes} from '../../../src/settings/KLN89BUserSettings';
import {KLN89B_FLIGHTPLAN_SIZES} from '../../../src/data/flightplan/KLN89BFlightplanSizes';
import {fromTo} from '../../harness/geo';

/*
 * The trip of CAL 1 and CAL 2 (4-21 to 4-25; design of session 15, sections 8.1 and 8.2) over a test grid: 1000 ft
 * everywhere but the sectors named, so that each ESA is the value of the one sector that decides it.
 *
 * ALPHA (sector 0/0, 1000 ft) to BRAVO (0/2, 3000 ft) crosses 0/1 (2000 ft); BRAVO to CHRLY (0/4, 4500 ft) crosses 0/3
 * (5000 ft). XRAY lies north, off every plan.
 */

function testGrid(sectors: Record<string, number>): number[][] {
    const grid: number[][] = [];
    for (let lat = -56; lat < 75; lat++) {
        const row: number[] = [];
        for (let lon = -180; lon <= 180; lon++) {
            row.push(sectors[`${lat}/${lon}`] ?? 1000);
        }
        grid.push(row);
    }
    return grid;
}

const SECTORS: Record<string, number> = {'0/1': 2000, '0/2': 3000, '0/3': 5000, '0/4': 4500, '1/0': 4000};

const ALPHA = intersection('ALPHA', 0.5, 0.5);
const BRAVO = intersection('BRAVO', 0.5, 2.5);
const CHRLY = intersection('CHRLY', 0.5, 4.5);
const XRAY = intersection('XRAY', 1.5, 0.5);

/** The variation east at ALPHA, and another one everywhere else: the bearing takes the From point's */
const ALPHA_EAST = 10;
const ELSEWHERE_EAST = -20;

/** The injected distance: twice the great circle, so that a test sees the trip measure with it and with nothing else */
function doubled(a: LatLonInterface, b: LatLonInterface): number {
    return 2 * fromTo(a, b).nm;
}

interface Rig {
    trip: Trip;
    settings: UserSettingManager<KLN89BUserSettingsTypes>;
    memory: CalMemory;
    fix: { valid: boolean, coords: { lat: number, lon: number } };
    plans: Flightplan[];
    users: Map<string, Facility>;
    grid: MSA;
}

function rig(fpl0: Flightplan | null = null): Rig {
    const bus = new EventBus();
    const settings: UserSettingManager<KLN89BUserSettingsTypes> = new KLN89BUserSettings(bus);
    const memory: CalMemory = {
        tripFrom: null, tripTo: null, alarmMinute: null, alarmArmed: false, elapsedMinutes: 0, lastClockMinute: null,
        cal8Wpt: null, cal8Entered: false, cal8Date: null, cal8Zone: null,
    };
    const fix = {valid: true, coords: {lat: 0.5, lon: 0.5}};
    const gps = {get coords() { return fix.coords; }, isValid: () => fix.valid};
    const magvar = {getMagvarForCoordinates: (c: LatLonInterface) => c.lat === ALPHA.lat && c.lon === ALPHA.lon ? ALPHA_EAST : ELSEWHERE_EAST};
    const grid = new MSA();
    (grid as unknown as { msaTable: number[][] }).msaTable = testGrid(SECTORS);
    const plans: Flightplan[] = [];
    for (let idx = 0; idx <= 25; idx++) {
        plans.push(idx === 0 && fpl0 !== null ? fpl0 : new Flightplan(idx, [], bus, KLN89B_FLIGHTPLAN_SIZES));
    }
    const users = new Map<string, Facility>();
    const repository = {get: (icao: IcaoValue) => users.get(ICAO.valueToStringV2(icao))};
    const trip = new Trip(settings, memory, gps, magvar as never, grid, plans, doubled, repository);
    trip.onMsaLoaded();
    return {trip, settings, memory, fix, plans, users, grid};
}

function load(plan: Flightplan, wpts: Facility[]): void {
    plan.loadLegs(wpts.map(wpt => ({wpt, type: KLNLegType.USER})));
}

function userWaypoint(ident: string, lat: number, lon: number): Facility {
    return UserFacilityUtils.createFromLatLon(ICAO.value('U', 'XX', '', ident), lat, lon, false);
}

/** The true bearing ALPHA to BRAVO by the textbook formula, shown by ALPHA's variation */
const ALPHA_BRAVO_MAG = fromTo(ALPHA, BRAVO).bearing - ALPHA_EAST;

describe('the trip arithmetic (4-22, 4-24; the KLN 89 trainer, 2026-12-09, sections 1.1 and 3)', () => {
    it('gives the ETE of a distance at a groundspeed, to the minute as the page formats it', () => {
        expect(formatTripEte(tripEteSeconds(140.259, 21))).toBe('6:41');
        expect(formatTripEte(tripEteSeconds(140.259, 22))).toBe('6:23');
        expect(tripEteSeconds(140.259, 0)).toBeNull();
        expect(tripEteSeconds(null, 21)).toBeNull();
        expect(formatTripEte(tripEteSeconds(0, 1))).toBe('0:00');
    });

    it('gives the fuel from the ETE in exact hours, to the unit as the page formats it', () => {
        expect(formatFuel(fuelRequired(140.259, 20, 999, 0))).toBe('7006');
        expect(formatFuel(fuelRequired(140.259, 21, 999, 0))).toBe('6672');
        expect(formatFuel(fuelRequired(140.259, 1, 1, 0))).toBe(' 140');
        expect(formatFuel(fuelRequired(140.259, 1, 1, 1))).toBe(' 141');
        expect(formatFuel(fuelRequired(140.259, 1, 1, 999))).toBe('1139');
        expect(formatFuel(fuelRequired(140.259, 1, 0, 0))).toBe('   0');
        expect(fuelRequired(140.259, 0, 999, 7)).toBeNull();
        expect(fuelRequired(null, 21, 999, 7)).toBeNull();
    });
});

describe('Trip, Wpt mode (4-22; design of session 15, section 8.2)', () => {
    it('gives the magnetic bearing by the From point\'s variation, the injected distance and the ESA between two waypoints', () => {
        const r = rig();
        r.trip.setWaypoint('from', ALPHA);
        r.trip.setWaypoint('to', BRAVO);
        const values = r.trip.values();
        expect(values.from).toBe('ALPHA');
        expect(values.to).toBe('BRAVO');
        expect(values.bearingMag).toBeCloseTo(ALPHA_BRAVO_MAG, 6);
        expect(values.distanceNm).toBeCloseTo(doubled(ALPHA, BRAVO), 6);
        expect(values.esa).toBe(3000);
    });

    it('gives no bearing, the distance 0 and no ESA for two equal points', () => {
        const r = rig();
        r.trip.setWaypoint('from', BRAVO);
        r.trip.setWaypoint('to', BRAVO);
        expect(r.trip.values()).toEqual({from: 'BRAVO', to: 'BRAVO', bearingMag: null, distanceNm: 0, esa: null});
        r.trip.togglePresentPosition('from');
        r.trip.togglePresentPosition('to');
        expect(r.trip.values()).toEqual({from: 'P.Pos', to: 'P.Pos', bearingMag: null, distanceNm: 0, esa: null});
    });

    it('shows an empty field as underscores and gives nothing', () => {
        const r = rig();
        r.trip.setWaypoint('to', BRAVO);
        expect(r.trip.values()).toEqual({from: '_____', to: 'BRAVO', bearingMag: null, distanceNm: null, esa: null});
    });

    it('measures from the present position while it has a fix, and gives nothing without one; a pair of waypoints computes without a fix', () => {
        const r = rig();
        r.trip.setWaypoint('from', ALPHA);
        r.trip.togglePresentPosition('from');
        r.trip.setWaypoint('to', CHRLY);
        r.fix.coords = {lat: 0.5, lon: 2.5};
        r.trip.compute();
        // From BRAVO's position: the variation is not ALPHA's, and the ESA crosses 0/3
        expect(r.trip.values().bearingMag).toBeCloseTo(fromTo(BRAVO, CHRLY).bearing - ELSEWHERE_EAST, 6);
        expect(r.trip.values().distanceNm).toBeCloseTo(doubled(BRAVO, CHRLY), 6);
        expect(r.trip.values().esa).toBe(5000);
        r.fix.valid = false;
        r.trip.compute();
        expect(r.trip.values()).toEqual({from: 'P.Pos', to: 'CHRLY', bearingMag: null, distanceNm: null, esa: null});
        // CLR on P.Pos brings ALPHA back, which computes without a fix
        r.trip.togglePresentPosition('from');
        expect(r.trip.values().from).toBe('ALPHA');
        expect(r.trip.values().distanceNm).toBeCloseTo(doubled(ALPHA, CHRLY), 6);
        expect(r.trip.values().esa).toBe(5000);
    });

    it('keeps the waypoint behind the present position in its setting', () => {
        const r = rig();
        r.trip.setWaypoint('to', BRAVO);
        r.trip.togglePresentPosition('to');
        expect(r.settings.getSetting('calTripTo').get()).toBe(ICAO.valueToStringV2(BRAVO.icaoStruct));
        expect(r.settings.getSetting('calTripToPPos').get()).toBe(true);
        expect(r.trip.waypoint('to')).toBe(BRAVO);
        r.trip.setWaypoint('to', CHRLY);
        expect(r.settings.getSetting('calTripToPPos').get()).toBe(false);
        expect(r.settings.getSetting('calTripTo').get()).toBe(ICAO.valueToStringV2(CHRLY.icaoStruct));
    });

    it('empties a field whose user waypoint was deleted, also behind the present position, and follows one that moved', () => {
        const r = rig();
        const usr = userWaypoint('USR1', 0.5, 2.5);
        r.users.set(ICAO.valueToStringV2(usr.icaoStruct), usr);
        r.trip.setWaypoint('from', ALPHA);
        r.trip.setWaypoint('to', usr);
        expect(r.trip.values().esa).toBe(3000);
        // Moved as USR 1 moves it: the repository holds another object at the new position
        const moved = userWaypoint('USR1', 0.5, 4.5);
        r.users.set(ICAO.valueToStringV2(usr.icaoStruct), moved);
        expect(r.trip.values().distanceNm).toBeCloseTo(doubled(ALPHA, CHRLY), 6);
        expect(r.trip.values().esa).toBe(5000);
        r.trip.togglePresentPosition('to');
        r.users.clear();
        expect(r.trip.values().to).toBe('P.Pos');
        expect(r.trip.waypoint('to')).toBeNull();
        expect(r.settings.getSetting('calTripTo').get()).toBe('');
        r.trip.togglePresentPosition('to');
        expect(r.trip.values()).toEqual({from: 'ALPHA', to: '_____', bearingMag: null, distanceNm: null, esa: null});
    });

    it('gives no ESA until the grid has loaded', () => {
        const bus = new EventBus();
        const memory = {tripFrom: null, tripTo: null} as unknown as CalMemory;
        // A grid without its table throws on every lookup: the trip must not ask it
        const trip = new Trip(new KLN89BUserSettings(bus) as never, memory, {coords: {lat: 0, lon: 0}, isValid: () => true},
            {getMagvarForCoordinates: () => 0} as never, new MSA(), [], doubled, {get: () => undefined});
        trip.setWaypoint('from', ALPHA);
        trip.setWaypoint('to', BRAVO);
        expect(trip.values().esa).toBeNull();
        expect(trip.values().distanceNm).toBeCloseTo(doubled(ALPHA, BRAVO), 6);
    });
});

describe('Trip, Fpl mode (4-23; the KLN 89 trainer, 2026-12-09, section 1.3)', () => {
    it('sums the legs of a plan of three waypoints and takes its ESA, with its first and last ident', () => {
        const r = rig();
        load(r.plans[3], [ALPHA, BRAVO, CHRLY]);
        r.trip.toggleMode();
        r.trip.stepPlan(1);
        r.trip.stepPlan(1);
        r.trip.stepPlan(1);
        expect(r.settings.getSetting('calTripPlan').get()).toBe(3);
        const values = r.trip.values();
        expect(values.from).toBe('ALPHA');
        expect(values.to).toBe('CHRLY');
        expect(values.bearingMag).toBeNull();
        expect(values.distanceNm).toBeCloseTo(doubled(ALPHA, BRAVO) + doubled(BRAVO, CHRLY), 6);
        expect(values.esa).toBe(5000);
    });

    it('measures a plan with the same waypoint twice in a row', () => {
        const r = rig();
        load(r.plans[2], [ALPHA, ALPHA, BRAVO]);
        r.settings.getSetting('calTripFpl').set(true);
        r.settings.getSetting('calTripPlan').set(2);
        r.trip.compute();
        expect(r.trip.values().distanceNm).toBeCloseTo(doubled(ALPHA, BRAVO), 6);
        expect(r.trip.values().esa).toBe(3000);
    });

    it('computes a plan without a fix', () => {
        const r = rig();
        r.fix.valid = false;
        load(r.plans[2], [ALPHA, BRAVO]);
        r.settings.getSetting('calTripFpl').set(true);
        r.settings.getSetting('calTripPlan').set(2);
        r.trip.compute();
        expect(r.trip.values().esa).toBe(3000);
    });

    it('gives nothing for a plan of one waypoint or none, and dashes the missing idents', () => {
        const r = rig();
        load(r.plans[4], [BRAVO]);
        r.settings.getSetting('calTripFpl').set(true);
        r.settings.getSetting('calTripPlan').set(4);
        r.trip.compute();
        expect(r.trip.values()).toEqual({from: 'BRAVO', to: '-----', bearingMag: null, distanceNm: null, esa: null});
        r.trip.stepPlan(1);
        expect(r.trip.values()).toEqual({from: '-----', to: '-----', bearingMag: null, distanceNm: null, esa: null});
    });

    it('wraps the plan number 25 to 0 and 0 to 25', () => {
        const r = rig();
        r.trip.stepPlan(-1);
        expect(r.settings.getSetting('calTripPlan').get()).toBe(25);
        r.trip.stepPlan(1);
        expect(r.settings.getSetting('calTripPlan').get()).toBe(0);
    });

    it('takes FPL 0 whole from its first waypoint during a Direct To, to a waypoint of the plan and off it', () => {
        const nav = fakeNav({lat: 0.5, lon: 1.5, groundspeed: 0, trackTrue: 90});
        const fpl0 = nav.state.activeWaypoint.fpl0;
        const r = rig(fpl0);
        [ALPHA, BRAVO, CHRLY].forEach((wpt, idx) => fpl0.insertLeg(idx, {wpt, type: KLNLegType.USER}));
        nav.state.activeWaypoint.activateFpl0();
        r.trip.toggleMode();
        const whole = doubled(ALPHA, BRAVO) + doubled(BRAVO, CHRLY);
        const here = UserFacilityUtils.createFromLatLon(ICAO.value('U', 'XX', '', 'd'), 0.5, 1.5, true);
        nav.state.activeWaypoint.directToFlightplanIndex(here, 2);
        r.trip.compute();
        expect(r.trip.values().distanceNm).toBeCloseTo(whole, 6);
        expect(r.trip.values().from).toBe('ALPHA');
        nav.state.activeWaypoint.directTo(here, XRAY);
        r.trip.compute();
        expect(r.trip.values().distanceNm).toBeCloseTo(whole, 6);
        expect(r.trip.values().to).toBe('CHRLY');
    });
});

describe('Trip, when it computes (design of session 15, section 8.2)', () => {
    /** Counts the grid's leg lookups, one per computation of a pair */
    function counted(r: Rig): { count: number } {
        const counter = {count: 0};
        const original = r.grid.getMSAFromTo.bind(r.grid);
        r.grid.getMSAFromTo = (a, b) => {
            counter.count++;
            return original(a, b);
        };
        return counter;
    }

    it('follows the present position in the calculation ticks while a page asks, two ticks after the last look', () => {
        const r = rig();
        r.trip.togglePresentPosition('from');
        r.trip.setWaypoint('to', CHRLY);
        const counter = counted(r);
        r.trip.values();
        r.fix.coords = {lat: 0.5, lon: 2.5};
        r.trip.tick();
        expect(r.trip.values().distanceNm).toBeCloseTo(doubled(BRAVO, CHRLY), 6);
        expect(r.trip.values().esa).toBe(5000);
        r.trip.tick();
        r.trip.tick();
        const before = counter.count;
        r.trip.tick();
        r.trip.tick();
        expect(counter.count).toBe(before);
    });

    it('computes at once at the first look after the ticks stopped computing', () => {
        const r = rig();
        r.trip.togglePresentPosition('from');
        r.trip.setWaypoint('to', CHRLY);
        r.trip.tick();
        r.trip.tick();
        r.trip.tick();
        r.fix.coords = {lat: 0.5, lon: 2.5};
        expect(r.trip.values().distanceNm).toBeCloseTo(doubled(BRAVO, CHRLY), 6);
    });
});

describe('Trip.restore (design of session 15, section 14)', () => {
    /** A loader over the facilities given; any other ICAO does not resolve */
    function loader(facilities: Facility[], gate: Promise<void> = Promise.resolve()) {
        return {
            getFacility: async (_type: unknown, icao: IcaoValue) => {
                await gate;
                const found = facilities.find(f => ICAO.valueEquals(f.icaoStruct, icao));
                if (found === undefined) {
                    throw new Error('not found');
                }
                return found;
            },
        };
    }

    it('loads the saved waypoints, keeps P.Pos over them, and empties one that does not resolve', async () => {
        const r = rig();
        r.settings.getSetting('calTripFrom').set(ICAO.valueToStringV2(ALPHA.icaoStruct));
        r.settings.getSetting('calTripFromPPos').set(true);
        r.settings.getSetting('calTripTo').set(ICAO.valueToStringV2(XRAY.icaoStruct));
        await r.trip.restore(loader([ALPHA]) as never);
        expect(r.memory.tripFrom).toBe(ALPHA);
        expect(r.memory.tripTo).toBeNull();
        expect(r.settings.getSetting('calTripTo').get()).toBe('');
        expect(r.trip.values().from).toBe('P.Pos');
        expect(r.trip.values().to).toBe('_____');
    });

    it('leaves a waypoint the pilot entered during the load of a saved one that resolves', async () => {
        const r = rig();
        r.settings.getSetting('calTripFrom').set(ICAO.valueToStringV2(ALPHA.icaoStruct));
        let release: () => void = () => undefined;
        const gate = new Promise<void>(resolve => release = resolve);
        const restoring = r.trip.restore(loader([ALPHA], gate) as never);
        r.trip.setWaypoint('from', BRAVO);
        release();
        await restoring;
        expect(r.memory.tripFrom).toBe(BRAVO);
        expect(r.settings.getSetting('calTripFrom').get()).toBe(ICAO.valueToStringV2(BRAVO.icaoStruct));
    });

    it('takes no answer of an earlier restore, also into an empty field', async () => {
        const r = rig();
        r.settings.getSetting('calTripFrom').set(ICAO.valueToStringV2(ALPHA.icaoStruct));
        // The same waypoint as two loads answer it: the earlier one's object is not the later one's
        const earlier = {...ALPHA};
        let releaseEarlier: () => void = () => undefined;
        let releaseLater: () => void = () => undefined;
        const first = r.trip.restore(loader([earlier], new Promise<void>(resolve => releaseEarlier = resolve)) as never);
        // A power-on resets the memory and restores again
        r.memory.tripFrom = null;
        const second = r.trip.restore(loader([ALPHA], new Promise<void>(resolve => releaseLater = resolve)) as never);
        releaseEarlier();
        await first;
        expect(r.memory.tripFrom).toBeNull();
        releaseLater();
        await second;
        expect(r.memory.tripFrom).toBe(ALPHA);
    });
});
