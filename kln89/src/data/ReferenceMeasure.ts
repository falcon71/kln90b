import {Facility, GeoPoint, MagVar, UnitType} from "@microsoft/msfs-sdk";
import {KLNMagvar} from "@klncore/data/navdata/KLNMagvar";
import {NauticalMiles} from "@klncore/data/Units";

/** A position seen from a reference: the radial from it and the distance */
export interface ReferenceMeasure {
    /** The radial from the reference, magnetic by the reference's variation; null on the reference itself */
    radial: number | null;
    distance: NauticalMiles;
}

/**
 * The radial and the distance of a position from a reference, as INT 2, USR 2 and NAV 2 show them (3-39, 3-55, 3-56):
 * the radial magnetic by the reference's variation (KLNMagvar.referenceMagvar: a VOR's own, the variation model's for
 * any other waypoint, or with a manual variation the pilot's value for any but a VOR: 4-47, the KLN 89 trainer of
 * 2026-12-08, design of session 13, section 3b), on the great circle. A position on its reference has no radial: the
 * KLN 89 trainer showed the dashed radial and `0.0nm` for a user waypoint at the position of the VOR BAE (2026-12-05,
 * Q12)
 */
export function measureFromReference(magvar: KLNMagvar, reference: Facility, lat: number, lon: number): ReferenceMeasure {
    const from = new GeoPoint(reference.lat, reference.lon);
    const bearing = from.bearingTo(lat, lon);
    const radial = Number.isFinite(bearing) ? MagVar.trueToMagnetic(bearing, magvar.referenceMagvar(reference)) : null;
    const distance = UnitType.GA_RADIAN.convertTo(from.distance(lat, lon), UnitType.NMILE);
    return {radial, distance};
}
