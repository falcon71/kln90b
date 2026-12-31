import {AirportFacility, ComponentProps, DisplayComponentFactory, EventBus, FacilityType, FSComponent, ICAO} from "@microsoft/msfs-sdk";
import {DisplayTickable} from "@klncore/TickController";
import {Page, PageProps} from "./Page";
import {NullPage} from "./NullPage";
import {MainPage} from "./MainPage";
import {PageContainer} from "../controls/PageContainer";
import {buildPageTree} from "./PageTrees";
import {PAGE_TYPES} from "../Screen";
import {PowerOnPage} from "./PowerOnPage";
import {FullScreenPage} from "./FullScreenPage";
import {SelfTestPage} from "./startup/SelfTestPage";
import {Apt5Page} from "./AptPage";
import {frequencyRows} from "./AirportRows";
import {FourLinePage} from "./FourLinePage";

/** A start-up the Power-On page shows: whether it is forced (the engine running), and whether its time has run out */
interface PendingStartup {
    readonly forced: boolean;
    timeUp: boolean;
}

/**
 * Owns the page container and decides which full page it shows: the NullPage while the unit is off, the PowerOnPage
 * during the start-up, MainPage while it runs.
 *
 * The start-up waits for the boot (spec of session 8b, section 7.6): a power-on before the boot is done shows the
 * Power-On page, and the boot's end (`bootDone`) goes on from it. `continueStartup` is the one place that leaves the
 * Power-On page.
 */
export class PageManager implements DisplayTickable {

    private container: PageContainer | null = null;
    private bus: EventBus | null = null;
    /** The services, once the boot is done */
    private props: PageProps | null = null;
    /** The start-up the Power-On page shows, while it waits for its time or the boot; null otherwise */
    private startup: PendingStartup | null = null;

    onInteractionEvent(evt: string): void {
        if (this.container) {
            this.container.onInteractionEvent(evt);
        } else {
            //The sim sends H events from the first frame, before the instrument's Init
            console.error(`Event ${evt} ignored, the page manager is not initialized`);
        }
    }

    /** Builds the page container in the instrument's container and shows the NullPage */
    Init(bus: EventBus): void {
        console.log("PageManager ready");
        this.bus = bus;
        this.setupContainer(PageContainer, {
            bus,
            keyboardStartable: () => this.getMainPage()?.canStartKeyboard() ?? false,
            keyboardAvailable: () => this.getMainPage()?.isKeyboardAvailable() ?? false,
        });
        this.setCurrentPage(NullPage, {});
    }

    public setCurrentPage<T extends ComponentProps>(type: DisplayComponentFactory<T>, props: T): void {
        this.container!.setCurrentPage(type, props);
    }

    /**
     * The start-up after a power-on (spec of session 2, sections 4 and 5; spec of session 8b, section 7.6). By the knob:
     * the Power-On page, and when its time has run out and the boot is done the main page with the Self Test page over
     * it. Forced, the power-on of a start with the engine running: the frame at once when the boot is done, else the
     * Power-On page without the animation until it is
     * @param props the services, or null while the boot is not done
     * @param forced whether this is the forced power-on of a start with the engine running
     */
    public startPowerOn(props: PageProps | null, forced: boolean = false): void {
        if (props !== null) {
            this.props = props;
        }
        const startup: PendingStartup = {forced, timeUp: false};
        this.startup = startup;
        if (forced && this.props !== null) {
            this.continueStartup();
            return;
        }
        this.setCurrentPage(PowerOnPage, {
            bus: this.bus!,
            forced,
            onDone: () => {
                startup.timeUp = true;
                this.continueStartup();
            },
        });
    }

    /**
     * The boot is done: a start-up that waits for it goes on
     * @param props the services
     */
    public bootDone(props: PageProps): void {
        this.props = props;
        this.continueStartup();
    }

    /** The unit is off: the NullPage, and a start-up that waited is dropped */
    public powerOff(): void {
        this.startup = null;
        this.setCurrentPage(NullPage, {});
    }

    /**
     * Leaves the Power-On page once both the boot and the page allow it. Forced, the frame at its first page, or the
     * Self Test page when the self test failed (as the KLN 90B's Turn-On page does, #416); by the knob, the Self Test page
     * once the Power-On page's time has run out
     */
    private continueStartup(): void {
        const startup = this.startup;
        const props = this.props;
        if (startup === null || props === null || !(startup.forced || startup.timeUp)) {
            return;
        }
        this.startup = null;
        if (startup.forced && !props.memory.selfTestFailed) {
            this.startMainPage(props);
        } else {
            this.startMainPage(props, p => new SelfTestPage(p));
        }
    }

    /**
     * The main page at its first page (3-7): APT 5 of the waypoint remembered from the power-off (the core's
     * ActiveWaypoint.rememberActive) when that is an airport with comm frequencies, NAV 1 for every other waypoint and for
     * none (checked in the KLN 89 trainer, 2026-12-31, #641). The KLN 90B shows the page of any waypoint instead (KLN 90B 3-8)
     * @param props the services
     * @param firstOverlay builds the full-screen page that shows over the frame from the first moment: the first
     * start-up page. Without it the frame shows at once, as after a start with the engine running
     */
    public startMainPage(props: PageProps, firstOverlay?: (props: PageProps) => FullScreenPage): void {
        //The boot ends here, on the Self Test page and at a start with the engine running alike
        props.outputs.setRs232Transmitting(true);
        const last = props.memory.nav.startPageWaypoint;
        let firstPage: FourLinePage;
        if (last !== null && ICAO.getFacilityTypeFromValue(last.icaoStruct) === FacilityType.Airport
            && frequencyRows(last as AirportFacility).length > 0) {
            //The page shows the airport itself, not the nearest one: a state set by hand, as the KLN 90B's start does
            const apt = props.memory.aptPage;
            apt.facility = last as AirportFacility;
            apt.ident = last.icaoStruct.ident;
            apt.lastMatch = null;
            apt.nearest = false;
            firstPage = new Apt5Page(props);
        } else {
            const Nav1 = buildPageTree(props)[PAGE_TYPES.indexOf('NAV')][0];
            firstPage = new Nav1(props);
        }
        this.setCurrentPage(MainPage, {...props, page: firstPage, firstOverlay: firstOverlay?.(props)});
    }

    public getCurrentPage(): Page {
        return this.container!.getCurrentPage();
    }

    /**
     * The main page, or null while another page is shown, as when the unit is off
     */
    public getMainPage(): MainPage | null {
        const page = this.getCurrentPage();
        return page instanceof MainPage ? page : null;
    }

    /** Whether keyboard mode is on (PageContainer) */
    public isKeyboardActive(): boolean {
        return this.container?.isKeyboardActive ?? false;
    }

    /**
     * Ends keyboard mode when it is on, and otherwise starts it where it is available. KLN89BCore turns the cursor on
     * before (PageContainer.toggleKeyboard)
     */
    public toggleKeyboard(): void {
        this.container!.toggleKeyboard();
    }

    /** Ends keyboard mode when it is on, as the KLN 90B's PageManager.resetKeyboard (PageContainer) */
    public resetKeyboard(): void {
        this.container!.resetKeyboard();
    }

    tick(blink: boolean): void {
        this.container!.tick(blink);
    }

    private setupContainer<T extends ComponentProps>(type: DisplayComponentFactory<T>, props: T): void {
        const container = FSComponent.buildComponent(type, props);
        this.container = container!.instance as unknown as PageContainer;
        FSComponent.render(this.container.render()!, document.getElementById('InstrumentsContainer'));
    }
}
