import {DefaultUserSettingManager, EventBus, UserSettingDefinition} from '@microsoft/msfs-sdk';
import {OneTimeMessage} from "@klncore/data/MessageHandler";
import {DeletedWaypointMessages, FlightplanSlotSettingsTypes} from "@klncore/data/flightplan/FlightplanStore";


export type KLN90BUserFlightplansTypes = FlightplanSlotSettingsTypes;

export const NUM_FLIGHTPLANS = 25;

/** B-4: WAYPOINT x DELETED; B-3: OTHER WAYPOINTS DELETED */
export const KLN90B_DELETED_MESSAGES: DeletedWaypointMessages = {
    deleted: ident => new OneTimeMessage([`WAYPOINT ${ident} DELETED`]),
    others: () => new OneTimeMessage(["OTHER WAYPOINTS DELETED"]),
};

type Def = UserSettingDefinition<KLN90BUserFlightplansTypes[keyof KLN90BUserFlightplansTypes]>;

/**
 * The flight plans, part of the unit's battery-backed nonvolatile memory, which a failed battery wipes (#461).
 */
export class KLN90BUserFlightplansSettings {
    private static INSTANCE: DefaultUserSettingManager<KLN90BUserFlightplansTypes> | undefined;

    public static getManager(bus: EventBus): DefaultUserSettingManager<KLN90BUserFlightplansTypes> {
        return KLN90BUserFlightplansSettings.INSTANCE ??= new DefaultUserSettingManager(bus, this.buildSettingsDefs()) as DefaultUserSettingManager<KLN90BUserFlightplansTypes>;
    }

    private static buildSettingsDefs(): Def[] {
        const defs: Def[] = [];
        for (let i = 0; i <= NUM_FLIGHTPLANS; i++) {
            defs.push({
                name: `fpl${i}`,
                defaultValue: "",
            })
        }
        return defs;
    }
}
