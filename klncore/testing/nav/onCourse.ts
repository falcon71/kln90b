import {NavState} from '../../src/data/NavState';

/**
 * Puts the unit on course (#614), as an aircraft is that flew the leg for more than ten calculations before the test begins: the state
 * is on, and the lead of the turn is decided again in the next calculation. Without it a unit that has just started, or stands still,
 * has no lead: the state is gained in the first calculation within 1 NM of the leg, and the lead follows up to ten calculations later
 */
export function establishOnCourse(nav: NavState): void {
    nav.onCourse = true;
    nav.activeWaypoint.turnPlan = null;
}
