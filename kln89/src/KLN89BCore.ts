import {EventBus, Facility, HEventPublisher, SimVarValueType, UserSettingManager} from "@microsoft/msfs-sdk";
import {AudioGenerator} from "@klncore/services/AudioGenerator";
import {CalcTickable, TickController} from "@klncore/TickController";
import {BrightnessManager} from "./services/BrightnessManager";
import {ErrorEvent, reportErrors} from "@klncore/ErrorEvent";
import {PanelXmlErrorEvent} from "./controls/PanelXmlErrorPage";
import {KLN89BPlatform} from "./KLN89BPlatform";
import {KLN89BUserSettings, KLN89BUserSettingsTypes, saveKey} from "./settings/KLN89BUserSettings";
import {KLN89BSettingSaveManager} from "./settings/KLN89BUserSettingsSaverManager";
import {KLN89BUserRemarkSettings, REMARK_LINE_LENGTH, REMARK_SLOT_COUNT} from "./settings/KLN89BUserRemarkSettings";
import {RemarksManager, RemarkSettingsTypes} from "@klncore/settings/RemarksManager";
import {NearestLists} from "./data/navdata/NearestLists";
import {NearestStateTick} from "./data/navdata/NearestStates";
import {NearestSuaList} from "./data/navdata/NearestSuaList";
import {NearestCenter} from "./data/navdata/NearestCenter";
import {NearestUtils} from "@klncore/data/navdata/NearestUtils";
import {Approval, hasAltitudeInput, isBaroTransmitted, KLN89BPlaneSettings, KLN89BPlaneSettingsParser} from "./settings/KLN89BPlaneSettings";
import {PageProps} from "./pages/Page";
import {PageManager} from "./pages/PageManager";
import {Hardware} from "./Hardware";
import {VolatileMemory} from "./data/VolatileMemory";
import {UnitFormat} from "./data/UnitFormat";
import {ReceiverClock} from "./data/ReceiverClock";
import {Timezones} from "./data/Timezones";
import {ReferenceAirportSearch} from "./data/navdata/ReferenceAirport";
import {activeApproachAirport, KLN89BMagvar} from "./data/navdata/KLN89BMagvar";
import {NearestVor} from "./data/navdata/NearestVor";
import {Interconnect} from "./Interconnect";
import {InputsTick} from "./InputsTick";
import {AltAlert} from "@klncore/services/AltAlert";
import {SimVarSync} from "./SimVarSync";
import {KlnEfbSaver} from "@klncore/services/KlnEfbSaver";
import {KlnEfbLoader} from "@klncore/services/KlnEfbLoader";
import {TemporaryWaypointDeleter} from "@klncore/services/TemporaryWaypointDeleter";
import {WTFlightplanSync} from "@klncore/services/WTFlightplanSync";
import {kln89PlannerContent} from "./data/PlannerContent";
import {USR_DB_FULL} from "./data/UserWaypointCreation";
import {KLN89BUserWaypointSettings, KLN89BUserWaypointSettingsTypes, MAX_USER_WAYPOINTS} from "./settings/KLN89BUserWaypoints";
import {
    KLN89B_DELETED_MESSAGES,
    KLN89B_FLIGHTPLAN_COUNT,
    KLN89BUserFlightplanSettings,
    KLN89BUserFlightplanSettingsTypes,
} from "./settings/KLN89BUserFlightplans";
import {FlightplanStore, StoredFlightplans} from "@klncore/data/flightplan/FlightplanStore";
import {Flightplan} from "@klncore/data/flightplan/Flightplan";
import {UserWaypointPersistor} from "./settings/UserWaypointPersistor";
import {Airdata} from "@klncore/inputs/Airdata";
import {FuelComputer} from "@klncore/inputs/FuelComputer";
import {IndicatorInputs} from "@klncore/inputs/IndicatorInputs";
import {Database} from "@klncore/data/navdata/Database";
import {SidStar} from "@klncore/data/navdata/SidStar";
import {KLN89B_PROCEDURE_NAMES} from "./data/navdata/ApproachTexts";
import {KLNFacilityLoader} from "@klncore/data/navdata/KLNFacilityLoader";
import {KLNFacilityRepository} from "@klncore/data/navdata/KLNFacilityRepository";
import {Scanlists, ScanlistType} from "@klncore/data/navdata/Scanlist";
import {FACILITY_INITIALIZATION, HANG_TIME_MS, PendingCall, PendingCalls, trackFacilityClient} from "@klncore/services/PendingCalls";
import {GPS} from "@klncore/gps/Gps";
import {NO_RECEIVER_FAILURES} from "@klncore/gps/failures/ReceiverFailureSource";
import {PowerEvent, PowerEventData} from "@klncore/PowerEvent";
import {MessageHandler, OneTimeMessage} from "@klncore/data/MessageHandler";
import {restoreLastActiveWaypoint} from "@klncore/data/flightplan/LastActiveWaypoint";
import {INSTRUMENT_PATH} from "./BorrowedIdentity";
import {VERSION} from "./Version";
import {
    EVT_CLR,
    EVT_CURSOR,
    EVT_ENT,
    EVT_INNER_LEFT,
    EVT_INNER_RIGHT,
    EVT_KEY,
    EVT_KEYBOARD,
    EVT_OUTER_LEFT,
    EVT_OUTER_RIGHT,
    EVT_POWER,
    EVT_POWER_OFF,
    EVT_POWER_ON,
    EVT_SCAN,
    EVT_SCAN_LEFT,
    EVT_SCAN_RIGHT,
} from "./HEvents";
import {KeyboardEvents} from "./controls/PageContainer";
import {KLN89BNavOutputs} from "./data/NavOutputs";
import {KLN89B_FLIGHTPLAN_SIZES} from "./data/flightplan/KLN89BFlightplanSizes";
import {NavSensors} from "@klncore/data/navdata/NavSensors";
import {NavState} from "@klncore/data/NavState";
import {ModeController, ModeEvents} from "@klncore/services/ModeController";
import {NavCalculator} from "@klncore/data/navdata/NavCalculator";
import {Vnav} from "./data/Vnav";
import {VnavAlert} from "./data/VnavAlert";
import {MSA} from "@klncore/services/MSA";
import {AltitudeMinimums} from "./data/AltitudeMinimums";
import {NavEvents} from "@klncore/data/navdata/NavEvents";
import {ScratchpadMessage, showScratchpad} from "./controls/StatusColumn";
import {CourseMessage} from "./data/CourseMessage";
import {ModeMessages} from "./data/ModeMessages";
import {BusMonitor} from "./data/BusMonitor";
import {EmergencyBattery} from "./data/EmergencyBattery";
import {BatteryPowerSupply} from "./BatteryPowerSupply";
import {FlightTimer} from "./data/FlightTimer";
import {FastNavigation} from "@klncore/services/FastNavigation";
import {SignalOutputFillterTick} from "@klncore/services/SignalOutputFillterTick";
import {LastWaypoints} from "./data/LastWaypoints";
import {Trip} from "./data/Trip";
import {CalTimers} from "./data/CalTimers";
import {greatCircleNm} from "./data/ReferenceMeasure";
import {AirspaceAlert} from "@klncore/data/navdata/AirspaceAlert";
import {AreaCompletion} from "@klncore/data/navdata/AreaCompletion";
import {kln89AirspaceTexts} from "./data/navdata/AirspaceAlertTexts";
import {DatabaseOutOfDateMessage} from "@klncore/data/navdata/DatabaseOutOfDateMessage";
import {
    AprModeInhibitedMessage,
    BadGeometryApproachMessage,
    BadGeometryMessage,
    PressGpsAprMessage,
    RaimNotAvailableMessage,
} from "@klncore/data/ReceiverIntegrityMessages";
import {ArmGPSApproachMessage, IfRequiredSelectObsMessage, PressAltToSetBaroMessage} from "@klncore/data/ApproachMessages";
import {Alt1Page, Alt2Page} from "./pages/AltPage";
import {RaimPredictionSeries} from "@klncore/gps/RaimPredictionSeries";

/**
 * The key codes of the plus and the minus key of the main block, which the sim's KeyCode does not name. They are the
 * keys' Windows codes whatever the layout and whether Shift is held: on a US keyboard the plus key is the one of `=`
 */
const KEY_MAIN_PLUS = 187;
const KEY_MAIN_MINUS = 189;

/** The largest fuel on board, reserve and full fuel quantity: four digits (IM 2-62) */
const MAX_FUEL = 9999;

/** B-2: the data base message's text as the KLN 89 trainer's program has it (design of session 17, section 8) */
const DATABASE_OUTDATED_TEXT: readonly string[] = ['Data base Outdated', 'All Data Must Be', 'Confirmed Before Use'];
/** B-5: the RAIM message's text as the KLN 89 trainer's program has it */
const RAIM_NOT_AVAILABLE_TEXT: readonly string[] = ['RAIM Not Available', 'Cross Check Position'];
/** B-2: the geometry message's text as the KLN 89 trainer's program has it; OTH 1 shows the EPE (3-63) */
const BAD_GEOMETRY_TEXT: readonly string[] = ['Bad Satellite Geometry', 'See EPE on OTH 1 page'];
/*
 * The texts of the approach messages as the KLN 89 trainer's program has them (design of session 19a, section 11;
 * docs/kln89-trainer-data/2026-12-10/report-session-19a-approaches.md, section 6)
 */
/** B-1: the FAF ahead with the approach not armed */
const ARM_GPS_APPROACH_TEXT: readonly string[] = ['Arm GPS Approach'];
/** B-3, 5-15: a course reversal may be flown at the fix ahead */
const IF_REQUIRED_SELECT_OBS_TEXT: readonly string[] = ['If Required Select OBS'];
/** B-5, 5-10: asked at the arming */
const PRESS_ALT_TO_SET_BARO_TEXT: readonly string[] = ['Press ALT To Set Baro'];
/** B-2: RAIM lost in the approach active mode */
const BAD_GEOMETRY_APPROACH_TEXT: readonly string[] = ['Bad Satellite Geometry', 'And RAIM Not Available'];
/** B-5, 5-27: the approach active mode refused for RAIM. OTH 3 comes with session 19b */
const APR_MODE_INHIBITED_TEXT: readonly string[] = ['RAIM Not Available', 'APR Mode Inhibited', 'Predict RAIM on OTH 3'];
/** B-5, 5-29: the navigation flagged in the approach active mode; the program writes `for`, as B-5 does, where 5-29 has `For` */
const PRESS_GPS_APR_TEXT: readonly string[] = ['Press GPS APR for NAV'];

/** How often the pending facility calls are looked at, in ms */
const PENDING_CHECK_MS = 1000;

/**
 * How long, in ms, the boot of a start with the engine running waits at most for the saved last waypoints of the
 * waypoint pages (LastWaypoints), under the Power-On page. Shorter than HANG_TIME_MS, because a load that hangs here
 * fails nothing: the page loads its waypoint itself later. A boot that hung on the last active waypoint does not wait
 * here at all (a call of the builder, 2026-12-07)
 */
export const LAST_WAYPOINTS_WAIT_MS = 10000;

/**
 * The scan lists of the waypoint pages: `sup` is the user waypoints' list, which follows the repository through its sync
 * topic (spec of session 6, section 8)
 */
const SCANLIST_TYPES: readonly ScanlistType[] = ['apt', 'vor', 'ndb', 'int', 'sup'];

/** The scratchpad of OBS without an active waypoint (C-1; the KLN 89 trainer, 2026-12-08, section 12) */
const NO_ACTIVE_WAYPOINT: ScratchpadMessage = ['No Act', 'Wpt'];

/**
 * The scratchpad of the GPS APR switch without an approach in FPL 0 (appendix C; the trainer program's text, design of
 * session 19a, section 11). A unit not approved for approaches never has one, so its switch always shows this
 */
const NO_APPROACH: ScratchpadMessage = ['No Apr', 'In Fpl'];

/** What the boot restores from the storage before it builds the engine (KLN89BCore.restoreStoredData) */
interface RestoredData {
    /** The last active waypoint; null when none was stored, it is gone, or the restore hung */
    waypoint: Facility | null;
    /** The plans as their slots hold them; null when they were not read, a slot does not parse, or the restore hung */
    plans: StoredFlightplans | null;
    /** A plan slot does not parse */
    plansUnparsable: boolean;
    /** The restore did not answer within HANG_TIME_MS: the self test fails, and what answers later is dropped */
    hung: boolean;
}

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
    private readonly remarkSettings: UserSettingManager<RemarkSettingsTypes>;
    private readonly waypointSettings: UserSettingManager<KLN89BUserWaypointSettingsTypes>;
    private readonly flightplanSettings: UserSettingManager<KLN89BUserFlightplanSettingsTypes>;
    private readonly settingSaveManager: KLN89BSettingSaveManager;
    private readonly hEventPublisher: HEventPublisher;
    private readonly hardware: Hardware = new Hardware();
    private powerSupply: BatteryPowerSupply | undefined;
    private tickController: TickController | undefined;
    /** The tone generator of the altitude alert, built at the init; the sim reports the end of each tone to it */
    private audioGenerator: AudioGenerator | undefined;
    /** The poll of the aircraft's SimVars, built when the boot is done */
    private simVarSync: SimVarSync | undefined;
    /** The answer to the EFB's route request, built once the route manager has answered */
    private efbSaver: KlnEfbSaver | undefined;
    /** The import of the EFB's route into FPL 0, built once the route manager has answered */
    private efbLoader: KlnEfbLoader | undefined;
    /** The facility calls the boot starts, so that a call that hangs can be named (#416) */
    private readonly pendingCalls = new PendingCalls();
    /** The messages of the message page (spec of session 8b, section 7.1) */
    private readonly messageHandler = new MessageHandler();
    /** The boot hung: the power-on it held up, or the next one, fails its self test (spec of session 8b, section 7.6) */
    private selfTestFailurePending = false;

    /**
     * @param platform What the unit needs from outside the sim's globals
     */
    constructor(private readonly platform: KLN89BPlatform) {
        this.userSettings = new KLN89BUserSettings(this.bus);
        this.remarkSettings = KLN89BUserRemarkSettings.create(this.bus);
        this.waypointSettings = KLN89BUserWaypointSettings.getManager(this.bus);
        this.flightplanSettings = KLN89BUserFlightplanSettings.getManager(this.bus);
        this.settingSaveManager = new KLN89BSettingSaveManager(this.bus, this.userSettings, this.remarkSettings, this.waypointSettings,
            this.flightplanSettings);
        const key = saveKey(SimVar.GetSimVarValue('ATC MODEL', SimVarValueType.String));
        console.log(key);
        this.settingSaveManager.load(key);
        this.settingSaveManager.startAutoSave(key);

        this.hEventPublisher = new HEventPublisher(this.bus);

        this.pageManager = new PageManager();

        const keyboard = this.bus.getSubscriber<KeyboardEvents>();
        keyboard.on('keyboardKey').handle(keyCode => this.onKeyboardKey(keyCode));
        keyboard.on('keyboardClick').handle(() => this.onInteractionEvent([EVT_KEYBOARD]));
    }

    /**
     * The sim calls it when a sound the instrument asked for has played (KLN89B.onSoundEnd); the tone generator plays the
     * next tone of its pattern
     * @param soundEventId The sound that got played
     */
    public onSoundEnd(soundEventId: Name_Z): void {
        this.audioGenerator?.onSoundEnd(soundEventId);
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
            if (this.hardware.isDisabled) {
                //A unit taken out for hot swapping takes no input, the power events included (the KLN 90B's #138). The
                //keyboard is dispatched through here, so it is dropped as well
                return;
            }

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
            if (evt === EVT_KEYBOARD) {
                this.toggleKeyboard();
                return;
            }
            this.pageManager.onInteractionEvent(evt);
        } catch (e) {
            this.reportError(e);
        }
    }

    /**
     * The H event EVT_KEYBOARD and the left click on `*CRSR*` (spec of session 4, section 9; the KLN 90B's
     * KLN90BCore.toggleKeyboard with one mode). Keyboard mode on ends. Off, a cursor that is off is turned on first, as
     * CRSR would, and the mode then starts where the page has the cursor (MainPage.canStartKeyboard). Nothing happens, no
     * CRSR, and the page hears nothing of it: where no `*CRSR*` would show (MainPage.showsKeyboardMode: a full-screen page
     * and NAV 4, #636), while the unit is off or starts, and on a page that continues an entry without a cursor (the
     * approval of a waypoint, where CRSR would end the approval)
     */
    private toggleKeyboard(): void {
        const mainPage = this.pageManager.getMainPage();
        if (mainPage === null || !mainPage.showsKeyboardMode()) {
            return;
        }
        if (!this.pageManager.isKeyboardActive() && !mainPage.canStartKeyboard()) {
            if (mainPage.getPage().continuesEntry()) {
                return;
            }
            this.pageManager.onInteractionEvent(EVT_CURSOR);
        }
        this.pageManager.toggleKeyboard();
    }

    /**
     * A key pressed in keyboard mode, as the unit's event (the KLN 90B's KLN90BCore.handleKeyboardEvent with one mode):
     * Enter is ENT, Delete CLR, Page Up and Page Down the inner knob right and left, Home the outer knob right, End and
     * Backspace the outer knob left, and a letter, a digit of the number row or of the numpad the key event
     * `${EVT_KEY}:${key}` with the key in capitals. The plus and the minus key, of the main block and of the numpad, are
     * the keys `+` and `-`, for the sign of an offset (OffsetEditor), and the space bar the key ` `, the blank of a remark
     * line (RemarkEditor). Every other key does nothing. The event goes the way of an H event,
     * logged
     */
    private onKeyboardKey(keyCode: number): void {
        const evt = KLN89BCore.keyboardEvent(keyCode);
        if (evt !== null) {
            this.onInteractionEvent([evt]);
        }
    }

    private static keyboardEvent(keyCode: number): string | null {
        switch (keyCode) {
            case KeyCode.KEY_ENTER:
                return EVT_ENT;
            case KeyCode.KEY_DELETE:
                return EVT_CLR;
            case KeyCode.KEY_PAGE_UP:
                return EVT_INNER_RIGHT;
            case KeyCode.KEY_PAGE_DOWN:
                return EVT_INNER_LEFT;
            case KeyCode.KEY_HOME:
                return EVT_OUTER_RIGHT;
            case KeyCode.KEY_END:
            case KeyCode.KEY_BACK_SPACE:
                return EVT_OUTER_LEFT;
        }
        if (keyCode >= KeyCode.KEY_0 && keyCode <= KeyCode.KEY_9 || keyCode >= KeyCode.KEY_A && keyCode <= KeyCode.KEY_Z) {
            return `${EVT_KEY}:${String.fromCharCode(keyCode).toUpperCase()}`;
        }
        if (keyCode >= KeyCode.KEY_NUMPAD0 && keyCode <= KeyCode.KEY_NUMPAD9) {
            return `${EVT_KEY}:${keyCode - KeyCode.KEY_NUMPAD0}`;
        }
        if (keyCode === KeyCode.KEY_ADD || keyCode === KEY_MAIN_PLUS) {
            return `${EVT_KEY}:+`;
        }
        if (keyCode === KeyCode.KEY_SUBTRACT || keyCode === KEY_MAIN_MINUS) {
            return `${EVT_KEY}:-`;
        }
        if (keyCode === KeyCode.KEY_SPACE) {
            //The blank of a remark line (a call, spec of session 5, section 11); a field without the blank refuses it
            return `${EVT_KEY}: `;
        }
        return null;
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
     * The sim's facility database can leave a call pending forever, its initialization or a later search. The boot
     * waits for the restore of the last active waypoint, at most HANG_TIME_MS, and fails the self test when it hangs
     * (restoreLastActiveWaypoint); a start with the engine running whose restore did not hang also for the saved last
     * waypoints of the waypoint pages, at most LAST_WAYPOINTS_WAIT_MS, which fails nothing. Every other call is not
     * awaited, and a page that needs one stays blank. A call pending for more than HANG_TIME_MS is logged once, because
     * the KLN 89 shows no text for it (no source has one, spec of session 2, section 11). A timer of its own looks,
     * since the calculation tick runs only while the unit is powered and the initialization can hang with the unit off.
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
        this.hardware.setLVars(planeSettings.lvars);
        //#609: before the outputs exist, which claim the GPS SimVars at the boot and at the power-on of an engine-running
        //start: a unit that is disabled at the load leaves them to the other GPS. From the end of the boot SimVarSync polls it
        //Real unit: fictional, the unit is taken out of the aircraft for hot swapping
        this.hardware.isDisabled = !!SimVar.GetSimVarValue(planeSettings.lvars.DISABLE, SimVarValueType.Bool);

        this.pageManager.Init(this.bus);
        //The page that shows the problems exists only after Init
        if (planeSettingsParser.problems.length > 0) {
            this.bus.getPublisher<PanelXmlErrorEvent>().pub("panelXmlErrors", [...planeSettingsParser.problems]);
        }

        //Through the interface: its type parameter is covariant, the class's is not, so only the interface widens to the core's settings
        const userSettingManager: UserSettingManager<KLN89BUserSettingsTypes> = this.userSettings;
        const interconnect = new Interconnect(planeSettings);
        const airdata = new Airdata(userSettingManager, planeSettings, interconnect);
        const indicator = new IndicatorInputs(planeSettings, interconnect);
        const fuelComputer = new FuelComputer(planeSettings, interconnect, userSettingManager, {maxFob: MAX_FUEL});
        this.resolveFullFuel(planeSettings, fuelComputer);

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
        //As the KLN 90B's Sensors does: an entered fuel on board is stored at a power-off and read back at a power-on
        this.bus.getSubscriber<PowerEvent>().on("powerEvent").handle(evt => fuelComputer.reset(evt));

        //The sensors of the core's navigation engine: the receiver, the indicator's course and the air data in, the GPS
        //SimVars out (spec of session 8a, section 7.1), each through the port of its interface (spec of session 9, section
        //4). The outputs claim the GPS and write their null state at the boot and at every power change
        const navOutputs = new KLN89BNavOutputs(this.bus, interconnect, this.hardware, planeSettings.lvars);
        //The tone generator of the core. The sim has no sound of the unit's own: the aircraft's sound.xml plays the tones
        this.audioGenerator = new AudioGenerator(this.bus, {
            alertingInstalled: planeSettings.output.altitudeAlertEnabled,
            volumeSink: volume => navOutputs.setAlertVolume(volume),
            alertSink: active => navOutputs.setAltitudeAlert(active),
        }, this.userSettings.getSetting("altAlertVolume"));
        //Every power change drops the tones that are left; the outputs darken the lamp (#579)
        this.bus.getSubscriber<PowerEvent>().on("powerEvent").handle(() => this.audioGenerator?.silence());
        const sensors: NavSensors = {
            in: {
                gps: gps,
                get obsMag(): number | null {
                    return indicator.obsMag;
                },
                airdata: airdata,
            },
            out: navOutputs,
        };

        //The power supply before the awaited work below, as KLN90BCore.asyncInit builds it before its restore (spec of
        //session 8b, section 7.6): a power-on before the boot is done is recorded and shows the Power-On page, which covers
        //the wait; the boot's end runs what a power-on runs (bootPowerOn) and goes on with the start-up
        let bootPowerOn: ((evt: PowerEventData) => Promise<void>) | null = null;
        let recordedPowerOn: PowerEventData | null = null;
        //Whether the recorded power-on is the forced one of a start with the engine running
        let recordedForced = false;
        //The preload of the last waypoints, once the services exist
        let lastWaypoints: LastWaypoints | null = null;
        let props: PageProps | null = null;
        //Set only around the power supply's forced power-on of a start with the engine running, so that this one power-on
        //skips the start-up; a later power-on by the knob runs it
        let forcingReadyToUse = false;
        //B-5: whether the side of the effective date of a start with the engine running waits for its forced fix, which
        //replaces the stored clock's date (forcedFixSide below)
        let forcedFixSidePending = false;
        this.powerSupply = new BatteryPowerSupply({
            bus: this.bus,
            userSettings: userSettingManager,
            events: {toggle: EVT_POWER, on: EVT_POWER_ON, off: EVT_POWER_OFF},
            //The position of the power knob, borrowed for an aircraft built for the KLN 90B (LVars.ts)
            powerLVar: planeSettings.lvars.POWER,
            //Nothing fails before the failure system comes, after the first release (kln89/CLAUDE.md)
            batteryFailed: () => false,
            //The power supply calls back from its handler of the bus, and the bus only logs what a handler throws, so
            //both callbacks publish their errors themselves
            onPowerOn: evt => {
                try {
                    if (bootPowerOn === null) {
                        recordedPowerOn = evt;
                        recordedForced = forcingReadyToUse;
                    } else {
                        reportErrors(bootPowerOn(evt), this.bus);
                    }
                    //The start with the engine running shows the frame without any start-up page once the boot is done
                    //(spec of session 2, section 4, as the KLN 90B's KLN90BCore does)
                    this.pageManager.startPowerOn(props, forcingReadyToUse);
                } catch (e) {
                    this.reportError(e);
                }
            },
            onPowerOff: () => {
                try {
                    recordedPowerOn = null;
                    forcedFixSidePending = false;
                    //An answer of the last waypoints that comes while the unit is off changes nothing
                    lastWaypoints?.onPowerOff();
                    //A message describes the power-on in which it was posted (MessageHandler.clear)
                    this.messageHandler.clear();
                    this.pageManager.powerOff();
                } catch (e) {
                    this.reportError(e);
                }
            },
        });

        //The display tick of 250 ms is the KLN 90B's; the KLN 89B is assumed to have the same (TickController.ts). The
        //display ticks run from here, so that the Power-On page flashes while the boot waits; the calculations are added
        //once their services exist, as in KLN90BCore
        //The display's brightness by its photocell ticks with the display, so that the lit layer is dimmed whatever page shows
        const brightness = new BrightnessManager(this.userSettings.getSetting("minBrightness"), () => {
            //Real unit: fictional, the photocell in the bezel's upper left (3-9), inside the unit, so no port of Interconnect
            return SimVar.GetSimVarValue("AMBIENT LIGHT SENSOR", SimVarValueType.Number) as number;
        });
        this.tickController = new TickController(this.bus, [this.pageManager, brightness], [], [], []);
        this.tickController.setEnabled(!this.hardware.isDisabled); //The KLN 90B's #609: before the power-on below

        this.hEventPublisher.startPublish();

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
            forcedFixSidePending = true;
            //The fuel computer reads the stored fuel on board at that power-on; a flight that starts with the engine running
            //takes the aircraft's actual fuel in its place, as the pilot's entry. A transmitted fuel on board is read at the tick
            const fuelSettings = planeSettings.input.fuelComputer;
            if (fuelSettings.isInterfaced && !fuelSettings.fobTransmitted) {
                //Real unit: fictional, the pilot's entry on the Fuel on Board page
                fuelComputer.enterFobAtEngineStart(fuelComputer.convertFromPounds(SimVar.GetSimVarValue("FUEL TOTAL QUANTITY WEIGHT EX1", SimVarValueType.Pounds)));
            }
        }

        const facilityRepository = KLNFacilityRepository.getRepository(this.bus, MAX_USER_WAYPOINTS);
        const facilityLoader = new KLNFacilityLoader(
            trackFacilityClient(this.platform.facilityClient(this.bus), this.pendingCalls),
            facilityRepository,
        );
        this.watchPendingCalls();
        //The user waypoints come back from their slots before anything reads the repository: the last active waypoint, the
        //scan lists, and the check of the remarks below. The persistor then keeps the slots up to date for the whole
        //session (2-8). A slot that does not parse loses every user waypoint, and the plans are then not read (below)
        const waypointPersistor = new UserWaypointPersistor(this.bus, facilityRepository, this.waypointSettings);
        const waypointsRestored = waypointPersistor.restore();
        if (!waypointsRestored) {
            waypointPersistor.wipe();
        }

        //The flight plans in their slots: FPL 0 is stored as the numbered plans are (design of session 10, section 6.1).
        //The store writes a plan's slot whenever the plan changes, and only then
        const store = new FlightplanStore(this.bus, facilityLoader, this.messageHandler, this.flightplanSettings, {
            count: KLN89B_FLIGHTPLAN_COUNT,
            sizes: KLN89B_FLIGHTPLAN_SIZES,
            messages: KLN89B_DELETED_MESSAGES,
        });

        //The boot waits for the last active waypoint and the plans, as KLN90BCore.asyncInit does (3-7; spec of session 8b,
        //section 7.6; design of session 10, section 6.2)
        const restored = await this.restoreStoredData(userSettingManager, facilityLoader, waypointsRestored ? store : null);
        if (restored.hung) {
            this.selfTestFailurePending = true;
        }
        //A hung restore boots with empty plans, and the slots stay as they are: the empty plans are not written over them,
        //and a plan the pilot edits overwrites only its own slot (the maintainer, 2026-12-07; design of session 10,
        //section 6.2). Stored data that does not parse gives empty plans too, and is written over (below)
        if (restored.plans !== null) {
            store.postDeleted(restored.plans);
        }
        const flightplans = store.createPlans(restored.plans);
        if (!waypointsRestored || restored.plansUnparsable) {
            //Stored data that does not parse is lost once, as on the KLN 90B (KLN90BCore.asyncInit): the empty plans are
            //written over the slots, and the user waypoints were wiped above when one of theirs failed, kept when only a
            //plan failed. B-2: the KLN 89's text of the KLN 90B's USER DATA LOST (design of session 10, section 6.2)
            for (const plan of flightplans) {
                store.persist(plan);
            }
            this.messageHandler.addMessage(new OneTimeMessage(['User Data Base Lost']));
        }
        //FPL 0 is the plan the engine flies, passed by instance to the engine's state and its mode controller
        const fpl0 = flightplans[0];
        const memory = new VolatileMemory(new NavState(this.bus, userSettingManager, sensors, fpl0, restored.waypoint), flightplans);
        //The temporary waypoints of an EFB route are deleted at every power event when no plan uses them and they are not
        //the active waypoint, as on the KLN 90B (KLN 90B 5-22; design of session 21, section 8). After the memory, whose
        //reset of a power-on runs in onPowerOn, before the power event the deleter handles: the procedures and, after more
        //than 5 minutes off, the Direct To are gone first, the KLN 90B's order (#94, #422)
        new TemporaryWaypointDeleter(facilityRepository, this.bus, flightplans, memory.nav.activeWaypoint);

        const clock = new ReceiverClock(gps);
        const scanlists = new Scanlists(facilityLoader, this.bus, SCANLIST_TYPES);
        const preload = new LastWaypoints(userSettingManager, facilityLoader, memory, scanlists, this.bus);
        lastWaypoints = preload;
        //The variation of ORS 02 at the receiver's position, Auto or the pilot's manual value (4-46, 4-47); its state, with
        //the active waypoint of OBS mode, is the memory's. While the active waypoint is one of an approach in FPL 0 the
        //navigation takes the approach's variation (design of session 19a, section 8)
        const magvar = new KLN89BMagvar(() => gps.coords, memory.magvar, () => activeApproachAirport(memory.nav.activeWaypoint));
        const modeController = new ModeController(this.bus, memory.nav, fpl0, planeSettings, sensors, magvar);
        //The mirror of FPL 0 in the SDK planner kln89 (design of session 21, sections 5.2 and 9): the KLN 90B's writer with
        //the KLN 89's content. Real unit: the flight plan of the general RS-232 output (P891-2; IM 2-4, A-11 to A-13), the
        //KLN 89's only data output, which cannot fail, so it sends while the unit is on. A change between Leg and OBS mode
        //needs no event of its own: the engine sets the mode first and then changes the active waypoint, whose
        //activeWaypointChanged writes the planner (the course laid at OBS, the Direct To or the plan's leg back at Leg).
        //Without an active waypoint the hidden OBS mode (#537) changes no active waypoint, and its switch writes the
        //planner on obsModeChanged: the content is empty in OBS mode (#593)
        const plannerSync = new WTFlightplanSync(this.bus, facilityLoader, planeSettings.flightPlannerId, memory.nav.activeWaypoint, {
            writesGpsSimVars: () => interconnect.writesGpsSimVars,
            isSending: () => this.powerSupply!.isPoweredOn(),
            isDisabled: () => this.hardware.isDisabled,
        }, kln89PlannerContent(memory.nav.activeWaypoint, () => modeController.isObsModeActive()));
        this.bus.getSubscriber<ModeEvents>().on("obsModeChanged").handle(() => {
            if (memory.nav.activeWaypoint.getActiveWpt() === null) {
                plannerSync.sync();
            }
        });
        //The engine reports what it did without a text; the KLN 89 says it in its scratchpad (C-1). OBS with nothing
        //active enters the hidden OBS mode and shows `No Act` / `Wpt` (#537; the KLN 89 trainer, 2026-12-08, section 12).
        //The GPS APR switch without an approach in FPL 0 shows `No Apr` / `In Fpl` (design of session 19a, section 5)
        this.bus.getSubscriber<NavEvents>().on("navMessage").handle(message => {
            if (message === "noActiveWaypoint") {
                showScratchpad(this.bus, NO_ACTIVE_WAYPOINT);
            } else if (message === "noApproach") {
                showScratchpad(this.bus, NO_APPROACH);
            }
        });

        //The airport remarks, loaded with the other settings; the format is 2 from the start, so nothing is migrated (3-50)
        const remarks = new RemarksManager(this.bus, this.remarkSettings, {slotCount: REMARK_SLOT_COUNT, lineLength: REMARK_LINE_LENGTH});
        //#563: a remark whose waypoint no longer exists is dropped. The restore of the user waypoints above
        //goes before this call, or their remarks would be dropped as missing
        reportErrors(remarks.dropMissing(facilityLoader, facilityRepository), this.bus);
        //Its searches open sessions at the facility database, which the boot does not await: a call that waits or fails
        //reports its error and blocks nothing
        //The KLN 89 has a nearest VOR of its own, so NearestUtils opens none of its VOR sessions
        const nearestUtils = new NearestUtils(facilityLoader, {vorSearches: false});
        reportErrors(nearestUtils.init(), this.bus);
        const unitFormat = new UnitFormat(userSettingManager);
        //The five nearest lists search around the receiver's position, the last known one without a fix
        const nearestLists = new NearestLists(this.bus, facilityLoader, facilityRepository, () => gps.coords, userSettingManager, unitFormat);
        reportErrors(nearestLists.init(), this.bus);
        //The search for the rest of the special use airspace areas that the SUA list and the airspace alert hold a part of (#699)
        const areaCompletion = new AreaCompletion(facilityLoader);
        reportErrors(areaCompletion.init(), this.bus);
        //The five nearest special use airspaces, around the same position, with a boundary session of their own (3-30)
        const nearestSua = new NearestSuaList(facilityLoader, () => gps.coords, areaCompletion);
        reportErrors(nearestSua.init(), this.bus);
        //The Center at the same position, with a boundary session of its own too (3-32, #654)
        const nearestCenter = new NearestCenter(facilityLoader, () => gps.coords);
        reportErrors(nearestCenter.init(), this.bus);
        //3-69, 3-70: the core's airspace alert with the KLN 89's texts, its state on the engine's (memory.nav, cleared at a
        //power-on). Its search session opens in the background as the SUA list's
        const airspaceAlert = new AirspaceAlert(userSettingManager, gps, airdata, memory.nav, this.messageHandler, facilityLoader, areaCompletion, kln89AirspaceTexts(unitFormat));
        reportErrors(airspaceAlert.init(), this.bus);

        //ALT 2's VNAV (4-17 to 4-21), over the engine's state and FPL 0. Its from altitude is the indicated altitude while the
        //unit has an altitude input, else the one entered on ALT 2 (4-17 note)
        const vnavFromAltitude = this.userSettings.getSetting("vnavFromAltitude");
        const vnav = new Vnav(memory.vnav, memory.nav, fpl0, gps, () => airdata.getIndicatedAlt() ?? vnavFromAltitude.get(),
            this.userSettings.getSetting("vnavGroundspeed"), vnavFromAltitude);
        //ALT 1's MSA and ESA over the core's grid (3-59), which loads in the background as the KLN 90B loads it
        //(KLN90BCore.asyncInit), tracked with the facility calls; no page waits for it, and ALT 1 shows dashes until it
        //has loaded. A grid that does not load is logged and leaves the dashes
        const msa = new MSA();
        const altitudeMinimums = new AltitudeMinimums(msa, gps, memory.nav, modeController, fpl0);
        //The trip of CAL 1 and CAL 2 (4-21 to 4-25), over the same grid, with the distance of the waypoint pages so that
        //CAL 1 agrees with them (design of session 15, section 8.2)
        const trip = new Trip(userSettingManager, memory.cal, gps, magvar, msa, flightplans, greatCircleNm, facilityRepository);
        reportErrors(this.pendingCalls.track("msa.json", msa.init(INSTRUMENT_PATH)).then(() => {
            altitudeMinimums.onMsaLoaded();
            trip.onMsaLoaded();
        }), this.bus);

        //CAL 3's alarm and elapsed time over the clock, its minutes stepped in the system zone (4-25, 4-26; design of
        //session 15, section 9)
        const timezones = new Timezones(userSettingManager);
        //OTH 3's RAIM prediction (5-27, 5-28): one prediction per calculation tick over the receiver's prediction context,
        //ticked right after the inputs (design of session 19b, section 5.2)
        const raimSeries = new RaimPredictionSeries(gps.raimPrediction);
        const calTimers = new CalTimers(memory.cal, clock, this.messageHandler, () => timezones.current().offsetMinutes());
        //3-67: the bus voltage monitor; its message is lasting and computed in its tick, before the handler reads it
        const busMonitor = new BusMonitor(planeSettings, interconnect, userSettingManager.getSetting('busAlertEnabled'), () => gps.timeZulu.getTimestamp(),
            () => this.powerSupply!.circuitOn);
        this.messageHandler.persistentMessages.push(busMonitor.message);
        //The aircraft's emergency battery (#711). The prompt waits for the first page that can show it: the Power-On page is
        //no main page
        const emergencyBattery = new EmergencyBattery(planeSettings.input.emergencyBattery.useBelowVoltage, this.powerSupply,
            () => busMonitor.voltage, () => this.pageManager.getMainPage() !== null, inUse => navOutputs.setEmergencyBatteryInUse(inUse));
        this.messageHandler.persistentMessages.push(emergencyBattery.message);
        //The data base of the navdata's cycle, read against the clock (2-3)
        const database = new Database(() => clock.now());
        //The messages of appendix B over the data base and the receiver (design of session 17, section 9), the core's with
        //the texts of the trainer's program. Their conditions are computed in the calculation tick, right before the
        //message handler asks them, as the KLN 90B ticks them: `Data base Outdated` (B-2) when the data base expires while
        //the unit is on (#175), `RAIM Not Available` (B-5) and `Bad Satellite Geometry` (B-2) after more than 10 s
        const receiverMessages = [
            new DatabaseOutOfDateMessage([...DATABASE_OUTDATED_TEXT], () => database),
            new RaimNotAvailableMessage([...RAIM_NOT_AVAILABLE_TEXT], gps, memory.nav),
            new BadGeometryMessage([...BAD_GEOMETRY_TEXT], gps, memory.nav),
        ];
        this.messageHandler.persistentMessages.push(...receiverMessages);
        //The six messages of an approach (B-1 to B-5; design of session 19a, section 7), the core's with the program's texts,
        //ticked with the receiver's right before the handler. `Press ALT To Set Baro` leaves once the ALT page shows: ALT 1
        //or ALT 2 as the page area's page with no full-screen page over it, as VnavAlert reads ALT 2; never while an air
        //data computer sends the barometer (5-10), the rule that makes ALT 1's barometer read-only
        const altPageShown = () => {
            const mainPage = this.pageManager.getMainPage();
            if (mainPage === null || mainPage.isCovered()) {
                return false;
            }
            const page = mainPage.getPage();
            return page instanceof Alt1Page || page instanceof Alt2Page;
        };
        const approachMessages = [
            new ArmGPSApproachMessage([...ARM_GPS_APPROACH_TEXT], memory.nav),
            new IfRequiredSelectObsMessage([...IF_REQUIRED_SELECT_OBS_TEXT], memory.nav, modeController),
            new PressAltToSetBaroMessage([...PRESS_ALT_TO_SET_BARO_TEXT], memory.nav, altPageShown, () => isBaroTransmitted(planeSettings)),
            new BadGeometryApproachMessage([...BAD_GEOMETRY_APPROACH_TEXT], gps, memory.nav),
            new AprModeInhibitedMessage([...APR_MODE_INHIBITED_TEXT], memory.nav),
            new PressGpsAprMessage([...PRESS_GPS_APR_TEXT], memory.nav),
        ];
        this.messageHandler.persistentMessages.push(...approachMessages);

        const readyProps: PageProps = {
            bus: this.bus,
            userSettings: this.userSettings,
            planeSettings: planeSettings,
            pageManager: this.pageManager,
            hardware: this.hardware,
            memory: memory,
            unitFormat: unitFormat,
            clock: clock,
            timezones: timezones,
            airdata: airdata,
            fuelComputer: fuelComputer,
            indicator: indicator,
            database: database,
            facilityLoader: facilityLoader,
            sidstar: new SidStar(facilityLoader, gps, KLN89B_PROCEDURE_NAMES),
            facilityRepository: facilityRepository,
            referenceAirport: new ReferenceAirportSearch(facilityLoader, magvar),
            gps: gps,
            raimSeries: raimSeries,
            scanlists: scanlists,
            magvar: magvar,
            nearestVor: new NearestVor(facilityLoader),
            remarks: remarks,
            nearestUtils: nearestUtils,
            nearestLists: nearestLists,
            nearestSua: nearestSua,
            nearestCenter: nearestCenter,
            modeController: modeController,
            messageHandler: this.messageHandler,
            outputs: navOutputs,
            audio: this.audioGenerator,
            vnav: vnav,
            msa: msa,
            altitudeMinimums: altitudeMinimums,
            trip: trip,
            busMonitor: busMonitor,
            emergencyBattery: emergencyBattery,
            calTimers: calTimers,
        };

        //B-3: the course message after a Direct To, which reads the engine's desired track of the same tick
        const courseMessage = new CourseMessage(this.bus, memory.nav, modeController, magvar, this.messageHandler);
        //The lasting messages of the modes and the variation (4-10, 4-46, 4-47, B-1 to B-4), whose conditions are computed
        //in the calculation tick, after the engine, and read by the handler from their flags
        const modeMessages = new ModeMessages(memory.nav, modeController, magvar, unitFormat, () => indicator.obsMag, gps,
            planeSettings.approval !== Approval.VFR && !hasAltitudeInput(planeSettings));
        this.messageHandler.persistentMessages.push(...modeMessages.messages());

        //B-5: a start with the engine running shows no Initialization page, so its side of the effective date is taken at
        //the end of its boot (design of session 17, section 9), once the forced fix has replaced the stored clock's date:
        //the side the unit runs on. In the first calculation after the fix, which no SET 2 entry can precede
        const forcedFixSide: CalcTickable = {
            tick: () => {
                if (forcedFixSidePending && gps.hadFixSincePowerOn) {
                    forcedFixSidePending = false;
                    memory.dbEffectiveAtPowerOn = database.isEffective();
                }
            },
        };

        //The navigation engine after the inputs and the nearest lists, in the KLN 90B's order, then NAV 3's flight timer, the
        //course messages and the messages; between the calculations the fast task at 10 Hz, and the D-bar output at 16 Hz
        this.tickController.addCalculations([
            new InputsTick(indicator, gps, airdata, fuelComputer, magvar),
            raimSeries,
            forcedFixSide,
            busMonitor,
            //Over this second's bus voltage
            emergencyBattery,
            //CAL 3's Elapsed and the alarm's expiry right after the receiver has stepped the clock (design of session 15, section 9)
            calTimers,
            //CAL 1 and CAL 2 follow P.Pos at the receiver's new position, while one of them shows (design of session 15, section 8.2)
            trip,
            //4-16: the alert right after the inputs, over the selected altitude of ALT 2 and the indicated altitude of the air data
            new AltAlert(memory.altAlert, () => memory.vnav.selectedAltitude, planeSettings.output.altitudeAlertEnabled, airdata, this.audioGenerator, userSettingManager),
            ...nearestLists.tickables(),
            nearestCenter,
            new NearestStateTick(nearestLists, memory),
            modeController,
            new NavCalculator(sensors, memory.nav, magvar, userSettingManager, modeController, planeSettings),
            //3-69: after the engine, so that it sees this second's mode, and before the message handler
            airspaceAlert,
            //#699: of the searches due in one tick the alert's goes first, then the list's, then a step for the rest of their areas
            nearestSua,
            areaCompletion,
            //After the engine, so that VNAV reads this second's distances (design of session 14, section 9.3)
            vnav,
            //4-19 step 7: the alert after VNAV, before the message handler
            new VnavAlert(vnav, memory.vnav, this.pageManager, this.messageHandler),
            //ALT 1's minimums after the engine, over this second's active waypoint (design of session 14, section 8.2)
            altitudeMinimums,
            new FlightTimer(gps, clock, memory.flightTimer),
            courseMessage,
            modeMessages,
            ...receiverMessages,
            ...approachMessages,
            this.messageHandler,
        ], [
            new FastNavigation(memory.nav, navOutputs),
        ], [
            new SignalOutputFillterTick(navOutputs),
        ]);

        //What every power-on runs once the services exist. The memory first: the first page must not be built on what the
        //last power-on left. Ends when the saved last waypoints of the waypoint pages have answered
        bootPowerOn = evt => {
            memory.reset(evt);
            //B-5: the side of the effective date the date of the power-on lies on; the Initialization page's `Ok?` takes it
            //again from the date it approves (design of session 17, section 9)
            memory.dbEffectiveAtPowerOn = database.isEffective();
            //No course message for a Direct To kept over a short power-off (design of session 8b, section 7.5)
            courseMessage.onPowerOn();
            if (this.selfTestFailurePending) {
                //The power-on the hang held up fails its self test (spec of session 8b, section 7.6)
                this.selfTestFailurePending = false;
                memory.selfTestFailed = true;
                //B-2: the KLN 89's counterpart of the KLN 90B's DATA BASE CHECKSUM ERR, the text as the trainer's program has it
                this.messageHandler.addMessage(new OneTimeMessage(['Data base Error:Publ', 'Data Not Usable', 'Service Required']));
            }
            //The first search of each list at the next calculation tick, so that NRST right after a power-on finds the nearest (KLN 89 3-29)
            nearestLists.requestSearch();
            nearestCenter.requestSearch();
            //The SUA list starts again at 25 NM, with a search at the next calculation tick in which no other airspace
            //search goes first (spec 6.3 of session 7b, #699)
            nearestSua.onPowerOn();
            //Each list is built again at every power-on, in the background: no page waits for it, as the
            //KLN 90B's Turn-On page does (spec of session 4, section 5). A list not built answers at once
            const listInits = {
                apt: scanlists.aptScanlist.init(),
                vor: scanlists.vorScanlist.init(),
                ndb: scanlists.ndbScanlist.init(),
                int: scanlists.intScanlist.init(),
                usr: scanlists.supScanlist.init(),
            };
            for (const init of [listInits.apt, listInits.vor, listInits.ndb, listInits.int, listInits.usr]) {
                reportErrors(init, this.bus);
            }
            //The trip's waypoints load in the background, not awaited: a field shows `_____` until its waypoint is loaded
            //(design of session 15, section 14)
            reportErrors(trip.restore(facilityLoader), this.bus);
            //The last waypoint of each waypoint page loads now, so that a page shows it when it is first shown (the
            //maintainer's sim check, 2026-12-07)
            return preload.onPowerOn(listInits);
        };
        props = readyProps;
        if (recordedPowerOn !== null) {
            const evt: PowerEventData = recordedPowerOn;
            const forced = recordedForced;
            recordedPowerOn = null;
            const savedLoaded = bootPowerOn(evt);
            if (forced && !restored.hung) {
                //The frame of a start with the engine running shows no waypoint page before its waypoint: the Power-On
                //page covers the saved last waypoints too, at most LAST_WAYPOINTS_WAIT_MS. A list's first entry, for a
                //type without a saved waypoint, may still load after the frame shows. After a hang the database has
                //already held the boot for HANG_TIME_MS, and the failed self test shows at once
                await this.waitAtMost(savedLoaded, LAST_WAYPOINTS_WAIT_MS);
            } else {
                reportErrors(savedLoaded, this.bus);
            }
        }
        //The start-up that waited goes on: the frame of a forced power-on, the Self Test page of one by the knob
        this.pageManager.bootDone(readyProps);
        //The poll starts when the boot is done, as the KLN 90B builds its SimVarSync after the awaits of its boot (spec of
        //session 9, section 7.1): the Power-On page's own timer and the boot's continuation do not stop with the ticks.
        //Until here the unit follows its knob and the engine-running start; the first poll reads the power one SYNC_TICK (100 ms) after it
        this.simVarSync = new SimVarSync(this.powerSupply, planeSettings, interconnect, this.tickController, this.hardware, navOutputs, this.pageManager, plannerSync,
            busMonitor, emergencyBattery);
        this.buildEfbRoute(readyProps, flightplans, interconnect);
        console.log(`KLN 89B ${VERSION} ready`);

        this.bus.getPublisher<PropsReadyEvent>().pub("propsReady", readyProps);
    }

    /**
     * The EFB route (design of session 21, sections 6, 7 and 9): the import of a synced route into FPL 0 and the answer
     * to the EFB's route request, the KLN 90B's classes with the KLN 89's sizes, texts, gates and page. Built at the end of
     * the boot, as the KLN 90B's: the import subscribes without an initial call, so a route synced before is not seen and
     * the restored FPL 0 is never overwritten by it.
     *
     * Real unit: the route stands for the flight plan of the general RS-232 output (P891-2; IM 2-4, A-8 to A-13), the
     * KLN 89's only data output, which cannot fail. The unit answers and loads while it is off, as the KLN 90B does
     * @param flightplans FPL 0 to FPL 25 as the boot created them, the array of memory.flightplans
     */
    private buildEfbRoute(props: PageProps, flightplans: Flightplan[], interconnect: Interconnect): void {
        reportErrors(this.platform.getRouteManager().then(manager => {
            this.efbSaver = new KlnEfbSaver(manager, flightplans[0], () => {
                //Real unit: the flight plan of the general RS-232 output (P891-2; IM 2-4, A-8 to A-13). Sent with
                //Output.WriteGPSSimVars only; the GPS that replaced a disabled unit answers the EFB (hot swapping)
                return interconnect.writesGpsSimVars && !this.hardware.isDisabled;
            });
            this.efbLoader = new KlnEfbLoader({
                bus: this.bus,
                facilityLoader: props.facilityLoader,
                messageHandler: this.messageHandler,
                routeManager: manager,
                flightplans,
                facilityRepository: props.facilityRepository,
                sidstar: props.sidstar,
                modeController: props.modeController,
                sizes: KLN89B_FLIGHTPLAN_SIZES,
                deletedMessages: KLN89B_DELETED_MESSAGES,
                //APT 8, which only a unit approved for approaches has (5-1); APT 7 loads a SID and a STAR on every approval
                approachesInstalled: props.planeSettings.approval === Approval.Approach,
                accepts: () => {
                    if (this.hardware.isDisabled) { //The state SimVarSync keeps, not the LVar
                        //A route synced for the GPS that replaced the unit must not change the FPL 0 of the unit taken out.
                        //It is dropped, not loaded when the unit is put back
                        console.log("Ignoring route, because the unit is disabled for hot swapping");
                        return false;
                    }
                    return true;
                },
                //Null while the unit is off: FPL 0 is loaded, no page changes
                showFpl0: () => this.pageManager.getMainPage()?.showFplAfterImport(),
                //Appendix C: the scratchpad's text of a full user data base
                onUserDatabaseFull: () => showScratchpad(this.bus, USR_DB_FULL),
            });
        }), this.bus);
    }

    /** Waits for the promise, at most the time given; it never rejects */
    private async waitAtMost(promise: Promise<void>, ms: number): Promise<void> {
        let timer: number | undefined;
        const bound = new Promise<void>(resolve => {
            timer = window.setTimeout(resolve, ms);
        });
        try {
            await Promise.race([promise.catch(e => this.reportError(e)), bound]);
        } finally {
            window.clearTimeout(timer);
        }
    }

    /**
     * A full fuel quantity the aircraft's configuration leaves out is the aircraft's capacity in the unit of the fuel
     * computer, rounded to whole units and capped at four digits, written back on the settings object. Without a fuel
     * computer nothing reads it
     */
    private resolveFullFuel(planeSettings: KLN89BPlaneSettings, fuelComputer: FuelComputer): void {
        const fuel = planeSettings.input.fuelComputer;
        if (!fuel.isInterfaced || fuel.fullFuel !== null) {
            return;
        }
        //Real unit: fictional, the installer's full fuel quantity (MNT 1, second page, IM 2-62), taken from the aircraft
        const gallons = SimVar.GetSimVarValue("FUEL TOTAL CAPACITY", "gallons");
        const poundsPerGallon = SimVar.GetSimVarValue("FUEL WEIGHT PER GALLON", SimVarValueType.Pounds);
        fuel.fullFuel = Math.min(Math.round(fuelComputer.convertFromPounds(gallons * poundsPerGallon)), MAX_FUEL);
    }

    /**
     * Restores the last active waypoint (spec of session 8b, section 7.6) and reads the flight plans' slots (design of
     * session 10, section 6.2), together. A last active waypoint that cannot be loaded posts `WPT xxxxx Deleted` (the
     * spec's 7.5); the waypoints the plans lost are left to the caller, which posts them when it takes the plans. The
     * boot waits for both at most HANG_TIME_MS: a facility call that hangs, or the facility initialization the calls wait
     * for, fails the self test as on the KLN 90B (#416). The error page shows the KLN 90B's text of the hang, the boot goes
     * on without the waypoint and with empty plans, and an answer that comes later changes nothing
     * @param store null when the plans are not to be read: they are then empty
     */
    private async restoreStoredData(settings: UserSettingManager<KLN89BUserSettingsTypes>, loader: KLNFacilityLoader,
                                    store: FlightplanStore | null): Promise<RestoredData> {
        const started = Date.now();
        let hung = false;
        const waypoint = restoreLastActiveWaypoint(settings, loader, icao => {
            if (!hung) {
                this.messageHandler.addMessage(KLN89B_DELETED_MESSAGES.deleted(icao.ident));
            }
        });
        //A slot that does not parse rejects the read; the read posts nothing, so its rejection is all there is to it
        const plans: Promise<{ plans: StoredFlightplans | null, plansUnparsable: boolean }> = store === null
            ? Promise.resolve({plans: null, plansUnparsable: false})
            : store.read().then(read => ({plans: read, plansUnparsable: false}), e => {
                console.error(e);
                return {plans: null, plansUnparsable: true};
            });
        const restore = Promise.all([waypoint, plans]);
        let timer: number | undefined;
        const hang = new Promise<'hang'>(resolve => {
            timer = window.setTimeout(() => resolve('hang'), HANG_TIME_MS);
        });
        try {
            const result = await Promise.race([restore, hang]);
            if (result !== 'hang') {
                return {waypoint: result[0], plans: result[1].plans, plansUnparsable: result[1].plansUnparsable, hung: false};
            }
        } finally {
            window.clearTimeout(timer);
        }
        hung = true;
        const error = new Error(this.hangMessage(started));
        console.error(error);
        this.bus.getPublisher<ErrorEvent>().pub("error", error);
        return {waypoint: null, plans: null, plansUnparsable: false, hung: true};
    }

    /**
     * The text of the KLN 90B's Turn-On page for a hang (WelcomePage.hangMessage): the facility initialization when it is
     * still pending, else the oldest call still pending that the restore started
     */
    private hangMessage(since: number): string {
        const now = Date.now();
        const pending = this.pendingCalls.pending();
        const hung = pending.find(call => call.description === FACILITY_INITIALIZATION) ?? pending.find(call => call.started >= since);
        if (hung === undefined) {
            return `Start-up self-test failed: the last active waypoint and the flight plans have not answered for ${Math.floor((now - since) / 1000)} s`;
        }
        const seconds = Math.floor((now - hung.started) / 1000);
        return hung.description === FACILITY_INITIALIZATION
            ? `Start-up self-test failed: the sim's facility initialization has not completed for ${seconds} s`
            : `Start-up self-test failed: ${hung.description} has not answered for ${seconds} s`;
    }
}
