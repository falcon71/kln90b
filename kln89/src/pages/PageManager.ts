import {ComponentProps, DisplayComponentFactory, EventBus, FSComponent} from "@microsoft/msfs-sdk";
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

/**
 * Owns the page container and decides which full page it shows: the NullPage while the unit is off, the PowerOnPage
 * during the start-up, MainPage while it runs
 */
export class PageManager implements DisplayTickable {

    private container: PageContainer | null = null;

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
     * The start-up after a power-on by the knob: the Power-On page, and when its time has run out the main page with
     * the Self Test page over it (spec of session 2, sections 4 and 5)
     */
    public startPowerOn(props: PageProps): void {
        this.setCurrentPage(PowerOnPage, {...props, onDone: () => this.startMainPage(props, p => new SelfTestPage(p))});
    }

    /**
     * The main page with NAV 1, which is the first page after a power-on until session 8 has the active waypoint
     * @param props the services
     * @param firstOverlay builds the full-screen page that shows over the frame from the first moment: the first
     * start-up page. Without it the frame shows at once, as after a start with the engine running
     */
    public startMainPage(props: PageProps, firstOverlay?: (props: PageProps) => FullScreenPage): void {
        const Nav1 = buildPageTree(props)[PAGE_TYPES.indexOf('NAV')][0];
        const firstPage = new Nav1(props);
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

    tick(blink: boolean): void {
        this.container!.tick(blink);
    }

    private setupContainer<T extends ComponentProps>(type: DisplayComponentFactory<T>, props: T): void {
        const container = FSComponent.buildComponent(type, props);
        this.container = container!.instance as unknown as PageContainer;
        FSComponent.render(this.container.render()!, document.getElementById('InstrumentsContainer'));
    }
}
