import {Facility} from "@microsoft/msfs-sdk";
import {KLNFixType} from "@klncore/data/flightplan/Flightplan";
import {ActiveWaypoint} from "@klncore/data/flightplan/ActiveWaypoint";
import {PlannerContent, PlannerPlans} from "@klncore/services/WTFlightplanSync";

/**
 * What the KLN 90B's SDK planner "kln90b" holds: the whole of FPL 0 in plan 0, cut at a fence and an arc as the unit's
 * flight plan output, and the from point and the target of a direct-to in plan 1.
 * Real unit: the SDK planner "kln90b" stands for the flight plan the unit sends on RS-232 and ARINC 429
 */
export function kln90bPlannerContent(activeWaypoint: ActiveWaypoint): PlannerContent {
    return activeIdx => {
        const plan0: Facility[] = [];
        let currentIdx = 0;
        let idxForWt = activeIdx;

        for (const klnLeg of activeWaypoint.fpl0.getLegs()) {
            //The real KLN only transmits waypoint number, active waypoint, identifier, lat, lon and magvar
            //Real unit: one waypoint of the active flight plan (FPL 0), either
            //- RS-232 OUT, item w flight plan data, item designator w01 to w99 and at most 32 waypoints, the whole plan
            //  every 2 s: byte 1 sequence (bits 0-4 waypoint number, bit 5 active, bit 6 last), bytes 2-6 the identifier
            //  in ASCII, bytes 7-9 latitude and 10-13 longitude as packed degrees, minutes and hundredths of minutes,
            //  bytes 14-15 the waypoint's magnetic variation in 1/16 deg, two's complement, East positive (Installation
            //  manual A-8, A-9)
            //- ARINC 429 transmitter, one record per waypoint, after the header labels 074 (bits
            //  9-15 the number of records) and 075 (from/to record numbers). A record is label 303 (bits 9-12 the number
            //  of words, 13-15 the waypoint type, 17-23 the record number in flight plan order), labels 304/305 the
            //  identifier in 7-bit characters, labels 306/307 latitude and longitude (BNR bits 9-28, 180/1048576 deg
            //  LSB, bit 29 = 1 South or West), label 300 for a navaid (bits 17-24 its declination in whole degrees), and
            //  label 113 last, the checksum of the record (GAMA 11 pages 9 to 11, 21 to 23, 3-3 to 3-5). GAMA's example
            //  protocol also sends one record every 0.1 s and no waypoints before the from waypoint (GAMA 11 pages 3-3,
            //  3-4), but other systems may do it differently and Honeywell does not say what the KLN 90B does. The
            //  RS-232 output sends the whole plan instead (Installation manual A-8)
            //The leg type DF is fictional; neither output carries a leg type
            plan0.push(klnLeg.wpt);
            if (klnLeg.fixType === KLNFixType.MAP && currentIdx >= activeIdx) {
                //Real unit: the active waypoint, either RS-232 OUT item w, bit 5 of the sequence byte (Installation
                //manual A-8), or ARINC 429 label 075, the TO record number in BCD in bits 13-16 (tens) and 21-24 (units)
                //and the FROM in bits 17-20 and 25-28 (GAMA 11 page 10)
                return plans(activeWaypoint, plan0, idxForWt); //Install manual: We do not return data after a fence
            }
            if (klnLeg.arcData) {
                if (currentIdx >= activeIdx) {
                    return plans(activeWaypoint, plan0, idxForWt); //Install manual: We do not return data after an arc
                } else {
                    //Everything before the arc must be deleted again, we only transmit everything after the arc
                    idxForWt -= plan0.length;
                    plan0.length = 0;
                }

            }
            currentIdx++;
        }

        return plans(activeWaypoint, plan0, idxForWt);
    };
}

function plans(activeWaypoint: ActiveWaypoint, plan0: Facility[], idxForWt: number): PlannerPlans {
    const isDct = activeWaypoint.isDctNavigation();
    //Real unit: plan 1 is fictional. A direct-to is sent as
    //- ARINC 429 transmitter, label 275 bit 13 = 1 direct to (GAMA 11 page 19), with the from and to records of
    //  label 075 (the waypoints of plan 0). In GAMA's example protocol a direct-to sends the header labels 074 and 075
    //  again (GAMA 11 page 3-3)
    //- RS-232 OUT, item t GPS discretes, character d = D (Installation manual A-6)
    //The from position of a direct-to is not a flight plan waypoint, so neither output carries it as one
    return {
        plan0,
        plan0Lateral: idxForWt,
        plan0DirectTo: isDct ? idxForWt : -1,
        directTo: isDct ? {from: activeWaypoint.getFromWpt()!, legs: [activeWaypoint.getActiveWpt()!]} : null,
    };
}
