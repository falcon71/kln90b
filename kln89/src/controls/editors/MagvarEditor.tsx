import {digits, Editor} from "./Editor";
import {DEGREE} from "../../data/Format";
import {KLN89BMagvar} from "../../data/navdata/KLN89BMagvar";

/** The closed field in Auto */
const AUTO = 'Auto';
/** The values of the last part, east first: the first click gives `E` (the KLN 89 trainer, 2026-12-08) */
const SIDES = ['E', 'W'];
const WEST = 1;

/**
 * The magnetic variation of SET 2, four cells: `Auto`, or the manual value ` 0\u00B0E`, `12\u00B0W` (KLN 89 4-47, ORS 02;
 * design of session 13, section 10.3; the KLN 89 trainer, 2026-12-08, report-session-13-obs.md, section 8). The `>`
 * before it is the page's text, no part of the field, and the cursor does not underline it.
 * - Closed, the degrees right-aligned to the second cell and blank padded, the degree sign, E or W. The value is read
 *   each display tick.
 * - **CLR on the closed field toggles Auto and manual,** at once (4-47 step 3); manual shows the last manual value, 0 E at
 *   first (KLN89BMagvar keeps it while Auto is on). CLR during an entry drops the entry, as on the unit's other editors.
 * - **The entry** (4-47 steps 4 and 5): the parts are the tens, the ones and E/W, `>0_\u00B0_` after the first inner
 *   click (the trainer), each digit 0 to 9 wrapping and E/W from `E`, by the rules of Editor; the first click
 *   counter-clockwise gives 9, as on every digit editor of the unit (the trainer turned it clockwise only). ENT takes the
 *   value, 0 to 99 east or west, and switches to manual (00 W is 0 E); nothing applies before ENT (the trainer: the
 *   course stood through the entry). The cursor stays on the field after ENT, the last field of SET 2 (#218).
 * - Keyboard mode: a digit types into the digit under the cursor and moves on, `E` or `W` sets the side, by Editor's rule.
 */
export class MagvarEditor extends Editor<number> {

    constructor(private readonly magvar: KLN89BMagvar) {
        super([{values: digits(9)}, {values: digits(9)}, DEGREE, {values: SIDES}], eastDeg => magvar.setManualMagvar(eastDeg));
    }

    protected closedText(): string {
        if (!this.magvar.isManual()) {
            return AUTO;
        }
        //In manual mode the current variation is the pilot's value (KLN89BMagvar)
        const eastDeg = Math.round(this.magvar.getCurrentMagvar());
        return `${String(Math.abs(eastDeg)).padStart(2, ' ')}${DEGREE}${eastDeg < 0 ? SIDES[WEST] : SIDES[0]}`;
    }

    protected partsToValue([tens, ones, side]: number[]): number {
        const deg = tens * 10 + ones;
        //0 - 0 is 0, not -0
        return side === WEST ? 0 - deg : deg;
    }

    /** During an entry CLR drops it; on the closed field it toggles Auto and manual */
    override clear(): boolean {
        if (this.isEntered) {
            return super.clear();
        }
        this.magvar.setManual(!this.magvar.isManual());
        return true;
    }

    override isClearAccepted(): boolean {
        return true;
    }
}
