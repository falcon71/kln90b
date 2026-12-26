import {Facility, FSComponent, GeoPoint, VNode} from '@microsoft/msfs-sdk';
import {PageProps, UIElementChildren} from "../Page";
import {CursorController} from "../CursorController";
import {TextDisplay} from "../../controls/displays/TextDisplay";
import {WaypointEditor} from "../../controls/editors/WaypointEditor";
import {AirspaceListPage, routeKey} from "./AirspaceListPage";


type Tri2PageTypes = {
    to: WaypointEditor,
    line0: TextDisplay,
    line1: TextDisplay,
    line2: TextDisplay,
    line3: TextDisplay,
    line4: TextDisplay,
    line5: TextDisplay,
}

/**
 * 5-4
 */
export class Tri2Page extends AirspaceListPage {

    public readonly cursorController;
    readonly children: UIElementChildren<Tri2PageTypes>;

    readonly name: string = "TRI 2";

    protected readonly resultSlot = 'tri2';

    constructor(props: PageProps) {
        super(props);

        this.children = new UIElementChildren<Tri2PageTypes>({
            to: new WaypointEditor({
                ...this.props,
                enterCallback: this.setTo.bind(this),
                value: this.props.memory.triPage.tri1To,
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
        this.setTo(this.props.memory.triPage.tri1To);
    }


    public render(): VNode {
        return (<pre>
                <span ref={this.headerRef}>P.POS-{this.children.get("to").render()}<br/></span>
            {this.children.get("line0").render()}<br/>
            {this.children.get("line1").render()}<br/>
            {this.children.get("line2").render()}<br/>
            {this.children.get("line3").render()}<br/>
            {this.children.get("line4").render()}
            <span ref={this.line5Ref} class="d-none"><br/>{this.children.get("line5").render()}</span>
            </pre>);
    }

    /** The search starts in the display tick once the fix is valid; a fix lost later keeps the list (#528) */
    override tick(blink: boolean): void {
        if (this.waitingForSearch && this.props.sensors.in.gps.isValid()) {
            this.search(this.props.memory.triPage.tri1To, true);
        }
        super.tick(blink);
    }

    private setTo(wpt: Facility | null) {
        this.props.memory.triPage.tri1To = wpt;
        this.search(wpt);
    }

    /**
     * @param wpt
     * @param afterWait The search starts because the fix arrived: a turn back while waiting still asks for the last
     * page (#525)
     */
    private search(wpt: Facility | null, afterWait = false) {
        if (wpt === null || !this.props.sensors.in.gps.isValid()) {
            this.clearList();
            //A waypoint is set but there is no fix to search from; the display tick starts the search once there is (#528)
            this.waitingForSearch = wpt !== null;
        } else {
            this.waitingForSearch = false;
            const esa = this.props.msa.getMSAFromTo(this.props.sensors.in.gps.coords, wpt);
            //A copy: the search reads the route again after its awaits, and gps.coords moves on in place (#402)
            //The route is the waypoint: the position of the search is part of the result, so the list stays as the aircraft flies on
            this.showOrSearch(routeKey([wpt]), esa, [new GeoPoint(0, 0).set(this.props.sensors.in.gps.coords), wpt], afterWait);
        }
    }

}
