import {FSComponent, NodeReference, VNode} from '@microsoft/msfs-sdk';
import {EnterResult, Field} from "../../pages/CursorController";
import {NO_CHILDREN} from '../../pages/Page';
import {TickController} from "@klncore/TickController";
import {CursorLook, showFieldLook} from "../FieldLook";
import {Zone, ZONES} from "../../data/Timezones";
import {nextStartingWith} from "./KnobSelect";

/**
 * A zone of the unit's list that the select shows and steps: SET 2's system zone (`Timezones`), or CAL 8's zone of its
 * own (4-29)
 */
export interface ZoneSetting {
    current(): Pick<Zone, 'code'>;

    index(): number;

    /** @param index an index of ZONES */
    setIndex(index: number): void;
}

/**
 * The time zone, three cells: `UTC` (3-4, 3-5, figure 3-13; the KLN 89 trainer, 2026-12-05). Not an editor: the inner
 * knob selects the next or the previous zone at once, without ENT, and wraps in both directions (after LCL comes UTC).
 * The time and the date the page shows follow at once. ENT and CLR do nothing on it. Its look with the cursor is the
 * data field's: the underline stays lit on the dark tick (the trainer).
 */
export class ZoneSelect implements Field {
    readonly children = NO_CHILDREN;
    public readonly isEntered = false;
    public isFocused = false;
    public isReadonly = false;
    private readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    /** @param timezones the zone setting, which the knob changes: the system zone, or a page's zone of its own */
    constructor(private readonly timezones: ZoneSetting) {
    }

    public render(): VNode {
        //Underlined from its first render when the page appears with the cursor on it, as Button does
        return (<span ref={this.ref} class={this.isFocused ? 'underlined' : ''}>{this.timezones.current().code}</span>);
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(this.ref)) {
            return;
        }
        const code = this.timezones.current().code;
        if (this.ref.instance.textContent !== code) {
            this.ref.instance.textContent = code;
        }
        showFieldLook(this.ref.instance, this.isFocused, blink, CursorLook.UnderlineStaysLit);
    }

    public setFocused(focused: boolean): void {
        this.isFocused = focused;
    }

    private step(step: number): boolean {
        this.timezones.setIndex((this.timezones.index() + step + ZONES.length) % ZONES.length);
        return true;
    }

    innerLeft(): boolean {
        return this.step(-1);
    }

    innerRight(): boolean {
        return this.step(1);
    }

    outerLeft(): boolean {
        return false;
    }

    outerRight(): boolean {
        return false;
    }

    isEnterAccepted(): boolean {
        return false;
    }

    enter(): Promise<EnterResult> {
        return Promise.resolve(EnterResult.Not_Handled);
    }

    clear(): boolean {
        return false;
    }

    isClearAccepted(): boolean {
        return false;
    }

    /**
     * A key of the PC keyboard chooses the first zone after the current one whose code starts with it, wrapping, at once;
     * the cursor stays, so the key again chooses the next one (`C`: CST, CDT, CST)
     */
    public keyboard(key: string): boolean {
        const index = nextStartingWith(ZONES.map(zone => zone.code), this.timezones.index(), key);
        if (index === null) {
            return false;
        }
        this.timezones.setIndex(index);
        return true;
    }
}
