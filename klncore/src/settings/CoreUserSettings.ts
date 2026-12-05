/**
 * The user settings that code in the core reads, with their value types. A core class takes the SDK's
 * UserSettingManager of this type. Each unit defines these settings (name, default) in its own settings manager,
 * whose type includes this one, and keeps its own storage and save key. A unit whose name for a setting differs maps
 * it with the SDK's aliasing.
 *
 * A class that moves to the core adds the settings it reads here, and nothing else.
 */
export type CoreUserSettingsTypes = {
    /** The number of power-ons of the unit (PowerSupply) */
    powercycles: number;
    /** The barometer setting in inHg that the unit keeps while no air data computer gives one (Airdata) */
    barosetting: number;
}
