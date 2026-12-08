import {DefaultUserSettingManager, EventBus, UserSettingDefinition} from '@microsoft/msfs-sdk';

/**
 * The number of user waypoints the unit holds: 500, position only (KLN 89 Pilot's Guide 2-3, 2-8). The limit of the
 * repository the facility loader reads user waypoints from.
 */
export const MAX_USER_WAYPOINTS = 500;

/**
 * The user waypoints as the unit saves them: one slot each, `usr0` to `usr499`, empty for a free one. A slot holds
 * `ICAO (V2);latitude;longitude` in degrees with seven decimals, north and east positive (the format 1,
 * UserWaypointPersistor).
 */
export type KLN89BUserWaypointSettingsTypes = {
    [slot: `usr${number}`]: string;
    /**
     * The format of the slots, for a later change of it. The key is not written to storage, so a missing key reads as
     * format 1 and its default must stay 1: a later change of the format must first write the key (the KLN 90B's
     * #575 had to)
     */
    userWaypointFormat: number;
};

type Def = UserSettingDefinition<string | number>;

export class KLN89BUserWaypointSettings {
    /** One manager per unit: a boot builds its own, so that no state outlives the unit */
    public static getManager(bus: EventBus): DefaultUserSettingManager<KLN89BUserWaypointSettingsTypes> {
        const defs: Def[] = [];
        for (let i = 0; i < MAX_USER_WAYPOINTS; i++) {
            defs.push({name: `usr${i}`, defaultValue: ''});
        }
        defs.push({name: 'userWaypointFormat', defaultValue: 1});
        return new DefaultUserSettingManager(bus, defs) as DefaultUserSettingManager<KLN89BUserWaypointSettingsTypes>;
    }
}
