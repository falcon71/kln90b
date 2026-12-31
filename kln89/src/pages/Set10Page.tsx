import {FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {KnobSelect} from "../controls/selects/KnobSelect";
import {TextDisplay} from "../controls/displays/TextDisplay";

type Set10Children = {
    alert: KnobSelect,
    voltage: TextDisplay,
    delay: TextDisplay,
};

const BLANK_ROW = ' '.repeat(16);
/** The cells of a voltage without its `V` */
const VOLTS_WIDTH = 4;

/**
 * A voltage in its four cells (the KLN 89 trainer, 2026-12-31): right-aligned with one decimal, rounded. A number too long
 * for that loses its decimal (`100`, `-10`), and one that is still too long is dashes
 */
export function formatVolts(volts: number): string {
    const tenths = volts.toFixed(1);
    const text = tenths.length > VOLTS_WIDTH ? volts.toFixed(0) : tenths;
    if (text.length > VOLTS_WIDTH) {
        return '-'.repeat(VOLTS_WIDTH);
    }
    return (text === '-0.0' ? '0.0' : text).padStart(VOLTS_WIDTH, ' ');
}

/**
 * SET 10, the bus monitor (3-67, 3-68, figures 3-198 and 3-199; the KLN 89 trainer, 2026-12-09, for the toggle, the delay
 * row only while the alert is on and the kept setting; design of session 16, section 7). The page area's cells:
 *
 * ```
 *         0000000000111111
 *         0123456789012345
 * row 0  | BUS MONITOR    |
 * row 1  |Bus Volt   28.5V|   the last reading, right-aligned to the V in cell 15
 * row 2  |Alert Volt OFF  |   OFF or the alert voltage in 11-15, underlined
 * row 3  |Alert Delay  15S|   only while the alert is on
 * ```
 *
 * The alert is a KnobSelect of `OFF` and the configured voltage: the inner knob toggles at once, both ways; ENT and CLR
 * do nothing. The voltage and the delay are the plane's configuration (MNT 4, IM 2-64), not editable here. The cells and
 * the number format are the trainer's (2026-12-31), which shows every number, 0 V as `0.0V`
 *
 * **In an aircraft with an emergency battery the page has a second screen** (the trainer, 2026-12-31, whose maintenance page
 * switches it on; IM 2-63; #711). It shows the bus voltage below which the battery is used and has no field, so CRSR puts the
 * cursor on the mode field:
 *
 * ```
 * row 0  | EMERGENCY BAT  |
 * row 2  | Use At 10.2 V  |   right-aligned in 8-11
 * ```
 */
export class Set10Page extends FourLinePage {
    readonly pageType = 'SET';
    readonly pageNumber = 10;
    readonly children: UIElementChildren<Set10Children>;
    readonly cursorController: CursorController;
    private readonly monitorRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly batteryRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    constructor(props: PageProps) {
        super(props);
        const enabled = props.userSettings.getSetting('busAlertEnabled');
        const alertText = `${formatVolts(props.planeSettings.input.busVoltageAlert)}V`;
        this.children = new UIElementChildren<Set10Children>({
            alert: new KnobSelect(['OFF  ', alertText], () => enabled.get() ? 1 : 0, index => enabled.set(index === 1)),
            voltage: new TextDisplay(' '.repeat(VOLTS_WIDTH)),
            delay: new TextDisplay(BLANK_ROW),
        });
        this.cursorController = new CursorController(this.children);
        this.numPages = props.planeSettings.input.emergencyBattery.electricitySimVar === '' ? 1 : 2;
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                <span ref={this.monitorRef}>
                    {' BUS MONITOR    \nBus Volt   '}{c.get('voltage').render()}{'V\nAlert Volt '}{c.get('alert').render()}{'\n'}
                    {c.get('delay').render()}
                </span>
                <span ref={this.batteryRef} class="d-none">
                    {` EMERGENCY BAT  \n${BLANK_ROW}\n Use At ${formatVolts(this.props.planeSettings.input.emergencyBattery.useBelowVoltage)} V  \n${BLANK_ROW}`}
                </span>
            </pre>
        );
    }

    public override setCurrentPage(page: number): void {
        super.setCurrentPage(page);
        //The second screen has no field of its own: only the mode field is a stop there
        this.children.get('alert').isReadonly = this.currentPage === 1;
    }

    override tick(blink: boolean): void {
        super.tick(blink);
        const c = this.children;
        c.get('voltage').text = formatVolts(this.props.busMonitor.voltage);
        const delay = this.props.planeSettings.input.busVoltageAlertDelay;
        c.get('delay').text = this.props.userSettings.getSetting('busAlertEnabled').get()
            ? `Alert Delay  ${String(delay).padStart(2, ' ')}S`
            : BLANK_ROW;
    }

    protected override redraw(): void {
        this.monitorRef.instance.classList.toggle('d-none', this.currentPage === 1);
        this.batteryRef.instance.classList.toggle('d-none', this.currentPage !== 1);
    }
}
