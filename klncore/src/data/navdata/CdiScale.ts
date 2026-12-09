import {NavMode, NavState} from "../NavState";

/**
 * KLN 90B 5-38, KLN 89 4-41: the scales the pilot can select in the current mode. In the approach-arm mode nothing less
 * sensitive than 1 NM, except the 5 NM the unit keeps while armed beyond 30 NM (KLN 90B 6-1); once left, it cannot be
 * selected again (#160)
 */
export function selectableScales(nav: NavState): number[] {
    switch (nav.navmode) {
        case NavMode.ENR_LEG:
        case NavMode.ENR_OBS:
            return [0.3, 1, 5];
        case NavMode.ARM_LEG:
        case NavMode.ARM_OBS:
            return nav.xtkScale >= 5 ? [0.3, 1, 5] : [0.3, 1];
        case NavMode.APR_LEG:
            return [0.3];
    }
}

/**
 * The scale the field shows: the step the scale is at or ramping to. The ARM ramp (5 to 1) shows 1.00, and APR always
 * 0.30, also on the tick of the activation, where the scale is still exactly 1 (characterization, #160)
 */
export function shownScale(nav: NavState): number {
    if (nav.navmode === NavMode.APR_LEG || nav.xtkScale < 1) {
        return 0.3;
    }
    return nav.xtkScale < 5 ? 1 : 5;
}
