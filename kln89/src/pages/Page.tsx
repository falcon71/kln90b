import {ComponentProps, EventBus, VNode} from "@microsoft/msfs-sdk";
import type {PageManager} from "./PageManager";
import {KLN89BUserSettings} from "../settings/KLN89BUserSettings";
import {KLN89BPlaneSettings} from "../settings/KLN89BPlaneSettings";
import {Hardware} from "../Hardware";
import {VolatileMemory} from "../data/VolatileMemory";
import {UnitFormat} from "../data/UnitFormat";
import {Clock} from "../data/Clock";
import {Timezones} from "../data/Timezones";
import {SidStar} from "@klncore/data/navdata/SidStar";
import {ReferenceAirportSearch} from "../data/navdata/ReferenceAirport";
import {Airdata} from "@klncore/inputs/Airdata";
import {FuelComputer} from "@klncore/inputs/FuelComputer";
import {BusMonitor} from "../data/BusMonitor";
import {EmergencyBattery} from "../data/EmergencyBattery";
import {IndicatorInputs} from "@klncore/inputs/IndicatorInputs";
import {Database} from "@klncore/data/navdata/Database";
import {KLNFacilityLoader} from "@klncore/data/navdata/KLNFacilityLoader";
import {KLNFacilityRepository} from "@klncore/data/navdata/KLNFacilityRepository";
import {GPS} from "@klncore/gps/Gps";
import {Scanlists} from "@klncore/data/navdata/Scanlist";
import {KLN89BMagvar} from "../data/navdata/KLN89BMagvar";
import {NearestVor} from "../data/navdata/NearestVor";
import {NearestUtils} from "@klncore/data/navdata/NearestUtils";
import {NearestLists} from "../data/navdata/NearestLists";
import {NearestSuaList} from "../data/navdata/NearestSuaList";
import {NearestCenter} from "../data/navdata/NearestCenter";
import {RemarksManager} from "@klncore/settings/RemarksManager";
import {ModeController} from "@klncore/services/ModeController";
import {MessageHandler} from "@klncore/data/MessageHandler";
import {KLN89BNavOutputs} from "../data/NavOutputs";
import {AudioGenerator} from "@klncore/services/AudioGenerator";
import {Vnav} from "../data/Vnav";
import {MSA} from "@klncore/services/MSA";
import {AltitudeMinimums} from "../data/AltitudeMinimums";
import {Trip} from "../data/Trip";
import {CalTimers} from "../data/CalTimers";
import {RaimPredictionSeries} from "@klncore/gps/RaimPredictionSeries";

/**
 * State and services available to all pages: the one services bag, as on the KLN 90B. Every session adds to it.
 */
export interface PageProps extends ComponentProps {
    bus: EventBus;
    userSettings: KLN89BUserSettings;
    planeSettings: KLN89BPlaneSettings;
    pageManager: PageManager;
    hardware: Hardware;
    memory: VolatileMemory;
    unitFormat: UnitFormat;
    clock: Clock;
    timezones: Timezones;
    airdata: Airdata;
    /** The core's fuel computer: the fuel on board, the flows and the fuel used; built at the boot */
    fuelComputer: FuelComputer;
    /** The bus voltage monitor: the last reading for SET 10 and the low voltage message */
    busMonitor: BusMonitor;
    /** The aircraft's emergency battery: its message and the count of the power-off prompt (#711) */
    emergencyBattery: EmergencyBattery;
    indicator: IndicatorInputs;
    database: Database;
    facilityLoader: KLNFacilityLoader;
    /** The core's converter of the sim's procedures to legs, with the KLN 89's names */
    sidstar: SidStar;
    /** The core's repository of the user waypoints, the one facilityLoader reads them from; a change of it is saved */
    facilityRepository: KLNFacilityRepository;
    referenceAirport: ReferenceAirportSearch;
    /** The receiver of the core: the position, the clock behind `clock`, the satellites */
    readonly gps: GPS;
    /** The core's RAIM prediction of OTH 3 over the receiver's prediction context, one prediction per calculation tick */
    raimSeries: RaimPredictionSeries;
    /** The scan lists of the airports, VORs, NDBs, intersections and user waypoints */
    scanlists: Scanlists;
    /** The unit's variation at the receiver's position: Auto or the pilot's manual value (4-46, 4-47) */
    magvar: KLN89BMagvar;
    nearestVor: NearestVor;
    /** The airport remarks (3-50, 3-51) */
    remarks: RemarksManager;
    /** The core's nearest searches; the airport pages use only getAirspacesAt */
    nearestUtils: NearestUtils;
    /** The nearest airports, VORs, NDBs, intersections and user waypoints (3-26) */
    nearestLists: NearestLists;
    /** The five nearest special use airspaces (3-30), with the adaptive radius of their search */
    nearestSua: NearestSuaList;
    /** The Center at the present position (3-32), searched in the background */
    nearestCenter: NearestCenter;
    /** The core's mode controller of the navigation engine; the engine's state is `memory.nav` */
    modeController: ModeController;
    /** The messages of the message page, ticked after the navigation engine and cleared at every power-off */
    messageHandler: MessageHandler;
    /** The outputs of the navigation engine to the aircraft, each on the port of its interface (`Interconnect`) */
    outputs: KLN89BNavOutputs;
    /** The core's tone generator of the altitude alert; it plays nothing without Output.AltitudeAlertEnabled */
    audio: AudioGenerator;
    /** ALT 2's VNAV (4-17 to 4-21); its state is `memory.vnav` */
    vnav: Vnav;
    /** The core's grid of the minimum safe altitudes, loaded in the background at the boot (3-59) */
    msa: MSA;
    /** ALT 1's MSA and ESA, computed in the calculation tick while ALT 1 asks for them (3-59) */
    altitudeMinimums: AltitudeMinimums;
    /** The trip CAL 1 and CAL 2 share, computed while either page asks (4-21 to 4-25) */
    trip: Trip;
    /** CAL 3's alarm and elapsed time, a calculation tickable over `memory.cal` (4-25, 4-26) */
    calTimers: CalTimers;
}

/**
 * A full screen: NullPage or MainPage
 */
export interface Page extends UiElement {
    onInteractionEvent(evt: string): boolean;
}

export declare type UiElementRecord = Record<any, UiElement>;

export type ChildMap = {
    [id: string]: UiElement;
}

/**
 * Children of an element. Allow accessing children using the get method.
 */
export class UIElementChildren<T extends UiElementRecord> {
    private readonly children: ChildMap = {};


    constructor(children: ChildMap) {
        this.children = children;
    }

    /**
     * Converts a list of elements
     * @param list
     */
    static forList(list: UiElement[]): UIElementChildren<any> {
        const listMap = list.reduce((acc: { [key: string]: UiElement }, curr, idx) => (acc["i" + idx] = curr, acc), {});
        return new UIElementChildren<any>(listMap);
    }

    public get<K extends keyof T & string>(key: K): T[K] {

        // @ts-ignore
        return this.children[key];
    }

    public set<K extends keyof T & string>(key: K, child: T[K]) {
        this.children[key] = child;
    }

    public walk(fn: (el: UiElement) => void) {
        for (const name in this.children) {
            const child = this.children[name];
            fn(child);
            child.children.walk(fn);
        }
    }

    public getallFlat(): UiElement[] {
        const flatChildren = [];
        for (const name in this.children) {
            const child = this.children[name];
            flatChildren.push(child, ...child.children.getallFlat());
        }
        return flatChildren;
    }

    public getall(): UiElement[] {
        const children = [];
        for (const name in this.children) {
            const child = this.children[name];
            children.push(child);
        }
        return children;
    }

}

export const NO_CHILDREN = new UIElementChildren({});

/**
 * An element that can be rendered. Interactive elements implement the interface Field
 */
export interface UiElement {

    readonly children: UIElementChildren<any>;

    tick(blink: boolean): void;

    render(): VNode | null;
}
