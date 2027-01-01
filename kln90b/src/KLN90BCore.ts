/**
 * @license
 *     KLN 90B for MSFS
 *     Copyright (C) 2023 falcon71
 *
 *     This program is free software: you can redistribute it and/or modify
 *     it under the terms of the GNU Lesser General Public License as published by
 *     the Free Software Foundation, either version 3 of the License, or
 *     (at your option) any later version.
 *
 *     This program is distributed in the hope that it will be useful,
 *     but WITHOUT ANY WARRANTY; without even the implied warranty of
 *     MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 *     GNU Lesser General Public License for more details.
 *
 *     You should have received a copy of the GNU Lesser General Public License
 *     along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

import {
    AprModeInhibitedMessage,
    BadGeometryApproachMessage,
    BadGeometryMessage,
    PressGpsAprMessage,
    RaimNotAvailableMessage,
} from "@klncore/data/ReceiverIntegrityMessages";
import {DatabaseOutOfDateMessage} from "@klncore/data/navdata/DatabaseOutOfDateMessage";
import {
    DisplayComponent,
    EventBus,
    Facility,
    FSComponent,
    HEventPublisher,
    ICAO,
    IcaoValue,
    NodeReference,
    SimVarValueType,
    Subscription,
    UserSettingManager,
} from '@microsoft/msfs-sdk';

import {KLN90BPlatform} from "./KLN90BPlatform";
import {PowerSupply} from "@klncore/PowerSupply";
import {PowerEvent, UserMemoryLostEvent} from "@klncore/PowerEvent";
import {KLN90BSettingSaveManager} from "./settings/KLN90BUserSettingsSaverManager";
import {PageProps} from "./pages/Page";
import {PageManager} from "./pages/PageManager";
import {WelcomePage, WelcomePageProps} from "./pages/WelcomePage";
import {NullPage} from "./pages/NullPage";
import {TickController} from "@klncore/TickController";
import {isBaroTransmitted, KLN90BPlaneSettingsParser, KLN90PlaneSettings} from "./settings/KLN90BPlaneSettings";
import {Sensors} from "./Sensors";
import {Interconnect} from "./Interconnect";
import {Failures} from "./failures/Failures";
import {Battery} from "./failures/Battery";
import {FailureDetector} from "./failures/FailureDetector";
import {FailureTrigger} from "./failures/FailureTrigger";
import {FailureOutputs} from "./failures/FailureOutputs";
import {TransmitterStatus} from "./services/TransmitterStatus";
import {KLN90BFailureSettings} from "./settings/KLN90BFailureSettings";
import {KLN90BEepromSettings} from "./settings/KLN90BEepromSettings";
import {EepromCalibration} from "./failures/EepromCalibration";
import {NavMode, VolatileMemory} from "./data/VolatileMemory";
import {NearestUtils} from "@klncore/data/navdata/NearestUtils";
import {RemarksManager} from "@klncore/settings/RemarksManager";
import {KLN90BUserRemarkSettings, NUM_REMARKS} from "./settings/KLN90BUserRemarkSettings";
import {Nearestlists} from "./data/navdata/Nearestlists";
import {NearestAirportFinder} from "./data/navdata/NearestAirportFinder";
import {KLNFacilityLoader} from "@klncore/data/navdata/KLNFacilityLoader";
import {restoreLastActiveWaypoint} from "@klncore/data/flightplan/LastActiveWaypoint";
import {isCodedTerminalIntersection} from "@klncore/data/navdata/IcaoBuilder";
import {UserWaypointPersistor} from "./settings/UserWaypointPersistor";
import {Scanlists} from "@klncore/data/navdata/Scanlist";
import {
    EVT_CLR,
    EVT_ENT,
    EVT_KEY,
    EVT_L_CURSOR,
    EVT_L_INNER_LEFT,
    EVT_L_KEYBOARD,
    EVT_L_INNER_RIGHT,
    EVT_L_OUTER_LEFT,
    EVT_L_OUTER_RIGHT,
    EVT_POWER,
    EVT_POWER_OFF,
    EVT_POWER_ON,
    EVT_R_CURSOR,
    EVT_R_INNER_LEFT,
    EVT_R_INNER_RIGHT,
    EVT_R_KEYBOARD,
    EVT_R_OUTER_LEFT,
    EVT_R_OUTER_RIGHT,
    EVT_R_SCAN,
    EVT_R_SCAN_LEFT,
    EVT_R_SCAN_RIGHT,
} from "./HEvents";
import {MessageHandler, OneTimeMessage} from "@klncore/data/MessageHandler";
import {RaimPredictionSeries} from "@klncore/gps/RaimPredictionSeries";
import {NavCalculator} from "@klncore/data/navdata/NavCalculator";
import {AirspaceAlert} from "@klncore/data/navdata/AirspaceAlert";
import {AreaCompletion} from "@klncore/data/navdata/AreaCompletion";
import {KLN90B_AIRSPACE_TEXTS} from "./data/navdata/AirspaceAlertTexts";
import {AudioGenerator} from "@klncore/services/AudioGenerator";
import {HtAboveAirportAlert} from "./services/HtAboveAirportAlert";
import {coreSettingsOf, KLN90BUserSettings, KLN90BUserSettingsTypes} from "./settings/KLN90BUserSettings";
import {wipeStorage} from "./settings/UserMemory";
import {AltAlert} from "@klncore/services/AltAlert";
import {FlightplanStore, StoredFlightplans} from "@klncore/data/flightplan/FlightplanStore";
import {KLN90B_DELETED_MESSAGES, KLN90BUserFlightplansSettings, NUM_FLIGHTPLANS} from "./settings/KLN90BUserFlightplans";
import {Hardware} from "./Hardware";
import {Timers} from "./services/Timers";
import {MSA} from "@klncore/services/MSA";
import {Vnav} from "./services/Vnav";
import {VnavAlert} from "./services/VnavAlert";
import {TemporaryWaypointDeleter} from "@klncore/services/TemporaryWaypointDeleter";
import {ModeController} from "@klncore/services/ModeController";
import {Database} from "@klncore/data/navdata/Database";
import {KLNMagvar} from "@klncore/data/navdata/KLNMagvar";
import {ArmGPSApproachMessage, IfRequiredSelectObsMessage, PressAltToSetBaroMessage} from "@klncore/data/ApproachMessages";
import {
    buildPersistentMessages,
    IntegrityMessages,
    KLN90B_APR_MODE_INHIBITED_TEXT,
    KLN90B_ARM_GPS_APPROACH_TEXT,
    KLN90B_BAD_GEOMETRY_APPROACH_TEXT,
    KLN90B_BAD_GEOMETRY_TEXT,
    KLN90B_DATABASE_OUT_OF_DATE_TEXT,
    KLN90B_IF_REQUIRED_SELECT_OBS_TEXT,
    KLN90B_PRESS_ALT_TO_SET_BARO_TEXT,
    KLN90B_PRESS_GPS_APR_TEXT,
    KLN90B_RAIM_NOT_AVAILABLE_TEXT,
} from "./data/PersistentMessages";
import {MainPage} from "./pages/MainPage";
import {AltPage} from "./pages/left/AltPage";
import {KLN90B_FLIGHTPLAN_SIZES} from "./data/flightplan/KLN90BFlightplanSizes";
import {Fpl0Page} from "./pages/left/FplPage";
import {SidStar} from "@klncore/data/navdata/SidStar";
import {KLN90B_PROCEDURE_NAMES} from "./data/navdata/ProcedureTexts";
import {SimVarSync} from "./SimVarSync";
import {KeyboardEvent, KeyboardEventData, StatusLineMessage, StatusLineMessageEvents} from "./controls/StatusLine";
import {NavEvents, NavMessage} from "@klncore/data/navdata/NavEvents";
import {KeyboardSide} from "./controls/PageContainer";
import {ErrorEvent, reportErrors} from "@klncore/ErrorEvent";
import {PanelXmlErrorEvent} from "./controls/PanelXmlErrorPage";
import {FastNavigation} from "@klncore/services/FastNavigation";
import {SignalOutputFillterTick} from "@klncore/services/SignalOutputFillterTick";
import {RollSteeringController} from "./services/RollSteeringController";
import {RollCommandLimiter, RollCommandTick} from "./services/RollCommandLimiter";
import {KlnEfbSaver} from "@klncore/services/KlnEfbSaver";
import {KlnEfbLoader} from "@klncore/services/KlnEfbLoader";
import {WTFlightplanSync} from "@klncore/services/WTFlightplanSync";
import {kln90bPlannerContent} from "./services/KLN90BPlannerContent";
import {BrightnessManager} from "./BrightnessManager";
import {PendingCalls, trackFacilityClient} from "@klncore/services/PendingCalls";
import KEY_ENTER = KeyCode.KEY_ENTER;
import KEY_PAGE_UP = KeyCode.KEY_PAGE_UP;
import KEY_PAGE_DOWN = KeyCode.KEY_PAGE_DOWN;
import KEY_BACK_SPACE = KeyCode.KEY_BACK_SPACE;
import KEY_END = KeyCode.KEY_END;
import KEY_HOME = KeyCode.KEY_HOME;
import KEY_DELETE = KeyCode.KEY_DELETE;
import KEY_A = KeyCode.KEY_A;
import KEY_0 = KeyCode.KEY_0;
import KEY_9 = KeyCode.KEY_9;
import KEY_Z = KeyCode.KEY_Z;
import KEY_NUMPAD0 = KeyCode.KEY_NUMPAD0;
import KEY_NUMPAD9 = KeyCode.KEY_NUMPAD9;

/**
 * The status line message of each refusal of the navigation engine. A Record, so that a new NavMessage fails the type
 * check until it has its text here
 */
const NAV_MESSAGES: Record<NavMessage, StatusLineMessage> = {
    noApproach: "NO APPROACH",
    noActiveWaypoint: "NO ACTV WPT",
};

export interface PropsReadyEvent {
    propsReady: PageProps;
}

/**
 * The instrument without the sim's BaseInstrument lifecycle: every service, the pages and the tick loops. KLN90B (the
 * BaseInstrument) and the tests create one of these.
 */
export class KLN90BCore {
    public readonly bus = new EventBus();
    private keyboardEventSub: Subscription;

    private powerSupply: PowerSupply | undefined;
    private readonly hEventPublisher: HEventPublisher;
    private readonly settingSaveManager: KLN90BSettingSaveManager;

    private readonly mainScreen: NodeReference<DisplayComponent<any, any> | HTMLElement | SVGElement>;
    public readonly pageManager: PageManager;

    private tickManager: TickController | undefined;
    /** Public for the tests, which replace its random source */
    public failureTrigger: FailureTrigger | undefined;
    public failureDetector: FailureDetector | undefined;
    private userWaypointPersistor: UserWaypointPersistor | undefined;
    private flightplanStore: FlightplanStore | undefined;
    private hardware: Hardware = new Hardware();
    private simvarSync: SimVarSync | undefined;

    private audioGenerator: AudioGenerator | undefined;
    private readonly userSettings: KLN90BUserSettings;
    private temporaryWaypointDeleter: TemporaryWaypointDeleter | undefined;
    private readonly messageHandler: MessageHandler = new MessageHandler();
    private planeSettings: KLN90PlaneSettings | undefined;
    private wtFlightplanSync: WTFlightplanSync | undefined;
    private efbSaver: KlnEfbSaver | undefined;
    private efbLoader: KlnEfbLoader | undefined;
    /** The facility calls and the data file the boot waits on, so that the Turn-On page can name the one that hangs (#416) */
    private readonly pendingCalls = new PendingCalls();
    /** #461: how many times the user memory was lost, so that the boot's restore can tell that one happened while it ran */
    private memoryLossCount = 0;


    /**
     * @param platform Navdata, the user waypoint repository and the EFB route manager
     * @param dispatchInteractionEvent Where keyboard input is re-dispatched to. KLN90B passes its own
     * onInteractionEvent, so these events pass through BaseInstrument.onInteractionEvent as before.
     */
    constructor(private readonly platform: KLN90BPlatform, private readonly dispatchInteractionEvent: (args: string[]) => void) {
        this.mainScreen = FSComponent.createRef();

        this.userSettings = new KLN90BUserSettings(this.bus);
        this.settingSaveManager = new KLN90BSettingSaveManager(this.bus, this.userSettings);
        const saveKey = `${SimVar.GetSimVarValue('ATC MODEL', SimVarValueType.String)}.profile_1`;
        console.log(saveKey);
        this.settingSaveManager.load(saveKey);
        this.settingSaveManager.startAutoSave(saveKey);
        this.settingSaveManager.saveDataFormat(saveKey); //#575: every store has its format on disk
        //After the load and with the auto save running, so that the drawn values are stored (#459)
        EepromCalibration.drawMissing(KLN90BEepromSettings.getManager(this.bus));
        //#461: right after the load, so that the storage is wiped before every later handler of the event runs
        this.bus.getSubscriber<UserMemoryLostEvent>().on("userMemoryLost").handle(() => {
            wipeStorage(this.userSettings, this.bus);
            this.memoryLossCount++;
            this.postUserDataLost();
        });

        this.hEventPublisher = new HEventPublisher(this.bus);

        this.bus.getSubscriber<PowerEvent>().on("powerEvent").handle(evt => {
            //Every power change darkens the alert output and drops the tones that are left (#579)
            this.audioGenerator?.silence();
            if (!evt.isPowered) {
                this.messageHandler.clear();
            }
        });

        this.keyboardEventSub = this.bus.getSubscriber<KeyboardEvent>().on("keyboardevent").handle(this.handleKeyboardEvent.bind(this));

        this.pageManager = new PageManager();

    }

    /**
     * Builds all services. The xml is not available before BaseInstrument.Init.
     * @param xmlConfig
     */
    public init(xmlConfig: Document): Promise<void> {
        return this.asyncInit(xmlConfig).catch(e => {
            this.bus.getPublisher<ErrorEvent>().pub("error", e);
        });
    }

    /**
     * A callback for when sounds are done playing.  This is needed to support the sound server.
     * @param soundEventId The sound that got played.
     */
    public onSoundEnd(soundEventId: Name_Z): void {
        this.audioGenerator?.onSoundEnd(soundEventId);
    }

    public onInteractionEvent(args: Array<string>): void {
        try {
            if (this.hardware.isDisabled) {
                //#138, the maintainer's ruling: a unit taken out for hot swapping takes no input, the power and brightness
                //events included. The keyboard is re-dispatched through here, so it is ignored as well
                return;
            }

            let evt = args[0];

            if (this.hardware.isScanPulled) {
                switch (evt) {
                    case EVT_R_INNER_LEFT:
                        evt = EVT_R_SCAN_LEFT;
                        break;
                    case EVT_R_INNER_RIGHT:
                        evt = EVT_R_SCAN_RIGHT;
                        break;
                    case EVT_R_SCAN:
                        console.log("Scanmode off");
                        this.hardware.setScanPulled(false);
                        break;
                }
            } else {
                switch (evt) {
                    case EVT_R_SCAN:
                        console.log("Scanmode on");
                        this.hardware.setScanPulled(true);
                        break;
                }
            }
            console.log(args[0], evt);

            this.hEventPublisher.dispatchHEvent([evt]);
            switch (evt) {
                case EVT_L_KEYBOARD:
                    this.toggleKeyboard('LEFT');
                    return;
                case EVT_R_KEYBOARD:
                    this.toggleKeyboard('RIGHT');
                    return;
            }
            this.pageManager.onInteractionEvent(evt);
        } catch (e) {
            console.error(e);
            if (e instanceof Error) {
                this.bus.getPublisher<ErrorEvent>().pub("error", e);
            }
        }

    }

    /** Runs the action and shows on the error page what it throws, for code that a handler of the bus calls (#558) */
    private reportErrors(action: () => void): void {
        try {
            action();
        } catch (e) {
            console.error(e);
            if (e instanceof Error) {
                this.bus.getPublisher<ErrorEvent>().pub("error", e);
            }
        }
    }

    private async asyncInit(xmlConfig: Document) {

        //The xml is not available before init!
        const planeSettingsParser = new KLN90BPlaneSettingsParser();
        this.planeSettings = planeSettingsParser.parsePlaneSettings(xmlConfig);
        const lvars = this.planeSettings.lvars;
        this.hardware.setLVars(lvars);
        //#609: before the outputs exist, which claim the GPS SimVars at the boot and at the power-on of an engine-running
        //start: a unit that is disabled at the load leaves them to the other GPS. From the end of the boot SimVarSync polls it
        //Real unit: fictional, the unit is taken out of the aircraft for hot swapping
        this.hardware.isDisabled = !!SimVar.GetSimVarValue(lvars.DISABLE, SimVarValueType.Bool);
        const failures = new Failures(this.bus, KLN90BFailureSettings.getManager(this.bus), this.planeSettings);
        //The battery ages once per session, from the sim date of the last one (#461)
        const battery = new Battery(KLN90BFailureSettings.getManager(this.bus), failures);
        battery.age(SimVar.GetSimVarValue('E:ABSOLUTE TIME', SimVarValueType.Seconds));
        //The read of the EEPROM at the power-on is kept in VolatileMemory and judged by the detector, both built later;
        //no D-bar write or display tick asks before (#459)
        const eepromReadFailed = () => this.failureDetector !== undefined && this.failureDetector.actsOnUnit('eeprom');
        const eepromCalibration = new EepromCalibration(KLN90BEepromSettings.getManager(this.bus), eepromReadFailed);
        //One wiring for the whole unit: every interface SimVar goes through its ports (#451)
        const interconnect = new Interconnect(this.planeSettings, failures);

        const forceReadyToUse = this.isForceReadyToUse();

        console.log("forceReadyToUse", forceReadyToUse);

        this.pageManager.Init(this.bus, this.userSettings);
        if (planeSettingsParser.problems.length > 0) { //The page that shows them only exists after Init
            this.bus.getPublisher<PanelXmlErrorEvent>().pub("panelXmlErrors", planeSettingsParser.problems);
        }

        const brightnessManager = new BrightnessManager(this.bus, this.planeSettings);
        //The props of the Turn-On page: reduced until propsReady brings the full ones
        let welcomePageProps: WelcomePageProps | PageProps = {
            bus: this.bus,
            userSettings: this.userSettings,
            planeSettings: this.planeSettings,
            pageManager: this.pageManager,
            forceReadyToUse: forceReadyToUse,
            pendingCalls: this.pendingCalls,
        };
        //Through the interface: its type parameter is covariant, the class's is not, so only the interface widens to the core's settings
        const userSettingManager: UserSettingManager<KLN90BUserSettingsTypes> = this.userSettings;
        this.powerSupply = new PowerSupply({
            bus: this.bus,
            userSettings: userSettingManager,
            events: {toggle: EVT_POWER, on: EVT_POWER_ON, off: EVT_POWER_OFF},
            //Real unit: fictional as a signal. L:KLN90B_Power is the position of the front-panel power knob, which has no
            //connector pin. The supply itself is P901 pin 40 (Input.ElectricitySimVar, SimVarSync)
            powerLVar: this.planeSettings.lvars.POWER,
            batteryFailed: () => failures.isActive('battery'),
            //The power supply calls back from its handler of the bus, and the bus only logs what a handler throws, so
            //both callbacks publish their errors themselves. The power event follows all the same: the unit is on or
            //off whatever page failed, and the ticks of a powered unit run (#558)
            onPowerOn: () => this.reportErrors(() => this.pageManager.setCurrentPage(WelcomePage, welcomePageProps)),
            onPowerOff: () => this.reportErrors(() => this.pageManager.setCurrentPage(NullPage, {})),
        });
        this.bus.getSubscriber<PropsReadyEvent>().on("propsReady").handle(props => welcomePageProps = props);


        //From now on, the welcome page may be shown. This gives us time to initialize everything here.
        //Lots of coherent calls, might take a while


        this.audioGenerator = new AudioGenerator(this.bus, {
            alertingInstalled: this.planeSettings.output.altitudeAlertEnabled,
            onPattern: this.planeSettings.debugMode ? n => this.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", `BEEP: ${n}` as any) : undefined,
            volumeSink: v => SimVar.SetSimVarValue(lvars.ALERT_VOLUME, SimVarValueType.Number, v),
            alertSink: active => SimVar.SetSimVarValue(lvars.ALT_ALERT, SimVarValueType.Bool, active),
        }, this.userSettings.getSetting("altAlertVolume"));
        const sensors = new Sensors(this.bus, this.userSettings, this.planeSettings, interconnect, this.audioGenerator, this.messageHandler, this.hardware, this.platform.createGpsMeasurement(), this.platform.createAntennaAttitude(), this.platform.createSignalRandom(), failures, eepromCalibration);
        const failureOutputs = new FailureOutputs(this.bus, failures, interconnect, sensors.out);
        //The boot's own null-state pass (SensorsOut.reset) does not write the flag LVar L:KLN90B_HSI_TF_FLAGS, so a
        //superflag failed in an earlier session would leave what the LVar held, after an instrument reload say. This
        //writes only failed ports, so it changes nothing while nothing is failed (#459, design "The superflag port")
        failureOutputs.writeFailedNullStates();
        const transmitterStatus = new TransmitterStatus(this.bus, failures, interconnect, () => this.powerSupply!.isPoweredOn(), this.planeSettings.lvars);

        //The display ticks run from the start of the boot, so that the Turn-On page shows and checks the boot while it is
        //still under way (#416). The calculations are added once their services exist
        this.tickManager = new TickController(this.bus, [this.pageManager], [], [], []);
        this.tickManager.setEnabled(!this.hardware.isDisabled); //#609: before the power-on below

        this.hEventPublisher.startPublish();
        console.log("KLN 90B ready to show welcome page");

        if (forceReadyToUse) {
            this.powerSupply.forceReadyToUse();
        }

        let restoreSuccessFull = true;

        const facilityRepository = this.platform.getFacilityRepository(this.bus);

        const facilityLoader = new KLNFacilityLoader(
            trackFacilityClient(this.platform.createFacilityClient(this.bus), this.pendingCalls),
            facilityRepository,
        );

        sensors.in.gps.transmitters.setAirportFinder(new NearestAirportFinder(facilityLoader)); //#465: the spoofer's false position snaps to an airport
        const scanlists = new Scanlists(facilityLoader, this.bus);

        //#461: a power-on with the battery failed during the restore below wipes what the restore has already read
        const lossesBefore = this.memoryLossCount;
        this.userWaypointPersistor = new UserWaypointPersistor(this.bus, facilityRepository);
        try {
            this.userWaypointPersistor.restoreWaypoints();
        } catch (e) {
            restoreSuccessFull = false;
        }

        this.flightplanStore = new FlightplanStore(this.bus, facilityLoader, this.messageHandler, KLN90BUserFlightplansSettings.getManager(this.bus), {
            count: NUM_FLIGHTPLANS + 1,
            sizes: KLN90B_FLIGHTPLAN_SIZES,
            messages: KLN90B_DELETED_MESSAGES,
        });

        const nearestLists = new Nearestlists(facilityLoader, sensors, this.userSettings);
        const nearestUtils = new NearestUtils(facilityLoader);

        //B-4, #421: a waypoint that is no longer in the database is reported, which the active one is as well. Not
        //when the user memory was lost meanwhile, which is all that is reported then (#461)
        //Not for a coded terminal intersection (a digit in the ident): it lives only in a procedure, which a sim restart
        //removes anyway (6-5), and a generated DME arc entry is in no database at all (#542). A named terminal
        //fix is an ordinary INT, so B-4 applies to it
        let lastActiveWaypoint: Facility | null = await restoreLastActiveWaypoint(coreSettingsOf(this.userSettings), facilityLoader, lastActiveValue => {
            if (this.memoryLossCount === lossesBefore && !isCodedTerminalIntersection(lastActiveValue)) {
                this.messageHandler.addMessage(new OneTimeMessage([`WAYPOINT ${lastActiveValue.ident} DELETED`]));
            }
        });

        let stored: StoredFlightplans | null = null;
        if (restoreSuccessFull) {
            try {
                stored = await this.flightplanStore.read();
            } catch (e) {
                restoreSuccessFull = false;
                console.error(e);
            }
        }
        if (stored !== null) {
            this.flightplanStore.postDeleted(stored);
        }
        let flightplans = this.flightplanStore.createPlans(stored);

        if (this.memoryLossCount !== lossesBefore) {
            //#461: the user memory was lost while the restore ran. The holders built later read the wiped storage; what the
            //restore read before the wipe is dropped here, and so are the messages of the restore. Data the restore failed
            //on is wiped too, so its USER DATA LOST below is the one posted here
            restoreSuccessFull = true;
            lastActiveWaypoint = null;
            flightplans = this.flightplanStore.createPlans(null);
            this.postUserDataLost();
        }

        const userDataFormat = this.userSettings.getSetting("userDataFormat");
        if (userDataFormat.get() !== 2 || !restoreSuccessFull) {
            //Write the empty state over data that could not be restored, so that it is lost once. The slots are read as V2
            //whatever the format says, and data that does not parse as V2 fails the restore, the V1 data of version 1
            //among it (#575). The restored waypoints are kept when only a plan failed. A format other than 2 that
            //restored is written again as it was read
            this.userWaypointPersistor.persistAllWaypoints();
            for (const plan of flightplans) {
                this.flightplanStore.persist(plan);
            }
            userDataFormat.set(2);
        }

        //#562: after the restore of the user waypoints, so that the remarks of earlier versions find the user airports
        const remarksManager = new RemarksManager(this.bus, KLN90BUserRemarkSettings.getManager(this.bus), {slotCount: NUM_REMARKS, lineLength: 11});
        reportErrors(remarksManager.migrate(facilityLoader).then(() => remarksManager.dropMissing(facilityLoader, facilityRepository)), this.bus); //#563


        const memory = new VolatileMemory(this.bus, this.userSettings, facilityLoader, sensors, scanlists, flightplans, lastActiveWaypoint, failures);

        this.wtFlightplanSync = new WTFlightplanSync(this.bus, facilityLoader, this.planeSettings.flightPlannerId, memory.navPage.activeWaypoint, {
            writesGpsSimVars: () => interconnect.writesGpsSimVars,
            isSending: () => this.powerSupply!.isPoweredOn() && interconnect.gps(interconnect.navData).isTransmitting,
            isDisabled: () => this.hardware.isDisabled,
        }, kln90bPlannerContent(memory.navPage.activeWaypoint));
        failureOutputs.setPlannerSync(this.wtFlightplanSync);
        transmitterStatus.setStarted(() => memory.transmittersStarted);

        const areaCompletion = new AreaCompletion(facilityLoader);
        const airspaceAlert = new AirspaceAlert(coreSettingsOf(this.userSettings), sensors.in.gps, sensors.in.airdata, memory.navPage, this.messageHandler, facilityLoader, areaCompletion, KLN90B_AIRSPACE_TEXTS);
        const vnav = new Vnav(memory.navPage, sensors, flightplans[0]);

        const navPage = memory.navPage;
        const magvar = new KLNMagvar(() => sensors.in.gps.coords, {
            get userMagvar(): number {
                return navPage.userMagvar;
            },
            set userMagvar(value: number) {
                navPage.userMagvar = value;
            },
            obsWaypoint: () => navPage.navmode === NavMode.ENR_OBS || navPage.navmode === NavMode.ARM_OBS ? navPage.activeWaypoint.getActiveWpt() : null,
        });

        const modeController = new ModeController(this.bus, memory.navPage, flightplans[0], this.planeSettings, sensors, magvar);

        //The engine reports what it refused without a text; the KLN 90B says it on its status line
        const statusLinePublisher = this.bus.getPublisher<StatusLineMessageEvents>();
        this.bus.getSubscriber<NavEvents>().on("navMessage").handle(message => {
            statusLinePublisher.pub("statusLineMessage", NAV_MESSAGES[message]);
        });


        this.failureTrigger = new FailureTrigger(this.bus, failures, () => sensors.in.gps.simTimeUnix / 1000); //simTimeUnix is in ms

        const failureDetector = this.failureDetector = new FailureDetector(failures, () => memory.failureDetection, interconnect.commanded, () => sensors.in.gps.simTimeUnix / 1000);

        //Built where the props are, after the facility inits: its constructor reads the sim's data base cycles
        let database: Database | null = null;
        //Their conditions are computed in the calculation tick, right before the message handler asks them
        const planeSettings = this.planeSettings;
        const integrity: IntegrityMessages = {
            databaseOutOfDate: new DatabaseOutOfDateMessage([...KLN90B_DATABASE_OUT_OF_DATE_TEXT], () => database),
            raimNotAvailable: new RaimNotAvailableMessage([...KLN90B_RAIM_NOT_AVAILABLE_TEXT], sensors.in.gps, memory.navPage),
            badGeometry: new BadGeometryMessage([...KLN90B_BAD_GEOMETRY_TEXT], sensors.in.gps, memory.navPage),
            armGpsApproach: new ArmGPSApproachMessage([...KLN90B_ARM_GPS_APPROACH_TEXT], memory.navPage),
            ifRequiredSelectObs: new IfRequiredSelectObsMessage([...KLN90B_IF_REQUIRED_SELECT_OBS_TEXT], memory.navPage, modeController),
            pressAltToSetBaro: new PressAltToSetBaroMessage([...KLN90B_PRESS_ALT_TO_SET_BARO_TEXT], memory.navPage, () => {
                const main = this.pageManager.getCurrentPage();
                return main instanceof MainPage && main.getLeftPage() instanceof AltPage;
            }, () => isBaroTransmitted(planeSettings)),
            badGeometryApproach: new BadGeometryApproachMessage([...KLN90B_BAD_GEOMETRY_APPROACH_TEXT], sensors.in.gps, memory.navPage),
            aprModeInhibited: new AprModeInhibitedMessage([...KLN90B_APR_MODE_INHIBITED_TEXT], memory.navPage),
            pressGpsApr: new PressGpsAprMessage([...KLN90B_PRESS_GPS_APR_TEXT], memory.navPage),
        };

        //#589: STA 5's RAIM prediction, one prediction per calculation tick, ticked right after the receiver
        const raimSeries = new RaimPredictionSeries(sensors.in.gps.raimPrediction);

        const rollCommandLimiter = new RollCommandLimiter(memory.navPage);

        this.tickManager.addCalculations(
            [
                sensors,
                raimSeries,
                this.failureTrigger,
                failureDetector,
                magvar,
                nearestLists.ndbNearestList,
                nearestLists.aptNearestList,
                nearestLists.vorNearestList,
                modeController,
                new NavCalculator(sensors, memory.navPage, magvar, coreSettingsOf(this.userSettings), modeController, this.planeSettings),
                airspaceAlert,
                //#699: after the alert, whose own search goes first
                areaCompletion,
                new HtAboveAirportAlert(memory.navPage, this.planeSettings, sensors, this.userSettings),
                new AltAlert(memory.navPage, () => memory.navPage.nav4SelectedAltitude, this.planeSettings.output.altitudeAlertEnabled, sensors.in.airdata, this.audioGenerator!, coreSettingsOf(this.userSettings)),
                new Timers(this.bus, sensors, this.userSettings, memory.dtPage),
                vnav,
                new VnavAlert(vnav, memory.navPage, this.pageManager, this.messageHandler),
                integrity.databaseOutOfDate,
                integrity.raimNotAvailable,
                integrity.badGeometry,
                integrity.armGpsApproach,
                integrity.ifRequiredSelectObs,
                integrity.pressAltToSetBaro,
                integrity.badGeometryApproach,
                integrity.aprModeInhibited,
                integrity.pressGpsApr,
                this.messageHandler,
                new RollSteeringController(sensors, memory, rollCommandLimiter),
            ], [
                new FastNavigation(memory.navPage, sensors.out),
                new RollCommandTick(memory.navPage, rollCommandLimiter, sensors.out),
            ], [
                new SignalOutputFillterTick(sensors.out),
            ]);

        this.simvarSync = new SimVarSync(this.powerSupply, this.planeSettings, interconnect, this.tickManager, modeController, this.pageManager, brightnessManager, this.wtFlightplanSync, this.hardware, failureOutputs);

        const msa = new MSA();

        //After VolatileMemory, whose power-on reset removes the procedures and drops the Direct To before the purge runs (#94, #422)
        this.temporaryWaypointDeleter = new TemporaryWaypointDeleter(facilityRepository, this.bus, flightplans, memory.navPage.activeWaypoint);

        if (!restoreSuccessFull) {
            this.messageHandler.addMessage(new OneTimeMessage(["USER DATA LOST"]));
        }

        const sidstar = new SidStar(facilityLoader, sensors.in.gps, KLN90B_PROCEDURE_NAMES);

        const approachesInstalled = this.planeSettings.input.externalSwitches.appArmSwitchInstalled; //#479: APT 8 (3-49)
        this.platform.getRouteManager().then(manager => {
            this.efbSaver = new KlnEfbSaver(manager, flightplans[0], () => {
                //Real unit: the route stands for the flight plan the unit sends as navigation data (see WTFlightplanSync)
                //#353: the GPS that replaced the unit for hot swapping answers the EFB
                return interconnect.gps(interconnect.navData).isTransmitting && !this.hardware.isDisabled;
            });
            this.efbLoader = new KlnEfbLoader({
                bus: this.bus,
                facilityLoader,
                messageHandler: this.messageHandler,
                routeManager: manager,
                flightplans,
                facilityRepository,
                sidstar,
                modeController,
                sizes: KLN90B_FLIGHTPLAN_SIZES,
                deletedMessages: KLN90B_DELETED_MESSAGES,
                approachesInstalled,
                accepts: () => {
                    if (this.hardware.isDisabled) { //#188. The state SimVarSync keeps, not the LVar (#353)
                        //A route that is synced for the GPS that replaced the KLN must not change the FPL 0 of the suspended KLN. The route is dropped, not loaded on resume
                        console.log("Ignoring route, because the unit is disabled for hot swapping");
                        return false;
                    }

                    if (!interconnect.navData.isTransmitting) {
                        //#458: a failed nav data port is ignored in both directions. The port itself, not the gps() gate: the
                        //loader loads whatever Output.WriteGPSSimVars says
                        console.log("Ignoring route, because the nav data port is failed");
                        return false;
                    }
                    return true;
                },
                showFpl0: () => {
                    const currentPage = this.pageManager.getCurrentPage();
                    if (currentPage instanceof MainPage) { //We might still be on the self-test page
                        currentPage.replaceLeftBasePage(new Fpl0Page(currentPage.props));
                    }
                },
                onUserDatabaseFull: () => this.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "USR DB FULL"),
            });
        });

        Promise.all([nearestUtils.init(), nearestLists.init(), airspaceAlert.init(), areaCompletion.init(), this.pendingCalls.track("msa.json", msa.init(this.planeSettings.basePath))]).then(() => {
            const props: PageProps = {
                ref: this.mainScreen,
                bus: this.bus,
                userSettings: this.userSettings,
                planeSettings: this.planeSettings!,
                failures: failures,
                battery: battery,
                failureDetector: failureDetector,
                eepromCalibration: eepromCalibration,
                sensors: sensors,
                raimSeries: raimSeries,
                pageManager: this.pageManager,
                messageHandler: this.messageHandler,
                hardware: this.hardware,
                memory: memory,
                facilityLoader: facilityLoader,
                facilityRepository: facilityRepository,
                nearestLists: nearestLists,
                nearestUtils: nearestUtils,
                remarksManager: remarksManager,
                scanLists: scanlists,
                msa: msa,
                vnav: vnav,
                modeController: modeController,
                database: database = new Database(() => sensors.in.gps.timeZulu),
                magvar: magvar,
                sidstar: sidstar,
                pendingCalls: this.pendingCalls,
            };

            this.messageHandler.persistentMessages = buildPersistentMessages(props, integrity);

            console.log("Props ready", props);
            this.bus.getPublisher<PropsReadyEvent>().pub("propsReady", props);

            //this.bus.onAll(console.log);

        }).catch(e => {
            this.bus.getPublisher<ErrorEvent>().pub("error", e);
        });
    }

    /**
     * #461: the message list of a power-on that lost the user memory holds USER DATA LOST (B-4) and nothing posted before
     */
    private postUserDataLost(): void {
        this.messageHandler.clear();
        this.messageHandler.addMessage(new OneTimeMessage(["USER DATA LOST"]));
    }

    /**
     * #83: the keyboard H event of a side. A cursor that is off is turned on first with that side's CRSR, under its
     * rules, then keyboard mode is entered under the rules of the left click on the CRSR field, or left when it is on.
     * Keyboard mode takes every input device of the sim, so the event does nothing, no CRSR either, where no CRSR field
     * can show and the click cannot enter it: without a status line (Super NAV 5, the Turn-On page, a unit that is off)
     * and on the MSG page, which stays open (the maintainer, 2026-12-29, #636)
     */
    private toggleKeyboard(side: KeyboardSide) {
        const page = this.pageManager.getCurrentPage();
        if (!page.hasStatusline() || page.isMessagePageShown()) {
            return;
        }
        const cursorActive = side === 'LEFT' ? page.isLeftCursorActive() : page.isRightCursorActive();
        if (!cursorActive) {
            this.pageManager.onInteractionEvent(side === 'LEFT' ? EVT_L_CURSOR : EVT_R_CURSOR);
        }
        this.pageManager.toggleKeyboard(side);
    }

    private handleKeyboardEvent(data: KeyboardEventData) {
        switch (data.keyCode) {
            case KEY_ENTER:
                this.dispatchInteractionEvent([EVT_ENT]);
                break;
            case KEY_PAGE_UP:
                switch (data.side) {
                    case "LEFT":
                        this.dispatchInteractionEvent([EVT_L_INNER_RIGHT]);
                        break;
                    case "RIGHT":
                        this.dispatchInteractionEvent([EVT_R_INNER_RIGHT]);
                        break;
                }
                break;
            case KEY_PAGE_DOWN:
                switch (data.side) {
                    case "LEFT":
                        this.dispatchInteractionEvent([EVT_L_INNER_LEFT]);
                        break;
                    case "RIGHT":
                        this.dispatchInteractionEvent([EVT_R_INNER_LEFT]);
                        break;
                }
                break;
            case KEY_BACK_SPACE:
            case KEY_END:
                switch (data.side) {
                    case "LEFT":
                        this.dispatchInteractionEvent([EVT_L_OUTER_LEFT]);
                        break;
                    case "RIGHT":
                        this.dispatchInteractionEvent([EVT_R_OUTER_LEFT]);
                        break;
                }
                break;
            case KEY_HOME:
                switch (data.side) {
                    case "LEFT":
                        this.dispatchInteractionEvent([EVT_L_OUTER_RIGHT]);
                        break;
                    case "RIGHT":
                        this.dispatchInteractionEvent([EVT_R_OUTER_RIGHT]);
                        break;
                }
                break;
            case KEY_DELETE:
                this.dispatchInteractionEvent([EVT_CLR]);
                break;
            default:
                if (data.keyCode >= KEY_0 && data.keyCode <= KEY_9 || //Number row
                    data.keyCode >= KEY_A && data.keyCode <= KEY_Z) { //Letters
                    const key = String.fromCharCode(data.keyCode).toUpperCase();
                    this.dispatchInteractionEvent([EVT_KEY + data.side + ":" + key]);
                } else if (data.keyCode >= KEY_NUMPAD0 && data.keyCode <= KEY_NUMPAD9) { //Numpad
                    const key = String(data.keyCode - 96);
                    this.dispatchInteractionEvent([EVT_KEY + data.side + ":" + key]);
                }
        }
    }

    /**
     * True if this is not a cold and dark start. The KLN90B should be started running and ready to use
     * @private
     */
    private isForceReadyToUse(): boolean {
        return !!SimVar.GetSimVarValue("ENG COMBUSTION:1", SimVarValueType.Bool);
    }


}