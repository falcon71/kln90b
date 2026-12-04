import {DisplayComponent, FSComponent, VNode} from '@microsoft/msfs-sdk';
import {NO_CHILDREN, Page} from "./Page";

/**
 * The dark screen of a unit that is off. It takes every event and does nothing with it
 */
export class NullPage extends DisplayComponent<any> implements Page {

    readonly children = NO_CHILDREN;

    public render(): VNode {
        return (
            <div></div>
        );
    }

    public onInteractionEvent(evt: string): boolean {
        return true;
    }

    public tick(blink: boolean): void {
    }
}
