import {Facility, FSComponent, GeoPoint, MagVar, NodeReference, UnitType, VNode} from '@microsoft/msfs-sdk';
import {EnterResult, Field} from "../pages/CursorController";
import {NO_CHILDREN, PageProps} from '../pages/Page';
import {TickController} from "@klncore/TickController";
import {KLNMagvar} from "@klncore/data/navdata/KLNMagvar";
import {CursorLook, showFieldLook} from "./FieldLook";
import {DEGREE, formatBearing3, formatDistance4} from "../data/Format";

/** The marker in front of the bearing: the field is one the cursor can select and CLR toggles (3-17) */
const MARKER = '>';

/**
 * The bearing line of a waypoint page, `>315\u00B0To 25.0nm`, 14 cells: the marker, the bearing in three cells, the
 * degree sign, `To` or `Fr`, a blank, the distance in four cells and the unit of SET 8 in two. One cursor stop over the
 * six cells of the bearing, degree sign and `To`/`Fr`; the marker and the distance are outside it (the KLN 89 trainer,
 * as for CyclicField's marker).
 *
 * CLR toggles `To` (the magnetic bearing from the present position to the waypoint, by the variation at the present
 * position) and `Fr` (the magnetic radial from the waypoint to the present position, by the waypoint's own reference
 * variation), 3-17. Without a fix, or without a waypoint, the line reads dashes. The field computes both numbers in
 * its display tick from the receiver's position.
 *
 * It is not built on CyclicField: its text is a computed value, not one of a list of fixed texts. The marker and the
 * look are the same (FieldLook). Its elements are inline, like CyclicField's: the page area is a positioned element
 * already, and the screen reader refuses a positioned element inside another.
 */
export class BearingField implements Field {
    readonly children = NO_CHILDREN;
    public isEntered = false;
    public isFocused = false;
    private readonlyByPage = false;
    private readonly fieldRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly distanceRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    /** Reused, so that a tick allocates nothing */
    private readonly from = new GeoPoint(0, 0);

    /**
     * @param props the page's props: the receiver, the variation and the units
     * @param toChoice whether the field shows `To` (true) or `Fr`; the page keeps it (VolatileMemory.bearingTo)
     * @param target the waypoint of the page, or null
     * @param shown whether the page shows the field: a field of a nearest layout only (VOR 1, NDB 1, APT 1; KLN 89 spec
     * of session 7a, section 8.4) is no cursor stop while its page hides it. The cursor reads it anew at every step
     */
    public constructor(private readonly props: PageProps,
                       private readonly toChoice: { get(): boolean, set(to: boolean): void },
                       private readonly target: () => Facility | null,
                       private readonly shown: () => boolean = () => true) {
    }

    /** Read-only by its page (USR 1 without a waypoint), or hidden by it */
    public get isReadonly(): boolean {
        return this.readonlyByPage || !this.shown();
    }

    public set isReadonly(readonly: boolean) {
        this.readonlyByPage = readonly;
    }

    /** The six cells of the cursor field, and the distance in nautical miles, null without a fix or a waypoint */
    private compute(): { text: string, distanceNm: number | null } {
        const to = this.toChoice.get();
        const label = to ? 'To' : 'Fr';
        const target = this.target();
        const gps = this.props.gps;
        if (target === null || !gps.isValid()) {
            return {text: `${formatBearing3(null)}${DEGREE}${label}`, distanceNm: null};
        }
        const position = gps.coords;
        const distanceNm = UnitType.GA_RADIAN.convertTo(position.distance(target.lat, target.lon), UnitType.NMILE);
        let bearing: number;
        if (to) {
            bearing = this.props.magvar.trueToMag(position.bearingTo(target.lat, target.lon));
        } else {
            const radialTrue = this.from.set(target.lat, target.lon).bearingTo(position);
            bearing = MagVar.trueToMagnetic(radialTrue, KLNMagvar.getReferenceMagvar(target));
        }
        if (!Number.isFinite(bearing)) {
            //A waypoint at the present position has no bearing: the trainer showed `>  0\u00B0To  0.0nm` for one made by
            //Present Pos? (2026-12-05)
            bearing = 0;
        }
        return {text: `${formatBearing3(bearing)}${DEGREE}${label}`, distanceNm};
    }

    /** The distance in the unit of SET 8 and the unit, six cells */
    private distanceText(distanceNm: number | null): string {
        const unitFormat = this.props.unitFormat;
        return `${formatDistance4(distanceNm === null ? null : unitFormat.distance(distanceNm))}${unitFormat.distanceUnit()}`;
    }

    public render(): VNode {
        const shown = this.compute();
        return (
            <span>{MARKER}<span ref={this.fieldRef} class={this.isFocused ? 'underlined' : ''}>{shown.text}</span>{' '}<span ref={this.distanceRef}>{this.distanceText(shown.distanceNm)}</span></span>
        );
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(this.fieldRef) || !TickController.checkRef(this.distanceRef)) {
            return;
        }
        const shown = this.compute();
        const distanceText = this.distanceText(shown.distanceNm);
        if (this.fieldRef.instance.textContent !== shown.text) {
            this.fieldRef.instance.textContent = shown.text;
        }
        if (this.distanceRef.instance.textContent !== distanceText) {
            this.distanceRef.instance.textContent = distanceText;
        }
        showFieldLook(this.fieldRef.instance, this.isFocused, blink, CursorLook.UnderlineStaysLit);
    }

    public setFocused(focused: boolean): void {
        this.isFocused = focused;
    }

    /** Toggles between `To` and `Fr` (3-17) */
    public clear(): boolean {
        this.toChoice.set(!this.toChoice.get());
        return true;
    }

    public isClearAccepted(): boolean {
        return true;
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
        return false;
    }

    enter(): Promise<EnterResult> {
        return Promise.resolve(EnterResult.Not_Handled);
    }

    public keyboard(key: string): boolean {
        return false;
    }
}
