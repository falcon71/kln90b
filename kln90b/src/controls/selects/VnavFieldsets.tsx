import {SelectField} from "./SelectField";
import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {UiElement, UIElementChildren} from "../../pages/Page";
import {padFixed, padInt} from "@klncore/data/NumberFormat";
import {Degrees, NauticalMiles} from "@klncore/data/Units";
import {TextDisplay} from "../displays/TextDisplay";


type VnavDistanceFieldsetTypes = {
    dist10: SelectField;
    dist1: SelectField;
}

const CHAR_SET = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

export class VnavDistanceFieldset implements UiElement {


    readonly children: UIElementChildren<VnavDistanceFieldsetTypes>;

    constructor(private distance: NauticalMiles, private readonly callback: (distance: NauticalMiles) => void) {
        const distanceString = padInt(distance, 2);
        this.children = new UIElementChildren<VnavDistanceFieldsetTypes>({
            dist10: new SelectField(CHAR_SET, Number(distanceString.substring(0, 1)), this.saveDist10.bind(this)),
            dist1: new SelectField(CHAR_SET, Number(distanceString.substring(1, 2)), this.saveDist1.bind(this)),
        });
    }

    render(): VNode {
        return (
            <span>{this.children.get("dist10").render()}{this.children.get("dist1").render()}</span>);
    }

    tick(blink: boolean): void {
    }

    public setValue(distance: NauticalMiles) {
        this.distance = distance;
        const distanceString = padInt(distance, 2);
        this.children.get("dist10").value = Number(distanceString.substring(0, 1));
        this.children.get("dist1").value = Number(distanceString.substring(1, 2));
    }

    private saveDist10(newDist10: number): void {
        const oldDist = padInt(this.distance, 2);
        this.distance = Number(newDist10 + oldDist.substring(1));
        this.callback(this.distance);
    }

    private saveDist1(newDist1: number): void {
        const oldDist = padInt(this.distance, 2);
        this.distance = Number(oldDist.substring(0, 1) + newDist1);
        this.callback(this.distance);
    }
}


type VnavAngleFieldsetTypes = {
    sign: TextDisplay,
    angle1: SelectField;
    angle01: SelectField;
}

/**
 * The ANGLE field of NAV 4 and CAL 4: a sign that is shown and not entered, a units digit and a tenths digit. The pages
 * differ in the sign: see Nav4AngleFieldset and Cal4AngleFieldset.
 */
export abstract class VnavAngleFieldset implements UiElement {


    readonly children: UIElementChildren<VnavAngleFieldsetTypes>;
    /** null while the field shows dashes: it holds no angle, and an edit starts from 0.0 (#314) */
    protected angle: Degrees | null = null;

    /** The sign shown for a positive angle and for one that rounds to 0.0 */
    protected abstract readonly positiveSign: string;

    constructor(angle: Degrees | null, private readonly callback: (angle: Degrees) => void) {
        this.children = new UIElementChildren<VnavAngleFieldsetTypes>({
            sign: new TextDisplay(" "),
            angle1: new SelectField(CHAR_SET, 0, this.saveAngle1.bind(this)),
            angle01: new SelectField(CHAR_SET, 0, this.saveAngle01.bind(this)),
        });
        // The subclass fields are set after this constructor; the first setValue happens in the subclass constructor
    }

    render(): VNode {
        return (
            <span>{this.children.get("sign").render()}{this.children.get("angle1").render()}.{this.children.get("angle01").render()}</span>);
    }

    tick(blink: boolean): void {
    }

    /**
     * #314: an angle that does not fit the cells (or none, or NaN) shows dashes.
     * #515: an angle that rounds to 0.0 is never shown with a minus.
     */
    public setValue(angle: Degrees | null): void {
        const tenths = angle === null ? NaN : Math.round(Math.abs(angle) * 10);
        if (!(tenths <= 99)) {
            this.angle = null;
            this.children.get("sign").text = " ";
            this.showDigits(null);
            return;
        }
        this.angle = angle;
        const angleString = padFixed(tenths / 10, 1, 1);
        this.children.get("sign").text = tenths >= 1 && angle! < 0 ? "-" : this.positiveSign;
        this.showDigits(angleString);
    }

    public isFocused(): boolean {
        return this.children.get("angle1").isFocused || this.children.get("angle01").isFocused;
    }

    /**
     * The angle an edit to the given size (whole tenths / 10, without a sign) reports
     */
    protected abstract signEdit(size: Degrees): Degrees;

    private showDigits(angleString: string | null): void {
        const angle1 = this.children.get("angle1");
        const angle01 = this.children.get("angle01");
        angle1.value = angleString === null ? 0 : Number(angleString.substring(0, 1));
        angle01.value = angleString === null ? 0 : Number(angleString.substring(2, 3));
        angle1.displayOverride = angleString === null ? "-" : null;
        angle01.displayOverride = angleString === null ? "-" : null;
    }

    private saveAngle1(newAngle1: number): void {
        this.saveDigits(newAngle1, this.oldTenths() % 10);
    }

    private saveAngle01(newAngle01: number): void {
        this.saveDigits(Math.floor(this.oldTenths() / 10), newAngle01);
    }

    /**
     * The shown angle in whole tenths, without its sign
     */
    private oldTenths(): number {
        return Math.round(Math.abs(this.angle ?? 0) * 10);
    }

    private saveDigits(units: number, tenths: number): void {
        const angle = this.signEdit((units * 10 + tenths) / 10);
        this.setValue(angle);
        this.callback(angle);
    }
}

/**
 * NAV 4: the pilot enters only the digits, Vnav.setAngle signs them from SEL against IND or FR (5-7, 5-8, #515). A
 * positive angle and 0.0 show + (AVsoftech KLN 90B trainer, unreliable, the maintainer 2026-11-29, #515). Until the
 * page's next redraw shows the stored angle, the field holds the unsigned entry.
 */
export class Nav4AngleFieldset extends VnavAngleFieldset {
    protected readonly positiveSign = "+";

    constructor(angle: Degrees | null, callback: (angle: Degrees) => void) {
        super(angle, callback);
        this.setValue(angle);
    }

    protected signEdit(size: Degrees): Degrees {
        return size;
    }
}

/**
 * CAL 4: a positive angle shows a blank sign (5-12, figures 5-39, 5-40)
 */
export class Cal4AngleFieldset extends VnavAngleFieldset {
    protected readonly positiveSign = " ";

    constructor(angle: Degrees | null, callback: (angle: Degrees) => void) {
        super(angle, callback);
        this.setValue(angle);
    }

    /**
     * #448: the edited angle keeps the sign of the old one, also when that one shows 0.0 without being 0
     */
    protected signEdit(size: Degrees): Degrees {
        return (this.angle ?? 0) < 0 ? -size : size;
    }
}
