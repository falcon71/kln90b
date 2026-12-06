/**
 * The plane settings that the navigation engine reads. A unit's plane settings type satisfies this one; the engine
 * takes it instead of the unit's own type, so that it stays independent of which units exist.
 */
export interface NavPlaneSettings {
    output: {
        /** Which course device the OBS output drives */
        obsTarget: number;
    };
    input: {
        externalSwitches: {
            /** Whether a LEG/OBS switch is wired to the unit */
            legObsSwitchInstalled: boolean;
        };
    };
}
