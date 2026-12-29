// @vitest-environment happy-dom
import {describe, expect, it} from 'vitest';
import {BoundaryAltitudeType, BoundaryType, EventBus, LodBoundary} from '@microsoft/msfs-sdk';
import {airspace} from '@klncore/testing/navdata/airspaces';
import {groupAirspaceAreas} from '@klncore/data/navdata/AirspaceAreas';
import {SUA_SECTOR_KEY} from '@klncore/data/navdata/SuaRules';
import {kln89AirspaceTexts, messageLimits} from '../../../src/data/navdata/AirspaceAlertTexts';
import {UnitFormat} from '../../../src/data/UnitFormat';
import {KLN89BUserSettings} from '../../../src/settings/KLN89BUserSettings';

/*
 * The texts of the KLN 89's airspace messages, as the trainer's program formats them (design of session 17, section 8):
 * line 1 `Airspace Alert` or `Inside SUA`, line 2 the name in 16 cells, a blank and the type right-aligned in 4, line 3
 * the limits in the altitude unit of SET 8, in whole hundreds of feet or whole tens of meters.
 */

const SQUARE: [number, number][] = [[50, 0], [50, 0.2], [49.8, 0.2], [49.8, 0]];

function settingsAndFormat(altitudeUnit: 'ft' | 'm' = 'ft'): { settings: KLN89BUserSettings, unitFormat: UnitFormat } {
    const settings = new KLN89BUserSettings(new EventBus());
    settings.getSetting('altitudeUnit').set(altitudeUnit);
    return {settings, unitFormat: new UnitFormat(settings)};
}

const unitFormat = (altitudeUnit: 'ft' | 'm' = 'ft') => settingsAndFormat(altitudeUnit).unitFormat;

function areaOf(...facilities: ReturnType<typeof airspace>[]) {
    return groupAirspaceAreas(facilities.map(facility => new LodBoundary(facility)), undefined, SUA_SECTOR_KEY)[0];
}

const restricted = (minFt: number, maxFt: number, o: { minType?: BoundaryAltitudeType, maxType?: BoundaryAltitudeType } = {}) =>
    areaOf(airspace('R-1', BoundaryType.Restricted, SQUARE, {minFt, maxFt, ...o}));

describe('the lines of the KLN 89 airspace messages', () => {
    it('gives Airspace Alert, the name and type, and the limits', () => {
        const area = areaOf(airspace('OMAHA', BoundaryType.ClassC, SQUARE, {minFt: 0, maxFt: 4999}));
        expect(kln89AirspaceTexts(unitFormat()).alert(area)).toEqual(['Airspace Alert', 'OMAHA'.padEnd(16) + ' CL C', 'Below  5000ft']);
    });

    it('gives Inside SUA as line 1 inside', () => {
        const area = areaOf(airspace('OMAHA', BoundaryType.ClassC, SQUARE, {minFt: 0, maxFt: 4999}));
        expect(kln89AirspaceTexts(unitFormat()).inside(area)).toEqual(['Inside SUA', 'OMAHA'.padEnd(16) + ' CL C', 'Below  5000ft']);
    });

    it('right-aligns a type of three letters in four cells', () => {
        const area = areaOf(airspace('TRUMAN A MOA', BoundaryType.MOA, SQUARE, {minFt: 500, maxFt: 17999}));
        expect(kln89AirspaceTexts(unitFormat()).alert(area)[1]).toBe('TRUMAN A' + ' '.repeat(8) + '  MOA');
    });

    it('cuts a name of 20 letters to 16 cells', () => {
        const area = areaOf(airspace('ABCDEFGHIJKLMNOPQRST', BoundaryType.Warning, SQUARE));
        expect(kln89AirspaceTexts(unitFormat()).alert(area)[1]).toBe('ABCDEFGHIJKLMNOP WARN');
    });

    it('takes the unit of SET 8 at each call', () => {
        const {settings, unitFormat} = settingsAndFormat('ft');
        const texts = kln89AirspaceTexts(unitFormat);
        const area = restricted(1000, 18000);
        expect(texts.alert(area)[2]).toBe(' 1000ft to 18000ft');
        settings.getSetting('altitudeUnit').set('m');
        expect(texts.alert(area)[2]).toBe('  300m  to  5490m ');
    });
});

describe('messageLimits in feet, in whole hundreds', () => {
    it('gives both limits of an area MSL', () => {
        expect(messageLimits(restricted(500, 17999), unitFormat())).toBe('  500ft to 18000ft');
    });

    it('gives a cylinder as below its ceiling', () => {
        expect(messageLimits(areaOf(airspace('OMAHA', BoundaryType.ClassC, SQUARE, {minFt: 0, maxFt: 4999})), unitFormat())).toBe('Below  5000ft');
    });

    it('gives a floor MSL and an unlimited ceiling as above', () => {
        expect(messageLimits(restricted(7000, 0, {maxType: BoundaryAltitudeType.Unlimited}), unitFormat())).toBe('Above  7000ft');
    });

    it('gives Unlimited from the surface to unlimited', () => {
        expect(messageLimits(restricted(0, 0, {minType: BoundaryAltitudeType.AGL, maxType: BoundaryAltitudeType.Unlimited}), unitFormat())).toBe('Unlimited');
    });

    it('rounds to the nearest hundred, down too', () => {
        expect(messageLimits(restricted(1049, 2051), unitFormat())).toBe(' 1000ft to  2100ft');
    });
});

describe('messageLimits in meters, in whole tens', () => {
    it('gives both limits with two blanks before to and one after each', () => {
        expect(messageLimits(restricted(1000, 18000), unitFormat('m'))).toBe('  300m  to  5490m ');
    });

    it('gives a ceiling alone as below', () => {
        expect(messageLimits(restricted(0, 5000), unitFormat('m'))).toBe('Below  1520m ');
    });

    it('gives a floor alone as above', () => {
        expect(messageLimits(restricted(7000, 0, {maxType: BoundaryAltitudeType.Unlimited}), unitFormat('m'))).toBe('Above  2130m ');
    });

    it('gives Unlimited from the surface to unlimited', () => {
        expect(messageLimits(restricted(0, 0, {maxType: BoundaryAltitudeType.Unlimited}), unitFormat('m'))).toBe('Unlimited');
    });

    // SUA 1 shows the same numbers: the meters of the hundreds of feet (the KLN 89 trainer, 2026-12-29)
    it('converts the hundreds of feet, not the stored feet', () => {
        //1049 ft are 319.7 m, 1000 ft 304.8 m; 4949 ft are 1508.5 m, 4900 ft 1493.5 m
        expect(messageLimits(restricted(1049, 4949), unitFormat('m'))).toBe('  300m  to  1490m ');
        //1050 ft are 320.0 m, 1100 ft 335.3 m
        expect(messageLimits(restricted(1050, 4950), unitFormat('m'))).toBe('  340m  to  1520m ');
    });
});
