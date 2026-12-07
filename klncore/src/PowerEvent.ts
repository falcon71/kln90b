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

/**
 * The unit forgets its short-term state at a power-on that follows an interruption of more than 5 minutes (KLN 90B 6-5;
 * KLN 89 4-47, 5-7, 5-32)
 */
export const RESET_TIME = 5 * 60 * 1000;

/** A power-on after more than the reset time, or one that found the battery failed and lost the user memory (#461) */
export function isLongInterruption(evt: PowerEventData): boolean {
    return evt.timeSincePowerChange > RESET_TIME || evt.memoryLost === true;
}
