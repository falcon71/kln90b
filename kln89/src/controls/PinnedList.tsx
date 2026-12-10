import {FSComponent, NodeReference, VNode} from '@microsoft/msfs-sdk';
import {TickController} from "@klncore/TickController";
import {EnterResult, Field} from "../pages/CursorController";
import {NO_CHILDREN} from "../pages/Page";
import {CursorLook, showFieldLook} from "./FieldLook";
import {PAGE_COLUMNS} from "../Screen";

/** What a PinnedList shows and does: its cells and its stops */
export interface PinnedListOptions<T> {
    /**
     * The entries; the list reads them anew in every tick and at every knob step. A new array is a new list: the cursor
     * and the scroll start over
     */
    items: () => readonly T[];
    /** The rows of the page area the list has, the last one pinned to the last entry */
    rows: number;
    /** The rows shown while the list has no entry, one text of 16 cells per row; blank rows by default */
    emptyRows?: () => readonly string[];
    /** The cells of a row in front of its entry, by the entry's index and the row (0 for the list's first row) */
    lead: (index: number, row: number) => string;
    /** The cells of the entry, which the cursor underlines; every entry has the same number of cells */
    text: (item: T) => string;
    /** The cells of an entry, the width of `text` */
    textCells: number;
    /** Whether the outer knob counter-clockwise on the first entry goes on to the field before the list; else it stays */
    passesBefore: boolean;
    /** Whether the outer knob clockwise on the last entry goes on to the field after the list; else it stays */
    passesAfter: boolean;
    /** Where the cursor comes onto the list: its first entry, or its last, when it comes from the field after it */
    entersAt: 'first' | 'last';
    /** ENT on an entry; none: the list takes no ENT */
    enter?: (item: T) => void | Promise<void>;
    /** The look of the cursor on an entry */
    look: CursorLook;
}

/**
 * A list of entries on the rows of a page area whose last entry stands pinned on the list's last row, the others
 * scrolling on the rows above it (the KLN 89 trainer, 2026-12-10, report of session 18, section 5: APT 8's approaches,
 * the IAF list and the preview of an approach). With no more entries than rows they stand one per row.
 *
 * - **One field with a stop per entry.** The outer knob moves the cursor entry by entry and the rows scroll under it,
 *   so that the cursor's entry shows; on the last entry the rows above show the entries right before it. At the ends the
 *   knob stays or goes on to the next field (`passesBefore`, `passesAfter`). The inner knob does nothing.
 * - **Each row is three elements:** the lead, the entry's cells, which the cursor underlines, and the rest of the row.
 *   A row of the empty text is drawn over the same three.
 * - The list holds the knobs while it has the cursor (isEntered), so that the cursor controller asks it before it moves
 *   to another field. A D-> keeps its stop (closeEntry).
 */
export class PinnedList<T> implements Field {
    readonly children = NO_CHILDREN;
    public isFocused = false;
    public readonly isEntered = true;
    /** The index of the entry under the cursor */
    private cursor = 0;
    /** The index of the entry on the list's first row while the list scrolls */
    private top = 0;
    /** The entries the cursor and the scroll belong to */
    private shown: readonly T[] | null = null;
    private readonly leadRefs: NodeReference<HTMLSpanElement>[] = [];
    private readonly textRefs: NodeReference<HTMLSpanElement>[] = [];
    private readonly tailRefs: NodeReference<HTMLSpanElement>[] = [];

    constructor(private readonly options: PinnedListOptions<T>) {
        for (let row = 0; row < options.rows; row++) {
            this.leadRefs.push(FSComponent.createRef<HTMLSpanElement>());
            this.textRefs.push(FSComponent.createRef<HTMLSpanElement>());
            this.tailRefs.push(FSComponent.createRef<HTMLSpanElement>());
        }
    }

    /** No stop without an entry */
    public get isReadonly(): boolean {
        return this.items().length === 0;
    }

    /** The entries, with the cursor and the scroll started over when they changed */
    private items(): readonly T[] {
        const items = this.options.items();
        if (items !== this.shown) {
            this.shown = items;
            this.cursor = 0;
            this.top = 0;
        }
        return items;
    }

    /** The entry under the cursor, null without an entry */
    public cursorItem(): T | null {
        const items = this.items();
        return items.length === 0 ? null : items[this.cursor];
    }

    /** Puts the list's cursor on the entry, the rows scrolled to show it; nothing for an entry the list has not */
    public focusItem(item: T): void {
        const index = this.items().indexOf(item);
        if (index !== -1) {
            this.moveTo(index);
        }
    }

    /** The rows, each ending in a line break but the last */
    public render(): VNode {
        return (<span>
            {this.leadRefs.map((leadRef, row) => {
                const [lead, text, tail] = this.rowCells(row);
                return (<span>
                    <span ref={leadRef}>{lead}</span>
                    <span ref={this.textRefs[row]} class={this.isUnderlined(row) ? 'underlined' : ''}>{text}</span>
                    <span ref={this.tailRefs[row]}>{tail}</span>
                    {row < this.options.rows - 1 ? '\n' : ''}
                </span>);
            })}
        </span>);
    }

    /** The cells of the entry the row shows, or of the empty text: the lead, the entry's cells and the rest */
    private rowCells(row: number): [string, string, string] {
        const items = this.items();
        const index = this.indexOfRow(row, items.length);
        if (index === null) {
            const text = items.length === 0 ? (this.options.emptyRows?.()[row] ?? '') : '';
            const full = text.padEnd(PAGE_COLUMNS, ' ');
            const lead = this.options.lead(0, row).length;
            return [full.substring(0, lead), full.substring(lead, lead + this.options.textCells), full.substring(lead + this.options.textCells)];
        }
        const lead = this.options.lead(index, row);
        const text = this.options.text(items[index]);
        return [lead, text, ' '.repeat(PAGE_COLUMNS - lead.length - text.length)];
    }

    /** The entry a row shows, null for none: the last row the last entry, the rows above from `top` */
    private indexOfRow(row: number, count: number): number | null {
        const rows = this.options.rows;
        if (count <= rows) {
            return row < count ? row : null;
        }
        return row === rows - 1 ? count - 1 : this.top + row;
    }

    private isUnderlined(row: number): boolean {
        return this.isFocused && this.indexOfRow(row, this.items().length) === this.cursor;
    }

    public tick(blink: boolean): void {
        if (!TickController.checkRef(...this.leadRefs, ...this.textRefs, ...this.tailRefs)) {
            return;
        }
        for (let row = 0; row < this.options.rows; row++) {
            const cells = this.rowCells(row);
            [this.leadRefs[row], this.textRefs[row], this.tailRefs[row]].forEach((ref, i) => {
                if (ref.instance.textContent !== cells[i]) {
                    ref.instance.textContent = cells[i];
                }
            });
            showFieldLook(this.textRefs[row].instance, this.isUnderlined(row), blink, this.options.look);
        }
    }

    /** The cursor comes onto the list at its first or its last entry; it leaving the list scrolls it back to the start */
    public setFocused(focused: boolean): void {
        if (focused && !this.isFocused) {
            const items = this.items();
            this.moveTo(this.options.entersAt === 'last' ? Math.max(0, items.length - 1) : 0);
        } else if (!focused) {
            this.top = 0;
        }
        this.isFocused = focused;
    }

    /** Moves the cursor to the entry and scrolls the rows above the pinned one to show it, or the entries before the last */
    private moveTo(index: number): void {
        const count = this.items().length;
        const scrolling = this.options.rows - 1;
        this.cursor = index;
        if (count <= this.options.rows) {
            this.top = 0;
        } else if (index === count - 1) {
            this.top = count - this.options.rows;
        } else if (index < this.top) {
            this.top = index;
        } else if (index > this.top + scrolling - 1) {
            this.top = index - scrolling + 1;
        }
    }

    public outerLeft(): boolean {
        if (this.cursor > 0) {
            this.moveTo(this.cursor - 1);
            return true;
        }
        return !this.options.passesBefore;
    }

    public outerRight(): boolean {
        if (this.cursor < this.items().length - 1) {
            this.moveTo(this.cursor + 1);
            return true;
        }
        return !this.options.passesAfter;
    }

    public innerLeft(): boolean {
        return true;
    }

    public innerRight(): boolean {
        return true;
    }

    /** A D-> leaves the cursor where it is: the list holds no entry to close */
    public closeEntry(): void {
    }

    public isEnterAccepted(): boolean {
        return this.options.enter !== undefined && this.cursorItem() !== null;
    }

    public async enter(): Promise<EnterResult> {
        const item = this.cursorItem();
        if (this.options.enter === undefined || item === null) {
            return EnterResult.Not_Handled;
        }
        await this.options.enter(item);
        return EnterResult.Handled_Keep_Focus;
    }

    public clear(): boolean {
        return false;
    }

    public isClearAccepted(): boolean {
        return false;
    }

    public keyboard(key: string): boolean {
        return false;
    }
}
