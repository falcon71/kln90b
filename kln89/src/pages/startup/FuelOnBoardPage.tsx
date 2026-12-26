import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "../Page";
import {FullScreenPage} from "../FullScreenPage";
import {CursorController, EnterResult} from "../CursorController";
import {Button} from "../../controls/Button";
import {StepField} from "../../controls/selects/StepField";

/** The fuel entries run 0 to 9999 and wrap (the trainer, report-session-16-oth.md, section 3) */
const FIELD_STEPS = 10000;
const FIELD_CELLS = 4;
const ROW = 23;

/**
 * The value field: the inner knob steps it, and ENT is accepted and moves the cursor to `Ok?` (the trainer, 2026-12-05
 * and 2026-12-09). A StepField takes no ENT, so this one does.
 */
class FobField extends StepField {
    constructor(text: () => string, step: (direction: 1 | -1) => void, private readonly onEnter: () => void) {
        super(FIELD_CELLS, text, step);
    }

    override isEnterAccepted(): boolean {
        return true;
    }

    override enter(): Promise<EnterResult> {
        this.onEnter();
        return Promise.resolve(EnterResult.Handled_Keep_Focus);
    }
}

/**
 * The Fuel on Board page, the start-up page after the Data Base page, only with a fuel computer that does not send the
 * fuel on board (3-7, figure 3-21 for the page and its condition; the cells, the cursor start, the outer knob's stops,
 * the entry, ENT on the value, the kept value shown first and `Full?` are the KLN 89 trainer's, 2026-12-05 and
 * 2026-12-09):
 *
 * ```
 *         0000000000111111111122
 *         01234567890123456789012
 * row 0  |    Enter Total FOB    |   cells 4-18
 * row 1  |        0042 GAL       |   the value 8-11 (four digits, leading zeros), the fuel unit from cell 13
 * row 2  |    Full?              |   cells 4-8
 * row 3  |                Ok?    |   cells 16-18, the cursor starts here
 * ```
 *
 * The outer knob counter-clockwise goes `Ok?` to `Full?` to the value and stays there; clockwise goes back. The inner
 * knob steps the value by one from the value shown, wrapping 0000 and 9999, into the fuel computer at once. ENT on the
 * value, and on `Full?` after it loads the full fuel, moves the cursor to `Ok?`; ENT on `Ok?` ends the page. CRSR turns
 * the cursor off, and a second CRSR puts it on the value (the trainer, 2026-12-05).
 *
 * The unit label's cells (blank, then the unit from cell 13) are a call of the design (section 12): figure 3-21 shows
 * the label after the value, and its distance is not read. Its absence in an engine-running start is a call too: the
 * unit enters the aircraft's fuel itself there (design 12), and shows no start-up page.
 */
export class FuelOnBoardPage extends FullScreenPage {
    readonly children: UIElementChildren<{ value: FobField, full: Button, ok: Button }>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        const fuel = props.fuelComputer;
        const settings = props.planeSettings.input.fuelComputer;
        const value = new FobField(
            () => String(Math.round(fuel.fob ?? 0)).padStart(FIELD_CELLS, '0'),
            direction => fuel.enterFob((Math.round(fuel.fob ?? 0) + direction + FIELD_STEPS) % FIELD_STEPS),
            () => this.cursorController.focusField(ok));
        const full = new Button('Full?', () => {
            //Real unit: fictional, the fuel computer's full tank (the configured FullFuel, or the aircraft's capacity)
            fuel.enterFob(settings.fullFuel ?? 0);
        });
        const ok = new Button('Ok?', () => props.pageManager.getMainPage()?.popOverlayPage());
        this.children = new UIElementChildren({value, full, ok});
        this.cursorController = new CursorController(this.children);
        //The cursor starts on Ok?, and a cursor turned on again starts on the value (the trainer, 2026-12-05)
        this.cursorController.setDefaultCursorFieldToLast();
        this.cursorController.setCursorActive(true);
        this.cursorController.setDefaultCursorField(0);
    }

    render(): VNode {
        const unit = this.props.planeSettings.input.fuelComputer.unit;
        return (
            <pre>
                {`    Enter Total FOB    \n${' '.repeat(8)}`}
                {this.children.get('value').render()}
                {` ${unit}`.padEnd(ROW - 12, ' ')}{'\n    '}
                {this.children.get('full').render()}
                {`${' '.repeat(ROW - 9)}\n${' '.repeat(16)}`}
                {this.children.get('ok').render()}
                {' '.repeat(4)}
            </pre>
        );
    }
}
