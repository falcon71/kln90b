import {describe, expect, it} from 'vitest';
import {BoundaryType, GeoPoint, UnitType} from '@microsoft/msfs-sdk';
import {alertSearchCircle, formatAirspaceTypeName} from '../../../../src/data/navdata/AirspaceAlert';

// 3-39: the abbreviations of the SUA types, as the AIRSPACE ALERT message and the TRI 2, 4 and 6 lists show them. CTA,
// TMA and CAUT have no BoundaryType in the SDK, so they cannot occur.
describe('SUA type abbreviations (3-39)', () => {
    it.each([
        [BoundaryType.ClassB, 'CL B'],
        [BoundaryType.ClassC, 'CL C'],
        [BoundaryType.Alert, 'ALRT'],
        [BoundaryType.Danger, 'DNGR'],
        [BoundaryType.MOA, 'MOA'],
        [BoundaryType.Prohibited, 'PROH'],
        [BoundaryType.Restricted, 'REST'],
        [BoundaryType.Training, 'TRNG'],
        [BoundaryType.Warning, 'WARN'],
    ])('BoundaryType %i is %s (3-39)', (type, abbreviation) => {
        expect(formatAirspaceTypeName(type)).toBe(abbreviation);
    });
});

// 3-40: the alert looks 10 minutes ahead and 2 NM around; the search covers that circle and the way flown until the next one (#570)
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
