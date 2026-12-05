import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {KnobSelect} from "../controls/selects/KnobSelect";

/** The choices of the select in the order of the knob; Real is the default and the first */
const ACQUISITION = ['Real', 'Fast'];

type Set12Children = {
    acquisition: KnobSelect,
};

/**
 * SET 12, the page of fictitious settings (spec of session 3, section 8). The real KLN 89B has no such page: its eleven
 * SET pages are all taken, so this one stands after SET 11. The KLN 90B has the same page as its SET 10, a page the
 * simulation adds for what the real unit does not offer. The page area's cells (columns from 1):
 *
 * ```
 * row 1  SIM SETTINGS
 * row 2  GPS Acq: Real      `GPS Acq:` 1-8, the select 10-13
 * ```
 *
 * - `GPS Acq:` chooses `Real` or `Fast`, the user setting fastGpsAcquisition. `Fast` makes the receiver start from the
 *   true state: at a power-on it sets its memory to it, and a switch to `Fast` without a fix does so at once
 *   (GPS.startFast), where the search then finds a fix within seconds. Switching back to `Real` only saves.
 * - The select is the one of SET 8: the inner knob changes it at once, ENT and CLR do nothing, and its look with the
 *   cursor is a data field's. CRSR puts the cursor on it.
 */
export class Set12Page extends FourLinePage {
    readonly pageType = 'SET';
    readonly pageNumber = 12;
    readonly children: UIElementChildren<Set12Children>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        const setting = props.userSettings.getSetting('fastGpsAcquisition');
        this.children = new UIElementChildren<Set12Children>({
            acquisition: new KnobSelect(
                ACQUISITION,
                () => setting.get() ? 1 : 0,
                index => {
                    setting.set(index === 1);
                    if (index === 1) {
                        props.gps.startFast();
                    }
                },
            ),
        });
        this.cursorController = new CursorController(this.children);
    }

    render(): VNode {
        return (
            <pre>
                {'SIM SETTINGS    \nGPS Acq: '}{this.children.get('acquisition').render()}{'   \n                \n                '}
            </pre>
        );
    }
}
