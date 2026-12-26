import {FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {TickController} from "@klncore/TickController";
import {PageProps, UIElementChildren} from "./Page";
import {FourLinePage} from "./FourLinePage";
import {CursorController} from "./CursorController";
import {Button} from "../controls/Button";

type Set3Children = {
    update: Button,
    approve: Button,
};

/** The key of the guide's own example (figure 2-2). A real unit's key is not exposed by it: this one is shown as the guide has it */
const KEY = 'E507FB92';

const BLANK = ' '.repeat(16);

/**
 * SET 3, the update of the data base as far as a unit without a loader gets (2-7; figures 2-2 to 2-4 for the texts; the
 * KLN 89 trainer, 2026-12-09, for the cells of screen 1 and its `Leg` stop; design of session 16, section 6). Three
 * screens in the page area's cells:
 *
 * ```
 * screen 1               screen 2                screen 3
 *  Update DB on          Estimated load            (blank)
 *  ground only           time:      5 min        Data Loader   (2-8)
 * Key   E507FB92         (blank)                    Not Ready
 * Update pub DB?          Approve?                 (blank)
 *  cells 1-12, 1-11, key 6-13, prompt 0-13; Approve? 1-8
 * ```
 *
 * - The prompt `Update pub DB?` (a Button) is the one field of screen 1, `Approve?` the one of screen 2; ENT on the one
 *   shows the next screen with the cursor on its prompt, and ENT on `Approve?` shows screen 3, with the cursor off.
 * - Screen 3 is a call of the design: the guide gives the words of a loader that is not connected (2-8), not their place;
 *   they are centered in rows 1 and 2, the extra blank on the right. Nothing is erased and navigation goes on, because
 *   the load never starts (a call, as the KLN 90B's Set0Page).
 * - CLR steps back one screen (2-7, the note to step 6), the cursor on the prompt of the screen reached; on screen 1 it
 *   turns the cursor off, and with the cursor off it does nothing.
 * - The page starts at screen 1 each time it is shown: the page tree builds a new page.
 * - The key is the guide's own example (figure 2-2); a real unit's key is not exposed by it, and the trainer's differs.
 */
export class Set3Page extends FourLinePage {
    readonly pageType = 'SET';
    readonly pageNumber = 3;
    readonly children: UIElementChildren<Set3Children>;
    readonly cursorController: CursorController;
    private step: 0 | 1 | 2 = 0;
    private readonly containerRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();

    constructor(props: PageProps) {
        super(props);
        this.children = new UIElementChildren<Set3Children>({
            update: new Button('Update pub DB?', () => this.show(1)),
            approve: new Button('Approve?', () => this.show(2)),
        });
        this.children.get('approve').isReadonly = true;
        this.cursorController = new CursorController(this.children);
    }

    /** Switches to a screen; the prompt of the screen is the one field, and the cursor stays on when it was on */
    private show(step: 0 | 1 | 2): void {
        const wasOn = this.cursorController.cursorActive;
        if (wasOn) {
            this.cursorController.setCursorActive(false);
        }
        this.step = step;
        this.children.get('update').isReadonly = step !== 0;
        this.children.get('approve').isReadonly = step !== 1;
        this.requiresRedraw = true;
        if (wasOn && step !== 2) {
            this.cursorController.setCursorActive(true);
        }
    }

    render(): VNode {
        this.requiresRedraw = false;
        return <div ref={this.containerRef}>{this.renderStep()}</div>;
    }

    private renderStep(): VNode {
        const c = this.children;
        switch (this.step) {
            case 0:
                return (<pre>
                    {' Update DB on   \n ground only    \nKey   ' + KEY + '  \n'}{c.get('update').render()}{'  '}
                </pre>);
            case 1:
                return (<pre>
                    {'Estimated load  \ntime:      5 min\n' + BLANK + '\n '}{c.get('approve').render()}{'       '}
                </pre>);
            default:
                return (<pre>{BLANK + '\n  Data Loader   \n   Not Ready    \n' + BLANK}</pre>);
        }
    }

    protected override redraw(): void {
        if (!TickController.checkRef(this.containerRef)) {
            return;
        }
        const container = this.containerRef.instance;
        container.innerHTML = '';
        FSComponent.render(this.renderStep(), container);
    }

    /** CLR: one screen back, the cursor on its prompt; on screen 1 the cursor off; with it off nothing (2-7) */
    public override clear(): boolean {
        if (this.step === 0) {
            if (this.cursorController.cursorActive) {
                this.cursorController.setCursorActive(false);
                return true;
            }
            return false;
        }
        const target = (this.step - 1) as 0 | 1;
        this.show(target);
        if (!this.cursorController.cursorActive) {
            this.cursorController.setCursorActive(true);
        }
        return true;
    }
}
