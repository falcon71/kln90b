import {ComponentProps, DisplayComponent, EventBus, FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {ErrorEvent} from "@klncore/ErrorEvent";
import {NO_CHILDREN, Page} from "./Page";
import {animationRows, LOGO_ROWS, nextStartupChange, POWER_ON_ROWS, startupState, StartupState} from "./StartupTiming";

/**
 * Not the full PageProps: the page shows before the boot is done, while the services are still being built (spec of
 * session 8b, section 7.6)
 */
export interface PowerOnPageProps extends ComponentProps {
    bus: EventBus;
    /**
     * Called once when the start-up has run out: the page manager goes on to the Self Test page, or keeps this page while
     * the boot is not done
     */
    onDone: () => void;
    /**
     * The power-on of a start with the engine running before the boot is done: the page starts at the Power-On page,
     * without the dark screen, the animation and the logo, and never calls onDone; the page manager replaces it once
     * the boot is done (spec of session 8b, section 7.6). Default false
     */
    forced?: boolean;
}

/**
 * The start-up from the power-on to the Self Test page (spec of session 2, section 4): the dark screen, the animation
 * that uncovers the logo, the logo alone and the Power-On page with its text, at the times of StartupTiming.ts. A page
 * of the page container, like the KLN 90B's WelcomePage. It has no field and takes no input: every knob and button
 * does nothing (the trainer: nothing reacts before the next page).
 *
 * The steps of 410 ms do not fit the display tick of 250 ms, so the page has a timer of its own. It notes the time of
 * the power-on and shows, in each callback, the state that belongs to the time elapsed, so that a late timer skips a
 * step instead of running behind. **The timer's callback changes the DOM:** an exception to the rule that the DOM
 * changes only in a display tick (spec of session 2, section 4). The flash of row 1 of the Power-On page stays on the
 * display tick. A power-off destroys the page, which stops the timer.
 *
 * Once its time has run out, the page keeps showing the Power-On page while the boot is not done: it covers the boot's
 * wait for the last active waypoint, as the KLN 90B's Turn-On page covers its boot (spec of session 8b, section 7.6).
 */
export class PowerOnPage extends DisplayComponent<PowerOnPageProps> implements Page {

    readonly children = NO_CHILDREN;
    private readonly rootRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();
    /** Row 1 of the Power-On page, which flashes; null while another state shows */
    private readonly flashingRowRef: NodeReference<HTMLPreElement> = FSComponent.createRef<HTMLPreElement>();
    /** The time of the power-on, Date.now() */
    private readonly start: number;
    private timer: number | null = null;
    private shown: StartupState = {phase: 'dark'};
    private destroyed = false;

    constructor(props: PowerOnPageProps) {
        super(props);
        this.start = Date.now();
        if (props.forced) {
            this.shown = {phase: 'powerOn'};
        } else {
            this.schedule();
        }
    }

    /** The dark screen of the power-on, which the timer draws over; the Power-On page at once when forced */
    public render(): VNode {
        if (this.props.forced) {
            return (<div ref={this.rootRef}><div>{this.content(this.shown)}</div></div>);
        }
        return (<div ref={this.rootRef}></div>);
    }

    /** Does nothing with any knob or button and handles none (the trainer: nothing reacts before the next page) */
    public onInteractionEvent(evt: string): boolean {
        return false;
    }

    /** Flashes row 1 of the Power-On page on the unit's flash clock (spec of session 2, section 4; the 89B videos) */
    public tick(blink: boolean): void {
        if (this.shown.phase === 'powerOn' && this.flashingRowRef.getOrDefault() !== null) {
            this.flashingRowRef.instance.classList.toggle('blink', blink);
        }
    }

    public override destroy(): void {
        this.destroyed = true;
        if (this.timer !== null) {
            window.clearTimeout(this.timer);
            this.timer = null;
        }
        super.destroy();
    }

    /** Sets the timer to the next change of the state after now */
    private schedule(): void {
        const next = nextStartupChange(Date.now() - this.start);
        if (next === null) {
            return;
        }
        this.timer = window.setTimeout(() => this.onTimer(), Math.max(0, this.start + next - Date.now()));
    }

    /**
     * Shows the state of the time elapsed, or hands over to the main page once the start-up has run out. The callback
     * is not called by the bus or a tick, so it publishes its errors itself
     */
    private onTimer(): void {
        this.timer = null;
        if (this.destroyed) {
            return;
        }
        try {
            const state = startupState(Date.now() - this.start);
            if (state.phase === 'done') {
                //Destroys this page: the page container swaps the full page at once
                this.props.onDone();
                return;
            }
            this.draw(state);
            this.schedule();
        } catch (e) {
            console.error(e);
            if (e instanceof Error) {
                this.props.bus.getPublisher<ErrorEvent>().pub("error", e);
            }
        }
    }

    /**
     * Replaces what the page shows with a state. A state already shown is left as it is: a new row 1 of the text page
     * would lose its dark phase of the flash until the next display tick
     */
    private draw(state: StartupState): void {
        const sameStep = state.phase !== 'animation' || this.shown.phase !== 'animation' || state.step === this.shown.step;
        if (state.phase === this.shown.phase && sameStep) {
            return;
        }
        const root = this.rootRef.instance;
        root.innerHTML = "";
        this.shown = state;
        FSComponent.render(<div>{this.content(state)}</div>, root);
    }

    /**
     * The elements of a state. Every run of cells is a positioned element of its own with at most one font class, as the
     * screen contract demands (docs/architecture.md, UI 5)
     */
    private content(state: StartupState): VNode[] {
        switch (state.phase) {
            case 'animation':
                //Coherent GT has no flatMap
                return ([] as VNode[]).concat(...animationRows(state.step).map((runs, row) => {
                    let column = 0;
                    return runs.map(run => {
                        const at = column;
                        column += run.text.length;
                        //A bar is a blank in reverse video: the reverse font lights every dot of the cell, and the rows
                        //touch, so the bar covers dot rows 0 to 35 and nothing below (the trainer)
                        return run.reverse ?
                            <pre class="inverted" data-row={String(row)} data-column={String(at)}>{run.text}</pre> :
                            <pre data-row={String(row)} data-column={String(at)}>{run.text}</pre>;
                    });
                }));
            case 'logo':
                return [<pre data-row="0" data-column="0">{LOGO_ROWS.join('\n')}</pre>];
            case 'powerOn':
                return [
                    <pre data-row="0" data-column="0">{POWER_ON_ROWS[0]}</pre>,
                    <pre ref={this.flashingRowRef} data-row="1" data-column="0">{POWER_ON_ROWS[1]}</pre>,
                    <pre data-row="2" data-column="0">{`${POWER_ON_ROWS[2]}\n${POWER_ON_ROWS[3]}`}</pre>,
                ];
            default:
                return [];
        }
    }
}
