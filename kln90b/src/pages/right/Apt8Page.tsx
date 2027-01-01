import {
    AirportFacility,
    ApproachProcedure,
    ApproachTransition,
    FSComponent,
    ICAO,
    NodeReference,
    VNode,
} from '@microsoft/msfs-sdk';
import {PageProps, UIElementChildren} from "../Page";
import {CursorController, NO_CURSOR_CONTROLLER} from "../CursorController";
import {AirportSelector} from "../../controls/selects/AirportSelector";
import {unpackFacility, WaypointPage} from "./WaypointPage";
import {WaypointPageState} from "../../data/VolatileMemory";
import {CreateWaypointMessage} from "../../controls/selects/CreateWaypointMessage";
import {Apt1Page} from "./Apt1Page";
import {StatusLineMessageEvents} from "../../controls/StatusLine";
import {Scanlist} from "@klncore/data/navdata/Scanlist";
import {AirportNearestList} from "@klncore/data/navdata/NearestList";
import {ActiveArrow} from "../../controls/displays/ActiveArrow";
import {Apt8IafList, LastItemAlwaysVisibleList} from "../../controls/List";
import {SimpleListItem} from "../../controls/ListItem";
import {TextDisplay} from "../../controls/displays/TextDisplay";
import {Button} from "../../controls/Button";
import {MainPage} from "../MainPage";
import {Fpl0Page} from "../left/FplPage";
import {KLNFlightplanLeg, KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {OneTimeMessage} from "@klncore/data/MessageHandler";
import {SidStar} from "@klncore/data/navdata/SidStar";
import {formatApproachListName, formatApproachName, getWptSuffix} from "../../data/navdata/ProcedureTexts";
import {deleteLegs, legsToMakeRoom, procedureAirportIndex} from "@klncore/data/flightplan/FlightplanEdit";
import {ProcedureMakeRoomPage} from "../left/ProcedureMakeRoomPage";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";


type Apt8PageTypes = {
    page: WaypointPage<AirportFacility>,
}

/**
 * 3-49, 6-4
 *
 * Yes, it is impossible not to select an approach transition!
 *
 * A photo of a real unit (krno-r35l-list.jpg) lists only the IAFs of R35L-KRNO, so only an IAF can be selected and an
 * approach cannot be started at the IF.
 */
export class Apt8Page extends WaypointPage<AirportFacility> {

    readonly children: UIElementChildren<Apt8PageTypes>;
    readonly name: string = "APT 8";
    protected cursorController = NO_CURSOR_CONTROLLER;
    protected readonly ref: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();

    private currentApt8Page: WaypointPage<AirportFacility>;

    constructor(props: PageProps) {
        super(props);

        if (this.props.scanLists.aptScanlist.isEmpty()) {
            props.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "NO APT WPTS");
        }

        this.currentApt8Page = new Apt8IAPPage({
            ...props,
            selectApproach: this.selectApproach.bind(this),
        });


        this.children = new UIElementChildren<Apt8PageTypes>({
            page: this.currentApt8Page,
        });

    }


    public render(): VNode {
        return (<div ref={this.ref}>
            {this.currentApt8Page.render()}
        </div>);
    }

    public getScanlist(): Scanlist {
        return this.props.scanLists.aptScanlist;
    }

    /**
     * Every step after the approach list is a selection step, and CLR steps back through it before FPL 0 sees it
     * (6-5; AVsoftech KLN 90B trainer, 2026-10-23, #383). These are the steps clear() answers.
     */
    public override hasOpenEntry(): boolean {
        return super.hasOpenEntry() || !(this.currentApt8Page instanceof Apt8IAPPage);
    }

    public override clear(): boolean {
        if (this.currentApt8Page instanceof Apt8IAPPage) {
            return false;
        } else if (this.currentApt8Page instanceof Apt8IAFPage) {
            //The list gets the entry chosen there before, so that the cursor comes back on it (#273)
            this.currentApt8Page = new Apt8IAPPage({
                ...this.props,
                selectApproach: this.selectApproach.bind(this),
                selected: this.currentApt8Page.app,
            });
        } else if (this.currentApt8Page instanceof Apt8PreviewPage) {
            const app = this.currentApt8Page.app;
            const iaf = this.currentApt8Page.iaf;
            if (app.transitions.length <= 1) {
                this.currentApt8Page = new Apt8IAPPage({
                    ...this.props,
                    selectApproach: this.selectApproach.bind(this),
                    selected: app,
                });
            } else {
                this.currentApt8Page = new Apt8IAFPage({
                    ...this.props,
                    app: app,
                    selectIaf: this.selectIaf.bind(this),
                    selected: iaf,
                });
            }
        } else if (this.currentApt8Page instanceof Apt8AddPage || this.currentApt8Page instanceof Apt8ReplacePage) {
            this.currentApt8Page = new Apt8PreviewPage({
                ...this.props,
                app: this.currentApt8Page.app,
                iaf: this.currentApt8Page.iaf,
                legs: this.currentApt8Page.legs,
                load: this.loadIfFplContainsApt.bind(this),
            });
        }

        this.requiresRedraw = true;
        return true;
    }

    public override getCursorController(): CursorController {
        return this.currentApt8Page.getCursorController();
    }

    protected override redraw(): void {
        this.children.set("page", this.currentApt8Page);
        this.ref.instance.innerHTML = "";
        FSComponent.render(this.currentApt8Page.render(), this.ref.instance);
    }

    protected getMemory(): WaypointPageState<AirportFacility> {
        return this.props.memory.aptPage;
    }

    protected getNearestList(): AirportNearestList {
        return this.props.nearestLists.aptNearestList;
    }

    protected override changeFacility(fac: string | AirportFacility) {
        super.changeFacility(fac);
        this.currentApt8Page = new Apt8IAPPage({
            ...this.props,
            selectApproach: this.selectApproach.bind(this),
        });
        this.requiresRedraw = true;
    }

    private selectApproach(app: ApproachProcedure): void {
        console.log("selectApproach", app);
        if (app.transitions.length <= 1) {
            this.selectIaf(app, app.transitions.length === 1 ? app.transitions[0] : null);
        } else {
            this.currentApt8Page = new Apt8IAFPage({
                ...this.props,
                app: app,
                selectIaf: this.selectIaf.bind(this),
            });
        }


        this.requiresRedraw = true;
    }

    private async selectIaf(app: ApproachProcedure, iaf: ApproachTransition | null): Promise<void> {
        console.log("selectIaf", app, iaf);
        //We actually only need the Identds for the preview page and not the whole facilities.
        //BUT, the KLN also resolves DME Arc entries and we need the facilities for that
        const legs = await this.props.sidstar.getKLNApproachLegList(unpackFacility(this.facility)!, app, iaf);
        this.currentApt8Page = new Apt8PreviewPage({
            ...this.props,
            app: app,
            iaf: iaf,
            legs: legs,
            load: this.loadIfFplContainsApt.bind(this),
        });
        this.requiresRedraw = true;
    }

    private loadIfFplContainsApt(app: ApproachProcedure, iaf: ApproachTransition | null, legs: KLNFlightplanLeg[]): void {
        console.log("loadIfFplContainsApt", app, iaf, legs);
        const fpl0Legs = this.props.memory.fplPage.flightplans[0].getLegs();
        const facility = unpackFacility(this.facility)!;

        //#274: the unit asks before it replaces an approach, also the same one, and this is the only question (checked
        //in the KLN 89 trainer, 2026-10-15)
        if (fpl0Legs.some(leg => leg.type === KLNLegType.APP)) {
            this.currentApt8Page = new Apt8ReplacePage({
                ...this.props,
                app: app,
                iaf: iaf,
                legs: legs,
                load: this.load.bind(this),
            });
            this.requiresRedraw = true;
            return;
        }

        if (fpl0Legs.some(wpt => sameWaypoint(wpt.wpt.icaoStruct, facility.icaoStruct))) {
            this.load(app, iaf, legs);
            return;
        }

        this.currentApt8Page = new Apt8AddPage({
            ...this.props,
            app: app,
            iaf: iaf,
            legs: legs,
            load: this.load.bind(this),
        });
        this.requiresRedraw = true;

    }

    private load(app: ApproachProcedure, iaf: ApproachTransition | null, legs: KLNFlightplanLeg[]): void {
        console.log("load", app, iaf, legs);
        const facility = unpackFacility(this.facility)!;
        this.loadWithRoom(app, iaf, facility, legs);
    }

    /**
     * #222: the room is decided before anything changes. The old procedure goes in the same step, so its legs free room;
     * procedure legs do not count toward the 30 en-route waypoints, only toward the 45 in total (#221). For this `facility`
     * also when it starts over: a knob may have turned the page to another airport under the question
     */
    private loadWithRoom(app: ApproachProcedure, iaf: ApproachTransition | null, facility: AirportFacility, legs: KLNFlightplanLeg[]): void {
        const going = this.roomFor(facility, legs);
        if (going === null) {
            this.props.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "FPL FULL"); //C-1
            return;
        }
        if (going.length === 0) {
            this.loadNow(app, iaf, facility, legs, going);
            return;
        }
        const mainPage = this.props.pageManager.getCurrentPage() as MainPage;
        const fpl0Legs = this.props.memory.fplPage.flightplans[0].getLegs();
        mainPage.pushLeftPage(new ProcedureMakeRoomPage(this.props, going.map(leg => fpl0Legs.indexOf(leg) + 1), () => {
            //A right knob step does not remove the question, so the room is checked again (#222). Only the waypoints it
            //named go, and no more than are still needed: when another would have to, the load starts over and asks anew
            const now = this.roomFor(facility, legs);
            if (now === null || now.some(leg => !going.includes(leg))) {
                this.loadWithRoom(app, iaf, facility, legs);
                return;
            }
            this.loadNow(app, iaf, facility, legs, now);
        }), this);
    }

    /**
     * #222, #740: the waypoints that go for this load, the first en-route ones (legsToMakeRoom), from FPL 0 without the
     * approach it replaces, with the airport if it is missing; null when there is no room. The airport the procedure goes to
     * in FPL 0 stays (a call of #740 for the KLN 90B, whose guide puts the procedure beside it, 6-5, 6-22, 6-23)
     */
    private roomFor(facility: AirportFacility, legs: KLNFlightplanLeg[]): KLNFlightplanLeg[] | null {
        const remaining = this.props.memory.fplPage.flightplans[0].getLegs().filter(leg => leg.type !== KLNLegType.APP);
        const airport = remaining[procedureAirportIndex(remaining, facility, KLNLegType.APP)] ?? null;
        return legsToMakeRoom(remaining, this.props.memory.navPage.activeWaypoint, airport === null ? 1 : 0, legs.length, airport);
    }

    /**
     * Loads the approach as one batch after deleting the legs `going`. The room was decided before (#222)
     * for this `facility`, so the load takes the same airport and does not read the page's again
     * @param listed the legs as the list showed them: the entry of a DME arc is computed again from the position of the load
     * (6-16; #666, the KLN 89 trainer, 2027-01-01)
     */
    private loadNow(app: ApproachProcedure, iaf: ApproachTransition | null, facility: AirportFacility, listed: KLNFlightplanLeg[], going: KLNFlightplanLeg[]): void {
        const legs = this.props.sidstar.enterArcFromPresentPosition(listed);
        const fpl0 = this.props.memory.fplPage.flightplans[0];
        fpl0.startBatchInsert();
        //The batch is finished whatever happens inside it: an edit that throws would otherwise leave FPL 0 publishing
        //nothing more, so that the store and the flight planner's mirror stop following it (the KLN 89's load, session 18
        //of the KLN 89). The error still reaches the error page
        try {
            fpl0.removeProcedure(KLNLegType.APP); //I don't think you can have two approaches at the same time
            deleteLegs(fpl0, going);
            const fpl0Legs = fpl0.getLegs();
            let idx = procedureAirportIndex(fpl0Legs, facility, KLNLegType.APP); //#480: in front of the last time it is in FPL 0
            if (idx === -1) {
                //Airport not in FPL?
                idx = fpl0Legs.length;
                fpl0.insertLeg(fpl0Legs.length, {wpt: facility, type: KLNLegType.USER});
            }

            // 6-5, B-3: only the enroute waypoints count, not the legs of a procedure that is already loaded
            if (SidStar.hasDuplicates(fpl0Legs.filter(leg => leg.type === KLNLegType.USER), legs)) {
                this.props.messageHandler.addMessage(new OneTimeMessage(["REDUNDANT WPTS IN FPL", "EDIT ENROUTE WPTS", "AS NECESSARY"]));
            }

            for (const leg of legs) {
                fpl0.insertLeg(idx++, leg); //#222: the room was made before
            }
        } finally {
            fpl0.finishBatchInsert();
        }

        this.currentApt8Page = new Apt8IAPPage({
            ...this.props,
            selectApproach: this.selectApproach.bind(this),
        });
        this.requiresRedraw = true;


        const mainPage = this.props.pageManager.getCurrentPage() as MainPage;
        mainPage.setLeftPage(new Fpl0Page(this.props));
    }
}

interface Apt8IapPageProps extends PageProps {
    selectApproach: (app: ApproachProcedure) => void,
    /** The approach chosen on this list before, when CLR comes back to it: the cursor comes on there (#273) */
    selected?: ApproachProcedure | null,
}

type Apt8IAPPageTypes = {
    activeArrow: ActiveArrow,
    activeIdx: TextDisplay,
    apt: AirportSelector,
    waypointType: TextDisplay,

    list: LastItemAlwaysVisibleList,

    createWpt: CreateWaypointMessage,
}

/**
 * 3-49, 6-4
 */
class Apt8IAPPage extends WaypointPage<AirportFacility> {

    public readonly cursorController;
    readonly children: UIElementChildren<Apt8IAPPageTypes>;

    readonly name: string = "APT 8";

    protected readonly mainRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();
    protected readonly emptyRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();
    protected readonly listRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();
    private readonly selectApproach: (app: ApproachProcedure) => void;
    private pendingSelected: ApproachProcedure | null;
    private suppressDbWarning: boolean = false;

    constructor(props: Apt8IapPageProps) {
        super(props);
        this.selectApproach = props.selectApproach;
        this.pendingSelected = props.selected ?? null;

        const facility = unpackFacility(this.facility);


        this.children = new UIElementChildren<Apt8IAPPageTypes>({
            activeArrow: new ActiveArrow(facility?.icaoStruct ?? null, this.props.memory.navPage, this.getActiveArrowFplIdx()),
            activeIdx: new TextDisplay(this.getActiveIdxText()),
            apt: new AirportSelector(this.props.bus, this.ident, this.props.facilityLoader, this.changeFacility.bind(this)),
            waypointType: new TextDisplay(this.activeIdx === -1 ? "" : "A"),
            list: new LastItemAlwaysVisibleList(UIElementChildren.forList([])),
            createWpt: new CreateWaypointMessage(() => Apt1Page.createAtUserPosition(props), () => Apt1Page.createAtPresentPosition(props)),
        });

        if (this.activeIdx !== -1) {
            this.children.get("apt").setReadonly(true);
        }

        this.cursorController = new CursorController(this.children, this.warnIfDBOutdated.bind(this));
        this.cursorController.setStartFieldProvider(() => this.children.get("list").topVisibleField());
    }


    public render(): VNode {
        this.requiresRedraw = true;
        // 4-10: with an active waypoint the first row is the ACT header, as on ACT 7. The APT 8 page shows its title.
        return (<pre>
            {this.children.get("activeArrow").render()}{this.children.get("activeIdx").render()}{this.children.get("apt").render()}{this.activeIdx === -1 ? " IAP" : "  "}{this.children.get("waypointType").render()}<br/>
            <div ref={this.mainRef}>
                <div ref={this.emptyRef}>
                    NO APPROACH<br/>
                    FOR THIS<br/>
                    AIRPORT<br/>
                    IN DATABASE
                </div>
                <div ref={this.listRef} class="d-none">

                    {this.children.get("list").render()}
                </div>
            </div>
            {this.children.get("createWpt").render()}
        </pre>);
    }

    private warnIfDBOutdated(cursorActive: boolean) {
        // Based on the KLN 89 trainer
        // It is shown every time the cursor is activated (even for airports without procedures),
        // but procedures can still be selected
        // A CLR step back puts the cursor on again, but it was on before, so it is not a new CRSR press (#273)
        if (cursorActive && !this.suppressDbWarning && !this.props.database.isAiracCurrent()) {
            this.props.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "OUTDATED DB");
        }
    }

    public getScanlist(): Scanlist {
        return this.props.scanLists.aptScanlist;
    }

    protected override redraw(): void {
        const facility = unpackFacility(this.facility);
        let selectedItem: SimpleListItem<ApproachProcedure> | null = null;
        if (facility === null) {
            this.mainRef.instance.classList.add("d-none");
            this.children.get("createWpt").setVisible(true);
            this.cursorController.setDefaultCursorField(0);
        } else {
            this.mainRef.instance.classList.remove("d-none");
            this.children.get("createWpt").setVisible(false);
            const recognized = facility.approaches.filter(app => SidStar.isApproachRecognized(app));
            const approaches = recognized.map((app, idx) => new SimpleListItem<ApproachProcedure>({
                bus: this.props.bus,
                value: app,
                fulltext: (idx + 1).toString().padStart(2, " ") + " " + formatApproachListName(app),
                onEnter: this.selectApproach,
            }));


            if (approaches.length === 0) {
                this.emptyRef.instance.classList.remove("d-none");
                this.listRef.instance.classList.add("d-none");
                this.cursorController.setDefaultCursorField(0);
            } else {
                this.cursorController.setDefaultCursorField(this.activeIdx === -1 ? 4 : 0); //6-4: "The cursor comes up on the first approach in the list of approaches.", also https://youtu.be/idv2Hh6PQnw?t=476
                this.emptyRef.instance.classList.add("d-none");
                this.listRef.instance.classList.remove("d-none");
                this.children.get("list").refresh(UIElementChildren.forList(approaches));
                selectedItem = this.pendingSelected === null ? null : approaches[recognized.indexOf(this.pendingSelected)] ?? null;
            }
        }

        this.cursorController.refreshChildren(this.children);

        if (this.pendingSelected !== null) {
            if (selectedItem !== null) {
                //CLR back to this list keeps the cursor on, on the approach chosen before. Checked in the KLN 89
                //trainer, 2026-10-07 (medium) (#273). The fields exist only now, so the focus is set by the field and
                //not by an index
                this.suppressDbWarning = true;
                this.cursorController.setCursorActive(true);
                this.suppressDbWarning = false;
                this.cursorController.focusField(selectedItem);
            }
            this.pendingSelected = null;
        }
    }

    protected getMemory(): WaypointPageState<AirportFacility> {
        return this.props.memory.aptPage;
    }

    protected getNearestList(): AirportNearestList {
        return this.props.nearestLists.aptNearestList;
    }
}

abstract class Apt8SelectorPage extends WaypointPage<AirportFacility> {


    readonly name: string = "APT 8";
    public abstract readonly app: ApproachProcedure;

    public getScanlist(): Scanlist {
        return this.props.scanLists.aptScanlist;
    }

    protected formatTitle(): string {
        return formatApproachName(this.app, unpackFacility(this.facility)!);
    }

    protected getMemory(): WaypointPageState<AirportFacility> {
        return this.props.memory.aptPage;
    }

    protected getNearestList(): AirportNearestList {
        return this.props.nearestLists.aptNearestList;
    }

}

interface Apt8IafPageProps extends PageProps {
    app: ApproachProcedure,
    selectIaf: (app: ApproachProcedure, iaf: ApproachTransition) => void,
    /** The IAF chosen on this list before, when CLR comes back to it: the cursor comes on there (#273) */
    selected?: ApproachTransition | null,
}


type Apt8IAFPageTypes = {
    list: Apt8IafList,
}

class Apt8IAFPage extends Apt8SelectorPage {

    public readonly cursorController;
    readonly children: UIElementChildren<Apt8IAFPageTypes>;

    public readonly app: ApproachProcedure;
    private readonly selectIaf: (app: ApproachProcedure, iaf: ApproachTransition) => void;
    private selectedItem: SimpleListItem<ApproachTransition> | null = null;

    constructor(props: Apt8IafPageProps) {
        super(props);
        this.app = props.app;
        this.selectIaf = props.selectIaf;

        this.children = new UIElementChildren<Apt8IAFPageTypes>({
            list: new Apt8IafList(this.buildList(props.selected ?? null)),
        });

        this.cursorController = new CursorController(this.children);
        this.cursorController.setStartFieldProvider(() => this.children.get("list").topVisibleField()); //T23: the top visible entry of a scrolled list (#355)
        this.cursorController.setCursorActive(true);
        if (this.selectedItem !== null) {
            //CLR back to this list keeps the cursor on the entry chosen before, checked in the KLN 89 trainer (2026-10-07,
            //medium; this list by analogy) (#273)
            this.cursorController.focusField(this.selectedItem);
        }
    }

    public render(): VNode {
        return (<pre>
            {this.formatTitle()}<br/>
            IAF {this.children.get("list").render()}
        </pre>);
    }

    private buildList(selected: ApproachTransition | null): UIElementChildren<any> {
        const iafs = this.app.transitions.map((iaf, idx) => new SimpleListItem<ApproachTransition>({
            bus: this.props.bus,
            value: iaf,
            fulltext: (idx + 1).toString().padEnd(2, " ") + iaf.name.padEnd(5, " "),
            onEnter: (iaf) => this.selectIaf(this.app, iaf),
        }));
        this.selectedItem = selected === null ? null : iafs[this.app.transitions.indexOf(selected)] ?? null;

        return UIElementChildren.forList(iafs);
    }

}


interface Apt8PreviewPageProps extends PageProps {
    app: ApproachProcedure,
    iaf: ApproachTransition | null,
    legs: KLNFlightplanLeg[],
    load: (app: ApproachProcedure, iaf: ApproachTransition | null, legs: KLNFlightplanLeg[]) => void,
}


type Apt8PreviewPageTypes = {
    list: LastItemAlwaysVisibleList,
    load: Button,
}

class Apt8PreviewPage extends Apt8SelectorPage {

    public readonly cursorController;
    readonly children: UIElementChildren<Apt8PreviewPageTypes>;

    public readonly app: ApproachProcedure;
    public readonly iaf: ApproachTransition | null;

    constructor(props: Apt8PreviewPageProps) {
        super(props);
        this.app = props.app;
        this.iaf = props.iaf;

        this.children = new UIElementChildren<Apt8PreviewPageTypes>({
            list: new LastItemAlwaysVisibleList(this.buildList(props.legs), 4),
            load: new Button("LOAD IN FPL", () => props.load(props.app, props.iaf, props.legs)),
        });

        this.cursorController = new CursorController(this.children);
        this.cursorController.setStartFieldProvider(() => this.children.get("list").topVisibleField()); //T23: the top visible entry of a scrolled list (#355)
        this.cursorController.setCursorActive(true);
        this.cursorController.focusIndex(props.legs.length); //LOAD IN FPL is preselected: https://youtu.be/idv2Hh6PQnw?t=487
    }


    public render(): VNode {
        return (<pre>
            {this.formatTitle()}<br/>
            {this.children.get("list").render()}
            {this.children.get("load").render()}
        </pre>);
    }

    private buildList(legs: KLNFlightplanLeg[]): UIElementChildren<any> {
        const waypoints = legs.map((leg, idx) => new SimpleListItem<KLNFlightplanLeg>({
            bus: this.props.bus,
            value: leg,
            fulltext: `${(idx + 1).toString().padStart(2, " ")} ${leg.wpt.icaoStruct.ident}${getWptSuffix(leg.fixType)}`.padEnd(11, " "), //6-10 the prefix is right after short identifiers
        }));

        return UIElementChildren.forList(waypoints);
    }


}


interface Apt8AddPageProps extends PageProps {
    app: ApproachProcedure,
    iaf: ApproachTransition | null,
    legs: KLNFlightplanLeg[],
    load: (app: ApproachProcedure, iaf: ApproachTransition | null, legs: KLNFlightplanLeg[]) => void,
}


type Apt8AddPageTypes = {
    approve: Button,
}


class Apt8AddPage extends Apt8SelectorPage {

    public readonly cursorController;
    readonly children: UIElementChildren<Apt8AddPageTypes>;

    public readonly app: ApproachProcedure;
    public readonly iaf: ApproachTransition | null;
    public readonly legs: KLNFlightplanLeg[];

    constructor(props: Apt8AddPageProps) {
        super(props);
        this.app = props.app;
        this.iaf = props.iaf;
        this.legs = props.legs;

        this.children = new UIElementChildren<Apt8AddPageTypes>({
            approve: new Button("  APPROVE? ", () => props.load(props.app, props.iaf, props.legs)),
        });

        this.cursorController = new CursorController(this.children);
        this.cursorController.setCursorActive(true);
    }


    public render(): VNode {
        return (<pre>
            {this.formatTitle()}<br/>
            PRESS ENT<br/>
            TO ADD {unpackFacility(this.facility)!.icaoStruct.ident}<br/>
            AND APPR TO<br/>
            FPL 0<br/>
            {this.children.get("approve").render()}
        </pre>);
    }

}

interface Apt8ReplacePageProps extends PageProps {
    app: ApproachProcedure,
    iaf: ApproachTransition | null,
    legs: KLNFlightplanLeg[],
    load: (app: ApproachProcedure, iaf: ApproachTransition | null, legs: KLNFlightplanLeg[]) => void,
}


type Apt8ReplacePageTypes = {
    approve: Button,
}

/**
 * #274: FPL 0 holds an approach already. The unit asks before the new one replaces it (checked in the KLN 89 trainer,
 * 2026-10-15; the 90B texts are a characterization)
 */
class Apt8ReplacePage extends Apt8SelectorPage {

    public readonly cursorController;
    readonly children: UIElementChildren<Apt8ReplacePageTypes>;

    public readonly app: ApproachProcedure;
    public readonly iaf: ApproachTransition | null;
    public readonly legs: KLNFlightplanLeg[];

    constructor(props: Apt8ReplacePageProps) {
        super(props);
        this.app = props.app;
        this.iaf = props.iaf;
        this.legs = props.legs;

        this.children = new UIElementChildren<Apt8ReplacePageTypes>({
            approve: new Button("  APPROVE? ", () => props.load(props.app, props.iaf, props.legs)),
        });

        this.cursorController = new CursorController(this.children);
        this.cursorController.setCursorActive(true);
    }


    public render(): VNode {
        return (<pre>
            {this.formatTitle()}<br/>
            PRESS ENT<br/>
            TO REPLACE<br/>
            EXISTING<br/>
            APPROACH<br/>
            {this.children.get("approve").render()}
        </pre>);
    }

}
