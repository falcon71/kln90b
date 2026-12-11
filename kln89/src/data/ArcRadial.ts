import {GeoPoint, MagVar, UnitType} from "@microsoft/msfs-sdk";
import {ArcData} from "@klncore/data/flightplan/ArcData";
import {padInt} from "@klncore/data/NumberFormat";
import {roundBearing} from "@klncore/data/navdata/Bearing";
import {PageProps} from "../pages/Page";

/** The distance from the arc within which its entry, the active waypoint, shows `ARC` (KLN 89 5-25) */
const ENTRY_NM = 30;
/** The radial without a fix or on the VOR itself (a call; NAV 4 hides it while its map draws nothing) */
const NO_RADIAL = '---';

/** A scratch point, set anew by every call that uses it: the aircraft or the VOR */
const SCRATCH_POINT = new GeoPoint(0, 0);

/**
 * The DME arc whose radial NAV 4 shows as `ARC` and for which its status row 3 is forced to the DTK (KLN 89 5-25, 5-26;
 * the KLN 89 trainer, 2026-12-11, report-session-19b.md, A4, A5 and F2; design of session 19b, section 7.4). In Leg
 * mode only, by the active waypoint of FPL 0, reached by the plan or by a Direct To to that copy:
 *
 * - the arc's end fix (the trainer: from the load on, with the arc leg active, and with a Direct To to CF12);
 * - the waypoint of FPL 0 right after the end fix (the trainer: until the FAF HENNIf was sequenced, and with a Direct To
 *   to HENNIf; not with MA12m active or a Direct To to it);
 * - the arc's entry, while the aircraft is within 30 NM of the arc (5-25; a call: the trainer's load activated the arc leg
 *   at once, so the leg into the entry was never seen). The distance is to the arc's whole circle (a call).
 *
 * A Direct To off the plan has none. One function, which NAV 4's map, its text and its row 3 field all ask
 * @returns the arc's data, held by its entry's leg; null for none
 */
export function shownArc(props: PageProps): ArcData | null {
    if (props.modeController.isObsModeActive()) {
        return null;
    }
    const active = props.memory.nav.activeWaypoint;
    const idx = active.getActiveFplIdx();
    if (idx === -1) {
        return null;
    }
    const legs = active.fpl0.getLegs();
    //The end fix first: an arc that ends on the entry of another is flown to its end before the next one counts
    const toEnd = legs[idx - 1]?.arcData;
    if (toEnd !== undefined) {
        return toEnd;
    }
    const toEntry = legs[idx]?.arcData;
    if (toEntry !== undefined && isNearArc(props, toEntry)) {
        return toEntry;
    }
    return legs[idx - 2]?.arcData ?? null;
}

/** Whether the aircraft, with a fix, is within 30 NM of the arc's circle */
function isNearArc(props: PageProps, arc: ArcData): boolean {
    const gps = props.gps;
    if (!gps.isValid()) {
        return false;
    }
    SCRATCH_POINT.set(gps.coords.lat, gps.coords.lon);
    const offNm = UnitType.GA_RADIAN.convertTo(Math.abs(arc.circle.distance(SCRATCH_POINT)), UnitType.NMILE);
    return offNm <= ENTRY_NM;
}

/**
 * The radial of `ARC`: the aircraft's present radial from the arc's VOR, three digits with leading zeros (KLN 89 5-25;
 * the trainer, 2026-12-11, A5: `ARC025` and `ARC356` with the degree sign), magnetic by the VOR's published variation
 * (`referenceMagvar`), as the entry's name takes it (#363). Rounded and padded as the entry's name is
 * (`SidStar.getArcEntryName`): north is `000`, never `360`, as every bearing of the unit (`roundBearing`, #263; the mode
 * field's OBS course). Dashes without a fix or on the VOR (a call)
 */
export function arcRadialText(props: PageProps, arc: ArcData): string {
    const gps = props.gps;
    if (!gps.isValid()) {
        return NO_RADIAL;
    }
    const radialTrue = SCRATCH_POINT.set(arc.vor.lat, arc.vor.lon).bearingTo(gps.coords);
    if (isNaN(radialTrue)) {
        return NO_RADIAL; //On the VOR itself there is no radial
    }
    return padInt(roundBearing(MagVar.trueToMagnetic(radialTrue, props.magvar.referenceMagvar(arc.vor))), 3);
}
