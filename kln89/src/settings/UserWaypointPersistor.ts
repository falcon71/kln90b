import {EventBus, Facility, ICAO, UserFacility, UserFacilityType, UserSettingManager} from '@microsoft/msfs-sdk';
import {
    FacilityRepositorySyncData,
    FacilityRepositorySyncType,
    KLNFacilityRepository,
} from '@klncore/data/navdata/KLNFacilityRepository';
import {USER_WAYPOINT} from '@klncore/data/navdata/IcaoBuilder';
import {parseIcaoStringV2} from '@klncore/data/StoredIcao';
import {KLN89BUserWaypointSettingsTypes, MAX_USER_WAYPOINTS} from './KLN89BUserWaypoints';

/**
 * The slot indices in bit-reversed order. The slots fill in the order the waypoints were created, often along a route
 * and so in latitude order, and the SDK's k-d tree of the repository rebuilds itself again and again when its points
 * come sorted. Bit-reversed, the restore adds them spread over the whole list (benchmark of 2026-12-06 in the roadmap,
 * block 6: the slots in latitude order took 5.6 to 6.9 ms in index order, 0.7 to 0.9 ms bit-reversed).
 */
const RESTORE_ORDER: readonly number[] = (() => {
    let bits = 0;
    while ((1 << bits) < MAX_USER_WAYPOINTS) {
        bits++;
    }
    const order: number[] = [];
    for (let i = 0; i < (1 << bits); i++) {
        let reversed = 0;
        for (let b = 0; b < bits; b++) {
            reversed |= ((i >> b) & 1) << (bits - 1 - b);
        }
        if (reversed < MAX_USER_WAYPOINTS) {
            order.push(reversed);
        }
    }
    return order;
})();

/** A coordinate of a slot: degrees with seven decimals, as write formats it */
const COORDINATE = /^-?\d{1,3}\.\d{7}$/;

/**
 * Keeps the user waypoints of the repository in the slots `usr0`... of the unit's settings, as the KLN 90B's persistor
 * does with its own. Unlike it, a change writes only the slot of the waypoint concerned: a waypoint keeps its slot
 * until it is removed. The temporary waypoints and the sim's facilities are not kept.
 */
export class UserWaypointPersistor {
    /** The slot of each waypoint, by its ICAO (V2) */
    private readonly slotOf = new Map<string, number>();
    /** Whether the slot is taken */
    private readonly used: boolean[] = new Array(MAX_USER_WAYPOINTS).fill(false);
    private ignoreSync = false;

    constructor(bus: EventBus, private readonly repository: KLNFacilityRepository,
                private readonly manager: UserSettingManager<KLN89BUserWaypointSettingsTypes>) {
        bus.getSubscriber<any>().on(KLNFacilityRepository.SYNC_TOPIC).handle(this.onSync.bind(this));
    }

    /**
     * Reads the slots into the repository. Every slot is parsed first: when one does not parse, nothing is added and the
     * result is false, and the caller wipes the user waypoints (wipe), as the KLN 90B does with data that fails its
     * restore (design of session 10, section 6.2). The adds do not write the slots back. A second slot of a waypoint
     * already read is emptied with a warning: a deletion empties only the waypoint's one slot, and the other would bring
     * it back at the next start. The slots are read in RESTORE_ORDER.
     * @returns false when a slot does not parse
     */
    public restore(): boolean {
        this.slotOf.clear();
        this.used.fill(false);
        const parsed: { slot: number, fac: UserFacility }[] = [];
        for (const i of RESTORE_ORDER) {
            const text = this.manager.getSetting(`usr${i}`).get();
            if (text === '') {
                continue;
            }
            const fac = UserWaypointPersistor.parse(text);
            if (fac === undefined) {
                console.warn(`KLN 89: user waypoint slot usr${i} does not parse: ${text}`);
                return false;
            }
            parsed.push({slot: i, fac});
        }

        this.ignoreSync = true;
        try {
            for (const {slot, fac} of parsed) {
                const key = ICAO.valueToStringV2(fac.icaoStruct);
                if (this.slotOf.has(key)) {
                    console.warn(`KLN 89: user waypoint slot usr${slot} holds a waypoint of another slot and is emptied`);
                    this.manager.getSetting(`usr${slot}`).set('');
                    continue;
                }
                this.repository.add(fac);
                this.slotOf.set(key, slot);
                this.used[slot] = true;
            }
        } finally {
            this.ignoreSync = false;
        }
        return true;
    }

    /**
     * Removes every user waypoint from the repository and empties every slot, after a restore that failed. The
     * temporary waypoints and the sim's facilities stay
     */
    public wipe(): void {
        const userWaypoints: Facility[] = [];
        this.repository.forEach(fac => {
            if (fac.icaoStruct.region === USER_WAYPOINT) {
                userWaypoints.push(fac);
            }
        });
        this.ignoreSync = true;
        try {
            for (const fac of userWaypoints) {
                this.repository.remove(fac);
            }
        } finally {
            this.ignoreSync = false;
        }
        this.slotOf.clear();
        this.used.fill(false);
        for (let i = 0; i < MAX_USER_WAYPOINTS; i++) {
            this.manager.getSetting(`usr${i}`).set('');
        }
    }

    private onSync(data: FacilityRepositorySyncData): void {
        if (this.ignoreSync) {
            return;
        }
        switch (data.type) {
            case FacilityRepositorySyncType.Add:
            case FacilityRepositorySyncType.Update:
                for (const fac of data.facs) {
                    if (fac.icaoStruct.region === USER_WAYPOINT) {
                        this.write(fac);
                    }
                }
                break;
            case FacilityRepositorySyncType.Remove:
                for (const icao of data.facs) {
                    if (icao.region === USER_WAYPOINT) {
                        this.empty(ICAO.valueToStringV2(icao));
                    }
                }
                break;
            default:
                //DumpRequest and DumpResponse are the sync between instruments
                break;
        }
    }

    private write(fac: Facility): void {
        const key = ICAO.valueToStringV2(fac.icaoStruct);
        let slot = this.slotOf.get(key);
        if (slot === undefined) {
            slot = this.used.indexOf(false);
            if (slot < 0) {
                return; //The repository's limit has refused it already
            }
            this.slotOf.set(key, slot);
            this.used[slot] = true;
        }
        this.manager.getSetting(`usr${slot}`).set(`${key};${fac.lat.toFixed(7)};${fac.lon.toFixed(7)}`);
    }

    private empty(key: string): void {
        const slot = this.slotOf.get(key);
        if (slot === undefined) {
            return;
        }
        this.slotOf.delete(key);
        this.used[slot] = false;
        this.manager.getSetting(`usr${slot}`).set('');
    }

    /**
     * The strict parse of a slot: the waypoint's stored V2 ICAO string (parseIcaoStringV2) of the region of the user
     * waypoints, then its latitude and longitude with seven decimals, as write gives them, in range
     */
    private static parse(text: string): UserFacility | undefined {
        const parts = text.split(';');
        if (parts.length !== 3 || !COORDINATE.test(parts[1]) || !COORDINATE.test(parts[2])) {
            return undefined;
        }
        const lat = Number(parts[1]);
        const lon = Number(parts[2]);
        if (Math.abs(lat) > 90 || Math.abs(lon) > 180) {
            return undefined;
        }
        const icaoStruct = parseIcaoStringV2(parts[0]);
        if (icaoStruct === null || icaoStruct.region !== USER_WAYPOINT || !ICAO.isValueFacility(icaoStruct)) {
            return undefined;
        }
        return {
            icao: parts[0],
            icaoStruct,
            name: '',
            lat,
            lon,
            region: icaoStruct.region,
            city: '',
            isTemporary: false,
            userFacilityType: UserFacilityType.LAT_LONG,
        };
    }
}
