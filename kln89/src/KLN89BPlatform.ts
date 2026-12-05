import {EventBus, FacilityLoader, FacilityRepository} from "@microsoft/msfs-sdk";
import {ActualFacilityClient} from "@klncore/data/navdata/KLNFacilityLoader";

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
}

export const SIM_PLATFORM: KLN89BPlatform = {
    facilityClient: (bus: EventBus) => new FacilityLoader(FacilityRepository.getRepository(bus)),
};
