import {Facility, FSComponent, VNode} from '@microsoft/msfs-sdk';
import {PageProps, UIElementChildren} from "../Page";
import {CursorController} from "../CursorController";
import {TextDisplay} from "../../controls/displays/TextDisplay";
import {WaypointEditor} from "../../controls/editors/WaypointEditor";
import {AirspaceListPage, routeKey} from "./AirspaceListPage";


type Tri4PageTypes = {
    from: WaypointEditor,
    to: WaypointEditor,
    line0: TextDisplay,
    line1: TextDisplay,
    line2: TextDisplay,
    line3: TextDisplay,
    line4: TextDisplay,
    line5: TextDisplay,
}

/**
 * 5-5
 */
export class Tri4Page extends AirspaceListPage {

    public readonly cursorController;
    readonly children: UIElementChildren<Tri4PageTypes>;

    readonly name: string = "TRI 4";

    protected readonly resultSlot = 'tri4';

    constructor(props: PageProps) {
        super(props);

        this.children = new UIElementChildren<Tri4PageTypes>({
            from: new WaypointEditor({
                ...this.props,
                enterCallback: this.setFrom.bind(this),
                value: this.props.memory.triPage.tri3From,
                parent: this,
            }),
            to: new WaypointEditor({
                ...this.props,
                enterCallback: this.setTo.bind(this),
                value: this.props.memory.triPage.tri3To,
                parent: this,
            }),
            line0: new TextDisplay(""),
            line1: new TextDisplay(""),
            line2: new TextDisplay(""),
            line3: new TextDisplay(""),
            line4: new TextDisplay(""),
            line5: new TextDisplay(""),
        });

        this.cursorController = new CursorController(this.children);
        this.calcRoute();
    }


    public render(): VNode {
        return (<pre>
            <span ref={this.headerRef}>{this.children.get("from").render()}-{this.children.get("to").render()}<br/></span>
            {this.children.get("line0").render()}<br/>
            {this.children.get("line1").render()}<br/>
            {this.children.get("line2").render()}<br/>
            {this.children.get("line3").render()}<br/>
            {this.children.get("line4").render()}
            <span ref={this.line5Ref} class="d-none"><br/>{this.children.get("line5").render()}</span>
            </pre>);
    }

    private setFrom(wpt: Facility | null) {
        this.props.memory.triPage.tri3From = wpt;
        this.calcRoute();

    }

    private setTo(wpt: Facility | null) {
        this.props.memory.triPage.tri3To = wpt;
        this.calcRoute();
    }

    private calcRoute() {
        const from = this.props.memory.triPage.tri3From;
        const to = this.props.memory.triPage.tri3To;
        if (from === null || to === null) {
            this.clearList();
        } else {
            this.showOrSearch(routeKey([from, to]), this.props.msa.getMSAFromTo(from, to), [from, to]);
        }
    }

}
