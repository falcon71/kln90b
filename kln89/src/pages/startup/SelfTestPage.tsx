import {FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "../Page";
import {FullScreenPage} from "../FullScreenPage";
import {CursorController} from "../CursorController";
import {Button} from "../../controls/Button";
import {DeviationIndicator} from "../../controls/displays/DeviationIndicator";
import {FROM} from "@klncore/data/NavState";
import {InitializationPage} from "./InitializationPage";
import {TickController} from "@klncore/TickController";
import {DEGREE} from "../../data/Format";
import {StepField} from "../../controls/selects/StepField";
import {stepBaro} from "../../data/UnitFormat";
import {hasAltitudeInput, isBaroTransmitted} from "../../settings/KLN89BPlaneSettings";

/** The distance the page shows, in nm (KLN 89 3-2, figure 3-4; the trainer) */
const SELF_TEST_DISTANCE_NM = 34.5;
/**
 * The deviation indicator's fixed values (3-3): FROM and half the scale left of the course, which puts the bar 18 dots
 * right of center, where the trainer draws it (2026-12-04, 2026-12-05: the bar on dot columns 132 and 133)
 */
const SELF_TEST_DEVIATION_NM = -2.5;
const SELF_TEST_FULL_SCALE_NM = 5;
const BLANKS = (n: number) => ' '.repeat(n);

/**
 * The Self Test page, the first page after the Power-On page (KLN 89 3-2, 3-3, figure 3-4; spec of session 2, section 6;
 * the trainer, 2026-12-05). It shows what the unit sends to the instruments, for the pilot to compare. Its one field is
 * `Ok?`, with the cursor on it from the start; ENT replaces the page with the Initialization page.
 *
 * ```
 *         0000000000111111111122
 *         01234567890123456789012
 * row 0  |34.5 nm    <indicator> |   number 0-3, unit 5-6 (trainer), the deviation indicator in 11-21
 * row 1  |Baro:30.12"  Alt  1600ft|   with an altitude input; else `No Altitude Input` in 3-19 (videos, trainer)
 * row 2  |RMI 130<deg>     OBS 210<deg>  |   0-2, 4-7, 13-15, 17-20 (trainer)
 * row 3  |ANNUN ON     Pass  Ok? |   0-7, 13-16, 19-21 (trainer)
 * ```
 *
 * The barometer is a field (design of session 14, section 8.1; 3-3): the outer knob counter-clockwise from `Ok?` reaches
 * it and the inner knob steps it as ALT 1's does (stepBaro), 0.01" or one mB or hP a click, so the pilot sets the unit's
 * barometer before the flight. The cursor starts on `Ok?` and stays there on the page's start. Without an altitude input
 * the row is text and `Ok?` is the only field. The approval of `Ok?` plays five short tones when the unit has altitude
 * alerting, whatever SET 9's Alert says (IM 2-68; the KLN 90B's SelfTestRightPage); the alert annunciator is lit while
 * the page shows (IM 2-66; the status column).
 *
 * Row 1 with an altitude input is an assumption from figure 3-4 (printed page 3-2), the one source of it: no video and
 * not the trainer shows it. The figure's text is proportional, its columns are not cells, so the row is derived from the
 * figure's four lines taken against each other. The figure's `Baro:` stands above `RMI` and `ANNUN`, so the barometer
 * block starts at cell 0: `Baro:` in 0-4 and its six-cell value in 5-10 (the format of ALT 1, UnitFormat.baro). The
 * figure's `Alt` stands above `OBS`, which the trainer puts in cell 13, so the altitude block starts at cell 13: `Alt` in
 * 13-15. The figure's altitude, digits and unit, runs to the end of the line; cell 22 is the last cell of the screen, so
 * the unit ends there: `ft` in 21-22, `m` in 22, the digits right-aligned before it in cells 16-22 as a whole, which
 * puts four digits of feet in cells 17-20 and leaves room for a fifth in cell 16.
 *
 * The altitude is the indicated one (3-3), to the nearest 100 ft, or the unrounded feet converted to the nearest 10 m of
 * SET 8 (the KLN 89 trainer, 2026-12-29); four dashes in the digits while the input
 * reports none (an assumption: the figure shows no such case).
 *
 * `Fail` takes the place of `Pass` when the boot hung and the self test failed (`memory.selfTestFailed`; spec of session
 * 8b, section 7.6: the word is the trainer program's own, beside `Pass` in its table).
 */
export class SelfTestPage extends FullScreenPage {
    readonly children: UIElementChildren<{ baro?: StepField, ok: Button, cdi: DeviationIndicator }>;
    readonly cursorController: CursorController;
    private readonly hasAltitudeInput: boolean;
    private readonly row1Ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly baroUnitRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly obsRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    constructor(props: PageProps) {
        super(props);
        //The self test runs while this page shows (3-3; IM 2-66 to 2-68): the engine puts its fixed values on the outputs
        //and the lamps are lit, for the pilot to compare with the page. It starts here, by the knob and after a hung boot
        //with the engine running alike, and ends at the approval of Ok? or a power-off (NavState's power-on reset), as the
        //KLN 90B's SelfTestLeftPage and SelfTestRightPage do (spec of session 9, section 6)
        props.memory.nav.isSelfTestActive = true;
        this.hasAltitudeInput = hasAltitudeInput(props.planeSettings);
        const airdata = props.airdata;
        const baroTransmitted = isBaroTransmitted(props.planeSettings);
        this.children = new UIElementChildren({
            cdi: new DeviationIndicator(SELF_TEST_DEVIATION_NM, FROM, SELF_TEST_FULL_SCALE_NM),
            //Before Ok?, so that the outer knob counter-clockwise from Ok? reaches it. Only with an altitude input
            ...(this.hasAltitudeInput ? {
                baro: new StepField(() => this.baroMetric() ? 4 : 5, () => this.baroText(),
                    direction => airdata.barometer = stepBaro(airdata.barometer, props.unitFormat.baroUnit(), direction),
                    () => baroTransmitted),
            } : {}),
            ok: new Button('Ok?', () => {
                //The approval of Ok? ends the self test (3-3); the next calculation tick navigates again
                props.memory.nav.isSelfTestActive = false;
                //IM 2-68: five short tones, whatever SET 9 says; the generator plays nothing without alerting installed
                props.audio.shortBeeps(5);
                //Replaces itself with the next start-up page; both take effect at the next display tick
                const main = props.pageManager.getMainPage()!;
                main.popOverlayPage();
                main.pushOverlayPage(new InitializationPage(props));
            }),
        });
        this.cursorController = new CursorController(this.children);
        //The cursor is on the prompt when the page appears, the last field (spec of session 2, section 5; the trainer)
        this.cursorController.setDefaultCursorFieldToLast();
        this.cursorController.setCursorActive(true);
    }

    /** `34.5 nm` or `63.9 km`: the unit of SET 8 (3-3; the trainer) */
    private distanceText(): string {
        const unitFormat = this.props.unitFormat;
        return `${unitFormat.distance(SELF_TEST_DISTANCE_NM).toFixed(1).padStart(4, ' ')} ${unitFormat.distanceUnit()}`;
    }

    private baroMetric(): boolean {
        return this.props.unitFormat.baroUnit() !== 'inHg';
    }

    /** The cells of the barometer field: `29.92` in inHg, the whole mB or hP right-aligned in four cells */
    private baroText(): string {
        return this.props.unitFormat.baro(this.props.airdata.barometer).substring(0, this.baroMetric() ? 4 : 5);
    }

    /** The unit after the field: `"` or `mB`, the rest of the six cells of the barometer */
    private baroUnitText(): string {
        return this.props.unitFormat.baro(this.props.airdata.barometer).substring(this.baroMetric() ? 4 : 5);
    }

    /** Row 1 after `Baro:` and its field: from the unit on, 18 cells; without an altitude input the whole row of 23. See the class comment */
    private row1Text(): string {
        if (!this.hasAltitudeInput) {
            return `${BLANKS(3)}No Altitude Input${BLANKS(3)}`;
        }
        const unitFormat = this.props.unitFormat;
        const alt = this.props.airdata.getIndicatedAlt();
        //Meters come from the unrounded feet, not from the hundreds of feet (the KLN 89 trainer, 2026-12-29)
        const step = unitFormat.altitudeUnit() === 'm' ? 10 : 100;
        const value = alt === null ? '' : String(Math.round(unitFormat.altitude(alt) / step) * step);
        //The field is seven cells: five digits with ft fit, as do four with m and a sign. A value that does not fit (an
        //altitude the unit cannot have) shows the dashes, so that the row never passes cell 22
        const digits = value === '' || value.length + unitFormat.altitudeUnit().length > 7 ? '----' : value;
        const altitude = (digits + unitFormat.altitudeUnit()).padStart(7, ' ');
        return `${BLANKS(2)}Alt${altitude}`;
    }

    /**
     * The selected course, three digits, or dashes without one (3-3; the 89B videos show dashes with the NAV/GPS switch
     * on NAV). North is 360, as the KLN 90B shows courses: that convention is an assumption here, not seen on the 89B.
     */
    private obsText(): string {
        const obs = this.props.indicator.obsMag;
        if (obs === null) {
            return `---${DEGREE}`;
        }
        const course = ((Math.round(obs) % 360) + 360) % 360;
        return `${String(course === 0 ? 360 : course).padStart(3, '0')}${DEGREE}`;
    }

    render(): VNode {
        return (
            <pre>
                {this.distanceText()}
                {BLANKS(4)}
                {this.children.get('cdi').render()}
                {`${BLANKS(1)}\n`}
                {this.hasAltitudeInput ? 'Baro:' : ''}
                {this.hasAltitudeInput ? this.children.get('baro')!.render() : ''}
                {this.hasAltitudeInput ? <span ref={this.baroUnitRef}>{this.baroUnitText()}</span> : ''}
                <span ref={this.row1Ref}>{this.row1Text()}</span>
                {`\nRMI 130${DEGREE}${BLANKS(5)}OBS `}
                <span ref={this.obsRef}>{this.obsText()}</span>
                {`${BLANKS(2)}\nANNUN ON${BLANKS(5)}${this.props.memory.selfTestFailed ? 'Fail' : 'Pass'}${BLANKS(2)}`}
                {this.children.get('ok').render()}
                {' '}
            </pre>
        );
    }

    override tick(blink: boolean): void {
        super.tick(blink);
        //The inputs change once a second on the calculation tick; the DOM changes here. The distance is drawn once: the
        //unit of SET 8 cannot change while this page shows
        SelfTestPage.show(this.row1Ref, this.row1Text());
        if (this.hasAltitudeInput) {
            SelfTestPage.show(this.baroUnitRef, this.baroUnitText());
        }
        SelfTestPage.show(this.obsRef, this.obsText());
    }

    private static show(ref: NodeReference<HTMLSpanElement>, text: string): void {
        if (TickController.checkRef(ref) && ref.instance.textContent !== text) {
            ref.instance.textContent = text;
        }
    }
}
