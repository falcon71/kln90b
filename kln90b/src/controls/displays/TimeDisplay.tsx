import {FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {NO_CHILDREN, UiElement} from "../../pages/Page";
import {TickController} from "@klncore/TickController";
import {padInt} from "@klncore/data/NumberFormat";
import {TimeStamp} from "@klncore/data/Time";

/**
 * Displays a time in the format HH:MM, or the empty text without a time
 */
export class TimeDisplay implements UiElement {
    readonly children = NO_CHILDREN;
    public isVisible = true;
    private readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    /**
     * @param time The time shown
     * @param emptyText Shown without a time; five characters wide
     */
    constructor(public time: TimeStamp | null = null, private readonly emptyText: string = "--:--") {
    }

    render(): VNode {
        return (<span ref={this.ref}>{this.formatTime()}</span>);
    }

    public tick(blnk: boolean): void {
        if (!TickController.checkRef(this.ref)) {
            return;
        }
        if (this.isVisible) {
            this.ref!.instance.classList.remove("d-none");
        } else {
            this.ref!.instance.classList.add("d-none");
        }
        this.ref.instance.innerText = this.formatTime();
    }

    private formatTime(): string {
        if (this.time === null) {
            return this.emptyText;
        }

        return `${padInt(this.time.getHours(), 2)}:${padInt(this.time.getMinutes(), 2)}`;
    }
}