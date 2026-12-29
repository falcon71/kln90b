import {Facility, FacilityType, FSComponent, ICAO, NodeReference, VNode} from '@microsoft/msfs-sdk';
import {SixLineHalfPage} from "../FiveSegmentPage";
import {EnterResult, NO_CURSOR_CONTROLLER} from "../CursorController";
import {Apt1Page} from "./Apt1Page";
import {NdbPage} from "./NdbPage";
import {VorPage} from "./VorPage";
import {IntPage} from "./IntPage";
import {SupPage} from "./SupPage";
import type {MainPage} from "../MainPage";
import {unpackFacility, WaypointPage, WaypointPageProps} from "./WaypointPage";
import {WaypointPageState} from "../../data/VolatileMemory";
import {Scanlist} from "@klncore/data/navdata/Scanlist";
import {UIElementChildren} from "../Page";
import {PageTreeController} from "../PageTreeController";
import {buildWaypointPageTree} from "../WaypointPageTree";
import type {WaypointEditor} from "../../controls/editors/WaypointEditor";

export interface WaypointConfirmProps extends WaypointPageProps<any> {
    callingEditor: WaypointEditor | null,
}

type WaypointConfirmPageTypes = {
    page: WaypointPage<Facility>,
}

export class WaypointConfirmPage extends WaypointPage<Facility> {

    public readonly cursorController = NO_CURSOR_CONTROLLER;
    public readonly children: UIElementChildren<WaypointConfirmPageTypes>;

    public name: string;


    public pageTreeController: PageTreeController;

    private readonly ref: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();

    public constructor(props: WaypointConfirmProps, private readonly parent: SixLineHalfPage) {
        super(props);


        console.log(this.facility);

        const facility = unpackFacility(this.facility);
        if (facility === null) {
            throw new Error("Facility must be defined in the props");
        }

        let page: SixLineHalfPage;

        switch (ICAO.getFacilityTypeFromValue(facility.icaoStruct)) {
            case FacilityType.Airport:
                page = new Apt1Page(props);
                break;
            case FacilityType.NDB:
                page = new NdbPage(props);
                break;
            case FacilityType.VOR:
                page = new VorPage(props);
                break;
            case FacilityType.Intersection:
            case FacilityType.RWY:
                page = new IntPage(props);
                break;
            case FacilityType.USR:
                page = new SupPage(props);
                break;
            default:
                throw new Error(`Unexpected facilityType: ${facility.icaoStruct}`);
        }

        this.pageTreeController = new PageTreeController(buildWaypointPageTree(this.props), page, this.props, this.pageChanged.bind(this));
        this.name = this.pageTreeController.currentPage.name;

        this.children = new UIElementChildren({
            page: this.pageTreeController.currentPage,
        });
    }

    public render(): VNode {
        return (<div ref={this.ref}>{this.pageTreeController.currentPage.render()}</div>);
    }

    override isEnterAccepted(): boolean {
        return true;
    }

    override enter(): Promise<EnterResult> {
        //Normally, the calling edtor will handle the enter event. This does not work, when the editor is one the right page (like REF), so we delegate the event page to the parent manually
        const props = this.props as WaypointConfirmProps;
        if (props.callingEditor == null) {
            return Promise.resolve(EnterResult.Not_Handled);
        }

        const editor = props.callingEditor;
        const result = editor.currentValueConfirmed(); //This pops this page
        if (result === EnterResult.Handled_Move_Focus) {
            //5-19 step 8 and the KLN 89 trainer (2026-10-07): the cursor moves on after the approval, as CursorController
            //does on the left (#284). The check keeps the move correct if a left editor ever reaches this page while the
            //right page has several fields. Today the REF to FPL flow lands on REF, which has a single field, so the move
            //would change nothing there
            const mainPage = this.props.pageManager.getCurrentPage() as MainPage;
            const cursorController = mainPage.getRightPage().getCursorController();
            if (cursorController.getCurrentFocusedField() === editor) {
                cursorController.outerRight();
            }
        }
        return Promise.resolve(result);
    }

    /**
     * A right-side editor waits for this approval: CLR rejects it through the editor's own CLR (4-2 step 7 by analogy;
     * #359). A left-side editor has the left cursor on its field and takes CLR there; the REF to FPL confirmation
     * (#291) keeps its CLR
     */
    public override hasOpenEntry(): boolean {
        const props = this.props as WaypointConfirmProps;
        if (props.callingEditor == null) {
            return false;
        }
        const mainPage = this.props.pageManager.getCurrentPage() as MainPage;
        return this.parent !== mainPage.getLeftPage();
    }

    /**
     * True while an entry waits for this approval: its field is on the left page shown or on the right beneath this page. Not
     * for the question of a deletion (5-20), which has no editor, and not while another page covers the field on the left
     * (the question of #77)
     */
    public endsByKey(): boolean {
        const props = this.props as WaypointConfirmProps;
        const mainPage = this.props.pageManager.getCurrentPage() as MainPage;
        return props.callingEditor != null && (this.parent === mainPage.getLeftPage() || mainPage.isInRightStack(this.parent));
    }

    /** True for a field on the right base page, whose entry has nothing on the left */
    public isForRightBasePage(): boolean {
        const mainPage = this.props.pageManager.getCurrentPage() as MainPage;
        return mainPage.isRightBasePage(this.parent);
    }

    /** The page shown, for the page of the right tree that takes its place; its waypoint is the type's current one then */
    public takeShownPage(): WaypointPage<Facility> {
        const page = this.pageTreeController.currentPage as WaypointPage<Facility>;
        page.makeCurrent();
        return page;
    }

    override clear(): boolean {
        if (!this.hasOpenEntry()) {
            return false;
        }
        return (this.props as WaypointConfirmProps).callingEditor!.clear();
    }

    public getScanlist(): Scanlist {
        return this.props.scanLists.aptScanlist; //Doesn't really matter, we disable scanning anyway by overwriting the scan methods
    }

    override scanLeft(): boolean {
        return false; //We don't scan here
    }

    override scanRight(): boolean {
        return false; //We don't scan here
    }

    protected getMemory(): WaypointPageState<Facility> {
        throw new Error("Facility must be defined in the props");
    }

    protected getNearestList(): null {
        throw new Error("No nearestLists either");
    }

    protected override redraw(): void {
        this.ref.instance.innerHTML = "";
        FSComponent.render(this.pageTreeController.currentPage.render(), this.ref.instance);
    }

    private pageChanged(page: SixLineHalfPage) {
        this.name = page.name;
        this.numPages = page.numPages;
        this.children.set("page", this.pageTreeController.currentPage as WaypointPage<Facility>);
        this.requiresRedraw = true;
    }

}