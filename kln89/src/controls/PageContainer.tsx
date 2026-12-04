import {
    ComponentProps,
    DisplayComponent,
    DisplayComponentFactory,
    EventBus,
    FSComponent,
    NodeReference,
    VNode,
} from "@microsoft/msfs-sdk";
import {DisplayTickable} from "@klncore/TickController";
import {Page} from "../pages/Page";
import {ErrorPage} from "./ErrorPage";
import {PanelXmlErrorPage} from "./PanelXmlErrorPage";

export interface PageContainerProps extends ComponentProps {
    bus: EventBus;
}

/**
 * What stays while the pages change: the display (the classes KLN89B.scss styles) with the current page in its glow
 * layer, and the two error pages over it. The error pages are beside the display, not in it: they are plain HTML and
 * no part of the dot matrix, so the screen reader of the tests, which reads the display, never sees them.
 */
export class PageContainer extends DisplayComponent<PageContainerProps> implements DisplayTickable {

    private readonly containerRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();
    private currentPage: DisplayComponent<any> & Page | undefined;

    render(): VNode {
        return (
            <div class="kln89b">
                <div class="screen">
                    <div ref={this.containerRef} class="glow"></div>
                </div>
                <PanelXmlErrorPage bus={this.props.bus}></PanelXmlErrorPage>
                <ErrorPage bus={this.props.bus}></ErrorPage>
            </div>
        );
    }

    tick(blink: boolean): void {
        this.getCurrentPage().tick(blink);
        this.getCurrentPage().children.walk(el => el.tick(blink));
    }

    /**
     * Swaps the full page at once, the one exception to the rule that the DOM changes only in a display tick: a
     * power-off stops the ticks, so no later tick could draw the dark screen
     */
    public setCurrentPage<T extends ComponentProps>(type: DisplayComponentFactory<T>, props: T): void {
        this.currentPage?.destroy();

        const page = FSComponent.buildComponent(type, props);
        this.currentPage = page?.instance as unknown as DisplayComponent<any> & Page;

        this.containerRef.instance.innerHTML = "";
        FSComponent.render(this.currentPage.render()!, this.containerRef.instance);
    }

    onInteractionEvent(evt: string): void {
        this.getCurrentPage().onInteractionEvent(evt);
    }

    public getCurrentPage(): DisplayComponent<any> & Page {
        return this.currentPage!;
    }
}
