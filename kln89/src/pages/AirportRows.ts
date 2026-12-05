import {
    AirportFacility, AirportRunway, ApproachProcedure, BitFlags, BoundaryType, FacilityFrequency, FacilityFrequencyType, LodBoundary,
    RunwayUtils, UnitType,
} from "@microsoft/msfs-sdk";
import {TimeZoneInfo} from "@klncore/services/TimezoneService";
import {TimeStamp} from "@klncore/data/Time";
import {padInt, withSign} from "@klncore/data/NumberFormat";
import {getKLNLightingString, getKLNSurfaceString, isTrueHeadingRunway} from "@klncore/data/navdata/RunwayTexts";
import {formatFrequency, isAfis} from "@klncore/data/navdata/Frequencies";
import {UnitFormat} from "../data/UnitFormat";

/**
 * The airspaces APT 3 asks for at the airport's position (getAirspacesAt), the classes of the KLN 90B's airport row
 * (kln90b/src/controls/AirportCoordOrNearestView.tsx). A TMA and a CTA are told by their name, whatever their class
 */
export const ENVIRONMENT_BOUNDARY_FLAGS = BitFlags.union(
    BitFlags.createFlag(BoundaryType.ClassA),
    BitFlags.createFlag(BoundaryType.ClassB),
    BitFlags.createFlag(BoundaryType.ClassC),
    BitFlags.createFlag(BoundaryType.ClassD),
    BitFlags.createFlag(BoundaryType.ClassE),
    BitFlags.createFlag(BoundaryType.ClassF),
    BitFlags.createFlag(BoundaryType.ClassG),
);

/** The environments in their order of strength, the strongest last */
const ENVIRONMENTS = ['', 'CTA', 'TMA', 'CL C', 'CL B'] as const;

/** The strength of one airspace: an index into ENVIRONMENTS */
function strength(airspace: LodBoundary): number {
    const name = airspace.facility.name;
    if (name.includes('CTA')) {
        return 1;
    }
    if (name.includes('TMA')) {
        return 2;
    }
    switch (airspace.facility.type) {
        case BoundaryType.ClassC:
            return 3;
        case BoundaryType.ClassB:
            return 4;
        default:
            return 0;
    }
}

/**
 * The airport's environment on row 0 of APT 3 (3-47; spec of session 5, section 6): the strongest of the airspaces at
 * its position, `CL B` before `CL C` before `TMA` before `CTA`, as the KLN 90B's APT 1 does; blank without one. The
 * guide's `TRSA` never shows: the SDK's BoundaryType has no such type (read 2026-12-05). `MODE C` and the other
 * classes are no environment of the guide
 * @param airspaces the airspaces that contain the airport's position
 */
export function environmentText(airspaces: readonly LodBoundary[]): string {
    let strongest = 0;
    for (const airspace of airspaces) {
        strongest = Math.max(strongest, strength(airspace));
    }
    return ENVIRONMENTS[strongest];
}

/** An offset in hours, signed, two digits, cut toward zero to the whole hour (`-06`, `+05` for +5.5) */
function formatHours(hours: number): string {
    return withSign(hours, padInt(Math.trunc(Math.abs(hours)), 2));
}

/**
 * The zone on row 1 of APT 3 (3-47, figure 3-141; the KLN 89 trainer, 2026-12-05): `UTC-06(-05DT)`, or `UTC+01` where
 * the airport has no daylight time. The standard offset is the offset now, less an hour while daylight time is active;
 * the daylight offset in parentheses shows when the longest day of the airport's hemisphere has daylight time. A zone of
 * half an hour is cut toward zero to the whole hour, as on the KLN 90B (a call: the figure has room for whole hours
 * only)
 * @param now the sim's answer for the unit's time
 * @param longestDay the sim's answer for the longest day (longestDay)
 */
export function zoneText(now: TimeZoneInfo, longestDay: TimeZoneInfo): string {
    const standard = now.utcOffset / 3600000 - (now.dstActive ? 1 : 0);
    const zone = `UTC${formatHours(standard)}`;
    return longestDay.dstActive ? `${zone}(${formatHours(standard + 1)}DT)` : zone;
}

/**
 * The longest day of the hemisphere in the year of the time given, when a zone with daylight time has it: June 21 in
 * the north, December 21 in the south
 * @param now the unit's time
 * @param latitude the airport's latitude
 */
export function longestDay(now: TimeStamp, latitude: number): TimeStamp {
    return TimeStamp.createDate(now.getYear(), latitude < 0 ? 11 : 5, 21);
}

/**
 * The approach row of APT 3 (3-47 to 3-48; spec of session 5, section 6): on the left `ILS` if any ILS approach (`MLS`
 * never, the sim has none), else `NP APR` for any other approach, LOC, LDA, SDF and back course included, else
 * `NO APR`. `gps` when any approach is of the GPS or the RNAV type (a call: the data base of a real unit lists the GPS
 * overlays and the RNAV (GPS) approaches as GPS approaches)
 * @param approaches the airport's approaches
 */
export function approachTexts(approaches: readonly ApproachProcedure[]): { left: string, gps: boolean } {
    let ils = false;
    let nonPrecision = false;
    let gps = false;
    for (const approach of approaches) {
        switch (approach.approachType) {
            case ApproachType.APPROACH_TYPE_ILS:
                ils = true;
                break;
            case ApproachType.APPROACH_TYPE_GPS:
            case ApproachType.APPROACH_TYPE_RNAV:
                gps = true;
                nonPrecision = true;
                break;
            case ApproachType.APPROACH_TYPE_VOR:
            case ApproachType.APPROACH_TYPE_VORDME:
            case ApproachType.APPROACH_TYPE_NDB:
            case ApproachType.APPROACH_TYPE_NDBDME:
            case ApproachType.APPROACH_TYPE_LOCALIZER:
            case ApproachType.APPROACH_TYPE_LOCALIZER_BACK_COURSE:
            case ApproachType.APPROACH_TYPE_LDA:
            case ApproachType.APPROACH_TYPE_SDF:
                nonPrecision = true;
                break;
            //An unknown type and the sim's generated visual approaches are no approach of the data base
        }
    }
    const left = ils ? 'ILS' : nonPrecision ? 'NP APR' : 'NO APR';
    return {left, gps};
}

/** The cells of the length of a runway on APT 4, right aligned to cell 11 */
const LENGTH_CELLS = 5;
/** The small t between the ends of a runway numbered by true heading (docs/font.md, `small-t`) */
const SMALL_T = '\u1D1B';

/** The two rows of a runway on APT 4: the designation of seven cells (16 to 22), and the row below it (7 to 22) */
export interface RunwayRows {
    readonly designation: string;
    readonly details: string;
}

/**
 * The runways of APT 4 (3-48 to 3-49, figure 3-142; the KLN 89 trainer, 2026-12-05; spec of session 5, section 6), every
 * runway, longest first. The designation joins the two ends, each padded to three cells (`14 /32`, `04R/22L`), by `/`,
 * or by the small t for a runway numbered by true heading (3-48; the core's isTrueHeadingRunway). The row below: the
 * length right aligned to cell 11 with `ft` or `m` of SET 8 after it, the surface in 16 to 18 (blank for a surface the
 * guide has no word for), the lighting in 20 to 22
 * @param airport the airport
 * @param unitFormat the units of SET 8
 * @param magvarAt the variation of the unit's model at the runway, east positive
 */
export function runwayRows(airport: AirportFacility, unitFormat: UnitFormat, magvarAt: (runway: AirportRunway) => number): RunwayRows[] {
    return airport.runways.slice().sort((a, b) => b.length - a.length).map((runway, i) => {
        const separator = isTrueHeadingRunway(runway, magvarAt(runway)) ? SMALL_T : '/';
        const ends = RunwayUtils.getOneWayRunways(runway, i).map(end => end.designation.padEnd(3, ' '));
        const length = Math.round(unitFormat.altitude(UnitType.METER.convertTo(runway.length, UnitType.FOOT)));
        const unit = unitFormat.altitudeUnit().padEnd(2, ' ');
        return {
            designation: ends.join(separator).padEnd(7, ' ').substring(0, 7),
            details: `${String(length).padStart(LENGTH_CELLS, ' ')}${unit}  ${getKLNSurfaceString(runway).padEnd(3, ' ')} ${getKLNLightingString(runway)}`,
        };
    });
}

/**
 * The type of a frequency on APT 5 in four cells (3-49): the KLN 90B's mapping of the sim's types (its
 * Apt4Page.freqTypeString), `RDO` for the sim's FSS type, which carries the flight service stations and the radio
 * services, and `AFIS` for a Unicom named INFORMATION (#481). Blank for a type the guide has no word for
 */
function frequencyType(frequency: FacilityFrequency): string {
    switch (frequency.type) {
        case FacilityFrequencyType.ATIS:
            return 'ATIS';
        case FacilityFrequencyType.Multicom:
            return 'MCOM';
        case FacilityFrequencyType.Unicom:
            return isAfis(frequency) ? 'AFIS' : 'UNIC';
        case FacilityFrequencyType.CTAF:
            return 'CTAF';
        case FacilityFrequencyType.Ground:
            return 'GRND';
        case FacilityFrequencyType.Tower:
            return 'TWR ';
        case FacilityFrequencyType.Clearance:
        case FacilityFrequencyType.GCO:
            return 'CLR ';
        case FacilityFrequencyType.Approach:
            return 'APR ';
        case FacilityFrequencyType.Departure:
            return 'DEP ';
        case FacilityFrequencyType.Center:
            return 'CTR ';
        case FacilityFrequencyType.FSS:
            return 'RDO ';
        case FacilityFrequencyType.AWOS:
            return 'AWOS';
        case FacilityFrequencyType.ASOS:
            return 'ASOS';
        case FacilityFrequencyType.CPT:
            return 'PTAX';
        default:
            return '    ';
    }
}

/**
 * The comm frequencies of APT 5 (3-49 to 3-50, figure 3-143; the KLN 89 trainer, 2026-12-05; spec of session 5,
 * section 6), each a row of 16 cells from cell 7: the type in 7 to 10, the frequency in 14 to 19 (HF in kHz,
 * formatFrequency). The sim's order (a call); the ILS frequencies, of type 0, are left out. Cell 11, the trainer's `*`
 * of a part-time frequency, stays blank, and no sector or use text follows: the sim has neither (spec section 4)
 * @param airport the airport
 */
export function frequencyRows(airport: AirportFacility): string[] {
    return airport.frequencies.filter(f => f.type !== FacilityFrequencyType.None)
        .map(f => `${frequencyType(f)}   ${formatFrequency(f.freqMHz)}`.padEnd(16, ' '));
}
