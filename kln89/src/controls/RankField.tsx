import {FSComponent, NodeReference, VNode} from '@microsoft/msfs-sdk';
import {EnterResult, Field} from "../pages/CursorController";
import {NO_CHILDREN} from '../pages/Page';
import {TickController} from "@klncore/TickController";
import {CursorLook, showFieldLook} from "./FieldLook";

/**
 * The rank of a nearest waypoint in its type's list, one cell in row 0 of every page of the type (screen cell 14), a
 * blank while the waypoint has none (KLN 89 3-27, 3-29; spec of session 7a, sections 8.3 to 8.5; the KLN 89 trainer,
 * 2026-12-06). The digit flashes: it goes dark on the dark tick.
 *
 * It is a cursor stop only where its owner says so (`stop`), which the cursor reads anew at every step (isReadonly), so
 * that the stop comes and goes with the rank. With the cursor it has a data field's look: the underline stays lit while
 * the digit goes dark (FieldLook). The inner knob, CLR and ENT do nothing there; the knob is taken, so that it does not
 * move the cursor or the page.
 */
export class RankField implements Field {
    readonly children = NO_CHILDREN;
    public readonly isEntered = false;
    public isFocused = false;
    private readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    /**
     * @param rank the 1-based rank of the waypoint shown, or null for none
     * @param stop whether the cursor stops on the rank
     */
    public constructor(private readonly rank: () => number | null, private readonly stop: () => boolean) {
    }

    public get isReadonly(): boolean {
        return !this.stop();
    }

    /** The digit of the rank, or a blank */
    private text(): string {
        const rank = this.rank();
        return rank === null ? ' ' : String(rank);
    }

    public render(): VNode {
        return (<span ref={this.ref}>{this.text()}</span>);
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(this.ref)) {
            return;
        }
        const element = this.ref.instance;
        const text = this.text();
        if (element.textContent !== text) {
            element.textContent = text;
        }
        showFieldLook(element, this.isFocused, blink, CursorLook.UnderlineStaysLit);
        //A blank has nothing to flash, and the mask of a dark blank would mark a flashing cell
        element.classList.toggle('blink', !this.isFocused && blink && text !== ' ');
    }

    public setFocused(focused: boolean): void {
        this.isFocused = focused;
    }

    public outerLeft(): boolean {
        return false;
    }

    public outerRight(): boolean {
        return false;
    }

    public innerLeft(): boolean {
        return true;
    }

    public innerRight(): boolean {
        return true;
    }

    public isEnterAccepted(): boolean {
        return false;
    }

    public enter(): Promise<EnterResult> {
        return Promise.resolve(EnterResult.Not_Handled);
    }

    public isClearAccepted(): boolean {
        return false;
    }

    public clear(): boolean {
        return false;
    }

    public keyboard(key: string): boolean {
        return false;
    }
}
