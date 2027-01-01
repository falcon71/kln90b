import {DisplayComponent, FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {
    EVT_CLR,
    EVT_ENT,
    EVT_L_CURSOR,
    EVT_L_INNER_LEFT,
    EVT_L_INNER_RIGHT,
    EVT_L_OUTER_LEFT,
    EVT_L_OUTER_RIGHT,
    EVT_R_CURSOR,
    EVT_R_INNER_LEFT,
    EVT_R_INNER_RIGHT,
    EVT_R_OUTER_LEFT,
    EVT_R_OUTER_RIGHT,
    EVT_R_SCAN_LEFT,
    EVT_R_SCAN_RIGHT,
} from "../HEvents";
import {StatusLine} from "../controls/StatusLine";
import {reportErrors} from "@klncore/ErrorEvent";
import {CursorController, EnterResult} from "./CursorController";
import {Page, PageProps, UiElement, UIElementChildren} from "./Page";
import {KeyboardService} from "../services/KeyboardService";

export interface FivePageProps extends PageProps {
    lPage: SixLineHalfPage;
    rPage: SixLineHalfPage;
}


export abstract class SixLineHalfPage extends DisplayComponent<PageProps> implements UiElement {
    abstract readonly name: string;
    abstract children: UIElementChildren<any>;
    numPages = 1;
    currentPage = 0;
    protected abstract readonly cursorController: CursorController;
    protected requiresRedraw: boolean = true;

    abstract override render(): VNode

    tick(blink: boolean): void {
        if (this.requiresRedraw) {
            this.redraw();
            this.requiresRedraw = false;
        }
    }

    /**
     * Draws the page into the container in place of what is there, for the first time or anew (#724, #754). render() builds
     * the elements as it writes them, not as the page last changed them, so the page and every page among its children are
     * redrawn in the next tick. Whoever shows a page that may have been shown before does it by this, never by render()
     */
    public renderInto(container: HTMLElement): void {
        container.innerHTML = "";
        FSComponent.render(this.render(), container);
        this.requiresRedraw = true;
        this.children.walk(el => {
            if (el instanceof SixLineHalfPage) {
                el.requiresRedraw = true;
            }
        });
    }

    isEnterAccepted(): boolean {
        return this.getCursorController().isEnterAccepted();
    }

    enter(): Promise<EnterResult> {
        return this.getCursorController().enter();
    }

    clear(): boolean {
        return this.getCursorController().clear();
    }

    /**
     * The CRSR button of this side while no full screen page is shown; by default it toggles the cursor (#385)
     */
    public cursorPressed(): boolean {
        return this.getCursorController().toggleCursor();
    }

    /**
     * True while this page holds an open entry (an edit, a DEL question, a waypoint awaiting approval): it takes CLR
     * before the other side (#307, #359)
     */
    public hasOpenEntry(): boolean {
        return this.getCursorController().hasEnteredField();
    }

    /**
     * MainPage calls this on a left page that shows after the last key while it did not before: the message page or a page
     * pushed over it is gone, or the page is new. The cursor has its state after the key (#674)
     */
    public shownAgain(): void {
    }

    /** MainPage calls this on the left page when MSG, ALT or D-> is about to put another page over it */
    public covered(): void {
    }

    /**
     * The page of the tree is left: a knob turns to another page, or another page takes its place. Called before a knob builds the next
     * page, which may read the same memory (#720). A page pushed over it, the message page and a step between its own pages leave nothing
     */
    public left(): void {
    }

    public setCurrentPage(page: number): void {
        this.currentPage = Utils.Clamp(page, 0, this.numPages - 1);
        this.requiresRedraw = true;
    }

    /**
     * Shows the last page, when the page is entered from the page after it by turning the knob back (#525). A page that
     * cannot tell its number of pages yet overrides it.
     */
    public showLastPage(): void {
        this.setCurrentPage(this.numPages - 1);
    }

    public scanRight(): boolean {
        return false;
    }

    public scanLeft(): boolean {
        return false;
    }

    public getCursorController(): CursorController {
        return this.cursorController;
    }

    /**
     * The KLN is an old device, that refreshes only slowly. We only allow changing the dom inside the redraw method,
     * in order to appear as laggy as the real device
     * @protected
     */
    protected redraw() {
    }

}

export type FiveSegmentPageChildTypes = {
    lPage: SixLineHalfPage;
    rPage: SixLineHalfPage;
    statusLine: StatusLine;
}


export class FiveSegmentPage extends DisplayComponent<FivePageProps> implements Page {

    children: UIElementChildren<FiveSegmentPageChildTypes> = new UIElementChildren<FiveSegmentPageChildTypes>({
        lPage: this.props.lPage,
        rPage: this.props.rPage,
        statusLine: new StatusLine({...this.props, "screen": this}),
    });

    protected readonly leftRef: NodeReference<HTMLDivElement>;
    protected readonly rightRef: NodeReference<HTMLDivElement>;

    protected rerenderLeftPage = false;
    protected rerenderRightPage = false;

    constructor(props: FivePageProps) {
        super(props);
        this.leftRef = FSComponent.createRef<HTMLDivElement>();
        this.rightRef = FSComponent.createRef<HTMLDivElement>();
    }

    leftPageName(): string {
        return this.props.lPage.name;
    }

    rightPageName(): string {
        return this.props.rPage.name;
    }

    onInteractionEvent(evt: string): boolean {
        KeyboardService.routeKeyboardEvent(evt, this.props.lPage.getCursorController(), this.props.rPage.getCursorController());

        // noinspection FallThroughInSwitchStatementJS
        switch (evt) {
            case EVT_L_CURSOR:
                return this.props.lPage.getCursorController().toggleCursor();
            case EVT_R_CURSOR:
                return this.props.rPage.getCursorController().toggleCursor();
            case EVT_L_OUTER_LEFT:
                return this.props.lPage.getCursorController().outerLeft();
            case EVT_L_OUTER_RIGHT:
                return this.props.lPage.getCursorController().outerRight();
            case EVT_R_OUTER_LEFT:
                return this.props.rPage.getCursorController().outerLeft();
            case EVT_R_OUTER_RIGHT:
                return this.props.rPage.getCursorController().outerRight();
            case EVT_L_INNER_LEFT:
                return this.props.lPage.getCursorController().innerLeft();
            case EVT_L_INNER_RIGHT:
                return this.props.lPage.getCursorController().innerRight();
            case EVT_R_SCAN_LEFT:
                if (!this.props.rPage.getCursorController().cursorActive) {
                    return this.props.rPage.scanLeft();
                }
            //Falltrough! Based on the KLN 89 trainer it behaves like EVT_R_INNER_LEFT when the cursor is active
            case EVT_R_INNER_LEFT:
                return this.props.rPage.getCursorController().innerLeft();
            case EVT_R_SCAN_RIGHT:
                if (!this.props.rPage.getCursorController().cursorActive) {
                    return this.props.rPage.scanRight();
                }
            //Falltrough! Based on the KLN 89 trainer it behaves like EVT_R_INNER_RIGHT when the cursor is active
            case EVT_R_INNER_RIGHT:
                return this.props.rPage.getCursorController().innerRight();
            case EVT_ENT:
                reportErrors(this.handleEnter(), this.props.bus);
                return true;
            case EVT_CLR:
                //#307: a side with an open entry takes CLR first, as in MainPage
                if (!this.props.lPage.hasOpenEntry() && this.props.rPage.hasOpenEntry()) {
                    return this.props.rPage.clear() || this.props.lPage.clear();
                }
                return this.props.lPage.clear() || this.props.rPage.clear();
        }
        return false;
    }

    render(): VNode {
        return (
            <div>
                <div ref={this.leftRef} class="left-page">
                    {this.props.lPage.render()}
                </div>
                <div ref={this.rightRef} class="right-page">
                    {this.props.rPage.render()}
                </div>
                {this.children.get("statusLine").render()}
            </div>

        );
    }

    isEnterAccepted(): boolean {
        return this.props.lPage.isEnterAccepted() || this.props.rPage.isEnterAccepted();
    }

    isLeftCursorActive(): boolean {
        return this.props.lPage.getCursorController().cursorActive;
    }

    isRightCursorActive(): boolean {
        return this.props.rPage.getCursorController().cursorActive;
    }

    tick(blink: boolean): void {
        if (this.rerenderLeftPage) {
            this.props.lPage.renderInto(this.leftRef.instance);
            this.rerenderLeftPage = false;
        }
        if (this.rerenderRightPage) {
            this.props.rPage.renderInto(this.rightRef.instance);
            this.rerenderRightPage = false;
        }
    }


    public override destroy(): void {
        this.children.get("lPage").destroy();
        this.children.get("rPage").destroy();
        this.children.get("statusLine").destroy();
        super.destroy();
    }

    public isMessagePageShown(): boolean {
        return false;
    }

    private async handleEnter(): Promise<boolean> {
        if (this.props.lPage.isEnterAccepted()) { //If right requires confirmation, then it has priority
            return await this.props.lPage.enter() != EnterResult.Not_Handled;
        } else if (this.props.rPage.isEnterAccepted()) { //If right requires confirmation, then it has priority
            return await this.props.rPage.enter() != EnterResult.Not_Handled;
        }


        //Otherwise, we see if left does something
        if (await this.props.lPage.enter() != EnterResult.Not_Handled) {
            return true;
        }


        //Next right
        return await this.props.rPage.enter() != EnterResult.Not_Handled;
    }

    public hasStatusline(): boolean {
        return true;
    }
}
