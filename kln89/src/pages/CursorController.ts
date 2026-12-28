import {NO_CHILDREN, UiElement, UIElementChildren} from "./Page";

/** What the knobs and keys of the front panel do to the element that has the cursor */
export interface CursorHandler {
    outerLeft(): boolean;

    outerRight(): boolean;

    innerLeft(): boolean;

    innerRight(): boolean;

    enter(): Promise<EnterResult>;

    clear(): boolean;

    keyboard(key: string): boolean; //Keyboard presses
}

/**
 * A field is an element, that can be focused by the cursorcontroller
 */
export interface Field extends CursorHandler, UiElement {

    readonly isFocused: boolean;
    readonly isEntered: boolean;

    readonly isReadonly: boolean;

    isEnterAccepted(): boolean;

    isClearAccepted(): boolean;

    setFocused(focused: boolean): void;

    /**
     * Closes an open entry or question of the field, the cursor staying on the field where it is (D->,
     * MainPage.directToPressed); a flight plan page's `Delete FPL?` takes the cursor off with it (FplHeader). A field
     * without it is closed by turning its cursor off and on (setFocused)
     */
    closeEntry?(): void;
}


export function isField(el: UiElement): el is Field {
    return "isReadonly" in el;
}

/** The cursor's index while it is on the leading field, in front of the page's own fields (setLeadingField) */
const LEADING = -1;

export enum EnterResult {
    Not_Handled, //The element did not handle the Enter Event
    Handled_Keep_Focus, //The element handled the event, but still keeps the focus
    Handled_Move_Focus, //The element handled the event and it's done. The cursor shall be moved to the next element
}

/**
 * This class handles the selection of indiviual fields. A copy of the KLN 90B's controller
 * (kln90b/docs/architecture.md, "CursorController"); its rules were checked on the KLN 89 trainer. Page numbers in its
 * comments are of the KLN 90B's Pilot's Guide, and the pages and controls they name are the KLN 90B's.
 */
export class CursorController implements CursorHandler {
    public cursorActive: boolean = false;
    public cursorField: number = 0;
    /**
     * Where the cursor starts each time it is turned on. The unit does not remember where it was, checked in the KLN 89
     * trainer (#355)
     */
    private startField: number = 0;
    private startFieldIsLast: boolean = false;
    private startFieldProvider: () => Field | null = () => null;
    /**
     * The field this controller focused last. It can turn read-only under the cursor (#217)
     */
    private focusedField: Field | null = null;
    /**
     * The field the cursor moves to when the field under it is gone, null for the field at the cursor's position. A
     * waypoint page's nearest layout names its first ident cell (KLN 89 spec of session 7a, section 8.5)
     */
    private vanishedFieldTarget: (gone: Field | null) => Field | null = () => null;
    /**
     * The field in front of the page's own fields: the frame's mode field (KLN 89 design of session 13, section 8.2),
     * null for none. It is no child of the page, and the cursor's index is LEADING while it is on it
     */
    private leadingField: Field | null = null;
    /** Whether the cursor starts on the leading field when it is turned on: OBS mode with the course a stop */
    private leadingIsStart: () => boolean = () => false;
    /** Whether the page lets the leading field be a stop now (NAV 4 not while its menu is open) */
    private leadingIsStop: () => boolean = () => true;


    /**
     *
     * @param children
     * @param onCursorActiveChangedListener Will be called each time the cursorActive state is changed
     * @param enterAlwaysMoves If true, ENT also moves the cursor on when the field did not handle it. Only the self-test
     * page does this, 3-6 and 3-7 of the KLN 90B's guide
     */
    constructor(private children: UIElementChildren<any>, private onCursorActiveChangedListener: (isActive: boolean) => void = () => {
    }, private readonly enterAlwaysMoves: boolean = false) {
        // @ts-ignore
        this.fields = children.getallFlat().filter(c => isField(c) && !(c as Field).isReadonly);
    }

    public getCurrentFocusedField(): Field | null {
        if (!this.cursorActive) {
            return null;
        }
        if (this.cursorField === LEADING) {
            return this.currentLeadingField();
        }
        const fields = this.getFields();
        if (fields[this.cursorField] !== this.focusedField) {
            //Fields can turn read-only while the cursor is on: the date and time at the first fix (3-53), the magnetic
            //variation inside the area (5-44) (#217; the KLN 90B's guide)
            const index = this.focusedField === null ? -1 : fields.indexOf(this.focusedField);
            if (index !== -1) {
                //A field before the cursor changed, the cursor stays on its field
                this.cursorField = index;
            } else {
                //The field under the cursor is gone, the cursor moves to the field at its position or the last one left.
                //Only a field that is still on the page loses the focus: a list replaces its items, and turning off a
                //replaced flight plan item aborts the insert it holds (FlightplanListItem.setFocused)
                const gone = this.focusedField;
                if (gone?.isReadonly) {
                    gone.setFocused(false);
                }
                this.focusedField = null;
                if (fields.length === 0) {
                    //Not setCursorActive(false), it asks for the focused field again
                    this.cursorActive = false;
                    this.onCursorActiveChangedListener(false);
                    return null;
                }
                const target = this.vanishedFieldTarget(gone);
                const targetIndex = target === null ? -1 : fields.indexOf(target);
                this.focusAt(targetIndex !== -1 ? targetIndex : Math.min(this.cursorField, fields.length - 1), fields);
            }
        }
        return fields[this.cursorField];
    }

    /**
     * The leading field under the cursor. One that turned read-only under it (the OBS course, once the unit reads it from
     * the indicator) keeps it: read-only, it is no stop to come to, but the cursor on it stays until a knob or CRSR takes it
     * away (the KLN 89 trainer, 2026-12-28; #661). A page that no longer lets it be a stop (leadingIsStop), or that got
     * another one that is none, moves the cursor by the vanished-field rule: to the page's target, else to the first own
     * field, and off on a page without one
     */
    private currentLeadingField(): Field | null {
        const kept = this.focusedField !== null && this.focusedField === this.leadingField && this.leadingIsStop();
        const leading = kept ? this.leadingField : this.leadingStop();
        if (leading !== null) {
            if (this.focusedField !== leading) {
                this.focusedField?.setFocused(false);
                this.focusAt(LEADING);
            }
            return leading;
        }
        const gone = this.focusedField;
        gone?.setFocused(false);
        this.focusedField = null;
        const fields = this.getFields();
        if (fields.length === 0) {
            //Not setCursorActive(false), it asks for the focused field again
            this.cursorActive = false;
            this.onCursorActiveChangedListener(false);
            return null;
        }
        const target = this.vanishedFieldTarget(gone);
        const targetIndex = target === null ? -1 : fields.indexOf(target);
        this.focusAt(targetIndex !== -1 ? targetIndex : 0, fields);
        return fields[this.cursorField];
    }

    /** The leading field while it is a stop to come to: set, not read-only, and the page lets it be one now; else null */
    private leadingStop(): Field | null {
        const leading = this.leadingField;
        return leading !== null && !leading.isReadonly && this.leadingIsStop() ? leading : null;
    }

    /** Puts the cursor on the own field of the index, or on the leading field for LEADING */
    private focusAt(index: number, fields: Field[] = this.getFields()): void {
        this.cursorField = index;
        this.focusedField = index === LEADING ? this.leadingField! : fields[index];
        this.focusedField.setFocused(true);
    }

    /**
     * Sets the field in front of the page's own fields, which MainPage hands to a page of the page area: the frame's
     * mode field (KLN 89 design of session 13, section 8.2). It is the first stop while it is not read-only; the outer
     * knob walks from it to the first own field and back, and stops at it. A cursor on it stays there when it turns
     * read-only, and does not come back once it has left it (#661). The start field, setDefaultCursorField,
     * setDefaultCursorFieldToLast, focusIndex and the start field provider count the page's own fields only. The cursor
     * starts on it when leadingIsStart says so (OBS mode with the course a stop, KLN 89 4-37) or when the page has no
     * own field. A cursor that is on stays where it is
     * @param field the leading field, null for none
     * @param leadingIsStart whether the cursor starts on it
     * @param leadingIsStop whether the page lets it be a stop now; while it does not, a cursor on it moves to an own field
     * @throws Error on the shared controller of the pages without a cursor, NO_CURSOR_CONTROLLER
     */
    public setLeadingField(field: Field | null, leadingIsStart: () => boolean = () => false,
                           leadingIsStop: () => boolean = () => true): void {
        if (this === NO_CURSOR_CONTROLLER) {
            throw new Error("The shared controller of the pages without a cursor takes no leading field");
        }
        if (field !== this.leadingField && this.cursorActive && this.cursorField === LEADING) {
            //The cursor leaves the old field; the next look at the cursor puts it on the new one or moves it on
            this.leadingField?.setFocused(false);
            this.focusedField = null;
        }
        this.leadingField = field;
        this.leadingIsStart = leadingIsStart;
        this.leadingIsStop = leadingIsStop;
    }

    /**
     * Whether the cursor is on the leading field, for the status column, which draws the mode field's look by it: the
     * field shows the cursor only under the page whose cursor is on it. A page that no longer lets the leading field be a
     * stop moves the cursor on here (getCurrentFocusedField)
     */
    public hasCursorOnLeadingField(): boolean {
        return this.cursorActive && this.cursorField === LEADING && this.getCurrentFocusedField() === this.leadingField;
    }

    /**
     * The readonly state of fields will automatically be updated, so this should only be called if the instance of
     * UIElementChildren changed. This is usually only the case for lists
     * @param children
     */
    public refreshChildren(children: UIElementChildren<any>): void {
        this.children = children;
        if (this.cursorActive && this.cursorField !== LEADING) {
            const fields = this.getFields();
            if (fields.length === 0) {
                this.setCursorActive(false);
            } else if (this.cursorField >= fields.length) {
                this.focusIndex(fields.length - 1);
            }
        }
    }

    /**
     * Sets the field the cursor starts on each time it is activated. A cursor that is already active stays where it is.
     * @param defaultField
     */
    public setDefaultCursorField(defaultField: number): void {
        this.startField = defaultField;
        this.startFieldIsLast = false;
    }

    /**
     * The cursor starts on the last field each time it is activated, however many fields the page has by then.
     * A cursor that is already active stays where it is.
     */
    public setDefaultCursorFieldToLast(): void {
        this.startFieldIsLast = true;
    }

    /**
     * Names the field the cursor starts on when it is activated, overriding the start field when it returns a field.
     * A scrolled list returns its top visible entry, checked in the KLN 89 trainer (2026-10-08, T23, #355)
     */
    public setStartFieldProvider(provider: () => Field | null): void {
        this.startFieldProvider = provider;
    }

    /**
     * Names the field the cursor moves to when the field under it disappears (turns read-only or leaves the page), in
     * place of the field at the cursor's position; a provider that returns null or a field that is no stop keeps that rule.
     * The provider is told the field that went
     */
    public setVanishedFieldTarget(provider: (gone: Field | null) => Field | null): void {
        this.vanishedFieldTarget = provider;
    }

    public toggleCursor(): boolean {
        if (!this.cursorActive && this.getFields().length === 0 && this.leadingStop() === null) {
            return false;
        }
        this.setCursorActive(!this.cursorActive);
        console.log("toggleCursor", this.cursorActive, this.getCurrentFocusedField());
        return true;
    }

    public setCursorActive(active: boolean) {
        if (active === this.cursorActive) {
            return;
        }
        const fields = this.getFields();
        const leading = this.leadingStop();
        if (active && fields.length === 0 && leading === null) {
            throw new Error("The cursor cannot be set, there are no fields");
        }
        if (active && leading !== null && (fields.length === 0 || this.leadingIsStart())) {
            //On the leading field: OBS mode with the course a stop (KLN 89 4-37, ORS 02), or no own field (the KLN 89
            //trainer, 2026-12-06 and 2026-12-08: FSS, CTR, OTH 1)
            this.cursorActive = active;
            this.focusAt(LEADING, fields);
        } else if (active) {
            this.cursorActive = active;
            //The cursor does not come back where it was, it starts on the start field every time (#355)
            const provided = this.startFieldProvider();
            const providedIndex = provided === null ? -1 : fields.indexOf(provided);
            let start = this.startFieldIsLast ? fields.length - 1 : this.startField;
            if (providedIndex !== -1) {
                start = providedIndex;
            }
            this.focusAt(Math.min(start, fields.length - 1), fields);
        } else {
            //The field the cursor is on, even if a field before it changed since. Not getCurrentFocusedField, which would
            //move the cursor (#217)
            if (this.focusedField !== null && (fields.includes(this.focusedField) || this.focusedField === this.leadingField)) {
                this.focusedField.setFocused(false);
            } else {
                fields[this.cursorField]?.setFocused(false);
                if (this.focusedField?.isReadonly) {
                    this.focusedField.setFocused(false);
                }
            }
            this.focusedField = null;
            this.cursorActive = active;
        }
        this.onCursorActiveChangedListener(active);
    }

    public outerRight(): boolean {
        const field = this.getCurrentFocusedField();
        if (field === null) {
            return false;
        }
        if (field.isEntered && field.outerRight()) {
            return true;
        }
        //An entered field that refuses the knob holds a question (DEL ?): the knob withdraws it and the cursor moves on.
        //Checked in the KLN 89 trainer, 2026-10-08 (#317)
        if (field.isEntered) {
            field.setFocused(false);
        }

        const fields = this.getFields();
        if (this.cursorField >= fields.length - 1) {
            if (!field.isFocused) {
                this.focusAt(this.cursorField, fields);
            }
            //4-3 of the KLN 90B's guide: The cursor stops at the last field, it does not wrap. Checked in the KLN 89 trainer (#218)
            return true;
        }

        field.setFocused(false);
        this.focusAt(this.cursorField + 1, fields);
        return true;
    }

    public outerLeft(): boolean {
        const field = this.getCurrentFocusedField();
        if (field === null) {
            return false;
        }
        if (field.isEntered && field.outerLeft()) {
            return true;
        }
        //An entered field that refuses the knob holds a question (DEL ?): the knob withdraws it and the cursor moves on.
        //Checked in the KLN 89 trainer, 2026-10-08 (#317)
        if (field.isEntered) {
            field.setFocused(false);
        }

        if (this.cursorField === 0 && this.leadingStop() !== null) {
            //In front of the first own field: the mode field (KLN 89 design of session 13, section 8.3)
            field.setFocused(false);
            this.focusAt(LEADING);
            return true;
        }
        if (this.cursorField <= 0) {
            if (!field.isFocused) {
                this.focusAt(this.cursorField);
            }
            //4-3 of the KLN 90B's guide: The cursor stops at the first field, it does not wrap. Checked in the KLN 89 trainer (#218)
            return true;
        }

        field.setFocused(false);
        this.focusAt(this.cursorField - 1);
        return true;
    }

    public focusIndex(index: number): void {
        if (!this.cursorActive) {
            throw new Error("Cursor is not active, cannot set index");
        }
        this.getCurrentFocusedField()?.setFocused(false);
        this.focusAt(index);
    }

    /**
     * Puts the cursor on the given field, when it is one of the cursor's fields
     */
    public focusField(field: Field): void {
        if (field === this.leadingStop()) {
            this.focusIndex(LEADING);
            return;
        }
        const index = this.getFields().indexOf(field);
        if (index !== -1) {
            this.focusIndex(index);
        }
    }

    public innerRight(): boolean {
        return this.getCurrentFocusedField()?.innerRight() ?? false;
    }

    public innerLeft(): boolean {
        return this.getCurrentFocusedField()?.innerLeft() ?? false;
    }

    public isEnterAccepted() {
        return this.getCurrentFocusedField()?.isEnterAccepted() ?? false;
    }

    public async enter(): Promise<EnterResult> {
        const field = this.getCurrentFocusedField();
        if (field === null) {
            return EnterResult.Not_Handled;
        }
        const result = await field.enter();

        if (result == EnterResult.Handled_Keep_Focus) {
            this.refocus();
        } else if (result === EnterResult.Handled_Move_Focus || this.enterAlwaysMoves) {
            //Enter moves to the next field, see https://www.youtube.com/shorts/9We5fcd2-VE
            //A field with nothing to accept leaves the cursor where it is, checked in the KLN 89 trainer (#354)
            //On the last field the cursor stays, the pilot turns it off with CRSR (5-17 steps 9 and 10, 3-47 of the KLN 90B's
            //guide) (#218)
            this.outerRight();
        }
        return result;
    }

    /**
     * Focuses the field at the cursor's index when the field there is not focused, after the field that kept the focus
     * was replaced
     */
    public refocus(): void {
        const focused = this.getCurrentFocusedField();
        if (this.cursorActive && focused && !focused.isFocused) {
            //Happens when enter was pressed to delete an item (e.g. OTH 3 page)
            //This item no longer exists, but we still want to focus the item on the current index
            this.focusAt(this.cursorField);
        }
    }

    public clear(): boolean {
        const field = this.getCurrentFocusedField();
        if (field === null) {
            return false;
        }
        if (field.isClearAccepted()) {
            return field.clear();
        }

        return false;
    }

    /**
     * True while the field under the cursor holds an open entry: an edit, a DEL question or a waypoint waiting for
     * approval. On the KLN 90B such a side takes CLR before the other side (#307)
     */
    public hasEnteredField(): boolean {
        return this.getCurrentFocusedField()?.isEntered ?? false;
    }

    private getFields(): Field[] {
        // @ts-ignore
        return this.children.getallFlat().filter(c => isField(c) && !(c as Field).isReadonly);
    }

    public keyboard(key: string): boolean {
        return this.getCurrentFocusedField()?.keyboard(key) ?? false;
    }
}

/**
 * No cursor is available for this page
 */
export const NO_CURSOR_CONTROLLER = new CursorController(NO_CHILDREN);