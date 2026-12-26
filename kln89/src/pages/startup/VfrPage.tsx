import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "../Page";
import {FullScreenPage} from "../FullScreenPage";
import {CursorController} from "../CursorController";
import {Button} from "../../controls/Button";
import {DataBasePage} from "./DataBasePage";

/**
 * The VFR page, the start-up page after the Initialization page with the approval VFR (3-6; spec of session 2,
 * sections 5 and 12). The text and the rows are those of the KLN 89 in the Self Test video (a take-home unit) at 03:30
 * to 04:05, read from full-resolution frames at 03:35 to 03:55 (the frames stay out of the repository):
 *
 * ```
 *         0000000000111111111122
 *         01234567890123456789012
 * row 0  |                       |
 * row 1  |  GPS For VFR Use Only |   cells 2-21
 * row 2  |GPS Approaches Disabled|   cells 0-22, the row is full
 * row 3  |      Acknowledge?     |   cells 6-17, the cursor
 * ```
 *
 * Row 0 is blank, the three lines stand on rows 1 to 3 as on the Data Base page. The first cell of row 1 is measured
 * against the first cell of row 2, which starts with the same letters: two cells in, give or take a third of a cell. The
 * prompt is placed as on the Data Base page (the trainer), although the video's unit seems to set it one cell further
 * right on both pages: the maintainer decided on 2026-12-05 to keep the trainer's cells. That a KLN 89B configured for VFR shows the page of the KLN 89 is an assumption (spec, section
 * 12).
 *
 * The cursor is on the prompt when the page appears. CRSR does nothing, as on the Data Base page: an assumption for this
 * page, since no source shows it. ENT replaces the page with the Data Base page.
 */
export class VfrPage extends FullScreenPage {
    readonly children: UIElementChildren<{ acknowledge: Button }>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren({
            acknowledge: new Button('Acknowledge?', () => {
                //Replaces itself with the next start-up page; both take effect at the next display tick
                const main = props.pageManager.getMainPage()!;
                main.popOverlayPage();
                main.pushOverlayPage(new DataBasePage(props));
            }),
        });
        this.cursorController = new CursorController(this.children);
        //The cursor is on the prompt when the page appears (spec of session 2, section 5; the trainer)
        this.cursorController.setCursorActive(true);
    }

    /** CRSR does nothing: the cursor cannot be turned off, so ENT always acknowledges (an assumption, see above) */
    public override cursorPressed(): boolean {
        return false;
    }

    render(): VNode {
        return (
            <pre>
                {`${' '.repeat(23)}\n  GPS For VFR Use Only `}
                {'\nGPS Approaches Disabled\n'}{' '.repeat(6)}
                {this.children.get('acknowledge').render()}
                {' '.repeat(5)}
            </pre>
        );
    }
}
