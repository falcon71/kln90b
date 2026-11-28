import {FSComponent, VNode} from '@microsoft/msfs-sdk';
import {PageProps, UIElementChildren} from "../Page";
import {CursorController} from "../CursorController";
import {TextDisplay} from "../../controls/displays/TextDisplay";
import {AirspaceListPage, routeKey} from "./AirspaceListPage";
import {SelectField} from "../../controls/selects/SelectField";


type Tri6PageTypes = {
    fpl: SelectField,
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
export class Tri6Page extends AirspaceListPage {

    public readonly cursorController;
    readonly children: UIElementChildren<Tri6PageTypes>;

    readonly name: string = "TRI 6";

    protected readonly resultSlot = 'tri6';

    constructor(props: PageProps) {
        super(props);

        this.children = new UIElementChildren<Tri6PageTypes>({

            fpl: new SelectField([" 0", " 1", " 2", " 3", " 4", " 5", " 6", " 7", " 8", " 9", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "20", "21", "22", "23", "24", "25"], this.props.userSettings.getSetting('tri5Fpl').get(), this.setFpl.bind(this)),
            line0: new TextDisplay(""),
            line1: new TextDisplay(""),
            line2: new TextDisplay(""),
            line3: new TextDisplay(""),
            line4: new TextDisplay(""),
            line5: new TextDisplay(""),
        });

        this.cursorController = new CursorController(this.children);
        this.setFpl(this.props.userSettings.getSetting('tri5Fpl').get());
    }


    public render(): VNode {
        return (<pre>
            <span ref={this.headerRef}>FP{this.children.get("fpl").render()}<br/></span>
            {this.children.get("line0").render()}<br/>
            {this.children.get("line1").render()}<br/>
            {this.children.get("line2").render()}<br/>
            {this.children.get("line3").render()}<br/>
            {this.children.get("line4").render()}
            <span ref={this.line5Ref} class="d-none"><br/>{this.children.get("line5").render()}</span>
            </pre>);
    }

    private setFpl(fpl: number) {
        this.props.userSettings.getSetting('tri5Fpl').set(fpl);
        const fplLegs = this.props.memory.fplPage.flightplans[fpl].getLegs();
        if (fplLegs.length < 2) {
            this.clearList();
        } else {
            const route = fplLegs.map(l => l.wpt);
            //The user scrolled faster than we could load the airspaces
            //The plan number and every waypoint are the route, so an edited plan is searched again (#547)
            this.showOrSearch(routeKey(route, `${fpl}|`), this.props.msa.getMSAForRoute(route), route);
        }
    }

}
