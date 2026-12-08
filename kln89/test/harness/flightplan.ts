import {Facility, ICAO} from '@microsoft/msfs-sdk';
import {KLNLegType} from '@klncore/data/flightplan/Flightplan';
import {PageProps} from '../../src/pages/Page';

/**
 * The storage of a plan as the unit saves it: the key of its slot and the V2 ICAO strings of its waypoints, joined,
 * without fly-over waypoints (their trailer is empty)
 * @param idx the plan, 0 for FPL 0
 * @param legs the plan's waypoints, in order
 */
export function savedFlightplan(idx: number, legs: Facility[]): Record<string, string> {
    return {[`KLN89.TEST.profile_1.fpl${idx}`]: legs.map(facility => ICAO.valueToStringV2(facility.icaoStruct)).join('')};
}

/**
 * Replaces the waypoints of a plan, as an edit on the FPL pages changes them: the plan publishes its change, and the
 * store writes its slot
 * @param props the props of a booted unit
 * @param idx the plan, 0 for FPL 0
 * @param legs the plan's waypoints, in order
 */
export function setFlightplan(props: PageProps, idx: number, legs: Facility[]): void {
    props.memory.flightplans[idx].loadLegs(legs.map(wpt => ({wpt, type: KLNLegType.USER})));
}

/**
 * A row of a plan's list as the page area shows it (cells 7 to 22): cell 7, the waypoint's number right-aligned in cells
 * 8 and 9, the colon, the ident in cells 11 to 15, two blanks and the value right-aligned in cells 18 to 22
 * @param cell7 the character of cell 7: a blank, the active arrow or a leg glyph
 */
export function fplRow(cell7: string, number: number, ident: string, value: string): string {
    return `${cell7}${String(number).padStart(2)}:${ident.padEnd(5)}  ${value.padStart(5)}`;
}

/** The row after a plan's last waypoint: its number and the underlined blank ident, no value */
export function blankEndRow(number: number): string {
    return fplRow(' ', number, '_____', '');
}
