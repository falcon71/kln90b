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

    public readonly userSettings: KLN89BUserSettings;
    private readonly settingSaveManager: KLN89BSettingSaveManager;
    private readonly hEventPublisher: HEventPublisher;
    private readonly hardware: Hardware = new Hardware();
    private powerSupply: PowerSupply | undefined;
    private tickController: TickController | undefined;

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
        const props: PageProps = {
            bus: this.bus,
            userSettings: this.userSettings,
            planeSettings: planeSettings,
            pageManager: this.pageManager,
            hardware: this.hardware,
            memory: memory,
            unitFormat: new UnitFormat(userSettingManager),
        };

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
                    this.pageManager.startMainPage(props);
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
        this.tickController = new TickController(this.bus, [this.pageManager], [], []);

        this.hEventPublisher.startPublish();
        console.log(`KLN 89B ${VERSION} ready`);

        this.bus.getPublisher<PropsReadyEvent>().pub("propsReady", props);
    }
}
