import {AirportFacility, ApproachProcedure, Procedure, RunwayUtils} from "@microsoft/msfs-sdk";
import {KLNFixType, KLNLegType} from "@klncore/data/flightplan/Flightplan";
import {ProcedureNames} from "@klncore/data/navdata/SidStar";

/**
 * The type word of an approach as the KLN 89 lists it (the trainer, 2026-12-10), and for a circling approach, which has
 * no runway, the word with a hyphen. Any other type is never listed (isApproachRecognized) and throws.
 */
function typeWord(app: ApproachProcedure): string {
    const circling = app.runway === "";
    switch (app.approachType) {
        case ApproachType.APPROACH_TYPE_GPS:
            return "GPS";
        case ApproachType.APPROACH_TYPE_RNAV:
            return "RNAV";
        case ApproachType.APPROACH_TYPE_VOR:
            return circling ? "VOR-" : "VOR";
        case ApproachType.APPROACH_TYPE_VORDME:
            //The circling form with DME is a call of session 18 (no trainer reading): the trainer showed only circling VOR and NDB
            return circling ? "VOR/D-" : "VOR/D";
        case ApproachType.APPROACH_TYPE_NDB:
            return circling ? "NDB-" : "NDB";
        case ApproachType.APPROACH_TYPE_NDBDME:
            //A call of session 18 (no trainer reading), as VOR/D- is: the trainer showed only circling VOR and NDB
            return circling ? "NDB/D-" : "NDB/D";
        default:
            throw new Error(`Unsupported approachtype: ${app.approachType}`);
    }
}

/** The runway, or for a circling approach its letter. An approach with a runway never shows its suffix, as the KLN 90B's list. */
function runwayOrLetter(app: ApproachProcedure): string {
    if (app.runway === "") {
        return app.approachSuffix;
    }
    return RunwayUtils.getRunwayNameString(app.runwayNumber, app.runwayDesignator, true);
}

/** The name in the approach list: the type in 6 cells, then the runway or the circling letter. */
export function approachListName(app: ApproachProcedure): string {
    return typeWord(app).padEnd(6, " ") + runwayOrLetter(app);
}

/** The header name: the type in 6 cells, the runway or letter in 5, the airport ident. */
export function approachHeaderName(app: ApproachProcedure, airport: AirportFacility): string {
    return typeWord(app).padEnd(6, " ") + runwayOrLetter(app).padEnd(5, " ") + airport.icaoStruct.ident;
}

/** The small letter after an approach waypoint of this type: i (IAF), f (FAF), m (MAP), h (MAHP). */
export function approachSuffix(fixType: KLNFixType | undefined): string {
    switch (fixType) {
        case KLNFixType.IAF:
            return "i";
        case KLNFixType.FAF:
            return "f";
        case KLNFixType.MAP:
            return "m";
        case KLNFixType.MAHP:
            return "h";
        default:
            return "";
    }
}

export const KLN89B_PROCEDURE_NAMES: ProcedureNames = {
    approachName: approachHeaderName,
    procedureName: (proc: Procedure, type: KLNLegType): string => `${proc.name}-${type === KLNLegType.SID ? "SID" : "STAR"}`,
};
