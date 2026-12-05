import {DefaultUserSettingManager, EventBus, UserSettingDefinition} from '@microsoft/msfs-sdk';


export type KLN90BUserRemarkTypes = {
    [key: `rmk${number}`]: string;
    /**
     * The format of the rmk slots (#562): 0, the format of the versions before, is the airport's ident padded to 4
     * characters; 2 is the waypoint's ICAO as a V2 string. Both are followed by the three lines of 11 characters
     */
    remarkFormat: number;
};

//3-47: the remarks of up to 100 airports, one slot each. rmk10 to rmk99 were added for #92 and default to ""
export const NUM_REMARKS = 100;

type Def = UserSettingDefinition<KLN90BUserRemarkTypes[keyof KLN90BUserRemarkTypes]>;

/**
 * The airport remarks, part of the unit's battery-backed nonvolatile memory, which a failed battery wipes (#461).
 */
export class KLN90BUserRemarkSettings {
    private static INSTANCE: DefaultUserSettingManager<KLN90BUserRemarkTypes> | undefined;

    public static getManager(bus: EventBus): DefaultUserSettingManager<KLN90BUserRemarkTypes> {
        return KLN90BUserRemarkSettings.INSTANCE ??= new DefaultUserSettingManager(bus, this.buildSettingsDefs()) as DefaultUserSettingManager<KLN90BUserRemarkTypes>;
    }

    private static buildSettingsDefs(): Def[] {
        const defs: Def[] = [];
        for (let i = 0; i < NUM_REMARKS; i++) {
            defs.push({
                name: `rmk${i}`,
                defaultValue: "",
            })
        }
        defs.push({
            name: "remarkFormat",
            defaultValue: 0,
        });
        return defs;
    }
}
