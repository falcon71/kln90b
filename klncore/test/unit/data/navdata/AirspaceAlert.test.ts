import {describe, expect, it} from 'vitest';
import {BoundaryFacility, BoundaryType, FacilityClient, GeoPoint, LodBoundary, UnitType, UserSettingManager} from '@microsoft/msfs-sdk';
import {CoreUserSettingsTypes} from '../../../../src/settings/CoreUserSettings';
import {AirspaceAlert, AirspaceAlertMessage, AirspaceAlertOptions, AirspaceAlertTexts, alertSearchCircle, InsideAirspaceMessage} from '../../../../src/data/navdata/AirspaceAlert';
import {NavMode, NavState} from '../../../../src/data/NavState';
import {GPS} from '../../../../src/gps/Gps';
import {Airdata} from '../../../../src/inputs/Airdata';
import {MessageHandler} from '../../../../src/data/MessageHandler';
import {DEFAULT_SECTOR_KEY, groupAirspaceAreas} from '../../../../src/data/navdata/AirspaceAreas';
import {airspace} from '../../../../testing/navdata/airspaces';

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
