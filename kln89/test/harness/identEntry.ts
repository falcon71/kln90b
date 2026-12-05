import {FIRST_CELL_CHARS, LATER_CELL_CHARS} from '../../src/controls/IdentCells';
import {HeadlessUnit} from './boot';

/** The key of the SET 5 character in the storage of the test aircraft */
export const SET5_KEY = 'KLN89B.TEST.profile_1.defaultFirstCharacter';

/**
 * Types an ident into an untyped ident field (WaypointEditor) that has the cursor, closed or open: the first click
 * opens the entry at the SET 5 character, and each cell is then stepped clockwise to its character, the fill-in of
 * each click answering in the display tick after it. Leaves the cursor on the last character typed; ENT is the test's
 * @param unit the unit
 * @param ident the characters to type, at most five
 * @param row the field's row on the screen
 * @param column the field's first cell on the screen
 */
export async function typeIdent(unit: HeadlessUnit, ident: string, row: number, column: number): Promise<void> {
    unit.panel.inner(1);
    await unit.ticks();
    for (let cell = 0; cell < ident.length; cell++) {
        if (cell > 0) {
            unit.panel.outer(1);
        }
        const chars = cell === 0 ? FIRST_CELL_CHARS : LATER_CELL_CHARS;
        const shown = unit.screen.text()[row].charAt(column + cell);
        const steps = (chars.indexOf(ident.charAt(cell)) - chars.indexOf(shown) + chars.length) % chars.length;
        unit.panel.inner(steps);
        await unit.ticks();
    }
}
