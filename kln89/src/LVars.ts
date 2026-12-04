/**
 * TEMPORARY, borrowed: an aircraft built for the KLN 90B animates its knobs from these two LVars, so the KLN 89B
 * writes them under the same names. They become the KLN 89B's own names once there is a KLN 89 aircraft (the header of
 * BorrowedIdentity.ts).
 */

/** Bool, the position of the power knob */
export const LVAR_POWER = "L:KLN90B_Power";

/** Bool, true while the inner knob is pulled out */
export const LVAR_SCAN = "L:KLN90B_RightScan";
