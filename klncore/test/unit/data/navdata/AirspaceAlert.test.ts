import {describe, expect, it, onTestFinished, vi} from 'vitest';
import {BitFlags, BoundaryFacility, BoundaryType, DefaultLodBoundaryCache, FacilityClient, FacilitySearchType, GeoPoint, LodBoundary, UnitType, UserSettingManager} from '@microsoft/msfs-sdk';
import {CoreUserSettingsTypes} from '../../../../src/settings/CoreUserSettings';
import {AirspaceAlert, AirspaceAlertMessage, AirspaceAlertTexts, alertSearchCircle, InsideAirspaceMessage, JUMP_NM, STEP_PERIOD_MS, stepSearchCircle} from '../../../../src/data/navdata/AirspaceAlert';
import {AreaCompletion, AreaUser, STEP_RADIUS_NM} from '../../../../src/data/navdata/AreaCompletion';
import {CdiScale} from '../../../../src/data/navdata/CdiScale';
import {NavMode, NavState} from '../../../../src/data/NavState';
import {GPS} from '../../../../src/gps/Gps';
import {Airdata} from '../../../../src/inputs/Airdata';
import {MessageHandler} from '../../../../src/data/MessageHandler';
import {groupAirspaceAreas, groupAreasWithBoundaries} from '../../../../src/data/navdata/AirspaceAreas';
import {BoundaryUtils} from '../../../../src/data/navdata/BoundaryUtils';
import {airspace, distanceToBoxNm} from '../../../../testing/navdata/airspaces';
import {highestCeilingFt, SUA_SEARCH_FILTER, SUA_SECTOR_KEY} from '../../../../src/data/navdata/SuaRules';
import {MemoryFacilityClient} from '../../../../testing/navdata/MemoryFacilityClient';
import {distanceNm, pointFrom} from '../../../../testing/navdata/geometry';
import {startFakeClock} from '../../../../testing/sim/clock';

const TEXTS: AirspaceAlertTexts = {
    alert: () => ['AIRSPACE ALERT:'],
    inside: () => ['INSIDE SPC USE AIRSPACE'],
};

/** The alert with the search for the rest of its areas (#699) over the same client, started and ticked as a unit does */
function alertWith(settings: UserSettingManager<CoreUserSettingsTypes>, gps: GPS, airdata: Airdata, navState: NavState, handler: MessageHandler,
                   client: FacilityClient, texts: AirspaceAlertTexts) {
    const completion = new AreaCompletion(client);
    const alert = new AirspaceAlert(settings, gps, airdata, navState, handler, client, completion, texts);
    return {
        alert, completion,
        /** The alert opens its session first, then the completion */
        async init(): Promise<void> {
            await alert.init();
            await completion.init();
        },
        /** One calculation tick of both, the alert first; the promise of the one that started a search */
        tick(): Promise<void> | undefined {
            const circle = alert.tick();
            const step = completion.tick();
            return circle ?? step;
        },
    };
}

// KLN 90B 3-40: the alert looks 10 minutes ahead and 2 NM around; the search covers that circle and the way flown until the next one (#570)
describe("the alert's search circle (KLN 90B 3-40, #570)", () => {
    it('is the aircraft and 5 NM at rest', () => {
        const out = new GeoPoint(0, 0);

        const radiusNm = alertSearchCircle(47, 8, 90, 0, out);

        expect(radiusNm).toBe(5);
        expect(UnitType.GA_RADIAN.convertTo(out.distance(new GeoPoint(47, 8)), UnitType.NMILE)).toBeLessThan(1e-3);
    });

    it('is centered halfway along the next 10 minutes, with half of it, 2 NM and 10 s of flight as its radius', () => {
        const out = new GeoPoint(0, 0);

        const radiusNm = alertSearchCircle(47, 8, 90, 150, out);

        expect(radiusNm).toBeCloseTo(12.5 + 2 + 150 * 10 / 3600, 6);
        const east = new GeoPoint(47, 8).offset(90, UnitType.NMILE.convertTo(12.5, UnitType.GA_RADIAN));
        expect(UnitType.GA_RADIAN.convertTo(out.distance(east), UnitType.NMILE)).toBeLessThan(1e-3);
    });
});

// The messages answer from flags that the alert computes in its own tick, which runs before the message handler's
describe('the alert\'s messages answer from flags (KLN 90B 3-40, #412, #523)', () => {
    const square: [number, number][] = [[47.1, 7.9], [47.1, 8.1], [46.9, 8.1], [46.9, 7.9]];
    const INSIDE = {lat: 47.0, lon: 8.0};
    const OUTSIDE = {lat: 48.0, lon: 8.0};

    function setup() {
        const area = groupAirspaceAreas([new LodBoundary(airspace('R-TEST', BoundaryType.Restricted, square))])[0];
        const pos = {...OUTSIDE};
        let coordsReads = 0;
        const gps = {
            isValid: () => true,
            get coords() {
                coordsReads++;
                return pos;
            },
        };
        let enabled = true;
        const settings = {getSetting: (name: string) => ({get: () => name === 'airspaceAlertEnabled' ? enabled : 500})} as unknown as UserSettingManager<CoreUserSettingsTypes>;
        const navState = {navmode: NavMode.ENR_LEG, airspaceWarned: new Map(), airspaceEntered: new Map()} as unknown as NavState;
        const handler = new MessageHandler();
        const alert = alertWith(settings, gps as unknown as GPS, {} as Airdata, navState, handler, {} as FacilityClient, TEXTS);
        return {
            area, pos, alert, handler, navState,
            setEnabled: (value: boolean) => enabled = value,
            reads: () => coordsReads,
        };
    }

    it('ends an alert message in the tick the aircraft is laterally inside', () => {
        const t = setup();
        const message = new AirspaceAlertMessage(['AIRSPACE ALERT:'], t.area, t.area.key);
        t.navState.airspaceWarned.set(t.area.key, message);
        t.handler.addMessage(message);

        t.alert.tick();
        expect(message.isConditionValid()).toBe(true);

        Object.assign(t.pos, INSIDE);
        t.alert.tick();
        expect(message.isConditionValid()).toBe(false);

        Object.assign(t.pos, OUTSIDE);
        t.alert.tick();
        expect(message.isConditionValid()).toBe(false);
    });

    it('ends an inside message in the tick the aircraft is laterally outside', () => {
        const t = setup();
        Object.assign(t.pos, INSIDE);
        const message = new InsideAirspaceMessage(['INSIDE SPC USE AIRSPACE'], t.area, t.area.key);
        t.navState.airspaceEntered.set(t.area.key, message);

        t.alert.tick();
        expect(message.isConditionValid()).toBe(true);

        Object.assign(t.pos, OUTSIDE);
        t.alert.tick();
        expect(message.isConditionValid()).toBe(false);

        Object.assign(t.pos, INSIDE);
        t.alert.tick();
        expect(message.isConditionValid()).toBe(false);
    });

    it('ends the open messages in the tick the alert is switched off', () => {
        const t = setup();
        const warned = new AirspaceAlertMessage(['AIRSPACE ALERT:'], t.area, 'a');
        const entered = new InsideAirspaceMessage(['INSIDE SPC USE AIRSPACE'], t.area, 'b');
        t.navState.airspaceWarned.set('a', warned);
        t.navState.airspaceEntered.set('b', entered);

        t.setEnabled(false);
        t.alert.tick();

        expect(warned.isConditionValid()).toBe(false);
        expect(entered.isConditionValid()).toBe(false);
        expect(t.navState.airspaceWarned.size).toBe(0);
        expect(t.navState.airspaceEntered.size).toBe(0);
    });

    it('ends the open messages in an approach mode (3-41)', () => {
        const t = setup();
        const warned = new AirspaceAlertMessage(['AIRSPACE ALERT:'], t.area, 'a');
        t.navState.airspaceWarned.set('a', warned);

        (t.navState as { navmode: NavMode }).navmode = NavMode.APR_LEG;
        t.alert.tick();

        expect(warned.isConditionValid()).toBe(false);
    });

    it('isConditionValid does not read the position', () => {
        const t = setup();
        const warned = new AirspaceAlertMessage(['AIRSPACE ALERT:'], t.area, 'a');
        const entered = new InsideAirspaceMessage(['INSIDE SPC USE AIRSPACE'], t.area, 'b');
        Object.assign(t.pos, INSIDE);
        const before = t.reads();

        expect(warned.isConditionValid()).toBe(true);
        expect(entered.isConditionValid()).toBe(true);

        expect(t.reads()).toBe(before);
    });

    it('keeps the message array writable', () => {
        const t = setup();
        const message = new AirspaceAlertMessage(['A'], t.area, 'a');

        message.message = ['B'];

        expect(message.message).toEqual(['B']);
    });
});

describe("the alert's state in NavState (#412)", () => {
    /** A NavState with only the fields the alert and the power-on reset need */
    function bareNavState(): NavState {
        const navState = Object.create(NavState.prototype) as NavState;
        Object.assign(navState, {
            navmode: NavMode.ENR_LEG,
            activeWaypoint: {clearTurnStack: () => undefined},
            cdiScale: new CdiScale(),
            airspaceWarned: new Map(),
            airspaceEntered: new Map(),
        });
        return navState;
    }

    it("is cleared by NavState.resetForPowerOn, which ends the messages", () => {
        const area = groupAirspaceAreas([new LodBoundary(airspace('R-TEST', BoundaryType.Restricted, [[47.1, 7.9], [47.1, 8.1], [46.9, 8.1], [46.9, 7.9]]))])[0];
        const navState = bareNavState();
        const warned = new AirspaceAlertMessage(['A'], area, 'a');
        const entered = new InsideAirspaceMessage(['B'], area, 'b');
        navState.airspaceWarned.set('a', warned);
        navState.airspaceEntered.set('b', entered);

        navState.resetForPowerOn();

        expect(navState.airspaceWarned.size).toBe(0);
        expect(navState.airspaceEntered.size).toBe(0);
        expect(warned.isConditionValid()).toBe(false);
        expect(entered.isConditionValid()).toBe(false);
    });

    // A search's answer that comes after the power-off (the handler cleared, the ticks stopped) still posts. The
    // message answers from its flag only, so the power-on must end it: the maps it is cleared from are the alert's only
    // way to it, and the aircraft is far from the area afterwards
    it("ends a message posted while the unit was off at the power-on (#412)", async () => {
        const SEARCH_DELAY_MS = 1500;
        startFakeClock(); //The boundaries are built in a queue on requestAnimationFrame
        const moa = airspace('MOA-TEST', BoundaryType.MOA, [[47.1, 7.9], [47.1, 8.1], [46.9, 8.1], [46.9, 7.9]]);
        const gps = {isValid: () => true, coords: new GeoPoint(47.0, 8.0), trackTrue: 0, groundspeed: 0};
        const settings = {getSetting: (name: string) => ({get: () => name === 'airspaceAlertEnabled' ? true : 500})} as unknown as UserSettingManager<CoreUserSettingsTypes>;
        const navState = bareNavState();
        const handler = new MessageHandler();
        const client = new MemoryFacilityClient([], [moa], SEARCH_DELAY_MS);
        const airdata = {getIndicatedAlt: () => null} as unknown as Airdata;
        const alert = alertWith(settings, gps as unknown as GPS, airdata, navState, handler, client as unknown as FacilityClient, TEXTS);
        await alert.init();
        alert.tick();
        expect(client.boundarySearches).toHaveLength(1); // Precondition: the search waits for its answer

        handler.clear(); // The power-off
        await vi.advanceTimersByTimeAsync(SEARCH_DELAY_MS + 1500);
        expect(handler.getMessages().map(m => m.message)).toEqual([['INSIDE SPC USE AIRSPACE']]); // Precondition: posted while off

        navState.resetForPowerOn(); // The power-on
        gps.coords.set(49, 8);
        for (let s = 0; s < 30; s++) {
            alert.tick();
            handler.tick();
            await vi.advanceTimersByTimeAsync(1000);
        }

        expect(handler.getMessages().map(m => m.message)).toEqual([]);
    });
});

// #583: the sim hands a search's answer over in one piece and the frame stalls in proportion to its size. Only a
// session's first answer, or the first after a jump, is large, since later ones return what changed. So the radius of a
// search is at most the previous one's plus 5 NM, and a fresh start (the session's first search, a move of more than
// 10 NM since the last search) counts the previous radius as 0
describe("the alert's search circle grows in steps (KLN 90B 3-40, #583)", () => {
    // 480 kt: 80 NM in 10 minutes, so the full circle is centered 40 NM ahead with 40 + 2 + 1.33 NM
    const FULL_RADIUS_480 = 40 + 2 + 480 * 10 / 3600;
    const START = {lat: 47.0, lon: 8.0};
    const nm = (a: GeoPoint, b: GeoPoint) => UnitType.GA_RADIAN.convertTo(a.distance(b), UnitType.NMILE);

    it('has the constants of the design', () => {
        expect(STEP_RADIUS_NM).toBe(5);
        expect(STEP_PERIOD_MS).toBe(2000);
        expect(JUMP_NM).toBe(10);
    });

    it('moves the center of a step toward the full circle\'s by the fraction of its radius', () => {
        const out = new GeoPoint(0, 0);

        const step = stepSearchCircle(47, 8, 0, 480, 10, out);

        expect(step).toEqual({radiusNm: 10, full: false});
        const center = new GeoPoint(47, 8).offset(0, UnitType.NMILE.convertTo(40 * 10 / FULL_RADIUS_480, UnitType.GA_RADIAN));
        expect(nm(out, center)).toBeLessThan(1e-3);
    });

    it('is the full circle once the allowed radius reaches it', () => {
        const out = new GeoPoint(0, 0);
        const full = new GeoPoint(0, 0);

        const step = stepSearchCircle(47, 8, 0, 480, 45, out);

        expect(step.full).toBe(true);
        expect(step.radiusNm).toBeCloseTo(alertSearchCircle(47, 8, 0, 480, full), 9);
        expect(nm(out, full)).toBeLessThan(1e-6);
    });

    function setup(groundspeedKt: number, airspaces: BoundaryFacility[] = [], texts: AirspaceAlertTexts = TEXTS) {
        startFakeClock(); //The boundaries are built in a queue on requestAnimationFrame
        const coords = new GeoPoint(START.lat, START.lon);
        const gps = {isValid: () => true, coords, trackTrue: 0, groundspeed: groundspeedKt};
        const settings = {getSetting: (name: string) => ({get: () => name === 'airspaceAlertEnabled' ? true : 500})} as unknown as UserSettingManager<CoreUserSettingsTypes>;
        const navState = {navmode: NavMode.ENR_LEG, airspaceWarned: new Map(), airspaceEntered: new Map()} as unknown as NavState;
        const handler = new MessageHandler();
        const client = new MemoryFacilityClient([], airspaces);
        const airdata = {getIndicatedAlt: () => null} as unknown as Airdata;
        const alert = alertWith(settings, gps as unknown as GPS, airdata, navState, handler, client as unknown as FacilityClient, texts);
        let second = 0;
        /** The second of each search, counted from the first tick (1) */
        const at: number[] = [];
        return {
            alert, client, navState, gps, handler,
            at,
            /** Ticks the alert once a second, as the calculation tick does; when flying, the aircraft first moves north by a second at its groundspeed */
            async run(seconds: number, flying = false) {
                for (let i = 0; i < seconds; i++) {
                    second++;
                    if (flying) {
                        coords.offset(0, UnitType.NMILE.convertTo(gps.groundspeed / 3600, UnitType.GA_RADIAN), coords);
                    }
                    const before = client.boundarySearches.length;
                    alert.tick();
                    if (client.boundarySearches.length > before) {
                        at.push(second);
                    }
                    await vi.advanceTimersByTimeAsync(1000);
                }
            },
            radii: () => client.boundarySearches.map(s => Math.round(s.radiusNm * 100) / 100),
            moveNorth(nmToMove: number) {
                const to = pointFrom(START, 0, nmToMove);
                coords.set(to.lat, to.lon);
            },
        };
    }

    it('grows the circle by 5 NM every 2 s from the session\'s first search to the full circle', async () => {
        const t = setup(480);
        await t.alert.init();

        await t.run(28);

        const full = Math.round(FULL_RADIUS_480 * 100) / 100;
        expect(t.radii()).toEqual([5, 10, 15, 20, 25, 30, 35, 40, full, full]);
        // The first tick searches; while the circle grows every 2 s, once full every 10 s
        expect(t.at).toEqual([1, 3, 5, 7, 9, 11, 13, 15, 17, 27]);
        // The first step's center lies between the aircraft and the full circle's, so the aircraft is inside it
        const first = t.client.boundarySearches[0];
        const center = new GeoPoint(START.lat, START.lon).offset(0, UnitType.NMILE.convertTo(40 * 5 / FULL_RADIUS_480, UnitType.GA_RADIAN));
        expect(nm(new GeoPoint(first.lat, first.lon), center)).toBeLessThan(1e-3);
        const last = t.client.boundarySearches[9];
        const fullCenter = new GeoPoint(START.lat, START.lon).offset(0, UnitType.NMILE.convertTo(40, UnitType.GA_RADIAN));
        expect(nm(new GeoPoint(last.lat, last.lon), fullCenter)).toBeLessThan(1e-3);
    });

    it('restarts the steps after a jump of more than 10 NM', async () => {
        const t = setup(480);
        await t.alert.init();
        await t.run(18); // full at 17

        t.moveNorth(11);
        await t.run(12);

        const full = Math.round(FULL_RADIUS_480 * 100) / 100;
        expect(t.radii().slice(8)).toEqual([full, 5, 10]);
        expect(t.at.slice(8)).toEqual([17, 27, 29]);
    });

    it('does not restart after a move of 9 NM', async () => {
        const t = setup(480);
        await t.alert.init();
        await t.run(18);

        t.moveNorth(9);
        await t.run(12);

        const full = Math.round(FULL_RADIUS_480 * 100) / 100;
        expect(t.radii().slice(8)).toEqual([full, full]);
        expect(t.at.slice(8)).toEqual([17, 27]);
    });

    // The jump is measured from the last search, not from where the steps began: in steady flight the circle stays full
    it('keeps the full circle every 10 s in steady flight over more than 10 NM', async () => {
        const t = setup(480);
        await t.alert.init();

        await t.run(150, true); // 20 NM at 480 kt, 1.33 NM between two searches once the circle is full

        const full = Math.round(FULL_RADIUS_480 * 100) / 100;
        expect(t.radii()).toEqual([5, 10, 15, 20, 25, 30, 35, 40, ...Array(14).fill(full)]);
        expect(t.at.slice(8)).toEqual([17, 27, 37, 47, 57, 67, 77, 87, 97, 107, 117, 127, 137, 147]);
    });

    it('shrinks to the full circle at once when the groundspeed falls', async () => {
        const t = setup(480);
        await t.alert.init();
        await t.run(18); // full at 17

        t.gps.groundspeed = 120;
        await t.run(20);

        // 120 kt: 20 NM in 10 minutes, so 10 + 2 + 0.33 NM, full at once and searched every 10 s
        const full = Math.round(FULL_RADIUS_480 * 100) / 100;
        expect(t.radii().slice(8)).toEqual([full, 12.33, 12.33]);
        expect(t.at.slice(8)).toEqual([17, 27, 37]);
    });

    it('grows a circle by at most 5 NM when the groundspeed rises', async () => {
        const t = setup(0);
        await t.alert.init();
        await t.run(2); // at rest, the first search is the full circle of 5 NM

        t.gps.groundspeed = 480;
        await t.run(12);

        expect(t.radii()).toEqual([5, 10, 15]);
        expect(t.at).toEqual([1, 11, 13]);
    });

    it('posts the inside message at the first, smallest step', async () => {
        const moa = airspace('MOA-TEST', BoundaryType.MOA, [[47.1, 7.9], [47.1, 8.1], [46.9, 8.1], [46.9, 7.9]]);
        const t = setup(480, [moa]);
        await t.alert.init();

        await t.run(1);

        expect(t.radii()).toEqual([5]);
        expect([...t.navState.airspaceEntered.values()].map(m => m.message)).toEqual([['INSIDE SPC USE AIRSPACE']]);
    });

    // KLN 90B 3-41: inhibited during an approach; the KLN 89 runs its approach modes since its session 18 and flies them
    // since its session 19a, and its mode controller sets the mode back to en route in a render test, so the inhibition
    // is held here
    it.each([NavMode.ARM_LEG, NavMode.ARM_OBS, NavMode.APR_LEG])('searches nothing and posts nothing in the approach mode %s (KLN 90B 3-41)', async mode => {
        const moa = airspace('MOA-TEST', BoundaryType.MOA, [[47.1, 7.9], [47.1, 8.1], [46.9, 8.1], [46.9, 7.9]]);
        const t = setup(480, [moa]);
        await t.alert.init();
        (t.navState as { navmode: NavMode }).navmode = mode;

        await t.run(12);
        expect(t.radii()).toEqual([]);
        expect(t.handler.getMessages()).toEqual([]);

        (t.navState as { navmode: NavMode }).navmode = NavMode.ENR_LEG;
        await t.run(1);
        expect(t.radii()).toEqual([5]);
        expect(t.handler.getMessages().map(m => m.message)).toEqual([['INSIDE SPC USE AIRSPACE']]);
    });

    // The KLN 89's limits follow the altitude unit of its SET 8 (KLN 89 3-58), which may change while a message is listed:
    // each check gives an open message the lines of the moment
    it('refreshes the lines of an open message at each check, and keeps the message', async () => {
        const moa = airspace('MOA-TEST', BoundaryType.MOA, [[47.1, 7.9], [47.1, 8.1], [46.9, 8.1], [46.9, 7.9]]);
        let unit = 'ft';
        const texts: AirspaceAlertTexts = {alert: () => ['ALERT', unit], inside: () => ['INSIDE', unit]};
        const t = setup(0, [moa], texts);
        await t.alert.init();
        await t.run(1);
        const message = t.navState.airspaceEntered.values().next().value!;
        expect(message.message).toEqual(['INSIDE', 'ft']);

        unit = 'm';
        await t.run(1);
        expect(message.message).toEqual(['INSIDE', 'ft']); //No check in this tick
        await t.run(10);
        expect(message.message).toEqual(['INSIDE', 'm']);
        expect(t.handler.getMessages()).toEqual([message]);
    });

    // #410: a copy that leaves the search changes the area's name, but not the lines of a message posted for the area
    it('refreshes the lines from the area the message was posted for (#410)', async () => {
        const square: [number, number][] = [[47.1, 7.9], [47.1, 8.1], [46.9, 8.1], [46.9, 7.9]];
        const alpha = airspace('R-4711 ALPHA', BoundaryType.Restricted, square);
        const plain = airspace('R-4711', BoundaryType.Restricted, square);
        let unit = 'ft';
        const texts: AirspaceAlertTexts = {alert: area => ['ALERT', area.name, unit], inside: area => ['INSIDE', area.name, unit]};
        const t = setup(0, [alpha, plain], texts);
        await t.alert.init();
        await t.run(1);
        const message = t.navState.airspaceEntered.values().next().value!;
        expect(message.message).toEqual(['INSIDE', 'R-4711', 'ft']);

        t.client.removeAirspace(plain.id);
        unit = 'm';
        //Two checks: the first hands the message the area without the copy, the second refreshes the lines after that
        await t.run(20);
        expect(message.area.name).toBe('R-4711 ALPHA');
        expect(message.message).toEqual(['INSIDE', 'R-4711', 'm']);
        expect(t.handler.getMessages()).toEqual([message]);
    });
});

// #573: since #523 a Class B, C, TMA or CTA is one cylinder below the highest ceiling of all its sectors (KLN 90B 3-40), and
// since #570 the alert searches only the circle of its next 10 minutes, so it saw only the sectors in that circle. The
// area's ceiling, and whether the aircraft is inside or above it, must not depend on where in the area the aircraft is.
// The sectors are invented; the aircraft stands at 47 N 8 E
describe("a cylinder's ceiling from all its sectors (KLN 90B 3-40, #573)", () => {
    const NM_LAT = 1 / 60;
    const NM_LON = 1 / (60 * Math.cos(47 * Math.PI / 180));
    const box = (south: number, north: number, west: number, east: number): [number, number][] => [[north, west], [north, east], [south, east], [south, west]];
    /** The texts name the ceiling the area has when the message is posted */
    const CEILING_TEXTS: AirspaceAlertTexts = {
        alert: area => [`ALERT ${highestCeilingFt(area)}`],
        inside: area => [`INSIDE ${highestCeilingFt(area)}`],
    };
    /** The same with the area's name, for more than one area */
    const NAMED_TEXTS: AirspaceAlertTexts = {
        alert: area => [`ALERT ${area.name} ${highestCeilingFt(area)}`],
        inside: area => [`INSIDE ${area.name} ${highestCeilingFt(area)}`],
    };

    function setup(o: { trackTrue: number, groundspeedKt: number, altitudeFt: number }, airspaces: BoundaryFacility[],
                   x: { texts?: AirspaceAlertTexts, searchDelayMs?: number, client?: (client: MemoryFacilityClient) => unknown } = {}) {
        startFakeClock(); //The boundaries are built in a queue on requestAnimationFrame
        const gps = {isValid: () => true, coords: new GeoPoint(47, 8), trackTrue: o.trackTrue, groundspeed: o.groundspeedKt};
        let enabled = true;
        const settings = {getSetting: (name: string) => ({get: () => name === 'airspaceAlertEnabled' ? enabled : 500})} as unknown as UserSettingManager<CoreUserSettingsTypes>;
        const navState = {navmode: NavMode.ENR_LEG, airspaceWarned: new Map(), airspaceEntered: new Map()} as unknown as NavState;
        const handler = new MessageHandler();
        const client = new MemoryFacilityClient([], airspaces, x.searchDelayMs ?? 0);
        const airdata = {getIndicatedAlt: () => o.altitudeFt} as unknown as Airdata;
        const facilityClient = (x.client ? x.client(client) : client) as unknown as FacilityClient;
        const alert = alertWith(settings, gps as unknown as GPS, airdata, navState, handler, facilityClient, x.texts ?? CEILING_TEXTS);
        /** The number of searches each tick started */
        const perTick: number[] = [];
        /** The errors of the promises the ticks returned, as the tick controller reports them */
        const errors: unknown[] = [];
        return {
            alert, client, navState, handler, perTick, errors, gps,
            setEnabled: (value: boolean) => enabled = value,
            async run(seconds: number) {
                for (let i = 0; i < seconds; i++) {
                    const before = client.boundarySearches.length;
                    const result: unknown = alert.tick();
                    if (result instanceof Promise) {
                        result.catch(e => errors.push(e));
                    }
                    perTick.push(client.boundarySearches.length - before);
                    await vi.advanceTimersByTimeAsync(1000);
                }
            },
            /** The texts of the messages whose condition holds, sorted */
            valid: () => handler.getMessages().filter(m => m.isConditionValid()).map(m => m.message.join(' ')).sort(),
            /** The searches of the alert's circle */
            circleSearches: () => client.boundarySearches.filter(s => s.mask === SUA_SEARCH_FILTER),
            /** The other searches: those that look for the rest of an area */
            areaSearches: () => client.boundarySearches.filter(s => s.mask !== SUA_SEARCH_FILTER),
            messages: () => handler.getMessages().map(m => m.message),
        };
    }

    /** Whether any of the searches' circles met the box of the airspace */
    const reached = (searches: { lat: number, lon: number, radiusNm: number }[], airspace: BoundaryFacility) =>
        searches.some(s => distanceToBoxNm(s.lat, s.lon, airspace) <= s.radiusNm);

    // Flying south at 120 kt the circle (12.3 NM around a point 10 NM south) ends about 2 NM north of the aircraft; the
    // sector with the higher ceiling starts 12 NM north of it. At 8000 ft the aircraft is above the ceiling of the sector
    // it is in and its buffer, and below the area's
    it("judges a Class B by its highest sector's ceiling when only a lower sector is in the circle (#573)", async () => {
        const north = airspace('SEATTLE', BoundaryType.ClassB, box(47.2, 47.4, 7.9, 8.1), {minFt: 3000, maxFt: 10000});
        const t = setup({trackTrue: 180, groundspeedKt: 120, altitudeFt: 8000}, [
            airspace('SEATTLE', BoundaryType.ClassB, box(46.9, 47.1, 7.9, 8.1), {minFt: 3000, maxFt: 7000}),
            north,
        ]);
        await t.alert.init();

        await t.run(30);

        expect(reached(t.circleSearches(), north)).toBe(false); // Precondition: the alert's circle never holds it
        expect(t.messages()).toEqual([['INSIDE 10000']]);
    });

    // The aircraft flies north at 60 kt: the circle (7.2 NM around a point 5 NM north) ends 12.2 NM north. The sector
    // ahead, 5 to 10 NM, has a ceiling of 7000 ft; the one behind it, 15 to 20 NM north, of 10000 ft. The alert at 5000
    // ft comes for both, and must name the area's ceiling from the start, not the ceiling of the sectors found so far
    it("posts the alert of a Class B only with the ceiling of all its sectors (#573)", async () => {
        const behind = airspace('SEATTLE', BoundaryType.ClassB, box(47 + 15 * NM_LAT, 47 + 20 * NM_LAT, 7.9, 8.1), {minFt: 3000, maxFt: 10000});
        const t = setup({trackTrue: 0, groundspeedKt: 60, altitudeFt: 5000}, [
            airspace('SEATTLE', BoundaryType.ClassB, box(47 + 5 * NM_LAT, 47 + 10 * NM_LAT, 7.9, 8.1), {minFt: 3000, maxFt: 7000}),
            behind,
        ]);
        await t.alert.init();

        await t.run(30);

        expect(reached(t.circleSearches(), behind)).toBe(false); // Precondition
        expect(t.messages()).toEqual([['ALERT 10000']]);
    });

    // The sim files the sectors of one TMA under several classes; the stem joins them (#582). The sector in the circle is a
    // Class A, the one with the higher ceiling, north of the circle, a Class D. At 8000 ft the aircraft is above the first
    it('finds a sector of a TMA filed under another class (#573, #582)', async () => {
        const t = setup({trackTrue: 180, groundspeedKt: 120, altitudeFt: 8000}, [
            airspace('LONDON TMA 1', BoundaryType.ClassA, box(46.9, 47.1, 7.9, 8.1), {minFt: 2500, maxFt: 7000}),
            airspace('LONDON TMA 8', BoundaryType.ClassD, box(47.2, 47.4, 7.9, 8.1), {minFt: 3500, maxFt: 11500}),
        ]);
        await t.alert.init();

        await t.run(30);

        expect(t.messages()).toEqual([['INSIDE 11500']]);
    });

    /** The ids of the facilities whose LodBoundary the shared cache was asked for */
    function spyBuilt(): Set<number> {
        const built = new Set<number>();
        const cache = DefaultLodBoundaryCache.getCache();
        const get = cache.get.bind(cache);
        const spy = vi.spyOn(cache, 'get').mockImplementation(facility => {
            built.add(facility.id);
            return get(facility);
        });
        onTestFinished(() => spy.mockRestore());
        return built;
    }

    // #582, #583: a plain Class D and a Class E without the word TMA or CTA are no special use airspace (KLN 89 3-29); the
    // alert drops them from its circle's answer before it builds them. The aircraft is inside both at 2000 ft, flying
    // north at 120 kt toward a restricted area 5 to 8 NM ahead, whose alert shows that the answer was checked
    it("drops a plain Class D and E from the circle's answer without building them (#582, #583)", async () => {
        const classD = airspace('FRANKFURT', BoundaryType.ClassD, box(46.9, 47.1, 7.9, 8.1), {maxFt: 3500});
        const classE = airspace('LANGEN E', BoundaryType.ClassE, box(46.8, 47.2, 7.8, 8.2), {maxFt: 9500});
        const ahead = airspace('R-AHEAD', BoundaryType.Restricted, box(47 + 5 * NM_LAT, 47 + 8 * NM_LAT, 7.9, 8.1), {maxFt: 6000});
        const t = setup({trackTrue: 0, groundspeedKt: 120, altitudeFt: 2000}, [classD, classE, ahead], {texts: NAMED_TEXTS});
        const built = spyBuilt();
        await t.alert.init();

        await t.run(5);

        expect(t.messages()).toEqual([['ALERT R-AHEAD 6000']]);
        expect(built.has(ahead.id)).toBe(true); // Precondition: the spy sees what the alert builds
        expect(built.has(classD.id)).toBe(false);
        expect(built.has(classE.id)).toBe(false);
    });

    // #571, #573, #583: the search for the rest of a TMA asks for Class A to E (#582), so its answer also holds a sector of
    // the same stem whose ceiling is above FL195, an en-route block that is no special use airspace. The area's ceiling
    // ignores it and the alert does not build it. At 6000 ft the aircraft is inside the TMA below its 7000 ft
    it("leaves a sector above FL195 out of the rest of a TMA without building it (#571, #573, #583)", async () => {
        const enRoute = airspace('LONDON TMA 9', BoundaryType.ClassA, box(47.2, 47.4, 7.9, 8.1), {minFt: 3500, maxFt: 24500});
        const t = setup({trackTrue: 180, groundspeedKt: 120, altitudeFt: 6000}, [
            airspace('LONDON TMA 1', BoundaryType.ClassA, box(46.9, 47.1, 7.9, 8.1), {minFt: 2500, maxFt: 7000}),
            enRoute,
        ]);
        const built = spyBuilt();
        await t.alert.init();

        await t.run(30);

        expect(reached(t.areaSearches(), enRoute)).toBe(true); // Precondition: the area's search answered it
        expect(t.messages()).toEqual([['INSIDE 7000']]);
        expect(built.has(enRoute.id)).toBe(false);
    });

    // #583: the sim hands an answer over in one piece and stalls the frame in proportion to its size. The search for the
    // rest of an area grows its circle by at most 5 NM per search from 5 NM, as the alert's own does, and asks only for
    // the area's class
    it('looks for the rest of a Class B in steps of 5 NM, for Class B only (#573, #583)', async () => {
        const t = setup({trackTrue: 180, groundspeedKt: 120, altitudeFt: 8000}, [
            airspace('SEATTLE', BoundaryType.ClassB, box(46.9, 47.1, 7.9, 8.1), {minFt: 3000, maxFt: 7000}),
            airspace('SEATTLE', BoundaryType.ClassB, box(47.2, 47.4, 7.9, 8.1), {minFt: 3000, maxFt: 10000}),
        ]);
        await t.alert.init();

        await t.run(60);

        const searches = t.areaSearches();
        expect(searches.length).toBeGreaterThanOrEqual(5); // Precondition: the 10000 ft sector is 12 NM from the first one's center
        expect(searches.map(s => s.mask)).toEqual(searches.map(() => BitFlags.createFlag(BoundaryType.ClassB)));
        expect(searches[0].radiusNm).toBeCloseTo(5, 6);
        for (let i = 1; i < searches.length; i++) {
            expect(searches[i].radiusNm - searches[i - 1].radiusNm).toBeGreaterThan(0);
            expect(searches[i].radiusNm - searches[i - 1].radiusNm).toBeLessThanOrEqual(5 + 1e-9);
        }
        // It stops once it holds 10 NM around every sector's box: the far corner of the north sector is 24 NM from the
        // first sector's center
        // The first sector's box center is 47 N 8 E; the last search reaches the north sector's far corner and 10 NM and a
        // margin of 1 NM beyond
        const last = searches[searches.length - 1];
        expect(distanceNm({lat: last.lat, lon: last.lon}, {lat: 47, lon: 8})).toBeLessThan(1e-6);
        expect(last.radiusNm).toBeCloseTo(distanceNm({lat: 47, lon: 8}, {lat: 47.4, lon: 8.1}) + 10 + 1, 3);
        await t.run(30);
        expect(t.areaSearches().length).toBe(searches.length);
        // Never two answers of the sim in one tick
        expect(Math.max(...t.perTick)).toBe(1);
    });

    // The search of an area ends when the alert's circle no longer holds it; found again, it starts again from 5 NM
    it("ends the search of an area that left the alert's circle (#573)", async () => {
        const here = airspace('SEATTLE', BoundaryType.ClassB, box(46.9, 47.1, 7.9, 8.1), {minFt: 3000, maxFt: 7000});
        const t = setup({trackTrue: 180, groundspeedKt: 120, altitudeFt: 8000}, [here]);
        await t.alert.init();
        await t.run(3); // The circle's search, then the first steps of the area's
        const started = t.areaSearches().length;
        expect(started).toBeGreaterThan(0); // Precondition

        t.client.removeAirspace(here.id);
        await t.run(30);
        const ended = t.areaSearches().length;
        await t.run(30);
        expect(t.areaSearches().length).toBe(ended);

        t.client.addAirspace(here);
        await t.run(30);
        expect(t.areaSearches()[ended].radiusNm).toBeCloseTo(5, 6);
        expect(t.messages()).toEqual([]); // At 8000 ft the aircraft is above the area, which is this sector alone
    });

    // The session of the area searches reports what changed since its last answer. Two Class B areas share it: ALPHA
    // around the aircraft, its 10000 ft sector north of the circle; BRAVO 11 to 13 NM south, whose 7000 ft sector the
    // track crosses and whose 10000 ft sector lies east of the circle, 3.7 NM from BRAVO's search center. ALPHA's search
    // has found BRAVO's high sector already when BRAVO's starts, so that answer does not report it again
    it('finds the sectors that the search of another area found before (#573)', async () => {
        const t = setup({trackTrue: 180, groundspeedKt: 120, altitudeFt: 8000}, [
            airspace('ALPHA', BoundaryType.ClassB, box(46.9, 47.1, 7.9, 8.1), {minFt: 3000, maxFt: 7000}),
            airspace('ALPHA', BoundaryType.ClassB, box(47.2, 47.4, 7.9, 8.1), {minFt: 3000, maxFt: 10000}),
            airspace('BRAVO', BoundaryType.ClassB, box(46.78, 46.82, 7.98, 8.6), {minFt: 3000, maxFt: 7000}),
            airspace('BRAVO', BoundaryType.ClassB, box(46.78, 46.82, 8.38, 8.6), {minFt: 3000, maxFt: 10000}),
        ], {texts: NAMED_TEXTS});
        await t.alert.init();

        await t.run(60);

        expect(t.valid()).toEqual(['ALERT BRAVO 10000', 'INSIDE ALPHA 10000']);
    });

    // BRAVO alone: the alert comes; a jump to 49 N leaves the area, and the jump back finds it again. The session still
    // held BRAVO's sectors from its last answer, so the new search's answer does not report them again
    it('finds the sectors of an area that left the circle and came back (#573)', async () => {
        const t = setup({trackTrue: 180, groundspeedKt: 120, altitudeFt: 8000}, [
            airspace('BRAVO', BoundaryType.ClassB, box(46.78, 46.82, 7.98, 8.6), {minFt: 3000, maxFt: 7000}),
            airspace('BRAVO', BoundaryType.ClassB, box(46.78, 46.82, 8.38, 8.6), {minFt: 3000, maxFt: 10000}),
        ], {texts: NAMED_TEXTS});
        await t.alert.init();
        await t.run(60);
        expect(t.valid()).toEqual(['ALERT BRAVO 10000']); // Precondition

        t.gps.coords.set(49, 8);
        await t.run(40);
        expect(t.valid()).toEqual([]); // Precondition
        t.gps.coords.set(47, 8);
        await t.run(60);

        expect(t.valid()).toEqual(['ALERT BRAVO 10000']);
    });

    // As above at 5000 ft, below both ceilings, but BRAVO's 10000 ft sector leaves the database while the session holds it.
    // The session reports it as removed in the first answer after the jump back, so the area keeps only its 7000 ft sector;
    // a boundary the session no longer holds is not copied into the area again
    it('forgets a sector that the session of the area searches reported as removed (#573)', async () => {
        const high = airspace('BRAVO', BoundaryType.ClassB, box(46.78, 46.82, 8.38, 8.6), {minFt: 3000, maxFt: 10000});
        const t = setup({trackTrue: 180, groundspeedKt: 120, altitudeFt: 5000}, [
            airspace('BRAVO', BoundaryType.ClassB, box(46.78, 46.82, 7.98, 8.6), {minFt: 3000, maxFt: 7000}),
            high,
        ], {texts: NAMED_TEXTS});
        await t.alert.init();
        await t.run(60);
        expect(t.valid()).toEqual(['ALERT BRAVO 10000']); // Precondition: the area search has found the high sector

        t.client.removeAirspace(high.id);
        t.gps.coords.set(49, 8);
        await t.run(40);
        expect(t.valid()).toEqual([]); // Precondition
        t.gps.coords.set(47, 8);
        await t.run(60);

        expect(t.valid()).toEqual(['ALERT BRAVO 7000']);
    });

    // A search the sim refuses is reported, as every tick's error, and the same circle is searched again
    it('searches the same circle again after a failed area search, and reports the failure (#573)', async () => {
        let areaSessions = 0;
        let areaAttempts = 0;
        const t = setup({trackTrue: 180, groundspeedKt: 120, altitudeFt: 8000}, [
            airspace('SEATTLE', BoundaryType.ClassB, box(46.9, 47.1, 7.9, 8.1), {minFt: 3000, maxFt: 7000}),
            airspace('SEATTLE', BoundaryType.ClassB, box(47.2, 47.4, 7.9, 8.1), {minFt: 3000, maxFt: 10000}),
        ], {
            client: client => ({
                startNearestSearchSessionWithIcaoStructs: async (type: FacilitySearchType) => {
                    const session = await client.startNearestSearchSessionWithIcaoStructs(type);
                    if (areaSessions++ === 1) { //The circle's session is opened first, then the areas'
                        const search = session.searchNearest.bind(session);
                        session.searchNearest = (...args: unknown[]) => {
                            areaAttempts++;
                            return areaAttempts === 1 ? Promise.reject(new Error('the sim refused the search')) : search(...args);
                        };
                    }
                    return session;
                },
            }),
        });
        await t.alert.init();

        await t.run(30);

        // The refused search reaches no session, so the first one recorded is its retry
        expect(areaAttempts).toBeGreaterThan(1);
        const radii = t.areaSearches().map(s => Math.round(s.radiusNm * 100) / 100);
        expect(radii.slice(0, 2)).toEqual([5, 10]);
        expect(t.errors.map(e => (e as Error).message)).toEqual(['the sim refused the search']);
        expect(t.messages()).toEqual([['INSIDE 10000']]);
    });

    // #583: the boundaries of an answer are built in tasks over several frames. A task that throws in a later frame, inside
    // requestAnimationFrame, rejects the search's promise, which the tick returned: the error is reported and the area
    // search goes on, instead of waiting for good. The clock of the frame budget gives each frame one task, so that the
    // throwing task runs in a frame of its own
    it('reports a frame task that throws in a later frame, and searches on (#573, #583)', async () => {
        const t = setup({trackTrue: 180, groundspeedKt: 120, altitudeFt: 8000}, [
            airspace('SEATTLE', BoundaryType.ClassB, box(46.9, 47.1, 7.9, 8.1), {minFt: 3000, maxFt: 7000}),
            airspace('SEATTLE', BoundaryType.ClassB, box(47.2, 47.4, 7.9, 8.1), {minFt: 3000, maxFt: 10000}),
        ]);
        let now = 0;
        const clock = vi.spyOn(performance, 'now').mockImplementation(() => now += 0.3);
        const rings = BoundaryUtils.rings.bind(BoundaryUtils);
        let ringCalls = 0;
        let thrownInFrame = false;
        let inFrame = false;
        const raf = globalThis.requestAnimationFrame;
        const frames = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation(callback => raf(time => {
            inFrame = true;
            try {
                callback(time);
            } finally {
                inFrame = false;
            }
        }));
        //The circle's answer builds the low sector first; the second ring is the first of the area search's answer
        const spy = vi.spyOn(BoundaryUtils, 'rings').mockImplementation(boundary => {
            if (++ringCalls === 2) {
                thrownInFrame = inFrame;
                throw new Error('a frame task failed');
            }
            return rings(boundary);
        });
        onTestFinished(() => {
            spy.mockRestore();
            frames.mockRestore();
            clock.mockRestore();
        });
        await t.alert.init();

        await t.run(60);

        expect(thrownInFrame).toBe(true); // Precondition: the task threw inside requestAnimationFrame
        expect(t.errors.map(e => (e as Error).message)).toEqual(['a frame task failed']);
        expect(t.areaSearches().length).toBeGreaterThanOrEqual(3);
        expect(t.messages()).toEqual([['INSIDE 10000']]);
    });

    // The sim takes 2.5 s for each answer: no search starts while another one waits for its answer, so that never
    // two answers arrive at once
    it('starts no search while another waits for its answer (#573, #583)', async () => {
        const t = setup({trackTrue: 180, groundspeedKt: 120, altitudeFt: 8000}, [
            airspace('SEATTLE', BoundaryType.ClassB, box(46.9, 47.1, 7.9, 8.1), {minFt: 3000, maxFt: 7000}),
            airspace('SEATTLE', BoundaryType.ClassB, box(47.2, 47.4, 7.9, 8.1), {minFt: 3000, maxFt: 10000}),
        ], {searchDelayMs: 2500});
        await t.alert.init();

        await t.run(90);

        const ticks = t.perTick.map((n, i) => n > 0 ? i : -1).filter(i => i >= 0);
        expect(t.areaSearches().length).toBeGreaterThanOrEqual(5); // Precondition: both kinds of searches ran
        for (let i = 1; i < ticks.length; i++) {
            expect(ticks[i] - ticks[i - 1]).toBeGreaterThanOrEqual(3);
        }
        expect(t.errors).toEqual([]); // A search started at the closed gate would be refused
        expect(t.messages()).toEqual([['INSIDE 10000']]);
    });

    // #699: the megabytes of an area's search are not loaded for an alert that gives no messages (KLN 90B 3-41, KLN 89 3-71)
    type Setup = ReturnType<typeof setup>;
    it.each<[string, (t: Setup, active: boolean) => void]>([
        ['switched off', (t, active) => t.setEnabled(active)],
        ['in an approach mode', (t, active) => t.navState.navmode = active ? NavMode.ENR_LEG : NavMode.APR_LEG],
        ['without a fix', (t, active) => t.gps.isValid = () => active],
    ])('searches no further for the rest of an area while the alert is %s (#699)', async (_, setActive) => {
        const t = setup({trackTrue: 180, groundspeedKt: 120, altitudeFt: 8000}, [
            airspace('SEATTLE', BoundaryType.ClassB, box(46.9, 47.1, 7.9, 8.1), {minFt: 3000, maxFt: 7000}),
            airspace('SEATTLE', BoundaryType.ClassB, box(47.2, 47.4, 7.9, 8.1), {minFt: 3000, maxFt: 10000}),
        ]);
        const radii = () => t.areaSearches().map(s => Math.round(s.radiusNm * 100) / 100);
        await t.alert.init();
        await t.run(2);
        expect(radii()).toEqual([5]); // Precondition: the area's search has begun

        setActive(t, false);
        await t.run(30);
        expect(radii()).toEqual([5]);
        expect(t.messages()).toEqual([]);

        setActive(t, true);
        await t.run(30);
        expect(radii().slice(0, 3)).toEqual([5, 10, 15]); // It goes on where it stopped
        expect(t.messages()).toEqual([['INSIDE 10000']]);
    });

    // #699: another user of the completion goes on with an area the alert also wants, and each answer is told to the alert too.
    // It judges nothing then: without a fix it would do so at the last known position. The next circle does it once it is back
    it.each<[string, (t: Setup, active: boolean) => void]>([
        ['switched off', (t, active) => t.setEnabled(active)],
        ['in an approach mode', (t, active) => t.navState.navmode = active ? NavMode.ENR_LEG : NavMode.APR_LEG],
        ['without a fix', (t, active) => t.gps.isValid = () => active],
    ])('judges nothing when another user completes its area while the alert is %s (#699)', async (_, setActive) => {
        const sectors = [
            airspace('SEATTLE', BoundaryType.ClassB, box(46.9, 47.1, 7.9, 8.1), {minFt: 3000, maxFt: 7000}),
            airspace('SEATTLE', BoundaryType.ClassB, box(47.2, 47.4, 7.9, 8.1), {minFt: 3000, maxFt: 10000}),
        ];
        const t = setup({trackTrue: 180, groundspeedKt: 120, altitudeFt: 8000}, sectors);
        const {alert, completion} = t.alert;
        const wanted = groupAreasWithBoundaries([new LodBoundary(sectors[0])], SUA_SECTOR_KEY);
        let told = 0;
        const other: AreaUser = {priority: 2, isActive: () => true, onAreaProgress: () => void told++};
        completion.request(other, wanted);
        await t.alert.init();
        await t.run(2);
        const searchesBefore = t.areaSearches().length;
        const requests = vi.spyOn(completion, 'request');

        setActive(t, false);
        told = 0;
        await t.run(30);
        expect(t.areaSearches().length).toBeGreaterThan(searchesBefore);
        expect(told).toBeGreaterThan(0); // Preconditions: the other user's search went on and the area is whole
        expect(completion.request(other, wanted)[0].isWhole).toBe(true);
        expect(t.messages()).toEqual([]);
        expect(requests.mock.calls.filter(([user]) => user === alert).length).toBe(0); // No grouping for nothing either

        setActive(t, true);
        await t.run(11);
        expect(t.messages()).toEqual([['INSIDE 10000']]);
    });

    // The error of a check that an area's answer runs is reported as one of the circle's answer is. The area is judged first
    // when its search is done, so the first text is asked for at the answer of a step
    it("reports an error of the check after an area's answer through the tick (#699)", async () => {
        let asked = 0;
        let maskAtError = 0;
        const t: Setup = setup({trackTrue: 180, groundspeedKt: 120, altitudeFt: 8000}, [
            airspace('SEATTLE', BoundaryType.ClassB, box(46.9, 47.1, 7.9, 8.1), {minFt: 3000, maxFt: 7000}),
            airspace('SEATTLE', BoundaryType.ClassB, box(47.2, 47.4, 7.9, 8.1), {minFt: 3000, maxFt: 10000}),
        ], {
            texts: {
                ...CEILING_TEXTS,
                inside: area => {
                    if (++asked === 1) {
                        maskAtError = t.client.boundarySearches[t.client.boundarySearches.length - 1].mask;
                        throw new Error('the text failed');
                    }
                    return CEILING_TEXTS.inside(area);
                },
            },
        });
        await t.alert.init();

        await t.run(30);

        expect(maskAtError).toBe(BitFlags.createFlag(BoundaryType.ClassB)); // Precondition: a step's answer, not the circle's
        expect(t.errors.map(e => (e as Error).message)).toEqual(['the text failed']);
        expect(t.messages()).toEqual([['INSIDE 10000']]); // The next check posts it
    });

    // #699: flying north at 120 kt the circle (12.3 NM around a point 10 NM north) ends 22.3 NM north. It holds two sectors
    // that are more than 10 NM apart, so two areas to the circle; the sector that joins them starts 24 NM north
    it('posts one message for an area of which the circle holds two separate parts (#699)', async () => {
        const nmBox = (south: number, north: number, west: number, east: number) =>
            box(47 + south * NM_LAT, 47 + north * NM_LAT, 8 + west * NM_LON, 8 + east * NM_LON);
        const limits = {minFt: 0, maxFt: 10000};
        const west = airspace('U', BoundaryType.ClassB, nmBox(8, 16, -3, 1), limits);
        const east = airspace('U', BoundaryType.ClassB, nmBox(8, 16, 11.5, 14), limits);
        const joining = airspace('U', BoundaryType.ClassB, nmBox(24, 28, -3, 14), limits);
        const t = setup({trackTrue: 0, groundspeedKt: 120, altitudeFt: 5000}, [west, east, joining], {texts: NAMED_TEXTS});
        await t.alert.init();

        await t.run(60);

        // Preconditions: the circle holds both parts and never the sector that joins them, which the area's search finds
        expect([west, east, joining].map(a => reached(t.circleSearches(), a))).toEqual([true, true, false]);
        expect(groupAirspaceAreas([west, east].map(f => new LodBoundary(f)))).toHaveLength(2);
        expect(reached(t.areaSearches(), joining)).toBe(true);
        expect(t.messages()).toEqual([['ALERT U 10000']]);
        expect(t.navState.airspaceWarned.size).toBe(1);
    });

    // #699: the key of the part that does not count can be the key under which the whole area has an open message. Class C
    // areas of one name: an unrelated one behind the aircraft keeps the suffix on the keys, which for the whole area is that
    // of its east sector, the smallest. The circle shrinks with the groundspeed and loses the joining sector; then the west
    // part, the first one, counts under its own key, and the message of the old key must go
    it('removes the message of the whole area when the area goes on under the key of one of its parts (#699)', async () => {
        const classC = (south: number, north: number, west: number, east: number, maxFt: number) => airspace('AIRSPACE CLASS C', BoundaryType.ClassC,
            box(47 + south * NM_LAT, 47 + north * NM_LAT, 8 + west * NM_LON, 8 + east * NM_LON), {minFt: 0, maxFt});
        const west = classC(8, 16, -3, 1, 10000);
        const east = classC(8, 16, 11.5, 14, 9000);
        const joining = classC(24, 28, -3, 14, 10000);
        const unrelated = classC(-5, -2.15, -1, 1, 3000);
        const t = setup({trackTrue: 0, groundspeedKt: 180, altitudeFt: 5000}, [west, east, joining, unrelated]);
        const keys = (...parts: BoundaryFacility[]) => groupAirspaceAreas([...parts, unrelated].map(f => new LodBoundary(f))).map(a => a.key).slice(0, -1);
        const [wholeKey] = keys(west, east, joining);
        const [westKey, eastKey] = keys(west, east);
        expect(eastKey).toBe(wholeKey); // Precondition: the part that does not count has the key of the whole area
        await t.alert.init();
        await t.run(50);
        expect(t.valid()).toEqual(['ALERT 10000']);
        expect([...t.navState.airspaceWarned.keys()]).toEqual([wholeKey]);

        t.gps.groundspeed = 120;
        await t.run(30);

        const last = t.circleSearches().slice(-1);
        expect([west, east, joining, unrelated].map(a => reached(last, a))).toEqual([true, true, false, true]); // Precondition
        expect([...t.navState.airspaceWarned.keys()]).toEqual([westKey]);
        expect(t.valid()).toEqual(['ALERT 10000']);
    });
});

// #574: the alert builds its circle from the position, track and groundspeed of one moment and decides on the areas when
// the sim answers. The circle covers the projection of that moment, so the alert (the next 10 minutes and 2 NM, KLN 90B
// 3-40, B-1) is decided against it; the inside message on the live position, which the circle always holds. The sim
// takes 2.5 s for the answer here, and the aircraft at 47 N 8 E flies at 120 kt (20 NM in 10 minutes). The first search
// is a step of 5 NM (#583), 4 NM ahead
describe("the alert decides on the moment its circle was built for (KLN 90B 3-40, #574)", () => {
    const NM_LAT = 1 / 60;
    const box = (south: number, north: number, west: number, east: number): [number, number][] => [[north, west], [north, east], [south, east], [south, west]];

    function setup(airspaces: BoundaryFacility[], o: { groundspeedKt?: number, searchDelayMs?: number } = {}) {
        startFakeClock(); //The boundaries are built in a queue on requestAnimationFrame
        const gps = {isValid: () => true, coords: new GeoPoint(47, 8), trackTrue: 0, groundspeed: o.groundspeedKt ?? 120};
        const settings = {getSetting: (name: string) => ({get: () => name === 'airspaceAlertEnabled' ? true : 500})} as unknown as UserSettingManager<CoreUserSettingsTypes>;
        const navState = {navmode: NavMode.ENR_LEG, airspaceWarned: new Map(), airspaceEntered: new Map()} as unknown as NavState;
        const handler = new MessageHandler();
        const client = new MemoryFacilityClient([], airspaces, o.searchDelayMs ?? 2500);
        const airdata = {getIndicatedAlt: () => null} as unknown as Airdata; //Without an altitude input every altitude is inside (KLN 90B 3-40)
        const alert = alertWith(settings, gps as unknown as GPS, airdata, navState, handler, client as unknown as FacilityClient, TEXTS);
        return {
            alert, client, gps, navState,
            async run(seconds: number) {
                for (let i = 0; i < seconds; i++) {
                    alert.tick();
                    await vi.advanceTimersByTimeAsync(1000);
                }
            },
            /** Every message posted, valid or not */
            posted: () => handler.getMessages().map(m => m.message.join(' ')),
            valid: () => handler.getMessages().filter(m => m.isConditionValid()).map(m => m.message.join(' ')),
        };
    }

    // A restricted area 5 to 8 NM north: the track north meets it within 10 minutes, and it is more than 2 NM away. The
    // pilot turns south while the sim answers; from the new track the projection misses the area
    it("alerts an area that the snapshot's projection meets although the track turned during the search (#574)", async () => {
        const t = setup([airspace('R-AHEAD', BoundaryType.Restricted, box(47 + 5 * NM_LAT, 47 + 8 * NM_LAT, 7.9, 8.1))]);
        await t.alert.init();

        await t.run(1); // The first search starts with the track north
        expect(t.client.boundarySearches.length).toBe(1); // Precondition
        t.gps.trackTrue = 180;
        await t.run(2); // The answer arrives at 2.5 s

        expect(t.client.boundarySearches.length).toBe(1); // Precondition: the check ran on the first search's answer
        expect(t.posted()).toEqual(['AIRSPACE ALERT:']);
        expect(t.valid()).toEqual(['AIRSPACE ALERT:']);
    });

    // The same area; the aircraft slows to 20 kt while the sim answers, and the projection of 3.3 NM misses the area
    it("alerts an area that the snapshot's projection meets although the groundspeed fell during the search (#574)", async () => {
        const t = setup([airspace('R-AHEAD', BoundaryType.Restricted, box(47 + 5 * NM_LAT, 47 + 8 * NM_LAT, 7.9, 8.1))]);
        await t.alert.init();

        await t.run(1);
        t.gps.groundspeed = 20;
        await t.run(2);

        expect(t.client.boundarySearches.length).toBe(1); // Precondition: the check ran on the first search's answer
        expect(t.valid()).toEqual(['AIRSPACE ALERT:']);
    });

    // A Class B is judged once the search for the rest of it is done (#573), at the check of an area search's answer. At
    // rest the circle is full at once and searched every 10 s, so the area's steps answer in between. The area is 1.5 NM
    // north when the circle is searched; then the aircraft is 3 NM further south, 4.5 NM from it. The area's check decides
    // on the moment of the circle that holds it, where the area is within 2 NM
    it("decides the check of an area search's answer on the moment of the last circle (#573, #574)", async () => {
        const t = setup([airspace('BRAVO', BoundaryType.ClassB, box(47 + 1.5 * NM_LAT, 47 + 4 * NM_LAT, 7.95, 8.05), {minFt: 0, maxFt: 7000})],
            {groundspeedKt: 0, searchDelayMs: 0});
        await t.alert.init();

        await t.run(1); // The circle's search
        expect(t.posted()).toEqual([]); // Precondition: the area is not judged before its search is done
        t.gps.coords.set(47 - 3 * NM_LAT, 8);
        await t.run(7);

        const circles = t.client.boundarySearches.filter(s => s.mask === SUA_SEARCH_FILTER);
        expect(circles.length).toBe(1); // Precondition: no circle was searched since
        expect(t.client.boundarySearches.length).toBeGreaterThan(1); // Precondition: the area was searched
        expect(t.valid()).toEqual(['AIRSPACE ALERT:']);
    });

    // #583: the check groups the areas in one frame and judges them in the next, and a tick between the two may start the
    // next circle search, which takes a new moment. The check judges by the moment of the circle that holds the areas it
    // grouped. The same Class B as above; the frames are run by hand, so that the tick of the next circle, 3 NM further
    // south, falls between the two frames of the check of the area search's last answer
    it("judges by the moment of its circle when the next circle starts between the check's two frames (#574, #583)", async () => {
        const t = setup([airspace('BRAVO', BoundaryType.ClassB, box(47 + 1.5 * NM_LAT, 47 + 4 * NM_LAT, 7.95, 8.05), {minFt: 0, maxFt: 7000})],
            {groundspeedKt: 0, searchDelayMs: 0});
        const frames: FrameRequestCallback[] = [];
        const raf = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation(callback => frames.push(callback));
        onTestFinished(() => raf.mockRestore());
        const flush = async () => {
            for (let i = 0; i < 20; i++) {
                await Promise.resolve();
            }
        };
        /** Runs the oldest frame requested */
        const frame = async () => {
            frames.shift()!(0);
            await flush();
        };
        const tick = async () => {
            t.alert.tick();
            await flush();
        };
        const circles = () => t.client.boundarySearches.filter(s => s.mask === SUA_SEARCH_FILTER);
        await t.alert.init();

        await tick(); // The circle's search: at rest it is full at once, and searched again 10 ticks later
        while (frames.length > 0) {
            await frame();
        }
        // The steps of the area's search; the last one is the first whose radius is no multiple of 5 NM
        let last;
        for (let i = 0; i < 5; i++) {
            await tick();
            last = t.client.boundarySearches[t.client.boundarySearches.length - 1];
            if (Math.abs(last.radiusNm / 5 - Math.round(last.radiusNm / 5)) > 1e-6) {
                break;
            }
            while (frames.length > 0) {
                await frame();
            }
        }
        expect(last!.radiusNm).toBeGreaterThan(10); // Precondition: the last step waits for its frame
        expect(last!.radiusNm).toBeLessThan(15);
        const searches = t.client.boundarySearches.length;
        for (let i = 0; i < 5; i++) {
            await tick(); // The ticks run on while the answer waits for its frame
        }
        expect(t.client.boundarySearches).toHaveLength(searches); // Precondition: no search starts meanwhile
        await frame(); // The boundaries of the answer
        expect(frames).toHaveLength(1); // Precondition: the check has grouped, and waits for its second frame
        expect(t.posted()).toEqual([]);

        // The tick of the next circle, from 4.5 NM south of the area; its alert would not come
        t.gps.coords.set(47 - 3 * NM_LAT, 8);
        for (let i = 0; i < 10 && circles().length === 1; i++) {
            await tick();
        }
        expect(circles()).toHaveLength(2); // Precondition
        await frame(); // The check's second frame, before the new circle's answer is built

        expect(t.posted()).toEqual(['AIRSPACE ALERT:']);
    });

    // A restricted area from 1 NM north: when the search starts, the aircraft is outside it and within 2 NM. While the sim
    // answers, it flies 1.5 NM north into the area. Only the inside message comes: an alert posted at the answer would
    // be ended by the next tick, a message that flickers
    it('posts no alert for an area the live position is already inside (#574)', async () => {
        const t = setup([airspace('R-AHEAD', BoundaryType.Restricted, box(47 + NM_LAT, 47 + 8 * NM_LAT, 7.9, 8.1))]);
        await t.alert.init();

        await t.run(1);
        expect(t.client.boundarySearches.length).toBe(1); // Precondition
        t.gps.coords.set(47 + 1.5 * NM_LAT, 8);
        await t.run(5);

        expect(t.posted()).toEqual(['INSIDE SPC USE AIRSPACE']);
        expect(t.valid()).toEqual(['INSIDE SPC USE AIRSPACE']);
    });
});

// #584: a circle search that the sim refuses is reported through the promise the tick returns, as a failed area search
// is (#573), and the next tick searches the same circle again. Only an answered search takes its step of the circle
// (#583). A refused search reaches no session of the fake client, so its record holds only the answered ones
describe('the alert after a failed search (#584)', () => {
    /** The search of the attempt failingAttempt is refused */
    function setup(groundspeedKt = 0, failingAttempt = 1) {
        startFakeClock();
        const client = new MemoryFacilityClient([], []);
        let attempts = 0;
        const failingClient = {
            startNearestSearchSessionWithIcaoStructs: async (type: FacilitySearchType) => {
                const session = await client.startNearestSearchSessionWithIcaoStructs(type);
                const search = session.searchNearest.bind(session);
                session.searchNearest = (...args: unknown[]) => {
                    attempts++;
                    return attempts === failingAttempt ? Promise.reject(new Error('the sim refused the search')) : search(...args);
                };
                return session;
            },
        };
        const gps = {isValid: () => true, coords: new GeoPoint(47, 8), trackTrue: 0, groundspeed: groundspeedKt};
        const settings = {getSetting: (name: string) => ({get: () => name === 'airspaceAlertEnabled' ? true : 500})} as unknown as UserSettingManager<CoreUserSettingsTypes>;
        const navState = {navmode: NavMode.ENR_LEG, airspaceWarned: new Map(), airspaceEntered: new Map()} as unknown as NavState;
        const airdata = {getIndicatedAlt: () => null} as unknown as Airdata;
        const alert = alertWith(settings, gps as unknown as GPS, airdata, navState, new MessageHandler(), failingClient as unknown as FacilityClient, TEXTS);
        /** The errors of the promises the ticks returned, as the tick controller reports them */
        const errors: unknown[] = [];
        let second = 0;
        /** The second of each attempt, counted from the first tick (1) */
        const at: number[] = [];
        return {
            alert, client, errors, at,
            attempts: () => attempts,
            radii: () => client.boundarySearches.map(s => Math.round(s.radiusNm * 100) / 100),
            async run(seconds: number) {
                for (let i = 0; i < seconds; i++) {
                    second++;
                    const before = attempts;
                    const result: unknown = alert.tick();
                    if (attempts > before) {
                        at.push(second);
                    }
                    if (result instanceof Promise) {
                        result.catch(e => errors.push(e));
                    }
                    await vi.advanceTimersByTimeAsync(1000);
                }
            },
        };
    }

    // The precondition of the tests below: the first period searches, which is the search that rejects
    it('searches in the first period', async () => {
        const t = setup();
        await t.alert.init();

        await t.run(1);

        expect(t.attempts()).toBe(1);
    });

    it('searches again in the next tick after a failed search (#584)', async () => {
        const t = setup();
        await t.alert.init();

        await t.run(2);

        expect(t.attempts()).toBe(2);
    });

    it('reports the failed search through the tick, and searches on (#584)', async () => {
        const t = setup();
        await t.alert.init();

        await t.run(30); // At rest the circle is full at once, so a search every 10 s after the retry

        expect(t.errors.map(e => (e as Error).message)).toEqual(['the sim refused the search']);
        expect(t.attempts()).toBe(4);
    });

    // #583: the circle grows by 5 NM per answered search. The refused first search of 5 NM takes no step, so the first
    // answered one is the same circle
    it('searches the circle of the failed search again (#583, #584)', async () => {
        const t = setup(480);
        await t.alert.init();

        await t.run(5);

        expect(t.radii().slice(0, 2)).toEqual([5, 10]);
    });

    // The first search is answered and the circle grows every 2 s. The second, of 10 NM in second 3, is refused: the next
    // tick searches the 10 NM again, and the circle grows on from there
    it('searches again in the next tick after a later search failed, with the same circle (#583, #584)', async () => {
        const t = setup(480, 2);
        await t.alert.init();

        await t.run(6);

        expect(t.at).toEqual([1, 3, 4, 6]);
        expect(t.radii()).toEqual([5, 10, 15]);
        expect(t.errors.map(e => (e as Error).message)).toEqual(['the sim refused the search']);
    });
});

// #585: the check after a search's answer asks again whether the alert is on and out of an approach mode (KLN 90B 3-41,
// KLN 89 3-71), so an answer that arrives after the alert was switched off posts no message that the next tick would end
// (a prompt that flashes)
describe('an answer that arrives after the alert was switched off (#585)', () => {
    const SEARCH_DELAY_MS = 1500;

    function setup() {
        startFakeClock(); //The boundaries are built in a queue on requestAnimationFrame
        const moa = airspace('MOA-TEST', BoundaryType.MOA, [[47.1, 7.9], [47.1, 8.1], [46.9, 8.1], [46.9, 7.9]]);
        let hasFix = true;
        const gps = {isValid: () => hasFix, coords: new GeoPoint(47.0, 8.0), trackTrue: 0, groundspeed: 0};
        let enabled = true;
        const settings = {getSetting: (name: string) => ({get: () => name === 'airspaceAlertEnabled' ? enabled : 500})} as unknown as UserSettingManager<CoreUserSettingsTypes>;
        const navState = {navmode: NavMode.ENR_LEG, airspaceWarned: new Map(), airspaceEntered: new Map()} as unknown as NavState;
        const handler = new MessageHandler();
        const client = new MemoryFacilityClient([], [moa], SEARCH_DELAY_MS);
        const airdata = {getIndicatedAlt: () => null} as unknown as Airdata;
        const alert = alertWith(settings, gps as unknown as GPS, airdata, navState, handler, client as unknown as FacilityClient, TEXTS);
        return {alert, client, handler, navState, setEnabled: (value: boolean) => enabled = value, setFix: (value: boolean) => hasFix = value};
    }

    /**
     * #583: the check groups the areas in one frame and judges them in the next. Starts a search and runs the frames by
     * hand until the check of its answer waits for its second frame; returns the function that runs that frame
     */
    async function toSecondFrameOfCheck(t: ReturnType<typeof setup>): Promise<() => Promise<void>> {
        const frames: FrameRequestCallback[] = [];
        const raf = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation(callback => frames.push(callback));
        onTestFinished(() => raf.mockRestore());
        const flush = async () => {
            for (let i = 0; i < 20; i++) {
                await Promise.resolve();
            }
        };
        await t.alert.init();
        t.alert.tick();
        await vi.advanceTimersByTimeAsync(SEARCH_DELAY_MS);
        expect(frames).toHaveLength(1); // Precondition: the answer's boundaries are built, and wait for the frame after
        frames.shift()!(0);
        await flush();
        expect(frames).toHaveLength(1); // Precondition: the check has grouped, and waits for its second frame
        return async () => {
            frames.shift()!(0);
            await flush();
        };
    }

    // The control of the pin below: the same answer, with the alert still on, posts the inside message
    it('posts from the delayed answer while the alert is on', async () => {
        const t = setup();
        await t.alert.init();
        t.alert.tick();
        expect(t.client.boundarySearches).toHaveLength(1);
        expect(t.handler.getMessages()).toEqual([]);

        await vi.advanceTimersByTimeAsync(SEARCH_DELAY_MS + 1000);

        expect(t.handler.getMessages().map(m => m.message)).toEqual([['INSIDE SPC USE AIRSPACE']]);
    });

    it('posts nothing from an answer that arrives after the alert was switched off (#585)', async () => {
        const t = setup();
        await t.alert.init();
        t.alert.tick();
        expect(t.client.boundarySearches).toHaveLength(1);

        t.setEnabled(false);
        await vi.advanceTimersByTimeAsync(SEARCH_DELAY_MS + 1000);

        expect(t.handler.getMessages()).toEqual([]);
    });

    it('posts nothing from an answer that arrives after an approach mode began (KLN 90B 3-41, KLN 89 3-71, #585)', async () => {
        const t = setup();
        await t.alert.init();
        t.alert.tick();
        expect(t.client.boundarySearches).toHaveLength(1);

        t.navState.navmode = NavMode.APR_LEG;
        await vi.advanceTimersByTimeAsync(SEARCH_DELAY_MS + 1000);

        expect(t.handler.getMessages()).toEqual([]);
    });

    // The control of the test below: the check's second frame posts while the alert stays on
    it('posts in the second frame of the check (#583)', async () => {
        const t = setup();
        const secondFrame = await toSecondFrameOfCheck(t);
        expect(t.handler.getMessages()).toEqual([]); // Precondition: nothing is posted before the second frame

        await secondFrame();

        expect(t.handler.getMessages().map(m => m.message)).toEqual([['INSIDE SPC USE AIRSPACE']]);
    });

    it('posts nothing when the alert is switched off between the two frames of the check (#583, #585)', async () => {
        const t = setup();
        const secondFrame = await toSecondFrameOfCheck(t);

        t.setEnabled(false);
        await secondFrame();

        expect(t.handler.getMessages()).toEqual([]);
    });

    // #699: without a fix the position is the last known one
    it('posts nothing when the fix is lost between the two frames of the check, and posts once it is back (#699)', async () => {
        const t = setup();
        const secondFrame = await toSecondFrameOfCheck(t);

        t.setFix(false);
        await secondFrame();
        expect(t.handler.getMessages()).toEqual([]);

        t.setFix(true);
        vi.mocked(requestAnimationFrame).mockRestore();
        for (let i = 0; i < 11; i++) {
            t.alert.tick();
            await vi.advanceTimersByTimeAsync(1000);
        }
        expect(t.handler.getMessages().map(m => m.message)).toEqual([['INSIDE SPC USE AIRSPACE']]);
    });
});
