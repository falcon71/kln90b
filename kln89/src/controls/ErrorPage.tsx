import {ComponentProps, DisplayComponent, EventBus, FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {ErrorEvent} from "@klncore/ErrorEvent";
import {VERSION} from "../Version";

export interface ErrorPageProps extends ComponentProps {
    bus: EventBus;
}

/**
 * Shows an error of the unit's code to the aircraft developer or the pilot, so that it gets reported. Plain HTML over the
 * display and not part of the real unit (spec of session 1, section 11). It shows at once when the error is published,
 * not in a display tick: the error may have stopped the ticks. A copy of the KLN 90B's ErrorPage.
 *
 * Whoever publishes the error has logged it to the console already (KLN89BCore, TickController, reportErrors).
 */
export class ErrorPage extends DisplayComponent<ErrorPageProps> {

    private readonly containerRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();
    private readonly errorRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();
    private readonly okRef: NodeReference<HTMLButtonElement> = FSComponent.createRef<HTMLButtonElement>();
    private readonly okSuppressRef: NodeReference<HTMLButtonElement> = FSComponent.createRef<HTMLButtonElement>();

    private showErrors: boolean = true;

    constructor(props: ErrorPageProps) {
        super(props);

        props.bus.getSubscriber<ErrorEvent>().on("error").handle(this.showError.bind(this));
    }

    render(): VNode {
        return (<div ref={this.containerRef} class="errorpage d-none">
            <div class="error-header">An error occurred in the KLN 89B. Please report it at
                https://github.com/falcon71/kln90b or on Discord:
            </div>
            <div class="error-message" ref={this.errorRef}></div>
            <div class="error-buttons">
                <button class="error-button" ref={this.okRef} type="button">OK</button>
                <div>KLN 89B {VERSION}</div>
                <button class="error-button" ref={this.okSuppressRef} type="button">OK and suppress further errors</button>
            </div>
        </div>);
    }

    public override onAfterRender(thisNode: VNode): void {
        this.okRef.instance.onclick = this.ok.bind(this);
        this.okSuppressRef.instance.onclick = this.okAndSuppress.bind(this);
    }

    private showError(error: Error): void {
        if (this.showErrors) {
            //Text, not HTML: the message of an error is no markup
            this.errorRef.instance.textContent = `${error.toString()}\n${error.stack ?? ''}`;
            this.containerRef.instance.classList.remove("d-none");
        }
    }

    private ok(): void {
        this.containerRef.instance.classList.add("d-none");
    }

    private okAndSuppress(): void {
        this.showErrors = false;
        this.containerRef.instance.classList.add("d-none");
    }
}
