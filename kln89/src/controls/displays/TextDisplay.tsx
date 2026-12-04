import {FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {NO_CHILDREN, UiElement} from "../../pages/Page";
import {TickController} from "@klncore/TickController";

/**
 * Displays a simple dynamic text. A change of the text shows in the next display tick
 */
export class TextDisplay implements UiElement {
    readonly children = NO_CHILDREN;
    private ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    constructor(public text: string) {
    }

    render(): VNode {
        return (<span ref={this.ref}>{this.text}</span>);
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(this.ref)) {
            return;
        }
        if (this.ref.instance.textContent !== this.text) {
            this.ref.instance.textContent = this.text;
        }
    }
}
