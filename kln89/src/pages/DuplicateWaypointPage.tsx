import {Facility, FSComponent, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {duplicateHeader, DuplicateList} from "../controls/DuplicateList";
import type {MainPage} from "./MainPage";

type DuplicateWaypointPageChildren = {
    list: DuplicateList,
};

/**
 * The Duplicate Waypoint page (3-15, 3-16; spec of session 4, section 7; the KLN 89 trainer, 2026-12-05): the waypoints
 * that all have the ident an untyped ident field looked up, for the pilot to choose one. Pushed on the page stack over
 * the field's page; it settles its promise with the chosen waypoint, or null. The page area's cells 7 to 22:
 *
 * ```
 * BAE   Typ Area      the ident from 7, Typ 13-15, Area 17-20
 *  2  1 USR    ?      the rows (DuplicateList)
 *     2 VOR USA?
 * ```
 *
 * - The cursor is on from the start: the status column shows `*CRSR*`, and the Ent prompt flashes. No page bar.
 * - The outer knob moves the cursor over the rows (DuplicateList). The inner knob, the pulled inner knob and CRSR do
 *   nothing.
 * - ENT pops the page and gives the row's waypoint to the field, which goes on to its approval; a CLR there returns to
 *   the field's page, not to this one. CLR pops the page with null: the field closes with its old value.
 * - A page destroyed otherwise (a power-off) settles with null, so that no promise is left waiting.
 */
export class DuplicateWaypointPage extends FourLinePage {
    readonly pageType = null;
    readonly pageNumber = null;
    readonly children: UIElementChildren<DuplicateWaypointPageChildren>;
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
        this.children = new UIElementChildren<DuplicateWaypointPageChildren>({
            list: new DuplicateList(0, facilities, facility => this.close(facility)),
        });
        this.cursorController = new CursorController(this.children);
        this.cursorController.setCursorActive(true);
    }

    render(): VNode {
        return (<pre>
            {`${duplicateHeader(this.ident)}\n`}
            {this.children.get('list').render()}
        </pre>);
    }

    /** Pops the page and gives the field its answer: the answer first, so that the destroyed page's null comes late */
    private close(facility: Facility | null): void {
        this.result(facility);
        this.mainPage.popPage(this);
    }

    public override clear(): boolean {
        this.close(null);
        return true;
    }

    /** NRST, MSG, ALT and D-> drop the page, and the field closes with its old value, as at CLR (the trainer, 2026-12-29, #694) */
    public override endEntry(): void {
        this.close(null);
    }

    /**
     * CRSR does nothing; the cursor stays on. With the cursor on, MainPage gives the knobs, the pulled inner knob
     * too, to the list, and never pops the page for a knob
     */
    public override cursorPressed(): boolean {
        return true;
    }

    /**
     * No stop at the mode field of the frame: the outer knob stops at row 1 (the KLN 89 trainer, 2026-12-08; design of
     * session 13, section 8.2)
     */
    public override hasModeStop(): boolean {
        return false;
    }

    public override hasPageBar(): boolean {
        return false;
    }

    public override destroy(): void {
        this.result(null);
        super.destroy();
    }
}
