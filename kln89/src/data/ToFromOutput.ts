import {Degrees} from "@klncore/data/Units";

/**
 * The value of L:KLN90B_HSI_TF_FLAGS: 0 flagged, 1 TO, 2 FROM, -1 valid but neither TO nor FROM
 */
export type ToFromState = -1 | 0 | 1 | 2;

/** TO while the course is closer than this to the bearing, FROM while it is closer than this to the reciprocal */
const TO_FROM_BAND: Degrees = 85;

/**
 * The TO/FROM output of the KLN 89, with the band of the real unit (spec of session 9, section 4.1).
 *
 * Real unit: the TO/FROM pair, P892-32 +TO against P892-33 +FROM, positive for TO and negative for FROM. It shows TO
 * only while the desired course lies within 85 degrees of the bearing to the active waypoint, and FROM only while it
 * lies within 85 degrees of the reciprocal (IM 1-4, 2-8). In the 10 degrees on each side between them it shows neither.
 * The lateral flag (P891-10 against P891-11) and the lateral superflag (P892-9) are pins of their own (IM 1-3, 2-5,
 * 2-6). That they stay valid inside the band is an inference, not a statement of the manual: the deviation is valid
 * there, so its flags are too (the maintainer, 2026-12-07).
 *
 * The value -1 is the KLN 89's own fourth state for that band: the flag out of view and the TO/FROM window empty. The
 * KLN 90B's LVar has only 0, 1 and 2. The engine's own TO/FROM splits at 90 degrees and is shared with the KLN 90B, so
 * the band is computed here, in the output stage, from the course and the bearing; both are true, so the variation
 * cancels.
 *
 * @param toFrom the engine's TO/FROM; null is flagged and gives 0. Otherwise it only says that the output is valid: the
 * band comes from the angles
 * @param courseTrue the desired course, the DTK or the OBS course, true
 * @param bearingTrue the bearing to the active waypoint, true
 */
export function toFromOutput(toFrom: boolean | null, courseTrue: Degrees | null, bearingTrue: Degrees | null): ToFromState {
    if (toFrom === null || courseTrue === null || bearingTrue === null) {
        return 0;
    }
    //The angle between the two, 0 to 180
    const diff = ((courseTrue - bearingTrue) % 360 + 360) % 360;
    const d = diff > 180 ? 360 - diff : diff;
    if (d < TO_FROM_BAND) {
        return 1;
    } else if (d > 180 - TO_FROM_BAND) {
        return 2;
    } else {
        return -1;
    }
}
