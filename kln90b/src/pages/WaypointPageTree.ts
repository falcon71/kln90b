import {Apt1Page} from "./right/Apt1Page";
import {Apt2Page} from "./right/Apt2Page";
import {Apt3Page} from "./right/Apt3Page";
import {Apt4Page} from "./right/Apt4Page";
import {Apt5Page} from "./right/Apt5Page";
import {Apt6Page} from "./right/Apt6Page";
import {Apt7Page} from "./right/Apt7Page";
import {Apt8Page} from "./right/Apt8Page";
import {VorPage} from "./right/VorPage";
import {NdbPage} from "./right/NdbPage";
import {IntPage} from "./right/IntPage";
import {SupPage} from "./right/SupPage";
import {PageProps} from "./Page";
import {filterPageTree} from "./PageTreeController";

/**
 * The groups of the waypoint pages, the last groups of RIGHT_PAGE_TREE. The ACT page and the waypoint confirmation browse
 * the pages of their waypoint with the right inner knob through a tree of only these groups, so that they do not import
 * RIGHT_PAGE_TREE, which holds the ACT page itself (#557)
 */
export const WAYPOINT_PAGE_TREE = [
    [Apt1Page, Apt2Page, Apt3Page, Apt4Page, Apt5Page, Apt6Page, Apt7Page, Apt8Page],
    [VorPage],
    [NdbPage],
    [IntPage],
    [SupPage],
];

/**
 * The waypoint pages this installation does not have.
 * 3-49: no APT 8 (and so no ACT 8) unless the unit is installed for non-precision approaches. Installation manual 2-6 and
 * figure 2-17 sheet 8: only an approach installation has the approach arm switch on pin 30
 */
export function removedWaypointPages(props: PageProps): Function[] {
    return props.planeSettings.input.externalSwitches.appArmSwitchInstalled ? [] : [Apt8Page];
}

/**
 * WAYPOINT_PAGE_TREE with only the pages this installation has
 */
export function buildWaypointPageTree(props: PageProps): Function[][] {
    return filterPageTree(WAYPOINT_PAGE_TREE, removedWaypointPages(props));
}
