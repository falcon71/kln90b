import {FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {TickController} from "@klncore/TickController";
import {CyclicField} from "./selects/CyclicField";
import {CursorLook, showFieldLook} from "./FieldLook";
import {PageProps} from "../pages/Page";
import {formatCourse3, formatEte, formatSpeed} from "../data/Format";
import {isDtkFlashing, shownDtkMag} from "../data/DesiredTrack";
import {XTK_LEFT, XTK_RIGHT} from "../Screen";
import {shownArc} from "../data/ArcRadial";

/** The cells of the value right of the marker `>` */
const VALUE_CELLS = 5;
/** The cells of the groundspeed's digits, before the unit's two */
const GROUNDSPEED_CELLS = 3;
/** The cells of the cross-track distance, before its arrow */
const XTK_CELLS = 4;
/** The largest cross-track distance the four cells show; a larger one is clamped (a call of the design, 8.6) */
const MAX_XTK = 99.9;
/** The cross-track distance without a value: dashes in its four cells and no arrow (a call of the design, 8.6) */
const INVALID_XTK = '--.- ';
/** The narrow `DTK` of two cells before the desired track (docs/font.md, label-dtk) */
const LABEL_DTK = '\uE016\uE017';
/** The cells of the value before the three that flash on the DTK choice: the narrow `DTK` */
const HEAD_CELLS = 2;
/** The choices, in the order CLR steps them */
const GROUNDSPEED = 0;
const DTK = 3;
const CHOICES = 4;
/** The class of a text dark on the dark tick (FieldLook) */
const DARK = 'blink';

/**
 * The cross-track distance of NAV 4's status row 3, five cells: the value in four, the point in a cell of its own, and
 * the arrow that points the way to steer (the KLN 89 trainer, 2026-12-08, report-session-12-nav4.md, F5): below 1 two
 * decimals (`0.15`), from 1 one decimal right-aligned (` 1.5`), from 10 `14.4`; clamped at 99.9 (a call). The aircraft
 * right of the course (a positive cross track, as NAV 1's `Fly L`) shows the left arrow; left of it, and on it, the
 * right arrow (the trainer showed `0.00` with the right arrow). The thresholds are taken on the rounded value
 * @param xtk the engine's cross track in the unit of SET 8, positive right of the course, or null
 */
export function formatXtk(xtk: number | null): string {
    if (xtk === null || !Number.isFinite(xtk)) {
        return INVALID_XTK;
    }
    const arrow = xtk > 0 ? XTK_LEFT : XTK_RIGHT;
    const distance = Math.min(Math.abs(xtk), MAX_XTK);
    const text = Math.round(distance * 100) / 100 < 1 ? distance.toFixed(2) : distance.toFixed(1);
    return text.padStart(XTK_CELLS, ' ') + arrow;
}

/**
 * NAV 4's field in row 3 of the status column (KLN 89 3-41; the KLN 89 trainer, 2026-12-08, report-session-12-nav4.md,
 * section 5 and F5; design of session 12, section 8.6): the marker `>` in cell 0 and one of four values in cells 1 to 5,
 * which CLR cycles; the inner knob and ENT do nothing. The choice is the setting `nav4Row3`, kept over a power cycle.
 * A cyclic field, whose look and underline over the value (cells 1 to 5) are the trainer's.
 *
 * 1. the groundspeed, as row 1 of the column shows it on NAV 1, in the unit of SET 8 (`  0kt`);
 * 2. the ETE, NAV 1's, right-aligned (`  :58`, ` 0:01`, ` 2:12`), dashed where NAV 1 dashes it (`--:--`);
 * 3. the cross-track distance and its arrow (formatXtk), in the unit of SET 8 as NAV 1's `Fly` (a call: the field shows
 *    no unit);
 * 4. the desired track: the narrow `DTK` and three digits, magnetic, no degree sign (`086`), NAV 1's DTK. In Leg mode
 *    its digits flash, dark on the dark tick, while the course read from the indicator is more than 10 degrees off it,
 *    as NAV 1's DTK (5-12; design of session 13, section 11; data/DesiredTrack.ts; which cells flash is a call: the
 *    value, as on NAV 1).
 *
 * **OBS mode** (design of session 13, section 7.3; the KLN 89 trainer, 2026-12-08, report-session-13-obs.md, section 6,
 * `q6-nav4-clr1..7` and `q6-nav4-dtk-obs`): CLR cycles the groundspeed, the ETE and the cross-track, skipping the DTK,
 * whose number would be the OBS course the mode field shows (the trainer wins over 3-41 here). A choice on the DTK shows
 * the groundspeed once OBS mode comes, and the setting becomes the groundspeed with it (a call: the trainer went to `kt`
 * in its one run, and nothing showed the DTK coming back in Leg mode). One mechanism enforces it, `followMode`, which the
 * constructor, `render()`, `tick()` and `clear()` call: render and the display tick follow the mode on purpose and write
 * the setting there, a change of state, not of the DOM. So a NAV 4 built in OBS mode shows the groundspeed too, and the
 * screen is right whenever NAV 4 shows. OBS mode turned on and off again on another page leaves the setting on the DTK,
 * which the field never saw in OBS mode (the controller's ruling).
 *
 * **A DME arc** (KLN 89 5-25, 5-26; the KLN 89 trainer, 2026-12-11, report-session-19b.md, A4; design of session 19b,
 * 7.4): while `ARC` shows (`shownArc`), `followMode` forces the DTK, the setting with it, so that CLR changes nothing
 * (the inner knob never does). Afterwards the field stays on the DTK (the trainer, medium, one run). The DTK flashes by the
 * 10-degree rule as before (5-25 step 10).
 *
 * The status column renders it (FourLinePage.statusRowField); the page lists it among its children. Its value stands in
 * two elements, the first two cells and the last three, so that the DTK's digits flash alone.
 */
export class Nav4Row3Field extends CyclicField {
    private readonly headRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly tailRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    constructor(private readonly props: PageProps) {
        const setting = props.userSettings.getSetting('nav4Row3');
        //A stored choice outside the four, from another version, shows the groundspeed (a call)
        const stored = setting.get();
        super([() => groundspeed(props), () => ete(props), () => xtk(props), () => dtk(props)],
            stored >= 0 && stored < CHOICES ? stored : GROUNDSPEED, index => setting.set(index as 0 | 1 | 2 | 3));
        this.followMode();
    }

    /** The marker and the value in its two elements; the cursor underlines both, not the marker */
    public override render(): VNode {
        this.followMode();
        const text = this.shown();
        const look = this.isFocused ? 'underlined' : '';
        return (
            <span>{'>'}<span ref={this.headRef} class={look}>{text.substring(0, HEAD_CELLS)}</span><span ref={this.tailRef}
                class={look}>{text.substring(HEAD_CELLS)}</span></span>
        );
    }

    public override tick(blink: boolean): void {
        this.followMode();
        if (!TickController.checkRef(this.headRef, this.tailRef)) {
            return;
        }
        const text = this.shown();
        const head = this.headRef.instance;
        const tail = this.tailRef.instance;
        setText(head, text.substring(0, HEAD_CELLS));
        setText(tail, text.substring(HEAD_CELLS));
        showFieldLook(head, this.isFocused, blink, CursorLook.UnderlineStaysLit);
        showFieldLook(tail, this.isFocused, blink, CursorLook.UnderlineStaysLit);
        if (!this.isFocused) {
            //With the cursor on it the field flashes as every data field does
            tail.classList.toggle(DARK, blink && this.index === DTK && isDtkFlashing(this.props));
        }
    }

    /** The next choice; in OBS mode followMode turns a step onto the DTK into the groundspeed, so the DTK is skipped */
    public override clear(): boolean {
        super.clear();
        this.followMode();
        return true;
    }

    /** In OBS mode a choice on the DTK becomes the groundspeed, the setting with it; while `ARC` shows any choice the DTK */
    private followMode(): void {
        if (this.index === DTK && this.props.modeController.isObsModeActive()) {
            this.select(GROUNDSPEED);
        } else if (this.index !== DTK && shownArc(this.props) !== null) {
            this.select(DTK);
        }
    }
}

/** Sets an element's text when it differs */
function setText(element: HTMLElement, text: string): void {
    if (element.textContent !== text) {
        element.textContent = text;
    }
}

/** The groundspeed as row 1 of the status column shows it on NAV 1, three digits and the unit */
function groundspeed(props: PageProps): string {
    const gps = props.gps;
    const unitFormat = props.unitFormat;
    return formatSpeed(gps.isValid() ? unitFormat.speed(gps.groundspeed) : null, GROUNDSPEED_CELLS) + unitFormat.speedUnit();
}

/** NAV 1's ETE, right-aligned */
function ete(props: PageProps): string {
    return formatEte(props.memory.nav.eteToActive).padStart(VALUE_CELLS, ' ');
}

/** The engine's cross track, in the unit of SET 8 */
function xtk(props: PageProps): string {
    const nm = props.memory.nav.xtkToActive;
    return formatXtk(nm === null ? null : Math.sign(nm) * props.unitFormat.distance(Math.abs(nm)));
}

/** NAV 1's DTK: magnetic, none with nothing active */
function dtk(props: PageProps): string {
    return LABEL_DTK + formatCourse3(shownDtkMag(props));
}
