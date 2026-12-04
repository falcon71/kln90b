export interface PowerEventData {
    isPowered: boolean,
    timeSincePowerChange: number, //milliseconds
    /** True only on the power-on that found the battery failed and lost the user memory (#461) */
    memoryLost?: boolean,
}

/**
 * #461: published at a power-on with the battery failed, before the power cycle is counted and before the powerEvent,
 * so that every holder of user memory has cleared itself when the power-on handlers run. Not cached: a holder built
 * later reads the wiped storage instead
 */
export interface UserMemoryLostEvent {
    userMemoryLost: void;
}


export interface PowerEvent {
    powerEvent: PowerEventData;
}
