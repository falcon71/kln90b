import {Facility, FacilityType, FSComponent, ICAO, NodeReference, VNode} from '@microsoft/msfs-sdk';
import {SixLineHalfPage} from "../FiveSegmentPage";
import {CursorController, EnterResult, NO_CURSOR_CONTROLLER} from "../CursorController";
import {Apt1Page} from "./Apt1Page";
import {NdbPage} from "./NdbPage";
import {VorPage} from "./VorPage";
import {IntPage} from "./IntPage";
import {SupPage} from "./SupPage";
import {ActiveWaypointPageProps, unpackFacility, WaypointPage} from "./WaypointPage";
import {WaypointPageState} from "../../data/VolatileMemory";
import {Scanlist} from "@klncore/data/navdata/Scanlist";
import {PageProps, UIElementChildren} from "../Page";
import {PageTreeController} from "../PageTreeController";
import {buildWaypointPageTree} from "../WaypointPageTree";
import {KLNFlightplanLeg} from "@klncore/data/flightplan/Flightplan";
import {sameWaypoint} from "@klncore/data/navdata/WaypointIdentity";


type ActPagePageTypes = {
    page: WaypointPage<Facility>,
}

/**
 * Will show the last active waypoint when no waypoint is currently active: https://www.youtube.com/shorts/9We5fcd2-VE
 * May also show NO ACTIVE: https://youtu.be/Q6m7_CVGPCg?t=19
 * 4-10
 */
export class ActPagePage extends WaypointPage<Facility> {

    public readonly cursorController: CursorController = NO_CURSOR_CONTROLLER;
    public readonly children: UIElementChildren<ActPagePageTypes>;

    public name: string;

    private requiresRebuild = false;

    /**
     * #552: the FPL 0 leg the page shows, null for a Direct To outside the plan or no active waypoint. The legs keep their
     * instance over FPL 0 edits, so this tells the copy the page showed from a copy of the same waypoint inserted at the
     * page's index
     */
    private shownLeg: KLNFlightplanLeg | null = null;

    /**
     * #737: the Direct To target outside the plan that the page knows, null while the active waypoint is in the plan. The
     * page can be scanned from it into the plan, and only another target takes the page with it ({@link followUnit})
     */
    private knownOffPlanTarget: Facility | null = null;

    public pageTreeController: PageTreeController;

    private readonly noActiveRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();
    private readonly innerRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();


    constructor(public override props: PageProps) {
        super(ActPagePage.buildProps(props));
        this.shownLeg = this.activeIdx === -1 ? null : props.memory.fplPage.flightplans[0].getLegs()[this.activeIdx];

        console.log(this.facility);

        const facility: Facility | null = unpackFacility(this.facility)!;

        const page = this.buildPage(facility, this.activeIdx);

        this.pageTreeController = new PageTreeController(buildWaypointPageTree(page.props), page, page.props, this.pageChanged.bind(this));
        this.name = this.buildName(this.pageTreeController.currentPage.name);

        this.children = new UIElementChildren({
            page: this.pageTreeController.currentPage,
        });

    }

    private static buildProps(props: PageProps): ActiveWaypointPageProps<Facility> {
        const idx = props.memory.navPage.activeWaypoint.getActiveFplIdx();

        const facility = props.memory.navPage.activeWaypoint.getActiveWpt();
        return {
            ...props,
            facility: facility,
            idx: idx,
        };
    }

    public render(): VNode {
        this.requiresRedraw = true;
        return (<div>
            <div ref={this.noActiveRef}>
                <br/>
                <br/>
                NO ACTIVE<br/>
                <br/>
                WAYPOINT
            </div>
            <div ref={this.innerRef} class="d-none">{this.pageTreeController.currentPage.render()}</div>
        </div>);

    }

    /**
     * #493: the index in FPL 0 of the waypoint the page shows, null without a waypoint or for a Direct To outside the
     * plan. A D-> from the page activates this copy (checked in the KLN 89 trainer, 2026-11-27)
     */
    public getShownFplIdx(): number | null {
        const shown = unpackFacility(this.facility);
        if (shown === null || this.activeIdx < 0) {
            return null;
        }
        //An edit in front of the last waypoint can leave the page with an index FPL 0 no longer has
        const leg = this.props.memory.fplPage.flightplans[0].getLegs()[this.activeIdx];
        return leg !== undefined && sameWaypoint(leg.wpt.icaoStruct, shown.icaoStruct) ? this.activeIdx : null;
    }

    public getScanlist(): Scanlist {
        return this.props.scanLists.aptScanlist; //Doesn't really matter, we disable scanning anyway by overwriting the scan methods
    }

    override scanLeft(): boolean {
        return this.scan(-1);
    }

    override scanRight(): boolean {
        return this.scan(1);
    }

    /**
     * 4-10: steps through FPL 0 in its order. 4-10 says nothing about the ends of the plan; the KLN 89 trainer wraps there
     * in both directions, with a Direct To target outside the plan between the last and the first waypoint (2026-12-07, #737)
     */
    private scan(direction: 1 | -1): boolean {
        this.followUnit(); //An edit since the last display tick can have taken the waypoint shown
        if (this.facility === null) {
            return false;
        }

        const numLegs = this.props.memory.fplPage.flightplans[0].getLegs().length;
        const steps = numLegs + (this.getOffPlanTarget() === null ? 0 : 1);
        const at = this.activeIdx === -1 ? numLegs : this.activeIdx;
        const next = (at + direction + steps) % steps;
        if (next !== at) {
            this.rebuildPage(next === numLegs ? -1 : next);
        }

        return true;
    }

    /*
     * NO ACTIVE WAYPOINT shows no field, so the hidden SupPage placeholder behind it must not take the cursor, ENT or CLR:
     * CRSR would show the cursor with nothing to edit, and ENT would act on its USER POS? (#492)
     */
    public override isEnterAccepted(): boolean {
        if (this.facility === null) {
            return false;
        }
        return this.pageTreeController.currentPage.isEnterAccepted();
    }

    public override enter(): Promise<EnterResult> {
        if (this.facility === null) {
            return Promise.resolve(EnterResult.Not_Handled);
        }
        return this.pageTreeController.currentPage.enter();
    }

    public override clear(): boolean {
        if (this.facility === null) {
            return false;
        }
        return this.pageTreeController.currentPage.clear();
    }

    public override getCursorController(): CursorController {
        if (this.facility === null) {
            return NO_CURSOR_CONTROLLER;
        }
        return this.pageTreeController.currentPage.getCursorController();
    }

    protected getMemory(): WaypointPageState<Facility> {
        throw new Error("Don't save anything here");
    }

    protected getNearestList(): null {
        throw new Error("No nearestLists either");
    }

    public override tick(blink: boolean): void {
        super.tick(blink);
        this.followUnit();
    }

    /** Brings the page in line with the active waypoint and FPL 0, where the waypoint it shows no longer makes sense */
    private followUnit(): void {
        const expectedWaypoint = this.getExpectedActiveWaypoint();
        if (expectedWaypoint === null) {
            if (this.facility !== null) {
                //We no longer have a new active waypoint
                this.rebuildPage(-1);
            }
        } else {
            if (this.facility === null //We now have a new active waypoint
                || !sameWaypoint(expectedWaypoint.icaoStruct, unpackFacility(this.facility)!.icaoStruct) //Or the current waypoint no longer matches the active waypoint
                || this.isPageIdxStale() //Or an edit left the page with a number FPL 0 no longer has for it (#545, #552)
            ) {
                this.rebuildPage(this.props.memory.navPage.activeWaypoint.getActiveFplIdx());
            }
        }
        this.knownOffPlanTarget = this.getOffPlanTarget();
    }

    /** The active waypoint when it is a Direct To target outside the plan, else null */
    private getOffPlanTarget(): Facility | null {
        const activeWaypoint = this.props.memory.navPage.activeWaypoint;
        return activeWaypoint.getActiveFplIdx() === -1 ? activeWaypoint.getActiveWpt() : null;
    }

    protected override redraw(): void {
        if (this.facility === null) {
            this.noActiveRef.instance.classList.remove("d-none");
            this.innerRef.instance.classList.add("d-none");
        } else {
            this.noActiveRef.instance.classList.add("d-none");
            this.innerRef.instance.classList.remove("d-none");
            this.innerRef.instance.innerHTML = "";

            if (this.requiresRebuild) {
                const page = this.buildPage(unpackFacility(this.facility), this.activeIdx);
                this.pageTreeController.props = page.props;
                this.pageTreeController.setPage(page);
                this.requiresRebuild = false;
            }

            FSComponent.render(this.pageTreeController.currentPage.render(), this.innerRef.instance);
        }
    }

    /**
     * The active waypoint can change all the time. Here we do a sanity check, if our currently displayed waypoint still makes sense.
     * A plan waypoint is compared with the leg at the page's own index, not with the active leg: over a sequence the page
     * keeps the waypoint it shows, with its number, and only loses the arrow, and a page scanned to another waypoint stays
     * there; the ACT page selected again shows the new active waypoint (checked in the KLN 89 trainer, 2026-11-27, #491)
     * The waypoint alone cannot show that the page keeps a number FPL 0 no longer has for it, where the active waypoint is
     * the shown one past the end of FPL 0 (#545) or by a Direct To that entered or left the plan (#552): tick checks the
     * page's index itself, {@link isPageIdxStale}
     * @private
     */
    private getExpectedActiveWaypoint(): Facility | null {
        const activeWpt = this.props.memory.navPage.activeWaypoint.getActiveWpt();
        if (activeWpt === null) {
            return null;
        }
        const wptAtIdx = this.props.memory.fplPage.flightplans[0].getLegs()[this.activeIdx];
        return wptAtIdx ? wptAtIdx.wpt : activeWpt; //Without a leg the page is on a random DTO, or past the end of FPL 0
    }

    /**
     * True when the page's own index no longer fits FPL 0 and the active waypoint: the page is on a Direct To outside the
     * plan and the unit is not, the unit got a new target outside the plan, or the leg at the page's index is no longer the
     * leg the page shows: none, another waypoint, or another copy of the same waypoint inserted in front of it ({@link shownLeg}). The number is the
     * position in FPL 0 (4-10), so the page then follows the edit and shows the active waypoint, as a freshly selected ACT
     * page does: with its current number, or none outside the plan (the KLN 89 trainer, 2026-11-30; the 89 never keeps an
     * ACT page on screen over an FPL 0 edit). A delete in front of the active last waypoint (#545), a Direct To target
     * that enters FPL 0, or one deleted from it (#552). #491 is untouched: over a sequence, and on a page scanned to another
     * waypoint, both are in the plan and the leg at the page's index is still the shown waypoint. A page scanned into the
     * plan from a target outside it stays there as well, until the unit gets another target outside the plan (#737).
     */
    private isPageIdxStale(): boolean {
        const offPlanTarget = this.getOffPlanTarget();
        if (this.activeIdx === -1) {
            return offPlanTarget === null;
        }
        if (offPlanTarget !== null
            && (this.knownOffPlanTarget === null || !sameWaypoint(offPlanTarget.icaoStruct, this.knownOffPlanTarget.icaoStruct))) {
            return true;
        }
        return this.props.memory.fplPage.flightplans[0].getLegs()[this.activeIdx] !== this.shownLeg;
    }

    private buildPage(facility: Facility | null, idx: number): WaypointPage<Facility> {
        const props: ActiveWaypointPageProps<Facility> = {
            ...this.props,
            facility: facility,
            idx: idx === -1 ? 0 : idx + 1,
        };

        if (facility === null) {
            return new SupPage(props);
        }

        switch (ICAO.getFacilityTypeFromValue(facility.icaoStruct)) {
            case FacilityType.Airport:
                return new Apt1Page(props);
            case FacilityType.NDB:
                return new NdbPage(props);
            case FacilityType.VOR:
                return new VorPage(props);
            case FacilityType.Intersection:
            case FacilityType.RWY:
                return new IntPage(props);
            case FacilityType.USR:
                return new SupPage(props);
            default:
                throw new Error(`Unexpected facilityType: ${facility.icaoStruct}`);
        }
    }

    private buildName(originalName: string): string {
        return `ACT ${originalName.substring(4)}`;
    }

    private pageChanged(page: SixLineHalfPage) {
        this.name = this.buildName(page.name);
        this.numPages = page.numPages;
        this.children.set("page", this.pageTreeController.currentPage as WaypointPage<Facility>);
        this.requiresRedraw = true;
    }

    private rebuildPage(newActiveIdx: number) {
        this.activeIdx = newActiveIdx;
        if (this.activeIdx === -1) {
            const activeWpt = this.props.memory.navPage.activeWaypoint.getActiveWpt();
            if (activeWpt) {
                //Random DTO
                this.facility = activeWpt;
                this.ident = this.facility.icaoStruct.ident;
            } else {
                this.facility = null;
                this.ident = "";
            }
            this.shownLeg = null;
        } else {
            const legs = this.props.memory.fplPage.flightplans[0].getLegs();
            this.shownLeg = legs[this.activeIdx];
            this.facility = this.shownLeg.wpt;
            this.ident = this.facility.icaoStruct.ident;
        }
        this.requiresRedraw = true;
        this.requiresRebuild = true;
    }
}