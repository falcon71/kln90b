import {
    EventBus,
    FlightPlanRouteManager,
} from '@microsoft/msfs-sdk';
import {KLN90BPlatform} from '../../src/KLN90BPlatform';
import {ActualFacilityClient} from '@klncore/data/navdata/KLNFacilityLoader';
import {KLNFacilityRepository} from '@klncore/data/navdata/KLNFacilityRepository';
import {MemoryFacilityClient} from '@klncore/testing/navdata/MemoryFacilityClient';
import {ExactMeasurement, GpsMeasurement} from '@klncore/gps/GpsMeasurement';
import {AntennaAttitudeSource, LEVEL_ANTENNA} from '@klncore/gps/AntennaAttitude';
import {mulberry32} from '@klncore/testing/sim/random';
import {MAX_USER_WAYPOINTS} from '../../src/settings/KLN90BUserWaypoints';

import {FakeRouteManager} from '@klncore/testing/efb';

export {FakeRouteManager, efbRoute} from '@klncore/testing/efb';
export type {EfbEnrouteSpec, EfbRouteSpec} from '@klncore/testing/efb';

export class FakePlatform implements KLN90BPlatform {
    /**
     * The signals' own generator (#467), started per platform and apart from the seeded Math.random, so that the signal
     * model does not shift the SDK's seeded draws (acquisition times, channel choices)
     */
    private readonly signalRandom = mulberry32(7);

    /**
     * @param navdata the facilities the unit sees
     * @param routeManager the EFB; without one getRouteManager never resolves, like a sim with no EFB attached
     * @param overrides replace methods of this platform, for example a facility client that fails (bootUnitExpectingError)
     */
    constructor(public readonly navdata: MemoryFacilityClient, private readonly routeManager?: FakeRouteManager, overrides: Partial<KLN90BPlatform> = {}) {
        Object.assign(this, overrides);
    }

    public createFacilityClient(_bus: EventBus): ActualFacilityClient {
        // MemoryFacilityClient implements these methods at runtime; the SDK's generic overload types are not worth
        // reproducing in a test double.
        return this.navdata as unknown as ActualFacilityClient;
    }

    public getFacilityRepository(bus: EventBus): KLNFacilityRepository {
        return KLNFacilityRepository.getRepository(bus, MAX_USER_WAYPOINTS);
    }

    public getRouteManager(): Promise<FlightPlanRouteManager> {
        if (this.routeManager === undefined) {
            // No EFB attached
            return new Promise(() => undefined);
        }
        // The unit uses only the members FakeRouteManager has
        return Promise.resolve(this.routeManager as unknown as FlightPlanRouteManager);
    }

    /** The exact sim position, so that the tests read exact values; bootUnit's simulatedGps replaces it (#402) */
    public createGpsMeasurement(): GpsMeasurement {
        return new ExactMeasurement();
    }

    /**
     * A level antenna whatever the SimVars say (#467): the tests not about the GPS keep every satellite's signal
     * independent of the attitude. A test of the tilt opts into SimVarAntennaAttitude through the platform overrides
     */
    public createAntennaAttitude(): AntennaAttitudeSource {
        return LEVEL_ANTENNA;
    }

    public createSignalRandom(): () => number {
        return this.signalRandom;
    }
}
