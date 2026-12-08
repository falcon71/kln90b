import {CyclicField} from "./selects/CyclicField";
import {PageProps} from "../pages/Page";
import {formatCourse3, formatEte, formatSpeed} from "../data/Format";
import {XTK_LEFT, XTK_RIGHT} from "../Screen";

/** The cells of the value right of the marker `>` */
const VALUE_CELLS = 5;
/** The cells of the groundspeed's digits, before the unit's two */
const GROUNDSPEED_CELLS = 3;
/** The cells of the cross-track distance, before its arrow */
const XTK_CELLS = 4;
/** The largest cross-track distance the four cells show; a larger one is clamped (a call of the design, 8.6) */
const MAX_XTK = 99.9;
/** The cross-track distance without a value: dashes in its four cells and no arrow (a call of the design, 8.6) */
const INVALID_XTK = '--.- ';
/** The narrow `DTK` of two cells before the desired track (docs/font.md, label-dtk) */
const LABEL_DTK = '\uE016\uE017';

/**
 * The cross-track distance of NAV 4's status row 3, five cells: the value in four, the point in a cell of its own, and
 * the arrow that points the way to steer (the KLN 89 trainer, 2026-12-08, report-session-12-nav4.md, F5): below 1 two
 * decimals (`0.15`), from 1 one decimal right-aligned (` 1.5`), from 10 `14.4`; clamped at 99.9 (a call). The aircraft
 * right of the course (a positive cross track, as NAV 1's `Fly L`) shows the left arrow; left of it, and on it, the
 * right arrow (the trainer showed `0.00` with the right arrow). The thresholds are taken on the rounded value
 * @param xtk the engine's cross track in the unit of SET 8, positive right of the course, or null
 */
export function formatXtk(xtk: number | null): string {
    if (xtk === null || !Number.isFinite(xtk)) {
        return INVALID_XTK;
    }
    const arrow = xtk > 0 ? XTK_LEFT : XTK_RIGHT;
    const distance = Math.min(Math.abs(xtk), MAX_XTK);
    const text = Math.round(distance * 100) / 100 < 1 ? distance.toFixed(2) : distance.toFixed(1);
    return text.padStart(XTK_CELLS, ' ') + arrow;
}

/**
 * NAV 4's field in row 3 of the status column (KLN 89 3-41; the KLN 89 trainer, 2026-12-08, report-session-12-nav4.md,
 * section 5 and F5; design of session 12, section 8.6): the marker `>` in cell 0 and one of four values in cells 1 to 5,
 * which CLR cycles; the inner knob and ENT do nothing. The choice is the setting `nav4Row3`, kept over a power cycle.
 * A cyclic field, whose look and underline over the value (cells 1 to 5) are the trainer's.
 *
 * 1. the groundspeed, as row 1 of the column shows it on NAV 1, in the unit of SET 8 (`  0kt`);
 * 2. the ETE, NAV 1's, right-aligned (`  :58`, ` 0:01`, ` 2:12`), dashed where NAV 1 dashes it (`--:--`);
 * 3. the cross-track distance and its arrow (formatXtk), in the unit of SET 8 as NAV 1's `Fly` (a call: the field shows
 *    no unit);
 * 4. the desired track: the narrow `DTK` and three digits, magnetic, no degree sign (`086`), NAV 1's DTK. The guide's
 *    note that it shows the OBS course in OBS mode comes with session 13.
 *
 * The status column renders it (FourLinePage.statusRowField); the page lists it among its children.
 */
export class Nav4Row3Field extends CyclicField {

    constructor(props: PageProps) {
        const setting = props.userSettings.getSetting('nav4Row3');
        //A stored choice outside the four, from another version, shows the groundspeed (a call)
        const stored = setting.get();
        super([() => groundspeed(props), () => ete(props), () => xtk(props), () => dtk(props)],
            stored >= 0 && stored <= 3 ? stored : 0, index => setting.set(index as 0 | 1 | 2 | 3));
    }
}

/** The groundspeed as row 1 of the status column shows it on NAV 1, three digits and the unit */
function groundspeed(props: PageProps): string {
    const gps = props.gps;
    const unitFormat = props.unitFormat;
    return formatSpeed(gps.isValid() ? unitFormat.speed(gps.groundspeed) : null, GROUNDSPEED_CELLS) + unitFormat.speedUnit();
}

/** NAV 1's ETE, right-aligned */
function ete(props: PageProps): string {
    return formatEte(props.memory.nav.eteToActive).padStart(VALUE_CELLS, ' ');
}

/** The engine's cross track, in the unit of SET 8 */
function xtk(props: PageProps): string {
    const nm = props.memory.nav.xtkToActive;
    return formatXtk(nm === null ? null : Math.sign(nm) * props.unitFormat.distance(Math.abs(nm)));
}

/** NAV 1's DTK: magnetic, none with nothing active */
function dtk(props: PageProps): string {
    const active = props.memory.nav.activeWaypoint.getActiveWpt();
    return LABEL_DTK + formatCourse3(active === null ? null : props.modeController.getDtkOrObsMagnetic());
}
