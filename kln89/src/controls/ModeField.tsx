import {FSComponent, NodeReference, VNode} from '@microsoft/msfs-sdk';
import {EnterResult, Field} from "../pages/CursorController";
import {NO_CHILDREN, PageProps} from "../pages/Page";
import {TickController} from "@klncore/TickController";
import {padInt} from "@klncore/data/NumberFormat";
import {roundBearing} from "@klncore/data/navdata/Bearing";
import {CursorLook, showFieldLook} from "./FieldLook";

/** The text in Leg mode, and in the hidden OBS mode without an active waypoint (design of session 13, section 8.1) */
const LEG = 'Leg';

/**
 * The mode field of the frame, status row 2, cells 3 to 5 (4-35 to 4-37; the KLN 89 trainer, 2026-12-08, design of
 * session 13, sections 3a, 8.1 and 8.2): `Leg`, or the OBS course in OBS mode, three digits, zero padded, no degree
 * sign (`009`, `000` for north, never `360`), the magnetic course the engine holds. The hidden OBS mode without an
 * active waypoint (#537) shows `Leg` and acts as `Leg`.
 *
 * The status column owns and renders it; MainPage hands it to every page that enters the page area as the leading
 * field of the page's cursor (CursorController.setLeadingField), so that it is a stop in front of the page's own fields.
 *
 * - **`Leg`** is a stop that does nothing: the inner knob, pushed or pulled, CLR, ENT and the keys of keyboard mode.
 *   It is a stop only while the unit cannot read the course from the indicator, as the course (the maintainer,
 *   2026-12-13): the trainer, which reads no indicator, is the only source of the stop.
 * - **The OBS course set on the unit** is a stop whose inner knob, pushed or pulled, steps the course one whole magnetic
 *   degree a click (`ModeController.stepObs`; the trainer, 2026-10-07, 2026-10-25 and 2026-12-08); CLR, ENT and the keys
 *   do nothing (as the KLN 90B's `ObsDtkElement.keyboard`).
 * - **The OBS course read from the indicator** (4-37; the maintainer, 2026-12-08) is no stop: read-only, it only shows. A
 *   cursor that is on the field when the course becomes readable stays there, on `Leg` too (not read), until the outer knob
 *   or CRSR takes it away; it shows the indicator's course, and the inner knob does nothing (the trainer, 2026-12-28,
 *   for the course; #661). The pulled knob, CLR and ENT do nothing either, and no Ent prompt shows (calls).
 *
 * Its look is a data field's (FieldLook.ts): the characters flash, the underline stays lit. It is drawn by whether the
 * cursor of the page shown is on it (`hasCursor`), not by its focus flag alone: a page pushed over a page whose cursor
 * is on the field shows the field without the cursor.
 */
export class ModeField implements Field {
    readonly children = NO_CHILDREN;
    readonly isEntered = false;
    public isFocused = false;
    private readonly ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    /**
     * @param props the mode controller and the navigation state
     * @param hasCursor whether the cursor of the page shown is on the field
     */
    constructor(private readonly props: PageProps, private readonly hasCursor: () => boolean) {
    }

    /** Whether the field shows the OBS course: OBS mode with an active waypoint */
    public showsCourse(): boolean {
        return this.props.modeController.isObsModeActive() && this.props.memory.nav.activeWaypoint.getActiveWpt() !== null;
    }

    /**
     * No stop to come to while the unit reads the course from the indicator, in OBS mode as in Leg mode (the maintainer,
     * 2026-12-13)
     */
    public get isReadonly(): boolean {
        return this.props.modeController.isObsReadFromIndicator();
    }

    /** `Leg` or the OBS course */
    public text(): string {
        return this.showsCourse() ? padInt(roundBearing(this.props.modeController.getObsMag()), 3) : LEG;
    }

    public render(): VNode {
        return <span ref={this.ref}>{this.text()}</span>;
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(this.ref)) {
            return;
        }
        const text = this.text();
        if (this.ref.instance.textContent !== text) {
            this.ref.instance.textContent = text;
        }
        showFieldLook(this.ref.instance, this.hasCursor(), blink, CursorLook.UnderlineStaysLit);
    }

    public setFocused(focused: boolean): void {
        this.isFocused = focused;
    }

    /** One degree a click on the course set on the unit; nothing on `Leg` */
    private step(clicks: 1 | -1): boolean {
        if (!this.showsCourse() || this.isReadonly) {
            return false;
        }
        this.props.modeController.stepObs(clicks);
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

    /** ENT does nothing; the cursor stays */
    enter(): Promise<EnterResult> {
        return Promise.resolve(EnterResult.Handled_Keep_Focus);
    }

    clear(): boolean {
        return false;
    }

    isClearAccepted(): boolean {
        return false;
    }

    keyboard(key: string): boolean {
        return false;
    }
}
