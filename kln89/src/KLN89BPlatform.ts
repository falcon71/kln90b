/**
 * What KLN89BCore needs from its environment that is not reached through the sim's global APIs (SimVar, Coherent,
 * DataStore). The sim uses SIM_PLATFORM; tests supply fakes. It has no member yet: the first comes with the navdata
 * (session 2).
 */
export interface KLN89BPlatform {
}

export const SIM_PLATFORM: KLN89BPlatform = {};
