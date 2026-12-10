import {FSComponent, NodeReference, VNode} from '@microsoft/msfs-sdk';
import {TickController} from "@klncore/TickController";
import {EnterResult, Field} from "./CursorController";
import {NO_CHILDREN, PageProps} from './Page';
import {CursorLook, showFieldLook} from "../controls/FieldLook";
import {DEGREE, formatCourse3} from "../data/Format";
import {ORIENTATION_ARROW} from "../Screen";
import {Nav4Orientation} from "../settings/KLN89BUserSettings";
import {trackTrue} from "../controls/map/Nav4Map";

/** The orientations in the order of the inner knob, clockwise (the KLN 89 trainer, 2026-12-08, section 7) */
const ORIENTATIONS: readonly Nav4Orientation[] = ['N', 'DTK', 'TK', 'HDG'];
/** The orientation item with the cursor on it, four cells, all underlined: the letters and the arrow (section 7) */
const ORIENTATION_TEXTS: Record<Nav4Orientation, string> = {
    N: `N${ORIENTATION_ARROW}  `,
    DTK: `DTK${ORIENTATION_ARROW}`,
    TK: `TK${ORIENTATION_ARROW} `,
    HDG: `HDG${ORIENTATION_ARROW}`,
};

/** The base of an item of the menu: a data field's look, ENT and CLR not its own, no key of the keyboard */
export abstract class Nav4MenuItem implements Field {
    readonly children = NO_CHILDREN;
    public readonly isEntered = false;
    public isFocused = false;
    /** The page sets it: an item is a cursor stop only while the menu is open */
    public isReadonly = true;
    private readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    /**
     * @param changed called when the knob changed the item: the map changes (Nav4Page.mapChanged)
     */
    protected constructor(protected readonly props: PageProps, private readonly changed: () => void) {
    }

    /** The text the item shows now */
    protected abstract text(): string;

    /** One step of the inner knob, 1 clockwise */
    protected abstract step(dir: 1 | -1): void;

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
    }

    innerLeft(): boolean {
        this.step(-1);
        this.changed();
        return true;
    }

    innerRight(): boolean {
        this.step(1);
        this.changed();
        return true;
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

/** SUA, VOR or APT: `off` or `on ` in cells 11 to 13, the inner knob toggles both ways */
class ToggleItem extends Nav4MenuItem {
    constructor(props: PageProps, changed: () => void, private readonly get: () => boolean,
                private readonly set: (on: boolean) => void) {
        super(props, changed);
    }

    protected text(): string {
        return this.get() ? 'on ' : 'off';
    }

    protected step(): void {
        this.set(!this.get());
    }
}

/**
 * The orientation in cells 7 to 10: with the cursor on it the choice (`N`, `DTK`, `TK` or `HDG` and the up arrow, one dot
 * column left of a normal glyph of its cell); with the cursor on another item the course that is up, magnetic, as three
 * digits and the degree sign, `---` and the sign without one (DTK up `095`, TK up at GS 0 `---`, HDG up without a heading `---`), and north up `N` and
 * the arrow (the trainer, section 7, dumps D1 to D5, F7). The inner knob steps N up, DTK up, TK up and, while a heading is provided, HDG up, and wraps, both ways
 */
class OrientationItem extends Nav4MenuItem {
    constructor(props: PageProps, changed: () => void) {
        super(props, changed);
    }

    private orientation(): Nav4Orientation {
        return this.props.userSettings.getSetting('nav4Orientation').get();
    }

    protected text(): string {
        const orientation = this.orientation();
        if (this.isFocused || orientation === 'N') {
            return ORIENTATION_TEXTS[orientation];
        }
        return formatCourse3(this.upMagnetic(orientation)) + DEGREE;
    }

    /**
     * The magnetic course that is up: NAV 1's DTK, none with nothing active; the track whenever the map has one (the
     * map's rule, trackTrue: a fix and a groundspeed that gives a track; ruling 7 of session 12)
     */
    private upMagnetic(orientation: Nav4Orientation): number | null {
        const modeController = this.props.modeController;
        if (orientation === 'DTK') {
            return this.props.memory.nav.activeWaypoint.getActiveWpt() === null ? null : modeController.getDtkOrObsMagnetic();
        }
        if (orientation === 'HDG') {
            //Real unit: the heading input, magnetic (IM 2-68); dashes while none arrives (a call of design 14)
            return this.props.indicator.isHeadingAvailable() ? this.props.indicator.headingGyro : null;
        }
        return trackTrue(this.props) === null ? null : modeController.getTrackMag();
    }

    protected step(dir: 1 | -1): void {
        //HDG is offered only while a heading is provided (3-43). A HDG the lost heading no longer backs is not in the
        //cycle: the knob then steps on from N (clockwise) or back from TK (a call of design 14)
        const choices = ORIENTATIONS.filter(o => o !== 'HDG' || this.props.indicator.isHeadingAvailable());
        const index = choices.indexOf(this.orientation());
        const next = index < 0 ? choices[dir === 1 ? 0 : choices.length - 1]
            : choices[(index + dir + choices.length) % choices.length];
        this.props.userSettings.getSetting('nav4Orientation').set(next);
    }
}

/**
 * The menu of NAV 4 (KLN 89 3-43 to 3-45; the KLN 89 trainer, 2026-12-08, report-session-12-nav4.md, section 7; design of
 * session 12, section 8.7): four rows in cells 7 to 13 of the map's shifted grid, `SUA:`, `VOR:` and `APT:` with their
 * values in cells 11 to 13, and the orientation in row 3. Its four items are fields, cursor stops only while the menu is
 * open (Nav4Page sets their `isReadonly`): the outer knob walks SUA, VOR, APT and the orientation and does not wrap, the
 * inner knob toggles or steps. SUA is the volatile memory's (off at every power-on), VOR and APT and the orientation are
 * settings, kept over a power cycle. CRSR, CLR and the pull of the inner knob are the page's.
 */
export class Nav4Menu {
    public readonly sua: Nav4MenuItem;
    public readonly vor: Nav4MenuItem;
    public readonly apt: Nav4MenuItem;
    public readonly orientation: Nav4MenuItem;
    private readonly rowRefs: NodeReference<HTMLPreElement>[] = [
        FSComponent.createRef<HTMLPreElement>(), FSComponent.createRef<HTMLPreElement>(),
        FSComponent.createRef<HTMLPreElement>(), FSComponent.createRef<HTMLPreElement>(),
    ];

    /**
     * @param props the settings, the memory and the engine's courses
     * @param changed called when an item changed the map
     */
    constructor(props: PageProps, changed: () => void) {
        const memory = props.memory.nav4;
        const settings = props.userSettings;
        this.sua = new ToggleItem(props, changed, () => memory.sua, on => memory.sua = on);
        this.vor = new ToggleItem(props, changed, () => settings.getSetting('nav4Vor').get(), on => settings.getSetting('nav4Vor').set(on));
        this.apt = new ToggleItem(props, changed, () => settings.getSetting('nav4Apt').get(), on => settings.getSetting('nav4Apt').set(on));
        this.orientation = new OrientationItem(props, changed);
    }

    /** The items, in the order of the outer knob */
    public items(): Nav4MenuItem[] {
        return [this.sua, this.vor, this.apt, this.orientation];
    }

    /** The four rows of the shifted grid, each from cell 7, hidden unless the menu is open */
    public render(open: boolean): VNode[] {
        const hidden = open ? '' : 'd-none';
        return [
            <pre ref={this.rowRefs[0]} class={hidden} data-grid="map" data-row="0" data-column="7">SUA:{this.sua.render()}</pre>,
            <pre ref={this.rowRefs[1]} class={hidden} data-grid="map" data-row="1" data-column="7">VOR:{this.vor.render()}</pre>,
            <pre ref={this.rowRefs[2]} class={hidden} data-grid="map" data-row="2" data-column="7">APT:{this.apt.render()}</pre>,
            <pre ref={this.rowRefs[3]} class={hidden} data-grid="map" data-row="3" data-column="7">{this.orientation.render()}</pre>,
        ];
    }

    /** Shows or hides the rows; in a display tick only */
    public show(open: boolean): void {
        for (const ref of this.rowRefs) {
            if (TickController.checkRef(ref)) {
                ref.instance.classList.toggle('d-none', !open);
            }
        }
    }
}
