/**
 * What a unit's plane settings say about the fuel computer, as much as the FuelComputer reads of them. The unit's own
 * settings class satisfies the interface structurally.
 */

export const enum FuelUnit {
    GAL = "GAL",
    IMP = "IMP",
    L = "L",
    KG = "KG",
    LB = "LB",
}

export const enum FuelType {
    AVGAS = "Avgas",
    JET_A1 = "JetA1",
    JET_B = "JetB",
}

export interface FuelComputerSettings {
    input: {
        fuelComputer: {
            isInterfaced: boolean,
            unit: FuelUnit,
            type: FuelType,
            fobTransmitted: boolean,
            fuelUsedTransmitted: boolean,
        },
    },
}

/**
 * What differs between the units in the fuel computer
 */
export interface FuelComputerOptions {
    /**
     * The largest fuel on board the pilot can enter
     */
    maxFob: number,
}
