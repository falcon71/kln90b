import {expect, MockInstance, onTestFailed, onTestFinished, vi} from 'vitest';
import {coreSimEnv} from '@klncore/testing/sim/install';
import {Aircraft, AircraftInit, AircraftOptions} from '@klncore/testing/flight/Aircraft';
import {navModeAutopilot, Pilot} from '@klncore/testing/flight/pilots';
import {World} from '@klncore/testing/flight/World';
import {LatLon} from '@klncore/testing/flight/geo';
import {FlightRecorder} from '@klncore/testing/flight/Recorder';
import {BootOptions, HeadlessUnit} from '../boot';
import {poweredUnit} from '../pages';
import {Screen} from '../render/screen';
import {PageProps} from '../../../src/pages/Page';
import {FrontPanel} from './FrontPanel';

/**
 * 16 Hz, the rate of the pilot's bank command. The aircraft itself is moved up to the time of every SimVar read
 * (Flight.catchUp, the KLN 90B's #457), so the position always belongs to the sim time it is read at. The fake timers
 * truncate the delay of a timer to whole milliseconds (62 ms); each step integrates the time that actually passed.
 */
const PHYSICS_STEP_MS = 1000 / 16;

/**
 * The panel of a flight that names none: a unit that does not read the indicator's course (Input.ObsSource 0), its
 * course set on the unit, as on the trainer. The aircraft sets GPS DRIVES NAV1 and never turns NAV 1's OBS, so a unit
 * that read it would take a course of 0: OBS mode would lay it, and `Adj Nav Crs to` (4-10, B-1) would list through
 * every flight in Leg mode. A flight of the read course passes READ_COURSE_PANEL and sets `Nav OBS:1`
 */
export const UNREAD_COURSE_PANEL = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><ObsSource>0</ObsSource></Input></Instrument></PlaneHTMLConfig>';

/** The panel of a unit that reads the course of the indicator (Input.ObsSource 1, NAV 1's OBS) */
export const READ_COURSE_PANEL = '<PlaneHTMLConfig><Instrument><Name>KLN89</Name><Input><ObsSource>1</ObsSource></Input></Instrument></PlaneHTMLConfig>';

const RECORDED_SIMVARS: [string, string][] = [
    ['GPS WP NEXT ID', 'string'], ['GPS WP DISTANCE', 'nautical miles'], ['GPS WP DESIRED TRACK', 'degrees'],
    ['GPS WP CROSS TRK', 'nautical miles'], ['GPS WP TRACK ANGLE ERROR', 'degrees'],
];

export interface FlightOptions extends Omit<BootOptions, 'facilities' | 'airspaces' | 'position' | 'engineRunning'> {
    world: World;
    aircraft: AircraftInit;
    aircraftOptions?: AircraftOptions;
    /** Default navModeAutopilot: the KLN 89 has no roll steering output yet */
    pilot?: Pilot;
}

/** The state of the navigation engine, as a flight test reads it */
export interface NavView {
    activeIdent: string | null;
    distNm: number | null;
    dtkTrue: number | null;
    xtkNm: number | null;
    toFrom: 'TO' | 'FROM' | null;
    waypointAlert: boolean;
    xtkScale: number;
}

interface MonitorFailure {
    t: number;
    name: string;
    detail: string;
}

/**
 * A simulated flight of the KLN 89: the headless unit, an aircraft, a pilot and the world, after the KLN 90B's Flight
 * (kln90b/test/harness/flight/Flight.ts). Time only moves in fly and flyUntil. The KLN 89 has no roll steering output,
 * so this flight has no coupled autopilot and boots without the heading input that autopilot needs; it has no jump.
 *
 * Monitors and the recorder sample once per simulated second, so they can miss a transient shorter than a second.
 */
export class Flight {
    public readonly recorder = new FlightRecorder();
    public readonly panel: FrontPanel;
    public pilot: Pilot;
    private readonly monitors: { name: string; check: (f: Flight) => true | string }[] = [];
    private readonly failures: MonitorFailure[] = [];
    private readonly startMs: number;
    /** Clock time up to which the aircraft has been integrated */
    private lastPhysicsMs = 0;
    /** The bank the pilot commanded at the last 16 Hz step, flown until the next one */
    private commandedBankDeg = 0;
    /** Set while catchUp runs: the pilot and the aircraft read SimVars, which must not start another catch-up */
    private catchingUp = false;

    private constructor(public readonly unit: HeadlessUnit, public readonly props: PageProps, public readonly world: World,
                        public readonly aircraft: Aircraft, pilot: Pilot, private readonly consoleErrors: MockInstance) {
        this.pilot = pilot;
        this.startMs = Date.now();
        this.panel = new FrontPanel(unit, props);
    }

    /**
     * Boots the unit powered, with the engine running and the receiver's fix at the aircraft's position (poweredUnit),
     * over the world's facilities, with UNREAD_COURSE_PANEL unless the options name a panel, and starts the aircraft and
     * the pilot. Call it inside a test: it registers onTestFailed, which binds the recorder to that test, and the output
     * is named after it.
     */
    public static async start(opts: FlightOptions): Promise<Flight> {
        const {world, aircraft, aircraftOptions, pilot, ...boot} = opts;
        const env = coreSimEnv();
        env.magvar = (lat, lon) => world.magvar(lat, lon);
        // Every console.error counts, also one logged while the unit starts up; it is passed on
        const consoleErrors = vi.spyOn(console, 'error');
        onTestFinished(() => {
            consoleErrors.mockRestore();
            env.magvar = () => 0;
        });
        const {unit, props} = await poweredUnit({
            ...boot,
            panelXml: boot.panelXml ?? UNREAD_COURSE_PANEL,
            facilities: world.all(), airspaces: world.airspaces(), position: {lat: aircraft.lat, lon: aircraft.lon},
        });
        const flight = new Flight(unit, props, world, new Aircraft(aircraft, aircraftOptions), pilot ?? navModeAutopilot(), consoleErrors);
        flight.installBuiltInMonitors();
        flight.installLoops();
        onTestFailed(() => {
            const name = expect.getState().currentTestName ?? 'flight';
            const base = flight.recorder.write(name, world.all().map(f => ({ident: f.icaoStruct.ident, lat: f.lat, lon: f.lon})));
            console.error(`Flight recorder written to ${base}.jsonl / .kml`);
        });
        if (!props.gps.isValid()) {
            throw new Error('Flight.start: the receiver has no fix');
        }
        return flight;
    }

    /** Seconds of simulated time since Flight.start */
    public get t(): number {
        return (Date.now() - this.startMs) / 1000;
    }

    public get sim() {
        return coreSimEnv().sim;
    }

    public get screen(): Screen {
        return this.unit.screen;
    }

    public get nav(): NavView {
        const n = this.props.memory.nav;
        return {
            activeIdent: n.activeWaypoint.getActiveWpt()?.icaoStruct.ident ?? null,
            distNm: n.distToActive,
            dtkTrue: n.desiredTrack,
            xtkNm: n.xtkToActive,
            toFrom: n.toFrom === null ? null : (n.toFrom ? 'TO' : 'FROM'),
            waypointAlert: n.waypointAlert,
            xtkScale: n.xtkScale,
        };
    }

    /**
     * Adds a check that runs once per simulated second. Return true when fine, otherwise a description. A check sees
     * the state at each whole second only, so a condition that comes and goes between two samples is not caught.
     */
    public monitor(name: string, check: (f: Flight) => true | string): void {
        this.monitors.push({name, check});
    }

    /** Runs every tick for the given simulated time. */
    public async fly(seconds: number): Promise<void> {
        await vi.advanceTimersByTimeAsync(seconds * 1000);
        this.throwIfFailed();
    }

    /**
     * Flies until the predicate holds, checked every `stepSeconds` (default 0.25, a display tick); returns the
     * simulated seconds it took.
     */
    public async flyUntil(predicate: () => boolean, o: { timeout: number; description: string; stepSeconds?: number }): Promise<number> {
        const t0 = Date.now();
        const stepMs = (o.stepSeconds ?? 0.25) * 1000;
        while (!predicate()) {
            if (Date.now() - t0 > o.timeout * 1000) {
                throw new Error(`flyUntil: "${o.description}" not reached within ${o.timeout} s\n${this.screen.text().join('\n')}`);
            }
            await vi.advanceTimersByTimeAsync(stepMs);
            this.throwIfFailed();
        }
        return (Date.now() - t0) / 1000;
    }

    /**
     * Moves the aircraft to `pos` at once, as a slew or a position set in the sim does: track, speed and altitude stay,
     * no time passes and no tick runs, so the next tick reads the new position.
     */
    public teleport(pos: LatLon): void {
        this.catchUp(); //The time before the teleport is flown from where the aircraft was
        this.aircraft.lat = pos.lat;
        this.aircraft.lon = pos.lon;
        this.aircraft.writeTo(coreSimEnv().sim, this.world.magvar(pos.lat, pos.lon));
    }

    private installLoops(): void {
        const sim = coreSimEnv().sim;
        this.lastPhysicsMs = Date.now();
        this.aircraft.writeTo(sim, this.world.magvar(this.aircraft.lat, this.aircraft.lon));
        sim.beforeRead = () => this.catchUp();
        setInterval(() => {
            this.catchUp();
            this.commandedBankDeg = this.pilot.commandedBank({sim, aircraft: this.aircraft});
        }, PHYSICS_STEP_MS);
        setInterval(() => this.everySecond(), 1000);
    }

    /**
     * Moves the aircraft from the last physics time up to now with the commanded bank and writes it to the sim. The sim
     * writes the position and the clock together, so a read of the position sees that of its own sim time
     */
    private catchUp(): void {
        const now = Date.now();
        if (this.catchingUp || now === this.lastPhysicsMs) {
            return;
        }
        this.catchingUp = true;
        try {
            this.aircraft.step((now - this.lastPhysicsMs) / 1000, this.commandedBankDeg);
            this.lastPhysicsMs = now;
            this.aircraft.writeTo(coreSimEnv().sim, this.world.magvar(this.aircraft.lat, this.aircraft.lon));
        } finally {
            this.catchingUp = false;
        }
    }

    private everySecond(): void {
        const sim = coreSimEnv().sim;
        this.catchUp();
        for (const m of this.monitors) {
            const result = m.check(this);
            if (result !== true) this.failures.push({t: this.t, name: m.name, detail: result});
        }
        const simvars: Record<string, number | string> = {};
        for (const [name, unit] of RECORDED_SIMVARS) {
            if (sim.has(name)) simvars[name] = sim.get(name, unit);
        }
        let screen: string;
        try {
            screen = this.screen.text().join('\n');
        } catch (e) {
            // A break of the screen's rules is a rendering bug; record it instead of throwing inside a timer
            screen = String(e);
            this.failures.push({t: this.t, name: 'screen readable', detail: screen});
        }
        const a = this.aircraft;
        this.recorder.record({
            t: this.t, lat: a.lat, lon: a.lon, altFt: a.altitudeFt, gs: a.groundspeedKt, track: a.trackTrue, bank: a.bankDeg,
            nav: {...this.nav}, simvars, screen,
        });
    }

    private installBuiltInMonitors(): void {
        this.monitor('no error page', f => f.unit.errors.length === 0 || `error published: ${f.unit.errors.map(String).join('; ')}`);
        this.monitor('no SimVar unit errors', () => coreSimEnv().sim.errors.length === 0 || coreSimEnv().sim.errors.join('; '));
        this.monitor('no console.error', f => f.consoleErrors.mock.calls.length === 0
            || `${f.consoleErrors.mock.calls.length} console.error call(s): ${f.consoleErrors.mock.calls.map(c => c.map(String).join(' ')).join('; ')}`);
        this.monitor('GPS outputs finite', () => {
            for (const name of ['GPS WP DISTANCE', 'GPS WP DESIRED TRACK', 'GPS WP CROSS TRK', 'GPS GROUND SPEED']) {
                const w = coreSimEnv().sim.lastWrite(name);
                if (w !== undefined && typeof w.value === 'number' && !Number.isFinite(w.value)) return `${name} = ${w.value}`;
            }
            return true;
        });
    }

    private throwIfFailed(): void {
        if (this.failures.length > 0) {
            const lines = this.failures.slice(0, 5).map(f => `t=${f.t.toFixed(0)} s ${f.name}: ${f.detail}`);
            throw new Error(`Flight monitors failed:\n${lines.join('\n')}`);
        }
    }
}
