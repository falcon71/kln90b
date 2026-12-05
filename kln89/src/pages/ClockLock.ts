import {PageProps} from "./Page";
import {DateEditor} from "../controls/editors/DateEditor";
import {TimeEditor} from "../controls/editors/TimeEditor";

/**
 * The lock of the date and the time on SET 2 and the Initialization page (3-60; spec of session 3, section 8): read-only
 * while the receiver has a fix, so that the cursor skips them. Called in each display tick, so the lock comes and goes
 * while the page shows. A field the cursor is on keeps it until the cursor leaves it: the lock never takes a field from
 * under the pilot, and an entry finished after the fix came is accepted, and replaced by the satellites' time at the next
 * calculation tick (a call; no source shows the case).
 */
export function lockWhileFix(props: PageProps, date: DateEditor, time: TimeEditor): void {
    const locked = props.gps.isValid();
    date.isReadonly = locked && !date.isFocused;
    time.isReadonly = locked && !time.isFocused;
}
