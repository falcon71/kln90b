import {FSComponent, NodeReference, VNode} from '@microsoft/msfs-sdk';
import {EnterResult, Field} from "../pages/CursorController";
import {NO_CHILDREN, PageProps} from '../pages/Page';
import {TickController} from "@klncore/TickController";
import {CursorLook, showFieldLook} from "./FieldLook";
import {stepRange} from "../data/MapRanges";

/** The cells of the range with the cursor on it: the value right-aligned in them, all underlined */
export const RANGE_CELLS = 4;
/** The text of AUTO with the cursor on the range */
const AUTO = 'AUTO';

/**
 * The range of NAV 4 in cells 7 to 10 of the map's shifted row 3 (KLN 89 3-40; the KLN 89 trainer, 2026-12-08,
 * report-session-12-nav4.md, section 2; design of session 12, section 8.2). The setting `nav4Range` holds it in NM, 0
 * for AUTO.
 *
 * - With the cursor on it, the value right-aligned in its four cells (`  10`, ` 500`, `AUTO`), all four underlined;
 *   with the cursor elsewhere or off, the value left-aligned from cell 7 (`7`, `40`, `120`), and AUTO shows the range
 *   it uses, not marked as AUTO. Its look with the cursor is the data field's (FieldLook.ts).
 * - The label is in the unit of SET 8 (UnitFormat.rangeLabel: the trainer's km labels); the map keeps the NM scale.
 * - The inner knob steps the list of the trainer and wraps through AUTO (stepRange). From an AUTO that showed when the
 *   cursor was turned on it steps to the neighbors of the range AUTO uses (AUTO at 7: clockwise 10, counterclockwise 5);
 *   from an AUTO the knob reached in the same cursor session it steps as AUTO's place in the list (clockwise 1). The
 *   page sets `memory.nav4.autoShownAtCursor` when the cursor is turned on.
 * - ENT does nothing; CLR is the page's (the declutter, Nav4Page). A key of the keyboard does nothing.
 */
export class Nav4RangeField implements Field {
    readonly children = NO_CHILDREN;
    public readonly isEntered = false;
    public isFocused = false;
    public isReadonly = false;
    private readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    /**
     * @param props the setting of the range, the AUTO state in the memory and the units of SET 8
     * @param changed called when the knob changed the range, or the cursor came or went: the map's box under the text
     *                changes (Nav4Page.mapChanged)
     */
    constructor(private readonly props: PageProps, private readonly changed: () => void) {
    }

    /** The text the field shows: four cells with the cursor on it, else the value alone */
    public text(): string {
        const range = this.props.userSettings.getSetting('nav4Range').get();
        if (this.isFocused) {
            return range === 0 ? AUTO : this.label(range).padStart(RANGE_CELLS, ' ');
        }
        //AUTO before its first computation (a display tick computes it before this field's tick): nothing
        const shown = range === 0 ? this.props.memory.nav4.autoRangeNm : range;
        return shown === null ? '' : this.label(shown);
    }

    private label(nm: number): string {
        return String(this.props.unitFormat.rangeLabel(nm));
    }

    public render(): VNode {
        return (<span ref={this.ref} class={this.isFocused ? 'underlined' : ''}>{this.text()}</span>);
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(this.ref)) {
            return;
        }
        const text = this.text();
        if (this.ref.instance.textContent !== text) {
            this.ref.instance.textContent = text;
        }
        showFieldLook(this.ref.instance, this.isFocused, blink, CursorLook.UnderlineStaysLit);
    }

    public setFocused(focused: boolean): void {
        this.isFocused = focused;
        this.changed();
    }

    private step(dir: 1 | -1): boolean {
        const setting = this.props.userSettings.getSetting('nav4Range');
        const memory = this.props.memory.nav4;
        const range = setting.get();
        //An AUTO that showed when the cursor was turned on leaves to the neighbors of the range it uses
        const from = range === 0 && memory.autoShownAtCursor && memory.autoRangeNm !== null ? memory.autoRangeNm : range;
        memory.autoShownAtCursor = false;
        setting.set(stepRange(from, dir));
        this.changed();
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

    public keyboard(key: string): boolean {
        return false;
    }
}
