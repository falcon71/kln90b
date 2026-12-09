import {NavMath} from "@microsoft/msfs-sdk";
import type {PageProps} from "../pages/Page";

/** The DTK flashes while the course read from the indicator is more than this many degrees off it (5-12) */
const DTK_FLASH_DEGREES = 10;

/**
 * The desired track as NAV 1's line 3 and NAV 4's status row 3 show it, magnetic: the engine's DTK in Leg mode, the OBS
 * course in OBS mode; null with nothing active
 */
export function shownDtkMag(props: PageProps): number | null {
    return props.memory.nav.activeWaypoint.getActiveWpt() === null ? null : props.modeController.getDtkOrObsMagnetic();
}

/**
 * Whether the DTK flashes where it shows (NAV 1's line 3, NAV 4's status row 3 on its DTK choice): in Leg mode, while the
 * course read from the indicator is more than 10 degrees off it (KLN 89 5-12; design of session 13, section 11; the
 * KLN 90B's `ObsDtkElement.isFlashing`). Not while the course is not read, and not in OBS mode, where the read course is
 * the course and neither page shows the DTK
 */
export function isDtkFlashing(props: PageProps): boolean {
    if (props.modeController.isObsModeActive()) {
        return false;
    }
    const obsMag = props.indicator.obsMag;
    const dtk = shownDtkMag(props);
    return obsMag !== null && dtk !== null && Math.abs(NavMath.diffAngle(obsMag, dtk)) > DTK_FLASH_DEGREES;
}
