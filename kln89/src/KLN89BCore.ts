import {EventBus, HEventPublisher, SimVarValueType, UserSettingManager} from "@microsoft/msfs-sdk";
import {PowerSupply} from "@klncore/PowerSupply";
import {TickController} from "@klncore/TickController";
import {ErrorEvent} from "@klncore/ErrorEvent";
import {PanelXmlErrorEvent} from "./controls/PanelXmlErrorPage";
import {KLN89BPlatform} from "./KLN89BPlatform";
import {KLN89BUserSettings, KLN89BUserSettingsTypes, saveKey} from "./settings/KLN89BUserSettings";
import {KLN89BSettingSaveManager} from "./settings/KLN89BUserSettingsSaverManager";
import {KLN89BPlaneSettingsParser} from "./settings/KLN89BPlaneSettings";
import {PageProps} from "./pages/Page";
import {PageManager} from "./pages/PageManager";
import {NullPage} from "./pages/NullPage";
import {Hardware} from "./Hardware";
import {VolatileMemory} from "./data/VolatileMemory";
import {UnitFormat} from "./data/UnitFormat";
import {ReceiverClock} from "./data/ReceiverClock";
import {Timezones} from "./data/Timezones";
import {ReferenceAirportSearch} from "./data/navdata/ReferenceAirport";
import {Interconnect} from "./Interconnect";
import {InputsTick} from "./InputsTick";
import {MAX_USER_WAYPOINTS} from "./settings/KLN89BUserWaypoints";
import {Airdata} from "@klncore/inputs/Airdata";
import {IndicatorInputs} from "@klncore/inputs/IndicatorInputs";
import {Database} from "@klncore/data/navdata/Database";
import {KLNFacilityLoader} from "@klncore/data/navdata/KLNFacilityLoader";
import {KLNFacilityRepository} from "@klncore/data/navdata/KLNFacilityRepository";
import {FACILITY_INITIALIZATION, HANG_TIME_MS, PendingCall, PendingCalls, trackFacilityClient} from "@klncore/services/PendingCalls";
import {GPS} from "@klncore/gps/Gps";
import {NO_RECEIVER_FAILURES} from "@klncore/gps/failures/ReceiverFailureSource";
import {PowerEvent} from "@klncore/PowerEvent";
import {INSTRUMENT_PATH} from "./BorrowedIdentity";
import {LVAR_POWER} from "./LVars";
import {VERSION} from "./Version";
import {
    EVT_INNER_LEFT,
    EVT_INNER_RIGHT,
    EVT_POWER,
    EVT_POWER_OFF,
    EVT_POWER_ON,
    EVT_SCAN,
    EVT_SCAN_LEFT,
    EVT_SCAN_RIGHT,
} from "./HEvents";

/** How often the pending facility calls are looked at, in ms */
const PENDING_CHECK_MS = 1000;

export interface PropsReadyEvent {
    propsReady: PageProps;
}

/**
 * The instrument without the sim's BaseInstrument lifecycle: the services, the pages and the tick loops. KLN89B (the
 * BaseInstrument) and the tests create one of these.
 */
export class KLN89BCore {
    public readonly bus = new EventBus();
    public readonly pageManager: PageManager;

    private readonly userSettings: KLN89BUserSettings;
    private readonly settingSaveManager: KLN89BSettingSaveManager;
    private readonly hEventPublisher: HEventPublisher;
    private readonly hardware: Hardware = new Hardware();
    private powerSupply: PowerSupply | undefined;
    private tickController: TickController | undefined;
    /** The facility calls the boot starts, so that a call that hangs can be named (#416) */
    private readonly pendingCalls = new PendingCalls();

    /**
     * @param platform What the unit needs from outside the sim's globals
     */
    constructor(private readonly platform: KLN89BPlatform) {
        this.userSettings = new KLN89BUserSettings(this.bus);
        this.settingSaveManager = new KLN89BSettingSaveManager(this.bus, this.userSettings);
        const key = saveKey(SimVar.GetSimVarValue('ATC MODEL', SimVarValueType.String));
        console.log(key);
        this.settingSaveManager.load(key);
        this.settingSaveManager.startAutoSave(key);

        this.hEventPublisher = new HEventPublisher(this.bus);

        this.pageManager = new PageManager();
    }

    /**
     * Builds the services. The aircraft configuration is not available before BaseInstrument.Init.
     * @param xmlConfig the panel.xml of the aircraft, or null without one
     */
    public init(xmlConfig: Document | null): Promise<void> {
        return this.asyncInit(xmlConfig).catch(e => {
            console.error(e);
            this.bus.getPublisher<ErrorEvent>().pub("error", e);
        });
    }

    public onInteractionEvent(args: string[]): void {
        try {
            let evt = args[0];

            //The inner knob pulled out scans (3-23)
            if (this.hardware.isScanPulled) {
                switch (evt) {
                    case EVT_INNER_LEFT:
                        evt = EVT_SCAN_LEFT;
                        break;
                    case EVT_INNER_RIGHT:
                        evt = EVT_SCAN_RIGHT;
                        break;
                    case EVT_SCAN:
                        this.hardware.setScanPulled(false);
                        break;
                }
            } else if (evt === EVT_SCAN) {
                this.hardware.setScanPulled(true);
            }
            console.log(args[0], evt);

            this.hEventPublisher.dispatchHEvent([evt]);
            this.pageManager.onInteractionEvent(evt);
        } catch (e) {
            this.reportError(e);
        }
    }

    /**
     * Logs an exception and publishes it on the error topic, so that the error page shows it
     */
    private reportError(e: unknown): void {
        console.error(e);
        if (e instanceof Error) {
            this.bus.getPublisher<ErrorEvent>().pub("error", e);
        }
    }

    /**
     * The sim's facility database can leave a call pending forever, its initialization or a later search. The boot does
     * not wait for the initialization: the facility calls wait for it themselves, and a page that needs one stays
     * blank. A call pending for more than HANG_TIME_MS is logged once, because the KLN 89 shows no text for it (no
     * source has one, spec of session 2, section 11). A timer of its own looks, since the calculation tick runs only
     * while the unit is powered and the initialization can hang with the unit off.
     */
    private watchPendingCalls(): void {
        const logged = new Set<PendingCall>();
        setInterval(() => {
            const now = Date.now();
            for (const call of this.pendingCalls.pending()) {
                if (now - call.started > HANG_TIME_MS && !logged.has(call)) {
                    logged.add(call);
                    console.error(call.description === FACILITY_INITIALIZATION ?
                        `The facility database does not initialize; pending for more than ${HANG_TIME_MS / 1000} s` :
                        `The call ${call.description} does not return; pending for more than ${HANG_TIME_MS / 1000} s`);
                }
            }
        }, PENDING_CHECK_MS);
    }

    private async asyncInit(xmlConfig: Document | null): Promise<void> {
        const planeSettingsParser = new KLN89BPlaneSettingsParser();
        const planeSettings = planeSettingsParser.parsePlaneSettings(xmlConfig);

        this.pageManager.Init(this.bus);
        //The page that shows the problems exists only after Init
        if (planeSettingsParser.problems.length > 0) {
            this.bus.getPublisher<PanelXmlErrorEvent>().pub("panelXmlErrors", [...planeSettingsParser.problems]);
        }

        const memory = new VolatileMemory();
        //Through the interface: its type parameter is covariant, the class's is not, so only the interface widens to the core's settings
        const userSettingManager: UserSettingManager<KLN89BUserSettingsTypes> = this.userSettings;
        const interconnect = new Interconnect();
        const airdata = new Airdata(userSettingManager, planeSettings, interconnect);
        const indicator = new IndicatorInputs(planeSettings, interconnect);

        //The receiver, as the KLN 90B's SensorsIn builds it. Before the power supply, which publishes no power event
        //before it exists, so that the receiver's own handler of the power event always finds it built
        const gps = new GPS(this.bus, userSettingManager, {
            ephemerisUrl: `coui://${INSTRUMENT_PATH}/Assets/gps_ephemeris.json`,
            sbasUrl: `coui://${INSTRUMENT_PATH}/Assets/gps_sbas.json`,
            takeHomeMode: false, //No take-home mode (4-48; kln89/CLAUDE.md)
            gpsAltitude: true, //OTH 1 shows the GPS altitude (3-62, 3-63)
        }, {
            //The KLN 89 has neither of the two messages of the KLN 90B (its appendix B has no counterpart of KLN 90B B-3
            //and B-4), so the receiver's events tell the pilot nothing
            onSystemTimeUpdated: () => undefined,
            onPositionDiffers: () => undefined,
        },
        //The altitude input is a measurement of the GPS solution (KLN 90B 5-29). Airdata reports none, null, until its
        //first tick and without a pressure altitude, as on the KLN 90B
        () => airdata.getIndicatedAlt(),
        this.platform.createGpsMeasurement(), this.platform.createAntennaAttitude(), this.platform.createSignalRandom(),
        //Nothing fails before the failure system comes, after the first release (kln89/CLAUDE.md)
        NO_RECEIVER_FAILURES);
        //After the receiver's own handler, as the KLN 90B's Sensors does: the receiver has carried its clock over the time
        //off first, and its reset saves the clock and the position
        this.bus.getSubscriber<PowerEvent>().on("powerEvent").handle(() => gps.reset());

        const clock = new ReceiverClock(gps);
        const facilityRepository = KLNFacilityRepository.getRepository(this.bus, MAX_USER_WAYPOINTS);
        const facilityLoader = new KLNFacilityLoader(
            trackFacilityClient(this.platform.facilityClient(this.bus), this.pendingCalls),
            facilityRepository,
        );
        this.watchPendingCalls();

        const props: PageProps = {
            bus: this.bus,
            userSettings: this.userSettings,
            planeSettings: planeSettings,
            pageManager: this.pageManager,
            hardware: this.hardware,
            memory: memory,
            unitFormat: new UnitFormat(userSettingManager),
            clock: clock,
            timezones: new Timezones(userSettingManager),
            airdata: airdata,
            indicator: indicator,
            database: new Database(() => clock.now()),
            facilityLoader: facilityLoader,
            referenceAirport: new ReferenceAirportSearch(facilityLoader),
            gps: gps,
        };

        //Set only around the power supply's forced power-on of a start with the engine running, so that this one power-on
        //skips the start-up; a later power-on by the knob runs it
        let forcingReadyToUse = false;
        this.powerSupply = new PowerSupply({
            bus: this.bus,
            userSettings: userSettingManager,
            events: {toggle: EVT_POWER, on: EVT_POWER_ON, off: EVT_POWER_OFF},
            //The position of the power knob, borrowed for an aircraft built for the KLN 90B (LVars.ts)
            powerLVar: LVAR_POWER,
            //Nothing fails before the failure system comes, after the first release (kln89/CLAUDE.md)
            batteryFailed: () => false,
            //The power supply calls back from its handler of the bus, and the bus only logs what a handler throws, so
            //both callbacks publish their errors themselves
            //The memory first: the first page must not be built on what the last power-on left
            onPowerOn: evt => {
                try {
                    memory.reset(evt);
                    if (forcingReadyToUse) {
                        //The start with the engine running: the frame at once, no start-up page (spec of session 2,
                        //section 4, as the KLN 90B's KLN90BCore does)
                        this.pageManager.startMainPage(props);
                    } else {
                        this.pageManager.startPowerOn(props);
                    }
                } catch (e) {
                    this.reportError(e);
                }
            },
            onPowerOff: () => {
                try {
                    this.pageManager.setCurrentPage(NullPage, {});
                } catch (e) {
                    this.reportError(e);
                }
            },
        });

        //The display tick of 250 ms is the KLN 90B's; the KLN 89B is assumed to have the same (TickController.ts)
        this.tickController = new TickController(this.bus, [this.pageManager], [new InputsTick(indicator, gps, airdata)], []);

        this.hEventPublisher.startPublish();
        console.log(`KLN 89B ${VERSION} ready`);

        //A flight that is not loaded cold and dark starts with the unit on and its start-up done, as the KLN 90B does
        //(KLN90BCore.isForceReadyToUse): read once, at the instrument's init (spec of session 2, section 4)
        if (SimVar.GetSimVarValue("ENG COMBUSTION:1", SimVarValueType.Bool)) {
            forcingReadyToUse = true;
            try {
                this.powerSupply.forceReadyToUse();
            } finally {
                forcingReadyToUse = false;
            }
            //The receiver is forced to a fix, as the KLN 90B's welcome page forces it, and accepts it without the
            //transition. Only after the power-on has returned: its power event resets the receiver and cancels a
            //forced acquisition asked before. The SDK delays it until the satellites are loaded
            gps.gpsSatComputer.acquireAndUseSatellites();
        }

        this.bus.getPublisher<PropsReadyEvent>().pub("propsReady", props);
    }
}
