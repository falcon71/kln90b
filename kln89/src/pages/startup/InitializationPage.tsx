import {FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "../Page";
import {FullScreenPage} from "../FullScreenPage";
import {CursorController} from "../CursorController";
import {Button} from "../../controls/Button";

/**
 * A stub of the Initialization page, the second start-up page (spec of session 2, sections 5 and 7), so that the
 * Self Test page has a page to hand over to: its title in row 0 and the prompt in cells 13 to 15 of row 3, with the
 * cursor on it from the start. ENT closes it, and the frame shows. The task that builds the Initialization page
 * replaces this body.
 */
export class InitializationPage extends FullScreenPage {
    readonly children: UIElementChildren<{ ok: Button }>;
    readonly cursorController: CursorController;

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren({
            ok: new Button('Ok?', () => props.pageManager.getMainPage()?.popOverlayPage()),
        });
        this.cursorController = new CursorController(this.children);
        //The cursor is on the prompt when the page appears (spec of session 2, section 5; the trainer)
        this.cursorController.setCursorActive(true);
    }

    render(): VNode {
        return (
            <pre>
                {`Initialization${' '.repeat(9)}\n${' '.repeat(23)}\n${' '.repeat(23)}\n${' '.repeat(13)}`}
                {this.children.get('ok').render()}
                {' '.repeat(7)}
            </pre>
        );
    }
}
