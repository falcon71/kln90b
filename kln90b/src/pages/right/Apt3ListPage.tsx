import {
    AirportFacility,
    FSComponent,
    NodeReference,
    RunwayUtils,
    UnitType,
    VNode,
} from '@microsoft/msfs-sdk';
import {PageProps, UIElementChildren} from "../Page";
import {getKLNLightingString, getKLNSurfaceString} from "@klncore/data/navdata/RunwayTexts";
import {NO_CURSOR_CONTROLLER} from "../CursorController";
import {TextDisplay} from "../../controls/displays/TextDisplay";
import {unpackFacility, WaypointPage} from "./WaypointPage";
import {isUserWaypoint} from "@klncore/data/navdata/IcaoBuilder";
import {WaypointPageState} from "../../data/VolatileMemory";
import {Scanlist} from "@klncore/data/navdata/Scanlist";
import {AirportNearestList} from "@klncore/data/navdata/NearestList";


type Apt3ListPageTypes = {
    rwy0: TextDisplay,
    rwy1: TextDisplay,
    rwy2: TextDisplay,
    rwy3: TextDisplay,
}

/**
 * This is the apt3 page for a normal airport from the databse
 */
export class Apt3ListPage extends WaypointPage<AirportFacility> {

    public readonly cursorController = NO_CURSOR_CONTROLLER; //Is handled by Apt3ListPageContainer
    readonly children: UIElementChildren<Apt3ListPageTypes>;

    readonly name: string = "APT 3";
    private runways: string[] = [];

    private ref: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();
    private isVisible: boolean = false;

    constructor(props: PageProps) {
        super(props);


        const facility = unpackFacility(this.facility);
        this.buildRunwayList();

        this.children = new UIElementChildren<Apt3ListPageTypes>({
            rwy0: new TextDisplay(""),
            rwy1: new TextDisplay(""),
            rwy2: new TextDisplay(""),
            rwy3: new TextDisplay(""),
        });

        this.setVisible(facility !== null && !isUserWaypoint(facility));
    }


    public render(): VNode {
        return (<div ref={this.ref} class={this.isVisible ? "" : "d-none"}>
            <br/>
            {this.children.get("rwy0").render()}<br/>
            {this.children.get("rwy1").render()}<br/>
            {this.children.get("rwy2").render()}<br/>
            {this.children.get("rwy3").render()}
        </div>);
    }

    public override changeFacility(fac: string | AirportFacility) {
        super.changeFacility(fac);
        this.currentPage = 0;
        const facility = unpackFacility(this.facility);
        this.setVisible(facility !== null && !isUserWaypoint(facility));
        this.buildRunwayList();
    }

    public getScanlist(): Scanlist {
        return this.props.scanLists.aptScanlist;
    }

    public setVisible(visible: boolean) {
        this.isVisible = visible;
    }

    protected override redraw() {
        if (this.facility === null) {
            this.ref.instance.classList.add("d-none");
        } else {
            if (this.isVisible) {
                this.ref.instance.classList.remove("d-none");
            } else {
                this.ref.instance.classList.add("d-none");
            }

            if (this.runways.length > 0) {
                const startIndex = this.currentPage * 4;

                for (let i = 0; i < 4; i++) {
                    if (i + startIndex < this.runways.length) {
                        this.children.get(`rwy${i}` as any).text = this.runways[i + startIndex];
                    } else {
                        this.children.get(`rwy${i}` as any).text = "";
                    }

                }
            } else {
                this.children.get("rwy0").text = "  RUNWAY";
                this.children.get("rwy1").text = " DATA NOT";
                this.children.get("rwy2").text = " AVAILABLE";
                this.children.get("rwy3").text = "";
            }
        }
    }

    protected getMemory(): WaypointPageState<AirportFacility> {
        return this.props.memory.aptPage;
    }

    protected getNearestList(): AirportNearestList {
        return this.props.nearestLists.aptNearestList;
    }

    private buildRunwayList() {
        const facility = unpackFacility(this.facility);
        this.runways = [];
        facility?.runways.sort((a, b) => b.length - a.length).forEach((rwy, idx) => {
            const oneWayRunways = RunwayUtils.getOneWayRunways(rwy, idx);
            const name = oneWayRunways.map(r => r.designation.padEnd(3, " ")).join("/").padEnd(8);

            const lengthFeet = Math.round(UnitType.METER.convertTo(rwy.length, UnitType.FOOT));

            this.runways.push(name + getKLNLightingString(rwy));
            this.runways.push(`${lengthFeet.toString().padStart(6, " ")}' ${getKLNSurfaceString(rwy)}`);
        });

        this.numPages = Math.max(Math.ceil(this.runways.length / 4), 1);
        this.currentPage = 0;
    }
}
