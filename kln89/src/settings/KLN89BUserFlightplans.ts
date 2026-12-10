import {DefaultUserSettingManager, EventBus, UserSettingDefinition} from '@microsoft/msfs-sdk';
import {OneTimeMessage} from '@klncore/data/MessageHandler';
import {DeletedWaypointMessages} from '@klncore/data/flightplan/FlightplanStore';

/** The flight plans the unit holds: FPL 0 and FPL 1 to FPL 25 (4-1) */
export const KLN89B_FLIGHTPLAN_COUNT = 26;

/**
 * The flight plans as the unit saves them: one slot each, `fpl0` to `fpl25`, empty for an empty plan. A slot holds the
 * plan's waypoints as the core's FlightplanStore writes them (V2 ICAO strings, then the fly-over trailer). FPL 0 is
 * stored as the numbered plans are (design of session 10, section 6.1)
 */
export type KLN89BUserFlightplanSettingsTypes = {
    [slot: `fpl${number}`]: string;
    /**
     * The format of the slots, for a later change of it. The KLN 89 has no older format, so nothing converts. The key is
     * not written to storage, so a missing key reads as format 1 and its default must stay 1: a later change of the
     * format must first write the key (the KLN 90B's #575 had to)
     */
    flightplanFormat: number;
};

/**
 * B-3: a waypoint the data base no longer has is dropped from its plan; after ten of them, the others in one message. The
 * ident is right-aligned in five cells, `WPT %5.5s Deleted` of the trainer's program (0x5A406 of Kln89.exe; design of
 * session 17, section 11)
 */
export const KLN89B_DELETED_MESSAGES: DeletedWaypointMessages = {
    deleted: ident => new OneTimeMessage([`WPT ${ident.padStart(5, ' ')} Deleted`]),
    others: () => new OneTimeMessage(['Other WPTs Deleted']),
};

type Def = UserSettingDefinition<string | number>;

export class KLN89BUserFlightplanSettings {
    /** One manager per unit: a boot builds its own, so that no state outlives the unit */
    public static getManager(bus: EventBus): DefaultUserSettingManager<KLN89BUserFlightplanSettingsTypes> {
        const defs: Def[] = [];
        for (let i = 0; i < KLN89B_FLIGHTPLAN_COUNT; i++) {
            defs.push({name: `fpl${i}`, defaultValue: ''});
        }
        defs.push({name: 'flightplanFormat', defaultValue: 1});
        return new DefaultUserSettingManager(bus, defs) as DefaultUserSettingManager<KLN89BUserFlightplanSettingsTypes>;
    }
}
