import {FlightplanColumnValue} from "@klncore/data/flightplan/FlightplanColumn";
import {TimeStamp} from "@klncore/data/Time";
import {DEGREE, formatBearing3, formatEte, INVALID_ETE} from "../Format";
import {UnitFormat} from "../UnitFormat";

/** What the data column of a flight plan page shows: the distance, the ETE, the ETA (in the zone) or the DTK / OBS course */
export type FplColumnChoice = 'dis' | 'ete' | 'eta' | 'dtk';

/** The choices of FPL 0's column, in the order of the cyclic field (KLN 89 4-13) */
export const FPL0_COLUMN: readonly FplColumnChoice[] = ['dis', 'ete', 'eta', 'dtk'];
/** The choices of a numbered plan's column (4-4) */
export const NUMBERED_COLUMN: readonly FplColumnChoice[] = ['dis', 'dtk'];

const CELLS = 5;
const DASHES = ' ----';
const ETE_DASHES = INVALID_ETE;

/** The next choice, wrapping to the first */
export function nextChoice(choices: readonly FplColumnChoice[], current: FplColumnChoice): FplColumnChoice {
    const index = choices.indexOf(current);
    return choices[(index + 1) % choices.length];
}

/**
 * The column's label: `Dis`, `ETE`, the zone's code for the ETA, `Dtk`, or `OBS` where the column has the selected course
 * in place of the DTK, which is FPL 0's in OBS mode
 */
export function columnLabel(choice: FplColumnChoice, showsObsCourse: boolean, zoneCode: string): string {
    switch (choice) {
        case 'dis':
            return 'Dis';
        case 'ete':
            return 'ETE';
        case 'eta':
            return zoneCode;
        case 'dtk':
            return showsObsCourse ? 'OBS' : 'Dtk';
    }
}

export type CellKind = 'blank' | 'dashes' | 'value';

/**
 * What FPL 0's data cell of leg legIdx shows (the trainer, 2026-12-07, Q5 and Q7; design 7.8). A Direct To off the plan
 * (isDirectTo without an active leg) shows dashes in Leg mode and nothing in OBS mode; with nothing active everything
 * is dashed. Before the active leg nothing shows. In OBS mode nothing shows after it either, in every choice: only the
 * active leg's row has a value (the OBS course in the DTK column). From entryFrom on, the legs of a plan being entered
 * are dashed, as are the active and later legs while the navigation is flagged (the active leg only in OBS mode).
 */
export function fpl0CellKind(legIdx: number, activeIdx: number, isDirectTo: boolean, obsMode: boolean, flagged: boolean, entryFrom: number | null, choice: FplColumnChoice): CellKind {
    if (activeIdx === -1) {
        if (isDirectTo) {
            return obsMode ? 'blank' : 'dashes';
        }
        return 'dashes';
    }
    if (legIdx < activeIdx) {
        return 'blank';
    }
    //OBS mode: only the active leg has a value, in every choice (the trainer, 2026-12-08, follow-up; design 3b)
    if (obsMode && legIdx > activeIdx) {
        return 'blank';
    }
    if (entryFrom !== null && legIdx >= entryFrom) {
        return 'dashes';
    }
    if (flagged) {
        return 'dashes';
    }
    return 'value';
}

function dashes(choice: FplColumnChoice): string {
    return choice === 'ete' ? ETE_DASHES : DASHES;
}

/**
 * The five cells (18 to 22) of the data column. The DTK, or the OBS course in OBS mode, is the value's own `dtkMag`
 * (the core's column value takes it from the mode controller). A null value dashes as the kind `dashes` does.
 */
export function columnCells(choice: FplColumnChoice, kind: CellKind, value: FlightplanColumnValue | null, unitFormat: UnitFormat, zoneNow: TimeStamp): string {
    if (kind === 'blank') {
        return ' '.repeat(CELLS);
    }
    if (kind === 'dashes' || value === null) {
        return dashes(choice);
    }
    switch (choice) {
        case 'dis':
            return value.dis === null ? DASHES : String(Math.round(unitFormat.distance(value.dis))).padStart(CELLS, ' ');
        case 'ete': {
            return formatEte(value.ete).padStart(CELLS, ' ');
        }
        case 'eta': {
            if (value.ete === null || formatEte(value.ete) === ETE_DASHES) {
                return DASHES;
            }
            const eta = zoneNow.addSeconds(value.ete);
            return ' ' + String(eta.getHours()).padStart(2, '0') + String(eta.getMinutes()).padStart(2, '0');
        }
        case 'dtk':
            return value.dtkMag === null ? DASHES : `${formatBearing3(value.dtkMag)}${DEGREE}`.padStart(CELLS, ' ');
    }
}
