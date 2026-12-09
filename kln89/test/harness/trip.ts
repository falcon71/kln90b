import {Facility} from '@microsoft/msfs-sdk';
import {PageProps} from '../../src/pages/Page';
import {HeadlessUnit} from './boot';
import {flashLooks, poweredUnit} from './pages';
import {testDatabase} from './navdata';
import {addUserWaypoint} from './userWaypoints';
import {destination, fromTo, Position, SIM_EARTH_NM} from './geo';
import {showPage} from './waypointPages';
import {typeIdent} from './identEntry';

// The trip of CAL 1 and CAL 2 (4-21 to 4-25) with the KLN 89 trainer's pair of 2026-12-09
// (docs/kln89-trainer-data/2026-12-09/report-session-15-cal.md, sections 1 to 3 and 10)

/** The key prefix of the test aircraft's settings */
export const KEY = 'KLN89.TEST.profile_1.';

/** OBK, the trainer's VOR Northbrook, at its position (the report's idents) */
export const OBK_AT: Position = {lat: 42 + 13.43 / 60, lon: -(87 + 57.10 / 60)};
/**
 * GRB placed 140.259 NM from OBK on the sim's earth at the trainer's true course of 355.7, so that the page's numbers are
 * the trainer's (140 NM, `6:41` at 21 kt, Fuel Req `6672` at FF 999)
 */
export const GRB_AT: Position = destination(OBK_AT, 355.7, 140.259);

/** The sim's great circle distance in NM, written in the harness (geo.ts) */
export function simNm(a: Position, b: Position): number {
    return fromTo(a, b, SIM_EARTH_NM).nm;
}

/** The variation east the trip tests set by hand on SET 2's value: the trainer's area is about 5 W */
export const TRIP_VARIATION_EAST = -5;

export interface TripUnit {
    unit: HeadlessUnit;
    props: PageProps;
    obk: Facility;
    grb: Facility;
}

/**
 * A powered unit over the test database with the user waypoints OBK and GRB, the manual variation of 5 W, at the CAL
 * page of the number given
 */
export async function tripUnit(page: 1 | 2, storage: Record<string, unknown> = {}): Promise<TripUnit> {
    const {unit, props} = await poweredUnit({facilities: testDatabase(), storage});
    const obk = addUserWaypoint(props, 'OBK', OBK_AT.lat, OBK_AT.lon);
    const grb = addUserWaypoint(props, 'GRB', GRB_AT.lat, GRB_AT.lon);
    props.magvar.setManualMagvar(TRIP_VARIATION_EAST);
    await showPage(unit, 'CAL', page);
    await unit.ticks();
    return {unit, props, obk, grb};
}

/** The page area's rows */
export function page(unit: HeadlessUnit): string[] {
    return unit.screen.text().map(row => row.substring(7));
}

/** The cells the cursor underlines on the lit tick, in the screen's cells: `r<row> <first>-<last>` */
export async function cursorCells(unit: HeadlessUnit): Promise<string[]> {
    const lit = (await flashLooks(unit)).lit;
    const runs: string[] = [];
    lit.forEach((row, index) => {
        for (const match of row.matchAll(/U+/g)) {
            runs.push(`r${index} ${match.index}-${match.index! + match[0].length - 1}`);
        }
    });
    return runs;
}

/**
 * Types an ident into the trip field under the cursor (cells 16 to 20 of the row), ENT, and approves the waypoint on
 * its page with the second ENT
 */
export async function enterIdent(unit: HeadlessUnit, ident: string, row: number): Promise<void> {
    await typeIdent(unit, ident, row, 16);
    unit.panel.ent();
    await unit.ticks();
    unit.panel.ent();
    await unit.ticks();
}

/** A distance right aligned in four cells, to the nearest whole unit */
export function whole4(value: number): string {
    return String(Math.round(value)).padStart(4, ' ');
}

/** An ESA right aligned in five cells; in meters by ALT 1's rule, up to the next 10 m */
export function esa5(feet: number, meters = false): string {
    return String(meters ? Math.ceil(feet * 0.3048 / 10) * 10 : feet).padStart(5, ' ');
}
