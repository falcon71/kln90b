import {Facility} from "@microsoft/msfs-sdk";
import {PageProps} from "./Page";
import {UsedAsPage} from "./UsedAsPage";
import type {MainPage} from "./MainPage";

/** The entries in their order: `En Route?` answers false, `SID/STAR?` true */
const LABELS = ['En Route', 'SID/STAR'];
const SID_STAR = 1;

/**
 * The waypoint type page (KLN 89 4-3, figure 4-6; design of session 10, section 8): after the second ENT of an entry
 * into a flight plan, a fix that a SID or STAR flies over (the core's isSidStarFlyOver, #77) asks how it is flown.
 * Pushed on the page stack over the FPL page, with the layout and the keys of the base UsedAsPage; the page area's
 * cells 7 to 22:
 *
 * ```
 * ZNAMD Used as:      the ident in cells 7 to 11, `Used as:` in 13 to 20
 *  2 1 En Route?      the waypoint's number right-aligned in 7 and 8, the first choice in 10 to 20
 *    2 SID/STAR?      the second choice in 10 to 20
 * ```
 *
 * - The title is the program's `Used as:` (0x5D0DC of Kln89.exe, the one string of the title, which the use page of an
 *   approach fix shows too; the trainer, 2026-12-10), where figure 4-6 shows `used as`: the program's texts beat the
 *   guide's figures (design of session 19a, section 9.2).
 * - **The outer knob** picks the choice (4-3), and does not wrap.
 * - **ENT** pops the page and answers: true for `SID/STAR?`, which turns the turn anticipation off at that waypoint
 *   (4-3), false for `En Route?`.
 * - **CLR** pops the page and answers null: the entry drops (a call of the design: the guide does not say). CRSR, NRST,
 *   MSG, ALT, D-> and a page destroyed otherwise answer null too (UsedAsPage; for the four keys a call,
 *   UsedAsPage.endEntry).
 *
 * The trainer cannot show the page (its demo database has no such fix). A page of its own, not shared with another
 * question (the maintainer's rule of distinct pages per context).
 */
export class WaypointTypePage extends UsedAsPage {
    /**
     * @param props the services
     * @param mainPage the page that shows this one
     * @param fix the waypoint entered
     * @param number the number the waypoint gets in the plan, 1 for the first
     * @param result gets the answer before the page pops itself, and null again when the page is destroyed: only its
     *               first call may count (the resolve of a promise)
     */
    constructor(props: PageProps, mainPage: MainPage, fix: Facility, number: number, result: (sidStar: boolean | null) => void) {
        super(props, mainPage, fix.icaoStruct.ident, number, LABELS, index => result(index === null ? null : index === SID_STAR));
    }

    /**
     * Asks how the fix is flown
     * @returns true for SID/STAR?, false for En Route?, null for CLR, CRSR or a page destroyed otherwise
     */
    public static ask(props: PageProps, mainPage: MainPage, fix: Facility, number: number): Promise<boolean | null> {
        return new Promise<boolean | null>(resolve => mainPage.pushPage(new WaypointTypePage(props, mainPage, fix, number, resolve)));
    }
}
