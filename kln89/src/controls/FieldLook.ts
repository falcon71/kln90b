/** The classes of KLN89B.scss that draw the cursor on a field's text */
const UNDERLINED = 'underlined';
const UNDERLINE_ONLY = 'underline-only';
const DARK = 'blink';

/**
 * What a field with the cursor shows on the dark tick of the flash. The kind of field chooses it, not its page (spec of
 * session 2, section 5, from the KLN 89 trainer): a prompt (Button) goes dark as a whole, every other field keeps its
 * underline lit, on a page of the page area as on a full-screen page.
 */
export enum CursorLook {
    /** The characters go dark and the underline stays lit: a data field (the trainer's Initialization page and SET 2) */
    UnderlineStaysLit,
    /** The whole field goes dark, the underline too: a prompt (the trainer's start-up pages) */
    AllDark,
}

/**
 * Draws the cursor on the element that holds a field's text, by its classes only, so that the text never changes
 * (spec of session 1, section 6, from the KLN 89 trainer). A field without the cursor has none of the classes. A field
 * with the cursor is underlined, and on the dark tick of the flash it shows what its look says.
 * @param element the element that holds the field's text, without the marker of a cyclic field
 * @param focused whether the field has the cursor
 * @param blink whether this is the dark tick of the flash
 * @param look the look of the kind of field
 */
export function showFieldLook(element: HTMLElement, focused: boolean, blink: boolean, look: CursorLook): void {
    const dark = focused && blink;
    const underlineStays = look === CursorLook.UnderlineStaysLit;
    //One font class at a time: the screen reader refuses two, and the stylesheet would pick one by its own order
    element.classList.toggle(UNDERLINED, focused && !(dark && underlineStays));
    element.classList.toggle(UNDERLINE_ONLY, dark && underlineStays);
    element.classList.toggle(DARK, dark && !underlineStays);
}
