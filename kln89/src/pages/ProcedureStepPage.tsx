import {PageProps} from "./Page";
import {FourLinePage} from "./FourLinePage";
import type {MainPage} from "./MainPage";

/**
 * The base of the steps of a procedure's selection: the approach's over APT 8 or ACT 8 (design of session 18, section
 * 6.7) and a SID's or STAR's over APT 7 or ACT 7 (design of session 20, section 6). Pages pushed on the page stack, one
 * class per step, each holding its part of the selection, so that a page change, which closes every pushed page, drops
 * it. Each kind of step has its own header row and its page number; what they share is here.
 *
 * The builder's calls (design of session 18, section 15; the trainer showed the steps with their cursor on only):
 * - **The page id** is the page beneath's (`APT 8`, `ACT 7`), with the page bar over its type: the steps stand in that
 *   page. While the cursor is on the column shows `*CRSR*`, as everywhere.
 * - **CLR** steps back one step, the cursor on or off: the page pops, and the page beneath shows as it was, its cursor on
 *   the choice made there (#273; the trainer, 2026-12-10, section 5, and 2026-12-11, report of session 20, section 11).
 * - **CRSR** turns the cursor off and on, on the step's start field. With it off, ENT does nothing, and the knobs close
 *   the step and act on the page beneath, as on every pushed page that does not take a knob (MainPage); the pulled inner
 *   knob does nothing.
 * - **The mode field** is no stop: the outer knob stays within the step.
 */
export abstract class ProcedureStepPage extends FourLinePage {
    readonly pageType: 'APT' | 'ACT';
    /** False once the page is closed or the unit turned off */
    private alive = true;

    /**
     * @param props the services
     * @param mainPage the page that shows the steps
     * @param pageType the page type the steps stand in: APT for APT 7 and 8, ACT for ACT 7 and 8
     */
    protected constructor(props: PageProps, protected readonly mainPage: MainPage, pageType: 'APT' | 'ACT') {
        super(props);
        this.pageType = pageType;
    }

    /** Whether the step still shows on top, for an answer that comes after an input */
    protected stillShown(): boolean {
        return this.alive && this.mainPage.getPage() === this;
    }

    /** CLR steps back: the page pops (class comment) */
    public override clear(): boolean {
        this.mainPage.popPage(this);
        return true;
    }

    public override hasModeStop(): boolean {
        return false;
    }

    public override destroy(): void {
        this.alive = false;
        super.destroy();
    }
}
