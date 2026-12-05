import {EVT_KEY} from "../HEvents";
import {CursorController} from "../pages/CursorController";

/** The start of a key event: `${EVT_KEY}:` and the key */
const KEY_PREFIX = `${EVT_KEY}:`;

/**
 * Gives a key typed in keyboard mode (`${EVT_KEY}:${key}`, KLN89BCore) to the field under the cursor of the page shown.
 * The KLN 90B's KeyboardService with one page area. Unlike the KLN 90B's, it adds no step of the cursor after a key the
 * field takes: the field moves the cursor itself, because the cells of a waypoint page's ident are cursor stops of their
 * own while an editor moves within itself (spec of session 4, sections 7 and 9). A key the field does not take changes
 * nothing.
 * @param evt the event
 * @param cursorController the cursor of the page shown
 * @returns true when the event is a key event, whether or not the field took the key; false for any other event
 */
export function routeKeyboardEvent(evt: string, cursorController: CursorController): boolean {
    if (!evt.startsWith(KEY_PREFIX)) {
        return false;
    }
    cursorController.keyboard(evt.substring(KEY_PREFIX.length));
    return true;
}
