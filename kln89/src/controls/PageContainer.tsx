import {
    ComponentProps,
    DisplayComponent,
    DisplayComponentFactory,
    EventBus,
    FSComponent,
    NodeReference,
    Publisher,
    VNode,
} from "@microsoft/msfs-sdk";
import {DisplayTickable, TickController} from "@klncore/TickController";
import {Page} from "../pages/Page";
import {ErrorPage} from "./ErrorPage";
import {PanelXmlErrorPage} from "./PanelXmlErrorPage";
import {CELL_HEIGHT_PX, CELL_WIDTH_PX, SCREEN_LEFT_PX, SCREEN_TOP_PX, STATUS_COLUMNS} from "../Screen";

/** What the hidden input of keyboard mode publishes; KLN89BCore turns it into the unit's events */
export interface KeyboardEvents {
    /** The key code of a key pressed in keyboard mode */
    keyboardKey: number;
    /** A left click on cells 0 to 5 of row 3, where `*CRSR*` stands, while keyboard mode is off */
    keyboardClick: boolean;
}

/** The row of the status column where `*CRSR*` and `*KYBD*` stand */
const CURSOR_ROW = 3;
/** The time from Escape to the end of keyboard mode, in ms: without it the sim shows its pause menu (the KLN 90B) */
const ESCAPE_DELAY_MS = 100;

export interface PageContainerProps extends ComponentProps {
    bus: EventBus;
    /**
     * Whether keyboard mode can start: the page shows `*CRSR*` and has the cursor on (PageManager,
     * MainPage.canStartKeyboard)
     */
    keyboardStartable: () => boolean;
    /**
     * Whether keyboard mode that is on stays on: as keyboardStartable, or the page continues an entry
     * (MainPage.isKeyboardAvailable)
     */
    keyboardAvailable: () => boolean;
}

/**
 * What stays while the pages change, in the order it lies over each other (the classes KLN89B.scss styles): the lit
 * layer of the panel's size, which makes everything in it glow and cast a halo, with the display in it, into which the
 * current page is rendered; the unlit cells, a dark pattern over the dot matrix; the hidden input of keyboard mode; and
 * the two error pages over them all. Nothing here has a backdrop: the sim takes every pixel as emitted light, so the
 * display draws only what is lit (KLN89B.scss). The error pages are beside the display, not in it: they are plain HTML
 * and no part of the dot matrix, so the screen reader of the tests, which reads the display, never sees them.
 *
 * Keyboard mode is the KLN 90B's (its PageContainer), with one mode for the one page area (spec of session 4, section
 * 9): an invisible input lies over the whole panel. A left click on `*CRSR*` asks KLN89BCore to switch the mode on, as
 * the H event EVT_KEYBOARD does; the core turns the cursor on first and then calls toggleKeyboard, which focuses the
 * input. While the input has the focus its keys are published on the bus, and the core turns them into the unit's
 * events. The mode ends at any blur of the input, which every way out goes through: the H event again, Escape, a right
 * click, the page losing the cursor or not showing `*KYBD*` (NAV 4, #636; checked at every display tick, so also a CRSR
 * press, a page that turns its cursor off and a page change), and a new full page (a power-off or a power-on). A left
 * click while the mode is on does nothing, as on the KLN 90B: the sim turns repeated Enter keys into left clicks.
 */
export class PageContainer extends DisplayComponent<PageContainerProps> implements DisplayTickable {

    private readonly containerRef: NodeReference<HTMLDivElement> = FSComponent.createRef<HTMLDivElement>();
    private readonly keyboardRef: NodeReference<HTMLInputElement> = FSComponent.createRef<HTMLInputElement>();
    private readonly keyboardPublisher: Publisher<KeyboardEvents>;
    /** The id of the input for Coherent; fixed, the unit has one. Not random: the tests seed Math.random for the receiver */
    private readonly keyboardId = 'INPT-KLN89B-KEYBOARD';
    private keyboardInitialized = false;
    private keyboardActive = false;
    private currentPage: DisplayComponent<any> & Page | undefined;

    constructor(props: PageContainerProps) {
        super(props);
        this.keyboardPublisher = props.bus.getPublisher<KeyboardEvents>();
    }

    render(): VNode {
        return (
            <div class="kln89b">
                <div class="glow">
                    <div ref={this.containerRef} class="screen"></div>
                </div>
                {/*Text in each of the four fonts, which nothing shows: Coherent GT loads a font file only once text uses
                it, and until then a page's text stands in a fallback font for a moment and shifts (the maintainer in the
                sim, 2026-12-09). Outside the display, so the screen reader never reads it*/}
                <div class="font-preload">
                    <span>A</span><span class="inverted">A</span><span class="underlined">A</span><span class="underline-only">A</span>
                </div>
                <div class="cells"></div>
                <input class="keyboard" ref={this.keyboardRef}></input>
                <PanelXmlErrorPage bus={this.props.bus}></PanelXmlErrorPage>
                <ErrorPage bus={this.props.bus}></ErrorPage>
            </div>
        );
    }

    /** Whether keyboard mode is on: the status column then shows `*KYBD*` */
    public get isKeyboardActive(): boolean {
        return this.keyboardActive;
    }

    tick(blink: boolean): void {
        if (!this.keyboardInitialized && TickController.checkRef(this.keyboardRef)) {
            this.setupKeyboard();
        }
        if (this.keyboardActive && !this.props.keyboardAvailable()) {
            //The cursor went off: CRSR, a page that turns it off itself, a page change; or NAV 4 shows (#636)
            this.resetKeyboard();
        }
        this.getCurrentPage().tick(blink);
        this.getCurrentPage().children.walk(el => el.tick(blink));
    }

    /**
     * Swaps the full page at once, the one exception to the rule that the DOM changes only in a display tick: a
     * power-off stops the ticks, so no later tick could draw the dark screen. Keyboard mode ends: the new page is a
     * power-off, a power-on or a start-up
     */
    public setCurrentPage<T extends ComponentProps>(type: DisplayComponentFactory<T>, props: T): void {
        this.resetKeyboard();
        this.currentPage?.destroy();

        const page = FSComponent.buildComponent(type, props);
        this.currentPage = page?.instance as unknown as DisplayComponent<any> & Page;

        this.containerRef.instance.innerHTML = "";
        FSComponent.render(this.currentPage.render()!, this.containerRef.instance);
    }

    onInteractionEvent(evt: string): void {
        this.getCurrentPage().onInteractionEvent(evt);
    }

    public getCurrentPage(): DisplayComponent<any> & Page {
        return this.currentPage!;
    }

    /**
     * The H event EVT_KEYBOARD, and the click on `*CRSR*`, after the core has turned the cursor on: ends keyboard mode
     * when it is on, and otherwise starts it where it is available
     */
    public toggleKeyboard(): void {
        if (this.keyboardActive) {
            this.resetKeyboard();
        } else if (this.props.keyboardStartable()) {
            this.enterKeyboard();
        }
    }

    /** Ends keyboard mode; the blur of the input does the rest. Nothing when it is off */
    public resetKeyboard(): void {
        if (!this.keyboardActive) {
            return;
        }
        this.keyboardActive = false;
        this.keyboardRef.getOrDefault()?.blur();
    }

    private enterKeyboard(): void {
        const input = this.keyboardRef.instance;
        input.value = "";
        this.keyboardActive = true;
        input.focus(); //A click focuses the input itself, the H event does not (#83 of the KLN 90B)
        Coherent.trigger('FOCUS_INPUT_FIELD', this.keyboardId, '', '', '', false);
        Coherent.on('mousePressOutsideView', () => this.resetKeyboard());
    }

    /**
     * The handlers of the hidden input, the KLN 90B's. Enter and Escape come as keypress in the sim, not as keydown, so
     * keydown leaves them to keypress; a browser that sends both does not get them twice
     */
    private setupKeyboard(): void {
        this.keyboardInitialized = true;
        const input = this.keyboardRef.instance;
        const ENTER = KeyCode.KEY_ENTER;
        const ESCAPE = KeyCode.KEY_ESCAPE;

        input.onkeydown = event => {
            if (!this.keyboardActive) {
                return;
            }
            event.preventDefault();
            if (event.keyCode !== ENTER && event.keyCode !== ESCAPE) {
                this.keyboardPublisher.pub("keyboardKey", event.keyCode, false, false);
            }
        };
        // noinspection JSDeprecatedSymbols
        input.onkeypress = event => {
            if (!this.keyboardActive) {
                return;
            }
            if (event.keyCode === ENTER) {
                event.preventDefault();
                input.value = "";
                this.keyboardPublisher.pub("keyboardKey", ENTER, false, false);
            } else if (event.keyCode === ESCAPE) {
                event.preventDefault();
                //The sim shows its pause menu when the mode ends at once
                setTimeout(() => {
                    this.resetKeyboard();
                    input.value = "";
                }, ESCAPE_DELAY_MS);
            }
        };
        input.onblur = () => {
            this.keyboardActive = false;
            Coherent.trigger('UNFOCUS_INPUT_FIELD', '');
            Coherent.off('mousePressOutsideView');
        };
        input.onmousedown = event => {
            if (event.button === 0) {
                //A left click while the mode is on does nothing: repeated Enter keys come as left clicks (the KLN 90B)
                if (!this.keyboardActive && PageContainer.isOnCursorCells(event.screenX, event.screenY)) {
                    this.keyboardPublisher.pub("keyboardClick", true, false, false);
                }
            } else if (event.button === 2) {
                this.resetKeyboard();
            }
        };
    }

    /** Whether a point of the panel lies on cells 0 to 5 of row 3, where `*CRSR*` stands */
    private static isOnCursorCells(x: number, y: number): boolean {
        const top = SCREEN_TOP_PX + CURSOR_ROW * CELL_HEIGHT_PX;
        return x >= SCREEN_LEFT_PX && x < SCREEN_LEFT_PX + STATUS_COLUMNS * CELL_WIDTH_PX && y >= top && y < top + CELL_HEIGHT_PX;
    }
}
