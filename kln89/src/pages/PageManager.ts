import {ComponentProps, DisplayComponentFactory, EventBus, FSComponent} from "@microsoft/msfs-sdk";
import {DisplayTickable} from "@klncore/TickController";
import {Page, PageProps} from "./Page";
import {NullPage} from "./NullPage";
import {MainPage} from "./MainPage";
import {PageContainer} from "../controls/PageContainer";
import {buildPageTree} from "./PageTrees";
import {PAGE_TYPES} from "../Screen";

/**
 * Owns the page container and decides which full page it shows: the NullPage while the unit is off, MainPage while it
 * runs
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
        this.setupContainer(PageContainer, {bus});
        this.setCurrentPage(NullPage, {});
    }

    public setCurrentPage<T extends ComponentProps>(type: DisplayComponentFactory<T>, props: T): void {
        this.container!.setCurrentPage(type, props);
    }

    /** The main page after a power-on, with NAV 1 */
    public startMainPage(props: PageProps): void {
        const Nav1 = buildPageTree(props)[PAGE_TYPES.indexOf('NAV')][0];
        const firstPage = new Nav1(props);
        this.setCurrentPage(MainPage, {...props, page: firstPage});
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

    tick(blink: boolean): void {
        this.container!.tick(blink);
    }

    private setupContainer<T extends ComponentProps>(type: DisplayComponentFactory<T>, props: T): void {
        const container = FSComponent.buildComponent(type, props);
        this.container = container!.instance as unknown as PageContainer;
        FSComponent.render(this.container.render()!, document.getElementById('InstrumentsContainer'));
    }
}
