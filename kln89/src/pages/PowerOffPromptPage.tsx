import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "./Page";
import {FullScreenPage} from "./FullScreenPage";
import {CursorController, NO_CURSOR_CONTROLLER} from "./CursorController";
import {TextDisplay} from "../controls/displays/TextDisplay";

/**
 * The prompt of a unit that runs on the aircraft's emergency battery with the bus lost (#711; the KLN 89 trainer,
 * 2026-12-31). The guide does not have it:
 *
 * ```
 *         0000000000111111111122
 *         01234567890123456789012
 * row 0  |*  Turning Power Off  *|
 * row 1  |*    in 30 Seconds    *|   30 down to 00
 * row 2  |* Press Any Button to *|
 * row 3  |*      Remain On      *|
 * ```
 *
 * It only shows the count of EmergencyBattery. MainPage shows it over everything else, in a slot of its own, and gives every
 * button to the battery as the answer, so the page has no field and takes no input.
 */
export class PowerOffPromptPage extends FullScreenPage {
    readonly children: UIElementChildren<{ seconds: TextDisplay }>;
    readonly cursorController: CursorController = NO_CURSOR_CONTROLLER;

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren({seconds: new TextDisplay(this.secondsText())});
    }

    render(): VNode {
        return (
            <pre>
                {'*  Turning Power Off  *\n*    in '}{this.children.get('seconds').render()}{' Seconds    *\n'}
                {'* Press Any Button to *\n*      Remain On      *'}
            </pre>
        );
    }

    override tick(blink: boolean): void {
        super.tick(blink);
        this.children.get('seconds').text = this.secondsText();
    }

    private secondsText(): string {
        return String(this.props.emergencyBattery.promptSeconds ?? 0).padStart(2, '0');
    }
}
