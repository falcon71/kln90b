import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "../Page";
import {FullScreenPage} from "../FullScreenPage";
import {CursorController} from "../CursorController";
import {Button} from "../../controls/Button";
import {MONTHS} from "../../controls/editors/DateEditor";
import {FuelOnBoardPage} from "./FuelOnBoardPage";
import {Approval} from "../../settings/KLN89BPlaneSettings";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The Data Base page, the last start-up page (3-6, 3-7, figures 3-19 and 3-20; spec of session 2, sections 5 and 12;
 * the cells are the KLN 89 trainer's, 2026-12-05):
 *
 * ```
 *         0000000000111111111122
 *         01234567890123456789012
 * row 0  |INTERNATIONAL Data Base|   `INTERNATIONAL` 0-12, `Data Base` 14-22
 * row 1  |   Expires 11 JUN 2026 |   3-21; `Expired` when the unit's clock is past the end of the cycle
 * row 2  |                       |   `GPS Approaches Disabled` with the approval EnRoute (3-7)
 * row 3  |      Acknowledge?     |   6-17, the cursor
 * ```
 *
 * - The name: the real unit names the region of its data base card (`AMERICAS`, `ATLANTIC INTL` or `PACIFIC INTL`,
 *   KLN 89 guide 2-2 and 3-6). The sim's navdata covers the world, so the unit shows `INTERNATIONAL` as the KLN 90B
 *   does, by the maintainer's decision of 2026-12-05. This is the one place where the unit leaves the real one on
 *   purpose, for clarity.
 * - The date is the last valid day of the sim's navdata cycle, the day before the next cycle takes effect, with four
 *   digits for the year (3-6, figures 3-19 and 3-20 show the two forms). It reads `Expired` when the data base is no
 *   longer current by the unit's clock (the trainer says `Expired` for it, the guide `Expires`). It is a calendar date in
 *   UTC, independent of the selected time zone: an assumption.
 * - Row 2 shows the line only with the approval EnRoute. With VFR the VFR page has said it before, and with Approach
 *   approaches are enabled (3-7; spec, section 12).
 * - CRSR does nothing (the trainer): the cursor cannot be turned off, so ENT always acknowledges. ENT pops the page, and
 *   the frame shows.
 */
export class DataBasePage extends FullScreenPage {
    readonly children: UIElementChildren<{ acknowledge: Button }>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren({
            acknowledge: new Button('Acknowledge?', () => {
                const main = props.pageManager.getMainPage();
                const fuel = props.planeSettings.input.fuelComputer;
                if (fuel.isInterfaced && !fuel.fobTransmitted) {
                    //The Fuel on Board page follows, only when the pilot enters the fuel (3-7, figure 3-21)
                    main?.replaceOverlayPage(new FuelOnBoardPage(props));
                } else {
                    main?.popOverlayPage();
                }
            }),
        });
        this.cursorController = new CursorController(this.children);
        //The cursor is on the prompt when the page appears (spec of session 2, section 5; the trainer)
        this.cursorController.setCursorActive(true);
    }

    /** CRSR does nothing (the trainer) */
    public override cursorPressed(): boolean {
        return false;
    }

    /** `Expires 11 JUN 2026` or `Expired 11 JUN 2026`, 19 cells */
    private expiryText(): string {
        const database = this.props.database;
        const lastDay = new Date(database.expiration.getTimestamp() - DAY_MS);
        const day = String(lastDay.getUTCDate()).padStart(2, '0');
        const word = database.isAiracCurrent() ? 'Expires' : 'Expired';
        return `${word} ${day} ${MONTHS[lastDay.getUTCMonth()]} ${lastDay.getUTCFullYear()}`;
    }

    render(): VNode {
        const approachLine = this.props.planeSettings.approval === Approval.EnRoute ? 'GPS Approaches Disabled' : ' '.repeat(23);
        return (
            <pre>
                {`INTERNATIONAL Data Base\n   ${this.expiryText()} \n${approachLine}\n${' '.repeat(6)}`}
                {this.children.get('acknowledge').render()}
                {' '.repeat(5)}
            </pre>
        );
    }
}
