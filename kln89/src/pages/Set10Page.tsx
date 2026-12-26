import {FSComponent, VNode} from "@microsoft/msfs-sdk";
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

/** The voltage to a tenth with its `V`, right-aligned in the given width; dashes for none */
function formatVolts(volts: number | null, width: number): string {
    return ((volts === null ? '--.-' : volts.toFixed(1)) + 'V').padStart(width, ' ');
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
 * row 3  |Alert Delay 15S |   only while the alert is on
 * ```
 *
 * The alert is a KnobSelect of `OFF` and the configured voltage: the inner knob toggles at once, both ways; ENT and CLR
 * do nothing. The voltage and the delay are the plane's configuration (MNT 4, IM 2-64), not editable here. A reading of 0
 * or less, or above 99.9, shows `--.-V` (a call: the maintainer, 2026-12-09). The cells and the alignment of other values
 * are calls: the trainer showed only 28.0 V, OFF and 10.0 V, 15 S
 */
export class Set10Page extends FourLinePage {
    readonly pageType = 'SET';
    readonly pageNumber = 10;
    readonly children: UIElementChildren<Set10Children>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        const enabled = props.userSettings.getSetting('busAlertEnabled');
        const alertText = formatVolts(props.planeSettings.input.busVoltageAlert, 5);
        this.children = new UIElementChildren<Set10Children>({
            alert: new KnobSelect(['OFF  ', alertText], () => enabled.get() ? 1 : 0, index => enabled.set(index === 1)),
            voltage: new TextDisplay(' '.repeat(7)),
            delay: new TextDisplay(' '.repeat(16)),
        });
        this.cursorController = new CursorController(this.children);
    }

    render(): VNode {
        const c = this.children;
        return (
            <pre>
                {' BUS MONITOR    \nBus Volt '}{c.get('voltage').render()}{'\nAlert Volt '}{c.get('alert').render()}{'\n'}
                {c.get('delay').render()}
            </pre>
        );
    }

    override tick(blink: boolean): void {
        super.tick(blink);
        const c = this.children;
        c.get('voltage').text = formatVolts(this.props.busMonitor.voltage, 7);
        const delay = this.props.planeSettings.input.busVoltageAlertDelay;
        c.get('delay').text = this.props.userSettings.getSetting('busAlertEnabled').get()
            ? `Alert Delay ${String(delay).padStart(2, ' ')}S `
            : ' '.repeat(16);
    }
}
