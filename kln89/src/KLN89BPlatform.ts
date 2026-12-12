import {EventBus, FacilityLoader, FacilityRepository, FlightPlanRouteManager} from "@microsoft/msfs-sdk";
import {ActualFacilityClient} from "@klncore/data/navdata/KLNFacilityLoader";
import {GpsMeasurement, SimulatedMeasurement} from "@klncore/gps/GpsMeasurement";
import {AntennaAttitudeSource, SimVarAntennaAttitude} from "@klncore/gps/AntennaAttitude";

/**
 * What KLN89BCore needs from its environment that is not reached through the sim's global APIs (SimVar, Coherent,
 * DataStore). The sim uses SIM_PLATFORM; tests supply fakes.
 */
export interface KLN89BPlatform {
    /**
     * The navdata source behind KLNFacilityLoader
     * @param bus
     */
    facilityClient(bus: EventBus): ActualFacilityClient;

    /**
     * Where the receiver takes its position, ground speed, track and GPS altitude from while it has a fix, as on the
     * KLN 90B (KLN90BPlatform)
     */
    createGpsMeasurement(): GpsMeasurement;

    /**
     * Where the attitude of the GPS antenna comes from, which tilts the satellites' signals
     */
    createAntennaAttitude(): AntennaAttitudeSource;

    /**
     * The random source of the satellites' signal fades and estimate noise
     */
    createSignalRandom(): () => number;

    /**
     * The EFB's route manager, which syncs a route into FPL 0 and asks for the unit's route, as on the KLN 90B
     * (KLN90BPlatform)
     */
    getRouteManager(): Promise<FlightPlanRouteManager>;
}

export const SIM_PLATFORM: KLN89BPlatform = {
    facilityClient: (bus: EventBus) => new FacilityLoader(FacilityRepository.getRepository(bus)),
    createGpsMeasurement: () => new SimulatedMeasurement(),
    createAntennaAttitude: () => new SimVarAntennaAttitude(),
    createSignalRandom: () => Math.random,
    getRouteManager: () => FlightPlanRouteManager.getManager(),
};
