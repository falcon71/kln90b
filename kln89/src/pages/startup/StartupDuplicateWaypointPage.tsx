import {Facility, FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "../Page";
import {FullScreenPage} from "../FullScreenPage";
import {CursorController} from "../CursorController";
import {duplicateHeader, DuplicateList} from "../../controls/DuplicateList";
import {PAGE_AREA_COLUMN} from "../../Screen";
import type {MainPage} from "../MainPage";

type StartupDuplicateWaypointPageChildren = {
    list: DuplicateList,
};

/**
 * The Duplicate Waypoint page of the Initialization page's `WPT:` field (3-6, 3-15, 3-16; spec of session 4, sections 7
 * and 8; the KLN 89 trainer, 2026-12-05). The Initialization page is a full-screen page, so this list is one too, pushed
 * over it on the overlay stack; the Initialization page under it keeps its state. The rows stand at the cells of the
 * page area's Duplicate Waypoint page (DuplicateWaypointPage), and cells 0 to 6 are blank:
 *
 * ```
 *         BAE   Typ Area      the header from cell 7 (DuplicateList.duplicateHeader)
 *          2  1 USR    ?      the rows (DuplicateList)
 *             2 VOR USA?
 * ```
 *
 * - The trainer draws its normal frame here, with the divider and `*CRSR*`; this unit has no frame during the start-up,
 *   so the cells of the status column are blank (a call, spec section 8). No Ent prompt shows: there is no status
 *   column. No source shows the real unit here: GitHub issue #561 asks for a look at one.
 * - The cursor is on the list from the start. The outer knob moves it over the rows; the inner knob, the pulled inner
 *   knob and CRSR do nothing.
 * - ENT pops the page and gives the row's waypoint to the field, which takes it at once (no approval). CLR pops the page
 *   with null: the field closes with its old ident.
 * - A page destroyed otherwise (a power-off) settles with null.
 */
export class StartupDuplicateWaypointPage extends FullScreenPage {
    readonly children: UIElementChildren<StartupDuplicateWaypointPageChildren>;
    readonly cursorController: CursorController;

    /**
     * @param props the services
     * @param mainPage the page that shows this one
     * @param ident the ident the waypoints have
     * @param facilities the waypoints, nearest to the present position first
     * @param result gets the chosen waypoint, or null at CLR, before the page pops itself, and null again when the page
     *               is destroyed: only its first call may count (the resolve of a promise)
     */
    constructor(props: PageProps,
                private readonly mainPage: MainPage,
                private readonly ident: string,
                facilities: readonly Facility[],
                private readonly result: (facility: Facility | null) => void) {
        super(props);
        this.children = new UIElementChildren<StartupDuplicateWaypointPageChildren>({
            list: new DuplicateList(PAGE_AREA_COLUMN, facilities, facility => this.close(facility)),
        });
        this.cursorController = new CursorController(this.children);
        this.cursorController.setCursorActive(true);
    }

    render(): VNode {
        return (<pre>
            {`${' '.repeat(PAGE_AREA_COLUMN)}${duplicateHeader(this.ident)}\n`}
            {this.children.get('list').render()}
        </pre>);
    }

    /** Pops the page and gives the field its answer: the answer first, so that the destroyed page's null comes late */
    private close(facility: Facility | null): void {
        this.result(facility);
        this.mainPage.popOverlayPage();
    }

    public override clear(): boolean {
        this.close(null);
        return true;
    }

    /** CRSR does nothing; the cursor stays on */
    public override cursorPressed(): boolean {
        return true;
    }

    public override destroy(): void {
        this.result(null);
        super.destroy();
    }
}
