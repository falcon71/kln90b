import {afterEach, describe, expect, it, vi} from 'vitest';
import {GPSSatelliteState} from '@microsoft/msfs-sdk';
import {GpsGeometry} from '@klncore/gps/GpsSolution';
import {NavMode} from '@klncore/data/NavState';
import {HeadlessUnit} from '../harness/boot';
import {poweredUnit} from '../harness/pages';
import {keepSatellites} from '../harness/satellites';
import {PageProps} from '../../src/pages/Page';

/*
 * The receiver's integrity messages of appendix B (design of session 17, section 9), the core's with the texts of the
 * KLN 89 trainer's program: `RAIM Not Available` (B-5) once RAIM, for the alert limit of the mode, has been lost for
 * more than 10 s of GPS time, and `Bad Satellite Geometry` (B-2) with it when the cause is a geometry that fails the
 * limit. The KLN 90B's tests of the same messages (kln90b/test/render/data/PersistentMessages.test.ts) are the model.
 */

afterEach(() => {
    vi.restoreAllMocks();
});

const RAIM = 'RAIM Not Available/Cross Check Position';
const GEOMETRY = 'Bad Satellite Geometry/See EPE on OTH 1 page';
const NO_ALTITUDE_INPUT = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><AltimeterInterfaced>false</AltimeterInterfaced></Input></Instrument></PlaneHTMLConfig>';

/** The two messages of the receiver as the handler lists them; the others (`Altitude Fail`) are left out */
function listed(props: PageProps): string[] {
    return props.messageHandler.getMessages().map(m => m.message.join('/')).filter(text => text === RAIM || text === GEOMETRY);
}

/** Waits until the receiver's solution has n measurements; the SDK drops an inhibited satellite every 5 s */
async function untilMeasurements(unit: HeadlessUnit, props: PageProps, n: number): Promise<void> {
    for (let s = 0; s < 12 && props.gps.solution.measurements !== n; s++) {
        await unit.advance(1000);
    }
    expect(props.gps.solution.measurements).toBe(n);
}

/** A solution of the given count and slope in place of the receiver's, its satellites unchanged */
function spySolution(props: PageProps, measurements: number, maxSlope: number) {
    const geometry: GpsGeometry = {valid: true, satellites: measurements, altitudeAided: false, measurements, hdop: 1, cNorth: 0.5, cEast: 0.5, epeNm: 0.01, maxSlope};
    return vi.spyOn(props.gps, 'solution', 'get').mockReturnValue(geometry);
}

/** The PRNs of the first n satellites the SDK has in use, in PRN order */
function inUse(props: PageProps, n: number): number[] {
    const kept = props.gps.gpsSatComputer.getSatellites()
        .filter(sat => sat.state.get() === GPSSatelliteState.InUse || sat.state.get() === GPSSatelliteState.InUseDiffApplied)
        .slice(0, n)
        .map(sat => sat.prn);
    expect(kept).toHaveLength(n);
    return kept;
}

describe('RAIM Not Available (B-5) and Bad Satellite Geometry (B-2)', () => {
    it('posts RAIM Not Available after 10 s without RAIM', async () => {
        const {unit, props} = await poweredUnit({panelXml: NO_ALTITUDE_INPUT});
        keepSatellites(props, inUse(props, 4));
        await untilMeasurements(unit, props, 4);
        expect(props.gps.isValid()).toBe(true); // Precondition: four satellites are a position, only RAIM is missing
        await unit.advance(9000);
        expect(listed(props)).toEqual([]);
        await unit.advance(3000);

        // The cause is the count: no geometry message
        expect(listed(props)).toEqual([RAIM]);
    });

    it('posts Bad Satellite Geometry for a geometry that fails the limit only', async () => {
        const {unit, props} = await poweredUnit();
        // HPL 200 x 5 m x 5.3 = 2.9 NM against the alert limit of 2 NM of ENR
        spySolution(props, 6, 200);
        await unit.advance(2000);
        expect(props.memory.nav.navmode).toBe(NavMode.ENR_LEG); // Precondition: the limit is that of ENR
        await unit.advance(7000);
        expect(listed(props)).toEqual([]);
        await unit.advance(3000);

        expect(listed(props)).toEqual([RAIM, GEOMETRY]);
    });

    it('posts nothing for a geometry within the limit', async () => {
        const {unit, props} = await poweredUnit();
        // HPL 50 x 5 m x 5.3 = 0.7 NM against 2 NM
        spySolution(props, 6, 50);
        await unit.advance(20_000);

        expect(listed(props)).toEqual([]);
    });

    it('takes the altitude input as a measurement: four satellites and the altitude post nothing', async () => {
        const {unit, props} = await poweredUnit();
        keepSatellites(props, inUse(props, 4));
        await untilMeasurements(unit, props, 5);
        expect(props.gps.solution.altitudeAided).toBe(true); // Precondition: it is the altitude that makes five
        await unit.advance(30_000);

        expect(listed(props)).toEqual([]);
    });

});
