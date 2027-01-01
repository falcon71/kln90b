import {AirportFacility, FSComponent, NodeReference, VNode} from '@microsoft/msfs-sdk';
import {PageProps} from "../Page";
import {CursorController, NO_CURSOR_CONTROLLER} from "../CursorController";
import {Apt3MapPage} from "./Apt3MapPage";
import {WaypointPage} from "./WaypointPage";
import {WaypointPageState} from "../../data/VolatileMemory";
import {Apt3ListPageContainer} from "./Apt3ListPageContainer";
import {StatusLineMessageEvents} from "../../controls/StatusLine";
import {Scanlist} from "@klncore/data/navdata/Scanlist";
import {AirportNearestList} from "@klncore/data/navdata/NearestList";

export class Apt3Page extends WaypointPage<AirportFacility> {

    public cursorController = NO_CURSOR_CONTROLLER;
    public children;

    readonly name: string = "APT 3";

    private readonly mapPage: Apt3MapPage;
    private readonly listPage: Apt3ListPageContainer;
    private readonly ref: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();

    constructor(props: PageProps) {
        super(props);

        if (this.props.scanLists.aptScanlist.isEmpty()) {
            props.bus.getPublisher<StatusLineMessageEvents>().pub("statusLineMessage", "NO APT WPTS");
        }

        this.mapPage = new Apt3MapPage(props);
        this.listPage = new Apt3ListPageContainer(props, this.changeFacility.bind(this));
        this.numPages = this.mapPage.numPages + this.listPage.numPages;

        this.children = this.getCurrentPage().children;
    }


    public render(): VNode {
        return (
            <div ref={this.ref}>
                {this.getCurrentPage().render()}
            </div>
        );
    }

    override setCurrentPage(page: number) {

        const prevPage = this.getCurrentPage();
        super.setCurrentPage(page);
        const listPage = page - this.mapPage!.numPages;

        if (listPage >= 0) {
            this.listPage!.setCurrentPage(listPage);
        }
        const newPage = this.getCurrentPage();
        if (prevPage !== newPage) {
            this.children = newPage.children;
            this.requiresRedraw = true
        }
    }

    override tick(blink: boolean) {
        super.tick(blink);
        this.getCurrentPage().tick(blink);
    }

    /** The selector is on the runway list, which need not be the page shown: the knob may have turned to the diagram since */
    public override cancelLookUps(): void {
        this.listPage.cancelLookUps();
    }

    public getScanlist(): Scanlist {
        return this.props.scanLists.aptScanlist;
    }

    public override getCursorController(): CursorController {
        return this.getCurrentPage().cursorController;
    }

    protected override changeFacility(fac: string | AirportFacility) {
        //3-44, #475: while the cursor is on the identifier of the runway list, the page stays on the list. Moving to the
        //diagram of the airport entered would take the cursor away in the middle of the entry
        const keepList = this.getCursorController().cursorActive && this.getCurrentPage() === this.listPage;

        super.changeFacility(fac);
        this.mapPage.changeFacility(fac);
        this.listPage.changeFacility(fac);
        this.numPages = this.mapPage.numPages + this.listPage.numPages;

        const targetPage = keepList ? this.mapPage.numPages : Math.min(this.currentPage, this.mapPage.numPages);
        if (targetPage !== this.currentPage) {
            this.setCurrentPage(targetPage);
        }

        // The sub-page may stay the same object at the same index while its content changes (diagram page 0 to an
        // airport with one page), so setCurrentPage does not take its children. The redraw is requested by the super call.
        this.children = this.getCurrentPage().children;
    }

    protected override redraw(): void {
        this.ref.instance.innerHTML = "";
        FSComponent.render(this.getCurrentPage().render(), this.ref.instance);
    }

    protected getMemory(): WaypointPageState<AirportFacility> {
        return this.props.memory.aptPage;
    }

    protected getNearestList(): AirportNearestList {
        return this.props.nearestLists.aptNearestList;
    }

    private getCurrentPage(): Apt3MapPage | Apt3ListPageContainer {
        return this.currentPage - this.mapPage.numPages < 0 ? this.mapPage : this.listPage;
    }
}