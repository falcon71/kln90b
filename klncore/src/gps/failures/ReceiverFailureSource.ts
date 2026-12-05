export type ReceiverFailureKey = 'gpsAntenna' | 'gpsReceiver' | 'gpsJamming' | 'gpsSpoofing' | 'faultySatellite'
    | 'rcvrMemory' | 'rcvrHardware' | 'rcvrInit' | 'rcvrEeprom' | 'antennaGain';

/** What the receiver asks of a unit's failure system. The four methods are those of the KLN 90B's Failures */
export interface ReceiverFailureSource {
    isEffective(key: ReceiverFailureKey): boolean;

    /** The stored values of an active failure; an empty object for one that is not active or not readable */
    values(key: ReceiverFailureKey): Record<string, number>;

    /** Stores values of an active failure; does nothing for one that is not active, and publishes nothing */
    setValues(key: ReceiverFailureKey, values: Record<string, number>): void;

    repair(key: ReceiverFailureKey): void;
}

/** The bus event a failure system publishes when a failure starts or ends */
export interface ReceiverFailureChangedEvents {
    failureChanged: { key: string; active: boolean };
}

/** A unit without a failure system: nothing fails, nothing is stored */
export const NO_RECEIVER_FAILURES: ReceiverFailureSource = {
    isEffective: () => false,
    values: () => ({}),
    setValues: () => {
    },
    repair: () => {
    },
};

/** A larger step of the sim clock is a jump (a date set ahead, a long pause) and counts nothing, as in SustainedCondition */
export const MAX_TRIGGER_STEP_S = 60;
