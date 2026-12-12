import {EventBus, Facility, FacilityType, ICAO, IcaoValue, UserSettingManager} from "@microsoft/msfs-sdk";
import {reportErrors} from "@klncore/ErrorEvent";
import {SavedWaypoint} from "@klncore/data/SavedWaypoint";
import {isUserWaypoint} from "@klncore/data/navdata/IcaoBuilder";
import {isInDatabase} from "@klncore/data/navdata/DatabaseVor";
import {KLNFacilityLoader} from "@klncore/data/navdata/KLNFacilityLoader";
import {Scanlist, Scanlists} from "@klncore/data/navdata/Scanlist";
import {KLN89BUserSettingsTypes} from "../settings/KLN89BUserSettings";
import {VolatileMemory, WaypointPageState} from "./VolatileMemory";

/** The waypoint types of the waypoint pages */
export type WaypointKind = 'apt' | 'vor' | 'ndb' | 'int' | 'usr';

/** The setting that keeps a type's last waypoint over a power cycle, as a V2 ICAO string */
export type LastWaypointSetting = 'lastApt' | 'lastVor' | 'lastNdb' | 'lastInt' | 'lastUsr';

/** What makes a waypoint one of a type's pages */
export interface WaypointKindRule {
    readonly setting: LastWaypointSetting;
    readonly facilityType: FacilityType;
    /**
     * Whether a waypoint of the facility type may show on the type's pages: the APT pages show only the airports of the
     * database, the VOR pages only its VORs (no localizer, no TACAN, #489). The page idents (AirportSelector,
     * VorSelector) ask the same
     */
    isValid(facility: Facility): boolean;
}

export const WAYPOINT_KINDS: Readonly<Record<WaypointKind, WaypointKindRule>> = {
    apt: {setting: 'lastApt', facilityType: FacilityType.Airport, isValid: facility => !isUserWaypoint(facility)},
    vor: {setting: 'lastVor', facilityType: FacilityType.VOR, isValid: facility => isInDatabase(facility)},
    ndb: {setting: 'lastNdb', facilityType: FacilityType.NDB, isValid: () => true},
    int: {setting: 'lastInt', facilityType: FacilityType.Intersection, isValid: () => true},
    usr: {setting: 'lastUsr', facilityType: FacilityType.USR, isValid: () => true},
};

/** Whether the waypoint is one of the type's: its facility type, and the type's own rule */
export function isOfKind(kind: WaypointKind, facility: Facility): boolean {
    const rule = WAYPOINT_KINDS[kind];
    return ICAO.getFacilityTypeFromValue(facility.icaoStruct) === rule.facilityType && rule.isValid(facility);
}

/** A state that nothing has filled yet: no waypoint, no typed ident, nothing matched before */
export function isFresh(state: WaypointPageState): boolean {
    return state.facility === null && state.ident === '' && state.lastMatch === null;
}

/**
 * The first half of the rule for a type's first waypoint after a power-on, which the preload and the page share: the
 * saved last waypoint when it loads and is one of the type's, else null. Never rejects
 * @param saved the type's last waypoint
 * @param loader the facility loader
 * @param accepts whether a waypoint is one of the type's
 * @param isCurrent whether the load is still wanted: only then is a saved waypoint that does not resolve cleared
 * (SavedWaypoint.restore)
 */
export async function restoreSavedWaypoint<T extends Facility>(saved: SavedWaypoint<T>, loader: KLNFacilityLoader,
                                                               accepts: (facility: Facility) => boolean,
                                                               isCurrent: () => boolean): Promise<T | null> {
    const facility = await saved.restore(loader, isCurrent);
    return facility !== null && accepts(facility) ? facility : null;
}

/**
 * The second half of the rule: the scan list's first entry as one of the type's waypoints, or null when it does not
 * load as one
 */
export async function loadListEntry<T extends Facility>(icao: IcaoValue, loader: KLNFacilityLoader,
                                                        accepts: (facility: Facility) => boolean): Promise<T | null> {
    const facility = await loader.tryGetFacility(ICAO.getFacilityTypeFromValue(icao), icao);
    return facility !== null && accepts(facility) ? facility as Facility as T : null;
}

/**
 * Loads the last waypoint of each waypoint type at every power-on, into the type's state in the volatile memory, so
 * that a waypoint page shows its waypoint from its first display tick (the maintainer's sim check, 2026-12-07: the
 * page showed dashes for about a second when it loaded its waypoint only when it was first shown). The rule is the
 * page's (WaypointPage.restore): the saved last waypoint when it loads and is of the type, else the scan list's first
 * entry once the list has answered, else nothing.
 *
 * An answer changes a state only while the state is fresh (the pilot has changed nothing on the type's pages) and while
 * the power-on that asked is the current one: a later power-on or a power-off drops it. The page keeps its own load as
 * the fallback for a type whose preload has not answered when it is first shown.
 */
export class LastWaypoints {
    /** Counts the power-ons and power-offs, so that an answer of an earlier one changes nothing */
    private generation = 0;

    constructor(private readonly settings: UserSettingManager<KLN89BUserSettingsTypes>,
                private readonly loader: KLNFacilityLoader,
                private readonly memory: VolatileMemory,
                private readonly scanlists: Scanlists,
                private readonly bus: EventBus) {
    }

    /**
     * Starts the loads, after the memory reset of a power-on and after the other handlers of its power event
     * @param listInits the builds of the scan lists this power-on started, which answer with the list's first entry
     * @returns ends when each type's saved waypoint has answered, taken or not; the first entry of a type without one
     * may still load. Never rejects
     */
    public onPowerOn(listInits: Readonly<Record<WaypointKind, Promise<IcaoValue | null>>>): Promise<void> {
        const generation = ++this.generation;
        //The power event follows this call (PowerSupply's onPowerOn), and the core's TemporaryWaypointDeleter deletes in
        //it the temporary waypoints no plan uses (design of session 21, section 8). The repository answers a lookup at
        //once, so without the wait a saved temporary waypoint would be restored while it is deleted (the KLN 90B's
        //VolatileMemory.afterPowerEvent)
        return Promise.resolve().then(() => this.load(generation, listInits));
    }

    private load(generation: number, listInits: Readonly<Record<WaypointKind, Promise<IcaoValue | null>>>): Promise<void> {
        const savedLoads: Promise<void>[] = [];
        for (const kind of Object.keys(WAYPOINT_KINDS) as WaypointKind[]) {
            const saved = this.preloadSaved(kind, generation, listInits[kind]);
            savedLoads.push(saved.then(() => undefined, () => undefined));
            reportErrors(saved.then(taken => taken ? undefined : this.preloadFirstEntry(kind, generation, listInits[kind])), this.bus);
        }
        return Promise.all(savedLoads).then(() => undefined);
    }

    /** The unit is off: an answer that comes now changes nothing */
    public onPowerOff(): void {
        this.generation++;
    }

    /** @returns whether the saved waypoint loaded as one of the type's */
    private async preloadSaved(kind: WaypointKind, generation: number, listInit: Promise<IcaoValue | null>): Promise<boolean> {
        const facility = await restoreSavedWaypoint(this.saved(kind), this.loader, f => isOfKind(kind, f), () => generation === this.generation);
        if (facility === null) {
            return false;
        }
        this.fill(kind, generation, facility, listInit);
        return true;
    }

    private async preloadFirstEntry(kind: WaypointKind, generation: number, listInit: Promise<IcaoValue | null>): Promise<void> {
        //The boot reports a list that fails to build
        const first = await listInit.catch(() => null);
        if (first === null || generation !== this.generation) {
            return;
        }
        const facility = await loadListEntry(first, this.loader, f => isOfKind(kind, f));
        if (facility !== null) {
            this.fill(kind, generation, facility, listInit);
        }
    }

    /**
     * The waypoint becomes the type's, as the page's load makes it (WaypointPage.take), while the state is fresh and
     * the power-on current: saved as the last waypoint, and the scan synced once the list has answered to the waypoint
     * the state shows then (the build of the list starts its window at the list's first entry and so undoes an earlier
     * sync, and the page's own load waits for the list as well)
     */
    private fill(kind: WaypointKind, generation: number, facility: Facility, listInit: Promise<IcaoValue | null>): void {
        const state = this.state(kind);
        if (generation !== this.generation || !isFresh(state)) {
            return;
        }
        state.facility = facility;
        state.ident = facility.icaoStruct.ident;
        state.lastMatch = null;
        state.nearest = false;
        this.saved(kind).save(facility);
        //The waypoint the state shows then: the pilot may have chosen another one meanwhile, whose own sync the build
        //undid. Only after a build that succeeded: a sync searches, and the boot reports a build that fails
        listInit.then(() => {
            const shown = state.facility;
            if (generation === this.generation && shown !== null) {
                this.scanlist(kind).sync(shown.icaoStruct);
            }
        }, () => undefined);
    }

    private saved(kind: WaypointKind): SavedWaypoint<Facility> {
        const rule = WAYPOINT_KINDS[kind];
        return new SavedWaypoint<Facility>(this.settings.getSetting(rule.setting), [rule.facilityType]);
    }

    private state(kind: WaypointKind): WaypointPageState {
        switch (kind) {
            case 'apt':
                return this.memory.aptPage;
            case 'vor':
                return this.memory.vorPage;
            case 'ndb':
                return this.memory.ndbPage;
            case 'int':
                return this.memory.intPage;
            case 'usr':
                return this.memory.usrPage;
        }
    }

    private scanlist(kind: WaypointKind): Scanlist {
        switch (kind) {
            case 'apt':
                return this.scanlists.aptScanlist;
            case 'vor':
                return this.scanlists.vorScanlist;
            case 'ndb':
                return this.scanlists.ndbScanlist;
            case 'int':
                return this.scanlists.intScanlist;
            case 'usr':
                return this.scanlists.supScanlist;
        }
    }
}
