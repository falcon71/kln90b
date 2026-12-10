import {describe, expect, it, onTestFinished, vi} from 'vitest';
import {BitFlags, BoundaryFacility, BoundaryType, FacilityClient, FacilitySearchType, GeoPoint, LodBoundary, UnitType, UserSettingManager} from '@microsoft/msfs-sdk';
import {CoreUserSettingsTypes} from '../../../../src/settings/CoreUserSettings';
import {AirspaceAlert, AirspaceAlertMessage, AirspaceAlertOptions, AirspaceAlertTexts, alertSearchCircle, InsideAirspaceMessage, JUMP_NM, STEP_PERIOD_MS, STEP_RADIUS_NM, stepSearchCircle} from '../../../../src/data/navdata/AirspaceAlert';
import {NavMode, NavState} from '../../../../src/data/NavState';
import {GPS} from '../../../../src/gps/Gps';
import {Airdata} from '../../../../src/inputs/Airdata';
import {MessageHandler} from '../../../../src/data/MessageHandler';
import {DEFAULT_SECTOR_KEY, groupAirspaceAreas} from '../../../../src/data/navdata/AirspaceAreas';
import {airspace} from '../../../../testing/navdata/airspaces';
import {MemoryFacilityClient} from '../../../../testing/navdata/MemoryFacilityClient';
import {pointFrom} from '../../../../testing/navdata/geometry';
import {startFakeClock} from '../../../../testing/sim/clock';

const TEXTS: AirspaceAlertTexts = {
    alert: () => ['AIRSPACE ALERT:'],
    inside: () => ['INSIDE SPC USE AIRSPACE'],
};
const OPTIONS: AirspaceAlertOptions = {
    filter: 0,
    accepts: (_facility: BoundaryFacility) => true,
    sectorKey: DEFAULT_SECTOR_KEY,
    isCylinder: () => true,
};

// KLN 90B 3-40: the alert looks 10 minutes ahead and 2 NM around; the search covers that circle and the way flown until the next one (#570)
describe("the alert's search circle (3-40, #570)", () => {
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
describe('the alert\'s messages answer from flags (3-40, #412, #523)', () => {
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
        const alert = new AirspaceAlert(settings, gps as unknown as GPS, {} as Airdata, navState, handler, {} as FacilityClient, TEXTS, OPTIONS);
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
    it("is cleared by NavState.resetForPowerOn", () => {
        const area = groupAirspaceAreas([new LodBoundary(airspace('R-TEST', BoundaryType.Restricted, [[47.1, 7.9], [47.1, 8.1], [46.9, 8.1], [46.9, 7.9]]))])[0];
        const navState = Object.create(NavState.prototype) as NavState;
        const activeWaypoint = {clearTurnStack: () => undefined};
        Object.assign(navState, {
            activeWaypoint,
            airspaceWarned: new Map([['a', new AirspaceAlertMessage(['A'], area, 'a')]]),
            airspaceEntered: new Map([['b', new InsideAirspaceMessage(['B'], area, 'b')]]),
        });

        navState.resetForPowerOn();

        expect(navState.airspaceWarned.size).toBe(0);
        expect(navState.airspaceEntered.size).toBe(0);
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

    function setup(groundspeedKt: number, airspaces: BoundaryFacility[] = []) {
        startFakeClock(); //The boundaries are built in a queue on requestAnimationFrame
        const coords = new GeoPoint(START.lat, START.lon);
        const gps = {isValid: () => true, coords, trackTrue: 0, groundspeed: groundspeedKt};
        const settings = {getSetting: (name: string) => ({get: () => name === 'airspaceAlertEnabled' ? true : 500})} as unknown as UserSettingManager<CoreUserSettingsTypes>;
        const navState = {navmode: NavMode.ENR_LEG, airspaceWarned: new Map(), airspaceEntered: new Map()} as unknown as NavState;
        const handler = new MessageHandler();
        const client = new MemoryFacilityClient([], airspaces);
        const airdata = {getIndicatedAlt: () => null} as unknown as Airdata;
        const options: AirspaceAlertOptions = {...OPTIONS, filter: BitFlags.union(BitFlags.createFlag(BoundaryType.MOA), BitFlags.createFlag(BoundaryType.Restricted))};
        const alert = new AirspaceAlert(settings, gps as unknown as GPS, airdata, navState, handler, client as unknown as FacilityClient, TEXTS, options);
        let second = 0;
        /** The second of each search, counted from the first tick (1) */
        const at: number[] = [];
        return {
            alert, client, navState, gps,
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
});

// #584: tick() starts refreshAirspaceList() without awaiting it, and isSearching is reset only after the search's await,
// so a search that rejects leaves isSearching set and no later period searches again
describe('the alert after a failed search (#584)', () => {
    function setup() {
        startFakeClock();
        const client = new MemoryFacilityClient([], []);
        let attempts = 0;
        const failingClient = {
            startNearestSearchSessionWithIcaoStructs: async (type: FacilitySearchType) => {
                const session = await client.startNearestSearchSessionWithIcaoStructs(type);
                const search = session.searchNearest.bind(session);
                session.searchNearest = (...args: unknown[]) => {
                    attempts++;
                    return attempts === 1 ? Promise.reject(new Error('the sim refused the search')) : search(...args);
                };
                return session;
            },
        };
        const gps = {isValid: () => true, coords: new GeoPoint(47, 8), trackTrue: 0, groundspeed: 0};
        const settings = {getSetting: (name: string) => ({get: () => name === 'airspaceAlertEnabled' ? true : 500})} as unknown as UserSettingManager<CoreUserSettingsTypes>;
        const navState = {navmode: NavMode.ENR_LEG, airspaceWarned: new Map(), airspaceEntered: new Map()} as unknown as NavState;
        const airdata = {getIndicatedAlt: () => null} as unknown as Airdata;
        const alert = new AirspaceAlert(settings, gps as unknown as GPS, airdata, navState, new MessageHandler(), failingClient as unknown as FacilityClient, TEXTS, OPTIONS);
        const rejections: unknown[] = [];
        const collect = (reason: unknown) => rejections.push(reason);
        // Vitest stops reporting unhandled rejections while a second listener exists; this one takes the expected one
        process.on('unhandledRejection', collect);
        onTestFinished(() => {
            process.off('unhandledRejection', collect);
        });
        return {
            alert,
            attempts: () => attempts,
            async run(seconds: number) {
                for (let i = 0; i < seconds; i++) {
                    alert.tick();
                    await vi.advanceTimersByTimeAsync(1000);
                }
            },
        };
    }

    // The precondition of the pin below: the first period searches, which is the search that rejects
    it('searches in the first period', async () => {
        const t = setup();
        await t.alert.init();

        await t.run(1);

        expect(t.attempts()).toBe(1);
    });

    it.fails('searches again in a later period after a failed search (#584)', async () => {
        const t = setup();
        await t.alert.init();

        await t.run(30); // At rest the circle is full at once, so a search every 10 s

        expect(t.attempts()).toBeGreaterThanOrEqual(3);
    });
});
