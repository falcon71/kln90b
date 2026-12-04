import {FSComponent, NodeReference, VNode} from '@microsoft/msfs-sdk';
import {EnterResult, Field} from "../pages/CursorController";
import {NO_CHILDREN} from '../pages/Page';
import {TickController} from "@klncore/TickController";
import {CursorLook, showFieldLook} from "./FieldLook";

/**
 * A prompt text that accepts ENT: the ENT prompt flashes in the status column while the cursor is on it (spec of
 * session 1, section 7). A copy of the KLN 90B's Button with the KLN 89B's cursor look.
 */
export class Button implements Field {
    readonly children = NO_CHILDREN;
    public isEntered = false;
    public isFocused = false;
    public isReadonly = false;
    private readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    /**
     * @param text the prompt
     * @param enterCallback called when ENT is pressed with the cursor on the button
     * @param look the cursor's look of the button's page
     */
    public constructor(public readonly text: string, private readonly enterCallback: () => void, private readonly look: CursorLook) {
    }

    public render(): VNode {
        return (<span ref={this.ref}>{this.text}</span>);
    }

    public setFocused(focused: boolean): void {
        this.isFocused = focused;
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(this.ref)) {
            return;
        }
        showFieldLook(this.ref.instance, this.isFocused, blink, this.look);
    }

    outerLeft(): boolean {
        return false;
    }

    outerRight(): boolean {
        return false;
    }

    innerLeft(): boolean {
        return false;
    }

    innerRight(): boolean {
        return false;
    }

    isEnterAccepted(): boolean {
        return true;
    }

    enter(): Promise<EnterResult> {
        this.enterCallback();
        return Promise.resolve(EnterResult.Handled_Move_Focus);
    }

    clear(): boolean {
        return false;
    }

    isClearAccepted(): boolean {
        return false;
    }

    public keyboard(key: string): boolean {
        return false;
    }
}
