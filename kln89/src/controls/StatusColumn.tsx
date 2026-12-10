import {EventBus, FSComponent, NodeReference, Subscription, VNode} from "@microsoft/msfs-sdk";
import {PageProps, UiElement, UIElementChildren} from "../pages/Page";
import {TextDisplay} from "./displays/TextDisplay";
import {FourLinePage} from "../pages/FourLinePage";
import {isTextCharacter, pageId, STATUS_COLUMNS} from "../Screen";
import {TickController} from "@klncore/TickController";
import {MessageHandler} from "@klncore/data/MessageHandler";
import {isWptLightOn} from "@klncore/data/navdata/WaypointAlert";
import {Field} from "../pages/CursorController";
import {ACTIVE_ARROW, DEGREE, DIRECT_TO, formatSpeed} from "../data/Format";
import {ModeField} from "./ModeField";
import {KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {approachSuffix} from "../data/navdata/ApproachTexts";

/** One or two lines of at most six cells; the status column centers them */
export type ScratchpadMessage = readonly [string] | readonly [string, string];

export interface ScratchpadEvents {
    scratchpadMessage: ScratchpadMessage;
}

/** The display ticks a scratchpad message shows: 5 s (3-11) */
export const SCRATCHPAD_TICKS = 20;

/** The message prompt: off, flashing, or steady (3-10) */
export type MessagePrompt = 'off' | 'flashing' | 'steady';

/**
 * The message prompt of the handler's messages (3-10, 3-17; design of session 8b, section 7.2): flashing while one is
 * unread, steady while there are only read ones, off with none. A message whose condition no longer holds counts as
 * gone, though the handler drops it only at its next calculation tick, so that the prompt goes off in the display tick
 * that leaves the message page with every one-time message read (the KLN 89 trainer, 2026-12-06: the M gone at once)
 */
export function messagePrompt(handler: MessageHandler): MessagePrompt {
    let any = false;
    for (const message of handler.getMessages()) {
        if (message.isConditionValid()) {
            if (!message.seen) {
                return 'flashing';
            }
            any = true;
        }
    }
    return any ? 'steady' : 'off';
}

/**
 * The special glyphs a scratchpad message may hold beside plain text: the degree sign and the two cells of the Direct To
 * symbol, for `D>CRS` over the course and its degree sign (KLN 89 4-39, figure 4-123; C-1)
 */
const SCRATCHPAD_GLYPHS: readonly string[] = [DEGREE, DIRECT_TO, ACTIVE_ARROW];

/**
 * Publishes a scratchpad message, which shows from the next display tick on (spec of session 1, section 7)
 * @throws Error on a line longer than six cells or with a character the font lacks
 */
export function showScratchpad(bus: EventBus, message: ScratchpadMessage): void {
    for (const line of message) {
        if (line.length > STATUS_COLUMNS) {
            throw new Error(`The scratchpad line "${line}" is longer than six cells`);
        }
        const missing = Array.from(line).find(ch => !isTextCharacter(ch) && !SCRATCHPAD_GLYPHS.includes(ch));
        if (missing !== undefined) {
            throw new Error(`The scratchpad line "${line}" has "${missing}", which has no glyph as text`);
        }
    }
    //Not cached: a status column built later, after a power cycle, must not show an old message
    bus.getPublisher<ScratchpadEvents>().pub('scratchpadMessage', message, false, false);
}

type StatusColumnChildTypes = {
    pageId: TextDisplay;
    mode: ModeField;
}

/** The distance to the active waypoint, invalid: nothing active, or no fix (a call of the design of session 8a, section 10) */
const INVALID_DISTANCE = '--.-';
/** The ident of the active waypoint, invalid: nothing active */
const INVALID_IDENT = '------';
/** The cells of the groundspeed's digits in row 1 */
const GROUNDSPEED_CELLS = 4;
/** The largest number the four cells of the distance and the groundspeed hold */
const MAX_FOUR_CELLS = 9999;
/** The large digit 0 of the distance (docs/font.md, large-0 to large-9); the others follow it */
const LARGE_ZERO = 0xFF10;
/** The ENT prompt, a glyph of two cells (docs/font.md) */
const ENT_PROMPT = '\uE010\uE011';
/** The message prompt, a glyph of two cells in reverse video (docs/font.md) */
const MESSAGE_PROMPT = '\uE014\uE015';
/** The two cells of the prompts without a prompt */
const NO_PROMPT = '  ';
/** Row 3 while the cursor is on, in place of the page id */
const CURSOR_ON = '*CRSR*';
/**
 * Row 3 in keyboard mode, in place of `*CRSR*` (spec of session 4, section 9). It flashes, dark on the dark tick, as the
 * KLN 90B's `KYBD` does, although `*CRSR*` is steady: keyboard mode takes every input of the sim's keyboard away, so the
 * indicator must draw the pilot's eye (the maintainer, 2026-12-09)
 */
const KEYBOARD_ON = '*KYBD*';

/** The digits of a text as the large digits of the distance; the point and the blanks stay */
function largeDigits(text: string): string {
    return text.replace(/[0-9]/g, digit => String.fromCharCode(LARGE_ZERO + Number(digit)));
}

/** A line centered in the six cells, the odd blank on the right (the trainer: "  No  ", " Nrst ") */
function center(line: string): string {
    return line.padStart(line.length + Math.floor((STATUS_COLUMNS - line.length) / 2), ' ').padEnd(STATUS_COLUMNS, ' ');
}

/**
 * The status column left of the divider, six cells by four rows (3-8 to 3-10): the distance and the ident of the
 * active waypoint, or the groundspeed in place of the ident, the prompts and the mode, and the page id of the page in
 * the page area. A scratchpad message takes rows 2
 * and 3 for a while; what it replaces is hidden and not covered (KLN89B.scss).
 *
 * A page may lend a field to row 3 (FourLinePage.statusRowField; NAV 4, design of session 12, section 8.6). The column
 * renders the field into a slot of its own in row 3, inside its one placed element, and hides its own row 3 while the
 * field shows: the field then stands where the page id stands, needs no placed element of its own (which could not
 * stand inside the column's), and goes under the scratchpad with the rest of rows 2 and 3. The page lists the field
 * among its children, so the page's cursor stops at it and the page's display tick ticks it, which gives it the
 * cursor's looks of its kind (FieldLook.ts); the column only renders it, again when the field changes.
 */
export class StatusColumn implements UiElement {

    readonly children: UIElementChildren<StatusColumnChildTypes>;
    /** Whether the column shows; MainPage hides it under a full-screen page */
    public isVisible = true;
    private readonly containerRef: NodeReference<HTMLPreElement> = FSComponent.createRef<HTMLPreElement>();
    private readonly distanceRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    /** Row 1: the active ident or the groundspeed */
    private readonly identRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    private readonly promptRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    /** Rows 2 and 3 without a scratchpad message: the prompts, the mode and the page id */
    private readonly rowsRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    /** Row 3 of the column's own: the page id, *CRSR* or *KYBD*, or the page's own row */
    private readonly ownRow3Ref: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    /** Row 3 when the page lends a field: the field, rendered by the column */
    private readonly fieldRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();
    /** The field rendered into fieldRef, null for none */
    private renderedField: Field | null = null;
    private readonly scratchpadRef: NodeReference<HTMLSpanElement> = FSComponent.createRef<HTMLSpanElement>();

    /** The message the next tick shows, and the ticks it still shows for */
    private scratchpad: ScratchpadMessage | null = null;
    private scratchpadTicks = 0;
    private readonly subscriptions: Subscription[];

    /**
     * @param props the bus that brings the scratchpad messages, the message handler for the message prompt, the
     *              navigation state in the memory, the receiver for the groundspeed, and the units of SET 8
     * @param shownPage the page in the page area, whose id the column shows
     * @param keyboardActive whether keyboard mode is on (PageContainer)
     */
    constructor(private readonly props: PageProps, private readonly shownPage: () => FourLinePage,
                private readonly keyboardActive: () => boolean) {
        this.children = new UIElementChildren<StatusColumnChildTypes>({
            pageId: new TextDisplay(''),
            mode: new ModeField(props, () => shownPage().cursorController.hasCursorOnLeadingField()),
        });
        this.children.get('pageId').text = this.row3();
        const subscriber = props.bus.getSubscriber<ScratchpadEvents>();
        this.subscriptions = [
            subscriber.on('scratchpadMessage').handle(message => {
                this.scratchpad = message;
                this.scratchpadTicks = SCRATCHPAD_TICKS;
            }),
        ];
    }

    render(): VNode {
        return (
            <pre ref={this.containerRef} class={this.isVisible ? '' : 'd-none'} data-row="0" data-column="0">
                <span ref={this.distanceRef}>{this.distance()}</span>
                {'\n'}
                <span ref={this.identRef}>{this.row1()}</span>
                {'\n'}
                <span ref={this.rowsRef}>
                    <span ref={this.promptRef} class={this.prompt(false).inverted ? 'inverted' : ''}>{this.prompt(false).text}</span>
                    {' '}{this.modeField.render()}{'\n'}
                    <span ref={this.ownRow3Ref}>{this.children.get('pageId').render()}</span>
                    {this.renderField()}
                </span>
                <span ref={this.scratchpadRef} class="inverted d-none"></span>
            </pre>
        );
    }

    /**
     * The mode field of the frame in status row 2, cells 3 to 5 (3-8, 4-35; design of session 13, section 8), which
     * MainPage hands to every page of the page area as a cursor stop. Rendered inside the column's placed element and
     * ticked as a child of the column, so that it shows under every page; its look follows the cursor of the page shown
     */
    public get modeField(): ModeField {
        return this.children.get('mode');
    }

    tick(blink: boolean): void {
        if (!TickController.checkRef(this.containerRef, this.distanceRef, this.identRef, this.promptRef, this.rowsRef, this.scratchpadRef)) {
            return;
        }
        this.containerRef.instance.classList.toggle('d-none', !this.isVisible);
        const distance = this.distance();
        if (this.distanceRef.instance.textContent !== distance) {
            this.distanceRef.instance.textContent = distance;
        }
        this.tickRow1(blink);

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
        this.tickLamps(blink);
        const row3 = this.row3();
        this.children.get('pageId').text = row3;
        this.tickField();
        this.ownRow3Ref.instance.classList.toggle('blink', row3 === KEYBOARD_ON && blink);
    }

    /**
     * The slot of the page's row 3 field, with the field the page lends now rendered into it, hidden without one. At the
     * first render only; the display tick renders a new field into the slot
     */
    private renderField(): VNode {
        const field = this.shownPage().statusRowField();
        this.renderedField = field;
        return <span ref={this.fieldRef} class={field === null ? 'd-none' : ''}>{field === null ? null : field.render()}</span>;
    }

    /** Renders the field the page lends when it is another than the one shown, and shows it in place of the own row 3 */
    private tickField(): void {
        if (!TickController.checkRef(this.ownRow3Ref, this.fieldRef)) {
            return;
        }
        const field = this.shownPage().statusRowField();
        if (field !== this.renderedField) {
            this.fieldRef.instance.innerHTML = '';
            const node = field === null ? null : field.render();
            if (node !== null) {
                FSComponent.render(node, this.fieldRef.instance);
            }
            this.renderedField = field;
        }
        this.fieldRef.instance.classList.toggle('d-none', field === null);
        this.ownRow3Ref.instance.classList.toggle('d-none', field !== null);
    }

    /**
     * Row 1: the ident, which flashes during the waypoint alert (the KLN 89 trainer, 2026-12-06: on the pages
     * other than NAV 1), dark on the dark tick by its class; or the groundspeed, which does not flash: the page area
     * then shows the active waypoint and its own sign of the alert
     */
    private tickRow1(blink: boolean): void {
        const row = this.identRef.instance;
        const text = this.row1();
        if (row.textContent !== text) {
            row.textContent = text;
        }
        const nav = this.props.memory.nav;
        const flashes = nav.waypointAlert && !this.shownPage().showsActiveWaypoint() && nav.activeWaypoint.getActiveWpt() !== null;
        row.classList.toggle('blink', flashes && blink);
    }

    /**
     * Row 0: the distance to the active waypoint in the large digits and the unit of SET 8 in cells 4 and 5 (the KLN 89
     * trainer, 2026-12-06): a whole number in cells 1 to 3 from 100 on, below that the tenths after the point in cell 2,
     * cell 0 blank below 10. The threshold of 100 is in the unit shown (a call: the trainer showed miles). Dashed with
     * nothing active and without a fix, where the engine has no distance. A whole number stops at 9999, four cells
     */
    private distance(): string {
        const unitFormat = this.props.unitFormat;
        const nm = this.props.memory.nav.distToActive;
        if (nm === null) {
            return INVALID_DISTANCE + unitFormat.distanceUnit();
        }
        const value = unitFormat.distance(nm);
        const text = Math.round(value * 10) / 10 >= 100
            ? String(Math.min(Math.round(value), MAX_FOUR_CELLS))
            : value.toFixed(1);
        return largeDigits(text.padStart(4, ' ')) + unitFormat.distanceUnit();
    }

    /**
     * Row 1: the groundspeed right-aligned with its unit in cells 4 and 5 while the page shows the active waypoint's
     * ident (FourLinePage.showsActiveWaypoint), also with nothing active; else the active ident from cell 0, or dashes
     * (the KLN 89 trainer, 2026-12-06). An approach waypoint's ident carries its suffix right after it, in the six cells
     * (`UGf`, `RW23m`; 5-8; the trainer, 2026-12-10; design of session 18, section 8.3), and flashes with it. Only while
     * the active leg is in FPL 0: a Direct To kept off the plan after its approach was deleted or replaced (core #67)
     * shows the bare ident, as ACT row 0 does (a call of session 18's final review; no trainer reading)
     */
    private row1(): string {
        if (this.shownPage().showsActiveWaypoint()) {
            const gps = this.props.gps;
            const unitFormat = this.props.unitFormat;
            return formatSpeed(gps.isValid() ? unitFormat.speed(gps.groundspeed) : null, GROUNDSPEED_CELLS) + unitFormat.speedUnit();
        }
        const activeWaypoint = this.props.memory.nav.activeWaypoint;
        const active = activeWaypoint.getActiveLeg();
        if (active === null) {
            return INVALID_IDENT;
        }
        const suffix = active.type === KLNLegType.APP && activeWaypoint.getActiveFplIdx() !== -1 ? approachSuffix(active.fixType) : '';
        return (active.wpt.icaoStruct.ident + suffix).padEnd(STATUS_COLUMNS, ' ');
    }

    /**
     * The MSG and WPT lamps, written here because the flash phase is the display tick's. The column is ticked under every
     * full-screen page too (it is only hidden), so the lamps keep their rules there. MSG follows the message prompt, lit in
     * the phases the prompt is lit, and is steady during the self test (3-66); WPT is the core's rule (IM appendix B); the alert lamp lights in the self test too
     */
    private tickLamps(blink: boolean): void {
        const nav = this.props.memory.nav;
        const prompt = messagePrompt(this.props.messageHandler);
        const msgOn = nav.isSelfTestActive || prompt === 'steady' || (prompt === 'flashing' && !blink);
        this.props.outputs.setMessageLight(msgOn);
        this.props.outputs.setWptAlertLight(isWptLightOn(nav, blink));
        //The alert annunciator is part of the self test's lamp test, when the unit has altitude alerting (IM 2-66, 2-68);
        //the tones' pattern lights it otherwise (NavOutputs)
        this.props.outputs.setAltitudeAlertSelfTest(nav.isSelfTestActive && this.props.planeSettings.output.altitudeAlertEnabled);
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
     * session 1, section 7). When both are due, the message prompt wins (the KLN 89 trainer, 2026-12-06, on the Direct
     * To page with a default). Both flash on the one clock of the cursor (section 6).
     */
    private prompt(blink: boolean): { text: string, inverted: boolean, dark: boolean } {
        const message = messagePrompt(this.props.messageHandler);
        if (message !== 'off') {
            return {text: MESSAGE_PROMPT, inverted: true, dark: message === 'flashing' && blink};
        } else if (this.shownPage().isEnterAccepted()) {
            return {text: ENT_PROMPT, inverted: false, dark: blink};
        }
        return {text: NO_PROMPT, inverted: false, dark: false};
    }

    /**
     * The page's own row, *KYBD* in keyboard mode, *CRSR* while the cursor is on, or the page id. Keyboard mode shows also
     * over a page that continues an entry with its own cursor off (the approval of a waypoint)
     */
    private row3(): string {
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
        return page.pageType === null ? ' '.repeat(STATUS_COLUMNS) : pageId(page.pageType, page.pageNumber, page.hasMoreScreens());
    }

    /** Ends the subscriptions; MainPage calls it when it is destroyed */
    public destroy(): void {
        this.subscriptions.forEach(sub => sub.destroy());
    }
}
