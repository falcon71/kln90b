import {FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {calculateWindDirection, calculateWindspeed} from "@klncore/data/Wind";
import {Knots} from "@klncore/data/Units";
import {TickController} from "@klncore/TickController";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {StepField} from "../controls/selects/StepField";
import {TextDisplay} from "../controls/displays/TextDisplay";
import {DEGREE} from "../data/Format";
import {SPEED_FIELD_MAX, speedFieldValue, stepSpeedField} from "../data/UnitFormat";

/** The headings of the Hdg field, 000 to 359 */
const HEADINGS = 360;
const DASHES = '---';

type Cal7Children = {
    tas: StepField,
    tasUnit: TextDisplay,
    heading: StepField,
    headOrTail: TextDisplay,
    headOrTailValue: TextDisplay,
    headOrTailUnit: TextDisplay,
    direction: TextDisplay,
    speed: TextDisplay,
    speedUnit: TextDisplay,
};

function threeDigits(value: number): string {
    return value > SPEED_FIELD_MAX ? DASHES : String(value).padStart(3, '0');
}

/**
 * CAL 7, the wind (4-28, 4-29, figures 4-91 and 4-92; the KLN 89 trainer, 2026-12-09, report-session-15-cal.md,
 * sections 8 and 10; design of session 15, sections 3a, 11 and 13). The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  |TAS:     107kt  |   `TAS:` 0-3, the value 9-11 zero padded, `kt` or kph 12-13
 * row 1  |Hdg:      000d  |   `Hdg:` 0-3, the heading 10-12 zero padded, the degree sign 13 (d here)
 * row 2  |Headwind 107kt  |   `Headwind` or `Tailwind` 0-7, the value 9-11 zero padded, the unit 12-13
 * row 3  |355dTrue 107kt  |   the direction 0-2 zero padded, the degree sign 3 (d here), `True` 4-7, the speed
 *                            9-11 zero padded, the unit 12-13
 * ```
 *
 * TAS is CAL 7's own speed field of SET 8's unit, 000 to 999 wrapping (UnitFormat.stepSpeedField), kept; CAL 6 shown
 * writes its TAS into it, and an edit here does not go back. Hdg is the magnetic heading, one block 000 to 359 wrapping
 * both ways (the trainer, 2026-10-08, T14), kept. ENT and CLR do nothing.
 *
 * The wind is the core's triangle of the true heading (Hdg by `props.magvar` at the present position) and the TAS shown
 * against the GPS track and groundspeed, computed in every display tick, so that it follows the receiver's second and
 * an edit at once (the trainer: live, three shots 3 s apart in a turn). Below the receiver's 2 kt the GPS has no track
 * (3-35), and the track is taken as the heading: the wind is then the TAS less the groundspeed on the nose, at GS 0 the
 * trainer's 355 degrees True and 107 kt for TAS 107 and Hdg 000 at 5 W. The direction and the speed are rounded to the
 * whole degree and unit (a call: the trainer's one reading in flight, 277 degrees True and 46 kt where its rounded
 * inputs give 278.2 and 46.8, lies within the rounding of its inputs); a direction that rounds to 360 is 000, and a wind
 * that rounds to 0 shows the direction 000 and the speed 000 (the trainer, all zero). **`Headwind` / `Tailwind` is the
 * groundspeed less the TAS** (the trainer, medium-high: not the component along the heading), rounded to the whole
 * unit: `Tailwind` when it is 0 or more. A value or a wind speed above 999 is dashed, the direction staying shown (a
 * call). **Without a fix** the wind and the value are dashed, with `Headwind` (design, section 11, a call: the trainer
 * simulates no satellites).
 *
 * The cursor walks `Leg`, TAS, Hdg; CRSR lands on TAS.
 *
 * **With a heading input** (`props.indicator.isHeadingAvailable()`, 4-29) line 2 is blank, `Hdg` is no stop (readonly,
 * so the cursor skips it and CRSR still lands on TAS), and the wind takes the input's magnetic heading made true by
 * `props.magvar` at the present position. The entered `cal7Heading` is left as it was. The heading can come and go while
 * the page shows (the KLN 90B's rule for a failed or switched heading, #458, which the KLN 89 follows as a call of
 * design 14): the line and its stop come back or go at the next display tick.
 */
export class Cal7Page extends FourLinePage {
    readonly pageType = 'CAL';
    readonly pageNumber = 7;
    readonly children: UIElementChildren<Cal7Children>;
    readonly cursorController: CursorController;
    private readonly hdgRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    /** Whether line 2 is hidden because a heading arrives */
    private headingShown: boolean;

    constructor(props: PageProps) {
        super(props);
        this.headingShown = props.indicator.isHeadingAvailable();
        const tas = props.userSettings.getSetting('cal7Tas');
        const heading = props.userSettings.getSetting('cal7Heading');
        //The order of the fields is the cursor's
        this.children = new UIElementChildren<Cal7Children>({
            tas: new StepField(3, () => String(speedFieldValue(tas.get(), props.unitFormat)).padStart(3, '0'),
                direction => tas.set(stepSpeedField(tas.get(), props.unitFormat, direction))),
            tasUnit: new TextDisplay(props.unitFormat.speedUnit()),
            heading: new StepField(3, () => String(this.heading()).padStart(3, '0'),
                direction => heading.set((this.heading() + direction + HEADINGS) % HEADINGS),
                () => this.props.indicator.isHeadingAvailable()),
            headOrTail: new TextDisplay('Headwind'),
            headOrTailValue: new TextDisplay(DASHES),
            headOrTailUnit: new TextDisplay(props.unitFormat.speedUnit()),
            direction: new TextDisplay(DASHES),
            speed: new TextDisplay(DASHES),
            speedUnit: new TextDisplay(props.unitFormat.speedUnit()),
        });
        this.cursorController = new CursorController(this.children);
    }

    /** The magnetic heading entered, a whole degree 0 to 359 */
    private heading(): number {
        return ((Math.round(this.props.userSettings.getSetting('cal7Heading').get()) % HEADINGS) + HEADINGS) % HEADINGS;
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {'TAS:     '}{c.get('tas').render()}{c.get('tasUnit').render()}{'  \n'}
                <span ref={this.hdgRef} class={this.headingShown ? 'd-none' : ''}>{'Hdg:      '}{c.get('heading').render()}{`${DEGREE}  `}</span>{'\n'}
                {c.get('headOrTail').render()}{' '}{c.get('headOrTailValue').render()}{c.get('headOrTailUnit').render()}{'  \n'}
                {c.get('direction').render()}{`${DEGREE}True `}{c.get('speed').render()}{c.get('speedUnit').render()}{'  '}
            </pre>
        );
    }

    override tick(blink: boolean): void {
        const c = this.children;
        const unitFormat = this.props.unitFormat;
        const gps = this.props.gps;
        const headingAvailable = this.props.indicator.isHeadingAvailable();
        if (headingAvailable !== this.headingShown && TickController.checkRef(this.hdgRef)) {
            this.headingShown = headingAvailable;
            this.hdgRef.instance.classList.toggle('d-none', headingAvailable);
            //Hdg turned readonly under the cursor: the controller moves the cursor off it when it is asked for the field (#217)
            this.cursorController.getCurrentFocusedField();
        }
        if (gps.isValid()) {
            //Computed from the TAS shown (design, section 13)
            const tasShown = speedFieldValue(this.props.userSettings.getSetting('cal7Tas').get(), unitFormat);
            const tasKt: Knots = unitFormat.speedToKt(tasShown);
            //The input's heading is read by the core's IndicatorInputs; it is magnetic. Real unit: the KLN 89 takes it
            //over RS-232 IN only, P891 pin 1, inside the fuel/air data format C or D (IM 2-68, appendix A, A-1 to
            //A-7); the KLN 90B's counterpart is its RS-232 IN bytes 100-102 (KLN 90B IM A-13)
            const headingMag = headingAvailable && this.props.indicator.headingGyro !== null ? this.props.indicator.headingGyro : this.heading();
            const headingTrue = this.props.magvar.magToTrue(headingMag);
            const groundspeed = gps.groundspeed;
            const track = gps.getTrackTrueRespectingGroundspeed() ?? headingTrue;
            const speed = Math.round(unitFormat.speed(calculateWindspeed(tasKt, groundspeed, headingTrue, track)));
            const direction = speed === 0 ? 0 : Math.round(calculateWindDirection(tasKt, groundspeed, headingTrue, track)) % HEADINGS;
            const difference = Math.round(unitFormat.speed(groundspeed) - tasShown);
            c.get('headOrTail').text = difference >= 0 ? 'Tailwind' : 'Headwind';
            c.get('headOrTailValue').text = threeDigits(Math.abs(difference));
            c.get('direction').text = String(direction).padStart(3, '0');
            c.get('speed').text = threeDigits(speed);
        } else {
            c.get('headOrTail').text = 'Headwind';
            c.get('headOrTailValue').text = DASHES;
            c.get('direction').text = DASHES;
            c.get('speed').text = DASHES;
        }
        c.get('tasUnit').text = unitFormat.speedUnit();
        c.get('headOrTailUnit').text = unitFormat.speedUnit();
        c.get('speedUnit').text = unitFormat.speedUnit();
        super.tick(blink);
    }
}
