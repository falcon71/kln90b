import {FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {TickController} from "@klncore/TickController";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController, EnterResult} from "./CursorController";
import {Button} from "../controls/Button";
import type {MainPage} from "./MainPage";

/** The entries shown at a time: rows 1 to 3 of the page area */
const VISIBLE_ROWS = 3;
/** The cells of an entry's label, between its number and the `?` */
const LABEL_CELLS = 8;
/** The cells after an entry's `?`, cells 21 and 22 of the screen */
const ROW_END = '  ';
/** A blank row of the page area, under the last entry */
const BLANK_ROW = ' '.repeat(16);
/** The class that hides an entry scrolled out of the rows (the screen's rule: hiding is by d-none only) */
const HIDDEN = 'd-none';

/**
 * The question `Used as:` (the program's text, 0x5D0DC of Kln89.exe): how a waypoint is used, asked over a page with a
 * list of choices. The program has one such page, which two flows of the unit show (the fly-over question of 4-3,
 * WaypointTypePage, and the use of an approach fix at a Direct To, ApproachWaypointUsePage; the KLN 89 trainer,
 * 2026-12-10, report-session-19a-approaches.md, section 1); each flow has a page class of its own over this base (the
 * maintainer's rule of distinct pages per context; design of session 19a, section 9.2). Pushed on the page stack; the
 * page area's cells 7 to 22:
 *
 * ```
 * UG     Used as:     the ident from cell 7, `Used as:` from 13
 *  3 1 IAF     ?      the number right-aligned in cells 7 and 8, an entry `%1d %8.8s?` from cell 10
 *    2 FAF     ?
 *    3 MAHP    ?
 * ```
 *
 * - The cursor is on from the start, on entry 1; each entry is a prompt (Button: the whole entry goes dark on the dark
 *   tick, its underline too), and the Ent prompt flashes. No page bar and no stop at the mode field of the frame.
 * - **The outer knob** moves the cursor one entry per click and stops at the first and the last entry, without wrapping.
 *   With more than three entries the rows scroll so that the cursor's entry shows, the number staying in row 1 (the
 *   trainer: `4 2 FAF ?` over `3 MAHP ?` and `4 En Route?`). The inner knob, pushed or pulled, does nothing: the prompts
 *   take no knob.
 * - **ENT** pops the page and answers the index of the cursor's entry, from 0.
 * - **CLR** pops the page and answers null; **CRSR** does the same, as on the make-room question (FplMakeRoomPage). A
 *   page destroyed otherwise (a power-off, a Direct To flown or another page of the tree shown, which closes every pushed
 *   page) answers null too, so that no promise is left waiting.
 * - **NRST, MSG, ALT and D->** end the entry and the page with it (endEntry). **OBS** switches the mode, and the page
 *   stays with its cursor on the entry.
 * - In keyboard mode Enter is ENT and Delete is CLR, as everywhere (KLN89BCore); no other key does anything here.
 */
export abstract class UsedAsPage extends FourLinePage {
    readonly pageType = null;
    readonly pageNumber = null;
    readonly children: UIElementChildren<any>;
    readonly cursorController: CursorController;
    /** The entries, one prompt each */
    private readonly entries: Button[];
    /** The index of the entry on row 1 */
    private top = 0;
    private readonly rowRefs: NodeReference<HTMLSpanElement>[] = [];
    private readonly leadRefs: NodeReference<HTMLSpanElement>[] = [];

    /**
     * @param props the services
     * @param mainPage the page that shows this one
     * @param ident the ident in row 0, the bare ident of the waypoint
     * @param number the number in row 1
     * @param labels the labels of the entries, in their order; at most 8 cells each
     * @param result gets the index of the chosen entry, or null, before the page pops itself, and null again when the
     *               page is destroyed: only its first call may count (the resolve of a promise)
     */
    protected constructor(props: PageProps,
                          private readonly mainPage: MainPage,
                          private readonly ident: string,
                          private readonly number: number,
                          labels: readonly string[],
                          private readonly result: (index: number | null) => void) {
        super(props);
        this.entries = labels.map((label, i) => new Button(`${i + 1} ${label.padEnd(LABEL_CELLS, ' ')}?`, () => undefined));
        this.entries.forEach(() => {
            this.rowRefs.push(FSComponent.createRef<HTMLSpanElement>());
            this.leadRefs.push(FSComponent.createRef<HTMLSpanElement>());
        });
        this.children = UIElementChildren.forList(this.entries);
        this.cursorController = new CursorController(this.children);
        this.cursorController.setCursorActive(true);
    }

    render(): VNode {
        const blankRows = Math.max(0, VISIBLE_ROWS - this.entries.length);
        //Each row starts with its line break, so that the rows scrolled away, hidden, take theirs with them
        return (<pre>
            {`${this.ident.padEnd(5, ' ')} Used as:  `}
            {this.entries.map((entry, i) => (<span ref={this.rowRefs[i]} class={i < VISIBLE_ROWS ? '' : HIDDEN}>
                {'\n'}<span ref={this.leadRefs[i]}>{this.lead(i)}</span>{entry.render()}{ROW_END}
            </span>))}
            {`\n${BLANK_ROW}`.repeat(blankRows)}
        </pre>);
    }

    /** The cells in front of an entry: the number right-aligned in two cells and a blank on row 1, three blanks below */
    private lead(index: number): string {
        return index === this.top ? `${String(this.number).padStart(2, ' ')} ` : '   ';
    }

    /** The rows scroll so that the cursor's entry shows */
    override tick(blink: boolean): void {
        super.tick(blink);
        const cursor = this.entries.findIndex(entry => entry.isFocused);
        if (cursor !== -1) {
            this.top = Math.min(this.top, cursor);
            this.top = Math.max(this.top, cursor - VISIBLE_ROWS + 1);
        }
        if (!TickController.checkRef(...this.rowRefs, ...this.leadRefs)) {
            return;
        }
        this.entries.forEach((_, i) => {
            this.rowRefs[i].instance.classList.toggle(HIDDEN, i < this.top || i >= this.top + VISIBLE_ROWS);
            const lead = this.lead(i);
            if (this.leadRefs[i].instance.textContent !== lead) {
                this.leadRefs[i].instance.textContent = lead;
            }
        });
    }

    /**
     * NRST, MSG, ALT and D-> drop the page, as the Duplicate Waypoint page (the KLN 89 trainer, 2026-12-29, #694, on the
     * use page of the Direct To). For the fly-over question (WaypointTypePage) it is a call from two readings, its data
     * base raising none: the program draws both questions with one page, and an insertion open in a plan row is dropped
     * by each of the four keys (the KLN 89 trainer, 2026-12-31, #668)
     */
    public override endEntry(): void {
        this.close(null);
    }

    /** Answers, then pops the page: the answer first, so that the destroyed page's null comes late */
    protected close(index: number | null): void {
        this.result(index);
        this.mainPage.popPage(this);
    }

    public override enter(): Promise<EnterResult> {
        const index = this.entries.findIndex(entry => entry.isFocused);
        this.close(index === -1 ? null : index);
        return Promise.resolve(EnterResult.Handled_Keep_Focus);
    }

    public override clear(): boolean {
        this.close(null);
        return true;
    }

    public override cursorPressed(): boolean {
        this.close(null);
        return true;
    }

    /**
     * No stop at the mode field of the frame: the outer knob stops at the first entry (a call of the design of session
     * 13, section 8.2, for the fly-over question; the trainer showed the use page's knob only clockwise)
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
