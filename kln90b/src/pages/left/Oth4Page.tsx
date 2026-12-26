import {FSComponent, IcaoValue, Subscription, VNode} from '@microsoft/msfs-sdk';
import {SixLineHalfPage} from "../FiveSegmentPage";
import {PageProps, UIElementChildren} from "../Page";
import {CursorController} from "../CursorController";
import {List} from "../../controls/List";
import {SimpleListItem} from "../../controls/ListItem";
import {RemarksChangedEvent} from "@klncore/settings/RemarksManager";


type Oth4PageTypes = {
    rmksList: List
}

export class Oth4Page extends SixLineHalfPage {

    public readonly cursorController;
    readonly children: UIElementChildren<Oth4PageTypes>;
    private readonly subscription: Subscription;

    readonly name: string = "OTH 4";

    constructor(props: PageProps) {
        super(props);

        const list = this.buildList();

        this.children = new UIElementChildren<Oth4PageTypes>({
            rmksList: new List(UIElementChildren.forList(list)),
        });
        this.cursorController = new CursorController(this.children);
        this.cursorController.setStartFieldProvider(() => this.children.get("rmksList").topVisibleField());

        this.subscription = this.props.bus.getSubscriber<RemarksChangedEvent>().on("changed").handle(this.refreshList.bind(this));
    }

    public override destroy(): void {
        this.subscription.destroy(); //#96
        super.destroy();
    }

    public render(): VNode {
        return (<pre>
            APTS W/RMKS<br/>
            {this.children.get("rmksList").render()}
        </pre>);
    }

    private refreshList() {
        const list = this.buildList();

        this.children.get("rmksList").refresh(UIElementChildren.forList(list));

        this.cursorController.refreshChildren(this.children);

    }

    /** 3-47: the airports with remarks, listed by ident; a row stands for its airport's ICAO (#562) */
    private buildList(): SimpleListItem<IcaoValue>[] {
        return this.props.remarksManager.getWaypointsWithRemarks().map(icao => new SimpleListItem({
            bus: this.props.bus,
            value: icao,
            fulltext: icao.ident,
            onDelete: this.deleteRemark.bind(this),
        }));
    }

    private deleteRemark(icao: IcaoValue) {
        this.props.remarksManager.deleteRemarks(icao);
    }


}