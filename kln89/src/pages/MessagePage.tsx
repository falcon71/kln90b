import {FSComponent, NodeReference, VNode} from "@microsoft/msfs-sdk";
import {NO_CHILDREN, PageProps} from "./Page";
import {FullScreenPage} from "./FullScreenPage";
import {CursorController, NO_CURSOR_CONTROLLER} from "./CursorController";
import {Message} from "@klncore/data/MessageHandler";
import {COLUMNS, ROWS} from "../Screen";

/** The text with no message, in row 1 from cell 5 (the KLN 89 trainer, 2026-12-04 and 2026-12-06) */
const NO_MESSAGE_ROWS = ['', `${' '.repeat(5)}No Message`, '', ''].map(row => row.padEnd(COLUMNS, ' '));

/**
 * The pages of the message page: newest first, as many whole messages as fit in the four rows, a message never split
 * (3-17, 3-18; design of session 8b, section 7.3). A message's rows are its lines. A message of more rows than a page
 * has stands alone on its page (none of the unit's messages has more than four lines)
 * @param messages the messages oldest first, as the handler lists them
 */
export function packMessages(messages: readonly Message[]): Message[][] {
    const pages: Message[][] = [];
    let page: Message[] = [];
    let rows = 0;
    for (let i = messages.length - 1; i >= 0; i--) {
        const message = messages[i];
        if (page.length > 0 && rows + message.message.length > ROWS) {
            pages.push(page);
            page = [];
            rows = 0;
        }
        page.push(message);
        rows += message.message.length;
    }
    if (page.length > 0) {
        pages.push(page);
    }
    return pages;
}

/**
 * The four rows of 23 cells of a page of messages: each message's first line after `*` in cell 0, its further lines
 * from cell 1, blank rows after (the KLN 89 trainer, 2026-12-06, for one message of one line; the rest is the design's,
 * section 7.3)
 */
export function messageRows(page: readonly Message[]): string[] {
    const rows: string[] = [];
    for (const message of page) {
        message.message.forEach((line, index) => rows.push((index === 0 ? '*' : ' ') + line));
    }
    while (rows.length < ROWS) {
        rows.push('');
    }
    return rows.slice(0, ROWS).map(row => row.padEnd(COLUMNS, ' '));
}

/**
 * The message page (3-17, 3-18; design of session 8b, section 7.3), a full-screen page on MainPage's overlay stack,
 * pushed by MSG (MainPage.messagePressed). It lists the messages of the moment it was pushed, newest first, one page of
 * them at a time; MSG shows the next page (showNext), and MainPage pops it after the last. With no message it shows
 * `No Message`.
 *
 * The messages of a page count as read in the display tick that first shows the page, as the KLN 90B's markSeen; a
 * message that has left the handler since the page was pushed is not marked, or it would come back read.
 *
 * MainPage keeps the page bar of the page beneath while the page lists messages (keepsPageBar), and dispatches the
 * page's keys itself (MainPage.onMessagePageEvent): the page has no field.
 */
export class MessagePage extends FullScreenPage {
    readonly children = NO_CHILDREN;
    readonly cursorController: CursorController = NO_CURSOR_CONTROLLER;
    private readonly ref: NodeReference<HTMLPreElement> = FSComponent.createRef<HTMLPreElement>();
    private readonly pages: Message[][];
    private currentPage = 0;
    /** The pages shown so far: the next display tick marks the messages of a page not shown before */
    private shownPages = 0;

    constructor(props: PageProps) {
        super(props);
        this.pages = packMessages(props.messageHandler.getMessages());
    }

    render(): VNode {
        return <pre ref={this.ref}>{this.rows().join('\n')}</pre>;
    }

    /**
     * MSG on the page: shows the next page of messages from the next display tick
     * @returns false after the last page, where MSG closes the page
     */
    public showNext(): boolean {
        if (this.currentPage + 1 >= this.pages.length) {
            return false;
        }
        this.currentPage++;
        this.requiresRedraw = true;
        return true;
    }

    /** Whether MainPage keeps the page bar of the page beneath: while the page lists messages, not with `No Message` */
    public override keepsPageBar(): boolean {
        return this.pages.length > 0;
    }

    override tick(blink: boolean): void {
        if (this.shownPages <= this.currentPage && this.currentPage < this.pages.length) {
            const active = this.props.messageHandler.getMessages();
            for (const message of this.pages[this.currentPage]) {
                if (active.includes(message)) {
                    message.seen = true;
                }
            }
            this.shownPages = this.currentPage + 1;
        }
        super.tick(blink);
    }

    protected override redraw(): void {
        const text = this.rows().join('\n');
        if (this.ref.instance.textContent !== text) {
            this.ref.instance.textContent = text;
        }
    }

    private rows(): string[] {
        return this.pages.length === 0 ? NO_MESSAGE_ROWS : messageRows(this.pages[this.currentPage]);
    }
}
