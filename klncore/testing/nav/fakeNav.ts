import {DefaultUserSettingManager, EventBus, Facility, GeoPoint, GPSPredictionContext, LatLonInterface} from '@microsoft/msfs-sdk';
import {NavGps, NavInputs, NavOutputs, NavSensors} from '../../src/data/navdata/NavSensors';
import {NavCalculator} from '../../src/data/navdata/NavCalculator';
import {KLNMagvar, MagvarState} from '../../src/data/navdata/KLNMagvar';
import {NavMode, NavState} from '../../src/data/NavState';
import {Flightplan, FlightplanSizes} from '../../src/data/flightplan/Flightplan';
import {ModeController} from '../../src/services/ModeController';
import {FastNavigation} from '../../src/services/FastNavigation';
import {CoreUserSettingsTypes} from '../../src/settings/CoreUserSettings';
import {NavPlaneSettings} from '../../src/settings/NavPlaneSettings';
import {GpsGeometry} from '../../src/gps/GpsSolution';
import {TimeStamp} from '../../src/data/Time';
import {Degrees, Knots, NauticalMiles, Seconds} from '../../src/data/Units';

/** The default sizes of the fake's FPL 0, the KLN 89's; the engine reads only the legs */
const FAKE_FLIGHTPLAN_SIZES: FlightplanSizes = {enRouteLegs: 20, fpl0Legs: 35};

/** The fake's GPS time: a fixed moment, 2022-06-01 12:00 UTC; the engine reads it only for the ETAs */
const FAKE_TIME = Date.UTC(2022, 5, 1, 12, 0, 0);

/**
 * A geometry with RAIM available for every alert limit (Raim.Available for 0.3 NM): six satellites and a small largest
 * slope. The engine reads it for the integrity output and the approach
 */
const GOOD_GEOMETRY: GpsGeometry = {
    valid: true,
    satellites: 6,
    altitudeAided: false,
    measurements: 6,
    hdop: 1,
    cNorth: 0.5,
    cEast: 0.5,
    epeNm: 0.01,
    maxSlope: 1,
};

/**
 * A GPS with a valid fix at a position the test sets, no failures and RAIM available. It has no prediction context: the
 * engine asks one only for the approach's RAIM prediction, which a test of the fake does not reach, and the getter
 * throws so that a test that does reach it fails loudly instead of predicting nothing
 */
export class StubGps implements NavGps {
    public readonly coords: GeoPoint;
    public readonly timeZulu = TimeStamp.create(FAKE_TIME);
    public readonly solution: GpsGeometry = GOOD_GEOMETRY;
    public readonly failures = {receiverErrors: {hostBlocked: false}};

    constructor(lat: number, lon: number, public groundspeed: Knots, public trackTrue: Degrees) {
        this.coords = new GeoPoint(lat, lon);
    }

    public get raimPrediction(): GPSPredictionContext {
        throw new Error('StubGps has no prediction context');
    }

    public getTrackTrueRespectingGroundspeed(): Degrees | null {
        return this.groundspeed >= 2 ? this.trackTrue : null;
    }

    public isValid(): boolean {
        return true;
    }

    public rangeErrorDetected(_halNm: number): boolean {
        return false;
    }
}

type OutputMethod = Exclude<keyof NavOutputs, 'obsOut'>;
type OutputArgs<K extends OutputMethod> = Parameters<NavOutputs[K]>;

/** The outputs of the navigation engine, recorded: every call of every output in the order of the calls */
export class RecordingNavOutputs implements NavOutputs {
    public obsOut: number | null = null;
    public readonly calls: { method: OutputMethod, args: unknown[] }[] = [];

    /** The arguments of the last call of an output, undefined before the first */
    public lastArgs<K extends OutputMethod>(method: K): OutputArgs<K> | undefined {
        for (let i = this.calls.length - 1; i >= 0; i--) {
            if (this.calls[i].method === method) {
                return this.calls[i].args as OutputArgs<K>;
            }
        }
        return undefined;
    }

    /** The first argument of the last call of an output, undefined before the first */
    public last<K extends OutputMethod>(method: K): OutputArgs<K>[0] | undefined {
        return this.lastArgs(method)?.[0];
    }

    private record(method: OutputMethod, args: unknown[]): void {
        this.calls.push({method, args});
    }

    setGpsOverriden(): void {
        this.record('setGpsOverriden', []);
    }

    setXTK(xtk: NauticalMiles | null, scaling: number): void {
        this.record('setXTK', [xtk, scaling]);
    }

    setCarriedXtk(xtk: NauticalMiles | null, scaling: NauticalMiles): void {
        this.record('setCarriedXtk', [xtk, scaling]);
    }

    setToFrom(toFrom: boolean | null, onArc: boolean): void {
        this.record('setToFrom', [toFrom, onArc]);
    }

    setObs(obsMag: number | null): void {
        this.obsOut = obsMag;
        this.record('setObs', [obsMag]);
    }

    setDesiredTrack(dtkTrue: Degrees | null, actualTrack: Degrees | null, magvar: Degrees): void {
        this.record('setDesiredTrack', [dtkTrue, actualTrack, magvar]);
    }

    setWpBearing(bearingForAP: Degrees | null, bearingToActive: Degrees | null, magvar: Degrees): void {
        this.record('setWpBearing', [bearingForAP, bearingToActive, magvar]);
    }

    setDistance(distance: NauticalMiles | null): void {
        this.record('setDistance', [distance]);
    }

    setWPTETE(ete: Seconds | null, eta: Seconds | null): void {
        this.record('setWPTETE', [ete, eta]);
    }

    setDestETE(ete: Seconds | null, eta: Seconds | null): void {
        this.record('setDestETE', [ete, eta]);
    }

    setPos(pos: LatLonInterface | null, speed: Knots | null, track: Degrees | null, magvar: Degrees, integrityWarning: boolean): void {
        this.record('setPos', [pos, speed, track, magvar, integrityWarning]);
    }

    setWPIndex(index: number, countTotal: number): void {
        this.record('setWPIndex', [index, countTotal]);
    }

    setNextWpt(wpt: Facility | null): void {
        this.record('setNextWpt', [wpt]);
    }

    setPrevWpt(wpt: Facility | null): void {
        this.record('setPrevWpt', [wpt]);
    }

    setMode(mode: NavMode, isSelfTestActive: boolean, writeObs: boolean, chosenScale: NauticalMiles): void {
        this.record('setMode', [mode, isSelfTestActive, writeObs, chosenScale]);
    }

    setAnnunTest(lightOn: boolean): void {
        this.record('setAnnunTest', [lightOn]);
    }
}

export interface FakeNavOptions {
    lat: number;
    lon: number;
    groundspeed: Knots;
    trackTrue: Degrees;
    /** The user setting turnAnticipation, false when left out */
    turnAnticipation?: boolean;
    /** The sizes of FPL 0, the fake's own when left out (a unit's sizes make a test of the room logic hold its limits) */
    sizes?: FlightplanSizes;
    /**
     * Builds the engine's variation over the aircraft's position and the fake's state; a plain KLNMagvar when left
     * out. A subclass lets a test hold which variation the engine asks
     */
    magvar?: (position: () => LatLonInterface, state: MagvarState) => KLNMagvar;
}

export interface FakeNav {
    /** The bus of the engine, on which the active waypoint publishes its changes */
    bus: EventBus;
    state: NavState;
    calculator: NavCalculator;
    modeController: ModeController;
    outputs: RecordingNavOutputs;
    gps: StubGps;
    /** The engine's variation, never ticked */
    magvar: KLNMagvar;

    /** Moves the aircraft; nothing is calculated until tick() */
    move(lat: number, lon: number): void;

    /** One calculation tick of the engine: the mode controller, then the calculation. No fast run and no ramp of the CDI scale comes with it */
    tick(): void;

    /** One run of the fast task, 0.1 s: the carried cross track and a ramp of the CDI scale (#643) */
    tickFast(): void;
}

/**
 * The navigation engine of the core over fake sensors, with no unit: a stub GPS, a recording of the outputs, no OBS
 * input, no air data, an empty FPL 0, no LEG/OBS switch and the variation 0 (the variation's tick is not run, also
 * for one the option `magvar` builds). The engine is driven tick by tick, the aircraft moved by the test
 */
export function fakeNav(options: FakeNavOptions): FakeNav {
    const bus = new EventBus();
    const settings = new DefaultUserSettingManager<CoreUserSettingsTypes>(bus, [
        {name: 'activeWaypoint', defaultValue: ''},
        {name: 'turnAnticipation', defaultValue: options.turnAnticipation ?? false},
    ]);
    const gps = new StubGps(options.lat, options.lon, options.groundspeed, options.trackTrue);
    const inputs: NavInputs = {gps, obsMag: null, airdata: {pressureAltitude: null}};
    const outputs = new RecordingNavOutputs();
    const sensors: NavSensors = {in: inputs, out: outputs};
    const planeSettings: NavPlaneSettings = {output: {obsTarget: 0}, input: {externalSwitches: {legObsSwitchInstalled: false}}};

    const fpl0 = new Flightplan(0, [], bus, options.sizes ?? FAKE_FLIGHTPLAN_SIZES);
    const state = new NavState(bus, settings, sensors, fpl0, null);
    const magvarState: MagvarState = {userMagvar: 0, obsWaypoint: () => null};
    const magvar = options.magvar !== undefined ? options.magvar(() => gps.coords, magvarState) : new KLNMagvar(() => gps.coords, magvarState);
    const modeController = new ModeController(bus, state, fpl0, planeSettings, sensors, magvar);
    const fastNavigation = new FastNavigation(state, outputs);
    const calculator = new NavCalculator(sensors, state, magvar, settings, modeController, planeSettings);

    return {
        bus,
        state,
        calculator,
        modeController,
        outputs,
        gps,
        magvar,
        move(lat: number, lon: number): void {
            gps.coords.set(lat, lon);
        },
        tick(): void {
            modeController.tick();
            calculator.tick();
        },
        tickFast(): void {
            fastNavigation.tick();
        },
    };
}
