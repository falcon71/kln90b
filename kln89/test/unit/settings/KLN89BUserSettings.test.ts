// @vitest-environment happy-dom
import {describe, expect, it} from 'vitest';
import {EventBus} from '@microsoft/msfs-sdk';
import {SURFACE_HRD_SFT} from '@klncore/data/navdata/NearestSurfaces';
import {KLN89BUserSettings} from '../../../src/settings/KLN89BUserSettings';

const CAL_KEYS = ['cal4Baro', 'cal4Ind', 'cal7Heading', 'cal7Tas', 'calCas', 'calFuelFlow', 'calPrs', 'calReserve', 'calTempMagnitude', 'calTempNegative', 'calTripFpl', 'calTripFrom', 'calTripFromPPos', 'calTripGs', 'calTripPlan', 'calTripTo', 'calTripToPPos'];

describe('KLN89BUserSettings', () => {
    it('has the default of every setting', () => {
        const settings = new KLN89BUserSettings(new EventBus());
        expect(settings.getSetting('powercycles').get()).toBe(0);
        expect(settings.getSetting('barosetting').get()).toBe(29.92);
        expect(settings.getSetting('clockOffset').get()).toBe(0);
        expect(settings.getSetting('timezone').get()).toBe(0);
        expect(settings.getSetting('localTimeOffset').get()).toBe(0);
        expect(settings.getSetting('lastLatitude').get()).toBe(0);
        expect(settings.getSetting('lastLongitude').get()).toBe(0);
        expect(settings.getSetting('baroUnit').get()).toBe('inHg');
        expect(settings.getSetting('altitudeUnit').get()).toBe('ft');
        expect(settings.getSetting('distanceUnit').get()).toBe('nm');
        expect(settings.getSetting('lastAlmanacDownload').get()).toBe(0);
        expect(settings.getSetting('lastEphemeris').get()).toBe('');
        expect(settings.getSetting('fastGpsAcquisition').get()).toBe(false);
        expect(settings.getSetting('defaultFirstCharacter').get()).toBe('A');
        expect(settings.getSetting('lastVor').get()).toBe('');
        expect(settings.getSetting('lastNdb').get()).toBe('');
        expect(settings.getSetting('lastInt').get()).toBe('');
        expect(settings.getSetting('lastApt').get()).toBe('');
        expect(settings.getSetting('lastUsr').get()).toBe('');
        expect(settings.getSetting('nearestAptMinRunwayLength').get()).toBe(1000);
        expect(settings.getSetting('nearestAptSurface').get()).toBe(SURFACE_HRD_SFT);
        expect(settings.getSetting('altAlertEnabled').get()).toBe(false);
        expect(settings.getSetting('altAlertWarn').get()).toBe(300);
        expect(settings.getSetting('altAlertVolume').get()).toBe(99);
        expect(settings.getSetting('vnavGroundspeed').get()).toBe(0);
        expect(settings.getSetting('vnavFromAltitude').get()).toBe(0);
        expect(settings.getSetting('fuelOnBoard').get()).toBe(0);
        expect(settings.getSetting('fuelUsedSample').get()).toBe(-1);
        expect(settings.getSetting('fuelReserve').get()).toBe(0);
        expect(settings.getSetting('busAlertEnabled').get()).toBe(false);
        expect(settings.getSetting('minBrightness').get()).toBe(4);
        expect(settings.getSetting('calTripFpl').get()).toBe(false);
        expect(settings.getSetting('calTripPlan').get()).toBe(0);
        expect(settings.getSetting('calTripFrom').get()).toBe('');
        expect(settings.getSetting('calTripFromPPos').get()).toBe(false);
        expect(settings.getSetting('calTripTo').get()).toBe('');
        expect(settings.getSetting('calTripToPPos').get()).toBe(false);
        expect(settings.getSetting('calTripGs').get()).toBe(0);
        expect(settings.getSetting('calFuelFlow').get()).toBe(0);
        expect(settings.getSetting('calReserve').get()).toBe(0);
        expect(settings.getSetting('cal4Ind').get()).toBe(0);
        expect(settings.getSetting('cal4Baro').get()).toBe(29.92);
        expect(settings.getSetting('calPrs').get()).toBe(0);
        expect(settings.getSetting('calTempNegative').get()).toBe(false);
        expect(settings.getSetting('calTempMagnitude').get()).toBe(0);
        expect(settings.getSetting('calCas').get()).toBe(0);
        expect(settings.getSetting('cal7Tas').get()).toBe(0);
        expect(settings.getSetting('cal7Heading').get()).toBe(0);
    });

    it('declares exactly these settings', () => {
        const names = new KLN89BUserSettings(new EventBus()).getAllSettings().map(s => s.definition.name).sort();
        expect(names).toEqual([...CAL_KEYS, 'activeWaypoint', 'airspaceAlertBuffer', 'airspaceAlertEnabled', 'altAlertEnabled', 'altAlertVolume', 'altAlertWarn', 'altitudeUnit', 'baroUnit', 'barosetting', 'busAlertEnabled', 'clockOffset', 'defaultFirstCharacter', 'distanceUnit',
            'fastGpsAcquisition', 'fuelOnBoard', 'fuelReserve', 'fuelUsedSample', 'lastAlmanacDownload', 'lastApt', 'lastEphemeris', 'lastInt', 'lastLatitude', 'lastLongitude', 'lastNdb', 'lastUsr',
            'lastVor', 'localTimeOffset', 'minBrightness', 'nav4Apt', 'nav4Orientation', 'nav4Range', 'nav4Row3', 'nav4Vor', 'nearestAptMinRunwayLength', 'nearestAptSurface', 'powercycles', 'timezone', 'turnAnticipation', 'vnavFromAltitude', 'vnavGroundspeed'].sort());
    });
});
