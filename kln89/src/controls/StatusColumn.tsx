import {EventBus, FSComponent, NodeReference, Subscription, VNode} from "@microsoft/msfs-sdk";
import {UiElement, UIElementChildren} from "../pages/Page";
import {TextDisplay} from "./displays/TextDisplay";
import {FourLinePage} from "../pages/FourLinePage";
import {isTextCharacter, pageId, STATUS_COLUMNS} from "../Screen";
import {TickController} from "@klncore/TickController";
import {UnitFormat} from "../data/UnitFormat";

/** One or two lines of at most six cells; the status column centers them */
export type ScratchpadMessage = readonly [string] | readonly [string, string];

export interface ScratchpadEvents {
    scratchpadMessage: ScratchpadMessage;
}

/** The display ticks a scratchpad message shows: 5 s (3-11) */
export const SCRATCHPAD_TICKS = 20;

/**
 * The message prompt: off, flashing while a message is unread, steady while messages are kept (3-11). A state, kept in
 * the bus cache: the status column takes the last one published, also one published before the main page exists.
 * Whoever publishes the prompt (the message handler of roadmap session 8) publishes "off" at a power-off, or the prompt
 * shows again after the next power-on.
 */
export interface MessagePromptEvents {
    messagePrompt: 'off' | 'flashing' | 'steady';
}

/**
 * Publishes a scratchpad message, which shows from the next display tick on (spec of session 1, section 7)
 * @throws Error on a line longer than six cells or with a character the font lacks
 */
export function showScratchpad(bus: EventBus, message: ScratchpadMessage): void {
    for (const line of message) {
        if (line.length > STATUS_COLUMNS) {
            throw new Error(`The scratchpad line "${line}" is longer than six cells`);
        }
        const missing = Array.from(line).find(ch => !isTextCharacter(ch));
        if (missing !== undefined) {
            throw new Error(`The scratchpad line "${line}" has "${missing}", which has no glyph as text`);
        }
    }
    //Not cached: a status column built later, after a power cycle, must not show an old message
    bus.getPublisher<ScratchpadEvents>().pub('scratchpadMessage', message, false, false);
}

type StatusColumnChildTypes = {
    pageId: TextDisplay;
}

/** The distance to the active waypoint, invalid: there is no active waypoint before session 8; its unit follows SET 8 */
const INVALID_DISTANCE = '--.-';
/** The ident of the active waypoint, invalid */
const INVALID_IDENT = '------';
/** The ENT prompt, a glyph of two cells (docs/font.md) */
const ENT_PROMPT = '\uE010\uE011';
/** The message prompt, a glyph of two cells in reverse video (docs/font.md) */
const MESSAGE_PROMPT = '\uE014\uE015';
/** The two cells of the prompts without a prompt */
const NO_PROMPT = '  ';
/** The navigation mode after the two cells of the prompts, fixed until session 13 (3-8) */
const MODE = ' Leg';
/** Row 4 while the cursor is on, in place of the page id */
const CURSOR_ON = '*CRSR*';
/**
 * Row 4 in keyboard mode, in place of `*CRSR*` (spec of session 4, section 9). Steady as `*CRSR*` is; the KLN 90B's
 * `KYBD` flashes, but its `CRSR` does not flash either, and the KLN 89's `*CRSR*` is steady, so nothing asks for a flash
 */
const KEYBOARD_ON = '*KYBD*';

/** A line centered in the six cells, the odd blank on the right (the trainer: "  No  ", " Nrst ") */
function center(line: string): string {
    return line.padStart(line.length + Math.floor((STATUS_COLUMNS - line.length) / 2), ' ').padEnd(STATUS_COLUMNS, ' ');
}

/**
 * The status column left of the divider, six cells by four rows (3-8): the distance and the ident of the active
 * waypoint, the prompts and the mode, and the page id of the page in the page area. A scratchpad message takes rows 3
 * and 4 for a while; what it replaces is hidden and not covered (KLN89B.scss).
 */
export class StatusColumn implements UiElement {

    readonly children = new UIElementChildren<StatusColumnChildTypes>({
        pageId: new TextDisplay(''),
    });
    /** Whether the column shows; MainPage hides it under a full-screen page */
    public isVisible = true;
    private readonly containerRef: NodeReference<HTMLPreElement> = FSComponent.createRef<HTMLPreElement>();
    private readonly distanceRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly promptRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    /** Rows 3 and 4 without a scratchpad message: the prompts, the mode and the page id */
    private readonly rowsRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly scratchpadRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    private messagePrompt: MessagePromptEvents['messagePrompt'] = 'off';
    /** The message the next tick shows, and the ticks it still shows for */
    private scratchpad: ScratchpadMessage | null = null;
    private scratchpadTicks = 0;
    private readonly subscriptions: Subscription[];

    /**
     * @param bus the bus that brings the scratchpad messages and the message prompt
     * @param shownPage the page in the page area, whose id the column shows
     * @param unitFormat gives the unit of the distance (SET 8)
     * @param keyboardActive whether keyboard mode is on (PageContainer)
     */
    constructor(bus: EventBus, private readonly shownPage: () => FourLinePage, private readonly unitFormat: UnitFormat,
                private readonly keyboardActive: () => boolean) {
        this.children.get('pageId').text = this.row4();
        const subscriber = bus.getSubscriber<ScratchpadEvents & MessagePromptEvents>();
        this.subscriptions = [
            subscriber.on('scratchpadMessage').handle(message => {
                this.scratchpad = message;
                this.scratchpadTicks = SCRATCHPAD_TICKS;
            }),
            //A state: the column takes the last one published, also when it is built later
            subscriber.on('messagePrompt').handle(prompt => this.messagePrompt = prompt),
        ];
    }

    render(): VNode {
        return (
            <pre ref={this.containerRef} class={this.isVisible ? '' : 'd-none'} data-row="0" data-column="0">
                <span ref={this.distanceRef}>{INVALID_DISTANCE + this.unitFormat.distanceUnit()}</span>
                {`\n${INVALID_IDENT}\n`}
                <span ref={this.rowsRef}>
                    <span ref={this.promptRef} class={this.prompt(false).inverted ? 'inverted' : ''}>{this.prompt(false).text}</span>
                    {`${MODE}\n`}
                    {this.children.get('pageId').render()}
                </span>
                <span ref={this.scratchpadRef} class="inverted d-none"></span>
            </pre>
        );
    }

    tick(blink: boolean): void {
        if (!TickController.checkRef(this.containerRef, this.distanceRef, this.promptRef, this.rowsRef, this.scratchpadRef)) {
            return;
        }
        this.containerRef.instance.classList.toggle('d-none', !this.isVisible);
        const distance = INVALID_DISTANCE + this.unitFormat.distanceUnit();
        if (this.distanceRef.instance.textContent !== distance) {
            this.distanceRef.instance.textContent = distance;
        }

        //The scratchpad shows from the first tick after its event for SCRATCHPAD_TICKS ticks; a new message starts over
        const showScratchpad = this.scratchpadTicks > 0;
        if (showScratchpad) {
            const message = this.scratchpad!;
            const text = (message.length === 1 ? ['', message[0]] : message).map(center).join('\n');
            if (this.scratchpadRef.instance.textContent !== text) {
                this.scratchpadRef.instance.textContent = text;
            }
            this.scratchpadTicks--;
        }
        this.scratchpadRef.instance.classList.toggle('d-none', !showScratchpad);
        this.rowsRef.instance.classList.toggle('d-none', showScratchpad);

        this.tickPrompt(blink);
        this.children.get('pageId').text = this.row4();
    }

    private tickPrompt(blink: boolean): void {
        const prompt = this.promptRef.instance;
        const look = this.prompt(blink);
        if (prompt.textContent !== look.text) {
            prompt.textContent = look.text;
        }
        prompt.classList.toggle('inverted', look.inverted);
        prompt.classList.toggle('blink', look.dark);
    }

    /**
     * The message prompt, in reverse video, or the ENT prompt while the field under the cursor takes ENT (spec of
     * session 1, section 7). When both are due, the message prompt wins: an assumption until session 8 checks it in the
     * trainer. Both flash on the one clock of the cursor (section 6).
     */
    private prompt(blink: boolean): { text: string, inverted: boolean, dark: boolean } {
        if (this.messagePrompt !== 'off') {
            return {text: MESSAGE_PROMPT, inverted: true, dark: this.messagePrompt === 'flashing' && blink};
        } else if (this.shownPage().isEnterAccepted()) {
            return {text: ENT_PROMPT, inverted: false, dark: blink};
        }
        return {text: NO_PROMPT, inverted: false, dark: false};
    }

    /**
     * The page's own row, *KYBD* in keyboard mode, *CRSR* while the cursor is on, or the page id. Keyboard mode shows also
     * over a page that continues an entry with its own cursor off (the approval of a waypoint)
     */
    private row4(): string {
        const page = this.shownPage();
        const own = page.statusRow();
        if (own !== null) {
            return own;
        }
        if (this.keyboardActive() && (page.isCursorActive() || page.continuesEntry())) {
            return KEYBOARD_ON;
        }
        if (page.isCursorActive()) {
            return CURSOR_ON;
        }
        return page.pageType === null ? ' '.repeat(STATUS_COLUMNS) : pageId(page.pageType, page.pageNumber, page.numPages > 1);
    }

    /** Ends the subscriptions; MainPage calls it when it is destroyed */
    public destroy(): void {
        this.subscriptions.forEach(sub => sub.destroy());
    }
}
