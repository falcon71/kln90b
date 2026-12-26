import {ComponentProps, DisplayComponent, EventBus, FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";

export interface PanelXmlErrorEvent {
    /**
     * One line for each invalid panel.xml value (KLN89BPlaneSettingsParser.problems)
     */
    panelXmlErrors: string[];
}

export interface PanelXmlErrorPageProps extends ComponentProps {
    bus: EventBus;
}

/**
 * Shows the invalid panel.xml values to the aircraft developer (#145 of the KLN 90B). The unit keeps running with the
 * defaults, so OK only closes the page. Plain HTML over the display, not part of the real unit (spec of session 1,
 * section 11); it shows at once, as the error page does. A copy of the KLN 90B's PanelXmlErrorPage.
 */
export class PanelXmlErrorPage extends DisplayComponent<PanelXmlErrorPageProps> {

    private readonly containerRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();
    private readonly messageRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();
    private readonly okRef: NodeReference<HTMLButtonElement> = FSComponent.createRef<HTMLButtonElement>();

    constructor(props: PanelXmlErrorPageProps) {
        super(props);

        props.bus.getSubscriber<PanelXmlErrorEvent>().on("panelXmlErrors").handle(this.showProblems.bind(this));
    }

    render(): VNode {
        return (<div ref={this.containerRef} class="panelxmlerrorpage d-none">
            <div class="error-header">The panel.xml configuration of the KLN 89B has invalid values. The defaults are
                used instead:
            </div>
            <div class="error-message" ref={this.messageRef}></div>
            <div class="error-buttons">
                <button class="error-button" ref={this.okRef} type="button">OK</button>
            </div>
        </div>);
    }

    public override onAfterRender(thisNode: VNode): void {
        this.okRef.instance.onclick = this.ok.bind(this);
    }

    private showProblems(problems: string[]): void {
        this.messageRef.instance.innerHTML = "";
        for (const problem of problems) {
            const line = document.createElement("div");
            line.textContent = problem;
            this.messageRef.instance.appendChild(line);
        }
        this.containerRef.instance.classList.remove("d-none");
    }

    private ok(): void {
        this.containerRef.instance.classList.add("d-none");
    }
}
