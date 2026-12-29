import {Facility} from "@microsoft/msfs-sdk";
import {PageProps} from "./Page";
import {UsedAsPage} from "./UsedAsPage";
import type {MainPage} from "./MainPage";
import {WaypointUse} from "../data/ApproachWaypointUses";

/**
 * The page that asks how an approach fix is used (KLN 89 3-33 note; the KLN 89 trainer, 2026-12-10,
 * report-session-19a-approaches.md, section 1, which has every screen with its cells; design of session 19a, section
 * 9.2): an ident entered for a Direct To that FPL 0's approach uses in two ways or more, an en route copy of FPL 0
 * counted as one (data/ApproachWaypointUses.ts). Pushed on the page stack over the Direct To page, with the layout and
 * the keys of the base UsedAsPage; the page area's cells 7 to 22:
 *
 * ```
 * UG     Used as:     the bare ident from cell 7, no suffix; `Used as:` from 13
 *  3 1 IAF     ?      the number of entries right-aligned in cells 7 and 8, an entry from cell 10
 *    2 FAF     ?
 *    3 MAHP    ?
 * ```
 *
 * - The entries are the uses in the program's order, `IAF`, `FAF`, `MAP`, `MAHP`, then `En Route`; four scroll, the
 *   number staying in row 1 (the trainer: `4 2 FAF ?`, `3 MAHP ?`, `4 En Route?` with the cursor on the last).
 * - The cursor always starts on entry 1, also when another copy of the fix is the active waypoint (the trainer, with
 *   `UGi` active). The outer knob stops at the last entry (the trainer) and at the first (a call: not tried). The inner
 *   knob does nothing (the trainer).
 * - ENT answers the cursor's use; the Direct To page then flies that copy (DirectToPage). CLR answers null: the Direct
 *   To page shows a blank field (the trainer). NRST, MSG, ALT and D-> end the entry with the Direct To page (endEntry; the
 *   trainer, 2026-12-29, #694); OBS switches the mode and the page stays (the trainer). CRSR and a page destroyed otherwise
 *   answer null (a call of the design: as the fly-over question, the closest page of the program).
 * - A page of its own, not the fly-over question's (WaypointTypePage), although the program draws both with one page:
 *   another flow, another class (the maintainer's rule of distinct pages per context).
 */
export class ApproachWaypointUsePage extends UsedAsPage {
    /**
     * @param props the services
     * @param mainPage the page that shows this one
     * @param facility the waypoint entered
     * @param uses its uses, two or more, in their order
     * @param result gets the chosen use, or null, before the page pops itself, and null again when the page is
     *               destroyed: only its first call may count (the resolve of a promise)
     */
    constructor(props: PageProps, mainPage: MainPage, facility: Facility, uses: readonly WaypointUse[],
                result: (use: WaypointUse | null) => void) {
        super(props, mainPage, facility.icaoStruct.ident, uses.length, uses.map(use => use.label),
            index => result(index === null ? null : uses[index]));
    }

    /** NRST, MSG, ALT and D-> drop the page, as the Duplicate Waypoint page (the trainer, 2026-12-29, #694) */
    public override endEntry(): void {
        this.close(null);
    }

    /**
     * Asks how the fix is used
     * @returns the chosen use, null for CLR, CRSR or a page destroyed otherwise
     */
    public static ask(props: PageProps, mainPage: MainPage, facility: Facility, uses: WaypointUse[]): Promise<WaypointUse | null> {
        return new Promise<WaypointUse | null>(resolve => mainPage.pushPage(new ApproachWaypointUsePage(props, mainPage, facility, uses, resolve)));
    }
}
