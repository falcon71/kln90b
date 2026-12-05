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
