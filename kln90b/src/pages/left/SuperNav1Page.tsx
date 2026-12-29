import {FSComponent, VNode} from '@microsoft/msfs-sdk';
import {PageProps, UIElementChildren} from "../Page";
import {NO_CURSOR_CONTROLLER} from "../CursorController";
import {TextDisplay} from "../../controls/displays/TextDisplay";
import {DeviationBar} from "../../controls/displays/DeviationBar";
import {ActiveArrow} from "../../controls/displays/ActiveArrow";
import {DistanceDisplay} from "../../controls/displays/DistanceDisplay";
import {SpeedDisplay} from "../../controls/displays/SpeedDisplay";
import {DurationDisplay} from "../../controls/displays/DurationDisplay";
import {BearingDisplay} from "../../controls/displays/BearingDisplay";
import {SixLinePage} from "../FourSegmentPage";
import {SuperDeviationBar} from "../../controls/displays/SuperDeviationBar";
import {IcaoFixedLength} from "../../data/navdata/IcaoFixedLength";
import {getWptSuffix} from "../../data/navdata/ProcedureTexts";


type SuperNav1PageTypes = {
    from: TextDisplay,
    activeArrow: ActiveArrow,
    to: TextDisplay,

    cdi: DeviationBar
    dist: DistanceDisplay,
    speed: SpeedDisplay,

    ete: DurationDisplay,

    brg: BearingDisplay,
}

/**
 * 3-31
 */
export class SuperNav1Page extends SixLinePage {

    public readonly lCursorController = NO_CURSOR_CONTROLLER;
    public readonly rCursorController = NO_CURSOR_CONTROLLER;
    readonly children: UIElementChildren<SuperNav1PageTypes>;

    override readonly name: string = "NAV 1";

    constructor(props: PageProps) {
        super(props);

        const navState = this.props.memory.navPage;

        const from = navState.activeWaypoint.getFromWpt();
        const to = navState.activeWaypoint.getActiveWpt();

        this.children = new UIElementChildren<SuperNav1PageTypes>({
            from: new TextDisplay(IcaoFixedLength.getFromIdentFromFacility(from)),
            activeArrow: new ActiveArrow(to?.icaoStruct ?? null, navState),
            to: new TextDisplay(this.getIdent()),
            cdi: new SuperDeviationBar(navState.xtkCarried, navState.toFrom, navState.xtkScale),
            dist: new DistanceDisplay(4, navState.distToActive),
            speed: new SpeedDisplay(this.props.sensors.in.gps.isValid() ? this.props.sensors.in.gps.groundspeed : null),
            ete: new DurationDisplay(navState.eteToActive),
            brg: new BearingDisplay(),
        });
    }

    public render(): VNode {
        return (<pre>
            &nbsp&nbsp&nbsp&nbsp&nbsp&nbsp{this.children.get("from").render()}{this.children.get("activeArrow").render()}{this.children.get("to").render()}<br/>
            {this.children.get("cdi").render()}<br/>
            DIS&nbsp&nbsp{this.children.get("dist").render()}nm&nbsp&nbsp&nbspETE&nbsp{this.children.get("ete").render()}<br/>
            GS&nbsp&nbsp&nbsp&nbsp{this.children.get("speed").render()}kt&nbsp&nbsp&nbspBRG&nbsp&nbsp{this.children.get("brg").render()}
        </pre>);
    }

    override tick(blink: boolean) {
        super.tick(blink);
        const navState = this.props.memory.navPage;

        const from = navState.activeWaypoint.getFromWpt();
        const to = navState.activeWaypoint.getActiveWpt();

        this.children.get("from").text = IcaoFixedLength.getFromIdentFromFacility(from);
        this.children.get("activeArrow").icao = to?.icaoStruct ?? null;
        this.children.get("to").text = this.getIdent();

        this.children.get("cdi").xtkScale = navState.xtkScale;
        this.children.get("cdi").deviation = navState.xtkCarried; //As on NAV 1 (#643)
        this.children.get("cdi").to = navState.toFrom;
        this.children.get("dist").distance = navState.distToActive;
        this.children.get("speed").speed = this.props.sensors.in.gps.isValid() ? this.props.sensors.in.gps.groundspeed : null;
        this.children.get("ete").time = navState.eteToActive;
        this.children.get("brg").bearing = this.props.modeController.getBearingToActiveMag();
    }

    /**
     * The active waypoint's ident, with its approach suffix only while it is a waypoint of FPL 0 (6-6, 6-7): a Direct To
     * kept off the plan after its approach was deleted or replaced holds the approach's leg, but the waypoint is no
     * approach waypoint any more (#587)
     */
    private getIdent(): string {
        const active = this.props.memory.navPage.activeWaypoint;
        const leg = active.getActiveLeg();
        if (leg === null) {
            return "";
        }
        return leg.wpt.icaoStruct.ident + (active.getActiveFplIdx() === -1 ? "" : getWptSuffix(leg.fixType));
    }

}