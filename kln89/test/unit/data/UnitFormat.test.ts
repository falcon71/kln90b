// @vitest-environment happy-dom
import {describe, expect, it} from 'vitest';
import {EventBus} from '@microsoft/msfs-sdk';
import {UnitFormat} from '../../../src/data/UnitFormat';
import {KLN89BUserSettings} from '../../../src/settings/KLN89BUserSettings';

const UNIT_KPH = '\uE072\uE073';

function formatOver(): { format: UnitFormat, settings: KLN89BUserSettings } {
    const settings = new KLN89BUserSettings(new EventBus());
    return {format: new UnitFormat(settings), settings};
}

describe('UnitFormat with the default units', () => {
    it('shows nm, kt, ft and inHg unchanged', () => {
        const {format} = formatOver();
        expect(format.distanceUnit()).toBe('nm');
        expect(format.speedUnit()).toBe('kt');
        expect(format.altitudeUnit()).toBe('ft');
        expect(format.distance(34.5)).toBe(34.5);
        expect(format.altitude(1560)).toBe(1560);
        expect(format.baro(29.92)).toBe('29.92"');
        expect(format.baro(30.123)).toBe('30.12"');
    });
});

describe('UnitFormat with the metric units', () => {
    it('converts the distance and names km and k/h', () => {
        const {format, settings} = formatOver();
        settings.getSetting('distanceUnit').set('km');
        expect(format.distanceUnit()).toBe('km');
        expect(format.speedUnit()).toBe(UNIT_KPH);
        expect(format.distance(34.5)).toBeCloseTo(63.894, 3);
    });

    it('converts the altitude', () => {
        const {format, settings} = formatOver();
        settings.getSetting('altitudeUnit').set('m');
        expect(format.altitudeUnit()).toBe('m');
        expect(format.altitude(1560)).toBeCloseTo(475.488, 3);
    });

    it('writes the barometer setting in millibars and hectopascals, six cells', () => {
        const {format, settings} = formatOver();
        settings.getSetting('baroUnit').set('mB');
        expect(format.baro(29.92)).toBe('1013mB');
        settings.getSetting('baroUnit').set('hP');
        expect(format.baro(29.92)).toBe('1013hP');
        expect(format.baro(28.0)).toBe(' 948hP');
    });
});

describe('UnitFormat with a stored unit outside the lists', () => {
    it('reads the defaults and does not write them back', () => {
        const {format, settings} = formatOver();
        settings.getSetting('baroUnit').set('x' as any);
        settings.getSetting('altitudeUnit').set('yd' as any);
        settings.getSetting('distanceUnit').set('mi' as any);
        expect(format.baro(29.92)).toBe('29.92"');
        expect(format.altitudeUnit()).toBe('ft');
        expect(format.altitude(1560)).toBe(1560);
        expect(format.distanceUnit()).toBe('nm');
        expect(format.speedUnit()).toBe('kt');
        expect(format.distance(34.5)).toBe(34.5);
        expect(settings.getSetting('baroUnit').get()).toBe('x');
        expect(settings.getSetting('altitudeUnit').get()).toBe('yd');
        expect(settings.getSetting('distanceUnit').get()).toBe('mi');
    });
});

describe("UnitFormat, NAV 4's range labels (the KLN 89 trainer, 2026-12-08, report-session-12-nav4.md, section 2)", () => {
    it('labels the steps in NM as they are, and in km as the trainer does, rounded and not converted', () => {
        const {format, settings} = formatOver();
        const nm = [1, 2, 3, 5, 7, 10, 12, 15, 17, 20, 25, 30, 40, 60, 80, 100, 120, 160, 240, 320, 500];
        expect(nm.map(range => format.rangeLabel(range))).toEqual(nm);
        settings.getSetting('distanceUnit').set('km');
        expect(nm.map(range => format.rangeLabel(range))).toEqual(
            [2, 4, 6, 9, 13, 18, 22, 28, 32, 37, 46, 55, 75, 110, 150, 185, 220, 300, 440, 600, 925]);
    });

    it('converts a range off the list, a setting of another version (a call)', () => {
        const {format, settings} = formatOver();
        settings.getSetting('distanceUnit').set('km');
        // 11 NM are 20.37 km
        expect(format.rangeLabel(11)).toBe(20);
    });
});
